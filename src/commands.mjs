/**
 * `/cbm` slash command suite for status, install/update prompts, scoped indexing,
 * index management, routing/inject toggles, metrics, logs, daemon repair, and UI.
 * @module dsh-code-cache/commands
 */

import { buildAgentPrompt } from './agentPrompts.mjs'
import { inspectBinaryInstallation } from './installer.mjs'
import { forceRepairDaemon } from './preflight.mjs'
import { checkForBinaryUpdate } from './updater.mjs'
import { DEFAULT_UI_PORT, ROUTE_MODE, SCOPE_MODE } from './types.mjs'

/**
 * Register the `/cbm` command on `scope.commands` with clean disposal.
 *
 * @param {object} scope - Cordis scope exposing `commands`.
 * @param {object} services - Plugin service bundle.
 * @returns {boolean} True when registered.
 */
export function registerSlashCommands(scope, services) {
  if (!scope?.commands || typeof scope.commands.register !== 'function') return false

  const register = () => scope.commands.register({
    name: 'cbm',
    description: 'Manage Code Cache (status, install, update, scope, projects, index, rebuild, stats, logs, mode, inject, repair, ui).',
    handler: async (argsInput = '') => {
      const tokens = String(argsInput || '').trim().split(/\s+/).filter(Boolean)
      const sub = (tokens[0] || 'status').toLowerCase()
      const { client, engine, router, metrics, logger, config } = services
      const port = client?.port || config?.port || DEFAULT_UI_PORT

      if (sub === 'install') {
        const { prompt } = buildAgentPrompt('install')
        return { kind: 'success', text: prompt }
      }

      if (sub === 'update') {
        const info = await inspectBinaryInstallation({ overridePath: config?.exePath })
        const update = await checkForBinaryUpdate({
          currentVersion: info.currentVersion,
          installSource: info.installSource,
          enabled: config?.checkUpdates !== false,
          force: tokens.includes('--check'),
        })
        if (tokens.includes('--prompt')) {
          return {
            kind: 'success',
            text: buildAgentPrompt('update', { ...info, latestVersion: update.latestVersion || 'latest' }).prompt,
          }
        }
        return {
          kind: 'success',
          text: [
            `引擎路径：${info.exePath || '未安装'}`,
            `当前版本：${info.currentVersion || 'unknown'} | 最新版本：${update.latestVersion || 'unknown'}`,
            update.updateAvailable ? '状态：有可用更新，运行 `/cbm update --prompt` 获取安全升级提示词，或在底栏弹窗一键更新。' : '状态：已是最新或无法联网检查。',
          ].join('\n'),
        }
      }

      if (sub === 'scope') {
        const action = (tokens[1] || 'show').toLowerCase()
        const cwd = process.cwd()
        if (action === 'full') {
          await engine.setScope({ workspaceRoot: cwd, mode: SCOPE_MODE.FULL })
          return { kind: 'success', text: `已将 ${cwd} 切换为全量缓存并入队建索引。` }
        }
        if (action === 'exclude' && tokens[2]) {
          await engine.setScope({
            workspaceRoot: cwd,
            mode: SCOPE_MODE.PARTIAL_CBMIGNORE,
            excludeDirs: [tokens[2]],
            hideInGitExclude: true,
          })
          return { kind: 'success', text: `已将 ${tokens[2]} 写入 .cbmignore 并重新排队索引。` }
        }
        const scope = await engine.probeScope(cwd)
        return {
          kind: 'success',
          text: `作用域：${scope.scopeMode}（已覆盖 ${scope.coveredCount}/${scope.totalChildren}）\n排除目录：${scope.excludedDirs.join(', ') || '无'}`,
        }
      }

      if (sub === 'projects') {
        const list = await engine.listProjects()
        const lines = list.projects.map((p) => `- ${p.project} [${p.status}] ${p.repoRoot} (${p.nodes || 0} nodes)`)
        return { kind: 'success', text: lines.join('\n') || '暂无已索引仓库。' }
      }

      if (sub === 'index' || sub === 'rebuild') {
        const target = tokens[1] && !['fast', 'moderate', 'full'].includes(tokens[1]) ? tokens[1] : process.cwd()
        const mode = ['fast', 'moderate', 'full'].includes(tokens[1])
          ? tokens[1]
          : (['fast', 'moderate', 'full'].includes(tokens[2]) ? tokens[2] : config?.autoIndexMode || 'fast')
        const task = engine.enqueueIndex(target, { mode, force: sub === 'rebuild', rebuild: sub === 'rebuild', source: 'command' })
        return { kind: 'success', text: `已入队 ${sub} 任务 ${task.taskId}：${target} (mode=${mode})` }
      }

      if (sub === 'stats') {
        const q = metrics.query()
        return {
          kind: 'success',
          text: [
            `采纳率：${q.funnel.adoptionRate}% (${q.funnel.cbmHits}/${q.funnel.eligibleTotal})`,
            `引导转化率：${q.funnel.conversionRate}% (${q.funnel.followupSwitched}/${q.funnel.triggered})`,
            `估算节省：~${q.savings.estimatedTokensSaved} tokens`,
            `Top 热点泄漏：${q.hotspots.slice(0, 5).map((h) => `${h.target}(${h.count})`).join(', ') || '无'}`,
          ].join('\n'),
        }
      }

      if (sub === 'logs') {
        const n = Number.parseInt(tokens[1], 10) || 15
        const q = tokens[2] || undefined
        const res = logger.query({ limit: n, q })
        return {
          kind: 'success',
          text: res.items.map((r) => `[${r.level}] ${r.event} ${r.summary}`).join('\n') || '暂无日志。',
        }
      }

      if (sub === 'mode') {
        const nextMode = tokens[1]
        if (!Object.values(ROUTE_MODE).includes(nextMode)) {
          return { kind: 'success', text: `用法：/cbm mode <observe|nudge|soft_gate>（当前：${config.routeMode}）` }
        }
        router.setRouteMode(nextMode)
        config.routeMode = nextMode
        return { kind: 'success', text: `路由模式已切换为：${nextMode}` }
      }

      if (sub === 'inject') {
        const flag = tokens[1]
        if (flag !== 'on' && flag !== 'off') {
          return { kind: 'success', text: `用法：/cbm inject <on|off>（当前：${router.getAutoInject() ? 'on' : 'off'}）` }
        }
        router.setAutoInject(flag === 'on', 'global')
        config.autoInject = flag === 'on'
        return { kind: 'success', text: `自动引导已${flag === 'on' ? '开启' : '关闭'}。` }
      }

      if (sub === 'repair') {
        if (!client?.exePath) {
          return { kind: 'success', text: '未检测到 codebase-memory-mcp 二进制，请先运行 `/cbm install`。' }
        }
        const rep = await forceRepairDaemon(client.exePath, { env: process.env })
        metrics.recordSignal('repair')
        return { kind: 'success', text: `${rep.message} (before=${rep.probeBefore}, after=${rep.probeAfter})` }
      }

      if (sub === 'ui') {
        return { kind: 'success', text: `CBM Lens 图谱地址：http://localhost:${port}/（也可在右侧边栏打开「代码缓存」面板）。` }
      }

      // Default: status overview.
      const diag = client.getDiagnostics()
      const kpis = metrics.getSessionKpis()
      return {
        kind: 'success',
        text: [
          '代码缓存 (dsh-code-cache)',
          `• 引擎：${diag.available ? diag.exePath : '未安装'}`,
          `• 运行态：${diag.running ? `运行中 (pid=${diag.pid})` : '未启动'} | 熔断：${diag.circuit.open ? 'OPEN' : 'CLOSED'}`,
          `• 图谱 UI：${diag.uiUrl || '已关闭'}`,
          `• 自动引导：${router.getAutoInject() ? '开启' : '关闭'} | 路由模式：${config.routeMode}`,
          `• 累计采纳率：${kpis.adoptionRate}% (${kpis.cbmCalls}/${kpis.eligibleTotal})`,
        ].join('\n'),
      }
    },
  })

  if (typeof scope.effect === 'function') {
    scope.effect(register, 'code-cache: slash commands')
  } else {
    register()
  }
  return true
}
