package com.lightlist.app

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import android.net.ConnectivityManager
import android.net.Network
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.os.Bundle
import android.os.SystemClock
import android.text.format.DateFormat
import android.util.Base64
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.Crossfade
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CenterAlignedTopAppBar
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.Typography
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.runtime.Immutable
import androidx.compose.foundation.LocalIndication
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalUriHandler
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.google.firebase.Firebase
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldPath
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.Source
import com.google.firebase.firestore.PersistentCacheSettings
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.WriteBatch
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.collectLatest
import androidx.compose.foundation.border
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.rememberCoroutineScope
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import androidx.compose.runtime.rememberUpdatedState
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.SnapshotMetadata
import kotlinx.coroutines.async
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.ui.focus.FocusManager
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isAltPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalViewConfiguration
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.changedToDownIgnoreConsumed
import androidx.compose.ui.input.pointer.changedToUpIgnoreConsumed
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.boundsInRoot
import java.util.Calendar
import java.util.GregorianCalendar
import java.text.SimpleDateFormat
import java.security.MessageDigest
import java.util.Locale
import java.util.Date
import java.util.TimeZone
import java.security.SecureRandom
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.zIndex
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.window.PopupProperties
import androidx.core.view.WindowCompat
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.input.pointer.pointerInput
import com.google.firebase.firestore.FieldValue
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.key
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import com.google.android.gms.oss.licenses.OssLicensesMenuActivity
import com.google.firebase.analytics.FirebaseAnalytics
import com.google.firebase.analytics.analytics
import com.google.firebase.FirebaseApp
import com.google.firebase.crashlytics.FirebaseCrashlytics
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.MultiFormatWriter
import java.text.DateFormatSymbols

import org.json.JSONObject
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.RowScope
import androidx.core.net.toUri
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.Image
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.automirrored.filled.Sort
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.DragIndicator
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.ripple
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.style.ResolvedTextDirection
import androidx.compose.ui.unit.isSpecified
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

private val autoSortOverrides = mutableStateMapOf<String, Boolean>()
private val TaskListBackgroundOptions = listOf<String?>(
    null,
    "#F87171",
    "#FBBF24",
    "#34D399",
    "#38BDF8",
    "#818CF8",
    "#A78BFA"
)
private val shareCodeRandom = SecureRandom()
private val shareCodePattern = Regex("^[A-Z0-9]{8}$")

private fun normalizedShareCode(rawValue: String?): String? {
    val shareCode = rawValue?.trim()?.uppercase(Locale.ROOT) ?: return null
    return shareCode.takeIf(shareCodePattern::matches)
}

private fun normalizedShareCodeInput(rawValue: String): String? {
    val input = rawValue.trim()
    val uri = input.toUri()
    return normalizedShareCode(
        when {
            uri.scheme == null -> input
            uri.isHierarchical -> uri.getQueryParameter("code")
            else -> null
        }
    )
}

private fun sha256Hex(value: String): String =
    MessageDigest.getInstance("SHA-256")
        .digest(value.toByteArray(Charsets.UTF_8))
        .joinToString("") { "%02x".format(it.toInt() and 0xff) }

private fun memberKey(userId: String): String = sha256Hex("lightlist-member:$userId")

private fun memberTaskListsQuery(db: FirebaseFirestore, userId: String): Query =
    db.collection("taskLists").whereArrayContains("memberKeys", memberKey(userId))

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

private val SnapshotMetadata.isServerConfirmed: Boolean
    get() = !isFromCache && !hasPendingWrites()

private fun nowMillis(): Long = System.currentTimeMillis()

private fun exceptionCategory(error: Throwable): String =
    (error as? FirebaseFirestoreException)?.code?.name ?: error::class.java.simpleName

private val DarkColorScheme = darkColorScheme(
    primary = Color(0xFFF9FAFB),
    onPrimary = Color(0xFF111827),
    primaryContainer = Color(0xFF374151),
    onPrimaryContainer = Color(0xFFF9FAFB),
    secondary = Color(0xFFD1D5DB),
    onSecondary = Color(0xFF111827),
    secondaryContainer = Color(0xFF374151),
    onSecondaryContainer = Color(0xFFF9FAFB),
    tertiary = Color(0xFFD1D5DB),
    onTertiary = Color(0xFF111827),
    background = Color(0xFF030712),
    onBackground = Color(0xFFF9FAFB),
    surface = Color(0xFF030712),
    surfaceDim = Color(0xFF030712),
    onSurface = Color(0xFFF9FAFB),
    surfaceVariant = Color(0xFF374151),
    onSurfaceVariant = Color(0xFFD1D5DB),
    surfaceContainerLowest = Color(0xFF030712),
    surfaceContainerLow = Color(0xFF111827),
    surfaceContainer = Color(0xFF111827),
    surfaceContainerHigh = Color(0xFF111827),
    surfaceContainerHighest = Color(0xFF374151),
    outline = Color(0xFF4B5563),
    outlineVariant = Color(0xFF374151),
    error = Color(0xFFF87171),
    onError = Color(0xFF111827),
)

private val LightColorScheme = lightColorScheme(
    primary = Color(0xFF111827),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFF9FAFB),
    onPrimaryContainer = Color(0xFF111827),
    secondary = Color(0xFF4B5563),
    onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = Color(0xFFF9FAFB),
    onSecondaryContainer = Color(0xFF111827),
    tertiary = Color(0xFF4B5563),
    onTertiary = Color(0xFFFFFFFF),
    background = Color(0xFFFFFFFF),
    onBackground = Color(0xFF111827),
    surface = Color(0xFFFFFFFF),
    surfaceDim = Color(0xFFF9FAFB),
    onSurface = Color(0xFF111827),
    surfaceVariant = Color(0xFFF9FAFB),
    onSurfaceVariant = Color(0xFF4B5563),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFFFFFFF),
    surfaceContainer = Color(0xFFFFFFFF),
    surfaceContainerHigh = Color(0xFFFFFFFF),
    surfaceContainerHighest = Color(0xFFF9FAFB),
    outline = Color(0xFFD1D5DB),
    outlineVariant = Color(0xFFD1D5DB),
    error = Color(0xFFDC2626),
    onError = Color(0xFFFFFFFF),
)

private val GenInterfaceJPBodyFontFamily = FontFamily(
    Font(R.font.gen_interface_jp_regular, FontWeight.Normal),
    Font(R.font.gen_interface_jp_medium, FontWeight.Medium),
    Font(R.font.gen_interface_jp_semibold, FontWeight.SemiBold),
    Font(R.font.gen_interface_jp_bold, FontWeight.Bold),
)

private val GenInterfaceJPDisplayFontFamily = FontFamily(
    Font(R.font.gen_interface_jp_display_bold, FontWeight.Bold),
)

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

private val BaseTypography = Typography()

private val LightlistTypography = Typography(
    displayLarge = BaseTypography.displayLarge.copy(fontFamily = GenInterfaceJPDisplayFontFamily),
    displayMedium = BaseTypography.displayMedium.copy(fontFamily = GenInterfaceJPDisplayFontFamily),
    displaySmall = BaseTypography.displaySmall.copy(fontFamily = GenInterfaceJPDisplayFontFamily),
    headlineLarge = BaseTypography.headlineLarge.copy(fontFamily = GenInterfaceJPDisplayFontFamily),
    headlineMedium = BaseTypography.headlineMedium.copy(fontFamily = GenInterfaceJPDisplayFontFamily),
    headlineSmall = BaseTypography.headlineSmall.copy(fontFamily = GenInterfaceJPDisplayFontFamily),
    titleLarge = BaseTypography.titleLarge.copy(fontFamily = GenInterfaceJPDisplayFontFamily),
    titleMedium = BaseTypography.titleMedium.copy(fontFamily = GenInterfaceJPDisplayFontFamily),
    titleSmall = BaseTypography.titleSmall.copy(fontFamily = GenInterfaceJPDisplayFontFamily),
    bodyLarge = BaseTypography.bodyLarge.copy(
        fontFamily = GenInterfaceJPBodyFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
        lineHeight = 24.sp,
        letterSpacing = 0.5.sp,
    ),
    bodyMedium = BaseTypography.bodyMedium.copy(fontFamily = GenInterfaceJPBodyFontFamily),
    bodySmall = BaseTypography.bodySmall.copy(fontFamily = GenInterfaceJPBodyFontFamily),
    labelLarge = BaseTypography.labelLarge.copy(fontFamily = GenInterfaceJPBodyFontFamily),
    labelMedium = BaseTypography.labelMedium.copy(fontFamily = GenInterfaceJPBodyFontFamily),
    labelSmall = BaseTypography.labelSmall.copy(fontFamily = GenInterfaceJPBodyFontFamily),
)

@Composable
private fun LightlistTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme

    val reduceMotion = rememberReduceMotion()
    MaterialTheme(
        colorScheme = colorScheme,
        typography = LightlistTypography,
    ) {
        CompositionLocalProvider(
            LocalReduceMotion provides reduceMotion,
            LocalAppColorScheme provides colorScheme,
            content = content
        )
    }
}

private fun readReduceMotion(context: Context): Boolean {
    return android.provider.Settings.Global.getFloat(
        context.contentResolver,
        android.provider.Settings.Global.ANIMATOR_DURATION_SCALE,
        1f
    ) == 0f
}

@Composable
private fun rememberReduceMotion(): Boolean {
    val context = LocalContext.current
    val reduceMotion = remember { mutableStateOf(readReduceMotion(context)) }
    DisposableEffect(context) {
        val observer = object : android.database.ContentObserver(
            android.os.Handler(android.os.Looper.getMainLooper())
        ) {
            override fun onChange(selfChange: Boolean) {
                reduceMotion.value = readReduceMotion(context)
            }
        }
        val resolver = context.contentResolver
        resolver.registerContentObserver(
            android.provider.Settings.Global.getUriFor(
                android.provider.Settings.Global.ANIMATOR_DURATION_SCALE
            ),
            false,
            observer
        )
        onDispose { resolver.unregisterContentObserver(observer) }
    }
    return reduceMotion.value
}

private const val reorderFeedbackMinimumIntervalMillis = 50L

private class AppHapticFeedback(
    private val haptic: HapticFeedback,
    private val enabled: Boolean,
) {
    private var lastReorderFeedbackAt = 0L

    fun performHapticFeedback(type: HapticFeedbackType) {
        if (enabled) haptic.performHapticFeedback(type)
    }

    fun performReorderFeedback() {
        if (!enabled) return
        val now = android.os.SystemClock.uptimeMillis()
        if (now - lastReorderFeedbackAt < reorderFeedbackMinimumIntervalMillis) return
        lastReorderFeedbackAt = now
        haptic.performHapticFeedback(HapticFeedbackType.SegmentFrequentTick)
    }
}

@Composable
private fun rememberAppHapticFeedback(hapticsEnabled: Boolean): AppHapticFeedback {
    val haptic = LocalHapticFeedback.current
    val reduceMotion = LocalReduceMotion.current
    return remember(haptic, reduceMotion, hapticsEnabled) {
        AppHapticFeedback(haptic, hapticsEnabled && !reduceMotion)
    }
}

class Translations {
    private var dict by mutableStateOf(JSONObject())
    private var strings by mutableStateOf<Map<String, String>>(emptyMap())
    private var currentLanguage by mutableStateOf("ja")

    companion object {
        val supported = listOf("ja","en","es","de","fr","ko","zh-CN","hi","ar","pt-BR","id")
        fun isSupported(language: String): Boolean = supported.contains(language)
        @Volatile
        private var allLocales: JSONObject? = null

        fun preload(context: Context) {
            loadLocales(context)
        }

        private fun loadLocales(context: Context): JSONObject {
            allLocales?.let { return it }
            return synchronized(this) {
                allLocales ?: try {
                    context.assets.open("locales.json").bufferedReader().use {
                        JSONObject(it.readText())
                    }
                } catch (_: Exception) {
                    JSONObject()
                }.also { allLocales = it }
            }
        }

        private fun flatten(node: JSONObject, prefix: String, result: HashMap<String, String>) {
            val keys = node.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                when (val value = node.get(key)) {
                    is String -> result[prefix + key] = value
                    is JSONObject -> flatten(value, "$prefix$key.", result)
                }
            }
        }

        fun from(context: Context, language: String): Translations =
            Translations().apply { load(context, language) }

        private val relativePatternsCache = java.util.concurrent.ConcurrentHashMap<String, List<TaskDatePattern>>()

        fun getRelativePatterns(language: String): List<TaskDatePattern> {
            val lang = if (isSupported(language)) language else "ja"
            relativePatternsCache[lang]?.let { return it }
            val locale = allLocales?.optJSONObject(lang) ?: return emptyList()
            return getRelativePatternsFromDict(locale).also { relativePatternsCache[lang] = it }
        }

        private fun getRelativePatternsFromDict(dict: JSONObject): List<TaskDatePattern> {
            val datePatterns = dict.optJSONObject("datePatterns") ?: return emptyList()
            val relative = datePatterns.optJSONArray("relative") ?: return emptyList()
            val weekdays = datePatterns.optJSONObject("weekdays") ?: JSONObject()

            return List(relative.length()) { i ->
                val p = relative.getJSONObject(i)
                val pattern = p.getString("pattern")
                val options = if (p.optString("options").contains("i")) setOf(RegexOption.IGNORE_CASE) else emptySet()

                TaskDatePattern(Regex(pattern, options)) { match ->
                    if (p.has("offset")) {
                        return@TaskDatePattern makeTaskOffsetDate(p.getInt("offset"))
                    }
                    if (p.has("offsetGroup")) {
                        val groupIndex = p.getInt("offsetGroup")
                        val offset = match.groupValues.getOrNull(groupIndex)?.toIntOrNull()
                        if (offset != null) return@TaskDatePattern makeTaskOffsetDate(offset)
                    }
                    if (p.has("weekdayGroup")) {
                        val groupIndex = p.getInt("weekdayGroup")
                        val key = match.groupValues.getOrNull(groupIndex)
                        if (key != null) {
                            return@TaskDatePattern resolveWeekdayDate(key, weekdays)
                        }
                    }
                    null
                }
            }
        }

        private fun resolveWeekdayDate(key: String, weekdays: JSONObject): Date? {
            val target = if (weekdays.has(key)) weekdays.getInt(key) else findWeekday(key, weekdays)
            val current = currentGregorianCalendar().get(Calendar.DAY_OF_WEEK) - 1
            return target?.let { makeTaskOffsetDate(nextTaskWeekdayOffset(it, current)) }
        }

        private fun findWeekday(key: String, weekdays: JSONObject): Int? {
            val lowerKey = key.lowercase(Locale.ROOT)
            val keys = weekdays.keys()
            while (keys.hasNext()) {
                val candidate = keys.next()
                if (candidate.lowercase(Locale.ROOT) == lowerKey) return weekdays.getInt(candidate)
            }
            return null
        }
    }

    private var cachedPinPrefixes: List<String>? = null

    fun load(context: Context, language: String) {
        val lang = if (isSupported(language)) language else "ja"
        val locale = loadLocales(context).optJSONObject(lang) ?: JSONObject()
        currentLanguage = lang
        dict = locale
        strings = HashMap<String, String>().also { flatten(locale, "", it) }
        cachedPinPrefixes = null
    }

    fun languageTag(): String = currentLanguage

    fun t(key: String, vars: Map<String, String> = emptyMap()): String {
        var result = strings[key] ?: return key
        vars.forEach { (k, v) -> result = result.replace("{{$k}}", v) }
        return result
    }

    fun getPinPrefixes(): List<String> {
        cachedPinPrefixes?.let { return it }
        val prefixes = dict.optJSONArray("pinPrefixes")
        val list = mutableListOf<String>()
        if (prefixes != null) {
            for (i in 0 until prefixes.length()) {
                list.add(prefixes.getString(i))
            }
        }
        return (listOf("pin", "pinned") + list).distinct().sortedByDescending { it.length }
            .also { cachedPinPrefixes = it }
    }

    fun getRelativePatterns(): List<TaskDatePattern> {
        return Translations.getRelativePatterns(currentLanguage)
    }
}

private fun log(eventName: String, params: Bundle? = null) {
    if (BuildConfig.DEBUG) {
        val parameterNames = params?.keySet()?.sorted().orEmpty()
        Log.d("analytics", "$eventName params=$parameterNames")
    }
    Firebase.analytics.logEvent(eventName, params)
}

private fun log(eventName: String, block: Bundle.() -> Unit) {
    log(eventName, Bundle().apply(block))
}

private fun logAppEvent(eventName: String, block: Bundle.() -> Unit = {}) = log("app_$eventName", block)

private fun recordNonFatalException(operation: String, error: Throwable? = null) {
    val errorCategory = error?.let(::exceptionCategory)
    log("app_exception") {
        putString("operation", operation)
        errorCategory?.let { putString("error_category", it) }
    }
    val message = errorCategory?.let { "Android $operation failed: $it" }
        ?: "Android $operation failed"
    FirebaseCrashlytics.getInstance().recordException(IllegalStateException(message))
}

private fun recordSyncListenerError(source: String, error: Exception) {
    val errorCategory = exceptionCategory(error)
    log("app_sync_listener_error") {
        putString("source", source)
        putString("error_category", errorCategory)
    }
    FirebaseCrashlytics.getInstance().recordException(
        IllegalStateException("Android sync listener $source failed: $errorCategory")
    )
}

val LocalTranslations = compositionLocalOf { Translations() }

sealed class AppRoute(val route: String) {
    data object TaskLists : AppRoute("TaskLists")
    data object Settings : AppRoute("Settings")
    data object Reminders : AppRoute("Reminders")
    data object Calendar : AppRoute("Calendar?initial={initial}") {
        const val argumentName = "initial"

        fun createRoute(initial: Boolean = false): String = "Calendar?initial=$initial"
    }
    data object TaskList : AppRoute("TaskList/{taskListId}") {
        const val argumentName = "taskListId"

        fun createRoute(taskListId: String): String = "TaskList/$taskListId"
    }
}

sealed class PendingDeepLink {
    data class ShareCode(val shareCode: String) : PendingDeepLink()
    data class TaskList(val taskListId: String) : PendingDeepLink()
    data object Reminders : PendingDeepLink()
}

private var isFirestoreConfigured = false

internal fun configureFirestore() {
    if (isFirestoreConfigured) return
    isFirestoreConfigured = true
    Firebase.firestore.firestoreSettings = FirebaseFirestoreSettings.Builder()
        .setLocalCacheSettings(
            PersistentCacheSettings.newBuilder()
                .setSizeBytes(FirebaseFirestoreSettings.CACHE_SIZE_UNLIMITED)
                .build()
        )
        .build()
}

private const val FirestoreRestartBackgroundMillis = 30_000L

private var firestoreBackgroundedAtMillis: Long? = null

private fun restartFirestoreNetworkAfterBackground() {
    val backgroundedAt = firestoreBackgroundedAtMillis ?: return
    firestoreBackgroundedAtMillis = null
    if (SystemClock.elapsedRealtime() - backgroundedAt < FirestoreRestartBackgroundMillis) return
    val db = Firebase.firestore
    db.disableNetwork().continueWithTask { db.enableNetwork() }
}

private fun warmUpStartupData(context: Context) {
    Thread {
        Translations.preload(context)
        val uid = Firebase.auth.currentUser?.uid ?: return@Thread
        val db = Firebase.firestore
        db.collection("settings").document(uid).get(Source.CACHE)
        db.collection("taskListOrder").document(uid).get(Source.CACHE)
        memberTaskListsQuery(db, uid).get(Source.CACHE)
    }.start()
}

private fun isInitialAutoNavigation(entry: NavBackStackEntry): Boolean {
    return (entry.destination.route == AppRoute.TaskList.route &&
        entry.arguments?.getString(AppRoute.TaskList.argumentName) == "__initial__") ||
        (entry.destination.route == AppRoute.Calendar.route &&
            entry.arguments?.getString(AppRoute.Calendar.argumentName) == "true")
}

private fun AnimatedContentTransitionScope<NavBackStackEntry>.slideIn(
    direction: AnimatedContentTransitionScope.SlideDirection,
    animate: Boolean
): EnterTransition = if (animate) slideIntoContainer(direction, tween(300)) else EnterTransition.None

private fun AnimatedContentTransitionScope<NavBackStackEntry>.slideOut(
    direction: AnimatedContentTransitionScope.SlideDirection,
    animate: Boolean
): ExitTransition = if (animate) slideOutOfContainer(direction, tween(300)) else ExitTransition.None

private fun normalizeStartupView(value: String?): String = value?.takeIf { it in settingsStartupViews } ?: "taskList"

class MainActivity : ComponentActivity() {
    private var pendingDeepLink by mutableStateOf<PendingDeepLink?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // 再生成（回転・プロセス復帰）で消費済みの Intent を再実行しない
        pendingDeepLink = if (savedInstanceState == null) parseDeepLink(intent) else null

        FirebaseApp.initializeApp(this)
        configureFirestore()
        warmUpStartupData(applicationContext)

        enableEdgeToEdge()
        setContent {
            RootScreen(
                pendingDeepLink = pendingDeepLink,
                onPendingDeepLinkConsumed = { pendingDeepLink = null }
            )
        }
    }

    override fun onStart() {
        super.onStart()
        restartFirestoreNetworkAfterBackground()
    }

    override fun onStop() {
        super.onStop()
        if (!isChangingConfigurations) {
            firestoreBackgroundedAtMillis = SystemClock.elapsedRealtime()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        pendingDeepLink = parseDeepLink(intent)
    }

    private fun parseDeepLink(intent: Intent?): PendingDeepLink? {
        intent?.getStringExtra("taskListId")?.takeIf(::isSafeId)?.let {
            return PendingDeepLink.TaskList(it)
        }
        if (intent?.getBooleanExtra(OPEN_REMINDERS_EXTRA, false) == true || intent?.getStringExtra("reminderId") != null) {
            return PendingDeepLink.Reminders
        }
        val data = intent?.data ?: return null
        val scheme = data.scheme?.lowercase(Locale.ROOT)
        val host = data.host?.lowercase(Locale.ROOT)
        val pathSegments = data.pathSegments

        if (scheme == "https" && host == "lightlist.app" && (data.port == -1 || data.port == 443)) {
            if (pathSegments.size == 1 && pathSegments[0].equals("sharecodes", ignoreCase = true)) {
                normalizedShareCode(data.getQueryParameter("code"))?.let { shareCode ->
                    return PendingDeepLink.ShareCode(shareCode)
                }
            }
        }

        return null
    }
}

private enum class AuthScreen {
    SignIn,
    SignUp,
    Reset
}

@Immutable
private data class TaskSummary(
    val id: String,
    val text: String,
    val completed: Boolean,
    val date: String,
    val order: Double,
    val pinned: Boolean
)

private val taskOrderComparator = compareBy<TaskSummary> { it.order }.thenBy { it.id }

private fun insertTask(tasks: List<TaskSummary>, task: TaskSummary, position: String): List<TaskSummary> =
    if (position == "bottom") {
        tasks + task.copy(order = (tasks.lastOrNull()?.order ?: 0.0) + 1.0)
    } else {
        listOf(task.copy(order = (tasks.firstOrNull()?.order ?: 1.0) - 1.0)) + tasks
    }

private data class FirestoreTaskRecord(
    val id: String? = null,
    val text: String? = null,
    val completed: Boolean? = null,
    val date: String? = null,
    val order: Double? = null,
    val pinned: Boolean? = null
)

private val safeIdPattern = Regex("^[A-Za-z0-9_-]{1,128}$")
private val reservedIdKeys = setOf("__proto__", "constructor", "prototype")

private fun isSafeId(id: String): Boolean = safeIdPattern.matches(id) && id !in reservedIdKeys

private data class FirestoreTaskListRecord(
    val name: String? = null,
    val tasks: Map<String, FirestoreTaskRecord> = emptyMap(),
    val history: List<String> = emptyList(),
    val background: String? = null,
    val shareCode: String? = null
)

private data class FirestoreSettingsRecord(
    val theme: String? = null,
    val language: String? = null,
    val taskInsertPosition: String? = null,
    val autoSort: Boolean? = null,
    val notifySharedListUpdates: Boolean? = null,
    val notifyReminders: Boolean? = null,
    val hapticsEnabled: Boolean? = null,
    val startupView: String? = null
)

private fun FirestoreTaskRecord.toTaskSummary(taskId: String): TaskSummary? {
    if (!isSafeId(taskId)) return null
    val resolvedText = text ?: return null
    val resolvedCompleted = completed ?: return null
    val resolvedDate = date ?: return null
    val resolvedOrder = order?.takeIf { it.isFinite() } ?: return null
    val resolvedPinned = pinned ?: false
    val normalizedDate = resolvedDate.takeIf { it.isEmpty() || parseTaskInputDate(it) != null }.orEmpty()
    if (id != taskId || !hasTaskContent(resolvedText, normalizedDate, resolvedPinned)) return null
    return TaskSummary(
        id = taskId,
        text = resolvedText,
        completed = resolvedCompleted,
        date = normalizedDate,
        order = resolvedOrder,
        pinned = resolvedPinned
    )
}

private fun FirestoreTaskListRecord.taskSummaries(): List<TaskSummary> {
    return tasks.mapNotNull { (taskId, task) -> task.toTaskSummary(taskId) }
        .sortedWith(taskOrderComparator)
}

private fun taskListRecordFromMap(data: Map<*, *>): FirestoreTaskListRecord = FirestoreTaskListRecord(
    name = data["name"] as? String,
    tasks = (data["tasks"] as? Map<*, *>)
        ?.entries
        ?.mapNotNull { (key, value) ->
            val taskId = key as? String ?: return@mapNotNull null
            val task = value as? Map<*, *> ?: return@mapNotNull null
            taskId to FirestoreTaskRecord(
                id = task["id"] as? String,
                text = task["text"] as? String,
                completed = task["completed"] as? Boolean,
                date = task["date"] as? String,
                order = (task["order"] as? Number)?.toDouble(),
                pinned = task["pinned"] as? Boolean
            )
        }
        ?.toMap()
        .orEmpty(),
    history = (data["history"] as? List<*>)?.mapNotNull { it as? String }.orEmpty(),
    background = data["background"] as? String,
    shareCode = data["shareCode"] as? String
)

private fun decodeTaskListRecord(document: DocumentSnapshot): FirestoreTaskListRecord =
    taskListRecordFromMap(document.data.orEmpty())

private fun settingsRecordFromMap(data: Map<*, *>): FirestoreSettingsRecord = FirestoreSettingsRecord(
    theme = data["theme"] as? String,
    language = data["language"] as? String,
    taskInsertPosition = data["taskInsertPosition"] as? String,
    autoSort = data["autoSort"] as? Boolean,
    // 不正な型は false として扱う
    notifySharedListUpdates = data["notifySharedListUpdates"] as? Boolean ?: false,
    notifyReminders = data["notifyReminders"] as? Boolean ?: false,
    hapticsEnabled = data["hapticsEnabled"] as? Boolean ?: false,
    startupView = data["startupView"] as? String
)

private fun isValidSettingsDocument(data: Map<*, *>): Boolean {
    for (key in listOf("theme", "language", "taskInsertPosition")) {
        val value = data[key]
        if (value != null && value !is String) return false
    }
    val autoSort = data["autoSort"]
    if (autoSort != null && autoSort !is Boolean) return false
    return true
}

private fun isValidTaskListDocument(id: String, data: Map<String, Any>?): Boolean {
    if (data == null || !isSafeId(id) || data["id"] != id) return false
    if (data["name"] !is String) return false
    if ((data["memberCount"] as? Number)?.toLong()?.let { it >= 1 } != true) return false
    if (data["tasks"] !is Map<*, *>) return false
    // history の文字列以外の要素は読み取り時に除外し、リスト全体は捨てない
    if (data["history"] !is List<*>) return false
    val memberKeys = data["memberKeys"] as? List<*> ?: return false
    if (memberKeys.any { it !is String }) return false
    if (data["createdAt"] !is Number || data["updatedAt"] !is Number) return false
    val background = data["background"]
    if (background != null && background !is String) return false
    val shareCode = data["shareCode"]
    if (shareCode != null && shareCode !is String) return false
    return true
}

private class TaskListMutationQueue(
    private val scope: CoroutineScope
) {
    private var pendingCount = 0
    private val idleHandlers = mutableListOf<() -> Unit>()

    fun enqueue(
        reportsFailure: Boolean = true,
        onIdle: () -> Unit = {},
        onError: (Exception) -> Unit = {},
        block: () -> com.google.android.gms.tasks.Task<Void>
    ) {
        pendingCount += 1
        idleHandlers.add(onIdle)
        try {
            val write = block()
            scope.launch {
                try {
                    write.await()
                } catch (error: Exception) {
                    if (reportsFailure) SyncFailureState.report()
                    onError(error)
                } finally {
                    finish()
                }
            }
        } catch (error: Exception) {
            if (reportsFailure) SyncFailureState.report()
            onError(error)
            finish()
        }
    }

    private fun finish() {
        pendingCount -= 1
        if (pendingCount == 0) {
            val handlers = idleHandlers.toList()
            idleHandlers.clear()
            handlers.forEach { it() }
        }
    }
}

private object TaskListMutationQueues {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val queues = mutableMapOf<String, TaskListMutationQueue>()

    @Synchronized
    fun queueFor(key: String): TaskListMutationQueue {
        return queues.getOrPut(key) { TaskListMutationQueue(scope) }
    }

    fun enqueueFor(
        taskListIds: List<String>,
        onIdle: () -> Unit = {},
        onError: (Exception) -> Unit = {},
        block: () -> com.google.android.gms.tasks.Task<Void>
    ) {
        try {
            val write = block()
            val ids = taskListIds.distinct().sorted()
            if (ids.isEmpty()) {
                scope.launch {
                    try {
                        write.await()
                    } catch (error: Exception) {
                        SyncFailureState.report()
                        onError(error)
                    } finally {
                        onIdle()
                    }
                }
                return
            }
            var remainingQueues = ids.size
            val handleIdle = {
                remainingQueues -= 1
                if (remainingQueues == 0) {
                    onIdle()
                }
            }
            ids.forEachIndexed { index, id ->
                queueFor(id).enqueue(
                    reportsFailure = index == 0,
                    onIdle = handleIdle,
                    onError = if (index == 0) onError else ({})
                ) { write }
            }
        } catch (error: Exception) {
            SyncFailureState.report()
            onError(error)
            onIdle()
        }
    }
}

private object SyncFailureState {
    var hasFailure by mutableStateOf(false)
        private set
    var failureRevision by mutableIntStateOf(0)
        private set

    fun report() {
        hasFailure = true
        failureRevision += 1
    }

    fun dismiss() {
        hasFailure = false
    }
}


private data class TaskListSummary(
    val id: String,
    val name: String,
    val remainingTaskCount: Int,
    val background: String?
)

@Immutable
private data class TaskListDetail(
    val id: String,
    val name: String,
    val tasks: List<TaskSummary>,
    val history: List<String>,
    val background: String? = null,
    val shareCode: String? = null
)

private fun TaskListDetail.toSummary() = TaskListSummary(
    id = id,
    name = name,
    remainingTaskCount = tasks.count { !it.completed && hasTaskContent(it.text, it.date, it.pinned) },
    background = background
)

private data class SharedTaskListPreviewUiState(
    val taskListId: String? = null,
    val taskList: TaskListDetail? = null,
    val isLoading: Boolean = false,
    val isAdded: Boolean = false,
    val errorKey: String? = null
)

private data class CalendarTask(
    val id: String,
    val taskListId: String,
    val taskListName: String,
    val taskListBackground: String?,
    val taskId: String,
    val text: String,
    val completed: Boolean,
    val dateKey: String,
    val pinned: Boolean,
    val order: Double,
    val taskListIndex: Int,
    val taskIndex: Int
)

private const val TASK_LIST_NOT_FOUND_ERROR = "TASK_LIST_NOT_FOUND"
private const val SHARE_CODE_GENERATION_FAILED_ERROR = "SHARE_CODE_GENERATION_FAILED"
private const val TABLET_MIN_WIDTH_DP = 840
private object AppIconMetrics {
    val standardActionIconSize = 24.dp
    val headerActionIconSize = 22.dp
    val compactActionIconSize = 20.dp
    val inlineActionIconSize = 18.dp
}
private object TaskListDetailMetrics {
    val topBarHeight = 56.dp
    val indicatorContentInset = 42.dp
    val indicatorTouchSize = 24.dp
    val indicatorDotSize = 8.dp
    val contentMaxWidth = 672.dp
    val sectionSpacing = 16.dp
    val toolbarTopSpacing = 12.dp
    val toolbarBottomSpacing = 8.dp
    val inputCornerRadius = 14.dp
    val inputHorizontalPadding = 14.dp
    val inputVerticalPadding = 10.dp
    val inputMinHeight = 44.dp
    val inputActionSize = 44.dp
    val rowBleed = 12.dp
    val rowVerticalPadding = 2.dp
    val controlSize = 48.dp
    val handleOverlap = 20.dp
    val handleHitOverlap = 10.dp
    val completionOverlap = 8.dp
    val completionDotSize = 20.dp
    val dateRowHeight = 20.dp
    val dateOffset = 8.dp
    val textLineHeight = 28.sp
    val inputLineHeight = 24.sp
}

private object AppGray {
    val g300 = Color(0xFFD1D5DB)
    val g400 = Color(0xFF9CA3AF)
    val g500 = Color(0xFF6B7280)
    val g700 = Color(0xFF374151)
}

private object AppRed {
    val destructive = Color(0xFFDC2626)
}

private val LocalReduceMotion = compositionLocalOf { false }

private val LocalOnColoredBackground = compositionLocalOf { false }

private val LocalAppColorScheme = staticCompositionLocalOf { LightColorScheme }

private val LocalColoredSystemBars = staticCompositionLocalOf { mutableStateOf(false) }

@Composable
private fun AppThemeScope(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LocalAppColorScheme.current,
        typography = LightlistTypography,
    ) {
        CompositionLocalProvider(
            LocalOnColoredBackground provides false,
            LocalContentColor provides MaterialTheme.colorScheme.onSurface,
            content = content
        )
    }
}

@Composable
private fun TaskListColorScope(background: String?, content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (background != null) LightColorScheme else LocalAppColorScheme.current,
        typography = LightlistTypography,
    ) {
        CompositionLocalProvider(
            LocalOnColoredBackground provides (background != null),
            LocalContentColor provides MaterialTheme.colorScheme.onBackground,
            content = content
        )
    }
}

@Composable
private fun ColoredSystemBarsEffect(colored: Boolean) {
    val coloredSystemBars = LocalColoredSystemBars.current
    DisposableEffect(colored) {
        coloredSystemBars.value = colored
        onDispose { coloredSystemBars.value = false }
    }
}

@Composable
@ReadOnlyComposable
private fun isAppDarkTheme(): Boolean = MaterialTheme.colorScheme.background.luminance() < 0.5f

@Composable
@ReadOnlyComposable
private fun mutedTextColor(): Color =
    MaterialTheme.colorScheme.onSurface.copy(
        alpha = when {
            isAppDarkTheme() -> 0.68f
            LocalOnColoredBackground.current -> 0.84f
            else -> 0.64f
        }
    )

@Composable
@ReadOnlyComposable
private fun mutedIconColor(): Color =
    MaterialTheme.colorScheme.onSurface.copy(
        alpha = when {
            isAppDarkTheme() -> 0.55f
            LocalOnColoredBackground.current -> 0.66f
            else -> 0.5f
        }
    )

@Composable
@ReadOnlyComposable
private fun rowActiveColor(): Color =
    MaterialTheme.colorScheme.onSurface.copy(alpha = if (isAppDarkTheme()) 0.1f else 0.07f)

@Composable
@ReadOnlyComposable
private fun subtleOutlineColor(): Color = AppGray.g500

@Composable
@ReadOnlyComposable
private fun fieldBorderColor(): Color =
    if (isAppDarkTheme()) AppGray.g400 else AppGray.g500

private val AppButtonTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 14.sp,
    fontWeight = FontWeight.SemiBold,
    lineHeight = 20.sp
)

private val AppFieldTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 16.sp,
    lineHeight = 24.sp
)

private val AppFieldLabelTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 14.sp,
    fontWeight = FontWeight.Medium,
    lineHeight = 20.sp
)

private val AppDialogTitleTextStyle = TextStyle(
    fontFamily = GenInterfaceJPDisplayFontFamily,
    fontSize = 18.sp,
    fontWeight = FontWeight.Bold,
    lineHeight = 28.sp,
    letterSpacing = 0.18.sp
)

private val AppTodayDateTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 13.sp,
    fontWeight = FontWeight.Medium,
    lineHeight = 18.sp,
    fontFeatureSettings = "tnum"
)

private val AppHeaderTitleTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 16.sp,
    fontWeight = FontWeight.SemiBold,
    lineHeight = 24.sp
)

private val AppPageTitleTextStyle = TextStyle(
    fontFamily = GenInterfaceJPDisplayFontFamily,
    fontSize = 24.sp,
    fontWeight = FontWeight.Bold,
    lineHeight = 32.sp,
    letterSpacing = 0.24.sp
)

private val AppBodySmallTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 14.sp,
    lineHeight = 20.sp
)

private val AppRowTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 14.sp,
    fontWeight = FontWeight.Medium,
    lineHeight = 20.sp
)

private val AppCaptionRegularTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 12.sp,
    lineHeight = 16.sp
)

private val AppCaptionTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 12.sp,
    fontWeight = FontWeight.SemiBold,
    lineHeight = 16.sp
)

private fun Modifier.bleed(start: Dp = 0.dp, end: Dp = 0.dp): Modifier = layout { measurable, constraints ->
    val startPx = start.roundToPx()
    val endPx = end.roundToPx()
    val extra = startPx + endPx
    val placeable = measurable.measure(
        constraints.copy(
            minWidth = if (constraints.minWidth > 0) constraints.minWidth + extra else 0,
            maxWidth = if (constraints.hasBoundedWidth) constraints.maxWidth + extra else constraints.maxWidth
        )
    )
    layout((placeable.width - extra).coerceAtLeast(0), placeable.height) {
        placeable.placeRelative(-startPx, 0)
    }
}

@Composable
private fun rememberPressScale(
    interactionSource: MutableInteractionSource,
    pressedScale: Float = 0.97f
): Float {
    val pressed by interactionSource.collectIsPressedAsState()
    val reduceMotion = LocalReduceMotion.current
    val scale by animateFloatAsState(
        targetValue = if (pressed && !reduceMotion) pressedScale else 1f,
        animationSpec = when {
            reduceMotion -> snap()
            pressed -> tween(durationMillis = 80, easing = LinearOutSlowInEasing)
            else -> AppMotion.releaseSpring()
        },
        label = "pressScale"
    )
    return scale
}

