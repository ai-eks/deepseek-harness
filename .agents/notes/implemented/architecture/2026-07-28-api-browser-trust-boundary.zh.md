# Agent Note: 所有 /api 路由共用一道载体级浏览器信任边界

Status: implemented

[English](2026-07-28-api-browser-trust-boundary.md) | 中文

## 问题

Web GUI 宿主以纯 HTTP 提供 `/api`（默认 `127.0.0.1:3080`；WebServer 支持全接口组合，stock CLI 会拒绝它），而这个面上有远程代码执行级别的方法——`session.prompt` 驱动的 agent（智能体）可以运行 bash。浏览器会用两种经典方式把操作者变成攻击此类本地 API 的「混淆代理人」：恶意页面发出跨站「简单请求」 POST（`text/plain`——不经 CORS 预检即发出），其副作用照常执行、只是响应不可读；以及 DNS rebinding 后的源以「同源」身份直连 socket，CORS 整体失效，只有 `Host` 头会暴露攻击者的域名。逐方法的信任检查无法覆盖各插件独立贡献的 route。

## 决策

在载体层对整个 `/api` 前缀一次性执行浏览器信任检查——分为两部分：

- **媒体类型栅栏（dsh-host-apiproxy）**：每个 `/api` POST 必须声明 `application/json`，否则在解析前以 415 拒绝。跨站「简单请求」由此不复存在：任何跨站尝试都被逼进一次本服务器从不应答的 CORS 预检。
- **权威栅栏（dsh-client-connection，`src/api-request-trust.ts`）**：未认证请求的 `Host` 必须是回环地址，或匹配某个 `trustedHosts` 条目（带 `host:port` 时精确匹配，未带端口时匹配任意端口，经 WHATWG 归一化；rebinding 防御）。[`ctx.webAccess`](2026-08-15-authenticated-web-access.md) 给出的按请求 `authenticated` grant 会放行该条请求的公网 Host，无需把动态名称写进配置。两种情况下，附带的 `Origin` 都必须与 Host authority 相等，`sec-fetch-site: cross-site` 一律拒绝。非规范 `trustedHosts` 条目会让插件加载失败。

可达性仍由 webserver 绑定配置（`host: 127.0.0.1 | 0.0.0.0`）控制。这道栅栏仍是混淆代理人防御，不是认证；[全局 Web access seam](2026-08-15-authenticated-web-access.md) 持有认证，并只在判定直接本地访问时同时使用请求 Host 与 TCP peer。

## 曾考虑的替代方案

- **按 RPC 设防（延续现状）。** 否决：守卫清单永远追着方法清单跑，价值最高的方法本来就没被守住，而 browse RPC 上的回环规则会破坏它们为之存在的远程部署。
- **CORS 头与省略凭据。** 否决：我们根本不想要任何跨源读取，应答预检只会扩大暴露面；拒绝预检严格更强也更简单。
- **把认证方案嵌进 `/api` 栅栏。** 否决：密码、Cookie、token 与身份策略属于覆盖完整 Web 应用的 provider，不属于单一载体。全局 access seam 提供该 provider 点。

## 后果

- 未来任何 `/api` 方法天然在覆盖范围内；不存在会被遗忘的按路由信任决定。
- 未认证的非回环部署必须信任其服务 authority，否则请求会被拒绝。已认证部署可以通过精确请求 grant 放行公网 authority，同时保留 Origin 与 cross-site 检查。没有该 grant 的非浏览器自动化仍只能通过回环、派生 LAN IP 或已声明 authority。
- 客户端必须给 POST 体标注 `application/json`（我们自己的客户端一向如此；裸 fetch 测试补上了该头）。
- 无认证 `0.0.0.0` 部署的「可信网络」假设从隐含变为成文。
