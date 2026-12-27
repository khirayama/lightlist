@preconcurrency import FirebaseFirestore
import Foundation
import SwiftUI

final class CalendarViewModel: OrderedTaskListViewModel<TaskListDetail> {

    @Published private(set) var calendarError: String?
    @Published private var settlingTaskIds: Set<String> = []
    private var settleTasks: [String: Task<Void, Never>] = [:]
    private let db = Firestore.firestore()
    private var pendingTaskArrays: [String: [TaskSummary]] = [:]
    private var pendingTaskArrayRevisions: [String: Int] = [:]
    private var pendingHistories: [String: [String]] = [:]
    private var pendingHistoryRevisions: [String: Int] = [:]
    private var mutationRevision = 0

    init() {
        super.init(mapper: mapTaskListDetail)
    }

    override func reset() {
        super.reset()
        pendingTaskArrays = [:]
        pendingTaskArrayRevisions = [:]
        pendingHistories = [:]
        pendingHistoryRevisions = [:]
        settlingTaskIds = []
        for task in settleTasks.values {
            task.cancel()
        }
        settleTasks = [:]
        calendarError = nil
    }

    func clearError() {
        calendarError = nil
    }

    private func fail(_ translations: Translations, _ onFailure: @MainActor () -> Void) {
        calendarError = translations.t("common.error")
        onFailure()
    }

    private func displayedTasks(for taskList: TaskListDetail) -> [TaskSummary] {
        (pendingTaskArrays[taskList.id] ?? taskList.tasks).sorted(by: isTaskOrderedBefore)
    }

    private func displayedHistory(for taskList: TaskListDetail) -> [String] {
        pendingHistories[taskList.id] ?? taskList.history
    }

    private func makeCalendarTask(
        taskList: TaskListDetail,
        task: TaskSummary,
        taskListIndex: Int,
        taskIndex: Int
    ) -> CalendarTask {
        CalendarTask(
            taskListId: taskList.id,
            taskListName: taskList.name,
            taskListBackground: taskList.background,
            taskId: task.id,
            text: task.text,
            completed: task.completed,
            date: task.date,
            dateValue: task.date.isEmpty ? nil : parseTaskInputDate(task.date),
            pinned: task.pinned,
            taskListIndex: taskListIndex,
            taskIndex: taskIndex
        )
    }

    var calendarTasks: [CalendarTask] {
        taskLists.enumerated().flatMap { taskListEntry in
            let taskListIndex = taskListEntry.offset
            let taskList = taskListEntry.element
            return displayedTasks(for: taskList).enumerated().filter {
                !$0.element.completed || settlingTaskIds.contains("\(taskList.id):\($0.element.id)")
            }
            .map { taskEntry in
                makeCalendarTask(
                    taskList: taskList,
                    task: taskEntry.element,
                    taskListIndex: taskListIndex,
                    taskIndex: taskEntry.offset
                )
            }
        }
        .sorted {
            if $0.pinned != $1.pinned { return $0.pinned && !$1.pinned }
            let leftDate = taskDateSortKey($0.date)
            let rightDate = taskDateSortKey($1.date)
            if leftDate != rightDate { return leftDate < rightDate }
            if $0.taskListIndex != $1.taskListIndex { return $0.taskListIndex < $1.taskListIndex }
            if $0.taskIndex != $1.taskIndex { return $0.taskIndex < $1.taskIndex }
            return $0.id < $1.id
        }
    }

    private func beginPending(
        _ taskLists: [String: [TaskSummary]],
        histories: [String: [String]]
    ) -> (revisions: [String: Int], historyRevisions: [String: Int]) {
        mutationRevision += 1
        let operationRevision = mutationRevision
        var revisions: [String: Int] = [:]
        for (taskListId, tasks) in taskLists {
            pendingTaskArrayRevisions[taskListId] = operationRevision
            pendingTaskArrays[taskListId] = tasks
            revisions[taskListId] = operationRevision
        }
        var historyRevisions: [String: Int] = [:]
        for (taskListId, history) in histories {
            pendingHistoryRevisions[taskListId] = operationRevision
            pendingHistories[taskListId] = history
            historyRevisions[taskListId] = operationRevision
        }
        for taskListId in taskLists.keys where historyRevisions[taskListId] == nil {
            guard let history = pendingHistories[taskListId] else { continue }
            pendingHistoryRevisions[taskListId] = operationRevision
            pendingHistories[taskListId] = history
            historyRevisions[taskListId] = operationRevision
        }
        if calendarError != nil {
            calendarError = nil
        }
        objectWillChange.send()
        return (revisions, historyRevisions)
    }

    private func finishPending(_ revisions: [String: Int], histories: [String: Int]) {
        for (taskListId, revision) in revisions where pendingTaskArrayRevisions[taskListId] == revision {
            pendingTaskArrayRevisions.removeValue(forKey: taskListId)
            pendingTaskArrays.removeValue(forKey: taskListId)
        }
        for (taskListId, revision) in histories where pendingHistoryRevisions[taskListId] == revision {
            pendingHistoryRevisions.removeValue(forKey: taskListId)
            pendingHistories.removeValue(forKey: taskListId)
        }
        objectWillChange.send()
    }

