package com.lightlist.app

import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import android.Manifest
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.os.PersistableBundle
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalUriHandler
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.navigation.NavController
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Source
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.CancellationException
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.runtime.produceState
import androidx.compose.runtime.rememberCoroutineScope
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.ui.text.input.ImeAction
import java.security.MessageDigest
import java.util.Date
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import com.google.android.gms.oss.licenses.OssLicensesMenuActivity
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.selection.toggleable
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.layout.layout
import kotlin.math.roundToInt

fun sha256Hex(value: String): String =
    MessageDigest.getInstance("SHA-256")
        .digest(value.toByteArray(Charsets.UTF_8))
        .joinToString("") { "%02x".format(it.toInt() and 0xff) }

private data class ApiTokenRecord(val id: String, val name: String, val createdAt: Long)

private const val API_TOKEN_NAME_MAX_LENGTH = 50

private val apiTokenIdPattern = Regex("^[0-9a-f]{64}$")

private fun mcpEndpointUrl(): String =
    if (BuildConfig.DEBUG) "http://127.0.0.1:5001/lightlist-dev/asia-northeast1/mcp" else "https://lightlist.app/mcp"

private data class McpClientExample(
    val id: String,
    val name: String,
    val location: String?,
    val snippet: String
)

private fun mcpClientExamples(endpoint: String, token: String): List<McpClientExample> {
    val header = "Authorization: Bearer $token"
    fun jsonConfig(root: String, typeLine: String?): String =
        listOfNotNull(
            "{",
            "  \"$root\": {",
            "    \"lightlist\": {",
            typeLine,
            "      \"url\": \"$endpoint\",",
            "      \"headers\": {",
            "        \"Authorization\": \"Bearer $token\"",
            "      }",
            "    }",
            "  }",
            "}"
        ).joinToString("\n")
    return listOf(
        McpClientExample(
            "claude-code",
            "Claude Code",
            null,
            "claude mcp add --transport http lightlist $endpoint --header \"$header\""
        ),
        McpClientExample(
            "codex",
            "Codex",
            "~/.codex/config.toml",
            "[mcp_servers.lightlist]\nurl = \"$endpoint\"\nhttp_headers = { \"Authorization\" = \"Bearer $token\" }"
        ),
        McpClientExample("cursor", "Cursor", "~/.cursor/mcp.json", jsonConfig("mcpServers", null)),
        McpClientExample(
            "vscode",
            "VS Code",
            "MCP: Open User Configuration",
            jsonConfig("servers", "      \"type\": \"http\",")
        ),
        McpClientExample(
            "gemini-cli",
            "Gemini CLI",
            null,
            "gemini mcp add --scope user --transport http --header \"$header\" lightlist $endpoint"
        )
    )
}

private fun makeApiToken(): String {
    val bytes = ByteArray(32).also(shareCodeRandom::nextBytes)
    return "ll_" + Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
}

private fun truncatedApiTokenName(name: String): String = apiTokenNamePrefix(name.trim())

private fun apiTokenNamePrefix(name: String): String {
    var end = 0
    while (end < name.length) {
        val next = name.offsetByCodePoints(end, 1)
        if (next > API_TOKEN_NAME_MAX_LENGTH) break
        end = next
    }
    return name.substring(0, end)
}

private suspend fun fetchApiTokens(userId: String): List<ApiTokenRecord> =
    Firebase.firestore.collection("apiTokens").whereEqualTo("uid", userId).get().await().documents
        .mapNotNull { document ->
            val name = document.get("name") as? String
            val createdAt = document.get("createdAt") as? Long
            if (!apiTokenIdPattern.matches(document.id) || name == null || createdAt == null) {
                null
            } else {
                ApiTokenRecord(document.id, name, createdAt)
            }
        }
        .sortedByDescending { it.createdAt }

private data class ManualLicense(
    val id: String,
    val name: String,
    val license: String,
    val source: String?,
    val text: String
)

private fun loadManualLicenses(context: Context): List<ManualLicense> {
    return try {
        val json = context.assets.open("manual-licenses.json").bufferedReader().use { it.readText() }
        val array = org.json.JSONArray(json)
        List(array.length()) { index ->
            val item = array.getJSONObject(index)
            ManualLicense(
                id = item.getString("id"),
                name = item.getString("name"),
                license = item.getString("license"),
                source = item.optString("source").ifBlank { null },
                text = item.getString("text")
            )
        }
    } catch (_: Exception) {
        emptyList()
    }
}

val supportedLanguages = listOf(
    "ja" to "日本語", "en" to "English", "es" to "Español",
    "de" to "Deutsch", "fr" to "Français", "ko" to "한국어",
    "zh-CN" to "简体中文", "hi" to "हिन्दी", "ar" to "العربية",
    "pt-BR" to "Português (Brasil)", "id" to "Bahasa Indonesia"
)

