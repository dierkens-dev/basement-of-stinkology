<script lang="ts" setup>
import { computed } from "vue";
import type {
  MovieWatchProvidersDto,
  WatchProviderCategory,
} from "~/features/movies";

const props = defineProps<{
  providers?: MovieWatchProvidersDto | null;
}>();

const normalized = computed<MovieWatchProvidersDto>(
  () =>
    props.providers ?? {
      status: "unknown",
      region: "US",
      link: null,
      groups: [],
    },
);

const categoryLabels: Record<WatchProviderCategory, string> = {
  stream: "Stream",
  rent: "Rent",
  buy: "Buy",
  free: "Free",
};
</script>

<template>
  <div data-cy="watch-providers" class="mt-3 min-w-0">
    <div
      v-if="normalized.status === 'available'"
      data-cy="watch-providers-available"
      class="flex flex-col gap-2 min-w-0"
    >
      <div
        v-for="group in normalized.groups"
        :key="group.category"
        data-cy="watch-providers-group"
        :data-category="group.category"
        class="flex flex-wrap items-center gap-2 min-w-0"
      >
        <span class="text-sm font-semibold shrink-0">
          {{ categoryLabels[group.category] }}
        </span>
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <div
            v-for="provider in group.providers"
            :key="provider.id"
            data-cy="watch-provider"
            class="flex items-center gap-1 min-w-0"
          >
            <img
              v-if="provider.logo"
              :src="provider.logo"
              :alt="`${provider.name} logo`"
              class="w-6 h-6 rounded object-contain shrink-0"
            />
            <span class="text-sm break-words">{{ provider.name }}</span>
          </div>
        </div>
      </div>
      <div v-if="normalized.link">
        <a
          data-cy="watch-providers-link"
          :href="normalized.link"
          target="_blank"
          rel="noopener noreferrer"
          class="link link-primary text-sm"
        >
          Watch options
        </a>
      </div>
    </div>
    <p
      v-else-if="normalized.status === 'unavailable'"
      data-cy="watch-providers-unavailable"
      class="text-sm text-base-content/70"
    >
      No streaming options found in {{ normalized.region }}.
    </p>
    <p
      v-else
      data-cy="watch-providers-unknown"
      class="text-sm text-base-content/70"
    >
      Where to watch data isn't available yet.
    </p>
  </div>
</template>
