# @deepseek-ai/dsh-client-ui-directory-picker

English | [中文](README.zh.md)

Adaptive browser owner for ui-workspace's two single directory-flow slots. The plugin provides `ctx.directoryFlows`, a registry with one renderer per `native` or `browse` interaction, then occupies both slots exactly once. Provider packages register renderers without claiming the slots themselves, so both interactions can coexist in one client composition. The owner selects from the Host-authored page access on `ctx.connection`: a `local` page prefers the native OS chooser and falls back to browse when native is unavailable; `authenticated` and `remote` pages use browse and never invoke Host desktop UI. Registry changes are observable, so Loader activation, disposal, and HMR update the available interaction without replacing the slot owner.

The matching Host capability registry lives in [`dsh-host-directory-picker`](../../host/directory-picker/README.md). [`dsh-host-directory-picker-auto`](../../host/directory-picker-auto/README.md) mounts browse on every host and adds native when the launch environment can display it; the Web bundle composes this adaptive client owner beside those providers.

## Model Experience

None, as directory selection is browser chrome; nothing here reaches a model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

- **Two interaction kinds** — the client registry currently recognizes `native` and `browse`; a new Host capability kind also needs a client-selection rule here.
