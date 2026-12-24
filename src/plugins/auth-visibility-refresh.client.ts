export default defineNuxtPlugin(() => {
  const { data, getSession } = useAuth();

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && !data.value) {
      void getSession();
    }
  });
});
