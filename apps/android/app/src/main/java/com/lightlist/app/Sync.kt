package com.lightlist.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.google.firebase.Firebase
import com.google.firebase.analytics.FirebaseAnalytics
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldPath
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Source
import com.google.firebase.firestore.WriteBatch
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.security.SecureRandom
import com.google.firebase.firestore.FieldValue

val shareCodeRandom = SecureRandom()

class TaskListMutationQueue(
    private val scope: CoroutineScope
) {
    private var pendingCount = 0
    private val idleHandlers = mutableListOf<() -> Unit>()

    fun enqueue(
        reportsFailure: Boolean = true,
        onIdle: () -> Unit = {},
        onError: (Exception) -> Unit = {},
        block: () -> com.google.android.gms.tasks.Task<Void>
    ) {
        pendingCount += 1
        idleHandlers.add(onIdle)
        try {
            val write = block()
            scope.launch {
                try {
                    write.await()
                } catch (error: Exception) {
                    if (reportsFailure) SyncFailureState.report()
                    onError(error)
                } finally {
                    finish()
                }
            }
        } catch (error: Exception) {
            if (reportsFailure) SyncFailureState.report()
            onError(error)
            finish()
        }
    }

    private fun finish() {
        pendingCount -= 1
        if (pendingCount == 0) {
            val handlers = idleHandlers.toList()
            idleHandlers.clear()
            handlers.forEach { it() }
        }
    }
}

object TaskListMutationQueues {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val queues = mutableMapOf<String, TaskListMutationQueue>()

    @Synchronized
    fun queueFor(key: String): TaskListMutationQueue {
        return queues.getOrPut(key) { TaskListMutationQueue(scope) }
    }

    fun enqueueFor(
        taskListIds: List<String>,
        onIdle: () -> Unit = {},
        onError: (Exception) -> Unit = {},
        block: () -> com.google.android.gms.tasks.Task<Void>
    ) {
        try {
            val write = block()
            val ids = taskListIds.distinct().sorted()
            if (ids.isEmpty()) {
                scope.launch {
                    try {
                        write.await()
                    } catch (error: Exception) {
                        SyncFailureState.report()
                        onError(error)
                    } finally {
                        onIdle()
                    }
                }
                return
            }
            var remainingQueues = ids.size
            val handleIdle = {
                remainingQueues -= 1
                if (remainingQueues == 0) {
                    onIdle()
                }
            }
            ids.forEachIndexed { index, id ->
                queueFor(id).enqueue(
                    reportsFailure = index == 0,
                    onIdle = handleIdle,
                    onError = if (index == 0) onError else ({})
                ) { write }
            }
        } catch (error: Exception) {
            SyncFailureState.report()
            onError(error)
            onIdle()
        }
    }
}

object SyncFailureState {
    var hasFailure by mutableStateOf(false)
        private set
    var failureRevision by mutableIntStateOf(0)
        private set

    fun report() {
        hasFailure = true
        failureRevision += 1
    }

    fun dismiss() {
        hasFailure = false
    }
}

const val TASK_LIST_NOT_FOUND_ERROR = "TASK_LIST_NOT_FOUND"

private const val SHARE_CODE_GENERATION_FAILED_ERROR = "SHARE_CODE_GENERATION_FAILED"

private val initialUserDataScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

val accountDeletionScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

val taskCompletionDeletionScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

private val initialUserDataRequests = mutableMapOf<String, Deferred<Unit>>()

suspend fun ensureInitialUserData(uid: String, language: String, initialTaskListName: String) {
    val request = initialUserDataRequests[uid] ?: initialUserDataScope.async {
        try {
            createInitialUserDataIfMissing(uid, language, initialTaskListName)
        } finally {
            initialUserDataRequests.remove(uid)
        }
    }.also { initialUserDataRequests[uid] = it }
    try {
        request.await()
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        recordNonFatalException("initial_user_data", e)
    }
}

