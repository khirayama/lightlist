import FirebaseAnalytics
@preconcurrency import FirebaseAuth
@preconcurrency import FirebaseFirestore
import Foundation
import SwiftUI
import UIKit

private let authSignInTimeoutSeconds: TimeInterval = 10

enum AuthScreen: Int, CaseIterable, Identifiable {
    case signIn
    case signUp
    case reset

    var id: Int { rawValue }
}

private func isValidEmail(_ email: String) -> Bool {
    let pattern = #"^[^\s@]+@[^\s@]+\.[^\s@]+$"#
    return email.range(of: pattern, options: .regularExpression) != nil
}

@MainActor
func emailValidationError(_ email: String, translations: Translations, rejectBlockedDomain: Bool = false) -> String? {
    if email.isEmpty { return translations.t("auth.validation.email.required") }
    if !isValidEmail(email) { return translations.t("auth.validation.email.invalid") }
    if rejectBlockedDomain && isBlockedEmailDomain(email) {
        return translations.t("auth.validation.email.domainNotAllowed")
    }
    return nil
}

private let blockedEmailDomains = [
    "example.com",
    "example.net",
    "example.org",
    "test",
    "invalid",
    "example",
    "localhost",
    "test.com",
    "10minutemail.com",
    "burnermail.io",
    "dispostable.com",
    "emailondeck.com",
    "fakeinbox.com",
    "getnada.com",
    "grr.la",
    "guerrillamail.biz",
    "guerrillamail.com",
    "guerrillamail.net",
    "guerrillamail.org",
    "mail.tm",
    "mailcatch.com",
    "maildrop.cc",
    "mailinator.com",
    "mohmal.com",
    "sharklasers.com",
    "spam4.me",
    "temp-mail.org",
    "tempmail.com",
    "tempmailo.com",
    "throwawaymail.com",
    "trashmail.com",
    "yopmail.com",
]

private func isBlockedEmailDomain(_ email: String) -> Bool {
    let normalized = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    guard let domain = normalized.split(separator: "@").last.map(String.init) else {
        return false
    }
    return blockedEmailDomains.contains { domain == $0 || domain.hasSuffix(".\($0)") }
}

@MainActor
func resolveAuthErrorMessage(translations: Translations, error: Error) -> String {
    let nsError = error as NSError
    guard nsError.domain == "FIRAuthErrorDomain" else {
        return translations.t("auth.error.general")
    }
    let authError = AuthErrorCode(rawValue: nsError.code)
    switch authError {
    case .wrongPassword, .invalidCredential, .userNotFound:
        return translations.t("auth.error.invalidCredential")
    case .emailAlreadyInUse:
        return translations.t("auth.error.emailAlreadyInUse")
    case .weakPassword:
        return translations.t("auth.error.weakPassword")
    case .invalidEmail:
        return translations.t("auth.error.invalidEmail")
    case .operationNotAllowed:
        return translations.t("auth.error.operationNotAllowed")
    case .tooManyRequests:
        return translations.t("auth.error.tooManyRequests")
    case .requiresRecentLogin:
        return translations.t("auth.error.requiresRecentLogin")
    default:
        return translations.t("auth.error.general")
    }
}

private func isMissingAccountAuthError(_ error: Error) -> Bool {
    let nsError = error as NSError
    guard nsError.domain == "FIRAuthErrorDomain" else {
        return false
    }
    return AuthErrorCode(rawValue: nsError.code) == .userNotFound
        || AuthErrorCode(rawValue: nsError.code) == .invalidCredential
}

enum AuthField {
    case email, password, confirmPassword
}

struct AuthTextField: View {
    let field: AuthField
    let focus: FocusState<AuthField?>.Binding
    let label: String
    let placeholder: String
    @Binding var text: String
    var error: String? = nil
    var isSecure = false
    var contentType: UITextContentType? = nil
    var disabled = false
    var submitLabel: SubmitLabel = .next
    let onSubmit: () -> Void

    var body: some View {
        AppFormField(label: label, error: error) {
            Group {
                if isSecure {
                    SecureField("", text: $text, prompt: Text(placeholder).foregroundStyle(AppPalette.placeholder))
                } else {
                    TextField("", text: $text, prompt: Text(placeholder).foregroundStyle(AppPalette.placeholder))
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .disableAutocorrection(true)
                }
            }
            .textContentType(contentType)
            .focused(focus, equals: field)
            .submitLabel(submitLabel)
            .onSubmit(onSubmit)
            .disabled(disabled)
            .appField()
            .accessibilityLabel(label)
        }
    }
}

