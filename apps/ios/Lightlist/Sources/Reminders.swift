@preconcurrency import FirebaseFirestore
import Foundation
import SwiftUI

struct ReminderRecurrence: Equatable {
    var freq: String
    var interval: Int
    var weekdays: [Int]
    var monthlyBy: String

    static let none = ReminderRecurrence(freq: "none", interval: 1, weekdays: [], monthlyBy: "day")

    var firestoreValue: [String: Any] {
        ["freq": freq, "interval": interval, "weekdays": weekdays, "monthlyBy": monthlyBy]
    }
}

struct ReminderItem: Identifiable, Equatable {
    let id: String
    let text: String
    let date: String
    let time: String
    let recurrence: ReminderRecurrence
    let taskListId: String?
    let sourceTaskKey: String?
    let enabled: Bool
    let createdAt: Double

    var isPast: Bool { isPastReminder(date: date, time: time, recurrence: recurrence) }
}

struct ReminderValues {
    let text: String
    let date: String
    let time: String
    let recurrence: ReminderRecurrence
    let taskListId: String?
}

enum RepeatPreset: String, CaseIterable, Identifiable {
    case none, daily, weekdays, weekly, monthly, monthlyWeekday, yearly, custom

    var id: String { rawValue }
}

private let reminderTextMaxLength = 200

private func truncateReminderText(_ value: String) -> String {
    var result = ""
    var length = 0
    for character in value {
        let count = character.utf16.count
        if length + count > reminderTextMaxLength { break }
        result.append(character)
        length += count
    }
    return result
}

private let reminderIntervals = Array(1...99)

private let customRepeatFreqs = ["daily", "weekly", "monthly", "yearly"]

private let repeatUnitKeys = [
    "daily": "reminders.repeat.unitDay", "weekly": "reminders.repeat.unitWeek",
    "monthly": "reminders.repeat.unitMonth", "yearly": "reminders.repeat.unitYear",
]

private let repeatSummaryKeys = [
    "daily": ("reminders.repeat.daily", "reminders.repeat.everyNDays"),
    "weekly": ("reminders.repeat.weekly", "reminders.repeat.everyNWeeks"),
    "monthly": ("reminders.repeat.monthly", "reminders.repeat.everyNMonths"),
    "yearly": ("reminders.repeat.yearly", "reminders.repeat.everyNYears"),
]

private let nthWeekdayKeys = [
    "reminders.repeat.nth1", "reminders.repeat.nth2", "reminders.repeat.nth3", "reminders.repeat.nth4",
    "reminders.repeat.last",
]

private func isPastReminder(date: String, time: String, recurrence: ReminderRecurrence) -> Bool {
    guard recurrence.freq == "none" else { return false }
    let parts = time.split(separator: ":").compactMap { Int($0) }
    guard let day = parseTaskInputDate(date), parts.count == 2,
        let dateTime = currentGregorianCalendar().date(bySettingHour: parts[0], minute: parts[1], second: 0, of: day)
    else { return true }
    return dateTime <= Date()
}

// 今日の 09:00 を過ぎていたら次の正時、23 時台は翌日の 09:00 から始める
func initialReminderDateTime(draftDate: String?, now: Date) -> (date: Date, time: String) {
    let calendar = currentGregorianCalendar()
    let date = parseTaskInputDate(draftDate ?? "") ?? now
    let hour = calendar.component(.hour, from: now)
    guard calendar.isDate(date, inSameDayAs: now), hour >= 9 else { return (date, "09:00") }
    guard hour < 23 else {
        return (calendar.date(byAdding: .day, value: 1, to: now) ?? now, "09:00")
    }
    return (date, "\(hour + 1):00")
}

private func isoWeekday(of date: Date, calendar: Calendar = currentGregorianCalendar()) -> Int {
    (calendar.component(.weekday, from: date) + 5) % 7 + 1
}

private func dayOfMonth(_ date: Date) -> Int {
    currentGregorianCalendar().component(.day, from: date)
}

private func reminderWeekdayOrder(language: String) -> [Int] {
    let isoStart = [1: 7, 2: 1, 7: 6][firstWeekday(for: language)] ?? 1
    return (0..<7).map { ((isoStart - 1 + $0) % 7) + 1 }
}

private func reminderWeekdaySymbol(_ weekday: Int, language: String, short: Bool) -> String {
    let calendar = currentGregorianCalendar(locale: Locale(identifier: localeIdentifier(for: language)))
    let symbols = short ? calendar.shortStandaloneWeekdaySymbols : calendar.standaloneWeekdaySymbols
    return symbols[weekday % 7]
}

