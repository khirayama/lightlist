@preconcurrency import FirebaseAuth
@preconcurrency import FirebaseFirestore
import Foundation
import SwiftUI
import UIKit

let cachedThemeKey = "lightlist.theme"

let cachedLanguageKey = "lightlist.language"

let cachedStartupViewKey = "lightlist.startupView"

@MainActor
final class AutoSortOverrideStore: ObservableObject {
    static let shared = AutoSortOverrideStore()

    @Published private var values: [String: Bool] = [:]

    func value(for uid: String?, fallback: Bool) -> Bool {
        guard let uid else { return fallback }
        return values[uid] ?? fallback
    }

    func set(_ value: Bool, for uid: String) {
        if values[uid] != value {
            values[uid] = value
        }
    }

    func clear(for uid: String) {
        if values[uid] != nil {
            values.removeValue(forKey: uid)
        }
    }

    func clearAll() {
        if !values.isEmpty {
            values.removeAll()
        }
    }
}

@MainActor private let lightImpactGenerator = UIImpactFeedbackGenerator(style: .light)

@MainActor private let mediumImpactGenerator = UIImpactFeedbackGenerator(style: .medium)

@MainActor private let selectionFeedbackGenerator = UISelectionFeedbackGenerator()

@MainActor private let notificationFeedbackGenerator = UINotificationFeedbackGenerator()

@MainActor var isHapticsEnabled = false

@MainActor private var lastReorderFeedbackTime: TimeInterval = 0

private let reorderFeedbackMinimumInterval: TimeInterval = 0.05

@MainActor func triggerLightImpact() {
    guard isHapticsEnabled, !UIAccessibility.isReduceMotionEnabled else { return }
    lightImpactGenerator.impactOccurred()
    lightImpactGenerator.prepare()
}

@MainActor func triggerMediumImpact() {
    guard isHapticsEnabled, !UIAccessibility.isReduceMotionEnabled else { return }
    mediumImpactGenerator.impactOccurred()
    mediumImpactGenerator.prepare()
}

@MainActor func triggerSelectionFeedback() {
    guard isHapticsEnabled, !UIAccessibility.isReduceMotionEnabled else { return }
    selectionFeedbackGenerator.selectionChanged()
    selectionFeedbackGenerator.prepare()
}

@MainActor func triggerReorderFeedback() {
    guard isHapticsEnabled, !UIAccessibility.isReduceMotionEnabled else { return }
    let now = ProcessInfo.processInfo.systemUptime
    guard now - lastReorderFeedbackTime >= reorderFeedbackMinimumInterval else { return }
    lastReorderFeedbackTime = now
    selectionFeedbackGenerator.selectionChanged()
    selectionFeedbackGenerator.prepare()
}

@MainActor func triggerWarningFeedback() {
    guard isHapticsEnabled, !UIAccessibility.isReduceMotionEnabled else { return }
    notificationFeedbackGenerator.notificationOccurred(.warning)
    notificationFeedbackGenerator.prepare()
}

@MainActor func triggerSuccessFeedback() {
    guard isHapticsEnabled, !UIAccessibility.isReduceMotionEnabled else { return }
    notificationFeedbackGenerator.notificationOccurred(.success)
    notificationFeedbackGenerator.prepare()
}

struct RootEnvironment: ViewModifier {
    let colorScheme: ColorScheme?
    let locale: Locale
    let calendar: Calendar
    let layoutDirection: LayoutDirection

    func body(content: Content) -> some View {
        content
            .overlay(alignment: .bottom) { OfflineNotice() }
            .font(AppTypography.body)
            .preferredColorScheme(colorScheme)
            .environment(\.locale, locale)
            .environment(\.calendar, calendar)
            .environment(\.layoutDirection, layoutDirection)
    }
}

enum StartupSettingsCache {
    private static let uidKey = "lightlist.settingsUid"
    private static let taskInsertPositionKey = "lightlist.taskInsertPosition"
    private static let autoSortKey = "lightlist.autoSort"
    private static let notifySharedListUpdatesKey = "lightlist.notifySharedListUpdates"
    private static let notifyRemindersKey = "lightlist.notifyReminders"
    private static let hapticsEnabledKey = "lightlist.hapticsEnabled"

