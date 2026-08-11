export type DesktopBuildVariant = "standard" | "side";

export function resolveDesktopBuildVariant(value: string | undefined): DesktopBuildVariant {
  return value?.trim().toLowerCase() === "side" ? "side" : "standard";
}

export function resolveDesktopLinuxWmClass(
  variant: DesktopBuildVariant,
  isDevelopment: boolean,
): string {
  if (variant === "side") {
    return isDevelopment ? "t3code-side-dev" : "t3code-side";
  }
  return isDevelopment ? "t3code-dev" : "t3code";
}

declare const __T3CODE_DESKTOP_BUILD_VARIANT__: string | undefined;

export const desktopBuildVariant = resolveDesktopBuildVariant(
  typeof __T3CODE_DESKTOP_BUILD_VARIANT__ === "undefined"
    ? undefined
    : __T3CODE_DESKTOP_BUILD_VARIANT__,
);
