package com.lightlist.app

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.firestore
import androidx.core.content.edit
import kotlinx.coroutines.launch

val autoSortOverrides = mutableStateMapOf<String, Boolean>()

private fun readReduceMotion(context: Context): Boolean {
    return android.provider.Settings.Global.getFloat(
        context.contentResolver,
        android.provider.Settings.Global.ANIMATOR_DURATION_SCALE,
        1f
    ) == 0f
}

@Composable
fun rememberReduceMotion(): Boolean {
    val context = LocalContext.current
    val reduceMotion = remember { mutableStateOf(readReduceMotion(context)) }
    DisposableEffect(context) {
        val observer = object : android.database.ContentObserver(
            android.os.Handler(android.os.Looper.getMainLooper())
        ) {
            override fun onChange(selfChange: Boolean) {
                reduceMotion.value = readReduceMotion(context)
            }
        }
        val resolver = context.contentResolver
        resolver.registerContentObserver(
            android.provider.Settings.Global.getUriFor(
                android.provider.Settings.Global.ANIMATOR_DURATION_SCALE
            ),
            false,
            observer
        )
        onDispose { resolver.unregisterContentObserver(observer) }
    }
    return reduceMotion.value
}

private const val reorderFeedbackMinimumIntervalMillis = 50L

@androidx.compose.runtime.Stable
class AppHapticFeedback(
    private val haptic: HapticFeedback,
    private val enabled: Boolean,
) {
    private var lastReorderFeedbackAt = 0L

    fun performHapticFeedback(type: HapticFeedbackType) {
        if (enabled) haptic.performHapticFeedback(type)
    }

    fun performReorderFeedback() {
        if (!enabled) return
        val now = android.os.SystemClock.uptimeMillis()
        if (now - lastReorderFeedbackAt < reorderFeedbackMinimumIntervalMillis) return
        lastReorderFeedbackAt = now
        haptic.performHapticFeedback(HapticFeedbackType.SegmentFrequentTick)
    }
}

@Composable
fun rememberAppHapticFeedback(hapticsEnabled: Boolean): AppHapticFeedback {
    val haptic = LocalHapticFeedback.current
    val reduceMotion = LocalReduceMotion.current
    return remember(haptic, reduceMotion, hapticsEnabled) {
        AppHapticFeedback(haptic, hapticsEnabled && !reduceMotion)
    }
}

data class SettingsState(
    val theme: String = "system",
    val language: String = "ja",
    val taskInsertPosition: String = "top",
    val autoSort: Boolean = true,
    val notifySharedListUpdates: Boolean = false,
    val notifyReminders: Boolean = false,
    val hapticsEnabled: Boolean = false,
    val notificationToken: String? = null,
    val startupView: String = "taskList",
    val userEmail: String = "",
    val isLoading: Boolean = true,
    val hasError: Boolean = false,
    val hasValues: Boolean = false,
    val isStartupCached: Boolean = false
) {
    val isStartupPending: Boolean get() = isLoading && !isStartupCached
}

val settingsThemes = listOf("system", "light", "dark")

val settingsTaskInsertPositions = listOf("top", "bottom")

val settingsStartupViews = listOf("taskList", "calendar", "taskLists")

object StartupSettingsCache {
    private const val PREFS_NAME = "lightlist.startup"
    private const val KEY_UID = "uid"
    private const val KEY_THEME = "theme"
    private const val KEY_LANGUAGE = "language"
    private const val KEY_STARTUP_VIEW = "startupView"
    private const val KEY_TASK_INSERT_POSITION = "taskInsertPosition"
    private const val KEY_AUTO_SORT = "autoSort"
    private const val KEY_NOTIFY_SHARED_LIST_UPDATES = "notifySharedListUpdates"
    private const val KEY_NOTIFY_REMINDERS = "notifyReminders"
    private const val KEY_HAPTICS_ENABLED = "hapticsEnabled"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private fun read(context: Context, userId: String): SettingsState? {
        val prefs = prefs(context)
        if (prefs.getString(KEY_UID, null) != userId || !prefs.contains(KEY_AUTO_SORT)) return null
        return validatedSettingsState(
            theme = prefs.getString(KEY_THEME, null) ?: return null,
            language = prefs.getString(KEY_LANGUAGE, null) ?: return null,
            taskInsertPosition = prefs.getString(KEY_TASK_INSERT_POSITION, null) ?: return null,
            autoSort = prefs.getBoolean(KEY_AUTO_SORT, true),
            notifySharedListUpdates = prefs.getBoolean(KEY_NOTIFY_SHARED_LIST_UPDATES, false),
            notifyReminders = prefs.getBoolean(KEY_NOTIFY_REMINDERS, false),
            hapticsEnabled = prefs.getBoolean(KEY_HAPTICS_ENABLED, false),
            startupView = prefs.getString(KEY_STARTUP_VIEW, null)
        )?.copy(isStartupCached = true)
    }

    fun initialState(context: Context, userId: String?): SettingsState {
        if (userId == null) return SettingsState(isLoading = false)
        return read(context, userId) ?: SettingsState()
    }

