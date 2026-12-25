@preconcurrency import FirebaseAuth
@preconcurrency import FirebaseFirestore
import Foundation
import SwiftUI

struct RootView: View {
    private enum RegularPane {
        case taskList
        case settings
        case calendar
        case reminders
    }

    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var path = AppRoute.startupPath(
        startupView: UserDefaults.standard.string(forKey: cachedStartupViewKey)
    )
    @State private var theme: String = UserDefaults.standard.string(forKey: cachedThemeKey) ?? "system"
    @State private var isLoggedIn = Auth.auth().currentUser != nil
    @State private var currentUserId = Auth.auth().currentUser?.uid
    @StateObject private var remindersStore = RemindersViewModel()
    @StateObject private var settingsStore = SettingsViewModel()
    @State private var authHandle: AuthStateDidChangeListenerHandle?
    @State private var selectedTaskListId: String? = "__initial__"
    // compact のページャーで表示中のリスト。path はスワイプで変えない
    @State private var compactTaskListId: String?
    @State private var externalNavigationRevision = 0
    @State private var selectedRegularPane: RegularPane =
        normalizedStartupView(UserDefaults.standard.string(forKey: cachedStartupViewKey)) == "calendar"
        ? .calendar
        : .taskList
    @State private var splitViewVisibility: NavigationSplitViewVisibility = .all
    @State private var pendingSharePreviewCode: String?
    @State private var hasAppliedRemoteStartupView = false
    @StateObject private var translations = Translations()
    @Binding private var pendingDeepLink: PendingDeepLink?

    init(pendingDeepLink: Binding<PendingDeepLink?> = .constant(nil)) {
        _pendingDeepLink = pendingDeepLink
    }

    private var notificationsEnabled: Bool {
        guard !settingsStore.isLoading, let settings = settingsStore.settings else { return false }
        return settings.notifySharedListUpdates || settings.notifyReminders
    }

    private var colorScheme: ColorScheme? {
        switch theme {
        case "light": return .light
        case "dark": return .dark
        default: return nil
        }
    }

    private var locale: Locale {
        Locale(identifier: localeIdentifier(for: translations.language))
    }

    private var calendar: Calendar {
        currentGregorianCalendar(locale: locale)
    }

    private var layoutDirection: LayoutDirection {
        translations.language == "ar" ? .rightToLeft : .leftToRight
    }

    // fullScreenCover は親の environment を引き継がないため、ルートと同じ設定を付け直す
    private var rootEnvironment: RootEnvironment {
        RootEnvironment(colorScheme: colorScheme, locale: locale, calendar: calendar, layoutDirection: layoutDirection)
    }

    private var presentedScreen: RootPresentation? {
        if let pendingSharePreviewCode {
            return .sharePreview(pendingSharePreviewCode)
        }
        return isLoggedIn ? nil : .auth
    }

    private var presentedScreenBinding: Binding<RootPresentation?> {
        Binding(
            get: { presentedScreen },
            set: { presented in
                guard presented == nil else { return }
                pendingSharePreviewCode = nil
            }
        )
    }