@Composable
private fun ApiTokensDialog(userId: String, onDismiss: () -> Unit) {
    val t = LocalTranslations.current
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    val isOnline = rememberIsOnline()
    val endpointUrl = remember { mcpEndpointUrl() }
    val dateFormat = remember(t.languageTag()) {
        java.text.DateFormat.getDateTimeInstance(
            java.text.DateFormat.MEDIUM,
            java.text.DateFormat.SHORT,
            localeForLanguage(t.languageTag())
        )
    }
    var apiTokens by remember { mutableStateOf<List<ApiTokenRecord>?>(null) }
    var name by remember { mutableStateOf("") }
    var createdToken by remember { mutableStateOf<String?>(null) }
    var copiedValue by remember { mutableStateOf<String?>(null) }
    var isCreating by remember { mutableStateOf(false) }
    var isDeleting by remember { mutableStateOf(false) }
    var deleteTarget by remember { mutableStateOf<ApiTokenRecord?>(null) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    val clientExamples = remember(createdToken) {
        createdToken?.let { mcpClientExamples(endpointUrl, it) }.orEmpty()
    }

    fun formattedDate(millis: Long): String = dateFormat.format(Date(millis))

    fun displayName(apiToken: ApiTokenRecord): String =
        apiToken.name.ifEmpty { formattedDate(apiToken.createdAt) }

    LaunchedEffect(userId) {
        apiTokens = try {
            fetchApiTokens(userId)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            errorMessage = t.t("auth.error.general")
            emptyList()
        }
    }

    LaunchedEffect(copiedValue) {
        if (copiedValue == null) return@LaunchedEffect
        delay(2_000)
        copiedValue = null
    }

    fun createToken() {
        if (isCreating || isDeleting || !isOnline) return
        val token = makeApiToken()
        val record = ApiTokenRecord(sha256Hex(token), truncatedApiTokenName(name), nowMillis())
        isCreating = true
        errorMessage = null
        scope.launch {
            try {
                Firebase.firestore.collection("apiTokens").document(record.id)
                    .set(mapOf("uid" to userId, "name" to record.name, "createdAt" to record.createdAt))
                    .await()
                createdToken = token
                copiedValue = null
                name = ""
                apiTokens = listOf(record) + apiTokens.orEmpty()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                errorMessage = t.t("auth.error.general")
            } finally {
                isCreating = false
            }
        }
    }

    fun deleteToken(apiToken: ApiTokenRecord) {
        if (isDeleting || !isOnline) return
        isDeleting = true
        errorMessage = null
        scope.launch {
            try {
                Firebase.firestore.collection("apiTokens").document(apiToken.id).delete().await()
                apiTokens = apiTokens?.filter { it.id != apiToken.id }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                errorMessage = t.t("auth.error.general")
            } finally {
                isDeleting = false
                deleteTarget = null
            }
        }
    }

    @Composable
    fun CopyField(value: String, label: String, singleLine: Boolean = true) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = if (singleLine) Alignment.CenterVertically else Alignment.Top
        ) {
            AppTextField(
                value = value,
                onValueChange = {},
                readOnly = true,
                monospace = true,
                singleLine = singleLine,
                modifier = Modifier.weight(1f)
            )
            AppButton(
                if (copiedValue == value) t.t("common.copied") else t.t("common.copy"),
                onClick = {
                    scope.launch {
                        val clip = ClipData.newPlainText("api_token", value).apply {
                            description.extras = PersistableBundle().apply {
                                putBoolean("android.content.extra.IS_SENSITIVE", true)
                            }
                        }
                        clipboard.setClipEntry(ClipEntry(clip))
                        copiedValue = value
                    }
                },
                style = AppButtonStyle.Secondary,
                modifier = Modifier.semantics {
                    val isCopied = copiedValue == value
                    contentDescription = "${t.t(if (isCopied) "common.copied" else "common.copy")}, $label"
                    if (isCopied) liveRegion = LiveRegionMode.Polite
                }
            )
        }
    }

    @Composable
    fun ClientExampleRow(example: McpClientExample) {
        var expanded by rememberSaveable(example.id) { mutableStateOf(false) }
        Column {
            SettingsDivider()
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .clickable(role = Role.Button) { expanded = !expanded }
                    .semantics {
                        if (expanded) {
                            collapse { expanded = false; true }
                        } else {
                            expand { expanded = true; true }
                        }
                    }
                    .padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f)) {
                    Text(example.name, style = AppRowTextStyle, color = MaterialTheme.colorScheme.onSurface)
                    example.location?.let {
                        Text(
                            it,
                            style = AppBodySmallTextStyle.copy(fontFamily = FontFamily.Monospace),
                            color = mutedTextColor()
                        )
                    }
                }
                Icon(
                    Icons.AutoMirrored.Filled.KeyboardArrowRight,
                    contentDescription = null,
                    modifier = Modifier
                        .size(AppIconMetrics.compactActionIconSize)
                        .rotate(
                            if (expanded) {
                                if (LocalLayoutDirection.current == LayoutDirection.Rtl) -90f else 90f
                            } else {
                                0f
                            }
                        ),
                    tint = mutedIconColor()
                )
            }
            if (expanded) {
                Box(Modifier.padding(bottom = 12.dp)) {
                    CopyField(example.snippet, example.name, singleLine = false)
                }
            }
        }
    }

    AppDialog(
        onDismissRequest = onDismiss,
        title = t.t("settings.apiTokens.title"),
        description = t.t("settings.apiTokens.description"),
        footer = {
            AppButton(t.t("common.close"), onClick = onDismiss, style = AppButtonStyle.Secondary)
        }
    ) {
        Column(
            modifier = Modifier.padding(top = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            errorMessage?.let {
                AppAlert(message = it, isError = true)
            }
            if (createdToken != null) {
                Text(
                    t.t("settings.apiTokens.createdNotice"),
                    style = AppBodySmallTextStyle,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                AppDialogField(t.t("settings.apiTokens.tokenLabel")) {
                    CopyField(createdToken.orEmpty(), t.t("settings.apiTokens.tokenLabel"))
                }
                Column {
                    AppFieldLabel(t.t("settings.apiTokens.setupLabel"), Modifier.padding(bottom = 4.dp))
                    clientExamples.forEach { example -> ClientExampleRow(example) }
                }
            }
            AppDialogField(t.t("settings.apiTokens.endpointLabel")) {
                AppTextField(
                    value = endpointUrl,
                    onValueChange = {},
                    readOnly = true,
                    monospace = true,
                    label = t.t("settings.apiTokens.endpointLabel")
                )
            }
            AppDialogField(t.t("settings.apiTokens.nameLabel")) {
                AppTextField(
                    value = name,
                    onValueChange = { name = apiTokenNamePrefix(it) },
                    placeholder = t.t("settings.apiTokens.namePlaceholder"),
                    label = t.t("settings.apiTokens.nameLabel"),
                    enabled = !isCreating && !isDeleting,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { createToken() })
                )
                AppButton(
                    if (isCreating) t.t("settings.apiTokens.creating") else t.t("settings.apiTokens.create"),
                    onClick = { createToken() },
                    enabled = !isCreating && !isDeleting && isOnline,
                    modifier = Modifier.fillMaxWidth()
                )
                if (!isOnline) {
                    ConnectionRequiredNote()
                }
            }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                AppFieldLabel(t.t("settings.apiTokens.listTitle"), Modifier.semantics { heading() })
                val tokens = apiTokens
                when {
                    tokens == null -> Text(
                        t.t("common.loading"),
                        style = AppBodySmallTextStyle,
                        color = mutedTextColor()
                    )
                    tokens.isEmpty() -> Text(
                        t.t("settings.apiTokens.empty"),
                        style = AppBodySmallTextStyle,
                        color = mutedTextColor()
                    )
                    else -> tokens.forEach { apiToken ->
                        Row(
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(
                                    displayName(apiToken),
                                    style = AppRowTextStyle,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    t.t(
                                        "settings.apiTokens.createdAt",
                                        mapOf("date" to formattedDate(apiToken.createdAt))
                                    ),
                                    style = AppBodySmallTextStyle,
                                    color = mutedTextColor()
                                )
                            }
                            AppButton(
                                t.t("settings.apiTokens.delete"),
                                onClick = { deleteTarget = apiToken },
                                style = AppButtonStyle.Danger,
                                enabled = !isCreating && !isDeleting && isOnline,
                                modifier = Modifier.semantics {
                                    contentDescription = "${t.t("settings.apiTokens.delete")}, ${displayName(apiToken)}"
                                }
                            )
                        }
                    }
                }
            }
        }
    }

    deleteTarget?.let { target ->
        AppConfirmDialog(
            title = t.t("settings.apiTokens.deleteTitle"),
            message = t.t("settings.apiTokens.deleteMessage", mapOf("name" to displayName(target))),
            confirmLabel = if (isDeleting) t.t("common.deleting") else t.t("settings.apiTokens.delete"),
            cancelLabel = t.t("common.cancel"),
            destructive = true,
            enabled = !isDeleting && isOnline,
            onConfirm = { deleteToken(target) },
            onDismiss = { deleteTarget = null }
        )
    }
}