@Composable
private fun Modifier.completionRipple(completed: Boolean): Modifier {
    val reduceMotion = LocalReduceMotion.current
    val ringColor = MaterialTheme.colorScheme.onSurface
    val progress = remember { Animatable(1f) }
    var previous by remember { mutableStateOf(completed) }
    LaunchedEffect(completed) {
        if (completed && !previous && !reduceMotion) {
            progress.snapTo(0f)
            progress.animateTo(1f, tween(durationMillis = 360, easing = LinearOutSlowInEasing))
        }
        previous = completed
    }
    return drawBehind {
        val value = progress.value
        if (value < 1f) {
            drawCircle(
                color = ringColor.copy(alpha = 0.25f * (1f - value)),
                radius = size.minDimension / 2f + 10.dp.toPx() * value
            )
        }
    }
}

private object AppMotion {
    fun <T> releaseSpring() = spring<T>(dampingRatio = 0.55f, stiffness = Spring.StiffnessMediumLow)
}

@Composable
private fun windowWidthDp(): Dp {
    val windowInfo = LocalWindowInfo.current
    return with(LocalDensity.current) { windowInfo.containerSize.width.toDp() }
}

private fun shareCodeUrl(code: String): String = "https://lightlist.app/sharecodes/?code=$code"

private fun shareQRCodeBitmap(code: String): Bitmap? = runCatching {
    val size = 256
    val matrix = MultiFormatWriter().encode(
        shareCodeUrl(code),
        BarcodeFormat.QR_CODE,
        size,
        size,
        mapOf(EncodeHintType.MARGIN to 4)
    )
    val pixels = IntArray(size * size) { index ->
        val x = index % size
        val y = index / size
        if (matrix[x, y]) android.graphics.Color.BLACK else android.graphics.Color.WHITE
    }
    Bitmap.createBitmap(pixels, size, size, Bitmap.Config.ARGB_8888)
}.getOrNull()

private enum class AppButtonStyle { Primary, Secondary, Tonal, Ghost, Danger, Destructive }

@Composable
private fun AppButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    style: AppButtonStyle = AppButtonStyle.Primary,
    enabled: Boolean = true,
    icon: ImageVector? = null,
    iconSize: Dp = 18.dp,
    horizontalPadding: Dp? = null
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(12.dp)
    val sizedModifier = modifier.heightIn(min = 44.dp)
    val contentPadding = PaddingValues(
        horizontal = horizontalPadding
            ?: if (style == AppButtonStyle.Ghost || style == AppButtonStyle.Danger) 12.dp else 16.dp
    )
    val content: @Composable RowScope.() -> Unit = {
        if (icon != null) {
            Icon(icon, contentDescription = null, modifier = Modifier.size(iconSize))
            Spacer(Modifier.width(8.dp))
        }
        Text(text, style = AppButtonTextStyle, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
    when (style) {
        AppButtonStyle.Primary -> Button(
            onClick = onClick,
            modifier = sizedModifier,
            enabled = enabled,
            shape = shape,
            contentPadding = contentPadding,
            content = content
        )
        AppButtonStyle.Destructive -> Button(
            onClick = onClick,
            modifier = sizedModifier,
            enabled = enabled,
            shape = shape,
            colors = ButtonDefaults.buttonColors(containerColor = AppRed.destructive, contentColor = Color.White),
            contentPadding = contentPadding,
            content = content
        )
        AppButtonStyle.Secondary -> OutlinedButton(
            onClick = onClick,
            modifier = sizedModifier,
            enabled = enabled,
            shape = shape,
            colors = ButtonDefaults.outlinedButtonColors(
                containerColor = colors.surfaceContainer,
                contentColor = colors.onSurface
            ),
            border = BorderStroke(1.dp, fieldBorderColor()),
            contentPadding = contentPadding,
            content = content
        )
        AppButtonStyle.Tonal -> FilledTonalButton(
            onClick = onClick,
            modifier = sizedModifier,
            enabled = enabled,
            shape = shape,
            colors = ButtonDefaults.filledTonalButtonColors(
                containerColor = rowActiveColor(),
                contentColor = colors.onSurface
            ),
            contentPadding = contentPadding,
            content = content
        )
        AppButtonStyle.Ghost, AppButtonStyle.Danger -> TextButton(
            onClick = onClick,
            modifier = sizedModifier,
            enabled = enabled,
            shape = shape,
            colors = ButtonDefaults.textButtonColors(
                contentColor = if (style == AppButtonStyle.Danger) colors.error else colors.onSurfaceVariant
            ),
            contentPadding = contentPadding,
            content = content
        )
    }
}

@Composable
private fun AppIconButton(
    icon: ImageVector,
    contentDescription: String?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    iconSize: Dp = AppIconMetrics.standardActionIconSize,
    tint: Color = LocalContentColor.current,
    enabled: Boolean = true,
    size: Dp = 48.dp
) {
    IconButton(
        onClick = onClick,
        modifier = modifier.size(size),
        enabled = enabled,
        colors = IconButtonDefaults.iconButtonColors(contentColor = tint)
    ) {
        Icon(icon, contentDescription = contentDescription, modifier = Modifier.size(iconSize))
    }
}

@Composable
private fun AppFieldLabel(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        style = AppFieldLabelTextStyle,
        color = if (isAppDarkTheme()) AppGray.g300 else AppGray.g700,
        modifier = modifier
    )
}

@Composable
private fun AppTextField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String? = null,
    enabled: Boolean = true,
    readOnly: Boolean = false,
    monospace: Boolean = false,
    password: Boolean = false,
    singleLine: Boolean = true,
    contentDescription: String? = null,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default
) {
    val colors = MaterialTheme.colorScheme
    val textStyle = AppFieldTextStyle.copy(
        color = colors.onSurface,
        fontFamily = if (monospace) FontFamily.Monospace else GenInterfaceJPBodyFontFamily
    )
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier
            .fillMaxWidth()
            .then(
                if (contentDescription != null) {
                    Modifier.semantics { this.contentDescription = contentDescription }
                } else {
                    Modifier
                }
            ),
        enabled = enabled,
        readOnly = readOnly,
        textStyle = textStyle,
        placeholder = placeholder?.let {
            { Text(it, style = textStyle.copy(color = mutedTextColor()), maxLines = 1, overflow = TextOverflow.Ellipsis) }
        },
        singleLine = singleLine,
        keyboardOptions = if (password) keyboardOptions.copy(keyboardType = KeyboardType.Password) else keyboardOptions,
        keyboardActions = keyboardActions,
        visualTransformation = if (password) PasswordVisualTransformation() else VisualTransformation.None,
        shape = RoundedCornerShape(12.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedContainerColor = colors.background,
            unfocusedContainerColor = colors.background,
            disabledContainerColor = colors.background,
            focusedBorderColor = colors.onSurfaceVariant,
            unfocusedBorderColor = fieldBorderColor(),
            cursorColor = colors.onSurface
        )
    )
}

@Composable
private fun AppDialogFooter(
    start: (@Composable () -> Unit)? = null,
    content: @Composable () -> Unit
) {
    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        if (start != null) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .bleed(start = 12.dp)
            ) {
                start()
            }
        }
        content()
    }
}