    static func read(uid: String) -> SettingsViewModel.Settings? {
        let defaults = UserDefaults.standard
        guard defaults.string(forKey: uidKey) == uid,
            let theme = defaults.string(forKey: cachedThemeKey),
            let language = defaults.string(forKey: cachedLanguageKey),
            let taskInsertPosition = defaults.string(forKey: taskInsertPositionKey),
            defaults.object(forKey: autoSortKey) != nil
        else {
            return nil
        }
        return SettingsViewModel.Settings.validated(
            theme: theme,
            language: language,
            taskInsertPosition: taskInsertPosition,
            autoSort: defaults.bool(forKey: autoSortKey),
            notifySharedListUpdates: defaults.bool(forKey: notifySharedListUpdatesKey),
            notifyReminders: defaults.bool(forKey: notifyRemindersKey),
            hapticsEnabled: defaults.bool(forKey: hapticsEnabledKey),
            startupView: defaults.string(forKey: cachedStartupViewKey)
        )
    }

    static func write(uid: String, settings: SettingsViewModel.Settings) {
        guard read(uid: uid) != settings else { return }
        let defaults = UserDefaults.standard
        defaults.set(uid, forKey: uidKey)
        defaults.set(settings.theme, forKey: cachedThemeKey)
        defaults.set(settings.language, forKey: cachedLanguageKey)
        defaults.set(settings.taskInsertPosition, forKey: taskInsertPositionKey)
        defaults.set(settings.autoSort, forKey: autoSortKey)
        defaults.set(settings.notifySharedListUpdates, forKey: notifySharedListUpdatesKey)
        defaults.set(settings.notifyReminders, forKey: notifyRemindersKey)
        defaults.set(settings.hapticsEnabled, forKey: hapticsEnabledKey)
        defaults.set(settings.startupView, forKey: cachedStartupViewKey)
    }

    static func clear() {
        for key in [
            uidKey, cachedThemeKey, cachedLanguageKey, taskInsertPositionKey, autoSortKey,
            notifySharedListUpdatesKey, notifyRemindersKey, hapticsEnabledKey, cachedStartupViewKey,
        ] {
            UserDefaults.standard.removeObject(forKey: key)
        }
    }
}

@MainActor
final class SettingsViewModel: ObservableObject {
    struct Settings: Equatable {
        var theme: String = "system"
        var language: String = "ja"
        var taskInsertPosition: String = "top"
        var autoSort: Bool = true
        var notifySharedListUpdates: Bool = false
        var notifyReminders: Bool = false
        var hapticsEnabled: Bool = false
        var startupView: String = "taskList"

        static let themes: Set<String> = ["system", "light", "dark"]
        static let taskInsertPositions: Set<String> = ["top", "bottom"]

        // 保存値や Firestore の値に不正なものがあれば nil を返す
        static func validated(
            theme: String,
            language: String,
            taskInsertPosition: String,
            autoSort: Bool,
            notifySharedListUpdates: Bool,
            notifyReminders: Bool,
            hapticsEnabled: Bool,
            startupView: String?
        ) -> Settings? {
            guard themes.contains(theme), isSupportedLanguage(language), taskInsertPositions.contains(taskInsertPosition)
            else { return nil }
            return Settings(
                theme: theme,
                language: language,
                taskInsertPosition: taskInsertPosition,
                autoSort: autoSort,
                notifySharedListUpdates: notifySharedListUpdates,
                notifyReminders: notifyReminders,
                hapticsEnabled: hapticsEnabled,
                startupView: normalizedStartupView(startupView)
            )
        }
    }

    @Published private(set) var settings: Settings? = nil
    @Published private(set) var registeredNotificationToken: String?
    @Published var userEmail: String = ""

    var taskInsertPosition: String { settings?.taskInsertPosition ?? "top" }
    @Published private(set) var isLoading = true
    @Published private(set) var hasError = false
    @Published private var isCreatingInitialData = false

    // 初期データの作成が終わるまで、タスクリストが 0 件でも「リストがない」とは扱わない
    var isInitialDataReady: Bool { !isLoading && !isCreatingInitialData }

    private let db = Firestore.firestore()
    private var settingsListener: ListenerRegistration?
    private var currentUid: String?
    private var settingsExisted = false
    private var initialLanguage = "ja"
    private let retry = ListenerRetryScheduler()
    private let autoSortOverrides = AutoSortOverrideStore.shared
    private var pendingSettings: Settings?
    private var latestSettings: Settings?
    private var settingsMutationRevision = 0

