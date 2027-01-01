<script lang="ts" setup>
import { toTypedSchema } from "@vee-validate/zod";
import { FetchError } from "ofetch";
import { useForm } from "vee-validate";
import { z } from "zod";

const { params } = useRoute();
const slug = params.slug;

const validationSchema = toTypedSchema(
  z.object({
    file: z.instanceof(File, { message: "Please select a backdrop image." }),
  }),
);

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

    await $fetch(`/api/events/${slug}/backdrop`, {
      method: "POST",
      body: formData,
    });

    await navigateTo({
      path: `/events/${slug}`,
    });

    await refreshNuxtData(`events/${slug}`);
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
  <UiModal :close-to="`/events/${slug}`">
    <UiModalBox prose>
      <h2>Upload Backdrop</h2>

      <form autocomplete="off" novalidate @submit="onSubmit">
        <UiFileInput
          data-cy="backdrop-upload-input"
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
