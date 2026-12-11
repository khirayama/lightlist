const CACHE_NAME = "lightlist-static-__BUILD_ID__";
const NAVIGATION_TIMEOUT_MS = 3000;

const OFFLINE_MESSAGES = {
  ja: "オフラインのため Lightlist を表示できません。",
  en: "Lightlist is unavailable offline.",
  es: "Lightlist no está disponible sin conexión.",
  de: "Lightlist ist offline nicht verfügbar.",
  fr: "Lightlist est indisponible hors ligne.",
  ko: "오프라인에서는 Lightlist를 사용할 수 없습니다.",
  "zh-CN": "离线时无法使用 Lightlist。",
  hi: "ऑफ़लाइन होने पर Lightlist उपलब्ध नहीं है।",
  ar: "Lightlist غير متاح دون اتصال.",
  "pt-BR": "O Lightlist não está disponível offline.",
  id: "Lightlist tidak tersedia saat offline.",
};

const offlineMessage = () => {
  const language = (self.navigator.language || "en").toLowerCase();
  const short = language.slice(0, 2);
  const key = language.startsWith("zh")
    ? "zh-CN"
    : language.startsWith("pt")
      ? "pt-BR"
      : short === "in"
        ? "id"
        : short;
  return OFFLINE_MESSAGES[key] ?? OFFLINE_MESSAGES.en;
};

const isCacheableStaticRequest = (request) => {
  const url = new URL(request.url);
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/assets/") ||
      url.pathname.startsWith("/fonts/") ||
      url.pathname.startsWith("/icons/") ||
      url.pathname.startsWith("/brand/") ||
      url.pathname === "/manifest.webmanifest" ||
      url.pathname === "/licenses/licenses.json" ||
      url.pathname === "/theme.js" ||
      url.pathname === "/font-loader.js")
  );
};

const cacheResponse = (request, response) => {
  if (!response.ok) return;
  try {
    const responseCopy = response.clone();
    void caches
      .open(CACHE_NAME)
      .then((cache) => cache.put(request, responseCopy))
      .catch(() => {});
  } catch {
    return;
  }
};

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  if (request.mode === "navigate") {
    const url = new URL(request.url);
    const cacheKey = `${url.origin}${url.pathname}`;
    const network = fetch(request).then((response) => {
      cacheResponse(cacheKey, response);
      return response;
    });
    const offlineResponse = () =>
      new Response(offlineMessage(), {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    event.respondWith(
      new Promise((resolve) => {
        let settled = false;
        const settle = (response) => {
          if (settled) return;
          settled = true;
          resolve(response);
        };
        const timer = setTimeout(() => {
          caches
            .match(cacheKey)
            .catch(() => undefined)
            .then((cached) => {
              if (cached) settle(cached);
            });
        }, NAVIGATION_TIMEOUT_MS);
        network
          .then((response) => {
            clearTimeout(timer);
            settle(response);
          })
          .catch(() => {
            clearTimeout(timer);
            caches
              .match(cacheKey)
              .catch(() => undefined)
              .then((cached) => settle(cached ?? offlineResponse()));
          });
      }),
    );
    event.waitUntil(network.catch(() => {}));
    return;
  }

  if (!isCacheableStaticRequest(request)) return;
  event.respondWith(
    caches
      .match(request)
      .catch(() => undefined)
      .then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          cacheResponse(request, response);
          return response;
        });
      }),
  );
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() ?? {};
  } catch {
    payload = {};
  }
  const notification = payload.notification ?? {};
  const taskListId =
    typeof payload.data?.taskListId === "string"
      ? payload.data.taskListId
      : undefined;
  const reminderId =
    typeof payload.data?.reminderId === "string"
      ? payload.data.reminderId
      : undefined;
  event.waitUntil(
    self.registration.showNotification(notification.title ?? "Lightlist", {
      body: notification.body ?? "",
      tag: notification.tag ?? reminderId ?? taskListId,
      data: { taskListId, reminderId },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  const taskListId =
    typeof event.notification.data?.taskListId === "string"
      ? event.notification.data.taskListId
      : undefined;
  const reminderId =
    typeof event.notification.data?.reminderId === "string"
      ? event.notification.data.reminderId
      : undefined;
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        const appClient = clients.find((client) => {
          const url = new URL(client.url);
          return (
            url.origin === self.location.origin &&
            url.pathname.startsWith("/app/")
          );
        });
        if (!appClient) {
          return self.clients.openWindow(
            taskListId
              ? `/app/?taskListId=${encodeURIComponent(taskListId)}`
              : reminderId
                ? "/app/#/reminders"
                : "/app/",
          );
        }
        if (taskListId) {
          appClient.postMessage({
            type: "lightlist-open-task-list",
            taskListId,
          });
        } else if (reminderId) {
          appClient.postMessage({ type: "lightlist-open-reminders" });
        }
        return appClient.focus();
      }),
  );
});
