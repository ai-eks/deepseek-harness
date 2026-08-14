# HTTP Server

English | [中文](web-server.zh.md)

[dsh-host-webserver](../../packages/host/webserver) is the browser HTTP carrier for the GUI host: a single `node:http` plugin providing `ctx.webServer`, one global request-guard seat, named HTTP and upgrade route registries, request-aware index.html transforms, and one fallback handler. It is not part of the agent loop and knows no harness concepts; other plugins register every feature route, including the `/api` bridge, plugin bundles, and the HMR event stream ([layering note](../../.agents/notes/implemented/architecture/2026-07-19-gui-layering-and-rpc-protocol.md)). [dsh-host-web-access](../../packages/host/web-access) claims the guard seat and supplies the request access seam. The server serves browsers only: Electron loads built files over `file://` and sends fetch requests through an IPC bridge instead.

Sources: [`packages/host/webserver/src/index.ts`](../../packages/host/webserver/src/index.ts), [`packages/host/web-access/src/index.ts`](../../packages/host/web-access/src/index.ts)

## Routes

```ts type-equiv
/** Route match kind: 'exact' matches the pathname verbatim; 'prefix' p matches p and p/<anything>. */
type WebRouteKind = 'exact' | 'prefix'
```

```ts type-equiv
/** One named route registration. */
interface WebRoute {
  kind: WebRouteKind
  /** Absolute pathname, no trailing slash. */
  path: string
  /** Owns the full response lifecycle (may hold the response open, e.g. SSE). */
  handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
}
```

Match order is fixed: the global guard first, then the exact table, the longest matching prefix, and finally the registered fallback. Registration order carries no request-facing semantics — named routes are composed to be disjoint, and the fallback seat answers anything no named route claims; one owner only, a second registration throws. The shipped Web composition claims the fallback with [`dsh-host-frontend-static`](../../packages/host/frontend-static/src/index.ts), the SPA dist server with locked semantics: non-GET/HEAD is 405, traversal outside the dist root is 403, any miss falls back to `index.html` with HTTP 200 (SPA routing), and unknown extensions ship as octet-stream.

## Admission and request access

```ts type-equiv
/** One global admission guard evaluated before every HTTP or upgrade route. */
interface WebRequestGuard {
  /**
   * Admit one HTTP request before route matching.
   * @param req - incoming request.
   * @param res - response owned by the guard when it returns false.
   * @returns true to continue routing; false after answering the request.
   */
  http(req: IncomingMessage, res: ServerResponse): boolean | Promise<boolean>
  /**
   * Admit one upgrade before upgrade-route matching.
   * @param req - incoming upgrade request.
   * @param socket - socket owned by the guard when it returns false.
   * @returns true to continue routing; false after rejecting the socket.
   */
  upgrade(req: IncomingMessage, socket: Duplex): boolean | Promise<boolean>
}
```

```ts type-equiv
/**
 * Access granted to one browser request. `local` is a direct loopback page,
 * `authenticated` is a remote page accepted by an authenticator, and
 * `remote` is an unauthenticated deployment-defined remote page.
 */
type WebAccessLevel = 'local' | 'authenticated' | 'remote'
```

```ts type-equiv
/** An authenticator's decision for one non-loopback request. */
type WebAccessDecision =
  | { kind: 'grant' }
  | { kind: 'respond'; response: Response }
```

```ts type-equiv
/** Provider that authenticates or answers every non-loopback request. */
interface WebAccessAuthenticator {
  /**
   * Authenticate or answer one HTTP/upgrade request. Upgrade requests have
   * no response object; a `respond` decision is serialized as an HTTP
   * rejection before the socket closes.
   * @param request - the original node:http request, including its public authority.
   * @returns an authenticated grant or a complete challenge/handshake response.
   */
  authorize(request: IncomingMessage): WebAccessDecision | Promise<WebAccessDecision>
}
```

`registerGuard()` has one owner because admission order cannot compose safely after routes begin dispatching. `ctx.webAccess` owns that seat in the shipped bundle. It classifies a request as `local` only when both the requested Host and TCP peer are loopback; every other HTTP request and upgrade goes to the one optional authenticator. A grant is recorded against the exact `IncomingMessage`, while a complete `Response` ends admission before any current or future route runs. With no authenticator, nonlocal requests retain the existing serving behavior as `remote`. The same request-specific level reaches API authority checks and the rendered page's required `window.__DSH_WEB_ACCESS__` boot value ([decision](../../.agents/notes/implemented/architecture/2026-08-15-authenticated-web-access.md)).

## Config

```ts type-equiv
/** Gateway config: the listen address. */
interface Config {
  /** Listen host; the two supported values are loopback and all-interfaces. */
  host: '127.0.0.1' | '0.0.0.0'
  /** Listen port; zero requests an OS-assigned port. */
  port: number
}
```

`host` accepts only `127.0.0.1` (default posture) and `0.0.0.0` (deliberate network exposure). The generic carrier owns no TLS, authentication policy, or API origin policy; the Web bundle supplies request access, and a deployment supplies an authenticator or a trusted network before exposing it. The dist location is an assembly fact of the frontend plugin that claims the fallback seat.

