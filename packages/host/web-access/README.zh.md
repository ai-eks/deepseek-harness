# @deepseek-ai/dsh-host-web-access

[English](README.md) | 中文

这是 [`dsh-host-webserver`](../webserver/README.md)、单个认证 provider 与路由消费方之间的全局 Web 请求访问 seam。`WebAccess`（`ctx.webAccess`）占据 webserver 唯一的请求 guard 席位，在路由匹配前判定每个 HTTP 请求和 WebSocket upgrade，并把获准的 `WebAccessLevel` 记录到对应的 Node `IncomingMessage`。只有请求 Host 与 TCP peer 都是回环地址时，请求才是 `local`；非回环请求被已注册的 `WebAccessAuthenticator` 放行时是 `authenticated`；未安装认证器时则是 `remote`。认证器也可以返回完整的 Fetch `Response`，由 guard 在任何当前或未来路由运行前发出。服务只允许一个认证器注册，因为同一请求不能由两套独立登录身份共同裁决。

`level(request)` 向 [`dsh-client-connection`](../../client/connection/README.md) 等 Host 消费方公开服务端写入的结果。该服务还注册一个感知请求的 index 转换器，把 `window.__DSH_WEB_ACCESS__` 设为 `local`、`authenticated` 或 `remote`；浏览器 connection 会先校验该值，其他 client 插件再使用 `access`、`canManageHost` 或 `isLoopback`。访问结果按请求判定，而不是从页面 hostname 推断：Cloudflare Tunnel 可能从回环地址连接 WebServer，同时保留公网 Host，这类请求仍必须经过认证。

该 seam 负责准入顺序与访问身份，不负责具体登录方案。认证插件通过 `registerAuthenticator()` 持有密码、Cookie、跳转和会话期限；webserver 不持有这些策略，也不提供 TLS。没有认证 provider 时，远程请求保持部署原有行为并标记为 `remote`，各消费方仍可限制敏感操作。

## 模型体验

无。Web 访问只控制浏览器到 Host 的传输；这里没有任何内容进入模型请求。

#### KV Cache 影响

无；该包既不组装也不发送提供方请求。

## 已知限制与暂缓事项

- **每个 WebServer 只允许一个认证器**——组合多个独立认证 provider 会在加载时失败；如需联合多种身份，应由一个 provider 持有组合后的策略。
- **本包不随附 TLS 或认证 provider**——公网部署需要同时组合 HTTPS 传输与认证插件。
