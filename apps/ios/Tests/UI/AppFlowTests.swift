import XCTest

// `just ios test` が起動した emulator に対し、ログインから同期までを実際の画面操作で確かめる
@MainActor
final class AppFlowTests: XCTestCase {
    private let host = "127.0.0.1"
    private let password = "e2e-Passw0rd!"
    private var strings: [String: Any] = [:]

    override func setUp() async throws {
        continueAfterFailure = false
        let url = try XCTUnwrap(Bundle(for: AppFlowTests.self).url(forResource: "locales", withExtension: "json"))
        let locales = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
        strings = try XCTUnwrap(locales["ja"] as? [String: Any])
    }

    private func text(_ key: String) throws -> String {
        var node: Any? = strings
        for part in key.split(separator: ".") { node = (node as? [String: Any])?[String(part)] }
        return try XCTUnwrap(node as? String, key)
    }

    private func send(_ method: String, _ url: String, body: [String: Any]? = nil) async throws -> [String: Any] {
        var request = URLRequest(url: try XCTUnwrap(URL(string: url)))
        request.httpMethod = method
        request.setValue("Bearer owner", forHTTPHeaderField: "Authorization")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200, url)
        return try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]
    }

    private func newEmail() -> String {
        "ios-\(UUID().uuidString.lowercased())@e2e.lightlist.app"
    }

    private func createAccount() async throws -> String {
        let email = newEmail()
        _ = try await send(
            "POST", "http://\(host):9199/identitytoolkit.googleapis.com/v1/accounts:signUp?key=e2e",
            body: ["email": email, "password": password, "returnSecureToken": true])
        return email
    }

    // 保存された内容を、画面を通さずに確かめる
    private func waitForServer(_ expected: String...) async throws {
        for _ in 0..<50 {
            let documents = try await send(
                "GET", "http://\(host):8180/v1/projects/lightlist-dev/databases/(default)/documents/taskLists")
            let stored = String(data: try JSONSerialization.data(withJSONObject: documents), encoding: .utf8) ?? ""
            if expected.allSatisfy(stored.contains) { return }
            try await Task.sleep(nanoseconds: 200_000_000)
        }
        XCTFail("保存されない: \(expected)")
    }

    private func wait(_ element: XCUIElement, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(element.waitForExistence(timeout: 20), "\(element)", file: file, line: line)
    }

    // 閉じる途中のシートなどに覆われた要素は、存在していてもタップが届かない
    private func tap(_ element: XCUIElement, file: StaticString = #filePath, line: UInt = #line) {
        let hittable = XCTNSPredicateExpectation(
            predicate: NSPredicate(format: "exists == true AND hittable == true"), object: element)
        XCTAssertEqual(
            XCTWaiter().wait(for: [hittable], timeout: 20), .completed, "タップできない: \(element)", file: file, line: line)
        element.tap()
    }

    private func launch() -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(ja)", "-AppleLocale", "ja_JP"]
        app.launchEnvironment["LIGHTLIST_EMULATOR_HOST"] = host
        app.launch()
        return app
    }

    private func signIn(_ app: XCUIApplication, email: String) throws {
        let emailField = app.textFields[try text("auth.form.email")]
        tap(emailField)
        emailField.typeText(email)
        let passwordField = app.secureTextFields[try text("auth.form.password")]
        tap(passwordField)
        passwordField.typeText(password + "\n")
        let declineSavingPassword = app.buttons.matching(NSPredicate(format: "label IN {'Not Now', '今はしない'}")).firstMatch
        if declineSavingPassword.waitForExistence(timeout: 20) { tap(declineSavingPassword) }
    }

    private func signUp(_ app: XCUIApplication, email: String) throws {
        tap(app.buttons[try text("auth.tabs.signup")])
        let emailField = app.textFields[try text("auth.form.email")]
        tap(emailField)
        emailField.typeText(email)
        let passwordField = app.secureTextFields[try text("auth.form.password")]
        tap(passwordField)
        // 最初の入力は「強力なパスワード」の提案に割り込まれて欠けるため、確認欄の後で入れ直す。
        // 欠けたまま送信されると、フォーカスは不正なパスワード欄へ戻る
        passwordField.typeText(password + "\n")
        let confirmField = app.secureTextFields[try text("auth.form.confirmPassword")]
        tap(confirmField)
        confirmField.typeText(password)
        tap(passwordField)
        passwordField.typeText(password + "\n")
        confirmField.typeText("\n")
    }

    func testSignInAddCompleteAndPersist() async throws {
        let email = try await createAccount()
        let app = launch()
        try signIn(app, email: email)

        let input = app.textFields[try text("pages.tasklist.addTaskPlaceholder")]
        let addButton = app.buttons[try text("common.add")]
        tap(input)
        input.typeText("milk")
        tap(addButton)
        let milk = app.switches["milk"]
        wait(milk)
        tap(input)
        input.typeText("2030-01-02 eggs")
        tap(addButton)
        wait(app.switches.matching(NSPredicate(format: "label BEGINSWITH 'eggs'")).firstMatch)
        try await waitForServer("milk", "eggs", "2030-01-02")

        tap(milk)
        try await waitForServer("milk", "\"completed\":{\"booleanValue\":true}")

        app.terminate()
        app.launch()
        wait(milk)
        XCTAssertEqual(milk.value as? String, "1")

        try await assertWorksWithHardwareKeyboard(app)
        try assertReminderReplacesTaskActions(app)
        tap(app.navigationBars.buttons.firstMatch)
        try await assertReminderCalendarIsFullyVisible(app)
    }

    // 行の操作は「操作名, 対象」の名前で区別できる（操作名の後に日付が入ることがある）
    private func button(_ app: XCUIApplication, action: String, item: String) throws -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@ AND label CONTAINS %@", try text(action), ", \(item)"))
            .firstMatch
    }

    private func assertWorksWithHardwareKeyboard(_ app: XCUIApplication) async throws {
        let input = app.textFields[try text("pages.tasklist.addTaskPlaceholder")]
        tap(input)
        input.typeText("oat milk\n")
        wait(app.switches["oat milk"])

        input.typeText("oat")
        wait(app.buttons["oat milk"])
        app.typeKey(.downArrow, modifierFlags: [])
        input.typeText("\n")
        wait(app.switches.matching(identifier: "oat milk").element(boundBy: 1))
        XCTAssertFalse(app.switches["oat"].exists, "候補ではなく入力中の文字が追加された")

        input.typeText("oats\n")
        wait(app.switches["oats"])
        let editTask = try button(app, action: "a11y.editTask", item: "oats")
        let editor = app.textFields[try text("a11y.editTask")]
        tap(editTask)
        wait(editor)
        editor.typeText(" y\n")
        XCTAssertTrue(editor.waitForNonExistence(timeout: 20))
        wait(app.switches["oats y"])
        try await waitForServer("oats y")
    }

    private func assertReminderReplacesTaskActions(_ app: XCUIApplication) throws {
        let addReminder = app.buttons[try text("reminders.add")]
        tap(try button(app, action: "pages.tasklist.setDate", item: "eggs"))
        tap(addReminder)
        let input = app.textFields[try text("reminders.textPlaceholder")]
        wait(input)
        XCTAssertEqual(input.value as? String, "eggs")
        XCTAssertFalse(addReminder.exists, "元のシートが残っている")
        tap(app.buttons[try text("common.close")])
        XCTAssertTrue(input.waitForNonExistence(timeout: 20))
    }

    private func assertReminderCalendarIsFullyVisible(_ app: XCUIApplication) async throws {
        tap(app.buttons[try text("reminders.title")])
        tap(app.buttons[try text("reminders.add")])
        let input = app.textFields[try text("reminders.textPlaceholder")]
        tap(input)
        input.typeText("milk")
        XCTAssertTrue(app.keyboards.firstMatch.exists)

        let dateField = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "\(try text("reminders.date")), ")).firstMatch
        tap(dateField)
        let days = app.buttons.matching(NSPredicate(format: "label MATCHES %@", ".*年.*月.*日.*"))
        wait(days.firstMatch)
        let confirm = app.buttons[try text("common.add")]
        let isRevealed = XCTNSPredicateExpectation(
            predicate: NSPredicate { _, _ in
                MainActor.assumeIsolated {
                    !app.keyboards.firstMatch.exists
                        && days.element(boundBy: days.count - 1).frame.maxY <= confirm.frame.minY
                }
            }, object: nil)
        let result = await XCTWaiter().fulfillment(of: [isRevealed], timeout: 10)
        add(XCTAttachment(screenshot: app.screenshot()))
        XCTAssertEqual(result, .completed, "月カレンダーが見切れている")
    }

    func testDeletesAccountAfterWrongPassword() async throws {
        let email = newEmail()
        let app = launch()
        try signUp(app, email: email)
        wait(app.textFields[try text("pages.tasklist.addTaskPlaceholder")])
        tap(app.navigationBars.buttons.firstMatch)
        tap(app.buttons[try text("settings.title")])
        wait(app.staticTexts[email])
        app.swipeUp()
        tap(app.buttons[try text("settings.danger.deleteAccount")])

        let passwordField = app.secureTextFields[try text("auth.form.password")]
        tap(passwordField)
        passwordField.typeText("wrong-password\n")
        wait(app.staticTexts[try text("auth.error.invalidCredential")])
        tap(passwordField)
        passwordField.typeText(password + "\n")
        wait(app.textFields[try text("auth.form.email")])
    }

    func testRejectsWrongPassword() async throws {
        let email = try await createAccount()
        let app = launch()
        let emailField = app.textFields[try text("auth.form.email")]
        tap(emailField)
        emailField.typeText(email)
        let passwordField = app.secureTextFields[try text("auth.form.password")]
        tap(passwordField)
        passwordField.typeText("wrong-password\n")
        wait(app.staticTexts[try text("auth.error.invalidCredential")])
    }
}