    private func enqueueMutation(
        taskLists nextTaskLists: [String: [TaskSummary]],
        histories nextHistories: [String: [String]] = [:],
        operation: @escaping (@escaping @Sendable (Error?) -> Void) -> Void,
        onSuccess: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        let pending = beginPending(nextTaskLists, histories: nextHistories)
        TaskListMutationQueues.enqueue(
            for: Array(nextTaskLists.keys),
            operation,
            onIdle: { [weak self] in
                self?.finishPending(pending.revisions, histories: pending.historyRevisions)
            }
        )
        onSuccess()
    }

    func addTask(
        taskListId: String,
        rawText: String,
        dateStr: String,
        pinned: Bool,
        taskInsertPosition: String,
        autoSort: Bool,
        translations: Translations,
        onSuccess: @escaping @MainActor @Sendable () -> Void = {},
        onFailure: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        let trimmed = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard hasTaskContent(text: trimmed, date: dateStr, pinned: pinned),
            let taskListIndex = taskLists.firstIndex(where: { $0.id == taskListId })
        else {
            return fail(translations, onFailure)
        }

        let taskList = taskLists[taskListIndex]
        let input = resolveTaskSheetInput(trimmed, date: dateStr, pinned: pinned, translations: translations)
        guard hasTaskContent(text: input.text, date: input.date, pinned: input.pinned) else {
            return fail(translations, onFailure)
        }
        let orderedTasks = displayedTasks(for: taskList)
        let insertedTask = TaskSummary(
            id: UUID().uuidString,
            text: input.text,
            completed: false,
            date: input.date,
            order: 0,
            pinned: input.pinned
        )
        let nextTasks = normalizeTasks(
            insertTask(insertedTask, into: orderedTasks, position: taskInsertPosition),
            autoSort: autoSort
        )
        var updates = buildTaskUpdateData(previousTasks: orderedTasks, tasks: nextTasks)
        var nextHistories: [String: [String]] = [:]
        if !input.text.isEmpty {
            let nextHistory = buildHistory(
                newText: input.text,
                history: displayedHistory(for: taskList)
            )
            updates["history"] = nextHistory
            nextHistories[taskList.id] = nextHistory
        }
        enqueueMutation(
            taskLists: [taskList.id: nextTasks],
            histories: nextHistories,
            operation: { [db] completion in
                db.collection("taskLists").document(taskList.id).updateData(updates, completion: completion)
            },
            onSuccess: onSuccess
        )
        logAppEvent("task_add", ["has_date": !input.date.isEmpty])
    }

    func saveTask(
        _ task: CalendarTask,
        taskListId: String,
        rawText: String,
        pinned: Bool,
        dateStr: String,
        taskInsertPosition: String,
        autoSort: Bool,
        translations: Translations,
        onSuccess: @escaping @MainActor @Sendable () -> Void = {},
        onFailure: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        guard let taskList = taskLists.first(where: { $0.id == task.taskListId }),
            let currentTask = displayedTasks(for: taskList).first(where: { $0.id == task.taskId })
        else {
            return fail(translations, onFailure)
        }
        let input = resolveTaskSheetInput(
            rawText.trimmingCharacters(in: .whitespacesAndNewlines),
            date: dateStr, pinned: pinned, translations: translations, currentTask: currentTask)
        let textChanged = input.text != currentTask.text
        let isMove = taskListId != task.taskListId && hasTaskContent(text: input.text, date: input.date, pinned: input.pinned)
        let changedFields = [
            textChanged ? "text" : nil,
            input.date != currentTask.date ? "date" : nil,
            input.pinned != currentTask.pinned ? "pinned" : nil,
            isMove ? "taskList" : nil,
        ].compactMap { $0 }
        guard !changedFields.isEmpty else { return onSuccess() }
        let nextTask = currentTask.updating(text: input.text, date: input.date, pinned: input.pinned)
        if isMove {
            guard
                moveTask(
                    nextTask, from: taskList, toTaskListId: taskListId, taskInsertPosition: taskInsertPosition, autoSort: autoSort,
                    onSuccess: onSuccess)
            else {
                return fail(translations, onFailure)
            }
        } else {
            let history =
                textChanged
                ? ["history": buildHistory(newText: input.text, history: displayedHistory(for: taskList), oldText: currentTask.text)]
                : [:]
            mutateTask(
                taskListId: task.taskListId, taskId: task.taskId, autoSort: autoSort, translations: translations,
                onSuccess: onSuccess, onFailure: onFailure
            ) { _, _ in (nextTask, history) }
        }
        logAppEvent("task_update", ["fields": changedFields.joined(separator: ",")])
    }