private suspend fun createInitialUserDataIfMissing(
    uid: String,
    language: String,
    initialTaskListName: String
) {
    val db = Firebase.firestore
    val settingsRef = db.collection("settings").document(uid)
    val taskListOrderRef = db.collection("taskListOrder").document(uid)
    if (settingsRef.get(Source.SERVER).await().exists()) return
    val hasTaskListOrder = taskListOrderRef.get(Source.SERVER).await().exists()
    val now = nowMillis()
    val settingsData = mapOf(
        "theme" to "system",
        "language" to normalizeLanguageCode(language),
        "taskInsertPosition" to "top",
        "autoSort" to true,
        "notifySharedListUpdates" to false,
        "notifyReminders" to false,
        "hapticsEnabled" to false,
        "startupView" to "taskList",
        "createdAt" to now,
        "updatedAt" to now
    )
    db.batch().apply {
        set(settingsRef, settingsData)
        if (!hasTaskListOrder) {
            val taskListId = db.collection("taskLists").document().id
            setNewTaskList(db, uid, taskListId, initialTaskListName, background = null, now = now)
            appendToTaskListOrder(taskListOrderRef, orderData = null, taskListId = taskListId, now = now)
        }
    }.commit().await()
}

suspend fun signUpWithInitialData(
    email: String,
    password: String,
    language: String,
    initialTaskListName: String
) {
    val userCredential = Firebase.auth.createUserWithEmailAndPassword(email, password).await()
    val uid = userCredential.user?.uid ?: throw IllegalStateException("Missing user ID")
    // 認証状態の変化で呼び出し元の画面が消えるため、画面側ではなくここで記録する
    log(FirebaseAnalytics.Event.SIGN_UP) { putString(FirebaseAnalytics.Param.METHOD, "email") }
    ensureInitialUserData(uid, language, initialTaskListName)
}

suspend fun <T> withAuthLanguage(language: String, block: suspend () -> T): T {
    val auth = Firebase.auth
    val previousLanguageCode = auth.languageCode
    auth.setLanguageCode(normalizeLanguageCode(language))
    try {
        return block()
    } finally {
        if (previousLanguageCode == null) auth.useAppLanguage() else auth.setLanguageCode(previousLanguageCode)
    }
}

suspend fun reauthenticateCurrentUser(password: String): FirebaseUser {
    val user = Firebase.auth.currentUser ?: throw IllegalStateException("Missing user")
    val email = user.email ?: throw IllegalStateException("Missing email")
    user.reauthenticate(EmailAuthProvider.getCredential(email, password)).await()
    return user
}

suspend fun sendPasswordResetEmail(email: String, language: String) {
    try {
        withAuthLanguage(language) { Firebase.auth.sendPasswordResetEmail(email).await() }
    } catch (e: FirebaseAuthException) {
        if (e.errorCode != "ERROR_USER_NOT_FOUND" && e.errorCode != "ERROR_INVALID_CREDENTIAL") {
            throw e
        }
    }
}

private fun <T> subscribeToOrderedTaskLists(
    userId: String,
    parseDocument: (String, FirestoreTaskListRecord) -> T,
    onPublish: (List<T>) -> Unit,
    onError: (() -> Unit)? = null
): () -> Unit {
    val db = Firebase.firestore
    var orderedTaskListIds = emptyList<String>()
    var taskListsById = emptyMap<String, T>()
    var orderLoaded = false
    var taskListsLoaded = false
    val failedScopes = mutableSetOf<String>()

    fun publish() {
        val visibleTaskLists = orderedTaskListIds.mapNotNull { taskListsById[it] }
        if (orderLoaded && taskListsLoaded) {
            onPublish(visibleTaskLists)
        }
        if ("order" in failedScopes || ("taskLists" in failedScopes && visibleTaskLists.isEmpty())) {
            onError?.invoke()
        }
    }

    val taskListsListener = SyncListenerRetryController("task_lists") { controller ->
        // documentChanges は同じ listener の前回 snapshot との差分なので、cache は購読ごとに作り直す
        val parsedTaskLists = mutableMapOf<String, Pair<T?, List<String>>>()
        var hasSnapshot = false
        memberTaskListsQuery(db, userId).addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
            if (controller.isDisposed) return@addSnapshotListener
            if (error != null) {
                failedScopes.add("taskLists")
                controller.fail(error)
                publish()
                return@addSnapshotListener
            }
            val changes = snapshot?.documentChanges.orEmpty()
            changes.forEach { parsedTaskLists.remove(it.document.id) }
            val next = mutableMapOf<String, T>()
            snapshot?.documents?.forEach { document ->
                val (taskList, malformedIds) = parsedTaskLists.getOrPut(document.id) {
                    val data = document.data.orEmpty()
                    if (isValidTaskListDocument(document.id, data)) {
                        parseDocument(document.id, taskListRecordFromMap(data)) to malformedTaskIds(data)
                    } else {
                        null to emptyList()
                    }
                }
                if (document.metadata.isServerConfirmed) {
                    scheduleMalformedTaskCleanup(document.id, malformedIds)
                }
                if (taskList != null) next[document.id] = taskList
            }
            taskListsById = next
            taskListsLoaded = true
            val serverConfirmed = snapshot?.metadata?.isServerConfirmed == true
            val wasFailed = "taskLists" in failedScopes
            if (serverConfirmed) failedScopes.remove("taskLists")
            controller.markHealthy(serverConfirmed)
            // metadata だけの snapshot では publish しない
            if (!hasSnapshot || changes.isNotEmpty() || wasFailed != ("taskLists" in failedScopes)) {
                hasSnapshot = true
                publish()
            }
        }
    }.start()

    val orderListener = SyncListenerRetryController("task_list_order") { controller ->
        db.collection("taskListOrder").document(userId).addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
            if (controller.isDisposed) return@addSnapshotListener
            if (error != null) {
                failedScopes.add("order")
                controller.fail(error)
                onError?.invoke()
                return@addSnapshotListener
            }
            val nextOrderedIds = parseOrderedTaskListIds(snapshot?.data ?: emptyMap())
            val serverConfirmed = snapshot?.metadata?.isServerConfirmed == true
            val nextFailed = if (serverConfirmed) false else failedScopes.contains("order")
            controller.markHealthy(serverConfirmed)
            if (nextOrderedIds == orderedTaskListIds && orderLoaded && nextFailed == failedScopes.contains("order")) {
                return@addSnapshotListener
            }
            orderedTaskListIds = nextOrderedIds
            orderLoaded = true
            if (serverConfirmed) failedScopes.remove("order")
            publish()
        }
    }.start()

    return {
        taskListsListener.dispose()
        orderListener.dispose()
    }
}

