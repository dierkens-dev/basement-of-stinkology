import { onMounted, ref, type Ref } from "vue";

const installed = ref(false);
let initialized = false;
let listenerBound = false;

export function isInstalledMode(): boolean {
  if (!import.meta.client) {
    return false;
  }

  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true
  );
}

export function useInstalledMode(): { installed: Ref<boolean> } {
  onMounted(() => {
    if (!initialized) {
      installed.value = isInstalledMode();
      initialized = true;
    }

    if (!listenerBound) {
      window.addEventListener("appinstalled", () => {
        installed.value = true;
      });
      listenerBound = true;
    }
  });

  return { installed };
}