    private func moveTask(
        _ movedTask: TaskSummary,
        from sourceTaskList: TaskListDetail,
        toTaskListId targetTaskListId: String,
        taskInsertPosition: String,
        autoSort: Bool,
        onSuccess: @escaping @MainActor @Sendable () -> Void
    ) -> Bool {
        guard let targetTaskList = taskLists.first(where: { $0.id == targetTaskListId }) else { return false }
        let targetTasks = displayedTasks(for: targetTaskList)
        guard !targetTasks.contains(where: { $0.id == movedTask.id }) else { return false }
        let nextTargetTasks = normalizeTasks(
            insertTask(movedTask, into: targetTasks, position: taskInsertPosition),
            autoSort: autoSort
        )
        let targetHistory = buildHistory(
            newText: movedTask.text,
            history: displayedHistory(for: targetTaskList),
            normalizeWhenEmpty: true
        )
        var targetUpdates = buildTaskUpdateData(previousTasks: targetTasks, tasks: nextTargetTasks)
        targetUpdates["history"] = targetHistory
        let sourceUpdates: [String: Any] = [
            "tasks.\(movedTask.id)": FieldValue.delete(),
            "updatedAt": nowMillis(),
        ]
        let sourceTaskListId = sourceTaskList.id
        enqueueMutation(
            taskLists: [
                sourceTaskListId: displayedTasks(for: sourceTaskList).filter { $0.id != movedTask.id },
                targetTaskListId: nextTargetTasks,
            ],
            histories: [targetTaskListId: targetHistory],
            operation: { [db] completion in
                let batch = db.batch()
                batch.updateData(sourceUpdates, forDocument: db.collection("taskLists").document(sourceTaskListId))
                batch.updateData(targetUpdates, forDocument: db.collection("taskLists").document(targetTaskListId))
                batch.commit(completion: completion)
            },
            onSuccess: onSuccess
        )
        return true
    }

    func completeTask(_ task: CalendarTask, autoSort: Bool, translations: Translations, animated: Bool) {
        guard !task.completed else { return }
        logAppEvent("task_update", ["fields": "completed"])
        settlingTaskIds.insert(task.id)
        mutateTask(taskListId: task.taskListId, taskId: task.taskId, autoSort: autoSort, translations: translations) { current, _ in
            (current.updating(completed: true), [:])
        }
        settleTasks[task.id]?.cancel()
        settleTasks[task.id] = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: completionSettleNanoseconds)
            guard !Task.isCancelled else { return }
            withAnimation(animated ? .easeOut(duration: 0.12) : .none) {
                _ = self?.settlingTaskIds.remove(task.id)
                self?.settleTasks.removeValue(forKey: task.id)
            }
        }
    }

    private func mutateTask(
        taskListId: String,
        taskId: String,
        autoSort: Bool,
        translations: Translations,
        onSuccess: @escaping @MainActor @Sendable () -> Void = {},
        onFailure: @escaping @MainActor @Sendable () -> Void = {},
        transform: (TaskSummary, TaskListDetail) -> (TaskSummary, [String: Any])?
    ) {
        guard let taskList = taskLists.first(where: { $0.id == taskListId }) else {
            return fail(translations, onFailure)
        }
        let orderedTasks = displayedTasks(for: taskList)
        guard let currentTask = orderedTasks.first(where: { $0.id == taskId }),
            let (nextTask, additionalUpdates) = transform(currentTask, taskList)
        else {
            return fail(translations, onFailure)
        }
        let updatedTasks = orderedTasks.map { $0.id == taskId ? nextTask : $0 }
        let nextTasks = normalizeTasks(updatedTasks, autoSort: autoSort)
        var updates = buildTaskUpdateData(previousTasks: orderedTasks, tasks: nextTasks)
        for (key, value) in additionalUpdates { updates[key] = value }
        let nextHistory = additionalUpdates["history"] as? [String]
        enqueueMutation(
            taskLists: [taskListId: nextTasks],
            histories: nextHistory.map { [taskListId: $0] } ?? [:],
            operation: { [db] completion in
                db.collection("taskLists").document(taskListId).updateData(updates, completion: completion)
            },
            onSuccess: onSuccess
        )
    }
}

enum CalendarTaskRowMetrics {
    static let sideColumnWidth: CGFloat = 48
    static let metaHeight: CGFloat = 24
    static let contentMinHeight: CGFloat = 48
}

struct CalendarTaskRow: View {
    @EnvironmentObject private var reminders: RemindersViewModel
    @EnvironmentObject var translations: Translations
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let task: CalendarTask
    let showDate: Bool
    let isHighlighted: Bool
    let onSelectDate: () -> Void
    let onOpenTaskList: () -> Void
    let onToggleComplete: () -> Void
    let onOpenActions: () -> Void

