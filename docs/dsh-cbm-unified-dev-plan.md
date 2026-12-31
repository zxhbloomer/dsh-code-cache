# DSH 代码缓存插件（`dsh-code-cache`）— 完整开发与验收方案

> 插件暂定名：**英文 `dsh-code-cache` / 中文「代码缓存」**（备选见讨论：`dsh-code-atlas`「代码图谱」、`dsh-cbm-studio`「代码记忆工作台」、`dsh-code-radar`「代码雷达」）  
> 文档状态：可直接照单开发并逐条验收的完整技术方案  
> 整合来源：
> - 基座仓库：`dsh-codebase-memory-mcp-main`（`@lovedolove/dsh-codebase-memory-mcp` v0.1.10）
> - 引导仓库：`dsh-codebase-memory-main`（`smter/dsh-codebase-memory` v1.0.0）
> - 宿主架构：`deepseek-ai/deepseek-harness`（DSH 0.2.x，Cordis + `dsh-client-web` + `dsh-client-connection` + `dsh-client-ui-slots` + `dsh-client-ui-sidebar-right` + `dsh-client-ui-conversation`）
> - 上游引擎：`DeusData/codebase-memory-mcp`（CBM，stdio JSON-RPC 2.0 + CLI + CBM Lens UI）

---

## 一、方案总目标与架构定位

以 `dsh-codebase-memory-mcp-main` 为**骨架**（保留其原生 `defineTool` 工具面、跨平台二进制探测、WSL 兼容、脱敏与仓库边界校验、优雅降级、`/cbm` 命令与 Skill），吸收 `dsh-codebase-memory-main` 的**引导与自愈能力**（`tools/post-execute` 决策点提醒、报错纠错、自动建索引与 `agent.inject()`、`bin/cbm-mcp-preflight` 世代冲突自愈），并补齐两边都缺失的**底栏「代码缓存」状态入口与弹窗、路由闭环、增量更新联动、结构化观测日志、采纳率/提速观测台与 6 个 DSH 原生页面入口**。

一次性交付一个**单一统一包**：**`dsh-code-cache`（中文名：代码缓存）**，兼容本地路径安装与 npm/git 安装，彻底取代“同时装两个冲突插件”的做法。

> **独立开发专家评审结论（已完成零记忆复审，对照 `dsh-codebase-memory-main` 与 `dsh-codebase-memory-mcp-main` 全量源码核验）**：
> 1. **完整性**：需求与页面（P0–P6）、安装/更新双轨及提示词、局部索引（`partial`）、25 个 RPC、14 套测试全部闭环。
> 2. **防 Prompt Cache 击穿**：`systemPrompt`（`order: 1450`）**严禁**写入节点数/耗时/时间戳/`stale` 等高频变动字段，仅放极稳定的 `project` 与 `full/partial` 范围边界；动态进度一律走 `post-execute` / `agent.inject()`，保护长会话前缀缓存。
> 3. **Windows 真实路径缺陷补齐**：修复原 `hook.js` 的 `ABSOLUTE_PATH`、`baseName`、`parseProjects` 仅识别 POSIX `/` 路径导致 Windows `D:\...` 完全失效的问题，并支持 `git ls-files` 遇到 `dubious ownership` 时无痛回退。
> 4. **多开与持久化安全**：CBM Lens 端口被其它进程占用时自动顺延 `port..port+10`（若为健康旧 CBM Lens 则直接复用）；全部 JSON 状态文件统一采用 **`.tmp → rename` 原子写**；`installer`/`updater` 全程禁用 `shell: true`，支持官方源校验、`--dry-run` 预检及失败自动回退提示词。
> 5. **成品即装即用**：`client/` 的 JSX 源码预构建为 `dist/client.js`（externalize `react` 与 `@deepseek-ai/*` 匹配 DSH `PLATFORM_MODULES`），随包发布，安装时无需二次构建；`tools.mjs` 的 `ctx.effect` 正确返回注册 disposer。

### 核心数据流

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ DSH Host Runtime (Node.js / Cordis)                                        │
│                                                                            │
│  ┌──────────────┐   ┌───────────────────────────────────────────────────┐  │
│  │ SystemPrompt │   │ Tool Pipeline (dsh-tools)                         │  │
│  │ order: 1450  │◄──┤  tools/pre-execute  (路由门控: allow / soft-deny) │  │
│  │ 动态仓库状态  │   │  tools/execute      (cbm_* 10 个原生强类型工具)   │  │
│  └──────────────┘   │  tools/post-execute (纠错 / 提醒 / 脏标记 / 索引) │  │
│                     │  tools/result       (不可变结果 → 指标 + NDJSON)  │  │
│  ┌──────────────┐   └───────────────┬───────────────────────────────────┘  │
│  │ Skills / Cmd │                   │                                      │
│  │ /cbm *       │                   ▼                                      │
│  └──────────────┘   ┌───────────────────────────────────────────────────┐  │
│                     │ Core Engine & Services                            │  │
│                     │  • IndexManager (状态机 / 队列 / 退避 / git计数)  │  │
│                     │  • WatcherCoordinator (上游状态 + 本地写触发)     │  │
│                     │  • DaemonSupervisor (preflight 自愈 / 熔断器)     │  │
│                     │  • ObservabilityStore (采纳率 / 耗时 / 热点)      │  │
│                     │  • EventLogger (轮转 NDJSON + 脱敏)               │  │
│                     └────────┬───────────────────────────┬──────────────┘  │
│                              │ stdio JSON-RPC 2.0        │ dsh-client-     │
│                              ▼                           │ connection RPC  │
│                     codebase-memory-mcp                  │ + Event Stream  │
│                     (--ui=true --port=9749)              ▼                 │
└──────────────────────────┬───────────────────────┬─────────────────────────┘
                           │ HTTP                  │ Web UI (React + Slots)
                           ▼                       ▼
              http://localhost:9749/       DSH Right Sidebar Tabs + Settings
              (CBM Lens 内嵌浏览器 Tab)    (实时面板 / 索引管理 / 观测 / 日志)
