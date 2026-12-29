@preconcurrency import FirebaseAuth
@preconcurrency import FirebaseFirestore
import Foundation
import SwiftUI
import UIKit

struct ActionSheetState: Identifiable, Equatable {
    let taskId: String

    var id: String { taskId }
}

@MainActor
@Observable
final class TaskListPagerProgress {
    var value: Double = 0
    @ObservationIgnored var containerFrame: CGRect = .zero
    @ObservationIgnored var pageFrames: [String: CGRect] = [:]

    func update(taskListIds: [String], selectedId: String, isRightToLeft: Bool) {
        guard let index = taskListIds.firstIndex(of: selectedId) else { return }
        var progress = Double(index)
        if containerFrame.width > 0, let frame = pageFrames[selectedId] {
            let offset = Double((frame.minX - containerFrame.minX) / containerFrame.width)
            progress += isRightToLeft ? offset : -offset
        }
        let clamped = min(max(progress, 0), Double(max(0, taskListIds.count - 1)))
        if abs(clamped - value) > 0.001 {
            value = clamped
        }
    }
}

struct TaskListPageFrameKey: PreferenceKey {
    static let defaultValue: [String: CGRect] = [:]
    static func reduce(value: inout [String: CGRect], nextValue: () -> [String: CGRect]) {
        value.merge(nextValue()) { $1 }
    }
}

struct TaskListIndicatorRow: View {
    @EnvironmentObject var translations: Translations
    let taskLists: [TaskListDetail]
    let selectedIndex: Int
    let progress: TaskListPagerProgress
    let onSelect: (String) -> Void

    private var inactiveDotColor: Color {
        taskLists.indices.contains(selectedIndex) && taskLists[selectedIndex].background != nil
            ? AppPalette.subtleIconOnColor : AppPalette.subtleIcon
    }

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(taskLists.enumerated()), id: \.element.id) { index, taskList in
                Button {
                    onSelect(taskList.id)
                } label: {
                    Circle()
                        .fill(inactiveDotColor)
                        .frame(width: TaskListTopChromeMetrics.indicatorDotSize, height: TaskListTopChromeMetrics.indicatorDotSize)
                        .frame(width: TaskListTopChromeMetrics.indicatorPitch, height: TaskListTopChromeMetrics.indicatorHitHeight)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(
                    "\(taskList.name), \(translations.t("a11y.listPosition", ["index": "\(index + 1)", "total": "\(taskLists.count)"]))"
                )
                .accessibilityAddTraits(index == selectedIndex ? [.isSelected] : [])
            }
        }
        .overlay(alignment: .leading) {
            activeIndicator
        }
    }

    private var activeIndicator: some View {
        let base = progress.value.rounded(.down)
        let fraction = progress.value - base
        let start = base + max(0, fraction * 2 - 1)
        let end = base + min(1, fraction * 2)
        let pitch = TaskListTopChromeMetrics.indicatorPitch
        let dotSize = TaskListTopChromeMetrics.indicatorDotSize
        return Capsule()
            .fill(AppPalette.primary)
            .frame(width: dotSize + CGFloat(end - start) * pitch, height: dotSize)
            .padding(.leading, (pitch - dotSize) / 2 + CGFloat(start) * pitch)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

// ページの背景はインジケータ行の下へ届かないため、スワイプ量に合わせて移動元・移動先の 2 色に分けて描く
struct TaskListTopChromeBackground: View {
    let taskLists: [TaskListDetail]
    let progress: TaskListPagerProgress

    var body: some View {
        GeometryReader { proxy in
            let base = Int(progress.value.rounded(.down))
            let fraction = progress.value - Double(base)
            HStack(spacing: 0) {
                resolveTaskListBackgroundColor(background(at: base))
                    .frame(width: proxy.size.width * CGFloat(1 - fraction))
                resolveTaskListBackgroundColor(background(at: base + 1))
            }
        }
        .accessibilityHidden(true)
    }

    private func background(at index: Int) -> String? {
        taskLists.indices.contains(index) ? taskLists[index].background : nil
    }
}

struct TaskListTopChrome: View {
    let showsIndicator: Bool
    let taskLists: [TaskListDetail]
    let selectedIndex: Int
    let currentBackground: String?
    let progress: TaskListPagerProgress
    let onSelect: (String) -> Void

    var body: some View {
        VStack(spacing: 0) {
            if showsIndicator {
                TaskListIndicatorRow(
                    taskLists: taskLists,
                    selectedIndex: selectedIndex,
                    progress: progress,
                    onSelect: onSelect
                )
                .frame(height: TaskListTopChromeMetrics.indicatorRowHeight)
                .opacity(taskLists.count > 1 ? 1 : 0)
                .accessibilityHidden(taskLists.count <= 1)

                Spacer()
                    .frame(height: TaskListTopChromeMetrics.compactBottomSpacing)
            } else {
                Spacer()
                    .frame(height: TaskListTopChromeMetrics.regularTopSpacing)
            }
        }
        .frame(maxWidth: .infinity)
        .taskListColorScheme(currentBackground)
        .background(TaskListTopChromeBackground(taskLists: taskLists, progress: progress))
    }
}

final class PagerBackSwipeGestureRecognizer: UIPanGestureRecognizer, UIGestureRecognizerDelegate {
    weak var navigationController: UINavigationController?

    override init(target: Any?, action: Selector?) {
        super.init(target: target, action: action)
        addTarget(self, action: #selector(handlePan))
        delegate = self
    }

    @objc private func handlePan() {
        guard state == .began, let navigationController else { return }
        // iOS 26 以降はページャーの pan をこの recognizer の成立で失敗させ、指に追従する標準の content pop に戻る操作を任せる
        if #available(iOS 26.0, *), navigationController.interactiveContentPopGestureRecognizer != nil {
            DispatchQueue.main.async { [weak navigationController] in
                guard let navigationController, navigationController.transitionCoordinator == nil else { return }
                navigationController.popViewController(animated: true)
            }
            return
        }
        navigationController.popViewController(animated: true)
    }

    func gestureRecognizer(
        _ gestureRecognizer: UIGestureRecognizer,
        shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
    ) -> Bool {
        guard #available(iOS 26.0, *) else { return false }
        return otherGestureRecognizer === navigationController?.interactiveContentPopGestureRecognizer
    }

    func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        guard let scrollView = view as? UIScrollView,
            (navigationController?.viewControllers.count ?? 0) > 1,
            scrollView.effectiveUserInterfaceLayoutDirection == .leftToRight,
            scrollView.contentOffset.x <= 0.5,
            !scrollView.isDecelerating
        else { return false }
        let velocity = velocity(in: scrollView)
        return velocity.x > 0 && velocity.x > abs(velocity.y)
    }
}

struct PagerBackSwipeEnabler: UIViewRepresentable {
    final class Coordinator {
        weak var attachedScrollView: UIScrollView?
    }

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> UIView {
        let view = UIView()
        view.isUserInteractionEnabled = false
        return view
    }

    func updateUIView(_ uiView: UIView, context: Context) {
        let coordinator = context.coordinator
        DispatchQueue.main.async {
            var ancestor = uiView.superview
            while let view = ancestor {
                if let scrollView = view as? UIScrollView, scrollView.isPagingEnabled {
                    if coordinator.attachedScrollView === scrollView { return }
                    coordinator.attachedScrollView = scrollView
                    var responder: UIResponder? = uiView
                    var navigationController: UINavigationController?
                    while let current = responder, navigationController == nil {
                        navigationController = (current as? UIViewController)?.navigationController
                        responder = current.next
                    }
                    guard let navigationController, let popGesture = navigationController.interactivePopGestureRecognizer else { return }
                    let recognizers = scrollView.gestureRecognizers ?? []
                    guard !recognizers.contains(where: { $0 is PagerBackSwipeGestureRecognizer }) else { return }
                    let backSwipe = PagerBackSwipeGestureRecognizer(target: nil, action: nil)
                    backSwipe.navigationController = navigationController
                    scrollView.addGestureRecognizer(backSwipe)
                    for recognizer in recognizers where recognizer is UIPanGestureRecognizer || recognizer is UISwipeGestureRecognizer {
                        recognizer.require(toFail: popGesture)
                        recognizer.require(toFail: backSwipe)
                    }
                    return
                }
                ancestor = view.superview
            }
        }
    }
}

struct DetailPagerContent: View {
    @Binding var selectedTaskListId: String
    @FocusState private var focusedNewTaskListId: String?
    @Environment(\.layoutDirection) private var layoutDirection
    @State private var pagerProgress = TaskListPagerProgress()
    let taskLists: [TaskListDetail]
    let taskInsertPosition: String
    let autoSort: Bool
    let showsIndicator: Bool
    let ignoresSafeAreaBackground: Bool
    let onSubmitReminder: (ReminderDraft, ReminderValues) -> Void

