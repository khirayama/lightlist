package com.lightlist.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.Source
import com.google.firebase.firestore.firestore
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull
import java.util.UUID

private const val SHARED_LIST_NOTIFICATION_CHANNEL_ID = "shared_list_updates"
private const val REMINDER_NOTIFICATION_CHANNEL_ID = "reminders"
private const val REMINDER_NOTIFICATION_CHANNEL_NAME_KEY = "reminderChannelName"
internal const val OPEN_REMINDERS_EXTRA = "openReminders"
private const val SHARED_LIST_NOTIFICATION_DEVICE_ID_KEY = "deviceId"
private const val SHARED_LIST_NOTIFICATION_CHANNEL_NAME_KEY = "channelName"
private const val SHARED_LIST_NOTIFICATION_TOKEN_OWNER_KEY = "tokenOwnerUid"

private val sharedListNotificationTokenMutex = Mutex()

private fun existingSharedListNotificationDeviceId(context: Context): String? =
    context.getSharedPreferences("lightlist.notifications", Context.MODE_PRIVATE)
        .getString(SHARED_LIST_NOTIFICATION_DEVICE_ID_KEY, null)

internal fun registeredSharedListNotificationToken(context: Context, settings: DocumentSnapshot): String? {
    val deviceId = existingSharedListNotificationDeviceId(context) ?: return null
    return runCatching { settings.getString("notificationDevices.$deviceId.token") }.getOrNull()
}

internal fun sharedListNotificationDeviceId(context: Context): String {
    val preferences = context.getSharedPreferences("lightlist.notifications", Context.MODE_PRIVATE)
    val existingId = existingSharedListNotificationDeviceId(context)
    if (existingId != null) return existingId
    val deviceId = UUID.randomUUID().toString()
    preferences.edit { putString(SHARED_LIST_NOTIFICATION_DEVICE_ID_KEY, deviceId) }
    return deviceId
}

@Suppress("DEPRECATION")
private suspend fun releaseStaleSharedListNotificationTokenLocked(context: Context) {
    val preferences = context.getSharedPreferences("lightlist.notifications", Context.MODE_PRIVATE)
    val ownerUid = preferences.getString(SHARED_LIST_NOTIFICATION_TOKEN_OWNER_KEY, null) ?: return
    if (ownerUid == Firebase.auth.currentUser?.uid) return
    FirebaseMessaging.getInstance().deleteToken().await()
    preferences.edit { remove(SHARED_LIST_NOTIFICATION_TOKEN_OWNER_KEY) }
}

internal suspend fun releaseStaleSharedListNotificationToken(context: Context) {
    sharedListNotificationTokenMutex.withLock { releaseStaleSharedListNotificationTokenLocked(context) }
}

private fun markSharedListNotificationTokenOwner(context: Context, uid: String) {
    val preferences = context.getSharedPreferences("lightlist.notifications", Context.MODE_PRIVATE)
    if (preferences.getString(SHARED_LIST_NOTIFICATION_TOKEN_OWNER_KEY, null) != uid) {
        preferences.edit { putString(SHARED_LIST_NOTIFICATION_TOKEN_OWNER_KEY, uid) }
    }
}

@Suppress("DEPRECATION")
internal suspend fun sharedListNotificationToken(context: Context, uid: String): String =
    sharedListNotificationTokenMutex.withLock {
        releaseStaleSharedListNotificationTokenLocked(context)
        val token = FirebaseMessaging.getInstance().token.await()
        if (Firebase.auth.currentUser?.uid != uid) throw IllegalStateException("signed out")
        markSharedListNotificationTokenOwner(context, uid)
        token
    }

internal suspend fun saveSharedListNotificationToken(
    context: Context,
    uid: String,
    token: String,
    enablePreference: String? = null
) {
    when (enablePreference) {
        "notifyReminders" -> ensureReminderNotificationChannel(context)
        "notifySharedListUpdates" -> ensureSharedListNotificationChannel(context)
    }
    val deviceId = sharedListNotificationDeviceId(context)
    val fields = mutableMapOf<String, Any>(
        "notificationDevices.$deviceId" to mapOf(
            "token" to token,
            "platform" to "android",
            "updatedAt" to System.currentTimeMillis()
        )
    )
    if (enablePreference != null) {
        fields[enablePreference] = true
        fields["updatedAt"] = System.currentTimeMillis()
    }
    Firebase.firestore.collection("settings").document(uid).update(fields).await()
}

internal fun ensureSharedListNotificationChannel(context: Context, name: String? = null) {
    ensureNotificationChannel(context, SHARED_LIST_NOTIFICATION_CHANNEL_ID, SHARED_LIST_NOTIFICATION_CHANNEL_NAME_KEY, name)
}