    fun write(context: Context, userId: String, settings: SettingsState) {
        // 保存しない項目を読み出し時の値に揃えて、保存済みの内容と比べる
        val persisted = settings.copy(
            notificationToken = null,
            userEmail = "",
            isLoading = true,
            hasError = false,
            isStartupCached = true
        )
        if (read(context, userId) == persisted) return
        prefs(context).edit {
            putString(KEY_UID, userId)
            putString(KEY_THEME, settings.theme)
            putString(KEY_LANGUAGE, settings.language)
            putString(KEY_TASK_INSERT_POSITION, settings.taskInsertPosition)
            putBoolean(KEY_AUTO_SORT, settings.autoSort)
            putBoolean(KEY_NOTIFY_SHARED_LIST_UPDATES, settings.notifySharedListUpdates)
            putBoolean(KEY_NOTIFY_REMINDERS, settings.notifyReminders)
            putBoolean(KEY_HAPTICS_ENABLED, settings.hapticsEnabled)
            putString(KEY_STARTUP_VIEW, settings.startupView)
        }
    }

    fun clear(context: Context) {
        val prefs = prefs(context)
        if (prefs.all.isEmpty()) return
        prefs.edit { clear() }
    }
}

// 保存値や Firestore の値に不正なものがあれば null を返す
private fun validatedSettingsState(
    theme: String,
    language: String,
    taskInsertPosition: String,
    autoSort: Boolean,
    notifySharedListUpdates: Boolean,
    notifyReminders: Boolean,
    hapticsEnabled: Boolean,
    startupView: String?
): SettingsState? {
    if (theme !in settingsThemes || !Translations.isSupported(language) || taskInsertPosition !in settingsTaskInsertPositions) {
        return null
    }
    return SettingsState(
        theme = theme,
        language = language,
        taskInsertPosition = taskInsertPosition,
        autoSort = autoSort,
        notifySharedListUpdates = notifySharedListUpdates,
        notifyReminders = notifyReminders,
        hapticsEnabled = hapticsEnabled,
        startupView = normalizeStartupView(startupView),
        hasValues = true
    )
}

private fun resolveSettingsState(
    record: FirestoreSettingsRecord,
    userEmail: String
): SettingsState? = validatedSettingsState(
    theme = record.theme ?: "system",
    language = record.language ?: "ja",
    taskInsertPosition = record.taskInsertPosition ?: "top",
    autoSort = record.autoSort ?: true,
    notifySharedListUpdates = record.notifySharedListUpdates ?: false,
    notifyReminders = record.notifyReminders ?: false,
    hapticsEnabled = record.hapticsEnabled ?: false,
    startupView = record.startupView
)?.copy(userEmail = userEmail, isLoading = false)

@Composable
fun resolvedSettingsState(userId: String?, settingsState: SettingsState): SettingsState {
    val override = userId?.let { autoSortOverrides[it] }
    return if (override == null || override == settingsState.autoSort) {
        settingsState
    } else {
        settingsState.copy(autoSort = override)
    }
}

@Composable
fun rememberSettingsState(userId: String?): SettingsState {
    val context = LocalContext.current.applicationContext
    var uiState by remember(userId) { mutableStateOf(StartupSettingsCache.initialState(context, userId)) }
    DisposableEffect(userId) {
        if (userId == null) {
            autoSortOverrides.clear()
            uiState = SettingsState(isLoading = false)
            onDispose {}
        } else {
            var settingsExisted = false
            fun publish(snapshot: DocumentSnapshot) {
                val rawSettings = snapshot.data.orEmpty()
                val currentEmail = Firebase.auth.currentUser?.email ?: ""
                val nextSettings = if (isValidSettingsDocument(rawSettings)) {
                    resolveSettingsState(settingsRecordFromMap(rawSettings), currentEmail)
                } else {
                    null
                }
                if (nextSettings != null) {
                    val override = autoSortOverrides[userId]
                    if (override != null && override == nextSettings.autoSort) {
                        autoSortOverrides.remove(userId)
                    }
                    uiState = nextSettings.copy(
                        autoSort = autoSortOverrides[userId] ?: nextSettings.autoSort,
                        notificationToken = registeredSharedListNotificationToken(context, snapshot)
                    )
                    if (snapshot.exists()) {
                        StartupSettingsCache.write(context, userId, nextSettings)
                    }
                } else {
                    uiState = uiState.copy(userEmail = currentEmail, isLoading = false, hasError = true)
                }
            }
            val listener = SyncListenerRetryController("settings") { retry ->
                Firebase.firestore.collection("settings").document(userId)
                    .addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                        if (error != null) {
                            uiState = uiState.copy(isLoading = false, hasError = true)
                            retry.fail(error)
                            return@addSnapshotListener
                        }
                        if (snapshot == null) return@addSnapshotListener
                        if (snapshot.exists()) {
                            settingsExisted = true
                        } else if (settingsExisted) {
                            return@addSnapshotListener
                        }
                        retry.markHealthy(snapshot.metadata.isServerConfirmed)
                        if (snapshot.exists() || !snapshot.metadata.isServerConfirmed || Firebase.auth.currentUser?.uid != userId) {
                            publish(snapshot)
                            return@addSnapshotListener
                        }
                        // 初期データが届く前に読み込み完了にすると、起動時の自動遷移が 0 件のリストを開いて一覧へ戻る
                        val language = authScreenLanguage ?: resolveDeviceLanguage(context)
                        val initialTaskListName = Translations.from(context, language)
                            .t("app.initialTaskListName")
                        retry.scope.launch {
                            ensureInitialUserData(userId, language, initialTaskListName)
                            if (!settingsExisted) publish(snapshot)
                        }
                    }
            }.start()
            onDispose { listener.dispose() }
        }
    }
    return uiState
}
