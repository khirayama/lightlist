package com.lightlist.app

import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalLayoutDirection
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.auth
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.CancellationException
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.withTimeout
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.ui.text.input.ImeAction
import java.util.Locale
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import com.google.firebase.analytics.FirebaseAnalytics
import androidx.compose.foundation.layout.asPaddingValues

enum class AuthScreen {
    SignIn,
    SignUp,
    Reset
}

private data class SharedTaskListPreviewUiState(
    val taskListId: String? = null,
    val taskList: TaskListDetail? = null,
    val isLoading: Boolean = false,
    val isAdded: Boolean = false,
    val errorKey: String? = null
)

private val AUTH_ERROR_KEY_MAP = mapOf(
    "ERROR_INVALID_CREDENTIAL" to "auth.error.invalidCredential",
    "ERROR_WRONG_PASSWORD" to "auth.error.invalidCredential",
    "ERROR_USER_NOT_FOUND" to "auth.error.invalidCredential",
    "ERROR_EMAIL_ALREADY_IN_USE" to "auth.error.emailAlreadyInUse",
    "ERROR_WEAK_PASSWORD" to "auth.error.weakPassword",
    "ERROR_INVALID_EMAIL" to "auth.error.invalidEmail",
    "ERROR_OPERATION_NOT_ALLOWED" to "auth.error.operationNotAllowed",
    "ERROR_TOO_MANY_REQUESTS" to "auth.error.tooManyRequests",
    "ERROR_REQUIRES_RECENT_LOGIN" to "auth.error.requiresRecentLogin"
)

fun resolveAuthErrorMessage(
    translations: Translations,
    error: Throwable?,
    fallbackKey: String = "auth.error.general"
): String {
    if (error == null) {
        return translations.t(fallbackKey)
    }

    val errorCode = (error as? FirebaseAuthException)?.errorCode
    if (errorCode != null) {
        val translationKey = AUTH_ERROR_KEY_MAP[errorCode]
        if (translationKey != null) {
            return translations.t(translationKey)
        }
    }

    if (error.message?.contains("incorrect, malformed or has expired", ignoreCase = true) == true) {
        return translations.t("auth.error.invalidCredential")
    }

    return translations.t(fallbackKey)
}

private suspend fun runAuthRequest(
    translations: Translations,
    timeoutOperation: String? = null,
    request: suspend () -> Unit
): String? =
    try {
        if (timeoutOperation == null) request() else withTimeout(10_000) { request() }
        null
    } catch (e: TimeoutCancellationException) {
        timeoutOperation?.let { recordNonFatalException(it) }
        translations.t("auth.error.general")
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        resolveAuthErrorMessage(translations, e)
    }

private val EMAIL_REGEX = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")

private fun isValidEmail(email: String): Boolean {
    return EMAIL_REGEX.matches(email)
}

private val BLOCKED_EMAIL_DOMAINS = listOf(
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
)

private fun isBlockedEmailDomain(email: String): Boolean {
    val domain = email.trim().lowercase(Locale.ROOT).substringAfterLast("@")
    return BLOCKED_EMAIL_DOMAINS.any { domain == it || domain.endsWith(".$it") }
}

fun validateEmailField(
    translations: Translations,
    email: String,
    rejectBlockedDomain: Boolean = false,
): String? {
    return when {
        email.isBlank() -> translations.t("auth.validation.email.required")
        !isValidEmail(email) -> translations.t("auth.validation.email.invalid")
        rejectBlockedDomain && isBlockedEmailDomain(email) ->
            translations.t("auth.validation.email.domainNotAllowed")
        else -> null
    }
}

private fun validatePasswordField(
    translations: Translations,
    password: String,
    requireLength: Boolean
): String? {
    return when {
        password.isEmpty() -> translations.t("auth.validation.password.required")
        requireLength && password.length < 8 -> translations.t("auth.validation.password.tooShort")
        else -> null
    }
}

private fun validateConfirmPasswordField(
    translations: Translations,
    password: String,
    confirmPassword: String
): String? {
    return when {
        confirmPassword.isEmpty() -> translations.t("auth.validation.confirmPassword.required")
        password != confirmPassword -> translations.t("auth.validation.confirmPassword.notMatch")
        else -> null
    }
}

fun validateNewPassword(translations: Translations, password: String, confirmPassword: String): String? =
    validatePasswordField(translations, password, requireLength = true)
        ?: validateConfirmPasswordField(translations, password, confirmPassword)

