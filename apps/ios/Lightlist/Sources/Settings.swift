import CryptoKit
@preconcurrency import FirebaseFirestore
import Foundation
import Security
import SwiftUI
import UIKit

private struct ManualLicense: Decodable, Identifiable {
    let id: String
    let name: String
    let license: String
    let source: String?
    let text: String
}

private struct GeneratedLicense: Identifiable {
    let id: String
    let title: String
    let text: String
}

private func loadManualLicenses() -> [ManualLicense] {
    guard let url = Bundle.main.url(forResource: "manual-licenses", withExtension: "json"),
        let data = try? Data(contentsOf: url),
        let licenses = try? JSONDecoder().decode([ManualLicense].self, from: data)
    else {
        return []
    }
    return licenses
}

private func loadGeneratedLicenses() -> [GeneratedLicense] {
    guard let url = Bundle.main.url(forResource: "Acknowledgements", withExtension: "plist", subdirectory: "Acknowledgements"),
        let data = try? Data(contentsOf: url),
        let plist = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any],
        let specifiers = plist["PreferenceSpecifiers"] as? [[String: Any]]
    else {
        return []
    }
    return specifiers.compactMap { item in
        guard let title = item["Title"] as? String,
            let text = item["FooterText"] as? String
        else {
            return nil
        }
        return GeneratedLicense(id: title, title: title, text: text)
    }
}

let supportedLanguages: [(code: String, name: String)] = [
    ("ja", "日本語"), ("en", "English"), ("es", "Español"),
    ("de", "Deutsch"), ("fr", "Français"), ("ko", "한국어"),
    ("zh-CN", "简体中文"), ("hi", "हिन्दी"), ("ar", "العربية"),
    ("pt-BR", "Português (Brasil)"), ("id", "Bahasa Indonesia"),
]

struct SettingsSection<Content: View>: View {
    let title: String
    @ViewBuilder let content: () -> Content

    var body: some View {
        Section {
            content()
        } header: {
            Text(title)
                .font(AppTypography.footnoteSemibold)
                .foregroundStyle(AppPalette.mutedText)
                .textCase(nil)
                .accessibilityAddTraits(.isHeader)
        }
        .listRowBackground(AppPalette.cardSurface)
        .listRowSeparatorTint(AppPalette.border)
    }
}

struct SettingsPage<Content: View>: View {
    let title: String
    let showsBackButton: Bool
    @ViewBuilder let content: () -> Content

    var body: some View {
        Form {
            if !showsBackButton {
                AppPageTitle(title: title)
                    .settingsPlainRow()
            }
            content()
        }
        .scrollContentBackground(.hidden)
        .frame(maxWidth: AppMetrics.settingsMaxWidth)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(AppPalette.pageBackground.ignoresSafeArea())
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(showsBackButton ? .visible : .hidden, for: .navigationBar)
    }
}

private extension View {
    func settingsPlainRow() -> some View {
        listRowInsets(EdgeInsets())
            .listRowBackground(Color.clear)
    }
}

private enum SettingsField {
    case newEmail, emailChangePassword, currentPassword, newPassword, confirmPassword, deletePassword
}

private enum SettingsFormRow {
    case emailChange, passwordChange
}

struct SettingsView: View {
    @EnvironmentObject var translations: Translations
    @FocusState private var focusedField: SettingsField?
    @AccessibilityFocusState private var focusedRow: SettingsFormRow?
    let currentUserId: String?
    var showsBackButton = true
    @EnvironmentObject private var viewModel: SettingsViewModel
    @ObservedObject private var autoSortOverrides = AutoSortOverrideStore.shared
    @State private var showSignOutAlert = false
    @State private var showDeleteSheet = false
    @State private var deletePassword = ""
    @State private var deleteError: String? = nil
    @State private var showEmailChangeForm = false
    @State private var showLicenses = false
    @State private var showApiTokens = false
    @State private var newEmail = ""
    @State private var emailChangePassword = ""
    @State private var showPasswordChangeForm = false
    @State private var currentPassword = ""
    @State private var newPassword = ""
    @State private var confirmPassword = ""
    @State private var passwordChangeError: String? = nil
    @State private var passwordChangeSuccess = false
    @State private var isChangingPassword = false
    @State private var emailChangeError: String? = nil
    @State private var emailChangeSuccess = false
    @State private var isChangingEmail = false
    @State private var errorMessage: String? = nil
    @State private var isDeletingAccount = false
    @State private var isSigningOut = false
    @State private var updatingNotificationKey: String? = nil
    @State private var isCheckingPendingWrites = false
    @State private var hasUnsyncedChanges = false
    @ObservedObject private var networkStatus = NetworkStatus.shared
    @Environment(\.scenePhase) private var scenePhase

    private var actionsDisabled: Bool {
        isSigningOut || isDeletingAccount || isCheckingPendingWrites
    }

