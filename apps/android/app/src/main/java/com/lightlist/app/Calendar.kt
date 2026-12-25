package com.lightlist.app

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.foundation.LocalIndication
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import com.google.firebase.Firebase
import com.google.firebase.firestore.firestore
import androidx.compose.foundation.border
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.key.key
import androidx.compose.ui.text.input.ImeAction
import java.util.Date
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.outlined.Notifications
import com.google.firebase.firestore.FieldValue
import androidx.compose.runtime.key
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.runtime.saveable.rememberSaveable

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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CalendarScreen(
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
    var selectedDateKey by rememberSaveable { mutableStateOf<String?>(null) }
    var displayedMonth by remember {
        mutableStateOf(CalendarMonth.fromDateKey(selectedDateKey) ?: CalendarMonth.current())
    }
    var showAddTaskSheet by rememberSaveable { mutableStateOf(false) }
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
        if (navController != null) {
            navController.navigate(AppRoute.TaskList.createRoute(taskListId))
        } else {
            selectedTaskListIdState?.value = taskListId
            onOpenTaskList?.invoke()
        }
    }

    fun addCalendarTask(taskListId: String, text: String, pinned: Boolean, dateKey: String): Boolean {
        val trimmed = text.trim()
        val taskListIndex = calendarTaskLists.indexOfFirst { it.id == taskListId }
        if (!hasTaskContent(trimmed, dateKey, pinned) || taskListIndex < 0) return false

        val taskList = calendarTaskLists[taskListIndex]
        val input = resolveTaskSheetInput(trimmed, dateKey, pinned, t)
        if (!hasTaskContent(input.text, input.date, input.pinned)) return false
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
        return true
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

    fun saveCalendarTask(task: CalendarTask, taskListId: String, text: String, pinned: Boolean, dateKey: String): Boolean {
        val trimmed = text.trim()
        val sourceTaskList = calendarTaskLists.firstOrNull { it.id == task.taskListId } ?: return false
        val currentTask = displayedTasks(sourceTaskList).firstOrNull { it.id == task.taskId } ?: return false
        val input = resolveTaskSheetInput(trimmed, dateKey, pinned, t, currentTask)
        val nextText = input.text
        val textChanged = nextText != currentTask.text
        val dateChanged = input.date != currentTask.date
        val pinnedChanged = input.pinned != currentTask.pinned
        val isMove = taskListId != task.taskListId && hasTaskContent(nextText, input.date, input.pinned)
        if (!textChanged && !dateChanged && !pinnedChanged && !isMove) return true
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
            return true
        }

        val targetTaskList = calendarTaskLists.firstOrNull { it.id == taskListId } ?: return false
        val orderedTargetTasks = displayedTasks(targetTaskList)
        if (orderedTargetTasks.any { it.id == task.taskId }) return false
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
        return true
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
                sourceTaskKey = task.id,
                initialText = task.text,
                initialPinned = task.pinned,
                initialDateKey = task.dateKey,
                onDismiss = { editingTask = null },
                onSubmit = { taskListId, text, pinned, dateKey ->
                    haptic.performHapticFeedback(HapticFeedbackType.ContextClick)
                    val saved = saveCalendarTask(task, taskListId, text, pinned, dateKey)
                    if (saved) editingTask = null
                    saved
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
    sourceTaskKey: String? = null,
    initialText: String,
    initialPinned: Boolean,
    initialDateKey: String?,
    onDismiss: () -> Unit,
    onSubmit: (taskListId: String, text: String, pinned: Boolean, dateKey: String) -> Boolean,
    onAddReminder: ((ReminderDraft) -> Unit)? = null
) {
    val t = LocalTranslations.current
    var taskListId by rememberSaveable {
        mutableStateOf(
            if (taskLists.any { it.id == initialTaskListId }) initialTaskListId
            else taskLists.firstOrNull()?.id.orEmpty()
        )
    }
    var text by rememberSaveable { mutableStateOf(initialText) }
    var pinned by rememberSaveable { mutableStateOf(initialPinned) }
    var dateKey by rememberSaveable { mutableStateOf(initialDateKey?.takeIf { it.isNotBlank() }) }
    var month by remember { mutableStateOf(CalendarMonth.fromDateKey(dateKey) ?: CalendarMonth.current()) }
    val textFocusRequester = remember { FocusRequester() }
    var saveFailed by remember(taskListId, text, pinned, dateKey) { mutableStateOf(false) }
    val canSubmit = (isEditing || text.trim().isNotEmpty() || pinned || dateKey != null) && taskListId.isNotEmpty()

    fun submit() {
        if (!canSubmit) return
        saveFailed = !onSubmit(taskListId, text.trim(), pinned, dateKey.orEmpty())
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
            if (saveFailed) {
                Text(t.t("common.error"), color = MaterialTheme.colorScheme.error)
            }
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
            if (sourceTaskKey != null && onAddReminder != null) {
                val reminder = LocalReminders.current.byTask[sourceTaskKey]
                AppButton(
                    t.t(if (reminder == null) "reminders.add" else "reminders.edit"),
                    onClick = {
                        onAddReminder(
                            ReminderDraft(
                                text = text.trim(),
                                date = dateKey.orEmpty(),
                                sourceTaskKey = sourceTaskKey,
                                reminder = reminder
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

sealed interface CalendarListItem {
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
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .clickable(role = Role.Button, onClick = onSelectDate)
                            .heightIn(min = 24.dp)
                            .wrapContentHeight()
                    ) {
                        Text(dateLabel, style = metaTextStyle, color = mutedText)
                        ReminderBell(task.id)
                    }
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