internal fun ensureReminderNotificationChannel(context: Context, name: String? = null) {
    ensureNotificationChannel(context, REMINDER_NOTIFICATION_CHANNEL_ID, REMINDER_NOTIFICATION_CHANNEL_NAME_KEY, name)
}

private fun ensureNotificationChannel(context: Context, channelId: String, nameKey: String, name: String?) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val preferences = context.getSharedPreferences("lightlist.notifications", Context.MODE_PRIVATE)
        if (name != null && name != preferences.getString(nameKey, null)) {
            preferences.edit { putString(nameKey, name) }
        }
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.createNotificationChannel(
            NotificationChannel(
                channelId,
                name
                    ?: preferences.getString(nameKey, null)
                    ?: context.getString(R.string.app_name),
                NotificationManager.IMPORTANCE_DEFAULT
            )
        )
    }
}

internal suspend fun refreshSharedListNotificationToken(
    context: Context,
    uid: String,
    token: String
) {
    sharedListNotificationTokenMutex.withLock {
        val docRef = Firebase.firestore.collection("settings").document(uid)
        val cached = try {
            docRef.get(Source.CACHE).await()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            null
        }
        val settings = cached?.takeIf { it.exists() } ?: docRef.get().await()
        val notifyShared = settings.getBoolean("notifySharedListUpdates") == true
        val notifyReminders = settings.getBoolean("notifyReminders") == true
        if ((!notifyShared && !notifyReminders) || Firebase.auth.currentUser?.uid != uid) return
        if (notifyShared) ensureSharedListNotificationChannel(context)
        if (notifyReminders) ensureReminderNotificationChannel(context)
        markSharedListNotificationTokenOwner(context, uid)
        if (registeredSharedListNotificationToken(context, settings) == token) return
        saveSharedListNotificationToken(context, uid, token)
    }
}

@Suppress("DEPRECATION")
internal suspend fun removeSharedListNotificationToken(
    context: Context,
    uid: String,
    registered: Boolean,
    isOnline: Boolean
) {
    sharedListNotificationTokenMutex.withLock {
        val deviceId = existingSharedListNotificationDeviceId(context) ?: return
        val removal = if (registered) {
            Firebase.firestore.collection("settings").document(uid).update(
                "notificationDevices.$deviceId",
                FieldValue.delete()
            )
        } else {
            null
        }
        if (!isOnline) return
        val tokenRemoval = FirebaseMessaging.getInstance().deleteToken()
        withTimeoutOrNull(3000L) {
            runCatching { removal?.await() }
            if (runCatching { tokenRemoval.await() }.isSuccess) {
                context.getSharedPreferences("lightlist.notifications", Context.MODE_PRIVATE)
                    .edit { remove(SHARED_LIST_NOTIFICATION_TOKEN_OWNER_KEY) }
            }
        }
    }
}

class LightlistMessagingService : FirebaseMessagingService() {
    @Suppress("OVERRIDE_DEPRECATION")
    override fun onNewToken(token: String) {
        // Activity より先にプロセスが起動しても、Firestore の初回利用前に設定を済ませる
        configureFirestore()
        val uid = Firebase.auth.currentUser?.uid ?: return
        CoroutineScope(SupervisorJob() + Dispatchers.IO).launch {
            runCatching {
                refreshSharedListNotificationToken(applicationContext, uid, token)
            }
        }
    }

    @Suppress("OVERRIDE_DEPRECATION")
    override fun onMessageReceived(message: RemoteMessage) {
        val notification = message.notification ?: return
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, android.Manifest.permission.POST_NOTIFICATIONS) !=
                android.content.pm.PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val reminderId = message.data["reminderId"]
        val taskListId = message.data["taskListId"]
        if (reminderId != null) ensureReminderNotificationChannel(this) else ensureSharedListNotificationChannel(this)
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            if (taskListId != null) {
                putExtra("taskListId", taskListId)
            } else if (reminderId != null) {
                putExtra(OPEN_REMINDERS_EXTRA, true)
            }
        }
        val tag = reminderId ?: taskListId
        val notificationId = tag?.hashCode() ?: 0
        val pendingIntent = PendingIntent.getActivity(
            this,
            notificationId,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val channelId = if (reminderId != null) REMINDER_NOTIFICATION_CHANNEL_ID else SHARED_LIST_NOTIFICATION_CHANNEL_ID
        val builder = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.ic_launcher_monochrome)
            .setContentTitle(notification.title ?: getString(R.string.app_name))
            .setContentText(notification.body.orEmpty())
            .setStyle(NotificationCompat.BigTextStyle().bigText(notification.body.orEmpty()))
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        NotificationManagerCompat.from(this).notify(tag, 0, builder.build())
    }
}