    private var taskAccessibilityText: String {
        if !task.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return task.text
        }
        if let dateValue = task.dateValue {
            return calendarTaskDateLabel(dateValue, language: translations.language)
        }
        return translations.t("pages.tasklist.noDate")
    }

    var body: some View {
        HStack(alignment: .top, spacing: 0) {
            Button {
                triggerLightImpact()
                onToggleComplete()
            } label: {
                ZStack {
                    CompletionRipple(completed: task.completed, reduceMotion: reduceMotion)
                        .frame(width: TaskListDetailMetrics.completionDotSize, height: TaskListDetailMetrics.completionDotSize)
                    Circle()
                        .strokeBorder(AppPalette.subtleIcon, lineWidth: task.completed ? 0 : 1.5)
                        .background(
                            Circle()
                                .fill(task.completed ? AppPalette.subtleIcon : Color.clear)
                                .scaleEffect(task.completed ? 1.0 : 0.4)
                        )
                        .frame(width: TaskListDetailMetrics.completionDotSize, height: TaskListDetailMetrics.completionDotSize)
                }
                .animation(reduceMotion ? nil : .spring(response: 0.3, dampingFraction: 0.65), value: task.completed)
                .frame(
                    width: CalendarTaskRowMetrics.sideColumnWidth,
                    height: CalendarTaskRowMetrics.contentMinHeight
                )
                .contentShape(Rectangle())
            }
            .buttonStyle(CompletionPressStyle())
            .accessibilityRepresentation {
                Toggle(
                    taskAccessibilityText,
                    isOn: Binding(
                        get: { task.completed },
                        set: { _ in
                            triggerLightImpact()
                            onToggleComplete()
                        })
                )
            }

            VStack(alignment: .leading, spacing: 4) {
                if task.dateValue != nil {
                    Button {
                        if !isHighlighted {
                            triggerSelectionFeedback()
                        }
                        onSelectDate()
                    } label: {
                        taskText
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(taskAccessibilityText)
                } else {
                    taskText
                }

                HStack(spacing: 8) {
                    if showDate, let dateValue = task.dateValue {
                        Button {
                            if !isHighlighted {
                                triggerSelectionFeedback()
                            }
                            onSelectDate()
                        } label: {
                            HStack(spacing: 4) {
                                Text(calendarTaskDateLabel(dateValue, language: translations.language))
                                ReminderBell(reminder: reminders.byTask[task.id])
                            }
                            .font(AppTypography.caption)
                            .foregroundStyle(AppPalette.subtleText)
                            .frame(minHeight: CalendarTaskRowMetrics.metaHeight)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                    Button(action: onOpenTaskList) {
                        HStack(spacing: 6) {
                            ListColorDot(background: task.taskListBackground)
                            Text(task.taskListName)
                                .font(AppTypography.captionMedium)
                                .foregroundStyle(AppPalette.subtleText)
                                .lineLimit(1)
                        }
                        .frame(minHeight: CalendarTaskRowMetrics.metaHeight)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(task.taskListName)
                }
            }
            .padding(.bottom, 8)
            .frame(maxWidth: .infinity, minHeight: CalendarTaskRowMetrics.contentMinHeight, alignment: .topLeading)

            Button(action: onOpenActions) {
                Image(systemName: "pencil")
                    .appIconFont(size: TaskListDetailMetrics.trailingDateIconSize, weight: .medium)
                    .foregroundStyle(AppPalette.subtleIcon)
                    .frame(
                        width: CalendarTaskRowMetrics.sideColumnWidth,
                        height: CalendarTaskRowMetrics.contentMinHeight
                    )
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(translations.t("a11y.editTask")), \(taskAccessibilityText)")
        }
        .padding(.vertical, 2)
        .background(
            isHighlighted ? AppPalette.cardSurface : Color.clear,
            in: RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous)
        )
        .animation(reduceMotion ? nil : .easeOut(duration: 0.18), value: isHighlighted)
    }

    private var taskText: some View {
        StrikethroughText(
            text: task.text,
            font: AppTypography.bodyMedium,
            foreground: task.completed ? AppPalette.subtleText : Color.primary,
            strikeColor: AppPalette.subtleText,
            isStruck: task.completed
        )
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.18), value: task.completed)
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.top, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
    }
}

struct CalendarDateGroup: Identifiable {
    let id: String
    let label: String
    let tasks: [CalendarTask]
}

struct CalendarTaskSheet: View {
    let sourceTaskKey: String?
    enum Mode {
        case add
        case edit
    }

    @EnvironmentObject var translations: Translations
    @Environment(\.dismiss) private var dismiss
    let mode: Mode
    let taskLists: [TaskListDetail]
    let onSubmit:
        (
            _ taskListId: String, _ text: String, _ pinned: Bool, _ dateStr: String, _ onSuccess: @escaping @MainActor @Sendable () -> Void,
            _ onFailure: @escaping @MainActor @Sendable () -> Void
        ) -> Void
    var onAddReminder: ((ReminderDraft) -> Void)? = nil
    @Binding var errorMessage: String?
    @State private var taskListId: String
    @State private var text: String
    @State private var pinned: Bool
    @State private var selectedDate: Date?
    @State private var isSubmitting = false
    @EnvironmentObject private var reminders: RemindersViewModel
    @FocusState private var isTextFieldFocused: Bool

    init(
        mode: Mode,
        sourceTaskKey: String? = nil,
        taskLists: [TaskListDetail],
        initialTaskListId: String?,
        initialText: String,
        initialPinned: Bool,
        initialDate: Date?,
        errorMessage: Binding<String?>,
        onSubmit:
            @escaping (
                _ taskListId: String, _ text: String, _ pinned: Bool, _ dateStr: String,
                _ onSuccess: @escaping @MainActor @Sendable () -> Void, _ onFailure: @escaping @MainActor @Sendable () -> Void
            ) -> Void,
        onAddReminder: ((ReminderDraft) -> Void)? = nil
    ) {
        self.mode = mode
        self.sourceTaskKey = sourceTaskKey
        self.taskLists = taskLists
        self._errorMessage = errorMessage
        self.onSubmit = onSubmit
        self.onAddReminder = onAddReminder
        _taskListId = State(
            initialValue: initialTaskListId.flatMap { id in
                taskLists.contains(where: { $0.id == id }) ? id : nil
            } ?? taskLists.first?.id ?? "")
        _text = State(initialValue: initialText)
        _pinned = State(initialValue: initialPinned)
        _selectedDate = State(initialValue: initialDate)
    }

    private var title: String {
        translations.t(mode == .add ? "a11y.addTask" : "a11y.editTask")
    }

    private var isSubmitDisabled: Bool {
        isSubmitting
            || (mode == .add && text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !pinned && selectedDate == nil)
            || taskListId.isEmpty
    }

    var body: some View {
        VStack(spacing: 12) {
            AppActionSheetHeader(title: title, closeDisabled: isSubmitting) { dismiss() }
                .padding(.horizontal, 16)

            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if let errorMessage {
                        AppAlert(message: errorMessage)
                    }

                    TaskListMenu(
                        taskLists: taskLists.map(\.summary),
                        selectedId: $taskListId,
                        placeholder: translations.t("app.drawerTitle")
                    )
                    .accessibilityLabel(translations.t("app.drawerTitle"))

                    TextField(
                        "",
                        text: $text,
                        prompt: Text(translations.t("pages.tasklist.addTaskPlaceholder")).foregroundStyle(AppPalette.placeholder)
                    )
                    .accessibilityLabel(translations.t("pages.tasklist.addTaskPlaceholder"))
                    .focused($isTextFieldFocused)
                    .submitLabel(.done)
                    .onSubmit(submit)
                    .appField()

                    HStack(spacing: 8) {
                        Button(translations.t("pages.tasklist.clearDate")) {
                            selectedDate = nil
                        }
                        .buttonStyle(AppButtonStyle(variant: .ghost))
                        .disabled(selectedDate == nil || isSubmitting)
                        .padding(.leading, -12)

                        Spacer(minLength: 8)

                        PinToggleButton(pinned: pinned, disabled: isSubmitting) {
                            pinned.toggle()
                        }
                    }

                    SheetCalendar(selectedDate: selectedDate) { date in
                        selectedDate = date
                    }

                    if let sourceTaskKey, let onAddReminder {
                        let reminder = reminders.byTask[sourceTaskKey]
                        AddReminderButton(editing: reminder != nil) {
                            onAddReminder(
                                ReminderDraft(
                                    sourceTaskKey: sourceTaskKey, reminder: reminder,
                                    text: text.trimmingCharacters(in: .whitespacesAndNewlines),
                                    date: selectedDate.map { formatTaskInputDate($0) } ?? ""
                                )
                            )
                        }
                        .disabled(isSubmitting)
                    }
                }
                .padding(.horizontal, 16)
            }
            .scrollBounceBehavior(.basedOnSize)

            Button(action: submit) {
                Group {
                    if isSubmitting {
                        ProgressView()
                            .tint(AppPalette.onPrimary)
                    } else {
                        Text(translations.t(mode == .add ? "a11y.addTask" : "taskList.save"))
                    }
                }
            }
            .buttonStyle(AppButtonStyle(variant: .primary, fullWidth: true))
            .disabled(isSubmitDisabled)
            .padding(.horizontal, 16)
        }
        .padding(.top, 16)
        .padding(.bottom, 16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(AppPalette.cardSurface.ignoresSafeArea())
        .onAppear {
            if mode == .add {
                isTextFieldFocused = true
            }
        }
        .presentationDetents([.large])
        .presentationBackground(AppPalette.cardSurface)
        .presentationCornerRadius(28)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(title)
    }

    private func submit() {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard mode == .edit || !trimmed.isEmpty || pinned || selectedDate != nil, !taskListId.isEmpty else { return }
        if mode == .add {
            let parsed = resolveTaskInput(trimmed, translations: translations)
            let parsedDate = parsed.date ?? ""
            guard
                hasTaskContent(
                    text: parsed.text,
                    date: parsedDate.isEmpty ? (selectedDate.map { formatTaskInputDate($0) } ?? "") : parsedDate,
                    pinned: pinned || parsed.pinned
                )
            else { return }
        }
        isSubmitting = true
        errorMessage = nil
        onSubmit(
            taskListId,
            trimmed,
            pinned,
            selectedDate.map { formatTaskInputDate($0) } ?? "",
            {
                isSubmitting = false
                dismiss()
            },
            {
                isSubmitting = false
            }
        )
    }
}

