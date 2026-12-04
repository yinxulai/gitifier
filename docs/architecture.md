# 架构说明

> 这份文档解释「为什么这么切」，不是 API 手册。代码里的注释负责后者。

## 1. 三层：main / preload / renderer

Electron 的进程模型决定了职责边界，这里只是把它落到目录上：

```
src/main       Node 环境。托盘、窗口、轮询调度、凭据、网络请求。
src/preload    唯一的桥。contextBridge 暴露 window.gitifier，白名单方法。
src/renderer   浏览器环境。React 19 + Tailwind v4，只有 UI 和交互。
src/shared     两侧共享的类型 + 纯函数。不 import electron，不碰 DOM。
```

**为什么网络请求全在主进程**：PAT 绝不能进渲染进程。渲染进程加载的是网页内容，
一旦有 XSS 或依赖被投毒，token 就泄了。放在主进程意味着渲染进程从头到尾看不到凭据 ——
它只知道「有个 GitHub 账号配好了」，连掩码都是主进程算好传过去的。

**为什么 preload 不暴露 `ipcRenderer` 本体**：`exposeInMainWorld('ipcRenderer', ipcRenderer)`
等于把任意 channel 的发送能力交给页面。这里只暴露 `GitifierApi` 里的固定方法
（见 `src/shared/ipc.ts`），主进程侧再用 `ipcMain.handle` 逐个校验入参。
于是「渲染进程能做什么」是一份可枚举的清单，而不是「什么都能做」。

**为什么 `src/shared` 只放纯函数**：它被三份 tsconfig 同时编译。一旦它引了
electron 或 Node API，渲染进程那份就编译不过。这条约束是刻意的护城河 ——
它逼着「归一化 / 排序 / URL 转换」这类逻辑保持可测试、无副作用。

## 2. Provider 适配层

### 为什么单独切一层

四家 Git 平台的差异比想象中大：

- GitHub：`/notifications` 返回 thread，`subject.url` 是 API 地址，reason 字段语义清晰。
- GitLab：todo 列表，`target_url` 直接是网页地址，reason 是 `action_name`。
- Gitee：通知中心接口，字段命名和分页都不一样。
- Gitea：`/notifications` 形状接近 GitHub 但 reason 集合不同。

如果让 UI 直接吃各家原始 JSON，那么每加一家就要改一遍列表、通知、托盘计数、排序 —— 
四家就是四份 if-else 长在 UI 里。所以这里定一个 `ProviderAdapter`（`src/shared/providers/types.ts`），
把差异**收在 provider 内部**，向上只交付 `UnifiedNotification`：

```
ProviderAdapter.listUnread()  ──►  UnifiedNotification[]  ──►  排序/分组/通知/托盘计数
```

UI 完全不知道 GitHub 的 `reason` 有 `team_mention`，它只知道 `NotificationReason`
有一个 `team_mention` 枚举值 —— 而枚举是有限集，所以文案映射是穷举的、不会漏。

### 三个方法为什么是这三个

- `whoami(credential)`：**先验证再落盘**。用户粘贴 PAT 时立刻打一次 `/user`，
  401 就当场报错，不会存进去一个错的 token 然后每 60 秒失败一次。
- `listUnread({ etag })`：etag 是省配额的关键。GitHub 未读没变化时返回 304，
  不消耗 rate limit 的「内容」成本，也省流量。返回 `notModified` 让调度器知道
  「这次没数据但也没失败」—— 不能当成 error 去退避。
- `markRead(credential, ids)`：`ids` 为空表示「全部已读」。这样一个方法覆盖
  「点单条」和「全部已读」两种操作，不用在接口上开两个洞。

### 加一个新 provider（5 步）

以 GitLab 为例：

1. **建文件** `src/main/providers/gitlab.ts`，实现 `ProviderAdapter`：
   `whoami` 打 `/api/v4/user`，`listUnread` 打 `/api/v4/todos?state=pending`，
   `markRead` 打 `/api/v4/todos/:id/mark_as_done`。
2. **写归一化**：把 GitLab 的 `action_name` 映射到 `NotificationReason`，
   `id` 写成 `gitlab:<todo.id>`，`url` 用 `target_url`（已经是网页地址，比 GitHub 省事）。
   纯函数部分放进 `src/shared/providers/gitlab-url.ts` 并补单测。
3. **注册** `src/main/providers/index.ts`：加进 `registry` 和 `allAdapters`，
   `enabledProviderIds` 会自动带上它（它是由 `registry` 的 key 派生的）。
