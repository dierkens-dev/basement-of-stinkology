<script lang="ts" setup>
import WatchProviders from "~/components/movie/WatchProviders.vue";
import { isEditor } from "~/services/prisma.client";
import { trackEvent } from "~/utils/analytics";
import type {
  WatchListMoviesResponse,
  WatchListUser,
} from "../../features/watch-lists/watch-list-response";

useHead({
  title: () => "What to Watch - Movies - Basement of Stinkology",
});

const { data, error, pending, refresh } = useFetch<WatchListMoviesResponse>(
  `/api/watch-lists/movies`,
);
const { query } = useRoute();
const { push } = useRouter();
const auth = useAuth();
const currentUser = computed(() => auth.data.value?.user);

function userLabel(user: WatchListUser) {
  return user.nickname || user.name || "Member";
}

const showWatched = ref(
  typeof query.showWatched === "string" && query.showWatched === "true",
);

watch(showWatched, (value) => {
  push({
    query: {
      ...query,
      showWatched: String(value),
    },
  });
});

const results = computed(() => Object.values(data.value?.results ?? {}));
const visibleResults = computed(() =>
  showWatched.value
    ? results.value
    : results.value.filter(({ movie }) => movie._count.movieViewing === 0),
);
const hasResults = computed(() => results.value.length > 0);
const hasVisibleResults = computed(() => visibleResults.value.length > 0);

const isSubmitting = ref<number | null>(null);
const actionError = ref<string | null>(null);
async function handleAddMovieClick(moviedbId: number) {
  isSubmitting.value = moviedbId;
  actionError.value = null;

  try {
    await $fetch("/api/users/me/watch-list", {
      method: "POST",
      body: {
        moviedbId,
      },
    });

    trackEvent("watchlist-add", { surface: "what-to-watch" });

    await refresh();
  } catch {
    actionError.value = "Couldn't add this movie. Try again.";
  } finally {
    isSubmitting.value = null;
  }
}
</script>