struct CalendarAddSheetRequest: Identifiable {
    let id = UUID()
    let date: Date
}

struct CalendarScreenView: View {
    @EnvironmentObject var translations: Translations
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let currentUserId: String?
    var showsBackButton = true
    var defaultTaskListId: String? = nil
    var onOpenTaskList: ((String) -> Void)? = nil
    @StateObject private var viewModel = CalendarViewModel()
    @EnvironmentObject private var settingsViewModel: SettingsViewModel
    @ObservedObject private var autoSortOverrides = AutoSortOverrideStore.shared

    private var calendarTasks: [CalendarTask] { viewModel.calendarTasks }

    private var autoSort: Bool {
        autoSortOverrides.value(for: currentUserId, fallback: settingsViewModel.settings?.autoSort ?? true)
    }

    private var calendarErrorBinding: Binding<String?> {
        Binding(
            get: { viewModel.calendarError },
            set: { if $0 == nil { viewModel.clearError() } }
        )
    }

    @State private var displayedMonth: Date = {
        let cal = currentGregorianCalendar()
        return cal.date(from: cal.dateComponents([.year, .month], from: Date())) ?? Date()
    }()
    @State private var selectedDate: Date?
    @State private var addSheetRequest: CalendarAddSheetRequest?
    @State private var editingTask: CalendarTask?
    @State private var reminderDraft: ReminderDraft?
    @State private var pendingReminderDraft: ReminderDraft?
    @State private var reminderNotificationError: String?
    @State private var contentWidth: CGFloat = 0

