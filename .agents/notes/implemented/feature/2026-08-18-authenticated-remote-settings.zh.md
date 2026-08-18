# Agent Note: 已认证远程 Host settings

Status: implemented

[English](2026-08-18-authenticated-remote-settings.md) | 中文

## 问题

Web 客户端过去只根据浏览器页面主机名选择是否使用 Host-backed settings。带密码认证的反向代理可以实施访问控制并终结到 loopback WebServer，但公网页面仍把自己归类为非 loopback：插件配置卡保持不可用，语言在重载后回到浏览器派生值。

若直接把已认证公网页面等同于 loopback，还会启用原生路径打开等无关的本机操作。配置认证与物理位置是两个独立事实。

## 决策

`ConnectionHandle` 同时发布这两个事实。`isLoopback` 继续描述页面位置并控制本机操作。`settingsAccess` 为 settings-backed 功能选择 `host` 或 `memory`：loopback 页面使用 `host`；未标记的远程页面使用 `memory`；已认证中间层可在所提供的 index 中嵌入 `<meta name="dsh-settings-access" content="host">` 来选择 `host`。

meta marker 是客户端呈现提示，不是授权。中间层必须认证页面、对每项配置请求执法，并让接受的请求终结到 Host 已信任的传输路径。伪造 marker 可能显示无法工作的控件，但无法让被拒请求成功。Host `/api` 信任检查保持不变。

auth-tunnel 集成持有一项 `allowRemoteSettings` 开关，默认关闭。关闭时，密码门会拒绝 settings、credentials 和模型发现配置方法；开启时，已认证公网 index 携带 marker，这些请求会经过同一道密码门。本机桌面操作仍读取 `isLoopback`，不会出现在公网 UI 中。

每项 settings-backed 功能都通过现有 namespace scope 消费 `settingsAccess`。因此插件配置、语言、外观和引导确认使用同一份 Host 文档，并沿用与 loopback 相同的 revision、失效和失败行为，而不是新增代理专用存储。

## 曾考虑的替代方案

**把 `trustedHosts` 当作认证。** 该列表用于防止 DNS rebinding，不证明用户身份；Host 有意不让配置方法受其授权。

**为已认证页面设置 `isLoopback`。** 这会混淆配置权限与物理位置，并向远程浏览器暴露原生 Host 操作。

**新增 auth-tunnel 专用 settings endpoint 与浏览器存储。** 插件卡和语言会形成独立的持久化及冲突规则，而其他 settings-backed 功能仍不可用。

**让 meta marker 授权请求。** 浏览器可以修改自己的 DOM。授权仍由密码门和 Host 检查负责；marker 只避免客户端压制已认证路径接受的调用。

## 后果

操作者可以显式向密码持有者授予完整 Host settings 体验，而普通远程部署不会自动获得它。默认行为仍仅限进程内并保持关闭失败。旧客户端会忽略 marker，因此已认证中间层仍可保护请求路径，但在客户端支持 `settingsAccess` 之前无法点亮远程设置 UI。

Connection 测试固定 loopback、未标记远程和已认证远程三种分类。Settings-scope 测试固定已认证远程页面的 Host 加载，auth-tunnel 真实组装测试固定默认拒绝、实时开启、marker 注入和重新拒绝。
