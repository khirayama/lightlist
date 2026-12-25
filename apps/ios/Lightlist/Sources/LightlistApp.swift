@preconcurrency import FirebaseAuth
import FirebaseCore
import FirebaseCrashlytics
@preconcurrency import FirebaseFirestore
import FirebaseMessaging
import Foundation
import SwiftUI
import UIKit
import UserNotifications

private func warmUpStartupData(db: Firestore) {
    guard let uid = Auth.auth().currentUser?.uid else {
        return
    }
    Task(priority: .userInitiated) {
        _ = try? await db.collection("settings").document(uid).getDocument(source: .cache)
    }
}

@MainActor
private final class LightlistAppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate, MessagingDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        Messaging.messaging().delegate = self
        return true
    }

    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
    ) {
        Messaging.messaging().apnsToken = deviceToken
        SharedNotificationRegistration.completeAPNsRegistration()
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        SharedNotificationRegistration.completeAPNsRegistration(error: error)
    }

    func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        guard fcmToken != nil, let uid = Auth.auth().currentUser?.uid else { return }
        Task { await SharedNotificationRegistration.refreshFromCache(uid: uid) }
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .list, .sound, .badge])
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let userInfo = response.notification.request.content.userInfo
        if let taskListId = userInfo["taskListId"] as? String, isSafeId(taskListId) {
            SharedNotificationNavigation.pending = .taskList(taskListId)
            NotificationCenter.default.post(name: .lightlistOpenTaskList, object: taskListId)
        } else if userInfo["reminderId"] is String {
            SharedNotificationNavigation.pending = .reminders
            NotificationCenter.default.post(name: .lightlistOpenReminders, object: nil)
        }
        completionHandler()
    }
}

@main
struct LightlistApp: App {
    @UIApplicationDelegateAdaptor(LightlistAppDelegate.self) private var appDelegate
    @State private var pendingDeepLink: PendingDeepLink?

    init() {
        FirebaseApp.configure()
        let firestore = Firestore.firestore()
        let firestoreSettings = firestore.settings
        #if DEBUG
            // UI テスト（Tests/UI）だけが渡す。dev の project へ接続せず emulator を使う
            if let emulatorHost = ProcessInfo.processInfo.environment["LIGHTLIST_EMULATOR_HOST"] {
                Auth.auth().useEmulator(withHost: emulatorHost, port: 9199)
                firestoreSettings.host = "\(emulatorHost):8180"
                firestoreSettings.isSSLEnabled = false
            }
        #endif
        firestoreSettings.cacheSettings = PersistentCacheSettings(sizeBytes: NSNumber(value: FirestoreCacheSizeUnlimited))
        firestore.settings = firestoreSettings
        // 永続化済みの currentUser で、認証の確定と初回描画を待たずに一覧の購読を始める
        TaskListsSource.shared.bind(uid: Auth.auth().currentUser?.uid)
        warmUpStartupData(db: firestore)
        if let titleFont = UIFont(name: "GenInterfaceJP-SemiBold", size: 17) {
            UINavigationBar.appearance().titleTextAttributes = [
                .font: UIFontMetrics(forTextStyle: .headline).scaledFont(for: titleFont)
            ]
        }
        if let segmentFont = UIFont(name: "GenInterfaceJP-SemiBold", size: 15) {
            UISegmentedControl.appearance().setTitleTextAttributes(
                [.font: UIFontMetrics(forTextStyle: .subheadline).scaledFont(for: segmentFont)], for: .normal)
        }
        _ = Auth.auth().addStateDidChangeListener { _, user in
            Crashlytics.crashlytics().setUserID(user?.uid ?? "")
        }
    }

    var body: some Scene {
        WindowGroup {
            RootView(pendingDeepLink: $pendingDeepLink)
                // AccentColor アセットだけでは標準の Menu / Picker / Button がシステムの青になる OS がある
                .tint(AppPalette.primary)
                .onOpenURL { url in
                    pendingDeepLink = parseDeepLink(url)
                }
        }
    }
}
