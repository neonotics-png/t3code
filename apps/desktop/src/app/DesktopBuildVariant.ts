export type DesktopBuildVariant = "standard" | "side";

export function resolveDesktopBuildVariant(value: string | undefined): DesktopBuildVariant {
  return value?.trim().toLowerCase() === "side" ? "side" : "standard";
}

declare const __T3CODE_DESKTOP_BUILD_VARIANT__: string | undefined;

export const desktopBuildVariant = resolveDesktopBuildVariant(
  typeof __T3CODE_DESKTOP_BUILD_VARIANT__ === "undefined"
    ? undefined
    : __T3CODE_DESKTOP_BUILD_VARIANT__,
);