var authScreenLanguage: String? = null

@Composable
fun SharedTaskListPreviewScreen(
    shareCode: String,
    userId: String?,
    settingsState: SettingsState,
    onDismiss: () -> Unit,
    onAdded: (String) -> Unit
) {
    val isOnline = rememberIsOnline()
    val t = LocalTranslations.current
    val previewUiState = rememberSharedTaskListPreviewState(shareCode, userId)
    val scope = rememberCoroutineScope()
    var isJoining by remember { mutableStateOf(false) }
    var addToOrderError by remember { mutableStateOf<String?>(null) }

    ColoredSystemBarsEffect(previewUiState.taskList?.background != null)
    TaskListColorScope(previewUiState.taskList?.background) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(resolveTaskListBackgroundColor(previewUiState.taskList?.background))
        ) {
            when {
                previewUiState.isLoading -> {
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator()
                    }
                }
                previewUiState.taskList != null -> {
                    val previewTopInset = WindowInsets.safeDrawing.only(WindowInsetsSides.Top)
                        .asPaddingValues().calculateTopPadding() + 56.dp
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal))
                            .imePadding()
                    ) {
                        TaskListDetailContent(
                            taskList = previewUiState.taskList,
                            taskInsertPosition = settingsState.taskInsertPosition,
                            autoSort = settingsState.autoSort,
                            hapticsEnabled = settingsState.hapticsEnabled,
                            topInset = previewTopInset,
                            allowTaskEditing = previewUiState.isAdded,
                            allowTaskListDeletion = previewUiState.isAdded,
                            allowShareCodeManagement = previewUiState.isAdded
                        )
                    }
                }
                else -> {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        AppAlert(
                            t.t(previewUiState.errorKey ?: "pages.sharecode.error"),
                            isError = true
                        )
                    }
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .align(Alignment.TopCenter)
                    .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal))
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    AppIconButton(
                        icon = Icons.AutoMirrored.Filled.ArrowBack,
                        contentDescription = t.t("common.back"),
                        onClick = onDismiss,
                        modifier = Modifier.bleed(start = 12.dp)
                    )

                    if (userId != null && !previewUiState.isAdded && previewUiState.taskListId != null) {
                        AppButton(
                            text = if (isJoining) t.t("common.loading") else t.t("pages.sharecode.addToOrder"),
                            onClick = {
                                scope.launch {
                                    isJoining = true
                                    addToOrderError = null
                                    try {
                                        addSharedTaskListToOrder(previewUiState.taskListId, shareCode)
                                        logAppEvent("share_code_join")
                                        onAdded(previewUiState.taskListId)
                                    } catch (e: CancellationException) {
                                        throw e
                                    } catch (_: Exception) {
                                        addToOrderError = t.t("pages.sharecode.addToOrderError")
                                    } finally {
                                        isJoining = false
                                    }
                                }
                            },
                            enabled = !isJoining && isOnline
                        )
                    }
                }

                if (userId != null && !previewUiState.isAdded && previewUiState.taskListId != null && !isOnline) {
                    ConnectionRequiredNote(Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
                }
                if (addToOrderError != null) {
                    Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                        AppAlert(addToOrderError!!, isError = true)
                    }
                }
            }
        }
    }
}

