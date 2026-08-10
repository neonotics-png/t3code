import type { EnvironmentId } from "@t3tools/contracts";

import { cn } from "~/lib/utils";
import { useUiStateStore } from "~/uiStateStore";

import { ProjectFavicon } from "../ProjectFavicon";
import { resolveEnvironmentMarkerColor } from "./EnvironmentMarker.logic";

export function EnvironmentProjectIdentity(props: {
  environmentId: EnvironmentId;
  cwd: string;
  faviconPath?: string | null | undefined;
  label: string;
  className?: string;
  iconClassName?: string;
  labelClassName?: string;
}) {
  const selectedColor = useUiStateStore(
    (state) => state.environmentMarkerColorById[props.environmentId] ?? null,
  );
  const color = selectedColor ?? resolveEnvironmentMarkerColor(props.environmentId);

  return (
    <span
      data-environment-project-identity={props.environmentId}
      data-environment-color={color}
      className={cn("inline-flex min-w-0 items-center gap-2", props.className)}
      style={{ color }}
    >
      <ProjectFavicon
        environmentId={props.environmentId}
        cwd={props.cwd}
        faviconPath={props.faviconPath}
        className={props.iconClassName}
        fallbackColor={color}
      />
      <span className={cn("min-w-0 truncate text-current", props.labelClassName)}>
        {props.label}
      </span>
    </span>
  );
}
