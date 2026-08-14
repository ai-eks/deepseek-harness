# `@deepseek-ai/dsh-web-app`

[English](README.md) | 中文

dsh 浏览器表层组合包。[`cordis.patch.yml`](cordis.patch.yml) 叠加在 [`dsh-base`](../base/README.md) 之上：设置 coding persona；插入 WebServer、全局 [`web-access`](../../host/web-access/README.md)、API 网关、workspace、投影与存储行；挂载两侧目录选择 provider 注册表以及[按页面自适应的 client owner](../../client/ui-directory-picker/README.md)；安装浏览器插件名录与始终挂载的重载链；并挂载本包的 `web-runtime` 粘合插件（配置为 `{printUrl, surfaceContext, trustedHosts}`）。该插件解析已构建前端 dist、采样依赖 bind 的 LAN 信任信息、把 `webRuntime` 提供给 connection 与 client 名录、挂载 [`frontend-static`](../../host/frontend-static/README.md) 回退 owner，在 `surfaceContext` 为 true 时注册 Harness 源码与 Web 表层提示词段及 `DSH_WEB_URL`，并只在 Loader 树结算后打印 URL。普通 `web-startup` provider 解析 `--host`、`--port`、可重复的 `--trusted-host` 与 `--help`；它拒绝 `--host 0.0.0.0`，因为 stock CLI 不暴露未认证的全接口绑定。插件可以通过贡献认证器与传输来添加公网访问，无需替换或代理应用 route。[`dsh-headless`](../headless/README.md) 是同一 base 上的同级表层，不挂载本组合包。

## 模型体验

### Harness 源码与 Web 表层上下文

#### 模型看到的内容

当 `surfaceContext` 为 true 时，`harness:source` 段落标明磁盘上的 Harness 实现，但不会声称它就是工作目录；全局段落 `app:web-surface`（顺序 −98）则向模型说明 GUI：规范的本地 URL、「this page」指代什么、更新约定（重载接收端始终开启；无刷新重载还需要 `pnpm run dev:web` watcher），以及不要启动替代服务器的指令。`DSH_WEB_URL` 还会连同描述出现在受管 bash 环境中，每次调用时从运行中的服务器解析。当它为 false 时，这两个段落和该变量都不会注册。

#### Token 影响

每个会话一行源码说明和一段提示词，外加两行受管环境变量；每个进程内保持恒定。

#### KV Cache 影响

该提示词段落位于系统提示词靠前位置，且在进程整个生命周期内稳定（端口是启动期事实），因此不会使跨轮次缓存失效。

## 已知限制与延期工作

- **前端 dist 必须已构建**：对 dist 的 `require.resolve` 在激活时明确报错并给出构建提示；没有从源码直接服务的回退路径。
- **`lanAddresses` 是启动期快照**：启动后的网卡变化不会重新公告；打印的 LAN URL 始终与配置的信任栅栏一致。