    private func notificationToggle(
        settings: SettingsViewModel.Settings,
        key: String,
        titleKey: String,
        descriptionKey: String,
        log: @escaping (Bool) -> Void
    ) -> some View {
        let isOn = key == "notifyReminders" ? settings.notifyReminders : settings.notifySharedListUpdates
        return Toggle(
            isOn: Binding(
                get: { isOn || updatingNotificationKey == key },
                set: { enabled in
                    guard let uid = currentUserId, updatingNotificationKey == nil else { return }
                    errorMessage = nil
                    if enabled {
                        updatingNotificationKey = key
                        Task { @MainActor in
                            defer { updatingNotificationKey = nil }
                            if let messageKey = await enableNotificationPreference(uid: uid, preference: key) {
                                errorMessage = translations.t(messageKey)
                            } else {
                                log(true)
                            }
                        }
                    } else {
                        viewModel.updateSettings(
                            disabledNotificationFields(key: key, settings: settings),
                            onFailure: { errorMessage = translations.t("auth.error.general") }
                        )
                        log(false)
                    }
                }
            )
        ) {
            toggleLabel(titleKey: titleKey, descriptionKey: descriptionKey)
        }
        .tint(AppPalette.toggleTint)
        .disabled(actionsDisabled || updatingNotificationKey != nil || !networkStatus.isOnline)
    }

