# @deepseek-ai/dsh-client-connection

English | [中文](README.zh.md)

Wire consumer layer: the client plugin mounts `ctx.connection` with the shared API client, the Host-authored page `access`, derived `canManageHost` and `isLoopback` flags, observable generation-scoped `hostDescription`, and the single-consumer stream-loop starter. The browser carrier uses HTTP POST for unary and response operations and one downlink-only WebSocket each for `events.mux` and `events.host`; the in-process carrier satisfies the same abstraction. The Host half owns the single `/api` route and Fetch bridge, and reads the exact request's access from [`ctx.webAccess`](../../host/web-access/README.md). Native desktop methods (`host.pickDirectory`, `host.openPath`, `settings.openDocument`, `agentPreset.openDocument`) require `local`; configuration, credentials, model discovery, and non-desktop preset management accept `local` or `authenticated` and refuse `remote`. The model/preset catalogs and ordinary agent operations remain governed by the carrier trust fence. Each successful readiness handshake publishes `host.describe` before `onConnected`; generation loss and explicit stop clear it. The downlink boundary is documented in the [WebSocket downlink carrier Agent Note](../../../.agents/notes/implemented/architecture/2026-08-04-websocket-downlink-carrier.md).

## /api browser-trust fence

The node half guards every entry under `/api` before bridging or upgrading (`src/api-request-trust.ts`). An unauthenticated request must present a loopback Host or one matching `trustedHosts` (exact `host:port`, or any port for a port-less entry, WHATWG-normalized); an `authenticated` result from the global Web guard admits that exact request's public Host without adding a dynamic hostname to configuration. In all cases an attached `Origin` must equal the Host authority and `sec-fetch-site: cross-site` is refused. Non-canonical `trustedHosts` entries fail plugin load, HTTP failures answer 403 before RPC dispatch, and upgrade failures reject before a stream starts. `trustedHosts` remains a DNS-rebinding and deployment-authority fence, not authentication; authentication comes only from the request-scoped Web access provider. Decision records: [API browser trust](../../../.agents/notes/implemented/architecture/2026-07-28-api-browser-trust-boundary.md) and [authenticated Web access](../../../.agents/notes/implemented/architecture/2026-08-15-authenticated-web-access.md).

## `/api` WebSocket downlinks

`/api/events.mux` and `/api/events.host` each accept a WebSocket upgrade and send only the corresponding `ServerRequest` text messages to the browser; the client sends no application data over these sockets. If either socket ends, the current connection generation fails and rebuilds both streams; readiness still requires both sockets to be open and the `host.describe` HTTP call to succeed. Host teardown terminates both sockets, aborts their sources, and waits for source cleanup before returning. Ordinary network GETs to these paths return 426 with no SSE fallback; `toFetchHandler`'s SSE codec serves only the isomorphic in-process carrier.

## Model Experience

None, as the wire consumer layer moves already-composed messages between browser and host; nothing here reaches a model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

- **History resumes an unattached session** — opening history may create the host-side agent and add latency to the first open; there is no persistence-only read path.
- **The `/api` bridge buffers each request body in memory** — `maxRequestBodyBytes` (default 160 MiB, sized for the default 100 MiB aggregate image limit after base64 expansion plus envelope headroom) is therefore also the per-request resident bound; a streaming body path would be needed to lower it without shrinking the image limits.
