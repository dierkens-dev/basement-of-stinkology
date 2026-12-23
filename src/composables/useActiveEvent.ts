import { computed, watch } from "vue";
import type { ActiveEventResponseData } from "../features/events/active-event-response";

const ACTIVE_EVENT_KEY = "active-event";

export function useActiveEvent() {
  const { data: authData } = useAuth();
  const user = computed(() => authData.value?.user);
  const nuxtApp = useNuxtApp();
  const requestFetch = useRequestFetch();
  const error = useState<string | null>("active-event-error", () => null);
  const requestedUserId = useState<string | null>(
    "active-event-requested-user",
    () => null,
  );

  const asyncData = useAsyncData<{ data: ActiveEventResponseData | null }>(
    ACTIVE_EVENT_KEY,
    async () => {
      const requestedId = user.value?.id ?? null;
      requestedUserId.value = requestedId;
      if (!requestedId) {
        error.value = null;
        return { data: null };
      }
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
    () => user.value?.id,
    async (newId) => {
      const targetId = newId ?? null;
      const promises = (
        nuxtApp as unknown as {
          _asyncDataPromises?: Record<string, Promise<unknown>>;
        }
      )._asyncDataPromises;
      const inFlight = promises?.[ACTIVE_EVENT_KEY];
      if (inFlight) {
        await inFlight.catch(() => {});
      }
      if ((user.value?.id ?? null) !== targetId) return;
      if (requestedUserId.value === targetId) return;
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
