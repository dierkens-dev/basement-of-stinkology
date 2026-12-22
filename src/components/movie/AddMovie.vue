<script lang="ts" setup>
import { escapeDialog } from "~/utils/escapeDialog";
import { trackEvent } from "~/utils/analytics";

useHead({
  title: () => "Add Movie - Basement of Stinkology",
});

const search = ref("");
const trimmedSearch = computed(() => search.value.trim());
const hasQuery = computed(() => trimmedSearch.value.length > 0);
const selectedMovie = ref<Movie | null>(null);

const { data, error, pending, refresh } = await useFetch(`/api/movies/search`, {
  query: {
    search: trimmedSearch,
  },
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
}

const isSubmitting = ref(false);

const input = ref();
useFocus(input, { initialValue: true });
const { path } = useRoute();

const parentPath = path.substring(0, path.lastIndexOf("/"));

async function handleAddMovieClick() {
  if (!selectedMovie.value) {
    return;
  }

  isSubmitting.value = true;

  try {
    const movie = await $fetch("/api/users/me/watch-list", {
      method: "POST",
      body: {
        moviedbId: selectedMovie.value.id,
      },
    });

    trackEvent("watchlist-add", { surface: "add-movie" });

    await navigateTo(
      {
        path: parentPath,
        hash: `#${movie.result.movie.id}`,
      },
      {
        // Workaround for now to reload the page and scroll to added movie.
        external: true,
      },
    );
  } finally {
    isSubmitting.value = false;
  }
}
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
        data-cy="add-movie-idle"
      >
        Search by title to add a movie.
      </p>

      <div
        v-else-if="pending"
        data-cy="add-movie-loading"
        class="flex justify-center py-4"
      >
        <div class="loading loading-bars loading-lg"></div>
      </div>

      <div
        v-else-if="error"
        data-cy="add-movie-error"
        class="alert alert-error flex justify-between items-center"
      >
        <span>Couldn't search movies right now.</span>
        <button
          type="button"
          class="btn btn-sm"
          data-cy="add-movie-retry"
          @click="refresh()"
        >
          Try again
        </button>
      </div>

      <p
        v-else-if="!data?.results?.length"
        class="text-sm text-base-content/70 py-4"
        data-cy="add-movie-no-results"
      >
        No movies found for that title. Try another title.
      </p>

      <ul
        v-else
        data-cy="add-movie-results"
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

      <div class="modal-action">
        <SubmitButton
          :is-loading="isSubmitting"
          :disabled="isSubmitting"
          @click="handleAddMovieClick"
        >
          Add Movie
        </SubmitButton>
      </div>
    </div>

    <div class="modal-backdrop bg-black bg-opacity-30">
      <NuxtLink :to="parentPath">Close Modal</NuxtLink>
    </div>
  </dialog>
</template>
