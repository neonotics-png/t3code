import { cn } from "~/lib/utils";

import {
  resolveEnvironmentMarkerColor,
  resolveEnvironmentMarkerLabel,
} from "./EnvironmentMarker.logic";

export function EnvironmentMarker(props: {
  environmentId: string;
  environmentLabel: string | null;
  isCurrentEnvironment: boolean;
  compact?: boolean;
  className?: string;
}) {
  const label = resolveEnvironmentMarkerLabel(props.environmentLabel, props.isCurrentEnvironment);
  const color = resolveEnvironmentMarkerColor(props.environmentId);

  return (
    <span
      role="img"
      aria-label={`Machine: ${label}`}
      title={`Machine: ${label}`}
      data-environment-marker={props.environmentId}
      className={cn(
        "inline-flex min-w-0 shrink-0 items-center gap-1.5 text-xs text-secondary-label",
        props.className,
      )}
    >
      <span
        aria-hidden
        className="size-2 shrink-0 rounded-full ring-1 ring-black/10 ring-inset dark:ring-white/20"
        style={{ backgroundColor: color }}
      />
      {props.compact ? null : <span className="max-w-24 truncate">{label}</span>}
    </span>
  );
}