private let authButtonCornerRadius: CGFloat = 8

struct AuthView: View {
    let language: String
    @EnvironmentObject var translations: Translations
    @State private var selectedScreen: AuthScreen = .signIn
    @State private var selectedLanguage = "ja"
    @State private var email = ""

    var body: some View {
        ScreenScaffold(title: translations.t("title")) {
            VStack(spacing: 24) {
                HStack {
                    Spacer()
                    Menu {
                        Picker(
                            translations.t("settings.language.title"),
                            selection: Binding(
                                get: { selectedLanguage },
                                set: { code in
                                    let normalized = normalizeLanguageCode(code)
                                    selectedLanguage = normalized
                                    logAppEvent("settings_language_change", ["language": normalized])
                                    translations.load(language: normalized)
                                }
                            )
                        ) {
                            ForEach(supportedLanguages.indices, id: \.self) { index in
                                Text(supportedLanguages[index].name).tag(supportedLanguages[index].code)
                            }
                        }
                    } label: {
                        HStack(spacing: 8) {
                            Text(supportedLanguages.first(where: { $0.code == selectedLanguage })?.name ?? selectedLanguage)
                            Image(systemName: "chevron.down")
                                .accessibilityHidden(true)
                                .appIconFont(size: 12, weight: .semibold)
                                .foregroundStyle(AppPalette.subtleIcon)
                        }
                        .font(AppTypography.subheadline)
                        .foregroundStyle(Color.primary)
                        .padding(.horizontal, 12)
                        .frame(minHeight: 36)
                        .background(AppPalette.cardSurface, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 6, style: .continuous)
                                .strokeBorder(AppPalette.inputBorder, lineWidth: 1)
                        )
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                    }
                    .accessibilityLabel(translations.t("settings.language.title"))
                }

                if selectedScreen != .reset {
                    Picker(translations.t("title"), selection: $selectedScreen) {
                        Text(translations.t("auth.tabs.signin")).tag(AuthScreen.signIn)
                        Text(translations.t("auth.tabs.signup")).tag(AuthScreen.signUp)
                    }
                    .pickerStyle(.segmented)
                    .labelsHidden()
                }

                switch selectedScreen {
                case .signIn:
                    SignInView(email: $email) {
                        selectedScreen = .reset
                    }
                case .signUp:
                    SignUpView(language: selectedLanguage, email: $email)
                case .reset:
                    PasswordResetRequestView(language: selectedLanguage, email: $email) {
                        selectedScreen = .signIn
                    }
                }
            }
            .frame(maxWidth: .infinity)
        }
        .onAppear {
            selectedLanguage = normalizeLanguageCode(language)
        }
        .onChange(of: language) { _, newLanguage in
            selectedLanguage = normalizeLanguageCode(newLanguage)
        }
    }
}

struct SignInView: View {
    @Binding var email: String
    let onShowReset: () -> Void
    @EnvironmentObject var translations: Translations
    @State private var password = ""
    @State private var emailError: String?
    @State private var passwordError: String?
    @State private var errorMessage: String?
    @State private var isLoading = false
    @State private var signInTimeoutTask: Task<Void, Never>? = nil
    @FocusState private var focusedField: AuthField?
    @ObservedObject private var networkStatus = NetworkStatus.shared