@Composable
private fun AppDialog(
    onDismissRequest: () -> Unit,
    title: String,
    description: String? = null,
    footerStart: (@Composable () -> Unit)? = null,
    footer: @Composable () -> Unit,
    content: (@Composable ColumnScope.() -> Unit)? = null
) {
    AppThemeScope {
        AlertDialog(
            onDismissRequest = onDismissRequest,
            modifier = Modifier
                .padding(horizontal = 16.dp)
                .widthIn(max = 416.dp),
            properties = DialogProperties(usePlatformDefaultWidth = false),
            confirmButton = {
                CompositionLocalProvider(LocalOnColoredBackground provides false) {
                    AppDialogFooter(start = footerStart, content = footer)
                }
            },
            title = {
                Text(
                    title,
                    style = AppDialogTitleTextStyle,
                    modifier = Modifier.semantics { heading() }
                )
            },
            text = if (description != null || content != null) {
                {
                    CompositionLocalProvider(LocalOnColoredBackground provides false) {
                        Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                            if (description != null) {
                                Text(
                                    description,
                                    style = AppBodySmallTextStyle,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            content?.invoke(this)
                        }
                    }
                }
            } else {
                null
            },
            shape = RoundedCornerShape(16.dp),
            containerColor = MaterialTheme.colorScheme.surfaceContainer,
            titleContentColor = MaterialTheme.colorScheme.onSurface,
            textContentColor = MaterialTheme.colorScheme.onSurface,
            tonalElevation = 0.dp
        )
    }
}

@Composable
private fun AppConfirmDialog(
    title: String,
    message: String?,
    confirmLabel: String,
    cancelLabel: String,
    destructive: Boolean,
    enabled: Boolean = true,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit
) {
    AppDialog(
        onDismissRequest = onDismiss,
        title = title,
        description = message,
        footer = {
            AppButton(cancelLabel, onDismiss, style = AppButtonStyle.Secondary)
            AppButton(
                confirmLabel,
                onConfirm,
                style = if (destructive) AppButtonStyle.Destructive else AppButtonStyle.Primary,
                enabled = enabled
            )
        }
    )
}

@Composable
private fun <T> AppOptionDialog(
    title: String,
    options: List<Pair<T, String>>,
    selected: T,
    dotColor: ((T) -> String?)? = null,
    hasDot: ((T) -> Boolean)? = null,
    onSelect: (T) -> Unit,
    onDismiss: () -> Unit
) {
    val t = LocalTranslations.current
    AppDialog(
        onDismissRequest = onDismiss,
        title = title,
        footer = {
            AppButton(t.t("common.cancel"), onDismiss, style = AppButtonStyle.Secondary)
        }
    ) {
        Column(modifier = Modifier.padding(top = 8.dp)) {
            options.forEachIndexed { index, (option, label) ->
                if (index > 0) SettingsDivider()
                val isSelected = selected == option
                val showOptionDot = dotColor != null && (hasDot?.invoke(option) ?: true)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 52.dp)
                        .clickable(role = Role.Button) {
                            onSelect(option)
                            onDismiss()
                        }
                        .padding(vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (showOptionDot) {
                        AppListDot(dotColor.invoke(option))
                    }
                    Text(
                        label,
                        style = AppFieldTextStyle.copy(
                            fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal
                        ),
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.weight(1f)
                    )
                    if (isSelected) {
                        Icon(
                            Icons.Default.Check,
                            contentDescription = t.t("common.selected"),
                            tint = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.size(AppIconMetrics.compactActionIconSize)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun <T> AppSelectField(
    label: String,
    value: T,
    options: List<Pair<T, String>>,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
    fallbackLabel: String = "",
    dotColor: ((T) -> String?)? = null,
    hasDot: ((T) -> Boolean)? = null
) {
    var showDialog by remember { mutableStateOf(false) }
    val valueLabel = options.firstOrNull { it.first == value }?.second ?: fallbackLabel
    val showSelectedDot = dotColor != null && (hasDot?.invoke(value) ?: true)
    Row(
        modifier = modifier
            .heightIn(min = 56.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(MaterialTheme.colorScheme.background)
            .border(1.dp, fieldBorderColor(), RoundedCornerShape(12.dp))
            .clickable(role = Role.DropdownList) { showDialog = true }
            .clearAndSetSemantics {
                contentDescription = "$label, $valueLabel"
                role = Role.DropdownList
            }
            .padding(horizontal = 16.dp, vertical = 14.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (showSelectedDot) {
            AppListDot(dotColor.invoke(value))
        }
        Text(
            valueLabel,
            style = AppFieldTextStyle,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f)
        )
        Icon(
            Icons.Default.KeyboardArrowDown,
            contentDescription = null,
            tint = mutedTextColor(),
            modifier = Modifier.size(AppIconMetrics.compactActionIconSize)
        )
    }
    if (showDialog) {
        AppOptionDialog(
            title = label,
            options = options,
            selected = value,
            dotColor = dotColor,
            hasDot = hasDot,
            onSelect = onSelect,
            onDismiss = { showDialog = false }
        )
    }
}

@Composable
private fun AppDialogField(label: String, content: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        AppFieldLabel(label)
        content()
    }
}

@Composable
private fun AppColorPicker(
    selected: String?,
    enabled: Boolean = true,
    onSelect: (String?) -> Unit
) {
    val t = LocalTranslations.current
    val selectedRing = MaterialTheme.colorScheme.primary
    val ringGap = MaterialTheme.colorScheme.surfaceContainer
    val emptyFill = MaterialTheme.colorScheme.surfaceDim
    val emptyOutline = subtleOutlineColor()
    val swatchOutline = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        AppFieldLabel(t.t("taskList.selectColor"))
        BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
            val optionCount = TaskListBackgroundOptions.size
            val swatchSize = minOf(44.dp, (maxWidth - 4.dp * (optionCount - 1)) / optionCount)
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                TaskListBackgroundOptions.forEach { color ->
                    val isSelected = selected == color
                    Box(
                        modifier = Modifier
                            .size(swatchSize)
                            .clip(CircleShape)
                            .clickable(enabled = enabled, role = Role.Button) { onSelect(color) }
                            .semantics {
                                contentDescription = "${t.t("taskList.selectColor")}, ${colorLabel(t, color)}"
                                this.selected = isSelected
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Box(
                            modifier = Modifier
                                .size(swatchSize * (32f / 44f))
                                .drawBehind {
                                    if (isSelected) {
                                        drawCircle(selectedRing, radius = size.minDimension / 2 + 4.dp.toPx())
                                        drawCircle(ringGap, radius = size.minDimension / 2 + 2.dp.toPx())
                                    }
                                }
                                .background(color?.let(::parseHexColor) ?: emptyFill, CircleShape)
                                .border(1.dp, if (color == null) emptyOutline else swatchOutline, CircleShape)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun AppListDot(background: String?, modifier: Modifier = Modifier, size: Dp = 10.dp) {
    Box(
        modifier = modifier
            .size(size)
            .then(
                if (background != null) {
                    Modifier.background(parseHexColor(background), CircleShape)
                } else {
                    Modifier.border(1.5.dp, subtleOutlineColor(), CircleShape)
                }
            )
    )
}

@Composable
private fun AppSwitch(
    checked: Boolean,
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    Switch(checked = checked, onCheckedChange = null, modifier = modifier, enabled = enabled)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AppSheet(
    onDismissRequest: () -> Unit,
    paneTitle: String,
    content: @Composable ColumnScope.() -> Unit
) {
    AppThemeScope {
        val containerColor = MaterialTheme.colorScheme.surfaceContainer
        val windowInfo = LocalWindowInfo.current
        val density = LocalDensity.current
        val statusBarTop = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()
        val maxSheetHeight = with(density) {
            minOf(704.dp, windowInfo.containerSize.height.toDp() * 0.88f, windowInfo.containerSize.height.toDp() - statusBarTop - 8.dp)
        }
        if (windowWidthDp() >= 640.dp) {
            Dialog(
                onDismissRequest = onDismissRequest,
                properties = DialogProperties(usePlatformDefaultWidth = false)
            ) {
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = containerColor,
                    contentColor = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier
                        .padding(16.dp)
                        .widthIn(max = 448.dp)
                        .fillMaxWidth()
                        .semantics { this.paneTitle = paneTitle }
                ) {
                    Column(
                        modifier = Modifier
                            .heightIn(max = maxSheetHeight)
                            .imePadding()
                            .padding(start = 24.dp, end = 24.dp, top = 16.dp, bottom = 24.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        content = content
                    )
                }
            }
        } else {
            ModalBottomSheet(
                onDismissRequest = onDismissRequest,
                sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
                sheetMaxWidth = Dp.Unspecified,
                shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
                containerColor = containerColor,
                contentColor = MaterialTheme.colorScheme.onSurface,
                contentWindowInsets = { WindowInsets(0) },
                modifier = Modifier.semantics { this.paneTitle = paneTitle }
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = maxSheetHeight)
                        .navigationBarsPadding()
                        .imePadding()
                        .padding(start = 16.dp, end = 16.dp, bottom = 24.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    content = content
                )
            }
        }
    }
}

@Composable
private fun AppSheetHeader(title: String, onClose: () -> Unit, closeEnabled: Boolean = true) {
    val t = LocalTranslations.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            title,
            style = AppHeaderTitleTextStyle,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier
                .weight(1f)
                .semantics { heading() }
        )
        AppButton(
            t.t("common.close"),
            onClose,
            style = AppButtonStyle.Ghost,
            enabled = closeEnabled,
            modifier = Modifier
                .bleed(end = 12.dp)
                .heightIn(min = 48.dp)
        )
    }
}

@Composable
private fun AppPinToggleButton(pinned: Boolean, onToggle: () -> Unit, enabled: Boolean = true) {
    val t = LocalTranslations.current
    AppButton(
        text = t.t(if (pinned) "pages.tasklist.unpinTask" else "pages.tasklist.pinTask"),
        onClick = onToggle,
        style = if (pinned) AppButtonStyle.Primary else AppButtonStyle.Tonal,
        enabled = enabled,
        icon = Icons.Default.PushPin,
        modifier = Modifier
            .semantics { selected = pinned }
            .heightIn(min = 48.dp)
    )
}

@Composable
private fun AppSheetCalendarSurface(content: @Composable () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(MaterialTheme.colorScheme.surfaceDim)
            .padding(start = 8.dp, end = 8.dp, top = 8.dp, bottom = 12.dp)
    ) {
        content()
    }
}

private data class CalendarMonth(val year: Int, val month: Int) {
    val key: String get() = String.format(Locale.US, "%04d-%02d", year, month)

    fun plus(months: Int): CalendarMonth {
        val index = year * 12 + (month - 1) + months
        return CalendarMonth(Math.floorDiv(index, 12), Math.floorMod(index, 12) + 1)
    }

    companion object {
        fun current(): CalendarMonth {
            val calendar = currentGregorianCalendar()
            return CalendarMonth(calendar.get(Calendar.YEAR), calendar.get(Calendar.MONTH) + 1)
        }

        fun fromDateKey(dateKey: String?): CalendarMonth? {
            val date = dateKey?.takeIf { it.isNotBlank() }?.let(::parseTaskInputDate) ?: return null
            val calendar = currentGregorianCalendar().apply { time = date }
            return CalendarMonth(calendar.get(Calendar.YEAR), calendar.get(Calendar.MONTH) + 1)
        }
    }
}

private fun calendarWeekStart(languageTag: String): Int = when (languageTag) {
    "es", "de", "fr", "zh-CN", "id" -> Calendar.MONDAY
    "ar" -> Calendar.SATURDAY
    else -> Calendar.SUNDAY
}

private fun calendarMonthDateKeys(month: CalendarMonth, weekStart: Int): List<String> {
    val first = taskInputDateFrom(month.year, month.month, 1) ?: return emptyList()
    val calendar = currentGregorianCalendar().apply { time = first }
    val leadingDays = (calendar.get(Calendar.DAY_OF_WEEK) - weekStart + 7) % 7
    val daysInMonth = calendar.getActualMaximum(Calendar.DAY_OF_MONTH)
    val totalDays = (leadingDays + daysInMonth + 6) / 7 * 7
    calendar.add(Calendar.DAY_OF_MONTH, -leadingDays)
    return List(totalDays) {
        formatTaskInputDate(calendar.time).also { calendar.add(Calendar.DAY_OF_MONTH, 1) }
    }
}

@Composable
private fun AppMonthCalendar(
    month: CalendarMonth,
    onMonthChange: (CalendarMonth) -> Unit,
    selectedDateKey: String?,
    onSelectDate: (String?) -> Unit,
    modifier: Modifier = Modifier,
    dotColorsByDate: Map<String, List<String?>> = emptyMap()
) {
    val t = LocalTranslations.current
    val languageTag = t.languageTag()
    val weekStart = calendarWeekStart(languageTag)
    val monthTitle = remember(month, languageTag) {
        val locale = localeForLanguage(languageTag)
        val pattern = DateFormat.getBestDateTimePattern(locale, "yMMMM")
        taskInputDateFrom(month.year, month.month, 1)
            ?.let { SimpleDateFormat(pattern, locale).format(it) }
            .orEmpty()
    }
    val weekdayLabels = remember(languageTag, weekStart) {
        val names = android.icu.text.DateFormatSymbols.getInstance(localeForLanguage(languageTag))
            .getWeekdays(
                android.icu.text.DateFormatSymbols.STANDALONE,
                android.icu.text.DateFormatSymbols.SHORT
            )
        List(7) { index -> names[(weekStart - 1 + index) % 7 + 1] }
    }
    val dateKeys = remember(month, weekStart) { calendarMonthDateKeys(month, weekStart) }
    val todayKey = rememberTodayDateKey()
    val monthPrefix = month.key

    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            AppIconButton(
                icon = Icons.AutoMirrored.Filled.KeyboardArrowLeft,
                contentDescription = t.t("app.calendarPreviousMonth"),
                onClick = { onMonthChange(month.plus(-1)) },
                iconSize = 20.dp,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                size = 48.dp,
                modifier = Modifier.clip(CircleShape)
            )
            Text(
                monthTitle,
                style = AppHeaderTitleTextStyle,
                color = MaterialTheme.colorScheme.onSurface,
                textAlign = TextAlign.Center,
                maxLines = 1,
                modifier = Modifier
                    .weight(1f)
                    .semantics { heading() }
            )
            AppIconButton(
                icon = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                contentDescription = t.t("app.calendarNextMonth"),
                onClick = { onMonthChange(month.plus(1)) },
                iconSize = 20.dp,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                size = 48.dp,
                modifier = Modifier.clip(CircleShape)
            )
        }
        Spacer(Modifier.height(4.dp))
        Row(modifier = Modifier.fillMaxWidth()) {
            weekdayLabels.forEach { label ->
                Text(
                    label,
                    style = TextStyle(
                        fontFamily = GenInterfaceJPBodyFontFamily,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        lineHeight = 16.sp
                    ),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.weight(1f)
                )
            }
        }
        dateKeys.chunked(7).forEach { week ->
            Spacer(Modifier.height(4.dp))
            Row(modifier = Modifier.fillMaxWidth()) {
                week.forEach { dateKey ->
                    val isOutside = !dateKey.startsWith(monthPrefix)
                    val isSelected = dateKey == selectedDateKey
                    AppCalendarDay(
                        dateKey = dateKey,
                        dayNumber = dateKey.takeLast(2).toInt(),
                        isOutside = isOutside,
                        isToday = dateKey == todayKey,
                        isSelected = isSelected,
                        dots = dotColorsByDate[dateKey].orEmpty(),
                        onClick = {
                            if (isSelected) {
                                onSelectDate(null)
                            } else {
                                if (isOutside) {
                                    CalendarMonth.fromDateKey(dateKey)?.let(onMonthChange)
                                }
                                onSelectDate(dateKey)
                            }
                        },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }
}

@Composable
private fun AppCalendarDay(
    dateKey: String,
    dayNumber: Int,
    isOutside: Boolean,
    isToday: Boolean,
    isSelected: Boolean,
    dots: List<String?>,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val t = LocalTranslations.current
    val reduceMotion = LocalReduceMotion.current
    val colors = MaterialTheme.colorScheme
    val fillColor by animateColorAsState(
        targetValue = if (isSelected) colors.primary else Color.Transparent,
        animationSpec = if (reduceMotion) snap() else tween(durationMillis = 180),
        label = "calendarDayFill"
    )
    val contentColor by animateColorAsState(
        targetValue = when {
            isSelected -> colors.onPrimary
            isOutside -> mutedTextColor()
            else -> colors.onSurface
        },
        animationSpec = if (reduceMotion) snap() else tween(durationMillis = 180),
        label = "calendarDayContent"
    )
    val selectionScale by animateFloatAsState(
        targetValue = if (isSelected) 1f else 0.84f,
        animationSpec = if (reduceMotion) snap() else spring(dampingRatio = 0.55f, stiffness = Spring.StiffnessMedium),
        label = "calendarDayScale"
    )
    val todayOutline = if (isAppDarkTheme()) AppGray.g500 else AppGray.g400
    val emptyDotOutline = subtleOutlineColor()
    val languageTag = t.languageTag()
    val formattedDay = remember(dateKey, languageTag) {
        formatDateForLocale(dateKey, languageTag, "yMMMMd")
    }
    val dayLabel = remember(formattedDay, isToday, dots.isNotEmpty(), languageTag) {
        buildList {
            add(formattedDay)
            if (isToday) add(t.t("a11y.today"))
            if (dots.isNotEmpty()) add(t.t("a11y.hasTasks"))
        }.joinToString(", ")
    }
    Box(
        modifier = modifier.height(48.dp),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .clip(CircleShape)
                .clickable(role = Role.Button, onClick = onClick)
                .semantics {
                    contentDescription = dayLabel
                    selected = isSelected
                }
                .then(
                    if (isToday && !isSelected) Modifier.border(1.dp, todayOutline, CircleShape) else Modifier
                ),
            contentAlignment = Alignment.Center
        ) {
            Box(
                Modifier
                    .matchParentSize()
                    .graphicsLayer {
                        scaleX = selectionScale
                        scaleY = selectionScale
                    }
                    .background(fillColor, CircleShape)
            )
            Text(
                "$dayNumber",
                style = TextStyle(
                    fontFamily = GenInterfaceJPBodyFontFamily,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    lineHeight = 20.sp
                ),
                color = contentColor,
                modifier = Modifier.padding(bottom = if (dots.isNotEmpty()) 8.dp else 0.dp)
            )
            if (dots.isNotEmpty()) {
                Row(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .padding(bottom = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    dots.forEach { hexColor ->
                        Box(
                            modifier = Modifier
                                .size(6.dp)
                                .then(
                                    if (hexColor == null) {
                                        Modifier.border(1.dp, emptyDotOutline, CircleShape)
                                    } else {
                                        Modifier.background(parseHexColor(hexColor), CircleShape)
                                    }
                                )
                        )
                    }
                }
            }
        }
    }
}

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

private fun resolveAuthErrorMessage(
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
    } catch (e: Exception) {
        resolveAuthErrorMessage(translations, e)
    }

private fun normalizeLanguageCode(language: String): String {
    return if (Translations.isSupported(language)) language else "ja"
}

private fun resolveDeviceLanguage(context: Context): String {
    val locale = context.resources.configuration.locales[0] ?: return "ja"
    val language = locale.language
    return when {
        language == "zh" -> "zh-CN"
        language == "pt" -> "pt-BR"
        language == "in" -> "id"
        Translations.isSupported(language) -> language
        else -> "ja"
    }
}

private fun resolveStartupLanguage(
    context: Context,
    userId: String?,
    settingsLanguage: String
): String {
    return if (userId == null) {
        resolveDeviceLanguage(context)
    } else {
        normalizeLanguageCode(settingsLanguage)
    }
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

private fun validateEmailField(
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

private var authScreenLanguage: String? = null

private val initialUserDataScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
private val accountDeletionScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
private val taskCompletionDeletionScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
private val initialUserDataRequests = mutableMapOf<String, Deferred<Unit>>()

private suspend fun ensureInitialUserData(uid: String, language: String, initialTaskListName: String) {
    val request = initialUserDataRequests[uid] ?: initialUserDataScope.async {
        try {
            createInitialUserDataIfMissing(uid, language, initialTaskListName)
        } finally {
            initialUserDataRequests.remove(uid)
        }
    }.also { initialUserDataRequests[uid] = it }
    try {
        request.await()
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        recordNonFatalException("initial_user_data", e)
    }
}

private suspend fun createInitialUserDataIfMissing(
    uid: String,
    language: String,
    initialTaskListName: String
) {
    val db = Firebase.firestore
    val settingsRef = db.collection("settings").document(uid)
    val taskListOrderRef = db.collection("taskListOrder").document(uid)
    if (settingsRef.get(Source.SERVER).await().exists()) return
    val hasTaskListOrder = taskListOrderRef.get(Source.SERVER).await().exists()
    val now = nowMillis()
    val settingsData = mapOf(
        "theme" to "system",
        "language" to normalizeLanguageCode(language),
        "taskInsertPosition" to "top",
        "autoSort" to true,
        "notifySharedListUpdates" to false,
        "notifyReminders" to false,
        "hapticsEnabled" to false,
        "startupView" to "taskList",
        "createdAt" to now,
        "updatedAt" to now
    )
    db.batch().apply {
        set(settingsRef, settingsData)
        if (!hasTaskListOrder) {
            val taskListId = db.collection("taskLists").document().id
            setNewTaskList(db, uid, taskListId, initialTaskListName, background = null, now = now)
            appendToTaskListOrder(taskListOrderRef, orderData = null, taskListId = taskListId, now = now)
        }
    }.commit().await()
}

private suspend fun signUpWithInitialData(
    email: String,
    password: String,
    language: String,
    initialTaskListName: String
) {
    val userCredential = Firebase.auth.createUserWithEmailAndPassword(email, password).await()
    val uid = userCredential.user?.uid ?: throw IllegalStateException("Missing user ID")
    ensureInitialUserData(uid, language, initialTaskListName)
}

private suspend fun <T> withAuthLanguage(language: String, block: suspend () -> T): T {
    val auth = Firebase.auth
    val previousLanguageCode = auth.languageCode
    auth.setLanguageCode(normalizeLanguageCode(language))
    try {
        return block()
    } finally {
        if (previousLanguageCode == null) auth.useAppLanguage() else auth.setLanguageCode(previousLanguageCode)
    }
}

private suspend fun sendPasswordResetEmail(email: String, language: String) {
    try {
        withAuthLanguage(language) { Firebase.auth.sendPasswordResetEmail(email).await() }
    } catch (e: FirebaseAuthException) {
        if (e.errorCode != "ERROR_USER_NOT_FOUND" && e.errorCode != "ERROR_INVALID_CREDENTIAL") {
            throw e
        }
    }
}

private enum class TabletPane {
    TaskList,
    Settings,
    Calendar,
    Reminders
}

private data class SettingsState(
    val theme: String = "system",
    val language: String = "ja",
    val taskInsertPosition: String = "top",
    val autoSort: Boolean = true,
    val notifySharedListUpdates: Boolean = false,
    val notifyReminders: Boolean = false,
    val hapticsEnabled: Boolean = false,
    val notificationToken: String? = null,
    val startupView: String = "taskList",
    val userEmail: String = "",
    val isLoading: Boolean = true,
    val hasError: Boolean = false,
    val isStartupCached: Boolean = false
) {
    val isStartupPending: Boolean get() = isLoading && !isStartupCached
}

private val settingsThemes = listOf("system", "light", "dark")

private val settingsTaskInsertPositions = listOf("top", "bottom")

private val settingsStartupViews = listOf("taskList", "calendar", "taskLists")

private object StartupSettingsCache {
    private const val PREFS_NAME = "lightlist.startup"
    private const val KEY_UID = "uid"
    private const val KEY_THEME = "theme"
    private const val KEY_LANGUAGE = "language"
    private const val KEY_STARTUP_VIEW = "startupView"
    private const val KEY_TASK_INSERT_POSITION = "taskInsertPosition"
    private const val KEY_AUTO_SORT = "autoSort"
    private const val KEY_NOTIFY_SHARED_LIST_UPDATES = "notifySharedListUpdates"
    private const val KEY_NOTIFY_REMINDERS = "notifyReminders"
    private const val KEY_HAPTICS_ENABLED = "hapticsEnabled"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private fun read(context: Context, userId: String): SettingsState? {
        val prefs = prefs(context)
        if (prefs.getString(KEY_UID, null) != userId || !prefs.contains(KEY_AUTO_SORT)) return null
        return validatedSettingsState(
            theme = prefs.getString(KEY_THEME, null) ?: return null,
            language = prefs.getString(KEY_LANGUAGE, null) ?: return null,
            taskInsertPosition = prefs.getString(KEY_TASK_INSERT_POSITION, null) ?: return null,
            autoSort = prefs.getBoolean(KEY_AUTO_SORT, true),
            notifySharedListUpdates = prefs.getBoolean(KEY_NOTIFY_SHARED_LIST_UPDATES, false),
            notifyReminders = prefs.getBoolean(KEY_NOTIFY_REMINDERS, false),
            hapticsEnabled = prefs.getBoolean(KEY_HAPTICS_ENABLED, false),
            startupView = prefs.getString(KEY_STARTUP_VIEW, null)
        )?.copy(isStartupCached = true)
    }

    fun initialState(context: Context, userId: String?): SettingsState {
        if (userId == null) return SettingsState(isLoading = false)
        return read(context, userId) ?: SettingsState()
    }

    fun write(context: Context, userId: String, settings: SettingsState) {
        // 保存しない項目を読み出し時の値に揃えて、保存済みの内容と比べる
        val persisted = settings.copy(
            notificationToken = null,
            userEmail = "",
            isLoading = true,
            hasError = false,
            isStartupCached = true
        )
        if (read(context, userId) == persisted) return
        prefs(context).edit {
            putString(KEY_UID, userId)
            putString(KEY_THEME, settings.theme)
            putString(KEY_LANGUAGE, settings.language)
            putString(KEY_TASK_INSERT_POSITION, settings.taskInsertPosition)
            putBoolean(KEY_AUTO_SORT, settings.autoSort)
            putBoolean(KEY_NOTIFY_SHARED_LIST_UPDATES, settings.notifySharedListUpdates)
            putBoolean(KEY_NOTIFY_REMINDERS, settings.notifyReminders)
            putBoolean(KEY_HAPTICS_ENABLED, settings.hapticsEnabled)
            putString(KEY_STARTUP_VIEW, settings.startupView)
        }
    }

    fun clear(context: Context) {
        val prefs = prefs(context)
        if (prefs.all.isEmpty()) return
        prefs.edit { clear() }
    }
}

// 保存値や Firestore の値に不正なものがあれば null を返す
private fun validatedSettingsState(
    theme: String,
    language: String,
    taskInsertPosition: String,
    autoSort: Boolean,
    notifySharedListUpdates: Boolean,
    notifyReminders: Boolean,
    hapticsEnabled: Boolean,
    startupView: String?
): SettingsState? {
    if (theme !in settingsThemes || !Translations.isSupported(language) || taskInsertPosition !in settingsTaskInsertPositions) {
        return null
    }
    return SettingsState(
        theme = theme,
        language = language,
        taskInsertPosition = taskInsertPosition,
        autoSort = autoSort,
        notifySharedListUpdates = notifySharedListUpdates,
        notifyReminders = notifyReminders,
        hapticsEnabled = hapticsEnabled,
        startupView = normalizeStartupView(startupView)
    )
}

private fun resolveSettingsState(
    record: FirestoreSettingsRecord,
    userEmail: String
): SettingsState? = validatedSettingsState(
    theme = record.theme ?: "system",
    language = record.language ?: "ja",
    taskInsertPosition = record.taskInsertPosition ?: "top",
    autoSort = record.autoSort ?: true,
    notifySharedListUpdates = record.notifySharedListUpdates ?: false,
    notifyReminders = record.notifyReminders ?: false,
    hapticsEnabled = record.hapticsEnabled ?: false,
    startupView = record.startupView
)?.copy(userEmail = userEmail, isLoading = false)

@Composable
private fun resolvedSettingsState(userId: String?, settingsState: SettingsState): SettingsState {
    val override = userId?.let { autoSortOverrides[it] }
    return if (override == null || override == settingsState.autoSort) {
        settingsState
    } else {
        settingsState.copy(autoSort = override)
    }
}

// Firestore の listener を張り、失敗したら間隔を伸ばしながら張り直す。dispose で購読と再試行を止める
private class SyncListenerRetryController(
    private val source: String,
    private val register: (SyncListenerRetryController) -> ListenerRegistration
) {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    var isDisposed = false
        private set
    private var registration: ListenerRegistration? = null
    private var retryJob: Job? = null
    private var retryDelayMs = 1000L
    private var reportedError = false

    fun start(): SyncListenerRetryController {
        install()
        return this
    }

    private fun install() {
        if (isDisposed) return
        registration?.remove()
        registration = register(this)
    }

    fun fail(error: Exception, retry: Boolean = true) {
        registration?.remove()
        registration = null
        if (isDisposed || !retry) return
        if (!reportedError) {
            recordSyncListenerError(source, error)
            reportedError = true
        }
        if (retryJob?.isActive == true) return
        val delayMs = retryDelayMs
        retryDelayMs = minOf(retryDelayMs * 2, 30000L)
        retryJob = scope.launch {
            delay(delayMs)
            retryJob = null
            install()
        }
    }

    fun markHealthy(isServerConfirmed: Boolean) {
        if (isServerConfirmed) {
            retryDelayMs = 1000L
            reportedError = false
        }
    }

    fun dispose() {
        isDisposed = true
        scope.cancel()
        registration?.remove()
        registration = null
    }
}

private fun <T> subscribeToOrderedTaskLists(
    userId: String,
    parseDocument: (String, FirestoreTaskListRecord) -> T,
    onPublish: (List<T>) -> Unit,
    onError: (() -> Unit)? = null
): () -> Unit {
    val db = Firebase.firestore
    var orderedTaskListIds = emptyList<String>()
    var taskListsById = emptyMap<String, T>()
    var orderLoaded = false
    var taskListsLoaded = false
    val failedScopes = mutableSetOf<String>()

    fun publish() {
        val visibleTaskLists = orderedTaskListIds.mapNotNull { taskListsById[it] }
        if (orderLoaded && taskListsLoaded) {
            onPublish(visibleTaskLists)
        }
        if ("order" in failedScopes || ("taskLists" in failedScopes && visibleTaskLists.isEmpty())) {
            onError?.invoke()
        }
    }

    val taskListsListener = SyncListenerRetryController("task_lists") { controller ->
        // documentChanges は同じ listener の前回 snapshot との差分なので、cache は購読ごとに作り直す
        val parsedTaskLists = mutableMapOf<String, Pair<T?, List<String>>>()
        var hasSnapshot = false
        memberTaskListsQuery(db, userId).addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
            if (controller.isDisposed) return@addSnapshotListener
            if (error != null) {
                failedScopes.add("taskLists")
                controller.fail(error)
                publish()
                return@addSnapshotListener
            }
            val changes = snapshot?.documentChanges.orEmpty()
            changes.forEach { parsedTaskLists.remove(it.document.id) }
            val next = mutableMapOf<String, T>()
            snapshot?.documents?.forEach { document ->
                val (taskList, malformedIds) = parsedTaskLists.getOrPut(document.id) {
                    val data = document.data.orEmpty()
                    if (isValidTaskListDocument(document.id, data)) {
                        parseDocument(document.id, taskListRecordFromMap(data)) to malformedTaskIds(data)
                    } else {
                        null to emptyList()
                    }
                }
                if (document.metadata.isServerConfirmed) {
                    scheduleMalformedTaskCleanup(document.id, malformedIds)
                }
                if (taskList != null) next[document.id] = taskList
            }
            taskListsById = next
            taskListsLoaded = true
            val serverConfirmed = snapshot?.metadata?.isServerConfirmed == true
            val wasFailed = "taskLists" in failedScopes
            if (serverConfirmed) failedScopes.remove("taskLists")
            controller.markHealthy(serverConfirmed)
            // metadata だけの snapshot では publish しない
            if (!hasSnapshot || changes.isNotEmpty() || wasFailed != ("taskLists" in failedScopes)) {
                hasSnapshot = true
                publish()
            }
        }
    }.start()

    val orderListener = SyncListenerRetryController("task_list_order") { controller ->
        db.collection("taskListOrder").document(userId).addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
            if (controller.isDisposed) return@addSnapshotListener
            if (error != null) {
                failedScopes.add("order")
                controller.fail(error)
                onError?.invoke()
                return@addSnapshotListener
            }
            orderedTaskListIds = parseOrderedTaskListIds(snapshot?.data ?: emptyMap())
            orderLoaded = true
            val serverConfirmed = snapshot?.metadata?.isServerConfirmed == true
            if (serverConfirmed) failedScopes.remove("order")
            controller.markHealthy(serverConfirmed)
            publish()
        }
    }.start()

    return {
        taskListsListener.dispose()
        orderListener.dispose()
    }
}

@Composable
fun RootScreen(
    pendingDeepLink: PendingDeepLink?,
    onPendingDeepLinkConsumed: () -> Unit
) {
    val navController = rememberNavController()
    var isLoggedIn by remember { mutableStateOf(Firebase.auth.currentUser != null) }
    var currentUserId by remember { mutableStateOf(Firebase.auth.currentUser?.uid) }
    var authStateResolved by remember { mutableStateOf(Firebase.auth.currentUser != null) }
    var authScreen by rememberSaveable { mutableStateOf(AuthScreen.SignIn) }
    var pendingSharePreviewCode by rememberSaveable { mutableStateOf<String?>(null) }
    var requestedTaskListId by rememberSaveable { mutableStateOf<String?>(null) }
    var requestedReminders by rememberSaveable { mutableStateOf(false) }

    DisposableEffect(Unit) {
        val listener = FirebaseAuth.AuthStateListener { auth ->
            FirebaseCrashlytics.getInstance().setUserId(auth.currentUser?.uid ?: "")
            isLoggedIn = auth.currentUser != null
            currentUserId = auth.currentUser?.uid
            authStateResolved = true
            if (auth.currentUser == null) {
                StartupSettingsCache.clear(auth.app.applicationContext)
            }
        }
        Firebase.auth.addAuthStateListener(listener)
        onDispose { Firebase.auth.removeAuthStateListener(listener) }
    }

    val settingsState = resolvedSettingsState(currentUserId, rememberSettingsState(currentUserId))
    val context = LocalContext.current
    LaunchedEffect(currentUserId) {
        runCatching { releaseStaleSharedListNotificationToken(context) }
    }
    val notificationsEnabled = settingsState.notifySharedListUpdates || settingsState.notifyReminders
    LaunchedEffect(
        currentUserId,
        settingsState.isLoading,
        notificationsEnabled,
        settingsState.notificationToken
    ) {
        val uid = currentUserId ?: return@LaunchedEffect
        if (settingsState.isLoading || !notificationsEnabled) return@LaunchedEffect
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
                PackageManager.PERMISSION_GRANTED
        ) return@LaunchedEffect
        runCatching {
            val token = sharedListNotificationToken(context, uid)
            if (token != settingsState.notificationToken && Firebase.auth.currentUser?.uid == uid) {
                saveSharedListNotificationToken(context, uid, token)
            }
        }.onFailure { error ->
            recordNonFatalException("notification_token_register", error)
        }
    }
    val startupLanguage = remember(currentUserId, settingsState.language, context) {
        resolveStartupLanguage(context, currentUserId, settingsState.language)
    }
    val translations = remember(startupLanguage, context) {
        Translations.from(context, startupLanguage)
    }
    LaunchedEffect(translations, settingsState.notifySharedListUpdates) {
        if (settingsState.notifySharedListUpdates) {
            ensureSharedListNotificationChannel(context, translations.t("settings.notifications.title"))
        }
    }
    LaunchedEffect(translations, settingsState.notifyReminders) {
        if (settingsState.notifyReminders) {
            ensureReminderNotificationChannel(context, translations.t("settings.reminderNotifications.title"))
        }
    }
    val darkTheme = when (settingsState.theme) {
        "dark" -> true
        "light" -> false
        else -> isSystemInDarkTheme()
    }
    var startupNavigationUserId by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(authStateResolved, isLoggedIn) {
        if (authStateResolved && !isLoggedIn) {
            startupNavigationUserId = null
        }
    }
    val coloredSystemBars = remember { mutableStateOf(false) }
    val lightSystemBars = !darkTheme || coloredSystemBars.value

    SideEffect {
        val activity = context as? ComponentActivity ?: return@SideEffect
        val insetsController = WindowCompat.getInsetsController(
            activity.window,
            activity.window.decorView
        )
        insetsController.isAppearanceLightStatusBars = lightSystemBars
        insetsController.isAppearanceLightNavigationBars = lightSystemBars
    }

    LaunchedEffect(pendingDeepLink) {
        when (pendingDeepLink) {
            is PendingDeepLink.ShareCode -> {
                pendingSharePreviewCode = pendingDeepLink.shareCode
            }
            is PendingDeepLink.TaskList -> {
                requestedTaskListId = pendingDeepLink.taskListId
            }
            PendingDeepLink.Reminders -> {
                requestedReminders = true
            }
            null -> Unit
        }
        if (pendingDeepLink != null) {
            onPendingDeepLinkConsumed()
        }
    }

    LightlistTheme(darkTheme = darkTheme) {
    val reduceMotion = LocalReduceMotion.current
    key(startupLanguage) {
    CompositionLocalProvider(
        LocalTranslations provides translations,
        LocalColoredSystemBars provides coloredSystemBars,
        LocalLayoutDirection provides if (startupLanguage == "ar") {
            LayoutDirection.Rtl
        } else {
            LayoutDirection.Ltr
        }
    ) {
    BoxWithConstraints(Modifier.fillMaxSize()) {
        if (pendingSharePreviewCode != null) {
            SharedTaskListPreviewScreen(
                shareCode = pendingSharePreviewCode!!,
                userId = currentUserId,
                settingsState = settingsState,
                onDismiss = { pendingSharePreviewCode = null },
                onAdded = { taskListId ->
                    pendingSharePreviewCode = null
                    requestedTaskListId = taskListId
                }
            )
        } else {
            val isTabletLayout = isLoggedIn && maxWidth >= TABLET_MIN_WIDTH_DP.dp

            if (!authStateResolved) {
                Box(
                    Modifier
                        .fillMaxSize()
                        .background(MaterialTheme.colorScheme.background)
                )
            } else if (!isLoggedIn) {
                Box(
                    Modifier
                        .fillMaxSize()
                        .background(MaterialTheme.colorScheme.background)
                ) {
                    AuthView(
                        initialScreen = authScreen,
                        language = startupLanguage,
                        onScreenChange = { authScreen = it }
                    )
                }
            } else if (isTabletLayout) {
                TabletRootScreen(
                    userId = currentUserId,
                    settingsState = settingsState,
                    initialSelectedTaskListId = requestedTaskListId,
                    onSelectedTaskListHandled = { requestedTaskListId = null },
                    remindersRequested = requestedReminders,
                    onRemindersRequestHandled = { requestedReminders = false }
                )
            } else {
                Box(Modifier.fillMaxSize()) {
                    NavHost(
                        navController,
                        startDestination = AppRoute.TaskLists.route,
                        enterTransition = {
                            slideIn(AnimatedContentTransitionScope.SlideDirection.Start, animate = !reduceMotion && !isInitialAutoNavigation(targetState))
                        },
                        exitTransition = {
                            slideOut(AnimatedContentTransitionScope.SlideDirection.Start, animate = !reduceMotion && !isInitialAutoNavigation(targetState))
                        },
                        popEnterTransition = { slideIn(AnimatedContentTransitionScope.SlideDirection.End, animate = !reduceMotion) },
                        popExitTransition = { slideOut(AnimatedContentTransitionScope.SlideDirection.End, animate = !reduceMotion) },
                        predictivePopEnterTransition = { _ -> slideIn(AnimatedContentTransitionScope.SlideDirection.End, animate = !reduceMotion) },
                        predictivePopExitTransition = { _ -> slideOut(AnimatedContentTransitionScope.SlideDirection.End, animate = !reduceMotion) }
                    ) {
                        composable(AppRoute.TaskLists.route) {
                            TaskListsScreen(
                                navController,
                                currentUserId,
                                hapticsEnabled = settingsState.hapticsEnabled
                            )
                        }
                        composable(
                            route = AppRoute.Calendar.route,
                            arguments = listOf(
                                navArgument(AppRoute.Calendar.argumentName) {
                                    type = NavType.StringType
                                    defaultValue = "false"
                                }
                            )
                        ) {
                            CalendarScreen(
                                navController = navController,
                                userId = currentUserId,
                                externalSettingsState = settingsState
                            )
                        }
                        composable(
                            route = AppRoute.TaskList.route,
                            arguments = listOf(navArgument(AppRoute.TaskList.argumentName) { type = NavType.StringType })
                        ) { backStackEntry ->
                            val initialTaskListId =
                                backStackEntry.arguments?.getString(AppRoute.TaskList.argumentName).orEmpty()
                            TaskListDetailPagerScreen(navController, currentUserId, initialTaskListId, externalSettingsState = settingsState)
                        }
                        composable(AppRoute.Settings.route) {
                            SettingsView(
                                navController = navController,
                                externalSettingsState = settingsState
                            )
                        }
                        composable(AppRoute.Reminders.route) {
                            RemindersScreen(
                                navController = navController,
                                userId = currentUserId,
                                settingsState = settingsState
                            )
                        }
                    }

                    LaunchedEffect(currentUserId, isLoggedIn, settingsState.isStartupPending) {
                        if (!isLoggedIn || currentUserId == null) {
                            startupNavigationUserId = null
                            return@LaunchedEffect
                        }
                        if (settingsState.isStartupPending || startupNavigationUserId == currentUserId) {
                            return@LaunchedEffect
                        }

                        startupNavigationUserId = currentUserId
                        navController.navigate(AppRoute.TaskLists.route) {
                            popUpTo(navController.graph.startDestinationId)
                            launchSingleTop = true
                        }
                        val hasDeepLink = requestedTaskListId != null ||
                            requestedReminders ||
                            pendingDeepLink is PendingDeepLink.TaskList ||
                            pendingDeepLink is PendingDeepLink.Reminders
                        if (!hasDeepLink) {
                            when (settingsState.startupView) {
                                "calendar" -> navController.navigate(AppRoute.Calendar.createRoute(initial = true))
                                "taskLists" -> Unit
                                else -> navController.navigate(AppRoute.TaskList.createRoute("__initial__"))
                            }
                        }
                    }

                    LaunchedEffect(requestedTaskListId, isLoggedIn, settingsState.isStartupPending) {
                        val taskListId = requestedTaskListId?.takeIf(::isSafeId)
                        if (taskListId == null) {
                            requestedTaskListId = null
                            return@LaunchedEffect
                        }
                        if (!isLoggedIn || settingsState.isStartupPending) {
                            return@LaunchedEffect
                        }
                        navController.navigate(AppRoute.TaskList.createRoute(taskListId)) {
                            popUpTo(navController.graph.startDestinationId)
                            launchSingleTop = true
                        }
                        requestedTaskListId = null
                    }

                    LaunchedEffect(requestedReminders, isLoggedIn, settingsState.isStartupPending) {
                        if (!requestedReminders || !isLoggedIn || settingsState.isStartupPending) return@LaunchedEffect
                        navController.navigate(AppRoute.Reminders.route) {
                            popUpTo(navController.graph.startDestinationId)
                            launchSingleTop = true
                        }
                        requestedReminders = false
                    }
                }
            }
        }
        OfflineNotice(Modifier.align(Alignment.BottomCenter))
    }
}
    }
    }
}

@Composable
private fun rememberIsOnline(): Boolean {
    val context = LocalContext.current
    var isOnline by remember { mutableStateOf(true) }
    DisposableEffect(context) {
        val manager = context.getSystemService(ConnectivityManager::class.java)
        if (manager == null) {
            onDispose {}
        } else {
            val mainHandler = android.os.Handler(android.os.Looper.getMainLooper())
            fun checkOnline(): Boolean {
                val active = manager.activeNetwork ?: return false
                val caps = manager.getNetworkCapabilities(active) ?: return false
                return caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET)
            }
            isOnline = checkOnline()
            val callback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    mainHandler.post { isOnline = checkOnline() }
                }

                override fun onLost(network: Network) {
                    mainHandler.post { isOnline = checkOnline() }
                }
            }
            manager.registerDefaultNetworkCallback(callback)
            onDispose {
                manager.unregisterNetworkCallback(callback)
                mainHandler.removeCallbacksAndMessages(null)
            }
        }
    }
    return isOnline
}

@Composable
private fun ConnectionRequiredNote(modifier: Modifier = Modifier) {
    Text(
        text = LocalTranslations.current.t("common.requiresConnection"),
        modifier = modifier,
        color = mutedTextColor(),
        style = AppBodySmallTextStyle
    )
}

@Composable
private fun OfflineNotice(modifier: Modifier = Modifier) {
    val t = LocalTranslations.current
    val reduceMotion = LocalReduceMotion.current
    val isOnline = rememberIsOnline()
    val enter = if (reduceMotion) EnterTransition.None else fadeIn(tween(160))
    val exit = if (reduceMotion) ExitTransition.None else fadeOut(tween(160))
    Column(
        modifier = modifier
            .navigationBarsPadding()
            .padding(start = 16.dp, end = 16.dp, bottom = 16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        AnimatedVisibility(visible = SyncFailureState.hasFailure, enter = enter, exit = exit) {
            Row(
                modifier = Modifier
                    .widthIn(max = 448.dp)
                    .background(MaterialTheme.colorScheme.primary, CircleShape)
                    .padding(start = 16.dp, end = 4.dp)
                    .semantics { liveRegion = LiveRegionMode.Assertive },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = t.t("common.syncFailed"),
                    modifier = Modifier.weight(1f, fill = false),
                    color = MaterialTheme.colorScheme.onPrimary,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    lineHeight = 20.sp
                )
                Box(
                    modifier = Modifier
                        .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
                        .clip(CircleShape)
                        .clickable(role = Role.Button) { SyncFailureState.dismiss() }
                        .padding(horizontal = 8.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = t.t("common.close"),
                        color = MaterialTheme.colorScheme.onPrimary,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        lineHeight = 20.sp,
                        textDecoration = TextDecoration.Underline
                    )
                }
            }
        }
        AnimatedVisibility(visible = !isOnline, enter = enter, exit = exit) {
            Text(
                text = t.t("common.offline"),
                modifier = Modifier
                    .widthIn(max = 448.dp)
                    .background(MaterialTheme.colorScheme.primary, CircleShape)
                    .padding(horizontal = 16.dp, vertical = 8.dp)
                    .semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.onPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.Medium,
                lineHeight = 20.sp,
                textAlign = TextAlign.Center
            )
        }
    }
}

@Composable
private fun SharedTaskListPreviewScreen(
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
private fun <T> rememberOrderedTaskListsState(
    userId: String?,
    parseDocument: (String, FirestoreTaskListRecord) -> T
): OrderedTaskListsUiState<T> {
    var uiState by remember(userId) {
        mutableStateOf(
            OrderedTaskListsUiState<T>(
                isLoading = userId != null,
                hasError = false
            )
        )
    }

    DisposableEffect(userId) {
        if (userId == null) {
            uiState = OrderedTaskListsUiState()
            onDispose {}
        } else {
            uiState = OrderedTaskListsUiState(isLoading = true, hasError = false)
            val dispose = subscribeToOrderedTaskLists(
                userId = userId,
                parseDocument = parseDocument,
                onPublish = { taskLists ->
                    uiState = OrderedTaskListsUiState<T>(
                        taskLists = taskLists,
                        isLoading = false,
                        hasError = false
                    )
                },
                onError = {
                    uiState = uiState.copy(isLoading = false, hasError = true)
                }
            )

            onDispose { dispose() }
        }
    }

    return uiState
}

private data class OrderedTaskListsUiState<T>(
    val taskLists: List<T> = emptyList(),
    val isLoading: Boolean = false,
    val hasError: Boolean = false
)

@Composable
private fun rememberSettingsState(userId: String?): SettingsState {
    val context = LocalContext.current.applicationContext
    var uiState by remember(userId) { mutableStateOf(StartupSettingsCache.initialState(context, userId)) }
    DisposableEffect(userId) {
        if (userId == null) {
            autoSortOverrides.clear()
            uiState = SettingsState(isLoading = false)
            onDispose {}
        } else {
            var settingsExisted = false
            val listener = SyncListenerRetryController("settings") { retry ->
                Firebase.firestore.collection("settings").document(userId)
                    .addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                        if (error != null) {
                            uiState = uiState.copy(isLoading = false, hasError = true)
                            retry.fail(error)
                            return@addSnapshotListener
                        }
                        if (snapshot == null) return@addSnapshotListener
                        if (snapshot.exists()) {
                            settingsExisted = true
                        } else if (settingsExisted) {
                            return@addSnapshotListener
                        }
                        val rawSettings = snapshot.data.orEmpty()
                        val currentEmail = Firebase.auth.currentUser?.email ?: ""
                        val nextSettings = if (isValidSettingsDocument(rawSettings)) {
                            resolveSettingsState(settingsRecordFromMap(rawSettings), currentEmail)
                        } else {
                            null
                        }
                        if (nextSettings != null) {
                            val override = autoSortOverrides[userId]
                            if (override != null && override == nextSettings.autoSort) {
                                autoSortOverrides.remove(userId)
                            }
                            uiState = nextSettings.copy(
                                autoSort = autoSortOverrides[userId] ?: nextSettings.autoSort,
                                notificationToken = registeredSharedListNotificationToken(context, snapshot)
                            )
                            if (snapshot.exists()) {
                                StartupSettingsCache.write(context, userId, nextSettings)
                            }
                        } else {
                            uiState = SettingsState(userEmail = currentEmail, isLoading = false, hasError = true)
                        }
                        retry.markHealthy(snapshot.metadata.isServerConfirmed)
                        if (snapshot.metadata.isServerConfirmed) {
                            if (!snapshot.exists() && Firebase.auth.currentUser?.uid == userId) {
                                val language = authScreenLanguage ?: resolveDeviceLanguage(context)
                                val initialTaskListName = Translations.from(context, language)
                                    .t("app.initialTaskListName")
                                retry.scope.launch {
                                    ensureInitialUserData(userId, language, initialTaskListName)
                                }
                            }
                        }
                    }
            }.start()
            onDispose { listener.dispose() }
        }
    }
    return uiState
}

private fun parseTaskListOrderEntries(data: Map<String, Any>): List<Pair<String, Double>> =
    data.entries.mapNotNull { entry ->
        if (entry.key == "createdAt" || entry.key == "updatedAt" || !isSafeId(entry.key)) {
            return@mapNotNull null
        }
        val value = entry.value as? Map<*, *> ?: return@mapNotNull null
        val order = (value["order"] as? Number)?.toDouble()
            ?.takeIf { it.isFinite() } ?: return@mapNotNull null
        entry.key to order
    }

private fun parseOrderedTaskListOrders(data: Map<String, Any>): List<Double> =
    parseTaskListOrderEntries(data).map { it.second }

private fun parseOrderedTaskListIds(data: Map<String, Any>): List<String> =
    parseTaskListOrderEntries(data)
        .sortedWith(compareBy<Pair<String, Double>> { it.second }.thenBy { it.first })
        .map { it.first }

private fun parseTaskListSummary(taskListId: String, data: FirestoreTaskListRecord) = TaskListSummary(
    id = taskListId,
    name = data.name.orEmpty(),
    remainingTaskCount = data.taskSummaries().count { !it.completed },
    background = data.background
)

private fun isCompleteTaskData(taskId: String, value: Any?): Boolean {
    val task = value as? Map<*, *> ?: return false
    val order = task["order"] as? Number ?: return false
    return isSafeId(taskId) &&
        task["id"] == taskId &&
        task["text"] is String &&
        task["completed"] is Boolean &&
        task["date"] is String &&
        order.toDouble().isFinite() &&
        (task["pinned"] == null || task["pinned"] is Boolean)
}

private fun malformedTaskIds(data: Map<String, Any>): List<String> {
    val tasks = data["tasks"] as? Map<*, *> ?: return emptyList()
    return tasks.entries.mapNotNull { entry ->
        val taskId = entry.key as? String ?: return@mapNotNull null
        taskId.takeUnless { it.isEmpty() || isCompleteTaskData(taskId, entry.value) }
    }.sorted()
}

private val malformedTaskCleanupKeys = mutableSetOf<String>()

private fun scheduleMalformedTaskCleanup(taskListId: String, taskIds: List<String>) {
    if (taskIds.isEmpty()) return
    val cleanupKey = "$taskListId:${taskIds.joinToString("|")}"
    synchronized(malformedTaskCleanupKeys) {
        if (!malformedTaskCleanupKeys.add(cleanupKey)) return
    }
    val fieldValues = taskIds.flatMap { taskId ->
        listOf<Any>(FieldPath.of("tasks", taskId), FieldValue.delete())
    }
    val releaseCleanupKey = {
        synchronized(malformedTaskCleanupKeys) {
            malformedTaskCleanupKeys.remove(cleanupKey)
        }
        Unit
    }
    TaskListMutationQueues.queueFor(taskListId).enqueue(
        reportsFailure = false,
        onIdle = releaseCleanupKey,
        onError = { releaseCleanupKey() }
    ) {
        Firebase.firestore.collection("taskLists").document(taskListId)
            .update("updatedAt", nowMillis(), *fieldValues.toTypedArray())
    }
}

private fun parseTaskListDetail(taskListId: String, data: FirestoreTaskListRecord) = TaskListDetail(
    id = taskListId,
    name = data.name.orEmpty(),
    tasks = data.taskSummaries(),
    history = data.history,
    background = data.background,
    shareCode = data.shareCode
)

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

    LaunchedEffect(shareCode) {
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
                errorKey = if (currentIsOnline) "pages.sharecode.error" else "common.requiresConnection"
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
                    val record = if (isAdded) {
                        if (snapshot.metadata.isServerConfirmed) {
                            scheduleMalformedTaskCleanup(taskListId, malformedTaskIds(snapshot.data.orEmpty()))
                        }
                        decodeTaskListRecord(snapshot)
                    } else {
                        (snapshot.get("preview") as? Map<*, *>)?.let(::taskListRecordFromMap)
                    }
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

private fun generateRandomShareCode(): String {
    val chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
    return (1..8)
        .map { chars[shareCodeRandom.nextInt(chars.length)] }
        .joinToString("")
}

private suspend fun generateShareCode(taskListId: String): String {
    val db = Firebase.firestore
    var attempts = 0
    while (attempts < 10) {
        attempts += 1
        val code = generateRandomShareCode()
        val shareCodeRef = db.collection("shareCodes").document(code)
        val shareCodeSnap = try {
            shareCodeRef.get(Source.SERVER).await()
        } catch (error: FirebaseFirestoreException) {
            if (error.isPermissionDenied()) continue
            throw error
        }
        if (shareCodeSnap.exists()) continue

        val taskListRef = db.collection("taskLists").document(taskListId)
        val taskListSnap = taskListRef.get(Source.SERVER).await()
        if (!taskListSnap.exists()) throw Exception(TASK_LIST_NOT_FOUND_ERROR)

        val batch = db.batch()
        batch.deleteShareCodeDocument(db, taskListSnap.getString("shareCode"))
        batch.set(shareCodeRef, mapOf("taskListId" to taskListId, "createdAt" to nowMillis()))
        batch.update(taskListRef, mapOf("shareCode" to code, "updatedAt" to nowMillis()))
        batch.commit().await()
        return code
    }
    throw Exception(SHARE_CODE_GENERATION_FAILED_ERROR)
}

private suspend fun removeShareCode(taskListId: String) {
    val db = Firebase.firestore
    val taskListRef = db.collection("taskLists").document(taskListId)
    val snap = taskListRef.get(Source.SERVER).await()
    if (!snap.exists()) throw Exception(TASK_LIST_NOT_FOUND_ERROR)
    val currentShareCode = snap.getString("shareCode")?.takeIf { it.isNotBlank() } ?: return
    val batch = db.batch()
    batch.deleteShareCodeDocument(db, currentShareCode)
    batch.update(taskListRef, mapOf("shareCode" to null, "updatedAt" to nowMillis()))
    batch.commit().await()
}

private fun WriteBatch.deleteShareCodeDocument(db: FirebaseFirestore, shareCode: String?) {
    normalizedShareCode(shareCode)?.let { delete(db.collection("shareCodes").document(it)) }
}

private fun Exception.isPermissionDenied(): Boolean =
    (this as? FirebaseFirestoreException)?.code == FirebaseFirestoreException.Code.PERMISSION_DENIED

private fun nextTaskListOrder(data: Map<String, Any>?): Double =
    (parseOrderedTaskListOrders(data.orEmpty()).maxOrNull() ?: 0.0) + 1.0

private fun WriteBatch.setNewTaskList(
    db: FirebaseFirestore,
    uid: String,
    taskListId: String,
    name: String,
    background: String?,
    now: Long
) {
    val taskListRef = db.collection("taskLists").document(taskListId)
    set(
        taskListRef,
        hashMapOf<String, Any?>(
            "id" to taskListId,
            "name" to name,
            "tasks" to emptyMap<String, Any>(),
            "history" to emptyList<Any>(),
            "shareCode" to null,
            "background" to background,
            "memberCount" to 1,
            "memberKeys" to listOf(memberKey(uid)),
            "createdAt" to now,
            "updatedAt" to now
        )
    )
    set(taskListRef.collection("members").document(uid), mapOf("joinedAt" to now, "joinCode" to null))
}

// taskListOrder 文書がまだなければ作成時刻も書き、末尾に taskList を追加する
private fun WriteBatch.appendToTaskListOrder(
    ref: DocumentReference,
    orderData: Map<String, Any>?,
    taskListId: String,
    now: Long
) {
    val updates = mutableMapOf<String, Any>(
        taskListId to mapOf("order" to nextTaskListOrder(orderData)),
        "updatedAt" to now
    )
    if (orderData == null) updates["createdAt"] = now
    set(ref, updates, SetOptions.merge())
}

private suspend fun fetchTaskListIdByShareCode(shareCode: String): String? {
    val normalized = normalizedShareCode(shareCode) ?: return null
    val snap = try {
        Firebase.firestore.collection("shareCodes").document(normalized).get(Source.SERVER).await()
    } catch (e: FirebaseFirestoreException) {
        if (e.isPermissionDenied()) return null
        throw e
    }
    return snap.getString("taskListId")?.takeIf(::isSafeId)
}

private suspend fun addSharedTaskListToOrder(taskListId: String, joinCode: String) {
    require(isSafeId(taskListId))
    val uid = Firebase.auth.currentUser?.uid ?: return
    val db = Firebase.firestore
    val taskListOrderRef = db.collection("taskListOrder").document(uid)
    val taskListRef = db.collection("taskLists").document(taskListId)
    val membershipRef = taskListRef.collection("members").document(uid)
    val orderSnap = taskListOrderRef.get(Source.SERVER).await()
    val membershipSnap = membershipRef.get(Source.SERVER).await()

    if (orderSnap.data?.containsKey(taskListId) == true && membershipSnap.exists()) {
        return
    }

    val now = nowMillis()
    db.batch().apply {
        appendToTaskListOrder(taskListOrderRef, orderSnap.data, taskListId, now)
        if (!membershipSnap.exists()) {
            set(
                membershipRef,
                mapOf("joinedAt" to now, "joinCode" to joinCode)
            )
            update(taskListRef, mapOf(
                "memberCount" to FieldValue.increment(1),
                "memberKeys" to FieldValue.arrayUnion(memberKey(uid)),
                "updatedAt" to now
            ))
        }
    }.commit().await()
}

private fun makeTaskListMembershipRemovalBatch(
    db: FirebaseFirestore,
    taskListOrderRef: DocumentReference,
    taskListId: String,
    taskListSnapshot: DocumentSnapshot
): WriteBatch {
    val taskListRef = taskListSnapshot.reference
    val uid = Firebase.auth.currentUser?.uid ?: throw Exception("Missing user ID")
    return db.batch().apply {
        update(
            taskListOrderRef,
            mapOf(
                taskListId to FieldValue.delete(),
                "updatedAt" to nowMillis()
            )
        )
        delete(taskListRef.collection("members").document(uid))
        val memberCount = (taskListSnapshot.getLong("memberCount") ?: 1L).toInt()
        if (memberCount <= 1) {
            deleteShareCodeDocument(db, taskListSnapshot.getString("shareCode"))
            delete(taskListRef)
        } else {
            update(
                taskListRef,
                mapOf(
                    "memberCount" to FieldValue.increment(-1),
                    "memberKeys" to FieldValue.arrayRemove(memberKey(uid)),
                    "updatedAt" to nowMillis()
                )
            )
        }
    }
}

private suspend fun cacheFirstDocument(reference: DocumentReference): DocumentSnapshot =
    try {
        reference.get(Source.CACHE).await()
    } catch (_: FirebaseFirestoreException) {
        reference.get().await()
    }

private fun commitReportingFailure(batch: WriteBatch) {
    batch.commit().addOnFailureListener { SyncFailureState.report() }
}

private const val PendingWritesCheckMillis = 1000L

private suspend fun hasPendingWrites(): Boolean =
    withTimeoutOrNull(PendingWritesCheckMillis) {
        runCatching { Firebase.firestore.waitForPendingWrites().await() }
        false
    } ?: true

private val calendarTaskComparator = compareByDescending<CalendarTask> { it.pinned }
    .thenBy { it.dateKey.ifBlank { "9999-12-31" } }
    .thenBy { it.taskListIndex }
    .thenBy { it.taskIndex }

private fun flattenCalendarTasks(taskLists: List<TaskListDetail>): List<CalendarTask> {
    return taskLists.flatMapIndexed { taskListIndex, taskList ->
        taskList.tasks
            .filter { !it.completed }
            .mapIndexed { taskIndex, task ->
                makeCalendarTask(taskList, task, taskListIndex, taskIndex)
            }
    }.sortedWith(calendarTaskComparator)
}

private fun makeCalendarTask(
    taskList: TaskListDetail,
    task: TaskSummary,
    taskListIndex: Int,
    taskIndex: Int
): CalendarTask {
    val dateValue = task.date.takeIf { it.isNotBlank() }?.let(::parseTaskInputDate)
    return CalendarTask(
        id = "${taskList.id}:${task.id}",
        taskListId = taskList.id,
        taskListName = taskList.name,
        taskListBackground = taskList.background,
        taskId = task.id,
        text = task.text,
        completed = task.completed,
        dateKey = if (dateValue != null) task.date else "",
        pinned = task.pinned,
        order = task.order,
        taskListIndex = taskListIndex,
        taskIndex = taskIndex
    )
}

private const val CompletionSettleMillis = 200L

private val SettleEasing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)

private fun holdTaskPositions(tasks: List<TaskSummary>, heldIndexes: Map<String, Int>): List<TaskSummary> {
    if (heldIndexes.isEmpty()) return tasks
    val heldTasks = tasks.mapNotNull { task -> heldIndexes[task.id]?.let { task to it } }
        .sortedBy { it.second }
    if (heldTasks.isEmpty()) return tasks
    val result = tasks.filter { it.id !in heldIndexes }.toMutableList()
    heldTasks.forEach { (task, index) -> result.add(index.coerceAtMost(result.size), task) }
    return result
}

@Composable
private fun StrikethroughText(
    text: String,
    style: TextStyle,
    color: Color,
    strikeColor: Color,
    isStruck: Boolean,
    reduceMotion: Boolean,
    modifier: Modifier = Modifier,
    fontWeight: FontWeight? = null
) {
    val progress by animateFloatAsState(
        targetValue = if (isStruck) 1f else 0f,
        animationSpec = if (reduceMotion) snap() else tween(durationMillis = 150, easing = SettleEasing),
        label = "strikethrough"
    )
    var layoutResult by remember { mutableStateOf<TextLayoutResult?>(null) }
    Text(
        text,
        style = style,
        color = color,
        fontWeight = fontWeight,
        onTextLayout = { layoutResult = it },
        modifier = modifier.drawWithContent {
            drawContent()
            val layout = layoutResult ?: return@drawWithContent
            val fraction = progress
            if (fraction <= 0f) return@drawWithContent
            val fontSizePx = if (style.fontSize.isSpecified) style.fontSize.toPx() else 16.sp.toPx()
            val thickness = maxOf(1.dp.toPx(), fontSizePx * 0.075f)
            for (line in 0 until layout.lineCount) {
                val left = layout.getLineLeft(line)
                val right = layout.getLineRight(line)
                if (right <= left) continue
                val width = (right - left) * fraction
                val isRtl = layout.getParagraphDirection(layout.getLineStart(line)) == ResolvedTextDirection.Rtl
                val y = layout.getLineBaseline(line) - fontSizePx * 0.3f
                drawRect(
                    color = strikeColor,
                    topLeft = Offset(if (isRtl) right - width else left, y - thickness / 2f),
                    size = Size(width, thickness)
                )
            }
        }
    )
}

@Composable
private fun RollingCountText(
    label: String,
    count: Int,
    style: TextStyle,
    color: Color,
    modifier: Modifier = Modifier
) {
    val reduceMotion = LocalReduceMotion.current
    val countText = count.toString()
    val countIndex = label.indexOf(countText)
    if (reduceMotion || countIndex < 0) {
        Text(label, style = style, color = color, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = modifier)
        return
    }
    Row(modifier = modifier.semantics(mergeDescendants = true) {}) {
        Text(label.substring(0, countIndex), style = style, color = color, maxLines = 1)
        AnimatedContent(
            targetState = count,
            transitionSpec = {
                val direction = if (targetState > initialState) 1 else -1
                (slideInVertically(tween(320, easing = SettleEasing)) { height -> height * direction } +
                    fadeIn(tween(320))) togetherWith
                    (slideOutVertically(tween(320, easing = SettleEasing)) { height -> -height * direction } +
                        fadeOut(tween(160)))
            },
            label = "remainingCount"
        ) { value ->
            Text(value.toString(), style = style, color = color, maxLines = 1)
        }
        Text(
            label.substring(countIndex + countText.length),
            style = style,
            color = color,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun TaskStateNotice(
    icon: ImageVector,
    titleKey: String,
    modifier: Modifier = Modifier,
    hintKey: String? = null,
    color: Color = mutedTextColor()
) {
    val t = LocalTranslations.current
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 32.dp)
            .semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Box(
            modifier = Modifier.size(48.dp).background(color.copy(alpha = 0.08f), CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(24.dp))
        }
        Spacer(Modifier.height(4.dp))
        Text(
            t.t(titleKey),
            style = AppRowTextStyle.copy(fontWeight = FontWeight.SemiBold),
            color = color,
            textAlign = TextAlign.Center
        )
        if (hintKey != null) {
            Text(
                t.t(hintKey),
                style = AppRowTextStyle,
                color = color,
                textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(max = 320.dp)
            )
        }
    }
}

@Composable
private fun AllTasksCompletedNotice(color: Color, modifier: Modifier = Modifier) {
    TaskStateNotice(
        icon = Icons.Filled.Check,
        titleKey = "pages.tasklist.allCompleted",
        hintKey = "pages.tasklist.allCompletedHint",
        color = color,
        modifier = modifier
    )
}

@Composable
private fun TaskLoadingPlaceholder(modifier: Modifier = Modifier, detail: Boolean = false) {
    val t = LocalTranslations.current
    val placeholderColor = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f)
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp)
            .padding(top = if (detail) 40.dp else 8.dp)
            .semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        if (detail) {
            Box(Modifier.size(160.dp, 24.dp).background(placeholderColor, RoundedCornerShape(4.dp)))
            Box(Modifier.fillMaxWidth().height(44.dp).background(placeholderColor, RoundedCornerShape(14.dp)))
            Spacer(Modifier.height(28.dp))
        }
        repeat(3) { index ->
            Row(
                modifier = Modifier.fillMaxWidth().height(44.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(Modifier.size(20.dp).background(placeholderColor, CircleShape))
                Box(Modifier.size(if (index == 2) 128.dp else 160.dp, 16.dp).background(placeholderColor, RoundedCornerShape(4.dp)))
            }
        }
        Text(
            t.t("common.loading"),
            style = AppRowTextStyle,
            color = mutedTextColor(),
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

private fun remainingCountLabel(t: Translations, count: Int): String {
    val isOne = count == 1 || (count == 0 && t.languageTag() in setOf("fr", "pt-BR"))
    val pluralKey = if (isOne) "taskList.remainingCount_one" else "taskList.remainingCount_other"
    val vars = mapOf("count" to count.toString())
    val plural = t.t(pluralKey, vars)
    return if (plural != pluralKey) plural else t.t("taskList.remainingCount", vars)
}

private fun colorLabel(t: Translations, hex: String?): String = when (hex) {
    null -> t.t("taskList.backgroundNoneShort")
    "#F87171" -> t.t("taskList.colorRed")
    "#FBBF24" -> t.t("taskList.colorYellow")
    "#34D399" -> t.t("taskList.colorGreen")
    "#38BDF8" -> t.t("taskList.colorBlue")
    "#818CF8" -> t.t("taskList.colorIndigo")
    "#A78BFA" -> t.t("taskList.colorPurple")
    else -> t.t("taskList.colorCustom")
}

private fun localizeJoinListError(t: Translations, error: Exception): String =
    t.t(if (error.message == TASK_LIST_NOT_FOUND_ERROR) "pages.sharecode.notFound" else "pages.sharecode.addToOrderError")

private fun parseHexColor(hex: String): Color {
    return try {
        val clean = hex.trimStart('#')
        val r = clean.substring(0, 2).toInt(16) / 255f
        val g = clean.substring(2, 4).toInt(16) / 255f
        val b = clean.substring(4, 6).toInt(16) / 255f
        Color(r, g, b)
    } catch (e: Exception) {
        Color.Gray
    }
}

private fun localeForLanguage(languageTag: String): Locale {
    return when (languageTag) {
        "zh-CN" -> Locale.SIMPLIFIED_CHINESE
        "pt-BR" -> Locale.Builder().setLanguage("pt").setRegion("BR").build()
        else -> Locale.forLanguageTag(languageTag).takeIf { it.language.isNotBlank() } ?: Locale.JAPANESE
    }
}

private fun formatDateForLocale(
    dateKey: String,
    languageTag: String,
    skeleton: String
): String {
    return try {
        val date = parseTaskInputDate(dateKey) ?: return dateKey
        synchronized(localeDateFormats) {
            localeDateFormats.getOrPut("$languageTag|$skeleton") {
                val locale = localeForLanguage(languageTag)
                SimpleDateFormat(DateFormat.getBestDateTimePattern(locale, skeleton), locale)
            }.apply { timeZone = TimeZone.getDefault() }.format(date)
        }
    } catch (_: Exception) {
        dateKey
    }
}

private val localeDateFormats = HashMap<String, SimpleDateFormat>()

private data class ParsedTaskInput(
    val text: String,
    val date: String?,
    val dateFromInput: String?,
    val pinned: Boolean,
    val pinnedChanged: Boolean,
    val pinnedFromInput: Boolean
)

data class TaskDatePattern(
    val regex: Regex,
    val resolveDate: (MatchResult) -> Date?
)

private val TASK_DATE_DIGIT_MAP = mapOf(
    '٠' to '0', '١' to '1', '٢' to '2', '٣' to '3', '٤' to '4',
    '٥' to '5', '٦' to '6', '٧' to '7', '٨' to '8', '٩' to '9',
    '۰' to '0', '۱' to '1', '۲' to '2', '۳' to '3', '۴' to '4',
    '۵' to '5', '۶' to '6', '۷' to '7', '۸' to '8', '۹' to '9',
    '०' to '0', '१' to '1', '२' to '2', '३' to '3', '४' to '4',
    '५' to '5', '६' to '6', '७' to '7', '८' to '8', '९' to '9',
)

private const val TASK_DATE_SPACE_OR_END = """(?:[\s\u3000]|$)"""

private fun normalizeTaskDateDigits(value: String): String =
    buildString(value.length) {
        value.forEach { append(TASK_DATE_DIGIT_MAP[it] ?: it) }
    }

private val TASK_INPUT_DATE_PATTERN = Regex("""\d{4}-\d{2}-\d{2}""")

private fun currentGregorianCalendar(): GregorianCalendar =
    GregorianCalendar(TimeZone.getDefault(), Locale.ROOT).apply {
        gregorianChange = Date(Long.MIN_VALUE)
    }

private fun formatTaskInputDate(date: Date): String {
    val calendar = currentGregorianCalendar().apply { time = date }
    return String.format(
        Locale.ROOT,
        "%04d-%02d-%02d",
        calendar.get(Calendar.YEAR),
        calendar.get(Calendar.MONTH) + 1,
        calendar.get(Calendar.DAY_OF_MONTH)
    )
}

private fun millisUntilNextDay(): Long {
    val now = currentGregorianCalendar()
    val nextDay = currentGregorianCalendar().apply {
        timeInMillis = now.timeInMillis
        add(Calendar.DAY_OF_MONTH, 1)
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }
    return nextDay.timeInMillis - now.timeInMillis
}

@Composable
private fun rememberTodayDateKey(): String {
    val context = LocalContext.current
    var todayKey by remember { mutableStateOf(formatTaskInputDate(Date())) }

    DisposableEffect(context) {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                todayKey = formatTaskInputDate(Date())
            }
        }
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_DATE_CHANGED)
            addAction(Intent.ACTION_TIME_CHANGED)
            addAction(Intent.ACTION_TIMEZONE_CHANGED)
        }
        ContextCompat.registerReceiver(context, receiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
        onDispose { context.unregisterReceiver(receiver) }
    }

    LaunchedEffect(todayKey) {
        delay(millisUntilNextDay() + 1_000L)
        todayKey = formatTaskInputDate(Date())
    }

    return todayKey
}

@Composable
private fun TodayDateText(modifier: Modifier = Modifier) {
    val t = LocalTranslations.current
    val todayKey = rememberTodayDateKey()
    Text(
        text = formatDateForLocale(todayKey, t.languageTag(), "MMM d EEE"),
        style = AppTodayDateTextStyle,
        color = mutedTextColor(),
        maxLines = 1,
        modifier = modifier
    )
}

private fun taskInputDateFrom(year: Int, month: Int, day: Int): Date? {
    if (year < 1) return null
    val calendar = currentGregorianCalendar().apply {
        isLenient = false
        clear()
        set(year, month - 1, day, 12, 0, 0)
        set(Calendar.MILLISECOND, 0)
    }
    return try {
        calendar.time
    } catch (_: Exception) {
        null
    }
}

private fun parseTaskInputDate(value: String): Date? {
    if (!TASK_INPUT_DATE_PATTERN.matches(value)) return null
    val parts = value.split('-')
    val year = parts[0].toIntOrNull() ?: return null
    val month = parts[1].toIntOrNull() ?: return null
    val day = parts[2].toIntOrNull() ?: return null
    return taskInputDateFrom(year, month, day)
}

private fun nextTaskWeekdayOffset(targetDay: Int, currentDay: Int): Int {
    val diff = targetDay - currentDay
    return if (diff >= 0) diff else diff + 7
}

private fun makeTaskOffsetDate(offset: Int): Date {
    return currentGregorianCalendar().apply {
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
        add(Calendar.DAY_OF_MONTH, offset)
    }.time
}

private fun parsePinPrefix(text: String, t: Translations): Pair<String, Boolean> {
    val source = text.trim()
    if (source.isEmpty()) return source to false

    for (token in t.getPinPrefixes()) {
        if (!source.startsWith(token, ignoreCase = true)) continue
        if (source.length > token.length && !source[token.length].isWhitespace()) continue
        return source.substring(token.length).trimStart() to true
    }

    return source to false
}

private val NUMERIC_TASK_DATE_PATTERNS = listOf(
    TaskDatePattern(Regex("""^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$TASK_DATE_SPACE_OR_END""")) { match ->
        taskInputDateFrom(
            match.groupValues[1].toInt(),
            match.groupValues[2].toInt(),
            match.groupValues[3].toInt()
        )
    },
    TaskDatePattern(Regex("""^(\d{1,2})[-/.](\d{1,2})$TASK_DATE_SPACE_OR_END""")) { match ->
        val month = match.groupValues[1].toInt()
        val day = match.groupValues[2].toInt()
        val currentYear = currentGregorianCalendar().get(Calendar.YEAR)
        val date = taskInputDateFrom(currentYear, month, day) ?: return@TaskDatePattern null
        if (date.before(makeTaskOffsetDate(0))) taskInputDateFrom(currentYear + 1, month, day) else date
    },
)

private fun parseDateFromTaskInput(text: String, t: Translations): Pair<String, String?> {
    val source = text.trim()
    if (source.isEmpty()) return source to null

    val normalized = normalizeTaskDateDigits(source)

    val relativePatternSets = buildList {
        add(t.getRelativePatterns())
        if (t.languageTag() != "en") {
            add(Translations.getRelativePatterns("en"))
        }
    }

    (listOf(NUMERIC_TASK_DATE_PATTERNS) + relativePatternSets).forEach { patterns ->
        patterns.forEach { pattern ->
            val match = pattern.regex.find(normalized) ?: return@forEach
            if (match.range.first != 0) return@forEach
            val date = pattern.resolveDate(match) ?: return@forEach
            val stripped = source.substring(match.value.length).trimStart()
            return stripped to formatTaskInputDate(date)
        }
    }

    return source to null
}

private data class TaskSheetInput(val text: String, val date: String, val pinned: Boolean)

private fun resolveTaskSheetInput(
    text: String,
    date: String,
    pinned: Boolean,
    t: Translations,
    currentTask: TaskSummary? = null
): TaskSheetInput {
    val trimmed = text.trim()
    if (currentTask != null && trimmed == currentTask.text.trim()) {
        return TaskSheetInput(currentTask.text, date, pinned)
    }
    val parsed = resolveTaskInput(trimmed, t, currentTask)
    return TaskSheetInput(
        text = parsed.text,
        date = parsed.dateFromInput ?: date,
        pinned = pinned || parsed.pinnedFromInput
    )
}

private fun resolveTaskInput(text: String, t: Translations, currentTask: TaskSummary? = null): ParsedTaskInput {
    var remaining = text.trim()
    var parsedDate: String? = null
    var pinnedFromInput = false
    var parsedPin = false
    var parsedDateValue = false

    repeat(2) {
        if (!parsedPin) {
            val (pinText, matchedPin) = parsePinPrefix(remaining, t)
            if (matchedPin) {
                remaining = pinText
                pinnedFromInput = true
                parsedPin = true
                return@repeat
            }
        }
        if (!parsedDateValue) {
            val (dateText, dateValue) = parseDateFromTaskInput(remaining, t)
            if (dateValue != null) {
                remaining = dateText
                parsedDate = dateValue
                parsedDateValue = true
                return@repeat
            }
        }
    }
    return if (currentTask != null) {
        val pinned = if (pinnedFromInput) true else currentTask.pinned
        ParsedTaskInput(
            text = if (remaining.isEmpty() && (parsedDate != null || pinnedFromInput)) currentTask.text else remaining,
            date = parsedDate ?: currentTask.date,
            dateFromInput = parsedDate,
            pinned = pinned,
            pinnedChanged = pinned != currentTask.pinned,
            pinnedFromInput = pinnedFromInput
        )
    } else {
        ParsedTaskInput(
            text = remaining,
            date = parsedDate ?: "",
            dateFromInput = parsedDate,
            pinned = pinnedFromInput,
            pinnedChanged = pinnedFromInput,
            pinnedFromInput = pinnedFromInput
        )
    }
}

@Composable
private fun resolveTaskListBackgroundColor(background: String?): Color {
    if (background == null) return MaterialTheme.colorScheme.surfaceDim
    return parseHexColor(background)
}

private fun dragAutoScrollSpeed(
    fingerInViewport: Float,
    viewportHeight: Float,
    edgeZone: Float,
    maxSpeed: Float,
    canScrollBackward: Boolean,
    canScrollForward: Boolean
): Float = when {
    fingerInViewport < edgeZone && canScrollBackward ->
        -maxSpeed * (1f - fingerInViewport.coerceAtLeast(0f) / edgeZone)
    fingerInViewport > viewportHeight - edgeZone && canScrollForward ->
        maxSpeed * (1f - (viewportHeight - fingerInViewport).coerceAtLeast(0f) / edgeZone)
    else -> 0f
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DetailScreenScaffold(
    title: String,
    onBack: (() -> Unit)?,
    titleContent: (@Composable () -> Unit)? = null,
    showTopBar: Boolean = true,
    topBarHeight: Dp = 64.dp,
    backgroundColor: Color? = null,
    contentBehindTopBar: Boolean = false,
    content: @Composable ColumnScope.() -> Unit
) {
    val t = LocalTranslations.current
    val resolvedBackgroundColor = backgroundColor ?: MaterialTheme.colorScheme.background
    Scaffold(
        contentWindowInsets = WindowInsets(0),
        topBar = if (showTopBar) {
            {
                CenterAlignedTopAppBar(
                    title = {
                        if (titleContent != null) {
                            titleContent()
                        } else {
                            Text(
                                text = title,
                                style = AppHeaderTitleTextStyle,
                                overflow = TextOverflow.Ellipsis,
                                maxLines = 1
                            )
                        }
                    },
                    navigationIcon = {
                        if (onBack != null) {
                            AppIconButton(
                                icon = Icons.AutoMirrored.Filled.ArrowBack,
                                contentDescription = t.t("common.back"),
                                onClick = onBack
                            )
                        }
                    },
                    expandedHeight = topBarHeight,
                    windowInsets = WindowInsets.safeDrawing.only(
                        WindowInsetsSides.Top + WindowInsetsSides.Horizontal
                    ),
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = Color.Transparent,
                        scrolledContainerColor = Color.Transparent,
                        navigationIconContentColor = MaterialTheme.colorScheme.onBackground,
                        titleContentColor = MaterialTheme.colorScheme.onBackground
                    )
                )
            }
        } else {
            {}
        },
        containerColor = resolvedBackgroundColor,
        contentColor = MaterialTheme.colorScheme.onBackground
    ) { innerPadding ->
        Box(
            Modifier
                .fillMaxSize()
                .then(
                    if (contentBehindTopBar) {
                        Modifier
                    } else {
                        Modifier
                            .padding(innerPadding)
                            .windowInsetsPadding(
                                WindowInsets.safeDrawing.only(
                                    if (showTopBar) {
                                        WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal
                                    } else {
                                        WindowInsetsSides.Top + WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal
                                    }
                                )
                            )
                            .imePadding()
                    }
                )
                .background(resolvedBackgroundColor)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
            ) {
                content()
            }
        }
    }
}


@Composable
private fun ScreenScaffold(
    title: String,
    content: @Composable ColumnScope.() -> Unit
) {
    val t = LocalTranslations.current
    Box(
        Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surfaceDim)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 40.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Surface(
                modifier = Modifier
                    .widthIn(max = 544.dp)
                    .fillMaxWidth(),
                shape = RoundedCornerShape(24.dp),
                color = MaterialTheme.colorScheme.surfaceContainer,
                contentColor = MaterialTheme.colorScheme.onSurface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Column(modifier = Modifier.padding(24.dp)) {
                    Text(
                        title,
                        style = AppPageTitleTextStyle,
                        textAlign = TextAlign.Center,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 24.dp)
                            .semantics { heading() }
                    )
                    content()
                }
            }
            Text(
                t.t("copyright"),
                style = AppCaptionRegularTextStyle,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 24.dp)
            )
        }
    }
}

@Composable
private fun AppAlert(message: String, isError: Boolean) {
    // 背景色付きリストの上でも不透明な面でコントラストを確保する
    val dark = isAppDarkTheme() && !LocalOnColoredBackground.current
    val background = when {
        isError && dark -> Color(0x33991B1B)
        isError -> Color(0xFFFEF2F2)
        dark -> Color(0x33064E3B)
        else -> Color(0xFFECFDF5)
    }
    val border = when {
        isError && dark -> Color(0x66991B1B)
        isError -> Color(0xFFFECACA)
        dark -> Color(0x66064E3B)
        else -> Color(0xFFA7F3D0)
    }
    val content = when {
        isError && dark -> Color(0xFFFEE2E2)
        isError -> Color(0xFF7F1D1D)
        dark -> Color(0xFFD1FAE5)
        else -> Color(0xFF064E3B)
    }
    Text(
        message,
        style = AppBodySmallTextStyle,
        color = content,
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(background)
            .border(1.dp, border, RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 8.dp)
    )
}

@Composable
private fun AuthView(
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
    ScreenScaffold(title = t.t("title")) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 24.dp),
            contentAlignment = Alignment.CenterEnd
        ) {
            Row(
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(MaterialTheme.colorScheme.surfaceContainer)
                    .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                    .clickable(role = Role.DropdownList) { showLanguageMenu = true }
                    .semantics { contentDescription = t.t("settings.language.title") }
                    .padding(horizontal = 14.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    supportedLanguages.firstOrNull { it.first == selectedLanguage }?.second ?: selectedLanguage,
                    style = AppBodySmallTextStyle,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Icon(
                    Icons.Default.KeyboardArrowDown,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurface,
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
        if (selectedScreen != AuthScreen.Reset) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 24.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(if (isAppDarkTheme()) MaterialTheme.colorScheme.surfaceContainer else MaterialTheme.colorScheme.surfaceDim)
                    .padding(4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf(
                    AuthScreen.SignIn to t.t("auth.tabs.signin"),
                    AuthScreen.SignUp to t.t("auth.tabs.signup")
                ).forEach { (screen, label) ->
                    val isSelected = selectedScreen == screen
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 40.dp)
                            .then(
                                if (isSelected) {
                                    Modifier.shadow(1.dp, RoundedCornerShape(8.dp))
                                } else {
                                    Modifier
                                }
                            )
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (isSelected) MaterialTheme.colorScheme.surfaceContainer else Color.Transparent)
                            .clickable(role = Role.Tab) { showScreen(screen) }
                            .semantics { selected = isSelected },
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            label,
                            style = AppButtonTextStyle,
                            color = if (isSelected) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant
                        )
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
            contentDescription = label,
            keyboardOptions = KeyboardOptions(
                keyboardType = if (password) KeyboardType.Password else KeyboardType.Email,
                imeAction = imeAction
            ),
            keyboardActions = KeyboardActions(
                onDone = onImeAction?.let { action -> { action() } }
            ),
            modifier = Modifier.semantics { this.contentType = contentType }
        )
        if (error != null) {
            Text(
                error,
                style = AppCaptionRegularTextStyle,
                color = MaterialTheme.colorScheme.error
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

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        AuthTextField(
            value = email,
            onValueChange = {
                onEmailChange(it)
                emailError = null
                errorMessage = null
            },
            label = t.t("auth.form.email"),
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
            contentType = ContentType.Password,
            password = true,
            enabled = !isLoading,
            error = passwordError
        )
        AuthMessages(listOf(errorMessage))
        if (!isOnline) ConnectionRequiredNote()
        AppButton(
            text = if (isLoading) t.t("auth.button.signingIn") else t.t("auth.button.signin"),
            onClick = {
                emailError = validateEmailField(t, email.trim())
                passwordError = validatePasswordField(t, password, requireLength = false)
                if (emailError != null || passwordError != null) {
                    return@AppButton
                }
                isLoading = true
                errorMessage = null
                scope.launch {
                    errorMessage = runAuthRequest(t, "sign_in_timeout") {
                        Firebase.auth.signInWithEmailAndPassword(email.trim(), password).await()
                    }
                    if (errorMessage == null) log(FirebaseAnalytics.Event.LOGIN) { putString(FirebaseAnalytics.Param.METHOD, "email") }
                    isLoading = false
                }
            },
            enabled = !isLoading && isOnline,
            modifier = Modifier.fillMaxWidth()
        )
        AppButton(
            text = t.t("auth.button.forgotPassword"),
            onClick = onShowReset,
            style = AppButtonStyle.Secondary,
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

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        AuthTextField(
            value = email,
            onValueChange = {
                onEmailChange(it)
                emailError = null
                errorMessage = null
            },
            label = t.t("auth.form.email"),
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
            contentType = ContentType.NewPassword,
            password = true,
            enabled = !isLoading,
            error = confirmPasswordError
        )
        AuthMessages(listOf(errorMessage))
        if (!isOnline) ConnectionRequiredNote()
        AppButton(
            text = if (isLoading) t.t("auth.button.signingUp") else t.t("auth.button.signup"),
            onClick = {
                val trimmedEmail = email.trim()
                emailError = validateEmailField(t, trimmedEmail, rejectBlockedDomain = true)
                passwordError = validatePasswordField(t, password, requireLength = true)
                confirmPasswordError = validateConfirmPasswordField(t, password, confirmPassword)
                if (emailError != null || passwordError != null || confirmPasswordError != null) {
                    return@AppButton
                }

                isLoading = true
                errorMessage = null
                scope.launch {
                    errorMessage = runAuthRequest(t) {
                        signUpWithInitialData(trimmedEmail, password, language, t.t("app.initialTaskListName"))
                    }
                    if (errorMessage == null) log(FirebaseAnalytics.Event.SIGN_UP) { putString(FirebaseAnalytics.Param.METHOD, "email") }
                    isLoading = false
                }
            },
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

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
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
                contentType = ContentType.Username + ContentType.EmailAddress,
                enabled = !isLoading,
                error = emailError
            )
            AuthMessages(listOf(errorMessage))
            if (!isOnline) ConnectionRequiredNote()
            AppButton(
                text = if (isLoading) t.t("auth.button.sending") else t.t("auth.button.sendResetEmail"),
                onClick = {
                    val trimmedEmail = email.trim()
                    emailError = validateEmailField(t, trimmedEmail)
                    if (emailError != null) {
                        return@AppButton
                    }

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
                },
                enabled = !isLoading && isOnline,
                modifier = Modifier.fillMaxWidth()
            )
        }
        AppButton(
            text = t.t("auth.button.backToSignIn"),
            onClick = onBackToSignIn,
            style = AppButtonStyle.Secondary,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CalendarScreen(
    navController: NavController? = null,
    userId: String?,
    selectedTaskListIdState: MutableState<String?>? = null,
    onOpenTaskList: (() -> Unit)? = null,
    showTopBar: Boolean = true,
    externalTaskListsState: OrderedTaskListsUiState<TaskListDetail>? = null,
    externalSettingsState: SettingsState? = null
) {
    val t = LocalTranslations.current
    val reduceMotion = LocalReduceMotion.current
    val settingsState = resolvedSettingsState(
        userId,
        externalSettingsState ?: rememberSettingsState(userId)
    )
    val haptic = rememberAppHapticFeedback(settingsState.hapticsEnabled)
    val calendarUiState = externalTaskListsState ?: rememberOrderedTaskListsState(userId, ::parseTaskListDetail)
    val calendarTaskLists = calendarUiState.taskLists
    val hasLoadError = calendarUiState.hasError
    var pendingCalendarTaskLists by remember(userId) { mutableStateOf<Map<String, List<TaskSummary>>>(emptyMap()) }
    var pendingCalendarHistories by remember(userId) { mutableStateOf<Map<String, List<String>>>(emptyMap()) }
    var calendarMutationRevisions by remember(userId) { mutableStateOf<Map<String, Int>>(emptyMap()) }
    var calendarMutationSequence by remember(userId) { mutableIntStateOf(0) }
    val calendarTasks = remember(calendarTaskLists, pendingCalendarTaskLists) {
        flattenCalendarTasks(calendarTaskLists.map { taskList ->
            taskList.copy(tasks = pendingCalendarTaskLists[taskList.id] ?: taskList.tasks)
        })
    }
    var settlingCalendarTasks by remember { mutableStateOf<Map<String, CalendarTask>>(emptyMap()) }
    val visibleCalendarTasks = remember(calendarTasks, settlingCalendarTasks) {
        if (settlingCalendarTasks.isEmpty()) {
            calendarTasks
        } else {
            (calendarTasks.filter { it.id !in settlingCalendarTasks } + settlingCalendarTasks.values)
                .sortedWith(calendarTaskComparator)
        }
    }
    var displayedMonth by remember { mutableStateOf(CalendarMonth.current()) }
    var selectedDateKey by remember { mutableStateOf<String?>(null) }
    var showAddTaskSheet by remember { mutableStateOf(false) }
    var addTaskError by remember { mutableStateOf<String?>(null) }
    var editingTask by remember { mutableStateOf<CalendarTask?>(null) }
    var reminderDraft by remember { mutableStateOf<ReminderDraft?>(null) }
    val reminderNotifications = rememberReminderNotificationState(userId)
    val listState = androidx.compose.foundation.lazy.rememberLazyListState()
    val scope = rememberCoroutineScope()

    fun setPendingCalendarTasks(
        values: Map<String, List<TaskSummary>>,
        histories: Map<String, List<String>> = emptyMap()
    ): Int {
        val revision = calendarMutationSequence + 1
        calendarMutationSequence = revision
        calendarMutationRevisions = calendarMutationRevisions + values.keys.associateWith { revision }
        pendingCalendarTaskLists = pendingCalendarTaskLists + values
        pendingCalendarHistories = pendingCalendarHistories + histories
        return revision
    }

    fun clearPendingCalendarTasks(taskListIds: Set<String>, revision: Int) {
        val ids = taskListIds.filter { calendarMutationRevisions[it] == revision }.toSet()
        if (ids.isEmpty()) return
        pendingCalendarTaskLists = pendingCalendarTaskLists.filterKeys { it !in ids }
        pendingCalendarHistories = pendingCalendarHistories.filterKeys { it !in ids }
        calendarMutationRevisions = calendarMutationRevisions.filterKeys { it !in ids }
    }

    // 楽観表示を積んでから書き込みを queue へ入れ、完了か失敗で同じ操作の楽観表示を外す
    fun commitCalendarMutation(
        pendingValues: Map<String, List<TaskSummary>>,
        histories: Map<String, List<String>>,
        operation: String,
        write: () -> com.google.android.gms.tasks.Task<Void>
    ) {
        val mutationRevision = setPendingCalendarTasks(pendingValues, histories)
        addTaskError = null
        TaskListMutationQueues.enqueueFor(
            pendingValues.keys.toList(),
            onIdle = { clearPendingCalendarTasks(pendingValues.keys, mutationRevision) },
            onError = { error ->
                clearPendingCalendarTasks(pendingValues.keys, mutationRevision)
                addTaskError = t.t("common.error")
                recordNonFatalException(operation, error)
            },
            block = write
        )
    }

    fun displayedTasks(taskList: TaskListDetail): List<TaskSummary> =
        (pendingCalendarTaskLists[taskList.id] ?: taskList.tasks)
            .sortedWith(taskOrderComparator)

    fun displayedHistory(taskList: TaskListDetail): List<String> =
        pendingCalendarHistories[taskList.id] ?: taskList.history

    val monthKey = displayedMonth.key
    val tasksInMonth = remember(visibleCalendarTasks, monthKey) {
        visibleCalendarTasks.filter { it.dateKey.isBlank() || it.dateKey.startsWith(monthKey) }
    }
    val languageTag = t.languageTag()
    val pinnedLabel = t.t("pages.tasklist.pinned")
    val noDateLabel = t.t("pages.tasklist.noDate")
    val calendarListItems = remember(tasksInMonth, languageTag, pinnedLabel, noDateLabel) {
        val pinned = tasksInMonth.filter { it.pinned }
        val dated = tasksInMonth.filter { !it.pinned && it.dateKey.isNotBlank() }.groupBy { it.dateKey }
        val undated = tasksInMonth.filter { !it.pinned && it.dateKey.isBlank() }
        buildList<CalendarListItem> {
            if (pinned.isNotEmpty()) {
                add(CalendarListItem.Header("header:pinned", pinnedLabel, isFirst = true))
                pinned.forEach { add(CalendarListItem.TaskRow(it, showDate = true)) }
            }
            dated.entries.forEachIndexed { index, (key, tasks) ->
                val label = formatDateForLocale(key, languageTag, "MMM d EEE")
                add(CalendarListItem.Header("header:date:$key", label, isFirst = pinned.isEmpty() && index == 0))
                tasks.forEach { add(CalendarListItem.TaskRow(it, showDate = false)) }
            }
            if (undated.isNotEmpty()) {
                add(
                    CalendarListItem.Header(
                        "header:noDate",
                        noDateLabel,
                        isFirst = pinned.isEmpty() && dated.isEmpty()
                    )
                )
                undated.forEach { add(CalendarListItem.TaskRow(it, showDate = false)) }
            }
        }
    }
    // 日付ごとのリスト色（重複なしで最大 3 色）
    val dotColorsByDate = remember(tasksInMonth) {
        tasksInMonth.filter { it.dateKey.isNotBlank() }
            .groupBy({ it.dateKey }, { it.taskListBackground })
            .mapValues { (_, colors) -> colors.distinct().take(3) }
    }

    val selectedDateLabel = remember(selectedDateKey, t.languageTag()) {
        selectedDateKey?.let { formatDateForLocale(it, t.languageTag(), "MMM d EEE") }.orEmpty()
    }

    var pendingScrollDateKey by remember { mutableStateOf<String?>(null) }

    suspend fun scrollToDateKey(dateKey: String) {
        val preferredIndex = calendarListItems.indexOfFirst {
            it is CalendarListItem.TaskRow && !it.task.pinned && it.task.dateKey == dateKey
        }
        val targetIndex = if (preferredIndex >= 0) {
            preferredIndex
        } else {
            calendarListItems.indexOfFirst { it is CalendarListItem.TaskRow && it.task.dateKey == dateKey }
        }
        if (targetIndex < 0) return
        val layoutInfo = listState.layoutInfo
        val itemInfo = layoutInfo.visibleItemsInfo.firstOrNull { it.index == targetIndex }
        val isFullyVisible = itemInfo != null &&
            itemInfo.offset >= layoutInfo.viewportStartOffset &&
            itemInfo.offset + itemInfo.size <= layoutInfo.viewportEndOffset
        if (!isFullyVisible) {
            listState.animateScrollToItem(targetIndex, -layoutInfo.viewportSize.height / 3)
        }
    }

    LaunchedEffect(displayedMonth, pendingScrollDateKey, calendarListItems) {
        val dateKey = pendingScrollDateKey ?: return@LaunchedEffect
        if (CalendarMonth.fromDateKey(dateKey) != displayedMonth) return@LaunchedEffect
        pendingScrollDateKey = null
        scrollToDateKey(dateKey)
    }

    fun selectDate(dateKey: String?) {
        if (selectedDateKey != dateKey) {
            haptic.performHapticFeedback(HapticFeedbackType.SegmentFrequentTick)
        }
        selectedDateKey = dateKey
        if (dateKey != null) {
            if (CalendarMonth.fromDateKey(dateKey) != displayedMonth) {
                pendingScrollDateKey = dateKey
            } else {
                scope.launch { scrollToDateKey(dateKey) }
            }
        }
    }

    fun openTaskList(taskListId: String) {
        if (selectedTaskListIdState != null) {
            selectedTaskListIdState.value = taskListId
            onOpenTaskList?.invoke()
        } else {
            navController?.navigate(AppRoute.TaskList.createRoute(taskListId))
        }
    }

    fun addCalendarTask(taskListId: String, text: String, pinned: Boolean, dateKey: String) {
        val trimmed = text.trim()
        val taskListIndex = calendarTaskLists.indexOfFirst { it.id == taskListId }
        if (!hasTaskContent(trimmed, dateKey, pinned) || taskListIndex < 0) return

        val taskList = calendarTaskLists[taskListIndex]
        val input = resolveTaskSheetInput(trimmed, dateKey, pinned, t)
        if (!hasTaskContent(input.text, input.date, input.pinned)) return
        val taskId = java.util.UUID.randomUUID().toString()
        val orderedTasks = displayedTasks(taskList)
        val insertedTask = TaskSummary(
            id = taskId,
            text = input.text,
            completed = false,
            date = input.date,
            order = 0.0,
            pinned = input.pinned
        )
        val nextTasks = normalizeTasks(
            insertTask(orderedTasks, insertedTask, settingsState.taskInsertPosition),
            settingsState.autoSort
        )
        val nextHistory = buildHistory(input.text, displayedHistory(taskList))
        val updates = buildTaskUpdateData(orderedTasks, nextTasks) + mapOf("history" to nextHistory)
        showAddTaskSheet = false
        haptic.performHapticFeedback(HapticFeedbackType.ContextClick)
        logAppEvent("task_add") { putBoolean("has_date", input.date.isNotEmpty()) }
        commitCalendarMutation(
            mapOf(taskList.id to nextTasks),
            mapOf(taskList.id to nextHistory),
            "calendar_task_add"
        ) {
            Firebase.firestore.collection("taskLists").document(taskList.id).update(updates)
        }
    }

    fun updateCalendarTask(
        task: CalendarTask,
        logFields: String,
        historyBuilder: ((TaskListDetail, TaskSummary) -> List<String>)? = null,
        transform: (TaskSummary) -> TaskSummary
    ) {
        val taskList = calendarTaskLists.firstOrNull { it.id == task.taskListId } ?: return
        val currentTask = displayedTasks(taskList).firstOrNull { it.id == task.taskId } ?: return
        val orderedTasks = displayedTasks(taskList)
        val nextTasks = normalizeTasks(
            orderedTasks.map { if (it.id == task.taskId) transform(it) else it },
            settingsState.autoSort
        )
        val nextHistory = historyBuilder?.invoke(taskList, currentTask)
        val updates = buildTaskUpdateData(orderedTasks, nextTasks) +
            (nextHistory?.let { mapOf("history" to it) } ?: emptyMap())
        logAppEvent("task_update") { putString("fields", logFields) }
        commitCalendarMutation(
            mapOf(taskList.id to nextTasks),
            nextHistory?.let { mapOf(taskList.id to it) } ?: emptyMap(),
            "calendar_task_update"
        ) {
            Firebase.firestore.collection("taskLists").document(taskList.id).update(updates)
        }
    }

    fun completeCalendarTask(task: CalendarTask) {
        if (task.completed) return
        haptic.performHapticFeedback(HapticFeedbackType.ToggleOn)
        settlingCalendarTasks = settlingCalendarTasks + (task.id to task.copy(completed = true))
        updateCalendarTask(task, "completed") { it.copy(completed = true) }
        scope.launch {
            delay(CompletionSettleMillis)
            settlingCalendarTasks = settlingCalendarTasks - task.id
        }
    }

    fun saveCalendarTask(task: CalendarTask, taskListId: String, text: String, pinned: Boolean, dateKey: String) {
        val trimmed = text.trim()
        val sourceTaskList = calendarTaskLists.firstOrNull { it.id == task.taskListId } ?: return
        val currentTask = displayedTasks(sourceTaskList).firstOrNull { it.id == task.taskId } ?: return
        val input = resolveTaskSheetInput(trimmed, dateKey, pinned, t, currentTask)
        val nextText = input.text
        val textChanged = nextText != currentTask.text
        val dateChanged = input.date != currentTask.date
        val pinnedChanged = input.pinned != currentTask.pinned
        val isMove = taskListId != task.taskListId && hasTaskContent(nextText, input.date, input.pinned)
        if (!textChanged && !dateChanged && !pinnedChanged && !isMove) return
        val changedFields = buildList {
            if (textChanged) add("text")
            if (dateChanged) add("date")
            if (pinnedChanged) add("pinned")
            if (isMove) add("taskList")
        }.joinToString(",")
        if (!isMove) {
            updateCalendarTask(
                task,
                changedFields,
                historyBuilder = if (textChanged) {
                    { taskList, old -> buildHistory(nextText, displayedHistory(taskList), old.text) }
                } else {
                    null
                }
            ) { cur ->
                cur.copy(text = nextText, date = input.date, pinned = input.pinned)
            }
            return
        }

        val targetTaskList = calendarTaskLists.firstOrNull { it.id == taskListId } ?: return
        val orderedTargetTasks = displayedTasks(targetTaskList)
        val movedTask = currentTask.copy(text = nextText, date = input.date, pinned = input.pinned)
        val nextTargetTasks = normalizeTasks(
            insertTask(orderedTargetTasks, movedTask, settingsState.taskInsertPosition),
            settingsState.autoSort
        )
        val nextTargetHistory = buildHistory(nextText, displayedHistory(targetTaskList))
        val targetUpdates = buildTaskUpdateData(orderedTargetTasks, nextTargetTasks) +
            mapOf("history" to nextTargetHistory)
        val sourceUpdates = mapOf(
            "tasks.${task.taskId}" to FieldValue.delete(),
            "updatedAt" to nowMillis()
        )
        logAppEvent("task_update") { putString("fields", changedFields) }
        commitCalendarMutation(
            mapOf(
                sourceTaskList.id to displayedTasks(sourceTaskList).filterNot { it.id == task.taskId },
                targetTaskList.id to nextTargetTasks
            ),
            mapOf(targetTaskList.id to nextTargetHistory),
            "calendar_task_move"
        ) {
            val db = Firebase.firestore
            val batch = db.batch()
            batch.update(db.collection("taskLists").document(task.taskListId), sourceUpdates)
            batch.update(db.collection("taskLists").document(taskListId), targetUpdates)
            batch.commit()
        }
    }

    val defaultTaskListId = selectedTaskListIdState?.value
        ?.takeIf { id -> calendarTaskLists.any { it.id == id } }
        ?: calendarTaskLists.firstOrNull()?.id.orEmpty()
    val calendarBlock: @Composable () -> Unit = {
        Column(modifier = Modifier.fillMaxWidth()) {
            if (hasLoadError && calendarTaskLists.isNotEmpty()) {
                Text(
                    t.t("app.loadError"),
                    color = MaterialTheme.colorScheme.error,
                    style = AppBodySmallTextStyle,
                    modifier = Modifier.padding(bottom = 8.dp)
                )
            }
            AppMonthCalendar(
                month = displayedMonth,
                onMonthChange = {
                    displayedMonth = it
                    selectedDateKey = null
                },
                selectedDateKey = selectedDateKey,
                onSelectDate = { selectDate(it) },
                dotColorsByDate = dotColorsByDate
            )
            AppButton(
                text = if (selectedDateKey != null) {
                    "$selectedDateLabel · ${t.t("a11y.addTask")}"
                } else {
                    t.t("a11y.addTask")
                },
                onClick = {
                    addTaskError = null
                    showAddTaskSheet = true
                },
                style = AppButtonStyle.Tonal,
                enabled = calendarTaskLists.isNotEmpty(),
                icon = Icons.Default.Add,
                iconSize = AppIconMetrics.compactActionIconSize,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp)
            )
            addTaskError?.let { message ->
                Text(
                    message,
                    color = MaterialTheme.colorScheme.error,
                    style = AppBodySmallTextStyle,
                    modifier = Modifier.padding(top = 8.dp)
                )
            }
        }
    }

    fun LazyListScope.calendarTaskItems() {
        if (calendarListItems.isEmpty()) {
            item(key = "calendarEmpty") {
                if (calendarUiState.isLoading && calendarTaskLists.isEmpty()) {
                    TaskLoadingPlaceholder()
                } else if (hasLoadError) {
                    Text(t.t("app.loadError"), style = AppBodySmallTextStyle, color = MaterialTheme.colorScheme.error)
                } else {
                    TaskStateNotice(
                        icon = Icons.Filled.CalendarToday,
                        titleKey = if (calendarTaskLists.isEmpty()) "app.emptyState" else "app.calendarNoDatedTasks",
                        hintKey = if (calendarTaskLists.isEmpty()) "app.emptyStateHint" else "app.calendarEmptyHint"
                    )
                }
            }
            return
        }
        items(
            items = calendarListItems,
            key = { item ->
                when (item) {
                    is CalendarListItem.Header -> item.key
                    is CalendarListItem.TaskRow -> item.task.id
                }
            }
        ) { item ->
            val animModifier = if (reduceMotion) {
                Modifier
            } else {
                Modifier.animateItem(
                    fadeInSpec = tween(durationMillis = 240),
                    placementSpec = spring(
                        dampingRatio = Spring.DampingRatioNoBouncy,
                        stiffness = Spring.StiffnessMedium
                    ),
                    fadeOutSpec = tween(durationMillis = 120)
                )
            }
            when (item) {
                is CalendarListItem.Header -> Text(
                    item.title,
                    style = AppCaptionTextStyle,
                    color = mutedTextColor(),
                    modifier = Modifier
                        .fillMaxWidth()
                        .then(animModifier)
                        .padding(start = 48.dp, top = if (item.isFirst) 4.dp else 16.dp, bottom = 4.dp)
                        .semantics { heading() }
                )
                is CalendarListItem.TaskRow -> Box(modifier = Modifier.fillMaxWidth().then(animModifier)) {
                    CalendarTaskRow(
                        task = item.task,
                        showDate = item.showDate,
                        isHighlighted = selectedDateKey == item.task.dateKey && item.task.dateKey.isNotBlank(),
                        reduceMotion = reduceMotion,
                        onSelectDate = {
                            if (item.task.dateKey.isNotBlank()) selectDate(item.task.dateKey)
                        },
                        onOpenTaskList = { openTaskList(item.task.taskListId) },
                        onToggleComplete = { completeCalendarTask(item.task) },
                        onOpenActions = { editingTask = item.task }
                    )
                }
            }
        }
    }

    DetailScreenScaffold(
        title = t.t("app.calendar"),
        onBack = if (navController != null) ({ navController.navigateUp() }) else null,
        showTopBar = showTopBar,
        topBarHeight = 56.dp,
        backgroundColor = MaterialTheme.colorScheme.surfaceDim
    ) {
        BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
            val availableWidth = maxWidth
            val isTwoColumn = !showTopBar && availableWidth >= 720.dp
            if (showTopBar) {
                Column(modifier = Modifier.fillMaxSize()) {
                    Box(modifier = Modifier.padding(start = 16.dp, end = 16.dp, bottom = 8.dp)) {
                        calendarBlock()
                    }
                    LazyColumn(
                        state = listState,
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth(),
                        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp)
                    ) {
                        calendarTaskItems()
                    }
                }
            } else {
                Column(
                    modifier = Modifier
                        .widthIn(max = 1152.dp)
                        .fillMaxSize()
                        .align(Alignment.TopCenter)
                        .padding(start = 24.dp, end = 24.dp, top = 40.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .padding(bottom = 16.dp),
                        contentAlignment = Alignment.CenterStart
                    ) {
                        Text(
                            t.t("app.calendar"),
                            style = AppPageTitleTextStyle,
                            modifier = Modifier.semantics { heading() }
                        )
                    }
                    if (isTwoColumn) {
                        val asideWidth = (availableWidth - 48.dp - 48.dp - 320.dp).coerceIn(288.dp, 416.dp)
                        Row(
                            modifier = Modifier.fillMaxSize(),
                            horizontalArrangement = Arrangement.spacedBy(48.dp)
                        ) {
                            Column(
                                modifier = Modifier
                                    .width(asideWidth)
                                    .verticalScroll(rememberScrollState())
                            ) {
                                calendarBlock()
                            }
                            LazyColumn(
                                state = listState,
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxHeight(),
                                contentPadding = PaddingValues(bottom = 48.dp)
                            ) {
                                calendarTaskItems()
                            }
                        }
                    } else {
                        Box(modifier = Modifier.padding(bottom = 8.dp)) {
                            calendarBlock()
                        }
                        LazyColumn(
                            state = listState,
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxWidth(),
                            contentPadding = PaddingValues(top = 4.dp, bottom = 48.dp)
                        ) {
                            calendarTaskItems()
                        }
                    }
                }
            }
        }
    }

    if (showAddTaskSheet) {
        CalendarTaskSheet(
            title = t.t("a11y.addTask"),
            submitLabel = t.t("a11y.addTask"),
            taskLists = calendarTaskLists,
            initialTaskListId = defaultTaskListId,
            initialText = "",
            initialPinned = false,
            initialDateKey = selectedDateKey ?: formatTaskInputDate(Date()),
            onDismiss = { showAddTaskSheet = false },
            onSubmit = { taskListId, text, pinned, dateKey ->
                addCalendarTask(taskListId, text, pinned, dateKey)
            }
        )
    }

    editingTask?.let { task ->
        key(task.id) {
            CalendarTaskSheet(
                title = t.t("a11y.editTask"),
                isEditing = true,
                submitLabel = t.t("taskList.save"),
                taskLists = calendarTaskLists,
                initialTaskListId = task.taskListId,
                initialText = task.text,
                initialPinned = task.pinned,
                initialDateKey = task.dateKey,
                onDismiss = { editingTask = null },
                onSubmit = { taskListId, text, pinned, dateKey ->
                    haptic.performHapticFeedback(HapticFeedbackType.ContextClick)
                    saveCalendarTask(task, taskListId, text, pinned, dateKey)
                    editingTask = null
                },
                onAddReminder = if (userId != null) {
                    { draft ->
                        editingTask = null
                        reminderDraft = draft
                    }
                } else {
                    null
                }
            )
        }
    }

    reminderDraft?.let { draft ->
        ReminderDraftSheet(draft, calendarTaskLists, userId, settingsState, reminderNotifications) { reminderDraft = null }
    }

    ReminderNotificationErrorDialog(reminderNotifications)
}

@Composable
private fun CalendarTaskSheet(
    title: String,
    isEditing: Boolean = false,
    submitLabel: String,
    taskLists: List<TaskListDetail>,
    initialTaskListId: String,
    initialText: String,
    initialPinned: Boolean,
    initialDateKey: String?,
    onDismiss: () -> Unit,
    onSubmit: (taskListId: String, text: String, pinned: Boolean, dateKey: String) -> Unit,
    onAddReminder: ((ReminderDraft) -> Unit)? = null
) {
    val t = LocalTranslations.current
    var taskListId by remember {
        mutableStateOf(
            if (taskLists.any { it.id == initialTaskListId }) initialTaskListId
            else taskLists.firstOrNull()?.id.orEmpty()
        )
    }
    var text by remember { mutableStateOf(initialText) }
    var pinned by remember { mutableStateOf(initialPinned) }
    var dateKey by remember { mutableStateOf(initialDateKey?.takeIf { it.isNotBlank() }) }
    var month by remember { mutableStateOf(CalendarMonth.fromDateKey(dateKey) ?: CalendarMonth.current()) }
    val textFocusRequester = remember { FocusRequester() }
    val canSubmit = (isEditing || text.trim().isNotEmpty() || pinned || dateKey != null) && taskListId.isNotEmpty()

    fun submit() {
        if (!canSubmit) return
        onSubmit(taskListId, text.trim(), pinned, dateKey.orEmpty())
    }

    LaunchedEffect(isEditing) {
        if (!isEditing) textFocusRequester.requestFocus()
    }

    AppSheet(onDismissRequest = onDismiss, paneTitle = title) {
        AppSheetHeader(title = title, onClose = onDismiss)
        Column(
            modifier = Modifier
                .weight(1f, fill = false)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            AppSelectField(
                label = t.t("app.drawerTitle"),
                value = taskListId,
                options = taskLists.map { it.id to it.name },
                onSelect = { taskListId = it },
                modifier = Modifier.fillMaxWidth(),
                fallbackLabel = t.t("app.drawerTitle"),
                dotColor = { id -> taskLists.firstOrNull { it.id == id }?.background }
            )
            AppTextField(
                value = text,
                onValueChange = { text = it },
                placeholder = t.t("pages.tasklist.addTaskPlaceholder"),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { submit() }),
                modifier = Modifier.focusRequester(textFocusRequester)
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                AppButton(
                    t.t("pages.tasklist.clearDate"),
                    onClick = { dateKey = null },
                    style = AppButtonStyle.Ghost,
                    enabled = dateKey != null,
                    modifier = Modifier
                        .bleed(start = 12.dp)
                        .heightIn(min = 48.dp)
                )
                Spacer(Modifier.weight(1f))
                AppPinToggleButton(pinned = pinned, onToggle = { pinned = !pinned })
            }
            AppSheetCalendarSurface {
                AppMonthCalendar(
                    month = month,
                    onMonthChange = { month = it },
                    selectedDateKey = dateKey,
                    onSelectDate = { dateKey = it }
                )
            }
            if (isEditing && onAddReminder != null) {
                AppButton(
                    t.t("reminders.add"),
                    onClick = {
                        onAddReminder(
                            ReminderDraft(
                                text = text.trim(),
                                date = dateKey.orEmpty()
                            )
                        )
                    },
                    style = AppButtonStyle.Ghost,
                    icon = Icons.Outlined.Notifications,
                    modifier = Modifier.bleed(start = 12.dp)
                )
            }
        }
        AppButton(
            submitLabel,
            onClick = { submit() },
            enabled = canSubmit,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

private sealed interface CalendarListItem {
    data class Header(val key: String, val title: String, val isFirst: Boolean) : CalendarListItem
    data class TaskRow(val task: CalendarTask, val showDate: Boolean) : CalendarListItem
}

@Composable
private fun CalendarTaskRow(
    task: CalendarTask,
    showDate: Boolean,
    isHighlighted: Boolean,
    reduceMotion: Boolean,
    onSelectDate: () -> Unit,
    onOpenTaskList: () -> Unit,
    onToggleComplete: () -> Unit,
    onOpenActions: () -> Unit
) {
    val t = LocalTranslations.current
    val highlightColor by animateColorAsState(
        targetValue = if (isHighlighted) MaterialTheme.colorScheme.surfaceContainer else Color.Transparent,
        animationSpec = if (reduceMotion) snap() else tween(durationMillis = 180),
        label = "calendar task highlight"
    )
    val dateLabel = remember(task.dateKey, t.languageTag()) {
        task.dateKey.takeIf { it.isNotBlank() }?.let {
            formatDateForLocale(it, t.languageTag(), "MMM d EEE")
        }
    }
    val mutedText = mutedTextColor()
    val mutedIcon = mutedIconColor()
    val taskLabelFallback = task.text.ifBlank { dateLabel ?: t.t("pages.tasklist.noDate") }
    val completionFillColor by animateColorAsState(
        targetValue = if (task.completed) mutedIconColor() else Color.Transparent,
        animationSpec = if (reduceMotion) snap() else tween(durationMillis = 180),
        label = "calendarCompletionFill"
    )
    val completionBorderColor by animateColorAsState(
        targetValue = if (task.completed) Color.Transparent else mutedIcon,
        animationSpec = if (reduceMotion) snap() else tween(durationMillis = 180),
        label = "calendarCompletionBorder"
    )
    val calendarCompletionInteractionSource = remember { MutableInteractionSource() }
    val calendarCompletionPressScale = rememberPressScale(calendarCompletionInteractionSource, pressedScale = 0.78f)
    val metaTextStyle = AppCaptionRegularTextStyle
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(highlightColor, RoundedCornerShape(12.dp))
            .padding(vertical = 2.dp),
        verticalAlignment = Alignment.Top
    ) {
        Box(
            modifier = Modifier
                .size(48.dp)
                .clip(RoundedCornerShape(12.dp))
                .clickable(
                    interactionSource = calendarCompletionInteractionSource,
                    indication = LocalIndication.current,
                    role = Role.Checkbox,
                    onClick = onToggleComplete
                )
                .semantics {
                    contentDescription = taskLabelFallback
                    toggleableState = ToggleableState(task.completed)
                },
            contentAlignment = Alignment.Center
        ) {
            Box(
                Modifier
                    .size(TaskListDetailMetrics.completionDotSize)
                    .graphicsLayer {
                        scaleX = calendarCompletionPressScale
                        scaleY = calendarCompletionPressScale
                    }
                    .border(1.5.dp, completionBorderColor, CircleShape)
                    .background(completionFillColor, CircleShape)
            )
        }
        Column(
            modifier = Modifier
                .weight(1f)
                .heightIn(min = 48.dp)
                .padding(bottom = 8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(6.dp))
                    .then(
                        if (dateLabel != null) {
                            Modifier.clickable(onClick = onSelectDate)
                        } else {
                            Modifier
                        }
                    )
                    .padding(top = 12.dp),
                contentAlignment = Alignment.TopStart
            ) {
                StrikethroughText(
                    text = task.text,
                    style = TextStyle(
                        fontFamily = GenInterfaceJPBodyFontFamily,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Medium,
                        lineHeight = 24.sp
                    ),
                    color = if (task.completed) mutedTextColor() else MaterialTheme.colorScheme.onSurface,
                    strikeColor = mutedTextColor(),
                    isStruck = task.completed,
                    reduceMotion = reduceMotion
                )
            }
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                if (showDate && dateLabel != null) {
                    Text(
                        dateLabel,
                        style = metaTextStyle,
                        color = mutedText,
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .clickable(role = Role.Button, onClick = onSelectDate)
                            .heightIn(min = 24.dp)
                            .wrapContentHeight()
                    )
                }
                Row(
                    modifier = Modifier
                        .heightIn(min = 24.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .clickable(role = Role.Button, onClick = onOpenTaskList),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    AppListDot(task.taskListBackground)
                    Text(
                        task.taskListName,
                        style = metaTextStyle.copy(fontWeight = FontWeight.Medium),
                        color = mutedText,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
        Box(
            modifier = Modifier
                .size(48.dp)
                .clip(RoundedCornerShape(8.dp))
                .clickable(enabled = !task.completed, role = Role.Button, onClick = onOpenActions)
                .semantics { contentDescription = "${t.t("a11y.editTask")}, $taskLabelFallback" },
            contentAlignment = Alignment.Center
        ) {
            Icon(
                Icons.Outlined.Edit,
                contentDescription = null,
                tint = mutedIcon,
                modifier = Modifier.size(AppIconMetrics.compactActionIconSize)
            )
        }
    }
}

@Composable
private fun DragHandleIcon(modifier: Modifier = Modifier) {
    Icon(
        Icons.Default.DragIndicator,
        contentDescription = null,
        tint = mutedIconColor(),
        modifier = modifier.size(AppIconMetrics.compactActionIconSize)
    )
}

@Composable
private fun SidebarNavRow(
    icon: ImageVector,
    label: String,
    active: Boolean,
    onClick: () -> Unit,
    trailing: @Composable () -> Unit = {}
) {
    val color = when {
        active -> MaterialTheme.colorScheme.onSurface
        isAppDarkTheme() -> AppGray.g300
        else -> AppGray.g700
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 44.dp)
            .clip(RoundedCornerShape(10.dp))
            .background(if (active) rowActiveColor() else Color.Transparent)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics { if (active) selected = true }
            .padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(AppIconMetrics.compactActionIconSize))
        Text(
            label,
            style = AppRowTextStyle.copy(fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium),
            color = color,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f)
        )
        trailing()
    }
}

@Composable
private fun TaskListsScreen(
    navController: NavController?,
    userId: String?,
    selectedTaskListId: String? = null,
    onTaskListSelected: ((String) -> Unit)? = null,
    onOpenSettings: (() -> Unit)? = null,
    onOpenCalendar: (() -> Unit)? = null,
    onOpenReminders: (() -> Unit)? = null,
    calendarActive: Boolean = false,
    remindersActive: Boolean = false,
    settingsActive: Boolean = false,
    hapticsEnabled: Boolean = false,
    externalTaskListsState: OrderedTaskListsUiState<TaskListSummary>? = null
) {
    val isOnline = rememberIsOnline()
    val t = LocalTranslations.current
    val haptic = rememberAppHapticFeedback(hapticsEnabled)
    val reduceMotion = LocalReduceMotion.current
    val uiState =
        externalTaskListsState ?: rememberOrderedTaskListsState(userId, ::parseTaskListSummary)

    var showCreateDialog by remember { mutableStateOf(false) }
    var awaitingTaskListId by remember { mutableStateOf<Pair<String, Int>?>(null) }
    var createName by remember { mutableStateOf("") }
    var createBackground by remember { mutableStateOf<String?>(null) }

    var draggingTaskListId by remember { mutableStateOf<String?>(null) }
    var taskListDragOffset by remember { mutableFloatStateOf(0f) }
    var dragOrderedTaskLists by remember { mutableStateOf<List<TaskListSummary>?>(null) }
    var taskListItemHeights by remember { mutableStateOf<Map<String, Float>>(emptyMap()) }
    var taskListAutoScrollSpeed by remember { mutableFloatStateOf(0f) }
    val lazyListState = rememberLazyListState()
    val scope = rememberCoroutineScope()
    var showJoinDialog by remember { mutableStateOf(false) }
    var joinListInput by remember { mutableStateOf("") }
    var joiningList by remember { mutableStateOf(false) }
    var joinListError by remember { mutableStateOf<String?>(null) }
    var pendingTaskListOrder by remember { mutableStateOf<List<String>?>(null) }
    val taskListOrderMutationQueue = remember(userId) {
        TaskListMutationQueues.queueFor("taskListOrder:$userId")
    }
    var taskListOrderMutationRevision by remember(userId) { mutableIntStateOf(0) }
    var taskListDragStartIds by remember(userId) { mutableStateOf<List<String>>(emptyList()) }

    val pendingTaskListIds = pendingTaskListOrder
    val displayTaskLists = dragOrderedTaskLists ?: if (pendingTaskListIds == null) {
        uiState.taskLists
    } else {
        val summariesById = uiState.taskLists.associateBy { it.id }
        val pendingIdSet = pendingTaskListIds.toSet()
        pendingTaskListIds.mapNotNull { summariesById[it] } +
            uiState.taskLists.filter { it.id !in pendingIdSet }
    }
    val density = LocalDensity.current

    fun navigate(route: String, handler: (() -> Unit)?) {
        if (handler != null) handler() else navController?.navigate(route)
    }

    fun openTaskList(taskListId: String) {
        navigate(AppRoute.TaskList.createRoute(taskListId), onTaskListSelected?.let { select -> { select(taskListId) } })
    }

    fun checkTaskListSwap() {
        val ordered = dragOrderedTaskLists?.toMutableList() ?: return
        val draggingId = draggingTaskListId ?: return
        val currentIdx = ordered.indexOfFirst { it.id == draggingId }.takeIf { it >= 0 } ?: return
        val currentHeight = taskListItemHeights[draggingId] ?: return

        if (currentIdx + 1 < ordered.size) {
            val nextId = ordered[currentIdx + 1].id
            val nextHeight = taskListItemHeights[nextId] ?: currentHeight
            val threshold = currentHeight / 2 + nextHeight / 2
            if (taskListDragOffset > threshold) {
                ordered[currentIdx] = ordered[currentIdx + 1].also { ordered[currentIdx + 1] = ordered[currentIdx] }
                dragOrderedTaskLists = ordered.toList()
                taskListDragOffset -= nextHeight
                haptic.performReorderFeedback()
                return
            }
        }

        if (currentIdx > 0) {
            val prevId = ordered[currentIdx - 1].id
            val prevHeight = taskListItemHeights[prevId] ?: currentHeight
            val threshold = prevHeight / 2 + currentHeight / 2
            if (taskListDragOffset < -threshold) {
                ordered[currentIdx] = ordered[currentIdx - 1].also { ordered[currentIdx - 1] = ordered[currentIdx] }
                dragOrderedTaskLists = ordered.toList()
                taskListDragOffset += prevHeight
                haptic.performReorderFeedback()
            }
        }
    }

    fun commitTaskListOrder(ids: List<String>) {
        val uid = Firebase.auth.currentUser?.uid ?: return
        val mutationRevision = taskListOrderMutationRevision + 1
        taskListOrderMutationRevision = mutationRevision
        logAppEvent("task_list_reorder")
        val updates = mutableMapOf<String, Any>("updatedAt" to nowMillis())
        ids.forEachIndexed { i, id -> updates["$id.order"] = (i + 1).toDouble() }
        pendingTaskListOrder = ids
        taskListOrderMutationQueue.enqueue(
            onIdle = {
                if (taskListOrderMutationRevision == mutationRevision) pendingTaskListOrder = null
            },
            onError = { error ->
                recordNonFatalException("task_list_order_update", error)
            }
        ) {
            Firebase.firestore.collection("taskListOrder").document(uid).update(updates)
        }
    }

    fun moveTaskListBy(taskListId: String, delta: Int): Boolean {
        val ordered = displayTaskLists.toMutableList()
        val index = ordered.indexOfFirst { it.id == taskListId }
        val target = index + delta
        if (index < 0 || target < 0 || target > ordered.lastIndex) return false
        val item = ordered.removeAt(index)
        ordered.add(target, item)
        haptic.performReorderFeedback()
        commitTaskListOrder(ordered.map { it.id })
        return true
    }

    LaunchedEffect(draggingTaskListId) {
        if (draggingTaskListId == null) return@LaunchedEffect
        while (draggingTaskListId != null) {
            if (taskListAutoScrollSpeed != 0f) {
                val scrolled = lazyListState.scrollBy(taskListAutoScrollSpeed)
                if (scrolled != 0f) {
                    taskListDragOffset += scrolled
                    taskListItemHeights = lazyListState.layoutInfo.visibleItemsInfo
                        .filter { it.key is String }
                        .associate { (it.key as String) to it.size.toFloat() }
                    checkTaskListSwap()
                }
            }
            delay(16L)
        }
    }

    val currentTaskLists by rememberUpdatedState(displayTaskLists)
    val currentCheckTaskListSwap by rememberUpdatedState({ checkTaskListSwap() })
    val currentCommitTaskListOrder by rememberUpdatedState({ ids: List<String> -> commitTaskListOrder(ids) })
    val currentHaptic by rememberUpdatedState(haptic)
    val currentDensity by rememberUpdatedState(density)

    val mutedText = mutedTextColor()
    val rowActive = rowActiveColor()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surfaceContainer)
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .padding(start = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                modifier = Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Image(
                    painter = painterResource(R.drawable.brand_logo),
                    contentDescription = null,
                    modifier = Modifier.size(24.dp)
                )
                Text(
                    t.t("title"),
                    style = TextStyle(
                        fontFamily = GenInterfaceJPDisplayFontFamily,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        lineHeight = 28.sp,
                        letterSpacing = 0.18.sp
                    ),
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    modifier = Modifier.semantics { heading() }
                )
            }
            AppIconButton(
                icon = Icons.Outlined.Settings,
                contentDescription = t.t("settings.title"),
                onClick = { navigate(AppRoute.Settings.route, onOpenSettings) },
                iconSize = AppIconMetrics.headerActionIconSize,
                tint = if (settingsActive) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier
                    .clip(RoundedCornerShape(12.dp))
                    .background(if (settingsActive) rowActive else Color.Transparent)
            )
        }

        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            SidebarNavRow(
                icon = Icons.Default.CalendarToday,
                label = t.t("app.calendar"),
                active = calendarActive,
                onClick = { navigate(AppRoute.Calendar.createRoute(), onOpenCalendar) }
            ) {
                TodayDateText()
            }
            SidebarNavRow(
                icon = Icons.Outlined.Notifications,
                label = t.t("reminders.title"),
                active = remindersActive,
                onClick = { navigate(AppRoute.Reminders.route, onOpenReminders) }
            )
        }

        LazyColumn(
            state = lazyListState,
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
        ) {
            item(key = 1, contentType = "label") {
                Text(
                    t.t("app.drawerTitle"),
                    style = AppCaptionTextStyle,
                    color = mutedText,
                    modifier = Modifier
                        .padding(start = 12.dp, end = 12.dp, top = 8.dp, bottom = 4.dp)
                        .semantics { heading() }
                )
            }
            if (uiState.hasError && displayTaskLists.isNotEmpty()) {
                item(key = 2, contentType = "error") {
                    Text(
                        t.t("app.loadError"),
                        color = MaterialTheme.colorScheme.error,
                        style = AppBodySmallTextStyle,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                    )
                }
            }
            when {
                uiState.isLoading -> {
                    item(key = 3, contentType = "loading") {
                        TaskLoadingPlaceholder()
                    }
                }
                displayTaskLists.isEmpty() -> {
                    item(key = 3, contentType = "empty") {
                        if (uiState.hasError) {
                            Text(t.t("app.loadError"), color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(12.dp))
                        } else {
                            TaskStateNotice(
                                icon = Icons.Filled.Menu,
                                titleKey = "app.emptyState",
                                hintKey = "app.emptyStateHint",
                                color = mutedText
                            )
                        }
                    }
                }
                else -> {
                    itemsIndexed(
                        items = displayTaskLists,
                        key = { _, taskList -> taskList.id },
                        contentType = { _, _ -> "taskList" }
                    ) { taskListIndex, taskList ->
                        val isDragged = draggingTaskListId == taskList.id
                        val isSelected = selectedTaskListId == taskList.id
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .offset { IntOffset(0, if (isDragged) taskListDragOffset.toInt() else 0) }
                                .zIndex(if (isDragged) 1f else 0f)
                                .alpha(if (isDragged) 0.5f else 1f)
                                .graphicsLayer {
                                    scaleX = if (isDragged && !reduceMotion) 1.03f else 1f
                                    scaleY = if (isDragged && !reduceMotion) 1.03f else 1f
                                }
                                .then(if (!isDragged && !reduceMotion) Modifier.animateItem() else Modifier)
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (isSelected) rowActive else Color.Transparent),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 52.dp)
                                    .clickable(enabled = draggingTaskListId == null, role = Role.Button) {
                                        openTaskList(taskList.id)
                                    }
                                    .semantics { if (isSelected) selected = true }
                                    .padding(start = 12.dp, top = 6.dp, bottom = 6.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(Modifier.width(20.dp), contentAlignment = Alignment.Center) {
                                    AppListDot(taskList.background)
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        taskList.name,
                                        style = AppRowTextStyle.copy(
                                            fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Medium
                                        ),
                                        color = MaterialTheme.colorScheme.onSurface,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    RollingCountText(
                                        label = remainingCountLabel(t, taskList.remainingTaskCount),
                                        count = taskList.remainingTaskCount,
                                        style = AppCaptionRegularTextStyle,
                                        color = mutedText
                                    )
                                }
                            }
                            Box(
                                modifier = Modifier
                                    .width(40.dp)
                                    .height(44.dp)
                                    .pointerInput(taskList.id) {
                                        detectDragGestures(
                                            onDragStart = { _ ->
                                                currentHaptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                                draggingTaskListId = taskList.id
                                                taskListDragStartIds = currentTaskLists.map { it.id }
                                                dragOrderedTaskLists = currentTaskLists
                                                taskListItemHeights = lazyListState.layoutInfo.visibleItemsInfo
                                                    .filter { it.key is String }
                                                    .associate { (it.key as String) to it.size.toFloat() }
                                                taskListDragOffset = 0f
                                            },
                                            onDragEnd = {
                                                taskListAutoScrollSpeed = 0f
                                                val ordered = dragOrderedTaskLists
                                                if (ordered != null && ordered.map { it.id } != taskListDragStartIds) {
                                                    currentCommitTaskListOrder(ordered.map { it.id })
                                                }
                                                dragOrderedTaskLists = null
                                                taskListDragStartIds = emptyList()
                                                draggingTaskListId = null
                                                taskListDragOffset = 0f
                                            },
                                            onDragCancel = {
                                                if (draggingTaskListId == taskList.id) {
                                                    taskListAutoScrollSpeed = 0f
                                                    draggingTaskListId = null
                                                    dragOrderedTaskLists = null
                                                    taskListDragStartIds = emptyList()
                                                    taskListDragOffset = 0f
                                                }
                                            },
                                            onDrag = { change, dragAmount ->
                                                change.consume()
                                                taskListDragOffset += dragAmount.y
                                                currentCheckTaskListSwap()

                                                val viewportHeight = lazyListState.layoutInfo.viewportSize.height.toFloat()
                                                val edgeZone = with(currentDensity) { 80.dp.toPx() }
                                                val maxSpeed = with(currentDensity) { 8.dp.toPx() }
                                                val draggedItemInfo = lazyListState.layoutInfo.visibleItemsInfo
                                                    .firstOrNull { it.key == draggingTaskListId }
                                                val fingerInViewport = if (draggedItemInfo != null) {
                                                    draggedItemInfo.offset + draggedItemInfo.size / 2 + taskListDragOffset
                                                } else {
                                                    viewportHeight / 2
                                                }
                                                taskListAutoScrollSpeed = dragAutoScrollSpeed(
                                                    fingerInViewport,
                                                    viewportHeight,
                                                    edgeZone,
                                                    maxSpeed,
                                                    lazyListState.canScrollBackward,
                                                    lazyListState.canScrollForward
                                                )
                                            }
                                        )
                                    }
                                    .onPreviewKeyEvent { event ->
                                        if (event.type != KeyEventType.KeyDown || !event.isAltPressed) {
                                            return@onPreviewKeyEvent false
                                        }
                                        when (event.key) {
                                            Key.DirectionUp -> moveTaskListBy(taskList.id, -1)
                                            Key.DirectionDown -> moveTaskListBy(taskList.id, 1)
                                            else -> false
                                        }
                                    }
                                    .focusable()
                                    .semantics {
                                        contentDescription = t.t("app.dragHint")
                                        customActions = buildList {
                                            if (taskListIndex > 0) {
                                                add(CustomAccessibilityAction(t.t("a11y.moveUp")) { moveTaskListBy(taskList.id, -1) })
                                            }
                                            if (taskListIndex < displayTaskLists.lastIndex) {
                                                add(CustomAccessibilityAction(t.t("a11y.moveDown")) { moveTaskListBy(taskList.id, 1) })
                                            }
                                        }
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                DragHandleIcon()
                            }
                        }
                    }
                }
            }
            item(key = 4, contentType = "actions") {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    AppButton(
                        t.t("app.createNew"),
                        onClick = {
                            createName = ""
                            createBackground = null
                            showCreateDialog = true
                        },
                        style = AppButtonStyle.Tonal,
                        icon = Icons.Default.Add,
                        modifier = Modifier.weight(1f)
                    )
                    AppButton(
                        t.t("app.joinList"),
                        onClick = {
                            joinListInput = ""
                            joinListError = null
                            showJoinDialog = true
                        },
                        style = AppButtonStyle.Tonal,
                        icon = Icons.Default.Link,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }

    LaunchedEffect(uiState.taskLists, calendarActive, remindersActive, settingsActive) {
        if (onTaskListSelected == null || uiState.taskLists.isEmpty() ||
            calendarActive || remindersActive || settingsActive
        ) {
            return@LaunchedEffect
        }

        if (selectedTaskListId != null && uiState.taskLists.any { it.id == selectedTaskListId }) {
            return@LaunchedEffect
        }

        onTaskListSelected(uiState.taskLists.first().id)
    }

    fun createTaskList() {
        val trimmed = createName.trim()
        if (trimmed.isNotEmpty()) {
            val uid = Firebase.auth.currentUser?.uid ?: return
            val db = Firebase.firestore
            val taskListId = db.collection("taskLists").document().id
            val now = nowMillis()
            val background = createBackground
            scope.launch {
                try {
                    val taskListOrderRef = db.collection("taskListOrder").document(uid)
                    val taskListOrderSnapshot = try {
                        cacheFirstDocument(taskListOrderRef)
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        SyncFailureState.report()
                        throw e
                    }
                    val batch = db.batch().apply {
                        setNewTaskList(db, uid, taskListId, trimmed, background, now)
                        appendToTaskListOrder(taskListOrderRef, taskListOrderSnapshot.data, taskListId, now)
                    }
                    commitReportingFailure(batch)
                    logAppEvent("task_list_create")
                    awaitingTaskListId = taskListId to SyncFailureState.failureRevision
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    recordNonFatalException("task_list_create", e)
                }
            }
            showCreateDialog = false
        }
    }

    LaunchedEffect(uiState.taskLists, awaitingTaskListId, SyncFailureState.failureRevision) {
        val (taskListId, failureRevision) = awaitingTaskListId ?: return@LaunchedEffect
        if (uiState.taskLists.any { it.id == taskListId }) {
            awaitingTaskListId = null
            openTaskList(taskListId)
        } else if (SyncFailureState.failureRevision != failureRevision) {
            awaitingTaskListId = null
        }
    }

    fun joinTaskList() {
        if (!isOnline || joiningList) return
        scope.launch {
            val code = normalizedShareCodeInput(joinListInput)
            if (code == null) {
                joinListError = t.t("pages.sharecode.notFound")
                return@launch
            }
            joiningList = true
            joinListError = null
            try {
                val taskListId = fetchTaskListIdByShareCode(code)
                if (taskListId == null) {
                    joinListError = t.t("pages.sharecode.notFound")
                    return@launch
                }
                if (uiState.taskLists.any { it.id == taskListId }) {
                    showJoinDialog = false
                    openTaskList(taskListId)
                    return@launch
                }
                addSharedTaskListToOrder(taskListId, code)
                logAppEvent("share_code_join")
                showJoinDialog = false
                openTaskList(taskListId)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                joinListError = localizeJoinListError(t, e)
            } finally {
                joiningList = false
            }
        }
    }

    if (showCreateDialog) {
        val canCreate = createName.trim().isNotEmpty()
        AppSheet(
            onDismissRequest = { showCreateDialog = false },
            paneTitle = t.t("app.createTaskList")
        ) {
            AppSheetHeader(title = t.t("app.createTaskList"), onClose = { showCreateDialog = false })
            Column(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                AppDialogField(t.t("app.taskListName")) {
                    AppTextField(
                        value = createName,
                        onValueChange = { createName = it },
                        placeholder = t.t("app.taskListNamePlaceholder"),
                        contentDescription = t.t("app.taskListName"),
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                        keyboardActions = KeyboardActions(onDone = { createTaskList() })
                    )
                }
                AppColorPicker(selected = createBackground) { createBackground = it }
            }
            AppButton(
                t.t("app.create"),
                onClick = { createTaskList() },
                enabled = canCreate,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }

    if (showJoinDialog) {
        val canJoin = joinListInput.trim().isNotEmpty() && !joiningList && isOnline
        AppSheet(
            onDismissRequest = { if (!joiningList) showJoinDialog = false },
            paneTitle = t.t("app.joinListTitle")
        ) {
            AppSheetHeader(
                title = t.t("app.joinListTitle"),
                closeEnabled = !joiningList,
                onClose = { showJoinDialog = false }
            )
            Column(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Text(
                    t.t("app.joinListDescription"),
                    style = AppBodySmallTextStyle,
                    color = mutedTextColor()
                )
                joinListError?.let { error ->
                    Text(error, color = MaterialTheme.colorScheme.error, style = AppBodySmallTextStyle)
                }
                AppDialogField(t.t("taskList.shareCode")) {
                    AppTextField(
                        value = joinListInput,
                        onValueChange = { joinListInput = it; joinListError = null },
                        placeholder = t.t("app.shareCodePlaceholder"),
                        contentDescription = t.t("taskList.shareCode"),
                        keyboardOptions = KeyboardOptions(
                            capitalization = KeyboardCapitalization.Characters,
                            imeAction = ImeAction.Done
                        ),
                        keyboardActions = KeyboardActions(onDone = { joinTaskList() })
                    )
                }
                if (!isOnline) ConnectionRequiredNote()
            }
            AppButton(
                if (joiningList) t.t("app.joining") else t.t("app.join"),
                onClick = { joinTaskList() },
                enabled = canJoin,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }

}

@Composable
private fun TabletRootScreen(
    userId: String?,
    settingsState: SettingsState,
    initialSelectedTaskListId: String?,
    onSelectedTaskListHandled: () -> Unit,
    remindersRequested: Boolean,
    onRemindersRequestHandled: () -> Unit
) {
    val selectedTaskListState = rememberSaveable { mutableStateOf<String?>(null) }
    var selectedPane by rememberSaveable { mutableStateOf(TabletPane.TaskList) }
    var hasAppliedStartupPane by rememberSaveable { mutableStateOf(false) }
    val sharedTaskListsState = rememberOrderedTaskListsState(userId, ::parseTaskListDetail)
    val sharedSummariesState = remember(sharedTaskListsState) {
        OrderedTaskListsUiState(
            taskLists = sharedTaskListsState.taskLists.map { it.toSummary() },
            isLoading = sharedTaskListsState.isLoading,
            hasError = sharedTaskListsState.hasError
        )
    }

    LaunchedEffect(settingsState.isStartupPending) {
        if (hasAppliedStartupPane || settingsState.isStartupPending) return@LaunchedEffect
        hasAppliedStartupPane = true
        if (settingsState.startupView == "calendar") {
            selectedPane = TabletPane.Calendar
        }
    }

    LaunchedEffect(initialSelectedTaskListId) {
        val taskListId = initialSelectedTaskListId ?: return@LaunchedEffect
        selectedTaskListState.value = taskListId
        selectedPane = TabletPane.TaskList
        hasAppliedStartupPane = true
        onSelectedTaskListHandled()
    }

    LaunchedEffect(remindersRequested) {
        if (!remindersRequested) return@LaunchedEffect
        selectedPane = TabletPane.Reminders
        hasAppliedStartupPane = true
        onRemindersRequestHandled()
    }

    Row(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        Box(
            modifier = Modifier
                .fillMaxHeight()
                .width(360.dp)
        ) {
            TaskListsScreen(
                navController = null,
                userId = userId,
                selectedTaskListId = selectedTaskListState.value.takeIf { selectedPane == TabletPane.TaskList },
                calendarActive = selectedPane == TabletPane.Calendar,
                remindersActive = selectedPane == TabletPane.Reminders,
                settingsActive = selectedPane == TabletPane.Settings,
                onTaskListSelected = { taskListId ->
                    selectedTaskListState.value = taskListId
                    selectedPane = TabletPane.TaskList
                },
                onOpenSettings = {
                    selectedPane = TabletPane.Settings
                },
                onOpenCalendar = {
                    selectedPane = TabletPane.Calendar
                },
                onOpenReminders = {
                    selectedPane = TabletPane.Reminders
                },
                hapticsEnabled = settingsState.hapticsEnabled,
                externalTaskListsState = sharedSummariesState
            )
        }

        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight()
        ) {
            if (selectedPane == TabletPane.Settings) {
                SettingsView(
                    showTopBar = false,
                    externalSettingsState = settingsState
                )
            } else if (selectedPane == TabletPane.Reminders) {
                RemindersScreen(
                    navController = null,
                    userId = userId,
                    settingsState = settingsState,
                    externalTaskListsState = sharedTaskListsState
                )
            } else if (selectedPane == TabletPane.Calendar) {
                CalendarScreen(
                    userId = userId,
                    selectedTaskListIdState = selectedTaskListState,
                    onOpenTaskList = {
                        selectedPane = TabletPane.TaskList
                    },
                    showTopBar = false,
                    externalTaskListsState = sharedTaskListsState,
                    externalSettingsState = settingsState
                )
            } else {
                TaskListDetailPagerScreen(
                    navController = null,
                    userId = userId,
                    selectedTaskListIdState = selectedTaskListState,
                    showTopBar = false,
                    onEmpty = { selectedTaskListState.value = null },
                    externalTaskListsState = sharedTaskListsState,
                    externalSettingsState = settingsState
                )
            }
        }
    }
}

@Composable
private fun TaskListDetailPagerScreen(
    navController: NavController?,
    userId: String?,
    initialTaskListId: String = "__initial__",
    selectedTaskListIdState: MutableState<String?>? = null,
    showTopBar: Boolean = true,
    onEmpty: (() -> Unit)? = if (navController != null) ({ navController.navigateUp() }) else null,
    externalTaskListsState: OrderedTaskListsUiState<TaskListDetail>? = null,
    externalSettingsState: SettingsState? = null
) {
    val t = LocalTranslations.current
    val uiState = externalTaskListsState ?: rememberOrderedTaskListsState(userId, ::parseTaskListDetail)
    val settingsState = resolvedSettingsState(
        userId,
        externalSettingsState ?: rememberSettingsState(userId)
    )
    var internalSelectedTaskListId by rememberSaveable(initialTaskListId) {
        mutableStateOf(initialTaskListId)
    }
    var reminderDraft by remember { mutableStateOf<ReminderDraft?>(null) }
    val reminderNotifications = rememberReminderNotificationState(userId)

    val selectedTaskListId = selectedTaskListIdState?.value ?: internalSelectedTaskListId

    fun updateSelectedTaskListId(value: String?) {
        if (selectedTaskListIdState != null) {
            selectedTaskListIdState.value = value
        } else {
            internalSelectedTaskListId = value.orEmpty()
        }
    }

    fun resolveSelectedTaskListId(taskLists: List<TaskListDetail>): String? {
        if (taskLists.isEmpty()) {
            return null
        }
        if (taskLists.any { it.id == selectedTaskListId }) {
            return selectedTaskListId
        }
        return taskLists.firstOrNull { it.id == initialTaskListId }?.id ?: taskLists.first().id
    }

    LaunchedEffect(uiState.taskLists, uiState.isLoading, uiState.hasError) {
        if (uiState.isLoading) {
            return@LaunchedEffect
        }
        if (uiState.taskLists.isEmpty()) {
            if (!uiState.hasError) onEmpty?.invoke()
            return@LaunchedEffect
        }
        val resolvedTaskListId = resolveSelectedTaskListId(uiState.taskLists)
        if (resolvedTaskListId != null && resolvedTaskListId != selectedTaskListId) {
            updateSelectedTaskListId(resolvedTaskListId)
        }
    }

    val resolvedTaskListId = resolveSelectedTaskListId(uiState.taskLists)
    val selectedTaskListIndex = uiState.taskLists.indexOfFirst { it.id == resolvedTaskListId }
        .takeIf { it >= 0 }
        ?: 0
    val pagerState = rememberPagerState(initialPage = selectedTaskListIndex) {
        uiState.taskLists.size
    }
    val currentSelectedTaskListId by rememberUpdatedState(selectedTaskListId)
    var isSyncingPage by remember { mutableStateOf(false) }
    val currentTaskList =
        uiState.taskLists.getOrNull(pagerState.currentPage) ?: uiState.taskLists.firstOrNull()
    val taskListBackgroundColor = resolveTaskListBackgroundColor(currentTaskList?.background)
    ColoredSystemBarsEffect(showTopBar && !uiState.isLoading && currentTaskList?.background != null)
    val showIndicator = showTopBar && uiState.taskLists.size > 1 && currentTaskList != null
    val taskPageTopInset = if (showTopBar) 0.dp else 40.dp
    val indicatorInset = if (showIndicator) TaskListDetailMetrics.indicatorContentInset else 0.dp

    LaunchedEffect(uiState.taskLists.size, selectedTaskListIndex) {
        if (uiState.taskLists.isEmpty()) {
            return@LaunchedEffect
        }
        if (pagerState.currentPage != selectedTaskListIndex) {
            isSyncingPage = true
            try {
                pagerState.scrollToPage(selectedTaskListIndex)
            } finally {
                isSyncingPage = false
            }
        }
    }

    val pagerFocusManager = LocalFocusManager.current
    var focusedNewTaskTaskListId by remember { mutableStateOf<String?>(null) }
    var pendingNewTaskFocusTaskListId by remember { mutableStateOf<String?>(null) }
    var shouldRestoreNewTaskFocus by remember { mutableStateOf(false) }

    LaunchedEffect(pagerState, pagerFocusManager) {
        snapshotFlow { pagerState.isScrollInProgress }
            .collectLatest { isScrolling ->
                if (isScrolling) {
                    shouldRestoreNewTaskFocus = focusedNewTaskTaskListId != null
                    pagerFocusManager.clearFocus(force = true)
                }
            }
    }

    LaunchedEffect(pagerState, uiState.taskLists) {
        snapshotFlow { pagerState.settledPage }
            .collectLatest { page ->
                if (isSyncingPage) return@collectLatest
                val taskList = uiState.taskLists.getOrNull(page) ?: return@collectLatest
                if (taskList.id != currentSelectedTaskListId) {
                    updateSelectedTaskListId(taskList.id)
                }
                if (shouldRestoreNewTaskFocus) {
                    shouldRestoreNewTaskFocus = false
                    pendingNewTaskFocusTaskListId = taskList.id
                }
            }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(taskListBackgroundColor)
            .clipToBounds()
    ) {
        TaskListColorScope(if (uiState.isLoading) null else currentTaskList?.background) {
            val showPager = !uiState.isLoading && currentTaskList != null
            DetailScreenScaffold(
                title = "",
                onBack = if (navController != null) ({ navController.navigateUp() }) else null,
                titleContent = { TodayDateText() },
                showTopBar = showTopBar,
                topBarHeight = TaskListDetailMetrics.topBarHeight,
                backgroundColor = if (showPager) Color.Transparent else taskListBackgroundColor,
                contentBehindTopBar = showPager
            ) {
                if (showPager) {
                    val topBarInset = if (showTopBar) {
                        WindowInsets.safeDrawing.only(WindowInsetsSides.Top).asPaddingValues()
                            .calculateTopPadding() + TaskListDetailMetrics.topBarHeight
                    } else {
                        0.dp
                    }
                    Box(modifier = Modifier.fillMaxSize()) {
                        HorizontalPager(
                            state = pagerState,
                            key = { uiState.taskLists[it].id },
                            modifier = Modifier.fillMaxSize()
                        ) { page ->
                            val taskList = uiState.taskLists[page]
                            TaskListColorScope(taskList.background) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .background(resolveTaskListBackgroundColor(taskList.background))
                                        .padding(top = topBarInset + indicatorInset)
                                        .windowInsetsPadding(
                                            WindowInsets.safeDrawing.only(
                                                if (showTopBar) {
                                                    WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal
                                                } else {
                                                    WindowInsetsSides.Top + WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal
                                                }
                                            )
                                        )
                                        .imePadding(),
                                    contentAlignment = Alignment.TopCenter
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .widthIn(max = TaskListDetailMetrics.contentMaxWidth + 32.dp)
                                            .fillMaxSize()
                                    ) {
                                        TaskListDetailContent(
                                            taskList = taskList,
                                            taskInsertPosition = settingsState.taskInsertPosition,
                                            autoSort = settingsState.autoSort,
                                            hapticsEnabled = settingsState.hapticsEnabled,
                                            topInset = taskPageTopInset,
                                            newTaskFocusRequest = pendingNewTaskFocusTaskListId == taskList.id,
                                            onNewTaskFocusRequestHandled = {
                                                pendingNewTaskFocusTaskListId = null
                                            },
                                            onNewTaskInputFocusChange = { focused ->
                                                if (focused) {
                                                    focusedNewTaskTaskListId = taskList.id
                                                } else if (focusedNewTaskTaskListId == taskList.id) {
                                                    focusedNewTaskTaskListId = null
                                                }
                                            },
                                            onAddReminder = { reminderDraft = it }
                                        )
                                    }
                                }
                            }
                        }
                        if (showIndicator) {
                            TaskListColorScope(currentTaskList.background) {
                                TaskListIndicator(
                                    count = uiState.taskLists.size,
                                    selectedIndex = selectedTaskListIndex,
                                    progress = { pagerState.currentPage + pagerState.currentPageOffsetFraction },
                                    labels = uiState.taskLists.map { it.name },
                                    onSelect = { index ->
                                        val nextTaskList = uiState.taskLists.getOrNull(index) ?: return@TaskListIndicator
                                        updateSelectedTaskListId(nextTaskList.id)
                                    },
                                    modifier = Modifier
                                        .align(Alignment.TopCenter)
                                        .padding(top = topBarInset)
                                )
                            }
                        }
                        if (uiState.hasError) {
                            Box(
                                modifier = Modifier
                                    .align(Alignment.TopCenter)
                                    .padding(top = topBarInset + if (showIndicator) 32.dp else 8.dp)
                            ) {
                                AppAlert(t.t("app.loadError"), isError = true)
                            }
                        }
                    }
                } else {
                    Column(
                        modifier = Modifier
                            .widthIn(max = TaskListDetailMetrics.contentMaxWidth + 32.dp)
                            .fillMaxSize()
                            .align(Alignment.CenterHorizontally)
                    ) {
                        when {
                            uiState.isLoading -> {
                                TaskLoadingPlaceholder(detail = true)
                            }
                            uiState.hasError -> {
                                Box(
                                    modifier = Modifier.fillMaxSize(),
                                    contentAlignment = Alignment.Center
                                ) {
                                    AppAlert(t.t("app.loadError"), isError = true)
                                }
                            }
                            else -> {
                                Box(
                                    modifier = Modifier.fillMaxSize(),
                                    contentAlignment = Alignment.Center
                                ) {
                                    TaskStateNotice(icon = Icons.Filled.Menu, titleKey = "app.emptyState", hintKey = "app.emptyStateHint")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    reminderDraft?.let { draft ->
        ReminderDraftSheet(draft, uiState.taskLists, userId, settingsState, reminderNotifications) { reminderDraft = null }
    }
    ReminderNotificationErrorDialog(reminderNotifications)
}

@Composable
private fun TaskListIndicator(
    count: Int,
    selectedIndex: Int,
    progress: () -> Float,
    labels: List<String>,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val t = LocalTranslations.current
    val activeColor = MaterialTheme.colorScheme.onBackground
    val inactiveColor = mutedIconColor()
    Box(
        modifier = modifier
            .fillMaxWidth(),
        contentAlignment = Alignment.Center
    ) {
        Row(
            modifier = Modifier.drawWithContent {
                drawContent()
                if (count == 0) return@drawWithContent
                val value = progress().coerceIn(0f, (count - 1).toFloat())
                val base = kotlin.math.floor(value)
                val fraction = value - base
                val start = base + maxOf(0f, fraction * 2f - 1f)
                val end = base + minOf(1f, fraction * 2f)
                val pitch = size.width / count
                val dotSize = TaskListDetailMetrics.indicatorDotSize.toPx()
                val startX = (pitch - dotSize) / 2f + start * pitch
                val width = dotSize + (end - start) * pitch
                drawRoundRect(
                    color = activeColor,
                    topLeft = Offset(
                        if (layoutDirection == LayoutDirection.Rtl) size.width - startX - width else startX,
                        (size.height - dotSize) / 2f
                    ),
                    size = Size(width, dotSize),
                    cornerRadius = CornerRadius(dotSize / 2f)
                )
            }
        ) {
            repeat(count) { index ->
                val isSelected = index == selectedIndex
                val positionLabel = t.t(
                    "a11y.listPosition",
                    mapOf("index" to "${index + 1}", "total" to "$count")
                )
                val dotLabel = labels.getOrNull(index)?.let { "$it, $positionLabel" } ?: positionLabel
                Box(
                    modifier = Modifier
                        .padding(horizontal = 2.dp, vertical = 4.dp)
                        .size(TaskListDetailMetrics.indicatorTouchSize)
                        .semantics {
                            contentDescription = dotLabel
                            role = Role.Button
                            selected = isSelected
                        }
                        .clickable { onSelect(index) },
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        modifier = Modifier
                            .size(TaskListDetailMetrics.indicatorDotSize)
                            .background(inactiveColor, CircleShape)
                    )
                }
            }
        }
    }
}

@Composable
private fun TaskListRow(
    modifier: Modifier = Modifier,
    task: TaskSummary,
    isEditing: Boolean,
    isDragged: Boolean,
    isExiting: Boolean,
    allowTaskEditing: Boolean,
    reduceMotion: Boolean,
    taskDragOffset: Float,
    languageTag: String,
    taskTextStyle: TextStyle,
    taskDateTextStyle: TextStyle,
    editingTextFieldValue: TextFieldValue,
    onEditingTextFieldValueChange: (TextFieldValue) -> Unit,
    onTaskClick: () -> Unit,
    onToggleCompletion: () -> Unit,
    onShowActions: () -> Unit,
    onDragStart: (Offset) -> Unit,
    onDragEnd: () -> Unit,
    onDragCancel: () -> Unit,
    onDrag: (change: androidx.compose.ui.input.pointer.PointerInputChange, dragAmount: Offset) -> Unit,
    onMoveUp: (() -> Boolean)?,
    onMoveDown: (() -> Boolean)?,
    completeInlineEdit: () -> Unit,
    cancelInlineEdit: () -> Unit,
    onInlineEditBlur: () -> Unit
) {
    val t = LocalTranslations.current
    val focusRequester = remember { FocusRequester() }
    val currentOnDragStart by rememberUpdatedState(onDragStart)
    val currentOnDragEnd by rememberUpdatedState(onDragEnd)
    val currentOnDragCancel by rememberUpdatedState(onDragCancel)
    val currentOnDrag by rememberUpdatedState(onDrag)
    val rowModifier = if (isDragged) {
        Modifier
            .offset { IntOffset(0, taskDragOffset.toInt()) }
            .zIndex(1f)
            .alpha(0.8f)
            .then(
                if (reduceMotion) {
                    Modifier
                } else {
                    Modifier.graphicsLayer {
                        scaleX = 1.03f
                        scaleY = 1.03f
                    }
                }
            )
    } else {
        val rowAlpha by animateFloatAsState(
            targetValue = if (isExiting) 0f else 1f,
            animationSpec = if (reduceMotion) snap() else tween(
                durationMillis = if (isExiting) 120 else 200
            ),
            label = "taskRowAlpha"
        )
        Modifier
            .alpha(rowAlpha)
    }

    val hasDate = task.date.isNotBlank()
    val mutedIcon = mutedIconColor()
    val completionFillColor by animateColorAsState(
        targetValue = if (task.completed) mutedIconColor() else Color.Transparent,
        animationSpec = if (reduceMotion) snap() else tween(durationMillis = 180),
        label = "completionFillColor"
    )
    val completionBorderColor by animateColorAsState(
        targetValue = if (task.completed) Color.Transparent else mutedIcon,
        animationSpec = if (reduceMotion) snap() else tween(durationMillis = 180),
        label = "completionBorderColor"
    )
    val completionFillScale by animateFloatAsState(
        targetValue = if (task.completed) 1f else 0.4f,
        animationSpec = if (reduceMotion) {
            snap()
        } else {
            spring(dampingRatio = 0.65f, stiffness = Spring.StiffnessMedium)
        },
        label = "completionFillScale"
    )
    val completionInteractionSource = remember { MutableInteractionSource() }
    val completionPressScale = rememberPressScale(completionInteractionSource, pressedScale = 0.78f)

    Row(
        modifier = modifier
            .bleed(start = TaskListDetailMetrics.rowBleed, end = TaskListDetailMetrics.rowBleed)
            .fillMaxWidth()
            .then(rowModifier)
            .padding(vertical = TaskListDetailMetrics.rowVerticalPadding),
        verticalAlignment = if (hasDate) Alignment.Bottom else Alignment.CenterVertically
    ) {
        if (allowTaskEditing) {
            Box(
                modifier = Modifier
                    .zIndex(1f)
                    .bleed(end = TaskListDetailMetrics.handleHitOverlap)
                    .size(
                        width = TaskListDetailMetrics.controlSize - TaskListDetailMetrics.handleHitOverlap,
                        height = TaskListDetailMetrics.controlSize
                    )
                    .pointerInput(task.id) {
                        detectDragGestures(
                            onDragStart = { currentOnDragStart(it) },
                            onDragEnd = { currentOnDragEnd() },
                            onDragCancel = { currentOnDragCancel() },
                            onDrag = { change, dragAmount -> currentOnDrag(change, dragAmount) }
                        )
                    }
                    .onPreviewKeyEvent { event ->
                        if (event.type != KeyEventType.KeyDown || !event.isAltPressed) {
                            return@onPreviewKeyEvent false
                        }
                        when (event.key) {
                            Key.DirectionUp -> onMoveUp?.invoke() ?: false
                            Key.DirectionDown -> onMoveDown?.invoke() ?: false
                            else -> false
                        }
                    }
                    .focusable()
                    .semantics {
                        contentDescription = t.t("app.dragHint")
                        customActions = buildList {
                            onMoveUp?.let { action -> add(CustomAccessibilityAction(t.t("a11y.moveUp")) { action() }) }
                            onMoveDown?.let { action -> add(CustomAccessibilityAction(t.t("a11y.moveDown")) { action() }) }
                        }
                    }
                    .padding(start = TaskListDetailMetrics.handleOverlap - TaskListDetailMetrics.handleHitOverlap),
                contentAlignment = Alignment.Center
            ) {
                DragHandleIcon()
            }
        }
        Box(
            modifier = Modifier
                .bleed(end = TaskListDetailMetrics.completionOverlap)
                .size(TaskListDetailMetrics.controlSize)
                .semantics {
                    contentDescription = task.text.ifBlank {
                        t.t(if (task.completed) "a11y.markIncomplete" else "a11y.markComplete")
                    }
                    role = Role.Checkbox
                    toggleableState = ToggleableState(task.completed)
                }
                .clickable(
                    interactionSource = completionInteractionSource,
                    indication = LocalIndication.current,
                    enabled = allowTaskEditing
                ) { onToggleCompletion() },
            contentAlignment = Alignment.Center
        ) {
            Box(
                modifier = Modifier
                    .size(TaskListDetailMetrics.completionDotSize)
                    .completionRipple(task.completed)
                    .graphicsLayer {
                        scaleX = completionPressScale
                        scaleY = completionPressScale
                    }
                    .border(1.5.dp, completionBorderColor, CircleShape)
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer {
                            scaleX = completionFillScale
                            scaleY = completionFillScale
                        }
                        .background(completionFillColor, CircleShape)
                )
            }
        }
        Column(modifier = Modifier.weight(1f)) {
            if (hasDate) {
                val displayDate = remember(task.date, languageTag) {
                    formatDateForLocale(task.date, languageTag, "MMM d EEE")
                }
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = TaskListDetailMetrics.dateRowHeight),
                    contentAlignment = Alignment.CenterStart
                ) {
                    Text(
                        text = displayDate,
                        style = taskDateTextStyle,
                        color = mutedTextColor(),
                        modifier = Modifier.padding(top = TaskListDetailMetrics.dateOffset)
                    )
                }
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = TaskListDetailMetrics.controlSize)
                    .then(
                        if (isEditing) {
                            Modifier
                        } else {
                            Modifier
                                .clickable(
                                    enabled = allowTaskEditing,
                                    onClickLabel = t.t("a11y.editTask")
                                ) { onTaskClick() }
                                .then(
                                    if (allowTaskEditing) {
                                        Modifier.pointerInput(task.id) {
                                            detectDragGesturesAfterLongPress(
                                                onDragStart = { currentOnDragStart(it) },
                                                onDragEnd = { currentOnDragEnd() },
                                                onDragCancel = { currentOnDragCancel() },
                                                onDrag = { change, dragAmount -> currentOnDrag(change, dragAmount) }
                                            )
                                        }
                                    } else {
                                        Modifier
                                    }
                                )
                        }
                    ),
                contentAlignment = Alignment.CenterStart
            ) {
                val textWeight = if (task.pinned && !task.completed) FontWeight.Bold else FontWeight.Medium
                if (isEditing) {
                    var hasFocused by remember { mutableStateOf(false) }
                    var hasCommitted by remember { mutableStateOf(false) }
                    val inlineEditKeyModifier = Modifier
                        .onPreviewKeyEvent { event ->
                            if (event.type != KeyEventType.KeyDown && event.type != KeyEventType.KeyUp) {
                                return@onPreviewKeyEvent false
                            }
                            when (event.key) {
                                Key.Enter,
                                Key.NumPadEnter -> {
                                    if (editingTextFieldValue.composition != null) {
                                        return@onPreviewKeyEvent false
                                    }
                                    if (event.type == KeyEventType.KeyUp) {
                                        hasCommitted = true
                                        completeInlineEdit()
                                    }
                                    true
                                }
                                Key.Escape -> {
                                    if (event.type == KeyEventType.KeyUp) {
                                        hasCommitted = true
                                        cancelInlineEdit()
                                    }
                                    true
                                }
                                else -> false
                            }
                        }
                    BasicTextField(
                        value = editingTextFieldValue,
                        onValueChange = onEditingTextFieldValueChange,
                        textStyle = taskTextStyle.copy(
                            color = if (task.completed) mutedTextColor() else MaterialTheme.colorScheme.onSurface,
                            fontWeight = textWeight,
                            textDecoration = if (task.completed) TextDecoration.LineThrough else TextDecoration.None
                        ),
                        cursorBrush = SolidColor(MaterialTheme.colorScheme.onSurface),
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                        keyboardActions = KeyboardActions(onDone = {
                            hasCommitted = true
                            completeInlineEdit()
                        }),
                        modifier = Modifier
                            .fillMaxWidth()
                            .focusRequester(focusRequester)
                            .then(inlineEditKeyModifier)
                            .onFocusChanged { state ->
                                if (state.isFocused) {
                                    hasFocused = true
                                } else if (hasFocused && !hasCommitted) {
                                    hasCommitted = true
                                    onInlineEditBlur()
                                }
                            }
                    )
                    LaunchedEffect(task.id) {
                        focusRequester.requestFocus()
                    }
                } else {
                    StrikethroughText(
                        text = task.text,
                        style = taskTextStyle,
                        color = if (task.completed) mutedTextColor() else MaterialTheme.colorScheme.onSurface,
                        strikeColor = mutedTextColor(),
                        isStruck = task.completed,
                        reduceMotion = reduceMotion,
                        fontWeight = textWeight,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }
        if (allowTaskEditing) {
            val actionInteractionSource = remember { MutableInteractionSource() }
            val actionScale = rememberPressScale(actionInteractionSource, pressedScale = 0.94f)
            Box(
                modifier = Modifier
                    .size(TaskListDetailMetrics.controlSize)
                    .graphicsLayer {
                        scaleX = actionScale
                        scaleY = actionScale
                    }
                    .clip(RoundedCornerShape(12.dp))
                    .clickable(
                        interactionSource = actionInteractionSource,
                        indication = ripple(),
                        role = Role.Button,
                        onClick = onShowActions
                    )
                    .semantics {
                        contentDescription = t.t(if (task.pinned) "pages.tasklist.unpinTask" else "pages.tasklist.setDate")
                    },
                contentAlignment = Alignment.Center
            ) {
                Crossfade(
                    targetState = task.pinned,
                    animationSpec = if (reduceMotion) snap() else tween(durationMillis = 200),
                    label = "trailingActionIcon"
                ) { pinned ->
                    Icon(
                        imageVector = if (pinned) Icons.Default.PushPin else Icons.Default.CalendarToday,
                        contentDescription = null,
                        tint = mutedIcon,
                        modifier = Modifier.size(AppIconMetrics.compactActionIconSize)
                    )
                }
            }
        }
    }
}

private fun taskDisplayGroup(task: TaskSummary): Int {
    return if (task.completed) 2 else if (task.pinned) 0 else 1
}

private fun hasTaskContent(text: String, date: String, pinned: Boolean): Boolean {
    return text.isNotBlank() || date.isNotEmpty() || pinned
}

private fun hasTaskContent(task: TaskSummary): Boolean {
    return hasTaskContent(task.text, task.date, task.pinned)
}

private fun canReorderTasks(first: TaskSummary, second: TaskSummary, autoSort: Boolean): Boolean {
    return !autoSort || (taskDisplayGroup(first) == taskDisplayGroup(second) && first.date == second.date)
}

private fun getDisplayOrderedTasks(tasks: List<TaskSummary>): List<TaskSummary> {
    return tasks.filter(::hasTaskContent).sortedWith(
        compareBy<TaskSummary> { taskDisplayGroup(it) }
            .thenBy { it.order }
            .thenBy { it.id }
    )
}

private fun getOrderOrderedTasks(tasks: List<TaskSummary>): List<TaskSummary> {
    return tasks.filter(::hasTaskContent).sortedWith(taskOrderComparator)
}

private fun getAutoSortedTasks(tasks: List<TaskSummary>): List<TaskSummary> {
    return renumberTasks(tasks.filter(::hasTaskContent).sortedWith(
        compareBy<TaskSummary> { taskDisplayGroup(it) }
            .thenBy { if (it.date.isBlank()) "9999-12-31" else it.date }
            .thenBy { it.order }
            .thenBy { it.id }
    ))
}

private fun renumberTasks(tasks: List<TaskSummary>): List<TaskSummary> {
    return tasks.mapIndexed { index, task ->
        task.copy(order = (index + 1).toDouble())
    }
}

private fun normalizeTasks(tasks: List<TaskSummary>, autoSort: Boolean): List<TaskSummary> {
    return if (autoSort) getAutoSortedTasks(tasks) else renumberTasks(tasks.filter(::hasTaskContent))
}

private fun buildTaskUpdateData(
    previousTasks: List<TaskSummary>,
    tasks: List<TaskSummary>
): Map<String, Any> {
    val updates = mutableMapOf<String, Any>("updatedAt" to nowMillis())
    val previousById = previousTasks.associateBy { it.id }
    val nextTaskIds = tasks.mapTo(mutableSetOf()) { it.id }
    previousTasks.filterNot { it.id in nextTaskIds }.forEach { task ->
        updates["tasks.${task.id}"] = FieldValue.delete()
    }
    tasks.forEach { task ->
        val previous = previousById[task.id]
        if (previous == null) {
            updates["tasks.${task.id}.id"] = task.id
            updates["tasks.${task.id}.text"] = task.text
            updates["tasks.${task.id}.completed"] = task.completed
            updates["tasks.${task.id}.date"] = task.date
            updates["tasks.${task.id}.order"] = task.order
            updates["tasks.${task.id}.pinned"] = task.pinned
        } else {
            if (previous.text != task.text) updates["tasks.${task.id}.text"] = task.text
            if (previous.completed != task.completed) updates["tasks.${task.id}.completed"] = task.completed
            if (previous.date != task.date) updates["tasks.${task.id}.date"] = task.date
            if (previous.order != task.order) updates["tasks.${task.id}.order"] = task.order
            if (previous.pinned != task.pinned) updates["tasks.${task.id}.pinned"] = task.pinned
        }
    }
    return updates
}

private fun buildHistory(
    newText: String,
    history: List<String>,
    oldText: String? = null
): List<String> {
    val candidate = newText.trim()
    if (candidate.isEmpty()) return history
    val trimmedOldText = oldText?.trim()
    val result = mutableListOf<String>()
    val seen = mutableSetOf<String>()
    for (entry in listOf(candidate) + history) {
        val trimmed = entry.trim()
        if (trimmed.isEmpty()) continue
        if (trimmedOldText != null && trimmed == trimmedOldText) continue
        val normalized = trimmed.lowercase(Locale.ROOT)
        if (!seen.add(normalized)) continue
        result.add(trimmed)
        if (result.size >= 300) break
    }
    return result
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TaskListDetailContent(
    taskList: TaskListDetail,
    taskInsertPosition: String = "top",
    autoSort: Boolean = true,
    hapticsEnabled: Boolean = false,
    topInset: Dp = 0.dp,
    allowTaskEditing: Boolean = true,
    allowTaskListDeletion: Boolean = true,
    allowShareCodeManagement: Boolean = true,
    newTaskFocusRequest: Boolean = false,
    onNewTaskFocusRequestHandled: () -> Unit = {},
    onNewTaskInputFocusChange: (Boolean) -> Unit = {},
    onAddReminder: ((ReminderDraft) -> Unit)? = null
) {
    val isOnline = rememberIsOnline()
    val t = LocalTranslations.current
    val haptic = rememberAppHapticFeedback(hapticsEnabled)
    val reduceMotion = LocalReduceMotion.current
    val scope = rememberCoroutineScope()
    val db = Firebase.firestore
    var newTaskText by remember(taskList.id) { mutableStateOf("") }
    var isNewTaskInputFocused by remember { mutableStateOf(false) }
    var editingTaskId by remember(taskList.id) { mutableStateOf<String?>(null) }
    var editingTextFieldValue by remember(taskList.id) { mutableStateOf(TextFieldValue("")) }
    var actionTaskId by remember(taskList.id) { mutableStateOf<String?>(null) }
    var showDeleteCompletedConfirm by remember(taskList.id) { mutableStateOf(false) }
    var draggingTaskId by remember(taskList.id) { mutableStateOf<String?>(null) }
    var taskDragOffset by remember(taskList.id) { mutableFloatStateOf(0f) }
    var dragOrderedTasks by remember(taskList.id) { mutableStateOf<List<TaskSummary>?>(null) }
    var dragStartTaskIds by remember(taskList.id) { mutableStateOf<List<String>>(emptyList()) }
    var pendingDisplayedTasks by remember(taskList.id) { mutableStateOf<List<TaskSummary>?>(null) }
    var pendingHistory by remember(taskList.id) { mutableStateOf<List<String>?>(null) }
    var taskMutationRevision by remember(taskList.id) { mutableIntStateOf(0) }
    var exitingTaskIds by remember(taskList.id) { mutableStateOf<Set<String>>(emptySet()) }
    var heldTaskIndexes by remember(taskList.id) { mutableStateOf<Map<String, Int>>(emptyMap()) }
    var heldTaskRevision by remember(taskList.id) { mutableIntStateOf(0) }
    var taskItemHeights by remember(taskList.id) { mutableStateOf<Map<String, Float>>(emptyMap()) }
    var taskAutoScrollSpeed by remember(taskList.id) { mutableFloatStateOf(0f) }
    val lazyListState = rememberLazyListState()
    var showShareDialog by remember(taskList.id) { mutableStateOf(false) }
    var showEditDialog by remember(taskList.id) { mutableStateOf(false) }
    var showRemoveListConfirm by remember(taskList.id) { mutableStateOf(false) }
    var currentShareCode by remember(taskList.id) { mutableStateOf(normalizedShareCode(taskList.shareCode)) }
    LaunchedEffect(taskList.shareCode) {
        currentShareCode = normalizedShareCode(taskList.shareCode)
    }
    var editName by remember(taskList.id) { mutableStateOf("") }
    var editBackground by remember(taskList.id) { mutableStateOf<String?>(null) }
    var generatingShareCode by remember(taskList.id) { mutableStateOf(false) }
    var removingShareCode by remember(taskList.id) { mutableStateOf(false) }
    var removingList by remember(taskList.id) { mutableStateOf(false) }
    var removeListError by remember(taskList.id) { mutableStateOf<String?>(null) }
    var shareError by remember(taskList.id) { mutableStateOf<String?>(null) }
    val newTaskFocusRequester = remember { FocusRequester() }
    LaunchedEffect(newTaskFocusRequest) {
        if (newTaskFocusRequest) {
            newTaskFocusRequester.requestFocus()
            onNewTaskFocusRequestHandled()
        }
    }

    val displayTasks = remember(taskList.tasks, dragOrderedTasks, pendingDisplayedTasks, autoSort) {
        dragOrderedTasks ?: pendingDisplayedTasks ?: if (autoSort) {
            getDisplayOrderedTasks(taskList.tasks)
        } else {
            getOrderOrderedTasks(taskList.tasks)
        }
    }
    val displayHistory = pendingHistory ?: taskList.history
    val visibleTasks = remember(displayTasks, heldTaskIndexes) {
        holdTaskPositions(displayTasks, heldTaskIndexes)
    }
    val displayTaskIndexes = remember(displayTasks) {
        displayTasks.withIndex().associate { (index, item) -> item.id to index }
    }
    val inputBackgroundColor = MaterialTheme.colorScheme.surfaceContainer.copy(alpha = 0.92f)
    val baseBodyMedium = MaterialTheme.typography.bodyMedium
    val detailBodyTextStyle = remember(baseBodyMedium) {
        baseBodyMedium.copy(
            platformStyle = PlatformTextStyle(includeFontPadding = false),
            lineHeightStyle = LineHeightStyle(
                alignment = LineHeightStyle.Alignment.Center,
                trim = LineHeightStyle.Trim.None
            )
        )
    }
    val titleTextStyle = remember {
        TextStyle(
            fontFamily = GenInterfaceJPDisplayFontFamily,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            lineHeight = 28.sp,
            letterSpacing = 0.2.sp
        )
    }
    val inputTextStyle = remember(detailBodyTextStyle) {
        detailBodyTextStyle.copy(
            fontSize = 16.sp,
            fontWeight = FontWeight.Normal,
            lineHeight = TaskListDetailMetrics.inputLineHeight
        )
    }
    val taskTextStyle = remember(detailBodyTextStyle) {
        detailBodyTextStyle.copy(
            fontSize = 16.sp,
            fontWeight = FontWeight.Medium,
            lineHeight = TaskListDetailMetrics.textLineHeight
        )
    }
    val taskDateTextStyle = remember {
        TextStyle(
            fontFamily = GenInterfaceJPBodyFontFamily,
            fontSize = 12.sp,
            fontWeight = FontWeight.Normal,
            platformStyle = PlatformTextStyle(includeFontPadding = false),
            lineHeightStyle = LineHeightStyle(
                alignment = LineHeightStyle.Alignment.Center,
                trim = LineHeightStyle.Trim.Both
            ),
            lineHeight = 12.sp
        )
    }
    val focusManager = LocalFocusManager.current
    val density = LocalDensity.current
    val imeInsets = WindowInsets.ime
    LaunchedEffect(focusManager, imeInsets, density) {
        var wasImeVisible = imeInsets.getBottom(density) > 0
        snapshotFlow { imeInsets.getBottom(density) > 0 }
            .collectLatest { isImeVisible ->
                if (wasImeVisible && !isImeVisible) {
                    focusManager.clearFocus(force = true)
                }
                wasImeVisible = isImeVisible
            }
    }
    val viewConfiguration = LocalViewConfiguration.current
    val languageTag = t.languageTag()
    val canSort = remember(autoSort, displayTasks) { !autoSort && displayTasks.size >= 2 }
    val hasCompletedTasks = remember(displayTasks) { displayTasks.any { it.completed } }
    var newTaskInputWidthPx by remember { mutableIntStateOf(0) }
    var newTaskInputBoundsInRoot by remember { mutableStateOf<Rect?>(null) }
    var taskListCoordinates by remember { mutableStateOf<LayoutCoordinates?>(null) }
    val currentNewTaskInputFocus = rememberUpdatedState(isNewTaskInputFocused)
    val currentNewTaskInputBounds = rememberUpdatedState(newTaskInputBoundsInRoot)
    val currentTaskListCoordinates = rememberUpdatedState(taskListCoordinates)
    val currentFocusManager = rememberUpdatedState(focusManager)
    val currentDisplayTasks by rememberUpdatedState(displayTasks)
    val currentAutoSort by rememberUpdatedState(autoSort)
    val mutationQueue = remember(taskList.id) {
        TaskListMutationQueues.queueFor(taskList.id)
    }

    LaunchedEffect(taskList.id) {
        editingTaskId = null
        editingTextFieldValue = TextFieldValue("")
        actionTaskId = null
        showDeleteCompletedConfirm = false
        draggingTaskId = null
        taskDragOffset = 0f
        dragOrderedTasks = null
        pendingDisplayedTasks = null
        exitingTaskIds = emptySet()
        taskItemHeights = emptyMap()
        taskAutoScrollSpeed = 0f
        currentShareCode = normalizedShareCode(taskList.shareCode)
        editName = ""
        editBackground = null
        shareError = null
        removeListError = null
    }

    fun persistTaskListUpdate(updates: Map<String, Any>) {
        val mutationRevision = taskMutationRevision + 1
        taskMutationRevision = mutationRevision
        fun releasePending() {
            if (taskMutationRevision == mutationRevision) {
                pendingDisplayedTasks = null
                pendingHistory = null
            }
        }
        mutationQueue.enqueue(
            onIdle = { releasePending() },
            onError = { error ->
                recordNonFatalException("task_update", error)
                releasePending()
            }
        ) {
            db.collection("taskLists").document(taskList.id).update(updates)
        }
    }

    fun commitTasks(previousTasks: List<TaskSummary>, nextTasks: List<TaskSummary>, history: List<String>? = null) {
        pendingDisplayedTasks = nextTasks
        if (history != null) pendingHistory = history
        persistTaskListUpdate(
            buildTaskUpdateData(previousTasks, nextTasks) +
                (history?.let { mapOf("history" to it) } ?: emptyMap())
        )
    }

    fun performTaskMutation(
        buildNextTasks: (List<TaskSummary>) -> List<TaskSummary>,
        history: List<String>? = null
    ) {
        val previousTasks = displayTasks
        commitTasks(previousTasks, normalizeTasks(buildNextTasks(previousTasks), autoSort), history)
    }

    val historyOptions = remember(newTaskText, displayHistory) {
        val input = newTaskText.trim()
        if (input.length < 2) {
            emptyList()
        } else {
            val inputLower = input.lowercase(Locale.ROOT)
            val seen = mutableSetOf<String>()
            buildList {
                for (candidate in displayHistory) {
                    val option = candidate.trim()
                    if (option.isEmpty()) continue
                    val optionLower = option.lowercase(Locale.ROOT)
                    if (optionLower == inputLower || !optionLower.contains(inputLower) || !seen.add(optionLower)) {
                        continue
                    }
                    add(option)
                    if (size >= 20) break
                }
            }
        }
    }

    fun checkTaskSwap() {
        val ordered = dragOrderedTasks?.toMutableList() ?: return
        val draggingId = draggingTaskId ?: return
        val currentIdx = ordered.indexOfFirst { it.id == draggingId }.takeIf { it >= 0 } ?: return
        val currentHeight = taskItemHeights[draggingId] ?: return

        if (currentIdx + 1 < ordered.size) {
            val nextId = ordered[currentIdx + 1].id
            val nextHeight = taskItemHeights[nextId] ?: currentHeight
            val threshold = currentHeight / 2 + nextHeight / 2
            if (canReorderTasks(ordered[currentIdx], ordered[currentIdx + 1], autoSort) && taskDragOffset > threshold) {
                ordered[currentIdx] = ordered[currentIdx + 1].also { ordered[currentIdx + 1] = ordered[currentIdx] }
                dragOrderedTasks = ordered.toList()
                taskDragOffset -= nextHeight
                haptic.performReorderFeedback()
                return
            }
        }

        if (currentIdx > 0) {
            val prevId = ordered[currentIdx - 1].id
            val prevHeight = taskItemHeights[prevId] ?: currentHeight
            val threshold = prevHeight / 2 + currentHeight / 2
            if (canReorderTasks(ordered[currentIdx], ordered[currentIdx - 1], autoSort) && taskDragOffset < -threshold) {
                ordered[currentIdx] = ordered[currentIdx - 1].also { ordered[currentIdx - 1] = ordered[currentIdx] }
                dragOrderedTasks = ordered.toList()
                taskDragOffset += prevHeight
                haptic.performReorderFeedback()
            }
        }
    }

    fun commitTaskOrder(ids: List<String>) {
        val currentTasks = displayTasks
        if (ids.size != currentTasks.size || ids.toSet().size != currentTasks.size) return
        val currentTasksById = currentTasks.associateBy { it.id }
        val orderedTasks = ids.mapNotNull(currentTasksById::get)
        if (orderedTasks.size != currentTasks.size) return
        logAppEvent("task_reorder")
        commitTasks(currentTasks, renumberTasks(orderedTasks))
    }

    fun moveTaskBy(taskId: String, delta: Int): Boolean {
        val ordered = displayTasks.toMutableList()
        val index = ordered.indexOfFirst { it.id == taskId }
        val target = index + delta
        if (index < 0 || target < 0 || target > ordered.lastIndex ||
            !canReorderTasks(ordered[index], ordered[target], autoSort)
        ) return false
        val item = ordered.removeAt(index)
        ordered.add(target, item)
        haptic.performReorderFeedback()
        commitTaskOrder(ordered.map { it.id })
        return true
    }

    fun holdTaskPosition(taskId: String) {
        val index = visibleTasks.indexOfFirst { it.id == taskId }
        if (index >= 0 && taskId !in heldTaskIndexes) {
            heldTaskIndexes = heldTaskIndexes + (taskId to index)
        }
        heldTaskRevision += 1
        val revision = heldTaskRevision
        scope.launch {
            delay(CompletionSettleMillis)
            if (heldTaskRevision == revision) {
                heldTaskIndexes = emptyMap()
            }
        }
    }

    fun toggleCompletion(task: TaskSummary) {
        logAppEvent("task_update") { putString("fields", "completed") }
        val currentTask = displayTasks.firstOrNull { it.id == task.id } ?: task
        val completesAllTasks = !currentTask.completed && displayTasks.all { it.id == task.id || it.completed }
        haptic.performHapticFeedback(
            when {
                completesAllTasks -> HapticFeedbackType.Confirm
                currentTask.completed -> HapticFeedbackType.ToggleOff
                else -> HapticFeedbackType.ToggleOn
            }
        )
        if (autoSort) {
            holdTaskPosition(task.id)
        }
        performTaskMutation(
            buildNextTasks = { currentTasks ->
                currentTasks.map { current ->
                    if (current.id == task.id) current.copy(completed = !current.completed) else current
                }
            }
        )
    }

    fun commitEdit(task: TaskSummary, text: String) {
        if (editingTaskId != task.id) return
        val resolved = resolveTaskInput(text, t, task)
        val textChanged = resolved.text != task.text
        val dateChanged = (resolved.date ?: task.date) != task.date
        val pinnedChanged = resolved.pinnedChanged
        editingTaskId = null
        if (textChanged || dateChanged || pinnedChanged) {
            val changedFields = listOfNotNull(
                if (textChanged) "text" else null,
                if (dateChanged) "date" else null,
                if (pinnedChanged) "pinned" else null,
            ).joinToString(",")
            logAppEvent("task_update") { putString("fields", changedFields) }
            performTaskMutation(
                buildNextTasks = { currentTasks ->
                    currentTasks.map { current ->
                        if (current.id == task.id) {
                            current.copy(
                                text = resolved.text,
                                date = resolved.date ?: current.date,
                                pinned = if (pinnedChanged) true else current.pinned
                            )
                        } else current
                    }
                },
                history = if (textChanged) {
                    buildHistory(resolved.text, displayHistory, task.text)
                } else null
            )
        }
    }

    fun startTaskEditing(task: TaskSummary) {
        val previousTaskId = editingTaskId
        if (previousTaskId != null && previousTaskId != task.id) {
            displayTasks.firstOrNull { it.id == previousTaskId }?.let { previousTask ->
                commitEdit(previousTask, editingTextFieldValue.text)
            }
        }
        editingTaskId = task.id
        editingTextFieldValue = TextFieldValue(
            text = task.text,
            selection = TextRange(task.text.length)
        )
    }

    fun finishTaskEditing(task: TaskSummary, focusManager: FocusManager) {
        commitEdit(task, editingTextFieldValue.text)
        focusManager.clearFocus(force = true)
    }

    fun commitDate(task: TaskSummary, dateStr: String) {
        logAppEvent("task_update") { putString("fields", "date") }
        performTaskMutation(
            buildNextTasks = { currentTasks ->
                currentTasks.map { current ->
                    if (current.id == task.id) current.copy(date = dateStr) else current
                }
            }
        )
    }

    fun togglePinned(task: TaskSummary) {
        logAppEvent("task_update") { putString("fields", "pinned") }
        val currentTask = displayTasks.firstOrNull { it.id == task.id } ?: task
        haptic.performHapticFeedback(
            if (currentTask.pinned) HapticFeedbackType.ToggleOff else HapticFeedbackType.ToggleOn
        )
        performTaskMutation(
            buildNextTasks = { currentTasks ->
                val latestTask = currentTasks.firstOrNull { it.id == task.id } ?: task
                val nextPinned = !latestTask.pinned
                currentTasks.map { current ->
                    if (current.id == task.id) current.copy(pinned = nextPinned) else current
                }
            }
        )
    }

    fun sortTasks() {
        logAppEvent("task_sort")
        commitTasks(displayTasks, getAutoSortedTasks(displayTasks))
    }

    fun deleteCompletedTasks() {
        if (exitingTaskIds.isNotEmpty()) return
        val completed = displayTasks.filter { it.completed }
        if (completed.isEmpty()) return
        logAppEvent("task_delete_completed") { putInt("count", completed.size) }
        haptic.performHapticFeedback(HapticFeedbackType.Reject)
        val completedIds = completed.mapTo(mutableSetOf()) { it.id }
        fun commitDeletion() {
            val latestTasks = currentDisplayTasks
            val deletedIds = latestTasks.filter { it.completed && completedIds.contains(it.id) }.map { it.id }
            exitingTaskIds = emptySet()
            if (deletedIds.isEmpty()) return
            val deletedIdSet = deletedIds.toSet()
            commitTasks(latestTasks, normalizeTasks(latestTasks.filterNot { it.id in deletedIdSet }, currentAutoSort))
        }
        if (reduceMotion) {
            commitDeletion()
            return
        }
        exitingTaskIds = completedIds
        // Composition の scope ではなくプロセススコープで待機し、画面移動・回転でも保存を失わない
        taskCompletionDeletionScope.launch {
            delay(120L)
            if (exitingTaskIds == completedIds) {
                commitDeletion()
            }
        }
    }

    fun removeTaskList() {
        if (removingList) return
        removingList = true
        removeListError = null
        scope.launch {
            try {
                val user = Firebase.auth.currentUser ?: return@launch
                val uid = user.uid
                val taskListId = taskList.id
                val taskListOrderRef = db.collection("taskListOrder").document(uid)
                val taskListRef = db.collection("taskLists").document(taskListId)
                val taskListOrderSnapshot = cacheFirstDocument(taskListOrderRef)
                val taskListSnapshot = try {
                    cacheFirstDocument(taskListRef)
                } catch (e: FirebaseFirestoreException) {
                    if (!e.isPermissionDenied()) throw e
                    null
                }
                if (taskListOrderSnapshot.contains(taskListId)) {
                    val memberSnapshot = taskListSnapshot?.takeIf {
                        it.exists() && (it.get("memberKeys") as? List<*>)?.contains(memberKey(uid)) == true
                    }
                    val batch = if (memberSnapshot != null) {
                        makeTaskListMembershipRemovalBatch(db, taskListOrderRef, taskListId, memberSnapshot)
                    } else {
                        db.batch().apply {
                            update(taskListOrderRef, mapOf(taskListId to FieldValue.delete(), "updatedAt" to nowMillis()))
                            if (taskListSnapshot?.exists() == false) {
                                delete(taskListRef.collection("members").document(uid))
                            }
                        }
                    }
                    commitReportingFailure(batch)
                    logAppEvent("task_list_delete")
                }
                showRemoveListConfirm = false
                showEditDialog = false
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                showRemoveListConfirm = false
                removeListError = t.t("common.error")
            } finally {
                removingList = false
            }
        }
    }


    fun addTask() {
        val trimmed = newTaskText.trim()
        if (trimmed.isEmpty()) return
        val parsed = resolveTaskInput(trimmed, t)
        if (!hasTaskContent(parsed.text, parsed.date.orEmpty(), parsed.pinned)) return
        logAppEvent("task_add") { putBoolean("has_date", !parsed.date.isNullOrEmpty()) }
        haptic.performHapticFeedback(HapticFeedbackType.ContextClick)
        newTaskText = ""
        val taskId = java.util.UUID.randomUUID().toString()
        val insertedTask = TaskSummary(
            id = taskId,
            text = parsed.text,
            completed = false,
            date = parsed.date ?: "",
            order = 0.0,
            pinned = parsed.pinned
        )
        performTaskMutation(
            buildNextTasks = { currentTasks -> insertTask(currentTasks, insertedTask, taskInsertPosition) },
            history = buildHistory(parsed.text, displayHistory)
        )
    }
    LaunchedEffect(draggingTaskId) {
        if (draggingTaskId == null) return@LaunchedEffect
        while (draggingTaskId != null) {
            if (taskAutoScrollSpeed != 0f) {
                val scrolled = lazyListState.scrollBy(taskAutoScrollSpeed)
                if (scrolled != 0f) {
                    taskDragOffset += scrolled
                    taskItemHeights = lazyListState.layoutInfo.visibleItemsInfo
                        .filter { it.key is String }
                        .associate { (it.key as String) to it.size.toFloat() }
                    checkTaskSwap()
                }
            }
            delay(16L)
        }
    }

    LazyColumn(
        state = lazyListState,
        modifier = Modifier
            .fillMaxSize()
            .onGloballyPositioned { coordinates ->
                taskListCoordinates = coordinates
            }
            .pointerInput(Unit) {
                awaitPointerEventScope {
                    var downPosition: Offset? = null
                    var isTapCandidate = false
                    while (true) {
                        val event = awaitPointerEvent(PointerEventPass.Final)
                        val change = event.changes.firstOrNull() ?: continue
                        when {
                            change.changedToDownIgnoreConsumed() -> {
                                downPosition = change.position
                                isTapCandidate = true
                            }
                            change.changedToUpIgnoreConsumed() -> {
                                val startPosition = downPosition
                                if (startPosition != null && isTapCandidate && currentNewTaskInputFocus.value) {
                                    val tapInRoot = currentTaskListCoordinates.value?.localToRoot(change.position)
                                    val inputBounds = currentNewTaskInputBounds.value
                                    if (tapInRoot != null && (inputBounds == null || !inputBounds.contains(tapInRoot))) {
                                        currentFocusManager.value.clearFocus(force = true)
                                    }
                                }
                                downPosition = null
                                isTapCandidate = false
                            }
                            downPosition != null &&
                                (change.position - downPosition).getDistance() > viewConfiguration.touchSlop -> {
                                isTapCandidate = false
                            }
                        }
                    }
                }
            },
        contentPadding = PaddingValues(
            start = 16.dp,
            top = topInset,
            end = 16.dp,
            bottom = 16.dp
        )
    ) {
        item(key = "taskListHeader", contentType = "header") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    taskList.name,
                    style = titleTextStyle,
                    modifier = Modifier
                        .weight(1f)
                        .semantics { heading() }
                )
                Row(
                    modifier = Modifier.bleed(end = 12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (allowTaskEditing) {
                        AppIconButton(
                            icon = Icons.Outlined.Edit,
                            contentDescription = t.t("taskList.editDetails"),
                            onClick = { editName = taskList.name; editBackground = taskList.background; removeListError = null; showEditDialog = true },
                            iconSize = AppIconMetrics.headerActionIconSize
                        )
                    }
                    if (allowShareCodeManagement) {
                        AppIconButton(
                            icon = Icons.Default.Share,
                            contentDescription = t.t("taskList.share"),
                            onClick = {
                                currentShareCode = normalizedShareCode(taskList.shareCode)
                                shareError = null
                                showShareDialog = true
                            },
                            iconSize = AppIconMetrics.headerActionIconSize
                        )
                    }
                }
            }
        }
        if (allowTaskEditing) {
            item(key = "taskListInput", contentType = "input") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = TaskListDetailMetrics.sectionSpacing)
                        .onGloballyPositioned { coordinates ->
                            newTaskInputBoundsInRoot = coordinates.boundsInRoot()
                            newTaskInputWidthPx = coordinates.size.width
                        }
                ) {
                    val inputShape = RoundedCornerShape(TaskListDetailMetrics.inputCornerRadius)
                    val canAddTask = newTaskText.trim().isNotEmpty()
                    val addActionAlpha by animateFloatAsState(
                        targetValue = if (canAddTask) 1f else 0f,
                        animationSpec = if (reduceMotion) snap() else tween(durationMillis = 150),
                        label = "addActionAlpha"
                    )
                    val addActionProgress by animateFloatAsState(
                        targetValue = if (canAddTask || reduceMotion) 1f else 0f,
                        animationSpec = if (reduceMotion) snap() else AppMotion.releaseSpring(),
                        label = "addActionProgress"
                    )
                    val addActionRotation = if (LocalLayoutDirection.current == LayoutDirection.Rtl) 30f else -30f
                    BasicTextField(
                        value = newTaskText,
                        onValueChange = { newTaskText = it },
                        textStyle = inputTextStyle.copy(
                            color = MaterialTheme.colorScheme.onSurface
                        ),
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                        keyboardActions = KeyboardActions(onDone = { addTask() }),
                        cursorBrush = SolidColor(MaterialTheme.colorScheme.onSurface),
                        modifier = Modifier
                            .fillMaxWidth()
                            .focusRequester(newTaskFocusRequester)
                            .onFocusChanged { state ->
                                isNewTaskInputFocused = state.isFocused
                                onNewTaskInputFocusChange(state.isFocused)
                            }
                            .background(inputBackgroundColor, inputShape)
                            .border(
                                width = 1.dp,
                                color = if (LocalOnColoredBackground.current) {
                                    if (isNewTaskInputFocused) MaterialTheme.colorScheme.onSurface else AppGray.g700
                                } else {
                                    if (isNewTaskInputFocused) MaterialTheme.colorScheme.onSurfaceVariant else AppGray.g500
                                },
                                shape = inputShape
                            )
                            .heightIn(min = TaskListDetailMetrics.inputMinHeight)
                            .padding(
                                start = TaskListDetailMetrics.inputHorizontalPadding,
                                end = TaskListDetailMetrics.inputActionSize,
                                top = TaskListDetailMetrics.inputVerticalPadding,
                                bottom = TaskListDetailMetrics.inputVerticalPadding
                            ),
                        decorationBox = { innerTextField ->
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = TaskListDetailMetrics.inputMinHeight - (TaskListDetailMetrics.inputVerticalPadding * 2)),
                                contentAlignment = Alignment.CenterStart
                            ) {
                                if (newTaskText.isEmpty()) {
                                    Text(
                                        t.t("pages.tasklist.addTaskPlaceholder"),
                                        style = inputTextStyle,
                                        color = mutedTextColor(),
                                        maxLines = 1
                                    )
                                }
                                innerTextField()
                            }
                        }
                    )
                    AppIconButton(
                        icon = Icons.AutoMirrored.Filled.Send,
                        contentDescription = t.t("common.add"),
                        onClick = {
                            addTask()
                            newTaskFocusRequester.requestFocus()
                        },
                        enabled = canAddTask,
                        iconSize = AppIconMetrics.compactActionIconSize,
                        tint = MaterialTheme.colorScheme.onSurface,
                        size = TaskListDetailMetrics.inputActionSize,
                        modifier = Modifier
                            .align(Alignment.CenterEnd)
                            .padding(end = 2.dp)
                            .graphicsLayer {
                                val scale = 0.6f + 0.4f * addActionProgress
                                scaleX = scale
                                scaleY = scale
                                rotationZ = (1f - addActionProgress) * addActionRotation
                            }
                            .alpha(addActionAlpha)
                            .then(
                                if (canAddTask) Modifier
                                else Modifier.clearAndSetSemantics {}
                            )
                    )
                    AppThemeScope {
                        DropdownMenu(
                            expanded = isNewTaskInputFocused && historyOptions.isNotEmpty(),
                            onDismissRequest = { focusManager.clearFocus(force = true) },
                            offset = DpOffset(0.dp, 4.dp),
                            properties = PopupProperties(focusable = false, dismissOnClickOutside = false),
                            shape = RoundedCornerShape(12.dp),
                            containerColor = MaterialTheme.colorScheme.surfaceContainer,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier
                                .width(with(density) { newTaskInputWidthPx.toDp() })
                                .heightIn(max = 220.dp)
                        ) {
                            historyOptions.forEach { option ->
                                DropdownMenuItem(
                                    text = {
                                        Text(
                                            text = option,
                                            style = AppBodySmallTextStyle,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                    },
                                    onClick = {
                                        newTaskText = option
                                        addTask()
                                        newTaskFocusRequester.requestFocus()
                                    }
                                )
                            }
                        }
                    }
                }
            }
        }
        if (allowTaskEditing && displayTasks.isNotEmpty()) {
            item(key = "taskListActions", contentType = "actions") {
                val toolbarColor = mutedTextColor()
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(
                            top = TaskListDetailMetrics.toolbarTopSpacing,
                            bottom = TaskListDetailMetrics.toolbarBottomSpacing
                        ),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        modifier = Modifier
                            .heightIn(min = 44.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .clickable(enabled = canSort, role = Role.Button) { sortTasks() }
                            .alpha(if (canSort) 1f else 0.5f),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(Modifier.size(24.dp), contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.AutoMirrored.Filled.Sort,
                                contentDescription = null,
                                modifier = Modifier.size(AppIconMetrics.compactActionIconSize),
                                tint = toolbarColor
                            )
                        }
                        Text(
                            t.t("pages.tasklist.sort"),
                            style = AppRowTextStyle,
                            color = toolbarColor
                        )
                    }
                    Row(
                        modifier = Modifier
                            .heightIn(min = 44.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .clickable(enabled = hasCompletedTasks, role = Role.Button) { showDeleteCompletedConfirm = true }
                            .alpha(if (hasCompletedTasks) 1f else 0.5f),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            t.t("pages.tasklist.deleteCompleted"),
                            style = AppRowTextStyle,
                            color = toolbarColor
                        )
                        Box(Modifier.size(24.dp), contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Outlined.Delete,
                                contentDescription = null,
                                modifier = Modifier.size(AppIconMetrics.compactActionIconSize),
                                tint = toolbarColor
                            )
                        }
                    }
                }
            }
        }
        if (displayTasks.isEmpty()) {
            item(key = "emptyState", contentType = "emptyState") {
                TaskStateNotice(
                    icon = Icons.Filled.Add,
                    titleKey = "pages.tasklist.noTasks",
                    hintKey = if (allowTaskEditing) "pages.tasklist.noTasksHint" else null
                )
            }
        } else {
            itemsIndexed(
                items = visibleTasks,
                key = { _, task -> task.id },
                contentType = { _, _ -> "task" }
            ) { _, task ->
                val index = displayTaskIndexes[task.id] ?: -1
                val isEditing = editingTaskId == task.id
                val isDragged = draggingTaskId == task.id
                val rowDragOffset = if (isDragged) taskDragOffset else 0f
                val rowEditingTextFieldValue = if (isEditing) editingTextFieldValue else TextFieldValue("")
                TaskListRow(
                    modifier = if (!isDragged && !reduceMotion) {
                        Modifier.animateItem(
                            fadeInSpec = tween(durationMillis = 240),
                            placementSpec = spring(
                                dampingRatio = Spring.DampingRatioNoBouncy,
                                stiffness = Spring.StiffnessMedium
                            ),
                            fadeOutSpec = tween(durationMillis = 120)
                        )
                    } else {
                        Modifier
                    },
                    task = task,
                    isEditing = isEditing,
                    isDragged = isDragged,
                    isExiting = exitingTaskIds.contains(task.id),
                    allowTaskEditing = allowTaskEditing,
                    reduceMotion = reduceMotion,
                    taskDragOffset = rowDragOffset,
                    languageTag = languageTag,
                    taskTextStyle = taskTextStyle,
                    taskDateTextStyle = taskDateTextStyle,
                    editingTextFieldValue = rowEditingTextFieldValue,
                    onEditingTextFieldValueChange = { nextValue ->
                        val sanitized = nextValue.text.replace(Regex("[\\r\\n]+"), "")
                        editingTextFieldValue = if (sanitized == nextValue.text) {
                            nextValue
                        } else {
                            val removedBeforeCursor = nextValue.text.take(nextValue.selection.end).count { it == '\r' || it == '\n' }
                            val cursor = (nextValue.selection.end - removedBeforeCursor).coerceIn(0, sanitized.length)
                            nextValue.copy(text = sanitized, selection = TextRange(cursor))
                        }
                    },
                    onTaskClick = { startTaskEditing(task) },
                    onToggleCompletion = { toggleCompletion(task) },
                    onShowActions = {
                        actionTaskId = task.id
                    },
                    onDragStart = {
                        editingTaskId?.let { id ->
                            displayTasks.firstOrNull { it.id == id }?.let {
                                commitEdit(it, editingTextFieldValue.text)
                            }
                        }
                        focusManager.clearFocus(force = true)
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        heldTaskRevision += 1
                        heldTaskIndexes = emptyMap()
                        draggingTaskId = task.id
                        dragOrderedTasks = displayTasks
                        dragStartTaskIds = displayTasks.map { it.id }
                        taskItemHeights = lazyListState.layoutInfo.visibleItemsInfo
                            .filter { info -> info.key is String }
                            .associate { (it.key as String) to it.size.toFloat() }
                        taskDragOffset = 0f
                    },
                    onDragEnd = {
                        taskAutoScrollSpeed = 0f
                        val ordered = dragOrderedTasks
                        if (ordered != null && ordered.map { it.id } != dragStartTaskIds) {
                            commitTaskOrder(ordered.map { it.id })
                        }
                        dragOrderedTasks = null
                        dragStartTaskIds = emptyList()
                        draggingTaskId = null
                        taskDragOffset = 0f
                    },
                    onDragCancel = {
                        if (draggingTaskId == task.id) {
                            taskAutoScrollSpeed = 0f
                            draggingTaskId = null
                            dragOrderedTasks = null
                            dragStartTaskIds = emptyList()
                            taskDragOffset = 0f
                        }
                    },
                    onMoveUp = if (
                        index > 0 && canReorderTasks(task, displayTasks[index - 1], autoSort)
                    ) ({ moveTaskBy(task.id, -1) }) else null,
                    onMoveDown = if (
                        index < displayTasks.lastIndex && canReorderTasks(task, displayTasks[index + 1], autoSort)
                    ) ({ moveTaskBy(task.id, 1) }) else null,
                    onDrag = { change, dragAmount ->
                        change.consume()
                        taskDragOffset += dragAmount.y
                        checkTaskSwap()

                        val viewportHeight = lazyListState.layoutInfo.viewportSize.height.toFloat()
                        val edgeZone = with(density) { 80.dp.toPx() }
                        val maxSpeed = with(density) { 8.dp.toPx() }
                        val draggedItemInfo = lazyListState.layoutInfo.visibleItemsInfo
                            .firstOrNull { it.key == draggingTaskId }
                        val fingerInViewport = if (draggedItemInfo != null) {
                            draggedItemInfo.offset + draggedItemInfo.size / 2 + taskDragOffset
                        } else {
                            viewportHeight / 2
                        }
                        taskAutoScrollSpeed = dragAutoScrollSpeed(
                            fingerInViewport,
                            viewportHeight,
                            edgeZone,
                            maxSpeed,
                            lazyListState.canScrollBackward,
                            lazyListState.canScrollForward
                        )
                    },
                    completeInlineEdit = { finishTaskEditing(task, focusManager) },
                    cancelInlineEdit = {
                        editingTaskId = null
                        focusManager.clearFocus(force = true)
                    },
                    onInlineEditBlur = { commitEdit(task, editingTextFieldValue.text) }
                )
            }
            if (displayTasks.all { it.completed }) {
                item(key = "allTasksCompleted", contentType = "allTasksCompleted") {
                    AllTasksCompletedNotice(
                        color = mutedTextColor(),
                        modifier = if (reduceMotion) {
                            Modifier
                        } else {
                            Modifier.animateItem(
                                fadeInSpec = tween(durationMillis = 240),
                                placementSpec = null,
                                fadeOutSpec = tween(durationMillis = 120)
                            )
                        }
                    )
                }
            }
        }
    }

    if (showEditDialog) {
        val canSave = editName.trim().isNotEmpty() && !removingList
        AppSheet(
            onDismissRequest = {
                if (!removingList) {
                    showEditDialog = false
                }
            },
            paneTitle = t.t("taskList.editTitle")
        ) {
            AppSheetHeader(
                title = t.t("taskList.editTitle"),
                closeEnabled = !removingList,
                onClose = { showEditDialog = false }
            )
            Column(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                removeListError?.let { error ->
                    Text(error, color = MaterialTheme.colorScheme.error, style = AppBodySmallTextStyle)
                }
                AppDialogField(t.t("app.taskListName")) {
                    AppTextField(
                        value = editName,
                        onValueChange = { editName = it },
                        placeholder = t.t("app.taskListNamePlaceholder"),
                        contentDescription = t.t("app.taskListName"),
                        enabled = !removingList
                    )
                }
                AppColorPicker(
                    selected = editBackground,
                    enabled = !removingList
                ) { editBackground = it }
                if (allowTaskListDeletion) {
                    AppButton(
                        if (removingList) t.t("common.deleting") else t.t("taskList.deleteList"),
                        onClick = { showRemoveListConfirm = true },
                        style = AppButtonStyle.Danger,
                        enabled = !removingList,
                        modifier = Modifier.bleed(start = 12.dp)
                    )
                }
            }
            AppButton(
                t.t("taskList.save"),
                onClick = {
                    val trimmed = editName.trim()
                    if (trimmed.isNotEmpty()) {
                        val updates = mutableMapOf<String, Any?>("updatedAt" to nowMillis())
                        if (trimmed != taskList.name) updates["name"] = trimmed
                        if (editBackground != taskList.background) updates["background"] = editBackground
                        if (updates.size > 1) {
                            removeListError = null
                            mutationQueue.enqueue(
                                onError = { error -> recordNonFatalException("task_list_update", error) }
                            ) {
                                db.collection("taskLists").document(taskList.id).update(updates.toMap())
                            }
                        }
                        showEditDialog = false
                    }
                },
                enabled = canSave,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }

    if (showRemoveListConfirm) {
        AppConfirmDialog(
            title = t.t("taskList.deleteListConfirm.title"),
            message = t.t("taskList.deleteListConfirm.message"),
            confirmLabel = if (removingList) t.t("common.deleting") else t.t("auth.button.delete"),
            cancelLabel = t.t("common.cancel"),
            destructive = true,
            enabled = !removingList,
            onConfirm = { removeTaskList() },
            onDismiss = { showRemoveListConfirm = false }
        )
    }

    if (showDeleteCompletedConfirm) {
        AppConfirmDialog(
            title = t.t("pages.tasklist.deleteCompletedConfirmTitle"),
            message = t.t(
                "pages.tasklist.deleteCompletedConfirm",
                mapOf("count" to displayTasks.count { it.completed }.toString())
            ),
            confirmLabel = t.t("auth.button.delete"),
            cancelLabel = t.t("common.cancel"),
            destructive = true,
            onConfirm = {
                deleteCompletedTasks()
                showDeleteCompletedConfirm = false
            },
            onDismiss = { showDeleteCompletedConfirm = false }
        )
    }

    if (showShareDialog) {
        val clipboard = LocalClipboard.current
        val copyScope = rememberCoroutineScope()
        val code = currentShareCode
        val qrCode = remember(code) { code?.let(::shareQRCodeBitmap) }
        var shareCopyRevision by remember(code) { mutableIntStateOf(0) }
        LaunchedEffect(shareCopyRevision, code) {
            if (shareCopyRevision == 0) return@LaunchedEffect
            delay(2_000)
            shareCopyRevision = 0
        }
        AppSheet(
            onDismissRequest = { if (!generatingShareCode && !removingShareCode) showShareDialog = false },
            paneTitle = t.t("taskList.shareTitle")
        ) {
            AppSheetHeader(
                title = t.t("taskList.shareTitle"),
                closeEnabled = !generatingShareCode && !removingShareCode,
                onClose = { showShareDialog = false }
            )
            Column(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Text(
                    t.t("taskList.shareDescription"),
                    style = AppBodySmallTextStyle,
                    color = mutedTextColor()
                )
                shareError?.let { error ->
                    Text(
                        error,
                        color = MaterialTheme.colorScheme.error,
                        style = AppBodySmallTextStyle
                    )
                }
                if (!isOnline) ConnectionRequiredNote()
                if (code != null) {
                    qrCode?.let { bitmap ->
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            AppFieldLabel(t.t("taskList.shareQrCode"))
                            Image(
                                bitmap = bitmap.asImageBitmap(),
                                contentDescription = t.t("taskList.shareQrCode"),
                                contentScale = ContentScale.FillBounds,
                                modifier = Modifier
                                    .size(216.dp)
                                    .background(Color.White, RoundedCornerShape(12.dp))
                                    .padding(12.dp)
                            )
                        }
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        AppFieldLabel(t.t("taskList.shareCode"))
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            AppTextField(
                                value = code,
                                onValueChange = {},
                                readOnly = true,
                                monospace = true,
                                modifier = Modifier.weight(1f)
                            )
                            AppButton(
                                if (shareCopyRevision > 0) t.t("common.copied") else t.t("common.copy"),
                                onClick = {
                                    copyScope.launch {
                                        clipboard.setClipEntry(
                                            ClipEntry(ClipData.newPlainText("share_code", shareCodeUrl(code)))
                                        )
                                        if (currentShareCode == code) shareCopyRevision += 1
                                    }
                                },
                                style = AppButtonStyle.Secondary
                            )
                        }
                    }
                    AppButton(
                        if (removingShareCode) t.t("common.deleting") else t.t("taskList.removeShare"),
                        onClick = {
                            scope.launch {
                                removingShareCode = true
                                shareError = null
                                try {
                                    removeShareCode(taskList.id)
                                    logAppEvent("share_code_remove")
                                    currentShareCode = null
                                } catch (_: Exception) {
                                    shareError = t.t("common.error")
                                } finally {
                                    removingShareCode = false
                                }
                            }
                        },
                        style = AppButtonStyle.Danger,
                        enabled = !removingShareCode && isOnline,
                        modifier = Modifier.bleed(start = 12.dp)
                    )
                }
            }
            if (code == null) {
                AppButton(
                    if (generatingShareCode) t.t("common.loading") else t.t("taskList.generateShare"),
                    onClick = {
                        scope.launch {
                            generatingShareCode = true
                            shareError = null
                            try {
                                val generatedCode = generateShareCode(taskList.id)
                                logAppEvent("share_code_generate")
                                currentShareCode = generatedCode
                            } catch (_: Exception) {
                                shareError = t.t("common.error")
                            } finally {
                                generatingShareCode = false
                            }
                        }
                    },
                    enabled = !generatingShareCode && isOnline,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }
    }

    actionTaskId?.let { taskId ->
        val task = displayTasks.firstOrNull { it.id == taskId }
        if (task == null) {
            LaunchedEffect(taskId) {
                actionTaskId = null
            }
        } else {
            key(task.id) {
                var sheetMonth by remember(task.id) {
                    mutableStateOf(CalendarMonth.fromDateKey(task.date) ?: CalendarMonth.current())
                }
                AppSheet(
                    onDismissRequest = { actionTaskId = null },
                    paneTitle = t.t("pages.tasklist.setDate")
                ) {
                    AppSheetHeader(
                        title = task.text.trim().ifEmpty { t.t("pages.tasklist.setDate") },
                        onClose = { actionTaskId = null }
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        AppButton(
                            t.t("pages.tasklist.clearDate"),
                            onClick = {
                                if (task.date.isBlank()) return@AppButton
                                commitDate(task, "")
                                actionTaskId = null
                            },
                            style = AppButtonStyle.Ghost,
                            enabled = task.date.isNotBlank(),
                            modifier = Modifier
                                .bleed(start = 12.dp)
                                .heightIn(min = 48.dp)
                        )
                        Spacer(Modifier.weight(1f))
                        AppPinToggleButton(
                            pinned = task.pinned,
                            onToggle = {
                                togglePinned(task)
                                actionTaskId = null
                            }
                        )
                    }
                    Column(
                        modifier = Modifier
                            .weight(1f, fill = false)
                            .verticalScroll(rememberScrollState())
                    ) {
                        AppSheetCalendarSurface {
                            AppMonthCalendar(
                                month = sheetMonth,
                                onMonthChange = { sheetMonth = it },
                                selectedDateKey = task.date.takeIf { it.isNotBlank() },
                                onSelectDate = { dateKey ->
                                    val nextDate = dateKey.orEmpty()
                                    if (nextDate != task.date) {
                                        commitDate(task, nextDate)
                                    }
                                    actionTaskId = null
                                }
                            )
                        }
                    }
                    if (onAddReminder != null) {
                        AppButton(
                            t.t("reminders.add"),
                            onClick = {
                                actionTaskId = null
                                onAddReminder(ReminderDraft(text = task.text.trim(), date = task.date))
                            },
                            style = AppButtonStyle.Ghost,
                            icon = Icons.Outlined.Notifications,
                            modifier = Modifier.bleed(start = 12.dp)
                        )
                    }
                }
            }
        }
    }
}

private val supportedLanguages = listOf(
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
        } catch (e: Exception) {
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
            } catch (e: Exception) {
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
            } catch (e: Exception) {
                errorMessage = t.t("auth.error.general")
            } finally {
                isDeleting = false
                deleteTarget = null
            }
        }
    }

    @Composable
    fun CopyField(value: String, singleLine: Boolean = true) {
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
                        clipboard.setClipEntry(ClipEntry(ClipData.newPlainText("api_token", value)))
                        copiedValue = value
                    }
                },
                style = AppButtonStyle.Secondary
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
                    CopyField(example.snippet, singleLine = false)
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
                    CopyField(createdToken.orEmpty())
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
                    contentDescription = t.t("settings.apiTokens.endpointLabel")
                )
            }
            AppDialogField(t.t("settings.apiTokens.nameLabel")) {
                AppTextField(
                    value = name,
                    onValueChange = { name = apiTokenNamePrefix(it) },
                    placeholder = t.t("settings.apiTokens.namePlaceholder"),
                    contentDescription = t.t("settings.apiTokens.nameLabel"),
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
                                enabled = !isCreating && !isDeleting && isOnline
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

private fun needsNotificationPermission(context: Context): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
        PackageManager.PERMISSION_GRANTED

private suspend fun enableNotificationPreference(context: Context, uid: String, key: String): String? {
    val token = try {
        sharedListNotificationToken(context, uid)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        return "settings.notifications.unavailable"
    }
    return try {
        saveSharedListNotificationToken(context, uid, token, enablePreference = key)
        null
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        SyncFailureState.report()
        "auth.error.general"
    }
}

private fun disabledNotificationFields(key: String, settings: SettingsState): Map<String, Any> {
    val otherEnabled = if (key == "notifyReminders") settings.notifySharedListUpdates else settings.notifyReminders
    return if (otherEnabled) {
        mapOf(key to false)
    } else {
        mapOf(key to false, "notificationDevices" to FieldValue.delete())
    }
}

@Composable
private fun ColumnScope.PageColumn(title: String, showTopBar: Boolean, content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier
            .widthIn(max = 640.dp)
            .fillMaxWidth()
            .align(Alignment.CenterHorizontally)
            .verticalScroll(rememberScrollState())
            .padding(
                start = if (showTopBar) 16.dp else 24.dp,
                end = if (showTopBar) 16.dp else 24.dp,
                top = if (showTopBar) 8.dp else 40.dp,
                bottom = 40.dp
            ),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        if (!showTopBar) {
            Box(modifier = Modifier.heightIn(min = 48.dp), contentAlignment = Alignment.CenterStart) {
                Text(title, style = AppPageTitleTextStyle, modifier = Modifier.semantics { heading() })
            }
        }
        content()
    }
}

@Composable
private fun PageLoadingIndicator() {
    Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = mutedTextColor(), strokeWidth = 2.dp, modifier = Modifier.size(24.dp))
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
private fun SettingsDivider() {
    HorizontalDivider(thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
}

@Composable
private fun SettingsRow(
    enabled: Boolean = true,
    onClick: (() -> Unit)? = null,
    content: @Composable RowScope.() -> Unit
) {
    Row(
        modifier = Modifier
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
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                value,
                style = AppRowTextStyle,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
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

@Composable
private fun SettingsNavigationRow(
    label: String,
    enabled: Boolean = true,
    onClick: () -> Unit
) {
    SettingsRow(enabled = enabled, onClick = onClick) {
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

@Immutable
private data class ReminderRecurrence(
    val freq: String = "none",
    val interval: Int = 1,
    val weekdays: List<Int> = emptyList(),
    val monthlyBy: String = "day"
) {
    fun toFirestore(): Map<String, Any> =
        mapOf("freq" to freq, "interval" to interval, "weekdays" to weekdays, "monthlyBy" to monthlyBy)
}

@Immutable
private data class ReminderItem(
    val id: String,
    val text: String,
    val date: String,
    val time: String,
    val recurrence: ReminderRecurrence,
    val taskListId: String?,
    val enabled: Boolean,
    val createdAt: Double
) {
    val isPast: Boolean get() = isPastReminder(date, time, recurrence)
}

private data class ReminderValues(
    val text: String,
    val date: String,
    val time: String,
    val recurrence: ReminderRecurrence,
    val taskListId: String?
)

private data class ReminderDraft(val text: String, val date: String)

private enum class RepeatPreset { None, Daily, Weekdays, Weekly, Monthly, MonthlyWeekday, Yearly, Custom }

private const val ReminderTextMaxLength = 200

private fun truncateReminderText(text: String): String {
    if (text.length <= ReminderTextMaxLength) return text
    return if (text.codePointCount(0, text.length) <= ReminderTextMaxLength) {
        text
    } else {
        text.substring(0, text.offsetByCodePoints(0, ReminderTextMaxLength))
    }
}
private val reminderTimePattern = Regex("^([01][0-9]|2[0-3]):[0-5][0-9]$")
private val reminderIntervals = (1..99).toList()
private val customRepeatFreqs = listOf("daily", "weekly", "monthly", "yearly")
private val repeatFreqs = setOf("none", "daily", "weekly", "monthly", "yearly")
private val repeatUnitKeys = mapOf(
    "daily" to "reminders.repeat.unitDay",
    "weekly" to "reminders.repeat.unitWeek",
    "monthly" to "reminders.repeat.unitMonth",
    "yearly" to "reminders.repeat.unitYear"
)
private val repeatSummaryKeys = mapOf(
    "daily" to ("reminders.repeat.daily" to "reminders.repeat.everyNDays"),
    "weekly" to ("reminders.repeat.weekly" to "reminders.repeat.everyNWeeks"),
    "monthly" to ("reminders.repeat.monthly" to "reminders.repeat.everyNMonths"),
    "yearly" to ("reminders.repeat.yearly" to "reminders.repeat.everyNYears")
)
private val nthWeekdayKeys = listOf(
    "reminders.repeat.nth1",
    "reminders.repeat.nth2",
    "reminders.repeat.nth3",
    "reminders.repeat.nth4",
    "reminders.repeat.last"
)

private fun isPastReminder(date: String, time: String, recurrence: ReminderRecurrence): Boolean {
    if (recurrence.freq != "none") return false
    val day = parseTaskInputDate(date) ?: return true
    val parts = time.split(":").mapNotNull(String::toIntOrNull)
    if (parts.size != 2) return true
    val calendar = currentGregorianCalendar().apply {
        this.time = day
        set(Calendar.HOUR_OF_DAY, parts[0])
        set(Calendar.MINUTE, parts[1])
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }
    return calendar.timeInMillis <= System.currentTimeMillis()
}

private fun dateCalendar(dateKey: String): Calendar =
    currentGregorianCalendar().apply { time = parseTaskInputDate(dateKey) ?: Date() }

private fun isoWeekdayOf(dateKey: String): Int = (dateCalendar(dateKey).get(Calendar.DAY_OF_WEEK) + 5) % 7 + 1

private fun dayOfMonthOf(dateKey: String): Int = dateCalendar(dateKey).get(Calendar.DAY_OF_MONTH)

private fun reminderWeekdayOrder(languageTag: String): List<Int> {
    val start = calendarWeekStart(languageTag).let { if (it == Calendar.SUNDAY) 7 else it - 1 }
    return List(7) { ((start - 1 + it) % 7) + 1 }
}

private fun reminderWeekdaySymbol(weekday: Int, languageTag: String, short: Boolean): String {
    val symbols = DateFormatSymbols.getInstance(localeForLanguage(languageTag))
    val calendarDay = weekday % 7 + 1
    return if (short) symbols.shortWeekdays[calendarDay] else symbols.weekdays[calendarDay]
}

private fun presetRecurrence(preset: RepeatPreset, dateKey: String): ReminderRecurrence = when (preset) {
    RepeatPreset.None, RepeatPreset.Custom -> ReminderRecurrence()
    RepeatPreset.Daily -> ReminderRecurrence(freq = "daily")
    RepeatPreset.Weekdays -> ReminderRecurrence(freq = "weekly", weekdays = listOf(1, 2, 3, 4, 5))
    RepeatPreset.Weekly -> ReminderRecurrence(freq = "weekly", weekdays = listOf(isoWeekdayOf(dateKey)))
    RepeatPreset.Monthly -> ReminderRecurrence(freq = "monthly")
    RepeatPreset.MonthlyWeekday -> ReminderRecurrence(freq = "monthly", monthlyBy = "weekday")
    RepeatPreset.Yearly -> ReminderRecurrence(freq = "yearly")
}

private fun detectRepeatPreset(recurrence: ReminderRecurrence, dateKey: String): RepeatPreset =
    RepeatPreset.entries.firstOrNull { it != RepeatPreset.Custom && presetRecurrence(it, dateKey) == recurrence }
        ?: RepeatPreset.Custom

private fun nthWeekdayLabel(t: Translations, dateKey: String): String {
    val nth = minOf((dayOfMonthOf(dateKey) + 6) / 7, 5)
    val weekday = reminderWeekdaySymbol(isoWeekdayOf(dateKey), t.languageTag(), short = false)
    return t.t(nthWeekdayKeys[nth - 1], mapOf("weekday" to weekday))
}

private fun describeRecurrence(t: Translations, recurrence: ReminderRecurrence, dateKey: String): String {
    val languageTag = t.languageTag()
    val keys = repeatSummaryKeys[recurrence.freq] ?: return t.t("reminders.repeat.none")
    if (recurrence == presetRecurrence(RepeatPreset.Weekdays, dateKey)) return t.t("reminders.repeat.weekdays")
    val days = if (recurrence.weekdays.size == 1 && recurrence.interval == 1) {
        reminderWeekdaySymbol(recurrence.weekdays[0], languageTag, short = false)
    } else {
        reminderWeekdayOrder(languageTag)
            .filter { it in recurrence.weekdays }
            .joinToString(", ") { reminderWeekdaySymbol(it, languageTag, short = true) }
    }
    val day = if (recurrence.monthlyBy == "day") {
        t.t("reminders.repeat.dayOfMonth", mapOf("day" to dayOfMonthOf(dateKey).toString()))
    } else {
        nthWeekdayLabel(t, dateKey)
    }
    return t.t(
        if (recurrence.interval == 1) keys.first else keys.second,
        mapOf(
            "n" to recurrence.interval.toString(),
            "days" to days,
            "day" to day,
            "date" to formatDateForLocale(dateKey, languageTag, "MMMM d")
        )
    )
}

private fun epochDayOf(dateKey: String): Long? {
    val date = parseTaskInputDate(dateKey) ?: return null
    val local = currentGregorianCalendar().apply { time = date }
    val utc = GregorianCalendar(TimeZone.getTimeZone("UTC"), Locale.ROOT).apply {
        gregorianChange = Date(Long.MIN_VALUE)
        clear()
        set(local.get(Calendar.YEAR), local.get(Calendar.MONTH), local.get(Calendar.DAY_OF_MONTH))
    }
    return Math.floorDiv(utc.timeInMillis, 86_400_000L)
}

private fun isReminderOccurrence(anchorKey: String, recurrence: ReminderRecurrence, dayKey: String): Boolean {
    val anchorDay = epochDayOf(anchorKey) ?: return false
    val targetDay = epochDayOf(dayKey) ?: return false
    if (targetDay < anchorDay) return false
    val interval = recurrence.interval.toLong()
    val anchor = dateCalendar(anchorKey)
    val day = dateCalendar(dayKey)
    return when (recurrence.freq) {
        "none" -> targetDay == anchorDay
        "daily" -> (targetDay - anchorDay) % interval == 0L
        "weekly" -> {
            val weekIndex = (targetDay - anchorDay + isoWeekdayOf(anchorKey) - 1) / 7
            isoWeekdayOf(dayKey) in recurrence.weekdays && weekIndex % interval == 0L
        }
        "yearly" -> (day.get(Calendar.YEAR) - anchor.get(Calendar.YEAR)) % interval == 0L &&
            day.get(Calendar.MONTH) == anchor.get(Calendar.MONTH) &&
            day.get(Calendar.DAY_OF_MONTH) == anchor.get(Calendar.DAY_OF_MONTH)
        else -> {
            val monthDiff = (day.get(Calendar.YEAR) - anchor.get(Calendar.YEAR)) * 12 +
                day.get(Calendar.MONTH) - anchor.get(Calendar.MONTH)
            when {
                monthDiff % interval != 0L -> false
                recurrence.monthlyBy == "day" -> day.get(Calendar.DAY_OF_MONTH) == anchor.get(Calendar.DAY_OF_MONTH)
                isoWeekdayOf(dayKey) != isoWeekdayOf(anchorKey) -> false
                else -> {
                    val nth = (anchor.get(Calendar.DAY_OF_MONTH) + 6) / 7
                    val dayOfMonth = day.get(Calendar.DAY_OF_MONTH)
                    if (nth >= 5) {
                        dayOfMonth + 7 > day.getActualMaximum(Calendar.DAY_OF_MONTH)
                    } else {
                        (dayOfMonth + 6) / 7 == nth
                    }
                }
            }
        }
    }
}

private fun reminderOccurrenceDots(
    anchorKey: String,
    recurrence: ReminderRecurrence,
    month: CalendarMonth,
    languageTag: String
): Map<String, List<String?>> {
    if (recurrence.freq == "none") return emptyMap()
    return calendarMonthDateKeys(month, calendarWeekStart(languageTag))
        .filter { isReminderOccurrence(anchorKey, recurrence, it) }
        .associateWith { listOf(null) }
}

private fun recurrenceFromMap(value: Any?): ReminderRecurrence? {
    val data = value as? Map<*, *> ?: return null
    val freq = (data["freq"] as? String)?.takeIf { it in repeatFreqs } ?: return null
    val interval = (data["interval"] as? Number)?.toInt()?.takeIf { it in 1..99 } ?: return null
    val monthlyBy = (data["monthlyBy"] as? String)?.takeIf { it == "day" || it == "weekday" } ?: return null
    val weekdays = (data["weekdays"] as? List<*>)
        ?.mapNotNull { (it as? Number)?.toInt()?.takeIf { day -> day in 1..7 } }
        ?: return null
    if ((freq == "weekly") != weekdays.isNotEmpty()) return null
    return ReminderRecurrence(freq, interval, weekdays, monthlyBy)
}

private fun reminderFromMap(id: String, data: Map<*, *>): ReminderItem? {
    if (!isSafeId(id)) return null
    val text = data["text"] as? String ?: return null
    val date = (data["date"] as? String)?.takeIf { parseTaskInputDate(it) != null } ?: return null
    val time = (data["time"] as? String)?.takeIf(reminderTimePattern::matches) ?: return null
    val recurrence = recurrenceFromMap(data["repeat"]) ?: return null
    val enabled = data["enabled"] as? Boolean ?: return null
    val createdAt = (data["createdAt"] as? Number)?.toDouble() ?: return null
    val taskListId = (data["taskListId"] as? String)?.takeIf(::isSafeId)
    return ReminderItem(id, text, date, time, recurrence, taskListId, enabled, createdAt)
}

private fun saveReminder(uid: String, reminder: ReminderItem?, values: ReminderValues) {
    logAppEvent(if (reminder == null) "reminder_create" else "reminder_update") {
        putString("repeat", values.recurrence.freq)
    }
    val collection = Firebase.firestore.collection("reminders")
    val now = nowMillis()
    val fields = mutableMapOf<String, Any?>(
        "text" to values.text,
        "date" to values.date,
        "time" to values.time,
        "repeat" to values.recurrence.toFirestore(),
        "timeZone" to TimeZone.getDefault().id,
        "taskListId" to values.taskListId,
        "updatedAt" to now
    )
    if (reminder != null) {
        if (reminder.isPast) fields["enabled"] = true
        collection.document(reminder.id).update(fields).addOnFailureListener { SyncFailureState.report() }
        return
    }
    fields["ownerUid"] = uid
    fields["enabled"] = true
    fields["nextFireAt"] = null
    fields["createdAt"] = now
    collection.document().set(fields).addOnFailureListener { SyncFailureState.report() }
}

private data class RemindersUiState(
    val reminders: List<ReminderItem> = emptyList(),
    val isLoading: Boolean = true,
    val hasError: Boolean = false
)

@Composable
private fun rememberRemindersState(userId: String?): RemindersUiState {
    var state by remember(userId) { mutableStateOf(RemindersUiState(isLoading = userId != null)) }
    DisposableEffect(userId) {
        val uid = userId ?: return@DisposableEffect onDispose {}
        val listener = SyncListenerRetryController("reminders") { retry ->
            Firebase.firestore.collection("reminders").whereEqualTo("ownerUid", uid)
                .addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                    if (error != null) {
                        state = state.copy(isLoading = false, hasError = true)
                        retry.fail(error)
                        return@addSnapshotListener
                    }
                    val reminders = snapshot?.documents.orEmpty()
                        .mapNotNull { reminderFromMap(it.id, it.data.orEmpty()) }
                        .sortedWith(compareBy<ReminderItem> { it.time }.thenBy { it.createdAt })
                    state = RemindersUiState(reminders = reminders, isLoading = false, hasError = false)
                    retry.markHealthy(snapshot?.metadata?.isServerConfirmed == true)
                }
        }.start()
        onDispose { listener.dispose() }
    }
    return state
}

@Composable
private fun ReminderDraftSheet(
    draft: ReminderDraft,
    taskLists: List<TaskListDetail>,
    userId: String?,
    settingsState: SettingsState,
    notifications: ReminderNotificationState,
    onDone: () -> Unit
) {
    ReminderEditorSheet(
        reminder = null,
        draft = draft,
        taskLists = taskLists,
        onDismiss = onDone,
        onSubmit = { values ->
            if (userId != null) {
                saveReminder(userId, null, values)
                if (!settingsState.isLoading && !settingsState.notifyReminders) notifications.request()
            }
            onDone()
        }
    )
}

@Composable
private fun ReminderNotificationErrorDialog(state: ReminderNotificationState) {
    val message = state.errorMessage ?: return
    val t = LocalTranslations.current
    AppDialog(
        onDismissRequest = { state.errorMessage = null },
        title = t.t("settings.reminderNotifications.title"),
        description = message,
        footer = {
            AppButton(t.t("common.close"), onClick = { state.errorMessage = null }, style = AppButtonStyle.Ghost)
        }
    )
}

private class ReminderNotificationState {
    var isEnabling by mutableStateOf(false)
    var errorMessage by mutableStateOf<String?>(null)
    var request: () -> Unit = {}
}

@Composable
private fun rememberReminderNotificationState(userId: String?): ReminderNotificationState {
    val t = LocalTranslations.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val state = remember { ReminderNotificationState() }

    fun enable(uid: String) {
        scope.launch {
            state.isEnabling = true
            val messageKey = enableNotificationPreference(context, uid, "notifyReminders")
            state.errorMessage = messageKey?.let(t::t)
            if (messageKey == null) logAppEvent("settings_reminder_notifications_change") { putBoolean("enabled", true) }
            state.isEnabling = false
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        val uid = userId
        if (!granted) {
            state.errorMessage = t.t("settings.notifications.permissionDenied")
        } else if (uid != null) {
            enable(uid)
        }
    }

    state.request = request@{
        val uid = userId ?: return@request
        if (state.isEnabling) return@request
        if (needsNotificationPermission(context)) {
            permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            enable(uid)
        }
    }
    return state
}

@Composable
private fun RemindersScreen(
    navController: NavController?,
    userId: String?,
    settingsState: SettingsState,
    externalTaskListsState: OrderedTaskListsUiState<TaskListDetail>? = null
) {
    val t = LocalTranslations.current
    val uiState = rememberRemindersState(userId)
    val taskListsState = externalTaskListsState ?: rememberOrderedTaskListsState(userId, ::parseTaskListDetail)
    val taskLists = taskListsState.taskLists
    val languageTag = t.languageTag()
    var editTarget by remember { mutableStateOf<ReminderItem?>(null) }
    var isCreating by remember { mutableStateOf(false) }
    val notifications = rememberReminderNotificationState(userId)
    val isOnline = rememberIsOnline()
    val notificationsOff = !settingsState.isLoading && !settingsState.notifyReminders
    val showTopBar = navController != null

    DetailScreenScaffold(
        title = t.t("reminders.title"),
        onBack = navController?.let { { it.navigateUp() } },
        showTopBar = showTopBar,
        topBarHeight = 56.dp,
        backgroundColor = MaterialTheme.colorScheme.surfaceDim
    ) {
        PageColumn(t.t("reminders.title"), showTopBar) {
            notifications.errorMessage?.let {
                Text(it, color = MaterialTheme.colorScheme.error, style = AppBodySmallTextStyle)
            }
            if (notificationsOff && uiState.reminders.isNotEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(MaterialTheme.colorScheme.surfaceContainer)
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            t.t("reminders.notificationsOff"),
                            style = AppBodySmallTextStyle,
                            color = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.weight(1f)
                        )
                        AppButton(
                            t.t("reminders.enableNotifications"),
                            onClick = notifications.request,
                            style = AppButtonStyle.Tonal,
                            enabled = !notifications.isEnabling && isOnline
                        )
                    }
                    if (!isOnline) {
                        ConnectionRequiredNote()
                    }
                }
            }
            AppButton(
                t.t("reminders.add"),
                onClick = { isCreating = true },
                style = AppButtonStyle.Tonal,
                icon = Icons.Default.Add,
                modifier = Modifier.fillMaxWidth()
            )
            when {
                uiState.hasError && uiState.reminders.isEmpty() -> Text(
                    t.t("auth.error.general"),
                    color = MaterialTheme.colorScheme.error,
                    style = AppBodySmallTextStyle
                )
                uiState.isLoading -> PageLoadingIndicator()
                uiState.reminders.isEmpty() -> TaskStateNotice(
                    icon = Icons.Outlined.Notifications,
                    titleKey = "reminders.empty",
                    hintKey = "reminders.emptyHint"
                )
                else -> {
                    val (endedReminders, activeReminders) = uiState.reminders.partition { it.isPast }
                    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        if (activeReminders.isNotEmpty()) {
                            ReminderListCard(
                                reminders = activeReminders,
                                taskLists = taskLists,
                                languageTag = languageTag,
                                onEdit = { editTarget = it }
                            )
                        }
                        if (endedReminders.isNotEmpty()) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    t.t("reminders.ended"),
                                    style = AppCaptionTextStyle,
                                    color = mutedTextColor(),
                                    modifier = Modifier
                                        .padding(horizontal = 4.dp)
                                        .semantics { heading() }
                                )
                                ReminderListCard(
                                    reminders = endedReminders,
                                    taskLists = taskLists,
                                    languageTag = languageTag,
                                    onEdit = { editTarget = it }
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (isCreating || editTarget != null) {
        val target = editTarget
        ReminderEditorSheet(
            reminder = target,
            taskLists = taskLists,
            isTaskListsLoading = taskListsState.isLoading,
            onDismiss = {
                isCreating = false
                editTarget = null
            },
            onSubmit = { values ->
                val uid = userId
                if (uid != null) {
                    saveReminder(uid, target, values)
                    if (notificationsOff) notifications.request()
                }
                isCreating = false
                editTarget = null
            },
            onDelete = {
                if (target != null) {
                    Firebase.firestore.collection("reminders").document(target.id).delete()
                        .addOnFailureListener { SyncFailureState.report() }
                    logAppEvent("reminder_delete")
                }
                editTarget = null
            }
        )
    }
}

@Composable
private fun ReminderListCard(
    reminders: List<ReminderItem>,
    taskLists: List<TaskListDetail>,
    languageTag: String,
    onEdit: (ReminderItem) -> Unit
) {
    val t = LocalTranslations.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(MaterialTheme.colorScheme.surfaceContainer)
            .padding(horizontal = 16.dp, vertical = 4.dp)
    ) {
        reminders.forEachIndexed { index, reminder ->
            if (index > 0) SettingsDivider()
            val isPast = reminder.isPast
            val isOn = reminder.enabled && !isPast
            val schedule = if (reminder.recurrence.freq == "none") {
                formatDateForLocale(reminder.date, languageTag, "MMM d EEE")
            } else {
                describeRecurrence(t, reminder.recurrence, reminder.date)
            }
            val taskList = taskLists.firstOrNull { it.id == reminder.taskListId }
            val stateLabel = when {
                isPast -> t.t("reminders.ended")
                !reminder.enabled -> t.t("reminders.paused")
                else -> null
            }
            val accessibleLabel = listOfNotNull(
                reminder.time,
                reminder.text,
                schedule,
                taskList?.name,
                stateLabel
            ).joinToString(", ")
            val switchLabel = "${reminder.text}, ${t.t("reminders.enabled")}"
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 56.dp)
                        .clickable(role = Role.Button) { onEdit(reminder) }
                        .clearAndSetSemantics {
                            contentDescription = accessibleLabel
                            role = Role.Button
                        }
                        .padding(vertical = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.Top
                ) {
                    Text(
                        reminder.time,
                        style = AppHeaderTitleTextStyle.copy(fontFeatureSettings = "tnum"),
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        softWrap = false,
                        modifier = Modifier.widthIn(min = 54.dp)
                    )
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            reminder.text,
                            style = AppRowTextStyle,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Text(
                                schedule,
                                style = AppCaptionTextStyle,
                                color = mutedTextColor(),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            if (taskList != null) {
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    AppListDot(taskList.background)
                                    Text(
                                        taskList.name,
                                        style = AppCaptionTextStyle,
                                        color = mutedTextColor(),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                            if (!reminder.enabled && !isPast) {
                                Text(
                                    t.t("reminders.paused"),
                                    style = AppCaptionTextStyle,
                                    color = mutedTextColor()
                                )
                            }
                        }
                    }
                }
                Box(
                    modifier = Modifier
                        .alpha(if (isPast) 0.5f else 1f)
                        .toggleable(
                            value = isOn,
                            role = Role.Switch,
                            enabled = !isPast,
                            onValueChange = { enabled ->
                                Firebase.firestore.collection("reminders").document(reminder.id)
                                    .update(mapOf("enabled" to enabled, "updatedAt" to nowMillis()))
                                    .addOnFailureListener { SyncFailureState.report() }
                                logAppEvent("reminder_toggle") { putBoolean("enabled", enabled) }
                            }
                        )
                        .semantics { contentDescription = switchLabel }
                        .padding(vertical = 8.dp)
                ) {
                    AppSwitch(checked = isOn, enabled = !isPast)
                }
            }
        }
    }
}

private fun formatReminderTime(context: Context, time: String): String {
    val parts = time.split(":").mapNotNull(String::toIntOrNull)
    if (parts.size != 2) return time
    val calendar = currentGregorianCalendar().apply {
        set(Calendar.HOUR_OF_DAY, parts[0])
        set(Calendar.MINUTE, parts[1])
    }
    return DateFormat.getTimeFormat(context).format(calendar.time)
}

@Composable
private fun ReminderFieldButton(
    text: String,
    icon: ImageVector?,
    contentDescription: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .heightIn(min = 56.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(MaterialTheme.colorScheme.background)
            .border(1.dp, fieldBorderColor(), RoundedCornerShape(12.dp))
            .clickable(role = Role.Button, onClick = onClick)
            .clearAndSetSemantics {
                this.contentDescription = contentDescription
                role = Role.Button
            }
            .padding(horizontal = 16.dp, vertical = 14.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (icon != null) {
            Icon(
                icon,
                contentDescription = null,
                tint = mutedTextColor(),
                modifier = Modifier.size(AppIconMetrics.compactActionIconSize)
            )
        }
        Text(text, style = AppFieldTextStyle, color = MaterialTheme.colorScheme.onSurface, maxLines = 1)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ReminderTimePickerDialog(time: String, onDismiss: () -> Unit, onConfirm: (String) -> Unit) {
    val t = LocalTranslations.current
    val context = LocalContext.current
    val parts = time.split(":").mapNotNull(String::toIntOrNull)
    val state = rememberTimePickerState(
        initialHour = parts.getOrNull(0) ?: 9,
        initialMinute = parts.getOrNull(1) ?: 0,
        is24Hour = DateFormat.is24HourFormat(context)
    )
    AppDialog(
        onDismissRequest = onDismiss,
        title = t.t("reminders.time"),
        footer = {
            AppButton(t.t("common.cancel"), onDismiss, style = AppButtonStyle.Secondary)
            AppButton(
                t.t("reminders.done"),
                { onConfirm(String.format(Locale.ROOT, "%02d:%02d", state.hour, state.minute)) }
            )
        }
    ) {
        TimePicker(state = state, modifier = Modifier.align(Alignment.CenterHorizontally))
    }
}

@Composable
private fun ReminderEditorSheet(
    reminder: ReminderItem?,
    taskLists: List<TaskListDetail>,
    onDismiss: () -> Unit,
    onSubmit: (ReminderValues) -> Unit,
    onDelete: () -> Unit = {},
    draft: ReminderDraft? = null,
    isTaskListsLoading: Boolean = false
) {
    val t = LocalTranslations.current
    val context = LocalContext.current
    val languageTag = t.languageTag()
    val initialDate = reminder?.date
        ?: draft?.date?.takeIf { parseTaskInputDate(it) != null }
        ?: formatTaskInputDate(Date())
    val initialPreset = reminder?.let { detectRepeatPreset(it.recurrence, initialDate) } ?: RepeatPreset.None
    val initialCustom = if (initialPreset == RepeatPreset.Custom && reminder != null) {
        reminder.recurrence
    } else {
        ReminderRecurrence(freq = "weekly", weekdays = listOf(isoWeekdayOf(initialDate)))
    }
    var text by remember { mutableStateOf(reminder?.text ?: draft?.text?.let(::truncateReminderText).orEmpty()) }
    var time by remember { mutableStateOf(reminder?.time ?: "09:00") }
    var showsTimePicker by remember { mutableStateOf(false) }
    var date by remember { mutableStateOf(initialDate) }
    var showsCalendar by remember { mutableStateOf(false) }
    var month by remember { mutableStateOf(CalendarMonth.fromDateKey(initialDate) ?: CalendarMonth.current()) }
    var preset by remember { mutableStateOf(initialPreset) }
    var customFreq by remember { mutableStateOf(initialCustom.freq) }
    var interval by remember { mutableIntStateOf(initialCustom.interval) }
    var weekdays by remember { mutableStateOf(initialCustom.weekdays.toSet()) }
    var monthlyBy by remember { mutableStateOf(initialCustom.monthlyBy) }
    var taskListId by remember(reminder?.id) { mutableStateOf(reminder?.taskListId) }
    var showDeleteDialog by remember { mutableStateOf(false) }
    val title = t.t(if (reminder == null) "reminders.add" else "reminders.edit")
    val recurrence = if (preset == RepeatPreset.Custom) {
        ReminderRecurrence(
            freq = customFreq,
            interval = interval,
            weekdays = if (customFreq == "weekly") weekdays.sorted() else emptyList(),
            monthlyBy = if (customFreq == "monthly") monthlyBy else "day"
        )
    } else {
        presetRecurrence(preset, date)
    }
    val resolvedTaskListId = taskListId?.takeIf { id ->
        isTaskListsLoading || taskLists.any { it.id == id }
    }
    val values = ReminderValues(
        text = text.trim(),
        date = date,
        time = time,
        recurrence = recurrence,
        taskListId = resolvedTaskListId
    )
    val isPast = isPastReminder(values.date, values.time, recurrence)
    val canSubmit = values.text.isNotEmpty() && !isPast && (recurrence.freq != "weekly" || recurrence.weekdays.isNotEmpty())

    AppSheet(onDismissRequest = onDismiss, paneTitle = title) {
        AppSheetHeader(title = title, onClose = onDismiss)
        Column(
            modifier = Modifier
                .weight(1f, fill = false)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            AppTextField(
                value = text,
                onValueChange = { text = truncateReminderText(it) },
                placeholder = t.t("reminders.textPlaceholder"),
                contentDescription = t.t("reminders.textPlaceholder"),
                modifier = Modifier.fillMaxWidth()
            )
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    val timeLabel = formatReminderTime(context, time)
                    ReminderFieldButton(
                        text = timeLabel,
                        icon = null,
                        contentDescription = "${t.t("reminders.time")}, $timeLabel",
                        onClick = { showsTimePicker = true },
                        modifier = Modifier.widthIn(min = 104.dp)
                    )
                    AppSelectField(
                        t.t("reminders.repeat.title"),
                        preset,
                        RepeatPreset.entries.map {
                            it to if (it == RepeatPreset.Custom) {
                                t.t("reminders.repeat.custom")
                            } else {
                                describeRecurrence(t, presetRecurrence(it, date), date)
                            }
                        },
                        { preset = it },
                        Modifier.weight(1f)
                    )
                }
                if (preset == RepeatPreset.Custom) {
                    AppFieldLabel(t.t("reminders.repeat.interval"))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        AppSelectField(
                            t.t("reminders.repeat.interval"),
                            interval,
                            reminderIntervals.map { it to it.toString() },
                            { interval = it },
                            Modifier.weight(1f)
                        )
                        AppSelectField(
                            t.t("reminders.repeat.title"),
                            customFreq,
                            customRepeatFreqs.map { it to t.t(repeatUnitKeys.getValue(it)) },
                            { customFreq = it },
                            Modifier.weight(1f)
                        )
                    }
                    if (customFreq == "weekly") {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            reminderWeekdayOrder(languageTag).forEach { weekday ->
                                val isSelected = weekday in weekdays
                                val longLabel = reminderWeekdaySymbol(weekday, languageTag, short = false)
                                AppButton(
                                    reminderWeekdaySymbol(weekday, languageTag, short = true),
                                    onClick = { weekdays = if (isSelected) weekdays - weekday else weekdays + weekday },
                                    style = if (isSelected) AppButtonStyle.Primary else AppButtonStyle.Tonal,
                                    horizontalPadding = 0.dp,
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 48.dp)
                                        .semantics {
                                            contentDescription = longLabel
                                            selected = isSelected
                                        }
                                )
                            }
                        }
                    }
                    if (customFreq == "monthly") {
                        AppSelectField(
                            t.t("reminders.repeat.title"),
                            monthlyBy,
                            listOf(
                                "day" to t.t("reminders.repeat.dayOfMonth", mapOf("day" to dayOfMonthOf(date).toString())),
                                "weekday" to nthWeekdayLabel(t, date)
                            ),
                            { monthlyBy = it },
                            Modifier.fillMaxWidth()
                        )
                    }
                }
                val dateText = formatDateForLocale(date, languageTag, "MMM d EEE")
                val dateLabel = t.t(if (recurrence.freq == "none") "reminders.date" else "reminders.startDate")
                ReminderFieldButton(
                    text = if (recurrence.freq == "none") dateText else "$dateLabel $dateText",
                    icon = Icons.Default.CalendarToday,
                    contentDescription = "$dateLabel, $dateText",
                    onClick = {
                        month = CalendarMonth.fromDateKey(date) ?: month
                        showsCalendar = !showsCalendar
                    },
                    modifier = Modifier.fillMaxWidth()
                )
                if (showsCalendar) {
                    val dotColorsByDate = remember(date, recurrence, month, languageTag) {
                        reminderOccurrenceDots(date, recurrence, month, languageTag)
                    }
                    AppSheetCalendarSurface {
                        AppMonthCalendar(
                            month = month,
                            onMonthChange = { month = it },
                            selectedDateKey = date,
                            onSelectDate = { next ->
                                if (next != null) {
                                    date = next
                                    showsCalendar = false
                                }
                            },
                            dotColorsByDate = dotColorsByDate
                        )
                    }
                }
            }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                AppFieldLabel(t.t("reminders.addToTaskList"))
                AppSelectField(
                    t.t("reminders.addToTaskList"),
                    resolvedTaskListId,
                    listOf<Pair<String?, String>>(null to t.t("reminders.addToTaskListNone")) +
                        taskLists.map { it.id to it.name },
                    { taskListId = it },
                    Modifier.fillMaxWidth(),
                    dotColor = { id -> taskLists.firstOrNull { it.id == id }?.background },
                    hasDot = { id -> id != null }
                )
                if (isPast) {
                    Text(t.t("reminders.pastDateTime"), style = AppBodySmallTextStyle, color = mutedTextColor())
                }
                if (reminder != null) {
                    AppButton(
                        t.t("reminders.delete"),
                        onClick = { showDeleteDialog = true },
                        style = AppButtonStyle.Ghost,
                        icon = Icons.Outlined.Delete,
                        modifier = Modifier.bleed(start = 12.dp)
                    )
                }
            }
        }
        AppButton(
            t.t(if (reminder == null) "common.add" else "taskList.save"),
            onClick = { if (canSubmit) onSubmit(values) },
            enabled = canSubmit,
            modifier = Modifier.fillMaxWidth()
        )
    }

    if (showsTimePicker) {
        ReminderTimePickerDialog(
            time = time,
            onDismiss = { showsTimePicker = false },
            onConfirm = {
                time = it
                showsTimePicker = false
            }
        )
    }

    if (showDeleteDialog) {
        AppConfirmDialog(
            title = t.t("reminders.deleteConfirm.title"),
            message = t.t("reminders.deleteConfirm.message"),
            confirmLabel = t.t("reminders.delete"),
            cancelLabel = t.t("common.cancel"),
            destructive = true,
            onConfirm = {
                showDeleteDialog = false
                onDelete()
            },
            onDismiss = { showDeleteDialog = false }
        )
    }
}

@Composable
@OptIn(ExperimentalMaterial3Api::class)
private fun SettingsView(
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
    var emailChangeError by remember { mutableStateOf<String?>(null) }
    var emailChangeSuccess by remember { mutableStateOf(false) }
    var isChangingEmail by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var isDeletingAccount by remember { mutableStateOf(false) }
    var isSigningOut by remember { mutableStateOf(false) }
    var isCheckingPendingWrites by remember { mutableStateOf(false) }
    var hasUnsyncedChanges by remember { mutableStateOf(false) }
    val isOnline = rememberIsOnline()
    val manualLicenses = remember(context) { loadManualLicenses(context) }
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
            updateSettings(disabledNotificationFields(key, uiState))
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

    fun closeEmailChange() {
        showEmailChangeDialog = false
        newEmail = ""
        emailChangeError = null
        emailChangeSuccess = false
    }

    fun submitEmailChange() {
        if (isChangingEmail || !isOnline || newEmail.isBlank()) return
        val trimmedEmail = newEmail.trim()
        emailChangeError = validateEmailField(t, trimmedEmail, rejectBlockedDomain = true)
        if (emailChangeError != null) return
        newEmail = trimmedEmail
        isChangingEmail = true
        scope.launch {
            try {
                val user = Firebase.auth.currentUser ?: return@launch
                withAuthLanguage(uiState.language) { user.verifyBeforeUpdateEmail(trimmedEmail).await() }
                logAppEvent("email_change_requested")
                emailChangeSuccess = true
                newEmail = ""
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
                    Text(
                        t.t("app.loadError"),
                        color = MaterialTheme.colorScheme.error,
                        style = AppBodySmallTextStyle
                    )
                }
                errorMessage?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, style = AppBodySmallTextStyle)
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
                        SettingsNavigationRow(label = t.t("settings.emailChange.title"), enabled = isOnline) {
                            showEmailChangeDialog = true
                        }
                        if (!isOnline) {
                            ConnectionRequiredNote(Modifier.padding(bottom = 12.dp))
                        }
                    } else {
                        Column(
                            modifier = Modifier.padding(top = 4.dp, bottom = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            if (emailChangeSuccess) {
                                Text(
                                    t.t("settings.emailChange.successMessage"),
                                    style = AppBodySmallTextStyle,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(MaterialTheme.colorScheme.surfaceDim)
                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                                        .padding(horizontal = 12.dp, vertical = 8.dp)
                                )
                                AppButton(
                                    t.t("common.close"),
                                    onClick = { closeEmailChange() },
                                    style = AppButtonStyle.Ghost,
                                    modifier = Modifier.align(Alignment.CenterHorizontally)
                                )
                            } else {
                                emailChangeError?.let {
                                    Text(it, color = MaterialTheme.colorScheme.error, style = AppBodySmallTextStyle)
                                }
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    AppFieldLabel(t.t("settings.emailChange.newEmailLabel"))
                                    AppTextField(
                                        value = newEmail,
                                        onValueChange = { newEmail = it },
                                        placeholder = t.t("settings.emailChange.newEmailPlaceholder"),
                                        contentDescription = t.t("settings.emailChange.newEmailLabel"),
                                        enabled = !isChangingEmail,
                                        keyboardOptions = KeyboardOptions(
                                            keyboardType = KeyboardType.Email,
                                            imeAction = ImeAction.Done
                                        ),
                                        keyboardActions = KeyboardActions(onDone = { submitEmailChange() }),
                                        modifier = Modifier.semantics {
                                            contentType = ContentType.NewUsername + ContentType.EmailAddress
                                        }
                                    )
                                }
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
                                        enabled = !isChangingEmail && newEmail.isNotBlank() && isOnline
                                    )
                                }
                            }
                        }
                    }
                    SettingsDivider()
                    SettingsNavigationRow(label = t.t("settings.apiTokens.title"), enabled = userId != null) {
                        showApiTokensDialog = true
                    }
                }
                SettingsSectionCard(title = t.t("settings.preferences.title")) {
                    SettingsSelectRow(
                        label = t.t("settings.language.title"),
                        value = supportedLanguages.firstOrNull { it.first == uiState.language }?.second ?: uiState.language
                    ) { showLanguageDialog = true }
                    SettingsDivider()
                    SettingsSelectRow(
                        t.t("settings.theme.title"),
                        t.t("settings.theme.${uiState.theme}")
                    ) { showThemeDialog = true }
                    SettingsDivider()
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
        fun deleteAccount() {
            if (deletePassword.isEmpty() || isDeletingAccount || !isOnline) return
            val password = deletePassword
            deletePassword = ""
            showDeleteDialog = false
            isDeletingAccount = true
            errorMessage = null
            accountDeletionScope.launch {
                try {
                    val user = Firebase.auth.currentUser ?: throw IllegalStateException("Missing user")
                    val email = user.email ?: throw IllegalStateException("Missing email")
                    user.reauthenticate(EmailAuthProvider.getCredential(email, password)).await()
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
                } catch (e: Exception) {
                    errorMessage = resolveAuthErrorMessage(t, e)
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
                modifier = Modifier.padding(top = 16.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                AppFieldLabel(t.t("auth.form.password"))
                AppTextField(
                    value = deletePassword,
                    onValueChange = { deletePassword = it },
                    placeholder = t.t("auth.form.password"),
                    contentDescription = t.t("auth.form.password"),
                    enabled = !isDeletingAccount,
                    password = true,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { deleteAccount() }),
                    modifier = Modifier.semantics { contentType = ContentType.Password }
                )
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
                    Text(
                        t.t("settings.licenses.loadError"),
                        color = MaterialTheme.colorScheme.error,
                        style = AppBodySmallTextStyle
                    )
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
