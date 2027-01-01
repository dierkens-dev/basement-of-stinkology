<script lang="ts" setup>
const { query } = useRoute();

const id = query.id;

const { data: user } = await useFetch(`/api/users/${id}`);

const isSubmitting = ref(false);
async function handleConfirm() {
  try {
    isSubmitting.value = true;
    await $fetch(`/api/admin/users/${id}`, {
      method: "DELETE",
    });

    await navigateTo({
      path: "/admin/users",
    });

    await refreshNuxtData("admin-users");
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
      <h2>Delete User</h2>
      <p>
        You are about to delete <strong>{{ user.email }}.</strong>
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