@Composable
fun <T> rememberOrderedTaskListsState(
    userId: String?,
    parseDocument: (String, FirestoreTaskListRecord) -> T
): OrderedTaskListsUiState<T> {
    var uiState by remember(userId) {
        mutableStateOf(
            OrderedTaskListsUiState<T>(
                isLoading = userId != null,
                hasError = false
            )
        )
    }

    DisposableEffect(userId) {
        if (userId == null) {
            uiState = OrderedTaskListsUiState()
            onDispose {}
        } else {
            uiState = OrderedTaskListsUiState(isLoading = true, hasError = false)
            val dispose = subscribeToOrderedTaskLists(
                userId = userId,
                parseDocument = parseDocument,
                onPublish = { taskLists ->
                    uiState = OrderedTaskListsUiState<T>(
                        taskLists = taskLists,
                        isLoading = false,
                        hasError = false
                    )
                },
                onError = {
                    uiState = uiState.copy(isLoading = false, hasError = true)
                }
            )

            onDispose { dispose() }
        }
    }

    return uiState
}

@androidx.compose.runtime.Immutable
data class OrderedTaskListsUiState<T>(
    val taskLists: List<T> = emptyList(),
    val isLoading: Boolean = false,
    val hasError: Boolean = false
)

private fun parseTaskListOrderEntries(data: Map<String, Any>): List<Pair<String, Double>> =
    data.entries.mapNotNull { entry ->
        if (entry.key == "createdAt" || entry.key == "updatedAt" || !isSafeId(entry.key)) {
            return@mapNotNull null
        }
        val value = entry.value as? Map<*, *> ?: return@mapNotNull null
        val order = (value["order"] as? Number)?.toDouble()
            ?.takeIf { it.isFinite() } ?: return@mapNotNull null
        entry.key to order
    }

private fun parseOrderedTaskListOrders(data: Map<String, Any>): List<Double> =
    parseTaskListOrderEntries(data).map { it.second }

fun parseOrderedTaskListIds(data: Map<String, Any>): List<String> =
    parseTaskListOrderEntries(data)
        .sortedWith(compareBy<Pair<String, Double>> { it.second }.thenBy { it.first })
        .map { it.first }

fun parseTaskListSummary(taskListId: String, data: FirestoreTaskListRecord) = TaskListSummary(
    id = taskListId,
    name = data.name.orEmpty(),
    remainingTaskCount = data.taskSummaries().count { !it.completed },
    background = data.background
)