```

> **重要架构约束（已核实 DSH 源码机制）**：
> 1. **禁止依赖 Express/Koa**：DSH Web 端与宿主通过 `@deepseek-ai/dsh-client-connection` 通信（`connection.rpc.handle(channel, handler)` + 事件流），不自行起独立 HTTP 端口。
> 2. **禁止在 `tools/pre-execute` 修改 `exec.arguments`**：DSH 的 `tools/pre-execute` 仅接受 `allow | deny | cancel | ask`，不允许静默把 `grep` 改写为 `cbm_search`。
> 3. **PTC `unknown` 根治方式**：不挂 `@deepseek-ai/dsh-mcp-client`，全部工具经 `ctx.tools.register(defineTool(...))` 注册，参数 schema 仅使用 DSH 支持的标准子集。
> 4. **客户端打包约束**：浏览器端 bundle 必须将 React、Cordis、UI primitives 等外部依赖映射到 `@deepseek-ai/dsh-client-web` 的 `PLATFORM_MODULES`，禁止重复打包 React。

---

## 二、入口与页面规划：底栏入口 + 6 个页面，放在哪里、每页功能清单

### 2.1 总览表（**1 个底栏实时入口及弹窗 P0** + **6 个页面/视图 P1–P6**，全部挂在 DSH 原生槽位，无侵入左栏会话列表）

| 编号 | 名称 | 定位 | 放置位置（DSH 精确槽位 / API） | 打开方式 | 自研 / 复用 |
| --- | --- | --- | --- | --- | --- |
| **P0** | **底栏「代码缓存」按钮与弹窗** | 会话高频快捷入口 + 弹层 | 按钮：`conversation.input.left`（与 `完全权限`、`PUA` 同排）<br>弹窗：`conversation.input.overlay` / `document.body` Portal（防裁切） | 常驻底栏；点击按钮弹出 | **自研** |
| **P1** | **实时总览面板** | 第 1 页 | 右侧边栏 Dock Tab<br>`kind: 'cbm-overview'`<br>body slot: `sidebar.right.pane.tab`<br>id: `dsh-code-cache/overview` | P0 弹窗跳转、右栏 Guide、`/cbm ui`、各子页顶栏 | **自研** |
| **P2** | **索引与仓库管理页** | 第 2 页 | 右侧边栏 Dock Tab<br>`kind: 'cbm-projects'`<br>body slot: `sidebar.right.pane.tab`<br>id: `dsh-code-cache/projects` | P0 弹窗跳转、右栏 Guide、P1 入口、`/cbm projects` | **自研** |
| **P3** | **命中率与提速观测页** | 第 3 页 | 右侧边栏 Dock Tab<br>`kind: 'cbm-metrics'`<br>body slot: `sidebar.right.pane.tab`<br>id: `dsh-code-cache/metrics` | P0 弹窗跳转、右栏 Guide、P1 入口、`/cbm stats` | **自研** |
| **P4** | **结构化日志与排错页** | 第 4 页 | 右侧边栏 Dock Tab<br>`kind: 'cbm-logs'`<br>body slot: `sidebar.right.pane.tab`<br>id: `dsh-code-cache/logs` | 右栏 Guide、P1/P2 错误项跳转、`/cbm logs` | **自研** |
| **P5** | **代码图谱视图（CBM Lens）** | 第 5 页 | 右侧边栏内置 Browser Tab<br>`ctx.sidebarRight.openTab('browser', { params: { url } })` | P0/P1/P2 「打开图谱」按钮、Guide 入口 | **复用**（上游 `--ui=true`） |
| **P6** | **插件设置页** | 第 6 页 | 左栏底部 `sidebar.settings` → Settings → `代码缓存 (dsh-code-cache)` 分组（由 Schemastery `Config` `toJSON()` 自动生成表单） | 左栏底部 Settings 按钮 | **复用**（DSH `dsh-settings`） |

> **导航设计**：P1–P4 注册为 4 个独立 `kind`（支持用户在 DSH 右侧边栏分屏并排停靠，例如左边看 P1/P2、右边看 P4 实时日志），同时 P1–P4 顶部统一渲染一条紧凑的页签导航条（`总览` | `索引管理` | `命中与提速` | `日志排错` | `图谱 ↗` | `设置 ⚙`），点击即切换或打开对应 Tab。
> 右侧边栏 Guide 首页（`guide` 属性）固定注册这 4 个入口（`order`: `40/41/42/43`）。

---

### 2.2 逐页详细功能清单

#### P0：底栏「代码缓存」按钮与弹窗（`conversation.input.left` + `conversation.input.overlay`）
紧邻输入栏左侧 `完全权限` / `PUA` 按钮，一眼判断当前会话工作区有没有可用缓存，并一键建缓存或开关自动引导。

1. **按钮视觉态（紧凑不挤换行）**：
   - 默认文案：`● 代码缓存`（宽屏可配置显示 `● 代码缓存：已就绪` / `局部 2/5` / `未安装` / `未建立`，窄屏自动退化为圆点 + 图标）；
   - **红色**：区分 3 个子态（避免混为一谈）：① `not_installed`（未安装 `codebase-memory-mcp` 二进制）；② `daemon_conflict` / `error`（旧世代 Daemon 冲突或建库失败）；③ `not_indexed`（引擎正常，但当前目录未建缓存）；
   - **琥珀色（脉冲圆点）**：正在安装/更新二进制、正在建立（`indexing`）、增量更新中（`updating`）或代码变更待刷新（`stale`）；
   - **半绿/局部绿（`◐` 或绿底琥珀环）**：**部分目录已缓存（`partial`）**——例如 `D:\2026_project\00_scm` 下仅 `2/5` 个子目录或通过 `.cbmignore` 排除了部分目录，避免“假全量绿灯”误导；
   - **实心绿色**：当前目录全量可用缓存且 `nodes > 0`（`ready`）；
   - **灰色**：非代码目录或超阈值跳过（`skipped`）/ 熔断打开（`circuit_open`）；
   - **轻微角标**：若检测到 `codebase-memory-mcp` 有新版本（低频检查缓存），在按钮角标轻提示（不弹打断弹窗）；
   - 悬停 Tooltip：显示 `目录路径 · 覆盖范围(全量/局部 X/Y) · project · 节点数 · 本会话采纳率 · 二进制版本`。

2. **缓存判定规则与物理目录（双源核对，杜绝误报红/绿）**：
   - **引擎探测（先于目录判定）**：按 `CBM_EXE` → `CODEBASE_MEMORY_EXE` → Windows `%LOCALAPPDATA%\Programs\codebase-memory-mcp\codebase-memory-mcp.exe` / POSIX `~/.local/bin` → `/usr/local/bin` → `/usr/bin` → `cwd` → `PATH` → WSL 互通顺序探测；支持热重连（安装或更新后无需重启 DSH）。
   - **会话目录解析**：读取当前活跃 `session.header.cwd`（如 `D:\2026_project\00_scm`）→ 向上找 `.git`（兼容 worktree `.git` 文件）→ 得到 `gitRoot`；若会话开在父目录且下方存在嵌套独立 git 子仓库或常见模块目录，同时探测子目录列表（上限 2 层，带超时）并匹配各自缓存状态。
   - **真实判定依据（主）**：调用 `list_projects --format json`（或常驻 daemon RPC），按统一规范化的 `root_path`（Windows 统一斜杠 `/` 与盘符大小写，**修复原仓库硬编码 `C-` 盘符 Bug**）反查真实 `project` 名，再经 `index_status` 确认 **`nodes > 0`** 才判绿；若仅部分子目录命中或存在 `.cbmignore`/排除清单，则判为 **`partial`（半绿）**。
   - **真实落盘目录**：
     - 上游图谱缓存库：`~/.cache/codebase-memory-mcp/`（Windows：`%USERPROFILE%\.cache\codebase-memory-mcp\`，或 `CBM_CACHE_DIR` 环境变量）；
     - 可选项目快照（仅 `persistence: true`）：`<repoRoot>/.codebase-memory/graph.db.zst`；
     - 局部排除规则（若启用路径 2）：`<repoRoot>/.cbmignore`（可提示加入 `.git/info/exclude` 避免污染 `git status`）；
     - 插件元数据与局部范围索引：`$DSH_HOME/codebase-memory/projects/<projectId>/code_index.json`、`workspaces/<workspaceId>/scopes.json`、`update_check.json`。

3. **红色状态弹窗（按 3 个子态自适应主操作）**：
   - **`not_installed`（未安装引擎）**：明确提示未检测到 `codebase-memory-mcp` 可执行文件及探测过的路径；提供两个按钮：**「发送自动安装提示词给 DSH」**（推荐，安全可控，附带 `--skip-config` 防误改其它客户端）与 **「直接下载安装」**（受控直装，需二次确认，实时流式显示进度，装完热重连无需重启 DSH）。
   - **`daemon_conflict` / `error`（引擎异常）**：显示失败摘要与 `repairs.log` 末尾，主按钮 **`一键清理旧 Daemon 并修复`**。
   - **`not_indexed`（未建立缓存）**：
     - 顶部：识别到的工作目录（及嵌套子仓/子目录勾选项）、状态徽章 `未建立缓存`、预估有效文件数（`git ls-files` 过滤 `.gitignore` 后）。
     - 主按钮：**`立即建立缓存`** + 模式选择（`fast 快速` / `moderate 推荐` / `full 完整`）+ **可选「仅索引选中子目录 / 生成排除规则」**。
     - 下方指标区：显示 `0 节点 / 0 命中`、上次跳过或失败原因、以及「打开索引管理 (P2)」/「打开日志 (P4)」快捷链接。

4. **绿色 / 半绿状态弹窗（`ready` / `partial`）**：
   - 顶部：目录路径、`project` 名、`ready` / `partial` / `stale` 徽章、Watcher 状态、以及轻量版本行（`引擎 v0.12.1`；有新版时右侧显示 `可更新 v0.13.x` → 点击直达安全更新或复制更新提示词）。
   - **索引范围区（`partial` 时默认展开）**：展示覆盖率条与已索引/排除/未索引子目录清单（例：`● scm_backend (4210 节点)`、`◐ scm_report_frontend (排除 dist/legacy)`、`○ jimureport-example [建索引]`），并支持一键「改为全量」或「编辑排除规则」。
   - **核心开关：「自动引导 DSH 使用缓存」（`autoInject`，开/关即时生效，无需敲斜杠命令）**：
     - 开启时同时激活 4 层机制：① 原生强类型 `cbm_*` 工具（根治 `PTC 模式` 的 `unknown` 参数塌陷）并自动填入真实 `project`；② `systemPrompt` 动态段（`order: 1450`）注明当前已就绪（若为 `partial`，**明确列出已覆盖与未覆盖目录，禁止模型误以为全仓已索引**）；③ 长会话 `tools/post-execute` 决策点提醒与报错纠错（仅对**已覆盖范围**触发）；④ 若下方切换为 `强引导`，启用 `tools/pre-execute` 首次宽泛源码 `grep` 软拦截（同样仅对已覆盖范围触发，原样重试即放行）。
     - 关闭时立刻停止上述 prompt 注入、提醒与软拦截，恢复纯默认 `grep`/`read`（仍保留手动调用 `cbm_*`）。
     - 开关旁提供紧凑二选一：`温和提醒 (nudge)` / `强引导 (soft_gate)`。
   - 快捷动作：`增量更新` / `重建缓存` / `打开图谱 (P5)` / `详细统计与日志 (P3/P4)`。
   - **核心指标区（聚焦“缓存到底被用上了没”）**：
     - 本会话缓存使用率（采纳率）：`cbm_* / (cbm_* + 已覆盖范围源码 grep + 长 read)` + 进度条；
     - 缓存命中 vs 回退次数（区分“未覆盖目录合理回退”）；
     - 自动引导转化率（触发提醒/软拦截后下一步切换 `cbm_*` 比例）；
     - 估算节省字节 / Token；
     - 图谱规模与速度：文件数 / 节点数 / 边数 / 平均耗时（ms）/ 最近更新时间；
     - 分工具一行小计：`搜索 X · 大纲 Y · 片段 Z · 调用链 W`。

#### P1：实时总览面板（`cbm-overview`）
面向“一边写代码一边一眼确认插件是否在干活”的高频会话视图。
1. **顶部健康条**：Daemon 状态灯（`running` / `starting` / `degraded` / `conflict` / `circuit_open`）、可执行文件路径与版本、熔断状态、CBM Lens 地址状态。
2. **当前仓库状态卡**：自动识别当前活跃 session `cwd` 所属 `gitRoot` / worktree、对应 `project` 名、索引状态徽章（`ready`/`indexing`/`updating`/`stale`/`not_indexed`/`skipped`/`error`）、`mode`、节点/边数、Watcher 是否活跃、最近索引时间与耗时。
3. **当前仓库快捷操作按钮组**：`立即索引 (fast)`、`升级/重建 (moderate / full)`、`增量刷新`、`打开图谱 (P5)`、`修复 Daemon`。
4. **当前会话 4 大 KPI 卡片**：
   - CBM 采纳率（`cbmCalls / (cbmCalls + qualifyingGrepOrLongRead)`）
   - 提醒/引导转化率（触发提醒或软拦截后，下一步切换为 CBM 的比例）
   - 估算节省字节 / Token（对比同文件整读与 `cbm_snippet`/`cbm_outline` 返回量）
   - 平均耗时对比（CBM 均值 ms vs `grep`/长 `read` 均值 ms）
5. **路由模式即时切换开关**：`observe`（仅记录）/ `nudge`（温和提醒，默认）/ `soft_gate`（强引导软拦截），修改即时同步后端 Config。
6. **最近决策事件实时流（最新 15 条）**：展示工具名、仓库短名、耗时、结果字节、是否触发提醒/拦截/纠错、是否成功转化；点击任意一条跳转到 P4 对应事件详情。
7. **异常/降级横幅**：当二进制缺失、旧 daemon 世代冲突、连续报错熔断、或当前仓库未索引超阈值时，顶部显示明确原因与一键修复/跳过说明按钮（不静默伪装成“无结果”）。
8. **空态处理**：无活跃仓库或尚未产生工具调用时，显示引导文案与「前往索引管理」按钮。

#### P2：索引与仓库管理页（`cbm-projects`）
全生命周期管理**建立、增量更新、重建、Watcher、Daemon 自愈、黑名单**。
1. **汇总统计条**：已发现仓库总数、已就绪 `ready`、索引中 `indexing/updating`、过期 `stale`、异常/跳过 `error/skipped`、总节点数与总边数。
2. **筛选与检索栏**：按仓库路径/名称搜索；按状态筛选；按是否启用 Watcher 筛选；排序（最近访问 / 节点数 / 状态 / 最近索引时间）。
3. **手动添加并索引仓库**：输入框填写绝对路径（支持自动识别 `gitRoot` 与 worktree）、选择模式（`fast` / `moderate` / `full`）、勾选 `persistence`（是否写出 `.codebase-memory/graph.db.zst`）、点击「立即建立索引」。
4. **仓库与索引主表格**（每行字段）：
   - 仓库路径 & `project` slug（明确标注 Worktree 徽章与主仓库关联）
   - 索引状态（含 `indexing` 实时阶段与耗时）
   - 模式（`fast` / `moderate` / `full`）与 `persistence` 标识
   - 规模（`git ls-files` 有效文件数 / 节点数 / 边数 / 覆盖率）
   - Watcher 状态（上游 Git-poll Watcher 是否活跃 + 本地写触发是否开启）
   - 最近索引时间、最近变更标记时间、最近耗时
   - 失败/跳过原因（如 `over_cap: 38214 > 20000`、`daemon_conflict`、`timeout`）
5. **单仓操作菜单（7 项）**：
   - `建立/增量更新`（`mode: fast`）
   - `重建并升级模式`（弹出紧凑选择框选 `fast`/`moderate`/`full` + `persistence`）
   - `检查变更 (detect_changes)`（弹窗展示受影响的符号与变更摘要）
   - `查看覆盖率 (check_index_coverage)`
   - `切换自动更新 / 强制允许超阈值索引`（针对被 `autoIndexMaxFiles` 拦截的大仓库可人工放行）
   - `打开代码图谱 (P5)`
   - `删除该仓库索引缓存`（清除本地元数据并调用上游删除或重置状态）
   - 展示本地 `~/.cache/codebase-memory-mcp/` 磁盘占用体积，支持单仓清理与全部刷新。
6. **批量操作**：`刷新全部状态`（重新执行 `list_projects --format json` + `index_status`）、`更新所有 stale 仓库`。
7. **后台索引任务队列面板**：展示正在运行与等待中的索引任务（仓库、模式、触发来源 `auto`/`manual`/`watcher`/`post-edit`、已运行时间、取消按钮）、以及最近 10 条完成/失败任务记录。
8. **Daemon 运维与自愈区块**：当前 PID、启动参数（`--ui`/`--port`）、Preflight 最近探测结果（`healthy` / `generation_conflict` / `timeout`）、熔断器状态与失败计数、`重启 Daemon` 按钮、`清理旧世代 Daemon 并自愈` 按钮、最近 `repairs.log` 摘要。

#### P3：命中率与提速观测页（`cbm-metrics`）
回答“到底有没有用起来、到底省了多少时间和 Token、哪里还在漏用 `grep`”。
1. **全局筛选栏**：时间范围（`当前会话` / `24 小时` / `7 天` / `30 天` / `全部`）、按仓库筛选、按 Session 筛选、`导出 JSON` / `导出 CSV`、`重置统计（二次确认）`。
2. **采纳率漏斗图（SVG/轻量图表，零重型依赖）**：
   - 第 1 层：符合条件的源码探索调用总数（`cbm_*` 查询 + 源码 `grep` + 源码 `bash grep` + 源码长 `read`）
   - 第 2 层：主动命中 CBM 数 vs 退回内置 `grep`/`read` 数（含未索引合理放行数）
   - 第 3 层：已索引场景下触发 `nudge` / `soft_gate` 次数
   - 第 4 层：**下一步（N+1 步）真实切换为 CBM 次数与转化率**
3. **耗时对比图**：按工具分组展示 P50 / P95 / Avg 耗时（ms）对比：`cbm_search`、`cbm_outline`、`cbm_snippet`、`cbm_trace`、`cbm_arch`、`cbm_search_code` vs `grep`、`bash grep`、长 `read`。
4. **上下文与 Token 节省面板**：累计返回字节数、按 `chars / 4`（可注记为估算值）计算的 Token 消耗、以及基于同会话长 `read` 均值推导的节省对比；拆分 `cbm_snippet`/`cbm_outline` 替代整读的贡献。
5. **工具健康与成功率表格**：全部 10 个 `cbm_*` 工具的调用次数、成功率、报错次数、降级次数、熔断次数、平均返回字节数、平均耗时。
6. **热点泄漏榜（Top 20）**：列出**仓库已索引**但仍被频繁 `grep` / `bash grep` / 长 `read` 的目标文件、目录、命令模式，显示触发次数、最近一次是否发过提醒、点击可跳 P4 过滤对应记录，帮助精准优化 prompt 或规则。
7. **路由模式效果对比表**：按 `observe` / `nudge` / `soft_gate` 分桶统计采纳率、重试率、平均步数与报错率，直接支撑 A/B 验收。
8. **时间趋势图**：按小时/按天展示 CBM 采纳率与调用量曲线。

#### P4：结构化日志与排错页（`cbm-logs`）
专门用于确认“为什么没建索引 / 为什么没提醒 / 为什么报错 / 发生了哪次自愈”。
1. **实时日志开关**：`实时跟随 (Auto-scroll)` 开关、`暂停/继续` 按钮、`刷新` 按钮。
2. **多维筛选栏**：
   - 日志级别：`debug` / `info` / `warn` / `error`（多选）
   - 事件类型：`index.*`、`watcher.*`、`tool.*`、`nudge.*`、`gate.*`、`correction.*`、`daemon.*`、`circuit.*`
   - 仓库下拉、Session ID 筛选、关键词搜索（正则可选）
3. **结构化日志列表**（分页/虚拟滚动）：时间、级别徽章、事件类型、仓库短名、Session 短 ID、一行人类可读摘要、耗时 / 字节数标签。
4. **单条事件详情抽屉**：展开完整 JSON（所有参数与片段经过 `redact.mjs` 脱敏）、触发的源码判定规则、关联错误原文、匹配到的纠错规则 ID、后续 N+1 步是否切换 CBM。
5. **错误签名与纠错聚合视图**（侧栏折叠或顶部子标签）：按 `tool | errorSignature` 聚合同类报错次数、最近发生时间、自动纠错发送次数、关联 `correction` 规则是否生效。
6. **源码判定与路径解析测试器**：输入任意 `tool`（`read` / `grep` / `bash`）+ 路径/命令字符串，实时输出：
   - `isSourceWork` 判定结果及命中的 `includeSource` / `excludeSource` 正则；
   - 解析出的 `observedPath` → `realpath` → `gitRoot` → `project` slug；
   - 当前索引状态与路由决策预测（`allow` / `nudge` / `soft_gate deny`）。
7. **日志管理动作**：`下载 NDJSON`、`复制当前筛选结果`、`手动轮转/清空日志`、显示当前日志文件大小与轮转上限。

#### P5：代码图谱视图（内嵌 CBM Lens）
- 直接复用 `@deepseek-ai/dsh-client-ui-sidebar-browser`：
  `ctx.sidebarRight.openTab('browser', { params: { url: 'http://localhost:<port>/' } })`。
- 前置检查：若 `uiEnabled === false` 或 daemon 未就绪，在 P1/P2 点击时给出提示并提供一键启动/打开设置。

#### P6：插件设置页（DSH 原生 Settings）
- 由 `Config` Schemastery schema 自动生成，覆盖第 七 节列出的全部配置项（分为 4 个逻辑注释组），支持热更新与 profile 持久化。

---

## 三、完整包结构与文件清单

```text
dsh-code-cache/
├── package.json                 # exports: ., ./tools, ./engine, ./client, ./hook, ./server, ./config, ./package.json
├── cordis.patch.yml             # 单 bundle 插入宿主行 + dsh.client 浏览器行
├── bin/
│   └── cbm-mcp-preflight        # 保留并增强（支持 json 探测输出 + 跨平台 PID 安全校验）
├── skills/
│   └── codebase-memory/
│       └── SKILL.md             # 更新覆盖全部 10 个工具与新路由策略
├── locale/
│   ├── zh.json                  # 中文元信息（代码缓存）
│   └── en.json                  # 英文元信息（Code Cache）
├── src/                         # Host 运行时层（Node.js）
│   ├── index.mjs                # Cordis 入口：组装所有服务、注入可选能力、统一 Config schema
│   ├── config.mjs               # 单源真相 Schemastery Config + resolveConfig + 正则安全校验
│   ├── types.mjs                # 常量/枚举（INDEX_STATUS, ROUTE_MODE, EVENT_TYPES, DEFAULT_*）
│   ├── redact.mjs               # 统一脱敏器（扩充输出与日志参数摘要脱敏）
│   ├── discovery.mjs            # 路径解析/边界防护/gitRoot(worktree)/嵌套子仓发现/LOCALAPPDATA/盘符修复
│   ├── installer.mjs            # 二进制存在探测、安装来源识别(script/npm/pip/custom)、受控直装
│   ├── updater.mjs              # 低频 GitHub Release 检查(ETag缓存)、原子安全升级(停Daemon→更新→重探→热重连)
│   ├── agentPrompts.mjs         # 可直接注入/复制的跨平台「自动安装 / 自动更新 / 局部索引」提示词生成器
│   ├── preflight.mjs            # Node 原生 preflight 探测与旧 daemon 世代自愈（跨平台 + 日志）
│   ├── client.mjs               # stdio JSON-RPC 2.0 客户端 + refreshExePath热重连 + 退避熔断
│   ├── engine.mjs               # CodeIntelligenceEngine + 全局 IndexManager 状态机 + ScopeManager(局部索引)
│   ├── watcher.mjs              # WatcherCoordinator（上游状态核查 + 本地写触发 + 可选 fs.watch）
│   ├── tools.mjs                # 10 个原生 defineTool 工具定义与注册（含自动 project 解析）
│   ├── router.mjs               # pre-execute / post-execute / result 管线（autoInject/范围防误导/门控/纠错/提醒）
│   ├── corrections.mjs          # 报错签名解析与纠正规则库（继承并扩展 smter 实测规则）
│   ├── prompt.mjs               # systemPrompt 动态段（order: 1450，注明 ready/partial 覆盖与排除范围）
│   ├── skills.mjs               # bundled Skill provider（修复补上 scope.effect 释放）
│   ├── commands.mjs             # /cbm 全套斜杠命令（status/projects/index/rebuild/stats/logs/repair/ui/mode/inject/install/update/scope）
│   ├── logger.mjs               # 轮转 NDJSON EventLogger（异步缓冲、大小上限、严禁写 stdout）
│   ├── metrics.mjs              # ObservabilityStore（采纳率漏斗/耗时分位/Token估算/热点泄漏榜/持久化）
│   └── rpc.mjs                  # dsh-client-connection RPC 注册与实时事件广播（25 个 channel）
├── client/                      # Browser UI 层（构建为符合 PLATFORM_MODULES 的 client bundle）
│   ├── index.mjs                # 客户端 Cordis 入口：注册 P0 底栏插槽 + 4 个 sidebarRightTabs
│   ├── api.mjs                  # 封装 dsh-client-connection RPC 调用与事件订阅 hook
│   ├── components/
│   │   ├── ComposerCacheButton.jsx # P0 底栏「代码缓存」圆点/半绿/角标状态按钮（conversation.input.left）
│   │   ├── CachePopover.jsx     # P0 点击弹窗（未安装引导/未建库/全量或局部范围/自动引导开关/更新入口）
│   │   ├── BinarySetupBar.jsx   # 安装/更新进度条与「发送提示词给 DSH / 直接执行」双轨动作组件
│   │   ├── ScopeTreeList.jsx    # 父目录与子目录/排除规则局部覆盖树组件（P0/P2 复用）
│   │   ├── NavHeader.jsx        # P1–P4 通用顶栏导航（含 P5 图谱、P6 设置跳转）
│   │   ├── StatusBadge.jsx      # 索引/局部/Daemon/Watcher 状态徽章
│   │   ├── FunnelChart.jsx      # 轻量 SVG 采纳率漏斗图
│   │   ├── LatencyChart.jsx     # 轻量 SVG 耗时 P50/P95 对比柱状图
│   │   ├── TrendChart.jsx       # 轻量 SVG 按小时/按天趋势图
│   │   └── RuleTester.jsx       # 源码判定、覆盖范围命中与 project 解析测试器
│   └── pages/
│       ├── OverviewPage.jsx     # P1 实时总览面板（含二进制与插件双版本行 + 更新入口）
│       ├── ProjectsPage.jsx     # P2 索引与仓库管理页（父子作用域树 + .cbmignore 管理）
│       ├── MetricsPage.jsx      # P3 命中率与提速观测页
│       └── LogsPage.jsx         # P4 结构化日志与排错页
└── test/                        # node --test 全量自动化测试
    ├── discovery.test.mjs       # 路径边界、symlink、Windows 全盘符、LOCALAPPDATA、worktree、嵌套子仓
    ├── installer.test.mjs       # 存在探测、安装来源识别、--skip-config 参数构造、流式输出与热重连
    ├── updater.test.mjs         # 版本比较、ETag 缓存、离线静默失败、停 daemon→更新→校验→自愈闭环
    ├── scope.test.mjs           # partial_cbmignore / partial_subdirs 归并、排除规则与覆盖率计算、路由不误拦
    ├── preflight.test.mjs       # 桩二进制验证健康/世代冲突/超时/熔断恢复
    ├── client.test.mjs          # 真子进程假 MCP 握手、热刷新路径、超时、AbortError、退避熔断
    ├── engine.test.mjs          # 状态机流转、并发去重、degraded 不锁死、失败退避重试
    ├── watcher.test.mjs         # 去抖、写操作脏标记、排除规则、停止释放
    ├── tools.test.mjs           # 10 个工具 schema 合法性（验证零 PTC unknown）、参数清洗、脱敏
    ├── router.test.mjs          # autoInject 开关、partial 范围防误导、pre-execute 软引导与防死循环、转化统计
    ├── metrics.test.mjs         # 漏斗计算、P50/P95、Token 估算、热点泄漏榜、持久化恢复
    ├── logger.test.mjs          # NDJSON 格式、脱敏、轮转、筛选、不污染 stdout
    ├── rpc.test.mjs             # 25 个 RPC channel 契约与事件广播
    └── dsh-services.test.mjs    # Cordis 生命周期（含 skill provider 完整卸载无泄漏）