    private func toggleLabel(titleKey: String, descriptionKey: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(translations.t(titleKey))
            Text(translations.t(descriptionKey))
                .font(AppTypography.caption)
                .foregroundStyle(AppPalette.mutedText)
        }
    }

    var body: some View {
        SettingsPage(title: translations.t("settings.title"), showsBackButton: showsBackButton) {
            if let errorMessage {
                AppAlert(message: errorMessage)
                    .settingsPlainRow()
            }
            if viewModel.isLoading && viewModel.settings == nil {
                ProgressView()
                    .frame(maxWidth: .infinity, minHeight: 120)
                    .settingsPlainRow()
            } else {
                if viewModel.hasError {
                    AppAlert(message: translations.t("app.loadError"))
                        .settingsPlainRow()
                }
                SettingsSection(title: translations.t("settings.userInfo.title")) {
                    Text(viewModel.userEmail)
                        .textSelection(.enabled)
                    if showEmailChangeForm {
                        emailChangeForm
                    } else {
                        navigationRow(
                            label: translations.t("settings.emailChange.title"),
                            disabled: actionsDisabled || !networkStatus.isOnline
                        ) {
                            showEmailChangeForm = true
                        }
                        .accessibilityFocused($focusedRow, equals: .emailChange)
                        if !networkStatus.isOnline {
                            ConnectionRequiredNote()
                        }
                    }
                    if showPasswordChangeForm {
                        passwordChangeForm
                    } else {
                        navigationRow(
                            label: translations.t("settings.passwordChange.title"),
                            disabled: actionsDisabled || !networkStatus.isOnline
                        ) {
                            showPasswordChangeForm = true
                        }
                        .accessibilityFocused($focusedRow, equals: .passwordChange)
                    }
                    navigationRow(label: translations.t("settings.apiTokens.title"), disabled: actionsDisabled) {
                        showApiTokens = true
                    }
                }
                if let settings = viewModel.settings {
                    SettingsSection(title: translations.t("settings.display.title")) {
                        selectRow(
                            label: translations.t("settings.theme.title"),
                            value: settings.theme,
                            options: [
                                ("system", translations.t("settings.theme.system")),
                                ("light", translations.t("settings.theme.light")),
                                ("dark", translations.t("settings.theme.dark")),
                            ]
                        ) { theme in
                            logAppEvent("settings_theme_change", ["theme": theme])
                            viewModel.updateSettings(["theme": theme])
                        }
                        selectRow(
                            label: translations.t("settings.language.title"),
                            value: settings.language,
                            options: supportedLanguages.map { ($0.code, $0.name) }
                        ) { language in
                            logAppEvent("settings_language_change", ["language": language])
                            viewModel.updateSettings(["language": language])
                        }
                    }
                    SettingsSection(title: translations.t("settings.behavior.title")) {
                        selectRow(
                            label: translations.t("settings.startupView.title"),
                            value: normalizedStartupView(settings.startupView),
                            options: [
                                ("taskList", translations.t("settings.startupView.taskList")),
                                ("calendar", translations.t("settings.startupView.calendar")),
                                ("taskLists", translations.t("settings.startupView.taskLists")),
                            ]
                        ) { startupView in
                            logAppEvent("settings_startup_view_change", ["view": startupView])
                            viewModel.updateSettings(["startupView": startupView])
                        }
                        selectRow(
                            label: translations.t("settings.taskInsertPosition.title"),
                            value: settings.taskInsertPosition == "bottom" ? "bottom" : "top",
                            options: [
                                ("top", translations.t("settings.taskInsertPosition.top")),
                                ("bottom", translations.t("settings.taskInsertPosition.bottom")),
                            ]
                        ) { position in
                            logAppEvent("settings_task_insert_position_change", ["position": position])
                            viewModel.updateSettings(["taskInsertPosition": position])
                        }
                        Toggle(
                            isOn: Binding(
                                get: { autoSortOverrides.value(for: currentUserId, fallback: settings.autoSort) },
                                set: { enabled in
                                    guard let uid = currentUserId else { return }
                                    autoSortOverrides.set(enabled, for: uid)
                                    logAppEvent("settings_auto_sort_change", ["enabled": enabled])
                                    viewModel.updateSettings(
                                        ["autoSort": enabled],
                                        onFailure: {
                                            autoSortOverrides.clear(for: uid)
                                        }
                                    )
                                }
                            )
                        ) {
                            toggleLabel(titleKey: "settings.autoSort.title", descriptionKey: "settings.autoSort.enable")
                        }
                        .tint(AppPalette.toggleTint)
                        Toggle(
                            isOn: Binding(
                                get: { settings.hapticsEnabled },
                                set: { enabled in
                                    logAppEvent("settings_haptics_change", ["enabled": enabled])
                                    viewModel.updateSettings(
                                        ["hapticsEnabled": enabled],
                                        onFailure: { errorMessage = translations.t("auth.error.general") }
                                    )
                                }
                            )
                        ) {
                            toggleLabel(titleKey: "settings.haptics.title", descriptionKey: "settings.haptics.enable")
                        }
                        .tint(AppPalette.toggleTint)
                        notificationToggle(
                            settings: settings,
                            key: "notifySharedListUpdates",
                            titleKey: "settings.notifications.title",
                            descriptionKey: "settings.notifications.enable",
                            log: { logAppEvent("settings_shared_notifications_change", ["enabled": $0]) }
                        )
                        notificationToggle(
                            settings: settings,
                            key: "notifyReminders",
                            titleKey: "settings.reminderNotifications.title",
                            descriptionKey: "settings.reminderNotifications.enable",
                            log: { logAppEvent("settings_reminder_notifications_change", ["enabled": $0]) }
                        )
                        if !networkStatus.isOnline {
                            ConnectionRequiredNote()
                        }
                    }
                }
                SettingsSection(title: translations.t("settings.legal.title")) {
                    navigationRow(label: translations.t("settings.licenses.openSource")) {
                        showLicenses = true
                    }
                    navigationRow(label: translations.t("settings.licenses.bundledAssets")) {
                        showLicenses = true
                    }
                }
                SettingsSection(title: translations.t("settings.actions.title")) {
                    actionRow(
                        label: isSigningOut ? translations.t("settings.signingOut") : translations.t("settings.danger.signOut"),
                        disabled: actionsDisabled
                    ) {
                        requestSignOut()
                    }
                    actionRow(
                        label: isDeletingAccount
                            ? translations.t("settings.deletingAccount") : translations.t("settings.danger.deleteAccount"),
                        color: AppPalette.danger,
                        disabled: actionsDisabled || !networkStatus.isOnline
                    ) {
                        showDeleteSheet = true
                    }
                    if !networkStatus.isOnline {
                        ConnectionRequiredNote()
                    }
                }
            }
        }
        .navigationDestination(isPresented: $showLicenses) {
            LicensesView(showsBackButton: true)
        }
        .navigationDestination(isPresented: $showApiTokens) {
            ApiTokensView(currentUserId: currentUserId)
        }
        .onChange(of: currentUserId) { _, _ in
            isSigningOut = false
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                viewModel.refreshUserEmail()
            }
        }
        .alert(translations.t("auth.signOutConfirm.title"), isPresented: $showSignOutAlert) {
            Button(translations.t("common.cancel"), role: .cancel) {}
            Button(translations.t("auth.button.signOut")) {
                isSigningOut = true
                errorMessage = nil
                let uid = currentUserId
                let isOnline = networkStatus.isOnline
                Task { @MainActor in
                    if let uid {
                        await SharedNotificationRegistration.removeCurrentDevice(uid: uid, isOnline: isOnline)
                    }
                    do {
                        try viewModel.signOut()
                        logAppEvent("sign_out")
                    } catch {
                        isSigningOut = false
                        errorMessage = resolveAuthErrorMessage(translations: translations, error: error)
                    }
                }
            }
        } message: {
            Text(
                translations.t(hasUnsyncedChanges ? "auth.signOutConfirm.unsyncedMessage" : "auth.signOutConfirm.message")
            )
        }
        .sheet(
            isPresented: $showDeleteSheet,
            onDismiss: {
                deletePassword = ""
                deleteError = nil
            },
            content: { deleteAccountSheet }
        )
    }

    private var deleteAccountSheet: some View {
        AppDialog(
            title: translations.t("auth.deleteAccountConfirm.title"),
            description: translations.t("auth.deleteAccountConfirm.message"),
            cancel: AppDialogAction(title: translations.t("common.cancel"), disabled: isDeletingAccount) {
                showDeleteSheet = false
            },
            confirm: AppDialogAction(
                title: translations.t(isDeletingAccount ? "settings.deletingAccount" : "auth.button.delete"),
                disabled: deletePassword.isEmpty || isDeletingAccount || !networkStatus.isOnline,
                variant: .destructive,
                action: deleteAccount
            )
        ) {
            AppFormField(label: translations.t("auth.form.password"), error: deleteError) {
                SecureField(
                    "",
                    text: $deletePassword,
                    prompt: Text(translations.t("auth.form.password")).foregroundStyle(AppPalette.placeholder)
                )
                .accessibilityLabel(translations.t("auth.form.password"))
                .accessibilityHint(deleteError ?? "")
                .textContentType(.password)
                .focused($focusedField, equals: .deletePassword)
                .submitLabel(.done)
                .onSubmit(deleteAccount)
                .disabled(isDeletingAccount)
                .appField()
            }
        }
        .interactiveDismissDisabled(isDeletingAccount)
    }

    private func deleteAccount() {
        guard !deletePassword.isEmpty, !isDeletingAccount, networkStatus.isOnline else { return }
        let submittedField = focusedField
        isDeletingAccount = true
        deleteError = nil
        viewModel.deleteAccount(
            password: deletePassword,
            onSuccess: {
                logAppEvent("delete_account")
                isDeletingAccount = false
                showDeleteSheet = false
            },
            onError: { error in
                isDeletingAccount = false
                focusedField = submittedField
                deleteError = resolveAuthErrorMessage(translations: translations, error: error)
            }
        )
    }

    private var emailChangeForm: some View {
        VStack(alignment: .leading, spacing: 12) {
            if emailChangeSuccess {
                AppAlert(message: translations.t("settings.emailChange.successMessage"), variant: .success)
                Button(translations.t("common.close")) { closeEmailChangeForm() }
                    .buttonStyle(AppButtonStyle(variant: .ghost))
                    .frame(maxWidth: .infinity)
            } else {
                if let emailChangeError {
                    AppAlert(message: emailChangeError)
                }
                AppFormField(label: translations.t("settings.emailChange.newEmailLabel")) {
                    TextField(
                        "",
                        text: $newEmail,
                        prompt: Text(translations.t("settings.emailChange.newEmailPlaceholder")).foregroundStyle(AppPalette.placeholder)
                    )
                    .accessibilityLabel(translations.t("settings.emailChange.newEmailLabel"))
                    .textContentType(.emailAddress)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .disableAutocorrection(true)
                    .focused($focusedField, equals: .newEmail)
                    .submitLabel(.next)
                    .onSubmit { focusedField = .emailChangePassword }
                    .onAppear { focusedField = .newEmail }
                    .disabled(isChangingEmail)
                    .appField()
                }
                passwordField(
                    labelKey: "settings.passwordChange.currentPasswordLabel",
                    text: $emailChangePassword,
                    field: .emailChangePassword,
                    contentType: .password,
                    disabled: isChangingEmail,
                    submitLabel: .done,
                    onSubmit: submitEmailChange
                )
                HStack(spacing: 8) {
                    Spacer(minLength: 0)
                    Button(translations.t("common.cancel")) { closeEmailChangeForm() }
                        .buttonStyle(AppButtonStyle(variant: .secondary))
                        .disabled(isChangingEmail)
                    Button(
                        isChangingEmail
                            ? translations.t("settings.emailChange.submitting") : translations.t("settings.emailChange.submitButton")
                    ) {
                        submitEmailChange()
                    }
                    .buttonStyle(AppButtonStyle(variant: .primary))
                    .disabled(!canSubmitEmailChange)
                }
            }
        }
        .padding(.vertical, 4)
    }

    private var passwordChangeForm: some View {
        VStack(alignment: .leading, spacing: 12) {
            if passwordChangeSuccess {
                AppAlert(message: translations.t("settings.passwordChange.successMessage"), variant: .success)
                Button(translations.t("common.close")) { closePasswordChangeForm() }
                    .buttonStyle(AppButtonStyle(variant: .ghost))
                    .frame(maxWidth: .infinity)
            } else {
                Text(translations.t("settings.passwordChange.description"))
                    .font(AppTypography.caption)
                    .foregroundStyle(AppPalette.mutedText)
                if let passwordChangeError {
                    AppAlert(message: passwordChangeError)
                }
                passwordField(
                    labelKey: "settings.passwordChange.currentPasswordLabel",
                    text: $currentPassword,
                    field: .currentPassword,
                    contentType: .password,
                    disabled: isChangingPassword,
                    onSubmit: { focusedField = .newPassword }
                )
                .onAppear { focusedField = .currentPassword }
                passwordField(
                    labelKey: "settings.passwordChange.newPasswordLabel",
                    text: $newPassword,
                    field: .newPassword,
                    contentType: .newPassword,
                    disabled: isChangingPassword,
                    onSubmit: { focusedField = .confirmPassword }
                )
                passwordField(
                    labelKey: "settings.passwordChange.confirmPasswordLabel",
                    text: $confirmPassword,
                    field: .confirmPassword,
                    contentType: .newPassword,
                    disabled: isChangingPassword,
                    submitLabel: .done,
                    onSubmit: submitPasswordChange
                )
                HStack(spacing: 8) {
                    Spacer(minLength: 0)
                    Button(translations.t("common.cancel")) { closePasswordChangeForm() }
                        .buttonStyle(AppButtonStyle(variant: .secondary))
                        .disabled(isChangingPassword)
                    Button(
                        translations.t(
                            isChangingPassword ? "settings.passwordChange.submitting" : "settings.passwordChange.submitButton"
                        )
                    ) {
                        submitPasswordChange()
                    }
                    .buttonStyle(AppButtonStyle(variant: .primary))
                    .disabled(!canSubmitPasswordChange)
                }
            }
        }
        .padding(.vertical, 4)
    }

    private func passwordField(
        labelKey: String,
        text: Binding<String>,
        field: SettingsField,
        contentType: UITextContentType,
        disabled: Bool,
        submitLabel: SubmitLabel = .next,
        onSubmit: @escaping () -> Void
    ) -> some View {
        AppFormField(label: translations.t(labelKey)) {
            SecureField("", text: text)
                .accessibilityLabel(translations.t(labelKey))
                .textContentType(contentType)
                .focused($focusedField, equals: field)
                .submitLabel(submitLabel)
                .onSubmit(onSubmit)
                .disabled(disabled)
                .appField()
        }
    }

    private func requestSignOut() {
        guard !isCheckingPendingWrites else { return }
        isCheckingPendingWrites = true
        Task { @MainActor in
            hasUnsyncedChanges = await hasPendingWrites()
            isCheckingPendingWrites = false
            showSignOutAlert = true
        }
    }

    private func closeEmailChangeForm() {
        showEmailChangeForm = false
        newEmail = ""
        emailChangePassword = ""
        emailChangeError = nil
        emailChangeSuccess = false
        DispatchQueue.main.async { focusedRow = .emailChange }
    }

    private var canSubmitEmailChange: Bool {
        !isChangingEmail && !newEmail.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && !emailChangePassword.isEmpty && networkStatus.isOnline
    }

    private func submitEmailChange() {
        guard canSubmitEmailChange else { return }
        let submittedField = focusedField
        isChangingEmail = true
        emailChangeError = nil
        let trimmedEmail = newEmail.trimmingCharacters(in: .whitespacesAndNewlines)
        if let error = emailValidationError(trimmedEmail, translations: translations, rejectBlockedDomain: true) {
            isChangingEmail = false
            emailChangeError = error
            focusedField = .newEmail
            return
        }
        newEmail = trimmedEmail
        Task { @MainActor in
            defer {
                isChangingEmail = false
                if !emailChangeSuccess { focusedField = submittedField }
            }
            do {
                try await viewModel.sendEmailChangeVerification(newEmail: trimmedEmail, password: emailChangePassword)
                logAppEvent("email_change_requested")
                emailChangePassword = ""
                emailChangeSuccess = true
            } catch {
                emailChangeError = resolveAuthErrorMessage(translations: translations, error: error)
            }
        }
    }

    private func closePasswordChangeForm() {
        showPasswordChangeForm = false
        clearPasswordChangeFields()
        passwordChangeError = nil
        passwordChangeSuccess = false
        DispatchQueue.main.async { focusedRow = .passwordChange }
    }

    private var canSubmitPasswordChange: Bool {
        !isChangingPassword && !currentPassword.isEmpty && !newPassword.isEmpty && !confirmPassword.isEmpty
            && networkStatus.isOnline
    }

    private func clearPasswordChangeFields() {
        currentPassword = ""
        newPassword = ""
        confirmPassword = ""
    }

    private func submitPasswordChange() {
        guard canSubmitPasswordChange else { return }
        passwordChangeError = nil
        if newPassword.count < 8 {
            passwordChangeError = translations.t("auth.validation.password.tooShort")
            focusedField = .newPassword
        } else if newPassword != confirmPassword {
            passwordChangeError = translations.t("auth.validation.confirmPassword.notMatch")
            focusedField = .confirmPassword
        }
        guard passwordChangeError == nil else { return }
        let submittedField = focusedField
        isChangingPassword = true
        Task { @MainActor in
            defer {
                isChangingPassword = false
                if !passwordChangeSuccess { focusedField = submittedField }
            }
            do {
                try await viewModel.changePassword(currentPassword: currentPassword, newPassword: newPassword)
                logAppEvent("password_changed")
                clearPasswordChangeFields()
                passwordChangeSuccess = true
            } catch {
                passwordChangeError = resolveAuthErrorMessage(translations: translations, error: error)
            }
        }
    }

    private func selectRow(
        label: String,
        value: String,
        options: [(String, String)],
        onChange: @escaping (String) -> Void
    ) -> some View {
        Picker(
            label,
            selection: Binding(
                get: { value },
                set: { next in
                    if next != value { onChange(next) }
                }
            )
        ) {
            ForEach(options, id: \.0) { option in
                Text(option.1).tag(option.0)
            }
        }
    }

    private func navigationRow(
        label: String,
        disabled: Bool = false,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            HStack(spacing: 16) {
                Text(label)
                    .foregroundStyle(Color.primary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right")
                    .accessibilityHidden(true)
                    .appIconFont(size: 14, weight: .semibold)
                    .flipsForRightToLeftLayoutDirection(true)
                    .foregroundStyle(AppPalette.subtleIcon)
            }
        }
        .disabled(disabled)
    }

    private func actionRow(
        label: String,
        color: Color = .primary,
        disabled: Bool = false,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            Text(label)
                .foregroundStyle(color)
        }
        .disabled(disabled)
    }
}

