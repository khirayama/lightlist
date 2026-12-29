package com.lightlist.app

import androidx.compose.ui.res.painterResource
import androidx.compose.foundation.Image
import androidx.compose.foundation.Canvas
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.material3.SwitchDefaults
import androidx.compose.ui.graphics.addOutline
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.focusGroup
import androidx.compose.foundation.shape.GenericShape
import androidx.compose.material3.LocalRippleThemeConfiguration
import androidx.compose.material3.RippleDefaults
import androidx.compose.material3.ripple
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.semantics.error
import androidx.compose.ui.unit.Density
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.text.format.DateFormat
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
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.size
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
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.hintText
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.core.content.ContextCompat
import kotlinx.coroutines.delay
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.ui.geometry.Offset
import java.util.Calendar
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.Date
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.MultiFormatWriter
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.material.icons.filled.Check
import androidx.compose.ui.res.vectorResource
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.ModalBottomSheetProperties
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.style.ResolvedTextDirection
import androidx.compose.ui.unit.isSpecified
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

private val TaskListBackgroundOptions = listOf<String?>(
    null,
    "#F87171",
    "#FBBF24",
    "#34D399",
    "#38BDF8",
    "#818CF8",
    "#A78BFA"
)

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

val GenInterfaceJPBodyFontFamily = FontFamily(
    Font(R.font.gen_interface_jp_regular, FontWeight.Normal),
    Font(R.font.gen_interface_jp_medium, FontWeight.Medium),
    Font(R.font.gen_interface_jp_semibold, FontWeight.SemiBold),
    Font(R.font.gen_interface_jp_bold, FontWeight.Bold),
)

val GenInterfaceJPDisplayFontFamily = FontFamily(
    Font(R.font.gen_interface_jp_display_bold, FontWeight.Bold),
)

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
fun LightlistTheme(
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
            LocalRippleThemeConfiguration provides RippleDefaults.InsetFocusRingThemeConfiguration,
            LocalIndication provides AppIndication,
            content = content
        )
    }
}

// 円形に clip した部品でも輪が欠けないよう、正方形に近い部品は円で囲む
private val AppIndication = ripple(
    focusRingShape = GenericShape { size, layoutDirection ->
        val shape = if (size.maxDimension <= size.minDimension * 1.3f) CircleShape else RoundedCornerShape(12.dp)
        addOutline(shape.createOutline(size, layoutDirection, Density(1f)))
    }
)

// 処理中に無効化した欄のフォーカスを、処理が終わったら戻す
class FormFocus {
    val requester = FocusRequester()
    private var isSaved = false

    fun save() {
        isSaved = requester.saveFocusedChild()
    }

    fun restore() {
        if (isSaved) requester.restoreFocusedChild()
        isSaved = false
    }
}

@Composable
fun rememberFormFocus(isBusy: Boolean): FormFocus {
    val focus = remember { FormFocus() }
    LaunchedEffect(isBusy) { if (!isBusy) focus.restore() }
    return focus
}

fun Modifier.formFocus(focus: FormFocus): Modifier = focusRequester(focus.requester).focusGroup()

const val TABLET_MIN_WIDTH_DP = 840

object AppIconMetrics {
    val standardActionIconSize = 24.dp
    val headerActionIconSize = 22.dp
    val compactActionIconSize = 20.dp
    val inlineActionIconSize = 18.dp
}

// サイドバーの寸法は 5 つの基準値から導出する（Web `.ll-app-shell` の `--ll-sb-*` と揃える）
object SidebarMetrics {
    val padding = 8.dp
    val iconSize = 20.dp
    val gap = 12.dp
    val rowHeight = 44.dp
    val cornerRadius = 12.dp
    val inset = (rowHeight - iconSize) / 2
    val nudge = iconSize / 16
    val section = rowHeight / 2
    val labelHeight = rowHeight - padding
}

