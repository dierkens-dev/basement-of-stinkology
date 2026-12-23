<script setup lang="ts">
import { useInstalledMode } from "~/composables/useInstalledMode";

const route = useRoute();
const { installed } = useInstalledMode();
const menu = ref<HTMLDetailsElement | null>(null);
const menuOpen = ref(false);

function closeMenu() {
  menu.value?.removeAttribute("open");
  menuOpen.value = false;
}

function toggleMenu() {
  if (!menu.value) return;
  menu.value.open = !menu.value.open;
  menuOpen.value = menu.value.open;
}

watch(() => route.fullPath, closeMenu);
</script>

<template>
  <header class="border-b border-base-300 bg-base-100" data-cy="public-header">
    <div class="navbar container mx-auto px-4">
      <div class="navbar-start gap-1">
        <details
          ref="menu"
          class="dropdown lg:hidden"
          data-cy="public-mobile-menu"
          @toggle="menuOpen = menu?.open ?? false"
        >
          <summary
            class="btn btn-square btn-ghost"
            aria-label="Open menu"
            data-cy="public-nav-menu"
            tabindex="0"
            @keydown.enter.prevent="toggleMenu"
            @keydown.space.prevent="toggleMenu"
          >
            <v-icon name="px-menu" />
            <span class="sr-only">Open menu</span>
          </summary>
          <ul
            v-show="menuOpen"
            class="dropdown-content menu z-[1] mt-3 w-56 rounded-box bg-base-100 p-2 shadow"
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

        <NuxtLink
          to="/"
          class="btn btn-ghost normal-case text-xl"
          data-cy="public-brand"
          @click="closeMenu"
          >Basement of Stinkology</NuxtLink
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
            <NuxtLink to="/privacy" data-cy="public-nav-privacy-desktop"
              >Privacy</NuxtLink
            >
          </li>
          <li>
            <NuxtLink
              to="/sign-in"
              class="btn btn-primary btn-sm"
              data-cy="public-sign-in"
              >Sign in</NuxtLink
            >
          </li>
        </ul>
      </div>
    </div>
  </header>
</template>
