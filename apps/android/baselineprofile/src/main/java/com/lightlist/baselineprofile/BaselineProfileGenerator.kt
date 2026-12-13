package com.lightlist.baselineprofile

import androidx.benchmark.macro.MacrobenchmarkScope
import androidx.benchmark.macro.junit4.BaselineProfileRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.Direction
import androidx.test.uiautomator.Until
import java.util.regex.Pattern
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

private const val PACKAGE_NAME = "com.lightlist.app"
private const val TIMEOUT_MS = 15_000L
private val SIGN_IN = Pattern.compile("ログイン|Sign In")
private val CALENDAR = Pattern.compile("カレンダー|Calendar")
private val SETTINGS = Pattern.compile("設定|Settings")

// 起動とログイン後の主要画面を辿って Baseline Profile を集める。
// ログイン後の画面は instrumentation 引数 lightlistEmail / lightlistPassword（dev のテスト用アカウント）があるときだけ辿る。
@RunWith(AndroidJUnit4::class)
class BaselineProfileGenerator {
    @get:Rule
    val rule = BaselineProfileRule()

    private val arguments = InstrumentationRegistry.getArguments()

    @Test
    fun generate() = rule.collect(packageName = PACKAGE_NAME, includeInStartupProfile = true) {
        pressHome()
        startActivityAndWait()
        if (signInIfNeeded()) browseTaskLists()
    }

    private fun MacrobenchmarkScope.signInIfNeeded(): Boolean {
        device.waitForIdle()
        val signInLabels = device.findObjects(By.text(SIGN_IN))
        if (signInLabels.isEmpty()) return true
        val email = arguments.getString("lightlistEmail") ?: return false
        val password = arguments.getString("lightlistPassword") ?: return false
        val fields = device.findObjects(By.clazz("android.widget.EditText"))
        if (fields.size < 2) return false
        fields[0].text = email
        fields[1].text = password
        device.findObjects(By.text(SIGN_IN)).last().click()
        return device.wait(Until.gone(By.text(SIGN_IN)), TIMEOUT_MS)
    }

    private fun MacrobenchmarkScope.browseTaskLists() {
        device.wait(Until.hasObject(By.scrollable(true)), TIMEOUT_MS)
        device.findObject(By.scrollable(true))?.let { list ->
            list.setGestureMargin(device.displayWidth / 5)
            list.fling(Direction.DOWN)
            list.fling(Direction.UP)
        }
        val centerY = device.displayHeight / 2
        device.swipe(device.displayWidth * 4 / 5, centerY, device.displayWidth / 5, centerY, 20)
        device.waitForIdle()

        device.pressBack()
        device.wait(Until.hasObject(By.text(CALENDAR)), TIMEOUT_MS)
        device.findObject(By.text(CALENDAR))?.click()
        device.waitForIdle()
        device.pressBack()

        device.wait(Until.hasObject(By.desc(SETTINGS)), TIMEOUT_MS)
        device.findObject(By.desc(SETTINGS))?.click()
        device.waitForIdle()
        device.pressBack()
    }
}
