<script lang="ts" setup>
const { params } = useRoute();
const slug = params.slug;

const { data: event } = await useFetch(`/api/events/${slug}`);

const isSubmitting = ref(false);
const handleConfirm = async () => {
  isSubmitting.value = true;
  await $fetch(`/api/events/${slug}/active`, {
    method: "POST",
  });

  await navigateTo({
    path: `/events/${slug}`,
  });

  await refreshNuxtData(`events/${slug}`);

  isSubmitting.value = false;
};
</script>

<template>
  <UiModal :close-to="`/events/${slug}`">
    <UiModalBox v-if="event?.data" prose>
      <h2>Set Event Active</h2>

      <p>
        You are about to make the event
        <strong>{{ event.data.name }}</strong> the active event.
      </p>

      <p>
        This will make it the default event for new movie viewings, watch lists,
        and other features. Only one event can be active at a time.
      </p>
      <UiModalActions>
        <UiButtonLink :to="`/events/${event.data.slug}`" variant="secondary"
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
    <div v-else class="loading loading-bars loading-lg"></div>
  </UiModal>
</template>