private fun isCompleteTaskData(taskId: String, value: Any?): Boolean {
    val task = value as? Map<*, *> ?: return false
    val order = task["order"] as? Number ?: return false
    return isSafeId(taskId) &&
        task["id"] == taskId &&
        task["text"] is String &&
        task["completed"] is Boolean &&
        task["date"] is String &&
        order.toDouble().isFinite() &&
        (task["pinned"] == null || task["pinned"] is Boolean)
}

fun malformedTaskIds(data: Map<String, Any>): List<String> {
    val tasks = data["tasks"] as? Map<*, *> ?: return emptyList()
    return tasks.entries.mapNotNull { entry ->
        val taskId = entry.key as? String ?: return@mapNotNull null
        taskId.takeUnless { it.isEmpty() || isCompleteTaskData(taskId, entry.value) }
    }.sorted()
}

private val malformedTaskCleanupKeys = mutableSetOf<String>()

fun scheduleMalformedTaskCleanup(taskListId: String, taskIds: List<String>) {
    if (taskIds.isEmpty()) return
    val cleanupKey = "$taskListId:${taskIds.joinToString("|")}"
    synchronized(malformedTaskCleanupKeys) {
        if (!malformedTaskCleanupKeys.add(cleanupKey)) return
    }
    val fieldValues = taskIds.flatMap { taskId ->
        listOf<Any>(FieldPath.of("tasks", taskId), FieldValue.delete())
    }
    val releaseCleanupKey = {
        synchronized(malformedTaskCleanupKeys) {
            malformedTaskCleanupKeys.remove(cleanupKey)
        }
        Unit
    }
    TaskListMutationQueues.queueFor(taskListId).enqueue(
        reportsFailure = false,
        onIdle = releaseCleanupKey,
        onError = { releaseCleanupKey() }
    ) {
        Firebase.firestore.collection("taskLists").document(taskListId)
            .update("updatedAt", nowMillis(), *fieldValues.toTypedArray())
    }
}

fun parseTaskListDetail(taskListId: String, data: FirestoreTaskListRecord) = TaskListDetail(
    id = taskListId,
    name = data.name.orEmpty(),
    tasks = data.taskSummaries(),
    history = data.history,
    background = data.background,
    shareCode = data.shareCode
)

private fun generateRandomShareCode(): String {
    val chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
    return buildString(8) {
        repeat(8) {
            append(chars[shareCodeRandom.nextInt(chars.length)])
        }
    }
}

suspend fun generateShareCode(taskListId: String): String {
    val db = Firebase.firestore
    var attempts = 0
    while (attempts < 10) {
        attempts += 1
        val code = generateRandomShareCode()
        val shareCodeRef = db.collection("shareCodes").document(code)
        val shareCodeSnap = try {
            shareCodeRef.get(Source.SERVER).await()
        } catch (error: FirebaseFirestoreException) {
            if (error.isPermissionDenied()) continue
            throw error
        }
        if (shareCodeSnap.exists()) continue

        val taskListRef = db.collection("taskLists").document(taskListId)
        val taskListSnap = taskListRef.get(Source.SERVER).await()
        if (!taskListSnap.exists()) throw Exception(TASK_LIST_NOT_FOUND_ERROR)

        val batch = db.batch()
        batch.deleteShareCodeDocument(db, taskListSnap.getString("shareCode"))
        batch.set(shareCodeRef, mapOf("taskListId" to taskListId, "createdAt" to nowMillis()))
        batch.update(taskListRef, mapOf("shareCode" to code, "updatedAt" to nowMillis()))
        batch.commit().await()
        return code
    }
    throw Exception(SHARE_CODE_GENERATION_FAILED_ERROR)
}

suspend fun removeShareCode(taskListId: String) {
    val db = Firebase.firestore
    val taskListRef = db.collection("taskLists").document(taskListId)
    val snap = taskListRef.get(Source.SERVER).await()
    if (!snap.exists()) throw Exception(TASK_LIST_NOT_FOUND_ERROR)
    val currentShareCode = snap.getString("shareCode")?.takeIf { it.isNotBlank() } ?: return
    val batch = db.batch()
    batch.deleteShareCodeDocument(db, currentShareCode)
    batch.update(taskListRef, mapOf("shareCode" to null, "updatedAt" to nowMillis()))
    batch.commit().await()
}

private fun WriteBatch.deleteShareCodeDocument(db: FirebaseFirestore, shareCode: String?) {
    normalizedShareCode(shareCode)?.let { delete(db.collection("shareCodes").document(it)) }
}

