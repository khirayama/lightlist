package com.lightlist.baselineprofile

import android.content.Intent
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import org.junit.After
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

// R8 と resource shrinking を通した build が、画面を描画できるところまで起動することを確かめる。
// 本番の Firebase へ接続しないよう機内モードで動かす（`just android test` の専用端末で実行する）
@RunWith(AndroidJUnit4::class)
class ReleaseLaunchTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)

    @Before
    fun disconnect() {
        device.executeShellCommand("cmd connectivity airplane-mode enable")
    }

    @After
    fun reconnect() {
        device.executeShellCommand("cmd connectivity airplane-mode disable")
    }

    @Test
    fun showsSignIn() {
        instrumentation.context.startActivity(
            Intent()
                .setClassName(PACKAGE_NAME, "$PACKAGE_NAME.MainActivity")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        )
        assertTrue(device.wait(Until.hasObject(By.pkg(PACKAGE_NAME).text(SIGN_IN)), TIMEOUT_MS))
    }
}
