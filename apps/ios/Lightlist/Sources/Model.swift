@preconcurrency import FirebaseFirestore
import Foundation

let shareCodeCharacters = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")

private let shareCodePattern = #"^[A-Z0-9]{8}$"#

nonisolated func appError(_ description: String? = nil) -> NSError {
    NSError(domain: "com.lightlist", code: -1, userInfo: description.map { [NSLocalizedDescriptionKey: $0] })
}

nonisolated func isSafeId(_ id: String) -> Bool {
    let utf8 = id.utf8
    guard (1...128).contains(utf8.count) else { return false }
    for byte in utf8 {
        let isValid =
            (byte >= 48 && byte <= 57) || (byte >= 65 && byte <= 90) || (byte >= 97 && byte <= 122) || byte == 95
            || byte == 45
        if !isValid { return false }
    }
    return id != "__proto__" && id != "constructor" && id != "prototype"
}

func normalizedShareCode(_ rawValue: String) -> String? {
    let shareCode = rawValue.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
    guard shareCode.range(of: shareCodePattern, options: .regularExpression) != nil else {
        return nil
    }
    return shareCode
}

func normalizedShareCodeInput(_ rawValue: String) -> String? {
    let input = rawValue.trimmingCharacters(in: .whitespacesAndNewlines)
    guard let components = URLComponents(string: input), components.scheme != nil else {
        return normalizedShareCode(input)
    }
    return normalizedShareCode(components.queryItems?.first(where: { $0.name == "code" })?.value ?? "")
}

func nowMillis() -> Int64 {
    Int64(Date().timeIntervalSince1970 * 1000)
}

struct TaskSummary: Identifiable, Hashable {
    let id: String
    let text: String
    let completed: Bool
    let date: String
    let order: Double
    let pinned: Bool

    func updating(
        text: String? = nil,
        completed: Bool? = nil,
        date: String? = nil,
        order: Double? = nil,
        pinned: Bool? = nil
    ) -> TaskSummary {
        TaskSummary(
            id: id,
            text: text ?? self.text,
            completed: completed ?? self.completed,
            date: date ?? self.date,
            order: order ?? self.order,
            pinned: pinned ?? self.pinned
        )
    }
}

private func stringValue(_ value: Any?) -> String? {
    if let value = value as? String {
        return value
    }
    if let value = value as? NSString {
        return value as String
    }
    return nil
}

private func stringAnyDictionary(_ value: Any?) -> [String: Any]? {
    if let value = value as? [String: Any] {
        return value
    }
    guard let value = value as? NSDictionary else { return nil }
    var result: [String: Any] = [:]
    for (key, item) in value {
        guard let key = stringValue(key) else { return nil }
        result[key] = item
    }
    return result
}

// 共有メンバーが書いた文字列以外の要素でリスト全体を捨てないよう、要素単位で除外する
private func filteredStringArray(_ value: Any?) -> [String]? {
    (value as? NSArray)?.compactMap { stringValue($0) }
}

func stringArray(_ value: Any?) -> [String]? {
    if let value = value as? [String] {
        return value
    }
    guard let value = value as? NSArray else { return nil }
    var result: [String] = []
    for item in value {
        guard let item = stringValue(item) else { return nil }
        result.append(item)
    }
    return result
}

nonisolated func boolValue(_ value: Any?) -> Bool? {
    guard let number = value as? NSNumber, CFGetTypeID(number) == CFBooleanGetTypeID() else { return nil }
    return number.boolValue
}

nonisolated func numberValue(_ value: Any?) -> Double? {
    guard let number = value as? NSNumber, CFGetTypeID(number) != CFBooleanGetTypeID() else { return nil }
    return number.doubleValue
}

struct FirestoreTaskRecord {
    let id: String?
    let text: String?
    let completed: Bool?
    let date: String?
    let order: Double?
    let pinned: Bool?

