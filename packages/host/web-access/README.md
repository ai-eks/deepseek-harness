# @deepseek-ai/dsh-host-web-access

English | [中文](README.zh.md)

Global Web-request access seam between [`dsh-host-webserver`](../webserver/README.md), one authentication provider, and route consumers. `WebAccess` (`ctx.webAccess`) claims the webserver's single request-guard seat, classifies every HTTP request and WebSocket upgrade before route matching, and records the granted `WebAccessLevel` on the exact Node `IncomingMessage`. A request is `local` only when both its requested Host and TCP peer are loopback; a non-loopback request is `authenticated` when the registered `WebAccessAuthenticator` grants it, otherwise it is `remote` when no authenticator is installed. An authenticator may instead return a complete Fetch `Response`, which the guard sends before any current or future route runs. Only one authenticator may register because one request cannot carry two independent login identities.

`level(request)` exposes the server-authored result to Host consumers such as [`dsh-client-connection`](../../client/connection/README.md). The service also adds a request-aware index transform that sets `window.__DSH_WEB_ACCESS__` to `local`, `authenticated`, or `remote`; the browser connection validates that value before other client plugins use `access`, `canManageHost`, or `isLoopback`. The result is request-scoped rather than inferred from the page hostname: a Cloudflare Tunnel may connect to the WebServer from loopback while preserving a public Host, and that request must still pass authentication.

The seam owns admission order and access identity, not a login scheme. Authentication plugins own passwords, cookies, redirects, and session lifetime through `registerAuthenticator()`. The webserver owns neither that policy nor TLS. With no authentication provider, remote requests retain the deployment's existing behavior and are marked `remote`; individual consumers may still restrict sensitive operations.

## Model Experience

None, as Web access controls browser-to-Host transport; nothing here reaches a model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

- **One authenticator per WebServer** — composing independent authentication providers fails at load; federating identities requires one provider that owns the combined policy.
- **No TLS or authentication provider is bundled here** — a public deployment composes both an HTTPS transport and an authenticator plugin.
