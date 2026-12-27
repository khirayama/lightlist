@preconcurrency import FirebaseAuth
@preconcurrency import FirebaseFirestore
import Foundation
import Security
import SwiftUI

func generateRandomShareCode() throws -> String {
    let characterCount = shareCodeCharacters.count
    let largestAcceptableByte = UInt8.max - (UInt8.max % UInt8(characterCount))
    var result = ""
    result.reserveCapacity(8)

    while result.count < 8 {
        var byte: UInt8 = 0
        let status = SecRandomCopyBytes(kSecRandomDefault, 1, &byte)
        guard status == errSecSuccess else {
            throw appError("Share code generation failed")
        }
        guard byte < largestAcceptableByte else { continue }
        result.append(shareCodeCharacters[Int(byte) % characterCount])
    }
    return result
}

@MainActor
enum InitialUserData {
    private static var requests: [String: Task<Void, Error>] = [:]

    static func isCreating(uid: String) -> Bool { requests[uid] != nil }

    static func ensure(uid: String, language: String) async throws {
        if let request = requests[uid] {
            return try await request.value
        }
        let request = Task { @MainActor in
            defer { requests[uid] = nil }
            try await createIfMissing(uid: uid, language: language)
        }
        requests[uid] = request
        try await request.value
    }

    private static func createIfMissing(uid: String, language: String) async throws {
        let db = Firestore.firestore()
        let settingsRef = db.collection("settings").document(uid)
        let taskListOrderRef = db.collection("taskListOrder").document(uid)
        let settingsSnapshot = try await settingsRef.getDocument(source: .server)
        guard !settingsSnapshot.exists else { return }
        let taskListOrderSnapshot = try await taskListOrderRef.getDocument(source: .server)
        let now = nowMillis()
        let normalizedLanguage = normalizeLanguageCode(language)
        let batch = db.batch()
        batch.setData(
            [
                "theme": "system",
                "language": normalizedLanguage,
                "taskInsertPosition": "top",
                "autoSort": true,
                "notifySharedListUpdates": false,
                "notifyReminders": false,
                "hapticsEnabled": false,
                "startupView": "taskList",
                "createdAt": now,
                "updatedAt": now,
            ], forDocument: settingsRef)
        if !taskListOrderSnapshot.exists {
            let taskListId = db.collection("taskLists").document().documentID
            setNewTaskList(
                batch: batch, db: db, uid: uid, taskListId: taskListId,
                name: Translations.initialTaskListName(for: normalizedLanguage), background: nil, now: now)
            appendToTaskListOrder(batch: batch, ref: taskListOrderRef, orderData: nil, taskListId: taskListId, now: now)
        }
        try await batch.commit()
    }
}

func ensureInitialUserData(uid: String, language: String) async {
    do {
        try await InitialUserData.ensure(uid: uid, language: language)
    } catch {
        logException(operation: "initial_user_data", errorCategory: syncErrorCategory(error))
    }
}

@MainActor
final class TaskListMutationQueue {
    private var pendingCount = 0
    private var idleHandlers: [@MainActor () -> Void] = []

    func enqueue(
        _ operation: (@escaping @Sendable (Error?) -> Void) -> Void,
        reportsFailure: Bool = true,
        onError: @escaping @MainActor @Sendable () -> Void = {},
        onIdle: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        pendingCount += 1
        idleHandlers.append(onIdle)
        operation { error in
            Task { @MainActor in
                if error != nil {
                    if reportsFailure { SyncFailureCenter.shared.report() }
                    onError()
                }
                self.pendingCount -= 1
                if self.pendingCount == 0 {
                    let handlers = self.idleHandlers
                    self.idleHandlers = []
                    for handler in handlers { handler() }
                }
            }
        }
    }
}

@MainActor
enum TaskListMutationQueues {
    private static var queues: [String: TaskListMutationQueue] = [:]

    static func queue(for taskListId: String) -> TaskListMutationQueue {
        if let queue = queues[taskListId] {
            return queue
        }
        let queue = TaskListMutationQueue()
        queues[taskListId] = queue
        return queue
    }

