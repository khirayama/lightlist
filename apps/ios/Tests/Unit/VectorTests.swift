import XCTest

@testable import Lightlist

// shared/test-vectors を Web・Android・Functions と共有し、同じ入力で同じ結果になることを確かめる
@MainActor
final class VectorTests: XCTestCase {
    private struct ExpectedDate: Decodable {
        let offset: Int?
        let weekday: Int?
        let date: String?
        let monthDay: String?
    }

    private struct Current: Decodable {
        let text: String
        let date: String
        let pinned: Bool

        var task: TaskSummary {
            TaskSummary(id: "t", text: text, completed: false, date: date, order: 1, pinned: pinned)
        }
    }

    private struct ModelVectors: Decodable {
        struct Validity: Decodable {
            let valid: [String]
            let invalid: [String]
        }
        struct ShareCode: Decodable {
            let input: String
            let expected: String?
        }
        struct MemberKey: Decodable {
            let uid: String
            let expected: String
        }
        struct TaskInput: Decodable {
            let language: String
            let input: String
            let text: String
            let date: ExpectedDate?
            let pinned: Bool
        }
        struct TaskEdit: Decodable {
            let name: String
            let language: String
            let current: Current
            let input: String
            let text: String
            let date: String
            let pinned: Bool
        }
        struct SheetInput: Decodable {
            let name: String
            let language: String
            let current: Current?
            let input: String
            let date: String
            let pinned: Bool
            let expected: Current
        }
        struct AssignOrder: Decodable {
            let name: String
            let orders: [Double]
            let expected: [Double]
        }
        struct History: Decodable {
            let name: String
            let text: String
            let old: String?
            let history: [String]
            let expected: [String]
        }
        struct HeldPosition: Decodable {
            let name: String
            let ids: [String]
            let held: [String: Int]
            let expected: [String]
        }
        let ids: Validity
        let dates: Validity
        let shareCodes: [ShareCode]
        let memberKeys: [MemberKey]
        let taskInputs: [TaskInput]
        let taskEdits: [TaskEdit]
        let sheetInputs: [SheetInput]
        let assignOrders: [AssignOrder]
        let histories: [History]
        let heldPositions: [HeldPosition]
    }

    private struct Repeat: Decodable {
        let freq: String
        let interval: Int
        let weekdays: [Int]
        let monthlyBy: String
    }

    private struct ReminderVectors: Decodable {
        struct Occurrence: Decodable {
            let name: String
            let anchor: String
            let `repeat`: Repeat
            let from: String
            let to: String
            let days: [String]
        }
        struct InitialDateTime: Decodable {
            let name: String
            let draftDate: String?
            let now: String
            let date: String
            let time: String
        }
        let occurrences: [Occurrence]
        let initialDateTimes: [InitialDateTime]
    }

    private struct OrderVector: Decodable {
        struct Item: Decodable {
            let id: String
            let text: String
            let completed: Bool
            let date: String
            let order: Double
            let pinned: Bool
        }
        struct Pair: Decodable, Equatable {
            let id: String
            let order: Double

            @MainActor init(_ task: TaskSummary) {
                id = task.id
                order = task.order
            }

            init(from decoder: Decoder) throws {
                var container = try decoder.unkeyedContainer()
                id = try container.decode(String.self)
                order = try container.decode(Double.self)
            }
        }
        let tasks: [Item]
        let autoSorted: [Pair]
        let assigned: [Pair]
        let reversed: [Pair]
        let displayed: [String]
    }

    private func read<Value: Decodable>(_ name: String, as type: Value.Type) throws -> Value {
        let url = try XCTUnwrap(Bundle(for: VectorTests.self).url(forResource: name, withExtension: "json"))
        return try JSONDecoder().decode(type, from: Data(contentsOf: url))
    }

    private func translations(_ language: String) -> Translations {
        let translations = Translations()
        translations.load(language: language)
        return translations
    }

    private func resolve(_ expected: ExpectedDate?) throws -> String {
        guard let expected else { return "" }
        if let date = expected.date { return date }
        let calendar = currentGregorianCalendar()
        let now = Date()
        let year = calendar.component(.year, from: now)
        if let monthDay = expected.monthDay {
            let thisYear = "\(year)-\(monthDay)"
            return thisYear >= formatTaskInputDate(now) ? thisYear : "\(year + 1)-\(monthDay)"
        }
        let today = calendar.component(.weekday, from: now) - 1
        let offset = try expected.offset ?? ((XCTUnwrap(expected.weekday) - today + 7) % 7)
        return formatTaskInputDate(try XCTUnwrap(calendar.date(byAdding: .day, value: offset, to: now)))
    }

    func testIdentifiersAndDates() throws {
        let vectors = try read("model", as: ModelVectors.self)
        for id in vectors.ids.valid + [String(repeating: "x", count: 128)] { XCTAssertTrue(isSafeId(id), id) }
        for id in vectors.ids.invalid + [String(repeating: "x", count: 129)] { XCTAssertFalse(isSafeId(id), id) }
        for value in vectors.dates.valid {
            XCTAssertEqual(parseTaskInputDate(value).map { formatTaskInputDate($0) }, value)
        }
        for value in vectors.dates.invalid { XCTAssertNil(parseTaskInputDate(value), value) }
        for vector in vectors.shareCodes {
            XCTAssertEqual(normalizedShareCodeInput(vector.input), vector.expected, vector.input)
        }
        for vector in vectors.memberKeys { XCTAssertEqual(memberKey(uid: vector.uid), vector.expected) }
    }

