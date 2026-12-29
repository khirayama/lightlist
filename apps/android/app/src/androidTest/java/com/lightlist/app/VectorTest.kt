package com.lightlist.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.util.Calendar
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith

// shared/test-vectors を Web・iOS・Functions と共有し、同じ入力で同じ結果になることを確かめる
@RunWith(AndroidJUnit4::class)
class VectorTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val model by lazy { JSONObject(read("model")) }

    private fun read(name: String): String =
        instrumentation.context.assets.open("$name.json").bufferedReader().use { it.readText() }

    private fun translations(language: String) = Translations.from(instrumentation.targetContext, language)

    private fun JSONArray.objects(): List<JSONObject> = List(length()) { getJSONObject(it) }

    private fun JSONArray.strings(): List<String> = List(length()) { getString(it) }

    private fun JSONArray.numbers(): List<Double> = List(length()) { getDouble(it) }

    private fun JSONObject.stringOrNull(key: String): String? = if (isNull(key)) null else getString(key)

    private fun JSONObject.toTask() = TaskSummary(
        id = optString("id", "t"),
        text = getString("text"),
        completed = optBoolean("completed"),
        date = getString("date"),
        order = optDouble("order", 1.0),
        pinned = getBoolean("pinned")
    )

    private fun task(id: String, order: Double) =
        TaskSummary(id = id, text = "x", completed = false, date = "", order = order, pinned = false)

    private fun resolveDate(expected: JSONObject?): String {
        if (expected == null) return ""
        expected.optString("date").takeIf { it.isNotEmpty() }?.let { return it }
        val calendar = currentGregorianCalendar()
        val monthDay = expected.optString("monthDay")
        if (monthDay.isNotEmpty()) {
            val year = calendar.get(Calendar.YEAR)
            val thisYear = String.format(Locale.ROOT, "%04d-%s", year, monthDay)
            return if (thisYear >= formatTaskInputDate(calendar.time)) thisYear else "${year + 1}-$monthDay"
        }
        val today = calendar.get(Calendar.DAY_OF_WEEK) - 1
        val offset = if (expected.has("offset")) expected.getInt("offset") else (expected.getInt("weekday") - today + 7) % 7
        calendar.add(Calendar.DAY_OF_MONTH, offset)
        return formatTaskInputDate(calendar.time)
    }

    @Test
    fun identifiersAndDates() {
        val ids = model.getJSONObject("ids")
        (ids.getJSONArray("valid").strings() + "x".repeat(128)).forEach { assertEquals(it, true, isSafeId(it)) }
        (ids.getJSONArray("invalid").strings() + "x".repeat(129)).forEach { assertEquals(it, false, isSafeId(it)) }
        val dates = model.getJSONObject("dates")
        dates.getJSONArray("valid").strings().forEach {
            assertEquals(it, parseTaskInputDate(it)?.let(::formatTaskInputDate))
        }
        dates.getJSONArray("invalid").strings().forEach { assertNull(it, parseTaskInputDate(it)) }
        model.getJSONArray("shareCodes").objects().forEach {
            assertEquals(it.stringOrNull("expected"), normalizedShareCodeInput(it.getString("input")))
        }
        model.getJSONArray("memberKeys").objects().forEach {
            assertEquals(it.getString("expected"), memberKey(it.getString("uid")))
        }
    }

    @Test
    fun taskInputs() {
        model.getJSONArray("taskInputs").objects().forEach {
            val language = it.getString("language")
            val input = it.getString("input")
            val actual = resolveTaskInput(input, translations(language))
            assertEquals(
                "$language: $input",
                Triple(it.getString("text"), resolveDate(it.optJSONObject("date")), it.getBoolean("pinned")),
                Triple(actual.text, actual.date ?: "", actual.pinned)
            )
        }
        model.getJSONArray("taskEdits").objects().forEach {
            val actual = resolveTaskInput(
                it.getString("input"),
                translations(it.getString("language")),
                it.getJSONObject("current").toTask()
            )
            assertEquals(
                it.getString("name"),
                Triple(it.getString("text"), it.getString("date"), it.getBoolean("pinned")),
                Triple(actual.text, actual.date ?: "", actual.pinned)
            )
        }
        model.getJSONArray("sheetInputs").objects().forEach {
            val expected = it.getJSONObject("expected")
            assertEquals(
                it.getString("name"),
                TaskSheetInput(expected.getString("text"), expected.getString("date"), expected.getBoolean("pinned")),
                resolveTaskSheetInput(
                    it.getString("input"),
                    it.getString("date"),
                    it.getBoolean("pinned"),
                    translations(it.getString("language")),
                    it.optJSONObject("current")?.toTask()
                )
            )
        }
    }

    @Test
    fun orders() {
        model.getJSONArray("assignOrders").objects().forEach {
            val tasks = it.getJSONArray("orders").numbers().mapIndexed { index, order -> task("t$index", order) }
            assertEquals(
                it.getString("name"),
                it.getJSONArray("expected").numbers(),
                assignTaskOrders(tasks).map(TaskSummary::order)
            )
        }
        fun JSONObject.pairs(key: String) =
            getJSONArray(key).let { list -> List(list.length()) { list.getJSONArray(it).let { p -> p.getString(0) to p.getDouble(1) } } }
        fun List<TaskSummary>.pairs() = map { it.id to it.order }
        JSONArray(read("task-orders")).objects().forEachIndexed { index, vector ->
            val tasks = vector.getJSONArray("tasks").objects().map { it.toTask() }
            assertEquals("$index", vector.pairs("autoSorted"), getAutoSortedTasks(tasks).pairs())
            assertEquals("$index", vector.pairs("assigned"), assignTaskOrders(tasks).pairs())
            assertEquals("$index", vector.pairs("reversed"), assignTaskOrders(tasks.reversed()).pairs())
            assertEquals(
                "$index",
                vector.getJSONArray("displayed").strings(),
                getDisplayOrderedTasks(tasks).map(TaskSummary::id)
            )
        }
    }

    @Test
    fun historiesAndHeldPositions() {
        model.getJSONArray("histories").objects().forEach {
            assertEquals(
                it.getString("name"),
                it.getJSONArray("expected").strings(),
                buildHistory(it.getString("text"), it.getJSONArray("history").strings(), it.stringOrNull("old"))
            )
        }
        model.getJSONArray("heldPositions").objects().forEach {
            val held = it.getJSONObject("held")
            assertEquals(
                it.getString("name"),
                it.getJSONArray("expected").strings(),
                holdTaskPositions(
                    it.getJSONArray("ids").strings().map { id -> task(id, 1.0) },
                    held.keys().asSequence().associateWith(held::getInt)
                ).map(TaskSummary::id)
            )
        }
    }

    @Test
    fun completedCalendarTasksKeepPosition() {
        fun list(vararg ids: String, completed: Set<String> = emptySet()) = TaskListDetail(
            id = "list",
            name = "list",
            tasks = ids.mapIndexed { index, id -> task(id, index + 1.0).copy(completed = id in completed) },
            history = emptyList()
        )
        fun complete(tasks: List<CalendarTask>, id: String) = tasks.first { it.taskId == id }.copy(completed = true)

        // 自動並び替えで完了したタスクは末尾へ移るが、行は消えるまで元の位置に残る
        val first = complete(flattenCalendarTasks(listOf(list("a", "b", "c", "d")), emptyList()), "b")
        val afterFirst = flattenCalendarTasks(listOf(list("a", "c", "d", "b", completed = setOf("b"))), listOf(first))
        assertEquals(listOf("a", "b", "c", "d"), afterFirst.map(CalendarTask::taskId))
        val second = complete(afterFirst, "a")
        val completed = list("c", "d", "a", "b", completed = setOf("a", "b"))
        assertEquals(
            listOf("a", "b", "c", "d"),
            flattenCalendarTasks(listOf(completed), listOf(first, second)).map(CalendarTask::taskId)
        )
        assertEquals(listOf("c", "d"), flattenCalendarTasks(listOf(completed), emptyList()).map(CalendarTask::taskId))
    }

    @Test
    fun reminderOccurrences() {
        JSONObject(read("reminders")).getJSONArray("occurrences").objects().forEach {
            val rule = it.getJSONObject("repeat")
            val recurrence = ReminderRecurrence(
                freq = rule.getString("freq"),
                interval = rule.getInt("interval"),
                weekdays = rule.getJSONArray("weekdays").numbers().map(Double::toInt),
                monthlyBy = rule.getString("monthlyBy")
            )
            val day = currentGregorianCalendar().apply { time = parseTaskInputDate(it.getString("from"))!! }
            val days = generateSequence(formatTaskInputDate(day.time)) {
                day.add(Calendar.DAY_OF_MONTH, 1)
                formatTaskInputDate(day.time)
            }
                .takeWhile { key -> key <= it.getString("to") }
                .filter { key -> isReminderOccurrence(it.getString("anchor"), recurrence, key) }
                .toList()
            assertEquals(it.getString("name"), it.getJSONArray("days").strings(), days)
        }
    }

    @Test
    fun initialReminderDateTimes() {
        JSONObject(read("reminders")).getJSONArray("initialDateTimes").objects().forEach {
            val (day, clock) = it.getString("now").split("T")
            val (hour, minute) = clock.split(":").map(String::toInt)
            val now = currentGregorianCalendar().apply {
                time = parseTaskInputDate(day)!!
                set(Calendar.HOUR_OF_DAY, hour)
                set(Calendar.MINUTE, minute)
            }.time
            val draftDate = if (it.isNull("draftDate")) null else it.getString("draftDate")
            assertEquals(
                it.getString("name"),
                it.getString("date") to it.getString("time"),
                initialReminderDateTime(draftDate, now)
            )
        }
    }
}
