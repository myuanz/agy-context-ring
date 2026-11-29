---
name: context
description: Open the native Context side-pane panel to inspect live token usage, prompt cache status, and category breakdown for the current conversation. Use when the user runs /context or asks to open the context panel.
---

# Context panel

Open or guide the user to the **Context** side-pane panel (`agy-context-ring/context_panel`).

## Instructions

1. Check read-only whether the `agy-context-ring/context_panel` sidecar is active:
   - Look up `.sidecars["agy-context-ring/context_panel"].enabled == true` in `~/.gemini/config/config.json`, or
   - Check if `~/.gemini/antigravity/sidecar_data/agy-context-ring/context_panel/logs/sidecar.log` exists and is non-empty.
2. **If active**, output the one-click pill on its own line:
   `[Context](sidecar://agy-context-ring/context_panel/)`
   Tell the user they can open it by clicking the context ring next to the model selector or from the `+` button (`Ctrl+T` / `Cmd+T`) in the side panel.
3. **If not yet enabled**, do not output a `sidecar://agy-context-ring/context_panel/` link. Instead, provide:
   - `[Context Ring](customization://agy-context-ring)`
   - `[Open Sidecars Dashboard](sidecar://dashboard)`
   Tell them to turn on the **Context** sidecar once so it appears in the side panel `+` menu at zero token cost.
