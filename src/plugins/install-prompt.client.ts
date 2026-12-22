import {
  setInstallPrompt,
  type BeforeInstallPromptEvent,
} from "~/composables/useInstallPrompt";

export default defineNuxtPlugin(() => {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    setInstallPrompt(event as BeforeInstallPromptEvent);
  });

  window.addEventListener("appinstalled", () => {
    setInstallPrompt(null);
  });
});
