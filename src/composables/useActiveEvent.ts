import { computed } from "vue";
import type { ActiveEventResponseData } from "../features/events/active-event-response";

export function useActiveEvent() {
  const { data: authData } = useAuth();
  const user = computed(() => authData.value?.user);
  const requestFetch = useRequestFetch();
  const error = useState<string | null>("active-event-error", () => null);

  const asyncData = useAsyncData<{ data: ActiveEventResponseData | null }>(
    "active-event",
    async () => {
      if (!user.value) {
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
      watch: [() => user.value?.id],
      dedupe: "defer",
      getCachedData(key, nuxtApp) {
        if (import.meta.server || nuxtApp.isHydrating) {
          return nuxtApp.payload.data[key];
        }
        return undefined;
      },
    },
  );

  return Object.assign(asyncData, { error });
}
