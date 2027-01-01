<script lang="ts" setup>
useHead({
  title: () => "Remove Movie - Watch List - Basement of Stinkology",
});

const { query } = useRoute();

const id = query.id;

const { data: watchListMovie } = await useFetch(
  `/api/users/me/watch-list/movies/${id}`,
);

const isSubmitting = ref(false);
async function handleConfirm() {
  try {
    isSubmitting.value = true;
    await $fetch(`/api/users/me/watch-list/movies/${id}`, {
      method: "DELETE",
    });

    await navigateTo({
      path: "/users/me/watch-list",
    });

    await refreshNuxtData("/users/me/watch-list");
  } finally {
    isSubmitting.value = false;
  }
}

const confirm = ref();
useFocus(confirm, { initialValue: true });
</script>

<template>
  <UiModal close-to="/users/me/watch-list">
    <UiModalBox v-if="watchListMovie" prose>
      <h2>Remove Movie</h2>
      <p>
        You are about to remove
        <strong>{{ watchListMovie.movie.title }}</strong> from your watch list.
      </p>
      <UiModalActions>
        <UiButtonLink to="/users/me/watch-list" variant="secondary"
          >Cancel</UiButtonLink
        >
        <UiSubmitButton
          ref="confirm"
          :loading="isSubmitting"
          :disabled="isSubmitting"
          @click="handleConfirm"
        >
          Confirm
        </UiSubmitButton>
      </UiModalActions>
    </UiModalBox>
  </UiModal>
</template>
