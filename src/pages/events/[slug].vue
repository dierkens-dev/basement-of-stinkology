<script lang="ts" setup>
import { isAdmin, isEditor } from "~/services/prisma.client";

const route = useRoute();
const { params } = route;
const isNewId = ref<string | null>(null);

onMounted(() => {
  isNewId.value = route.hash.replace("#", "");
});

watch(
  () => route.hash,
  (hash) => {
    isNewId.value = hash.replace("#", "");
  },
);

const slug = params.slug;

useHead({
  title: () => `${slug} - Events - Basement of Stinkology`,
});

type EventDetail = {
  id: string;
  name: string;
  slug: string;
  year: number;
  isLocked: boolean;
  activeEvent: { id: number; eventId: string } | null;
  backdropUrl: string | null;
  createdAt: string;
};

const {
  data: event,
  error: eventError,
  pending: eventPending,
  refresh: refreshEvent,
} = useFetch<{ data: EventDetail | null }>(`/api/events/${slug}`, {
  key: `events/${slug}`,
});
const {
  data: movies,
  error: moviesError,
  pending: moviesPending,
  refresh: refreshMovies,
} = useFetch(`/api/events/${slug}/movies`, {
  key: `${slug}/movies`,
});
const {
  data: watchListMovies,
  error: watchListError,
  pending: watchListPending,
  refresh: refreshWatchList,
} = useFetch(`/api/events/${slug}/watch-list`, {
  key: `${slug}/watch-list`,
});

const eventNotFound = computed(() => {
  if (eventPending.value) return false;
  if (eventError.value) return eventError.value.statusCode === 404;
  return event.value?.data == null;
});

async function retryEvent() {
  await Promise.all([refreshEvent(), refreshMovies(), refreshWatchList()]);
}

const { data: authData } = useAuth();
const user = computed(() => authData.value?.user);
</script>

