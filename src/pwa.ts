export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return
  if (!("serviceWorker" in navigator)) return
  const base = import.meta.env.BASE_URL
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {
      // The app still works online if registration is blocked.
    })
  })
}
