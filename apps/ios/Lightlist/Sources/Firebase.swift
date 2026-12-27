import FirebaseAnalytics
@preconcurrency import FirebaseAuth
import FirebaseCrashlytics
@preconcurrency import FirebaseFirestore
import FirebaseMessaging
import Foundation
import Network
import SwiftUI
import UIKit
import UserNotifications
import os

private let appLogger = Logger(subsystem: "app.lightlist.ios", category: "runtime")

func log(_ eventName: String, _ params: [String: Any]? = nil) {
    #if DEBUG
        appLogger.debug("analytics event: \(eventName, privacy: .public)")
    #endif
    Analytics.logEvent(eventName, parameters: params)
}

func syncErrorCategory(_ error: Error) -> String {
    "code_\((error as NSError).code)"
}

private func logSyncListenerError(source: String, error: Error) {
    let category = syncErrorCategory(error)
    log("app_sync_listener_error", ["source": source, "error_category": category])
    let crashError = NSError(domain: "com.lightlist.sync.\(source)", code: (error as NSError).code, userInfo: nil)
    Crashlytics.crashlytics().record(error: crashError)
}

func logAppEvent(_ eventName: String, _ params: [String: Any]? = nil) {
    log("app_\(eventName)", params)
}

func logException(operation: String, errorCategory: String? = nil) {
    var params: [String: Any] = ["operation": operation]
    if let errorCategory {
        params["error_category"] = errorCategory
    }
    log("app_exception", params)
    let error = NSError(domain: "com.lightlist.\(operation)", code: 0, userInfo: nil)
    Crashlytics.crashlytics().record(error: error)
}

// cache だけの snapshot や未送信の書き込みを含む snapshot は、サーバーとの同期を示さない
extension SnapshotMetadata {
    nonisolated var isServerConfirmed: Bool { !isFromCache && !hasPendingWrites }
}

func cacheFirstDocument(_ reference: DocumentReference) async throws -> DocumentSnapshot {
    if let snapshot = try? await reference.getDocument(source: .cache) {
        return snapshot
    }
    return try await reference.getDocument()
}

nonisolated func commitReportingFailure(_ batch: WriteBatch) {
    batch.commit { error in
        guard error != nil else { return }
        Task { @MainActor in SyncFailureCenter.shared.report() }
    }
}

nonisolated func memberKey(uid: String) -> String {
    sha256Hex("lightlist-member:\(uid)")
}

func memberTaskListsQuery(db: Firestore, uid: String) -> Query {
    db.collection("taskLists").whereField("memberKeys", arrayContains: memberKey(uid: uid))
}

@MainActor
final class ListenerRetryScheduler {
    private var task: Task<Void, Never>?
    private var delayNanoseconds: UInt64 = 1_000_000_000
    private var reportedError = false

    func fail(source: String, error: Error, retry: @escaping @MainActor () -> Void) {
        if !reportedError {
            logSyncListenerError(source: source, error: error)
            reportedError = true
        }
        guard task == nil else { return }
        let delay = delayNanoseconds
        delayNanoseconds = min(delayNanoseconds * 2, 30_000_000_000)
        task = Task { @MainActor [weak self] in
            do { try await Task.sleep(nanoseconds: delay) } catch { return }
            guard let self, !Task.isCancelled else { return }
            self.task = nil
            retry()
        }
    }

    func markHealthy() {
        delayNanoseconds = 1_000_000_000
        reportedError = false
    }

    func cancel() {
        task?.cancel()
        task = nil
        markHealthy()
    }
}

@MainActor final class NetworkStatus: ObservableObject {
    static let shared = NetworkStatus()

    @Published private(set) var isOnline = true
    private let monitor = NWPathMonitor()

    private init() {
        monitor.pathUpdateHandler = { [weak self] path in
            let isOnline = path.status == .satisfied
            Task { @MainActor in
                if let self, self.isOnline != isOnline {
                    self.isOnline = isOnline
                }
            }
        }
        monitor.start(queue: DispatchQueue(label: "com.lightlist.network-status"))
    }
}

@MainActor final class SyncFailureCenter: ObservableObject {
    static let shared = SyncFailureCenter()

    @Published private(set) var hasFailure = false
    @Published private(set) var failureRevision = 0