<template>
  <div>
    <NuxtPage />

    <NuxtLink
      v-if="isEditor(currentUser)"
      to="/movies/what-to-watch/add-movie"
      class="btn btn-circle btn-primary fixed right-3 bottom-3 z-10"
    >
      <v-icon name="px-plus" />
      <span class="sr-only">Add Movie</span>
    </NuxtLink>
    <div class="container p-3 mx-auto my-3 w-screen sm:w-auto">
      <div class="flex justify-between">
        <h1 class="text-3xl font-bold">What to watch</h1>
        <div class="flex flex-col">
          <label class="label cursor-pointer gap-2">
            <span>Show Watched</span>
            <input
              v-model="showWatched"
              type="checkbox"
              class="toggle"
              data-cy="what-to-watch-show-watched"
            />
          </label>
        </div>
      </div>
      <div class="divider"></div>
      <p
        v-if="currentUser && !isEditor(currentUser)"
        data-cy="what-to-watch-readonly-note"
        class="text-sm text-base-content/70 mb-3"
      >
        Your account can view the list but can't add or vote. Ask an admin if
        you need edit access.
      </p>
      <div
        v-if="actionError"
        data-cy="what-to-watch-action-error"
        class="alert alert-error mb-4"
      >
        <span>{{ actionError }}</span>
      </div>
      <div
        v-if="pending"
        data-cy="what-to-watch-loading"
        class="flex justify-center py-12"
      >
        <div class="loading loading-bars loading-lg"></div>
      </div>
      <div
        v-else-if="error"
        data-cy="what-to-watch-error"
        class="alert alert-error flex justify-between items-center"
      >
        <span>Couldn't load What to Watch right now.</span>
        <button
          type="button"
          class="btn btn-sm"
          data-cy="what-to-watch-retry"
          @click="refresh()"
        >
          Try again
        </button>
      </div>
      <div
        v-else-if="data?.hasActiveEvent === false"
        data-cy="what-to-watch-no-active-event"
        class="container mx-auto p-3"
      >
        <div class="card card-border shadow">
          <div class="card-body">
            <h2 class="card-title">No active event yet.</h2>
            <p class="text-base-content/70">
              An admin can set an active event from an event page.
            </p>
            <NuxtLink
              to="/events"
              class="btn btn-primary mt-2"
              data-cy="what-to-watch-no-active-event-link"
            >
              Events
            </NuxtLink>
          </div>
        </div>
      </div>
      <div
        v-else-if="!hasResults"
        data-cy="what-to-watch-empty"
        class="text-center py-12"
      >
        <h3 class="text-xl font-semibold mb-2">
          No movies on the watch list yet.
        </h3>
      </div>
      <div
        v-else-if="!hasVisibleResults"
        data-cy="what-to-watch-all-watched"
        class="text-center py-12"
      >
        <p class="text-base-content/70">
          All picks have been watched. Turn on Show Watched to see them.
        </p>
      </div>
      <div v-else class="flex flex-wrap gap-3 justify-center">
        <div
          v-for="{ movie, users } in visibleResults"
          :key="movie.id"
          data-cy="what-to-watch-card"
          class="card card-side bg-base-100 shadow-xl flex-col grow xl:max-w-[50%] sm:flex-row basis-full xl:basis-5/12"
          :class="{
            'grayscale relative indicator opacity-50':
              movie._count.movieViewing > 0,
          }"
        >
          <span
            v-if="movie._count.movieViewing > 0"
            class="badge badge-primary indicator-item indicator-center indicator-middle px-8 h-12 text-xl gap-2"
            ><v-icon name="px-eye" scale="2.0" />Watched</span
          >
          <figure class="w-full sm:w-40 shrink-0">
            <NuxtImg
              v-if="movie.poster"
              class="object-cover hidden sm:block"
              :src="movie.poster"
              alt="Movie"
            />
            <NuxtImg
              v-if="movie.backdrop"
              class="object-cover sm:hidden"
              :src="movie.backdrop"
              alt="Movie"
            />
          </figure>
          <div class="card-body">
            <h2 class="text-xl font-bold">
              <span>
                {{ movie.title }}
              </span>
              <span v-if="typeof movie.releaseDate === 'string'">
                ({{
                  new Date(movie.releaseDate).toLocaleString(undefined, {
                    year: "numeric",
                  })
                }})
              </span>
            </h2>
            <p class="text-sm flex flex-wrap gap-2 items-center">
              <span v-if="typeof movie.releaseDate === 'string'">
                {{
                  new Date(movie.releaseDate).toLocaleString(undefined, {
                    month: "2-digit",
                    day: "2-digit",
                    year: "numeric",
                  })
                }}
              </span>

              <span
                v-for="genre in movie.genres"
                :key="genre as string"
                class="badge badge-outline badge-sm rounded-full"
                >{{ genre }}</span
              >

              <span>
                <span
                  v-if="
                    typeof movie.runtime === 'number' && movie.runtime >= 60
                  "
                >
                  {{ Math.floor(movie.runtime / 60) }}h
                </span>
                <span v-if="typeof movie.runtime === 'number'">
                  {{ movie.runtime % 60 }}m
                </span>
              </span>
            </p>

            <p class="italic">{{ movie.tagline }}</p>

            <div class="flex items-center gap-3 flex-wrap">
              <div
                v-if="typeof movie.voteAverage === 'number'"
                :class="{
                  'radial-progress text-xs': true,
                  'text-success': movie.voteAverage > 6,
                  'text-warning':
                    movie.voteAverage > 3 && movie.voteAverage <= 6,
                  'text-error': movie.voteAverage <= 3,
                }"
                :style="`--value: ${movie.voteAverage * 10}; --size: 3rem`"
              >
                {{ Math.floor(movie.voteAverage * 10) }}%
              </div>

              <div class="flex -space-x-1">
                <div
                  v-for="user in users"
                  :key="user.id"
                  :title="userLabel(user)"
                  class="relative tooltip"
                  :data-tip="userLabel(user)"
                >
                  <div v-if="user.avatar">
                    <div
                      class="w-10 h-10 bg-base-100 rounded-full ring-3 ring-primary ring-offset-base-100 ring-offset-2 overflow-hidden"
                    >
                      <img
                        class="object-cover w-full h-full"
                        :src="user.avatar"
                      />
                    </div>
                  </div>
                  <div v-else class="avatar avatar-placeholder">
                    <div
                      class="bg-neutral text-neutral-content rounded-full w-10 h-10 ring-3 ring-primary ring-offset-base-100 ring-offset-2"
                    >
                      <span class="text-xl uppercase">{{
                        userLabel(user).charAt(0)
                      }}</span>
                    </div>
                  </div>
                </div>

                <UiSubmitButton
                  v-if="
                    isEditor(currentUser) &&
                    users.findIndex((user) => user.id === currentUser?.id) ===
                      -1
                  "
                  :loading="isSubmitting === movie.themoviedbId"
                  :disabled="isSubmitting === movie.themoviedbId"
                  data-cy="what-to-watch-add"
                  class="btn btn-circle btn-primary relative text-neutral-content rounded-full w-10 h-10 min-h-fit ring-3 ring-primary ring-offset-base-100 ring-offset-2"
                  @click="handleAddMovieClick(movie.themoviedbId)"
                >
                  <v-icon name="px-user-plus" scale="1" />
                </UiSubmitButton>
              </div>
            </div>
            <WatchProviders :providers="movie.watchProviders" />
          </div>
        </div>
      </div>
      <div
        v-if="visibleResults.length > 0"
        data-cy="watch-providers-attribution"
        class="mt-6 space-y-1 text-center text-xs text-base-content/70"
      >
        <p>
          <a
            href="https://www.justwatch.com/"
            target="_blank"
            rel="noopener noreferrer"
            class="link link-hover"
            >Streaming availability data provided by JustWatch</a
          >
        </p>
        <p>
          <a
            href="https://www.themoviedb.org/"
            target="_blank"
            rel="noopener noreferrer"
            class="link link-hover"
            >This product uses the TMDB API but is not endorsed or certified by TMDB.</a
          >
        </p>
      </div>
    </div>
  </div>
</template>