    var body: some View {
        VStack(spacing: 16) {
            AuthTextField(
                field: .email,
                focus: $focusedField,
                label: translations.t("auth.form.email"),
                placeholder: translations.t("auth.placeholder.email"),
                text: $email,
                error: emailError,
                contentType: .emailAddress,
                disabled: isLoading,
                onSubmit: { focusedField = .password }
            )

            AuthTextField(
                field: .password,
                focus: $focusedField,
                label: translations.t("auth.form.password"),
                placeholder: translations.t("auth.placeholder.password"),
                text: $password,
                error: passwordError,
                isSecure: true,
                contentType: .password,
                disabled: isLoading,
                submitLabel: .done,
                onSubmit: signIn
            )

            if let errorMessage {
                AppAlert(message: errorMessage)
            }

            if !networkStatus.isOnline {
                ConnectionRequiredNote()
            }

            Button(isLoading ? translations.t("auth.button.signingIn") : translations.t("auth.button.signin")) {
                signIn()
            }
            .buttonStyle(AppButtonStyle(variant: .primary, fullWidth: true, cornerRadius: authButtonCornerRadius))
            .disabled(isLoading || !networkStatus.isOnline)
            .onDisappear {
                signInTimeoutTask?.cancel()
                signInTimeoutTask = nil
            }

            Button(translations.t("auth.button.forgotPassword")) {
                signInTimeoutTask?.cancel()
                signInTimeoutTask = nil
                onShowReset()
            }
            .buttonStyle(AppButtonStyle(variant: .secondary, fullWidth: true, cornerRadius: authButtonCornerRadius))
        }
    }

    private func signIn() {
        guard !isLoading, networkStatus.isOnline else { return }
        let trimmedEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        emailError = emailValidationError(trimmedEmail, translations: translations)
        passwordError = password.isEmpty ? translations.t("auth.validation.password.required") : nil
        guard emailError == nil, passwordError == nil else {
            return
        }

        isLoading = true
        errorMessage = nil
        var didComplete = false

        signInTimeoutTask?.cancel()
        let timeoutTask = Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64(authSignInTimeoutSeconds * 1_000_000_000))
            guard !Task.isCancelled, !didComplete else { return }
            didComplete = true
            isLoading = false
            logException(operation: "auth_sign_in", errorCategory: "timeout")
            errorMessage = translations.t("auth.error.general")
        }
        signInTimeoutTask = timeoutTask

        Auth.auth().signIn(withEmail: trimmedEmail, password: password) { result, error in
            Task { @MainActor in
                guard !didComplete else { return }
                didComplete = true
                timeoutTask.cancel()
                if signInTimeoutTask == timeoutTask {
                    signInTimeoutTask = nil
                }
                isLoading = false
                if let error {
                    errorMessage = resolveAuthErrorMessage(translations: translations, error: error)
                } else if result == nil {
                    errorMessage = translations.t("auth.error.general")
                } else {
                    log(AnalyticsEventLogin, [AnalyticsParameterMethod: "email"])
                }
            }
        }
    }
}

struct SignUpView: View {
    let language: String
    @Binding var email: String
    @EnvironmentObject var translations: Translations
    @State private var password = ""
    @State private var confirmPassword = ""
    @State private var emailError: String?
    @State private var passwordError: String?
    @State private var confirmPasswordError: String?
    @State private var errorMessage: String?
    @State private var isLoading = false
    @FocusState private var focusedField: AuthField?
    @ObservedObject private var networkStatus = NetworkStatus.shared

    var body: some View {
        VStack(spacing: 16) {
            AuthTextField(
                field: .email,
                focus: $focusedField,
                label: translations.t("auth.form.email"),
                placeholder: translations.t("auth.placeholder.email"),
                text: $email,
                error: emailError,
                contentType: .emailAddress,
                disabled: isLoading,
                onSubmit: { focusedField = .password }
            )

            AuthTextField(
                field: .password,
                focus: $focusedField,
                label: translations.t("auth.form.password"),
                placeholder: translations.t("auth.placeholder.password"),
                text: $password,
                error: passwordError,
                isSecure: true,
                contentType: .newPassword,
                disabled: isLoading,
                onSubmit: { focusedField = .confirmPassword }
            )

            AuthTextField(
                field: .confirmPassword,
                focus: $focusedField,
                label: translations.t("auth.form.confirmPassword"),
                placeholder: translations.t("auth.placeholder.password"),
                text: $confirmPassword,
                error: confirmPasswordError,
                isSecure: true,
                contentType: .newPassword,
                disabled: isLoading,
                submitLabel: .done,
                onSubmit: signUp
            )

            if let errorMessage {
                AppAlert(message: errorMessage)
            }

            if !networkStatus.isOnline {
                ConnectionRequiredNote()
            }

            Button(isLoading ? translations.t("auth.button.signingUp") : translations.t("auth.button.signup")) {
                signUp()
            }
            .buttonStyle(AppButtonStyle(variant: .primary, fullWidth: true, cornerRadius: authButtonCornerRadius))
            .disabled(isLoading || !networkStatus.isOnline)
        }
    }

