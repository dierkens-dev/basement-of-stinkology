import { computed, shallowRef, type ComputedRef } from "vue";

export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const deferredPrompt = shallowRef<BeforeInstallPromptEvent | null>(null);

export function setInstallPrompt(event: BeforeInstallPromptEvent | null): void {
  deferredPrompt.value = event;
}

export function useInstallPrompt(): {
  canInstall: ComputedRef<boolean>;
  promptInstall: () => Promise<void>;
} {
  const canInstall = computed(() => deferredPrompt.value !== null);

  async function promptInstall() {
    const event = deferredPrompt.value;
    if (!event) {
      return;
    }

    await event.prompt();
    await event.userChoice;
    deferredPrompt.value = null;
  }

  return { canInstall, promptInstall };
}