    static func enqueue(
        for taskListIds: [String],
        _ operation: (@escaping @Sendable (Error?) -> Void) -> Void,
        onError: @escaping @MainActor @Sendable () -> Void = {},
        onIdle: @escaping @MainActor @Sendable () -> Void = {}
    ) {
        let ids = Array(Set(taskListIds)).sorted()
        guard !ids.isEmpty else {
            operation { error in
                Task { @MainActor in
                    if error != nil {
                        SyncFailureCenter.shared.report()
                        onError()
                    }
                    onIdle()
                }
            }
            return
        }
        var remainingIdleQueues = ids.count
        func handleQueueIdle() {
            remainingIdleQueues -= 1
            if remainingIdleQueues == 0 {
                onIdle()
            }
        }
        func submit(_ index: Int, completion: @escaping @Sendable (Error?) -> Void) {
            guard index < ids.count else {
                operation(completion)
                return
            }
            queue(for: ids[index]).enqueue(
                { finished in
                    submit(index + 1) { error in
                        finished(error)
                        completion(error)
                    }
                },
                reportsFailure: index == 0,
                onError: { if index == 0 { onError() } },
                onIdle: handleQueueIdle
            )
        }
        submit(0) { _ in }
    }

    static func remove(for taskListId: String) {
        queues.removeValue(forKey: taskListId)
    }
}

func makeTaskListMembershipRemovalBatch(
    db: Firestore,
    taskListOrderRef: DocumentReference,
    taskListId: String,
    taskListSnapshot: DocumentSnapshot
) throws -> WriteBatch {
    let taskListRef = taskListSnapshot.reference
    guard let uid = Auth.auth().currentUser?.uid else {
        throw appError("Missing user ID")
    }
    let batch = db.batch()
    batch.updateData(
        [
            taskListId: FieldValue.delete(),
            "updatedAt": nowMillis(),
        ], forDocument: taskListOrderRef)
    batch.deleteDocument(taskListRef.collection("members").document(uid))
    guard let record = decodeTaskListRecord(from: taskListSnapshot),
        let memberCount = record.memberCount,
        memberCount >= 1
    else {
        throw appError("Task list data is invalid")
    }
    if memberCount <= 1 {
        deleteShareCodeDocument(batch: batch, db: db, shareCode: taskListSnapshot.data()?["shareCode"])
        batch.deleteDocument(taskListRef)
    } else {
        batch.updateData(
            [
                "memberCount": FieldValue.increment(Int64(-1)),
                "memberKeys": FieldValue.arrayRemove([memberKey(uid: uid)]),
                "updatedAt": nowMillis(),
            ], forDocument: taskListRef)
    }
    return batch
}

private let pendingWritesCheckNanoseconds: UInt64 = 1_000_000_000

@MainActor
final class PendingWritesCheck {
    private var continuation: CheckedContinuation<Bool, Never>?
    var timeoutTask: Task<Void, Never>?

    init(_ continuation: CheckedContinuation<Bool, Never>) {
        self.continuation = continuation
    }

    func finish(_ hasPendingWrites: Bool) {
        timeoutTask?.cancel()
        timeoutTask = nil
        continuation?.resume(returning: hasPendingWrites)
        continuation = nil
    }
}

@MainActor
func hasPendingWrites() async -> Bool {
    await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
        let check = PendingWritesCheck(continuation)
        Firestore.firestore().waitForPendingWrites { _ in
            Task { @MainActor in check.finish(false) }
        }
        check.timeoutTask = Task { @MainActor in
            try? await Task.sleep(nanoseconds: pendingWritesCheckNanoseconds)
            check.finish(true)
        }
    }
}

enum LoadStatus {
    case idle
    case loading
    case ready
    case error
}

private func taskListOrderEntries(from data: [String: Any]?) -> [(taskListId: String, order: Double)] {
    (data ?? [:]).compactMap { key, value in
        guard key != "createdAt", key != "updatedAt", isSafeId(key),
            let order = numberValue((value as? [String: Any])?["order"]),
            order.isFinite
        else { return nil }
        return (key, order)
    }
}

func orderedTaskListIds(from data: [String: Any]?) -> [String] {
    taskListOrderEntries(from: data)
        .sorted { $0.order == $1.order ? $0.taskListId < $1.taskListId : $0.order < $1.order }
        .map(\.taskListId)
}

private func nextTaskListOrder(from data: [String: Any]?) -> Double {
    (taskListOrderEntries(from: data).map(\.order).max() ?? 0) + 1
}

func setNewTaskList(
    batch: WriteBatch,
    db: Firestore,
    uid: String,
    taskListId: String,
    name: String,
    background: String?,
    now: Int64
) {
    let taskListRef = db.collection("taskLists").document(taskListId)
    batch.setData(
        [
            "id": taskListId,
            "name": name,
            "tasks": [String: Any](),
            "history": [Any](),
            "shareCode": NSNull(),
            "background": background.map { $0 as Any } ?? NSNull(),
            "memberCount": 1,
            "memberKeys": [memberKey(uid: uid)],
            "createdAt": now,
            "updatedAt": now,
        ], forDocument: taskListRef)
    batch.setData(["joinedAt": now, "joinCode": NSNull()], forDocument: taskListRef.collection("members").document(uid))
}

