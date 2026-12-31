/**
 * Cross-platform prompt templates for DSH-assisted installation, safe updates,
 * and partial directory indexing guidance.
 * @module dsh-code-cache/agentPrompts
 */

import { join } from 'node:path'
import { homedir } from 'node:os'
import { UPSTREAM_INSTALL_PS1_URL, UPSTREAM_INSTALL_SH_URL, UPSTREAM_RELEASES_PAGE } from './types.mjs'

/**
 * Determine the default binary target directory for the given platform.
 *
 * @param {NodeJS.Platform} [platform=process.platform] - Operating system platform.
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment variables.
 * @returns {{ targetDir: string, targetExe: string }} Default directory and executable path.
 */
export function getDefaultInstallLocation(platform = process.platform, env = process.env) {
  const home = env.USERPROFILE || env.HOME || homedir()
  if (platform === 'win32') {
    const localAppData = env.LOCALAPPDATA || join(home, 'AppData', 'Local')
    const targetDir = join(localAppData, 'Programs', 'codebase-memory-mcp')
    return { targetDir, targetExe: join(targetDir, 'codebase-memory-mcp.exe') }
  }
  const targetDir = join(home, '.local', 'bin')
  return { targetDir, targetExe: join(targetDir, 'codebase-memory-mcp') }
}

/**
 * Generate a safe, self-contained prompt asking DSH to install `codebase-memory-mcp`.
 * Always passes `--skip-config` so other AI clients remain untouched.
 *
 * @param {object} [info] - Environment metadata.
 * @param {NodeJS.Platform} [info.platform=process.platform] - Operating system platform.
 * @param {NodeJS.ProcessEnv} [info.env=process.env] - Environment variables.
 * @returns {{ title: string, prompt: string }} Ready-to-send prompt payload.
 */
export function buildInstallPrompt(info = {}) {
  const platform = info.platform || process.platform
  const { targetDir, targetExe } = getDefaultInstallLocation(platform, info.env || process.env)
  const prompt = [
    '请帮我在当前环境自动安装 codebase-memory-mcp 二进制（供 dsh-code-cache 插件使用），严格遵守以下要求：',
    `1. 当前系统：${platform}；目标目录：${targetDir}。`,
    '2. 安装时必须只装二进制，不要修改其它 AI 客户端配置（必须带 --skip-config）：',
    `   - Windows (PowerShell)：下载 ${UPSTREAM_INSTALL_PS1_URL} 到临时文件，执行 Unblock-File 后运行 .\\install.ps1 --skip-config；若执行策略拦截，仅对当前进程使用 Set-ExecutionPolicy -Scope Process Bypass -Force。`,
    `   - macOS / Linux：执行 curl -fsSL ${UPSTREAM_INSTALL_SH_URL} | bash -s -- --skip-config`,
    `3. 如果 GitHub 直连/代理下载失败，请先说明原因，再尝试备选方案（npm install -g codebase-memory-mcp 或 pip install codebase-memory-mcp），或指导我从 ${UPSTREAM_RELEASES_PAGE} 手动下载后设置环境变量 CBM_EXE。`,
    `4. 安装完成后执行 codebase-memory-mcp --version（Windows 若 PATH 未刷新，直接查 "${targetExe}" --version）确认输出版本号。`,
    '5. 完成后不要修改我的仓库代码或其它 MCP 配置，最后向我汇报：安装路径、实际版本号、以及是否需要设置 CBM_EXE。',
  ].join('\n')

  return { title: '自动安装 codebase-memory-mcp', prompt }
}

/**
 * Generate a safe prompt asking DSH to upgrade `codebase-memory-mcp`.
 * Stops the running daemon first to avoid Windows file locks and generation conflicts.
 *
 * @param {object} [info] - Version and binary details.
 * @param {string} [info.exePath='codebase-memory-mcp'] - Current executable path.
 * @param {string} [info.installSource='unknown'] - Detected install channel.
 * @param {string} [info.currentVersion='unknown'] - Installed version.
 * @param {string} [info.latestVersion='latest'] - Target release version.
 * @returns {{ title: string, prompt: string }} Ready-to-send update prompt payload.
 */
