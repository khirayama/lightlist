import { isRecord, isSafeId } from "./model";

export type AppView =
  "taskLists" | "detail" | "settings" | "licenses" | "calendar" | "reminders";

export type RouteView = Exclude<AppView, "detail">;

const ROUTE_PATHS: Record<RouteView, string> = {
  taskLists: "/task-lists",
  settings: "/settings",
  licenses: "/settings/licenses",
  calendar: "/calendar",
  reminders: "/reminders",
};

const ROUTE_VIEWS: RouteView[] = [
  "taskLists",
  "settings",
  "licenses",
  "calendar",
  "reminders",
];

export type KnownAppHashRoute =
  { view: RouteView } | { view: "detail"; taskListId: string };

type AppHashRoute = KnownAppHashRoute | { view: "unknown" };

export const parseAppHashRoute = (hash: string): AppHashRoute => {
  const path = hash.startsWith("#") ? hash.slice(1) : hash;
  const view = ROUTE_VIEWS.find((candidate) => ROUTE_PATHS[candidate] === path);
  if (view) return { view };
  const detailPrefix = `${ROUTE_PATHS.taskLists}/`;
  if (!path.startsWith(detailPrefix)) return { view: "unknown" };
  try {
    const taskListId = decodeURIComponent(path.slice(detailPrefix.length));
    return isSafeId(taskListId)
      ? { view: "detail", taskListId }
      : { view: "unknown" };
  } catch {
    return { view: "unknown" };
  }
};

export const toAppUrl = (route: KnownAppHashRoute): string => {
  const baseUrl = `${window.location.pathname}${window.location.search}`;
  return route.view === "detail"
    ? `${baseUrl}#${ROUTE_PATHS.taskLists}/${encodeURIComponent(route.taskListId)}`
    : `${baseUrl}#${ROUTE_PATHS[route.view]}`;
};

export const buildAppHistoryState = (
  route: KnownAppHashRoute,
  currentState: unknown,
  taskAction: {
    taskListId: string;
    taskId: string;
  } | null = null,
  historyDepth = isRecord(currentState) &&
  typeof currentState.lightlistAppHistoryDepth === "number"
    ? currentState.lightlistAppHistoryDepth
    : 0,
): Record<string, unknown> => ({
  ...(isRecord(currentState) ? currentState : {}),
  lightlistMobileStackInitialized: true,
  lightlistSheetDepth: 0,
  lightlistAppView: route.view,
  lightlistAppHistoryDepth: historyDepth,
  lightlistTaskListId: route.view === "detail" ? route.taskListId : null,
  lightlistTaskActionTaskListId: taskAction?.taskListId ?? null,
  lightlistTaskActionTaskId: taskAction?.taskId ?? null,
});

export const readTaskActionHistoryState = (
  state: unknown,
): {
  taskListId: string;
  taskId: string;
} | null => {
  if (!isRecord(state)) return null;
  const taskListId = state.lightlistTaskActionTaskListId;
  const taskId = state.lightlistTaskActionTaskId;
  return typeof taskListId === "string" &&
    typeof taskId === "string" &&
    taskListId.length > 0 &&
    taskId.length > 0
    ? { taskListId, taskId }
    : null;
};

export const isInitializedAppHistoryState = (state: unknown): boolean =>
  isRecord(state) && state.lightlistMobileStackInitialized === true;

export const getAppHistoryDepth = (state: unknown): number => {
  if (!isRecord(state) || !isInitializedAppHistoryState(state)) return 0;
  const depth = state.lightlistAppHistoryDepth;
  return typeof depth === "number" && Number.isInteger(depth) && depth >= 0
    ? depth
    : 0;
};

const getCurrentHistoryState = (): Record<string, unknown> | null =>
  isRecord(window.history.state) ? window.history.state : null;

const replaceHistoryForRoute = (route: KnownAppHashRoute): void => {
  window.history.replaceState(
    buildAppHistoryState(route, null, null, 0),
    "",
    toAppUrl(route),
  );
};

const pushHistoryForRoute = (route: KnownAppHashRoute): void => {
  window.history.pushState(
    buildAppHistoryState(
      route,
      getCurrentHistoryState(),
      null,
      getAppHistoryDepth(window.history.state) + 1,
    ),
    "",
    toAppUrl(route),
  );
};

const getHistoryStackForRoute = (route: AppHashRoute): KnownAppHashRoute[] => {
  switch (route.view) {
    case "settings":
      return [{ view: "taskLists" }, { view: "settings" }];
    case "licenses":
      return [
        { view: "taskLists" },
        { view: "settings" },
        { view: "licenses" },
      ];
    case "calendar":
      return [{ view: "taskLists" }, { view: "calendar" }];
    case "reminders":
      return [{ view: "taskLists" }, { view: "reminders" }];
    case "detail":
      return [{ view: "taskLists" }, route];
    case "taskLists":
    case "unknown":
    default:
      return [{ view: "taskLists" }];
  }
};

const applyHistoryStack = (stack: readonly KnownAppHashRoute[]): void => {
  const [firstRoute, ...restRoutes] = stack;
  replaceHistoryForRoute(firstRoute);
  restRoutes.forEach((route) => {
    pushHistoryForRoute(route);
  });
};

export const initializeAppHistory = (
  route: AppHashRoute,
): {
  currentView: AppView;
  selectedTaskListId: string | null;
  activeTaskAction: { taskListId: string; taskId: string } | null;
  pendingInitialTaskListRoute: boolean;
} => {
  const stack = getHistoryStackForRoute(route);
  applyHistoryStack(stack);
  const currentRoute = stack[stack.length - 1];
  const pendingInitialTaskListRoute = route.view === "unknown";
  return {
    currentView: pendingInitialTaskListRoute ? "detail" : currentRoute.view,
    selectedTaskListId:
      currentRoute.view === "detail" ? currentRoute.taskListId : null,
    activeTaskAction:
      currentRoute.view === "detail"
        ? readTaskActionHistoryState(window.history.state)
        : null,
    pendingInitialTaskListRoute,
  };
};