// taskListOrder 文書がまだなければ作成時刻も書き、末尾に taskList を追加する
func appendToTaskListOrder(
    batch: WriteBatch,
    ref: DocumentReference,
    orderData: [String: Any]?,
    taskListId: String,
    now: Int64
) {
    var updates: [String: Any] = [taskListId: ["order": nextTaskListOrder(from: orderData)], "updatedAt": now]
    if orderData == nil {
        updates["createdAt"] = now
    }
    batch.setData(updates, forDocument: ref, merge: true)
}

private func isCompleteTaskData(taskId: String, value: Any) -> Bool {
    guard let task = value as? [String: Any],
        isSafeId(taskId),
        task["id"] as? String == taskId,
        task["text"] is String,
        boolValue(task["completed"]) != nil,
        task["date"] is String,
        let order = numberValue(task["order"]),
        order.isFinite,
        task["pinned"] == nil || task["pinned"] is NSNull || boolValue(task["pinned"]) != nil
    else { return false }
    return true
}

private func malformedTaskIds(from data: [String: Any]) -> [String] {
    let tasks = data["tasks"] as? [String: Any] ?? [:]
    return tasks.compactMap { taskId, value in
        taskId.isEmpty || isCompleteTaskData(taskId: taskId, value: value) ? nil : taskId
    }.sorted()
}

@MainActor private var malformedTaskCleanupKeys: Set<String> = []

@MainActor
private func scheduleMalformedTaskCleanup(taskListId: String, taskIds: [String]) {
    guard !taskIds.isEmpty else { return }
    let cleanupKey = "\(taskListId):\(taskIds.joined(separator: "|"))"
    guard malformedTaskCleanupKeys.insert(cleanupKey).inserted else { return }
    var updates: [AnyHashable: Any] = ["updatedAt": nowMillis()]
    for taskId in taskIds { updates[FieldPath(["tasks", taskId])] = FieldValue.delete() }
    TaskListMutationQueues.queue(for: taskListId).enqueue(
        { completion in
            Firestore.firestore().collection("taskLists").document(taskListId).updateData(updates, completion: completion)
        },
        reportsFailure: false,
        onError: {
            malformedTaskCleanupKeys.remove(cleanupKey)
        },
        onIdle: {
            malformedTaskCleanupKeys.remove(cleanupKey)
        })
}

nonisolated func mapTaskListSummary(id: String, data: FirestoreTaskListRecord) -> TaskListSummary {
    let name = (data.name ?? "").precomposedStringWithCanonicalMapping
    let background = data.background

    return TaskListSummary(
        id: id,
        name: name,
        remainingTaskCount: data.incompleteTaskCount(),
        background: background
    )
}

nonisolated func mapTaskListDetail(id: String, data: FirestoreTaskListRecord) -> TaskListDetail {
    let name = (data.name ?? "").precomposedStringWithCanonicalMapping
    let background = data.background
    let history = (data.history ?? []).map {
        $0.precomposedStringWithCanonicalMapping
    }
    let tasks = data.taskSummaries()

    return TaskListDetail(
        id: id,
        name: name,
        tasks: tasks,
        history: history,
        background: background,
        shareCode: data.shareCode
    )
}

// 同一 uid の taskListOrder / taskLists を 1 組の listener で購読し、一覧・詳細・カレンダー・リマインダーへ配る。
// RootView が認証状態に合わせて bind する
@MainActor final class TaskListsSource {
    struct State {
        var uid: String?
        var orderedIds: [String] = []
        var records: [String: FirestoreTaskListRecord] = [:]
        // record を再デコードするたびに増える番号。view model はこれで map 結果を再利用する
        var recordRevisions: [String: Int] = [:]
        var orderLoaded = false
        var taskListsLoaded = false
        var orderFailed = false
        var taskListsFailed = false
    }

    static let shared = TaskListsSource()

    private(set) var state = State()
    private let db = Firestore.firestore()
    private var taskListOrderListener: ListenerRegistration?
    private var taskListsListener: ListenerRegistration?
    private let orderRetry = ListenerRetryScheduler()
    private let taskListsRetry = ListenerRetryScheduler()
    private var listenerGeneration = 0
    private var recordRevision = 0
    // handler は購読を続ける間 true を返す（view model の解放後は false で取り除く）
    private var subscribers: [(State) -> Bool] = []

