#!/bin/zsh

# Installs one already-built macOS app exactly once. Start it with nohup when
# the target app is hosting the session that launches it. Do not register this
# through launchd: a kept-alive submitted job can repeat the installation.

set -euo pipefail

if (( $# < 4 || $# > 5 )); then
  print -u2 "usage: $0 STAGED_APP TARGET_APP BUNDLE_ID EXPECTED_VERSION [DELAY_SECONDS]"
  exit 64
fi

staged_app="$1"
target_app="$2"
expected_bundle_id="$3"
expected_version="$4"
delay_seconds="${5:-0}"

if [[ ! -d "$staged_app" || "$staged_app" != *.app ]]; then
  print -u2 "staged app does not exist or is not an .app bundle: $staged_app"
  exit 66
fi
if [[ "$target_app" != /*.app || "$staged_app" == "$target_app" ]]; then
  print -u2 "target must be a different absolute .app path: $target_app"
  exit 64
fi
if [[ "$delay_seconds" != <-> ]]; then
  print -u2 "delay must be a non-negative integer: $delay_seconds"
  exit 64
fi

staged_info="$staged_app/Contents/Info.plist"
if [[ ! -f "$staged_info" ]]; then
  print -u2 "staged app has no Info.plist: $staged_info"
  exit 66
fi

staged_bundle_id="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$staged_info")"
staged_version="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$staged_info")"
if [[ "$staged_bundle_id" != "$expected_bundle_id" || "$staged_version" != "$expected_version" ]]; then
  print -u2 "staged app identity mismatch: bundle=$staged_bundle_id version=$staged_version"
  exit 65
fi
codesign --verify --deep --strict "$staged_app"

sleep "$delay_seconds"

lock_dir="${target_app}.update-lock"
if ! mkdir "$lock_dir" 2>/dev/null; then
  print -u2 "another update is already installing $target_app"
  exit 75
fi
release_lock() {
  rmdir "$lock_dir" 2>/dev/null || true
}
trap release_lock EXIT

resolve_target_pid() {
  local target_asn
  local pid_info
  target_asn="$(lsappinfo find "bundleID=$expected_bundle_id" 2>/dev/null || true)"
  if [[ -z "$target_asn" ]]; then
    return 1
  fi
  pid_info="$(lsappinfo info -only pid "$target_asn" 2>/dev/null || true)"
  if [[ "$pid_info" =~ '"pid"=([0-9]+)' ]]; then
    print -r -- "${match[1]}"
    return 0
  fi
  return 1
}

target_pid="$(resolve_target_pid || true)"
if [[ -n "$target_pid" ]]; then
  target_command="$(ps -p "$target_pid" -o command= 2>/dev/null || true)"
  if [[ "$target_command" != "$target_app/Contents/MacOS/"* ]]; then
    print -u2 "LaunchServices resolved an unexpected process for $expected_bundle_id"
    exit 75
  fi
fi

if [[ -n "$target_pid" ]]; then
  kill -TERM "$target_pid"
  for _attempt in {1..40}; do
    if ! kill -0 "$target_pid" 2>/dev/null; then
      break
    fi
    sleep 0.25
  done
  if kill -0 "$target_pid" 2>/dev/null; then
    print -u2 "target app did not quit; update was not installed"
    exit 75
  fi
fi

replacement_pid="$(resolve_target_pid || true)"
if [[ -n "$replacement_pid" && "$replacement_pid" != "$target_pid" ]]; then
  print -u2 "target app relaunched while preparing the update; update was not installed"
  exit 75
fi

trash_root="${T3_INSTALLER_TRASH_ROOT:-/Users/$(id -un)/.Trash}"
mkdir -p "$trash_root"
backup_app=""
rollback_started=false

rollback() {
  local failure_status="${1:-$?}"
  if [[ "$rollback_started" == true ]]; then
    exit "$failure_status"
  fi
  rollback_started=true
  trap - ERR INT TERM HUP
  local rollback_failed=false
  if [[ -e "$target_app" ]]; then
    local failed_app="$trash_root/${target_app:t:r}.failed-$(date +%Y%m%d-%H%M%S)-$$.app"
    if ! mv "$target_app" "$failed_app"; then
      rollback_failed=true
    fi
  fi
  if [[ -n "$backup_app" && -e "$backup_app" ]]; then
    if [[ -e "$target_app" ]] || ! mv "$backup_app" "$target_app"; then
      rollback_failed=true
    fi
  fi
  if [[ "$rollback_failed" == true && -z "$backup_app" ]]; then
    print -u2 "installation failed and rollback could not remove the incomplete app at $target_app"
    exit 70
  fi
  if [[ "$rollback_failed" == true || ( -n "$backup_app" && ! -e "$target_app" ) ]]; then
    print -u2 "installation failed and rollback could not restore the previous app; backup preserved at $backup_app"
    exit 70
  fi
  if [[ -n "$backup_app" ]]; then
    open "$target_app" || true
    print -u2 "installation failed; the previous app was restored"
  else
    print -u2 "installation failed; no previous app needed restoration"
  fi
  exit "$failure_status"
}
trap 'rollback $?' ERR
trap 'rollback 130' INT
trap 'rollback 143' TERM
trap 'rollback 129' HUP

if [[ -e "$target_app" ]]; then
  backup_app="$trash_root/${target_app:t:r}.backup-$(date +%Y%m%d-%H%M%S)-$$.app"
  mv "$target_app" "$backup_app"
fi

mkdir -p "${target_app:h}"
ditto "$staged_app" "$target_app"
codesign --verify --deep --strict "$target_app"

installed_info="$target_app/Contents/Info.plist"
installed_bundle_id="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$installed_info")"
installed_version="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$installed_info")"
if [[ "$installed_bundle_id" != "$expected_bundle_id" || "$installed_version" != "$expected_version" ]]; then
  false
fi

trap - ERR INT TERM HUP
if open "$target_app"; then
  print "installed $target_app ($installed_version) and opened it once"
else
  print -u2 "installed $target_app ($installed_version), but could not open it"
fi
