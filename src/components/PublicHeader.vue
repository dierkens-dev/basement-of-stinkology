<script setup lang="ts">
import { useInstalledMode } from "~/composables/useInstalledMode";

const route = useRoute();
const { installed } = useInstalledMode();
const menu = ref<HTMLDetailsElement | null>(null);

function closeMenu() {
  menu.value?.removeAttribute("open");
}

watch(() => route.fullPath, closeMenu);
</script>

<template>
  <header
    class="@container border-b border-base-300 bg-base-100"
    data-cy="public-header"
  >
    <div class="navbar container mx-auto px-4 @max-[20rem]:px-1">
      <div class="navbar-start gap-1">
        <details
          ref="menu"
          class="dropdown group lg:hidden"
          data-cy="public-mobile-menu"
        >
          <!-- eslint-disable ui-primitives/no-control-classes -- Mobile menu disclosure uses summary -->
          <summary
            class="btn btn-square btn-ghost"
            aria-label="Open menu"
            data-cy="public-nav-menu"
          >
            <v-icon name="px-menu" />
            <span class="sr-only">Open menu</span>
          </summary>
          <!-- eslint-enable ui-primitives/no-control-classes -->
          <ul
            class="dropdown-content menu z-[1] mt-3 hidden w-56 rounded-box bg-base-100 p-2 shadow group-open:block"
          >
            <li v-if="!installed">
              <NuxtLink
                to="/install"
                data-cy="nav-install-mobile"
                @click="closeMenu"
                >Add to Home Screen</NuxtLink
              >
            </li>
            <li>
              <NuxtLink
                to="/faq"
                data-cy="public-nav-faq-mobile"
                @click="closeMenu"
                >FAQ</NuxtLink
              >
            </li>
            <li>
              <NuxtLink
                to="/privacy"
                data-cy="public-nav-privacy-mobile"
                @click="closeMenu"
                >Privacy</NuxtLink
              >
            </li>
            <li>
              <NuxtLink
                to="/sign-in"
                data-cy="public-nav-sign-in-mobile"
                @click="closeMenu"
                >Sign in</NuxtLink
              >
            </li>
          </ul>
        </details>

        <UiButtonLink
          to="/"
          data-cy="public-brand"
          variant="ghost"
          class="normal-case px-2 text-base @max-[19rem]:px-1 @max-[19rem]:text-xs @sm:px-4 @sm:text-xl"
          @click="closeMenu"
          >Basement of Stinkology</UiButtonLink
        >
      </div>

      <div class="navbar-end hidden lg:flex">
        <ul class="menu menu-horizontal items-center gap-2 px-1">
          <li v-if="!installed">
            <NuxtLink to="/install" data-cy="nav-install-desktop"
              >Add to Home Screen</NuxtLink
            >
          </li>
          <li>
            <NuxtLink to="/faq" data-cy="public-nav-faq-desktop">FAQ</NuxtLink>
          </li>
          <li>
            <NuxtLink to="/privacy" data-cy="public-nav-privacy-desktop"
              >Privacy</NuxtLink
            >
          </li>
          <li>
            <UiButtonLink
              to="/sign-in"
              data-cy="public-sign-in"
              variant="primary"
              size="sm"
              >Sign in</UiButtonLink
            >
          </li>
        </ul>
      </div>
    </div>
  </header>
</template>