fun Exception.isPermissionDenied(): Boolean =
    (this as? FirebaseFirestoreException)?.code == FirebaseFirestoreException.Code.PERMISSION_DENIED

private fun nextTaskListOrder(data: Map<String, Any>?): Double =
    (parseOrderedTaskListOrders(data.orEmpty()).maxOrNull() ?: 0.0) + 1.0

fun WriteBatch.setNewTaskList(
    db: FirebaseFirestore,
    uid: String,
    taskListId: String,
    name: String,
    background: String?,
    now: Long
) {
    val taskListRef = db.collection("taskLists").document(taskListId)
    set(
        taskListRef,
        hashMapOf<String, Any?>(
            "id" to taskListId,
            "name" to name,
            "tasks" to emptyMap<String, Any>(),
            "history" to emptyList<Any>(),
            "shareCode" to null,
            "background" to background,
            "memberCount" to 1,
            "memberKeys" to listOf(memberKey(uid)),
            "createdAt" to now,
            "updatedAt" to now
        )
    )
    set(taskListRef.collection("members").document(uid), mapOf("joinedAt" to now, "joinCode" to null))
}

// taskListOrder 文書がまだなければ作成時刻も書き、末尾に taskList を追加する
fun WriteBatch.appendToTaskListOrder(
    ref: DocumentReference,
    orderData: Map<String, Any>?,
    taskListId: String,
    now: Long
) {
    val updates = mutableMapOf<String, Any>(
        taskListId to mapOf("order" to nextTaskListOrder(orderData)),
        "updatedAt" to now
    )
    if (orderData == null) updates["createdAt"] = now
    set(ref, updates, SetOptions.merge())
}

suspend fun fetchTaskListIdByShareCode(shareCode: String): String? {
    val normalized = normalizedShareCode(shareCode) ?: return null
    val snap = try {
        Firebase.firestore.collection("shareCodes").document(normalized).get(Source.SERVER).await()
    } catch (e: FirebaseFirestoreException) {
        if (e.isPermissionDenied()) return null
        throw e
    }
    return snap.getString("taskListId")?.takeIf(::isSafeId)
}

suspend fun addSharedTaskListToOrder(taskListId: String, joinCode: String) {
    require(isSafeId(taskListId))
    val uid = Firebase.auth.currentUser?.uid ?: return
    val db = Firebase.firestore
    val taskListOrderRef = db.collection("taskListOrder").document(uid)
    val taskListRef = db.collection("taskLists").document(taskListId)
    val membershipRef = taskListRef.collection("members").document(uid)
    val orderSnap = taskListOrderRef.get(Source.SERVER).await()
    val membershipSnap = membershipRef.get(Source.SERVER).await()

    if (orderSnap.data?.containsKey(taskListId) == true && membershipSnap.exists()) {
        return
    }

    val now = nowMillis()
    db.batch().apply {
        appendToTaskListOrder(taskListOrderRef, orderSnap.data, taskListId, now)
        if (!membershipSnap.exists()) {
            set(
                membershipRef,
                mapOf("joinedAt" to now, "joinCode" to joinCode)
            )
            update(taskListRef, mapOf(
                "memberCount" to FieldValue.increment(1),
                "memberKeys" to FieldValue.arrayUnion(memberKey(uid)),
                "updatedAt" to now
            ))
        }
    }.commit().await()
}

fun makeTaskListMembershipRemovalBatch(
    db: FirebaseFirestore,
    taskListOrderRef: DocumentReference,
    taskListId: String,
    taskListSnapshot: DocumentSnapshot
): WriteBatch {
    val taskListRef = taskListSnapshot.reference
    val uid = Firebase.auth.currentUser?.uid ?: throw Exception("Missing user ID")
    return db.batch().apply {
        update(
            taskListOrderRef,
            mapOf(
                taskListId to FieldValue.delete(),
                "updatedAt" to nowMillis()
            )
        )
        delete(taskListRef.collection("members").document(uid))
        val memberCount = (taskListSnapshot.getLong("memberCount") ?: 1L).toInt()
        if (memberCount <= 1) {
            deleteShareCodeDocument(db, taskListSnapshot.getString("shareCode"))
            delete(taskListRef)
        } else {
            update(
                taskListRef,
                mapOf(
                    "memberCount" to FieldValue.increment(-1),
                    "memberKeys" to FieldValue.arrayRemove(memberKey(uid)),
                    "updatedAt" to nowMillis()
                )
            )
        }
    }
}