4. **UI 文案**：`src/renderer/src/views/SettingsView.tsx` 里把
   `<ComingSoonProvider providerId="gitlab" />` 换成真正的 `CredentialRow`。
   列表页的 provider 品牌色点加一条。
5. **补测试**：`src/shared/providers/gitlab-url.test.ts`（URL 归一化）
   + 确认 `selectors.test.ts` 对新 reason 仍然通过。

不需要动的地方：调度器、托盘、通知、凭据存储、IPC 协议 —— 这正是分层的目的。

## 3. 凭据存储的安全边界

**存什么**：`app.getPath('userData')/credentials.json`，结构是
`{ version, credentials: { github: { value, encrypted, updatedAt, login, avatarUrl } } }`。

**怎么存**：`safeStorage.encryptString()` 加密后 base64 落盘，文件权限 0600。
safeStorage 的背后是：

- macOS → Keychain
- Windows → DPAPI（绑定当前用户账户）
- Linux → libsecret / kwallet，没有就用 basic text（Electron 会报 `isEncryptionAvailable() === false`）

**这个边界的真实含义**：

- ✅ 防住「把 credentials.json 拷到另一台机器」—— 密文离开这台机器解不开。
- ✅ 防住「同机其他用户读文件」—— 权限 0600 + 密钥绑定用户。
- ❌ **防不住同一用户下运行的任何进程**。恶意软件、注入的 Electron 调试端口、
  甚至用户自己写的一个小脚本，都能调 safeStorage 解密。safeStorage 不是沙箱，
  它只是「操作系统帮你保管了一把用户级钥匙」。

所以 UI 在 `encryptionAvailable === false` 时**必须明说**「凭据是明文」，
而不是静默降级。用户有权知道自己的 token 是不是裸奔。

**没有用 keytar**：keytar 已归档、依赖原生模块、跨平台编译痛苦，
且它解决的问题（把 secret 放系统钥匙串）safeStorage 已经覆盖了大半。
也没有用 electron-store：需求只是「一个 JSON 文件 + 加解密」，30 行足够，
多一个依赖就多一份供应链风险。

## 4. 轮询与速率限制

### 为什么是轮询，不是 webhook

**不要自建 webhook 服务。** 桌面端做 webhook 意味着：要么让用户把本机暴露在公网
（不现实，也没人敢开），要么自建一个中转服务器（要运维、要域名、要处理四家平台的
签名校验，且用户的 token 还得经过你的服务器）。对一个「装完就能用」的托盘工具，
这是错的取舍。轮询的问题是延迟（最多一个间隔）和配额，都能用下面的策略压住。

### 策略

1. **条件请求**：`If-None-Match: <etag>`。304 不返回 body，GitHub 对 304 不计入
   内容配额。etag 存在内存里（不落盘 —— 重启后重新拉一次完整列表，顺便自愈）。
2. **尊重 `x-poll-interval`**：GitHub 在响应头里给建议间隔（秒），实现里取
   `max(header, 15s)`，用户设置的间隔如果更短，会被这个下限兜住。
3. **每个 provider 独立 timer**：`PollScheduler` 用 `Map<ProviderId, Entry>`，
   间隔、退避、并发状态互不干扰。四家平台的限流策略差别很大，共用一个节奏必炸。
4. **并发去重**：同一 provider 同时只允许一个请求在飞。`entry.running` 为 true 时
   再次触发直接返回，不排队、不叠加。手动刷新狂点也不会打出请求风暴。
5. **指数退避**：失败后延迟 `interval × 2^n`，上限 30 分钟。成功一次清零。
   401 这种「凭据错了」的失败会稳定退到 30 分钟一次，不会把配额烧光。
6. **304 不重置退避**：`notModified` 是成功，但不是「有新数据」，语义上不参与失败计数。
7. **不在 UI 线程跑**：主进程是单线程，但 `fetch` 是异步的，且 `signal` 支持取消；
   面板隐藏时轮询照常，托盘计数仍然更新。

### 已知的坑

- GitHub 的 `/notifications` 只返回「参与过」的 thread，不等同于「所有被 @ 的」。
  这是平台 API 的限制，不是实现的 bug。
- `per_page=50` 是上限的一半（GitHub 最多 100）。v1 不做分页 —— 超过 50 条未读时
  用户真正的问题是「该处理通知了」，不是「再给我看 50 条」。
- 系统休眠唤醒后 timer 会漂移。v1 依赖 Electron 的 timer 自然恢复；
  严格做法是监听 `powerMonitor.on('resume')` 强制刷新一次 —— 留到 v2。