private func presetRecurrence(_ preset: RepeatPreset, date: Date) -> ReminderRecurrence {
    var recurrence = ReminderRecurrence.none
    switch preset {
    case .none, .custom:
        break
    case .daily:
        recurrence.freq = "daily"
    case .weekdays:
        recurrence.freq = "weekly"
        recurrence.weekdays = [1, 2, 3, 4, 5]
    case .weekly:
        recurrence.freq = "weekly"
        recurrence.weekdays = [isoWeekday(of: date)]
    case .monthly:
        recurrence.freq = "monthly"
    case .monthlyWeekday:
        recurrence.freq = "monthly"
        recurrence.monthlyBy = "weekday"
    case .yearly:
        recurrence.freq = "yearly"
    }
    return recurrence
}

private func detectRepeatPreset(_ recurrence: ReminderRecurrence, date: Date) -> RepeatPreset {
    RepeatPreset.allCases.first { $0 != .custom && presetRecurrence($0, date: date) == recurrence } ?? .custom
}

@MainActor private func nthWeekdayLabel(date: Date, translations: Translations) -> String {
    let nth = min((dayOfMonth(date) + 6) / 7, 5)
    let weekday = reminderWeekdaySymbol(isoWeekday(of: date), language: translations.language, short: false)
    return translations.t(nthWeekdayKeys[nth - 1], ["weekday": weekday])
}

@MainActor private func describeRecurrence(_ recurrence: ReminderRecurrence, date: Date, translations: Translations) -> String {
    let language = translations.language
    guard recurrence.freq != "none", let keys = repeatSummaryKeys[recurrence.freq] else {
        return translations.t("reminders.repeat.none")
    }
    if recurrence == presetRecurrence(.weekdays, date: date) {
        return translations.t("reminders.repeat.weekdays")
    }
    let days =
        recurrence.weekdays.count == 1 && recurrence.interval == 1
        ? reminderWeekdaySymbol(recurrence.weekdays[0], language: language, short: false)
        : reminderWeekdayOrder(language: language)
            .filter { recurrence.weekdays.contains($0) }
            .map { reminderWeekdaySymbol($0, language: language, short: true) }
            .joined(separator: ", ")
    let day =
        recurrence.monthlyBy == "day"
        ? translations.t("reminders.repeat.dayOfMonth", ["day": String(dayOfMonth(date))])
        : nthWeekdayLabel(date: date, translations: translations)
    return translations.t(
        recurrence.interval == 1 ? keys.0 : keys.1,
        [
            "n": String(recurrence.interval), "days": days, "day": day,
            "date": localizedDateLabel(date, language: language, template: "MMMMd"),
        ]
    )
}

private func decodeRecurrence(_ value: Any?) -> ReminderRecurrence? {
    guard let map = value as? [String: Any],
        let freq = map["freq"] as? String,
        ["none", "daily", "weekly", "monthly", "yearly"].contains(freq),
        let intervalDouble = numberValue(map["interval"]),
        let interval = Int(exactly: intervalDouble),
        (1...99).contains(interval),
        let monthlyBy = map["monthlyBy"] as? String,
        monthlyBy == "day" || monthlyBy == "weekday",
        let rawWeekdays = map["weekdays"] as? [Any]
    else { return nil }
    let weekdays = rawWeekdays.compactMap { numberValue($0).flatMap { Int(exactly: $0) } }.filter { (1...7).contains($0) }
    guard (freq == "weekly") == !weekdays.isEmpty else { return nil }
    return ReminderRecurrence(freq: freq, interval: interval, weekdays: weekdays, monthlyBy: monthlyBy)
}

private func decodeReminder(id: String, data: [String: Any]) -> ReminderItem? {
    guard isSafeId(id),
        let text = data["text"] as? String,
        let date = data["date"] as? String,
        parseTaskInputDate(date) != nil,
        let time = data["time"] as? String,
        time.range(of: "^([01][0-9]|2[0-3]):[0-5][0-9]$", options: .regularExpression) != nil,
        let recurrence = decodeRecurrence(data["repeat"]),
        let enabled = data["enabled"] as? Bool,
        let createdAt = numberValue(data["createdAt"])
    else { return nil }
    return ReminderItem(
        id: id, text: text, date: date, time: time, recurrence: recurrence,
        taskListId: (data["taskListId"] as? String).flatMap { isSafeId($0) ? $0 : nil }, sourceTaskKey: data["sourceTaskKey"] as? String,
        enabled: enabled,
        createdAt: createdAt)
}

