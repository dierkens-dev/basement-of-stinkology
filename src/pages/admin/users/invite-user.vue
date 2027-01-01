<script lang="ts" setup>
import { toTypedSchema } from "@vee-validate/zod";
import { FetchError } from "ofetch";
import { useForm } from "vee-validate";
import { componentBindsConfig } from "~/features/forms";
import {
  type AdminUsersPostErrors,
  adminUsersPostBodySchema,
} from "~/features/users";
import { RoleLevel } from "~/services/prisma.client";

const validationSchema = toTypedSchema(adminUsersPostBodySchema);

const { defineComponentBinds, handleSubmit, isSubmitting, setErrors } = useForm(
  {
    validationSchema,
  },
);

const email = defineComponentBinds("email", componentBindsConfig);
const role = defineComponentBinds("role", componentBindsConfig);

const formErrors = ref<null | AdminUsersPostErrors["formErrors"]>(null);

const onSubmit = handleSubmit(async (values) => {
  formErrors.value = [];

  try {
    await $fetch(`/api/admin/users`, {
      method: "POST",
      body: values,
    });

    await navigateTo({
      path: "/admin/users",
    });

    await refreshNuxtData("admin-users");
  } catch (error) {
    if (error instanceof FetchError) {
      const errors = readFetchError<AdminUsersPostErrors>(error);

      formErrors.value = errors?.formErrors?.length
        ? errors.formErrors
        : ["Couldn't invite this user. Try again."];
      setErrors(errors?.fieldErrors || {});

      return;
    }

    throw error;
  }
});
</script>

<template>
  <UiModal close-to="/admin/users">
    <UiModalBox prose>
      <h2>Invite User</h2>

      <p
        class="text-sm text-base-content/70"
        data-cy="invite-user-sign-in-note"
      >
        They'll receive a sign-in link by email.
      </p>

      <form autocomplete="off" novalidate @submit="onSubmit">
        <UiTextField
          v-bind="email"
          label="Email"
          name="email"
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
            Invite
          </UiSubmitButton>
        </UiModalActions>
      </form>
    </UiModalBox>
  </UiModal>
</template>
