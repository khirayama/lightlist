package com.lightlist.app

import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.ui.semantics.stateDescription
import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.navigation.NavController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.CancellationException
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.rememberCoroutineScope
import androidx.core.content.ContextCompat
import androidx.compose.runtime.rememberUpdatedState
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isAltPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.text.input.ImeAction
import java.util.Calendar
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.zIndex
import androidx.core.view.WindowCompat
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.key
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.ui.res.vectorResource
import androidx.compose.foundation.layout.windowInsetsPadding
import com.google.firebase.crashlytics.FirebaseCrashlytics
import androidx.compose.foundation.Image
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.material.icons.filled.Add
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow

private enum class TabletPane {
    TaskList,
    Settings,
    Calendar,
    Reminders
}

// compact の back stack と tablet のペイン選択を同じ状態に保ち、画面幅が変わっても表示中の画面を引き継ぐ
private class AppNavigationState(
    paneState: MutableState<String>,
    val selectedTaskListState: MutableState<String?>,
    historyState: MutableState<List<String>>,
    startupAppliedState: MutableState<Boolean>
) {
    private var paneName by paneState
    private var historyNames by historyState
    var startupApplied by startupAppliedState

    val pane: TabletPane get() = TabletPane.valueOf(paneName)
    val canGoBack: Boolean get() = historyNames.isNotEmpty()

    fun open(pane: TabletPane) {
        historyNames = if (pane == TabletPane.TaskList) emptyList() else listOf(TabletPane.TaskList.name)
        paneName = pane.name
    }

    fun openTaskList(taskListId: String?) {
        if (taskListId != null) selectedTaskListState.value = taskListId
        open(TabletPane.TaskList)
    }

    fun openTaskListFromCalendar() {
        historyNames = historyNames + paneName
        paneName = TabletPane.TaskList.name
    }

    fun back() {
        paneName = historyNames.last()
        historyNames = historyNames.dropLast(1)
    }

    fun reset() {
        selectedTaskListState.value = null
        historyNames = emptyList()
        paneName = TabletPane.TaskList.name
        startupApplied = false
    }

    fun syncFromCompact(navController: NavController) {
        when (navController.currentBackStackEntry?.destination?.route) {
            AppRoute.Settings.route -> open(TabletPane.Settings)
            AppRoute.Reminders.route -> open(TabletPane.Reminders)
            AppRoute.Calendar.route -> open(TabletPane.Calendar)
            AppRoute.TaskList.route -> {
                val fromCalendar = navController.previousBackStackEntry?.destination?.route == AppRoute.Calendar.route
                open(if (fromCalendar) TabletPane.Calendar else TabletPane.TaskList)
                if (fromCalendar) openTaskListFromCalendar()
            }
            AppRoute.TaskLists.route -> open(TabletPane.TaskList)
            else -> Unit
        }
    }

    fun navigateCompact(navController: NavController) {
        navController.navigate(AppRoute.TaskLists.route) {
            popUpTo(navController.graph.startDestinationId)
            launchSingleTop = true
        }
        when (pane) {
            TabletPane.Settings -> navController.navigate(AppRoute.Settings.createRoute(instant = true))
            TabletPane.Reminders -> navController.navigate(AppRoute.Reminders.createRoute(instant = true))
            TabletPane.Calendar -> navController.navigate(AppRoute.Calendar.createRoute(instant = true))
            TabletPane.TaskList -> {
                if (historyNames.lastOrNull() == TabletPane.Calendar.name) {
                    navController.navigate(AppRoute.Calendar.createRoute(instant = true))
                }
                navController.navigate(
                    AppRoute.TaskList.createRoute(selectedTaskListState.value ?: "__initial__", instant = true)
                )
            }
        }
    }
}

@Composable
private fun rememberAppNavigationState(): AppNavigationState {
    val paneState = rememberSaveable { mutableStateOf(TabletPane.TaskList.name) }
    val selectedTaskListState = rememberSaveable { mutableStateOf<String?>(null) }
    val historyState = rememberSaveable { mutableStateOf<List<String>>(emptyList()) }
    val startupAppliedState = rememberSaveable { mutableStateOf(false) }
    return remember { AppNavigationState(paneState, selectedTaskListState, historyState, startupAppliedState) }
}