func isReminderOccurrence(
    anchor: Date,
    recurrence: ReminderRecurrence,
    day: Date,
    calendar: Calendar = currentGregorianCalendar()
) -> Bool {
    let anchorStart = calendar.startOfDay(for: anchor)
    let dayStart = calendar.startOfDay(for: day)
    guard let dayDiff = calendar.dateComponents([.day], from: anchorStart, to: dayStart).day, dayDiff >= 0 else {
        return false
    }
    let interval = recurrence.interval
    let anchorParts = calendar.dateComponents([.year, .month, .day], from: anchorStart)
    let dayParts = calendar.dateComponents([.year, .month, .day], from: dayStart)
    guard let anchorYear = anchorParts.year, let anchorMonth = anchorParts.month, let anchorDay = anchorParts.day,
        let year = dayParts.year, let month = dayParts.month, let dayOfMonth = dayParts.day
    else { return false }
    switch recurrence.freq {
    case "none":
        return dayDiff == 0
    case "daily":
        return dayDiff % interval == 0
    case "weekly":
        let weekIndex = (dayDiff + isoWeekday(of: anchor, calendar: calendar) - 1) / 7
        return recurrence.weekdays.contains(isoWeekday(of: day, calendar: calendar)) && weekIndex % interval == 0
    case "yearly":
        return (year - anchorYear) % interval == 0 && month == anchorMonth && dayOfMonth == anchorDay
    default:
        guard ((year - anchorYear) * 12 + month - anchorMonth) % interval == 0 else { return false }
        if recurrence.monthlyBy == "day" {
            return dayOfMonth == anchorDay
        }
        guard isoWeekday(of: day) == isoWeekday(of: anchor) else { return false }
        let nth = (anchorDay + 6) / 7
        let daysInMonth = calendar.range(of: .day, in: .month, for: dayStart)?.count ?? 31
        return nth >= 5 ? dayOfMonth + 7 > daysInMonth : (dayOfMonth + 6) / 7 == nth
    }
}

private func reminderOccurrenceDots(anchor: Date, recurrence: ReminderRecurrence, month: Date) -> [String: [String?]] {
    guard recurrence.freq != "none" else { return [:] }
    let calendar = currentGregorianCalendar()
    guard let firstDay = calendar.date(from: calendar.dateComponents([.year, .month], from: month)) else { return [:] }
    var dots: [String: [String?]] = [:]
    for offset in -7..<42 {
        guard let day = calendar.date(byAdding: .day, value: offset, to: firstDay),
            isReminderOccurrence(anchor: anchor, recurrence: recurrence, day: day, calendar: calendar)
        else { continue }
        dots[formatTaskInputDate(day)] = [nil]
    }
    return dots
}

nonisolated private func reportWriteFailure(_ error: Error?) {
    guard error != nil else { return }
    Task { @MainActor in SyncFailureCenter.shared.report() }
}

func deleteReminder(_ reminder: ReminderItem) {
    Firestore.firestore().collection("reminders").document(reminder.id).delete(completion: reportWriteFailure)
    logAppEvent("reminder_delete")
}

func saveReminder(uid: String, reminder: ReminderItem?, values: ReminderValues, sourceTaskKey: String? = nil) {
    logAppEvent(reminder == nil ? "reminder_create" : "reminder_update", ["repeat": values.recurrence.freq])
    let collection = Firestore.firestore().collection("reminders")
    let now = nowMillis()
    var fields: [String: Any] = [
        "text": values.text,
        "date": values.date,
        "time": values.time,
        "repeat": values.recurrence.firestoreValue,
        "timeZone": TimeZone.current.identifier,
        "taskListId": values.taskListId ?? NSNull(),
        "updatedAt": now,
    ]
    if let reminder {
        if reminder.isPast {
            fields["enabled"] = true
        }
        collection.document(reminder.id).updateData(fields, completion: reportWriteFailure)
        return
    }
    fields["sourceTaskKey"] = sourceTaskKey
    fields["ownerUid"] = uid
    fields["enabled"] = true
    fields["nextFireAt"] = NSNull()
    fields["createdAt"] = now
    collection.document().setData(fields, completion: reportWriteFailure)
}

struct ReminderNotificationAlert: ViewModifier {
    @EnvironmentObject var translations: Translations
    @Binding var message: String?

    func body(content: Content) -> some View {
        content.alert(
            translations.t("settings.reminderNotifications.title"),
            isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })
        ) {
            Button(translations.t("common.close"), role: .cancel) {}
        } message: {
            Text(message ?? "")
        }
    }
}

extension View {
    func reminderNotificationAlert(_ message: Binding<String?>) -> some View {
        modifier(ReminderNotificationAlert(message: message))
    }
}

