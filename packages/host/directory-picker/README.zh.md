# @deepseek-ai/dsh-host-directory-picker

[English](README.md) | 中文

web GUI 宿主的工作区目录选择是一项能力 seam。`DirectoryPicker`（`ctx.directoryPicker`）是 Service Definition 与注册表：provider 用 `register(capability)` 注册稳定的可辨识能力，消费方通过 `capability(kind)` 解析指定能力，`kinds()` 报告已注册集合。后端之间的用户交互不同，不只是实现不同：`{ kind: 'native', pick(signal) }` 在宿主屏幕上打开一个原生 OS 选择器（[`-native`](../directory-picker-native/README.md)）；`{ kind: 'browse', list(path?), createDirectory(path, name) }` 提供应用内浏览器使用的列举与创建操作（[`-browse`](../directory-picker-browse/README.md)）。不同 kind 可以共存，同一 kind 被重复持有会在注册时失败。能力联合由可合并扩展的 `DirectoryPickerCapabilities` 映射派生，因此新后端通过声明合并加入自己的变体。浏览器注册表与按页面选择逻辑位于 [`dsh-client-ui-directory-picker`](../../client/ui-directory-picker/README.md)。[`-auto`](../directory-picker-auto/README.md) 为每个宿主挂载 browse，并在启动环境能够显示原生界面时额外挂载 native。

浏览原语失败时会抛出带类型的 `DirectoryPickerError`（`directory-unreadable`／`directory-exists`／`directory-create-failed`，各自携带出错对象的 `path`），消费网关将其 1:1 映射为协议错误码。`DirectoryEntry` 行携带宿主判定的 `hidden` 标志（POSIX 点前缀约定），展示策略留在客户端；`DirectoryListing.crumbs` 是从文件系统根开始的祖先链，每个 crumb 都是跳转目标。设计依据、与 `ctx.fs` 的切分、策略裁决见 [目录选择能力 seam Agent Note](../../../.agents/notes/implemented/architecture/2026-07-28-directory-picker-capability-seam.md)。

## 模型体验

无。该 seam 服务于 GUI 宿主的目录选择；这里没有任何内容进入模型请求。

#### KV Cache 影响

无；该包既不组装也不发送提供方请求。

## 已知限制与暂缓事项

- **不支持多根目录**——浏览约定每次列举只公开一条祖先链；按部署限定可浏览根（以及在盘符根的上一级枚举 Windows 各盘符根目录）等到出现需要它的消费方再做，见 DirectoryPicker Agent Note。