    func testTaskInputs() throws {
        let vectors = try read("model", as: ModelVectors.self)
        for vector in vectors.taskInputs {
            let actual = resolveTaskInput(vector.input, translations: translations(vector.language))
            let label = "\(vector.language): \(vector.input)"
            XCTAssertEqual(actual.text, vector.text, label)
            XCTAssertEqual(actual.date ?? "", try resolve(vector.date), label)
            XCTAssertEqual(actual.pinned, vector.pinned, label)
        }
        for vector in vectors.taskEdits {
            let actual = resolveTaskInput(
                vector.input, translations: translations(vector.language), currentTask: vector.current.task)
            XCTAssertEqual(actual.text, vector.text, vector.name)
            XCTAssertEqual(actual.date ?? "", vector.date, vector.name)
            XCTAssertEqual(actual.pinned, vector.pinned, vector.name)
        }
        for vector in vectors.sheetInputs {
            let actual = resolveTaskSheetInput(
                vector.input, date: vector.date, pinned: vector.pinned, translations: translations(vector.language),
                currentTask: vector.current?.task)
            XCTAssertEqual(actual.text, vector.expected.text, vector.name)
            XCTAssertEqual(actual.date, vector.expected.date, vector.name)
            XCTAssertEqual(actual.pinned, vector.expected.pinned, vector.name)
        }
    }

    func testOrders() throws {
        let vectors = try read("model", as: ModelVectors.self)
        for vector in vectors.assignOrders {
            let tasks = vector.orders.enumerated().map { index, order in
                TaskSummary(id: "t\(index)", text: "x", completed: false, date: "", order: order, pinned: false)
            }
            XCTAssertEqual(assignTaskOrders(tasks).map(\.order), vector.expected, vector.name)
        }
        for (index, vector) in try read("task-orders", as: [OrderVector].self).enumerated() {
            let tasks = vector.tasks.map {
                TaskSummary(
                    id: $0.id, text: $0.text, completed: $0.completed, date: $0.date, order: $0.order, pinned: $0.pinned)
            }
            XCTAssertEqual(getAutoSortedTasks(tasks).map { OrderVector.Pair($0) }, vector.autoSorted, "\(index)")
            XCTAssertEqual(assignTaskOrders(tasks).map { OrderVector.Pair($0) }, vector.assigned, "\(index)")
            XCTAssertEqual(assignTaskOrders(tasks.reversed()).map { OrderVector.Pair($0) }, vector.reversed, "\(index)")
            XCTAssertEqual(getDisplayOrderedTasks(tasks).map(\.id), vector.displayed, "\(index)")
        }
    }

    func testHistoriesAndHeldPositions() throws {
        let vectors = try read("model", as: ModelVectors.self)
        for vector in vectors.histories {
            XCTAssertEqual(
                buildHistory(newText: vector.text, history: vector.history, oldText: vector.old), vector.expected,
                vector.name)
        }
        for vector in vectors.heldPositions {
            let tasks = vector.ids.map {
                TaskSummary(id: $0, text: $0, completed: false, date: "", order: 1, pinned: false)
            }
            XCTAssertEqual(
                holdTaskPositions(tasks, heldIndexes: vector.held).map(\.id), vector.expected, vector.name)
        }
    }

    func testReminderOccurrences() throws {
        let calendar = currentGregorianCalendar()
        for vector in try read("reminders", as: ReminderVectors.self).occurrences {
            let anchor = try XCTUnwrap(parseTaskInputDate(vector.anchor))
            let last = try XCTUnwrap(parseTaskInputDate(vector.to))
            let recurrence = ReminderRecurrence(
                freq: vector.repeat.freq, interval: vector.repeat.interval, weekdays: vector.repeat.weekdays,
                monthlyBy: vector.repeat.monthlyBy)
            var day = try XCTUnwrap(parseTaskInputDate(vector.from))
            var days: [String] = []
            while day <= last {
                if isReminderOccurrence(anchor: anchor, recurrence: recurrence, day: day) {
                    days.append(formatTaskInputDate(day))
                }
                day = try XCTUnwrap(calendar.date(byAdding: .day, value: 1, to: day))
            }
            XCTAssertEqual(days, vector.days, vector.name)
        }
    }

    func testInitialReminderDateTimes() throws {
        for vector in try read("reminders", as: ReminderVectors.self).initialDateTimes {
            let parts = vector.now.split(separator: "T")
            let time = parts[1].split(separator: ":").compactMap { Int($0) }
            let day = try XCTUnwrap(parseTaskInputDate(String(parts[0])))
            let now = try XCTUnwrap(
                currentGregorianCalendar().date(bySettingHour: time[0], minute: time[1], second: 0, of: day))
            let actual = initialReminderDateTime(draftDate: vector.draftDate, now: now)
            XCTAssertEqual(formatTaskInputDate(actual.date), vector.date, vector.name)
            XCTAssertEqual(actual.time, vector.time, vector.name)
        }
    }

    func testDeepLinks() throws {
        let parse = { (value: String) in parseDeepLink(try XCTUnwrap(URL(string: value))) }
        XCTAssertEqual(try parse("https://lightlist.app/sharecodes/?code=abcd1234"), .shareCode("ABCD1234"))
        for value in [
            "https://lightlist.app/sharecodes/?code=ABC",
            "https://lightlist.app/sharecodes/",
            "https://example.com/sharecodes/?code=ABCD1234",
            "http://lightlist.app/sharecodes/?code=ABCD1234",
            "lightlist://sharecodes/?code=ABCD1234",
        ] {
            XCTAssertNil(try parse(value), value)
        }
    }
}
