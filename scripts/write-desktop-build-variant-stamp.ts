#!/usr/bin/env node

import * as NodeFs from "node:fs/promises";
import * as NodePath from "node:path";
import * as NodeUrl from "node:url";

import {
  resolveDesktopBuildVariant,
  type DesktopBuildVariant,
} from "../apps/desktop/src/app/DesktopBuildVariant.ts";

export const DESKTOP_BUILD_VARIANT_STAMP_FILE = "desktop-build-variant.json";

export function encodeDesktopBuildVariantStamp(variant: DesktopBuildVariant): string {
  return `${JSON.stringify({ variant })}\n`;
}

export async function writeDesktopBuildVariantStamp(input?: {
  readonly outputDirectory?: string;
  readonly variant?: string;
}): Promise<{ readonly stampPath: string; readonly variant: DesktopBuildVariant }> {
  const variant = resolveDesktopBuildVariant(input?.variant ?? process.env.T3CODE_DESKTOP_VARIANT);
  const outputDirectory =
    input?.outputDirectory ??
    NodeUrl.fileURLToPath(new URL("../apps/desktop/dist-electron", import.meta.url));
  const stampPath = NodePath.join(outputDirectory, DESKTOP_BUILD_VARIANT_STAMP_FILE);
  await NodeFs.writeFile(stampPath, encodeDesktopBuildVariantStamp(variant), "utf8");
  return { stampPath, variant };
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === NodeUrl.pathToFileURL(entryPath).href) {
  await writeDesktopBuildVariantStamp();
}