```

---

## 四、核心子系统完整设计规范

### 4.1 10 个原生强类型工具（彻底消除 PTC `unknown` Bug）

所有工具参数 schema 仅使用 DSH `assertSupportedJsonSchema` 允许的基础关键词（`type`、`properties`、`required`、`description`、`enum`、`additionalProperties`），**禁止** `$schema`、`minItems`、`maxItems`、`exclusiveMinimum`、`maximum`。

| 工具名 | 上游 MCP 工具 | 核心参数 | 关键修复与增强 |
| --- | --- | --- | --- |
| `cbm_projects` | `list_projects` | `reason` (string, req) | 优先 `--format json`/结构化返回；degraded 补齐 `message` |
| `cbm_search` | `search_graph` | `name_pattern?`, `label?` (enum), `file_path_pattern?`, `project?`, `repo?`, `limit?` | **绝不透传空 `semantic_query`**；兼容 `query`/`filePattern` 别名 |
| `cbm_outline` | `get_file_outline` | `file_path` (string, req), `project?`, `repo?` | **新增**：直接拿文件符号大纲，替代百行以上整文件 `read` |
| `cbm_snippet` | `get_code_snippet` | `qualified_name` (req), `file_path?`, `start_line?`, `max_lines?`, `end_line?`, `project?`, `repo?` | **修复**：`end_line` 换算为 `max_lines`（`end - start + 1`）并真正透传；保留边界校验与脱敏 |
| `cbm_trace` | `trace_path` | `symbol` (req), `direction?` (enum: `inbound/outbound/both`), `max_depth?`, `project?`, `repo?` | 保留兼容别名，默认值明确 |
| `cbm_arch` | `get_architecture` | `directory?`, `depth?`, `project?`, `repo?` | **修复**：真正把 `depth` 传给上游 `client.getArchitecture` |
| `cbm_search_code` | `search_code` | `query` (req), `file_pattern?`, `limit?`, `project?`, `repo?` | 映射 `query -> pattern`；保留脱敏 |
| `cbm_index` | `index_repository` | `repo?`, `mode?` (`fast/moderate/full`), `persistence?`, `force?` | **新增**：走 `IndexManager` 统一队列与护栏，支持显式建/重建索引 |
| `cbm_status` | `index_status` + `check_index_coverage` | `repo?`, `project?` | **新增**：返回本地状态机 + 上游节点/边/Watcher/覆盖率 |
| `cbm_changes` | `detect_changes` | `repo?`, `project?`, `base_branch?` | **新增**：暴露 `engine.mjs` 已有但未注册的变更影响分析 |

**统一的 `project` 自动解析优先级**（所有带 `repo`/`project` 的工具共用）：
1. 显式传入的 `project`；
2. 显式传入的 `file_path` / `repo` → `realpathSync` → 向上查找 `.git`（目录或 worktree 文件）→ 查 `list_projects` 精确路径映射 → 未命中则用修复后的 `cbmProjectName(gitRoot)`；
3. 当前 `exec.agent` / `session.header.cwd` → 同上解析。

---

### 4.2 Preflight 世代冲突自愈与熔断器（`src/preflight.mjs` + `src/client.mjs`）

1. **启动前探测**：复用 `bin/cbm-mcp-preflight` 逻辑（并内置 Node 实现以便 Windows/无 bash 环境可用）：
   - 执行 `<bin> cli list_projects`（`stdin: 'ignore'`，超时上限 `4000ms`）；
   - 返回码 0 → 健康；
   - stderr 命中 `could not be verified safely` / `pre-coordination or unverified` / `exact-build admission` → **判定为旧 daemon 世代冲突**；
   - 自动查杀匹配 `codebase-memory-mcp --cbm-daemon-internal` 的旧进程（排除自身/父进程/PID 1），SIGTERM 等待 5s 未退再 SIGKILL，二次探测并记录 `daemon.repair` 事件；
   - 其他超时只记日志不阻塞工具面。
2. **进程内退避与熔断器**：
   - 替换现有“每次工具调用无退避无限重拉 30s 超时”行为；
   - 连续启动或 RPC 致命失败 `circuitFailureThreshold` 次（默认 `3`）→ 熔断器打开（`circuit_open`），冷却 `circuitResetMs`（默认 `60000ms`）；
   - 熔断期间：所有 `cbm_*` 快速返回 `degraded`（<1ms），路由管线自动降级为静默 `allow` 放行 `grep`/`read`，P1 顶部标红提示，并支持在 P2 一键手动重置熔断并重连。

---

### 4.3 索引生命周期状态机与双层更新策略

状态枚举（冻结 `INDEX_STATUS`）：
`not_indexed` | `queued` | `indexing` | `ready` | `updating` | `stale` | `degraded` | `error` | `skipped`

1. **准确发现与大小护栏**：
   - `parseProjects` 强制调用 `list_projects --format json`（JSON 解析失败才走容错正则，彻底弃用脆弱空白切分）；
   - 文件数估算在 git 仓库内优先执行 `git ls-files -co --exclude-standard`（受超时保护），非 git 仓库才回退 `discoverRepository`；
   - 超过 `autoIndexMaxFiles`（默认 `20000`）时写入状态 `skipped` + 原因 `over_cap`，但在 P2 可人工点击「强制索引」突破限制。
2. **并发控制与失败退避**：
   - 插件级全局 `IndexManager`（非 `WeakMap(agent)`）；
   - 同仓库并发请求复用同一 Promise；全局最大并发索引数 `maxConcurrentIndex`（默认 `2`）；
   - **修复 `degraded` 死锁**：`if (this.isDegraded)` 移入 `try/finally` 内或直接早返回而不写入 `activeOperations`；
   - **修复永不重试**：索引失败记录 `retryAfter = now + backoffMs`（30s → 120s → 300s 指数退避，最多 `3` 次），不再在调用前永久写入 `attempted`。
3. **自动首次建索引 + 渐进升级**：
   - 首次观察到未索引源码 git 仓库 → 后台入队 `index_repository({ repo_path: root, mode: autoIndexMode, async: true })`（默认 `fast`）；
   - 完成后主动调 `index_status` 拉取 `nodes`/`edges`/`watcherActive`；
   - 写入持久化元数据，并向触发的 `agent` 调 `agent.inject(notice(...))` 递交准确 `project` 和一条可立即粘贴的 `cbm_search` 示例；同时广播 SSE/RPC 事件更新 P1/P2 UI。
4. **双层增量更新机制（有新代码自动保持新鲜）**：
   - **第一层（优先）**：调用 `index_status` 确认上游 CBM 自带的 Git-poll Watcher（`auto_watch`，5–60s）是否活跃；若活跃，只做状态同步与展示，不重复折腾；
   - **第二层（事件驱动补充）**：在 `tools/post-execute` 监听成功执行的 `edit`、`write`、以及 `bash` 中匹配 `git\s+(pull|checkout|switch|merge|rebase|cherry-pick|reset|worktree\s+add)` 的命令：
     - 解析目标仓库 → 立刻标为 `stale`；
     - 经 `reindexDebounceMs`（默认 `3000ms`）防抖后，若上游 watcher 未活跃或命令属于分支切换，自动入队 `indexIncremental`（继承该仓上次显式 `mode` 与 `persistence`）；
   - **第三层（可选兜底）**：`localFsWatch` 默认 `false`（因为 Linux/大仓库下递归 `fs.watch` 耗句柄且易抖动），需要时可在 P6 设置开启（复用 `src/watcher.mjs` 改造版）。

---

### 4.4 智能路由管线（`src/router.mjs`）

在 `ctx.on` 同时挂载三个 DSH 标准管线钩子：

1. **`tools/pre-execute`（前置路由门控）**
   - 当 `routeMode !== 'soft_gate'`，或目标路径**不属于已就绪索引的源码仓库**，或熔断器打开，或属于精确单行读取（已知行号范围 `< minLines`）：**一律 `allow`**（如未索引则顺便后台触发 `autoIndex`）。
   - 当 `routeMode === 'soft_gate'` 且**同时满足**以下条件时，对**首次**宽泛源码 `grep` / `bash grep` 返回 `{ kind: 'deny', reason }`:
     - 目标所属仓库状态为 `ready` 或 `updating`（有可用索引）；
     - 命中源码过滤器（`isSourceWork === true`）；
     - 近期 `softGateCooldown`（默认 `6`）次内未对该 `(agent, pattern)` 拒绝过；
     - `reason` 只给**唯一一条**可直接复制执行的精准调用（包含真实 `project` 名），例如：
       `该仓库已建立代码图谱索引（project="xxx"）。请优先调用 cbm_search({ project: "xxx", name_pattern: "..." }) 或 cbm_trace(...)；若图谱无结果或确实需要纯文本匹配，可原样重试本次 grep（将自动放行）。`
   - **防死循环保证**：一旦模型在同一 `(agent, normalizedPattern)` 上紧接着重试 `grep`，或上一步任意 `cbm_*` 返回空/报错，`pre-execute` **无条件 `allow`** 并记为 `gate.allow`（`reason: 'retry_after_deny'` 或 `'cbm_empty_fallback'`）。

2. **`tools/post-execute`（决策点提醒 + 报错纠错 + 脏标记）**
   - **纠错分支**：若 `cbm_*`（或配置前缀的 MCP 工具）返回 `isError === true`，提取错误文本 → 匹配 `corrections.mjs` 规则（包含 `REQUIRED_PARAMETER`、`mutually exclusive`、`invalid_cursor`、`could not be verified safely`、`pre-coordination or unverified`）→ 同签名按 `errorRepeat`（默认第 1 次及每 3 次）注入 `additionalContexts`。若是 daemon 世代冲突报错，同时异步触发 `preflight.repair()`！
   - **提醒分支**：若为源码 `grep` / `bash grep` / 行数 `>= minLines` 的 `read`：
     - 异步调用 `indexManager.ensureIndexed(root, agent)`；
     - 若仓库已 `ready` 且 `routeMode === 'nudge'` 且命中 `cooldown` 节奏（第 1 次及每 N 次）→ 注入携带**真实 `project` 名**与 `cbm_search`/`cbm_outline` 示例的 `additionalContexts`；
     - 登记“待转化追踪槽位” `{ agentId, sessionId, triggerEventId, ts }`，用于下一步计算 `followup.switchedToCbm`。
   - **脏标记分支**：若为成功的 `edit`/`write`/git 变更 `bash` → 调用 `watcherCoordinator.markDirty(root, reason)`。

3. **`tools/result`（权威不可变观测采集）**
   - 记录最终耗时 `durationMs`、返回字节数 `resultBytes`、估算 token `Math.ceil(resultBytes / 4)`、`isError`、`isCbm`、`isQualifyingSourceOp`、`project`、`repoRoot`、`filePath/pattern`（脱敏）。
   - 检查上一步是否存在待转化追踪槽位：若本次为 `cbm_*` 调用，记 `followup.switchedToCbm = true` 并写入 `ObservabilityStore` 与 `EventLogger`。

---

### 4.5 System Prompt、Skill 与 `/cbm` 斜杠命令

- **`src/prompt.mjs`**：注册 `section({ name: 'codebase-memory:guidance', order: 1450, interpolate: false, text })` —— 从原 `LoveDoLove` 的 `3040` **前移到 `1450`**（紧贴 `tool:grep` 1500 之前）。**Prompt Cache 保护规则**：段落内仅包含极稳定的 `project` 名、`scopeMode`（`full` / `partial`）及 `coveredPaths`/`excludedDirs` 列表；**严禁**写入 `nodes` 数量、`lastIndexedAt`、`stale`、命中率等易变字段（实时动态通知全部走 `post-execute` / `agent.inject()`），避免击穿长会话前缀缓存。当状态为 `partial` 时，强制明确告诫模型“未列出的子目录未建立缓存，检索这些目录请直接用 `grep`/`read`，不要假设符号不存在”。**修正原文案 `cbm_projects()` 缺必填 `reason` 的错误**，改为 `cbm_projects({ reason: "..." })`。
- **`src/skills.mjs`**：保留 `rank: 600` 的 bundled skill，**修复用 `scope.effect` 包裹注册返回 disposer**，卸载无泄漏；更新 `SKILL.md` 覆盖全部 10 个工具。
- **`src/commands.mjs`**：扩展 `/cbm` 命令支持子命令：
  - `/cbm` 或 `/cbm status`：Daemon 状态、可执行路径与版本（含是否有新版）、熔断器、UI 地址、当前仓库状态（含 `partial` 范围）、今日采纳率；
  - `/cbm install` / `/cbm update`：查看或触发安装/更新（支持 `--prompt` 输出跨平台提示词）；
  - `/cbm scope [full|show|exclude <dir>]`：查看或管理当前目录局部索引范围；
  - `/cbm projects`：列出全部仓库与父子作用域表；
  - `/cbm index [path] [fast|moderate|full]`：手动触发建索引；
  - `/cbm rebuild [path] [fast|moderate|full]`：强制重建；
  - `/cbm stats`：打印采纳率漏斗、耗时对比与 Top 5 热点泄漏；
  - `/cbm logs [n] [filter]`：打印最近 N 条脱敏事件；
  - `/cbm mode <observe|nudge|soft_gate>`：即时切换路由模式；
  - `/cbm inject <on|off>`：即时开关自动引导；
  - `/cbm repair`：执行 preflight 探测并自愈旧世代 daemon；
  - `/cbm ui`：返回可点击的图谱地址与右栏打开提示。

---

### 4.6 二进制安装探测、版本更新检测与安全升级闭环（`installer.mjs` / `updater.mjs` / `agentPrompts.mjs`）

> 关键背景：安装 npm 插件 `dsh-code-cache` **不会自动带上原生二进制 `codebase-memory-mcp`**；且上游版本更新后，如果内存里还留着旧 `--cbm-daemon-internal`，会立刻触发“写索引全废、读仍正常”的世代冲突。Windows 下运行中的 exe 还会因文件锁导致覆盖更新报错。

#### 4.6.1 安装状态探测与双轨安装
1. **探测路径顺序（修复 `LOCALAPPDATA` 缺陷）**：
   `CBM_EXE` → `CODEBASE_MEMORY_EXE` → Windows `join(env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'Programs', 'codebase-memory-mcp', 'codebase-memory-mcp.exe')` / POSIX `~/.local/bin/codebase-memory-mcp` → `/usr/local/bin` → `/usr/bin` → `cwd` → `PATH` → WSL 互通。
2. **安装来源识别（用于后续匹配更新通道）**：
   根据规范化路径识别 `script`（默认安装目录）/ `npm`（含 `node_modules` 或 `.cmd` shim）/ `pip`（含 `site-packages`、`pipx`、`Scripts`）/ `custom`（`CBM_EXE` 等自定义路径）。
3. **双轨安装（推荐提示词 + 可选受控直装）**：
   - **轨道 A（默认推荐）：生成/发送「自动安装提示词」给 DSH** —— 兼容企业代理、Windows ExecutionPolicy、Defender SmartScreen 与离线内网，且全过程用户可见可中断；
   - **轨道 B（可选受控直装，需二次确认）**：宿主 `spawn` 执行对应平台安装命令，**强制传 `--skip-config`**（避免安装器自动去改 Claude Code / Zed 等其它客户端配置），stdout/stderr 流式推送到弹窗 `BinarySetupBar` 与 P4 日志；
   - **零重启热生效**：无论哪条轨道完成后，调用 `client.refreshExePath()` 重新探测并拉起 Daemon（修复原仓库构造期写死 `exePath` 必须重启 DSH 的问题）。

#### 4.6.2 版本更新检查与原子安全升级
1. **低频非阻塞检测**：
   - 本地版本：执行 `<exe> --version` 解析 SemVer（如 `0.12.1`）；
   - 远端最新版本：后台请求 `https://api.github.com/repos/DeusData/codebase-memory-mcp/releases/latest`（超时 `5s`），携带 `If-None-Match` `ETag` 防止触发 GitHub 匿名 60次/小时限流；结果缓存到 `$DSH_HOME/codebase-memory/update_check.json`，默认间隔 `24h`（可设 `checkUpdates: false` 适配离线环境）；
   - **双版本清晰分开**：UI 与状态始终区分展示「`dsh-code-cache` 插件版本」与「`codebase-memory-mcp` 引擎版本」。