    var body: some View {
        let reminderTaskLists = taskLists.map(\.summary)
        VStack(spacing: 0) {
            TabView(selection: $selectedTaskListId) {
                ForEach(taskLists) { taskList in
                    TaskListDetailPage(
                        taskList: taskList,
                        taskInsertPosition: taskInsertPosition,
                        autoSort: autoSort,
                        focusedNewTaskListId: $focusedNewTaskListId,
                        reminderTaskLists: reminderTaskLists,
                        onSubmitReminder: onSubmitReminder
                    )
                    .mask {
                        if showsIndicator {
                            Rectangle().ignoresSafeArea(edges: .bottom)
                        } else {
                            Rectangle().ignoresSafeArea()
                        }
                    }
                    .background(PagerBackSwipeEnabler())
                    .background(resolveTaskListBackgroundColor(taskList.background))
                    .background(
                        GeometryReader { proxy in
                            Color.clear.preference(
                                key: TaskListPageFrameKey.self,
                                value: [taskList.id: proxy.frame(in: .global)]
                            )
                        }
                    )
                    .tag(taskList.id)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .background(
                GeometryReader { proxy in
                    Color.clear
                        .onAppear {
                            pagerProgress.containerFrame = proxy.frame(in: .global)
                            updatePagerProgress()
                        }
                        .onChange(of: proxy.frame(in: .global)) { _, frame in
                            pagerProgress.containerFrame = frame
                            updatePagerProgress()
                        }
                }
            )
            .onPreferenceChange(TaskListPageFrameKey.self) { frames in
                pagerProgress.pageFrames = frames
                updatePagerProgress()
            }
            .onChange(of: selectedTaskListId) { previousTaskListId, nextTaskListId in
                if focusedNewTaskListId == previousTaskListId {
                    focusedNewTaskListId = nextTaskListId
                } else {
                    UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
                }
                updatePagerProgress()
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .safeAreaInset(edge: .top, spacing: 0) {
            TaskListTopChrome(
                showsIndicator: showsIndicator,
                taskLists: taskLists,
                selectedIndex: selectedTaskListIndex,
                currentBackground: currentTaskList?.background,
                progress: pagerProgress,
                onSelect: { selectedTaskListId = $0 }
            )
        }
        .background(backgroundView)
    }

    private func updatePagerProgress() {
        pagerProgress.update(
            taskListIds: taskLists.map(\.id),
            selectedId: selectedTaskListId,
            isRightToLeft: layoutDirection == .rightToLeft
        )
    }

    @ViewBuilder
    private var backgroundView: some View {
        let background = resolveTaskListBackgroundColor(currentTaskList?.background)
        if ignoresSafeAreaBackground {
            background.ignoresSafeArea()
        } else {
            background.ignoresSafeArea(edges: .vertical)
        }
    }

    private var currentTaskList: TaskListDetail? {
        taskLists.first(where: { $0.id == selectedTaskListId }) ?? taskLists.first
    }

    private var selectedTaskListIndex: Int {
        max(0, taskLists.firstIndex(where: { $0.id == selectedTaskListId }) ?? 0)
    }
}

struct TaskListDetailPagerBody: View {
    @EnvironmentObject var translations: Translations
    @ObservedObject var viewModel: OrderedTaskListViewModel<TaskListDetail>
    @EnvironmentObject private var settingsViewModel: SettingsViewModel
    @ObservedObject private var autoSortOverrides = AutoSortOverrideStore.shared
    let currentUserId: String?
    @Binding var selectedTaskListId: String
    let showsIndicator: Bool
    let ignoresSafeAreaBackground: Bool
    @State private var reminderNotificationError: String? = nil

    var body: some View {
        Group {
            if viewModel.status == .loading
                || (viewModel.status == .ready && viewModel.taskLists.isEmpty && !settingsViewModel.isInitialDataReady)
            {
                TaskLoadingPlaceholder(detail: true)
            } else if viewModel.status == .error {
                VStack {
                    Spacer()
                    AppAlert(message: translations.t("app.loadError"))
                        .padding(.horizontal, 16)
                    Spacer()
                }
            } else if viewModel.taskLists.isEmpty {
                TaskStateNotice(icon: "list.bullet", titleKey: "app.emptyState", hintKey: "app.emptyStateHint")
                    .frame(maxHeight: .infinity)
            } else {
                DetailPagerContent(
                    selectedTaskListId: $selectedTaskListId,
                    taskLists: viewModel.taskLists,
                    taskInsertPosition: settingsViewModel.taskInsertPosition,
                    autoSort: autoSortOverrides.value(
                        for: currentUserId,
                        fallback: settingsViewModel.settings?.autoSort ?? true
                    ),
                    showsIndicator: showsIndicator,
                    ignoresSafeAreaBackground: ignoresSafeAreaBackground,
                    onSubmitReminder: submitReminder
                )
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .reminderNotificationAlert($reminderNotificationError)
        .onAppear {
            viewModel.bind(uid: currentUserId)
        }
        .onChange(of: currentUserId) { _, nextUid in
            viewModel.bind(uid: nextUid)
        }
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
}

// 選択したリストが無ければ最初に開いたリスト、それも無ければ先頭を返す。参加直後などで一覧へまだ届いていないリストは missingTaskListId に残し、届いたら開く
private func resolveSelectedTaskListId(
    _ selectedTaskListId: String?,
    initialTaskListId: String? = nil,
    missingTaskListId: inout String?,
    taskLists: [TaskListDetail]
) -> String {
    let firstTaskListId = taskLists[0].id
    guard let selectedTaskListId, taskLists.contains(where: { $0.id == selectedTaskListId }) else {
        missingTaskListId = selectedTaskListId
        return taskLists.first(where: { $0.id == initialTaskListId })?.id ?? firstTaskListId
    }
    guard let arrivedTaskListId = missingTaskListId, taskLists.contains(where: { $0.id == arrivedTaskListId }) else {
        return selectedTaskListId
    }
    missingTaskListId = nil
    return selectedTaskListId == firstTaskListId ? arrivedTaskListId : selectedTaskListId
}

struct TaskListDetailPagerView: View {
    let initialTaskListId: String
    let currentUserId: String?
    let onSelectedTaskListChange: (String) -> Void
    @EnvironmentObject private var settingsViewModel: SettingsViewModel
    @Environment(\.dismiss) private var dismiss
    @State private var selectedTaskListId: String
    @State private var missingTaskListId: String? = nil
    @StateObject private var viewModel = OrderedTaskListViewModel<TaskListDetail>(mapper: mapTaskListDetail)

    private var hasNoTaskLists: Bool {
        viewModel.status == .ready && viewModel.taskLists.isEmpty && settingsViewModel.isInitialDataReady
    }

    private var navigationBarBackground: String? {
        viewModel.status == .loading || viewModel.status == .error
            ? nil
            : (viewModel.taskLists.first(where: { $0.id == selectedTaskListId }) ?? viewModel.taskLists.first)?.background
    }

    init(initialTaskListId: String, currentUserId: String?, onSelectedTaskListChange: @escaping (String) -> Void) {
        self.initialTaskListId = initialTaskListId
        self.currentUserId = currentUserId
        self.onSelectedTaskListChange = onSelectedTaskListChange
        _selectedTaskListId = State(initialValue: initialTaskListId)
    }

    var body: some View {
        TaskListDetailPagerBody(
            viewModel: viewModel,
            currentUserId: currentUserId,
            selectedTaskListId: $selectedTaskListId,
            showsIndicator: true,
            ignoresSafeAreaBackground: true
        )
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { TodayDateToolbarItem(isOnColoredBackground: hasTaskListBackgroundColor(navigationBarBackground)) }
        .taskListNavigationBar(
            navigationBarBackground,
            plainVisibility: .hidden
        )
        .onChange(of: selectedTaskListId, initial: true) { _, taskListId in
            if taskListId != "__initial__" { onSelectedTaskListChange(taskListId) }
        }
        .onChange(of: viewModel.taskLists) { _, taskLists in
            guard !taskLists.isEmpty else { return }

            selectedTaskListId = resolveSelectedTaskListId(
                selectedTaskListId,
                initialTaskListId: initialTaskListId,
                missingTaskListId: &missingTaskListId,
                taskLists: taskLists
            )
        }
        .onChange(of: hasNoTaskLists) { _, hasNoTaskLists in
            if hasNoTaskLists { dismiss() }
        }
    }
}

struct RegularTaskListDetailPagerView: View {
    @Binding var selectedTaskListId: String?
    let currentUserId: String?
    var onShowSidebar: (() -> Void)? = nil
    @State private var missingTaskListId: String? = nil
    @StateObject private var viewModel = OrderedTaskListViewModel<TaskListDetail>(mapper: mapTaskListDetail)

    var body: some View {
        TaskListDetailPagerBody(
            viewModel: viewModel,
            currentUserId: currentUserId,
            selectedTaskListId: Binding(
                get: { resolvedTaskListId },
                set: { selectedTaskListId = $0 }
            ),
            showsIndicator: false,
            ignoresSafeAreaBackground: false
        )
        .overlay(alignment: .topLeading) {
            if let onShowSidebar {
                SidebarShowButton(action: onShowSidebar)
                    .taskListColorScheme(viewModel.taskLists.first(where: { $0.id == resolvedTaskListId })?.background)
            }
        }
        .onChange(of: viewModel.taskLists) { _, taskLists in
            guard !taskLists.isEmpty else {
                selectedTaskListId = nil
                return
            }

            selectedTaskListId = resolveSelectedTaskListId(
                selectedTaskListId,
                missingTaskListId: &missingTaskListId,
                taskLists: taskLists
            )
        }
    }

    private var resolvedTaskListId: String {
        if let selectedTaskListId, viewModel.taskLists.contains(where: { $0.id == selectedTaskListId }) {
            return selectedTaskListId
        }
        return viewModel.taskLists.first?.id ?? ""
    }
}

struct ScrollViewAccessor: UIViewRepresentable {
    @Binding var scrollView: UIScrollView?

    func makeUIView(context: Context) -> UIView {
        let view = UIView()
        view.isUserInteractionEnabled = false
        view.frame = .zero
        return view
    }

    func updateUIView(_ uiView: UIView, context: Context) {
        guard scrollView == nil else { return }
        DispatchQueue.main.async {
            if self.scrollView == nil {
                var current = uiView.superview
                while let view = current {
                    if let sv = view as? UIScrollView {
                        self.scrollView = sv
                        return
                    }
                    current = view.superview
                }
            }
        }
    }
}

@available(iOS 18.0, *)
struct TaskLongPressDragGesture: UIGestureRecognizerRepresentable {
    let action: (UIGestureRecognizer.State, CGFloat) -> Void

    func makeUIGestureRecognizer(context: Context) -> UILongPressGestureRecognizer {
        let recognizer = UILongPressGestureRecognizer()
        recognizer.minimumPressDuration = 0.4
        recognizer.allowedTouchTypes = [NSNumber(value: UITouch.TouchType.direct.rawValue)]
        return recognizer
    }

    func handleUIGestureRecognizerAction(_ recognizer: UILongPressGestureRecognizer, context: Context) {
        action(recognizer.state, context.converter.location(in: .named("taskList")).y)
    }
}

struct RowFrameKey: PreferenceKey {
    static let defaultValue: [String: CGFloat] = [:]
    static func reduce(value: inout [String: CGFloat], nextValue: () -> [String: CGFloat]) {
        value.merge(nextValue()) { $1 }
    }
}

@MainActor
final class TaskItemHeightStore {
    var heights: [String: CGFloat] = [:]
}

final class KnownTaskIdStore {
    var ids: Set<String>? = nil
}

struct TaskRowEnterModifier: ViewModifier {
    let reduceMotion: Bool
    @State private var entered: Bool

    init(animate: Bool, reduceMotion: Bool) {
        self.reduceMotion = reduceMotion
        _entered = State(initialValue: !animate || reduceMotion)
    }

    func body(content: Content) -> some View {
        content
            .opacity(entered ? 1 : 0)
            .offset(y: entered ? 0 : -8)
            .onAppear {
                guard !entered else { return }
                if reduceMotion {
                    entered = true
                    return
                }
                DispatchQueue.main.async {
                    withAnimation(AppMotion.taskEnter) {
                        entered = true
                    }
                }
            }
            .onDisappear {
                if !entered {
                    entered = true
                }
            }
    }
}

struct TaskListDetailPage: View {
    @EnvironmentObject var translations: Translations
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.layoutDirection) private var layoutDirection
    let taskList: TaskListDetail
    let taskInsertPosition: String
    let autoSort: Bool
    let allowsTaskEditing: Bool
    let allowsTaskListDeletion: Bool
    let allowsShareCodeManagement: Bool
    let reminderTaskLists: [TaskListSummary]
    let onSubmitReminder: ((ReminderDraft, ReminderValues) -> Void)?
    @FocusState.Binding var focusedNewTaskListId: String?
    @State private var newTaskText = ""
    @State private var editingTaskId: String? = nil
    @State private var editingText: String = ""
    @State private var actionSheetState: ActionSheetState? = nil
    @EnvironmentObject private var reminders: RemindersViewModel
    @State private var reminderDraft: ReminderDraft? = nil
    @State private var pendingReminderDraft: ReminderDraft? = nil
    @State private var showDeleteCompletedAlert = false
    @State private var todayKey = formatTaskInputDate(Date())
    @State private var draggingTaskId: String? = nil
    @State private var taskDragOffset: CGFloat = 0
    @State private var taskDragStartLocationY: CGFloat? = nil
    @State private var dragOrderedTasks: [TaskSummary]? = nil
    @State private var dragStartTaskIds: [String] = []
    @State private var pendingDisplayTasks: [TaskSummary]? = nil
    @State private var pendingHistory: [String]? = nil
    @State private var taskMutationRevision = 0
    @State private var exitingTaskIds: Set<String> = []
    @State private var heldTaskIndexes: [String: Int] = [:]
    @State private var heldTaskRevision = 0
    @State private var taskItemHeightStore = TaskItemHeightStore()
    @State private var knownTaskIdStore = KnownTaskIdStore()
    @State private var taskAutoScroller = DragAutoScroller()
    @State private var taskScrollViewRef: UIScrollView? = nil
    @GestureState private var isHandleDragging = false
    private var mutationQueue: TaskListMutationQueue {
        TaskListMutationQueues.queue(for: taskList.id)
    }
    @FocusState private var isTextFieldFocused: Bool
    @ScaledMetric(relativeTo: .body) private var taskLineCenterOffset = TaskListDetailMetrics.taskLineCenterOffset
    private let db = Firestore.firestore()

    init(
        taskList: TaskListDetail,
        taskInsertPosition: String,
        autoSort: Bool,
        focusedNewTaskListId: FocusState<String?>.Binding,
        allowsTaskEditing: Bool = true,
        allowsTaskListDeletion: Bool = true,
        allowsShareCodeManagement: Bool = true,
        reminderTaskLists: [TaskListSummary] = [],
        onSubmitReminder: ((ReminderDraft, ReminderValues) -> Void)? = nil
    ) {
        self.reminderTaskLists = reminderTaskLists
        self.onSubmitReminder = onSubmitReminder
        self.taskList = taskList
        self.taskInsertPosition = taskInsertPosition
        self.autoSort = autoSort
        self.allowsTaskEditing = allowsTaskEditing
        self.allowsTaskListDeletion = allowsTaskListDeletion
        self.allowsShareCodeManagement = allowsShareCodeManagement
        self._focusedNewTaskListId = focusedNewTaskListId
    }

    private var mutedTextColor: Color {
        taskList.background == nil ? AppPalette.subtleText : AppPalette.subtleTextOnColor
    }

    private var mutedIconColor: Color {
        taskList.background == nil ? AppPalette.subtleIcon : AppPalette.subtleIconOnColor
    }

    private var isNewTaskFocused: Bool {
        focusedNewTaskListId == taskList.id
    }

    private func dismissNewTaskInputFocus() {
        if isNewTaskFocused {
            focusedNewTaskListId = nil
        }
        if isTextFieldFocused {
            isTextFieldFocused = false
        }
    }

    private var displayTasks: [TaskSummary] {
        if let dragOrderedTasks { return dragOrderedTasks }
        if let pendingDisplayTasks { return pendingDisplayTasks }
        return autoSort ? getDisplayOrderedTasks(taskList.tasks) : getOrderOrderedTasks(taskList.tasks)
    }

    private var visibleTasks: [TaskSummary] {
        holdTaskPositions(displayTasks, heldIndexes: heldTaskIndexes)
    }

    private var displayHistory: [String] {
        pendingHistory ?? taskList.history
    }

    private func holdTaskPosition(_ taskId: String) {
        if heldTaskIndexes[taskId] == nil, let index = visibleTasks.firstIndex(where: { $0.id == taskId }) {
            heldTaskIndexes[taskId] = index
        }
        heldTaskRevision += 1
        let revision = heldTaskRevision
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: completionSettleNanoseconds)
            guard heldTaskRevision == revision, !heldTaskIndexes.isEmpty else { return }
            withAnimation(reduceMotion ? .none : .spring(response: 0.22, dampingFraction: 0.86)) {
                heldTaskIndexes = [:]
            }
        }
    }

    private func checkTaskSwap() -> CGFloat {
        guard var ordered = dragOrderedTasks,
            let draggingId = draggingTaskId,
            let currentIdx = ordered.firstIndex(where: { $0.id == draggingId }),
            let currentHeight = taskItemHeightStore.heights[draggingId]
        else { return 0 }

        let spacing = TaskListDetailMetrics.taskRowGap

        if currentIdx + 1 < ordered.count {
            let nextId = ordered[currentIdx + 1].id
            let nextHeight = taskItemHeightStore.heights[nextId] ?? currentHeight
            let threshold = currentHeight / 2 + spacing + nextHeight / 2
            if canReorderTasks(ordered[currentIdx], ordered[currentIdx + 1], autoSort: autoSort),
                taskDragOffset > threshold
            {
                ordered.swapAt(currentIdx, currentIdx + 1)
                dragOrderedTasks = ordered
                let correction = -(nextHeight + spacing)
                taskDragOffset += correction
                return correction
            }
        }

        if currentIdx > 0 {
            let prevId = ordered[currentIdx - 1].id
            let prevHeight = taskItemHeightStore.heights[prevId] ?? currentHeight
            let threshold = prevHeight / 2 + spacing + currentHeight / 2
            if canReorderTasks(ordered[currentIdx], ordered[currentIdx - 1], autoSort: autoSort),
                taskDragOffset < -threshold
            {
                ordered.swapAt(currentIdx - 1, currentIdx)
                dragOrderedTasks = ordered
                let correction = prevHeight + spacing
                taskDragOffset += correction
                return correction
            }
        }

        return 0
    }

    private func updateTaskAutoScroll(fingerY: CGFloat) {
        taskAutoScroller.update(
            fingerY: fingerY,
            scrollView: taskScrollViewRef,
            isActive: { self.draggingTaskId != nil },
            onScroll: { scrolledBy in
                self.taskDragOffset += scrolledBy
                self.taskDragStartLocationY = (self.taskDragStartLocationY ?? 0) - scrolledBy
                let correction = self.checkTaskSwap()
                if correction != 0 {
                    triggerReorderFeedback()
                    self.taskDragStartLocationY = (self.taskDragStartLocationY ?? 0) - correction
                }
            }
        )
    }

    private func handleTaskDragChanged(task: TaskSummary, displayTasks: [TaskSummary], fingerY: CGFloat) {
        guard allowsTaskEditing else { return }
        if draggingTaskId == nil {
            triggerMediumImpact()
            heldTaskRevision += 1
            heldTaskIndexes = [:]
            draggingTaskId = task.id
            dragOrderedTasks = displayTasks
            dragStartTaskIds = displayTasks.map(\.id)
            taskDragStartLocationY = fingerY
        }
        guard let startY = taskDragStartLocationY else { return }
        taskDragOffset = fingerY - startY
        let correction = checkTaskSwap()
        if correction != 0 {
            triggerReorderFeedback()
            taskDragStartLocationY = startY - correction
        }
        updateTaskAutoScroll(fingerY: fingerY)
    }

    private func handleTaskDragEnded() {
        stopTaskAutoScroll()
        if let ordered = dragOrderedTasks,
            ordered.map(\.id) != dragStartTaskIds
        {
            persistTaskOrder(ordered.map(\.id))
        }
        dragOrderedTasks = nil
        dragStartTaskIds = []
        withAnimation(reduceMotion ? .none : .easeInOut(duration: 0.15)) {
            taskDragOffset = 0
        }
        taskDragStartLocationY = nil
        draggingTaskId = nil
    }

    private func stopTaskAutoScroll() {
        taskAutoScroller.stop()
    }

    private func taskText(_ task: TaskSummary) -> some View {
        StrikethroughText(
            text: task.text.isEmpty ? " " : task.text,
            font: task.pinned && !task.completed ? AppTypography.bodyBold : AppTypography.bodyMedium,
            foreground: task.completed ? mutedTextColor : Color.primary,
            strikeColor: mutedTextColor,
            isStruck: task.completed
        )
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.vertical, TaskListDetailMetrics.taskTextVerticalPadding)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func isTaskDue(_ task: TaskSummary) -> Bool {
        !task.completed && task.date <= todayKey
    }

    private func formatDateDisplay(_ dateStr: String) -> String {
        guard let date = parseTaskInputDate(dateStr) else { return dateStr }
        return calendarTaskDateLabel(date, language: translations.language)
    }

    private func taskAccessibilityText(_ task: TaskSummary) -> String {
        if !task.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return task.text
        }
        return task.date.isEmpty
            ? translations.t("pages.tasklist.noDate") : formatDateDisplay(task.date)
    }

    private func taskActionAccessibilityLabel(_ task: TaskSummary) -> String {
        let action =
            task.pinned
            ? translations.t("pages.tasklist.unpinTask")
            : ([translations.t("pages.tasklist.setDate")] + (task.date.isEmpty ? [] : [formatDateDisplay(task.date)]))
                .joined(separator: ": ")
        let text = task.text.trimmingCharacters(in: .whitespacesAndNewlines)
        return text.isEmpty ? action : "\(action), \(text)"
    }

    @ViewBuilder
    private func completionButton(_ task: TaskSummary) -> some View {
        let toggle = {
            if !task.completed && displayTasks.allSatisfy({ $0.id == task.id || $0.completed }) {
                triggerSuccessFeedback()
            } else {
                triggerLightImpact()
            }
            toggleCompletion(task)
        }

        Button(action: toggle) {
            CompletionCircle(completed: task.completed, color: mutedIconColor)
                .frame(width: TaskListDetailMetrics.completionTouchWidth, height: TaskListDetailMetrics.completionTouchHeight)
                .contentShape(
                    TaskRowHitShape(
                        leading: TaskListDetailMetrics.completionHitLeadingOutset,
                        trailing: TaskListDetailMetrics.completionHitTrailingOutset
                    )
                )
        }
        .buttonStyle(CompletionPressStyle())
        .zIndex(1)
        .disabled(!allowsTaskEditing)
        .alignmentGuide(.taskRowContentCenter) { dimensions in
            dimensions[VerticalAlignment.center]
        }
        .accessibilityRepresentation {
            Toggle(taskAccessibilityText(task), isOn: Binding(get: { task.completed }, set: { _ in toggle() }))
                .disabled(!allowsTaskEditing)
        }
    }

    private func setPendingTasks(_ tasks: [TaskSummary]) {
        withAnimation(reduceMotion ? .none : .spring(response: 0.24, dampingFraction: 0.86)) {
            pendingDisplayTasks = tasks
        }
    }

    private func updateTaskList(_ updates: [String: Any], onSuccess: @escaping () -> Void = {}) {
        taskMutationRevision += 1
        let mutationRevision = taskMutationRevision
        if let history = updates["history"] as? [String] {
            pendingHistory = history
        }
        mutationQueue.enqueue(
            { completion in
                db.collection("taskLists").document(taskList.id).updateData(updates, completion: completion)
            },
            onIdle: {
                if taskMutationRevision == mutationRevision {
                    pendingDisplayTasks = nil
                    pendingHistory = nil
                }
            })
        onSuccess()
    }

    private func performTaskMutation(
        buildNextTasks: ([TaskSummary]) -> [TaskSummary],
        additionalUpdates: [String: Any] = [:],
        onSuccess: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        let previousTasks = displayTasks
        let nextTasks = normalizeTasks(buildNextTasks(previousTasks), autoSort: autoSort)
        setPendingTasks(nextTasks)
        var updates = buildTaskUpdateData(previousTasks: previousTasks, tasks: nextTasks)
        for (key, value) in additionalUpdates { updates[key] = value }
        updateTaskList(updates, onSuccess: onSuccess)
    }

    private func deleteTaskList() {
        guard !removingList, let user = Auth.auth().currentUser else { return }
        removingList = true
        removeListError = nil
        let uid = user.uid
        Task {
            do {
                let taskListOrderRef = self.db.collection("taskListOrder").document(uid)
                let taskListRef = self.db.collection("taskLists").document(taskList.id)
                let orderSnapshot = try await cacheFirstDocument(taskListOrderRef)
                let taskListSnapshot: DocumentSnapshot?
                do {
                    taskListSnapshot = try await cacheFirstDocument(taskListRef)
                } catch  where isPermissionDenied(error) {
                    taskListSnapshot = nil
                }
                guard orderSnapshot.exists,
                    let orderData = orderSnapshot.data(),
                    orderData[taskList.id] != nil
                else {
                    await MainActor.run {
                        removingList = false
                        removeListError = translations.t("common.error")
                    }
                    return
                }

                let batch: WriteBatch
                if let taskListSnapshot, taskListSnapshot.exists,
                    stringArray(taskListSnapshot.data()?["memberKeys"])?.contains(memberKey(uid: uid)) == true
                {
                    batch = try makeTaskListMembershipRemovalBatch(
                        db: db,
                        taskListOrderRef: taskListOrderRef,
                        taskListId: taskList.id,
                        taskListSnapshot: taskListSnapshot
                    )
                } else {
                    batch = db.batch()
                    batch.updateData([taskList.id: FieldValue.delete(), "updatedAt": nowMillis()], forDocument: taskListOrderRef)
                    if taskListSnapshot?.exists == false {
                        batch.deleteDocument(taskListRef.collection("members").document(uid))
                    }
                }
                commitReportingFailure(batch)

                await MainActor.run {
                    TaskListMutationQueues.remove(for: taskList.id)
                    logAppEvent("task_list_delete")
                    showDeleteListAlert = false
                    showEditSheet = false
                    removingList = false
                }
            } catch {
                await MainActor.run {
                    removeListError = translations.t("common.error")
                    removingList = false
                }
            }
        }
    }

    @State private var showEditSheet = false
    @State private var editName = ""
    @State private var editBackground: String? = nil
    @State private var showShareSheet = false
    @ObservedObject private var networkStatus = NetworkStatus.shared
    @State private var currentShareCode: String? = nil
    @State private var generatingShareCode = false
    @State private var removingShareCode = false
    @State private var removingList = false
    @State private var removeListError: String? = nil
    @State private var showDeleteListAlert = false
    @State private var shareCopyRevision = 0
    @State private var shareError: String? = nil
    @State private var isHistoryPopoverPresented = false
    @State private var highlightedHistoryOption: String? = nil
    @AccessibilityFocusState private var focusedTaskTextId: String?

    private var historyOptions: [String] {
        let input = newTaskText.trimmingCharacters(in: .whitespacesAndNewlines)
        if input.count < 2 { return [] }
        let inputLower = input.lowercased()
        var seen = Set<String>()
        var options: [String] = []
        for candidate in displayHistory {
            let option = candidate.trimmingCharacters(in: .whitespacesAndNewlines)
            if option.isEmpty { continue }
            let optionLower = option.lowercased()
            if optionLower == inputLower || !optionLower.contains(inputLower) || seen.contains(optionLower) {
                continue
            }
            seen.insert(optionLower)
            options.append(option)
            if options.count >= 20 { break }
        }
        return options
    }

    private func syncHistoryPopover() {
        isHistoryPopoverPresented = isNewTaskFocused && !historyOptions.isEmpty
        highlightedHistoryOption = nil
    }

    // 変換中の矢印キー・Escape は IME の操作なので、候補の操作に使わない
    private var isComposingText: Bool {
        func firstResponder(in view: UIView) -> UIView? {
            view.isFirstResponder ? view : view.subviews.lazy.compactMap(firstResponder).first
        }
        let input = taskScrollViewRef.flatMap(firstResponder) as? any UITextInput
        return input?.markedTextRange != nil
    }

    private func handleHistoryKeyPress(_ key: KeyEquivalent) -> KeyPress.Result {
        let options = historyOptions
        guard isHistoryPopoverPresented, !options.isEmpty, !isComposingText else { return .ignored }
        let index = highlightedHistoryOption.flatMap(options.firstIndex) ?? -1
        switch key {
        case .downArrow:
            highlightedHistoryOption = options[min(index + 1, options.count - 1)]
        case .upArrow:
            highlightedHistoryOption = index > 0 ? options[index - 1] : nil
        default:
            highlightedHistoryOption = nil
            isHistoryPopoverPresented = false
        }
        if let highlightedHistoryOption { announce(highlightedHistoryOption) }
        return .handled
    }

    private func submitNewTask() {
        if let highlightedHistoryOption {
            submitHistoryOption(highlightedHistoryOption)
        } else {
            addTask()
        }
    }

    private func submitHistoryOption(_ option: String) {
        newTaskText = option
        isHistoryPopoverPresented = false
        addTask()
    }

    @ViewBuilder
    private func taskRowsSection(displayTasks: [TaskSummary], displayTaskIds: [String]) -> some View {
        if displayTasks.isEmpty {
            TaskStateNotice(
                icon: "plus",
                titleKey: "pages.tasklist.noTasks",
                hintKey: allowsTaskEditing ? "pages.tasklist.noTasksHint" : nil,
                color: mutedTextColor
            )
        } else {
            let visibleTasks = holdTaskPositions(displayTasks, heldIndexes: heldTaskIndexes)
            let visibleTaskIds = visibleTasks.map(\.id)
            let knownIds = knownTaskIdStore.ids
            let displayTaskIndexes = Dictionary(
                uniqueKeysWithValues: displayTasks.enumerated().map { ($0.element.id, $0.offset) })
            LazyVStack(spacing: TaskListDetailMetrics.taskRowGap) {
                ForEach(visibleTasks) { task in
                    taskRow(
                        task,
                        displayTasks: displayTasks,
                        displayTaskIds: displayTaskIds,
                        displayTaskIndexes: displayTaskIndexes,
                        animateEnter: knownIds.map { !$0.contains(task.id) } ?? false
                    )
                }
            }
            .animation(
                draggingTaskId == nil && !reduceMotion ? .spring(response: 0.24, dampingFraction: 0.86) : nil,
                value: visibleTaskIds
            )
            if displayTasks.allSatisfy(\.completed) {
                AllTasksCompletedNotice(color: mutedTextColor)
                    .transition(reduceMotion ? .identity : .opacity.combined(with: .scale(scale: 0.98)))
            }
        }
    }

    private func taskRow(
        _ task: TaskSummary,
        displayTasks: [TaskSummary],
        displayTaskIds: [String],
        displayTaskIndexes: [String: Int],
        animateEnter: Bool
    ) -> some View {
        HStack(alignment: .taskRowContentCenter, spacing: TaskListDetailMetrics.taskRowSpacing) {
            if allowsTaskEditing {
                DragHandleIcon()
                    .foregroundStyle(mutedIconColor)
                    .frame(width: TaskListDetailMetrics.dragTouchWidth, height: TaskListDetailMetrics.dragTouchHeight)
                    .alignmentGuide(.taskRowContentCenter) { dimensions in
                        dimensions[VerticalAlignment.center]
                    }
                    .contentShape(
                        TaskRowHitShape(
                            leading: TaskListDetailMetrics.dragHitLeadingOutset,
                            trailing: TaskListDetailMetrics.dragHitTrailingOutset
                        )
                    )
                    .accessibilityLabel("\(translations.t("app.dragHint")), \(taskAccessibilityText(task))")
                    .accessibilityActions {
                        if let index = displayTaskIndexes[task.id],
                            index > 0,
                            canReorderTasks(task, displayTasks[index - 1], autoSort: autoSort)
                        {
                            Button(translations.t("a11y.moveUp")) { moveTask(task, by: -1) }
                        }
                        if let index = displayTaskIndexes[task.id],
                            index + 1 < displayTasks.count,
                            canReorderTasks(task, displayTasks[index + 1], autoSort: autoSort)
                        {
                            Button(translations.t("a11y.moveDown")) { moveTask(task, by: 1) }
                        }
                    }
                    .focusable()
                    .onKeyPress(keys: [.upArrow, .downArrow]) { press in
                        guard press.modifiers.contains(.option) else { return .ignored }
                        moveTask(task, by: press.key == .upArrow ? -1 : 1)
                        return .handled
                    }
                    .gesture(
                        DragGesture(minimumDistance: 2, coordinateSpace: .named("taskList"))
                            .updating($isHandleDragging) { _, state, _ in
                                state = true
                            }
                            .onChanged { value in
                                handleTaskDragChanged(task: task, displayTasks: displayTasks, fingerY: value.location.y)
                            }
                            .onEnded { _ in
                                handleTaskDragEnded()
                            }
                    )
                    .onChange(of: isHandleDragging) { _, active in
                        if !active, draggingTaskId == task.id {
                            handleTaskDragEnded()
                        }
                    }
            }

            completionButton(task)

            VStack(alignment: .leading, spacing: 0) {
                if !task.date.isEmpty {
                    HStack(spacing: 4) {
                        Text(formatDateDisplay(task.date))
                        if onSubmitReminder != nil { ReminderBell(reminder: reminders.byTask["\(taskList.id):\(task.id)"]) }
                    }
                    .font(isTaskDue(task) ? AppTypography.captionSemibold : AppTypography.caption)
                    .foregroundStyle(isTaskDue(task) ? Color.primary : mutedTextColor)
                    .padding(.bottom, TaskListDetailMetrics.taskDateBottomSpacing)
                }

                Group {
                    if editingTaskId == task.id {
                        TextField("", text: $editingText, axis: .vertical)
                            .focused($isTextFieldFocused)
                            .accessibilityLabel(translations.t("a11y.editTask"))
                            .submitLabel(.done)
                            .onSubmit {
                                commitEdit(task)
                                returnAccessibilityFocus(to: task)
                            }
                            .onChange(of: editingText) { _, text in
                                guard text.contains("\n") else { return }
                                editingText = text.replacingOccurrences(of: "\n", with: "")
                                commitEdit(task)
                                returnAccessibilityFocus(to: task)
                            }
                            .onKeyPress(.escape) {
                                editingTaskId = nil
                                isTextFieldFocused = false
                                returnAccessibilityFocus(to: task)
                                return .handled
                            }
                            .font(task.pinned && !task.completed ? AppTypography.bodyBold : AppTypography.bodyMedium)
                            .padding(.vertical, TaskListDetailMetrics.taskTextVerticalPadding)
                    } else if #available(iOS 18.0, *), allowsTaskEditing {
                        taskText(task)
                            .frame(minHeight: TaskListDetailMetrics.taskContentHeight)
                            .contentShape(Rectangle())
                            .onTapGesture { startEdit(task) }
                            .gesture(
                                TaskLongPressDragGesture { state, fingerY in
                                    switch state {
                                    case .began, .changed:
                                        handleTaskDragChanged(task: task, displayTasks: displayTasks, fingerY: fingerY)
                                    case .ended, .cancelled, .failed:
                                        handleTaskDragEnded()
                                    default:
                                        break
                                    }
                                }
                            )
                            .accessibilityElement()
                            .accessibilityAddTraits(.isButton)
                            .accessibilityLabel("\(translations.t("a11y.editTask")), \(taskAccessibilityText(task))")
                            .accessibilityAction { startEdit(task) }
                            .accessibilityFocused($focusedTaskTextId, equals: task.id)
                    } else {
                        Button {
                            startEdit(task)
                        } label: {
                            taskText(task)
                        }
                        .buttonStyle(.plain)
                        .disabled(!allowsTaskEditing)
                        .accessibilityLabel("\(translations.t("a11y.editTask")), \(taskAccessibilityText(task))")
                        .accessibilityFocused($focusedTaskTextId, equals: task.id)
                    }
                }
                .frame(maxWidth: .infinity, minHeight: TaskListDetailMetrics.taskContentHeight, alignment: .leading)
                .alignmentGuide(.taskRowContentCenter) { [taskLineCenterOffset] dimensions in
                    dimensions[.firstTextBaseline] - taskLineCenterOffset
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            Button {
                openTaskActionSheet(task)
            } label: {
                Image(systemName: task.pinned ? "pin.fill" : "calendar")
                    .appIconFont(size: TaskListDetailMetrics.trailingDateIconSize, weight: .medium)
                    .foregroundStyle(mutedIconColor)
                    .contentTransition(reduceMotion ? .identity : .symbolEffect(.replace))
                    .animation(reduceMotion ? nil : .easeInOut(duration: 0.2), value: task.pinned)
                    .frame(width: TaskListDetailMetrics.trailingDateButtonWidth, height: TaskListDetailMetrics.trailingDateButtonHeight)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(!allowsTaskEditing)
            .padding(.trailing, -TaskListDetailMetrics.edgeActionOverhang)
            .alignmentGuide(.taskRowContentCenter) { dimensions in
                dimensions[VerticalAlignment.center]
            }
            .accessibilityLabel(taskActionAccessibilityLabel(task))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, TaskListDetailMetrics.taskRowVerticalPadding)
        .offset(y: draggingTaskId == task.id ? taskDragOffset : 0)
        .zIndex(draggingTaskId == task.id ? 1 : 0)
        .opacity(
            (draggingTaskId == task.id ? 0.8 : 1.0)
                * (exitingTaskIds.contains(task.id) ? 0 : 1)
        )
        .scaleEffect(draggingTaskId == task.id && !reduceMotion ? 1.03 : 1.0)
        .animation(
            draggingTaskId == task.id || reduceMotion ? nil : .spring(response: 0.22, dampingFraction: 0.86),
            value: displayTaskIds
        )
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.18), value: task.completed)
        .animation(reduceMotion ? nil : .easeOut(duration: 0.12), value: exitingTaskIds.contains(task.id))
        .background(
            GeometryReader { geo in
                Color.clear.preference(
                    key: RowFrameKey.self,
                    value: [task.id: geo.size.height]
                )
            }
        )
        .simultaneousGesture(
            TapGesture().onEnded {
                dismissNewTaskInputFocus()
            }
        )
        .modifier(TaskRowEnterModifier(animate: animateEnter, reduceMotion: reduceMotion))
        .transition(
            reduceMotion
                ? .identity
                : .asymmetric(
                    insertion: .identity,
                    removal: .opacity.animation(.easeOut(duration: 0.12))
                )
        )
    }

    var body: some View {
        let displayTasks = self.displayTasks
        let displayTaskIds = displayTasks.map(\.id)
        return ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                ScrollViewAccessor(scrollView: $taskScrollViewRef)
                    .frame(width: 0, height: 0)

                VStack(alignment: .leading, spacing: TaskListDetailMetrics.sectionSpacing) {
                    HStack(spacing: 12) {
                        Text(taskList.name)
                            .font(AppTypography.sectionTitle)
                            .fixedSize(horizontal: false, vertical: true)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .accessibilityAddTraits(.isHeader)
                        HStack(spacing: 0) {
                            if allowsTaskEditing {
                                headerIconButton("pencil", label: translations.t("taskList.editDetails")) {
                                    editName = taskList.name
                                    editBackground = taskList.background
                                    removeListError = nil
                                    showEditSheet = true
                                }
                            }
                            if allowsShareCodeManagement {
                                headerIconButton("square.and.arrow.up", label: translations.t("taskList.share")) {
                                    currentShareCode = taskList.shareCode.flatMap(normalizedShareCode)
                                    shareCopyRevision = 0
                                    shareError = nil
                                    showShareSheet = true
                                }
                            }
                        }
                        .padding(.trailing, -TaskListDetailMetrics.edgeActionOverhang)
                    }
                    .frame(minHeight: TaskListDetailMetrics.headerMinHeight)
                    .simultaneousGesture(
                        TapGesture().onEnded {
                            dismissNewTaskInputFocus()
                        }
                    )

                    if allowsTaskEditing {
                        newTaskInput

                        if !displayTasks.isEmpty {
                            taskToolbar(displayTasks: displayTasks)
                                .padding(.top, TaskListDetailMetrics.toolbarTopOverlap)
                                .padding(.bottom, TaskListDetailMetrics.toolbarBottomOverlap)
                                .simultaneousGesture(
                                    TapGesture().onEnded {
                                        dismissNewTaskInputFocus()
                                    }
                                )
                        }
                    }
                }
                .padding(.bottom, TaskListDetailMetrics.sectionSpacing)

                taskRowsSection(displayTasks: displayTasks, displayTaskIds: displayTaskIds)
            }
            .frame(maxWidth: AppMetrics.taskColumnMaxWidth, alignment: .leading)
            .frame(maxWidth: .infinity, alignment: .top)
            .padding(.horizontal, TaskListDetailMetrics.contentHorizontalPadding)
            .padding(.bottom, TaskListDetailMetrics.contentBottomPadding)
        }
        .coordinateSpace(name: "taskList")
        .background(
            Color.clear
                .contentShape(Rectangle())
                .onTapGesture {
                    dismissNewTaskInputFocus()
                }
        )
        .onPreferenceChange(RowFrameKey.self) { heights in
            taskItemHeightStore.heights = heights
        }
        .onDisappear {
            taskAutoScroller.stop()
            if draggingTaskId != nil {
                handleTaskDragEnded()
            }
        }
        .onChange(of: isTextFieldFocused) { _, focused in
            guard !focused,
                let taskId = editingTaskId,
                let task = displayTasks.first(where: { $0.id == taskId })
            else { return }
            commitEdit(task)
        }
        .onChange(of: displayTaskIds, initial: true) { _, ids in
            knownTaskIdStore.ids = Set(ids)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .taskListColorScheme(taskList.background)
        .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged).receive(on: RunLoop.main)) { _ in
            todayKey = formatTaskInputDate(Date())
        }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willEnterForegroundNotification)) { _ in
            todayKey = formatTaskInputDate(Date())
        }
        .alert(translations.t("pages.tasklist.deleteCompletedConfirmTitle"), isPresented: $showDeleteCompletedAlert) {
            Button(translations.t("auth.button.delete"), role: .destructive) { confirmDeleteCompleted() }
            Button(translations.t("common.cancel"), role: .cancel) {}
        } message: {
            Text(
                translations.t(
                    "pages.tasklist.deleteCompletedConfirm",
                    ["count": "\(displayTasks.filter { $0.completed }.count)"]
                )
            )
        }
        .sheet(isPresented: $showEditSheet) {
            editSheet
        }
        .sheet(
            item: $actionSheetState,
            onDismiss: {
                reminderDraft = pendingReminderDraft
                pendingReminderDraft = nil
            }
        ) { actionState in
            taskActionSheet(actionState)
        }
        .sheet(item: $reminderDraft) { draft in
            ReminderEditorSheet(
                reminder: draft.reminder,
                draft: draft,
                taskLists: reminderTaskLists,
                onSubmit: { values in
                    onSubmitReminder?(draft, values)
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
        .sheet(isPresented: $showShareSheet) {
            shareSheet
        }
    }

    private func headerIconButton(_ systemName: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: systemName)
                .appIconFont(size: TaskListDetailMetrics.headerIconSize, weight: .medium)
                .foregroundStyle(.primary)
        }
        .buttonStyle(AppIconButtonStyle(size: TaskListDetailMetrics.headerIconButtonSize))
        .accessibilityLabel(label)
    }

    private var trimmedNewTaskText: String {
        newTaskText.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private var newTaskInput: some View {
        TextField(
            "",
            text: $newTaskText,
            prompt: Text(translations.t("pages.tasklist.addTaskPlaceholder")).foregroundStyle(AppPalette.placeholder),
            axis: .vertical
        )
        .lineLimit(1)
        .accessibilityLabel(translations.t("pages.tasklist.addTaskPlaceholder"))
        .focused($focusedNewTaskListId, equals: taskList.id)
        .onSubmit {
            submitNewTask()
            DispatchQueue.main.async { focusedNewTaskListId = taskList.id }
        }
        .onChange(of: focusedNewTaskListId) { _, _ in
            syncHistoryPopover()
        }
        .onKeyPress(keys: [.upArrow, .downArrow, .escape]) { press in
            handleHistoryKeyPress(press.key)
        }
        .onChange(of: newTaskText) { _, text in
            guard text.contains("\n") else {
                syncHistoryPopover()
                return
            }
            newTaskText = text.replacingOccurrences(of: "\n", with: "")
            submitNewTask()
        }
        .font(AppTypography.body)
        .padding(.leading, TaskListDetailMetrics.inputHorizontalPadding)
        .padding(.trailing, AppMetrics.controlHeight + 4)
        .padding(.vertical, TaskListDetailMetrics.inputVerticalPadding)
        .frame(minHeight: AppMetrics.controlHeight)
        .background(
            AppPalette.cardSurface.opacity(TaskListDetailMetrics.inputBackgroundOpacity),
            in: RoundedRectangle(cornerRadius: TaskListDetailMetrics.inputCornerRadius, style: .continuous)
        )
        .overlay(
            RoundedRectangle(cornerRadius: TaskListDetailMetrics.inputCornerRadius, style: .continuous)
                .strokeBorder(
                    taskList.background != nil ? AppPalette.inputBorderOnColor : AppPalette.inputBorder,
                    lineWidth: TaskListDetailMetrics.inputBorderWidth
                )
        )
        .overlay(alignment: .trailing) {
            Button {
                addTask()
            } label: {
                Image(systemName: "paperplane.fill")
                    .appIconFont(size: TaskListDetailMetrics.addActionIconSize - 2, weight: .medium)
                    .rotationEffect(.degrees(45))
                    .flipsForRightToLeftLayoutDirection(true)
                    .foregroundStyle(.primary)
            }
            .buttonStyle(AppIconButtonStyle())
            .padding(.trailing, 2)
            .opacity(trimmedNewTaskText.isEmpty ? 0 : 1)
            .scaleEffect(trimmedNewTaskText.isEmpty && !reduceMotion ? 0.6 : 1)
            .rotationEffect(.degrees(trimmedNewTaskText.isEmpty && !reduceMotion ? (layoutDirection == .rightToLeft ? 30 : -30) : 0))
            .disabled(trimmedNewTaskText.isEmpty)
            .animation(reduceMotion ? nil : AppMotion.release, value: trimmedNewTaskText.isEmpty)
            .accessibilityLabel(translations.t("common.add"))
            .accessibilityHidden(trimmedNewTaskText.isEmpty)
        }
        .popover(isPresented: $isHistoryPopoverPresented) {
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(historyOptions, id: \.self) { option in
                        Button {
                            submitHistoryOption(option)
                        } label: {
                            Text(option)
                                .font(AppTypography.subheadline)
                                .foregroundStyle(.primary)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 10)
                                .background(
                                    option == highlightedHistoryOption ? AppPalette.rowActive : Color.clear,
                                    in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                                )
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(option == highlightedHistoryOption ? [.isSelected] : [])
                    }
                }
                .scrollTargetLayout()
                .padding(4)
            }
            .scrollPosition(id: Binding(get: { highlightedHistoryOption }, set: { _ in }))
            .accessibilityElement(children: .contain)
            .accessibilityLabel(translations.t("a11y.suggestions"))
            .frame(minWidth: 280, maxWidth: 420, maxHeight: 220, alignment: .topLeading)
            .presentationCompactAdaptation(.popover)
            .environment(\.colorScheme, colorScheme)
        }
    }

    private func taskToolbar(displayTasks: [TaskSummary]) -> some View {
        let hasColoredBackground = taskList.background != nil
        return HStack(spacing: 8) {
            Button {
                handleSortTasks()
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "line.3.horizontal.decrease")
                        .accessibilityHidden(true)
                        .appIconFont(size: TaskListDetailMetrics.toolbarIconSize, weight: .medium)
                        .frame(width: TaskListDetailMetrics.toolbarIconSlot, height: TaskListDetailMetrics.toolbarIconSlot)
                    Text(translations.t("pages.tasklist.sort"))
                }
            }
            .buttonStyle(TaskToolbarButtonStyle(hasColoredBackground: hasColoredBackground))
            .disabled(autoSort || displayTasks.count < 2)

            Spacer(minLength: 8)

            Button {
                showDeleteCompletedAlert = true
            } label: {
                HStack(spacing: 6) {
                    Text(translations.t("pages.tasklist.deleteCompleted"))
                    Image(systemName: "trash")
                        .accessibilityHidden(true)
                        .appIconFont(size: TaskListDetailMetrics.toolbarIconSize, weight: .medium)
                        .frame(width: TaskListDetailMetrics.toolbarIconSlot, height: TaskListDetailMetrics.toolbarIconSlot)
                }
            }
            .buttonStyle(TaskToolbarButtonStyle(hasColoredBackground: hasColoredBackground))
            .disabled(displayTasks.allSatisfy { !$0.completed })
        }
    }

    private func saveTaskListDetails() {
        let trimmed = editName.trimmingCharacters(in: .whitespaces)
        guard !trimmed.isEmpty else { return }
        var updates: [String: Any] = ["updatedAt": nowMillis()]
        if trimmed != taskList.name {
            updates["name"] = trimmed
        }
        if editBackground != taskList.background {
            updates["background"] = editBackground ?? NSNull()
        }
        guard updates.count > 1 else {
            showEditSheet = false
            return
        }
        removeListError = nil
        mutationQueue.enqueue(
            { completion in
                db.collection("taskLists").document(taskList.id).updateData(updates, completion: completion)
            },
            onError: {
                logException(operation: "task_list_update", errorCategory: "write_failed")
            })
        showEditSheet = false
    }

    private var editSheet: some View {
        AppDialog(
            title: translations.t("taskList.editTitle"),
            cancel: AppDialogAction(title: translations.t("common.cancel")) { showEditSheet = false },
            confirm: AppDialogAction(
                title: translations.t("taskList.save"),
                disabled: editName.trimmingCharacters(in: .whitespaces).isEmpty || removingList
            ) { saveTaskListDetails() }
        ) {
            VStack(alignment: .leading, spacing: 20) {
                if let removeListError {
                    AppAlert(message: removeListError)
                }
                AppFormField(label: translations.t("app.taskListName")) {
                    TextField(
                        "",
                        text: $editName,
                        prompt: Text(translations.t("app.taskListNamePlaceholder")).foregroundStyle(AppPalette.placeholder)
                    )
                    .accessibilityLabel(translations.t("app.taskListName"))
                    .submitLabel(.done)
                    .onSubmit(saveTaskListDetails)
                    .appField()
                }
                AppFormField(label: translations.t("taskList.selectColor")) {
                    TaskListColorPicker(selected: editBackground) { editBackground = $0 }
                }
                if allowsTaskListDeletion {
                    Button(removingList ? translations.t("common.deleting") : translations.t("taskList.deleteList")) {
                        showDeleteListAlert = true
                    }
                    .buttonStyle(AppButtonStyle(variant: .danger))
                    .disabled(removingList)
                    .padding(.leading, -12)
                }
            }
        }
        .alert(translations.t("taskList.deleteListConfirm.title"), isPresented: $showDeleteListAlert) {
            Button(removingList ? translations.t("common.deleting") : translations.t("auth.button.delete"), role: .destructive) {
                deleteTaskList()
            }
            .disabled(removingList)
            Button(translations.t("common.cancel"), role: .cancel) {}
        } message: {
            Text(translations.t("taskList.deleteListConfirm.message"))
        }
    }

    @ViewBuilder
    private func taskActionSheet(_ actionState: ActionSheetState) -> some View {
        if let task = displayTasks.first(where: { $0.id == actionState.taskId }) {
            let trimmedText = task.text.trimmingCharacters(in: .whitespacesAndNewlines)
            VStack(alignment: .leading, spacing: 12) {
                AppActionSheetHeader(title: trimmedText.isEmpty ? translations.t("pages.tasklist.setDate") : trimmedText) {
                    actionSheetState = nil
                }
                HStack(spacing: 8) {
                    Button(translations.t("pages.tasklist.clearDate")) {
                        commitDate(task, dateStr: "") { actionSheetState = nil }
                    }
                    .buttonStyle(AppButtonStyle(variant: .ghost))
                    .disabled(task.date.isEmpty)
                    .padding(.leading, -12)

                    Spacer(minLength: 8)

                    PinToggleButton(pinned: task.pinned) {
                        togglePinned(task) { actionSheetState = nil }
                    }
                }
                SheetCalendar(selectedDate: parseTaskInputDate(task.date)) { date in
                    commitDate(task, dateStr: date.map { formatTaskInputDate($0) } ?? "") { actionSheetState = nil }
                }
                if onSubmitReminder != nil {
                    let key = "\(taskList.id):\(task.id)"
                    let reminder = reminders.byTask[key]
                    AddReminderButton(editing: reminder != nil) {
                        pendingReminderDraft = ReminderDraft(sourceTaskKey: key, reminder: reminder, text: trimmedText, date: task.date)
                        actionSheetState = nil
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 12)
            .padding(.bottom, 24)
            .modifier(FittedSheetModifier())
            .accessibilityElement(children: .contain)
            .accessibilityLabel(translations.t("pages.tasklist.setDate"))
        }
    }

    private var shareSheet: some View {
        AppDialog(
            title: translations.t("taskList.shareTitle"),
            description: translations.t("taskList.shareDescription"),
            cancel: AppDialogAction(title: translations.t("common.close"), disabled: generatingShareCode || removingShareCode) {
                showShareSheet = false
            },
            confirm: currentShareCode == nil
                ? AppDialogAction(
                    title: generatingShareCode ? translations.t("common.loading") : translations.t("taskList.generateShare"),
                    disabled: generatingShareCode || !networkStatus.isOnline
                ) {
                    Task {
                        generatingShareCode = true
                        shareError = nil
                        do {
                            let code = try await generateShareCode(taskListId: taskList.id)
                            logAppEvent("share_code_generate")
                            currentShareCode = code
                        } catch {
                            shareError = translations.t("common.error")
                        }
                        generatingShareCode = false
                    }
                } : nil
        ) {
            VStack(alignment: .leading, spacing: 16) {
                if let shareError {
                    AppAlert(message: shareError)
                }
                if !networkStatus.isOnline {
                    ConnectionRequiredNote()
                }
                if let code = currentShareCode {
                    if let qrCode = shareQRCodeImage(code) {
                        VStack(spacing: 8) {
                            Text(translations.t("taskList.shareQrCode"))
                                .font(AppTypography.subheadlineMedium)
                                .foregroundStyle(AppPalette.mutedText)
                            Image(uiImage: qrCode)
                                .interpolation(.none)
                                .resizable()
                                .scaledToFit()
                                .frame(width: 192, height: 192)
                                .padding(12)
                                .background(Color.white)
                                .clipShape(RoundedRectangle(cornerRadius: 12))
                                .accessibilityLabel(translations.t("taskList.shareQrCode"))
                        }
                        .frame(maxWidth: .infinity)
                    }
                    AppFormField(label: translations.t("taskList.shareCode")) {
                        HStack(spacing: 8) {
                            Text(code)
                                .textSelection(.enabled)
                                .appField(monospaced: true)
                            Button(shareCopyRevision > 0 ? translations.t("common.copied") : translations.t("common.copy")) {
                                UIPasteboard.general.string = shareCodeURLString(code)
                                shareCopyRevision += 1
                                announce(translations.t("common.copied"))
                            }
                            .buttonStyle(AppButtonStyle(variant: .secondary))
                        }
                    }
                    Button(removingShareCode ? translations.t("common.deleting") : translations.t("taskList.removeShare")) {
                        Task {
                            removingShareCode = true
                            shareError = nil
                            do {
                                try await removeShareCode(taskListId: taskList.id)
                                logAppEvent("share_code_remove")
                                currentShareCode = nil
                            } catch {
                                shareError = translations.t("common.error")
                            }
                            removingShareCode = false
                        }
                    }
                    .buttonStyle(AppButtonStyle(variant: .danger))
                    .disabled(removingShareCode || !networkStatus.isOnline)
                    .padding(.leading, -12)
                }
            }
        }
        .task(id: shareCopyRevision) {
            guard shareCopyRevision > 0 else { return }
            do {
                try await Task.sleep(for: .seconds(2))
            } catch {
                return
            }
            shareCopyRevision = 0
        }
        .onChange(of: currentShareCode) { _, _ in shareCopyRevision = 0 }
        .onDisappear { shareCopyRevision = 0 }
    }

    private func toggleCompletion(_ task: TaskSummary) {
        logAppEvent("task_update", ["fields": "completed"])
        if autoSort {
            holdTaskPosition(task.id)
        }
        performTaskMutation(
            buildNextTasks: { currentTasks in
                currentTasks.map { current in
                    current.id == task.id ? current.updating(completed: !current.completed) : current
                }
            }
        )
    }

    private func returnAccessibilityFocus(to task: TaskSummary) {
        DispatchQueue.main.async { focusedTaskTextId = task.id }
    }

    private func startEdit(_ task: TaskSummary) {
        guard allowsTaskEditing else { return }
        if let currentId = editingTaskId, currentId != task.id,
            let currentTask = displayTasks.first(where: { $0.id == currentId })
        {
            commitEdit(currentTask)
        }
        editingTaskId = task.id
        editingText = task.text
        isTextFieldFocused = true
    }

    private func commitEdit(_ task: TaskSummary) {
        guard editingTaskId == task.id else { return }
        if editingText.trimmingCharacters(in: .whitespacesAndNewlines) == task.text {
            editingTaskId = nil
            return
        }
        let resolved = resolveTaskInput(editingText, translations: translations, currentTask: task)
        let textChanged = resolved.text != task.text
        let dateChanged = resolved.date != task.date
        let pinnedChanged = resolved.pinnedChanged
        editingTaskId = nil
        guard textChanged || dateChanged || pinnedChanged else { return }
        let changedFields = [textChanged ? "text" : nil, dateChanged ? "date" : nil, pinnedChanged ? "pinned" : nil]
            .compactMap { $0 }
            .joined(separator: ",")
        logAppEvent("task_update", ["fields": changedFields])
        performTaskMutation(
            buildNextTasks: { currentTasks in
                currentTasks.map { current in
                    current.id == task.id
                        ? current.updating(
                            text: resolved.text,
                            date: resolved.date,
                            pinned: pinnedChanged ? true : nil
                        )
                        : current
                }
            },
            additionalUpdates: textChanged
                ? [
                    "history": buildHistory(
                        newText: resolved.text,
                        history: displayHistory,
                        oldText: task.text
                    )
                ]
                : [:]
        )
    }

    private func openTaskActionSheet(_ task: TaskSummary) {
        actionSheetState = ActionSheetState(
            taskId: task.id
        )
    }

    private func commitDate(_ task: TaskSummary, dateStr: String, onSuccess: @escaping @MainActor @Sendable () -> Void = {}) {
        logAppEvent("task_update", ["fields": "date"])
        performTaskMutation(
            buildNextTasks: { currentTasks in
                currentTasks.map { current in
                    current.id == task.id ? current.updating(date: dateStr) : current
                }
            },
            onSuccess: onSuccess
        )
    }

    private func togglePinned(_ task: TaskSummary, onSuccess: @escaping @MainActor @Sendable () -> Void = {}) {
        logAppEvent("task_update", ["fields": "pinned"])
        let currentPinned = displayTasks.first(where: { $0.id == task.id })?.pinned ?? task.pinned
        let nextPinned = !currentPinned
        performTaskMutation(
            buildNextTasks: { currentTasks in
                currentTasks.map { current in
                    current.id == task.id ? current.updating(pinned: nextPinned) : current
                }
            },
            onSuccess: onSuccess
        )
    }

    private func addTask() {
        let trimmed = newTaskText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        let parsed = resolveTaskInput(trimmed, translations: translations)
        guard hasTaskContent(text: parsed.text, date: parsed.date ?? "", pinned: parsed.pinned) else { return }
        logAppEvent("task_add", ["has_date": !(parsed.date ?? "").isEmpty])
        triggerLightImpact()
        newTaskText = ""
        focusedNewTaskListId = taskList.id
        let insertedTask = TaskSummary(
            id: UUID().uuidString,
            text: parsed.text,
            completed: false,
            date: parsed.date ?? "",
            order: 0,
            pinned: parsed.pinned
        )
        performTaskMutation(
            buildNextTasks: { currentTasks in
                insertTask(insertedTask, into: currentTasks, position: taskInsertPosition)
            },
            additionalUpdates: parsed.text.isEmpty
                ? [:]
                : [
                    "history": buildHistory(
                        newText: parsed.text,
                        history: displayHistory
                    )
                ]
        )
    }

    private func handleSortTasks() {
        logAppEvent("task_sort")
        let previousTasks = displayTasks
        let sorted = getAutoSortedTasks(previousTasks)
        setPendingTasks(sorted)
        updateTaskList(buildTaskUpdateData(previousTasks: previousTasks, tasks: sorted))
    }

    private func confirmDeleteCompleted() {
        guard exitingTaskIds.isEmpty else { return }
        let completed = displayTasks.filter { $0.completed }
        guard !completed.isEmpty else { return }
        logAppEvent("task_delete_completed", ["count": completed.count])
        triggerWarningFeedback()
        let completedIds = Set(completed.map(\.id))
        if reduceMotion {
            commitDeleteCompleted(completedIds)
            return
        }
        withAnimation(.easeOut(duration: 0.12)) {
            exitingTaskIds = completedIds
        }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 120_000_000)
            guard exitingTaskIds == completedIds else { return }
            commitDeleteCompleted(completedIds)
        }
    }

    private func commitDeleteCompleted(_ completedIds: Set<String>) {
        let previousTasks = displayTasks
        let deletableIds = Set(
            previousTasks.filter { $0.completed && completedIds.contains($0.id) }.map(\.id))
        guard !deletableIds.isEmpty else {
            exitingTaskIds = []
            return
        }
        let remaining = previousTasks.filter { !deletableIds.contains($0.id) }
        let normalized = normalizeTasks(remaining, autoSort: autoSort)
        setPendingTasks(normalized)
        exitingTaskIds = []
        updateTaskList(
            buildTaskUpdateData(previousTasks: previousTasks, tasks: normalized))
    }

    private func moveTask(_ task: TaskSummary, by delta: Int) {
        guard allowsTaskEditing else { return }
        var ordered = displayTasks
        guard let index = ordered.firstIndex(where: { $0.id == task.id }) else { return }
        let target = index + delta
        guard target >= 0,
            target < ordered.count,
            canReorderTasks(task, ordered[target], autoSort: autoSort)
        else { return }
        ordered.swapAt(index, target)
        triggerReorderFeedback()
        persistTaskOrder(ordered.map(\.id))
        announce(translations.t("a11y.dragEnd", ["item": taskAccessibilityText(task), "position": "\(target + 1)"]))
    }

    private func persistTaskOrder(_ ids: [String]) {
        guard allowsTaskEditing else { return }
        let currentTasks = displayTasks
        guard ids.count == currentTasks.count,
            Set(ids).count == currentTasks.count
        else { return }
        let currentTasksById = Dictionary(uniqueKeysWithValues: currentTasks.map { ($0.id, $0) })
        let orderedTasks = ids.compactMap { currentTasksById[$0] }
        guard orderedTasks.count == currentTasks.count else { return }
        logAppEvent("task_reorder")
        let normalizedTasks = assignTaskOrders(orderedTasks)
        setPendingTasks(normalizedTasks)
        updateTaskList(buildTaskUpdateData(previousTasks: currentTasks, tasks: normalizedTasks))
    }

    private func generateShareCode(taskListId: String) async throws -> String {
        for _ in 0..<10 {
            let code = try generateRandomShareCode()
            let shareCodeRef = db.collection("shareCodes").document(code)
            let shareCodeExists: Bool
            do {
                shareCodeExists = try await shareCodeRef.getDocument(source: .server).exists
            } catch  where isPermissionDenied(error) {
                shareCodeExists = true
            }
            if shareCodeExists { continue }

            let taskListRef = db.collection("taskLists").document(taskListId)
            let taskListSnap = try await taskListRef.getDocument(source: .server)
            guard taskListSnap.exists else {
                throw appError("Task list not found")
            }

            let batch = db.batch()
            deleteShareCodeDocument(batch: batch, db: db, shareCode: taskListSnap.data()?["shareCode"])
            batch.setData(["taskListId": taskListId, "createdAt": nowMillis()], forDocument: shareCodeRef)
            batch.updateData(["shareCode": code, "updatedAt": nowMillis()], forDocument: taskListRef)
            try await batch.commit()
            return code
        }
        throw appError("Share code generation failed")
    }

    private func removeShareCode(taskListId: String) async throws {
        let taskListRef = db.collection("taskLists").document(taskListId)
        let snap = try await taskListRef.getDocument(source: .server)
        guard snap.exists else {
            throw appError("Task list not found")
        }
        guard let currentCode = snap.data()?["shareCode"] as? String, !currentCode.isEmpty else { return }
        let batch = db.batch()
        deleteShareCodeDocument(batch: batch, db: db, shareCode: currentCode)
        batch.updateData(["shareCode": NSNull(), "updatedAt": nowMillis()], forDocument: taskListRef)
        try await batch.commit()
    }
}

