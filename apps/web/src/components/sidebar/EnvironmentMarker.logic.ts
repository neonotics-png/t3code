const ENVIRONMENT_MARKER_COLORS = [
  "#e11d48",
  "#d97706",
  "#65a30d",
  "#0d9488",
  "#0891b2",
  "#4f46e5",
  "#9333ea",
  "#db2777",
] as const;

export function resolveEnvironmentMarkerColor(environmentId: string): string {
  let hash = 2_166_136_261;
  for (let index = 0; index < environmentId.length; index += 1) {
    hash ^= environmentId.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return ENVIRONMENT_MARKER_COLORS[(hash >>> 0) % ENVIRONMENT_MARKER_COLORS.length] ?? "#0891b2";
}

export function resolveEnvironmentMarkerLabel(
  environmentLabel: string | null,
  isCurrentEnvironment: boolean,
): string {
  const normalized = environmentLabel?.trim();
  if (normalized) return normalized;
  return isCurrentEnvironment ? "This Mac" : "Remote";
}
