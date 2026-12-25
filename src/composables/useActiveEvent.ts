import { computed, watch } from "vue";
import type { ActiveEventResponseData } from "../features/events/active-event-response";

const ACTIVE_EVENT_KEY = "active-event";

export function useActiveEvent() {
  const { data: authData } = useAuth();
  const user = computed(() => authData.value?.user);
  const nuxtApp = useNuxtApp();
  const requestFetch = useRequestFetch();
  const error = useState<string | null>("active-event-error", () => null);
  const requestedSessionKey = useState<string | null>(
    "active-event-requested-session",
    () => null,
  );

  function sessionKey() {
    const id = user.value?.id ?? null;
    return id ? `${id}:${Boolean(user.value?.emailVerified)}` : null;
  }

  const asyncData = useAsyncData<{ data: ActiveEventResponseData | null }>(
    ACTIVE_EVENT_KEY,
    async () => {
      const key = sessionKey();
      requestedSessionKey.value = key;
      if (!key) {
        error.value = null;
        return { data: null };
      }
      error.value = null;
      try {
        const result = await requestFetch<{
          data: ActiveEventResponseData | null;
        }>("/api/events/active", { retry: false });
        error.value = null;
        return result;
      } catch (requestError) {
        error.value =
          requestError instanceof Error
            ? requestError.message
            : String(requestError);
        return { data: null };
      }
    },
    {
      dedupe: "defer",
      getCachedData(key, app) {
        if (import.meta.server || app.isHydrating) {
          return app.payload.data[key];
        }
        return undefined;
      },
    },
  );

  watch(
    () => sessionKey(),
    async (newKey) => {
      const targetKey = newKey;
      const promises = (
        nuxtApp as unknown as {
          _asyncDataPromises?: Record<string, Promise<unknown>>;
        }
      )._asyncDataPromises;
      const inFlight = promises?.[ACTIVE_EVENT_KEY];
      if (inFlight) {
        await inFlight.catch(() => {});
      }
      if (sessionKey() !== targetKey) return;
      if (requestedSessionKey.value === targetKey) return;
      await asyncData.refresh();
    },
  );

  const shared = {
    data: asyncData.data,
    error,
    pending: asyncData.pending,
    refresh: asyncData.refresh,
  };
  return Object.assign(
    asyncData.then(() => shared),
    shared,
  );
}