## The service

`WebServer` (`ctx.webServer`) listens immediately on activation; a listen failure (EADDRINUSE…) rejects initialization, and the boot process reports the failed fiber. `register(route)` and `registerUpgrade(route)` add named routes and return disposers; duplicates throw because one request or socket cannot have two owners. `registerGuard(guard)` claims the single pre-routing seat. `tapIndex(transform)` receives both HTML and the original request for every index response — `/` and each SPA fallback — in registration order; [dsh-client-modules](../../packages/client/modules) injects the boot manifest, and web-access injects the request level. `port` reads the listening port, including the port assigned by the OS when `config.port` is 0.

A request whose handling throws (a malformed %-escape hitting `decodeURIComponent`, a client dropping mid-body) is logged as a warning and answered 400 — or the socket destroyed when headers are already out — never a process exit. Disposal pairs `close()` with `closeAllConnections()` because a handler may hold its response open (SSE) and such connections never end on their own; without the force-close, teardown would hang. The package never prints: the URL line belongs to the shell. Per-package operational detail, including the dev-mode bundle watch pipeline, stays in the [README](../../packages/host/webserver/README.md).

<!-- BEGIN GENERATED cordis-surface (gen-cordis-catalog.ts) — do not edit between markers -->

<a id="cordis-surface"></a>

## Cordis API

Generated from source by `scripts/gen-cordis-catalog.ts` (verified fresh by `pnpm run verify-cordis-catalog` in doc-sync; regenerate with `pnpm run gen-cordis-catalog`) — this section is byte-identical in both language sides of the page. Signature blocks use a `ts cordis-catalog` fence and keep the original source JSDoc; dispatch modes are defined in the [primer](../cordis-primer.md#dispatch-modes), and the framework-inherited `ctx` API lives in [cordis-api/inherited.md](../cordis-api/inherited.md).

<a id="ctxwebaccess--webaccess"></a>

### `ctx.webAccess` — `WebAccess`

Web request access service. The global guard is always installed; without an authenticator it preserves the existing local/remote serving behavior.

```ts cordis-catalog
/**
 * Register the one remote-request authenticator. A second provider is a
 * composition error because two independent login sessions cannot decide
 * one request identity coherently.
 * @param authenticator - provider handling every non-loopback request.
 * @returns disposer removing the provider.
 */
registerAuthenticator(authenticator: WebAccessAuthenticator): () => void

/**
 * Access level granted to a request. Route consumers call this only after
 * the global guard; direct-handler tests fall back to base classification.
 * @param request - original node:http request.
 * @returns the server-authored access level.
 */
level(request: IncomingMessage): WebAccessLevel
```

Source: [`packages/host/web-access/src/index.ts:112`](../../packages/host/web-access/src/index.ts)

<a id="ctxwebserver--webserver"></a>

### `ctx.webServer` — `WebServer`

The browser HTTP carrier service. Activation listens immediately. Route registration order does not affect requests because configured named routes must be distinct, and the fallback handler answers anything not yet claimed during startup with 404 until its owner registers. A listen failure rejects initialization, and the boot process reports the failed fiber.

```ts cordis-catalog
/**
 * Register a named route. Duplicate (kind, path) throws — route patterns are
 * a composition-level contract, so a collision is a misconfiguration.
 * @param route - kind, path, and the owning handler.
 * @returns the disposer removing the route.
 */
register(route: WebRoute): () => void

/**
 * Register an exact-path HTTP upgrade route. Duplicate paths throw because
 * one socket can have only one protocol owner.
 * @param route - pathname and handler owning negotiation plus socket use.
 * @returns the disposer removing the route.
 */
registerUpgrade(route: WebUpgradeRoute): () => void

/**
 * Claim the global request-guard seat. The guard runs before route matching
 * for every HTTP request and upgrade, including future plugin routes.
 * @param guard - admission logic for both carriers.
 * @returns the disposer releasing the seat.
 */
registerGuard(guard: WebRequestGuard): () => void

/**
 * Claim the fallback seat: the handler answering every request no named
 * route matches (the SPA dist server in the shipped Web composition). One
 * owner only — a second registration throws, because two fallbacks cannot
 * compose.
 * @param handler - owns the full response lifecycle of unmatched requests.
 * @returns the disposer releasing the seat.
 */
registerFallback(handler: WebRoute['handler']): () => void

/**
 * Register an index.html transform, applied by the fallback owner to every
 * index response ({@link applyIndexTaps}) in registration order.
 * @param transform - pure html-to-html function.
 * @returns the disposer removing the transform.
 */
tapIndex(transform: (html: string, req: IncomingMessage) => string): () => void

/**
 * Run an index.html body through the registered taps in registration order
 * — called by the fallback owner on every index response it renders.
 * @param html - the raw index.html body.
 * @param req - request receiving this index render.
 * @returns the transformed body.
 */
applyIndexTaps(html: string, req: IncomingMessage): string
```

Source: [`packages/host/webserver/src/index.ts:77`](../../packages/host/webserver/src/index.ts)
<!-- END GENERATED cordis-surface -->
