#!/usr/bin/env bash
# Backward-compat entrypoint. The canonical driver is now scripts/ralph.sh.
# This wrapper exists so existing muscle-memory (`bash loop.sh`) still works.
exec bash "$(dirname "$0")/scripts/ralph.sh" "$@"