@MainActor
final class RemindersViewModel: ObservableObject {
    @Published private(set) var reminders: [ReminderItem] = [] {
        didSet {
            byTask = [:]
            for reminder in reminders {
                if let key = reminder.sourceTaskKey { byTask[key] = reminder }
            }
        }
    }
    private(set) var byTask: [String: ReminderItem] = [:]
    @Published private(set) var status: LoadStatus = .idle
    private var listener: ListenerRegistration?
    private var currentUid: String?
    private let retry = ListenerRetryScheduler()

    deinit {
        listener?.remove()
    }

    func bind(uid: String?) {
        guard currentUid != uid else { return }
        retry.cancel()
        listener?.remove()
        listener = nil
        currentUid = uid
        reminders = []
        status = .idle
        guard let uid else { return }
        status = .loading
        installListener(uid: uid)
    }

    private func installListener(uid: String) {
        listener?.remove()
        var hasAppliedSnapshot = false
        listener = Firestore.firestore().collection("reminders").whereField("ownerUid", isEqualTo: uid)
            .addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, error in
                guard let self, self.currentUid == uid else { return }
                if let error {
                    self.listener?.remove()
                    self.listener = nil
                    self.status = .error
                    self.retry.fail(source: "reminders", error: error) { [weak self] in
                        self?.installListener(uid: uid)
                    }
                    return
                }
                if snapshot?.metadata.isServerConfirmed == true {
                    self.retry.markHealthy()
                }
                if hasAppliedSnapshot, snapshot?.documentChanges.isEmpty ?? true {
                    return
                }
                hasAppliedSnapshot = true
                let nextReminders = (snapshot?.documents ?? [])
                    .compactMap { decodeReminder(id: $0.documentID, data: $0.data()) }
                    .sorted { ($0.time, $0.createdAt) < ($1.time, $1.createdAt) }
                if nextReminders != self.reminders {
                    self.reminders = nextReminders
                }
                if self.status != .ready {
                    self.status = .ready
                }
            }
    }
}

struct ReminderBell: View {
    @EnvironmentObject var translations: Translations
    let reminder: ReminderItem?
    var body: some View {
        if let reminder, reminder.enabled && !reminder.isPast {
            Image(systemName: "bell").accessibilityLabel(translations.t("reminders.title"))
        }
    }
}

struct ReminderDraft: Identifiable {
    let sourceTaskKey: String
    let reminder: ReminderItem?
    let id = UUID()
    let text: String
    let date: String
}

enum ReminderEditTarget: Identifiable {
    case new
    case existing(ReminderItem)

    var id: String {
        switch self {
        case .new: return "new"
        case .existing(let reminder): return reminder.id
        }
    }

    var reminder: ReminderItem? {
        if case .existing(let reminder) = self { return reminder }
        return nil
    }
}

struct RemindersView: View {
    @EnvironmentObject var translations: Translations
    @EnvironmentObject private var settingsViewModel: SettingsViewModel
    let currentUserId: String?
    var showsBackButton = true
    @EnvironmentObject private var viewModel: RemindersViewModel
    @StateObject private var taskListsViewModel = OrderedTaskListViewModel<TaskListSummary>(mapper: mapTaskListSummary)
    @State private var editTarget: ReminderEditTarget? = nil
    @State private var errorMessage: String? = nil
    @State private var isEnablingNotifications = false
    @ObservedObject private var networkStatus = NetworkStatus.shared