export function buildUpdatePrompt(info = {}) {
  const exePath = info.exePath || 'codebase-memory-mcp'
  const source = info.installSource || 'unknown'
  const currentVersion = info.currentVersion || 'unknown'
  const latestVersion = info.latestVersion || 'latest'

  const prompt = [
    `请帮我将本机 codebase-memory-mcp 从 ${currentVersion} 安全更新到 ${latestVersion}，严格遵守以下要求：`,
    `1. 当前可执行路径：${exePath}（识别来源：${source}）。`,
    '2. 先停止后台旧 Daemon，避免 Windows 文件被占用及升级后出现「旧 daemon 世代冲突」：',
    `   - 执行 "${exePath}" daemon stop（若仍有 codebase-memory-mcp --cbm-daemon-internal 残留进程，再安全结束）。`,
    '3. 按来源执行更新（必须保留 --skip-config，不要修改其它 AI 客户端配置）：',
    `   - script (Windows)：下载最新 ${UPSTREAM_INSTALL_PS1_URL} 并运行 .\\install.ps1 --skip-config`,
    `   - script (macOS/Linux)：curl -fsSL ${UPSTREAM_INSTALL_SH_URL} | bash -s -- --skip-config`,
    '   - npm：npm install -g codebase-memory-mcp@latest',
    '   - pip：pip install -U codebase-memory-mcp',
    `   - custom：提示我从 ${UPSTREAM_RELEASES_PAGE} 下载 ${latestVersion} 并替换 ${exePath}`,
    `   （注意：即使运行 codebase-memory-mcp update，也请随后核对 --version 是否真的变为 ${latestVersion}。）`,
    '4. 更新完成后依次验证：',
    `   - "${exePath}" --version 确认版本已升级；`,
    `   - "${exePath}" cli list_projects 确认无 "could not be verified safely" / "pre-coordination or unverified" 世代冲突报错。`,
    '5. 完成后汇报：旧版本 → 新版本、Daemon 健康状态、以及是否需要重启 DSH。',
  ].join('\n')

  return { title: `安全更新 codebase-memory-mcp (${currentVersion} → ${latestVersion})`, prompt }
}

/**
 * Generate a prompt helping the user configure partial indexing for a large workspace.
 *
 * @param {object} [info] - Workspace metadata.
 * @param {string} [info.cwd=''] - Active workspace root path.
 * @returns {{ title: string, prompt: string }} Ready-to-send scoped indexing prompt payload.
 */
export function buildPartialIndexPrompt(info = {}) {
  const cwd = info.cwd || '<当前工作目录>'
  const prompt = [
    `请帮我为 ${cwd} 规划「部分目录代码缓存（partial index）」：`,
    '1. 先检查该目录下有哪些独立 Git 子仓库（自带 .git）以及体积较大的构建/归档/旧代码目录。',
    '2. 如果是嵌套独立 Git 子仓：分别对我要关注的每个子仓调用 cbm_index({ repo: "<子仓路径>", mode: "fast" })。',
    '3. 如果是同一个 Git 仓库内只想索引部分目录：帮我生成 <repoRoot>/.cbmignore（提醒：排除父目录时无法单靠 !parent/child 救回，必须先 !parent/），并询问我是否把 .cbmignore 写入 .git/info/exclude 保持 git status 干净。',
    '4. 完成后确认各范围的节点数、excludedDirs，并说明哪些目录未纳入缓存。',
  ].join('\n')

  return { title: '规划部分目录代码缓存', prompt }
}

/**
 * Dispatch prompt generation by action name.
 *
 * @param {'install'|'update'|'partial_index'} action - Requested prompt template.
 * @param {object} [info] - Dynamic context values.
 * @returns {{ title: string, prompt: string }} Generated prompt.
 */
export function buildAgentPrompt(action, info = {}) {
  if (action === 'update') return buildUpdatePrompt(info)
  if (action === 'partial_index') return buildPartialIndexPrompt(info)
  return buildInstallPrompt(info)
}