    private func signUp() {
        guard !isLoading, networkStatus.isOnline else { return }
        let trimmedEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        emailError = emailValidationError(trimmedEmail, translations: translations, rejectBlockedDomain: true)
        passwordError =
            password.isEmpty
            ? translations.t("auth.validation.password.required")
            : (password.count < 8 ? translations.t("auth.validation.password.tooShort") : nil)
        confirmPasswordError =
            confirmPassword.isEmpty
            ? translations.t("auth.validation.confirmPassword.required")
            : (password != confirmPassword ? translations.t("auth.validation.confirmPassword.notMatch") : nil)
        guard emailError == nil, passwordError == nil, confirmPasswordError == nil else {
            return
        }

        isLoading = true
        errorMessage = nil
        let normalizedLanguage = normalizeLanguageCode(language)

        Auth.auth().createUser(withEmail: trimmedEmail, password: password) { result, error in
            Task { @MainActor in
                if let error {
                    isLoading = false
                    errorMessage = resolveAuthErrorMessage(translations: translations, error: error)
                    return
                }

                guard let uid = result?.user.uid else {
                    isLoading = false
                    errorMessage = translations.t("auth.error.general")
                    return
                }

                await ensureInitialUserData(uid: uid, language: normalizedLanguage)
                isLoading = false
                log(AnalyticsEventSignUp, [AnalyticsParameterMethod: "email"])
            }
        }
    }
}

struct PasswordResetRequestView: View {
    let language: String
    @Binding var email: String
    let onBackToSignIn: () -> Void
    @EnvironmentObject var translations: Translations
    @State private var emailError: String?
    @State private var errorMessage: String?
    @State private var successMessage: String?
    @State private var isLoading = false
    @FocusState private var focusedField: AuthField?
    @ObservedObject private var networkStatus = NetworkStatus.shared

    var body: some View {
        VStack(spacing: 16) {
            if let successMessage {
                AppAlert(message: successMessage, variant: .success)
            } else {
                Text(translations.t("auth.passwordReset.instruction"))
                    .font(AppTypography.subheadline)
                    .foregroundStyle(AppPalette.mutedText)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)

                AuthTextField(
                    field: .email,
                    focus: $focusedField,
                    label: translations.t("auth.form.email"),
                    placeholder: translations.t("auth.placeholder.email"),
                    text: $email,
                    error: emailError,
                    contentType: .emailAddress,
                    disabled: isLoading,
                    submitLabel: .done,
                    onSubmit: sendResetEmail
                )

                if let errorMessage {
                    AppAlert(message: errorMessage)
                }

                if !networkStatus.isOnline {
                    ConnectionRequiredNote()
                }

                Button(isLoading ? translations.t("auth.button.sending") : translations.t("auth.button.sendResetEmail")) {
                    sendResetEmail()
                }
                .buttonStyle(AppButtonStyle(variant: .primary, fullWidth: true, cornerRadius: authButtonCornerRadius))
                .disabled(isLoading || !networkStatus.isOnline)
            }

            Button(translations.t("auth.button.backToSignIn")) {
                onBackToSignIn()
            }
            .buttonStyle(AppButtonStyle(variant: .secondary, fullWidth: true, cornerRadius: authButtonCornerRadius))
        }
    }

    private func sendResetEmail() {
        guard !isLoading, networkStatus.isOnline else { return }
        let trimmedEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        emailError = emailValidationError(trimmedEmail, translations: translations)
        guard emailError == nil else {
            return
        }

        isLoading = true
        errorMessage = nil
        successMessage = nil
        let auth = Auth.auth()
        let previousLanguageCode = auth.languageCode
        auth.languageCode = normalizeLanguageCode(language)
        auth.sendPasswordReset(withEmail: trimmedEmail) { error in
            Task { @MainActor in
                auth.languageCode = previousLanguageCode
                isLoading = false
                if let error, !isMissingAccountAuthError(error) {
                    errorMessage = resolveAuthErrorMessage(translations: translations, error: error)
                } else {
                    logAppEvent("password_reset_email_sent")
                    successMessage = translations.t("auth.passwordReset.success")
                }
            }
        }
    }
}