    private var notificationsOff: Bool {
        settingsViewModel.settings.map { !$0.notifyReminders } ?? false
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if !showsBackButton {
                    AppPageTitle(title: translations.t("reminders.title"))
                }
                if let errorMessage {
                    AppAlert(message: errorMessage)
                }
                if notificationsOff && !viewModel.reminders.isEmpty {
                    notificationsOffNotice
                }
                Button {
                    editTarget = .new
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "plus")
                            .accessibilityHidden(true)
                            .appIconFont(size: 15, weight: .semibold)
                        Text(translations.t("reminders.add"))
                    }
                }
                .buttonStyle(AppButtonStyle(variant: .tonal, fullWidth: true))
                reminderContent
            }
            .padding(.horizontal, showsBackButton ? AppMetrics.pageHorizontalPadding : AppMetrics.regularPageHorizontalPadding)
            .padding(.top, showsBackButton ? 8 : AppMetrics.regularPageTopPadding)
            .padding(.bottom, 40)
            .frame(maxWidth: AppMetrics.settingsMaxWidth, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(AppPalette.pageBackground.ignoresSafeArea())
        .navigationTitle(translations.t("reminders.title"))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(showsBackButton ? .visible : .hidden, for: .navigationBar)
        .onAppear {
            taskListsViewModel.bind(uid: currentUserId)
        }
        .onChange(of: currentUserId) { _, nextUid in
            taskListsViewModel.bind(uid: nextUid)
        }
        .sheet(item: $editTarget) { target in
            ReminderEditorSheet(
                reminder: target.reminder,
                taskLists: taskListsViewModel.taskLists,
                isTaskListsReady: taskListsViewModel.status == .ready,
                onSubmit: { values in submit(target: target, values: values) },
                onDelete: {
                    if let reminder = target.reminder {
                        deleteReminder(reminder)
                    }
                    editTarget = nil
                },
                onCancel: { editTarget = nil }
            )
            .environmentObject(translations)
        }
    }

    @ViewBuilder
    private var reminderContent: some View {
        switch viewModel.status {
        case .error where viewModel.reminders.isEmpty:
            AppAlert(message: translations.t("auth.error.general"))
        case .ready where viewModel.reminders.isEmpty:
            TaskStateNotice(icon: "bell", titleKey: "reminders.empty", hintKey: "reminders.emptyHint")
        case .ready, .error:
            let (activeReminders, endedReminders) = viewModel.reminders.reduce(
                into: ([ReminderItem](), [ReminderItem]())
            ) { result, item in
                if item.isPast {
                    result.1.append(item)
                } else {
                    result.0.append(item)
                }
            }
            VStack(alignment: .leading, spacing: 16) {
                if !activeReminders.isEmpty {
                    reminderCard(activeReminders)
                }
                if !endedReminders.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(translations.t("reminders.ended"))
                            .font(AppTypography.captionSemibold)
                            .foregroundStyle(AppPalette.mutedText)
                            .padding(.horizontal, 4)
                            .accessibilityAddTraits(.isHeader)
                        reminderCard(endedReminders)
                    }
                }
            }
        default:
            ProgressView()
                .frame(maxWidth: .infinity)
        }
    }

    private func reminderCard(_ items: [ReminderItem]) -> some View {
        VStack(spacing: 0) {
            ForEach(Array(items.enumerated()), id: \.element.id) { index, reminder in
                if index > 0 {
                    Divider()
                        .overlay(AppPalette.border)
                        .padding(.leading, 16)
                }
                reminderRow(reminder)
            }
        }
        .background(AppPalette.cardSurface, in: RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous))
    }

    private var notificationsOffNotice: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                Text(translations.t("reminders.notificationsOff"))
                    .font(AppTypography.subheadline)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button(translations.t("reminders.enableNotifications")) {
                    enableNotifications()
                }
                .buttonStyle(AppButtonStyle(variant: .tonal))
                .disabled(isEnablingNotifications || !networkStatus.isOnline)
            }
            if !networkStatus.isOnline {
                ConnectionRequiredNote()
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .background(AppPalette.cardSurface, in: RoundedRectangle(cornerRadius: AppMetrics.controlCornerRadius, style: .continuous))
    }

    private func reminderRow(_ reminder: ReminderItem) -> some View {
        let isPast = reminder.isPast
        let date = parseTaskInputDate(reminder.date) ?? Date()
        let schedule =
            reminder.recurrence.freq == "none"
            ? calendarTaskDateLabel(date, language: translations.language)
            : describeRecurrence(reminder.recurrence, date: date, translations: translations)
        let taskList = taskListsViewModel.taskLists.first { $0.id == reminder.taskListId }
        let stateLabel: String? = isPast ? translations.t("reminders.ended") : (reminder.enabled ? nil : translations.t("reminders.paused"))
        let accessibleLabel = ([reminder.time, reminder.text, schedule] + [taskList?.name, stateLabel].compactMap { $0 }).joined(
            separator: ", ")
        return HStack(spacing: 12) {
            Button {
                editTarget = .existing(reminder)
            } label: {
                HStack(alignment: .top, spacing: 12) {
                    Text(reminder.time)
                        .font(AppTypography.bodySemibold)
                        .monospacedDigit()
                        .foregroundStyle(Color.primary)
                        .fixedSize(horizontal: true, vertical: false)
                        .frame(minWidth: 54, alignment: .leading)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(reminder.text)
                            .font(AppTypography.subheadlineMedium)
                            .foregroundStyle(Color.primary)
                            .fixedSize(horizontal: false, vertical: true)
                        HStack(spacing: 8) {
                            Text(schedule)
                                .font(AppTypography.caption)
                                .foregroundStyle(AppPalette.mutedText)
                                .lineLimit(1)
                                .truncationMode(.tail)
                            if let taskList {
                                HStack(spacing: 6) {
                                    ListColorDot(background: taskList.background)
                                    Text(taskList.name)
                                        .font(AppTypography.caption)
                                        .foregroundStyle(AppPalette.mutedText)
                                        .lineLimit(1)
                                        .truncationMode(.tail)
                                }
                            }
                            if !reminder.enabled && !isPast {
                                Text(translations.t("reminders.paused"))
                                    .font(AppTypography.caption)
                                    .foregroundStyle(AppPalette.mutedText)
                            }
                        }
                    }
                }
                .frame(maxWidth: .infinity, minHeight: 56, alignment: .topLeading)
                .padding(.vertical, 12)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(accessibleLabel)
            Toggle(
                "\(reminder.text), \(translations.t("reminders.enabled"))",
                isOn: Binding(
                    get: { reminder.enabled && !isPast },
                    set: { enabled in
                        Firestore.firestore().collection("reminders").document(reminder.id)
                            .updateData(["enabled": enabled, "updatedAt": nowMillis()], completion: reportWriteFailure)
                        logAppEvent("reminder_toggle", ["enabled": enabled])
                    }
                )
            )
            .labelsHidden()
            .tint(AppPalette.toggleTint)
            .disabled(isPast)
            .opacity(isPast ? 0.5 : 1)
        }
        .padding(.horizontal, 16)
    }

    private func submit(target: ReminderEditTarget, values: ReminderValues) {
        guard let uid = currentUserId else { return }
        saveReminder(uid: uid, reminder: target.reminder, values: values)
        editTarget = nil
        if notificationsOff {
            enableNotifications()
        }
    }

    private func enableNotifications() {
        guard let uid = currentUserId, !isEnablingNotifications else { return }
        isEnablingNotifications = true
        errorMessage = nil
        Task { @MainActor in
            defer { isEnablingNotifications = false }
            if let messageKey = await enableReminderNotifications(uid: uid) {
                errorMessage = translations.t(messageKey)
            }
        }
    }
}

