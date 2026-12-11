import Foundation

enum PendingDeepLink: Equatable {
    case shareCode(String)
    case taskList(String)
}

func parseDeepLink(_ url: URL) -> PendingDeepLink? {
    let scheme = url.scheme?.lowercased()
    let host = url.host?.lowercased()
    let pathComponents = url.pathComponents.filter { $0 != "/" }
    let queryItems = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems

    if scheme == "https", host == "lightlist.app", url.port == nil || url.port == 443 {
        if let taskListId = queryItems?.first(where: { $0.name == "taskListId" })?.value,
            isSafeId(taskListId)
        {
            return .taskList(taskListId)
        }
        if pathComponents.count == 1,
            pathComponents[0].lowercased() == "sharecodes",
            let shareCode = normalizedShareCode(queryItems?.first(where: { $0.name == "code" })?.value ?? "")
        {
            return .shareCode(shareCode)
        }
    }

    return nil
}

enum AppRoute: Hashable {
    case taskList(taskListId: String)
    case settings
    case calendar
    case reminders

    static var initialPath: [AppRoute] {
        [.taskList(taskListId: "__initial__")]
    }

    static func startupPath(startupView: String?) -> [AppRoute] {
        switch normalizedStartupView(startupView) {
        case "calendar":
            return [.calendar]
        case "taskLists":
            return []
        default:
            return initialPath
        }
    }
}

enum RootPresentation: Identifiable {
    case auth
    case sharePreview(String)

    var id: String {
        switch self {
        case .auth:
            return "auth"
        case .sharePreview(let code):
            return "sharePreview:\(code)"
        }
    }
}

func normalizedStartupView(_ value: String?) -> String {
    guard let value, value == "calendar" || value == "taskLists" else { return "taskList" }
    return value
}

extension Notification.Name {
    static let lightlistOpenTaskList = Notification.Name("lightlist.openTaskList")
    static let lightlistOpenReminders = Notification.Name("lightlist.openReminders")
}

@MainActor
enum SharedNotificationNavigation {
    enum Target {
        case taskList(String)
        case reminders
    }

    // RootView の表示前に通知がタップされた場合の遷移先
    static var pending: Target?
}