2. **5 步原子升级闭环（严禁直接粗暴覆盖文件！）**：
   1. **记录升级前版本**与当前运行 Daemon PID；
   2. **优雅停止旧 Daemon**：执行 `<exe> daemon stop`（Windows 必做，解除 exe 文件锁！），超时仍存活则按 `preflight.mjs` 安全查杀 `--cbm-daemon-internal`；
   3. **按安装来源执行更新**（均优先带 `--skip-config`）：
      - `script`：Windows `install.ps1 --skip-config` / POSIX `install.sh --skip-config`；
      - `npm`：`npm install -g codebase-memory-mcp@latest`；
      - `pip`：`pip install -U codebase-memory-mcp`（或 `pipx upgrade`）；
      - 若先试 `codebase-memory-mcp update`，**必须二次执行 `--version` 核实版本是否真正变化**（部分版本仅打印更新指令，不实际替换二进制）；
   4. **Preflight 健康探测 + `client.refreshExePath()` 热重连**；
   5. **写入升级日志与结果摘要**：记录 `fromVersion → toVersion`；若跨次版本且用户旧索引存在异常，提示可在 P2 按需重建（不强制清空缓存）。

#### 4.6.3 可直接发送给 DSH 的提示词模板（`src/agentPrompts.mjs` 动态填入 OS/路径/来源）