    public var body: some View {
        GeometryReader { proxy in
            let isRegularLayout =
                horizontalSizeClass == .regular && proxy.size.width >= AppMetrics.regularLayoutMinWidth
            Group {
                if isRegularLayout {
                    regularRoot
                } else {
                    compactRoot
                }
            }
            .onChange(of: isRegularLayout) { _, isRegular in
                syncNavigation(isRegularLayout: isRegular)
            }
        }
        .modifier(rootEnvironment)
        .onAppear {
            startListening()
            let pending = SharedNotificationNavigation.pending
            SharedNotificationNavigation.pending = nil
            switch pending {
            case .taskList(let taskListId): openTaskListFromExternalFlow(taskListId)
            case .reminders: openRemindersFromExternalFlow()
            case nil: break
            }
        }
        .onDisappear { stopListening() }
        .task(id: "\(currentUserId ?? ""):\(notificationsEnabled):\(settingsStore.registeredNotificationToken ?? "")") {
            guard let uid = currentUserId, notificationsEnabled else { return }
            await SharedNotificationRegistration.refresh(uid: uid, registeredToken: settingsStore.registeredNotificationToken)
        }
        .onChange(of: settingsStore.settings) { _, settings in
            applySettings(settings)
        }
        .task(id: currentUserId ?? "") {
            try? await SharedNotificationRegistration.releaseStaleToken()
        }
        .onReceive(NotificationCenter.default.publisher(for: .lightlistOpenTaskList)) { notification in
            guard let taskListId = notification.object as? String else { return }
            SharedNotificationNavigation.pending = nil
            openTaskListFromExternalFlow(taskListId)
        }
        .onReceive(NotificationCenter.default.publisher(for: .lightlistOpenReminders)) { _ in
            SharedNotificationNavigation.pending = nil
            openRemindersFromExternalFlow()
        }
        .onChange(of: pendingDeepLink, initial: true) { _, deepLink in
            handlePendingDeepLink(deepLink)
        }
        .fullScreenCover(item: presentedScreenBinding) { screen in
            Group {
                switch screen {
                case .auth:
                    NavigationStack {
                        AuthView(language: translations.language)
                    }
                case .sharePreview(let code):
                    NavigationStack {
                        SharedTaskListPreviewView(
                            shareCode: code,
                            currentUserId: currentUserId,
                            onDismiss: { self.pendingSharePreviewCode = nil },
                            onAdded: { taskListId in
                                self.pendingSharePreviewCode = nil
                                openTaskListFromExternalFlow(taskListId)
                            }
                        )
                    }
                }
            }
            .modifier(rootEnvironment)
        }
        .environmentObject(translations)
        .environmentObject(settingsStore)
        .environmentObject(remindersStore)
    }

    private func applySettings(_ settings: SettingsViewModel.Settings?) {
        isHapticsEnabled = settings?.hapticsEnabled ?? false
        guard currentUserId != nil else { return }
        if let settings {
            theme = settings.theme
            translations.load(language: settings.language)
            applyRemoteStartupView(settings.startupView)
        } else if settingsStore.hasError {
            theme = "system"
            translations.load(language: "ja")
        }
    }

    private func applyRemoteStartupView(_ startupView: String) {
        guard !hasAppliedRemoteStartupView else { return }
        hasAppliedRemoteStartupView = true
        let isAtDefault =
            selectedRegularPane == .taskList
            && selectedTaskListId == "__initial__"
            && (path.isEmpty || path == AppRoute.initialPath)
        guard isAtDefault else { return }
        var transaction = Transaction()
        transaction.disablesAnimations = true
        withTransaction(transaction) {
            switch normalizedStartupView(startupView) {
            case "calendar":
                path = [.calendar]
                selectedRegularPane = .calendar
            case "taskLists":
                path = []
                selectedRegularPane = .taskList
            default:
                break
            }
        }
    }

    private func syncNavigation(isRegularLayout: Bool) {
        if isRegularLayout {
            switch path.last {
            case .settings:
                selectedRegularPane = .settings
            case .calendar:
                selectedRegularPane = .calendar
            case .reminders:
                selectedRegularPane = .reminders
            case .taskList(let taskListId):
                let visibleTaskListId = compactTaskListId ?? taskListId
                if visibleTaskListId != "__initial__" {
                    selectedTaskListId = visibleTaskListId
                }
                selectedRegularPane = .taskList
            case nil:
                break
            }
            return
        }

        switch selectedRegularPane {
        case .settings:
            path = [.settings]
        case .calendar:
            path = [.calendar]
        case .reminders:
            path = [.reminders]
        case .taskList:
            if let selectedTaskListId, selectedTaskListId != "__initial__" {
                if path.last == .taskList(taskListId: selectedTaskListId) {
                    return
                }
                if path.last == .calendar {
                    path.append(.taskList(taskListId: selectedTaskListId))
                } else {
                    path = [.taskList(taskListId: selectedTaskListId)]
                }
            } else {
                path = AppRoute.initialPath
            }
        }
    }

    private func openRemindersFromExternalFlow() {
        selectedRegularPane = .reminders
        path = [.reminders]
    }

