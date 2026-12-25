package com.lightlist.app

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Immutable
import com.google.firebase.firestore.DocumentSnapshot
import androidx.compose.ui.input.key.key
import java.util.Calendar
import java.util.GregorianCalendar
import java.util.Locale
import java.util.Date
import java.util.TimeZone
import com.google.firebase.firestore.FieldValue
import androidx.compose.runtime.key
import androidx.core.net.toUri

private val shareCodePattern = Regex("^[A-Z0-9]{8}$")

fun normalizedShareCode(rawValue: String?): String? {
    val shareCode = rawValue?.trim()?.uppercase(Locale.ROOT) ?: return null
    return shareCode.takeIf(shareCodePattern::matches)
}

fun normalizedShareCodeInput(rawValue: String): String? {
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

fun nowMillis(): Long = System.currentTimeMillis()

@Immutable
data class TaskSummary(
    val id: String,
    val text: String,
    val completed: Boolean,
    val date: String,
    val order: Double,
    val pinned: Boolean
)

val taskOrderComparator = compareBy<TaskSummary> { it.order }.thenBy { it.id }

fun insertTask(tasks: List<TaskSummary>, task: TaskSummary, position: String): List<TaskSummary> =
    if (position == "bottom") {
        tasks + task.copy(order = (tasks.lastOrNull()?.order ?: 0.0) + 1.0)
    } else {
        listOf(task.copy(order = (tasks.firstOrNull()?.order ?: 1.0) - 1.0)) + tasks
    }

data class FirestoreTaskRecord(
    val id: String? = null,
    val text: String? = null,
    val completed: Boolean? = null,
    val date: String? = null,
    val order: Double? = null,
    val pinned: Boolean? = null
)

private val safeIdPattern = Regex("^[A-Za-z0-9_-]{1,128}$")

private val reservedIdKeys = setOf("__proto__", "constructor", "prototype")

fun isSafeId(id: String): Boolean = safeIdPattern.matches(id) && id !in reservedIdKeys

data class FirestoreTaskListRecord(
    val name: String? = null,
    val tasks: Map<String, FirestoreTaskRecord> = emptyMap(),
    val history: List<String> = emptyList(),
    val background: String? = null,
    val shareCode: String? = null
)

data class FirestoreSettingsRecord(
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

fun FirestoreTaskListRecord.taskSummaries(): List<TaskSummary> {
    return tasks.mapNotNull { (taskId, task) -> task.toTaskSummary(taskId) }
        .sortedWith(taskOrderComparator)
}

fun taskListRecordFromMap(data: Map<*, *>): FirestoreTaskListRecord = FirestoreTaskListRecord(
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

fun settingsRecordFromMap(data: Map<*, *>): FirestoreSettingsRecord = FirestoreSettingsRecord(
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

fun isValidSettingsDocument(data: Map<*, *>): Boolean {
    for (key in listOf("theme", "language", "taskInsertPosition")) {
        val value = data[key]
        if (value != null && value !is String) return false
    }
    val autoSort = data["autoSort"]
    if (autoSort != null && autoSort !is Boolean) return false
    return true
}

fun isValidTaskListPreview(data: Map<*, *>): Boolean =
    listOf("name", "background", "shareCode").all { data[it] == null || data[it] is String } &&
        (data["tasks"] == null || data["tasks"] is Map<*, *>) &&
        (data["history"] == null || data["history"] is List<*>)

fun isValidTaskListDocument(id: String, data: Map<String, Any>?): Boolean {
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

data class TaskListSummary(
    val id: String,
    val name: String,
    val remainingTaskCount: Int,
    val background: String?
)

@Immutable
data class TaskListDetail(
    val id: String,
    val name: String,
    val tasks: List<TaskSummary>,
    val history: List<String>,
    val background: String? = null,
    val shareCode: String? = null
)

fun TaskListDetail.toSummary() = TaskListSummary(
    id = id,
    name = name,
    remainingTaskCount = tasks.count { !it.completed && hasTaskContent(it.text, it.date, it.pinned) },
    background = background
)

data class CalendarTask(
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

const val CompletionSettleMillis = 200L

val SettleEasing = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)

fun holdTaskPositions(tasks: List<TaskSummary>, heldIndexes: Map<String, Int>): List<TaskSummary> {
    if (heldIndexes.isEmpty()) return tasks
    val heldTasks = tasks.mapNotNull { task -> heldIndexes[task.id]?.let { task to it } }
        .sortedBy { it.second }
    if (heldTasks.isEmpty()) return tasks
    val result = tasks.filter { it.id !in heldIndexes }.toMutableList()
    heldTasks.forEach { (task, index) -> result.add(index.coerceAtMost(result.size), task) }
    return result
}

data class ParsedTaskInput(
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

private val TASK_INPUT_DATE_PATTERN = Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")

fun currentGregorianCalendar(): GregorianCalendar =
    GregorianCalendar(TimeZone.getDefault(), Locale.ROOT).apply {
        gregorianChange = Date(Long.MIN_VALUE)
    }

fun formatTaskInputDate(date: Date): String {
    val calendar = currentGregorianCalendar().apply { time = date }
    return String.format(
        Locale.ROOT,
        "%04d-%02d-%02d",
        calendar.get(Calendar.YEAR),
        calendar.get(Calendar.MONTH) + 1,
        calendar.get(Calendar.DAY_OF_MONTH)
    )
}

fun taskInputDateFrom(year: Int, month: Int, day: Int): Date? {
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

fun parseTaskInputDate(value: String): Date? {
    if (!TASK_INPUT_DATE_PATTERN.matches(value)) return null
    val parts = value.split('-')
    val year = parts[0].toIntOrNull() ?: return null
    val month = parts[1].toIntOrNull() ?: return null
    val day = parts[2].toIntOrNull() ?: return null
    return taskInputDateFrom(year, month, day)
}

fun nextTaskWeekdayOffset(targetDay: Int, currentDay: Int): Int {
    val diff = targetDay - currentDay
    return if (diff >= 0) diff else diff + 7
}

fun makeTaskOffsetDate(offset: Int): Date? {
    val calendar = currentGregorianCalendar().apply {
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
        add(Calendar.DAY_OF_MONTH, offset)
    }
    return calendar.time.takeIf {
        calendar.get(Calendar.ERA) == GregorianCalendar.AD && calendar.get(Calendar.YEAR) <= 9999
    }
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
            match.groupValues[1].toIntOrNull() ?: return@TaskDatePattern null,
            match.groupValues[2].toIntOrNull() ?: return@TaskDatePattern null,
            match.groupValues[3].toIntOrNull() ?: return@TaskDatePattern null
        )
    },
    TaskDatePattern(Regex("""^(\d{1,2})[-/.](\d{1,2})$TASK_DATE_SPACE_OR_END""")) { match ->
        val month = match.groupValues[1].toIntOrNull() ?: return@TaskDatePattern null
        val day = match.groupValues[2].toIntOrNull() ?: return@TaskDatePattern null
        val currentYear = currentGregorianCalendar().get(Calendar.YEAR)
        val date = taskInputDateFrom(currentYear, month, day) ?: return@TaskDatePattern null
        val today = makeTaskOffsetDate(0) ?: return@TaskDatePattern null
        if (date.before(today)) taskInputDateFrom(currentYear + 1, month, day) else date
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

data class TaskSheetInput(val text: String, val date: String, val pinned: Boolean)

fun resolveTaskSheetInput(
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

fun resolveTaskInput(text: String, t: Translations, currentTask: TaskSummary? = null): ParsedTaskInput {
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

private fun taskDisplayGroup(task: TaskSummary): Int {
    return if (task.completed) 2 else if (task.pinned) 0 else 1
}

fun hasTaskContent(text: String, date: String, pinned: Boolean): Boolean {
    return text.isNotBlank() || date.isNotEmpty() || pinned
}

fun hasTaskContent(task: TaskSummary): Boolean {
    return hasTaskContent(task.text, task.date, task.pinned)
}

fun canReorderTasks(first: TaskSummary, second: TaskSummary, autoSort: Boolean): Boolean {
    return !autoSort || (taskDisplayGroup(first) == taskDisplayGroup(second) && first.date == second.date)
}

fun getDisplayOrderedTasks(tasks: List<TaskSummary>): List<TaskSummary> {
    return tasks.filter(::hasTaskContent).sortedWith(
        compareBy<TaskSummary> { taskDisplayGroup(it) }
            .thenBy { it.order }
            .thenBy { it.id }
    )
}

fun getOrderOrderedTasks(tasks: List<TaskSummary>): List<TaskSummary> {
    return tasks.filter(::hasTaskContent).sortedWith(taskOrderComparator)
}

fun getAutoSortedTasks(tasks: List<TaskSummary>): List<TaskSummary> {
    return assignTaskOrders(tasks.filter(::hasTaskContent).sortedWith(
        compareBy<TaskSummary> { taskDisplayGroup(it) }
            .thenBy { if (it.date.isBlank()) "9999-12-31" else it.date }
            .thenBy { it.order }
            .thenBy { it.id }
    ))
}

// 並びを保ったまま、書き換える task が最少になるように order を割り当てる。
// 最長増加部分列の order は変えず、残りへ前後の中間値を入れる。小数の精度が足りないときだけ全件を連番に戻す
fun assignTaskOrders(tasks: List<TaskSummary>): List<TaskSummary> {
    val tails = mutableListOf<Int>()
    val previous = IntArray(tasks.size)
    tasks.forEachIndexed { index, task ->
        var low = 0
        var high = tails.size
        while (low < high) {
            val middle = (low + high) / 2
            if (tasks[tails[middle]].order < task.order) low = middle + 1 else high = middle
        }
        previous[index] = if (low > 0) tails[low - 1] else -1
        if (low == tails.size) tails.add(index) else tails[low] = index
    }
    val kept = mutableSetOf<Int>()
    var keptIndex = tails.lastOrNull() ?: -1
    while (keptIndex >= 0) {
        kept.add(keptIndex)
        keptIndex = previous[keptIndex]
    }

    val orders = DoubleArray(tasks.size) { tasks[it].order }
    var start = 0
    while (start < orders.size) {
        if (start in kept) {
            start += 1
            continue
        }
        var end = start
        while (end < orders.size && end !in kept) end += 1
        val count = end - start
        val lower = if (start > 0) orders[start - 1] else null
        val upper = if (end < orders.size) orders[end] else null
        for (offset in 1..count) {
            orders[start + offset - 1] = when {
                lower == null -> (upper ?: (count + 1.0)) - (count + 1 - offset)
                upper == null -> lower + offset
                else -> lower + (upper - lower) * offset / (count + 1)
            }
        }
        start = end
    }
    val isIncreasing = orders.indices.all { index ->
        orders[index].isFinite() && (index == 0 || orders[index - 1] < orders[index])
    }
    return tasks.mapIndexed { index, task ->
        task.copy(order = if (isIncreasing) orders[index] else index + 1.0)
    }
}

fun normalizeTasks(tasks: List<TaskSummary>, autoSort: Boolean): List<TaskSummary> {
    return if (autoSort) getAutoSortedTasks(tasks) else assignTaskOrders(tasks.filter(::hasTaskContent))
}

fun buildTaskUpdateData(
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

fun buildHistory(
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
