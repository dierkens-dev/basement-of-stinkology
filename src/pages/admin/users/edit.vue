<script lang="ts" setup>
import { toTypedSchema } from "@vee-validate/zod";
import { FetchError } from "ofetch";
import { useForm } from "vee-validate";
import { componentBindsConfig } from "~/features/forms";
import {
  type AdminUsersPatchErrors,
  adminUsersPatchBodySchema,
} from "~/features/users";
import { RoleLevel } from "~/services/prisma.client";

const { query } = useRoute();
const id = query.id;
const { data: user } = await useFetch(`/api/users/${id}`);

const validationSchema = toTypedSchema(adminUsersPatchBodySchema);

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
    role: user.value?.role,
    name: user.value?.name ?? undefined,
  },
});

// First time loading
watch(user, async (values) => {
  setValues({
    name: values?.name ?? undefined,
    role: values?.role,
  });
});

const role = defineComponentBinds("role", componentBindsConfig);
const name = defineComponentBinds("name", componentBindsConfig);

const formErrors = ref<null | AdminUsersPatchErrors["formErrors"]>(null);

const onSubmit = handleSubmit(async (values) => {
  formErrors.value = [];

  try {
    await $fetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      body: values,
    });

    await navigateTo({
      path: "/admin/users",
    });

    await refreshNuxtData("admin-users");
  } catch (error) {
    if (error instanceof FetchError) {
      const errors = readFetchError<AdminUsersPatchErrors>(error);

      formErrors.value = errors?.formErrors || null;
      setErrors(errors?.fieldErrors || {});

      return;
    }

    throw error;
  }
});
</script>

<template>
  <UiModal close-to="/admin/users">
    <UiModalBox v-if="user" prose>
      <h2>Edit {{ user?.email }}</h2>

      <form autocomplete="off" novalidate @submit="onSubmit">
        <UiTextField
          v-bind="name"
          label="Name"
          name="name"
          type="text"
          auto-focus
        />

        <UiSelect v-bind="role" label="Role" name="role">
          <option
            v-for="roleOption in Object.keys(RoleLevel)"
            :key="roleOption"
            :selected="role.value === roleOption"
          >
            {{ roleOption }}
          </option>
        </UiSelect>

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