    private func openTaskListFromExternalFlow(_ taskListId: String) {
        guard isSafeId(taskListId) else { return }
        if compactTaskListId != taskListId {
            externalNavigationRevision += 1
        }
        selectedTaskListId = taskListId
        selectedRegularPane = .taskList
        path = [.taskList(taskListId: taskListId)]
    }

    private var compactRoot: some View {
        // 遷移先の closure の中だけで読むと、変更後も古い値のまま描かれる
        let visibleTaskListId = compactTaskListId
        let navigationRevision = externalNavigationRevision
        return NavigationStack(path: $path) {
            TaskListsView(
                path: $path,
                currentUserId: currentUserId
            )
            .id(currentUserId)
            .navigationDestination(for: AppRoute.self) { route in
                switch route {
                case .taskList(let taskListId):
                    TaskListDetailPagerView(
                        initialTaskListId: taskListId,
                        currentUserId: currentUserId,
                        onSelectedTaskListChange: { compactTaskListId = $0 }
                    )
                    // 表示中に通知などから別のリストを開くとき、前のリストの選択状態を引き継がない
                    .id("\(taskListId):\(navigationRevision)")
                case .settings:
                    SettingsView(currentUserId: currentUserId)
                case .calendar:
                    CalendarScreenView(
                        currentUserId: currentUserId,
                        defaultTaskListId: visibleTaskListId,
                        onOpenTaskList: { taskListId in
                            path.append(AppRoute.taskList(taskListId: taskListId))
                        }
                    )
                case .reminders:
                    RemindersView(currentUserId: currentUserId)
                }
            }
        }
    }