    init(data: [String: Any]) {
        id = stringValue(data["id"])
        text = stringValue(data["text"])
        completed = boolValue(data["completed"])
        date = stringValue(data["date"])
        order = numberValue(data["order"])
        pinned = boolValue(data["pinned"])
    }

    nonisolated func taskSummary(taskId: String) -> TaskSummary? {
        guard isSafeId(taskId),
            id == taskId,
            let text,
            let completed,
            let date,
            let order,
            order.isFinite
        else {
            return nil
        }
        let resolvedPinned = pinned ?? false
        let normalizedDate = date.isEmpty || parseTaskInputDate(date) != nil ? date : ""
        guard hasTaskContent(text: text, date: normalizedDate, pinned: resolvedPinned) else { return nil }
        return TaskSummary(
            id: taskId,
            text: text,
            completed: completed,
            date: normalizedDate,
            order: order,
            pinned: resolvedPinned
        )
    }
}

struct FirestoreTaskListRecord {
    let name: String?
    let tasks: [String: FirestoreTaskRecord]?
    let history: [String]?
    let memberCount: Int?
    let background: String?
    let shareCode: String?

    init(data: [String: Any]) {
        name = stringValue(data["name"])
        tasks = stringAnyDictionary(data["tasks"])?.compactMapValues { value in
            guard let task = stringAnyDictionary(value) else { return nil }
            return FirestoreTaskRecord(data: task)
        }
        history = filteredStringArray(data["history"])
        memberCount = numberValue(data["memberCount"]).map { Int($0) }
        background = stringValue(data["background"])
        shareCode = stringValue(data["shareCode"])
    }

    nonisolated func taskSummaries() -> [TaskSummary] {
        (tasks ?? [:]).compactMap { taskId, task in
            task.taskSummary(taskId: taskId)
        }
        .sorted(by: isTaskOrderedBefore)
    }

    nonisolated func incompleteTaskCount() -> Int {
        (tasks ?? [:]).reduce(0) { count, entry in
            guard let summary = entry.value.taskSummary(taskId: entry.key), !summary.completed else {
                return count
            }
            return count + 1
        }
    }
}

struct FirestoreSettingsRecord: Decodable {
    var theme: String? = nil
    var language: String? = nil
    var taskInsertPosition: String? = nil
    var autoSort: Bool? = nil
    var notifySharedListUpdates: Bool? = nil
    var notifyReminders: Bool? = nil
    var hapticsEnabled: Bool? = nil
    var startupView: String? = nil

    private enum CodingKeys: String, CodingKey {
        case theme, language, taskInsertPosition, autoSort, notifySharedListUpdates, notifyReminders, hapticsEnabled,
            startupView
    }
}

extension FirestoreSettingsRecord {
    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        theme = try container.decodeIfPresent(String.self, forKey: .theme)
        language = try container.decodeIfPresent(String.self, forKey: .language)
        taskInsertPosition = try container.decodeIfPresent(String.self, forKey: .taskInsertPosition)
        autoSort = try container.decodeIfPresent(Bool.self, forKey: .autoSort)
        // 通知設定は不正な型を false として扱う
        notifySharedListUpdates = (try? container.decodeIfPresent(Bool.self, forKey: .notifySharedListUpdates)) ?? false
        notifyReminders = (try? container.decodeIfPresent(Bool.self, forKey: .notifyReminders)) ?? false
        hapticsEnabled = (try? container.decodeIfPresent(Bool.self, forKey: .hapticsEnabled)) ?? false
        startupView = try? container.decodeIfPresent(String.self, forKey: .startupView)
    }
}

private func isOptionalStringValue(_ value: Any?) -> Bool {
    value == nil || value is NSNull || stringValue(value) != nil
}

private func isOptionalNumberValue(_ value: Any?) -> Bool {
    guard let value else { return true }
    if value is NSNull { return true }
    return numberValue(value) != nil
}

