package com.lightlist.app

import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.ImeAction
import android.Manifest
import android.content.Context
import android.text.format.DateFormat
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.TimeInput
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.navigation.NavController
import com.google.firebase.Firebase
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.firestore
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import kotlin.math.roundToInt
import java.util.Calendar
import java.util.GregorianCalendar
import java.util.Locale
import java.util.Date
import java.util.TimeZone
import androidx.compose.ui.res.vectorResource
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import java.text.DateFormatSymbols
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow

@Immutable
data class ReminderRecurrence(
    val freq: String = "none",
    val interval: Int = 1,
    val weekdays: List<Int> = emptyList(),
    val monthlyBy: String = "day"
) {
    fun toFirestore(): Map<String, Any> =
        mapOf("freq" to freq, "interval" to interval, "weekdays" to weekdays, "monthlyBy" to monthlyBy)
}

@Immutable
data class ReminderItem(
    val id: String,
    val text: String,
    val date: String,
    val time: String,
    val recurrence: ReminderRecurrence,
    val taskListId: String?,
    val enabled: Boolean,
    val createdAt: Double,
    val sourceTaskKey: String?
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

data class ReminderDraft(val text: String, val date: String, val sourceTaskKey: String, val reminder: ReminderItem?)

private enum class RepeatPreset { None, Daily, Weekdays, Weekly, Monthly, MonthlyWeekday, Yearly, Custom }

private const val ReminderTextMaxLength = 200

private fun truncateReminderText(text: String): String {
    if (text.length <= ReminderTextMaxLength) return text
    return text.take(ReminderTextMaxLength).dropLastWhile { it.isHighSurrogate() }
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

// 今日の 09:00 を過ぎていたら次の正時、23 時台は翌日の 09:00 から始める
fun initialReminderDateTime(draftDate: String?, now: Date): Pair<String, String> {
    val today = formatTaskInputDate(now)
    val date = draftDate?.takeIf { parseTaskInputDate(it) != null } ?: today
    val calendar = currentGregorianCalendar().apply { time = now }
    val hour = calendar.get(Calendar.HOUR_OF_DAY)
    if (date != today || hour < 9) return date to "09:00"
    if (hour == 23) {
        calendar.add(Calendar.DAY_OF_MONTH, 1)
        return formatTaskInputDate(calendar.time) to "09:00"
    }
    return date to "${hour + 1}:00"
}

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

fun isReminderOccurrence(anchorKey: String, recurrence: ReminderRecurrence, dayKey: String): Boolean {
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
    return ReminderItem(id, text, date, time, recurrence, taskListId, enabled, createdAt, data["sourceTaskKey"] as? String)
}

private fun deleteReminder(reminder: ReminderItem) {
    Firebase.firestore.collection("reminders").document(reminder.id).delete()
        .addOnFailureListener { SyncFailureState.report() }
    logAppEvent("reminder_delete")
}

private fun saveReminder(uid: String, reminder: ReminderItem?, values: ReminderValues, sourceTaskKey: String? = null) {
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
    if (sourceTaskKey != null) fields["sourceTaskKey"] = sourceTaskKey
    fields["ownerUid"] = uid
    fields["enabled"] = true
    fields["nextFireAt"] = null
    fields["createdAt"] = now
    collection.document().set(fields).addOnFailureListener { SyncFailureState.report() }
}

@androidx.compose.runtime.Immutable
data class RemindersUiState(
    val reminders: List<ReminderItem> = emptyList(),
    val isLoading: Boolean = true,
    val hasError: Boolean = false
) {
    val byTask = buildMap {
        for (reminder in reminders) reminder.sourceTaskKey?.let { put(it, reminder) }
    }
}

val LocalReminders = compositionLocalOf { RemindersUiState() }

@Composable
fun ReminderBell(taskKey: String) {
    val reminder = LocalReminders.current.byTask[taskKey] ?: return
    if (reminder.enabled && !reminder.isPast) {
        Icon(
            Icons.Outlined.Notifications,
            contentDescription = LocalTranslations.current.t("reminders.title"),
            tint = mutedTextColor(),
            modifier = Modifier.size(14.dp)
        )
    }
}

@Composable
fun rememberRemindersState(userId: String?): RemindersUiState {
    var state by remember(userId) { mutableStateOf(RemindersUiState(isLoading = userId != null)) }
    DisposableEffect(userId) {
        val uid = userId ?: return@DisposableEffect onDispose {}
        val listener = SyncListenerRetryController("reminders") { retry ->
            var hasAppliedSnapshot = false
            Firebase.firestore.collection("reminders").whereEqualTo("ownerUid", uid)
                .addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                    if (error != null) {
                        state = state.copy(isLoading = false, hasError = true)
                        retry.fail(error)
                        return@addSnapshotListener
                    }
                    retry.markHealthy(snapshot?.metadata?.isServerConfirmed == true)
                    if (hasAppliedSnapshot && snapshot?.documentChanges.orEmpty().isEmpty()) {
                        return@addSnapshotListener
                    }
                    hasAppliedSnapshot = true
                    val reminders = snapshot?.documents.orEmpty()
                        .mapNotNull { reminderFromMap(it.id, it.data.orEmpty()) }
                        .sortedWith(compareBy<ReminderItem> { it.time }.thenBy { it.createdAt })
                    state = RemindersUiState(reminders = reminders, isLoading = false, hasError = false)
                }
        }.start()
        onDispose { listener.dispose() }
    }
    return state
}

@Composable
fun ReminderDraftSheet(
    draft: ReminderDraft,
    taskLists: List<TaskListDetail>,
    userId: String?,
    settingsState: SettingsState,
    notifications: ReminderNotificationState,
    onDone: () -> Unit
) {
    ReminderEditorSheet(
        reminder = draft.reminder,
        draft = draft,
        onDelete = {
            draft.reminder?.let(::deleteReminder)
            onDone()
        },
        taskLists = taskLists,
        onDismiss = onDone,
        onSubmit = { values ->
            if (userId != null) {
                saveReminder(userId, draft.reminder, values, draft.sourceTaskKey)
                if (!settingsState.isLoading && !settingsState.notifyReminders) notifications.request()
            }
            onDone()
        }
    )
}

@Composable
fun ReminderNotificationErrorDialog(state: ReminderNotificationState) {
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

class ReminderNotificationState {
    var isEnabling by mutableStateOf(false)
    var errorMessage by mutableStateOf<String?>(null)
    var request: () -> Unit = {}
}

@Composable
fun rememberReminderNotificationState(userId: String?): ReminderNotificationState {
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
fun RemindersScreen(
    navController: NavController?,
    userId: String?,
    settingsState: SettingsState,
    externalTaskListsState: OrderedTaskListsUiState<TaskListDetail>? = null
) {
    val t = LocalTranslations.current
    val uiState = LocalReminders.current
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
                AppAlert(it, isError = true)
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
                uiState.hasError && uiState.reminders.isEmpty() -> AppAlert(t.t("auth.error.general"), isError = true)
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
            isTaskListsReady = !taskListsState.isLoading && !taskListsState.hasError,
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
                    deleteReminder(target)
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
    var showTextInput by rememberSaveable { mutableStateOf(false) }
    AppDialog(
        onDismissRequest = onDismiss,
        title = t.t("reminders.time"),
        footerStart = {
            AppIconButton(
                icon = ImageVector.vectorResource(if (showTextInput) R.drawable.ic_schedule else R.drawable.ic_keyboard),
                contentDescription = t.t(if (showTextInput) "reminders.timeInputDial" else "reminders.timeInputText"),
                onClick = { showTextInput = !showTextInput }
            )
        },
        footer = {
            AppButton(t.t("common.cancel"), onDismiss, style = AppButtonStyle.Secondary)
            AppButton(
                t.t("reminders.done"),
                { onConfirm(String.format(Locale.ROOT, "%02d:%02d", state.hour, state.minute)) }
            )
        }
    ) {
        if (showTextInput) {
            TimeInput(state = state, modifier = Modifier.align(Alignment.CenterHorizontally))
        } else {
            TimePicker(state = state, modifier = Modifier.align(Alignment.CenterHorizontally))
        }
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
    isTaskListsReady: Boolean = true
) {
    val t = LocalTranslations.current
    val context = LocalContext.current
    val languageTag = t.languageTag()
    val (initialDate, initialTime) = remember {
        reminder?.let { it.date to it.time } ?: initialReminderDateTime(draft?.date, Date())
    }
    val initialPreset = reminder?.let { detectRepeatPreset(it.recurrence, initialDate) } ?: RepeatPreset.None
    val initialCustom = if (initialPreset == RepeatPreset.Custom && reminder != null) {
        reminder.recurrence
    } else {
        ReminderRecurrence(freq = "weekly", weekdays = listOf(isoWeekdayOf(initialDate)))
    }
    var text by remember { mutableStateOf(reminder?.text ?: draft?.text?.let(::truncateReminderText).orEmpty()) }
    var time by remember { mutableStateOf(initialTime) }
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
        !isTaskListsReady || taskLists.any { it.id == id }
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
        val focusManager = LocalFocusManager.current
        val reduceMotion = LocalReduceMotion.current
        val scrollState = rememberScrollState()
        val textFocusRequester = remember { FocusRequester() }
        val dateFocusRequester = remember { FocusRequester() }
        LaunchedEffect(Unit) {
            if (reminder == null && text.isEmpty()) textFocusRequester.requestFocus()
        }
        var scheduleTop by remember { mutableIntStateOf(0) }
        var dateFieldTop by remember { mutableIntStateOf(0) }
        LaunchedEffect(showsCalendar) {
            if (!showsCalendar) return@LaunchedEffect
            // 開いたカレンダーを含む高さがスクロール範囲に反映されるのを待つ
            withFrameNanos {}
            val top = scheduleTop + dateFieldTop
            if (reduceMotion) scrollState.scrollTo(top) else scrollState.animateScrollTo(top)
        }
        AppSheetHeader(title = title, onClose = onDismiss)
        Column(
            modifier = Modifier
                .weight(1f, fill = false)
                .verticalScroll(scrollState),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            AppTextField(
                value = text,
                onValueChange = { text = truncateReminderText(it) },
                placeholder = t.t("reminders.textPlaceholder"),
                label = t.t("reminders.textPlaceholder"),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { if (canSubmit) onSubmit(values) }),
                modifier = Modifier
                    .fillMaxWidth()
                    .focusRequester(textFocusRequester)
            )
            Column(
                modifier = Modifier.onPlaced { scheduleTop = it.positionInParent().y.roundToInt() },
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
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
                    icon = ImageVector.vectorResource(R.drawable.ic_calendar_today),
                    contentDescription = "$dateLabel, $dateText",
                    onClick = {
                        focusManager.clearFocus()
                        month = CalendarMonth.fromDateKey(date) ?: month
                        showsCalendar = !showsCalendar
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .focusRequester(dateFocusRequester)
                        .onPlaced { dateFieldTop = it.positionInParent().y.roundToInt() }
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
                                    dateFocusRequester.requestFocus()
                                }
                            },
                            dotColorsByDate = dotColorsByDate,
                            dotLabelKey = "reminders.title"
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
