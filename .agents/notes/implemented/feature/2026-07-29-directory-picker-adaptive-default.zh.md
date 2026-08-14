# Agent Note: 目录选择交互的自适应默认值

Status: implemented

[English](2026-07-29-directory-picker-adaptive-default.md) | 中文

## 问题

[目录选择 seam](../architecture/2026-07-28-directory-picker-capability-seam.md) 把交互形态做成了 `cordis.yml` 的切换点，但随附的组合仍必须固定一个后端：处处用 `-browse` 意味着本地操作者永远得不到 OS 选择器，处处用 `-native` 则弄坏所有远程部署。Provider 可用性取决于只有运行中的 Host 才知道的启动与显示事实，交互选择则取决于每个页面的访问级别，因此没有哪一静态 provider 行对所有部署都正确。

## 决策

Host 组合包 **`dsh-host-directory-picker-auto`** 不持有任何选取代码，也没有 UI。它的 `apply` 在启动时恰好采样一次 Host 事实——`SSH_CONNECTION`／`SSH_TTY`、平台、`DISPLAY`／`WAYLAND_DISPLAY`，以及对 Linux 选择器二进制（zenity／kdialog）的一次 `PATH` 探查——经由一个导出的纯函数判定 native 是否可用。它始终挂载 browse Host provider 与 client renderer；只有全部“有人值守且可服务”信号成立时，才额外挂载 native 这一对：无 SSH 标记，并且存在 native provider 能驱动的显示会话——darwin／win32 上视为存在，linux 上要求 `DISPLAY`／`WAYLAND_DISPLAY` 外加一个选择器二进制，其余平台一律不成立。网络绑定不参与判断，因为 client owner 会把 native 交互限制在直接回环页面。每一侧都作为 Loader 条目挂进**内存根树**；effect disposer 以逆序移除全部条目并汇入其 teardown，也覆盖启动只完成一部分时的回滚。

`dsh-client-ui-directory-picker` 占据 ui-workspace 的两个 single slot，并提供 renderer 注册表。Native 与 browse client 包各自按 kind 注册 renderer；owner 只为服务端给出 `local` Web access 的页面选择 native，native 缺失时回退 browse，`authenticated` 或 `remote` 页面则选择 browse（见[按请求生效的 Web 访问](../architecture/2026-08-15-authenticated-web-access.md)）。Provider 可用性仍是启动事实，交互选择则成为页面事实。条目级挂载依然是承重机制：client 模块表基于 `internal/plugin` 响应式协调 Loader 条目，每个 client renderer 因而按配置行的同一方式被发现。瞄准根树很关键，因为其 `write()` 是 no-op，判定出的行不会持久化进 `cordis.yml`。

## 曾考虑的替代方案

- **在 `AppCLIEntry` 里做启动胶水判定**（随附两行并带静态 `disabled`，由 `--directory-picker=auto|native|browse` 标志修补 `disabled`）。可行——`PatchOptions` 能修补元数据，模块扫描也会跳过禁用行——但把决策留成应用私有，此后每个组合都要重新实现；选择器插件让任何 `cordis.yml` 都获得同样的一行自适应。只有当某个部署需要不改自己的 yml 就*强制*指定后端时，才重新引入该标志。
- **合并成一个按调用分支的 provider**（先试 `pick`，收到 `directory-picker-unavailable` 再回退 browse）。否决：每次远程打开都要付出一次注定失败的 RPC，还会把两种不可约的交互缠在一起。Renderer 注册表会在任何 provider 调用之前选中可用流程。
- **只广播 Host 可用的 picker kind。** 否决：可用性无法说明哪个页面可以控制 Host 显示器。同一进程可同时被本地页面与 tunnel 页面访问并提供两种 kind；按请求的 Web access 才提供缺失的页面事实。
- **从 picker RPC 的 TCP peer 推断本地性。** 否决：本地 tunnel agent 会代表远程浏览器从回环地址连接。Access 服务在 picker 选择 renderer 之前，按原始公网 Host 判定并认证对应请求。

## 后果

- 随附的 web GUI 开箱即自适应：直接本地页面在 Host 显示能力可用时使用 OS 选择器；已认证公网与其他 remote 页面使用应用内浏览器。全接口进程可以同时挂载两种 provider，因为页面访问级别会阻止远程调用方选择 native。SSH、无头 Host、不支持的平台，或没有选择器二进制的 Linux 只挂载 browse。
- 组合按运行时字符串（`BACKEND_PACKAGES` 与 `SURFACE_PACKAGES`）挂载 provider 与 renderer，yml 行扫描看不到这一点；因此 `verify-cordis-config` 要求每个挂载 `-auto` 的应用声明全部四个包。无密钥 CI 不能掩盖缺失的 native 或 client 依赖。
- 每次启动只判定一次 Host 可用性，使每份已注册能力保持稳定。页面选择只观察固定的请求 access 与 renderer 注册表 revision，不探测 provider。
- Host capability kind 与 client renderer kind 的重复所有权都会明确失败；只有自适应包占据 ui-workspace slot。
- Host 与 Client 类型检查聚合引用真实组合测试所需的 provider 工程，不把 client runtime 值导入 Host program。