// 選択中のリストの色と名前を表示し、メニューからリストを選ぶ。allowsNone なら先頭に「なし」（空 ID）を置く
struct TaskListMenu: View {
    let taskLists: [TaskListSummary]
    @Binding var selectedId: String
    let placeholder: String
    var allowsNone = false

    var body: some View {
        let selected = taskLists.first { $0.id == selectedId }
        Menu {
            if allowsNone {
                option(placeholder, id: "")
            }
            ForEach(taskLists) { taskList in
                option(taskList.name, id: taskList.id)
            }
        } label: {
            HStack(spacing: 8) {
                if let selected {
                    ListColorDot(background: selected.background)
                }
                Text(selected?.name ?? placeholder)
                    .foregroundStyle(Color.primary)
                    .lineLimit(1)
                Spacer(minLength: 0)
                Image(systemName: "chevron.down")
                    .accessibilityHidden(true)
                    .appIconFont(size: 14, weight: .semibold)
                    .foregroundStyle(AppPalette.mutedText)
            }
            .appField()
        }
        .accessibilityValue(selected?.name ?? (allowsNone ? placeholder : ""))
    }

    private func option(_ title: String, id: String) -> some View {
        Button {
            selectedId = id
        } label: {
            if id == selectedId {
                Label(title, systemImage: "checkmark")
            } else {
                Text(title)
            }
        }
    }
}