struct ApiTokenRecord: Identifiable, Equatable {
    let id: String
    let name: String
    let createdAt: Int64
}

private let apiTokenNameMaxLength = 50

#if DEBUG

    private let mcpEndpointURL = "http://127.0.0.1:5001/lightlist-dev/asia-northeast1/mcp"
#else

    private let mcpEndpointURL = "https://lightlist.app/mcp"
#endif

private struct McpClientExample: Identifiable {
    let id: String
    let name: String
    let location: String?
    let snippet: String
}

private func mcpClientExamples(endpoint: String, token: String) -> [McpClientExample] {
    let header = "Authorization: Bearer \(token)"
    func jsonConfig(root: String, typeLine: String) -> String {
        [
            "{",
            "  \"\(root)\": {",
            "    \"lightlist\": {",
            typeLine,
            "      \"url\": \"\(endpoint)\",",
            "      \"headers\": {",
            "        \"Authorization\": \"Bearer \(token)\"",
            "      }",
            "    }",
            "  }",
            "}",
        ]
        .filter { !$0.isEmpty }
        .joined(separator: "\n")
    }
    return [
        McpClientExample(
            id: "claude-code",
            name: "Claude Code",
            location: nil,
            snippet: "claude mcp add --transport http lightlist \(endpoint) --header \"\(header)\""
        ),
        McpClientExample(
            id: "codex",
            name: "Codex",
            location: "~/.codex/config.toml",
            snippet: "[mcp_servers.lightlist]\nurl = \"\(endpoint)\"\nhttp_headers = { \"Authorization\" = \"Bearer \(token)\" }"
        ),
        McpClientExample(
            id: "cursor",
            name: "Cursor",
            location: "~/.cursor/mcp.json",
            snippet: jsonConfig(root: "mcpServers", typeLine: "")
        ),
        McpClientExample(
            id: "vscode",
            name: "VS Code",
            location: "MCP: Open User Configuration",
            snippet: jsonConfig(root: "servers", typeLine: "      \"type\": \"http\",")
        ),
        McpClientExample(
            id: "gemini-cli",
            name: "Gemini CLI",
            location: nil,
            snippet: "gemini mcp add --scope user --transport http --header \"\(header)\" lightlist \(endpoint)"
        ),
    ]
}