@Composable
private fun SettingsSwitchRow(
    title: String,
    description: String,
    checked: Boolean,
    enabled: Boolean = true,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        Modifier
            .fillMaxWidth()
            .toggleable(value = checked, role = Role.Switch, enabled = enabled, onValueChange = onCheckedChange)
            .padding(vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = AppRowTextStyle, color = MaterialTheme.colorScheme.onSurface)
            Text(
                description,
                style = AppCaptionRegularTextStyle,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        AppSwitch(checked = checked, enabled = enabled)
    }
}

@Composable
private fun SettingsSectionCard(title: String, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(MaterialTheme.colorScheme.surfaceContainer)
            .padding(horizontal = 16.dp, vertical = 12.dp)
    ) {
        Text(
            title,
            style = TextStyle(
                fontFamily = GenInterfaceJPBodyFontFamily,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                lineHeight = 20.sp
            ),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier
                .padding(bottom = 4.dp)
                .semantics { heading() }
        )
        content()
    }
}

@Composable
fun SettingsDivider() {
    HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
}

@Composable
private fun SettingsRow(
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onClick: (() -> Unit)? = null,
    content: @Composable RowScope.() -> Unit
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .then(
                if (onClick != null) {
                    Modifier.clickable(enabled = enabled, role = Role.Button, onClick = onClick)
                } else {
                    Modifier
                }
            )
            .alpha(if (enabled) 1f else 0.6f),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically,
        content = content
    )
}

private const val SETTINGS_VALUE_MAX_WIDTH_FRACTION = 0.6f

@Composable
private fun SettingsSelectRow(
    label: String,
    value: String,
    enabled: Boolean = true,
    onClick: () -> Unit
) {
    SettingsRow(enabled = enabled, onClick = onClick) {
        Text(
            label,
            style = AppRowTextStyle,
            color = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.weight(1f),
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        Row(
            modifier = Modifier.layout { measurable, constraints ->
                val placeable = measurable.measure(
                    constraints.copy(maxWidth = (constraints.maxWidth * SETTINGS_VALUE_MAX_WIDTH_FRACTION).roundToInt())
                )
                layout(placeable.width, placeable.height) { placeable.place(0, 0) }
            },
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                value,
                style = AppRowTextStyle,
                color = MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.weight(1f, fill = false),
                textAlign = TextAlign.End,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Icon(
                Icons.Default.KeyboardArrowDown,
                contentDescription = null,
                modifier = Modifier.size(AppIconMetrics.compactActionIconSize),
                tint = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.55f)
            )
        }
    }
}

