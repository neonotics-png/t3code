#!/usr/bin/env node
// @effect-diagnostics nodeBuiltinImport:off - Build bootstrap writes its stamp before an Effect runtime exists.

import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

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
    NodeURL.fileURLToPath(new URL("../apps/desktop/dist-electron", import.meta.url));
  const stampPath = NodePath.join(outputDirectory, DESKTOP_BUILD_VARIANT_STAMP_FILE);
  await NodeFSP.writeFile(stampPath, encodeDesktopBuildVariantStamp(variant), "utf8");
  return { stampPath, variant };
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === NodeURL.pathToFileURL(entryPath).href) {
  await writeDesktopBuildVariantStamp();
}
