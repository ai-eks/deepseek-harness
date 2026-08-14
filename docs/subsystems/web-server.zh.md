# HTTP 服务器

[English](web-server.md) | 中文

[dsh-host-webserver](../../packages/host/webserver) 是 GUI 宿主的浏览器 HTTP 载体：它是一个提供 `ctx.webServer` 的 `node:http` 插件，包含一个全局请求守卫席位、具名 HTTP／upgrade 路由注册表、可感知请求的 index.html 转换，以及一个回退处理器。它不属于 agent loop（智能体循环），也不了解任何 harness 概念；其他插件负责注册所有功能路由，包括 `/api` 桥接、插件 bundle 和 HMR（热模块替换）事件流（[分层说明](../../.agents/notes/implemented/architecture/2026-07-19-gui-layering-and-rpc-protocol.md)）。[dsh-host-web-access](../../packages/host/web-access) 认领守卫席位并提供请求访问 seam。该服务器只服务浏览器：Electron 通过 `file://` 加载已构建文件，并经 IPC 桥接发送 fetch 请求，不使用本服务器。

源码：[`packages/host/webserver/src/index.ts`](../../packages/host/webserver/src/index.ts)、[`packages/host/web-access/src/index.ts`](../../packages/host/web-access/src/index.ts)

## 路由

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

匹配顺序固定：先执行全局守卫，再查 exact 表、最长匹配前缀，最后落到已注册的回退。注册顺序不携带任何面向请求的语义：具名路由在组合上互不相交，任何未被具名路由认领的请求都由回退席位应答；席位只有一个所有者，第二次注册会抛出异常。发布的 Web 组合用 [`dsh-host-frontend-static`](../../packages/host/frontend-static/src/index.ts) 认领回退席位，即遵循固定语义的 SPA dist 服务器：非 GET/HEAD 返回 405，越出 dist 根目录的遍历返回 403，任何未命中都以 HTTP 200 回退到 `index.html`（SPA 路由），未知扩展名按 octet-stream 发送。

## 准入与请求访问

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

`registerGuard()` 只有一个所有者，因为路由开始分发后无法安全组合准入顺序。发布 bundle 中由 `ctx.webAccess` 持有该席位。只有请求 Host 与 TCP peer 同时为回环时，请求才被判定为 `local`；其他每个 HTTP 请求与 upgrade 都交给唯一可选 authenticator。Grant 记录在对应的 `IncomingMessage` 上；完整 `Response` 则在任何当前或未来路由运行前终止准入。没有 authenticator 时，非本地请求保持既有服务行为并标记为 `remote`。同一份按请求 access level 同时供 API 权限检查与渲染页面必需的 `window.__DSH_WEB_ACCESS__` 启动值使用（见[决策记录](../../.agents/notes/implemented/architecture/2026-08-15-authenticated-web-access.md)）。

## 配置

```ts type-equiv
/** Gateway config: the listen address. */
interface Config {
  /** Listen host; the two supported values are loopback and all-interfaces. */
  host: '127.0.0.1' | '0.0.0.0'
  /** Listen port; zero requests an OS-assigned port. */
  port: number
}
```

`host` 只接受 `127.0.0.1`（默认姿态）和 `0.0.0.0`（刻意的网络暴露）。通用载体不持有 TLS、认证策略或 API origin 策略；Web bundle 提供请求 access，部署则必须在暴露服务前提供 authenticator 或可信网络。dist 位置是认领回退席位的前端插件的组装事实。

## 服务

`WebServer`（`ctx.webServer`）在激活时立即监听；监听失败（EADDRINUSE 等）会使初始化被拒绝，启动进程会报告失败的 fiber。`register(route)` 与 `registerUpgrade(route)` 添加具名路由并返回 disposer；重复项会抛出异常，因为一个请求或 socket 不能有两个所有者。`registerGuard(guard)` 认领唯一的路由前席位。`tapIndex(transform)` 会为每个 index 响应（`/` 与每次 SPA 回退）按注册顺序接收 HTML 与原始请求；[dsh-client-modules](../../packages/client/modules) 用它注入启动 manifest，web-access 则注入请求 access level。`port` 读取监听端口，包括 `config.port` 为 0 时操作系统分配的端口。

处理过程中抛出异常的请求（畸形的 % 转义撞上 `decodeURIComponent`、客户端在请求体中途断开）会记录为警告并应答 400（响应头已发出时则销毁 socket），绝不导致进程退出。dispose（资源释放）把 `close()` 与 `closeAllConnections()` 配对使用，因为处理器可能像 SSE（Server-Sent Events）那样保持响应打开，而这类连接永远不会自行结束；没有强制关闭，拆卸就会挂起。该包从不打印输出：URL 行归 shell 所有。逐包运维细节（含开发模式的 bundle 监视流水线）留在 [README](../../packages/host/webserver/README.md) 中。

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
