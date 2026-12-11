package com.lightlist.app

import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.tween
import androidx.navigation.NavBackStackEntry
import java.util.Calendar
import androidx.compose.material.icons.outlined.Settings

sealed class AppRoute(val route: String) {
    data object TaskLists : AppRoute("TaskLists")
    data object Settings : AppRoute("Settings")
    data object Reminders : AppRoute("Reminders")
    data object Calendar : AppRoute("Calendar?initial={initial}") {
        const val argumentName = "initial"

        fun createRoute(initial: Boolean = false): String = "Calendar?initial=$initial"
    }
    data object TaskList : AppRoute("TaskList/{taskListId}") {
        const val argumentName = "taskListId"

        fun createRoute(taskListId: String): String = "TaskList/$taskListId"
    }
}

sealed class PendingDeepLink {
    data class ShareCode(val shareCode: String) : PendingDeepLink()
    data class TaskList(val taskListId: String) : PendingDeepLink()
    data object Reminders : PendingDeepLink()
}

fun isInitialAutoNavigation(entry: NavBackStackEntry): Boolean {
    return (entry.destination.route == AppRoute.TaskList.route &&
        entry.arguments?.getString(AppRoute.TaskList.argumentName) == "__initial__") ||
        (entry.destination.route == AppRoute.Calendar.route &&
            entry.arguments?.getString(AppRoute.Calendar.argumentName) == "true")
}

fun AnimatedContentTransitionScope<NavBackStackEntry>.slideIn(
    direction: AnimatedContentTransitionScope.SlideDirection,
    animate: Boolean
): EnterTransition = if (animate) slideIntoContainer(direction, tween(300)) else EnterTransition.None

fun AnimatedContentTransitionScope<NavBackStackEntry>.slideOut(
    direction: AnimatedContentTransitionScope.SlideDirection,
    animate: Boolean
): ExitTransition = if (animate) slideOutOfContainer(direction, tween(300)) else ExitTransition.None

fun normalizeStartupView(value: String?): String = value?.takeIf { it in settingsStartupViews } ?: "taskList"
