/**
 * Keeps the class "dark" on `root` in step with the system's colour scheme, now and whenever it changes. Returns a
 * function that stops following.
 *
 * The Shell owns the theme and calls this once at start-up; a federated Mini App never does. Operations' standalone
 * development entry calls it too, so the app looks the same outside the Shell.
 */
export function followSystemColorScheme(
  root: HTMLElement = document.documentElement,
  query: MediaQueryList = window.matchMedia("(prefers-color-scheme: dark)"),
): () => void {
  const apply = () => {
    root.classList.toggle("dark", query.matches);
  };
  apply();
  query.addEventListener("change", apply);
  return () => {
    query.removeEventListener("change", apply);
  };
}
