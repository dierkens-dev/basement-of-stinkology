<script setup lang="ts">
import { toTypedSchema } from "@vee-validate/zod";
import { useForm } from "vee-validate";
import * as z from "zod";
import { useInstalledMode } from "~/composables/useInstalledMode";
import {
  componentBindsConfig,
  emailSchema,
  passwordSchema,
} from "~/features/forms";

definePageMeta({
  auth: {
    unauthenticatedOnly: true,
  },
});

const { installed } = useInstalledMode();

useHead({
  title: () => "Sign In - Basement of Stinkology",
});

const validationSchema = toTypedSchema(
  z.object({
    email: emailSchema,
    password: passwordSchema,
  }),
);

const { query } = useRoute();

const { defineComponentBinds, handleSubmit, isSubmitting } = useForm({
  validationSchema,
  initialValues: {
    email: typeof query.email === "string" ? query.email : undefined,
  },
});

const email = defineComponentBinds("email", componentBindsConfig);
const password = defineComponentBinds("password", componentBindsConfig);

const { signIn } = useAuth();

const onSubmit = handleSubmit(async (values) => {
  await signIn("credentials", {
    ...values,
    callbackUrl:
      typeof query.callbackUrl === "string" ? query.callbackUrl : "/",
  });
});
</script>

<template>
  <AuthCard>
    <AuthCardBody>
      <form autocomplete="off" novalidate @submit="onSubmit">
        <AuthCardTitle>Sign In</AuthCardTitle>

        <TextField v-bind="email" label="Email" name="email" type="email" />

        <TextField
          v-bind="password"
          label="Password"
          name="password"
          type="password"
        />

        <P
          v-if="query.error === 'CredentialsSignin'"
          class="alert alert-error shadow-lg mb-3"
          >Incorrect sign in credentials.</P
        >

        <P
          v-if="query.error === 'InviteRequired'"
          class="alert alert-warning shadow-lg mb-3"
        >
          This account hasn't been invited. Ask a group admin for an invitation.
        </P>

        <p class="text-sm text-base-content/70" data-cy="invite-only-note">
          Accounts are invite-only. Ask a group admin for an invitation.
        </p>

        <AuthCardActions>
          <SubmitButton :is-loading="isSubmitting" :disabled="isSubmitting">
            Sign In
          </SubmitButton>

          <AuthCardLinks>
            <NuxtLink class="link hover:link-primary" to="/password-reset">
              Reset Password
            </NuxtLink>
            <template v-if="!installed">
              <span>or</span>
              <NuxtLink
                class="link hover:link-primary"
                to="/install"
                data-cy="sign-in-install-link"
              >
                Add to Home Screen
              </NuxtLink>
            </template>
          </AuthCardLinks>
        </AuthCardActions>
      </form>
    </AuthCardBody>
  </AuthCard>
</template>