struct ReminderEditorSheet: View {
    private static let dateFieldId = "dateField"
    @EnvironmentObject var translations: Translations
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @FocusState private var isTextFocused: Bool
    @AccessibilityFocusState private var isDateFieldFocused: Bool
    let reminder: ReminderItem?
    let taskLists: [TaskListSummary]
    let isTaskListsReady: Bool
    let onSubmit: (ReminderValues) -> Void
    let onDelete: () -> Void
    let onCancel: () -> Void
    @State private var text: String
    @State private var time: Date
    @State private var date: Date
    @State private var showsCalendar = false
    @State private var displayedMonth: Date
    @State private var preset: RepeatPreset
    @State private var customFreq: String
    @State private var interval: Int
    @State private var weekdays: Set<Int>
    @State private var monthlyBy: String
    @State private var taskListId: String
    @State private var showDeleteAlert = false

    init(
        reminder: ReminderItem?,
        draft: ReminderDraft? = nil,
        taskLists: [TaskListSummary],
        isTaskListsReady: Bool = true,
        onSubmit: @escaping (ReminderValues) -> Void,
        onDelete: @escaping () -> Void,
        onCancel: @escaping () -> Void
    ) {
        self.reminder = reminder
        self.taskLists = taskLists
        self.isTaskListsReady = isTaskListsReady
        self.onSubmit = onSubmit
        self.onDelete = onDelete
        self.onCancel = onCancel
        let initialDateTime =
            reminder.map { (date: parseTaskInputDate($0.date) ?? Date(), time: $0.time) }
            ?? initialReminderDateTime(draftDate: draft?.date, now: Date())
        let initialDate = initialDateTime.date
        let initialPreset = reminder.map { detectRepeatPreset($0.recurrence, date: initialDate) } ?? .none
        let custom =
            initialPreset == .custom
            ? reminder?.recurrence ?? .none
            : ReminderRecurrence(freq: "weekly", interval: 1, weekdays: [isoWeekday(of: initialDate)], monthlyBy: "day")
        _text = State(initialValue: reminder?.text ?? draft.map { truncateReminderText($0.text) } ?? "")
        let timeParts = initialDateTime.time.split(separator: ":").compactMap { Int($0) }
        _time = State(
            initialValue: currentGregorianCalendar().date(
                bySettingHour: timeParts.first ?? 9, minute: timeParts.last ?? 0, second: 0, of: Date()) ?? Date()
        )
        _date = State(initialValue: initialDate)
        _displayedMonth = State(initialValue: initialDate)
        _preset = State(initialValue: initialPreset)
        _customFreq = State(initialValue: custom.freq == "none" ? "weekly" : custom.freq)
        _interval = State(initialValue: custom.interval)
        _weekdays = State(initialValue: Set(custom.weekdays))
        _monthlyBy = State(initialValue: custom.monthlyBy)
        _taskListId = State(initialValue: reminder?.taskListId ?? "")
    }

