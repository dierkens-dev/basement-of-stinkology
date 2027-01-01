<script setup lang="ts">
import { toTypedSchema } from "@vee-validate/zod";
import { FetchError } from "ofetch";
import { useForm } from "vee-validate";
import * as z from "zod";
import type { PasswordResetPostErrors } from "~/features/auth";
import { componentBindsConfig, emailSchema } from "~/features/forms";
import { readFetchError } from "~/utils/read-fetch-error.util";

definePageMeta({
  auth: {
    unauthenticatedOnly: true,
  },
});

useHead({
  title: () => "Password Reset - Basement of Stinkology",
});

const { handleSubmit, isSubmitting, values, defineComponentBinds, setErrors } =
  useForm({
    validationSchema: toTypedSchema(z.object({ email: emailSchema })),
  });

const email = defineComponentBinds("email", componentBindsConfig);

const isEmailSent = ref(false);
const formErrors = ref<null | PasswordResetPostErrors["formErrors"]>(null);

const onSubmit = handleSubmit(async () => {
  formErrors.value = [];

  try {
    await $fetch("/api/auth/password-reset", {
      method: "POST",
      body: values,
    });

    isEmailSent.value = true;
  } catch (error) {
    if (error instanceof FetchError) {
      const errors = readFetchError<PasswordResetPostErrors>(error);

      formErrors.value = errors?.formErrors || null;
      setErrors(errors?.fieldErrors || {});

      return;
    }

    throw error;
  }
});
</script>

<template>
  <AuthCard v-if="isEmailSent">
    <AuthCardBody>
      <P class="alert alert-info shadow-lg mb-3">
        If an account exists for that email, we sent a link to reset your
        password. Check your inbox and spam folder.
      </P>

      <div class="flex justify-end gap-1">
        <NuxtLink
          class="link hover:link-primary inline-flex items-center whitespace-nowrap"
          to="/sign-in"
        >
          Sign In
        </NuxtLink>
      </div>
    </AuthCardBody>
  </AuthCard>
  <AuthCard v-else>
    <AuthCardBody>
      <form novalidate autocomplete="off" @submit="onSubmit">
        <AuthCardTitle>Reset Password</AuthCardTitle>

        <UiTextField v-bind="email" label="Email" name="email" type="email" />

        <P
          v-for="error in formErrors"
          :key="error"
          class="alert alert-error shadow-lg mb-3"
          >{{ error }}</P
        >

        <AuthCardActions>
          <UiSubmitButton :loading="isSubmitting" :disabled="isSubmitting">
            <span>Reset Password</span>
          </UiSubmitButton>

          <AuthCardLinks>
            <NuxtLink
              class="link hover:link-primary inline-flex items-center whitespace-nowrap"
              to="/sign-in"
            >
              Sign In
            </NuxtLink>
          </AuthCardLinks>
        </AuthCardActions>
      </form>
    </AuthCardBody>
  </AuthCard>
</template>
