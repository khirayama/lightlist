package com.lightlist.app

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.Source
import com.google.firebase.firestore.firestore
import java.util.Locale
import com.google.firebase.FirebaseApp

private var isStartupWarmedUp = false

private fun warmUpStartupData(context: Context) {
    if (isStartupWarmedUp) return
    isStartupWarmedUp = true
    Thread {
        Translations.preload(context)
        val uid = Firebase.auth.currentUser?.uid ?: return@Thread
        val db = Firebase.firestore
        db.collection("settings").document(uid).get(Source.CACHE)
        db.collection("taskListOrder").document(uid).get(Source.CACHE)
        memberTaskListsQuery(db, uid).get(Source.CACHE)
    }.start()
}

class MainActivity : ComponentActivity() {
    private var pendingDeepLink by mutableStateOf<PendingDeepLink?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // 再生成（回転・プロセス復帰）や履歴からの起動で消費済みの Intent を再実行しない
        val isLaunchedFromHistory = intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
        pendingDeepLink = if (savedInstanceState == null && !isLaunchedFromHistory) parseDeepLink(intent) else null

        FirebaseApp.initializeApp(this)
        configureFirestore()
        warmUpStartupData(applicationContext)

        enableEdgeToEdge()
        setContent {
            RootScreen(
                pendingDeepLink = pendingDeepLink,
                onPendingDeepLinkConsumed = { pendingDeepLink = null }
            )
        }
    }

    override fun onStart() {
        super.onStart()
        restartFirestoreNetworkAfterBackground()
    }

    override fun onStop() {
        super.onStop()
        if (!isChangingConfigurations) {
            firestoreBackgroundedAtMillis = SystemClock.elapsedRealtime()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        pendingDeepLink = parseDeepLink(intent)
    }

    private fun parseDeepLink(intent: Intent?): PendingDeepLink? {
        intent?.getStringExtra("taskListId")?.takeIf(::isSafeId)?.let {
            return PendingDeepLink.TaskList(it)
        }
        if (intent?.getBooleanExtra(OPEN_REMINDERS_EXTRA, false) == true || intent?.getStringExtra("reminderId") != null) {
            return PendingDeepLink.Reminders
        }
        val data = intent?.data ?: return null
        val scheme = data.scheme?.lowercase(Locale.ROOT)
        val host = data.host?.lowercase(Locale.ROOT)
        val pathSegments = data.pathSegments

        if (scheme == "https" && host == "lightlist.app" && (data.port == -1 || data.port == 443)) {
            if (pathSegments.size == 1 && pathSegments[0].equals("sharecodes", ignoreCase = true)) {
                normalizedShareCode(data.getQueryParameter("code"))?.let { shareCode ->
                    return PendingDeepLink.ShareCode(shareCode)
                }
            }
        }

        return null
    }
}