func isValidTaskListRecordData(
    _ data: [String: Any],
    requireTaskListFields: Bool = false
) -> Bool {
    let nameValid = isOptionalStringValue(data["name"])
    let tasksValid = data["tasks"].map { $0 is NSNull || stringAnyDictionary($0) != nil } ?? true
    let historyValid = data["history"].map { $0 is NSNull || $0 is NSArray } ?? true
    let memberCountValid = isOptionalNumberValue(data["memberCount"])
    let backgroundValid = isOptionalStringValue(data["background"])
    let shareCodeValid = isOptionalStringValue(data["shareCode"])
    guard nameValid && tasksValid && historyValid && memberCountValid && backgroundValid && shareCodeValid
    else { return false }
    guard requireTaskListFields else { return true }
    guard data["id"] is String,
        data["name"] is String,
        stringAnyDictionary(data["tasks"]) != nil,
        data["history"] is NSArray,
        let memberCount = numberValue(data["memberCount"]), memberCount >= 1,
        stringArray(data["memberKeys"]) != nil,
        numberValue(data["createdAt"]) != nil,
        numberValue(data["updatedAt"]) != nil
    else { return false }
    return true
}

func decodeTaskListRecord(from document: DocumentSnapshot, data: [String: Any]? = nil) -> FirestoreTaskListRecord? {
    guard document.exists,
        isSafeId(document.documentID),
        let data = data ?? document.data(),
        (data["id"] as? String) == document.documentID,
        isValidTaskListRecordData(data, requireTaskListFields: true)
    else { return nil }
    return FirestoreTaskListRecord(data: data)
}

func decodeSettingsRecord(from snapshot: DocumentSnapshot?) -> FirestoreSettingsRecord? {
    guard let snapshot else { return nil }
    guard snapshot.exists else { return FirestoreSettingsRecord() }
    return try? snapshot.data(as: FirestoreSettingsRecord.self)
}

private func taskDisplayGroup(_ task: TaskSummary) -> Int {
    if task.completed { return 2 }
    return task.pinned ? 0 : 1
}

nonisolated func hasTaskContent(text: String, date: String, pinned: Bool) -> Bool {
    !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !date.isEmpty || pinned
}

nonisolated func hasTaskContent(_ task: TaskSummary) -> Bool {
    hasTaskContent(text: task.text, date: task.date, pinned: task.pinned)
}

func canReorderTasks(_ first: TaskSummary, _ second: TaskSummary, autoSort: Bool) -> Bool {
    !autoSort || (taskDisplayGroup(first) == taskDisplayGroup(second) && first.date == second.date)
}

nonisolated func isTaskOrderedBefore(_ lhs: TaskSummary, _ rhs: TaskSummary) -> Bool {
    lhs.order == rhs.order ? lhs.id < rhs.id : lhs.order < rhs.order
}

func taskDateSortKey(_ date: String) -> String {
    date.isEmpty ? "9999-12-31" : date
}

func getDisplayOrderedTasks(_ tasks: [TaskSummary]) -> [TaskSummary] {
    tasks.filter(hasTaskContent).sorted { lhs, rhs in
        let lhsGroup = taskDisplayGroup(lhs)
        let rhsGroup = taskDisplayGroup(rhs)
        if lhsGroup != rhsGroup { return lhsGroup < rhsGroup }
        return isTaskOrderedBefore(lhs, rhs)
    }
}

func getOrderOrderedTasks(_ tasks: [TaskSummary]) -> [TaskSummary] {
    tasks.filter(hasTaskContent).sorted(by: isTaskOrderedBefore)
}

func getAutoSortedTasks(_ tasks: [TaskSummary]) -> [TaskSummary] {
    assignTaskOrders(
        tasks.filter(hasTaskContent).sorted { lhs, rhs in
            let lhsGroup = taskDisplayGroup(lhs)
            let rhsGroup = taskDisplayGroup(rhs)
            if lhsGroup != rhsGroup { return lhsGroup < rhsGroup }
            let lhsDate = taskDateSortKey(lhs.date)
            let rhsDate = taskDateSortKey(rhs.date)
            if lhsDate != rhsDate { return lhsDate < rhsDate }
            return isTaskOrderedBefore(lhs, rhs)
        })
}