    private var calendar: Calendar {
        currentGregorianCalendar(locale: Locale(identifier: localeIdentifier(for: translations.language)))
    }

    private var currentMonthKey: String {
        let components = calendar.dateComponents([.year, .month], from: displayedMonth)
        guard let year = components.year, let month = components.month else { return "" }
        return String(format: "%04d-%02d", year, month)
    }

    private var tasksInMonth: [CalendarTask] {
        calendarTasks.filter { $0.date.isEmpty || $0.date.hasPrefix(currentMonthKey) }
    }

    private var usesSplitLayout: Bool {
        !showsBackButton && contentWidth >= 640
    }

    private func dotColorsByDate(for tasks: [CalendarTask]) -> [String: [String?]] {
        var result: [String: [String?]] = [:]
        for task in tasks where !task.date.isEmpty {
            var colors = result[task.date] ?? []
            let color = task.taskListBackground
            if !colors.contains(color) && colors.count < 3 {
                colors.append(color)
            }
            result[task.date] = colors
        }
        return result
    }

    var body: some View {
        calendarContent
            .onAppear {
                viewModel.bind(uid: currentUserId)
            }
            .onChange(of: currentUserId) { _, nextUid in
                viewModel.bind(uid: nextUid)
            }
            .sheet(item: $addSheetRequest) { request in
                CalendarTaskSheet(
                    mode: .add,
                    taskLists: viewModel.taskLists,
                    initialTaskListId: defaultTaskListId ?? viewModel.taskLists.first?.id,
                    initialText: "",
                    initialPinned: false,
                    initialDate: request.date,
                    errorMessage: calendarErrorBinding,
                    onSubmit: { taskListId, text, pinned, dateStr, onSuccess, onFailure in
                        triggerLightImpact()
                        viewModel.addTask(
                            taskListId: taskListId,
                            rawText: text,
                            dateStr: dateStr,
                            pinned: pinned,
                            taskInsertPosition: settingsViewModel.taskInsertPosition,
                            autoSort: autoSort,
                            translations: translations,
                            onSuccess: onSuccess,
                            onFailure: onFailure
                        )
                    }
                )
            }
            .sheet(
                item: $editingTask,
                onDismiss: {
                    reminderDraft = pendingReminderDraft
                    pendingReminderDraft = nil
                }
            ) { task in
                CalendarTaskSheet(
                    mode: .edit,
                    sourceTaskKey: task.id,
                    taskLists: viewModel.taskLists,
                    initialTaskListId: task.taskListId,
                    initialText: task.text,
                    initialPinned: task.pinned,
                    initialDate: parseTaskInputDate(task.date),
                    errorMessage: calendarErrorBinding,
                    onSubmit: { taskListId, text, pinned, dateStr, onSuccess, onFailure in
                        triggerLightImpact()
                        viewModel.saveTask(
                            task,
                            taskListId: taskListId,
                            rawText: text,
                            pinned: pinned,
                            dateStr: dateStr,
                            taskInsertPosition: settingsViewModel.taskInsertPosition,
                            autoSort: autoSort,
                            translations: translations,
                            onSuccess: onSuccess,
                            onFailure: onFailure
                        )
                    },
                    onAddReminder: currentUserId == nil
                        ? nil
                        : { draft in
                            pendingReminderDraft = draft
                            editingTask = nil
                        }
                )
            }
            .sheet(item: $reminderDraft) { draft in
                ReminderEditorSheet(
                    reminder: draft.reminder,
                    draft: draft,
                    taskLists: viewModel.taskLists.map(\.summary),
                    onSubmit: { values in
                        submitReminder(draft, values)
                        reminderDraft = nil
                    },
                    onDelete: {
                        if let reminder = draft.reminder { deleteReminder(reminder) }
                        reminderDraft = nil
                    },
                    onCancel: { reminderDraft = nil }
                )
                .environmentObject(translations)
            }
            .reminderNotificationAlert($reminderNotificationError)
    }

