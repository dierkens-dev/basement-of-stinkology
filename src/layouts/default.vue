<script setup lang="ts">
import { computed, ref } from "vue";
import { useActiveEvent } from "~/composables/useActiveEvent";
import { useInstalledMode } from "~/composables/useInstalledMode";
import type { MovieRefreshResult } from "~/features/movies";
import { buildMovieRefreshToast } from "~/features/movies";
import { isAdmin, isEditor } from "~/services/prisma.client";

const { data, getSession } = useAuth();
const route = useRoute();
const { installed } = useInstalledMode();
const { $toast } = useNuxtApp();
const isResendingVerification = ref(false);
const isRefreshingMovies = ref(false);

const user = computed(() => data.value?.user);

async function resendVerificationEmail() {
  try {
    isResendingVerification.value = true;
    const result = await $fetch<{ sent: boolean }>(
      "/api/users/me/resend-verification",
      {
        method: "POST",
      },
    );

    if (!result?.sent) {
      await getSession();
      await $toast.show({
        title: "Email already verified",
        message: "Your account is ready to use.",
      });
      return;
    }

    await $toast.show({
      title: "Verification email sent",
      message: "Please check your email for a verification link.",
    });
  } catch {
    await $toast.show({
      title: "Couldn't send verification email",
      message: "Try again in a moment.",
    });
  } finally {
    isResendingVerification.value = false;
  }
}
const { data: activeEvent } = await useActiveEvent();

async function refreshMovies() {
  if (isRefreshingMovies.value) {
    return;
  }

  isRefreshingMovies.value = true;
  try {
    const result = await $fetch<MovieRefreshResult>(
      "/api/admin/movies/refresh",
      {
        method: "POST",
        body: {},
      },
    );

    await $toast.show(buildMovieRefreshToast(result));
  } catch {
    await $toast.show({
      title: "Couldn't refresh movie data",
      message: "Try again in a moment.",
    });
  } finally {
    isRefreshingMovies.value = false;
  }
}
</script>