    private var regularRoot: some View {
        NavigationSplitView(columnVisibility: $splitViewVisibility) {
            TaskListsView(
                path: $path,
                currentUserId: currentUserId,
                selectedTaskListId: selectedRegularPane == .taskList ? selectedTaskListId : nil,
                isCalendarActive: selectedRegularPane == .calendar,
                isRemindersActive: selectedRegularPane == .reminders,
                isSettingsActive: selectedRegularPane == .settings,
                onSelectTaskList: { taskListId in
                    selectedTaskListId = taskListId
                    selectedRegularPane = .taskList
                },
                onOpenSettings: {
                    selectedRegularPane = .settings
                },
                onOpenCalendar: {
                    selectedRegularPane = .calendar
                },
                onOpenReminders: {
                    selectedRegularPane = .reminders
                },
                onHideSidebar: { setSidebarVisible(false) }
            )
            .id(currentUserId)
            .navigationSplitViewColumnWidth(360)
        } detail: {
            ZStack {
                AppPalette.pageBackground
                    .ignoresSafeArea()
                if selectedRegularPane == .settings {
                    NavigationStack {
                        SettingsView(currentUserId: currentUserId, showsBackButton: false)
                    }
                } else if selectedRegularPane == .reminders {
                    NavigationStack {
                        RemindersView(currentUserId: currentUserId, showsBackButton: false)
                    }
                } else if selectedRegularPane == .calendar {
                    CalendarScreenView(
                        currentUserId: currentUserId,
                        showsBackButton: false,
                        defaultTaskListId: selectedTaskListId,
                        onOpenTaskList: { taskListId in
                            selectedTaskListId = taskListId
                            selectedRegularPane = .taskList
                        }
                    )
                } else {
                    RegularTaskListDetailPagerView(
                        selectedTaskListId: $selectedTaskListId,
                        currentUserId: currentUserId,
                        onShowSidebar: isSidebarHidden ? { setSidebarVisible(true) } : nil
                    )
                }
            }
            .overlay(alignment: .topLeading) {
                if isSidebarHidden && selectedRegularPane != .taskList {
                    SidebarShowButton { setSidebarVisible(true) }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .toolbar(.hidden, for: .navigationBar)
        }
        .navigationSplitViewStyle(.balanced)
    }

    private var isSidebarHidden: Bool {
        splitViewVisibility == .detailOnly
    }

    private func setSidebarVisible(_ visible: Bool) {
        withAnimation(reduceMotion ? nil : .default) {
            splitViewVisibility = visible ? .all : .detailOnly
        }
    }

    private func startListening() {
        guard authHandle == nil else { return }
        settingsStore.bind(uid: currentUserId, initialLanguage: translations.language)
        TaskListsSource.shared.bind(uid: currentUserId)
        remindersStore.bind(uid: currentUserId)
        authHandle = Auth.auth().addStateDidChangeListener { _, user in
            Task { @MainActor in
                let previousUserId = currentUserId
                let uidChanged = user?.uid != previousUserId
                isLoggedIn = user != nil
                currentUserId = user?.uid
                settingsStore.bind(uid: user?.uid, initialLanguage: translations.language)
                TaskListsSource.shared.bind(uid: user?.uid)
                remindersStore.bind(uid: user?.uid)
                if uidChanged {
                    if previousUserId != nil {
                        path = AppRoute.initialPath
                        selectedTaskListId = "__initial__"
                        compactTaskListId = nil
                        selectedRegularPane = .taskList
                    }
                    pendingSharePreviewCode = nil
                    hasAppliedRemoteStartupView = false
                }
                if user == nil {
                    AutoSortOverrideStore.shared.clearAll()
                    theme = "system"
                    StartupSettingsCache.clear()
                    translations.load(language: resolveDeviceLanguage())
                }
            }
        }
    }

    private func stopListening() {
        settingsStore.reset()
        TaskListsSource.shared.bind(uid: nil)
        remindersStore.bind(uid: nil)
        if let handle = authHandle {
            Auth.auth().removeStateDidChangeListener(handle)
            authHandle = nil
        }
    }

    private func handlePendingDeepLink(_ deepLink: PendingDeepLink?) {
        guard let deepLink else {
            return
        }

        switch deepLink {
        case .shareCode(let shareCode):
            pendingSharePreviewCode = shareCode
        case .taskList(let taskListId):
            openTaskListFromExternalFlow(taskListId)
        }

        pendingDeepLink = nil
    }
}

private struct TaskListsView: View {
    @Binding var path: [AppRoute]
    let currentUserId: String?
    let selectedTaskListId: String?
    let isCalendarActive: Bool
    let isRemindersActive: Bool
    let isSettingsActive: Bool
    let onSelectTaskList: ((String) -> Void)?
    let onOpenSettings: (() -> Void)?
    let onOpenCalendar: (() -> Void)?
    let onOpenReminders: (() -> Void)?
    let onHideSidebar: (() -> Void)?
    @EnvironmentObject var translations: Translations
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @StateObject private var viewModel = OrderedTaskListViewModel<TaskListSummary>(mapper: mapTaskListSummary)
    @State private var pendingTaskListOrder: [String]? = nil
    @State private var taskListOrderMutationRevision = 0
    @State private var showCreateSheet = false
    @State private var awaitingTaskList: (id: String, failureRevision: Int)?
    @ObservedObject private var networkStatus = NetworkStatus.shared
    @ObservedObject private var syncFailures = SyncFailureCenter.shared
    @State private var createName = ""
    @State private var createBackground: String? = nil
    @State private var showJoinSheet = false
    @State private var joinListInput = ""
    @State private var joiningList = false
    @State private var joinListError: String? = nil

    init(
        path: Binding<[AppRoute]>,
        currentUserId: String?,
        selectedTaskListId: String? = nil,
        isCalendarActive: Bool = false,
        isRemindersActive: Bool = false,
        isSettingsActive: Bool = false,
        onSelectTaskList: ((String) -> Void)? = nil,
        onOpenSettings: (() -> Void)? = nil,
        onOpenCalendar: (() -> Void)? = nil,
        onOpenReminders: (() -> Void)? = nil,
        onHideSidebar: (() -> Void)? = nil
    ) {
        _path = path
        self.currentUserId = currentUserId
        self.selectedTaskListId = selectedTaskListId
        self.isCalendarActive = isCalendarActive
        self.isRemindersActive = isRemindersActive
        self.isSettingsActive = isSettingsActive
        self.onSelectTaskList = onSelectTaskList
        self.onOpenSettings = onOpenSettings
        self.onOpenCalendar = onOpenCalendar
        self.onOpenReminders = onOpenReminders
        self.onHideSidebar = onHideSidebar
    }

    private var displayTaskLists: [TaskListSummary] {
        guard let ids = pendingTaskListOrder else { return viewModel.taskLists }
        let taskListsById = Dictionary(uniqueKeysWithValues: viewModel.taskLists.map { ($0.id, $0) })
        let ordered = ids.compactMap { taskListsById[$0] }
        let orderedIds = Set(ordered.map(\.id))
        return ordered + viewModel.taskLists.filter { !orderedIds.contains($0.id) }
    }

    // regular 幅は親が選択状態を切り替え、compact は path へ積む
    private func navigate(to route: AppRoute, using handler: (() -> Void)?) {
        if let handler {
            handler()
        } else {
            path.append(route)
        }
    }

    private func openTaskList(_ taskListId: String) {
        navigate(to: .taskList(taskListId: taskListId), using: onSelectTaskList.map { select in { select(taskListId) } })
    }

    private func openSettings() {
        navigate(to: .settings, using: onOpenSettings)
    }

    var body: some View {
        List {
            HStack(spacing: 0) {
                HStack(spacing: SidebarMetrics.gap) {
                    BrandLogo(size: SidebarMetrics.iconSize)
                    Text(translations.t("title"))
                        .font(AppTypography.brand)
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                }
                .padding(.leading, SidebarMetrics.inset)
                .accessibilityElement(children: .combine)
                .accessibilityAddTraits(.isHeader)

                Spacer(minLength: 0)

                if let onHideSidebar {
                    SidebarToggleButton(isSidebarVisible: true, action: onHideSidebar)
                }

                Button(action: openSettings) {
                    Image(systemName: "gearshape")
                        .appIconFont(size: SidebarMetrics.iconSize, weight: .medium)
                        .foregroundStyle(isSettingsActive ? Color.primary : AppPalette.mutedText)
                }
                .buttonStyle(AppIconButtonStyle(size: SidebarMetrics.rowHeight))
                .background(
                    isSettingsActive ? AppPalette.rowActive : Color.clear,
                    in: RoundedRectangle(cornerRadius: SidebarMetrics.cornerRadius, style: .continuous)
                )
                .accessibilityLabel(translations.t("settings.title"))
                .accessibilityAddTraits(isSettingsActive ? [.isSelected] : [])
            }
            .frame(minHeight: SidebarMetrics.rowHeight)
            .plainListRow(top: SidebarMetrics.padding, bottom: SidebarMetrics.section, horizontal: SidebarMetrics.padding)

            sidebarNavRow(
                icon: "calendar", title: translations.t("app.calendar"), isActive: isCalendarActive,
                action: { navigate(to: .calendar, using: onOpenCalendar) }
            ) {
                TodayDateText()
            }
            .plainListRow(horizontal: SidebarMetrics.padding)

            sidebarNavRow(
                icon: "bell", title: translations.t("reminders.title"), isActive: isRemindersActive,
                action: { navigate(to: .reminders, using: onOpenReminders) }
            ) {
                EmptyView()
            }
            .plainListRow(horizontal: SidebarMetrics.padding)

            Text(translations.t("app.drawerTitle"))
                .font(AppTypography.captionSemibold)
                .foregroundStyle(AppPalette.subtleText)
                .padding(.leading, SidebarMetrics.inset + SidebarMetrics.nudge)
                .padding(.trailing, SidebarMetrics.inset)
                .frame(maxWidth: .infinity, minHeight: SidebarMetrics.labelHeight, alignment: .leading)
                .accessibilityAddTraits(.isHeader)
                .plainListRow(top: SidebarMetrics.section, horizontal: SidebarMetrics.padding)

            if viewModel.status == .loading {
                TaskLoadingPlaceholder()
                    .plainListRow(horizontal: SidebarMetrics.padding)
            } else if viewModel.status == .error {
                AppAlert(message: translations.t("app.loadError"))
                    .plainListRow(horizontal: SidebarMetrics.padding)
            } else if viewModel.taskLists.isEmpty {
                TaskStateNotice(icon: "list.bullet", titleKey: "app.emptyState", hintKey: "app.emptyStateHint")
                    .plainListRow(horizontal: SidebarMetrics.padding)
            } else {
                ForEach(displayTaskLists) { taskList in
                    taskListRow(taskList)
                        .plainListRow(horizontal: SidebarMetrics.padding)
                }
                .onMove(perform: moveTaskLists)
            }

            HStack(spacing: SidebarMetrics.padding) {
                Button {
                    createName = ""
                    createBackground = nil
                    showCreateSheet = true
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "plus")
                            .accessibilityHidden(true)
                            .appIconFont(size: 15, weight: .semibold)
                        Text(translations.t("app.createNew"))
                    }
                }
                .buttonStyle(AppButtonStyle(variant: .tonal, fullWidth: true))

                Button {
                    joinListInput = ""
                    joinListError = nil
                    showJoinSheet = true
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "link")
                            .accessibilityHidden(true)
                            .appIconFont(size: 15, weight: .semibold)
                        Text(translations.t("app.joinList"))
                    }
                }
                .buttonStyle(AppButtonStyle(variant: .tonal, fullWidth: true))
            }
            .plainListRow(top: SidebarMetrics.section, bottom: SidebarMetrics.padding, horizontal: SidebarMetrics.padding)
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .environment(\.defaultMinListRowHeight, 0)
        .environment(\.editMode, .constant(.active))
        .scrollBounceBehavior(.basedOnSize)
        .background(AppPalette.cardSurface.ignoresSafeArea())
        .navigationTitle(translations.t("title"))
        .toolbar(.hidden, for: .navigationBar)
        .onAppear {
            viewModel.bind(uid: currentUserId)
        }
        .onChange(of: currentUserId) { _, nextUid in
            viewModel.bind(uid: nextUid)
        }
        .sheet(isPresented: $showCreateSheet) {
            AppDialog(
                title: translations.t("app.createTaskList"),
                cancel: AppDialogAction(title: translations.t("app.cancel")) { showCreateSheet = false },
                confirm: AppDialogAction(
                    title: translations.t("app.create"),
                    disabled: createName.trimmingCharacters(in: .whitespaces).isEmpty
                ) { submitCreateTaskList() }
            ) {
                VStack(alignment: .leading, spacing: 20) {
                    AppFormField(label: translations.t("app.taskListName")) {
                        TextField(
                            "",
                            text: $createName,
                            prompt: Text(translations.t("app.taskListNamePlaceholder")).foregroundStyle(AppPalette.placeholder)
                        )
                        .accessibilityLabel(translations.t("app.taskListName"))
                        .submitLabel(.done)
                        .onSubmit(submitCreateTaskList)
                        .appField()
                    }
                    AppFormField(label: translations.t("taskList.selectColor")) {
                        TaskListColorPicker(selected: createBackground) { createBackground = $0 }
                    }
                }
            }
        }
        .onChange(of: viewModel.taskLists) { _, _ in openAwaitingTaskList() }
        .onChange(of: syncFailures.failureRevision) { _, _ in openAwaitingTaskList() }
        .sheet(isPresented: $showJoinSheet) {
            AppDialog(
                title: translations.t("app.joinListTitle"),
                description: translations.t("app.joinListDescription"),
                cancel: AppDialogAction(title: translations.t("app.cancel"), disabled: joiningList) { showJoinSheet = false },
                confirm: AppDialogAction(
                    title: joiningList ? translations.t("app.joining") : translations.t("app.join"),
                    disabled: joinListInput.trimmingCharacters(in: .whitespaces).isEmpty || joiningList || !networkStatus.isOnline
                ) { submitJoinList() }
            ) {
                VStack(alignment: .leading, spacing: 20) {
                    if let error = joinListError {
                        AppAlert(message: error)
                    }
                    AppFormField(label: translations.t("taskList.shareCode")) {
                        TextField(
                            "",
                            text: $joinListInput,
                            prompt: Text(translations.t("app.shareCodePlaceholder")).foregroundStyle(AppPalette.placeholder)
                        )
                        .accessibilityLabel(translations.t("taskList.shareCode"))
                        .textInputAutocapitalization(.characters)
                        .disableAutocorrection(true)
                        .submitLabel(.join)
                        .onSubmit(submitJoinList)
                        .appField()
                    }
                    if !networkStatus.isOnline {
                        ConnectionRequiredNote()
                    }
                }
            }
        }
    }

    private func sidebarNavRow<Trailing: View>(
        icon: String,
        title: String,
        isActive: Bool,
        action: @escaping () -> Void,
        @ViewBuilder trailing: () -> Trailing
    ) -> some View {
        Button(action: action) {
            HStack(spacing: SidebarMetrics.gap) {
                Image(systemName: icon)
                    .accessibilityHidden(true)
                    .appIconFont(size: 17, weight: .medium)
                    .frame(width: SidebarMetrics.iconSize)
                Text(title)
                    .font(isActive ? AppTypography.subheadlineSemibold : AppTypography.subheadlineMedium)
                    .lineLimit(1)
                Spacer(minLength: 8)
                trailing()
            }
            .foregroundStyle(isActive ? Color.primary : AppPalette.fieldLabel)
            .padding(.horizontal, SidebarMetrics.inset)
            .frame(maxWidth: .infinity, minHeight: SidebarMetrics.rowHeight, alignment: .leading)
            .background(
                isActive ? AppPalette.rowActive : Color.clear,
                in: RoundedRectangle(cornerRadius: SidebarMetrics.cornerRadius, style: .continuous)
            )
            .contentShape(RoundedRectangle(cornerRadius: SidebarMetrics.cornerRadius, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isActive ? [.isSelected] : [])
    }

    private func remainingCountLabel(_ count: Int) -> String {
        let isOne = count == 1 || (count == 0 && ["fr", "pt-BR"].contains(translations.language))
        let pluralKey = isOne ? "taskList.remainingCount_one" : "taskList.remainingCount_other"
        let vars = ["count": "\(count)"]
        let plural = translations.t(pluralKey, vars)
        return plural != pluralKey ? plural : translations.t("taskList.remainingCount", vars)
    }

    private func taskListRow(_ taskList: TaskListSummary) -> some View {
        let isSelected = selectedTaskListId == taskList.id
        let countLabel = remainingCountLabel(taskList.remainingTaskCount)
        return Button {
            openTaskList(taskList.id)
        } label: {
            HStack(spacing: SidebarMetrics.gap) {
                ListColorDot(background: taskList.background)
                    .frame(width: SidebarMetrics.iconSize)
                VStack(alignment: .leading, spacing: 1) {
                    Text(taskList.name)
                        .font(isSelected ? AppTypography.subheadlineSemibold : AppTypography.subheadlineMedium)
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                    Text(countLabel)
                        .font(AppTypography.caption)
                        .foregroundStyle(AppPalette.subtleText)
                        .lineLimit(1)
                        .contentTransition(reduceMotion ? .identity : .numericText(value: Double(taskList.remainingTaskCount)))
                        .animation(reduceMotion ? nil : .snappy(duration: 0.32), value: taskList.remainingTaskCount)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, SidebarMetrics.inset)
            .padding(.vertical, SidebarMetrics.inset / 2)
            .frame(maxWidth: .infinity, minHeight: SidebarMetrics.rowHeight, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .background(
            isSelected ? AppPalette.rowActive : Color.clear,
            in: RoundedRectangle(cornerRadius: SidebarMetrics.cornerRadius, style: .continuous)
        )
        .accessibilityLabel("\(taskList.name), \(countLabel)")
        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
        .accessibilityActions {
            if displayTaskLists.first?.id != taskList.id {
                Button(translations.t("a11y.moveUp")) { moveTaskList(taskList, by: -1) }
            }
            if displayTaskLists.last?.id != taskList.id {
                Button(translations.t("a11y.moveDown")) { moveTaskList(taskList, by: 1) }
            }
        }
        .onKeyPress(keys: [.upArrow, .downArrow]) { press in
            guard press.modifiers.contains(.option) else { return .ignored }
            moveTaskList(taskList, by: press.key == .upArrow ? -1 : 1)
            return .handled
        }
    }

    private func submitCreateTaskList() {
        let trimmed = createName.trimmingCharacters(in: .whitespaces)
        if !trimmed.isEmpty {
            createTaskList(name: trimmed, background: createBackground)
        }
    }

    private func submitJoinList() {
        guard !joiningList, networkStatus.isOnline, !joinListInput.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        Task {
            guard let code = normalizedShareCodeInput(joinListInput) else {
                joinListError = translations.t("pages.sharecode.notFound")
                return
            }
            joiningList = true
            joinListError = nil
            do {
                guard let taskListId = try await fetchTaskListIdByShareCode(code) else {
                    joinListError = translations.t("pages.sharecode.notFound")
                    joiningList = false
                    return
                }
                if viewModel.taskLists.contains(where: { $0.id == taskListId }) {
                    showJoinSheet = false
                    openTaskList(taskListId)
                    joiningList = false
                    return
                }
                try await addSharedTaskListToOrder(taskListId: taskListId, joinCode: code)
                logAppEvent("share_code_join")
                showJoinSheet = false
                openTaskList(taskListId)
            } catch {
                joinListError = translations.t("pages.sharecode.addToOrderError")
            }
            joiningList = false
        }
    }

    private func moveTaskList(_ taskList: TaskListSummary, by delta: Int) {
        var ordered = displayTaskLists
        guard let index = ordered.firstIndex(where: { $0.id == taskList.id }) else { return }
        let target = index + delta
        guard target >= 0 && target < ordered.count else { return }
        ordered.swapAt(index, target)
        triggerSelectionFeedback()
        pendingTaskListOrder = ordered.map(\.id)
        persistTaskListOrder(ordered.map(\.id))
    }

    private func moveTaskLists(from source: IndexSet, to destination: Int) {
        var ordered = displayTaskLists
        ordered.move(fromOffsets: source, toOffset: destination)
        guard ordered.map(\.id) != displayTaskLists.map(\.id) else { return }
        triggerSelectionFeedback()
        pendingTaskListOrder = ordered.map(\.id)
        persistTaskListOrder(ordered.map(\.id))
    }

    private func persistTaskListOrder(_ ids: [String]) {
        logAppEvent("task_list_reorder")
        guard let uid = Auth.auth().currentUser?.uid else { return }
        taskListOrderMutationRevision += 1
        let mutationRevision = taskListOrderMutationRevision
        var updateFields: [String: Any] = ["updatedAt": nowMillis()]
        for (i, id) in ids.enumerated() {
            updateFields["\(id).order"] = Double(i + 1)
        }
        let updates = updateFields
        pendingTaskListOrder = ids
        TaskListMutationQueues.queue(for: "taskListOrder:\(uid)").enqueue(
            { completion in
                Firestore.firestore().collection("taskListOrder").document(uid).updateData(updates, completion: completion)
            },
            onError: {
                if taskListOrderMutationRevision == mutationRevision {
                    pendingTaskListOrder = nil
                }
            },
            onIdle: {
                if taskListOrderMutationRevision == mutationRevision {
                    pendingTaskListOrder = nil
                }
            })
    }

    private func createTaskList(name: String, background: String?) {
        guard let uid = Auth.auth().currentUser?.uid else { return }
        let db = Firestore.firestore()
        let taskListId = db.collection("taskLists").document().documentID
        let taskListOrderRef = db.collection("taskListOrder").document(uid)
        showCreateSheet = false
        Task {
            let orderSnapshot = try? await cacheFirstDocument(taskListOrderRef)
            let now = nowMillis()
            let batch = db.batch()
            setNewTaskList(
                batch: batch, db: db, uid: uid, taskListId: taskListId, name: name, background: background, now: now)
            appendToTaskListOrder(
                batch: batch, ref: taskListOrderRef, orderData: orderSnapshot?.exists == true ? orderSnapshot?.data() : nil,
                taskListId: taskListId, now: now)
            commitReportingFailure(batch)
            logAppEvent("task_list_create")
            awaitingTaskList = (taskListId, syncFailures.failureRevision)
            openAwaitingTaskList()
        }
    }

    private func openAwaitingTaskList() {
        guard let awaitingTaskList else { return }
        if viewModel.taskLists.contains(where: { $0.id == awaitingTaskList.id }) {
            self.awaitingTaskList = nil
            openTaskList(awaitingTaskList.id)
        } else if syncFailures.failureRevision != awaitingTaskList.failureRevision {
            self.awaitingTaskList = nil
        }
    }
}
