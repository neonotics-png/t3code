import { describe, expect, it } from "vite-plus/test";

import {
  resolveEnvironmentMarkerColor,
  resolveEnvironmentMarkerLabel,
} from "./EnvironmentMarker.logic";

describe("environment markers", () => {
  it("assigns a stable color from the environment id", () => {
    expect(resolveEnvironmentMarkerColor("environment-local")).toBe(
      resolveEnvironmentMarkerColor("environment-local"),
    );
    expect(resolveEnvironmentMarkerColor("environment-local")).toMatch(/^#[0-9a-f]{6}$/u);
  });

  it("uses the machine label with useful fallbacks", () => {
    expect(resolveEnvironmentMarkerLabel(" Mac Studio ", true)).toBe("Mac Studio");
    expect(resolveEnvironmentMarkerLabel(null, true)).toBe("This Mac");
    expect(resolveEnvironmentMarkerLabel(null, false)).toBe("Remote");
  });
});
