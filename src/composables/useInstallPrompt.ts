import { computed, ref, shallowRef, type ComputedRef, type Ref } from "vue";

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
  isPrompting: Ref<boolean>;
  promptInstall: () => Promise<void>;
} {
  const canInstall = computed(() => deferredPrompt.value !== null);
  const isPrompting = ref(false);

  async function promptInstall() {
    if (isPrompting.value || !deferredPrompt.value) {
      return;
    }

    const event = deferredPrompt.value;
    isPrompting.value = true;

    try {
      await event.prompt();
      await event.userChoice;
    } catch {
      // A stale or rejected prompt is spent; clear it so the button recovers.
    } finally {
      if (deferredPrompt.value === event) {
        deferredPrompt.value = null;
      }
      isPrompting.value = false;
    }
  }

  return { canInstall, isPrompting, promptInstall };
}