func insertTask(_ task: TaskSummary, into tasks: [TaskSummary], position: String) -> [TaskSummary] {
    if position == "bottom" {
        return tasks + [task.updating(order: (tasks.last?.order ?? 0) + 1)]
    }
    return [task.updating(order: (tasks.first?.order ?? 1) - 1)] + tasks
}

// 並びを保ったまま、書き換える task が最少になるように order を割り当てる。
// 最長増加部分列の order は変えず、残りへ前後の中間値を入れる。小数の精度が足りないときだけ全件を連番に戻す
func assignTaskOrders(_ tasks: [TaskSummary]) -> [TaskSummary] {
    var tails: [Int] = []
    var previous: [Int?] = []
    for (index, task) in tasks.enumerated() {
        var low = 0
        var high = tails.count
        while low < high {
            let middle = (low + high) / 2
            if tasks[tails[middle]].order < task.order { low = middle + 1 } else { high = middle }
        }
        previous.append(low > 0 ? tails[low - 1] : nil)
        if low == tails.count { tails.append(index) } else { tails[low] = index }
    }
    var kept = Set<Int>()
    var keptIndex = tails.last
    while let index = keptIndex {
        kept.insert(index)
        keptIndex = previous[index]
    }

    var orders = tasks.map(\.order)
    var start = 0
    while start < orders.count {
        if kept.contains(start) {
            start += 1
            continue
        }
        var end = start
        while end < orders.count && !kept.contains(end) { end += 1 }
        let count = end - start
        let lower = start > 0 ? orders[start - 1] : nil
        let upper = end < orders.count ? orders[end] : nil
        for offset in 1...count {
            if let lower, let upper {
                orders[start + offset - 1] = lower + (upper - lower) * Double(offset) / Double(count + 1)
            } else if let lower {
                orders[start + offset - 1] = lower + Double(offset)
            } else {
                orders[start + offset - 1] = (upper ?? Double(count + 1)) - Double(count + 1 - offset)
            }
        }
        start = end
    }
    let isIncreasing = orders.indices.allSatisfy { index in
        orders[index].isFinite && (index == 0 || orders[index - 1] < orders[index])
    }
    return tasks.enumerated().map { index, task in
        task.updating(order: isIncreasing ? orders[index] : Double(index + 1))
    }
}

func normalizeTasks(_ tasks: [TaskSummary], autoSort: Bool) -> [TaskSummary] {
    autoSort ? getAutoSortedTasks(tasks) : assignTaskOrders(tasks.filter(hasTaskContent))
}

func buildTaskUpdateData(
    previousTasks: [TaskSummary],
    tasks: [TaskSummary]
) -> [String: Any] {
    var updates: [String: Any] = ["updatedAt": nowMillis()]
    let previousById = Dictionary(uniqueKeysWithValues: previousTasks.map { ($0.id, $0) })
    let nextTaskIds = Set(tasks.map(\.id))
    for task in previousTasks where !nextTaskIds.contains(task.id) {
        updates["tasks.\(task.id)"] = FieldValue.delete()
    }
    for task in tasks {
        guard let previous = previousById[task.id] else {
            updates["tasks.\(task.id).id"] = task.id
            updates["tasks.\(task.id).text"] = task.text
            updates["tasks.\(task.id).completed"] = task.completed
            updates["tasks.\(task.id).date"] = task.date
            updates["tasks.\(task.id).order"] = task.order
            updates["tasks.\(task.id).pinned"] = task.pinned
            continue
        }
        if previous.text != task.text { updates["tasks.\(task.id).text"] = task.text }
        if previous.completed != task.completed { updates["tasks.\(task.id).completed"] = task.completed }
        if previous.date != task.date { updates["tasks.\(task.id).date"] = task.date }
        if previous.order != task.order { updates["tasks.\(task.id).order"] = task.order }
        if previous.pinned != task.pinned { updates["tasks.\(task.id).pinned"] = task.pinned }
    }
    return updates
}

