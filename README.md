# dsh-code-cache（代码缓存）

统一的 DeepSeek Harness 代码图谱缓存插件，整合了原生强类型 `cbm_*` 工具面、底栏「代码缓存」实时入口与弹窗、自动引导开关、二进制安装与安全更新助手、部分目录索引（`.cbmignore` / 嵌套子仓）、命中率观测与结构化日志。

## 安装

先移除旧的 `dsh-codebase-memory` 与 `@lovedolove/dsh-codebase-memory-mcp`，然后安装本目录：

```bash
dsh plugin --profile web add /path/to/dsh-code-cache
```

## 常用命令

- `/cbm status` — 查看引擎状态、版本、当前目录缓存与采纳率
- `/cbm install [--prompt]` — 检查或获取自动安装提示词
- `/cbm update [--prompt]` — 检查更新或获取安全更新提示词
- `/cbm scope [show|full|exclude <dir>]` — 查看或管理局部索引范围
- `/cbm index [path] [fast|moderate|full]` — 建立/增量更新索引
- `/cbm rebuild [path] [fast|moderate|full]` — 强制重建索引
- `/cbm mode <observe|nudge|soft_gate>` — 切换路由策略
- `/cbm inject <on|off>` — 开关自动引导
- `/cbm stats` / `/cbm logs` / `/cbm repair` / `/cbm ui`

## 本地开发与验证

```bash
npm run build:client
npm test
```

## 许可

MIT