private func makeApiToken() -> String? {
    var bytes = [UInt8](repeating: 0, count: 32)
    guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { return nil }
    let encoded = Data(bytes).base64EncodedString()
        .replacingOccurrences(of: "+", with: "-")
        .replacingOccurrences(of: "/", with: "_")
        .replacingOccurrences(of: "=", with: "")
    return "ll_\(encoded)"
}

nonisolated func sha256Hex(_ value: String) -> String {
    SHA256.hash(data: Data(value.utf8)).map { String(format: "%02x", $0) }.joined()
}

private func truncatedApiTokenName(_ name: String) -> String {
    apiTokenNamePrefix(name.trimmingCharacters(in: .whitespacesAndNewlines))
}

private func apiTokenNamePrefix(_ name: String) -> String {
    var result = ""
    for character in name {
        if result.utf16.count + String(character).utf16.count > apiTokenNameMaxLength { break }
        result.append(character)
    }
    return result
}

private func fetchApiTokens(uid: String) async throws -> [ApiTokenRecord] {
    let snapshot = try await Firestore.firestore().collection("apiTokens").whereField("uid", isEqualTo: uid).getDocuments()
    return snapshot.documents.compactMap { document -> ApiTokenRecord? in
        let data = document.data()
        guard document.documentID.range(of: "^[0-9a-f]{64}$", options: .regularExpression) != nil,
            let name = data["name"] as? String,
            let createdAt = numberValue(data["createdAt"]).map({ Int64($0) })
        else { return nil }
        return ApiTokenRecord(id: document.documentID, name: name, createdAt: createdAt)
    }
    .sorted { $0.createdAt > $1.createdAt }
}