@Composable
private fun rememberSharedTaskListPreviewState(
    shareCode: String,
    userId: String?
): SharedTaskListPreviewUiState {
    val db = Firebase.firestore
    val isOnline = rememberIsOnline()
    val currentIsOnline by rememberUpdatedState(isOnline)
    var uiState by remember(shareCode) {
        mutableStateOf(SharedTaskListPreviewUiState(isLoading = true))
    }

    LaunchedEffect(shareCode, isOnline) {
        if (uiState.taskListId != null || uiState.errorKey == "pages.sharecode.notFound") return@LaunchedEffect
        val normalized = normalizedShareCode(shareCode)
        if (normalized == null) {
            uiState = SharedTaskListPreviewUiState(errorKey = "pages.sharecode.notFound")
            return@LaunchedEffect
        }
        uiState = SharedTaskListPreviewUiState(isLoading = true)
        uiState = try {
            val taskListId = fetchTaskListIdByShareCode(normalized)
            if (taskListId == null) {
                SharedTaskListPreviewUiState(errorKey = "pages.sharecode.notFound")
            } else {
                log(FirebaseAnalytics.Event.SHARE) {
                    putString(FirebaseAnalytics.Param.METHOD, "share_code")
                    putString(FirebaseAnalytics.Param.CONTENT_TYPE, "task_list")
                }
                SharedTaskListPreviewUiState(taskListId = taskListId, isLoading = true)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            SharedTaskListPreviewUiState(
                errorKey = if (isOnline) "pages.sharecode.error" else "common.requiresConnection"
            )
        }
    }

    val taskListId = uiState.taskListId
    val isAdded = uiState.isAdded
    DisposableEffect(taskListId, isAdded) {
        val normalized = normalizedShareCode(shareCode)
        if (taskListId == null || normalized == null) {
            onDispose {}
        } else {
            val reference = if (isAdded) {
                db.collection("taskLists").document(taskListId)
            } else {
                db.collection("shareCodes").document(normalized)
            }
            val listener = SyncListenerRetryController("share_preview") { retry ->
                reference.addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                    if (error != null) {
                        uiState = uiState.copy(
                            taskList = null,
                            isLoading = false,
                            errorKey = if (error.isPermissionDenied()) {
                                "pages.sharecode.notFound"
                            } else if (currentIsOnline) {
                                "pages.sharecode.error"
                            } else {
                                "common.requiresConnection"
                            }
                        )
                        retry.fail(error, retry = !error.isPermissionDenied())
                        return@addSnapshotListener
                    }
                    if (snapshot == null || !snapshot.exists()) {
                        uiState = uiState.copy(taskList = null, isLoading = false, errorKey = "pages.sharecode.notFound")
                        return@addSnapshotListener
                    }
                    val data = if (isAdded) snapshot.data else snapshot.get("preview") as? Map<*, *>
                    if (data != null && !isValidTaskListPreview(data)) {
                        uiState = uiState.copy(taskList = null, isLoading = false, errorKey = "pages.sharecode.error")
                        return@addSnapshotListener
                    }
                    if (isAdded && snapshot.metadata.isServerConfirmed) {
                        scheduleMalformedTaskCleanup(taskListId, malformedTaskIds(snapshot.data.orEmpty()))
                    }
                    val record = data?.let(::taskListRecordFromMap)
                    uiState = if (record == null) {
                        uiState.copy(taskList = null, isLoading = true, errorKey = null)
                    } else {
                        uiState.copy(taskList = parseTaskListDetail(taskListId, record), isLoading = false, errorKey = null)
                    }
                    retry.markHealthy(snapshot.metadata.isServerConfirmed)
                }
            }.start()
            onDispose { listener.dispose() }
        }
    }

    DisposableEffect(userId, taskListId) {
        if (userId == null || taskListId == null) {
            uiState = uiState.copy(isAdded = false)
            onDispose {}
        } else {
            val listener = SyncListenerRetryController("membership") { retry ->
                db.collection("taskLists").document(taskListId)
                    .collection("members").document(userId)
                    .addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                        if (error != null) {
                            retry.fail(error)
                            return@addSnapshotListener
                        }
                        uiState = uiState.copy(isAdded = snapshot?.exists() == true)
                        retry.markHealthy(snapshot?.metadata?.isServerConfirmed == true)
                    }
            }.start()
            onDispose { listener.dispose() }
        }
    }

    return uiState
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AuthView(
    initialScreen: AuthScreen,
    language: String,
    onScreenChange: (AuthScreen) -> Unit
) {
    var selectedScreen by rememberSaveable { mutableStateOf(initialScreen) }
    var appliedInitialLanguage by rememberSaveable { mutableStateOf(language) }
    var selectedLanguage by rememberSaveable { mutableStateOf(language) }
    var email by rememberSaveable { mutableStateOf("") }
    var showLanguageMenu by remember { mutableStateOf(false) }

    LaunchedEffect(initialScreen) {
        selectedScreen = initialScreen
    }

    val t = LocalTranslations.current
    val context = LocalContext.current

    LaunchedEffect(language) {
        if (language != appliedInitialLanguage) {
            appliedInitialLanguage = language
            selectedLanguage = language
        }
    }

    fun showScreen(screen: AuthScreen) {
        selectedScreen = screen
        onScreenChange(screen)
    }

    SideEffect { authScreenLanguage = selectedLanguage }

    CompositionLocalProvider(
        LocalLayoutDirection provides if (selectedLanguage == "ar") LayoutDirection.Rtl else LayoutDirection.Ltr
    ) {
    ScreenScaffold(
        title = t.t("title"),
        headerEnd = {
            Row(
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .clickable(role = Role.DropdownList) { showLanguageMenu = true }
                    .semantics {
                        val name = supportedLanguages.firstOrNull { it.first == selectedLanguage }?.second ?: selectedLanguage
                        contentDescription = "${t.t("settings.language.title")}, $name"
                    }
                    .padding(start = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    supportedLanguages.firstOrNull { it.first == selectedLanguage }?.second ?: selectedLanguage,
                    style = AppRowTextStyle,
                    color = mutedTextColor()
                )
                Icon(
                    Icons.Default.KeyboardArrowDown,
                    contentDescription = null,
                    tint = mutedIconColor(),
                    modifier = Modifier.size(AppIconMetrics.inlineActionIconSize)
                )
            }
            if (showLanguageMenu) {
                AppOptionDialog(
                    title = t.t("settings.language.title"),
                    options = supportedLanguages,
                    selected = selectedLanguage,
                    onSelect = { code ->
                        selectedLanguage = code
                        t.load(context, code)
                        logAppEvent("settings_language_change") { putString("language", code) }
                    },
                    onDismiss = { showLanguageMenu = false }
                )
            }
        }
    ) {
        if (selectedScreen != AuthScreen.Reset) {
            val tabs = listOf(
                AuthScreen.SignIn to t.t("auth.tabs.signin"),
                AuthScreen.SignUp to t.t("auth.tabs.signup")
            )
            SingleChoiceSegmentedButtonRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 24.dp)
            ) {
                tabs.forEachIndexed { index, (screen, label) ->
                    SegmentedButton(
                        selected = selectedScreen == screen,
                        onClick = { showScreen(screen) },
                        shape = SegmentedButtonDefaults.itemShape(index = index, count = tabs.size),
                        colors = SegmentedButtonDefaults.colors(
                            activeContainerColor = if (isAppDarkTheme()) AppGray.g700 else MaterialTheme.colorScheme.surfaceDim,
                            activeContentColor = MaterialTheme.colorScheme.onSurface,
                            activeBorderColor = MaterialTheme.colorScheme.outlineVariant,
                            inactiveContainerColor = Color.Transparent,
                            inactiveContentColor = MaterialTheme.colorScheme.onSurfaceVariant,
                            inactiveBorderColor = MaterialTheme.colorScheme.outlineVariant
                        )
                    ) {
                        Text(label, style = AppButtonTextStyle)
                    }
                }
            }
        }
        when (selectedScreen) {
            AuthScreen.SignIn -> SignInView(
                email = email,
                onEmailChange = { email = it },
                onShowReset = { showScreen(AuthScreen.Reset) }
            )
            AuthScreen.SignUp -> SignUpView(
                language = selectedLanguage,
                email = email,
                onEmailChange = { email = it }
            )
            AuthScreen.Reset -> PasswordResetRequestView(
                language = selectedLanguage,
                email = email,
                onEmailChange = { email = it },
                onBackToSignIn = { showScreen(AuthScreen.SignIn) }
            )
        }
    }
    }
}