    func report() {
        hasFailure = true
        failureRevision += 1
    }

    func dismiss() {
        hasFailure = false
    }
}

@MainActor
enum SharedNotificationRegistration {
    private static let deviceIdKey = "lightlist.notificationDeviceId"
    private static var apnsWaiters: [UUID: CheckedContinuation<Void, Error>] = [:]
    private static var apnsTimeoutTask: Task<Void, Never>?
    private static let tokenOwnerKey = "lightlist.notificationTokenOwnerUid"
    private static var staleTokenReleaseTask: Task<Void, Error>?

    static func releaseStaleToken() async throws {
        if let staleTokenReleaseTask {
            try await staleTokenReleaseTask.value
            return
        }
        guard let ownerUid = UserDefaults.standard.string(forKey: tokenOwnerKey),
            ownerUid != Auth.auth().currentUser?.uid
        else { return }
        let task = Task { @MainActor in
            defer { staleTokenReleaseTask = nil }
            try await Messaging.messaging().deleteToken()
            UserDefaults.standard.removeObject(forKey: tokenOwnerKey)
        }
        staleTokenReleaseTask = task
        try await task.value
    }

    private static func waitForAPNsRegistration() async throws {
        if Messaging.messaging().apnsToken != nil { return }
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            apnsWaiters[UUID()] = continuation
            guard apnsWaiters.count == 1 else { return }
            apnsTimeoutTask = Task {
                do {
                    try await Task.sleep(nanoseconds: 15_000_000_000)
                } catch {
                    return
                }
                completeAPNsRegistration(error: NSError(domain: "LightlistNotifications", code: 2))
            }
            UIApplication.shared.registerForRemoteNotifications()
        }
    }

    static func completeAPNsRegistration(error: Error? = nil) {
        apnsTimeoutTask?.cancel()
        apnsTimeoutTask = nil
        let waiters = apnsWaiters.values
        apnsWaiters = [:]
        for waiter in waiters {
            if let error {
                waiter.resume(throwing: error)
            } else {
                waiter.resume()
            }
        }
    }

    private static func registrationToken(uid: String) async throws -> String {
        try await releaseStaleToken()
        try await waitForAPNsRegistration()
        let token = try await fetchRegistrationToken()
        guard Auth.auth().currentUser?.uid == uid else { throw CancellationError() }
        UserDefaults.standard.set(uid, forKey: tokenOwnerKey)
        return token
    }

    private static func fetchRegistrationToken() async throws -> String {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<String, Error>) in
            Messaging.messaging().token { token, error in
                if let error {
                    continuation.resume(throwing: error)
                } else if let token {
                    continuation.resume(returning: token)
                } else {
                    continuation.resume(throwing: NSError(domain: "LightlistNotifications", code: 1))
                }
            }
        }
    }

    private static var deviceId: String {
        if let value = UserDefaults.standard.string(forKey: deviceIdKey) {
            return value
        }
        let value = UUID().uuidString.lowercased()
        UserDefaults.standard.set(value, forKey: deviceIdKey)
        return value
    }

    static func registeredToken(in snapshot: DocumentSnapshot?) -> String? {
        guard let deviceId = UserDefaults.standard.string(forKey: deviceIdKey),
            let devices = snapshot?.data()?["notificationDevices"] as? [String: Any],
            let device = devices[deviceId] as? [String: Any]
        else { return nil }
        return device["token"] as? String
    }

    private static func isAuthorized() async -> Bool {
        switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
        case .authorized, .provisional, .ephemeral:
            return true
        default:
            return false
        }
    }

    enum EnableResult {
        case enabled
        case permissionDenied
        case unavailable
    }

    static func requestPermissionAndEnable(uid: String, preference: String) async throws -> EnableResult {
        let center = UNUserNotificationCenter.current()
        let token: String
        do {
            let authorized: Bool
            if await center.notificationSettings().authorizationStatus == .notDetermined {
                authorized = try await center.requestAuthorization(options: [.alert, .sound, .badge])
            } else {
                authorized = await isAuthorized()
            }
            guard authorized else { return .permissionDenied }
            token = try await registrationToken(uid: uid)
        } catch {
            return .unavailable
        }
        try await saveDevice(uid: uid, token: token, enablePreference: preference)
        return .enabled
    }

    static func refresh(uid: String, registeredToken: String?) async {
        do {
            guard await isAuthorized() else { return }
            let token = try await registrationToken(uid: uid)
            guard token != registeredToken else { return }
            try await saveDevice(uid: uid, token: token, enablePreference: nil)
        } catch {
            return
        }
    }

    static func refreshFromCache(uid: String) async {
        guard
            let settings = try? await Firestore.firestore().collection("settings").document(uid)
                .getDocument(source: .cache),
            settings.data()?["notifySharedListUpdates"] as? Bool == true
                || settings.data()?["notifyReminders"] as? Bool == true
        else { return }
        await refresh(uid: uid, registeredToken: registeredToken(in: settings))
    }

    private static func saveDevice(uid: String, token: String, enablePreference: String?) async throws {
        guard Auth.auth().currentUser?.uid == uid else { throw CancellationError() }
        try Task.checkCancellation()
        var fields: [String: Any] = [
            "notificationDevices.\(deviceId)": [
                "token": token,
                "platform": "ios",
                "updatedAt": nowMillis(),
            ]
        ]
        if let enablePreference {
            fields[enablePreference] = true
            fields["updatedAt"] = nowMillis()
        }
        try await Firestore.firestore().collection("settings").document(uid).updateData(fields)
    }

    @MainActor
    private static func removeDeviceRecord(uid: String, deviceId: String, registered: Bool) async {
        guard registered else { return }
        let removal: [String: Any] = ["notificationDevices.\(deviceId)": FieldValue.delete()]
        try? await Firestore.firestore().collection("settings").document(uid).updateData(removal)
    }

    @MainActor
    private static func deleteRegistrationToken() async {
        if (try? await Messaging.messaging().deleteToken()) != nil {
            UserDefaults.standard.removeObject(forKey: tokenOwnerKey)
        }
    }

    private static func enqueueUpdate(_ reference: DocumentReference, _ fields: [String: Any]) {
        reference.updateData(fields) { _ in }
    }

    static func removeCurrentDevice(uid: String, isOnline: Bool) async {
        guard let deviceId = UserDefaults.standard.string(forKey: deviceIdKey) else { return }
        let reference = Firestore.firestore().collection("settings").document(uid)
        let registered = registeredToken(in: try? await reference.getDocument(source: .cache)) != nil
        let removal: [String: Any] = ["notificationDevices.\(deviceId)": FieldValue.delete()]
        guard isOnline else {
            if registered {
                enqueueUpdate(reference, removal)
            }
            return
        }
        let needsTokenDeletion = registered || UserDefaults.standard.string(forKey: tokenOwnerKey) != nil
        _ = await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
            let check = PendingWritesCheck(continuation)
            Task { @MainActor in
                async let record: Void = removeDeviceRecord(uid: uid, deviceId: deviceId, registered: registered)
                if needsTokenDeletion {
                    await deleteRegistrationToken()
                }
                await record
                check.finish(false)
            }
            check.timeoutTask = Task { @MainActor in
                try? await Task.sleep(nanoseconds: 3_000_000_000)
                check.finish(true)
            }
        }
    }
}

@MainActor
func enableNotificationPreference(uid: String, preference: String) async -> String? {
    do {
        switch try await SharedNotificationRegistration.requestPermissionAndEnable(uid: uid, preference: preference) {
        case .enabled:
            return nil
        case .permissionDenied:
            return "settings.notifications.permissionDenied"
        case .unavailable:
            return "settings.notifications.unavailable"
        }
    } catch {
        return "auth.error.general"
    }
}

@MainActor
func enableReminderNotifications(uid: String) async -> String? {
    let messageKey = await enableNotificationPreference(uid: uid, preference: "notifyReminders")
    if messageKey == nil {
        logAppEvent("settings_reminder_notifications_change", ["enabled": true])
    }
    return messageKey
}

func disabledNotificationFields(key: String, settings: SettingsViewModel.Settings) -> [String: Any] {
    let otherEnabled = key == "notifyReminders" ? settings.notifySharedListUpdates : settings.notifyReminders
    var fields: [String: Any] = [key: false]
    if !otherEnabled {
        // setData(merge:) は空の map で既存の端末を消さないため、field ごと削除する
        fields["notificationDevices"] = FieldValue.delete()
    }
    return fields
}