struct ApiTokensView: View {
    @EnvironmentObject var translations: Translations
    @Environment(\.locale) private var locale
    let currentUserId: String?
    @ObservedObject private var networkStatus = NetworkStatus.shared
    @State private var apiTokens: [ApiTokenRecord]? = nil
    @State private var name = ""
    @State private var createdToken: String? = nil
    @State private var copiedValue: String? = nil
    @State private var copiedRevision = 0
    @State private var isCreating = false
    @State private var isDeleting = false
    @State private var deleteTarget: ApiTokenRecord? = nil
    @State private var showDeleteAlert = false
    @State private var errorMessage: String? = nil

    var body: some View {
        SettingsPage(title: translations.t("settings.apiTokens.title"), showsBackButton: true) {
            Text(translations.t("settings.apiTokens.description"))
                .font(AppTypography.subheadline)
                .foregroundStyle(AppPalette.mutedText)
                .fixedSize(horizontal: false, vertical: true)
                .settingsPlainRow()
            if let errorMessage {
                AppAlert(message: errorMessage)
                    .settingsPlainRow()
            }
            if let createdToken {
                SettingsSection(title: translations.t("settings.apiTokens.tokenLabel")) {
                    Text(translations.t("settings.apiTokens.createdNotice"))
                        .font(AppTypography.caption)
                        .foregroundStyle(AppPalette.mutedText)
                        .fixedSize(horizontal: false, vertical: true)
                    copyField(value: createdToken, label: translations.t("settings.apiTokens.tokenLabel"))
                }
                SettingsSection(title: translations.t("settings.apiTokens.setupLabel")) {
                    ForEach(mcpClientExamples(endpoint: mcpEndpointURL, token: createdToken)) { example in
                        DisclosureGroup {
                            copyField(value: example.snippet, label: example.name, multiline: true)
                        } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(example.name)
                                    .foregroundStyle(Color.primary)
                                if let location = example.location {
                                    Text(location)
                                        .font(AppTypography.caption.monospaced())
                                        .foregroundStyle(AppPalette.mutedText)
                                }
                            }
                        }
                    }
                }
            }
            SettingsSection(title: translations.t("settings.apiTokens.create")) {
                AppFormField(label: translations.t("settings.apiTokens.endpointLabel")) {
                    Text(mcpEndpointURL)
                        .lineLimit(1)
                        .truncationMode(.middle)
                        .textSelection(.enabled)
                        .appField(monospaced: true)
                }
                AppFormField(label: translations.t("settings.apiTokens.nameLabel")) {
                    TextField(
                        "",
                        text: $name,
                        prompt: Text(translations.t("settings.apiTokens.namePlaceholder")).foregroundStyle(AppPalette.placeholder)
                    )
                    .accessibilityLabel(translations.t("settings.apiTokens.nameLabel"))
                    .textInputAutocapitalization(.never)
                    .disableAutocorrection(true)
                    .submitLabel(.done)
                    .onSubmit(createToken)
                    .disabled(isCreating || isDeleting)
                    .appField()
                    .onChange(of: name) { _, next in
                        let limited = apiTokenNamePrefix(next)
                        if limited != next { name = limited }
                    }
                }
                Button(isCreating ? translations.t("settings.apiTokens.creating") : translations.t("settings.apiTokens.create")) {
                    createToken()
                }
                .buttonStyle(AppButtonStyle(variant: .primary, fullWidth: true))
                .disabled(isCreating || isDeleting || currentUserId == nil || !networkStatus.isOnline)
                if !networkStatus.isOnline {
                    ConnectionRequiredNote()
                }
            }
            SettingsSection(title: translations.t("settings.apiTokens.listTitle")) {
                if let apiTokens {
                    if apiTokens.isEmpty {
                        Text(translations.t("settings.apiTokens.empty"))
                            .foregroundStyle(AppPalette.mutedText)
                    } else {
                        ForEach(apiTokens) { apiToken in
                            apiTokenRow(apiToken)
                        }
                    }
                } else {
                    Text(translations.t("common.loading"))
                        .foregroundStyle(AppPalette.mutedText)
                }
            }
        }
        .task(id: currentUserId) {
            await loadTokens()
        }
        .task(id: copiedRevision) {
            guard copiedValue != nil else { return }
            let targetRevision = copiedRevision
            do {
                try await Task.sleep(for: .seconds(2))
            } catch {
                return
            }
            if copiedRevision == targetRevision {
                copiedValue = nil
            }
        }
        .alert(
            translations.t("settings.apiTokens.deleteTitle"),
            isPresented: $showDeleteAlert,
            presenting: deleteTarget
        ) { apiToken in
            Button(translations.t("common.cancel"), role: .cancel) {}
            Button(translations.t("settings.apiTokens.delete"), role: .destructive) {
                deleteToken(apiToken)
            }
            .disabled(isDeleting || !networkStatus.isOnline)
        } message: { apiToken in
            Text(translations.t("settings.apiTokens.deleteMessage", ["name": displayName(apiToken)]))
        }
    }

    private func copyField(value: String, label: String, multiline: Bool = false) -> some View {
        HStack(alignment: multiline ? .top : .center, spacing: 8) {
            Text(value)
                .lineLimit(multiline ? nil : 1)
                .truncationMode(.middle)
                .fixedSize(horizontal: false, vertical: multiline)
                .textSelection(.enabled)
                .appField(monospaced: true)
            Button(copiedValue == value ? translations.t("common.copied") : translations.t("common.copy")) {
                UIPasteboard.general.string = value
                copiedValue = value
                copiedRevision += 1
                announce(translations.t("common.copied"))
            }
            .buttonStyle(AppButtonStyle(variant: .secondary))
            .accessibilityLabel("\(translations.t(copiedValue == value ? "common.copied" : "common.copy")), \(label)")
        }
    }

    private func apiTokenRow(_ apiToken: ApiTokenRecord) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(displayName(apiToken))
                    .foregroundStyle(Color.primary)
                Text(translations.t("settings.apiTokens.createdAt", ["date": formattedDate(apiToken.createdAt)]))
                    .font(AppTypography.caption)
                    .foregroundStyle(AppPalette.mutedText)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Button(translations.t("settings.apiTokens.delete")) {
                deleteTarget = apiToken
                showDeleteAlert = true
            }
            .buttonStyle(AppButtonStyle(variant: .danger))
            .accessibilityLabel("\(translations.t("settings.apiTokens.delete")), \(displayName(apiToken))")
            .disabled(isCreating || isDeleting || !networkStatus.isOnline)
        }
    }

    private func formattedDate(_ millis: Int64) -> String {
        Date(timeIntervalSince1970: Double(millis) / 1000)
            .formatted(
                Date.FormatStyle(
                    date: .abbreviated,
                    time: .shortened,
                    locale: locale,
                    calendar: currentGregorianCalendar(locale: locale)
                )
            )
    }

    private func displayName(_ apiToken: ApiTokenRecord) -> String {
        apiToken.name.isEmpty ? formattedDate(apiToken.createdAt) : apiToken.name
    }

    private func loadTokens() async {
        guard let currentUserId else { return }
        do {
            apiTokens = try await fetchApiTokens(uid: currentUserId)
        } catch {
            apiTokens = []
            errorMessage = translations.t("auth.error.general")
        }
    }

    private func createToken() {
        guard let uid = currentUserId, !isCreating, !isDeleting, networkStatus.isOnline, let token = makeApiToken() else { return }
        let record = ApiTokenRecord(id: sha256Hex(token), name: truncatedApiTokenName(name), createdAt: nowMillis())
        isCreating = true
        errorMessage = nil
        Task { @MainActor in
            defer { isCreating = false }
            do {
                try await Firestore.firestore().collection("apiTokens").document(record.id).setData([
                    "uid": uid,
                    "name": record.name,
                    "createdAt": record.createdAt,
                ])
                createdToken = token
                copiedValue = nil
                name = ""
                apiTokens = [record] + (apiTokens ?? [])
            } catch {
                errorMessage = translations.t("auth.error.general")
            }
        }
    }

    private func deleteToken(_ apiToken: ApiTokenRecord) {
        guard !isDeleting else { return }
        isDeleting = true
        errorMessage = nil
        Task { @MainActor in
            defer { isDeleting = false }
            do {
                try await Firestore.firestore().collection("apiTokens").document(apiToken.id).delete()
                apiTokens = apiTokens?.filter { $0.id != apiToken.id }
            } catch {
                errorMessage = translations.t("auth.error.general")
            }
        }
    }
}

