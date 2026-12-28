/** iOS only offers web push once the app is on the Home Screen. */
export function isIosBrowserTab(): boolean {
  if (typeof window === "undefined" || !/iPad|iPhone|iPod/i.test(navigator.userAgent)) return false;
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return !standalone;
}
