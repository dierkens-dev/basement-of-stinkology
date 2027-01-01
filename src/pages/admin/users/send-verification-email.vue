<script lang="ts" setup>
const { query } = useRoute();

const id = query.id;

const { data: user } = await useFetch(`/api/users/${id}`);

const { $toast } = useNuxtApp();
const isSubmitting = ref(false);

async function handleConfirm() {
  try {
    isSubmitting.value = true;
    await $fetch(`/api/admin/users/${id}/send-verification-email`, {
      method: "POST",
    });

    await navigateTo({
      path: "/admin/users",
    });

    await $toast.show({
      title: "Verification Email Sent",
      message: `Verification email has successfully been sent for ${user.value?.email}`,
    });
  } finally {
    isSubmitting.value = false;
  }
}

const confirm = ref();
useFocus(confirm, { initialValue: true });
</script>

<template>
  <UiModal close-to="/admin/users">
    <UiModalBox v-if="user" prose>
      <h2>Send Verification Email</h2>
      <p>
        You are about send
        <strong>{{ user.email }} a verification email.</strong>
      </p>
      <UiModalActions>
        <UiButtonLink to="/admin/users" variant="secondary"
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