**① 自动安装提示词模板（点击 P0 红色 `not_installed` 弹窗「让 DSH 自动安装」生成）：**
```text
请帮我在当前环境自动安装 codebase-memory-mcp 二进制（供 dsh-code-cache 插件使用），严格遵守以下要求：
1. 当前系统：{{platform}}；目标目录：{{targetDir}}。
2. 安装时必须只装二进制，不要修改其它 AI 客户端配置（必须带 --skip-config）：
   - Windows (PowerShell)：下载 https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/install.ps1 到临时文件，执行 Unblock-File 后运行 .\install.ps1 --skip-config；若执行策略拦截，使用 Set-ExecutionPolicy -Scope Process Bypass -Force 仅对当前进程放行。
   - macOS / Linux：执行 curl -fsSL https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/install.sh | bash -s -- --skip-config
3. 如果 GitHub 直连/代理下载失败，请先说明原因，再尝试备选方案（npm install -g codebase-memory-mcp 或 pip install codebase-memory-mcp），或指导我从 https://github.com/DeusData/codebase-memory-mcp/releases 手动下载后设置环境变量 CBM_EXE。
4. 安装完成后执行 codebase-memory-mcp --version（Windows 若 PATH 未刷新，直接查 "{{targetExe}}" --version）确认输出版本号。
5. 完成后不要擅自修改我的仓库代码或其它 MCP 配置，最后向我汇报：安装路径、实际版本号、以及是否需要设置 CBM_EXE。
```

**② 自动更新提示词模板（检测到新版本点击「发送更新提示词」生成）：**
```text
请帮我将本机 codebase-memory-mcp 从 {{currentVersion}} 安全更新到 {{latestVersion}}，严格遵守以下要求：
1. 当前可执行路径：{{exePath}}（识别来源：{{installSource}}）。
2. 先停止后台旧 Daemon，避免 Windows 文件被占用及升级后出现「旧 daemon 世代冲突」：
   - 执行 "{{exePath}}" daemon stop（若仍有 codebase-memory-mcp --cbm-daemon-internal 残留进程，再安全结束）。
3. 按来源执行更新（必须保留 --skip-config，不要改其它 AI 客户端配置）：
   - script (Windows)：下载最新 install.ps1 并运行 .\install.ps1 --skip-config
   - script (macOS/Linux)：curl -fsSL https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/install.sh | bash -s -- --skip-config
   - npm：npm install -g codebase-memory-mcp@latest
   - pip：pip install -U codebase-memory-mcp
   - custom：提示我下载 Release {{latestVersion}} 并替换 {{exePath}}
   （注：即使运行 codebase-memory-mcp update，也请随后校验版本号是否真的变为 {{latestVersion}}。）
4. 更新完成后依次验证：
   - "{{exePath}}" --version 确认版本已升级；
   - "{{exePath}}" cli list_projects 确认无 "could not be verified safely" / "pre-coordination or unverified" 世代冲突报错。
5. 完成后汇报：旧版本 → 新版本、Daemon 健康状态、以及是否遇到回退或需要我重启 DSH。
```

