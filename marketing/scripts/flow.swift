        let en = ProcessInfo.processInfo.environment["DEMO_LANG"] == "en"
        let pad = app.frame.width > 840
        func cue(_ name: String) async throws {
            _ = try await send("POST", "http://127.0.0.1:18746/" + name)
        }
        func shot(_ name: String) async throws {
            try await Task.sleep(for: .milliseconds(800))
            try await cue("shot-" + name)
        }
        func matching(_ title: String) -> XCUIElement {
            app.buttons.matching(NSPredicate(format:"label BEGINSWITH %@", title)).firstMatch
        }
        func item(_ title: String) -> XCUIElement {
            app.switches.matching(NSPredicate(format:"label CONTAINS %@", title)).firstMatch
        }
        func swipe() {
            let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.72))
            let to = app.coordinate(withNormalizedOffset: CGVector(dx: pad ? 0.38 : 0.08, dy: 0.72))
            from.press(forDuration: 0.05, thenDragTo: to, withVelocity: .slow, thenHoldForDuration: 0)
        }
        wait(app.textFields[try text("pages.tasklist.addTaskPlaceholder")].firstMatch)
        if !pad { tap(app.navigationBars.buttons.firstMatch) }
        wait(matching(try text("app.initialTaskListName")))
        try await cue("seed")
        let personal = app.buttons[en ? "Personal, 5 remaining" : "自分のこと, 未完了 5件"]
        tap(personal)
        wait(item(en ? "library" : "本を返す"))
        try await shot("personal")
        try await cue("start-lists")
        try await Task.sleep(for: .seconds(1))
        swipe()
        wait(item(en ? "proposal" : "企画書"))
        try await Task.sleep(for: .seconds(0.6))
        try await cue("add")
        wait(item(en ? "estimate" : "見積もり"))
        try await shot("work")
        swipe()
        wait(item(en ? "townhouse" : "宿を予約"))
        try await shot("trip")
        try await cue("stop")
        try await cue("start-share")
        tap(app.buttons[try text("taskList.share")].firstMatch)
        try await shot("share")
        try await cue("stop")
        app.terminate()
        app.launch()
        if !pad && !personal.waitForExistence(timeout: 2) { tap(app.navigationBars.buttons.firstMatch) }
        try await cue("start-calendar")
        tap(matching(try text("app.calendar")))
        try await shot("calendar")
        if !pad { tap(app.navigationBars.buttons.firstMatch) }
        tap(matching(try text("reminders.title")))
        try await shot("reminders")
        try await cue("stop")
        if !pad { tap(app.navigationBars.buttons.firstMatch) }
        tap(personal)
        let input = app.textFields[try text("pages.tasklist.addTaskPlaceholder")].firstMatch
        try await cue("start-input")
        tap(input)
        let date = Calendar.current.date(byAdding: .day, value: 2, to: Date())!
        let prefix = String(format: "%02d/%02d", Calendar.current.component(.month, from: date), Calendar.current.component(.day, from: date))
        input.typeText(en ? "Tomorrow Yoga class" : prefix + " Yoga")
        try await shot("input")
        tap(app.buttons[try text("common.add")].firstMatch)
        wait(item("Yoga"))
        try await shot("dated")
        try await cue("stop")
    }
}