func buildHistory(
    newText: String,
    history: [String],
    oldText: String? = nil,
    normalizeWhenEmpty: Bool = false
) -> [String] {
    let candidate = newText.trimmingCharacters(in: .whitespacesAndNewlines)
    if candidate.isEmpty && !normalizeWhenEmpty { return history }
    let trimmedOldText = oldText?.trimmingCharacters(in: .whitespacesAndNewlines)
    var result: [String] = []
    var seen = Set<String>()
    for entry in (candidate.isEmpty ? history : [candidate] + history) {
        let trimmed = entry.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { continue }
        if let trimmedOldText, trimmed == trimmedOldText { continue }
        let normalized = trimmed.lowercased()
        if !seen.insert(normalized).inserted { continue }
        result.append(trimmed)
        if result.count >= 300 { break }
    }
    return result
}

struct TaskListSummary: Identifiable, Hashable {
    let id: String
    let name: String
    let remainingTaskCount: Int
    let background: String?
}

struct TaskListDetail: Identifiable, Hashable {
    let id: String
    let name: String
    let tasks: [TaskSummary]
    let history: [String]
    let background: String?
    let shareCode: String?

    var summary: TaskListSummary {
        TaskListSummary(
            id: id,
            name: name,
            remainingTaskCount: tasks.filter { !$0.completed }.count,
            background: background
        )
    }
}

struct CalendarTask: Identifiable {
    var id: String { "\(taskListId):\(taskId)" }
    let taskListId: String
    let taskListName: String
    let taskListBackground: String?
    let taskId: String
    let text: String
    let completed: Bool
    let date: String
    let dateValue: Date?
    let pinned: Bool
    let taskListIndex: Int
    let taskIndex: Int
}

struct ParsedTaskInput {
    let text: String
    let date: String?
    let dateFromInput: String?
    let pinned: Bool
    let pinnedChanged: Bool
    let pinnedFromInput: Bool
}

struct TaskDatePattern {
    let regex: NSRegularExpression?
    let resolveDate: ([String]) -> Date?

    init(pattern: String, options: NSRegularExpression.Options, resolveDate: @escaping ([String]) -> Date?) {
        regex = try? NSRegularExpression(pattern: pattern, options: options)
        self.resolveDate = resolveDate
    }
}

private let numericTaskDatePatterns: [TaskDatePattern] = [
    .init(pattern: #"^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\#(taskDateSpaceOrEndPattern)"#, options: []) { groups in
        guard let year = Int(groups[1]), let month = Int(groups[2]), let day = Int(groups[3]) else { return nil }
        return taskInputDateFrom(year: year, month: month, day: day)
    },
    .init(pattern: #"^(\d{1,2})[-/.](\d{1,2})\#(taskDateSpaceOrEndPattern)"#, options: []) { groups in
        guard let month = Int(groups[1]), let day = Int(groups[2]) else { return nil }
        let calendar = currentGregorianCalendar()
        let currentYear = calendar.component(.year, from: Date())
        guard let date = taskInputDateFrom(year: currentYear, month: month, day: day) else { return nil }
        if date < calendar.startOfDay(for: Date()) {
            return taskInputDateFrom(year: currentYear + 1, month: month, day: day)
        }
        return date
    },
]

private let taskDateSpaceOrEndPattern = #"(?:[\s　]|$)"#

private let taskDateDigitMap: [Character: Character] = [
    "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
    "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
    "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
    "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
    "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
    "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
]

private func normalizeTaskDateDigits(_ value: String) -> String {
    String(value.map { taskDateDigitMap[$0] ?? $0 })
}

nonisolated private let defaultGregorianCalendar: Calendar = {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .autoupdatingCurrent
    return calendar
}()

nonisolated func currentGregorianCalendar(locale: Locale? = nil) -> Calendar {
    guard let locale else { return defaultGregorianCalendar }
    var calendar = defaultGregorianCalendar
    calendar.locale = locale
    return calendar
}