---

### 4.7 部分目录索引（Scoped / Partial Indexing）深度方案（`ScopeManager`）

针对用户工作区开在父目录（如 `D:\2026_project\00_scm`，包含 `scm_backend`、`scm_report_frontend`、`jimureport-example` 等）或超大 monorepo 只想索引部分目录的场景：

#### 4.7.1 结论：有必要，而且必须防“假全量绿灯”
1. **必要性**：大目录/混合多项目全量建库易超 `autoIndexMaxFiles`、耗内存且跨无关子项目污染图谱；仅索引当下开发模块速度更快、命中更准。
2. **最大风险**：如果只索引了 1 个子目录但底栏仍亮实心绿灯，DSH 对其余未索引目录调 `cbm_search` 会返回空并误判“符号不存在”。**因此必须引入独立的 `partial` 视觉态、覆盖范围元数据与路由防误导。**

#### 4.7.2 两条实现路径的真实能力边界与选型规则

| 场景 | 推荐路径 | 实现方式 | 优势 | 真实限制与注意点 |
| --- | --- | --- | --- | --- |
| **嵌套独立 Git 子仓库**（如父目录下各子目录自带 `.git`） | **路径 1：按子仓独立 `project`** | 对每个子仓分别调 `index_repository({ repo_path: "<parent>/<subrepo>" })` | 物理完全隔离、独立 Watcher、零污染 | 跨子仓调用链不自动联通；父目录打开时需聚合展示子仓清单 |
| **同一 Git 仓库内的部分子目录** | **路径 2（首选）：根目录单 `project` + `.cbmignore`** | 在 `<repoRoot>/.cbmignore` 写入 `gitignore` 风格排除规则（排除不需要的大目录，仅保留目标目录），上游原生支持并回传 `excluded: { dirs, count }` | 保留跨模块调用链、100% 兼容上游 `root_path` 锚定与 `check_index_coverage` | **踩坑提醒**：上游遍历不进入已排除的父目录，不能单靠 `!parent/child` 救回，必须先 `!parent/`；若不想提交 `.cbmignore` 到 Git，可一键将其文件名写入 `<repoRoot>/.git/info/exclude` |
| **同一 Git 仓库内的高级拆分需求** | **路径 1b（按需探测，实验）** | 传入 `<repoRoot>/<subdir>` 给 `index_repository` | 可极端拆分超大 monorepo 避免单库内存瓶颈 | **必须先实测核对返回 `root_path`**：若当前 CBM 版本将其自动提升回 `gitRoot` 或拒绝 worktree 子路径，立刻如实提示并回退到路径 2 |

