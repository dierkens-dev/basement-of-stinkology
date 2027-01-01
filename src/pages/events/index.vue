<script setup lang="ts">
import { isEditor } from "~/services/prisma.client";

useHead({
  title: () => `Events - Basement of Stinkology`,
});

const { data: events, error, pending, refresh } = useFetch(`/api/events`);
const { data: authData } = useAuth();
const user = computed(() => authData.value?.user);
</script>

<template>
  <div>
    <NuxtPage />

    <div
      v-if="isEditor(user)"
      class="fixed right-3 bottom-3 z-10 flex gap-3"
      data-ux-fixed-actions
    >
      <UiButtonLink to="/events/add-event" variant="primary" shape="circle">
        <v-icon name="px-plus" />
        <span class="sr-only">Add Event</span>
      </UiButtonLink>
    </div>

    <div
      v-if="pending"
      data-cy="events-loading"
      class="flex justify-center py-12"
    >
      <div class="loading loading-bars loading-lg"></div>
    </div>
    <div
      v-else-if="error"
      data-cy="events-error"
      class="alert alert-error flex justify-between items-center"
    >
      <span>Couldn't load events right now.</span>
      <UiButton
        type="button"
        data-cy="events-error-retry"
        size="sm"
        @click="refresh()"
      >
        Try again
      </UiButton>
    </div>
    <div
      v-else-if="!events?.data?.length"
      data-cy="events-empty"
      class="text-center py-12"
    >
      <h3 class="text-xl font-semibold mb-2">No events yet.</h3>
    </div>
    <template v-else>
      <div data-cy="events-list">
        <div
          v-for="event in events.data"
          :key="event.id"
          class="card card-border shadow"
        >
          <div class="card-body">
            <NuxtLink :to="`/events/${event.slug}`">
              <h2 class="card-title items-baseline">
                <span
                  class="flex items-center self-stretch shrink-0 grow-1 text-primary text-lg"
                  ><v-icon scale="1.5" name="px-link"
                /></span>
                <span>
                  {{ event.name }}
                  <span v-if="event.year" class="text-sm">{{
                    event.year
                  }}</span>
                </span>
                <span v-if="event.isLocked"
                  ><v-icon scale="1.15" name="px-lock"
                /></span>
              </h2>
            </NuxtLink>
            <div class="stats" :data-cy="`event-stats-${event.slug}`">
              <div class="stat">
                <div class="stat-value text-primary">
                  {{ event._count.movieViewing }}
                </div>
                <div class="stat-title">Movies Watched</div>
              </div>

              <div class="stat">
                <div class="stat-value text-primary">
                  {{ Math.round(event._sum.runtime / 60) }}
                </div>
                <div class="stat-title">Hours Watched</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
    <div class="mt-4" data-cy="events-playlist">
      <h2 class="text-2xl font-bold mb-2">Playlist</h2>
      <iframe
        title="Stinkfest Playlist"
        allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write"
        class="w-full h-[450px] card card-border shadow"
        sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation"
        src="https://embed.music.apple.com/us/playlist/stinkfest-25/pl.u-kv9lKEVC7e33Dr"
      ></iframe>
    </div>
  </div>
</template>
