<script lang="ts" setup>
import { escapeDialog } from "~/utils/escapeDialog";
import { trackEvent } from "~/utils/analytics";

const { params } = useRoute();

const slug = params.slug;

const search = ref("");
const trimmedSearch = computed(() => search.value.trim());
const hasQuery = computed(() => trimmedSearch.value.length > 0);
const selectedMovie = ref<Movie | null>(null);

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

interface Movie {
  adult?: boolean;
  backdrop_path?: string;
  genre_ids?: Array<number>;
  id?: number;
  original_language?: string;
  original_title?: string;
  overview?: string;
  popularity?: number;
  poster_path?: string;
  release_date?: string;
  title?: string;
  video?: boolean;
  vote_average?: number;
  vote_count?: number;
}

function handleMovieClick(movie: Movie) {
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
        moviedbId: selectedMovie.value.id,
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
      <TextField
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
        class="menu px-1 bg-base-200 max-h-52 rounded-box overflow-y-auto flex-nowrap gap-1"
      >
        <li v-for="movie in data.results" :key="movie.id">
          <button
            class="flex justify-between w-full items-center p-2"
            @click="() => handleMovieClick(movie)"
          >
            <div class="w-[44px] h-[60px] shadow-sm overflow-hidden">
              <NuxtImg
                v-if="movie.poster_path"
                :src="`https://image.tmdb.org/t/p/original${movie.poster_path}`"
                class="object-cover w-full"
              />
            </div>

            <span class="basis-full min-w-0 flex flex-col">
              <span
                class="overflow-hidden whitespace-nowrap overflow-ellipsis"
                >{{ movie.title }}</span
              >
              <span
                class="overflow-hidden whitespace-nowrap overflow-ellipsis text-xs"
                >{{ movie.overview }}</span
              >
            </span>

            <span class="w-[38px] font-mono text-sm">
              <span v-if="movie.release_date">{{
                new Date(movie.release_date).toLocaleDateString(undefined, {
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
        <div class="w-[44px] h-[60px] shadow-sm overflow-hidden">
          <NuxtImg
            v-if="selectedMovie.poster_path"
            :src="`https://image.tmdb.org/t/p/original${selectedMovie.poster_path}`"
            class="object-cover w-full"
          />
        </div>

        <span class="basis-full min-w-0 flex flex-col">
          <span class="overflow-hidden whitespace-nowrap overflow-ellipsis">{{
            selectedMovie.title
          }}</span>
          <span
            class="overflow-hidden whitespace-nowrap overflow-ellipsis text-xs"
            >{{ selectedMovie.overview }}</span
          >
        </span>

        <span class="w-[38px] font-mono text-sm">
          <span v-if="selectedMovie.release_date">{{
            new Date(selectedMovie.release_date).toLocaleDateString(undefined, {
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
        <SubmitButton
          :is-loading="isSubmitting"
          :disabled="isSubmitting"
          @click="handleLogMovieClick"
        >
          Log Movie
        </SubmitButton>
      </div>
    </div>

    <div class="modal-backdrop bg-black bg-opacity-30">
      <NuxtLink :to="`/events/${slug}`">Close Modal</NuxtLink>
    </div>
  </dialog>
</template>
