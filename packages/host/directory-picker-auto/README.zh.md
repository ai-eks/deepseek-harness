# @deepseek-ai/dsh-host-directory-picker-auto

[English](README.md) | 中文

[目录选择 seam](../directory-picker/README.md) 的**自适应 provider 组合**：一个只有 node 半侧的插件，为每个 Web 进程挂载 browse Host 能力与 client renderer，再在一次启动时采样表明 Host 可以显示 OS 选择器时额外挂载 native 组合。每个包都是内存根树中的真实 Loader 条目，因此 client 模块按普通方式被发现；卸载本插件会在所有 provider fiber 停稳后移除这些条目。根树的 `write()` 是 no-op，因此这些派生条目绝不会持久化到配置文件。

判定是一次纯函数的启动时采样（`resolveDirectoryPickerBackend`），已导出供复用。Native 资格要求全部“操作者看得到宿主屏幕、且后端能服务它”的启动／显示信号：非 SSH 启动（`SSH_CONNECTION`／`SSH_TTY` 未设置或为空），以及可服务的显示会话——darwin／win32 上视为存在；linux 上要求 `DISPLAY`／`WAYLAND_DISPLAY`，外加 `PATH` 上有 zenity 或 kdialog 二进制；其余平台一律不成立。网络绑定不参与判断，因为浏览器自适应 owner 只为全局 Web 访问级别为 `local` 的页面选择 native；同一进程中的 authenticated 或其他 remote 页面仍使用 browse。任何含糊情形都只挂载 browse。固定 provider 可用性属于组合选择：直接挂载所需的 Host 与 client provider 包即可。

## 模型体验

无。该选择器仅组合 GUI 宿主的目录选择；这里没有任何内容进入模型请求。

#### KV Cache 影响

无；该包既不组装也不发送提供方请求。

## 已知限制与暂缓事项

- **探测是从启动上下文推断操作者位置，而任何启动侧信号都无法证明这一点**——从 SSH 启动中脱离的 tmux 会话会丢失 `SSH_*` 标记；Aqua 会话之外的 Darwin 进程仍被算作有显示；在工作站本地启动、之后经 `ssh -L` 访问时，请求会从 `127.0.0.1` 到达，系统会判定 `native`，并把选择器弹在无人值守的工作站上。错误的 `native` 选择会退化为后端既有的可重试失败对话框，而对这类部署，直接组合 `-browse` 即选择安全的交互。
- **Linux 选择器探查只读 `PATH`**——以其他途径可用的 zenity／kdialog（shell 别名、未装在 PATH 上）仍判定为 `browse`；把任一二进制装到 `PATH` 上，下次启动即恢复 `native` 资格。
- **Native 可用性只在启动时采样**——显示会话或可执行文件发生变化后需要重启；本地页面与远程页面之间的选择仍按请求进行。
