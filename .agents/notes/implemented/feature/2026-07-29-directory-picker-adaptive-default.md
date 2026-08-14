# Agent Note: Adaptive default for the directory-picker interaction

Status: implemented

English | [中文](2026-07-29-directory-picker-adaptive-default.zh.md)

## Problem

The [directory-picker seam](../architecture/2026-07-28-directory-picker-capability-seam.md) made the interaction a `cordis.yml` swap point, but the shipped composition still had to pin one backend: `-browse` everywhere meant a local operator never got the OS chooser, `-native` everywhere breaks every remote deployment. Provider availability depends on launch and display facts only the running host knows, while interaction choice depends on each page's access, so no single static provider row is correct for all deployments.

## Decision

A Host composition package, **`dsh-host-directory-picker-auto`**, owns no picking code and no UI. Its `apply` samples the Host facts exactly once at boot — `SSH_CONNECTION`/`SSH_TTY`, platform, `DISPLAY`/`WAYLAND_DISPLAY`, and a `PATH` probe for a Linux chooser binary (zenity/kdialog) — and resolves native viability through one exported pure function. It always mounts the browse Host provider and client renderer, then additionally mounts the native pair when every attended-and-servable signal holds: no SSH markers and a display session the native provider can drive — assumed on darwin/win32, requiring `DISPLAY`/`WAYLAND_DISPLAY` plus a chooser binary on linux, and never true elsewhere. Network binding does not participate because the client owner gates native interaction to a direct-loopback page. Each face is a Loader entry in the **in-memory root tree**; the effect disposer removes every entry in reverse order and joins its teardown, including partial-start rollback.

`dsh-client-ui-directory-picker` owns ui-workspace's two single slots and a renderer registry. Native and browse client packages register one renderer per kind; the owner selects native only for a page whose server-authored Web access is `local`, falls back to browse when native is absent, and selects browse for `authenticated` or `remote` pages ([request-scoped Web access](../architecture/2026-08-15-authenticated-web-access.md)). Provider availability is still a boot fact, while interaction selection is now a page fact. Entry-level mounting remains load-bearing: the client module table reconciles Loader entries reactively over `internal/plugin`, so each client renderer is discovered exactly as a config row would be. Root-tree targeting matters because its `write()` is a no-op, so the resolved rows cannot persist into `cordis.yml`.

## Alternatives considered

- **Boot-glue resolution in `AppCLIEntry`** (ship both rows with static `disabled`, patch `disabled` from a `--directory-picker=auto|native|browse` flag). Works — `PatchOptions` patches metadata, and the modules scan skips disabled rows — but leaves the decision app-private where every future composition re-implements it; the chooser plugin gives any `cordis.yml` the same one-row adaptivity. Reintroduce the flag only when a deployment needs to *force* a backend without editing its yml.
- **One merged provider branching per call** (try `pick`, then fall back to browse on `directory-picker-unavailable`). Rejected: it pays a doomed RPC on every remote open and entangles two irreducible interactions. The renderer registry selects an available flow before either provider call.
- **Advertise only the Host's available picker kind.** Rejected: availability does not identify which page may control the Host display. A process reached both locally and through a tunnel can provide both kinds; request-scoped Web access supplies the missing page fact.
- **Infer locality from the picker RPC's TCP peer.** Rejected: a local tunnel agent connects from loopback for a remote browser. The access service classifies the original public Host and authenticates the exact request before the picker chooses a renderer.

## Consequences

- The shipped web GUI adapts out of the box: a direct local page uses the OS chooser when the Host display is viable; authenticated public and other remote pages use the in-app browser. An all-interfaces process may mount both providers because page access prevents remote callers from selecting native. SSH, headless Hosts, unsupported platforms, and Linux without a chooser binary mount browse only.
- The composition mounts providers and renderers by runtime strings (`BACKEND_PACKAGES` and `SURFACE_PACKAGES`), which yml-row scanning cannot see; `verify-cordis-config` therefore requires every app mounting `-auto` to declare all four packages. Keyless CI cannot hide a missing native or client dependency.
- One Host viability resolution per boot keeps each registered capability stable. Page selection observes the fixed request access and renderer-registry revisions without probing a provider.
- Duplicate ownership fails loud per Host capability kind and per client renderer kind; only the adaptive package occupies the ui-workspace slots.
- The Host and Client typecheck aggregates reference the provider projects needed by the real-composition tests without importing client runtime values into the Host program.