#### 4.7.3 数据保存位置分层
1. **真实图谱数据（上游管理）**：`~/.cache/codebase-memory-mcp/`（Windows：`%USERPROFILE%\.cache\codebase-memory-mcp\` 或 `CBM_CACHE_DIR`）—— 每个独立 `project` 一份图库。
2. **排除规则文件（仅路径 2）**：`<repoRoot>/.cbmignore`（可选在 `<repoRoot>/.git/info/exclude` 忽略，保持工作树干净）。
3. **局部范围与父子聚合元数据（插件管理）**：
   - `$DSH_HOME/codebase-memory/projects/<projectId>/code_index.json` 新增 `scopeMode`、`coveredPaths`、`excludedDirs`、`excludedCount`、`coverageRatio`、`parentWorkspaceRoot`；
   - `$DSH_HOME/codebase-memory/workspaces/<workspaceId>/scopes.json` 记录父目录与其下属所有子目录/子仓的映射与状态快照（支撑 P0/P2 聚合视图）。

#### 4.7.4 UI 显示与路由防误导联动
1. **UI 视觉**：P0 底栏显示 **半绿 `◐ 代码缓存 2/5`**（`.cbmignore` 模式显示估算百分比，如 `◐ 代码缓存 ~42%`）；弹窗与 P2 用 `ScopeTreeList` 树状列出每个子目录状态（`● 已索引` / `◐ 局部排除` / `○ 未索引 [建索引]`）。
2. **Prompt 动态注入**：`src/prompt.mjs` 在 `partial` 状态下明确列出 `coveredPaths` 与 `excludedDirs`，告诫 DSH **不要对未覆盖目录假设图谱完整**。
3. **Router 精准边界判定（`src/router.mjs`）**：`pre-execute` 软拦截与 `post-execute` 提醒**仅当本次调用的目标路径落在 `coveredPaths` 内且未命中 `excludedDirs` 时触发**；访问未覆盖子目录时静默 `allow` 放行默认 `grep`/`read`，且计入指标时标记为 `unscoped_fallback`（不拉低有效采纳率）。

---

## 五、数据持久化与 Schema 契约

统一根目录：`$DSH_HOME/codebase-memory/`（未设 `DSH_HOME` 时回退 `~/.dsh/codebase-memory/`），严禁向 `stdout` 打印任何非协议内容。

### 5.1 仓库索引元数据：`projects/<projectId>/code_index.json`
```json
{
  "schemaVersion": 2,
  "repoRoot": "/abs/path/to/repo",
  "project": "abs-path-to-repo",
  "isWorktree": false,
  "status": "ready",
  "mode": "fast",
  "persistence": false,
  "watcherActive": true,
  "filesCount": 1240,
  "nodes": 8912,
  "edges": 21045,
  "lastIndexedAt": "2026-12-30T19:00:00.000Z",
  "lastDurationMs": 2340,
  "lastDirtyAt": null,
  "lastError": null,
  "skipReason": null,
  "retryCount": 0,
  "retryAfter": null,
  "autoIndexOverride": null,
  "scopeMode": "full",
  "coveredPaths": ["."],
  "excludedDirs": [],
  "excludedCount": 0,
  "coverageRatio": 1,
  "parentWorkspaceRoot": null,
  "updatedAt": "2026-12-30T19:05:12.000Z"
}
```

### 5.1b 局部作用域聚合与更新缓存
- **`workspaces/<workspaceId>/scopes.json`**：记录父工作区绝对路径、子目录/嵌套子仓发现列表、关联 `projectId`、`scopeMode`（`full` | `partial_cbmignore` | `partial_subdirs`）、`.cbmignore` 是否存在及是否已加入 `.git/info/exclude`。
- **`update_check.json`**：`{ currentVersion, latestVersion, releaseUrl, releaseNotesSummary, etag, checkedAt, installSource, updateAvailable }`（避免频繁请求 GitHub API）。

### 5.2 聚合观测数据：`metrics/stats.json`
周期性防抖落盘（每 5s 或停机 flush），包含：
- `totals`: `{ cbmCalls, grepCalls, bashGrepCalls, longReadCalls, nudgesEmitted, gateDenied, gateAllowedFallback, followupSwitched, estimatedBytesSaved, errors, corrections, repairs }`
- `byTool`: `{ [toolName]: { calls, ok, errors, degraded, totalBytes, samplesMs: number[] /* 环形缓冲最近200条算P50/P95 */ } }`
- `byMode`: `{ observe: Bucket, nudge: Bucket, soft_gate: Bucket }`
- `byRepo`: `{ [repoRoot]: RepoBucket }`
- `bySession`: 最近 `100` 个 session 的摘要分桶
- `byHour`: 最近 `30` 天按小时聚合数组
- `hotspots`: `{ [key]: { repoRoot, tool, target, count, lastSeenAt, lastNudged } }`（上限 `200` 条，按 count 淘汰）
- `errorSignatures`: `{ [sig]: { tool, sampleText, count, correctionsSent, lastSeenAt } }`

### 5.3 轮转事件日志：`logs/events.ndjson`
单文件默认上限 `10MB`（`logMaxBytes`），保留 `3` 个归档（`events.ndjson.1`..`.3`）。每行一个 JSON：
```json
{
  "id": "uuid",
  "ts": "2026-12-30T19:05:12.345Z",
  "level": "info",
  "event": "tool.exec",
  "sessionId": "s-abc123",
  "agentId": "a-1",
  "repoRoot": "/abs/path/to/repo",
  "project": "abs-path-to-repo",
  "tool": "cbm_search",
  "routeMode": "nudge",
  "durationMs": 42,
  "resultBytes": 1820,
  "isError": false,
  "summary": "cbm_search name_pattern=.*Auth.* (42ms, 1820B)",
  "detail": { "pattern": ".*Auth.*", "sourceMatched": true, "errorSig": null, "followupFrom": "evt-prev" }
}
```
> 写入 `detail` 与 `summary` 前一律经过 `redact.mjs` 脱敏，并截断超长文本（单字段上限 512 字符）。

---

## 六、Host ↔ Browser RPC 契约（`@deepseek-ai/dsh-client-connection`）

全部通过 `connection.rpc.handle(channel, handler)` 注册（随插件 `ctx.effect` 自动释放），统一返回 `{ ok: true, data } | { ok: false, error: { code, message } }`。

| Channel | 入参 | 返回 `data` | 用途页面 |
| --- | --- | --- | --- |
| `cbm:badge.status` | `{ sessionId?, cwd? }` | `{ color, status, repoRoot, project, nestedRepos, nodes, edges, estimatedFiles, watcherActive, autoInject, routeMode, cacheDir, sessionKpis, issue }` | **P0** |
| `cbm:overview` | `{ sessionId?, repoRoot? }` | `{ daemon, circuit, activeRepo, sessionKpis, recentEvents, configSummary }` | P1 |
| `cbm:projects.list` | `{ refresh?: boolean, filter?, status? }` | `{ projects: RepoMeta[], queue: IndexTask[], summary }` | P2 |
| `cbm:projects.index` | `{ repoRoot, mode?, persistence?, force? }` | `{ taskId, status }` | P0 / P1 / P2 |
| `cbm:projects.changes` | `{ repoRoot, baseBranch? }` | `{ raw, affectedCount }` | P2 |
| `cbm:projects.coverage` | `{ repoRoot }` | `{ raw }` | P2 |
| `cbm:projects.setOverride` | `{ repoRoot, autoIndexOverride }` | `{ project: RepoMeta }` | P2 |
| `cbm:projects.remove` | `{ repoRoot, deleteUpstream?: boolean }` | `{ removed: true }` | P2 |
| `cbm:daemon.status` | `{}` | `{ exePath, version, running, pid, uiEnabled, port, uiUrl, circuit, lastPreflight, recentRepairs }` | P1 / P2 |
| `cbm:daemon.repair` | `{}` | `{ repaired, probeBefore, probeAfter, message }` | P0 / P1 / P2 |
| `cbm:daemon.restart` | `{}` | `{ running, uiUrl }` | P2 |
| `cbm:metrics.query` | `{ range, repoRoot?, sessionId? }` | `{ funnel, latency, savings, byTool, byMode, hotspots, series }` | P3 |
| `cbm:metrics.export` | `{ format: 'json'|'csv', range, repoRoot? }` | `{ filename, mime, content }` | P3 |
| `cbm:metrics.reset` | `{ confirm: true }` | `{ resetAt }` | P3 |
| `cbm:logs.query` | `{ limit?, cursor?, levels?, events?, repoRoot?, sessionId?, q?, regex? }` | `{ items, nextCursor, totalBytes, errorSignatures }` | P4 |
| `cbm:logs.clear` | `{ rotate?: boolean }` | `{ ok: true }` | P4 |
| `cbm:rules.test` | `{ tool, input }` | `{ observedPath, repoRoot, project, isSource, matchedInclude, matchedExclude, indexStatus, predictedDecision }` | P4 |
| `cbm:config.patchMode` | `{ routeMode }` | `{ routeMode }` | P0 / P1 |
| `cbm:config.patchInject` | `{ autoInject, scope?: 'session'|'repo'|'global', sessionId?, repoRoot? }` | `{ autoInject, scope }` | **P0** / P1 |
| `cbm:binary.status` | `{ checkRemote?: boolean }` | `{ installed, exePath, installSource, currentVersion, latestVersion, updateAvailable, releaseUrl, checkedAt, searchedPaths }` | **P0** / P1 / P2 |
| `cbm:binary.install` | `{ confirm: true, method?: 'script'|'npm'|'pip' }` | `{ ok, exePath, version, logTail }`（进度走 `cbm:event`） | **P0** / P1 |
| `cbm:binary.update` | `{ confirm: true }` | `{ ok, fromVersion, toVersion, daemonHealthy, logTail }` | **P0** / P1 / P2 |
| `cbm:binary.prompt` | `{ action: 'install'|'update'|'partial_index', cwd? }` | `{ title, prompt }` | **P0** / P1 / P2 |
| `cbm:scope.probe` | `{ cwd }` | `{ workspaceRoot, scopeMode, children: Array<{ relPath, isGitRepo, status, project, nodes, covered }>, excludedDirs, coverageRatio, hasCbmignore }` | **P0** / P2 |
| `cbm:scope.set` | `{ workspaceRoot, mode: 'full'|'partial_cbmignore'|'partial_subdirs', includePaths?, excludeDirs?, hideInGitExclude? }` | `{ scope, cbmignoreWritten, taskIds }` | **P0** / P2 |

**实时推送频道**（复用 `dsh-client-connection` 事件流）：
- `cbm:event` — 推送最新结构化事件、索引状态变更、Daemon 状态变化与熔断告警（后端 200ms 节流合并推给前端）。

---

## 七、统一配置 Schema（单源真相 `src/config.mjs`）

全部字段带默认值与中文 `description`，直接驱动 DSH **Settings** 页自动表单：

| 分组 | 字段名 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| 基础与 Daemon | `exePath` | `string` | `''` | 可执行文件路径（留空走 `CBM_EXE` → `CODEBASE_MEMORY_EXE` → 常见路径 → `PATH` → WSL） |
| | `uiEnabled` | `boolean` | `true` | 启动时传 `--ui=true` 以启用 CBM Lens |
| | `port` | `number` | `9749` | CBM Lens 端口 |
| | `eagerStart` | `boolean` | `true` | 插件加载时立即拉起 Daemon（测试环境下默认不拉起） |
| | `preflightEnabled` | `boolean` | `true` | 启动前探测并自愈旧世代 Daemon |
| | `circuitFailureThreshold` | `number` | `3` | 连续致命失败触发熔断次数 |
| | `circuitResetMs` | `number` | `60000` | 熔断冷却时间（ms） |
| | `checkUpdates` | `boolean` | `true` | 是否低频检查上游 `codebase-memory-mcp` 新版本（离线内网可关） |
| | `updateCheckIntervalHours` | `number` | `24` | 版本检查缓存周期（小时，配合 `ETag` 防限流） |
| | `allowDirectInstall` | `boolean` | `true` | 是否在未安装弹窗内允许显式确认后直接下载安装（始终传 `--skip-config`） |
| | `allowDirectUpdate` | `boolean` | `true` | 是否允许在弹窗/总览内一键安全更新（停 Daemon→更新→自愈重连） |
| | `partialIndexStrategy` | `'auto'\|'cbmignore'\|'subdirs'` | `'auto'` | 部分目录索引策略（嵌套独立仓走 `subdirs`，同仓子目录优先走 `cbmignore`） |
| 索引与更新 | `autoIndex` | `boolean` | `true` | 发现未索引源码 Git 仓库时自动后台建索引 |
| | `autoIndexMode` | `'fast'\|'moderate'\|'full'` | `'fast'` | 自动首次建索引模式 |
| | `autoIndexPersistence` | `boolean` | `false` | 是否写入 `.codebase-memory/graph.db.zst` |
| | `autoIndexMaxFiles` | `number` | `20000` | 自动索引文件数上限（`git ls-files` 精确估算） |
| | `autoIndexTimeoutMs` | `number` | `180000` | 单次索引超时（ms） |
| | `maxConcurrentIndex` | `number` | `2` | 最大并发索引任务数 |
| | `autoReindexOnEdit` | `boolean` | `true` | 写文件/Git 变更后防抖标记并触发增量更新 |
| | `reindexDebounceMs` | `number` | `3000` | 变更后增量更新防抖（ms） |
| | `localFsWatch` | `boolean` | `false` | 是否额外开启本地 `fs.watch`（默认关闭，优先上游 Git-poll + 工具写触发） |
| 路由与引导 | `autoInject` | `boolean` | `true` | **总开关**：是否自动引导 DSH 读取代码时使用缓存（开启后自动注入 prompt + 决策点提醒 + 可选软拦截，无需敲斜杠命令） |
| | `routeMode` | `'observe'\|'nudge'\|'soft_gate'` | `'nudge'` | 路由策略：仅观测 / 决策点提醒（默认） / 强引导软拦截 |
| | `promptOrder` | `number` | `1450` | `systemPrompt` 段落位置（紧贴 `tool:grep` 1500 前） |
| | `minLines` | `number` | `100` | `read` 触发源码长读阈值（行） |
| | `cooldown` | `number` | `6` | 决策点提醒冷却（第 1 次及每 N 次） |
| | `softGateCooldown` | `number` | `6` | 软拦截冷却（防重复打扰与死循环） |
| | `includeSource` | `string` | 通用源码后缀与 `src/app/lib/packages/core/feature` | 「算源码」判定正则 |
| | `excludeSource` | `string` | `/tmp/\|/var/folders/\|\.log$\|test-results\|/build/\|/dist/\|node_modules\|docs/\|\.md$\|\.txt$\|\.json$\|\.xml$\|/\.git/` | 排除正则 |
| | `correctMCP` | `boolean` | `true` | 工具报错时注入针对性纠正 |
| | `errorRepeat` | `number` | `3` | 同错误签名第 1 次必发，之后每 N 次再发 |
| 底栏入口 | `badgeVisible` | `boolean` | `true` | 是否在输入栏 `conversation.input.left` 显示「代码缓存」状态按钮 |
| | `badgeCompact` | `boolean` | `false` | 窄屏/紧凑模式：仅显示圆点与图标 |
| 观测与日志 | `logLevel` | `'off'\|'error'\|'warn'\|'info'\|'debug'` | `'info'` | NDJSON 日志级别 |
| | `logMaxBytes` | `number` | `10485760` | 单个日志文件轮转阈值（10MB） |
| | `logMaxFiles` | `number` | `3` | 归档保留数量 |
| | `metricsEnabled` | `boolean` | `true` | 采集采纳率/耗时/上下文节省/热点 |

---

## 八、原两个代码库 Bug 合并修复清单（全部纳入本方案）

| 来源 | 文件与位置 | 真实缺陷 | 本方案修复方式 |
| --- | --- | --- | --- |
| `dsh-codebase-memory-mcp-main` | `src/discovery.mjs:141` | 所有 Windows 盘符硬编码为 `C-` 前缀（`D:\repo` 变 `C-repo`） | 保留真实盘符 `norm.match(/^([A-Za-z]):/)?.[1].toUpperCase()` |
| `dsh-codebase-memory-mcp-main` | `src/client.mjs:336-343` | `getArchitecture` 丢弃 `depth` 参数 | 透传 `depth`（若提供） |
| `dsh-codebase-memory-mcp-main` | `src/tools.mjs:135` | `cbm_snippet` 声明 `end_line` 不生效且未暴露 `max_lines` | 暴露 `max_lines` 并在同时传 `start_line`/`end_line` 时换算 |
| `dsh-codebase-memory-mcp-main` | `src/engine.mjs:119-130` | `isDegraded` 分支在 `try/finally` 前 `return`，污染 `activeOperations` 永久返回旧 degraded Promise | `isDegraded` 在入表前直接早返回 |
| `dsh-codebase-memory-mcp-main` | `src/engine.mjs:351` | `listProjects()` degraded 返回缺少 `message` | 补齐统一 `message` |
| `dsh-codebase-memory-mcp-main` | `src/skills.mjs:165` | `skills.registerProvider` 未包裹 `scope.effect`，卸载泄漏 | 使用 `scope.effect` 保存并调用 disposer |
| `dsh-codebase-memory-mcp-main` | `src/index.mjs:63,85` | `guidanceText` 在 `order: 3040`（远离 `tool:grep` 1500），且示例 `cbm_projects()` 漏必填 `reason` | 前移至 `order: 1450`，动态注入当前仓库状态，修正示例参数 |
| `dsh-codebase-memory-mcp-main` | `src/watcher.mjs` + `src/index.mjs` | `RepositoryWatcher` 已实现但从未接入 `apply()` | 由 `WatcherCoordinator` 统一托管（优先上游状态 + 写触发） |
| `dsh-codebase-memory-mcp-main` | `src/client.mjs` | 无 preflight 自愈、无退避与熔断（损坏二进制每次调用卡 30s） | 新增 `src/preflight.mjs` + 指数退避 + 熔断器 |
| `dsh-codebase-memory-mcp-main` | `src/client.mjs:47,84` | Windows 安装路径写死 `join(home, 'AppData', 'Local', ...)` 未读 `LOCALAPPDATA`，且构造期缓存死 `exePath`（装完二进制必须重启 DSH） | 优先读 `process.env.LOCALAPPDATA`，并新增 `refreshExePath()` 热重连 |
| `dsh-codebase-memory-main` | `hook.js:610,666` | `WeakMap(agent)` 隔离状态，且 `attempted.add(root)` 写在调用前，一次失败永久放弃 | 升级为全局持久化 `IndexManager` + 退避重试 |
| `dsh-codebase-memory-main` | `hook.js:576-583` | `parseProjects` 按空白切分，路径含空格失效 | 改用 `list_projects --format json` |
| `dsh-codebase-memory-main` | `hook.js:509-530` | `countFilesWithin` 不读 `.gitignore` | git 仓库内优先 `git ls-files -co --exclude-standard` |
| `dsh-codebase-memory-main` | `hook.js:81` | `DEFAULT_INCLUDE_SOURCE` 硬编码原项目 `android\|core\|feature` | 改为通用源码默认正则 |

---

## 九、部署清单（`cordis.patch.yml` & `package.json`）

```yaml
# cordis.patch.yml — 单 bundle，Host 行 + Browser 行
- insert:
    - id: code-cache
      name: dsh-code-cache
      config: {}

    - id: code-cache-ui
      name: dsh-code-cache/client
      config: {}
