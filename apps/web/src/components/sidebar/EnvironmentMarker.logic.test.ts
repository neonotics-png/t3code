import { describe, expect, it } from "vite-plus/test";

import {
  buildEnvironmentMarkerColorMenuItem,
  resolveEnvironmentMarkerColor,
  resolveEnvironmentMarkerColorMenuSelection,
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

  it("builds a machine color menu with the current choice marked", () => {
    const menu = buildEnvironmentMarkerColorMenuItem({
      environmentLabel: "Mac Studio",
      selectedColor: "#3b82f6",
    });

    expect(menu.label).toBe("Machine color (Mac Studio)");
    expect(menu.children?.find((item) => item.id === "environment-color:blue")?.label).toContain(
      "✓",
    );
    expect(
      menu.children?.find((item) => item.id === "environment-color:automatic")?.label,
    ).not.toContain("✓");
  });

  it("resolves preset and automatic menu choices", () => {
    expect(resolveEnvironmentMarkerColorMenuSelection("environment-color:purple")).toEqual({
      color: "#a855f7",
    });
    expect(resolveEnvironmentMarkerColorMenuSelection("environment-color:automatic")).toEqual({
      color: null,
    });
    expect(resolveEnvironmentMarkerColorMenuSelection("delete")).toBeNull();
  });
});