@Composable
private fun AuthTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    contentType: ContentType,
    focusRequester: FocusRequester,
    password: Boolean = false,
    enabled: Boolean = true,
    error: String? = null,
    imeAction: ImeAction = ImeAction.Next,
    onImeAction: (() -> Unit)? = null
) {
    val t = LocalTranslations.current
    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Text(
            label,
            style = AppFieldLabelTextStyle,
            color = MaterialTheme.colorScheme.onSurface
        )
        AppTextField(
            value = value,
            onValueChange = onValueChange,
            placeholder = t.t(if (password) "auth.placeholder.password" else "auth.placeholder.email"),
            enabled = enabled,
            password = password,
            label = label,
            error = error,
            keyboardOptions = KeyboardOptions(
                keyboardType = if (password) KeyboardType.Password else KeyboardType.Email,
                imeAction = imeAction
            ),
            keyboardActions = KeyboardActions(
                onDone = onImeAction?.let { action -> { action() } }
            ),
            modifier = Modifier
                .focusRequester(focusRequester)
                .semantics { this.contentType = contentType }
        )
        if (error != null) {
            Text(
                error,
                style = AppCaptionRegularTextStyle,
                color = MaterialTheme.colorScheme.error,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Assertive }
            )
        }
    }
}

@Composable
private fun AuthMessages(errors: List<String?>, success: String? = null) {
    errors.filterNotNull().forEach { message ->
        AppAlert(message, isError = true)
    }
    success?.let { AppAlert(it, isError = false) }
}