object TaskListDetailMetrics {
    val textFocusInset = 4.dp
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

object AppGray {
    val g300 = Color(0xFFD1D5DB)
    val g400 = Color(0xFF9CA3AF)
    val g500 = Color(0xFF6B7280)
    val g700 = Color(0xFF374151)
}

object AppRed {
    val destructive = Color(0xFFDC2626)
}

val LocalReduceMotion = compositionLocalOf { false }

val LocalOnColoredBackground = compositionLocalOf { false }

private val LocalAppColorScheme = staticCompositionLocalOf { LightColorScheme }

val LocalColoredSystemBarsOwner = staticCompositionLocalOf { mutableStateOf<Any?>(null) }

@Composable
fun AppThemeScope(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LocalAppColorScheme.current,
        typography = LightlistTypography,
    ) {
        CompositionLocalProvider(
            LocalOnColoredBackground provides false,
            LocalContentColor provides MaterialTheme.colorScheme.onSurface,
            LocalIndication provides AppIndication,
            content = content
        )
    }
}

@Composable
fun TaskListColorScope(background: String?, content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (background != null) LightColorScheme else LocalAppColorScheme.current,
        typography = LightlistTypography,
    ) {
        CompositionLocalProvider(
            LocalOnColoredBackground provides (background != null),
            LocalContentColor provides MaterialTheme.colorScheme.onBackground,
            LocalIndication provides AppIndication,
            content = content
        )
    }
}

@Composable
fun ColoredSystemBarsEffect(colored: Boolean) {
    val systemBarsOwner = LocalColoredSystemBarsOwner.current
    val owner = remember { Any() }
    DisposableEffect(colored) {
        systemBarsOwner.value = owner.takeIf { colored }
        // 画面遷移で次の画面が先に設定した値を、消える側が戻さない
        onDispose { if (systemBarsOwner.value === owner) systemBarsOwner.value = null }
    }
}

@Composable
@ReadOnlyComposable
fun isAppDarkTheme(): Boolean = MaterialTheme.colorScheme.background.luminance() < 0.5f

@Composable
@ReadOnlyComposable
fun mutedTextColor(): Color =
    MaterialTheme.colorScheme.onSurface.copy(
        alpha = when {
            isAppDarkTheme() -> 0.68f
            LocalOnColoredBackground.current -> 0.84f
            else -> 0.64f
        }
    )

@Composable
@ReadOnlyComposable
fun mutedIconColor(): Color =
    MaterialTheme.colorScheme.onSurface.copy(
        alpha = when {
            isAppDarkTheme() -> 0.55f
            LocalOnColoredBackground.current -> 0.66f
            else -> 0.5f
        }
    )

@Composable
@ReadOnlyComposable
fun rowActiveColor(): Color =
    MaterialTheme.colorScheme.onSurface.copy(alpha = if (isAppDarkTheme()) 0.1f else 0.07f)

@Composable
@ReadOnlyComposable
private fun subtleOutlineColor(): Color = AppGray.g500

@Composable
@ReadOnlyComposable
fun fieldBorderColor(): Color = AppGray.g500

val AppButtonTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 14.sp,
    fontWeight = FontWeight.SemiBold,
    lineHeight = 20.sp
)

val AppFieldTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 16.sp,
    lineHeight = 24.sp
)

val AppFieldLabelTextStyle = TextStyle(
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

val AppHeaderTitleTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 16.sp,
    fontWeight = FontWeight.SemiBold,
    lineHeight = 24.sp
)

val AppPageTitleTextStyle = TextStyle(
    fontFamily = GenInterfaceJPDisplayFontFamily,
    fontSize = 24.sp,
    fontWeight = FontWeight.Bold,
    lineHeight = 32.sp,
    letterSpacing = 0.24.sp
)

val AppBodySmallTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 14.sp,
    lineHeight = 20.sp
)

val AppRowTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 14.sp,
    fontWeight = FontWeight.Medium,
    lineHeight = 20.sp
)

val AppCaptionRegularTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 12.sp,
    lineHeight = 16.sp
)

val AppCaptionTextStyle = TextStyle(
    fontFamily = GenInterfaceJPBodyFontFamily,
    fontSize = 12.sp,
    fontWeight = FontWeight.SemiBold,
    lineHeight = 16.sp
)

