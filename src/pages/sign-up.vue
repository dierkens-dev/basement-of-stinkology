<script setup lang="ts">
useHead({
  title: () => "Invite Only - Basement of Stinkology",
});

definePageMeta({
  auth: {
    unauthenticatedOnly: true,
  },
});
</script>

<template>
  <AuthCard>
    <AuthCardBody>
      <AuthCardTitle>Invite Only</AuthCardTitle>

      <p class="mb-3">
        Basement of Stinkology is a private group. Ask a group admin for an
        invitation.
      </p>

      <div class="flex justify-end">
        <UiButtonLink
          to="/sign-in"
          data-cy="sign-up-sign-in-link"
          variant="primary"
        >
          Sign In
        </UiButtonLink>
      </div>
    </AuthCardBody>
  </AuthCard>
</template>