    private func resolveSettings(_ record: FirestoreSettingsRecord) -> Settings? {
        Settings.validated(
            theme: record.theme ?? "system",
            language: record.language ?? "ja",
            taskInsertPosition: record.taskInsertPosition ?? "top",
            autoSort: record.autoSort ?? true,
            notifySharedListUpdates: record.notifySharedListUpdates ?? false,
            notifyReminders: record.notifyReminders ?? false,
            hapticsEnabled: record.hapticsEnabled ?? false,
            startupView: record.startupView
        )
    }

    func bind(uid: String?, initialLanguage: String) {
        self.initialLanguage = initialLanguage
        guard currentUid != uid else { return }
        reset()
        currentUid = uid
        guard let uid else {
            isLoading = false
            return
        }
        userEmail = Auth.auth().currentUser?.email ?? ""
        isLoading = true
        hasError = false
        settings = StartupSettingsCache.read(uid: uid)
        installSettingsListener(uid: uid)
    }

    func refreshUserEmail() {
        guard currentUid != nil else { return }
        Task { @MainActor in
            try? await Auth.auth().currentUser?.reload()
            let email = Auth.auth().currentUser?.email ?? ""
            if email != userEmail {
                userEmail = email
            }
        }
    }

    func reset() {
        retry.cancel()
        settingsListener?.remove()
        settingsListener = nil
        currentUid = nil
        settingsExisted = false
        settings = nil
        registeredNotificationToken = nil
        pendingSettings = nil
        latestSettings = nil
        settingsMutationRevision = 0
        isLoading = false
        hasError = false
        isCreatingInitialData = false
    }

