<script lang="ts" setup>
import { toTypedSchema } from "@vee-validate/zod";
import { FetchError } from "ofetch";
import { useForm } from "vee-validate";
import { z } from "zod";

useHead({
  title: () => "Upload Avatar - Profile - Basement of Stinkology",
});

const validationSchema = toTypedSchema(
  z.object({
    file: z.instanceof(File, { message: "Please select an avatar image." }),
  }),
);

const { data: authData } = useAuth();
const isVerified = computed(() => Boolean(authData.value?.user?.emailVerified));

const {
  handleSubmit,
  isSubmitting,
  setFieldValue,
  errors,
  submitCount,
  setErrors,
} = useForm({
  validationSchema,
});

const handleChange = (payload: Event) => {
  const target = payload.target as HTMLInputElement;
  const files = target.files ?? [];
  setFieldValue("file", files[0]);
};

const onSubmit = handleSubmit(async (values) => {
  try {
    const formData = new FormData();

    formData.set("file", values.file);

    await $fetch(`/api/users/me/avatar`, {
      method: "POST",
      body: formData,
    });

    await navigateTo({
      path: `/users/me/profile`,
    });

    refreshNuxtData("users/me");
  } catch (error) {
    if (error instanceof FetchError) {
      const errors = readFetchError<{ file: string }>(error);

      console.log({ error });

      if (errors) {
        setErrors(errors);
      }
      return;
    }

    throw error;
  }
});
</script>

<template>
  <UiModal close-to="/users/me/profile">
    <UiModalBox
      v-if="!isVerified"
      data-cy="profile-avatar-verify-message"
      prose
    >
      Verify your email to edit your profile or upload an avatar.
    </UiModalBox>
    <UiModalBox v-else prose>
      <h2>Upload Avatar</h2>

      <form autocomplete="off" novalidate @submit="onSubmit">
        <UiFileInput
          data-cy="avatar-upload-input"
          accept="image/gif, image/jpeg, image/png, image/webp"
          :errors="submitCount > 0 && errors.file ? errors.file : []"
          @change="handleChange"
        />

        <UiModalActions>
          <UiSubmitButton :loading="isSubmitting" :disabled="isSubmitting">
            Upload
          </UiSubmitButton>
        </UiModalActions>
      </form>
    </UiModalBox>
  </UiModal>
</template>
