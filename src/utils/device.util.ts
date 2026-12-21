export type DeviceKey = "iphone" | "ipad" | "android" | "desktop";

export function detectDevice(
  userAgent: string,
  platform: string,
  maxTouchPoints: number,
): DeviceKey | null {
  if (
    /iPad/i.test(userAgent) ||
    (platform === "MacIntel" && maxTouchPoints > 1)
  ) {
    return "ipad";
  }

  if (/iPhone|iPod/i.test(userAgent)) {
    return "iphone";
  }

  if (/Android/i.test(userAgent)) {
    return "android";
  }

  if (/(Windows NT|Macintosh|X11|CrOS)/i.test(userAgent)) {
    return "desktop";
  }

  return null;
}
