import type { ContextMenuItem } from "@t3tools/contracts";

export const ENVIRONMENT_MARKER_COLOR_OPTIONS = [
  { id: "red", label: "Red", swatch: "🔴", color: "#ef4444" },
  { id: "orange", label: "Orange", swatch: "🟠", color: "#f97316" },
  { id: "yellow", label: "Yellow", swatch: "🟡", color: "#eab308" },
  { id: "green", label: "Green", swatch: "🟢", color: "#22c55e" },
  { id: "teal", label: "Teal", swatch: "🩵", color: "#14b8a6" },
  { id: "blue", label: "Blue", swatch: "🔵", color: "#3b82f6" },
  { id: "purple", label: "Purple", swatch: "🟣", color: "#a855f7" },
  { id: "pink", label: "Pink", swatch: "🩷", color: "#ec4899" },
] as const;

const ENVIRONMENT_COLOR_MENU_PREFIX = "environment-color:";

export type EnvironmentMarkerColorMenuId =
  | `${typeof ENVIRONMENT_COLOR_MENU_PREFIX}automatic`
  | `${typeof ENVIRONMENT_COLOR_MENU_PREFIX}${(typeof ENVIRONMENT_MARKER_COLOR_OPTIONS)[number]["id"]}`;

export interface EnvironmentMarkerColorMenuSelection {
  readonly color: string | null;
}

export function resolveEnvironmentMarkerColor(environmentId: string): string {
  let hash = 2_166_136_261;
  for (let index = 0; index < environmentId.length; index += 1) {
    hash ^= environmentId.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return (
    ENVIRONMENT_MARKER_COLOR_OPTIONS[(hash >>> 0) % ENVIRONMENT_MARKER_COLOR_OPTIONS.length]
      ?.color ?? "#3b82f6"
  );
}

export function resolveEnvironmentMarkerLabel(
  environmentLabel: string | null,
  isCurrentEnvironment: boolean,
): string {
  const normalized = environmentLabel?.trim();
  if (normalized) return normalized;
  return isCurrentEnvironment ? "This Mac" : "Remote";
}

export function buildEnvironmentMarkerColorMenuItem(input: {
  environmentLabel: string;
  selectedColor: string | null;
}): ContextMenuItem<EnvironmentMarkerColorMenuId> {
  const normalizedSelectedColor = input.selectedColor?.toLowerCase() ?? null;
  const selectedPrefix = (selected: boolean) => (selected ? "✓ " : "");
  return {
    id: `${ENVIRONMENT_COLOR_MENU_PREFIX}automatic`,
    label: `Machine color (${input.environmentLabel})`,
    children: [
      {
        id: `${ENVIRONMENT_COLOR_MENU_PREFIX}automatic`,
        label: `${selectedPrefix(normalizedSelectedColor === null)}Automatic`,
      },
      ...ENVIRONMENT_MARKER_COLOR_OPTIONS.map((option) => ({
        id: `${ENVIRONMENT_COLOR_MENU_PREFIX}${option.id}` as const,
        label: `${selectedPrefix(normalizedSelectedColor === option.color)}${option.swatch} ${option.label}`,
      })),
    ],
  };
}

export function resolveEnvironmentMarkerColorMenuSelection(
  actionId: string | null,
): EnvironmentMarkerColorMenuSelection | null {
  if (actionId === `${ENVIRONMENT_COLOR_MENU_PREFIX}automatic`) {
    return { color: null };
  }
  const option = ENVIRONMENT_MARKER_COLOR_OPTIONS.find(
    (candidate) => actionId === `${ENVIRONMENT_COLOR_MENU_PREFIX}${candidate.id}`,
  );
  return option ? { color: option.color } : null;
}
