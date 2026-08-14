# @deepseek-ai/dsh-host-directory-picker-auto

English | [中文](README.zh.md)

The **adaptive provider composition** of the [directory-picker seam](../directory-picker/README.md): a node-half-only plugin that mounts the browse Host capability and client renderer for every Web process, then additionally mounts the native pair when one boot-time sample says the Host can display an OS chooser. Each package is a real Loader entry in the in-memory root tree, so client modules are discovered normally and unloading this plugin removes every mounted provider after its fiber quiesces. The root tree's `write()` is a no-op, so these derived entries are never persisted to a config file.

Resolution is one pure boot-time sample (`resolveDirectoryPickerBackend`), exported for reuse. Native eligibility requires every launch/display signal that the operator can see the host display and the backend can serve it: no SSH launch (`SSH_CONNECTION`/`SSH_TTY` unset or blank), and a servable display session — assumed on darwin/win32; on linux `DISPLAY`/`WAYLAND_DISPLAY` plus a zenity or kdialog binary on `PATH`; never on other platforms. Network binding does not participate because the browser's adaptive owner selects native only for a page whose global Web access is `local`; authenticated or otherwise remote pages use browse even when the same process also has native available. Anything ambiguous mounts browse alone. Pinning provider availability is a composition choice: mount the desired Host and client provider packages directly instead of this plugin.

## Model Experience

None, as the chooser only composes the GUI host's directory selection; nothing here reaches a model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

- **Detection infers operator location from launch context, which no launch-side signal can prove** — a tmux session detached from its SSH launch loses the `SSH_*` markers; a Darwin process outside an Aqua session still counts as displayed; and a workstation-local launch later reached through `ssh -L` arrives from `127.0.0.1`, resolves `native`, and opens the chooser on the unattended workstation. A wrong `native` choice degrades to the backend's existing retryable failure dialog, and composing `-browse` directly selects the safe interaction for such deployments.
- **The Linux chooser probe reads `PATH` only** — a zenity/kdialog reachable some other way (shell alias, non-PATH install) still resolves `browse`; installing either binary on `PATH` restores `native` eligibility at the next boot.
- **Native availability is sampled only at boot** — display-session or executable changes require a restart; page-local versus remote selection remains per request.