nonisolated func formatTaskInputDate(_ date: Date) -> String {
    let components = currentGregorianCalendar().dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", components.year ?? 0, components.month ?? 0, components.day ?? 0)
}

let completionSettleNanoseconds: UInt64 = 200_000_000

func holdTaskPositions(_ tasks: [TaskSummary], heldIndexes: [String: Int]) -> [TaskSummary] {
    guard !heldIndexes.isEmpty else { return tasks }
    let heldTasks = tasks.compactMap { task in
        heldIndexes[task.id].map { (task: task, index: $0) }
    }
    .sorted { $0.index < $1.index }
    guard !heldTasks.isEmpty else { return tasks }
    var result = tasks.filter { heldIndexes[$0.id] == nil }
    for held in heldTasks {
        result.insert(held.task, at: min(held.index, result.count))
    }
    return result
}

nonisolated private func taskInputDateFrom(year: Int, month: Int, day: Int) -> Date? {
    guard year >= 1 else { return nil }
    var components = DateComponents()
    components.year = year
    components.month = month
    components.day = day
    components.hour = 12
    let calendar = currentGregorianCalendar()
    guard let date = calendar.date(from: components) else { return nil }
    let resolved = calendar.dateComponents([.year, .month, .day], from: date)
    guard resolved.year == year, resolved.month == month, resolved.day == day else { return nil }
    return date
}

nonisolated func parseTaskInputDate(_ value: String) -> Date? {
    let parts = value.split(separator: "-", omittingEmptySubsequences: false)
    guard parts.count == 3,
        parts[0].count == 4,
        parts[1].count == 2,
        parts[2].count == 2,
        parts.allSatisfy({ $0.allSatisfy { ("0"..."9").contains($0) } }),
        let year = Int(parts[0]),
        let month = Int(parts[1]),
        let day = Int(parts[2])
    else { return nil }
    return taskInputDateFrom(year: year, month: month, day: day)
}

func nextTaskWeekdayOffset(targetDay: Int, currentDay: Int) -> Int {
    let diff = targetDay - currentDay
    return diff >= 0 ? diff : diff + 7
}

func makeTaskOffsetDate(_ offset: Int) -> Date? {
    let calendar = currentGregorianCalendar()
    guard let date = calendar.date(byAdding: .day, value: offset, to: Date()) else { return nil }
    let components = calendar.dateComponents([.era, .year], from: date)
    guard components.era == 1, let year = components.year, year <= 9999 else { return nil }
    return date
}

private func resolveTaskDate(from source: String, patterns: [TaskDatePattern]) -> (date: Date, matchedLength: Int)? {
    let nsSource = source as NSString
    for pattern in patterns {
        guard let regex = pattern.regex else { continue }
        let range = NSRange(location: 0, length: nsSource.length)
        guard let match = regex.firstMatch(in: source, options: [], range: range), match.range.location == 0 else { continue }
        var groups: [String] = []
        for index in 0..<match.numberOfRanges {
            let groupRange = match.range(at: index)
            groups.append(groupRange.location == NSNotFound ? "" : nsSource.substring(with: groupRange))
        }
        if let date = pattern.resolveDate(groups) {
            return (date, match.range.length)
        }
    }
    return nil
}

@MainActor private var localizedPinPrefixesCache: [String: [String]] = [:]

@MainActor
private func localizedPinPrefixes(translations: Translations) -> [String] {
    if let cached = localizedPinPrefixesCache[translations.language] {
        return cached
    }
    let bundle = translations.getRawDict()
    let localized = bundle["pinPrefixes"] as? [String] ?? []
    let result = Array(Set(["pin", "pinned"] + localized)).sorted { $0.count > $1.count }
    localizedPinPrefixesCache[translations.language] = result
    return result
}

