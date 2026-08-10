import { cn } from "~/lib/utils";
import { useUiStateStore } from "~/uiStateStore";

import {
  resolveEnvironmentMarkerColor,
  resolveEnvironmentMarkerLabel,
} from "./EnvironmentMarker.logic";

export function EnvironmentMarker(props: {
  environmentId: string;
  environmentLabel: string | null;
  isCurrentEnvironment: boolean;
  compact?: boolean;
  showSwatch?: boolean;
  className?: string;
}) {
  const label = resolveEnvironmentMarkerLabel(props.environmentLabel, props.isCurrentEnvironment);
  const selectedColor = useUiStateStore(
    (state) => state.environmentMarkerColorById[props.environmentId] ?? null,
  );
  const color = selectedColor ?? resolveEnvironmentMarkerColor(props.environmentId);
  const description = `Machine: ${label}. Right-click a thread to change its machine color.`;

  return (
    <span
      role="img"
      aria-label={description}
      title={description}
      data-environment-marker={props.environmentId}
      data-environment-color={color}
      className={cn(
        "inline-flex min-w-0 shrink-0 items-center gap-1.5 text-xs text-secondary-label",
        props.className,
      )}
    >
      {props.showSwatch === false ? null : (
        <span
          aria-hidden
          className="size-2.5 shrink-0 rounded-full ring-1 ring-black/10 ring-inset dark:ring-white/20"
          style={{ backgroundColor: color }}
        />
      )}
      {props.compact ? null : <span className="max-w-24 truncate">{label}</span>}
    </span>
  );
}