    private func installSettingsListener(uid: String) {
        settingsListener?.remove()
        settingsListener = db.collection("settings").document(uid)
            .addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, error in
                guard let self, self.currentUid == uid else { return }
                if let error {
                    self.settingsListener?.remove()
                    self.settingsListener = nil
                    self.setLoadState(isLoading: false, hasError: true)
                    self.retry.fail(source: "settings", error: error) { [weak self] in
                        guard let self, self.currentUid == uid else { return }
                        self.installSettingsListener(uid: uid)
                    }
                    return
                }
                if snapshot?.exists == true {
                    self.settingsExisted = true
                } else if self.settingsExisted {
                    return
                }
                let registeredNotificationToken = SharedNotificationRegistration.registeredToken(in: snapshot)
                if self.registeredNotificationToken != registeredNotificationToken {
                    self.registeredNotificationToken = registeredNotificationToken
                }
                if snapshot?.metadata.isServerConfirmed == true {
                    self.retry.markHealthy()
                }
                let isMissing = snapshot?.metadata.isServerConfirmed == true && snapshot?.exists == false
                if !self.isCreatingInitialData, Auth.auth().currentUser?.uid == uid,
                    isMissing || InitialUserData.isCreating(uid: uid)
                {
                    let language = self.initialLanguage
                    self.isCreatingInitialData = true
                    Task { @MainActor in
                        await ensureInitialUserData(uid: uid, language: language)
                        if self.currentUid == uid { self.isCreatingInitialData = false }
                    }
                }
                guard let data = decodeSettingsRecord(from: snapshot),
                    let settings = self.resolveSettings(data)
                else {
                    self.setLoadState(isLoading: false, hasError: true)
                    return
                }
                if self.autoSortOverrides.value(for: uid, fallback: settings.autoSort) == settings.autoSort {
                    self.autoSortOverrides.clear(for: uid)
                }
                self.latestSettings = settings
                let nextSettings = self.pendingSettings ?? settings
                if self.settings != nextSettings {
                    self.settings = nextSettings
                }
                self.setLoadState(isLoading: false, hasError: false)
                if snapshot?.exists == true {
                    StartupSettingsCache.write(uid: uid, settings: settings)
                }
            }
    }

    private func setLoadState(isLoading: Bool, hasError: Bool) {
        if self.isLoading != isLoading {
            self.isLoading = isLoading
        }
        if self.hasError != hasError {
            self.hasError = hasError
        }
    }

    func updateSettings(
        _ partial: [String: Any],
        onSuccess: (@MainActor @Sendable () -> Void)? = nil,
        onFailure: (@MainActor @Sendable () -> Void)? = nil
    ) {
        guard let uid = currentUid, let previousSettings = settings else { return }
        var optimisticSettings = previousSettings
        if let theme = partial["theme"] as? String, Settings.themes.contains(theme) {
            optimisticSettings.theme = theme
        }
        if let language = partial["language"] as? String, isSupportedLanguage(language) {
            optimisticSettings.language = language
        }
        if let position = partial["taskInsertPosition"] as? String, Settings.taskInsertPositions.contains(position) {
            optimisticSettings.taskInsertPosition = position
        }
        if let autoSort = partial["autoSort"] as? Bool {
            optimisticSettings.autoSort = autoSort
        }
        if let notifySharedListUpdates = partial["notifySharedListUpdates"] as? Bool {
            optimisticSettings.notifySharedListUpdates = notifySharedListUpdates
        }
        if let notifyReminders = partial["notifyReminders"] as? Bool {
            optimisticSettings.notifyReminders = notifyReminders
        }
        if let hapticsEnabled = partial["hapticsEnabled"] as? Bool {
            optimisticSettings.hapticsEnabled = hapticsEnabled
        }
        if let startupView = partial["startupView"] as? String {
            optimisticSettings.startupView = normalizedStartupView(startupView)
        }
        settingsMutationRevision += 1
        let mutationRevision = settingsMutationRevision
        pendingSettings = optimisticSettings
        settings = optimisticSettings
        var data = partial
        data["updatedAt"] = nowMillis()
        db.collection("settings").document(uid).setData(data, merge: true) { [weak self] error in
            Task { @MainActor in
                guard let self, self.currentUid == uid else { return }
                if error != nil {
                    if self.settingsMutationRevision == mutationRevision {
                        self.pendingSettings = nil
                        self.settings = self.latestSettings ?? previousSettings
                    }
                    SyncFailureCenter.shared.report()
                    onFailure?()
                } else {
                    if self.settingsMutationRevision == mutationRevision {
                        self.pendingSettings = nil
                        if let latestSettings = self.latestSettings, self.settings != latestSettings {
                            self.settings = latestSettings
                        }
                    }
                    onSuccess?()
                }
            }
        }
    }

    func signOut() throws {
        try Auth.auth().signOut()
    }

    func deleteAccount(password: String, onSuccess: @escaping () -> Void, onError: @escaping (Error) -> Void) {
        guard let uid = Auth.auth().currentUser?.uid else { return }
        Task { @MainActor [db] in
            do {
                let user = try await reauthenticatedUser(password: password)
                let taskListOrderRef = db.collection("taskListOrder").document(uid)
                let orderSnapshot = try await taskListOrderRef.getDocument(source: .server)
                let taskListIds = orderedTaskListIds(from: orderSnapshot.data())
                let ownMemberKey = memberKey(uid: uid)
                for taskListId in taskListIds {
                    guard isSafeId(taskListId) else { continue }
                    let taskListRef = db.collection("taskLists").document(taskListId)
                    let taskListSnapshot: DocumentSnapshot
                    do {
                        taskListSnapshot = try await taskListRef.getDocument(source: .server)
                    } catch  where isPermissionDenied(error) {
                        continue
                    }
                    guard taskListSnapshot.exists else { continue }
                    guard stringArray(taskListSnapshot.data()?["memberKeys"])?.contains(ownMemberKey) == true else { continue }
                    try await makeTaskListMembershipRemovalBatch(
                        db: db,
                        taskListOrderRef: taskListOrderRef,
                        taskListId: taskListId,
                        taskListSnapshot: taskListSnapshot
                    ).commit()
                }
                let batch = db.batch()
                batch.deleteDocument(db.collection("settings").document(uid))
                batch.deleteDocument(db.collection("taskListOrder").document(uid))
                try await batch.commit()
                try await user.delete()
                onSuccess()
            } catch {
                onError(error)
            }
        }
    }

    private func reauthenticatedUser(password: String) async throws -> User {
        guard let user = Auth.auth().currentUser, let email = user.email, !password.isEmpty else {
            throw appError()
        }
        try await user.reauthenticate(with: EmailAuthProvider.credential(withEmail: email, password: password))
        return user
    }

    func sendEmailChangeVerification(newEmail: String, password: String) async throws {
        let user = try await reauthenticatedUser(password: password)
        let auth = Auth.auth()
        let previousLanguageCode = auth.languageCode
        auth.languageCode = normalizeLanguageCode(settings?.language ?? "ja")
        defer { auth.languageCode = previousLanguageCode }
        try await user.sendEmailVerification(beforeUpdatingEmail: newEmail)
    }

    func changePassword(currentPassword: String, newPassword: String) async throws {
        try await reauthenticatedUser(password: currentPassword).updatePassword(to: newPassword)
    }
}
