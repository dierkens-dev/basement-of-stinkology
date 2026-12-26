<script setup lang="ts">
import { toTypedSchema } from "@vee-validate/zod";
import { FetchError } from "ofetch";
import { useForm } from "vee-validate";
import * as z from "zod";
import type { SignInLinkPostErrors } from "~/features/auth";
import { componentBindsConfig, emailSchema } from "~/features/forms";
import { readFetchError } from "~/utils/read-fetch-error.util";

definePageMeta({
  auth: false,
});

useHead({
  title: () => "Sign In - Basement of Stinkology",
});

const route = useRoute();
const linkMode = computed(
  () =>
    typeof route.query.oobCode === "string" && route.query.mode === "signIn",
);
const linkEmail = computed(() =>
  typeof route.query.email === "string" ? route.query.email : "",
);
const safeCallbackUrl = computed(() => {
  const value = route.query.callbackUrl;
  return typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//")
    ? value
    : "/";
});

const completionError = ref<string | null>(null);
const isCompleting = ref(false);
let attemptedCompletion = false;

const { signIn } = useAuth();

async function completeSignIn() {
  completionError.value = null;

  if (!linkEmail.value) {
    completionError.value =
      "This sign-in link is invalid or expired. Request a new link.";
    return;
  }

  isCompleting.value = true;

  try {
    const result = await signIn("email", {
      email: linkEmail.value,
      emailLink: window.location.href,
      callbackUrl: safeCallbackUrl.value,
      redirect: false,
    });

    if (!result || result.error || !result.url) {
      completionError.value =
        "This sign-in link is invalid or expired. Request a new link.";
      return;
    }

    window.location.href = result.url;
  } catch {
    completionError.value =
      "This sign-in link is invalid or expired. Request a new link.";
  } finally {
    isCompleting.value = false;
  }
}

onMounted(() => {
  if (!linkMode.value || attemptedCompletion) {
    return;
  }

  attemptedCompletion = true;
  void completeSignIn();
});

const validationSchema = toTypedSchema(
  z.object({
    email: emailSchema,
  }),
);

const { defineComponentBinds, handleSubmit, isSubmitting, setErrors } = useForm(
  {
    validationSchema,
    initialValues: {
      email:
        typeof route.query.email === "string" ? route.query.email : undefined,
    },
  },
);

const email = defineComponentBinds("email", componentBindsConfig);

const isRequestSent = ref(false);
const submittedEmail = ref("");
const formErrors = ref<string[] | null>(null);
const isResending = ref(false);

async function sendRequest(emailToSend: string) {
  formErrors.value = [];

  await $fetch("/api/auth/sign-in-link", {
    method: "POST",
    body: {
      email: emailToSend,
      callbackUrl:
        typeof route.query.callbackUrl === "string" &&
        route.query.callbackUrl.startsWith("/") &&
        !route.query.callbackUrl.startsWith("//")
          ? route.query.callbackUrl
          : undefined,
    },
  });

  submittedEmail.value = emailToSend.trim().toLowerCase();
  isRequestSent.value = true;
}

const onSubmit = handleSubmit(async (values) => {
  try {
    await sendRequest(values.email);
  } catch (error) {
    if (error instanceof FetchError) {
      const errors = readFetchError<SignInLinkPostErrors>(error);

      if (errors) {
        formErrors.value = errors.formErrors || null;
        setErrors(errors.fieldErrors || {});
        return;
      }
    }

    formErrors.value = ["Could not send link. Try again."];
  }
});

async function handleResend() {
  isResending.value = true;

  try {
    await sendRequest(submittedEmail.value);
  } catch {
    formErrors.value = ["Could not send link. Try again."];
  } finally {
    isResending.value = false;
  }
}
</script>

<template>
  <AuthCard v-if="linkMode">
    <AuthCardBody>
      <AuthCardTitle>Sign In</AuthCardTitle>

      <P v-if="isCompleting">Signing you in...</P>

      <template v-else-if="completionError">
        <P class="alert alert-error shadow-lg mb-3">{{ completionError }}</P>
        <NuxtLink class="link hover:link-primary" to="/sign-in-with-email">
          Request a new link
        </NuxtLink>
      </template>
    </AuthCardBody>
  </AuthCard>

  <AuthCard v-else-if="isRequestSent">
    <AuthCardBody>
      <AuthCardTitle>Sign In with Email</AuthCardTitle>

      <P class="alert alert-info shadow-lg mb-3">
        If an account exists for that email, check your inbox for a sign-in
        link. It may take a minute, and check spam too.
      </P>

      <P
        v-for="error in formErrors"
        :key="error"
        class="alert alert-error shadow-lg mb-3"
      >
        {{ error }}
      </P>

      <AuthCardActions>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="isResending"
          @click="handleResend"
        >
          Resend link
        </button>

        <AuthCardLinks>
          <NuxtLink class="link hover:link-primary" to="/sign-in">
            Sign In
          </NuxtLink>
        </AuthCardLinks>
      </AuthCardActions>
    </AuthCardBody>
  </AuthCard>

  <AuthCard v-else>
    <AuthCardBody>
      <form autocomplete="off" novalidate @submit="onSubmit">
        <AuthCardTitle>Sign In with Email</AuthCardTitle>

        <TextField v-bind="email" label="Email" name="email" type="email" />

        <P
          v-for="error in formErrors"
          :key="error"
          class="alert alert-error shadow-lg mb-3"
          >{{ error }}</P
        >

        <AuthCardActions>
          <SubmitButton :is-loading="isSubmitting" :disabled="isSubmitting">
            Send sign-in link
          </SubmitButton>

          <AuthCardLinks>
            <NuxtLink class="link hover:link-primary" to="/sign-in">
              Sign In
            </NuxtLink>
            or
            <NuxtLink class="link hover:link-primary" to="/password-reset">
              Reset Password
            </NuxtLink>
          </AuthCardLinks>
        </AuthCardActions>
      </form>
    </AuthCardBody>
  </AuthCard>
</template>
