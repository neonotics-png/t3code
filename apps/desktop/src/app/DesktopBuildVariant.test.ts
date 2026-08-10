import { assert, it } from "@effect/vitest";

import { resolveDesktopBuildVariant } from "./DesktopBuildVariant.ts";

it("resolves the opt-in Side desktop build variant", () => {
  assert.equal(resolveDesktopBuildVariant(undefined), "standard");
  assert.equal(resolveDesktopBuildVariant(""), "standard");
  assert.equal(resolveDesktopBuildVariant("nightly"), "standard");
  assert.equal(resolveDesktopBuildVariant(" SIDE "), "side");
});
