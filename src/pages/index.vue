<script lang="ts" setup>
definePageMeta({
  auth: false,
});

useHead({
  title: () => "Basement of Stinkology",
});

const { data } = useAuth();
const user = computed(() => data.value?.user);
</script>

<template>
  <HomeHub v-if="user" />
  <PublicLanding v-else />
</template>