<template>
  <div v-if="user" class="drawer h-full">
    <!-- eslint-disable-next-line ui-primitives/no-raw-controls -- DaisyUI drawer checkbox must be a raw input -->
    <input id="main-nav-drawer" type="checkbox" class="drawer-toggle" />
    <div class="drawer-content flex flex-col min-h-full">
      <div
        v-if="user"
        class="navbar shadow bg-base-100 fixed z-10"
        data-ux-fixed-header
      >
        <div class="navbar-start">
          <div class="flex-none xl:hidden">
            <!-- eslint-disable ui-primitives/no-control-classes -- DaisyUI drawer trigger label must target the drawer checkbox -->
            <label
              for="main-nav-drawer"
              aria-label="open sidebar"
              class="btn btn-square btn-ghost"
              data-cy="main-nav-drawer"
            >
              <v-icon name="px-menu" />
              <span class="sr-only">Main Menu</span>
            </label>
            <!-- eslint-enable ui-primitives/no-control-classes -->
          </div>

          <UiButtonLink
            to="/"
            data-cy="signed-in-brand"
            variant="ghost"
            class="normal-case text-xl hidden xl:flex"
            >Basement of Stinkology</UiButtonLink
          >
        </div>

        <div class="navbar-end gap-2">
          <div class="hidden xl:flex">
            <ul class="menu menu-horizontal px-1 items-center gap-2">
              <li v-if="isEditor(user)">
                <details class="dropdown">
                  <!-- eslint-disable-next-line ui-primitives/no-control-classes -- Watch Lists dropdown disclosure uses summary -->
                  <summary class="m-1 btn-ghost cursor-pointer">
                    Watch Lists
                  </summary>
                  <ul
                    class="dropdown-content menu bg-base-100 rounded-box z-[1] w-64 p-2 shadow !mt-0"
                  >
                    <li>
                      <NuxtLink
                        to="/users/me/watch-list"
                        class="flex items-center"
                      >
                        {{ activeEvent?.data?.name }}
                      </NuxtLink>
                    </li>
                    <li>
                      <NuxtLink
                        to="/users/me/default-watch-list"
                        class="flex items-center"
                      >
                        Default
                      </NuxtLink>
                    </li>
                  </ul>
                </details>
              </li>

              <li>
                <NuxtLink to="/movies/what-to-watch">What to Watch</NuxtLink>
              </li>
              <li>
                <NuxtLink to="/events">Events</NuxtLink>
              </li>
              <li>
                <NuxtLink to="/faq" data-cy="nav-faq-desktop">FAQ</NuxtLink>
              </li>
              <li v-if="!installed">
                <NuxtLink to="/install" data-cy="nav-install-desktop"
                  >Add to Home Screen</NuxtLink
                >
              </li>

              <div class="dropdown dropdown-end">
                <!-- eslint-disable ui-primitives/no-control-classes -- Avatar dropdown trigger label uses label focus behavior -->
                <label
                  tabindex="0"
                  class="btn btn-outline btn-circle btn-primary focus-within:border-2"
                  data-cy="avatar-menu-trigger"
                >
                  <div v-if="user.avatar" class="avatar">
                    <div class="rounded-full w-10 overflow-hidden">
                      <img
                        class="rounded-full"
                        :src="user.avatar"
                        :alt="`Avatar for ${user.email}`"
                      />
                    </div>
                  </div>
                  <div
                    v-else
                    class="bg-neutral text-neutral-content rounded-full w-10 h-10 flex justify-center items-center"
                  >
                    <span class="text-xl uppercase">{{ user.email[0] }}</span>
                  </div>
                </label>
                <!-- eslint-enable ui-primitives/no-control-classes -->
                <ul
                  class="menu dropdown-content mt-3 z-[1] p-2 shadow bg-base-100 rounded-box"
                  data-cy="avatar-menu"
                >
                  <li class="menu-title">
                    <span class="font-bold">{{ user.email }}</span>
                    <span class="divider my-1"></span>
                  </li>
                  <li><NuxtLink to="/users/me/profile">Profile</NuxtLink></li>
                  <li v-if="isAdmin(user)">
                    <NuxtLink to="/admin/users">Users</NuxtLink>
                    <UiButton
                      type="button"
                      data-cy="refresh-movie-json"
                      :disabled="isRefreshingMovies"
                      variant="plain"
                      @click="refreshMovies"
                    >
                      <span>Refresh Movie Json</span>
                    </UiButton>
                  </li>
                  <li>
                    <a
                      :href="`/api/auth/signout?callbackUrl=${encodeURIComponent(
                        route.fullPath,
                      )}`"
                      data-cy="sign-out"
                      >Sign Out</a
                    >
                  </li>
                </ul>
              </div>
            </ul>
          </div>
        </div>
      </div>

      <div
        :class="user && !user.emailVerified ? 'pt-20' : 'pt-16 xl:pt-20'"
        data-ux-main-content
      >
        <div
          v-if="user && !user.emailVerified"
          class="alert alert-warning w-full flex justify-center"
        >
          <span class="flex w-full flex-wrap items-center justify-start gap-3">
            <v-icon name="px-alert" scale="1.5" />
            <span class="min-w-0 text-start">
              Verify your email to use the site. Check your email for a
              verification link.
            </span>
            <UiButton
              type="button"
              :disabled="isResendingVerification"
              data-cy="resend-verification"
              size="sm"
              @click="resendVerificationEmail"
            >
              {{
                isResendingVerification
                  ? "Sending..."
                  : "Resend verification email"
              }}
            </UiButton>
          </span>
        </div>
        <slot />
      </div>
      <footer
        class="mt-auto border-t border-base-300 py-4 text-center text-sm"
        data-cy="signed-in-footer"
      >
        <NuxtLink
          class="link link-hover"
          to="/faq"
          data-cy="signed-in-footer-faq"
        >
          FAQ
        </NuxtLink>
        <span aria-hidden="true"> · </span>
        <NuxtLink
          class="link link-hover"
          to="/changelog"
          data-cy="signed-in-footer-changelog"
        >
          Release notes
        </NuxtLink>
        <span aria-hidden="true"> · </span>
        <NuxtLink
          class="link link-hover"
          to="/privacy"
          data-cy="signed-in-footer-privacy"
        >
          Privacy
        </NuxtLink>
      </footer>
    </div>

    <div class="drawer-side xl:hidden top-16 h-[calc(100dvh-4rem)]">
      <label
        for="main-nav-drawer"
        aria-label="close sidebar"
        class="drawer-overlay"
      ></label>

      <ul class="@container menu p-4 w-80 max-w-full min-h-full bg-base-200">
        <li>
          <UiButtonLink
            to="/"
            variant="ghost"
            class="normal-case text-xl @max-[17rem]:px-2 @max-[17rem]:text-xs"
            >Basement of Stinkology</UiButtonLink
          >
        </li>

        <li class="menu-title">
          <span class="divider my-1"></span>
        </li>

        <li>
          <NuxtLink to="/events">Events</NuxtLink>
        </li>

        <li><NuxtLink to="/movies/what-to-watch">What to Watch</NuxtLink></li>
        <li>
          <NuxtLink to="/faq" data-cy="nav-faq-mobile">FAQ</NuxtLink>
        </li>
        <li v-if="!installed">
          <NuxtLink to="/install" data-cy="nav-install-mobile"
            >Add to Home Screen</NuxtLink
          >
        </li>

        <li v-if="isEditor(user)" class="menu-title">
          <span class="divider my-1"></span>
        </li>

        <li v-if="isEditor(user)" class="menu-title">
          <span>Watch Lists</span>
        </li>

        <li v-if="isEditor(user)">
          <NuxtLink to="/users/me/watch-list">
            {{ activeEvent?.data?.name || "Current Event" }}
          </NuxtLink>
        </li>
        <li v-if="isEditor(user)">
          <NuxtLink to="/users/me/default-watch-list"> Default </NuxtLink>
        </li>

        <li v-if="user" class="menu-title">
          <span class="divider my-1"></span>
        </li>

        <li v-if="user" class="menu-title">
          <span class="font-bold">{{ user.email }}</span>
        </li>

        <li v-if="user" class="menu-title">
          <span class="divider my-1"></span>
        </li>

        <li v-if="user"><NuxtLink to="/users/me/profile">Profile</NuxtLink></li>
        <li v-if="isAdmin(user)">
          <NuxtLink to="/admin/users">Users</NuxtLink>
          <UiButton
            type="button"
            data-cy="refresh-movie-json-mobile"
            :disabled="isRefreshingMovies"
            variant="plain"
            @click="refreshMovies"
          >
            <span>Refresh Movie Json</span>
          </UiButton>
        </li>
        <li v-if="user">
          <a
            :href="`/api/auth/signout?callbackUrl=${encodeURIComponent(
              route.fullPath,
            )}`"
            data-cy="sign-out-mobile"
            >Sign Out</a
          >
        </li>
      </ul>
    </div>
  </div>
  <div v-else class="flex min-h-full flex-col bg-base-100">
    <PublicHeader />
    <div class="flex-1" data-ux-main-content>
      <slot />
    </div>
    <PublicFooter />
  </div>
</template>