    private func submitReminder(_ draft: ReminderDraft, _ values: ReminderValues) {
        guard let uid = currentUserId else { return }
        saveReminder(uid: uid, reminder: draft.reminder, values: values, sourceTaskKey: draft.sourceTaskKey)
        guard settingsViewModel.settings.map({ !$0.notifyReminders }) ?? false else { return }
        Task { @MainActor in
            if let messageKey = await enableReminderNotifications(uid: uid) {
                reminderNotificationError = translations.t(messageKey)
            }
        }
    }

    private func groupCalendarTasks(_ monthlyTasks: [CalendarTask]) -> (
        pinned: [CalendarTask],
        dateGroups: [CalendarDateGroup],
        undated: [CalendarTask]
    ) {
        var pinned: [CalendarTask] = []
        var dateOrder: [String] = []
        var groupedByDate: [String: (label: String, tasks: [CalendarTask])] = [:]
        var undated: [CalendarTask] = []
        for task in monthlyTasks {
            if task.pinned {
                pinned.append(task)
            } else if let dateValue = task.dateValue {
                if groupedByDate[task.date] == nil {
                    dateOrder.append(task.date)
                    groupedByDate[task.date] = (
                        label: calendarTaskDateLabel(dateValue, language: translations.language),
                        tasks: [task]
                    )
                } else {
                    groupedByDate[task.date]?.tasks.append(task)
                }
            } else {
                undated.append(task)
            }
        }
        let dateGroups = dateOrder.compactMap { key in
            groupedByDate[key].map { CalendarDateGroup(id: key, label: $0.label, tasks: $0.tasks) }
        }
        return (pinned, dateGroups, undated)
    }

