# @deepseek-ai/dsh-client-ui-directory-picker-native

English | [中文](README.zh.md)

Native directory-picker renderer provider. It registers a `native` renderer with [`ctx.directoryFlows`](../ui-directory-picker/README.md); the adaptive owner selects it only for a `local` page. The renderless flow answers each `open` request by driving the Host OS chooser through `ctx.workspaces.pickDirectory()`, then reports exactly one outcome — a picked path, cancellation, or failure — through the owner conversation. The OS capability belongs to [`dsh-host-directory-picker-native`](../../host/directory-picker-native/README.md).

The occupant arms once per rising `open` edge, so re-renders — including an adoption that keeps `open` true while `busy` — never launch a second chooser, and the owner withdrawing `open` re-arms the next request. Settlements ride a ref so the answer reaches the owner's latest handlers rather than the ones captured when the chooser opened. An unmount discards the settlement: the wire carries no per-request abort, so the Host chooser survives until answered and its answer lands nowhere.

The node half is an empty `apply`: it exists so the plugin appears in the host cordis.yml and Loader, while the browser half ships through `exports["./client"]` and is discovered through the `dsh.client` manifest declaration.

## Model Experience

None, as the directory chooser is browser chrome; nothing here reaches a model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

- **No cancellation of an open chooser** — the wire has no per-request abort, so a chooser already on the host display cannot be closed from the browser; a discarded settlement is simply ignored.
- **Local Host carriers only** — an OS dialog opens on the machine running the Host, so in-process and remote-browser deployments need the `-browse` composition instead. Platform failures surface through the owner's retryable folder dialog.
