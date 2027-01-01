<script setup lang="ts">
import { useInstallPrompt } from "~/composables/useInstallPrompt";
import { useInstalledMode } from "~/composables/useInstalledMode";
import { detectDevice, type DeviceKey } from "~/utils/device.util";

definePageMeta({
  auth: false,
});

useHead({
  title: () => "Add to Home Screen - Basement of Stinkology",
});

const { installed } = useInstalledMode();
const { canInstall, isPrompting, promptInstall } = useInstallPrompt();
const matchedDevice = ref<DeviceKey | null>(null);

type DeviceInstructions = {
  key: DeviceKey;
  title: string;
  steps: string[];
  note?: string;
};

const devices: DeviceInstructions[] = [
  {
    key: "iphone",
    title: "iPhone (Safari)",
    steps: [
      "Tap the Share button in Safari.",
      "Scroll down and tap Add to Home Screen.",
      "Tap Add.",
    ],
    note: "On iOS and iPadOS 26 the site opens as a web app by default. If you see Open as Web App, leave it on. The home screen app has separate storage and may ask you to sign in again.",
  },
  {
    key: "ipad",
    title: "iPad (Safari)",
    steps: [
      "Tap the Share button in Safari.",
      "Scroll down and tap Add to Home Screen.",
      "Tap Add.",
    ],
    note: "On iOS and iPadOS 26 the site opens as a web app by default. If you see Open as Web App, leave it on. The home screen app has separate storage and may ask you to sign in again.",
  },
  {
    key: "android",
    title: "Android (Chrome)",
    steps: [
      "Open the Chrome menu (three dots).",
      "Tap Add to home screen or Install app.",
      "Confirm by tapping Add or Install.",
    ],
  },
  {
    key: "desktop",
    title: "Desktop browser",
    steps: [
      "Chrome or Edge: click the install icon in the address bar or choose Install from the browser menu. You can also use the Install app button above when it appears.",
      "Safari or Firefox: bookmark this page, or open it in Chrome or Edge to install. On macOS Safari you can also try File > Add to Dock.",
    ],
  },
];

const orderedDevices = computed(() => {
  if (!matchedDevice.value) {
    return devices;
  }

  const matched = devices.find((device) => device.key === matchedDevice.value);
  if (!matched) {
    return devices;
  }

  return [
    matched,
    ...devices.filter((device) => device.key !== matchedDevice.value),
  ];
});

onMounted(() => {
  matchedDevice.value = detectDevice(
    navigator.userAgent,
    navigator.platform,
    navigator.maxTouchPoints,
  );
});
</script>

<template>
  <div class="container p-3 mx-auto my-3 w-screen sm:w-auto">
    <h1 class="text-3xl font-bold">
      Add Basement of Stinkology to your home screen
    </h1>
    <p class="mt-2">
      Install the app to open it from your home screen without keeping a browser
      tab open.
    </p>

    <div v-if="installed" class="mt-6 flex flex-col gap-3">
      <div data-cy="already-installed" class="alert alert-info">
        This app is already installed. Open it from your home screen or app
        list.
      </div>
      <UiButtonLink to="/" data-cy="installed-home-link" variant="primary">
        Go to the app
      </UiButtonLink>
    </div>

    <div v-else class="mt-6 flex flex-col gap-4">
      <UiButton
        v-if="canInstall"
        type="button"
        data-cy="install-button"
        :disabled="isPrompting"
        variant="primary"
        class="self-start"
        @click="promptInstall"
      >
        Install app
      </UiButton>

      <div
        v-for="device in orderedDevices"
        :key="device.key"
        :data-cy="`install-device-${device.key}`"
        :data-matched="matchedDevice === device.key ? 'true' : 'false'"
        class="card card-border bg-base-100 shadow"
        :class="matchedDevice === device.key ? 'ring-2 ring-primary' : ''"
      >
        <div class="card-body">
          <h2 class="card-title flex flex-wrap items-center gap-2">
            <span>{{ device.title }}</span>
            <span
              v-if="matchedDevice === device.key"
              data-cy="matched-device-badge"
              class="badge badge-primary badge-sm"
            >
              Recommended for your device
            </span>
          </h2>
          <ol class="list-decimal pl-5 flex flex-col gap-1">
            <li v-for="step in device.steps" :key="step">{{ step }}</li>
          </ol>
          <p v-if="device.note" class="text-sm opacity-80 mt-1">
            {{ device.note }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