    func bind(uid: String?) {
        guard state.uid != uid else { return }
        orderRetry.cancel()
        taskListsRetry.cancel()
        listenerGeneration += 1
        taskListOrderListener?.remove()
        taskListOrderListener = nil
        taskListsListener?.remove()
        taskListsListener = nil
        state = State(uid: uid)
        if let uid {
            installTaskListsListener(uid: uid)
            installOrderListener(uid: uid)
        }
        emit()
    }

    func subscribe(_ handler: @escaping (State) -> Bool) {
        if handler(state) {
            subscribers.append(handler)
        }
    }

    private func emit() {
        subscribers = subscribers.filter { $0(state) }
    }

    private func installOrderListener(uid: String) {
        taskListOrderListener?.remove()
        let generation = listenerGeneration
        taskListOrderListener = db.collection("taskListOrder").document(uid).addSnapshotListener(includeMetadataChanges: true) {
            [weak self] snapshot, error in
            guard let self, generation == self.listenerGeneration else { return }
            if let error {
                self.taskListOrderListener?.remove()
                self.taskListOrderListener = nil
                self.state.orderFailed = true
                self.orderRetry.fail(source: "task_list_order", error: error) { [weak self] in
                    self?.installOrderListener(uid: uid)
                }
                self.emit()
                return
            }
            let nextOrderedIds = orderedTaskListIds(from: snapshot?.data())
            let nextOrderFailed = snapshot?.metadata.isServerConfirmed == true ? false : self.state.orderFailed
            if snapshot?.metadata.isServerConfirmed == true {
                self.orderRetry.markHealthy()
            }
            if nextOrderedIds == self.state.orderedIds && self.state.orderLoaded && nextOrderFailed == self.state.orderFailed {
                return
            }
            self.state.orderedIds = nextOrderedIds
            self.state.orderLoaded = true
            self.state.orderFailed = nextOrderFailed
            self.emit()
        }
    }

    private func installTaskListsListener(uid: String) {
        taskListsListener?.remove()
        let generation = listenerGeneration
        // documentChanges は同じ listener の前回 snapshot との差分なので、cache は購読ごとに作り直す
        var decoded: [String: (record: FirestoreTaskListRecord?, malformedTaskIds: [String], revision: Int)] = [:]
        var hasSnapshot = false
        taskListsListener = memberTaskListsQuery(db: db, uid: uid)
            .addSnapshotListener(includeMetadataChanges: true) { [weak self] snapshot, error in
                guard let self, generation == self.listenerGeneration else { return }
                if let error {
                    self.taskListsListener?.remove()
                    self.taskListsListener = nil
                    self.state.taskListsFailed = true
                    self.taskListsRetry.fail(source: "task_lists", error: error) { [weak self] in
                        self?.installTaskListsListener(uid: uid)
                    }
                    self.emit()
                    return
                }
                let changes = snapshot?.documentChanges ?? []
                for change in changes {
                    decoded[change.document.documentID] = nil
                }
                var records: [String: FirestoreTaskListRecord] = [:]
                var recordRevisions: [String: Int] = [:]
                for document in snapshot?.documents ?? [] {
                    let taskListId = document.documentID
                    let entry: (record: FirestoreTaskListRecord?, malformedTaskIds: [String], revision: Int)
                    if let cached = decoded[taskListId] {
                        entry = cached
                    } else {
                        let data = document.data()
                        self.recordRevision += 1
                        entry = (decodeTaskListRecord(from: document, data: data), malformedTaskIds(from: data), self.recordRevision)
                        decoded[taskListId] = entry
                    }
                    if document.metadata.isServerConfirmed {
                        scheduleMalformedTaskCleanup(taskListId: taskListId, taskIds: entry.malformedTaskIds)
                    }
                    if let record = entry.record {
                        records[taskListId] = record
                        recordRevisions[taskListId] = entry.revision
                    }
                }
                let wasFailed = self.state.taskListsFailed
                self.state.records = records
                self.state.recordRevisions = recordRevisions
                self.state.taskListsLoaded = true
                if snapshot?.metadata.isServerConfirmed == true {
                    self.state.taskListsFailed = false
                    self.taskListsRetry.markHealthy()
                }
                // metadata だけの snapshot では subscriber へ流さない
                if !hasSnapshot || !changes.isEmpty || wasFailed != self.state.taskListsFailed {
                    hasSnapshot = true
                    self.emit()
                }
            }
    }
}

