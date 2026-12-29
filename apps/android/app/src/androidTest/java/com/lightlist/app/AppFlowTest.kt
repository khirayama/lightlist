package com.lightlist.app

import android.content.Intent
import android.graphics.Rect
import android.view.KeyEvent
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
import androidx.test.uiautomator.Direction
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.firestore
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.BeforeClass
import org.junit.Test
import org.junit.runner.RunWith

private const val HOST = "10.0.2.2"
private const val PASSWORD = "e2e-Passw0rd!"
private const val TIMEOUT_MS = 20_000L

// `just android test` が起動した emulator に対し、ログインから同期までを実際の画面操作で確かめる
@RunWith(AndroidJUnit4::class)
class AppFlowTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)
    private val context = instrumentation.targetContext
    private val t = Translations.from(context, resolveDeviceLanguage(context))

    companion object {
        @JvmStatic
        @BeforeClass
        fun connectEmulator() {
            Firebase.auth.useEmulator(HOST, 9199)
            Firebase.firestore.useEmulator(HOST, 8180)
        }
    }

    @Before
    fun signOut() {
        Firebase.auth.signOut()
    }

    private fun send(method: String, url: String, body: JSONObject? = null): String {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.requestMethod = method
        connection.setRequestProperty("Authorization", "Bearer owner")
        if (body != null) {
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(body.toString().toByteArray()) }
        }
        assertEquals(url, 200, connection.responseCode)
        return connection.inputStream.bufferedReader().use { it.readText() }
    }

    private fun createAccount(): String {
        val email = "android-${UUID.randomUUID()}@e2e.lightlist.app"
        send(
            "POST",
            "http://$HOST:9199/identitytoolkit.googleapis.com/v1/accounts:signUp?key=e2e",
            JSONObject(mapOf("email" to email, "password" to PASSWORD, "returnSecureToken" to true))
        )
        return email
    }

    // 保存された内容を、画面を通さずに確かめる
    private fun waitForServer(vararg expected: String) {
        val deadline = System.currentTimeMillis() + TIMEOUT_MS
        while (System.currentTimeMillis() < deadline) {
            val stored = send(
                "GET",
                "http://$HOST:8180/v1/projects/lightlist-dev/databases/(default)/documents/taskLists"
            ).replace(Regex("\\s"), "")
            if (expected.all(stored::contains)) return
            Thread.sleep(200)
        }
        throw AssertionError("保存されない: ${expected.toList()}")
    }

    private fun find(selector: BySelector): UiObject2 {
        val found = device.wait(Until.findObject(selector), TIMEOUT_MS)
        if (found == null) {
            val screen = ByteArrayOutputStream().also(device::dumpWindowHierarchy).toString()
            throw AssertionError("$selector がない: " + Regex("(text|content-desc)=\"([^\"]+)\"").findAll(screen).joinToString { it.value })
        }
        return found
    }

    private fun launch() {
        val intent = Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        context.startActivity(intent)
        device.wait(Until.hasObject(By.pkg(context.packageName).depth(0)), TIMEOUT_MS)
    }

    private fun signIn(email: String, password: String) {
        find(By.hint(t.t("auth.form.email")))
        val (emailField, passwordField) = device.findObjects(By.clazz("android.widget.EditText"))
        emailField.text = email
        passwordField.text = password
        device.findObjects(By.text(t.t("auth.button.signin"))).last().click()
    }

    private fun addTask(text: String) {
        find(By.clazz("android.widget.EditText")).text = text
        find(By.desc(t.t("common.add"))).click()
    }

    // 画面切り替えの途中のタップは届かないため、一覧の位置が止まるまで待つ
    private fun returnToTaskLists() {
        find(By.desc(t.t("taskList.share")))
        find(By.desc(t.t("common.back"))).click()
        var lastBounds: Rect? = null
        val isSettled = device.wait({
            val bounds = it.findObject(By.desc(t.t("settings.title")))?.visibleBounds
            val settled = bounds != null && bounds == lastBounds && !it.hasObject(By.desc(t.t("taskList.share")))
            lastBounds = bounds
            settled
        }, TIMEOUT_MS)
        assertTrue("タスクリスト詳細が閉じない", isSettled)
    }

    // Compose は contentDescription を子の node として公開する
    private fun checkbox(text: String) = By.checkable(true).hasDescendant(By.desc(text))

    @Test
    fun signInAddCompleteAndPersist() {
        val email = createAccount()
        launch()
        signIn(email, PASSWORD)
        find(By.textContains(t.t("app.initialTaskListName"))).click()
        find(By.desc(t.t("taskList.share")))
        addTask("milk")
        find(checkbox("milk"))
        addTask("2030-01-02 eggs")
        find(checkbox("eggs"))
        waitForServer("milk", "eggs", "2030-01-02")

        find(checkbox("milk")).click()
        waitForServer("\"completed\":{\"booleanValue\":true}")

        launch()
        assertTrue(device.wait(Until.hasObject(checkbox("milk").checked(true)), TIMEOUT_MS))
        assertTrue(device.hasObject(checkbox("eggs").checked(false)))
    }

    // 名前は、フォーカスのある node 自身か、その子の node に付く
    private fun waitForFocus(name: String) {
        fun focusedNames() = device.findObject(By.focused(true))
            ?.let { node -> (node.findObjects(By.enabled(true)) + node).flatMap { listOfNotNull(it.text, it.contentDescription) } }
            .orEmpty()
        if (!device.wait({ name in focusedNames() }, TIMEOUT_MS)) throw AssertionError("$name ではなく ${focusedNames()} にフォーカスがある")
    }

    @Test
    fun worksWithHardwareKeyboard() {
        val email = createAccount()
        launch()
        signIn(email, PASSWORD)
        find(By.desc(t.t("taskList.share")))
        addTask("oat milk")
        find(checkbox("oat milk"))
        val addField = find(By.hint(t.t("pages.tasklist.addTaskPlaceholder")))
        assertEquals("編集欄の名前が入力内容の読み上げを隠す", null, addField.contentDescription)

        // 入力候補: 上下で選び、Enter で追加し、Escape で閉じる
        val input = By.clazz("android.widget.EditText")
        val label = By.text("oat milk")
        find(input).text = "oat"
        assertTrue("候補が出ない", device.wait({ it.findObjects(label).size == 2 }, TIMEOUT_MS))
        device.pressKeyCode(KeyEvent.KEYCODE_DPAD_DOWN)
        device.pressKeyCode(KeyEvent.KEYCODE_ENTER)
        assertTrue("候補が追加されない", device.wait({ it.findObjects(checkbox("oat milk")).size == 2 }, TIMEOUT_MS))
        find(input).text = "oat"
        assertTrue("候補が出ない", device.wait({ it.findObjects(label).size == 3 }, TIMEOUT_MS))
        device.pressKeyCode(KeyEvent.KEYCODE_ESCAPE)
        assertTrue("候補が閉じない", device.wait({ it.findObjects(label).size == 2 }, TIMEOUT_MS))
        addTask("oats")
        find(checkbox("oats"))
        waitForServer("oats")
        device.waitForIdle()

        // 編集: Enter で保存、Escape で取り消し、どちらも本文へフォーカスが戻る
        find(By.text("oats")).click()
        find(By.text("oats").clazz("android.widget.EditText").focused(true)).text = "oats y"
        device.pressKeyCode(KeyEvent.KEYCODE_ENTER)
        waitForFocus("oats y")
        waitForServer("oatsy")
        device.pressKeyCode(KeyEvent.KEYCODE_ENTER)
        find(By.text("oats y").clazz("android.widget.EditText").focused(true)).text = "oats z"
        device.pressKeyCode(KeyEvent.KEYCODE_ESCAPE)
        waitForFocus("oats y")

        // 並び替え: ハンドルへ移動し、Alt + 下で動かす
        val top = find(checkbox("oats y")).visibleBounds.top
        repeat(2) { device.pressKeyCode(KeyEvent.KEYCODE_TAB, KeyEvent.META_SHIFT_ON) }
        waitForFocus("${t.t("app.dragHint")}, oats y")
        device.pressKeyCode(KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.META_ALT_ON)
        assertTrue("並び替わらない", device.wait({ (it.findObject(checkbox("oats y"))?.visibleBounds?.top ?: 0) > top }, TIMEOUT_MS))
    }

    @Test
    fun reminderCalendarIsFullyVisible() {
        val email = createAccount()
        launch()
        signIn(email, PASSWORD)
        returnToTaskLists()
        find(By.text(t.t("reminders.title"))).click()
        find(By.text(t.t("reminders.add"))).click()
        find(By.clazz("android.widget.EditText")).click()
        find(By.descStartsWith("${t.t("reminders.date")}, ")).click()

        val month = CalendarMonth.current()
        val lastDay = calendarMonthDateKeys(month, calendarWeekStart(t.languageTag())).last { it.startsWith(month.key) }
        val lastDayCell = By.descStartsWith(formatDateForLocale(lastDay, t.languageTag(), "yMMMMd"))
        // 見切れた日付は、見えている部分だけの大きさになる
        val isRevealed = device.wait({ it.findObject(lastDayCell)?.visibleBounds?.run { width() == height() } == true }, TIMEOUT_MS)
        assertTrue("月カレンダーが見切れている", isRevealed)
    }

    @Test
    fun deletesAccountAfterWrongPassword() {
        val email = createAccount()
        launch()
        signIn(email, PASSWORD)
        returnToTaskLists()
        find(By.desc(t.t("settings.title"))).click()
        find(By.text(t.t("settings.theme.title")))
        val deleteRow = By.text(t.t("settings.danger.deleteAccount"))
        find(By.scrollable(true)).scrollUntil(Direction.DOWN, Until.findObject(deleteRow)).click()

        find(By.clazz("android.widget.EditText")).text = "wrong-password"
        find(By.text(t.t("auth.button.delete"))).click()
        find(By.text(t.t("auth.error.invalidCredential")))
        find(By.clazz("android.widget.EditText")).text = PASSWORD
        find(By.text(t.t("auth.button.delete"))).click()
        find(By.hint(t.t("auth.form.email")))
    }

    @Test
    fun rejectsWrongPassword() {
        val email = createAccount()
        launch()
        signIn(email, "wrong-password")
        find(By.text(t.t("auth.error.invalidCredential")))
    }
}
