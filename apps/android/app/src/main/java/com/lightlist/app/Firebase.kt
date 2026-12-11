package com.lightlist.app

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.net.ConnectivityManager
import android.net.Network
import android.content.Context
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.Source
import com.google.firebase.firestore.PersistentCacheSettings
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.WriteBatch
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import androidx.core.content.ContextCompat
import com.google.firebase.firestore.SnapshotMetadata
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull
import androidx.compose.ui.input.key.key
import com.google.firebase.firestore.FieldValue
import androidx.compose.runtime.key
import com.google.firebase.analytics.analytics
import com.google.firebase.crashlytics.FirebaseCrashlytics

fun memberKey(userId: String): String = sha256Hex("lightlist-member:$userId")

fun memberTaskListsQuery(db: FirebaseFirestore, userId: String): Query =
    db.collection("taskLists").whereArrayContains("memberKeys", memberKey(userId))

val SnapshotMetadata.isServerConfirmed: Boolean
    get() = !isFromCache && !hasPendingWrites()

private fun exceptionCategory(error: Throwable): String =
    (error as? FirebaseFirestoreException)?.code?.name ?: error::class.java.simpleName

fun log(eventName: String, params: Bundle? = null) {
    if (BuildConfig.DEBUG) {
        val parameterNames = params?.keySet()?.sorted().orEmpty()
        Log.d("analytics", "$eventName params=$parameterNames")
    }
    Firebase.analytics.logEvent(eventName, params)
}

fun log(eventName: String, block: Bundle.() -> Unit) {
    log(eventName, Bundle().apply(block))
}

fun logAppEvent(eventName: String, block: Bundle.() -> Unit = {}) = log("app_$eventName", block)

fun recordNonFatalException(operation: String, error: Throwable? = null) {
    val errorCategory = error?.let(::exceptionCategory)
    log("app_exception") {
        putString("operation", operation)
        errorCategory?.let { putString("error_category", it) }
    }
    val message = errorCategory?.let { "Android $operation failed: $it" }
        ?: "Android $operation failed"
    FirebaseCrashlytics.getInstance().recordException(IllegalStateException(message))
}

private fun recordSyncListenerError(source: String, error: Exception) {
    val errorCategory = exceptionCategory(error)
    log("app_sync_listener_error") {
        putString("source", source)
        putString("error_category", errorCategory)
    }
    FirebaseCrashlytics.getInstance().recordException(
        IllegalStateException("Android sync listener $source failed: $errorCategory")
    )
}

private var isFirestoreConfigured = false

internal fun configureFirestore() {
    if (isFirestoreConfigured) return
    isFirestoreConfigured = true
    Firebase.firestore.firestoreSettings = FirebaseFirestoreSettings.Builder()
        .setLocalCacheSettings(
            PersistentCacheSettings.newBuilder()
                .setSizeBytes(FirebaseFirestoreSettings.CACHE_SIZE_UNLIMITED)
                .build()
        )
        .build()
}

private const val FirestoreRestartBackgroundMillis = 30_000L

var firestoreBackgroundedAtMillis: Long? = null

fun restartFirestoreNetworkAfterBackground() {
    val backgroundedAt = firestoreBackgroundedAtMillis ?: return
    firestoreBackgroundedAtMillis = null
    if (SystemClock.elapsedRealtime() - backgroundedAt < FirestoreRestartBackgroundMillis) return
    val db = Firebase.firestore
    db.disableNetwork().continueWithTask { db.enableNetwork() }
}

// Firestore の listener を張り、失敗したら間隔を伸ばしながら張り直す。dispose で購読と再試行を止める
class SyncListenerRetryController(
    private val source: String,
    private val register: (SyncListenerRetryController) -> ListenerRegistration
) {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    var isDisposed = false
        private set
    private var registration: ListenerRegistration? = null
    private var retryJob: Job? = null
    private var retryDelayMs = 1000L
    private var reportedError = false

    fun start(): SyncListenerRetryController {
        install()
        return this
    }

    private fun install() {
        if (isDisposed) return
        registration?.remove()
        registration = register(this)
    }

    fun fail(error: Exception, retry: Boolean = true) {
        registration?.remove()
        registration = null
        if (isDisposed || !retry) return
        if (!reportedError) {
            recordSyncListenerError(source, error)
            reportedError = true
        }
        if (retryJob?.isActive == true) return
        val delayMs = retryDelayMs
        retryDelayMs = minOf(retryDelayMs * 2, 30000L)
        retryJob = scope.launch {
            delay(delayMs)
            retryJob = null
            install()
        }
    }

    fun markHealthy(isServerConfirmed: Boolean) {
        if (isServerConfirmed) {
            retryDelayMs = 1000L
            reportedError = false
        }
    }

    fun dispose() {
        isDisposed = true
        scope.cancel()
        registration?.remove()
        registration = null
    }
}

@Composable
fun rememberIsOnline(): Boolean {
    val context = LocalContext.current
    var isOnline by remember { mutableStateOf(true) }
    DisposableEffect(context) {
        val manager = context.getSystemService(ConnectivityManager::class.java)
        if (manager == null) {
            onDispose {}
        } else {
            val mainHandler = android.os.Handler(android.os.Looper.getMainLooper())
            fun checkOnline(): Boolean {
                val active = manager.activeNetwork ?: return false
                val caps = manager.getNetworkCapabilities(active) ?: return false
                return caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET)
            }
            isOnline = checkOnline()
            val callback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    mainHandler.post { isOnline = checkOnline() }
                }

                override fun onLost(network: Network) {
                    mainHandler.post { isOnline = checkOnline() }
                }
            }
            manager.registerDefaultNetworkCallback(callback)
            onDispose {
                manager.unregisterNetworkCallback(callback)
                mainHandler.removeCallbacksAndMessages(null)
            }
        }
    }
    return isOnline
}

suspend fun cacheFirstDocument(reference: DocumentReference): DocumentSnapshot =
    try {
        reference.get(Source.CACHE).await()
    } catch (_: FirebaseFirestoreException) {
        reference.get().await()
    }

fun commitReportingFailure(batch: WriteBatch) {
    batch.commit().addOnFailureListener { SyncFailureState.report() }
}

private const val PendingWritesCheckMillis = 1000L

suspend fun hasPendingWrites(): Boolean =
    withTimeoutOrNull(PendingWritesCheckMillis) {
        runCatching { Firebase.firestore.waitForPendingWrites().await() }
        false
    } ?: true

fun needsNotificationPermission(context: Context): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
        PackageManager.PERMISSION_GRANTED

suspend fun enableNotificationPreference(context: Context, uid: String, key: String): String? {
    val token = try {
        sharedListNotificationToken(context, uid)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        return "settings.notifications.unavailable"
    }
    return try {
        saveSharedListNotificationToken(context, uid, token, enablePreference = key)
        null
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        SyncFailureState.report()
        "auth.error.general"
    }
}

fun disabledNotificationFields(key: String, settings: SettingsState): Map<String, Any> {
    val otherEnabled = if (key == "notifyReminders") settings.notifySharedListUpdates else settings.notifyReminders
    return if (otherEnabled) {
        mapOf(key to false)
    } else {
        mapOf(key to false, "notificationDevices" to FieldValue.delete())
    }
}
