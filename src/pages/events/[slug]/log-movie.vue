<script lang="ts" setup>
import type { MovieSearchResult } from "~/features/movies";
import { trackEvent } from "~/utils/analytics";
import { escapeDialog } from "~/utils/escapeDialog";

const { params } = useRoute();

const slug = params.slug;

const search = ref("");
const trimmedSearch = computed(() => search.value.trim());
const hasQuery = computed(() => trimmedSearch.value.length > 0);
const selectedMovie = ref<MovieSearchResult | null>(null);

const { data, error, pending, refresh } = await useFetch(`/api/movies/search`, {
  query: { search: trimmedSearch },
  immediate: false,
  watch: false,
});

watch(trimmedSearch, (value) => {
  if (value.length > 0) {
    refresh();
  }
});

function handleSearchUpdateValue(value: string) {
  search.value = value;
}

function handleMovieClick(movie: MovieSearchResult) {
  selectedMovie.value = movie;
  trackEvent("event-movie-picked");
}

const isSubmitting = ref(false);
const submitError = ref<string | null>(null);

const input = ref();
useFocus(input, { initialValue: true });

async function handleLogMovieClick() {
  if (!selectedMovie.value) {
    return;
  }

  isSubmitting.value = true;
  submitError.value = null;

  try {
    const movie = await $fetch("/api/movies/log", {
      method: "POST",
      body: {
        moviedbId: selectedMovie.value.tmdbId,
        eventSlug: slug,
      },
    });

    trackEvent("movie-logged");

    await navigateTo(
      {
        path: `/events/${slug}`,
        hash: `#${movie.result.movie.id}`,
      },
      {
        // Workaround for now to reload the page and scroll to added movie.
        external: true,
      },
    );
    await refreshNuxtData(`${slug}/movies`);
  } catch {
    submitError.value = "Couldn't log this movie. Try again.";
  } finally {
    isSubmitting.value = false;
  }
}
const { path } = useRoute();
</script>

<template>
  <dialog
    class="modal modal-open modal-top sm:modal-middle"
    open
    @keydown.esc="escapeDialog(path)"
  >
    <div class="modal-box">
      <UiTextField
        :auto-focus="true"
        name="search"
        label="Find Movie"
        :value="search"
        @update:value="handleSearchUpdateValue"
      />

      <p
        v-if="!hasQuery"
        class="text-sm text-base-content/70 py-4"
        data-cy="log-movie-idle"
      >
        Search by title to log a movie.
      </p>

      <div
        v-else-if="pending"
        data-cy="log-movie-loading"
        class="flex justify-center py-4"
      >
        <div class="loading loading-bars loading-lg"></div>
      </div>

      <div
        v-else-if="error"
        data-cy="log-movie-error"
        class="alert alert-error flex justify-between items-center"
      >
        <span>Couldn't search movies right now.</span>
        <button
          type="button"
          class="btn btn-sm"
          data-cy="log-movie-retry"
          @click="refresh()"
        >
          Try again
        </button>
      </div>

      <p
        v-else-if="!data?.results?.length"
        class="text-sm text-base-content/70 py-4"
        data-cy="log-movie-no-results"
      >
        No movies found for that title. Try another title.
      </p>

      <ul
        v-else
        data-cy="log-movie-results"
        class="menu px-1 bg-base-200 max-h-52 rounded-box overflow-y-auto flex-nowrap gap-1 w-full max-w-full min-w-0"
      >
        <li
          v-for="movie in data.results"
          :key="movie.tmdbId"
          class="w-full min-w-0"
        >
          <button
            data-cy="log-movie-result"
            class="flex w-full min-w-0 max-w-full items-center gap-2 p-2"
            @click="() => handleMovieClick(movie)"
          >
            <div
              class="w-[44px] h-[60px] shrink-0 shadow-xs overflow-hidden"
            >
              <NuxtImg
                v-if="movie.poster"
                :src="movie.poster"
                class="object-cover w-full"
              />
            </div>

            <span class="min-w-0 flex-1 flex flex-col">
              <span
                data-cy="log-movie-result-title"
                class="overflow-hidden whitespace-nowrap text-ellipsis"
                >{{ movie.title }}</span
              >
              <span
                data-cy="log-movie-result-overview"
                class="line-clamp-2 break-words text-xs"
                >{{ movie.overview }}</span
              >
            </span>

            <span
              class="w-[38px] shrink-0 whitespace-nowrap text-right font-mono text-sm"
            >
              <span v-if="movie.releaseDate" data-cy="log-movie-result-year">{{
                new Date(movie.releaseDate).toLocaleDateString(undefined, {
                  year: "numeric",
                })
              }}</span>
            </span>
          </button>
        </li>
      </ul>

      <div
        v-if="selectedMovie"
        data-cy="log-movie-selected"
        class="flex justify-between w-full items-center p-2 gap-2 border-dashed border-4 shadow-lg mt-4"
      >
        <div class="w-[44px] h-[60px] shadow-xs overflow-hidden">
          <NuxtImg
            v-if="selectedMovie.poster"
            :src="selectedMovie.poster"
            class="object-cover w-full"
          />
        </div>

        <span class="basis-full min-w-0 flex flex-col">
          <span class="overflow-hidden whitespace-nowrap text-ellipsis">{{
            selectedMovie.title
          }}</span>
          <span
            class="overflow-hidden whitespace-nowrap text-ellipsis text-xs"
            >{{ selectedMovie.overview }}</span
          >
        </span>

        <span class="w-[38px] font-mono text-sm">
          <span v-if="selectedMovie.releaseDate">{{
            new Date(selectedMovie.releaseDate).toLocaleDateString(undefined, {
              year: "numeric",
            })
          }}</span>
        </span>
      </div>

      <div
        v-if="submitError"
        data-cy="log-movie-submit-error"
        class="alert alert-error mt-4"
      >
        <span>{{ submitError }}</span>
      </div>

      <div class="modal-action">
        <UiSubmitButton
          :loading="isSubmitting"
          :disabled="isSubmitting"
          @click="handleLogMovieClick"
        >
          Log Movie
        </UiSubmitButton>
      </div>
    </div>

    <div class="modal-backdrop bg-black/30">
      <NuxtLink :to="`/events/${slug}`">Close Modal</NuxtLink>
    </div>
  </dialog>
</template>