@MainActor class OrderedTaskListViewModel<Item: Equatable>: ObservableObject {
    @Published private(set) var taskLists: [Item] = []
    @Published private(set) var status: LoadStatus = .idle
    private let mapper: (String, FirestoreTaskListRecord) -> Item
    private var mappedItems: [String: (revision: Int, item: Item)] = [:]
    private var currentUid: String?
    private var subscriptionGeneration = 0

    init(mapper: @escaping (String, FirestoreTaskListRecord) -> Item) {
        self.mapper = mapper
    }

    func bind(uid: String?) {
        guard currentUid != uid else { return }
        reset()
        currentUid = uid
        guard let uid else { return }
        status = .loading
        let generation = subscriptionGeneration
        TaskListsSource.shared.subscribe { [weak self] state in
            guard let self, generation == self.subscriptionGeneration else { return false }
            // RootView の bind より先に購読した場合は、同じ uid の状態が届くまで待つ
            if state.uid == uid {
                self.publishTaskLists(state)
            }
            return true
        }
    }

    func reset() {
        subscriptionGeneration += 1
        currentUid = nil
        mappedItems = [:]
        taskLists = []
        status = .idle
    }

    private func publishTaskLists(_ state: TaskListsSource.State) {
        var nextMappedItems: [String: (revision: Int, item: Item)] = [:]
        let nextTaskLists = state.orderedIds.compactMap { id -> Item? in
            guard let record = state.records[id], let revision = state.recordRevisions[id] else { return nil }
            let item = mappedItems[id].flatMap { $0.revision == revision ? $0.item : nil } ?? mapper(id, record)
            nextMappedItems[id] = (revision, item)
            return item
        }
        mappedItems = nextMappedItems
        if nextTaskLists != taskLists {
            taskLists = nextTaskLists
        }
        let nextStatus: LoadStatus
        if state.orderFailed || (state.taskListsFailed && taskLists.isEmpty) {
            nextStatus = .error
        } else if (state.orderLoaded && state.taskListsLoaded) || !taskLists.isEmpty {
            nextStatus = .ready
        } else {
            nextStatus = status
        }
        if nextStatus != status {
            status = nextStatus
        }
    }
}

func deleteShareCodeDocument(batch: WriteBatch, db: Firestore, shareCode: Any?) {
    guard let code = (shareCode as? String).flatMap(normalizedShareCode) else { return }
    batch.deleteDocument(db.collection("shareCodes").document(code))
}

func isPermissionDenied(_ error: Error) -> Bool {
    let nsError = error as NSError
    return nsError.domain == FirestoreErrorDomain && nsError.code == FirestoreErrorCode.permissionDenied.rawValue
}

func fetchTaskListIdByShareCode(_ shareCode: String) async throws -> String? {
    guard let normalized = normalizedShareCode(shareCode) else { return nil }
    do {
        let snap = try await Firestore.firestore().collection("shareCodes").document(normalized).getDocument(source: .server)
        guard let taskListId = snap.data()?["taskListId"] as? String, isSafeId(taskListId) else {
            return nil
        }
        return taskListId
    } catch  where isPermissionDenied(error) {
        return nil
    }
}

func addSharedTaskListToOrder(taskListId: String, joinCode: String) async throws {
    guard isSafeId(taskListId) else {
        throw appError()
    }
    guard let uid = Auth.auth().currentUser?.uid else { return }
    let db = Firestore.firestore()
    let batch = db.batch()
    let taskListOrderRef = db.collection("taskListOrder").document(uid)
    let taskListRef = db.collection("taskLists").document(taskListId)
    let membershipRef = taskListRef.collection("members").document(uid)
    let orderSnap = try await taskListOrderRef.getDocument(source: .server)
    let membershipSnap = try await membershipRef.getDocument(source: .server)
    if orderSnap.data()?[taskListId] != nil, membershipSnap.exists {
        return
    }
    let now = nowMillis()
    appendToTaskListOrder(
        batch: batch, ref: taskListOrderRef, orderData: orderSnap.exists ? orderSnap.data() : nil, taskListId: taskListId,
        now: now)
    if !membershipSnap.exists {
        batch.setData(
            [
                "joinedAt": now,
                "joinCode": joinCode,
            ], forDocument: membershipRef)
        batch.updateData(
            [
                "memberCount": FieldValue.increment(Int64(1)),
                "memberKeys": FieldValue.arrayUnion([memberKey(uid: uid)]),
                "updatedAt": nowMillis(),
            ],
            forDocument: taskListRef)
    }
    try await batch.commit()
}