@Composable
fun RootScreen(
    pendingDeepLink: PendingDeepLink?,
    onPendingDeepLinkConsumed: () -> Unit
) {
    val navController = rememberNavController()
    var isLoggedIn by remember { mutableStateOf(Firebase.auth.currentUser != null) }
    var currentUserId by remember { mutableStateOf(Firebase.auth.currentUser?.uid) }
    var authStateResolved by remember { mutableStateOf(Firebase.auth.currentUser != null) }
    var authScreen by rememberSaveable { mutableStateOf(AuthScreen.SignIn) }
    var pendingSharePreviewCode by rememberSaveable { mutableStateOf<String?>(null) }
    var requestedTaskListId by rememberSaveable { mutableStateOf<String?>(null) }
    var requestedReminders by rememberSaveable { mutableStateOf(false) }

    DisposableEffect(Unit) {
        val listener = FirebaseAuth.AuthStateListener { auth ->
            FirebaseCrashlytics.getInstance().setUserId(auth.currentUser?.uid ?: "")
            isLoggedIn = auth.currentUser != null
            currentUserId = auth.currentUser?.uid
            authStateResolved = true
            if (auth.currentUser == null) {
                StartupSettingsCache.clear(auth.app.applicationContext)
            }
        }
        Firebase.auth.addAuthStateListener(listener)
        onDispose { Firebase.auth.removeAuthStateListener(listener) }
    }

    val settingsState = resolvedSettingsState(currentUserId, rememberSettingsState(currentUserId))
    val context = LocalContext.current
    LaunchedEffect(currentUserId) {
        runCatching { releaseStaleSharedListNotificationToken(context) }
    }
    val notificationsEnabled = settingsState.notifySharedListUpdates || settingsState.notifyReminders
    LaunchedEffect(
        currentUserId,
        settingsState.isLoading,
        notificationsEnabled,
        settingsState.notificationToken
    ) {
        val uid = currentUserId ?: return@LaunchedEffect
        if (settingsState.isLoading || !notificationsEnabled) return@LaunchedEffect
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
                PackageManager.PERMISSION_GRANTED
        ) return@LaunchedEffect
        try {
            val token = sharedListNotificationToken(context, uid)
            if (token != settingsState.notificationToken && Firebase.auth.currentUser?.uid == uid) {
                saveSharedListNotificationToken(context, uid, token)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            recordNonFatalException("notification_token_register", e)
        }
    }
    val startupLanguage = remember(currentUserId, settingsState.language, settingsState.isStartupPending, context) {
        if (settingsState.isStartupPending) {
            authScreenLanguage ?: resolveDeviceLanguage(context)
        } else {
            resolveStartupLanguage(context, currentUserId, settingsState.language)
        }
    }
    val translations = remember(startupLanguage, context) {
        Translations.from(context, startupLanguage)
    }
    LaunchedEffect(translations, settingsState.notifySharedListUpdates) {
        if (settingsState.notifySharedListUpdates) {
            ensureSharedListNotificationChannel(context, translations.t("settings.notifications.title"))
        }
    }
    LaunchedEffect(translations, settingsState.notifyReminders) {
        if (settingsState.notifyReminders) {
            ensureReminderNotificationChannel(context, translations.t("settings.reminderNotifications.title"))
        }
    }
    val darkTheme = when (settingsState.theme) {
        "dark" -> true
        "light" -> false
        else -> isSystemInDarkTheme()
    }
    var startupNavigationUserId by rememberSaveable { mutableStateOf<String?>(null) }
    val appNavigation = rememberAppNavigationState()
    var lastLayoutWasTablet by rememberSaveable { mutableStateOf(false) }
    val sharedAxisDistance = with(LocalDensity.current) { 30.dp.roundToPx() }
    LaunchedEffect(authStateResolved, isLoggedIn) {
        if (authStateResolved && !isLoggedIn) {
            startupNavigationUserId = null
            appNavigation.reset()
            lastLayoutWasTablet = false
        }
    }
    val coloredSystemBarsOwner = remember { mutableStateOf<Any?>(null) }
    val lightSystemBars = !darkTheme || coloredSystemBarsOwner.value != null

    SideEffect {
        val activity = context as? ComponentActivity ?: return@SideEffect
        val insetsController = WindowCompat.getInsetsController(
            activity.window,
            activity.window.decorView
        )
        insetsController.isAppearanceLightStatusBars = lightSystemBars
        insetsController.isAppearanceLightNavigationBars = lightSystemBars
    }

    LaunchedEffect(pendingDeepLink) {
        when (pendingDeepLink) {
            is PendingDeepLink.ShareCode -> {
                pendingSharePreviewCode = pendingDeepLink.shareCode
            }
            is PendingDeepLink.TaskList -> {
                requestedTaskListId = pendingDeepLink.taskListId
            }
            PendingDeepLink.Reminders -> {
                requestedReminders = true
            }
            null -> Unit
        }
        if (pendingDeepLink != null) {
            onPendingDeepLinkConsumed()
        }
    }

    LightlistTheme(darkTheme = darkTheme) {
    val reduceMotion = LocalReduceMotion.current
    key(startupLanguage) {
    CompositionLocalProvider(
        LocalTranslations provides translations,
        LocalReminders provides rememberRemindersState(currentUserId),
        LocalColoredSystemBarsOwner provides coloredSystemBarsOwner,
        LocalLayoutDirection provides if (startupLanguage == "ar") {
            LayoutDirection.Rtl
        } else {
            LayoutDirection.Ltr
        }
    ) {
    BoxWithConstraints(Modifier.fillMaxSize()) {
        if (pendingSharePreviewCode != null) {
            BackHandler { pendingSharePreviewCode = null }
            SharedTaskListPreviewScreen(
                shareCode = pendingSharePreviewCode!!,
                userId = currentUserId,
                settingsState = settingsState,
                onDismiss = { pendingSharePreviewCode = null },
                onAdded = { taskListId ->
                    pendingSharePreviewCode = null
                    requestedTaskListId = taskListId
                }
            )
        } else {
            val isTabletLayout = isLoggedIn && maxWidth >= TABLET_MIN_WIDTH_DP.dp

            if (!authStateResolved) {
                Box(
                    Modifier
                        .fillMaxSize()
                        .background(MaterialTheme.colorScheme.background)
                )
            } else if (!isLoggedIn) {
                Box(
                    Modifier
                        .fillMaxSize()
                        .background(MaterialTheme.colorScheme.background)
                ) {
                    AuthView(
                        initialScreen = authScreen,
                        language = startupLanguage,
                        onScreenChange = { authScreen = it }
                    )
                }
            } else if (isTabletLayout) {
                LaunchedEffect(Unit) { lastLayoutWasTablet = true }
                TabletRootScreen(
                    navigation = appNavigation,
                    userId = currentUserId,
                    settingsState = settingsState,
                    initialSelectedTaskListId = requestedTaskListId,
                    onSelectedTaskListHandled = { requestedTaskListId = null },
                    remindersRequested = requestedReminders,
                    onRemindersRequestHandled = { requestedReminders = false }
                )
            } else {
                // shared axis のフェード中は前後の画面が半透明になるため、window の背景（システムのテーマ）が透けないようアプリの背景を敷く
                Box(
                    Modifier
                        .fillMaxSize()
                        .background(MaterialTheme.colorScheme.background)
                ) {
                    NavHost(
                        navController,
                        startDestination = AppRoute.TaskLists.route,
                        enterTransition = {
                            sharedAxisEnter(
                                AnimatedContentTransitionScope.SlideDirection.Start,
                                sharedAxisDistance,
                                animate = !reduceMotion && !isInstantNavigation(targetState)
                            )
                        },
                        exitTransition = {
                            sharedAxisExit(
                                AnimatedContentTransitionScope.SlideDirection.Start,
                                sharedAxisDistance,
                                animate = !reduceMotion && !isInstantNavigation(targetState)
                            )
                        },
                        popEnterTransition = {
                            sharedAxisEnter(AnimatedContentTransitionScope.SlideDirection.End, sharedAxisDistance, animate = !reduceMotion)
                        },
                        popExitTransition = {
                            sharedAxisExit(AnimatedContentTransitionScope.SlideDirection.End, sharedAxisDistance, animate = !reduceMotion)
                        },
                        predictivePopEnterTransition = { _ ->
                            sharedAxisEnter(AnimatedContentTransitionScope.SlideDirection.End, sharedAxisDistance, animate = !reduceMotion)
                        },
                        predictivePopExitTransition = { _ ->
                            sharedAxisExit(AnimatedContentTransitionScope.SlideDirection.End, sharedAxisDistance, animate = !reduceMotion)
                        }
                    ) {
                        composable(AppRoute.TaskLists.route) {
                            TaskListsScreen(
                                navController,
                                currentUserId,
                                hapticsEnabled = settingsState.hapticsEnabled
                            )
                        }
                        composable(route = AppRoute.Calendar.route, arguments = listOf(instantNavigationArgument())) {
                            CalendarScreen(
                                navController = navController,
                                userId = currentUserId,
                                selectedTaskListIdState = appNavigation.selectedTaskListState,
                                externalSettingsState = settingsState
                            )
                        }
                        composable(
                            route = AppRoute.TaskList.route,
                            arguments = listOf(
                                navArgument(AppRoute.TaskList.argumentName) { type = NavType.StringType },
                                instantNavigationArgument()
                            )
                        ) { backStackEntry ->
                            val initialTaskListId =
                                backStackEntry.arguments?.getString(AppRoute.TaskList.argumentName).orEmpty()
                            TaskListDetailPagerScreen(
                                navController,
                                currentUserId,
                                initialTaskListId,
                                externalSettingsState = settingsState,
                                onSelectedTaskListChange = { appNavigation.selectedTaskListState.value = it }
                            )
                        }
                        composable(route = AppRoute.Settings.route, arguments = listOf(instantNavigationArgument())) {
                            SettingsView(
                                navController = navController,
                                externalSettingsState = settingsState
                            )
                        }
                        composable(route = AppRoute.Reminders.route, arguments = listOf(instantNavigationArgument())) {
                            RemindersScreen(
                                navController = navController,
                                userId = currentUserId,
                                settingsState = settingsState
                            )
                        }
                    }

                    LaunchedEffect(currentUserId, isLoggedIn, settingsState.isStartupPending) {
                        if (!isLoggedIn || currentUserId == null) {
                            startupNavigationUserId = null
                            return@LaunchedEffect
                        }
                        if (settingsState.isStartupPending) return@LaunchedEffect
                        if (lastLayoutWasTablet) {
                            startupNavigationUserId = currentUserId
                            appNavigation.navigateCompact(navController)
                            lastLayoutWasTablet = false
                            return@LaunchedEffect
                        }
                        if (startupNavigationUserId == currentUserId) return@LaunchedEffect

                        startupNavigationUserId = currentUserId
                        appNavigation.startupApplied = true
                        navController.navigate(AppRoute.TaskLists.route) {
                            popUpTo(navController.graph.startDestinationId)
                            launchSingleTop = true
                        }
                        val hasDeepLink = requestedTaskListId != null ||
                            requestedReminders ||
                            pendingDeepLink is PendingDeepLink.TaskList ||
                            pendingDeepLink is PendingDeepLink.Reminders
                        if (!hasDeepLink) {
                            when (settingsState.startupView) {
                                "calendar" -> navController.navigate(AppRoute.Calendar.createRoute(instant = true))
                                "taskLists" -> Unit
                                else -> navController.navigate(AppRoute.TaskList.createRoute("__initial__", instant = true))
                            }
                        }
                    }

                    LaunchedEffect(requestedTaskListId, isLoggedIn, settingsState.isStartupPending) {
                        val taskListId = requestedTaskListId?.takeIf(::isSafeId)
                        if (taskListId == null) {
                            requestedTaskListId = null
                            return@LaunchedEffect
                        }
                        if (!isLoggedIn || settingsState.isStartupPending) {
                            return@LaunchedEffect
                        }
                        navController.navigate(AppRoute.TaskList.createRoute(taskListId)) {
                            popUpTo(navController.graph.startDestinationId)
                            launchSingleTop = true
                        }
                        requestedTaskListId = null
                    }

                    LaunchedEffect(requestedReminders, isLoggedIn, settingsState.isStartupPending) {
                        if (!requestedReminders || !isLoggedIn || settingsState.isStartupPending) return@LaunchedEffect
                        navController.navigate(AppRoute.Reminders.createRoute()) {
                            popUpTo(navController.graph.startDestinationId)
                            launchSingleTop = true
                        }
                        requestedReminders = false
                    }

                    LaunchedEffect(navController) {
                        navController.currentBackStackEntryFlow.collect {
                            if (!lastLayoutWasTablet) appNavigation.syncFromCompact(navController)
                        }
                    }
                }
            }
        }
        OfflineNotice(Modifier.align(Alignment.BottomCenter))
    }
}
    }
    }
}