// 変更フォームは開くと最初の欄へ、閉じると開いた行へフォーカスを移す
@Composable
private fun FormFocusEffect(isOpen: Boolean, field: FocusRequester, row: FocusRequester) {
    var wasOpen by remember { mutableStateOf(false) }
    LaunchedEffect(isOpen) {
        if (isOpen) {
            field.requestFocus()
        } else if (wasOpen) {
            row.requestFocus()
        }
        wasOpen = isOpen
    }
}

@Composable
private fun SettingsNavigationRow(
    label: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onClick: () -> Unit
) {
    SettingsRow(modifier = modifier, enabled = enabled, onClick = onClick) {
        Text(
            label,
            style = AppRowTextStyle,
            color = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.weight(1f)
        )
        Icon(
            Icons.AutoMirrored.Filled.KeyboardArrowRight,
            contentDescription = null,
            modifier = Modifier.size(AppIconMetrics.compactActionIconSize),
            tint = mutedIconColor()
        )
    }
}

@Composable
private fun SettingsActionRow(
    label: String,
    enabled: Boolean,
    color: Color = MaterialTheme.colorScheme.onSurface,
    onClick: () -> Unit
) {
    SettingsRow(enabled = enabled, onClick = onClick) {
        Text(label, style = AppRowTextStyle, color = color)
    }
}

