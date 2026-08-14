# Agent Note: 按请求生效的认证 Web 访问

Status: implemented

[English](2026-08-15-authenticated-web-access.md) | 中文

## 问题

公网访问插件无法靠代理一份人工维护的 route 清单来保护插件化 Web 应用。WebServer 接受由独立插件加载的 HTTP fallback、精确／前缀 route 与 WebSocket upgrade，后续插件还可以继续增加。只 hook 已知 `/api` 调用的代理会漏掉其他插件 route；第二套密码服务器还必须重复 streaming、upgrade、取消、Host、Origin 与 teardown 行为。把 tunnel 请求重写为回环 Host 会让浏览器看起来像本地页面，于是公网与本地页面获得不同配置权限，公网页面甚至可能调用仅限桌面的交互。把回环 tunnel peer 当作用户身份也有同一缺陷。

目录选择器暴露了相同的呈现问题。一次启动时 backend 选择只能服务本地操作者的 OS 选择器，或远程浏览器的应用内浏览器，无法同时正确服务连接到同一进程的两种页面。

## 决策

`dsh-host-webserver` 在所有 HTTP route 匹配及所有 upgrade 匹配前提供一个通用 `WebRequestGuard` 席位。Webserver 只知道准入顺序，以及 response／socket 的所有权。`dsh-host-web-access` 占据该席位并提供 `ctx.webAccess`：直接本地访问要求请求 Host 与 TCP peer 同时为回环；其他每个请求都交给唯一已注册的 `WebAccessAuthenticator`。Provider 返回 `grant` 或完整 Fetch `Response`。Grant 以对应 `IncomingMessage` 为 key，把 `authenticated` 记录在 `WeakMap` 中；没有 provider 时，请求保持既有服务行为并记录为 `remote`。HTTP 与 WebSocket 消费方读取同一个按请求结论。

Access 服务把 `local | authenticated | remote` 投影到每份渲染出的 index 响应，写为 `window.__DSH_WEB_ACCESS__`。浏览器 connection 校验这个必需 boot 值，并派生 `canManageHost`（`local` 或 `authenticated`）与 `isLoopback`（`local`）。`/api` authority 检查只接受对应请求上的 authenticated 结论，同时继续强制 Origin 相等并拒绝显式 cross-site。`trustedHosts` 继续放行已配置的未认证 authority，并保持为 DNS rebinding 与部署 authority 检查，不是认证机制。

Host 配置、凭据、模型发现与非桌面的 preset 管理接受 `local` 或 `authenticated`。原生桌面操作——目录选择、路径打开、settings 文档打开与 preset 文档打开——要求 `local`。Manifest link 使用 `crossorigin="use-credentials"`，因此基于 Cookie 的认证部署不会反复收到 `manifest.webmanifest` 401。

目录选择在两侧使用对应注册表。`ctx.directoryPicker` 按 kind 持有稳定 Host 能力，因此 `browse` 与 `native` 可以共存。`ctx.directoryFlows` 持有匹配的 client renderer；一个自适应包占据 ui-workspace 的两个 single slot，只为 `local` 选择 native，并在其缺失时回退 browse；authenticated 与其他 remote 页面选择 browse。自动 Host 组合始终挂载 browse provider 组合，并在启动时显示能力探查成功时加入 native。

认证插件只实现 authenticator 与所需公网传输。Cloudflare Tunnel 直接指向既有 WebServer，并保留公网 Host 与 Origin；插件不代理应用流量、不枚举 route，也不替换目录选择 provider。

## 验证

Webserver 测试证明 guard 在已有与后来加入的 HTTP／upgrade route 前运行，且 disposer 持有唯一席位。Web-access 测试覆盖本地判定、经回环 peer 到达的公网 Host tunnel 请求、认证 grant 与 response、精确请求身份、失败收敛及 index 投影。Connection 测试覆盖 authenticated Host 访问、未认证拒绝、cross-site 拒绝与 local-only 桌面集合。目录选择 Service、Loader 组合与 client 测试覆盖 provider 共存及按页面选择。组装后的 Web manifest 测试要求凭据化 manifest 加载。认证 provider 仓库还必须覆盖自身登录、Cookie、tunnel 进程与直连 WebServer 生命周期。

## 曾考虑的替代方案

**在认证插件中 hook 每个 `/api` 方法。** 这无法覆盖其他插件贡献的 HTTP 或 upgrade route，每个新 route 都会重新打开漏洞。准入属于 route 分发之前。

**在认证插件中运行第二个反向代理服务器。** 这会重复通用服务器的 HTTP、WebSocket、错误与 teardown 行为，并诱导 Host／Origin 重写。公网传输没有必要终止两次应用路由。

**只认证 `/api`。** 静态资源、插件 bundle、manifest、HMR stream 与未来的非 API route 会保持独立暴露。认证应覆盖完整 Web 应用。

**把回环 TCP peer 或被改写的回环 Host 当作 local。** Cloudflare 等本地 tunnel agent 会代表远程浏览器从回环连接。Local 要求请求 authority 与 peer 同时为回环；公网 Host 必须经过认证。

**启动时只选择一种目录交互。** 这会让混合访问进程中的本地或公网页面至少一方错误。Provider 可用性仍是启动事实，交互选择则是页面访问事实。

**允许多个 authenticator 独立注册。** 两个 provider 无法一致决定同一请求的身份、challenge 顺序与 logout 语义。一个 provider 持有组合策略，需要时在内部联合身份。

## 后果

安装 provider 后，所有当前与未来 WebServer route 都按构造经过认证，包括第三方插件的 HTTP 与 WebSocket route。认证插件更小，不再依赖应用 route 清单。本地访问保持免密码；authenticated 公网页面看到并编辑与本地页面相同的 Host 配置，但不会获得桌面控制。

代价是 Web bundle 必须包含 Web access 服务，每台 server 只有一个 authenticator 席位，浏览器 connection 要求 access boot 值，目录选择改为基于注册表的组合。外部认证插件依赖包含该服务的 Harness release；旧 core 会让插件保持 pending，而不是启动保护不完整的 tunnel。
