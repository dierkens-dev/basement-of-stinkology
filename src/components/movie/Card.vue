<script lang="ts" setup>
import type { MovieSummary } from "~/features/movies";

defineProps({
  movie: {
    type: Object as PropType<Partial<MovieSummary>>,
    required: true,
  },
  isNew: {
    type: Boolean,
    default: false,
  },
});
</script>

<template>
  <div
    class="shadow-xl relative basis-full sm:basis-1/2 md:basis-1/3 lg:basis-1/4"
    data-ux-card
  >
    <span
      v-if="isNew"
      class="badge badge-primary badge-lg absolute top-2 right-2 z-[1] pointer-events-none"
      data-cy="movie-new-badge"
      >new</span
    >
    <NuxtImg
      v-if="movie.poster"
      :src="movie.poster"
      width="250px"
      height="375px"
      class="object-contain shadow-xl w-full"
    />
    <slot />
  </div>
</template>