struct LicenseRow: View {
    let title: String
    let subtitle: String?
    let source: String?
    let text: String

    var body: some View {
        DisclosureGroup {
            if let source, let url = URL(string: source) {
                Link(source, destination: url)
                    .font(AppTypography.caption)
                    .foregroundStyle(AppPalette.mutedText)
                    .underline()
            }
            Text(text)
                .font(.system(.caption, design: .monospaced))
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
        } label: {
            VStack(alignment: .leading, spacing: 4) {
                Text(title)
                    .font(AppTypography.subheadlineSemibold)
                    .multilineTextAlignment(.leading)
                if let subtitle, !subtitle.isEmpty {
                    Text(subtitle)
                        .font(AppTypography.caption)
                        .foregroundStyle(AppPalette.mutedText)
                }
            }
        }
    }
}

struct LicensesView: View {
    @EnvironmentObject var translations: Translations
    var showsBackButton = true
    private static let cachedGeneratedLicenses = loadGeneratedLicenses()
    private static let cachedManualLicenses = loadManualLicenses()

    var body: some View {
        SettingsPage(title: translations.t("settings.licenses.title"), showsBackButton: showsBackButton) {
            if Self.cachedGeneratedLicenses.isEmpty {
                AppAlert(message: translations.t("settings.licenses.loadError"))
                    .settingsPlainRow()
            } else {
                SettingsSection(title: translations.t("settings.licenses.openSource")) {
                    ForEach(Self.cachedGeneratedLicenses) { license in
                        LicenseRow(title: license.title, subtitle: nil, source: nil, text: license.text)
                    }
                }
            }
            SettingsSection(title: translations.t("settings.licenses.bundledAssets")) {
                ForEach(Self.cachedManualLicenses) { license in
                    LicenseRow(title: license.name, subtitle: license.license, source: license.source, text: license.text)
                }
            }
        }
    }
}