    private var recurrence: ReminderRecurrence {
        guard preset == .custom else { return presetRecurrence(preset, date: date) }
        return ReminderRecurrence(
            freq: customFreq,
            interval: interval,
            weekdays: customFreq == "weekly" ? weekdays.sorted() : [],
            monthlyBy: customFreq == "monthly" ? monthlyBy : "day"
        )
    }

    private var selectedTaskListId: String? {
        guard !taskListId.isEmpty else { return nil }
        return !isTaskListsReady || taskLists.contains { $0.id == taskListId } ? taskListId : nil
    }

    private var values: ReminderValues {
        ReminderValues(
            text: text.trimmingCharacters(in: .whitespacesAndNewlines),
            date: formatTaskInputDate(date),
            time: String(
                format: "%02d:%02d", currentGregorianCalendar().component(.hour, from: time),
                currentGregorianCalendar().component(.minute, from: time)),
            recurrence: recurrence,
            taskListId: selectedTaskListId
        )
    }

    private var isPast: Bool {
        isPastReminder(date: values.date, time: values.time, recurrence: values.recurrence)
    }

    private var timePickerLocale: Locale {
        var components = Locale.Components(identifier: localeIdentifier(for: translations.language))
        components.hourCycle = Locale.autoupdatingCurrent.hourCycle
        return Locale(components: components)
    }

    private var dateLabel: String {
        translations.t(recurrence.freq == "none" ? "reminders.date" : "reminders.startDate")
    }

    private var canSubmit: Bool {
        !values.text.isEmpty && !isPast && (recurrence.freq != "weekly" || !recurrence.weekdays.isEmpty)
    }

    var body: some View {
        ScrollViewReader { proxy in
            dialog
                .onChange(of: showsCalendar) { _, isShown in
                    guard isShown else { return }
                    withAnimation(reduceMotion ? .none : .default) {
                        proxy.scrollTo(Self.dateFieldId, anchor: .top)
                    }
                }
        }
    }

