package com.lightlist.app

import android.content.Intent
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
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
        find(By.desc(t.t("auth.form.email")))
        val (emailField, passwordField) = device.findObjects(By.clazz("android.widget.EditText"))
        emailField.text = email
        passwordField.text = password
        device.findObjects(By.text(t.t("auth.button.signin"))).last().click()
    }

    private fun addTask(text: String) {
        find(By.clazz("android.widget.EditText")).text = text
        find(By.desc(t.t("common.add"))).click()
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

    @Test
    fun reminderCalendarIsFullyVisible() {
        val email = createAccount()
        launch()
        signIn(email, PASSWORD)
        val shareButton = By.desc(t.t("taskList.share"))
        find(shareButton)
        find(By.desc(t.t("common.back"))).click()
        assertTrue("タスクリスト詳細が閉じない", device.wait(Until.gone(shareButton), TIMEOUT_MS))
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
    fun rejectsWrongPassword() {
        val email = createAccount()
        launch()
        signIn(email, "wrong-password")
        find(By.text(t.t("auth.error.invalidCredential")))
    }
}