struct AddReminderButton: View {
    let editing: Bool
    @EnvironmentObject var translations: Translations
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                Image(systemName: "bell")
                    .accessibilityHidden(true)
                Text(translations.t(editing ? "reminders.edit" : "reminders.add"))
            }
        }
        .buttonStyle(AppButtonStyle(variant: .ghost))
        .padding(.leading, -12)
    }
}

struct PinToggleButton: View {
    @EnvironmentObject var translations: Translations
    let pinned: Bool
    var disabled = false
    let onToggle: () -> Void

    var body: some View {
        Button {
            triggerLightImpact()
            onToggle()
        } label: {
            HStack(spacing: 8) {
                Image(systemName: pinned ? "pin.fill" : "pin")
                    .accessibilityHidden(true)
                    .appIconFont(size: AppIconMetrics.inlineActionIconSize, weight: .medium)
                Text(translations.t(pinned ? "pages.tasklist.unpinTask" : "pages.tasklist.pinTask"))
            }
            .font(AppTypography.subheadlineSemibold)
            .padding(.horizontal, 16)
            .frame(minHeight: AppMetrics.controlHeight)
            .foregroundStyle(pinned ? AppPalette.onPrimary : Color.primary)
            .background(
                pinned ? AppPalette.primary : AppPalette.rowActive,
                in: RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous)
            )
            .contentShape(RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous))
        }
        .buttonStyle(.plain)
        .disabled(disabled)
        .opacity(disabled ? 0.45 : 1)
    }
}
