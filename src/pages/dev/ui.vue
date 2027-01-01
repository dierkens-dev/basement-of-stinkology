<script setup lang="ts">
import { ref } from "vue";

definePageMeta({
  auth: false,
  layout: false,
});

if (!import.meta.dev) {
  throw createError({ statusCode: 404, statusMessage: "Page Not Found" });
}

const showWatched = ref(true);
const selectedRole = ref("EDITOR");
const modal = ref<"normal" | "missing" | "loading" | null>(null);
const buttonVariants = [
  "default",
  "plain",
  "primary",
  "secondary",
  "accent",
  "success",
  "error",
  "ghost",
  "outline",
] as const;
</script>

<template>
  <main data-cy="dev-ui" class="container mx-auto space-y-8 p-6">
    <h1 class="text-3xl font-bold">Primitive catalog</h1>
    <p class="text-base-content/70">
      Dev-only reference for shared UI primitives and their states.
    </p>

    <section data-cy="dev-ui-buttons" class="card card-border shadow">
      <div class="card-body space-y-4">
        <h2 class="card-title">Buttons</h2>
        <div class="flex flex-wrap items-center gap-2">
          <UiButton
            v-for="variant in buttonVariants"
            :key="variant"
            :variant="variant"
          >
            {{ variant }}
          </UiButton>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <UiButton size="sm">Small</UiButton>
          <UiButton size="lg">Large</UiButton>
          <UiButton shape="circle" variant="primary">C</UiButton>
          <UiButton shape="square">SQ</UiButton>
          <UiButton block>Block button</UiButton>
          <UiButton disabled>Disabled</UiButton>
          <UiButton loading variant="primary">Loading</UiButton>
          <UiButton variant="plain" class="flex items-center gap-2 p-2">
            Plain row button
          </UiButton>
          <UiButtonLink to="/dev/ui" variant="primary" size="sm">
            Button link
          </UiButtonLink>
          <UiSubmitButton>Submit</UiSubmitButton>
          <UiSubmitButton loading>Loading submit</UiSubmitButton>
        </div>
      </div>
    </section>

    <section data-cy="dev-ui-fields" class="card card-border shadow">
      <div class="card-body space-y-4">
        <h2 class="card-title">Fields</h2>
        <UiTextField
          name="catalog-email"
          label="Email"
          description="Hint text appears below the control."
          value="member@example.test"
        />
        <UiTextField
          name="catalog-error"
          label="Error field"
          description="With a hint and an error."
          errors="This field has an error."
        />
        <UiTextField name="catalog-disabled" label="Disabled field" disabled />
        <UiSelect
          v-model:value="selectedRole"
          name="catalog-role"
          label="Select field"
          description="Choose a role."
        >
          <option value="VIEWER">Viewer</option>
          <option value="EDITOR">Editor</option>
          <option value="ADMIN">Admin</option>
        </UiSelect>
        <UiSelect
          name="catalog-select-error"
          label="Error select"
          errors="Please choose an option."
        >
          <option value="">Choose</option>
        </UiSelect>
        <UiSelect
          name="catalog-select-disabled"
          label="Disabled select"
          disabled
        >
          <option>Disabled</option>
        </UiSelect>
      </div>
    </section>

    <section data-cy="dev-ui-toggle" class="card card-border shadow">
      <div class="card-body space-y-3">
        <h2 class="card-title">Toggle</h2>
        <UiToggle
          v-model="showWatched"
          label="Show Watched"
          data-cy="dev-ui-toggle-input"
        />
        <UiToggle :model-value="false" label="Disabled toggle" disabled />
      </div>
    </section>

    <section data-cy="dev-ui-file-input" class="card card-border shadow">
      <div class="card-body space-y-3">
        <h2 class="card-title">File input</h2>
        <UiFileInput
          name="catalog-file"
          label="Upload image"
          description="PNG or JPEG."
          accept="image/png,image/jpeg"
        />
        <UiFileInput
          name="catalog-file-error"
          label="Error file input"
          :errors="['Please select an image.']"
        />
        <UiFileInput
          name="catalog-file-disabled"
          label="Disabled file input"
          disabled
        />
      </div>
    </section>

    <section data-cy="dev-ui-modal" class="card card-border shadow">
      <div class="card-body space-y-3">
        <h2 class="card-title">Modal</h2>
        <p class="text-sm text-base-content/70" data-cy="dev-ui-modal-contract">
          Dialogs use dialog semantics, move focus inside, trap Tab and
          Shift+Tab, and close with Escape.
        </p>
        <div class="flex flex-wrap gap-2">
          <UiButton data-cy="dev-ui-modal-normal" @click="modal = 'normal'">
            Open normal modal
          </UiButton>
          <UiButton data-cy="dev-ui-modal-missing" @click="modal = 'missing'">
            Open missing-data modal
          </UiButton>
          <UiButton data-cy="dev-ui-modal-loading" @click="modal = 'loading'">
            Open loading modal
          </UiButton>
        </div>

        <UiModal v-if="modal === 'normal'" @close="modal = null">
          <UiModalBox prose data-cy="dev-ui-modal-box">
            <h3>Normal modal</h3>
            <UiTextField name="catalog-modal-field" label="Modal field" />
            <UiModalActions>
              <UiButtonLink to="/dev/ui" variant="secondary"
                >Cancel</UiButtonLink
              >
              <UiSubmitButton>Confirm</UiSubmitButton>
            </UiModalActions>
          </UiModalBox>
        </UiModal>

        <UiModal v-if="modal === 'missing'" @close="modal = null" />

        <UiModal v-if="modal === 'loading'" @close="modal = null">
          <div class="loading loading-bars loading-lg"></div>
        </UiModal>
      </div>
    </section>

    <section data-cy="dev-ui-auth" class="card card-border shadow">
      <div class="card-body space-y-4">
        <h2 class="card-title">Auth card</h2>
        <AuthCard>
          <AuthCardBody>
            <AuthCardTitle>Example auth card</AuthCardTitle>
            <UiTextField
              name="catalog-auth-email"
              label="Email"
              type="email"
              description="Cards keep a page gutter at narrow widths."
            />
            <UiSubmitButton>Continue</UiSubmitButton>
            <AuthCardLinks>
              <NuxtLink
                class="link hover:link-primary inline-flex items-center whitespace-nowrap"
                to="/sign-in"
              >
                Sign In
              </NuxtLink>
              <span class="inline-flex items-center gap-2 whitespace-nowrap">
                <span>or</span>
                <NuxtLink
                  class="link hover:link-primary inline-flex items-center whitespace-nowrap"
                  to="/password-reset"
                >
                  Reset Password
                </NuxtLink>
              </span>
            </AuthCardLinks>
          </AuthCardBody>
        </AuthCard>
      </div>
    </section>
  </main>
</template>