<template>
  <div>
    <NuxtPage />

    <div
      v-if="eventPending"
      data-cy="event-loading"
      class="flex justify-center py-12"
    >
      <div class="loading loading-bars loading-lg"></div>
    </div>

    <div
      v-else-if="eventNotFound"
      data-cy="event-not-found"
      class="container mx-auto p-3"
    >
      <div class="card card-border shadow">
        <div class="card-body">
          <h1 class="card-title">Event not found</h1>
          <UiButtonLink
            to="/events"
            data-cy="event-not-found-back"
            variant="primary"
            class="mt-2"
          >
            Back to events
          </UiButtonLink>
        </div>
      </div>
    </div>

    <div
      v-else-if="eventError"
      data-cy="event-error"
      class="alert alert-error flex justify-between items-center"
    >
      <span>Couldn't load this event.</span>
      <UiButton
        type="button"
        data-cy="event-error-retry"
        size="sm"
        @click="retryEvent()"
      >
        Try again
      </UiButton>
    </div>

    <template v-else>
      <div
        v-if="isEditor(user) && event?.data && !event.data.isLocked"
        class="fixed right-3 bottom-3 z-10 flex gap-3"
        data-ux-fixed-actions
      >
        <UiButtonLink
          v-if="isAdmin(user) && !event?.data?.activeEvent"
          :to="`/events/${slug}/set-event-active`"
          variant="success"
          shape="circle"
        >
          <v-icon name="px-forward" />
          <span class="sr-only">Set Event Active</span>
        </UiButtonLink>

        <UiButtonLink
          v-if="isAdmin(user)"
          :to="`/events/${slug}/lock-event`"
          variant="accent"
          shape="circle"
        >
          <v-icon name="px-lock" />
          <span class="sr-only">Lock Event</span>
        </UiButtonLink>

        <UiButtonLink
          :to="`/events/${slug}/upload-backdrop`"
          variant="secondary"
          shape="circle"
        >
          <v-icon name="px-image" />
          <span class="sr-only">Upload Backdrop Image</span>
        </UiButtonLink>

        <UiButtonLink
          :to="`/events/${slug}/log-movie`"
          variant="primary"
          shape="circle"
        >
          <v-icon name="px-plus" />
          <span class="sr-only">Log Movie</span>
        </UiButtonLink>
      </div>

      <div
        v-else-if="isAdmin(user) && event?.data?.isLocked"
        class="fixed right-3 bottom-3 z-10 flex gap-3"
        data-ux-fixed-actions
      >
        <UiButtonLink
          :to="`/events/${slug}/unlock-event`"
          variant="accent"
          shape="circle"
        >
          <v-icon name="px-lock" />
          <span class="sr-only">Unlock Event</span>
        </UiButtonLink>
      </div>

      <div
        v-if="event?.data"
        class="hero min-h-[calc(100vh-62px)]"
        :style="
          event.data.backdropUrl
            ? `background-image: url(${event.data.backdropUrl});`
            : undefined
        "
      >
        <div class="hero-overlay bg-black/60"></div>
        <div class="hero-content text-center text-neutral-content">
          <div>
            <h1 class="mb-5 text-5xl font-bold">{{ event.data.name }}</h1>
            <h2 v-if="event.data.year">
              {{ event.data.year }}
            </h2>
          </div>
        </div>
      </div>

      <div class="container p-3 mx-auto my-3 w-screen sm:w-auto">
        <!-- Movies Watched Section -->
        <div class="mb-12">
          <div class="text-center mb-6">
            <h2 class="text-2xl font-bold mb-2">Movies Watched</h2>
            <p class="text-base-content/70">
              Movies that were actually viewed during this event
            </p>
          </div>

          <div
            v-if="moviesPending"
            data-cy="event-movies-loading"
            class="flex justify-center py-12"
          >
            <div class="loading loading-bars loading-lg"></div>
          </div>

          <div
            v-else-if="moviesError"
            data-cy="event-movies-error"
            class="alert alert-error flex justify-between items-center"
          >
            <span>Couldn't load watched movies.</span>
            <UiButton
              type="button"
              data-cy="event-movies-error-retry"
              size="sm"
              @click="refreshMovies()"
            >
              Try again
            </UiButton>
          </div>

          <div
            v-else-if="movies?.data && movies.data.movieViewing.length > 0"
            class="flex flex-wrap gap-3 justify-center"
          >
            <MovieCard
              v-for="{ movie, viewingTime, id } in movies.data.movieViewing"
              :id="movie.id"
              :key="movie.id"
              tabindex="0"
              :movie="movie"
              :is-new="isNewId === movie.id"
              class="group"
            >
              <div
                class="absolute bg-base-100/90 text-base bottom-0 w-full p-2 shadow-inner font-mono flex justify-between items-center"
              >
                <span class="py-2">
                  <v-icon scale="1.5" name="px-eye" />
                  {{
                    new Date(viewingTime).toLocaleString(undefined, {
                      weekday: "short",
                      hour: "numeric",
                      minute: "numeric",
                    })
                  }}
                </span>

                <span
                  v-if="isEditor(user) && !event?.data?.isLocked"
                  class="gap-2 hidden group-hover:flex group-focus-within:flex"
                  data-ux-hover-only
                >
                  <UiButtonLink
                    :to="{
                      path: `/events/${slug}/edit-movie`,
                      query: {
                        id,
                      },
                    }"
                    variant="primary"
                    size="sm"
                    shape="circle"
                  >
                    <span class="sr-only">Edit {{ movie.title }}.</span>
                    <v-icon name="px-edit" />
                  </UiButtonLink>

                  <UiButtonLink
                    :to="{
                      path: `/events/${slug}/remove-movie`,
                      query: {
                        id,
                      },
                    }"
                    variant="error"
                    size="sm"
                    shape="circle"
                  >
                    <span class="sr-only">Remove {{ movie.title }}.</span>
                    <v-icon name="px-trash" />
                  </UiButtonLink>
                </span>
              </div>
            </MovieCard>
          </div>

          <div v-else-if="movies?.data" class="text-center py-12">
            <div class="text-6xl mb-4">🎬</div>
            <h3 class="text-xl font-semibold mb-2">No movies watched yet</h3>
            <p class="text-base-content/70">
              Movies watched during this event will appear here
            </p>
          </div>
        </div>

        <!-- Watch List Section -->
        <div v-if="isEditor(user)">
          <div class="divider"></div>
          <div class="text-center mb-6">
            <h2 class="text-2xl font-bold mb-2">Your Watch List</h2>
            <p class="text-base-content/70">
              Movies you wanted to watch for this event
            </p>
          </div>

          <div
            v-if="watchListPending"
            data-cy="event-watch-list-loading"
            class="flex justify-center py-12"
          >
            <div class="loading loading-bars loading-lg"></div>
          </div>

          <div
            v-else-if="watchListError"
            data-cy="event-watch-list-error"
            class="alert alert-error flex justify-between items-center"
          >
            <span>Couldn't load the watch list.</span>
            <UiButton
              type="button"
              data-cy="event-watch-list-error-retry"
              size="sm"
              @click="refreshWatchList()"
            >
              Try again
            </UiButton>
          </div>

          <div
            v-else-if="watchListMovies && watchListMovies.length > 0"
            class="flex flex-wrap gap-3 justify-center"
          >
            <MovieCard
              v-for="{ movie } in watchListMovies"
              :id="movie.id"
              :key="movie.id"
              :movie="movie"
              tabindex="0"
              class="group"
            />
          </div>

          <div v-else-if="watchListMovies" class="text-center py-12">
            <div class="text-6xl mb-4">📝</div>
            <h3 class="text-xl font-semibold mb-2">
              No movies in your watch list
            </h3>
            <p class="text-base-content/70">
              Movies you planned to watch for this event will appear here
            </p>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
