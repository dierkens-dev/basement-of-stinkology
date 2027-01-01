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
import { safeLocalCallbackUrl } from "~/utils/callback-url.util";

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
const requestUrl = useRequestURL();
const safeCallbackUrl = computed(() =>
  safeLocalCallbackUrl(query.callbackUrl, requestUrl.origin),
);
const emailLinkTarget = computed(() =>
  safeCallbackUrl.value
    ? {
        path: "/sign-in-with-email",
        query: { callbackUrl: safeCallbackUrl.value },
      }
    : "/sign-in-with-email",
);

const { defineComponentBinds, handleSubmit, isSubmitting } = useForm({
  validationSchema,
  initialValues: {
    email: typeof query.email === "string" ? query.email : undefined,
  },
});

const email = defineComponentBinds("email", componentBindsConfig);
const password = defineComponentBinds("password", componentBindsConfig);

const { signIn } = useAuth();
const { data: providers } = useFetch("/api/auth/providers", {
  server: false,
});

const isGoogleSubmitting = ref(false);

const errorMessage = computed(() => {
  if (query.error === "CredentialsSignin") {
    return "Incorrect sign in credentials.";
  }

  if (query.error === "GoogleNoAccount") {
    return "No account found for that Google email. Ask for an invite or sign in with your password.";
  }

  if (
    typeof query.error === "string" &&
    query.error.length > 0 &&
    query.error !== "undefined" &&
    query.error !== "InviteRequired"
  ) {
    return "Sign in could not be completed. Try again.";
  }

  return null;
});

const onSubmit = handleSubmit(async (values) => {
  await signIn("credentials", {
    ...values,
    callbackUrl: safeCallbackUrl.value ?? "/",
  });
});

async function handleGoogleSignIn() {
  isGoogleSubmitting.value = true;

  try {
    await signIn("google", {
      callbackUrl: safeCallbackUrl.value ?? "/",
    });
  } finally {
    isGoogleSubmitting.value = false;
  }
}
</script>

<template>
  <AuthCard>
    <AuthCardBody>
      <UiButton
        v-if="providers?.google"
        type="button"
        :disabled="isGoogleSubmitting"
        variant="outline"
        block
        class="mb-3"
        @click="handleGoogleSignIn"
      >
        Sign in with Google
      </UiButton>

      <form autocomplete="off" novalidate @submit="onSubmit">
        <AuthCardTitle>Sign In</AuthCardTitle>

        <UiTextField v-bind="email" label="Email" name="email" type="email" />

        <UiTextField
          v-bind="password"
          label="Password"
          name="password"
          type="password"
        />

        <P v-if="errorMessage" class="alert alert-error shadow-lg mb-3">{{
          errorMessage
        }}</P>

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
          <UiSubmitButton :loading="isSubmitting" :disabled="isSubmitting">
            Sign In
          </UiSubmitButton>

          <AuthCardLinks>
            <NuxtLink
              class="link hover:link-primary inline-flex items-center whitespace-nowrap"
              to="/password-reset"
            >
              Reset Password
            </NuxtLink>
            <span class="inline-flex items-center gap-2 whitespace-nowrap">
              <span>or</span>
              <NuxtLink
                class="link hover:link-primary inline-flex items-center whitespace-nowrap"
                :to="emailLinkTarget"
              >
                Email me a sign-in link
              </NuxtLink>
            </span>
            <template v-if="!installed">
              <span class="inline-flex items-center gap-2 whitespace-nowrap">
                <span>or</span>
                <NuxtLink
                  class="link hover:link-primary inline-flex items-center whitespace-nowrap"
                  to="/install"
                  data-cy="sign-in-install-link"
                >
                  Add to Home Screen
                </NuxtLink>
              </span>
            </template>
          </AuthCardLinks>
        </AuthCardActions>
      </form>
    </AuthCardBody>
  </AuthCard>
</template>
