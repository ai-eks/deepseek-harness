# @deepseek-ai/dsh-client-ui-directory-picker

[English](README.md) | 中文

这是 ui-workspace 两个 `single` 目录流 slot 的自适应浏览器 owner。插件提供 `ctx.directoryFlows`，其中每个 `native` 或 `browse` 交互各有一个 renderer，然后只占据一次两个 slot。Provider 包只注册 renderer，不再自行认领 slot，因此两种交互可以共存于同一 client 组合。Owner 按 `ctx.connection` 中由 Host 写入的页面访问级别选择：`local` 页面优先使用原生 OS 选择器，原生不可用时回退 browse；`authenticated` 与 `remote` 页面使用 browse，绝不会驱动 Host 桌面 UI。注册表变更可观察，因此 Loader 激活、卸载与 HMR 都能更新可用交互，而无需替换 slot owner。

对应的 Host 能力注册表位于 [`dsh-host-directory-picker`](../../host/directory-picker/README.md)。[`dsh-host-directory-picker-auto`](../../host/directory-picker-auto/README.md) 在每个宿主上挂载 browse，并在启动环境能够显示原生界面时额外挂载 native；Web bundle 在这些 provider 旁组合本自适应 client owner。

## 模型体验

无。目录选择属于浏览器界面；这里没有任何内容进入模型请求。

#### KV Cache 影响

无；该包既不组装也不发送提供方请求。

## 已知限制与暂缓事项

- **两种交互 kind**——client 注册表目前识别 `native` 与 `browse`；新增 Host 能力 kind 时，也要在本包中加入 client 选择规则。