@Composable
@OptIn(ExperimentalMaterial3Api::class)
fun SettingsView(
    navController: NavController? = null,
    showTopBar: Boolean = true,
    externalSettingsState: SettingsState? = null
) {
    val t = LocalTranslations.current
    val context = LocalContext.current
    val userId = Firebase.auth.currentUser?.uid
    val uiState = resolvedSettingsState(
        userId,
        externalSettingsState ?: rememberSettingsState(userId)
    )
    val scope = rememberCoroutineScope()
    var showSignOutDialog by remember { mutableStateOf(false) }
    var showDeleteDialog by remember { mutableStateOf(false) }
    var showThemeDialog by remember { mutableStateOf(false) }
    var showLanguageDialog by remember { mutableStateOf(false) }
    var showPositionDialog by remember { mutableStateOf(false) }
    var showStartupViewDialog by remember { mutableStateOf(false) }
    var showEmailChangeDialog by remember { mutableStateOf(false) }
    var showBundledLicensesSheet by remember { mutableStateOf(false) }
    var showApiTokensDialog by remember { mutableStateOf(false) }
    var newEmail by remember { mutableStateOf("") }
    var emailChangePassword by remember { mutableStateOf("") }
    var showPasswordChangeForm by remember { mutableStateOf(false) }
    var emailChangeError by remember { mutableStateOf<String?>(null) }
    var emailChangeSuccess by remember { mutableStateOf(false) }
    var isChangingEmail by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var isDeletingAccount by remember { mutableStateOf(false) }
    var isSigningOut by remember { mutableStateOf(false) }
    var isCheckingPendingWrites by remember { mutableStateOf(false) }
    var hasUnsyncedChanges by remember { mutableStateOf(false) }
    val isOnline = rememberIsOnline()
    val manualLicenses by produceState<List<ManualLicense>>(initialValue = emptyList(), context) {
        value = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
            loadManualLicenses(context)
        }
    }
    val uriHandler = LocalUriHandler.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var currentUserEmail by remember(userId) { mutableStateOf(Firebase.auth.currentUser?.email ?: "") }

    DisposableEffect(userId, lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME && userId != null) {
                scope.launch {
                    try {
                        Firebase.auth.currentUser?.reload()?.await()
                        currentUserEmail = Firebase.auth.currentUser?.email ?: ""
                    } catch (e: CancellationException) {
                        throw e
                    } catch (_: Exception) {
                    }
                }
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    fun updateSettings(
        partial: Map<String, Any>,
        onFailure: () -> Unit = {}
    ) {
        if (userId == null) return
        errorMessage = null
        Firebase.firestore.collection("settings").document(userId)
            .set(partial + mapOf("updatedAt" to nowMillis()), SetOptions.merge())
            .addOnFailureListener {
                SyncFailureState.report()
                onFailure()
            }
    }

    fun updateAutoSort(enabled: Boolean) {
        val uid = userId ?: return
        autoSortOverrides[uid] = enabled
        logAppEvent("settings_auto_sort_change") { putBoolean("enabled", enabled) }
        updateSettings(
            mapOf("autoSort" to enabled),
            onFailure = { autoSortOverrides.remove(uid) }
        )
    }

    fun updateHapticsEnabled(enabled: Boolean) {
        logAppEvent("settings_haptics_change") { putBoolean("enabled", enabled) }
        updateSettings(mapOf("hapticsEnabled" to enabled))
    }

    var updatingNotificationKey by remember { mutableStateOf<String?>(null) }
    var permissionNotificationKey by rememberSaveable { mutableStateOf<String?>(null) }

    fun logNotificationsChange(key: String, enabled: Boolean) {
        if (key == "notifyReminders") {
            logAppEvent("settings_reminder_notifications_change") { putBoolean("enabled", enabled) }
        } else {
            logAppEvent("settings_shared_notifications_change") { putBoolean("enabled", enabled) }
        }
    }

    fun enableNotifications(uid: String, key: String) {
        scope.launch {
            updatingNotificationKey = key
            val messageKey = enableNotificationPreference(context, uid, key)
            errorMessage = messageKey?.let(t::t)
            if (messageKey == null) logNotificationsChange(key, true)
            updatingNotificationKey = null
        }
    }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val uid = userId
        val key = permissionNotificationKey
        permissionNotificationKey = null
        if (!granted) {
            errorMessage = t.t("settings.notifications.permissionDenied")
        } else if (uid != null && key != null) {
            enableNotifications(uid, key)
        }
    }

    fun updateNotifications(key: String, enabled: Boolean) {
        val uid = userId ?: return
        if (!enabled) {
            updateSettings(
                disabledNotificationFields(key, uiState),
                onFailure = { errorMessage = t.t("auth.error.general") }
            )
            logNotificationsChange(key, false)
            return
        }
        if (needsNotificationPermission(context)) {
            permissionNotificationKey = key
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            return
        }
        enableNotifications(uid, key)
    }

    val emailChangeRowFocus = remember { FocusRequester() }
    val newEmailFocus = remember { FocusRequester() }
    val emailChangeFocus = rememberFormFocus(isChangingEmail)
    val passwordChangeRowFocus = remember { FocusRequester() }
    val currentPasswordFocus = remember { FocusRequester() }
    FormFocusEffect(showEmailChangeDialog, newEmailFocus, emailChangeRowFocus)
    FormFocusEffect(showPasswordChangeForm, currentPasswordFocus, passwordChangeRowFocus)

    fun closeEmailChange() {
        showEmailChangeDialog = false
        newEmail = ""
        emailChangePassword = ""
        emailChangeError = null
        emailChangeSuccess = false
    }

    fun submitEmailChange() {
        if (isChangingEmail || !isOnline || newEmail.isBlank() || emailChangePassword.isEmpty()) return
        val trimmedEmail = newEmail.trim()
        emailChangeError = validateEmailField(t, trimmedEmail, rejectBlockedDomain = true)
        if (emailChangeError != null) {
            newEmailFocus.requestFocus()
            return
        }
        newEmail = trimmedEmail
        emailChangeFocus.save()
        isChangingEmail = true
        scope.launch {
            try {
                val user = reauthenticateCurrentUser(emailChangePassword)
                withAuthLanguage(uiState.language) { user.verifyBeforeUpdateEmail(trimmedEmail).await() }
                logAppEvent("email_change_requested")
                emailChangeSuccess = true
                newEmail = ""
                emailChangePassword = ""
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                emailChangeError = resolveAuthErrorMessage(t, e)
            } finally {
                isChangingEmail = false
            }
        }
    }

    DetailScreenScaffold(
        title = t.t("settings.title"),
        onBack = if (navController != null) ({ navController.navigateUp() }) else null,
        showTopBar = showTopBar,
        topBarHeight = 56.dp,
        backgroundColor = MaterialTheme.colorScheme.surfaceDim
    ) {
        PageColumn(t.t("settings.title"), showTopBar) {
            if (uiState.isLoading) {
                PageLoadingIndicator()
            } else {
                if (uiState.hasError) {
                    AppAlert(t.t("app.loadError"), isError = true)
                }
                errorMessage?.let {
                    AppAlert(it, isError = true)
                }
                SettingsSectionCard(title = t.t("settings.userInfo.title")) {
                    SettingsRow {
                        Text(
                            currentUserEmail.ifEmpty { uiState.userEmail },
                            style = AppRowTextStyle,
                            color = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.weight(1f)
                        )
                    }
                    SettingsDivider()
                    if (!showEmailChangeDialog) {
                        SettingsNavigationRow(
                            label = t.t("settings.emailChange.title"),
                            modifier = Modifier.focusRequester(emailChangeRowFocus),
                            enabled = isOnline
                        ) {
                            showEmailChangeDialog = true
                        }
                        if (!isOnline) {
                            ConnectionRequiredNote(Modifier.padding(bottom = 12.dp))
                        }
                    } else {
                        Column(
                            modifier = Modifier.formFocus(emailChangeFocus).padding(top = 4.dp, bottom = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            if (emailChangeSuccess) {
                                AppAlert(t.t("settings.emailChange.successMessage"), isError = false)
                                AppButton(
                                    t.t("common.close"),
                                    onClick = { closeEmailChange() },
                                    style = AppButtonStyle.Ghost,
                                    modifier = Modifier.align(Alignment.CenterHorizontally)
                                )
                            } else {
                                emailChangeError?.let {
                                    AppAlert(it, isError = true)
                                }
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    AppFieldLabel(t.t("settings.emailChange.newEmailLabel"))
                                    AppTextField(
                                        value = newEmail,
                                        onValueChange = { newEmail = it },
                                        placeholder = t.t("settings.emailChange.newEmailPlaceholder"),
                                        label = t.t("settings.emailChange.newEmailLabel"),
                                        enabled = !isChangingEmail,
                                        keyboardOptions = KeyboardOptions(
                                            keyboardType = KeyboardType.Email,
                                            imeAction = ImeAction.Next
                                        ),
                                        modifier = Modifier
                                            .focusRequester(newEmailFocus)
                                            .semantics {
                                                contentType = ContentType.NewUsername + ContentType.EmailAddress
                                            }
                                    )
                                }
                                SettingsPasswordField(
                                    label = t.t("settings.passwordChange.currentPasswordLabel"),
                                    value = emailChangePassword,
                                    onValueChange = { emailChangePassword = it },
                                    enabled = !isChangingEmail,
                                    onDone = { submitEmailChange() }
                                )
                                Row(
                                    modifier = Modifier.align(Alignment.End),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    AppButton(
                                        t.t("common.cancel"),
                                        onClick = { closeEmailChange() },
                                        style = AppButtonStyle.Secondary,
                                        enabled = !isChangingEmail
                                    )
                                    AppButton(
                                        if (isChangingEmail) t.t("settings.emailChange.submitting") else t.t("settings.emailChange.submitButton"),
                                        onClick = { submitEmailChange() },
                                        enabled = !isChangingEmail && newEmail.isNotBlank() && emailChangePassword.isNotEmpty() && isOnline
                                    )
                                }
                            }
                        }
                    }
                    SettingsDivider()
                    if (showPasswordChangeForm) {
                        PasswordChangeForm(
                            isOnline = isOnline,
                            currentPasswordFocus = currentPasswordFocus,
                            onClose = { showPasswordChangeForm = false }
                        )
                    } else {
                        SettingsNavigationRow(
                            label = t.t("settings.passwordChange.title"),
                            modifier = Modifier.focusRequester(passwordChangeRowFocus),
                            enabled = isOnline
                        ) {
                            showPasswordChangeForm = true
                        }
                    }
                    SettingsDivider()
                    SettingsNavigationRow(label = t.t("settings.apiTokens.title"), enabled = userId != null) {
                        showApiTokensDialog = true
                    }
                }
                if (uiState.hasValues) {
                    SettingsSectionCard(title = t.t("settings.display.title")) {
                        SettingsSelectRow(
                            t.t("settings.theme.title"),
                            t.t("settings.theme.${uiState.theme}")
                        ) { showThemeDialog = true }
                        SettingsDivider()
                        SettingsSelectRow(
                            label = t.t("settings.language.title"),
                            value = supportedLanguages.firstOrNull { it.first == uiState.language }?.second ?: uiState.language
                        ) { showLanguageDialog = true }
                    }
                    SettingsSectionCard(title = t.t("settings.behavior.title")) {
                        SettingsSelectRow(
                            t.t("settings.startupView.title"),
                            t.t("settings.startupView.${uiState.startupView}")
                        ) { showStartupViewDialog = true }
                        SettingsDivider()
                        SettingsSelectRow(
                            t.t("settings.taskInsertPosition.title"),
                            t.t("settings.taskInsertPosition.${uiState.taskInsertPosition}")
                        ) { showPositionDialog = true }
                        SettingsDivider()
                        SettingsSwitchRow(
                            title = t.t("settings.autoSort.title"),
                            description = t.t("settings.autoSort.enable"),
                            checked = uiState.autoSort,
                            onCheckedChange = ::updateAutoSort
                        )
                        SettingsDivider()
                        SettingsSwitchRow(
                            title = t.t("settings.haptics.title"),
                            description = t.t("settings.haptics.enable"),
                            checked = uiState.hapticsEnabled,
                            onCheckedChange = ::updateHapticsEnabled
                        )
                        SettingsDivider()
                        SettingsSwitchRow(
                            title = t.t("settings.notifications.title"),
                            description = t.t("settings.notifications.enable"),
                            checked = uiState.notifySharedListUpdates || updatingNotificationKey == "notifySharedListUpdates",
                            enabled = updatingNotificationKey == null && isOnline,
                            onCheckedChange = { updateNotifications("notifySharedListUpdates", it) }
                        )
                        SettingsDivider()
                        SettingsSwitchRow(
                            title = t.t("settings.reminderNotifications.title"),
                            description = t.t("settings.reminderNotifications.enable"),
                            checked = uiState.notifyReminders || updatingNotificationKey == "notifyReminders",
                            enabled = updatingNotificationKey == null && isOnline,
                            onCheckedChange = { updateNotifications("notifyReminders", it) }
                        )
                        if (!isOnline) {
                            ConnectionRequiredNote(Modifier.padding(bottom = 12.dp))
                        }
                    }
                }
                SettingsSectionCard(title = t.t("settings.legal.title")) {
                    SettingsNavigationRow(label = t.t("settings.licenses.openSource")) {
                        try {
                            OssLicensesMenuActivity.setActivityTitle(t.t("settings.licenses.openSource"))
                            context.startActivity(Intent(context, OssLicensesMenuActivity::class.java))
                        } catch (e: Exception) {
                            recordNonFatalException("open_source_licenses", e)
                            errorMessage = t.t("settings.licenses.loadError")
                        }
                    }
                    SettingsDivider()
                    SettingsNavigationRow(label = t.t("settings.licenses.bundledAssets")) {
                        showBundledLicensesSheet = true
                    }
                }
                SettingsSectionCard(title = t.t("settings.actions.title")) {
                    SettingsActionRow(
                        label = if (isSigningOut) t.t("settings.signingOut") else t.t("settings.danger.signOut"),
                        enabled = !isSigningOut && !isDeletingAccount && !isCheckingPendingWrites,
                        onClick = {
                            isCheckingPendingWrites = true
                            scope.launch {
                                hasUnsyncedChanges = hasPendingWrites()
                                isCheckingPendingWrites = false
                                showSignOutDialog = true
                            }
                        }
                    )
                    SettingsDivider()
                    SettingsActionRow(
                        label = if (isDeletingAccount) t.t("settings.deletingAccount") else t.t("settings.danger.deleteAccount"),
                        enabled = !isDeletingAccount && !isSigningOut && isOnline,
                        color = MaterialTheme.colorScheme.error,
                        onClick = { showDeleteDialog = true }
                    )
                    if (!isOnline) {
                        ConnectionRequiredNote(Modifier.padding(bottom = 12.dp))
                    }
                }
            }
        }
    }

    if (showSignOutDialog) {
        AppConfirmDialog(
            title = t.t("auth.signOutConfirm.title"),
            message = t.t(
                if (hasUnsyncedChanges) "auth.signOutConfirm.unsyncedMessage" else "auth.signOutConfirm.message"
            ),
            confirmLabel = t.t("auth.button.signOut"),
            cancelLabel = t.t("auth.button.cancel"),
            destructive = false,
            onConfirm = {
                showSignOutDialog = false
                isSigningOut = true
                errorMessage = null
                val appContext = context.applicationContext
                accountDeletionScope.launch {
                    try {
                        Firebase.auth.currentUser?.uid?.let { uid ->
                            removeSharedListNotificationToken(
                                appContext,
                                uid,
                                registered = uiState.notificationToken != null,
                                isOnline = isOnline
                            )
                        }
                        Firebase.auth.signOut()
                        logAppEvent("sign_out")
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        errorMessage = resolveAuthErrorMessage(t, e)
                    } finally {
                        isSigningOut = false
                    }
                }
            },
            onDismiss = { showSignOutDialog = false }
        )
    }

    if (showDeleteDialog) {
        var deletePassword by remember { mutableStateOf("") }
        var deleteError by remember { mutableStateOf<String?>(null) }
        val deleteFocus = rememberFormFocus(isDeletingAccount)
        fun deleteAccount() {
            if (deletePassword.isEmpty() || isDeletingAccount || !isOnline) return
            val password = deletePassword
            deleteFocus.save()
            isDeletingAccount = true
            deleteError = null
            accountDeletionScope.launch {
                try {
                    val user = reauthenticateCurrentUser(password)
                    val uid = user.uid
                    val db = Firebase.firestore
                    val ownMemberKey = memberKey(uid)
                    val taskListOrderRef = db.collection("taskListOrder").document(uid)
                    val taskListOrderSnapshot = taskListOrderRef.get(Source.SERVER).await()
                    if (taskListOrderSnapshot.exists()) {
                        val taskListIds = parseOrderedTaskListIds(taskListOrderSnapshot.data.orEmpty())
                        for (taskListId in taskListIds) {
                            val taskListRef = db.collection("taskLists").document(taskListId)
                            val snap = try {
                                taskListRef.get(Source.SERVER).await()
                            } catch (e: FirebaseFirestoreException) {
                                if (e.isPermissionDenied()) continue
                                throw e
                            }
                            if (!snap.exists()) continue
                            if ((snap.get("memberKeys") as? List<*>)?.contains(ownMemberKey) != true) continue
                            makeTaskListMembershipRemovalBatch(
                                db,
                                taskListOrderRef,
                                taskListId,
                                snap
                            ).commit().await()
                        }
                    }
                    db.batch().apply {
                        delete(db.collection("settings").document(uid))
                        delete(db.collection("taskListOrder").document(uid))
                    }.commit().await()
                    user.delete().await()
                    logAppEvent("delete_account")
                    showDeleteDialog = false
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    deleteError = resolveAuthErrorMessage(t, e)
                } finally {
                    isDeletingAccount = false
                }
            }
        }
        AppDialog(
            onDismissRequest = { if (!isDeletingAccount) showDeleteDialog = false },
            title = t.t("auth.deleteAccountConfirm.title"),
            description = t.t("auth.deleteAccountConfirm.message"),
            footer = {
                AppButton(
                    t.t("common.cancel"),
                    onClick = { showDeleteDialog = false },
                    style = AppButtonStyle.Secondary,
                    enabled = !isDeletingAccount
                )
                AppButton(
                    if (isDeletingAccount) t.t("settings.deletingAccount") else t.t("auth.button.delete"),
                    onClick = { deleteAccount() },
                    style = AppButtonStyle.Destructive,
                    enabled = deletePassword.isNotEmpty() && !isDeletingAccount && isOnline
                )
            }
        ) {
            Column(
                modifier = Modifier.formFocus(deleteFocus).padding(top = 16.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                AppFieldLabel(t.t("auth.form.password"))
                AppTextField(
                    value = deletePassword,
                    onValueChange = { deletePassword = it },
                    placeholder = t.t("auth.form.password"),
                    label = t.t("auth.form.password"),
                    error = deleteError,
                    enabled = !isDeletingAccount,
                    password = true,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { deleteAccount() }),
                    modifier = Modifier.semantics { contentType = ContentType.Password }
                )
                deleteError?.let { message ->
                    Text(
                        message,
                        style = AppCaptionRegularTextStyle,
                        color = MaterialTheme.colorScheme.error,
                        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Assertive }
                    )
                }
            }
        }
    }

    if (showApiTokensDialog && userId != null) {
        ApiTokensDialog(userId = userId, onDismiss = { showApiTokensDialog = false })
    }

    if (showThemeDialog) {
        AppOptionDialog(
            title = t.t("settings.theme.title"),
            options = settingsThemes.map { it to t.t("settings.theme.$it") },
            selected = uiState.theme,
            onSelect = { option ->
                logAppEvent("settings_theme_change") { putString("theme", option) }
                updateSettings(mapOf("theme" to option))
            },
            onDismiss = { showThemeDialog = false }
        )
    }

    if (showPositionDialog) {
        AppOptionDialog(
            title = t.t("settings.taskInsertPosition.title"),
            options = settingsTaskInsertPositions.map { it to t.t("settings.taskInsertPosition.$it") },
            selected = uiState.taskInsertPosition,
            onSelect = { option ->
                logAppEvent("settings_task_insert_position_change") { putString("position", option) }
                updateSettings(mapOf("taskInsertPosition" to option))
            },
            onDismiss = { showPositionDialog = false }
        )
    }

    if (showStartupViewDialog) {
        AppOptionDialog(
            title = t.t("settings.startupView.title"),
            options = settingsStartupViews.map { it to t.t("settings.startupView.$it") },
            selected = uiState.startupView,
            onSelect = { option ->
                logAppEvent("settings_startup_view_change") { putString("view", option) }
                updateSettings(mapOf("startupView" to option))
            },
            onDismiss = { showStartupViewDialog = false }
        )
    }

    if (showLanguageDialog) {
        AppOptionDialog(
            title = t.t("settings.language.title"),
            options = supportedLanguages,
            selected = uiState.language,
            onSelect = { code ->
                logAppEvent("settings_language_change") { putString("language", code) }
                updateSettings(mapOf("language" to code))
            },
            onDismiss = { showLanguageDialog = false }
        )
    }

    if (showBundledLicensesSheet) {
        AppSheet(
            onDismissRequest = { showBundledLicensesSheet = false },
            paneTitle = t.t("settings.licenses.bundledAssets")
        ) {
            AppSheetHeader(
                title = t.t("settings.licenses.bundledAssets"),
                onClose = { showBundledLicensesSheet = false }
            )
            Column(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (manualLicenses.isEmpty()) {
                    AppAlert(t.t("settings.licenses.loadError"), isError = true)
                } else {
                    manualLicenses.forEachIndexed { index, license ->
                        if (index > 0) SettingsDivider()
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(
                                license.name,
                                style = AppRowTextStyle.copy(fontWeight = FontWeight.SemiBold),
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                license.license,
                                style = AppCaptionRegularTextStyle,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            license.source?.let { source ->
                                val isLink = source.startsWith("https://") || source.startsWith("http://")
                                Text(
                                    source,
                                    style = AppCaptionRegularTextStyle,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    textDecoration = TextDecoration.Underline,
                                    modifier = if (isLink) {
                                        Modifier.clickable(role = Role.Button) {
                                            runCatching { uriHandler.openUri(source) }
                                        }
                                    } else {
                                        Modifier
                                    }
                                )
                            }
                            Text(
                                license.text,
                                style = AppCaptionRegularTextStyle,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PasswordChangeForm(isOnline: Boolean, currentPasswordFocus: FocusRequester, onClose: () -> Unit) {
    val t = LocalTranslations.current
    val scope = rememberCoroutineScope()
    var currentPassword by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var isChanged by remember { mutableStateOf(false) }
    var isSubmitting by remember { mutableStateOf(false) }
    val newPasswordFocus = remember { FocusRequester() }
    val confirmPasswordFocus = remember { FocusRequester() }
    val formFocus = rememberFormFocus(isSubmitting)
    val canSubmit = currentPassword.isNotEmpty() && newPassword.isNotEmpty() && confirmPassword.isNotEmpty() &&
        !isSubmitting && isOnline

    fun submit() {
        if (!canSubmit) return
        error = validateNewPassword(t, newPassword, confirmPassword)
        if (error != null) {
            (if (newPassword.length < 8) newPasswordFocus else confirmPasswordFocus).requestFocus()
            return
        }
        formFocus.save()
        isSubmitting = true
        scope.launch {
            try {
                reauthenticateCurrentUser(currentPassword).updatePassword(newPassword).await()
                logAppEvent("password_changed")
                isChanged = true
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = resolveAuthErrorMessage(t, e)
            } finally {
                isSubmitting = false
            }
        }
    }

    Column(
        modifier = Modifier.formFocus(formFocus).padding(top = 4.dp, bottom = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (isChanged) {
            AppAlert(t.t("settings.passwordChange.successMessage"), isError = false)
            AppButton(
                t.t("common.close"),
                onClick = onClose,
                style = AppButtonStyle.Ghost,
                modifier = Modifier.align(Alignment.CenterHorizontally)
            )
            return@Column
        }
        Text(
            t.t("settings.passwordChange.description"),
            style = AppCaptionRegularTextStyle,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        error?.let { AppAlert(it, isError = true) }
        SettingsPasswordField(
            label = t.t("settings.passwordChange.currentPasswordLabel"),
            value = currentPassword,
            onValueChange = { currentPassword = it },
            enabled = !isSubmitting,
            modifier = Modifier.focusRequester(currentPasswordFocus)
        )
        SettingsPasswordField(
            label = t.t("settings.passwordChange.newPasswordLabel"),
            value = newPassword,
            onValueChange = { newPassword = it },
            enabled = !isSubmitting,
            modifier = Modifier.focusRequester(newPasswordFocus),
            isNewPassword = true
        )
        SettingsPasswordField(
            label = t.t("settings.passwordChange.confirmPasswordLabel"),
            value = confirmPassword,
            onValueChange = { confirmPassword = it },
            enabled = !isSubmitting,
            modifier = Modifier.focusRequester(confirmPasswordFocus),
            isNewPassword = true,
            onDone = { submit() }
        )
        Row(
            modifier = Modifier.align(Alignment.End),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            AppButton(
                t.t("common.cancel"),
                onClick = onClose,
                style = AppButtonStyle.Secondary,
                enabled = !isSubmitting
            )
            AppButton(
                t.t(if (isSubmitting) "settings.passwordChange.submitting" else "settings.passwordChange.submitButton"),
                onClick = { submit() },
                enabled = canSubmit
            )
        }
    }
}

@Composable
private fun SettingsPasswordField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    enabled: Boolean,
    modifier: Modifier = Modifier,
    isNewPassword: Boolean = false,
    onDone: (() -> Unit)? = null
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        AppFieldLabel(label)
        AppTextField(
            value = value,
            onValueChange = onValueChange,
            placeholder = "",
            label = label,
            enabled = enabled,
            password = true,
            keyboardOptions = KeyboardOptions(imeAction = if (onDone == null) ImeAction.Next else ImeAction.Done),
            keyboardActions = if (onDone == null) KeyboardActions.Default else KeyboardActions(onDone = { onDone() }),
            modifier = modifier.semantics {
                contentType = if (isNewPassword) ContentType.NewPassword else ContentType.Password
            }
        )
    }
}
