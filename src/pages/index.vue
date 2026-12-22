<script lang="ts" setup>
import { isEditor } from "~/services/prisma.client";

useHead({
  title: () => "Basement of Stinkology",
});

type HomePreviewItem = {
  movieId: string;
  users: Array<unknown>;
  movie: {
    id: string;
    title: string;
    poster?: string | null;
    releaseDate?: string | null;
    _count: { movieViewing: number };
  };
};

const activeRequest = useFetch("/api/events/active", {
  key: "home-active-event",
});
const {
  data: activeEventResponse,
  error: activeEventError,
  pending: activeEventPending,
  refresh: refreshActiveEvent,
} = activeRequest;
const activeEvent = computed(() => activeEventResponse.value?.data ?? null);

const requestFetch = useRequestFetch();
const {
  data: watchListResponse,
  error: previewError,
  pending: previewPending,
  refresh: refreshPreview,
} = useLazyAsyncData("home-watch-list-preview", async () => {
  await activeRequest;
  if (!activeEvent.value) {
    return { results: {} };
  }
  return await requestFetch("/api/watch-lists/movies");
});

async function retryActiveEvent() {
  await refreshActiveEvent();
  if (activeEvent.value) {
    await refreshPreview();
  }
}

const previewMovies = computed<HomePreviewItem[]>(() => {
  const results = watchListResponse.value?.results as
    | Record<string, HomePreviewItem>
    | undefined;
  if (!results) {
    return [];
  }
  return Object.values(results)
    .filter((item) => item.movie._count.movieViewing === 0)
    .slice(0, 3);
});

const { data: authData } = useAuth();
const user = computed(() => authData.value?.user);
const canEdit = computed(() => isEditor(user.value));

function movieYear(releaseDate?: string | null) {
  if (!releaseDate) return null;
  const date = new Date(releaseDate);
  return Number.isNaN(date.getTime()) ? null : date.getUTCFullYear();
}
</script>

<template>
  <div
    v-if="activeEventPending"
    data-cy="home-loading"
    class="flex justify-center py-12"
  >
    <div class="loading loading-bars loading-lg"></div>
  </div>

  <div
    v-else-if="activeEventError"
    data-cy="home-error"
    class="alert alert-error flex justify-between items-center"
  >
    <span>Couldn't load the active event.</span>
    <button
      type="button"
      class="btn btn-sm"
      data-cy="home-error-retry"
      @click="retryActiveEvent()"
    >
      Try again
    </button>
  </div>

  <div
    v-else-if="!activeEvent"
    data-cy="home-no-active-event"
    class="container mx-auto p-3"
  >
    <div class="card card-bordered shadow">
      <div class="card-body">
        <h1 class="card-title">No active event yet</h1>
        <p class="text-base-content/70">
          An admin can set an active event from an event page.
        </p>
        <NuxtLink
          to="/events"
          class="btn btn-primary mt-2"
          data-cy="home-no-active-events-link"
        >
          Events
        </NuxtLink>
      </div>
    </div>
  </div>

  <div v-else class="container mx-auto p-3 flex flex-col gap-4">
    <div class="card card-bordered shadow" data-cy="home-hub">
      <div class="card-body">
        <h1 class="card-title text-3xl" data-cy="home-event-name">
          <NuxtLink :to="`/events/${activeEvent.slug}`" class="link link-hover">
            {{ activeEvent.name }}
          </NuxtLink>
          <span v-if="activeEvent.year" class="text-base font-normal">
            {{ activeEvent.year }}
          </span>
          <span v-if="activeEvent.isLocked" data-cy="home-event-locked">
            <v-icon name="px-lock" />
          </span>
        </h1>

        <div class="stats">
          <div class="stat">
            <div class="stat-value text-primary" data-cy="home-watched-count">
              {{ activeEvent._count.movieViewing }}
            </div>
            <div class="stat-title">Movies Watched</div>
          </div>
          <div class="stat">
            <div class="stat-value text-primary" data-cy="home-hours-watched">
              {{ Math.round(activeEvent._sum.runtime / 60) }}
            </div>
            <div class="stat-title">Hours Watched</div>
          </div>
        </div>

        <div class="card-actions flex flex-wrap gap-2">
          <NuxtLink
            to="/movies/what-to-watch"
            class="btn btn-primary"
            data-cy="home-what-to-watch"
          >
            What to Watch
          </NuxtLink>
          <NuxtLink
            v-if="canEdit"
            to="/users/me/watch-list/add-movie"
            class="btn"
            data-cy="home-add-movie"
          >
            Add a movie
          </NuxtLink>
          <NuxtLink
            v-if="canEdit"
            to="/users/me/watch-list"
            class="btn"
            data-cy="home-your-watch-list"
          >
            Your watch list
          </NuxtLink>
          <NuxtLink to="/events" class="btn btn-ghost" data-cy="home-events">
            Events
          </NuxtLink>
          <NuxtLink
            :to="`/events/${activeEvent.slug}`"
            class="btn btn-ghost"
            data-cy="home-event-detail"
          >
            Event details
          </NuxtLink>
        </div>

        <p
          v-if="!canEdit"
          class="text-sm text-base-content/70"
          data-cy="home-readonly-note"
        >
          Your account can view the list but can't add or vote. Ask an admin if
          you need edit access.
        </p>
      </div>
    </div>

    <section class="card card-bordered shadow" data-cy="home-preview">
      <div class="card-body">
        <div class="flex items-center justify-between gap-2">
          <h2 class="card-title">What to Watch</h2>
          <NuxtLink
            to="/movies/what-to-watch"
            class="btn btn-sm btn-primary"
            data-cy="home-preview-link"
          >
            Open What to Watch
          </NuxtLink>
        </div>

        <div
          v-if="previewPending"
          data-cy="home-preview-loading"
          class="flex justify-center py-6"
        >
          <div class="loading loading-bars loading-lg"></div>
        </div>

        <div
          v-else-if="previewError"
          data-cy="home-preview-error"
          class="alert alert-error flex justify-between items-center"
        >
          <span>Couldn't load What to Watch right now.</span>
          <button
            type="button"
            class="btn btn-sm"
            data-cy="home-preview-error-retry"
            @click="refreshPreview()"
          >
            Try again
          </button>
        </div>

        <div
          v-else-if="previewMovies.length === 0"
          data-cy="home-preview-empty"
          class="text-base-content/70"
        >
          No unwatched movies on the shared list yet.
        </div>

        <div
          v-else
          data-cy="home-preview-list"
          class="grid gap-3 sm:grid-cols-3"
        >
          <article
            v-for="item in previewMovies"
            :key="item.movieId"
            data-cy="home-preview-movie"
            class="card card-side bg-base-200 shadow-sm"
          >
            <figure class="w-16 shrink-0">
              <NuxtImg
                v-if="item.movie.poster"
                class="object-cover w-full h-full"
                :src="item.movie.poster"
                :alt="item.movie.title"
              />
            </figure>
            <div class="card-body p-3">
              <h3 class="font-bold leading-tight">{{ item.movie.title }}</h3>
              <p class="text-sm text-base-content/70">
                <span v-if="movieYear(item.movie.releaseDate)">
                  {{ movieYear(item.movie.releaseDate) }}
                </span>
                <span data-cy="home-preview-contributors">
                  {{ item.users.length }} interested
                </span>
              </p>
            </div>
          </article>
        </div>
      </div>
    </section>
  </div>
</template>
