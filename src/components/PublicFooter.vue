<template>
  <footer
    class="border-t border-base-300 py-4 text-center text-sm"
    data-cy="public-footer"
  >
    <NuxtLink class="link link-hover" to="/" data-cy="public-footer-home">
      Home
    </NuxtLink>
    <span aria-hidden="true"> · </span>
    <NuxtLink class="link link-hover" to="/faq" data-cy="public-footer-faq"
      >FAQ</NuxtLink
    >
    <span aria-hidden="true"> · </span>
    <NuxtLink
      class="link link-hover"
      to="/changelog"
      data-cy="public-footer-changelog"
      >Release notes</NuxtLink
    >
    <span aria-hidden="true"> · </span>
    <NuxtLink
      class="link link-hover"
      to="/privacy"
      data-cy="public-footer-privacy"
    >
      Privacy
    </NuxtLink>
  </footer>
</template>
