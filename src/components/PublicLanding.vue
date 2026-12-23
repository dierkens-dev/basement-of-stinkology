<script setup lang="ts">
import { useInstalledMode } from "~/composables/useInstalledMode";

const { installed } = useInstalledMode();
</script>

<template>
  <div
    class="container mx-auto max-w-4xl px-4 py-10 sm:py-16"
    data-cy="public-landing"
  >
    <section>
      <h1
        class="text-4xl font-bold tracking-tight sm:text-5xl"
        data-cy="public-landing-heading"
      >
        A private movie club for our friends.
      </h1>
      <p
        class="mt-4 text-lg text-base-content/80"
        data-cy="public-landing-intro"
      >
        Basement of Stinkology is where we add movies to the group watchlist,
        see what everyone wants to watch next, and keep a log of what we've
        watched together.
      </p>
      <div class="mt-6 flex flex-wrap gap-3">
        <NuxtLink
          to="/sign-in"
          class="btn btn-primary"
          data-cy="public-landing-sign-in"
        >
          Sign in
        </NuxtLink>
        <NuxtLink
          v-if="!installed"
          to="/install"
          class="btn btn-outline"
          data-cy="public-landing-install"
        >
          Add to Home Screen
        </NuxtLink>
      </div>
    </section>

    <section class="mt-12" aria-labelledby="public-landing-steps">
      <h2 id="public-landing-steps" class="sr-only">How it works</h2>
      <div class="grid gap-4 md:grid-cols-3">
        <article
          class="card card-bordered bg-base-100 shadow-sm"
          data-cy="public-landing-step"
        >
          <div class="card-body">
            <h3 class="card-title">Add picks</h3>
            <p class="text-base-content/70">
              Put movies you want to see on the group watchlist.
            </p>
          </div>
        </article>
        <article
          class="card card-bordered bg-base-100 shadow-sm"
          data-cy="public-landing-step"
        >
          <div class="card-body">
            <h3 class="card-title">See what's next</h3>
            <p class="text-base-content/70">
              Check what everyone is interested in before movie night.
            </p>
          </div>
        </article>
        <article
          class="card card-bordered bg-base-100 shadow-sm"
          data-cy="public-landing-step"
        >
          <div class="card-body">
            <h3 class="card-title">Keep the log</h3>
            <p class="text-base-content/70">
              Record what we watched at each event so we remember over the
              years.
            </p>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>