fun Modifier.bleed(start: Dp = 0.dp, end: Dp = 0.dp): Modifier = layout { measurable, constraints ->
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
fun rememberPressScale(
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
fun Modifier.completionRipple(completed: Boolean): Modifier {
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

@Composable
fun CompletionCircle(completed: Boolean, pressScale: Float) {
    val reduceMotion = LocalReduceMotion.current
    val color = mutedIconColor()
    val checkColor = MaterialTheme.colorScheme.onPrimary
    val fillColor by animateColorAsState(
        targetValue = if (completed) color else Color.Transparent,
        animationSpec = if (reduceMotion) snap() else tween(durationMillis = 180),
        label = "completionFillColor"
    )
    val borderColor by animateColorAsState(
        targetValue = if (completed) Color.Transparent else color,
        animationSpec = if (reduceMotion) snap() else tween(durationMillis = 180),
        label = "completionBorderColor"
    )
    val fillScale by animateFloatAsState(
        targetValue = if (completed) 1f else 0.4f,
        animationSpec = if (reduceMotion) {
            snap()
        } else {
            spring(dampingRatio = 0.65f, stiffness = Spring.StiffnessMedium)
        },
        label = "completionFillScale"
    )
    val checkProgress by animateFloatAsState(
        targetValue = if (completed) 1f else 0f,
        animationSpec = if (reduceMotion) snap() else tween(durationMillis = if (completed) 220 else 120, easing = LinearOutSlowInEasing),
        label = "completionCheck"
    )
    Box(
        modifier = Modifier
            .size(TaskListDetailMetrics.completionDotSize)
            .completionRipple(completed)
            .graphicsLayer {
                scaleX = pressScale
                scaleY = pressScale
            }
            .border(1.5.dp, borderColor, CircleShape)
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    scaleX = fillScale
                    scaleY = fillScale
                }
                .background(fillColor, CircleShape)
        )
        Canvas(Modifier.fillMaxSize()) {
            if (checkProgress <= 0f) return@Canvas
            val unit = size.width / 20f
            val path = Path().apply {
                moveTo(5.75f * unit, 10.4f * unit)
                lineTo(8.7f * unit, 13.3f * unit)
                lineTo(14.25f * unit, 7.1f * unit)
            }
            val measure = PathMeasure().apply { setPath(path, false) }
            val visiblePath = Path()
            measure.getSegment(0f, measure.length * checkProgress, visiblePath)
            drawPath(
                path = visiblePath,
                color = checkColor,
                alpha = checkProgress,
                style = Stroke(width = 2f * unit, cap = StrokeCap.Round, join = StrokeJoin.Round)
            )
        }
    }
}

object AppMotion {
    fun <T> releaseSpring() = spring<T>(dampingRatio = 0.55f, stiffness = Spring.StiffnessMediumLow)
}

@Composable
private fun windowWidthDp(): Dp {
    val windowInfo = LocalWindowInfo.current
    return with(LocalDensity.current) { windowInfo.containerSize.width.toDp() }
}

fun shareCodeUrl(code: String): String = "https://lightlist.app/sharecodes/?code=$code"

fun shareQRCodeBitmap(code: String): Bitmap? = runCatching {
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

enum class AppButtonStyle { Primary, Secondary, Tonal, Ghost, Danger, Destructive }

@Composable
fun AppButton(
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
fun AppIconButton(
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
fun AppFieldLabel(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        style = AppFieldLabelTextStyle,
        color = if (isAppDarkTheme()) AppGray.g300 else AppGray.g700,
        modifier = modifier
    )
}

@Composable
fun AppTextField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String? = null,
    enabled: Boolean = true,
    readOnly: Boolean = false,
    monospace: Boolean = false,
    password: Boolean = false,
    singleLine: Boolean = true,
    label: String? = null,
    error: String? = null,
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
                Modifier.semantics {
                    // 編集欄に contentDescription を付けると、入力内容の代わりに読まれる
                    label?.let { hintText = it }
                    error?.let { error(it) }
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
fun AppDialog(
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
fun AppConfirmDialog(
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
fun <T> AppOptionDialog(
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
        Column(modifier = Modifier.padding(top = 8.dp).selectableGroup()) {
            options.forEachIndexed { index, (option, label) ->
                if (index > 0) SettingsDivider()
                val isSelected = selected == option
                val showOptionDot = dotColor != null && (hasDot?.invoke(option) ?: true)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 52.dp)
                        .selectable(selected = isSelected, role = Role.RadioButton) {
                            onSelect(option)
                            onDismiss()
                        }
                        .padding(vertical = 2.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    RadioButton(
                        selected = isSelected,
                        onClick = null,
                        colors = RadioButtonDefaults.colors(
                            selectedColor = MaterialTheme.colorScheme.onSurface,
                            unselectedColor = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    )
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
                }
            }
        }
    }
}

@Composable
fun <T> AppSelectField(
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
fun AppDialogField(label: String, content: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        AppFieldLabel(label)
        content()
    }
}

@Composable
fun AppColorPicker(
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
            Row(modifier = Modifier.selectableGroup(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                TaskListBackgroundOptions.forEach { color ->
                    val isSelected = selected == color
                    Box(
                        modifier = Modifier
                            .size(swatchSize)
                            .clip(CircleShape)
                            .selectable(selected = isSelected, enabled = enabled, role = Role.RadioButton) { onSelect(color) }
                            .semantics { contentDescription = colorLabel(t, color) },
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
fun AppListDot(background: String?, modifier: Modifier = Modifier, size: Dp = 10.dp) {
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
fun AppSwitch(
    checked: Boolean,
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    Switch(
        checked = checked,
        onCheckedChange = null,
        modifier = modifier,
        enabled = enabled,
        colors = SwitchDefaults.colors(
            uncheckedThumbColor = AppGray.g500,
            uncheckedTrackColor = Color.Transparent,
            uncheckedBorderColor = AppGray.g500
        )
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppSheet(
    onDismissRequest: () -> Unit,
    paneTitle: String,
    dismissEnabled: Boolean = true,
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
                properties = DialogProperties(
                    dismissOnBackPress = dismissEnabled,
                    dismissOnClickOutside = dismissEnabled,
                    usePlatformDefaultWidth = false
                )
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
                sheetGesturesEnabled = dismissEnabled,
                properties = ModalBottomSheetProperties(
                    shouldDismissOnBackPress = dismissEnabled,
                    shouldDismissOnClickOutside = dismissEnabled
                ),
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
fun AppSheetHeader(title: String, onClose: () -> Unit, closeEnabled: Boolean = true) {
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
fun AppPinToggleButton(pinned: Boolean, onToggle: () -> Unit, enabled: Boolean = true) {
    val t = LocalTranslations.current
    AppButton(
        text = t.t(if (pinned) "pages.tasklist.unpinTask" else "pages.tasklist.pinTask"),
        onClick = onToggle,
        style = if (pinned) AppButtonStyle.Primary else AppButtonStyle.Tonal,
        enabled = enabled,
        icon = ImageVector.vectorResource(R.drawable.ic_push_pin),
        modifier = Modifier.heightIn(min = 48.dp)
    )
}

@Composable
fun AppSheetCalendarSurface(content: @Composable () -> Unit) {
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

data class CalendarMonth(val year: Int, val month: Int) {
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

fun calendarMonthDateKeys(month: CalendarMonth, weekStart: Int): List<String> {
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
fun AppMonthCalendar(
    month: CalendarMonth,
    onMonthChange: (CalendarMonth) -> Unit,
    selectedDateKey: String?,
    onSelectDate: (String?) -> Unit,
    modifier: Modifier = Modifier,
    dotColorsByDate: Map<String, List<String?>> = emptyMap(),
    dotLabelKey: String = "a11y.hasTasks"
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
                    .semantics {
                        heading()
                        liveRegion = LiveRegionMode.Polite
                    }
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
                        dotLabel = t.t(dotLabelKey),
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
    dotLabel: String,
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
    val dayLabel = remember(formattedDay, isToday, dots.isNotEmpty(), dotLabel, languageTag) {
        buildList {
            add(formattedDay)
            if (isToday) add(t.t("a11y.today"))
            if (dots.isNotEmpty()) add(dotLabel)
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

@Composable
fun ConnectionRequiredNote(modifier: Modifier = Modifier) {
    Text(
        text = LocalTranslations.current.t("common.requiresConnection"),
        modifier = modifier,
        color = mutedTextColor(),
        style = AppBodySmallTextStyle
    )
}

@Composable
fun OfflineNotice(modifier: Modifier = Modifier) {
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
fun StrikethroughText(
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
fun RollingCountText(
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
fun TaskStateNotice(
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
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(24.dp))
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
fun AllTasksCompletedNotice(color: Color, modifier: Modifier = Modifier) {
    TaskStateNotice(
        icon = Icons.Filled.Check,
        titleKey = "pages.tasklist.allCompleted",
        hintKey = "pages.tasklist.allCompletedHint",
        color = color,
        modifier = modifier
    )
}

@Composable
fun TaskLoadingPlaceholder(modifier: Modifier = Modifier, detail: Boolean = false) {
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

fun remainingCountLabel(t: Translations, count: Int): String {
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

fun localizeJoinListError(t: Translations, error: Exception): String =
    t.t(if (error.message == TASK_LIST_NOT_FOUND_ERROR) "pages.sharecode.notFound" else "pages.sharecode.addToOrderError")

private val knownHexColors = mapOf(
    "#F87171" to Color(0xFFF87171),
    "#FBBF24" to Color(0xFFFBBF24),
    "#34D399" to Color(0xFF34D399),
    "#38BDF8" to Color(0xFF38BDF8),
    "#818CF8" to Color(0xFF818CF8),
    "#A78BFA" to Color(0xFFA78BFA),
)

private fun parseHexColor(hex: String): Color {
    knownHexColors[hex]?.let { return it }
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
fun rememberTodayDateKey(): String {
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
fun TodayDateText(modifier: Modifier = Modifier) {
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

@Composable
fun resolveTaskListBackgroundColor(background: String?): Color {
    if (background == null) return MaterialTheme.colorScheme.surfaceDim
    return parseHexColor(background)
}

fun dragAutoScrollSpeed(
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
fun DetailScreenScaffold(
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
fun ScreenScaffold(
    title: String,
    headerEnd: @Composable () -> Unit,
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
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surfaceContainer,
                contentColor = MaterialTheme.colorScheme.onSurface
            ) {
                Column(modifier = Modifier.padding(start = 24.dp, top = 16.dp, end = 24.dp, bottom = 24.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(bottom = 16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Image(
                            painter = painterResource(R.drawable.brand_logo),
                            contentDescription = null,
                            modifier = Modifier.size(24.dp)
                        )
                        Text(
                            title,
                            style = AppPageTitleTextStyle.copy(fontSize = 20.sp, lineHeight = 28.sp),
                            modifier = Modifier
                                .weight(1f)
                                .padding(start = 10.dp)
                                .semantics { heading() }
                        )
                        headerEnd()
                    }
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
fun AppAlert(message: String, isError: Boolean, modifier: Modifier = Modifier) {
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
        modifier = modifier
            .fillMaxWidth()
            .semantics { liveRegion = if (isError) LiveRegionMode.Assertive else LiveRegionMode.Polite }
            .clip(RoundedCornerShape(12.dp))
            .background(background)
            .border(1.dp, border, RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 8.dp)
    )
}

@Composable
fun DragHandleIcon(modifier: Modifier = Modifier) {
    Icon(
        ImageVector.vectorResource(R.drawable.ic_drag_indicator),
        contentDescription = null,
        tint = mutedIconColor(),
        modifier = modifier.size(AppIconMetrics.compactActionIconSize)
    )
}

@Composable
fun ColumnScope.PageColumn(title: String, showTopBar: Boolean, content: @Composable ColumnScope.() -> Unit) {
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
fun PageLoadingIndicator() {
    Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = mutedTextColor(), strokeWidth = 2.dp, modifier = Modifier.size(24.dp))
    }
}