@Composable
private fun SignInView(
    email: String,
    onEmailChange: (String) -> Unit,
    onShowReset: () -> Unit
) {
    val isOnline = rememberIsOnline()
    val t = LocalTranslations.current
    val scope = rememberCoroutineScope()
    var password by remember { mutableStateOf("") }
    var emailError by remember { mutableStateOf<String?>(null) }
    var passwordError by remember { mutableStateOf<String?>(null) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var isLoading by remember { mutableStateOf(false) }
    val emailFocus = remember { FocusRequester() }
    val passwordFocus = remember { FocusRequester() }
    val formFocus = rememberFormFocus(isLoading)

    fun submit() {
        if (isLoading || !isOnline) return
        emailError = validateEmailField(t, email.trim())
        passwordError = validatePasswordField(t, password, requireLength = false)
        if (emailError != null || passwordError != null) {
            (if (emailError != null) emailFocus else passwordFocus).requestFocus()
            return
        }
        formFocus.save()
        isLoading = true
        errorMessage = null
        scope.launch {
            errorMessage = runAuthRequest(t, "sign_in_timeout") {
                Firebase.auth.signInWithEmailAndPassword(email.trim(), password).await()
            }
            if (errorMessage == null) log(FirebaseAnalytics.Event.LOGIN) { putString(FirebaseAnalytics.Param.METHOD, "email") }
            isLoading = false
        }
    }

    Column(modifier = Modifier.formFocus(formFocus), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        AuthTextField(
            value = email,
            onValueChange = {
                onEmailChange(it)
                emailError = null
                errorMessage = null
            },
            label = t.t("auth.form.email"),
            focusRequester = emailFocus,
            contentType = ContentType.Username + ContentType.EmailAddress,
            enabled = !isLoading,
            error = emailError
        )
        AuthTextField(
            value = password,
            onValueChange = {
                password = it
                passwordError = null
                errorMessage = null
            },
            label = t.t("auth.form.password"),
            focusRequester = passwordFocus,
            contentType = ContentType.Password,
            password = true,
            enabled = !isLoading,
            error = passwordError,
            imeAction = ImeAction.Done,
            onImeAction = { submit() }
        )
        AuthMessages(listOf(errorMessage))
        if (!isOnline) ConnectionRequiredNote()
        AppButton(
            text = if (isLoading) t.t("auth.button.signingIn") else t.t("auth.button.signin"),
            onClick = { submit() },
            enabled = !isLoading && isOnline,
            modifier = Modifier.fillMaxWidth()
        )
        AppButton(
            text = t.t("auth.button.forgotPassword"),
            onClick = onShowReset,
            style = AppButtonStyle.Ghost,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@Composable
private fun SignUpView(
    language: String,
    email: String,
    onEmailChange: (String) -> Unit
) {
    val isOnline = rememberIsOnline()
    val t = LocalTranslations.current
    val scope = rememberCoroutineScope()
    var password by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var emailError by remember { mutableStateOf<String?>(null) }
    var passwordError by remember { mutableStateOf<String?>(null) }
    var confirmPasswordError by remember { mutableStateOf<String?>(null) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var isLoading by remember { mutableStateOf(false) }
    val emailFocus = remember { FocusRequester() }
    val passwordFocus = remember { FocusRequester() }
    val confirmPasswordFocus = remember { FocusRequester() }
    val formFocus = rememberFormFocus(isLoading)

    fun submit() {
        if (isLoading || !isOnline) return
        val trimmedEmail = email.trim()
        emailError = validateEmailField(t, trimmedEmail, rejectBlockedDomain = true)
        passwordError = validatePasswordField(t, password, requireLength = true)
        confirmPasswordError = validateConfirmPasswordField(t, password, confirmPassword)
        if (emailError != null || passwordError != null || confirmPasswordError != null) {
            when {
                emailError != null -> emailFocus
                passwordError != null -> passwordFocus
                else -> confirmPasswordFocus
            }.requestFocus()
            return
        }

        formFocus.save()
        isLoading = true
        errorMessage = null
        scope.launch {
            errorMessage = runAuthRequest(t) {
                signUpWithInitialData(trimmedEmail, password, language, t.t("app.initialTaskListName"))
            }
            isLoading = false
        }
    }

    Column(modifier = Modifier.formFocus(formFocus), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        AuthTextField(
            value = email,
            onValueChange = {
                onEmailChange(it)
                emailError = null
                errorMessage = null
            },
            label = t.t("auth.form.email"),
            focusRequester = emailFocus,
            contentType = ContentType.NewUsername + ContentType.EmailAddress,
            enabled = !isLoading,
            error = emailError
        )
        AuthTextField(
            value = password,
            onValueChange = {
                password = it
                passwordError = null
                confirmPasswordError = null
                errorMessage = null
            },
            label = t.t("auth.form.password"),
            focusRequester = passwordFocus,
            contentType = ContentType.NewPassword,
            password = true,
            enabled = !isLoading,
            error = passwordError
        )
        AuthTextField(
            value = confirmPassword,
            onValueChange = {
                confirmPassword = it
                confirmPasswordError = null
                errorMessage = null
            },
            label = t.t("auth.form.confirmPassword"),
            focusRequester = confirmPasswordFocus,
            contentType = ContentType.NewPassword,
            password = true,
            enabled = !isLoading,
            error = confirmPasswordError,
            imeAction = ImeAction.Done,
            onImeAction = { submit() }
        )
        AuthMessages(listOf(errorMessage))
        if (!isOnline) ConnectionRequiredNote()
        AppButton(
            text = if (isLoading) t.t("auth.button.signingUp") else t.t("auth.button.signup"),
            onClick = { submit() },
            enabled = !isLoading && isOnline,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@Composable
private fun PasswordResetRequestView(
    language: String,
    email: String,
    onEmailChange: (String) -> Unit,
    onBackToSignIn: () -> Unit
) {
    val isOnline = rememberIsOnline()
    val t = LocalTranslations.current
    val scope = rememberCoroutineScope()
    var emailError by remember { mutableStateOf<String?>(null) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var successMessage by remember { mutableStateOf<String?>(null) }
    var isLoading by remember { mutableStateOf(false) }
    val emailFocus = remember { FocusRequester() }
    val formFocus = rememberFormFocus(isLoading)

    fun submit() {
        if (isLoading || !isOnline) return
        val trimmedEmail = email.trim()
        emailError = validateEmailField(t, trimmedEmail)
        if (emailError != null) {
            emailFocus.requestFocus()
            return
        }

        formFocus.save()
        isLoading = true
        errorMessage = null
        scope.launch {
            errorMessage = runAuthRequest(t) {
                sendPasswordResetEmail(trimmedEmail, language)
            }
            if (errorMessage == null) {
                logAppEvent("password_reset_email_sent")
                successMessage = t.t("auth.passwordReset.success")
            }
            isLoading = false
        }
    }

    Column(modifier = Modifier.formFocus(formFocus), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        val sentMessage = successMessage
        if (sentMessage != null) {
            AppAlert(sentMessage, isError = false)
        } else {
            Text(
                t.t("auth.passwordReset.instruction"),
                style = AppBodySmallTextStyle,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.fillMaxWidth()
            )
            AuthTextField(
                value = email,
                onValueChange = {
                    onEmailChange(it)
                    emailError = null
                    errorMessage = null
                },
                label = t.t("auth.form.email"),
                focusRequester = emailFocus,
                contentType = ContentType.Username + ContentType.EmailAddress,
                enabled = !isLoading,
                error = emailError,
                imeAction = ImeAction.Done,
                onImeAction = { submit() }
            )
            AuthMessages(listOf(errorMessage))
            if (!isOnline) ConnectionRequiredNote()
            AppButton(
                text = if (isLoading) t.t("auth.button.sending") else t.t("auth.button.sendResetEmail"),
                onClick = { submit() },
                enabled = !isLoading && isOnline,
                modifier = Modifier.fillMaxWidth()
            )
        }
        AppButton(
            text = t.t("auth.button.backToSignIn"),
            onClick = onBackToSignIn,
            style = AppButtonStyle.Ghost,
            modifier = Modifier.fillMaxWidth()
        )
    }
}
