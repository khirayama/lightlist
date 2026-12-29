package com.lightlist.app

import androidx.compose.ui.input.key.onPreInterceptKeyBeforeSoftKeyboard
import androidx.compose.foundation.indication
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.stateDescription
import android.content.ClipData
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.foundation.LocalIndication
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.hintText
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.offset
import androidx.compose.ui.unit.sp
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.navigation.NavController
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.CancellationException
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
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.produceState
import androidx.compose.runtime.rememberUpdatedState
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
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
import androidx.compose.ui.layout.HorizontalAlignmentLine
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.boundsInRoot
import java.util.Locale
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.zIndex
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.window.PopupProperties
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.input.pointer.pointerInput
import com.google.firebase.firestore.FieldValue
import androidx.compose.runtime.key
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.Image
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.vectorResource
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size

@Composable
fun TaskListDetailPagerScreen(
    navController: NavController?,
    userId: String?,
    initialTaskListId: String = "__initial__",
    selectedTaskListIdState: MutableState<String?>? = null,
    showTopBar: Boolean = true,
    onEmpty: (() -> Unit)? = if (navController != null) ({ navController.navigateUp() }) else null,
    externalTaskListsState: OrderedTaskListsUiState<TaskListDetail>? = null,
    externalSettingsState: SettingsState? = null,
    onSelectedTaskListChange: ((String) -> Unit)? = null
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
    // 参加直後など、選択したリストが一覧へまだ届いていない間だけ覚えておき、届いたら開く
    var missingTaskListId by rememberSaveable { mutableStateOf<String?>(null) }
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
            val arrivedTaskListId = missingTaskListId?.takeIf { id -> taskLists.any { it.id == id } }
            return arrivedTaskListId?.takeIf { selectedTaskListId == taskLists.first().id } ?: selectedTaskListId
        }
        return taskLists.firstOrNull { it.id == initialTaskListId }?.id ?: taskLists.first().id
    }

    LaunchedEffect(uiState.taskLists, uiState.isLoading, uiState.hasError, selectedTaskListId) {
        if (uiState.isLoading) {
            return@LaunchedEffect
        }
        if (uiState.taskLists.isEmpty()) {
            if (!uiState.hasError) onEmpty?.invoke()
            return@LaunchedEffect
        }
        val resolvedTaskListId = resolveSelectedTaskListId(uiState.taskLists)
        if (uiState.taskLists.none { it.id == selectedTaskListId }) {
            missingTaskListId = selectedTaskListId
        } else if (uiState.taskLists.any { it.id == missingTaskListId }) {
            missingTaskListId = null
        }
        if (resolvedTaskListId != null && resolvedTaskListId != selectedTaskListId) {
            updateSelectedTaskListId(resolvedTaskListId)
        }
    }

    val resolvedTaskListId = resolveSelectedTaskListId(uiState.taskLists)
    val currentOnSelectedTaskListChange by rememberUpdatedState(onSelectedTaskListChange)
    LaunchedEffect(resolvedTaskListId) {
        resolvedTaskListId?.let { currentOnSelectedTaskListChange?.invoke(it) }
    }
    val selectedTaskListIndex = uiState.taskLists.indexOfFirst { it.id == resolvedTaskListId }
        .takeIf { it >= 0 }
        ?: 0
    // pager は表示中の増減時に古い key ラムダを新しい件数で呼ぶため、件数・key・ページを同じ State から読む
    val pagerTaskLists by rememberUpdatedState(uiState.taskLists)
    val pagerState = rememberPagerState(initialPage = selectedTaskListIndex) {
        pagerTaskLists.size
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
                } else if (shouldRestoreNewTaskFocus) {
                    shouldRestoreNewTaskFocus = false
                    pendingNewTaskFocusTaskListId = pagerTaskLists.getOrNull(pagerState.settledPage)?.id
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
                            key = { pagerTaskLists[it].id },
                            modifier = Modifier.fillMaxSize()
                        ) { page ->
                            val taskList = pagerTaskLists.getOrNull(page) ?: return@HorizontalPager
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

private val TaskFirstLineCenter = HorizontalAlignmentLine(::minOf)

private val NEWLINE_REGEX = Regex("[\\r\\n]+")

@Composable
private fun TaskListRow(
    modifier: Modifier = Modifier,
    task: TaskSummary,
    reminderKey: String?,
    isEditing: Boolean,
    isDragged: Boolean,
    isExiting: Boolean,
    allowTaskEditing: Boolean,
    reduceMotion: Boolean,
    taskDragOffset: Float,
    languageTag: String,
    isDue: Boolean,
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
    positionLabel: String,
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

    val displayDate = remember(task.date, languageTag) {
        task.date.takeIf { it.isNotBlank() }?.let { formatDateForLocale(it, languageTag, "MMM d EEE") }
    }
    val handleInteractionSource = remember { MutableInteractionSource() }
    val completionInteractionSource = remember { MutableInteractionSource() }
    val completionPressScale = rememberPressScale(completionInteractionSource, pressedScale = 0.78f)
    val taskLabel = task.text.ifBlank { displayDate ?: t.t("pages.tasklist.noDate") }
    val textFocusRequester = remember { FocusRequester() }
    var returnsFocusToText by remember { mutableStateOf(false) }
    LaunchedEffect(isEditing) {
        if (isEditing || !returnsFocusToText) return@LaunchedEffect
        returnsFocusToText = false
        textFocusRequester.requestFocus()
    }
    val taskTextLineHeight = with(LocalDensity.current) {
        taskTextStyle.fontSize.toDp() * (taskTextStyle.lineHeight.value / taskTextStyle.fontSize.value)
    }
    val taskTextVerticalPadding = ((TaskListDetailMetrics.controlSize - taskTextLineHeight) / 2).coerceAtLeast(0.dp)

    Row(
        modifier = modifier
            .bleed(start = TaskListDetailMetrics.rowBleed, end = TaskListDetailMetrics.rowBleed)
            .fillMaxWidth()
            .then(rowModifier)
            .padding(vertical = TaskListDetailMetrics.rowVerticalPadding)
    ) {
        if (allowTaskEditing) {
            Box(
                modifier = Modifier
                    .alignBy { it.measuredHeight / 2 }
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
                    .indication(handleInteractionSource, LocalIndication.current)
                    .focusable(interactionSource = handleInteractionSource)
                    .semantics {
                        contentDescription = "${t.t("app.dragHint")}, $taskLabel"
                        stateDescription = positionLabel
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
                .alignBy { it.measuredHeight / 2 }
                .bleed(end = TaskListDetailMetrics.completionOverlap)
                .size(TaskListDetailMetrics.controlSize)
                .semantics {
                    contentDescription = taskLabel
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
            CompletionCircle(task.completed, completionPressScale)
        }
        Column(modifier = Modifier.weight(1f).alignBy(TaskFirstLineCenter)) {
            if (displayDate != null) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = TaskListDetailMetrics.dateRowHeight),
                    contentAlignment = Alignment.CenterStart
                ) {
                    Row(
                        modifier = Modifier.padding(top = TaskListDetailMetrics.dateOffset),
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = displayDate,
                            style = if (isDue) taskDateTextStyle.copy(fontWeight = FontWeight.SemiBold) else taskDateTextStyle,
                            color = if (isDue) MaterialTheme.colorScheme.onSurface else mutedTextColor()
                        )
                        if (reminderKey != null) ReminderBell(reminderKey)
                    }
                }
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .focusRequester(textFocusRequester)
                    .layout { measurable, constraints ->
                        // フォーカスの輪が文字に重ならないよう、操作領域だけを開始側へ広げる
                        val inset = TaskListDetailMetrics.textFocusInset.roundToPx()
                        val placeable = measurable.measure(constraints.offset(horizontal = inset))
                        val center = maxOf(TaskListDetailMetrics.controlSize, taskTextLineHeight) / 2
                        layout(placeable.width - inset, placeable.height, mapOf(TaskFirstLineCenter to center.roundToPx())) {
                            placeable.placeRelative(-inset, 0)
                        }
                    }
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
                    )
                    .padding(vertical = taskTextVerticalPadding)
                    .padding(start = TaskListDetailMetrics.textFocusInset)
            ) {
                val textWeight = if (task.pinned && !task.completed) FontWeight.Bold else FontWeight.Medium
                if (isEditing) {
                    var hasFocused by remember { mutableStateOf(false) }
                    var hasCommitted by remember { mutableStateOf(false) }
                    fun handleEscape(event: KeyEvent): Boolean {
                        if (event.key != Key.Escape) return false
                        if (event.type == KeyEventType.KeyUp) {
                            hasCommitted = true
                            returnsFocusToText = true
                            cancelInlineEdit()
                        }
                        return true
                    }
                    val inlineEditKeyModifier = Modifier
                        // IME が Escape で閉じるとフォーカスが外れて保存されるため、変換中でなければ先に受け取る
                        .onPreInterceptKeyBeforeSoftKeyboard { event ->
                            editingTextFieldValue.composition == null && handleEscape(event)
                        }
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
                                        returnsFocusToText = true
                                        completeInlineEdit()
                                    }
                                    true
                                }
                                Key.Escape -> handleEscape(event)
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
                            returnsFocusToText = true
                            completeInlineEdit()
                        }),
                        modifier = Modifier
                            .fillMaxWidth()
                            .focusRequester(focusRequester)
                            .then(inlineEditKeyModifier)
                            .semantics { hintText = t.t("a11y.editTask") }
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
                    .alignBy { it.measuredHeight / 2 }
                    .size(TaskListDetailMetrics.controlSize)
                    .graphicsLayer {
                        scaleX = actionScale
                        scaleY = actionScale
                    }
                    .clip(RoundedCornerShape(12.dp))
                    .clickable(
                        interactionSource = actionInteractionSource,
                        indication = LocalIndication.current,
                        role = Role.Button,
                        onClick = onShowActions
                    )
                    .semantics {
                        val action = when {
                            task.pinned -> t.t("pages.tasklist.unpinTask")
                            displayDate != null -> "${t.t("pages.tasklist.setDate")}: $displayDate"
                            else -> t.t("pages.tasklist.setDate")
                        }
                        contentDescription = if (task.text.isBlank()) action else "$action, ${task.text}"
                    },
                contentAlignment = Alignment.Center
            ) {
                Crossfade(
                    targetState = task.pinned,
                    animationSpec = if (reduceMotion) snap() else tween(durationMillis = 200),
                    label = "trailingActionIcon"
                ) { pinned ->
                    Icon(
                        imageVector = ImageVector.vectorResource(if (pinned) R.drawable.ic_push_pin else R.drawable.ic_calendar_today),
                        contentDescription = null,
                        tint = mutedIconColor(),
                        modifier = Modifier.size(AppIconMetrics.compactActionIconSize)
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TaskListDetailContent(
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
    var newTaskText by rememberSaveable(taskList.id) { mutableStateOf("") }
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
                if (wasImeVisible && !isImeVisible && (isNewTaskInputFocused || editingTaskId != null)) {
                    focusManager.clearFocus(force = true)
                }
                wasImeVisible = isImeVisible
            }
    }
    val viewConfiguration = LocalViewConfiguration.current
    val languageTag = t.languageTag()
    val canSort = remember(autoSort, displayTasks) { !autoSort && displayTasks.size >= 2 }
    val hasCompletedTasks = remember(displayTasks) { displayTasks.any { it.completed } }
    val todayKey = rememberTodayDateKey()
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
    var highlightedHistoryOption by remember(historyOptions) { mutableStateOf<String?>(null) }
    var isHistoryDismissed by remember(newTaskText) { mutableStateOf(false) }
    val showsHistory = isNewTaskInputFocused && historyOptions.isNotEmpty() && !isHistoryDismissed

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
        commitTasks(currentTasks, assignTaskOrders(orderedTasks))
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

    fun saveTaskListDetails() {
        val trimmed = editName.trim()
        if (trimmed.isEmpty()) return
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

    fun submitHistoryOption(option: String) {
        newTaskText = option
        addTask()
        newTaskFocusRequester.requestFocus()
    }

    fun handleHistoryKey(event: KeyEvent): Boolean {
        if (event.type != KeyEventType.KeyDown || !showsHistory) return false
        val index = highlightedHistoryOption?.let(historyOptions::indexOf) ?: -1
        when (event.key) {
            Key.DirectionDown -> highlightedHistoryOption = historyOptions[minOf(index + 1, historyOptions.lastIndex)]
            Key.DirectionUp -> highlightedHistoryOption = historyOptions.getOrNull(index - 1)
            Key.Enter, Key.NumPadEnter -> submitHistoryOption(highlightedHistoryOption ?: return false)
            Key.Escape -> isHistoryDismissed = true
            else -> return false
        }
        return true
    }

    LazyColumn(
        state = lazyListState,
        modifier = Modifier
            .fillMaxSize()
            .onGloballyPositioned { coordinates ->
                taskListCoordinates = coordinates
            }
            .pointerInput(taskList.id) {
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
                                // 編集を始めたタップでは、編集欄がフォーカスを引き継ぐ（外すと IME が閉じて編集も終わる）
                                if (startPosition != null && isTapCandidate && currentNewTaskInputFocus.value && editingTaskId == null) {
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
                        onValueChange = { newTaskText = it.replace(NEWLINE_REGEX, " ") },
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
                            .onPreviewKeyEvent(::handleHistoryKey)
                            .semantics {
                                hintText = t.t("pages.tasklist.addTaskPlaceholder")
                                highlightedHistoryOption?.let { stateDescription = it }
                            }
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
                            expanded = showsHistory,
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
                                val isHighlighted = option == highlightedHistoryOption
                                val bringIntoViewRequester = remember { BringIntoViewRequester() }
                                LaunchedEffect(isHighlighted) {
                                    if (isHighlighted) bringIntoViewRequester.bringIntoView()
                                }
                                DropdownMenuItem(
                                    modifier = Modifier
                                        .bringIntoViewRequester(bringIntoViewRequester)
                                        .background(if (isHighlighted) rowActiveColor() else Color.Transparent)
                                        .semantics { selected = isHighlighted },
                                    text = {
                                        Text(
                                            text = option,
                                            style = AppBodySmallTextStyle,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                    },
                                    onClick = { submitHistoryOption(option) }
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
                                ImageVector.vectorResource(R.drawable.ic_sort),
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
                    reminderKey = if (onAddReminder != null) "${taskList.id}:${task.id}" else null,
                    isEditing = isEditing,
                    isDragged = isDragged,
                    isExiting = exitingTaskIds.contains(task.id),
                    allowTaskEditing = allowTaskEditing,
                    reduceMotion = reduceMotion,
                    taskDragOffset = rowDragOffset,
                    languageTag = languageTag,
                    isDue = !task.completed && task.date.isNotBlank() && task.date <= todayKey,
                    taskTextStyle = taskTextStyle,
                    taskDateTextStyle = taskDateTextStyle,
                    editingTextFieldValue = rowEditingTextFieldValue,
                    onEditingTextFieldValueChange = { nextValue ->
                        val sanitized = nextValue.text.replace(NEWLINE_REGEX, "")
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
                        val currentTasks = pendingDisplayedTasks ?: displayTasks
                        dragOrderedTasks = currentTasks
                        dragStartTaskIds = currentTasks.map { it.id }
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
                    positionLabel = t.t(
                        "a11y.listPosition",
                        mapOf("index" to "${index + 1}", "total" to "${displayTasks.size}")
                    ),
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
            onDismissRequest = { showEditDialog = false },
            paneTitle = t.t("taskList.editTitle"),
            dismissEnabled = !removingList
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
                    AppAlert(error, isError = true)
                }
                AppDialogField(t.t("app.taskListName")) {
                    AppTextField(
                        value = editName,
                        onValueChange = { editName = it },
                        placeholder = t.t("app.taskListNamePlaceholder"),
                        label = t.t("app.taskListName"),
                        enabled = !removingList,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                        keyboardActions = KeyboardActions(onDone = { if (canSave) saveTaskListDetails() })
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
                onClick = { saveTaskListDetails() },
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
        val qrCode by produceState<android.graphics.Bitmap?>(initialValue = null, code) {
            value = code?.let { kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) { shareQRCodeBitmap(it) } }
        }
        var shareCopyRevision by remember(code) { mutableIntStateOf(0) }
        LaunchedEffect(shareCopyRevision, code) {
            if (shareCopyRevision == 0) return@LaunchedEffect
            delay(2_000)
            shareCopyRevision = 0
        }
        AppSheet(
            onDismissRequest = { showShareDialog = false },
            paneTitle = t.t("taskList.shareTitle"),
            dismissEnabled = !generatingShareCode && !removingShareCode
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
                    AppAlert(error, isError = true)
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
                                style = AppButtonStyle.Secondary,
                                modifier = Modifier.semantics {
                                    if (shareCopyRevision > 0) liveRegion = LiveRegionMode.Polite
                                }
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
                                } catch (e: CancellationException) {
                                    throw e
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
                            } catch (e: CancellationException) {
                                throw e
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
                        val sourceTaskKey = "${taskList.id}:${task.id}"
                        val reminder = LocalReminders.current.byTask[sourceTaskKey]
                        AppButton(
                            t.t(if (reminder == null) "reminders.add" else "reminders.edit"),
                            onClick = {
                                actionTaskId = null
                                onAddReminder(ReminderDraft(task.text.trim(), task.date, sourceTaskKey, reminder))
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
