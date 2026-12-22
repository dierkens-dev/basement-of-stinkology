<script setup lang="ts">
import { captureError } from "~/utils/analytics";

const error = useError();

onMounted(() => {
  const currentError = error.value;
  if (!currentError) return;

  const statusCode =
    "statusCode" in currentError ? currentError.statusCode : undefined;
  const statusMessage =
    "statusMessage" in currentError ? currentError.statusMessage : undefined;

  const message =
    statusCode === 404
      ? "Page not found"
      : statusMessage || currentError.message || "Application error";
  const reported = new Error(message);
  reported.name = statusCode ? `NuxtError ${statusCode}` : "NuxtError";

  captureError(reported, {
    tags: {
      statusCode: String(statusCode ?? "unknown"),
      path: window.location.pathname,
    },
    fingerprint: [reported.name, message],
  });
});
</script>

<template>
  <NuxtLayout>
    <div class="h-full flex justify-center items-center px-3">
      <div v-if="error" class="flex gap-3 prose items-center justify-center">
        <h1 v-if="'statusCode' in error" class="my-8">
          {{ error.statusCode }}
        </h1>
        <div class="divider divider-horizontal"></div>
        <p v-if="'statusMessage' in error" class="my-8 text-lg font-bold">
          {{ error.statusMessage }}
        </p>
      </div>
    </div>
  </NuxtLayout>
</template>