    private var dialog: some View {
        AppDialog(
            title: translations.t(reminder == nil ? "reminders.add" : "reminders.edit"),
            cancel: AppDialogAction(title: translations.t("common.cancel"), action: onCancel),
            confirm: AppDialogAction(
                title: translations.t(reminder == nil ? "common.add" : "taskList.save"),
                disabled: !canSubmit
            ) { onSubmit(values) }
        ) {
            VStack(alignment: .leading, spacing: 20) {
                TextField(
                    "",
                    text: $text,
                    prompt: Text(translations.t("reminders.textPlaceholder")).foregroundStyle(AppPalette.placeholder)
                )
                .accessibilityLabel(translations.t("reminders.textPlaceholder"))
                .onChange(of: text) { _, nextText in
                    if nextText.utf16.count > reminderTextMaxLength {
                        text = truncateReminderText(nextText)
                    }
                }
                .focused($isTextFocused)
                .submitLabel(.done)
                .onSubmit {
                    if canSubmit { onSubmit(values) }
                }
                .appField()
                .onAppear {
                    if reminder == nil && text.isEmpty {
                        isTextFocused = true
                    }
                }

                VStack(alignment: .leading, spacing: 12) {
                    HStack(spacing: 8) {
                        DatePicker(translations.t("reminders.time"), selection: $time, displayedComponents: .hourAndMinute)
                            .labelsHidden()
                            .environment(\.locale, timePickerLocale)
                        menuPicker(label: translations.t("reminders.repeat.title"), selection: $preset, values: RepeatPreset.allCases) {
                            preset in
                            preset == .custom
                                ? translations.t("reminders.repeat.custom")
                                : describeRecurrence(presetRecurrence(preset, date: date), date: date, translations: translations)
                        }
                    }
                    if preset == .custom {
                        customFields
                    }
                    Button {
                        isTextFocused = false
                        displayedMonth = date
                        showsCalendar.toggle()
                    } label: {
                        HStack(spacing: 8) {
                            Image(systemName: "calendar")
                                .accessibilityHidden(true)
                            Text(
                                recurrence.freq == "none"
                                    ? calendarTaskDateLabel(date, language: translations.language)
                                    : "\(dateLabel) \(calendarTaskDateLabel(date, language: translations.language))"
                            )
                            .foregroundStyle(Color.primary)
                        }
                        .appField()
                    }
                    .buttonStyle(.plain)
                    .id(Self.dateFieldId)
                    .accessibilityLabel("\(dateLabel), \(calendarTaskDateLabel(date, language: translations.language))")
                    .accessibilityFocused($isDateFieldFocused)
                    if showsCalendar {
                        MonthCalendarView(
                            displayedMonth: $displayedMonth,
                            selectedDate: date,
                            dotsByDateKey: reminderOccurrenceDots(anchor: date, recurrence: recurrence, month: displayedMonth),
                            dotAccessibilityLabel: translations.t("reminders.title"),
                            onSelect: { next in
                                guard let next else { return }
                                date = next
                                showsCalendar = false
                                isDateFieldFocused = true
                            }
                        )
                        .padding(.horizontal, 8)
                        .padding(.top, 8)
                        .padding(.bottom, 12)
                        .background(
                            AppPalette.pageBackground,
                            in: RoundedRectangle(cornerRadius: AppMetrics.sheetCalendarCornerRadius, style: .continuous)
                        )
                    }
                }

                VStack(alignment: .leading, spacing: 12) {
                    AppFormField(label: translations.t("reminders.addToTaskList")) {
                        TaskListMenu(
                            taskLists: taskLists,
                            selectedId: $taskListId,
                            placeholder: translations.t("reminders.addToTaskListNone"),
                            allowsNone: true
                        )
                        .accessibilityLabel(translations.t("reminders.addToTaskList"))
                    }
                    if isPast {
                        Text(translations.t("reminders.pastDateTime"))
                            .font(AppTypography.subheadline)
                            .foregroundStyle(AppPalette.mutedText)
                    }
                    if reminder != nil {
                        Button {
                            showDeleteAlert = true
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: "trash")
                                    .accessibilityHidden(true)
                                Text(translations.t("reminders.delete"))
                            }
                        }
                        .buttonStyle(AppButtonStyle(variant: .ghost))
                        .padding(.leading, -12)
                    }
                }
            }
        }
        .alert(translations.t("reminders.deleteConfirm.title"), isPresented: $showDeleteAlert) {
            Button(translations.t("reminders.delete"), role: .destructive, action: onDelete)
            Button(translations.t("common.cancel"), role: .cancel) {}
        } message: {
            Text(translations.t("reminders.deleteConfirm.message"))
        }
    }

    private var customFields: some View {
        VStack(alignment: .leading, spacing: 12) {
            AppFormField(label: translations.t("reminders.repeat.interval")) {
                HStack(spacing: 8) {
                    menuPicker(label: translations.t("reminders.repeat.interval"), selection: $interval, values: reminderIntervals) {
                        String($0)
                    }
                    menuPicker(label: translations.t("reminders.repeat.title"), selection: $customFreq, values: customRepeatFreqs) {
                        translations.t(repeatUnitKeys[$0] ?? "")
                    }
                }
            }
            if customFreq == "weekly" {
                weekdayButtons
            }
            if customFreq == "monthly" {
                menuPicker(label: translations.t("reminders.repeat.title"), selection: $monthlyBy, values: ["day", "weekday"]) {
                    $0 == "day"
                        ? translations.t("reminders.repeat.dayOfMonth", ["day": String(dayOfMonth(date))])
                        : nthWeekdayLabel(date: date, translations: translations)
                }
            }
        }
    }

    private func menuPicker<Value: Hashable>(
        label: String,
        selection: Binding<Value>,
        values: [Value],
        title: @escaping (Value) -> String
    ) -> some View {
        Picker(label, selection: selection) {
            ForEach(values, id: \.self) { value in
                Text(title(value)).tag(value)
            }
        }
        .pickerStyle(.menu)
        .frame(maxWidth: .infinity, alignment: .leading)
        .appField()
        .accessibilityLabel(label)
        .accessibilityValue(title(selection.wrappedValue))
    }

    private var weekdayButtons: some View {
        let language = translations.language
        return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 7), spacing: 8) {
            ForEach(reminderWeekdayOrder(language: language), id: \.self) { weekday in
                let isSelected = weekdays.contains(weekday)
                Button {
                    if isSelected {
                        weekdays.remove(weekday)
                    } else {
                        weekdays.insert(weekday)
                    }
                } label: {
                    Text(reminderWeekdaySymbol(weekday, language: language, short: true))
                }
                .buttonStyle(
                    AppButtonStyle(variant: isSelected ? .primary : .tonal, fullWidth: true, horizontalPadding: 0)
                )
                .accessibilityLabel(reminderWeekdaySymbol(weekday, language: language, short: false))
                .accessibilityAddTraits(isSelected ? [.isSelected] : [])
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(translations.t("reminders.repeat.title"))
    }
}