@MainActor
private func parsePinPrefix(_ text: String, translations: Translations) -> (text: String, pinnedFromInput: Bool) {
    let source = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if source.isEmpty {
        return (source, false)
    }

    for token in localizedPinPrefixes(translations: translations) {
        guard source.count >= token.count else { continue }
        let endIndex = source.index(source.startIndex, offsetBy: token.count)
        let candidate = String(source[..<endIndex])
        guard candidate.compare(token, options: [.caseInsensitive]) == .orderedSame else { continue }
        if endIndex < source.endIndex, !source[endIndex].isWhitespace {
            continue
        }
        return (String(source[endIndex...]).trimmingCharacters(in: .whitespacesAndNewlines), true)
    }

    return (source, false)
}

@MainActor
private func parseDateFromTaskInput(_ text: String, translations: Translations) -> (text: String, date: String?) {
    let source = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if source.isEmpty {
        return (source, nil)
    }

    let normalized = normalizeTaskDateDigits(source)
    if let resolved = resolveTaskDate(from: normalized, patterns: numericTaskDatePatterns) {
        let stripped = (source as NSString).substring(from: resolved.matchedLength).trimmingCharacters(in: .whitespacesAndNewlines)
        return (stripped, formatTaskInputDate(resolved.date))
    }

    var relativePatternSets = [translations.getRelativePatterns()]
    if translations.language != "en" {
        relativePatternSets.append(Translations.getRelativePatterns(for: "en"))
    }

    for patterns in relativePatternSets {
        if let resolved = resolveTaskDate(from: normalized, patterns: patterns) {
            let stripped = (source as NSString).substring(from: resolved.matchedLength).trimmingCharacters(in: .whitespacesAndNewlines)
            return (stripped, formatTaskInputDate(resolved.date))
        }
    }

    return (source, nil)
}

@MainActor
func resolveTaskSheetInput(
    _ text: String,
    date: String,
    pinned: Bool,
    translations: Translations,
    currentTask: TaskSummary? = nil
) -> (text: String, date: String, pinned: Bool) {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if let currentTask, trimmed == currentTask.text.trimmingCharacters(in: .whitespacesAndNewlines) {
        return (currentTask.text, date, pinned)
    }
    let parsed = resolveTaskInput(trimmed, translations: translations, currentTask: currentTask)
    return (parsed.text, parsed.dateFromInput ?? date, pinned || parsed.pinnedFromInput)
}

func resolveTaskInput(_ text: String, translations: Translations, currentTask: TaskSummary? = nil) -> ParsedTaskInput {
    var remaining = text.trimmingCharacters(in: .whitespacesAndNewlines)
    var parsedDate: String?
    var pinnedFromInput = false
    var parsedPin = false
    var parsedDateValue = false

    for _ in 0..<2 {
        if !parsedPin {
            let pinParsed = parsePinPrefix(remaining, translations: translations)
            if pinParsed.pinnedFromInput {
                remaining = pinParsed.text
                pinnedFromInput = true
                parsedPin = true
                continue
            }
        }
        if !parsedDateValue {
            let dateParsed = parseDateFromTaskInput(remaining, translations: translations)
            if dateParsed.date != nil {
                remaining = dateParsed.text
                parsedDate = dateParsed.date
                parsedDateValue = true
                continue
            }
        }
        break
    }

    if let currentTask {
        let pinned = pinnedFromInput ? true : currentTask.pinned
        return ParsedTaskInput(
            text: remaining.isEmpty && (parsedDate != nil || pinnedFromInput) ? currentTask.text : remaining,
            date: parsedDate ?? currentTask.date,
            dateFromInput: parsedDate,
            pinned: pinned,
            pinnedChanged: pinned != currentTask.pinned,
            pinnedFromInput: pinnedFromInput
        )
    }
    return ParsedTaskInput(
        text: remaining,
        date: parsedDate ?? "",
        dateFromInput: parsedDate,
        pinned: pinnedFromInput,
        pinnedChanged: pinnedFromInput,
        pinnedFromInput: pinnedFromInput
    )
}
