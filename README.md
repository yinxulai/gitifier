# Gitifier

常驻 Windows / macOS 系统托盘的 **Git 通知器**：轮询各平台的未读通知（PR review、指派、@提及、CI 失败），用系统原生通知弹出，点击直达网页。

## 当前能力

| 平台 | 状态 |
|---|---|
| GitHub（REST `/notifications`，PAT 认证） | ✅ 已支持 |
| GitLab / Gitee / Gitea | 🚧 即将支持（UI 中灰显） |

v1 只做 GitHub 的**未读通知轮询**，不做 issue/PR 详情页，不做 webhook 服务。

## 开发

```bash
pnpm install          # 依赖（会下载 Electron 二进制）
pnpm dev              # 开发模式，托盘 + 面板窗口
pnpm typecheck        # 三份 tsconfig 全过
pnpm lint             # eslint flat config
pnpm test             # vitest（纯函数单测）
pnpm build            # electron-vite 产出 out/
pnpm pack             # build + electron-builder 出未签名安装包
```

图标是脚本生成的占位资源：

```bash
bash scripts/make-icons.sh   # 需要 ImageMagick 6（convert）
```

## 目录结构

```
src/
  main/                主进程：托盘、窗口、轮询调度、IPC、凭据存储
    providers/         provider 适配器实现（github.ts + 占位）
    store/             凭据 / 设置的 JSON 落盘（手写，没引 electron-store）
  preload/             contextBridge 暴露的 window.gitifier
  shared/              主进程与渲染进程共享的类型 + 纯函数
    providers/         ProviderAdapter 契约、GitHub URL 归一化
    notifications/     排序 / 分组 / reason 文案
  renderer/            React 19 + Tailwind v4 界面
docs/                  调研与架构说明
build/                 打包图标（electron-builder）
resources/             运行时图标（托盘等）
```

## 已知限制

- **未签名、未公证**：macOS 首次打开需要「右键 → 打开」，Windows 会弹 SmartScreen。v1 不做签名，也不做自动更新。
- **只支持 GitHub**：其余 provider 只有接口占位，没有实现。
- **内存占用约 300MB**：Electron 的底线在那儿，别把它当轻量工具。
- **只轮询，不接收 webhook**：桌面端不该要求用户暴露公网端点，轮询是刻意的取舍。
- **凭据就是 PAT**：没有 OAuth Device Flow，需要用户自己建 token。
- **托盘红点**：Windows 是彩色红点；macOS 因为必须用模板图适配明暗菜单栏，未读状态改用「实心圆点」形状表达。

## 文档

- [docs/architecture.md](docs/architecture.md) —— 分层、provider 适配层、凭据安全边界、轮询策略
- [docs/research-2026-12-04.md](docs/research-2026-12-04.md) —— 立项前技术调研