```

`package.json` 关键声明：
- `"name": "dsh-code-cache"`
- `"dsh": { "bundle": { "patch": "./cordis.patch.yml" } }`
- `"exports"` 导出 `.`, `./tools`, `./engine`, `./client` (`./dist/client.js`), `./hook`, `./server`, `./config`, `./package.json`
- `"files"` 必须包含 `src`, `client`, `dist`, `bin`, `skills`, `locale`, `cordis.patch.yml`, `README.md`, `LICENSE`
- `"dependencies"` 自带 `@deepseek-ai/schemastery`（兼容 DSH workspace bundle symlink 的 realpath 解析规则）
- `"peerDependencies"`（全部 `optional: true`）：`@deepseek-ai/cordis`、`@deepseek-ai/dsh-tools`、`@deepseek-ai/dsh-system-prompt`、`@deepseek-ai/dsh-skill`、`@deepseek-ai/dsh-commands`、`@deepseek-ai/dsh-client-connection`、`@deepseek-ai/dsh-client-ui-slots`、`@deepseek-ai/dsh-client-ui-sidebar-right`、`@deepseek-ai/dsh-client-ui-conversation`

**安装前唯一对齐动作**：在本机执行一次 `dsh web --dump-config`，确认宿主实际暴露的 `conversation.input.left`、`conversation.input.overlay`、`connection`、`sidebarRightTabs`、`sidebarRight`、`slots` 服务名及 `dsh.client` 模块清单与当前 DSH 版本一致。

---

## 十、完整验收标准与测试矩阵

### 10.1 自动化测试（`node --test test/*.test.mjs`，全部通过，零真实网络依赖）

| 测试文件 | 必测用例（关键断言） |
| --- | --- |
| `discovery.test.mjs` | POSIX 路径、Windows `C:`/`D:`/`E:` 全盘符正确 slug、含空格路径、worktree `.git` 文件识别、越界 `../` 与逃逸 symlink 拒绝、`git ls-files` 正确忽略 `.gitignore` 产物 |
| `preflight.test.mjs` | 桩二进制健康直通（<1s）；模拟世代冲突触发 kill + 重探 + 写 `repairs.log` + 发射 `daemon.repair`；超时不阻塞；不污染 stdout |
| `client.test.mjs` | 假 MCP 子进程完成 `initialize` + `notifications/initialized`；超时清理 timer；`AbortError` 原样上抛；连续 3 次致命失败打开熔断器且冷却期内 <5ms 快速降级 |
| `engine.test.mjs` | 状态流转完整正确；并发调用合并为 1 次；degraded 调用不污染 `activeOperations`（恢复可用后可重试）；失败按退避时间重试而非永久跳过；`fast`/`moderate`/`full` + `persistence` 透传 |
| `watcher.test.mjs` | 写操作防抖合并；上游 watcher 活跃时不重复重建；分支切换命令强制标记 `stale`；卸载后句柄全关闭 |
| `tools.test.mjs` | **10 个工具全部通过 DSH `assertSupportedJsonSchema` 子集校验（零 `unknown` 风险）**；`cbm_snippet` 正确换算 `end_line -> max_lines`；`cbm_arch` 透传 `depth`；`cbm_search` 绝不发送空 `semantic_query`；输出脱敏生效 |
| `router.test.mjs` | 未索引仓库 `pre-execute` 必放行并触发后台索引；`soft_gate` 对已索引首次宽泛源码 grep 返回含准确 `project` 的 `deny`，重试时无条件 `allow`；`nudge` 按 `cooldown` 节奏触发；报错规则匹配与 `errorRepeat` 节流；`followup.switchedToCbm` 准确记账 |
| `metrics.test.mjs` | 漏斗 4 层数据一致；P50/P95 分位准确；字节/Token 节省计算正确；热点榜淘汰与排序正确；落盘重载数据一致；CSV/JSON 导出字段完整 |
| `logger.test.mjs` | 合法 NDJSON；敏感字段 100% 脱敏；超 `logMaxBytes` 自动轮转且归档数不超 `logMaxFiles`；多维筛选与正则搜索准确；全程零 stdout 写入 |
| `installer.test.mjs` | 未安装探测准确、`LOCALAPPDATA` 优先、安装来源识别（`script`/`npm`/`pip`/`custom`）、生成命令必带 `--skip-config`、装完热刷新 `exePath` 无需重启 |
| `updater.test.mjs` | SemVer 比较、`ETag` 304 缓存命中、离线/限流静默降级、5 步升级顺序（停 Daemon → 更新 → 校验真实版本变化 → preflight 自愈 → 热重连） |
| `scope.test.mjs` | `partial_cbmignore` 生成含父目录 `!parent/` 保护规则、`.git/info/exclude` 写入幂等、覆盖率与 `excludedDirs` 准确、未覆盖子目录路由必 `allow` |
| `rpc.test.mjs` | 25 个 RPC channel 入参校验、正常响应、错误码统一；实时事件推送节流正常 |
| `dsh-services.test.mjs` | 缺可选 peer（无 skill/commands/connection）时仍正常加载；卸载插件时 `tools`、`systemPrompt`、`commands`、`skills`、`rpc`、`watcher`、`client` 全部干净释放 |

### 10.2 实机 DSH 端到端验收清单（逐条打勾）

- [ ] **P0 底栏按钮与弹窗（核心交互）**：输入栏 `完全权限`/`PUA` 旁出现 `● 代码缓存` 按钮（红 3 子态 / 琥珀 / 半绿 `partial` / 实心绿 / 灰准确区分）；在 **`D:\2026_project\00_scm`** 这类 Windows 非 `C:` 盘目录正确识别并反查真实 `project`（绝不误算成 `C-` 误报红）；嵌套子 git 仓库可在弹窗内可见。
- [ ] **P0 未安装检测与双轨安装**：模拟无 `codebase-memory-mcp` 时弹窗准确显示 `not_installed`（不误报 `not_indexed`），可一键生成含 `--skip-config` 的自动安装提示词或受控直装，装完**无需重启 DSH** 热重连恢复可用。
- [ ] **版本更新检测与安全升级**：存在新版本时仅轻量角标提示（不打断对话），UI 区分显示插件版本与二进制版本；升级流程自动停旧 Daemon（Windows 不报文件占用）→ 更新并校验真实 `--version` 变化 → preflight 健康探测无世代冲突。
- [ ] **部分目录索引防误导**：父目录仅索引部分子仓或配置 `.cbmignore` 排除目录后，P0 底栏显示**半绿 `partial`** 与覆盖范围（如 `2/5`），弹窗与 `systemPrompt` 准确列出已覆盖与未覆盖/排除目录；检索未覆盖目录时路由**静默放行默认 `grep`/`read`**（不误拦）。
- [ ] **P0 自动引导开关**：绿色/半绿弹窗关闭「自动引导 DSH 使用缓存」后，停止 prompt 注入、提醒与软拦截；重新打开后，**无需输入任何斜杠命令**即恢复自动引导，弹窗内采纳率与命中数实时增长。
- [ ] **PTC 模式参数可见**：在 `dsh web` 的 PTC 模式下，模型可见全部 10 个 `cbm_*` 强类型参数签名，**零 `unknown` 退化**。
- [ ] **未索引自动闭环**：进入一个未索引源码 git 仓库执行一次源码 `grep`（或在 P0 红色弹窗点「立即建立缓存」）→ `grep` 立刻返回无卡顿 → P0 变琥珀色、P2 实时显示 `queued → indexing → ready` → 完成后 P0 变绿且对话流收到 `agent.inject()` 的准确 `project` 通知 → 随后调用 `cbm_search` 命中真实符号。
- [ ] **已索引主动路由**：在 `nudge` 模式下出现 `post-execute` 就地提醒并携带真实 `project`；在 `soft_gate` 模式下首次宽泛源码 `grep` 被引导至 `cbm_search`，且原样重试 `grep` 可顺利放行（无死循环）。
- [ ] **代码变更自动更新**：修改源码文件或执行 `git checkout` 后，P2 状态变为 `stale` 并在防抖后自动恢复 `ready`，新加符号可被 `cbm_search` 查到。
- [ ] **旧世代 Daemon 自愈**：模拟旧 `--cbm-daemon-internal` 冲突时，启动或报错后自动触发清理与重探，P4 日志可见 `daemon.repair` 记录且恢复正常写入索引。
- [ ] **6 个页面全部可达且可用**：
  - [ ] P1 实时总览面板（KPI、状态卡、双版本与更新入口、快捷操作、模式切换、实时事件流）
  - [ ] P2 索引与仓库管理页（父子作用域树、`.cbmignore` 管理、手动建/重建、切模式、`detect_changes`、队列、Daemon 运维、超阈值强制放行）
  - [ ] P3 命中率与提速观测页（漏斗、P50/P95、Token 节省、热点泄漏榜、模式对比、导出 JSON/CSV）
  - [ ] P4 结构化日志与排错页（SSE 跟随、多维筛选、详情抽屉、错误签名聚合、规则测试器、下载/轮转）
  - [ ] P5 代码图谱 Views（右栏内嵌 Browser Tab 打开 `http://localhost:9749/`）
  - [ ] P6 插件设置页（Schemastery 自动表单，改配置热生效）
- [ ] **`/cbm` 斜杠命令全通**：`status`、`install`、`update`、`scope`、`projects`、`index`、`rebuild`、`stats`、`logs`、`mode`、`inject`、`repair`、`ui` 全部返回准确输出。
- [ ] **熔断与优雅降级**：删掉或改错 `exePath` 后重启 `dsh web`，插件正常加载不崩，工具返回明确 `degraded` 提示，P0/P1 标红/标灰告警，内置 `grep`/`read` 全程无阻碍。
- [ ] **无冲突共存检查**：移除旧的独立 `smter/dsh-codebase-memory` 与 `@lovedolove/dsh-codebase-memory-mcp`，仅启用 `dsh-code-cache`，无重复工具、无双 Daemon 争抢。
- [ ] **量化效果达标（15–20 个真实源码任务基准）**：在已索引仓库上，相比纯 `dsh-mcp-client` 基线，**CBM 参数报错率降为 < 2%（彻底消除 `semantic_query` 互斥与缺参猜测）**，且 P3 采纳率显著高于基线并可完整回溯每次未命中原因。