@MainActor
final class SharedTaskListPreviewViewModel: ObservableObject {
    @Published private(set) var taskList: TaskListDetail?
    @Published private(set) var isLoading = false
    @Published private(set) var isJoining = false
    @Published private(set) var isAdded = false
    @Published private(set) var errorKey: String?

    private let db = Firestore.firestore()
    private var dataListener: ListenerRegistration?
    private var membershipListener: ListenerRegistration?
    private let dataRetry = ListenerRetryScheduler()
    private let membershipRetry = ListenerRetryScheduler()
    private var currentTaskListId: String?
    var needsRetryWhenOnline: Bool { errorKey == "pages.sharecode.error" && currentTaskListId == nil }
    private var currentShareCode: String?
    private var currentUid: String?
    private var bindTask: Task<Void, Never>?

    func bind(shareCode: String, uid: String?) {
        reset()
        guard let normalizedCode = normalizedShareCode(shareCode) else {
            errorKey = "pages.sharecode.notFound"
            return
        }
        currentShareCode = normalizedCode
        currentUid = uid
        isLoading = true
        bindTask = Task { @MainActor [weak self] in
            do {
                let taskListId = try await fetchTaskListIdByShareCode(normalizedCode)
                guard let self, !Task.isCancelled else { return }
                guard let taskListId else {
                    self.fail("pages.sharecode.notFound")
                    return
                }
                self.currentTaskListId = taskListId
                self.installDataListener()
                self.installMembershipListener()
                log(AnalyticsEventShare, [AnalyticsParameterMethod: "share_code", AnalyticsParameterContentType: "task_list"])
            } catch {
                guard let self, !Task.isCancelled else { return }
                self.fail("pages.sharecode.error")
            }
        }
    }

    func reset() {
        bindTask?.cancel()
        bindTask = nil
        dataRetry.cancel()
        membershipRetry.cancel()
        dataListener?.remove()
        dataListener = nil
        membershipListener?.remove()
        membershipListener = nil
        currentTaskListId = nil
        currentShareCode = nil
        currentUid = nil
        taskList = nil
        isLoading = false
        isJoining = false
        isAdded = false
        errorKey = nil
    }

    func joinCurrentTaskList() async throws -> String {
        guard let taskListId = currentTaskListId, let currentShareCode else {
            throw appError()
        }
        isJoining = true
        errorKey = nil
        defer { isJoining = false }
        try await addSharedTaskListToOrder(taskListId: taskListId, joinCode: currentShareCode)
        isAdded = true
        logAppEvent("share_code_join")
        return taskListId
    }

    private func fail(_ key: String) {
        taskList = nil
        errorKey = key
        isLoading = false
    }

    private func installDataListener() {
        dataListener?.remove()
        dataListener = nil
        guard let taskListId = currentTaskListId, let shareCode = currentShareCode else { return }
        let isAdded = isAdded
        let reference =
            isAdded
            ? db.collection("taskLists").document(taskListId)
            : db.collection("shareCodes").document(shareCode)
        dataListener = reference.addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, error in
            guard let self, self.currentTaskListId == taskListId, self.isAdded == isAdded else { return }
            if let error {
                self.dataListener?.remove()
                self.dataListener = nil
                if isPermissionDenied(error) {
                    self.fail("pages.sharecode.notFound")
                    return
                }
                self.fail("pages.sharecode.error")
                self.dataRetry.fail(source: "share_preview", error: error) { [weak self] in
                    self?.installDataListener()
                }
                return
            }
            guard let snapshot, snapshot.exists, let data = snapshot.data() else {
                self.fail("pages.sharecode.notFound")
                return
            }
            let recordData = isAdded ? data : data["preview"] as? [String: Any]
            guard let recordData else {
                self.taskList = nil
                self.isLoading = true
                return
            }
            guard isValidTaskListRecordData(recordData) else {
                self.fail("pages.sharecode.error")
                return
            }
            let next = mapTaskListDetail(id: taskListId, data: FirestoreTaskListRecord(data: recordData))
            if self.taskList != next {
                self.taskList = next
            }
            if self.errorKey != nil {
                self.errorKey = nil
            }
            if self.isLoading {
                self.isLoading = false
            }
            if snapshot.metadata.isServerConfirmed {
                self.dataRetry.markHealthy()
            }
        }
    }

    private func installMembershipListener() {
        membershipListener?.remove()
        membershipListener = nil
        guard let uid = currentUid, let taskListId = currentTaskListId else { return }
        membershipListener = db.collection("taskLists").document(taskListId).collection("members").document(uid)
            .addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, error in
                guard let self, self.currentTaskListId == taskListId else { return }
                if let error {
                    self.membershipListener?.remove()
                    self.membershipListener = nil
                    self.membershipRetry.fail(source: "membership", error: error) { [weak self] in
                        self?.installMembershipListener()
                    }
                    return
                }
                let isAdded = snapshot?.exists == true
                if snapshot?.metadata.isServerConfirmed == true {
                    self.membershipRetry.markHealthy()
                }
                guard isAdded != self.isAdded else { return }
                self.isAdded = isAdded
                self.installDataListener()
            }
    }
}