@Composable
private fun SidebarNavRow(
    icon: ImageVector,
    label: String,
    active: Boolean,
    onClick: () -> Unit,
    trailing: @Composable () -> Unit = {}
) {
    val color = when {
        active -> MaterialTheme.colorScheme.onSurface
        isAppDarkTheme() -> AppGray.g300
        else -> AppGray.g700
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = SidebarMetrics.rowHeight)
            .clip(RoundedCornerShape(SidebarMetrics.cornerRadius))
            .background(if (active) rowActiveColor() else Color.Transparent)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics { if (active) selected = true }
            .padding(horizontal = SidebarMetrics.inset),
        horizontalArrangement = Arrangement.spacedBy(SidebarMetrics.gap),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(SidebarMetrics.iconSize))
        Text(
            label,
            style = AppRowTextStyle.copy(fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium),
            color = color,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f)
        )
        trailing()
    }
}

@Composable
private fun TaskListsScreen(
    navController: NavController?,
    userId: String?,
    selectedTaskListId: String? = null,
    onTaskListSelected: ((String) -> Unit)? = null,
    onOpenSettings: (() -> Unit)? = null,
    onOpenCalendar: (() -> Unit)? = null,
    onOpenReminders: (() -> Unit)? = null,
    calendarActive: Boolean = false,
    remindersActive: Boolean = false,
    settingsActive: Boolean = false,
    hapticsEnabled: Boolean = false,
    externalTaskListsState: OrderedTaskListsUiState<TaskListSummary>? = null,
    onHideSidebar: (() -> Unit)? = null
) {
    val isOnline = rememberIsOnline()
    val t = LocalTranslations.current
    val haptic = rememberAppHapticFeedback(hapticsEnabled)
    val reduceMotion = LocalReduceMotion.current
    val uiState =
        externalTaskListsState ?: rememberOrderedTaskListsState(userId, ::parseTaskListSummary)

    var showCreateDialog by rememberSaveable { mutableStateOf(false) }
    var awaitingTaskListId by remember { mutableStateOf<Pair<String, Int>?>(null) }
    var createName by rememberSaveable { mutableStateOf("") }
    var createBackground by rememberSaveable { mutableStateOf<String?>(null) }

    var draggingTaskListId by remember { mutableStateOf<String?>(null) }
    var taskListDragOffset by remember { mutableFloatStateOf(0f) }
    var dragOrderedTaskLists by remember { mutableStateOf<List<TaskListSummary>?>(null) }
    var taskListItemHeights by remember { mutableStateOf<Map<String, Float>>(emptyMap()) }
    var taskListAutoScrollSpeed by remember { mutableFloatStateOf(0f) }
    val lazyListState = rememberLazyListState()
    val scope = rememberCoroutineScope()
    var showJoinDialog by rememberSaveable { mutableStateOf(false) }
    var joinListInput by rememberSaveable { mutableStateOf("") }
    var joiningList by remember { mutableStateOf(false) }
    var joinListError by remember { mutableStateOf<String?>(null) }
    var pendingTaskListOrder by remember { mutableStateOf<List<String>?>(null) }
    val taskListOrderMutationQueue = remember(userId) {
        TaskListMutationQueues.queueFor("taskListOrder:$userId")
    }
    var taskListOrderMutationRevision by remember(userId) { mutableIntStateOf(0) }
    var taskListDragStartIds by remember(userId) { mutableStateOf<List<String>>(emptyList()) }

    val pendingTaskListIds = pendingTaskListOrder
    val displayTaskLists = dragOrderedTaskLists ?: if (pendingTaskListIds == null) {
        uiState.taskLists
    } else {
        val summariesById = uiState.taskLists.associateBy { it.id }
        val pendingIdSet = pendingTaskListIds.toSet()
        pendingTaskListIds.mapNotNull { summariesById[it] } +
            uiState.taskLists.filter { it.id !in pendingIdSet }
    }
    val density = LocalDensity.current

    fun navigate(route: String, handler: (() -> Unit)?) {
        if (handler != null) handler() else navController?.navigate(route)
    }

    fun openTaskList(taskListId: String) {
        navigate(AppRoute.TaskList.createRoute(taskListId), onTaskListSelected?.let { select -> { select(taskListId) } })
    }

    fun checkTaskListSwap() {
        val ordered = dragOrderedTaskLists?.toMutableList() ?: return
        val draggingId = draggingTaskListId ?: return
        val currentIdx = ordered.indexOfFirst { it.id == draggingId }.takeIf { it >= 0 } ?: return
        val currentHeight = taskListItemHeights[draggingId] ?: return

        if (currentIdx + 1 < ordered.size) {
            val nextId = ordered[currentIdx + 1].id
            val nextHeight = taskListItemHeights[nextId] ?: currentHeight
            val threshold = currentHeight / 2 + nextHeight / 2
            if (taskListDragOffset > threshold) {
                ordered[currentIdx] = ordered[currentIdx + 1].also { ordered[currentIdx + 1] = ordered[currentIdx] }
                dragOrderedTaskLists = ordered.toList()
                taskListDragOffset -= nextHeight
                haptic.performReorderFeedback()
                return
            }
        }

        if (currentIdx > 0) {
            val prevId = ordered[currentIdx - 1].id
            val prevHeight = taskListItemHeights[prevId] ?: currentHeight
            val threshold = prevHeight / 2 + currentHeight / 2
            if (taskListDragOffset < -threshold) {
                ordered[currentIdx] = ordered[currentIdx - 1].also { ordered[currentIdx - 1] = ordered[currentIdx] }
                dragOrderedTaskLists = ordered.toList()
                taskListDragOffset += prevHeight
                haptic.performReorderFeedback()
            }
        }
    }

    fun commitTaskListOrder(ids: List<String>) {
        val uid = Firebase.auth.currentUser?.uid ?: return
        val mutationRevision = taskListOrderMutationRevision + 1
        taskListOrderMutationRevision = mutationRevision
        logAppEvent("task_list_reorder")
        val updates = mutableMapOf<String, Any>("updatedAt" to nowMillis())
        ids.forEachIndexed { i, id -> updates["$id.order"] = (i + 1).toDouble() }
        pendingTaskListOrder = ids
        taskListOrderMutationQueue.enqueue(
            onIdle = {
                if (taskListOrderMutationRevision == mutationRevision) pendingTaskListOrder = null
            },
            onError = { error ->
                recordNonFatalException("task_list_order_update", error)
            }
        ) {
            Firebase.firestore.collection("taskListOrder").document(uid).update(updates)
        }
    }

    fun moveTaskListBy(taskListId: String, delta: Int): Boolean {
        val ordered = displayTaskLists.toMutableList()
        val index = ordered.indexOfFirst { it.id == taskListId }
        val target = index + delta
        if (index < 0 || target < 0 || target > ordered.lastIndex) return false
        val item = ordered.removeAt(index)
        ordered.add(target, item)
        haptic.performReorderFeedback()
        commitTaskListOrder(ordered.map { it.id })
        return true
    }

    LaunchedEffect(draggingTaskListId) {
        if (draggingTaskListId == null) return@LaunchedEffect
        while (draggingTaskListId != null) {
            if (taskListAutoScrollSpeed != 0f) {
                val scrolled = lazyListState.scrollBy(taskListAutoScrollSpeed)
                if (scrolled != 0f) {
                    taskListDragOffset += scrolled
                    taskListItemHeights = lazyListState.layoutInfo.visibleItemsInfo
                        .filter { it.key is String }
                        .associate { (it.key as String) to it.size.toFloat() }
                    checkTaskListSwap()
                }
            }
            delay(16L)
        }
    }

    val currentTaskLists by rememberUpdatedState(displayTaskLists)
    val currentCheckTaskListSwap by rememberUpdatedState({ checkTaskListSwap() })
    val currentCommitTaskListOrder by rememberUpdatedState({ ids: List<String> -> commitTaskListOrder(ids) })
    val currentHaptic by rememberUpdatedState(haptic)
    val currentDensity by rememberUpdatedState(density)

    val mutedText = mutedTextColor()
    val rowActive = rowActiveColor()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surfaceContainer)
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .padding(top = SidebarMetrics.padding),
        verticalArrangement = Arrangement.spacedBy(SidebarMetrics.section)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = SidebarMetrics.rowHeight)
                .padding(horizontal = SidebarMetrics.padding),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                modifier = Modifier
                    .weight(1f)
                    .padding(start = SidebarMetrics.inset),
                horizontalArrangement = Arrangement.spacedBy(SidebarMetrics.gap),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Image(
                    painter = painterResource(R.drawable.brand_logo),
                    contentDescription = null,
                    modifier = Modifier.size(SidebarMetrics.iconSize)
                )
                Text(
                    t.t("title"),
                    style = TextStyle(
                        fontFamily = GenInterfaceJPDisplayFontFamily,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        lineHeight = 28.sp,
                        letterSpacing = 0.18.sp
                    ),
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.semantics { heading() }
                )
            }
            if (onHideSidebar != null) {
                AppIconButton(
                    icon = ImageVector.vectorResource(R.drawable.ic_menu_open),
                    contentDescription = t.t("app.sidebarHide"),
                    onClick = onHideSidebar,
                    iconSize = SidebarMetrics.iconSize,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    size = SidebarMetrics.rowHeight,
                    modifier = Modifier.clip(RoundedCornerShape(SidebarMetrics.cornerRadius))
                )
            }
            AppIconButton(
                icon = Icons.Outlined.Settings,
                contentDescription = t.t("settings.title"),
                onClick = { navigate(AppRoute.Settings.createRoute(), onOpenSettings) },
                iconSize = SidebarMetrics.iconSize,
                tint = if (settingsActive) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                size = SidebarMetrics.rowHeight,
                modifier = Modifier
                    .clip(RoundedCornerShape(SidebarMetrics.cornerRadius))
                    .background(if (settingsActive) rowActive else Color.Transparent)
            )
        }

        Column(modifier = Modifier.padding(horizontal = SidebarMetrics.padding)) {
            SidebarNavRow(
                icon = ImageVector.vectorResource(R.drawable.ic_calendar_today),
                label = t.t("app.calendar"),
                active = calendarActive,
                onClick = { navigate(AppRoute.Calendar.createRoute(), onOpenCalendar) }
            ) {
                TodayDateText()
            }
            SidebarNavRow(
                icon = Icons.Outlined.Notifications,
                label = t.t("reminders.title"),
                active = remindersActive,
                onClick = { navigate(AppRoute.Reminders.createRoute(), onOpenReminders) }
            )
        }

        LazyColumn(
            state = lazyListState,
            contentPadding = PaddingValues(
                start = SidebarMetrics.padding,
                end = SidebarMetrics.padding,
                bottom = SidebarMetrics.padding
            ),
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
        ) {
            item(key = 1, contentType = "label") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = SidebarMetrics.labelHeight)
                        .padding(start = SidebarMetrics.inset + SidebarMetrics.nudge, end = SidebarMetrics.inset),
                    contentAlignment = Alignment.CenterStart
                ) {
                    Text(
                        t.t("app.drawerTitle"),
                        style = AppCaptionTextStyle,
                        color = mutedText,
                        modifier = Modifier.semantics { heading() }
                    )
                }
            }
            if (uiState.hasError && displayTaskLists.isNotEmpty()) {
                item(key = 2, contentType = "error") {
                    AppAlert(
                        t.t("app.loadError"),
                        isError = true,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                    )
                }
            }
            when {
                uiState.isLoading -> {
                    item(key = 3, contentType = "loading") {
                        TaskLoadingPlaceholder()
                    }
                }
                displayTaskLists.isEmpty() -> {
                    item(key = 3, contentType = "empty") {
                        if (uiState.hasError) {
                            AppAlert(t.t("app.loadError"), isError = true, modifier = Modifier.padding(12.dp))
                        } else {
                            TaskStateNotice(
                                icon = Icons.Filled.Menu,
                                titleKey = "app.emptyState",
                                hintKey = "app.emptyStateHint",
                                color = mutedText
                            )
                        }
                    }
                }
                else -> {
                    itemsIndexed(
                        items = displayTaskLists,
                        key = { _, taskList -> taskList.id },
                        contentType = { _, _ -> "taskList" }
                    ) { taskListIndex, taskList ->
                        val isDragged = draggingTaskListId == taskList.id
                        val isSelected = selectedTaskListId == taskList.id
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .offset { IntOffset(0, if (isDragged) taskListDragOffset.toInt() else 0) }
                                .zIndex(if (isDragged) 1f else 0f)
                                .alpha(if (isDragged) 0.5f else 1f)
                                .graphicsLayer {
                                    scaleX = if (isDragged && !reduceMotion) 1.03f else 1f
                                    scaleY = if (isDragged && !reduceMotion) 1.03f else 1f
                                }
                                .then(if (!isDragged && !reduceMotion) Modifier.animateItem() else Modifier)
                                .clip(RoundedCornerShape(SidebarMetrics.cornerRadius))
                                .background(if (isSelected) rowActive else Color.Transparent),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = SidebarMetrics.rowHeight)
                                    .clickable(enabled = draggingTaskListId == null, role = Role.Button) {
                                        openTaskList(taskList.id)
                                    }
                                    .semantics { if (isSelected) selected = true }
                                    .padding(
                                        start = SidebarMetrics.inset,
                                        top = SidebarMetrics.inset / 2,
                                        bottom = SidebarMetrics.inset / 2
                                    ),
                                horizontalArrangement = Arrangement.spacedBy(SidebarMetrics.gap),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(Modifier.width(SidebarMetrics.iconSize), contentAlignment = Alignment.Center) {
                                    AppListDot(taskList.background)
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        taskList.name,
                                        style = AppRowTextStyle.copy(
                                            fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Medium
                                        ),
                                        color = MaterialTheme.colorScheme.onSurface,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    RollingCountText(
                                        label = remainingCountLabel(t, taskList.remainingTaskCount),
                                        count = taskList.remainingTaskCount,
                                        style = AppCaptionRegularTextStyle,
                                        color = mutedText
                                    )
                                }
                            }
                            val handleInteractionSource = remember { MutableInteractionSource() }
                            Box(
                                modifier = Modifier
                                    .size(SidebarMetrics.rowHeight)
                                    .pointerInput(taskList.id) {
                                        detectDragGestures(
                                            onDragStart = { _ ->
                                                currentHaptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                                draggingTaskListId = taskList.id
                                                taskListDragStartIds = currentTaskLists.map { it.id }
                                                dragOrderedTaskLists = currentTaskLists
                                                taskListItemHeights = lazyListState.layoutInfo.visibleItemsInfo
                                                    .filter { it.key is String }
                                                    .associate { (it.key as String) to it.size.toFloat() }
                                                taskListDragOffset = 0f
                                            },
                                            onDragEnd = {
                                                taskListAutoScrollSpeed = 0f
                                                val ordered = dragOrderedTaskLists
                                                if (ordered != null && ordered.map { it.id } != taskListDragStartIds) {
                                                    currentCommitTaskListOrder(ordered.map { it.id })
                                                }
                                                dragOrderedTaskLists = null
                                                taskListDragStartIds = emptyList()
                                                draggingTaskListId = null
                                                taskListDragOffset = 0f
                                            },
                                            onDragCancel = {
                                                if (draggingTaskListId == taskList.id) {
                                                    taskListAutoScrollSpeed = 0f
                                                    draggingTaskListId = null
                                                    dragOrderedTaskLists = null
                                                    taskListDragStartIds = emptyList()
                                                    taskListDragOffset = 0f
                                                }
                                            },
                                            onDrag = { change, dragAmount ->
                                                change.consume()
                                                taskListDragOffset += dragAmount.y
                                                currentCheckTaskListSwap()

                                                val viewportHeight = lazyListState.layoutInfo.viewportSize.height.toFloat()
                                                val edgeZone = with(currentDensity) { 80.dp.toPx() }
                                                val maxSpeed = with(currentDensity) { 8.dp.toPx() }
                                                val draggedItemInfo = lazyListState.layoutInfo.visibleItemsInfo
                                                    .firstOrNull { it.key == draggingTaskListId }
                                                val fingerInViewport = if (draggedItemInfo != null) {
                                                    draggedItemInfo.offset + draggedItemInfo.size / 2 + taskListDragOffset
                                                } else {
                                                    viewportHeight / 2
                                                }
                                                taskListAutoScrollSpeed = dragAutoScrollSpeed(
                                                    fingerInViewport,
                                                    viewportHeight,
                                                    edgeZone,
                                                    maxSpeed,
                                                    lazyListState.canScrollBackward,
                                                    lazyListState.canScrollForward
                                                )
                                            }
                                        )
                                    }
                                    .onPreviewKeyEvent { event ->
                                        if (event.type != KeyEventType.KeyDown || !event.isAltPressed) {
                                            return@onPreviewKeyEvent false
                                        }
                                        when (event.key) {
                                            Key.DirectionUp -> moveTaskListBy(taskList.id, -1)
                                            Key.DirectionDown -> moveTaskListBy(taskList.id, 1)
                                            else -> false
                                        }
                                    }
                                    .indication(handleInteractionSource, LocalIndication.current)
                                    .focusable(interactionSource = handleInteractionSource)
                                    .semantics {
                                        contentDescription = "${t.t("app.dragHint")}, ${taskList.name}"
                                        stateDescription = t.t(
                                            "a11y.listPosition",
                                            mapOf("index" to "${taskListIndex + 1}", "total" to "${displayTaskLists.size}")
                                        )
                                        customActions = buildList {
                                            if (taskListIndex > 0) {
                                                add(CustomAccessibilityAction(t.t("a11y.moveUp")) { moveTaskListBy(taskList.id, -1) })
                                            }
                                            if (taskListIndex < displayTaskLists.lastIndex) {
                                                add(CustomAccessibilityAction(t.t("a11y.moveDown")) { moveTaskListBy(taskList.id, 1) })
                                            }
                                        }
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                DragHandleIcon()
                            }
                        }
                    }
                }
            }
            item(key = 4, contentType = "actions") {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = SidebarMetrics.section),
                    horizontalArrangement = Arrangement.spacedBy(SidebarMetrics.padding)
                ) {
                    AppButton(
                        t.t("app.createNew"),
                        onClick = {
                            createName = ""
                            createBackground = null
                            showCreateDialog = true
                        },
                        style = AppButtonStyle.Tonal,
                        icon = Icons.Default.Add,
                        modifier = Modifier.weight(1f)
                    )
                    AppButton(
                        t.t("app.joinList"),
                        onClick = {
                            joinListInput = ""
                            joinListError = null
                            showJoinDialog = true
                        },
                        style = AppButtonStyle.Tonal,
                        icon = ImageVector.vectorResource(R.drawable.ic_link),
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }

    fun createTaskList() {
        val trimmed = createName.trim()
        if (trimmed.isNotEmpty()) {
            val uid = Firebase.auth.currentUser?.uid ?: return
            val db = Firebase.firestore
            val taskListId = db.collection("taskLists").document().id
            val now = nowMillis()
            val background = createBackground
            scope.launch {
                try {
                    val taskListOrderRef = db.collection("taskListOrder").document(uid)
                    val taskListOrderSnapshot = try {
                        cacheFirstDocument(taskListOrderRef)
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        SyncFailureState.report()
                        throw e
                    }
                    val batch = db.batch().apply {
                        setNewTaskList(db, uid, taskListId, trimmed, background, now)
                        appendToTaskListOrder(taskListOrderRef, taskListOrderSnapshot.data, taskListId, now)
                    }
                    commitReportingFailure(batch)
                    logAppEvent("task_list_create")
                    awaitingTaskListId = taskListId to SyncFailureState.failureRevision
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    recordNonFatalException("task_list_create", e)
                }
            }
            showCreateDialog = false
        }
    }

    LaunchedEffect(uiState.taskLists, awaitingTaskListId, SyncFailureState.failureRevision) {
        val (taskListId, failureRevision) = awaitingTaskListId ?: return@LaunchedEffect
        if (uiState.taskLists.any { it.id == taskListId }) {
            awaitingTaskListId = null
            openTaskList(taskListId)
        } else if (SyncFailureState.failureRevision != failureRevision) {
            awaitingTaskListId = null
        }
    }

    fun joinTaskList() {
        if (!isOnline || joiningList) return
        scope.launch {
            val code = normalizedShareCodeInput(joinListInput)
            if (code == null) {
                joinListError = t.t("pages.sharecode.notFound")
                return@launch
            }
            joiningList = true
            joinListError = null
            try {
                val taskListId = fetchTaskListIdByShareCode(code)
                if (taskListId == null) {
                    joinListError = t.t("pages.sharecode.notFound")
                    return@launch
                }
                if (uiState.taskLists.any { it.id == taskListId }) {
                    showJoinDialog = false
                    openTaskList(taskListId)
                    return@launch
                }
                addSharedTaskListToOrder(taskListId, code)
                logAppEvent("share_code_join")
                showJoinDialog = false
                openTaskList(taskListId)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                joinListError = localizeJoinListError(t, e)
            } finally {
                joiningList = false
            }
        }
    }

    if (showCreateDialog) {
        val canCreate = createName.trim().isNotEmpty()
        AppSheet(
            onDismissRequest = { showCreateDialog = false },
            paneTitle = t.t("app.createTaskList")
        ) {
            AppSheetHeader(title = t.t("app.createTaskList"), onClose = { showCreateDialog = false })
            Column(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                AppDialogField(t.t("app.taskListName")) {
                    AppTextField(
                        value = createName,
                        onValueChange = { createName = it },
                        placeholder = t.t("app.taskListNamePlaceholder"),
                        label = t.t("app.taskListName"),
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                        keyboardActions = KeyboardActions(onDone = { createTaskList() })
                    )
                }
                AppColorPicker(selected = createBackground) { createBackground = it }
            }
            AppButton(
                t.t("app.create"),
                onClick = { createTaskList() },
                enabled = canCreate,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }

    if (showJoinDialog) {
        val canJoin = joinListInput.trim().isNotEmpty() && !joiningList && isOnline
        AppSheet(
            onDismissRequest = { showJoinDialog = false },
            paneTitle = t.t("app.joinListTitle"),
            dismissEnabled = !joiningList
        ) {
            AppSheetHeader(
                title = t.t("app.joinListTitle"),
                closeEnabled = !joiningList,
                onClose = { showJoinDialog = false }
            )
            Column(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Text(
                    t.t("app.joinListDescription"),
                    style = AppBodySmallTextStyle,
                    color = mutedTextColor()
                )
                joinListError?.let { error ->
                    AppAlert(error, isError = true)
                }
                AppDialogField(t.t("taskList.shareCode")) {
                    AppTextField(
                        value = joinListInput,
                        onValueChange = { joinListInput = it; joinListError = null },
                        placeholder = t.t("app.shareCodePlaceholder"),
                        label = t.t("taskList.shareCode"),
                        keyboardOptions = KeyboardOptions(
                            capitalization = KeyboardCapitalization.Characters,
                            imeAction = ImeAction.Done
                        ),
                        keyboardActions = KeyboardActions(onDone = { joinTaskList() })
                    )
                }
                if (!isOnline) ConnectionRequiredNote()
            }
            AppButton(
                if (joiningList) t.t("app.joining") else t.t("app.join"),
                onClick = { joinTaskList() },
                enabled = canJoin,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }

}

@Composable
private fun TabletRootScreen(
    navigation: AppNavigationState,
    userId: String?,
    settingsState: SettingsState,
    initialSelectedTaskListId: String?,
    onSelectedTaskListHandled: () -> Unit,
    remindersRequested: Boolean,
    onRemindersRequestHandled: () -> Unit
) {
    val selectedTaskListState = navigation.selectedTaskListState
    val selectedPane = navigation.pane
    val sharedTaskListsState = rememberOrderedTaskListsState(userId, ::parseTaskListDetail)
    val sharedSummariesState = remember(sharedTaskListsState) {
        OrderedTaskListsUiState(
            taskLists = sharedTaskListsState.taskLists.map { it.toSummary() },
            isLoading = sharedTaskListsState.isLoading,
            hasError = sharedTaskListsState.hasError
        )
    }

    LaunchedEffect(settingsState.isStartupPending) {
        if (navigation.startupApplied || settingsState.isStartupPending) return@LaunchedEffect
        navigation.startupApplied = true
        if (settingsState.startupView == "calendar") {
            navigation.open(TabletPane.Calendar)
        }
    }

    LaunchedEffect(initialSelectedTaskListId) {
        val taskListId = initialSelectedTaskListId ?: return@LaunchedEffect
        navigation.openTaskList(taskListId)
        navigation.startupApplied = true
        onSelectedTaskListHandled()
    }

    LaunchedEffect(remindersRequested) {
        if (!remindersRequested) return@LaunchedEffect
        navigation.open(TabletPane.Reminders)
        navigation.startupApplied = true
        onRemindersRequestHandled()
    }

    BackHandler(enabled = navigation.canGoBack) { navigation.back() }
    var isSidebarHidden by rememberSaveable { mutableStateOf(false) }

    Row(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        if (!isSidebarHidden) Box(
            modifier = Modifier
                .fillMaxHeight()
                .width(360.dp)
        ) {
            TaskListsScreen(
                navController = null,
                userId = userId,
                selectedTaskListId = selectedTaskListState.value.takeIf { selectedPane == TabletPane.TaskList },
                calendarActive = selectedPane == TabletPane.Calendar,
                remindersActive = selectedPane == TabletPane.Reminders,
                settingsActive = selectedPane == TabletPane.Settings,
                onTaskListSelected = { taskListId -> navigation.openTaskList(taskListId) },
                onOpenSettings = { navigation.open(TabletPane.Settings) },
                onOpenCalendar = { navigation.open(TabletPane.Calendar) },
                onOpenReminders = { navigation.open(TabletPane.Reminders) },
                hapticsEnabled = settingsState.hapticsEnabled,
                externalTaskListsState = sharedSummariesState,
                onHideSidebar = { isSidebarHidden = true }
            )
        }

        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight()
        ) {
            if (selectedPane == TabletPane.Settings) {
                SettingsView(
                    showTopBar = false,
                    externalSettingsState = settingsState
                )
            } else if (selectedPane == TabletPane.Reminders) {
                RemindersScreen(
                    navController = null,
                    userId = userId,
                    settingsState = settingsState,
                    externalTaskListsState = sharedTaskListsState
                )
            } else if (selectedPane == TabletPane.Calendar) {
                CalendarScreen(
                    userId = userId,
                    selectedTaskListIdState = selectedTaskListState,
                    onOpenTaskList = { navigation.openTaskListFromCalendar() },
                    showTopBar = false,
                    externalTaskListsState = sharedTaskListsState,
                    externalSettingsState = settingsState
                )
            } else {
                TaskListDetailPagerScreen(
                    navController = null,
                    userId = userId,
                    selectedTaskListIdState = selectedTaskListState,
                    showTopBar = false,
                    onEmpty = { selectedTaskListState.value = null },
                    externalTaskListsState = sharedTaskListsState,
                    externalSettingsState = settingsState
                )
            }
            if (isSidebarHidden) {
                val taskLists = sharedTaskListsState.taskLists
                val background = if (selectedPane == TabletPane.TaskList) {
                    (taskLists.firstOrNull { it.id == selectedTaskListState.value } ?: taskLists.firstOrNull())?.background
                } else {
                    null
                }
                TaskListColorScope(background) {
                    AppIconButton(
                        icon = Icons.Filled.Menu,
                        contentDescription = LocalTranslations.current.t("app.sidebarShow"),
                        onClick = { isSidebarHidden = false },
                        iconSize = SidebarMetrics.iconSize,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        size = SidebarMetrics.rowHeight,
                        modifier = Modifier
                            .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Start))
                            .padding(SidebarMetrics.padding)
                            .clip(RoundedCornerShape(SidebarMetrics.cornerRadius))
                    )
                }
            }
        }
    }
}
