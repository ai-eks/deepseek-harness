# @deepseek-ai/dsh-client-connection

[English](README.md) | 中文

协议消费层：client 插件挂载 `ctx.connection`，其中包含共享 API client、Host 写入的页面 `access`、派生的 `canManageHost` 与 `isLoopback`、按 generation 生效且可观察的 `hostDescription`，以及单消费方流循环启动器。浏览器载体以 HTTP POST 发送 unary 与 response，并为 `events.mux`、`events.host` 各开一条只下行的 WebSocket；进程内载体满足同一抽象。Host half 持有唯一 `/api` route 与 Fetch bridge，并从 [`ctx.webAccess`](../../host/web-access/README.md) 读取当前请求的精确访问结论。原生桌面方法（`host.pickDirectory`、`host.openPath`、`settings.openDocument`、`agentPreset.openDocument`）要求 `local`；配置、凭据、模型发现与非桌面的 preset 管理接受 `local` 或 `authenticated`，拒绝 `remote`。模型／preset 清单与普通 agent 操作仍由载体信任栅栏约束。每次就绪握手成功后会在 `onConnected` 前发布 `host.describe`；generation 失效或显式 stop 会清空它。下行边界见 [WebSocket 下行载体 Agent Note](../../../.agents/notes/implemented/architecture/2026-08-04-websocket-downlink-carrier.md)。

## /api 浏览器信任栅栏

node half 在 bridge 或 upgrade 前守卫 `/api` 下的每个入口（`src/api-request-trust.ts`）。未认证请求必须提供回环 Host，或与某个 `trustedHosts` 条目匹配（精确 `host:port`，不带端口的条目匹配任意端口，两侧经 WHATWG 归一化）；全局 Web guard 给出的 `authenticated` 结论则只让该条请求的公网 Host 通过，无需把动态主机名写进配置。无论哪种情况，附带的 `Origin` 都必须等于 Host authority，`sec-fetch-site: cross-site` 一律拒绝。非规范形的 `trustedHosts` 条目会让插件加载失败；HTTP 失败在 RPC 分发前回答 403，upgrade 在 stream 启动前拒绝。`trustedHosts` 仍是 DNS rebinding 与部署 authority 栅栏，不是认证；认证只来自按请求生效的 Web access provider。决策记录：[API 浏览器信任](../../../.agents/notes/implemented/architecture/2026-07-28-api-browser-trust-boundary.md)与[认证 Web 访问](../../../.agents/notes/implemented/architecture/2026-08-15-authenticated-web-access.md)。

## `/api` WebSocket 下行

`/api/events.mux` 与 `/api/events.host` 各接受一条 WebSocket upgrade，并只向浏览器发送对应的 `ServerRequest` 文本消息；客户端不会在这些 socket 上发送业务数据。任一 socket 结束都会使当前 connection generation 失败并重建两条流，连接就绪仍要求两条 socket 均已打开且 `host.describe` HTTP 调用成功。Host teardown 会终止两条 socket、中止各自的 source，并等待 source 清理完成后再返回。普通网络 GET 这些路径会返回 426，不保留 SSE（Server-Sent Events）回退；`toFetchHandler` 的 SSE 编解码只服务进程内同构载体。

## 模型体验

无。协议消费层只在浏览器与主机之间搬运已经组合好的消息；这里没有任何内容进入模型请求。

#### KV Cache 影响

无；该包既不组装也不发送提供方请求。

## 已知限制与暂缓事项

- **History 会恢复未附加的会话**：打开 history 可能创建宿主侧 agent，并增加首次打开的延迟；没有仅从持久化读取的路径。
- **`/api` 桥把每个请求体整体缓冲在内存里**：`maxRequestBodyBytes`（默认 160 MiB，按默认 100 MiB 图片总量上限经 base64 膨胀加信封余量得出）因此同时是单请求的驻留内存上界；要降低它而不缩小图片限额，需要流式请求体路径。