struct SharedTaskListPreviewView: View {
    @EnvironmentObject var translations: Translations
    let shareCode: String
    let currentUserId: String?
    let onDismiss: () -> Void
    let onAdded: (String) -> Void

    @StateObject private var viewModel = SharedTaskListPreviewViewModel()
    @EnvironmentObject private var settingsViewModel: SettingsViewModel
    @ObservedObject private var autoSortOverrides = AutoSortOverrideStore.shared
    @State private var addToOrderError: String?
    @ObservedObject private var networkStatus = NetworkStatus.shared
    @FocusState private var focusedNewTaskListId: String?

    var body: some View {
        VStack(spacing: 0) {
            if viewModel.isLoading {
                TaskLoadingPlaceholder(detail: true)
            } else if let taskList = viewModel.taskList {
                TaskListDetailPage(
                    taskList: taskList,
                    taskInsertPosition: settingsViewModel.taskInsertPosition,
                    autoSort: autoSortOverrides.value(
                        for: currentUserId,
                        fallback: settingsViewModel.settings?.autoSort ?? true
                    ),
                    focusedNewTaskListId: $focusedNewTaskListId,
                    allowsTaskEditing: viewModel.isAdded,
                    allowsTaskListDeletion: viewModel.isAdded,
                    allowsShareCodeManagement: viewModel.isAdded
                )
            } else {
                VStack {
                    Spacer()
                    AppAlert(
                        message: networkStatus.isOnline
                            ? translations.t(viewModel.errorKey ?? "pages.sharecode.error")
                            : translations.t("common.requiresConnection")
                    )
                    .padding(.horizontal, 16)
                    Spacer()
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(resolveTaskListBackgroundColor(viewModel.taskList?.background).ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .taskListNavigationBar(viewModel.isLoading ? nil : viewModel.taskList?.background, plainVisibility: .automatic)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) {
                Button(translations.t("common.close"), action: onDismiss)
            }
            if currentUserId != nil, !viewModel.isAdded, viewModel.taskList != nil {
                ToolbarItem(placement: .confirmationAction) {
                    Button(viewModel.isJoining ? translations.t("common.loading") : translations.t("pages.sharecode.addToOrder")) {
                        Task {
                            do {
                                addToOrderError = nil
                                let taskListId = try await viewModel.joinCurrentTaskList()
                                onAdded(taskListId)
                            } catch {
                                addToOrderError = translations.t("pages.sharecode.addToOrderError")
                            }
                        }
                    }
                    .disabled(viewModel.isJoining || !networkStatus.isOnline)
                }
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) {
            VStack(spacing: 0) {
                if let addToOrderError {
                    AppAlert(message: addToOrderError)
                        .padding(.horizontal, 16)
                        .padding(.top, 16)
                }
                if currentUserId != nil, !viewModel.isAdded, viewModel.taskList != nil, !networkStatus.isOnline {
                    ConnectionRequiredNote()
                        .padding(.horizontal, 16)
                        .padding(.top, 12)
                }
            }
        }
        .onAppear {
            viewModel.bind(shareCode: shareCode, uid: currentUserId)
        }
        .onChange(of: currentUserId) { _, nextUid in
            viewModel.bind(shareCode: shareCode, uid: nextUid)
        }
        .onChange(of: networkStatus.isOnline) { _, isOnline in
            if isOnline, viewModel.needsRetryWhenOnline {
                viewModel.bind(shareCode: shareCode, uid: currentUserId)
            }
        }
        .onDisappear {
            viewModel.reset()
        }
    }
}
