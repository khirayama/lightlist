package com.lightlist.app

import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import kotlin.math.sign
import androidx.navigation.NamedNavArgument
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavType
import androidx.navigation.navArgument
import java.util.Calendar
import androidx.compose.material.icons.outlined.Settings

const val INSTANT_NAVIGATION_ARGUMENT = "instant"

sealed class AppRoute(val route: String) {
    data object TaskLists : AppRoute("TaskLists")
    data object Settings : AppRoute("Settings?$INSTANT_NAVIGATION_ARGUMENT={$INSTANT_NAVIGATION_ARGUMENT}") {
        fun createRoute(instant: Boolean = false): String = "Settings?$INSTANT_NAVIGATION_ARGUMENT=$instant"
    }
    data object Reminders : AppRoute("Reminders?$INSTANT_NAVIGATION_ARGUMENT={$INSTANT_NAVIGATION_ARGUMENT}") {
        fun createRoute(instant: Boolean = false): String = "Reminders?$INSTANT_NAVIGATION_ARGUMENT=$instant"
    }
    data object Calendar : AppRoute("Calendar?$INSTANT_NAVIGATION_ARGUMENT={$INSTANT_NAVIGATION_ARGUMENT}") {
        fun createRoute(instant: Boolean = false): String = "Calendar?$INSTANT_NAVIGATION_ARGUMENT=$instant"
    }
    data object TaskList : AppRoute("TaskList/{taskListId}?$INSTANT_NAVIGATION_ARGUMENT={$INSTANT_NAVIGATION_ARGUMENT}") {
        const val argumentName = "taskListId"

        fun createRoute(taskListId: String, instant: Boolean = false): String =
            "TaskList/$taskListId?$INSTANT_NAVIGATION_ARGUMENT=$instant"
    }
}

sealed class PendingDeepLink {
    data class ShareCode(val shareCode: String) : PendingDeepLink()
    data class TaskList(val taskListId: String) : PendingDeepLink()
    data object Reminders : PendingDeepLink()
}

fun instantNavigationArgument(): NamedNavArgument = navArgument(INSTANT_NAVIGATION_ARGUMENT) {
    type = NavType.BoolType
    defaultValue = false
}

fun isInstantNavigation(entry: NavBackStackEntry): Boolean =
    entry.arguments?.getBoolean(INSTANT_NAVIGATION_ARGUMENT) == true

private const val SHARED_AXIS_DURATION_MS = 300
private const val SHARED_AXIS_FADE_OUT_MS = 90

// Material の shared axis X: 近距離のスライドとフェードを重ねる
fun AnimatedContentTransitionScope<NavBackStackEntry>.sharedAxisEnter(
    direction: AnimatedContentTransitionScope.SlideDirection,
    distancePx: Int,
    animate: Boolean
): EnterTransition = if (animate) {
    slideIntoContainer(
        direction,
        tween(SHARED_AXIS_DURATION_MS, easing = FastOutSlowInEasing),
        initialOffset = { it.sign * distancePx }
    ) + fadeIn(
        tween(
            SHARED_AXIS_DURATION_MS - SHARED_AXIS_FADE_OUT_MS,
            delayMillis = SHARED_AXIS_FADE_OUT_MS,
            easing = LinearOutSlowInEasing
        )
    )
} else {
    EnterTransition.None
}

fun AnimatedContentTransitionScope<NavBackStackEntry>.sharedAxisExit(
    direction: AnimatedContentTransitionScope.SlideDirection,
    distancePx: Int,
    animate: Boolean
): ExitTransition = if (animate) {
    slideOutOfContainer(
        direction,
        tween(SHARED_AXIS_DURATION_MS, easing = FastOutSlowInEasing),
        targetOffset = { it.sign * distancePx }
    ) + fadeOut(tween(SHARED_AXIS_FADE_OUT_MS, easing = FastOutLinearInEasing))
} else {
    ExitTransition.None
}

fun normalizeStartupView(value: String?): String = value?.takeIf { it in settingsStartupViews } ?: "taskList"
