<script lang="ts" setup>
import { toTypedSchema } from "@vee-validate/zod";
import { FetchError } from "ofetch";
import { useForm } from "vee-validate";
import { componentBindsConfig } from "~/features/forms";
import { type UsersMePatchErrors, usersMePatchBodySchema } from "~/features/me";

useHead({
  title: () => "Edit - Profile - Basement of Stinkology",
});

const { data: user } = await useFetch(`/api/users/me`);
const { data: authData } = useAuth();
const isVerified = computed(() => Boolean(authData.value?.user?.emailVerified));

const validationSchema = toTypedSchema(usersMePatchBodySchema);

const {
  defineComponentBinds,
  handleSubmit,
  isSubmitting,
  setErrors,
  setValues,
} = useForm({
  validationSchema,
  // Already loaded
  initialValues: {
    nickname: user.value?.nickname ?? undefined,
    name: user.value?.name ?? undefined,
  },
});

// First time loading
watch(user, async (values) => {
  setValues({
    name: values?.name ?? undefined,
    nickname: values?.nickname ?? undefined,
  });
});

const nickname = defineComponentBinds("nickname", componentBindsConfig);
const name = defineComponentBinds("name", componentBindsConfig);

const formErrors = ref<null | UsersMePatchErrors["formErrors"]>(null);

const onSubmit = handleSubmit(async (values) => {
  formErrors.value = [];

  try {
    await $fetch(`/api/users/me`, {
      method: "PATCH",
      body: values,
    });

    await navigateTo({
      path: "/users/me/profile",
    });

    await refreshNuxtData("users/me");
  } catch (error) {
    if (error instanceof FetchError) {
      const errors = readFetchError<UsersMePatchErrors>(error);

      formErrors.value = errors?.formErrors || null;
      setErrors(errors?.fieldErrors || {});

      return;
    }

    throw error;
  }
});
</script>

<template>
  <UiModal close-to="/users/me/profile">
    <UiModalBox v-if="!isVerified" data-cy="profile-edit-verify-message" prose>
      Verify your email to edit your profile or upload an avatar.
    </UiModalBox>
    <UiModalBox v-else-if="user" prose>
      <h2>Edit {{ user?.email }}</h2>

      <form autocomplete="off" novalidate @submit="onSubmit">
        <UiTextField
          v-bind="name"
          label="Name"
          name="name"
          type="text"
          auto-focus
        />

        <UiTextField
          v-bind="nickname"
          label="Nickname"
          name="nickname"
          type="text"
        />

        <P
          v-for="error in formErrors"
          :key="error"
          class="alert alert-error shadow-lg mb-3"
          >{{ error }}</P
        >

        <UiModalActions>
          <UiSubmitButton :loading="isSubmitting" :disabled="isSubmitting">
            Save
          </UiSubmitButton>
        </UiModalActions>
      </form>
    </UiModalBox>
    <UiModalBox v-else>
      <div class="loading loading-bars loading-lg"></div>
    </UiModalBox>
  </UiModal>
</template>