    private var calendarContent: some View {
        let monthlyTasks = tasksInMonth
        let grouped = groupCalendarTasks(monthlyTasks)
        let colorsByDate = dotColorsByDate(for: monthlyTasks)

        return VStack(spacing: 0) {
            ScrollViewReader { proxy in
                Group {
                    if usesSplitLayout {
                        VStack(alignment: .leading, spacing: 16) {
                            AppPageTitle(title: translations.t("app.calendar"))
                            HStack(alignment: .top, spacing: 48) {
                                calendarAside(colorsByDate: colorsByDate)
                                    .frame(minWidth: 288, maxWidth: 416)
                                ScrollView {
                                    taskList(
                                        isEmpty: monthlyTasks.isEmpty,
                                        pinnedTasks: grouped.pinned,
                                        dateGroups: grouped.dateGroups,
                                        undatedTasks: grouped.undated
                                    )
                                    .padding(.bottom, 48)
                                }
                                .scrollIndicators(.hidden)
                            }
                        }
                        .padding(.top, AppMetrics.regularPageTopPadding)
                        .padding(.horizontal, AppMetrics.regularPageHorizontalPadding)
                        .frame(maxWidth: 1152)
                        .frame(maxWidth: .infinity)
                    } else {
                        let horizontalPadding = showsBackButton ? AppMetrics.pageHorizontalPadding : AppMetrics.regularPageHorizontalPadding
                        let contentMaxWidth = showsBackButton ? .infinity : AppMetrics.settingsMaxWidth
                        VStack(spacing: 0) {
                            VStack(alignment: .leading, spacing: 12) {
                                if !showsBackButton {
                                    AppPageTitle(title: translations.t("app.calendar"))
                                        .padding(.bottom, -4)
                                }
                                calendarAside(colorsByDate: colorsByDate)
                            }
                            .padding(.top, showsBackButton ? 0 : AppMetrics.regularPageTopPadding)
                            .padding(.horizontal, horizontalPadding)
                            .padding(.bottom, 8)
                            .frame(maxWidth: contentMaxWidth)
                            .frame(maxWidth: .infinity)
                            ScrollView {
                                taskList(
                                    isEmpty: monthlyTasks.isEmpty,
                                    pinnedTasks: grouped.pinned,
                                    dateGroups: grouped.dateGroups,
                                    undatedTasks: grouped.undated
                                )
                                .padding(.top, 4)
                                .padding(.horizontal, horizontalPadding)
                                .padding(.bottom, 24)
                                .frame(maxWidth: contentMaxWidth)
                                .frame(maxWidth: .infinity)
                            }
                        }
                    }
                }
                .onChange(of: selectedDate) { _, date in
                    guard let date else { return }
                    let key = formatTaskInputDate(date)
                    let target =
                        monthlyTasks.first(where: { !$0.pinned && $0.date == key })
                        ?? monthlyTasks.first(where: { $0.date == key })
                    if let target {
                        withAnimation(reduceMotion ? .none : .default) {
                            proxy.scrollTo(target.id, anchor: .center)
                        }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .onGeometryChange(for: CGFloat.self) { proxy in
            proxy.size.width
        } action: { width in
            contentWidth = width
        }
        .background(AppPalette.pageBackground.ignoresSafeArea())
        .navigationTitle(translations.t("app.calendar"))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(showsBackButton ? .visible : .hidden, for: .navigationBar)
    }

    private func calendarAside(colorsByDate: [String: [String?]]) -> some View {
        VStack(spacing: 8) {
            MonthCalendarView(
                displayedMonth: $displayedMonth,
                selectedDate: selectedDate,
                dotsByDateKey: colorsByDate,
                onSelect: { date in
                    selectedDate = date
                    if let date, !calendar.isDate(date, equalTo: displayedMonth, toGranularity: .month) {
                        displayedMonth = date
                    }
                },
                onMonthChange: { _ in selectedDate = nil }
            )

            Button {
                viewModel.clearError()
                addSheetRequest = CalendarAddSheetRequest(date: selectedDate ?? Date())
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: "plus")
                        .accessibilityHidden(true)
                        .appIconFont(size: 17, weight: .semibold)
                    if let selectedDate {
                        Text("\(calendarTaskDateLabel(selectedDate, language: translations.language)) · \(translations.t("a11y.addTask"))")
                    } else {
                        Text(translations.t("a11y.addTask"))
                    }
                }
            }
            .buttonStyle(AppButtonStyle(variant: .tonal, fullWidth: true))
            .accessibilityLabel(translations.t("a11y.addTask"))
            .accessibilityValue(selectedDate.map { calendarTaskDateLabel($0, language: translations.language) } ?? "")
        }
    }

    private func calendarGroupHeader(_ title: String, isFirst: Bool) -> some View {
        Text(title)
            .font(AppTypography.captionSemibold)
            .foregroundStyle(AppPalette.subtleText)
            .padding(.leading, CalendarTaskRowMetrics.sideColumnWidth)
            .padding(.top, isFirst ? 4 : 16)
            .padding(.bottom, 4)
            .accessibilityAddTraits(.isHeader)
    }

    private func calendarRow(_ task: CalendarTask, showDate: Bool) -> some View {
        CalendarTaskRow(
            task: task,
            showDate: showDate,
            isHighlighted: selectedDate.map { formatTaskInputDate($0) == task.date && !task.date.isEmpty } ?? false,
            onSelectDate: {
                if let dateValue = task.dateValue {
                    selectedDate = dateValue
                }
            },
            onOpenTaskList: { onOpenTaskList?(task.taskListId) },
            onToggleComplete: {
                viewModel.completeTask(
                    task,
                    autoSort: autoSort,
                    translations: translations,
                    animated: !reduceMotion
                )
            },
            onOpenActions: {
                viewModel.clearError()
                editingTask = task
            }
        )
        .id(task.id)
        .transition(reduceMotion ? .identity : .opacity)
    }

    @ViewBuilder
    private func taskList(
        isEmpty: Bool,
        pinnedTasks: [CalendarTask],
        dateGroups: [CalendarDateGroup],
        undatedTasks: [CalendarTask]
    ) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if let calendarError = viewModel.calendarError, addSheetRequest == nil, editingTask == nil {
                AppAlert(message: calendarError)
                    .padding(.bottom, 8)
            }
            if viewModel.status == .loading && viewModel.taskLists.isEmpty {
                TaskLoadingPlaceholder()
            } else if isEmpty && viewModel.status == .error {
                AppAlert(message: translations.t("app.loadError"))
            } else if isEmpty {
                TaskStateNotice(
                    icon: "calendar",
                    titleKey: viewModel.taskLists.isEmpty ? "app.emptyState" : "app.calendarNoDatedTasks",
                    hintKey: viewModel.taskLists.isEmpty ? "app.emptyStateHint" : "app.calendarEmptyHint"
                )
            } else {
                if !pinnedTasks.isEmpty {
                    calendarGroupHeader(translations.t("pages.tasklist.pinned"), isFirst: true)
                    ForEach(pinnedTasks) { task in
                        calendarRow(task, showDate: true)
                    }
                }
                ForEach(Array(dateGroups.enumerated()), id: \.element.id) { index, group in
                    calendarGroupHeader(group.label, isFirst: pinnedTasks.isEmpty && index == 0)
                    ForEach(group.tasks) { task in
                        calendarRow(task, showDate: false)
                    }
                }
                if !undatedTasks.isEmpty {
                    calendarGroupHeader(translations.t("pages.tasklist.noDate"), isFirst: pinnedTasks.isEmpty && dateGroups.isEmpty)
                    ForEach(undatedTasks) { task in
                        calendarRow(task, showDate: false)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
