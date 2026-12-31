/**
 * Interactive rule tester allowing users to check how any tool path or shell
 * command is classified (`isSource`, `covered`, `project`, predicted decision).
 */
import React, { useState } from 'react'

/**
 * Render source-filter and route-decision simulator inside LogsPage (P4).
 *
 * @param {{ api: object }} props
 */
export function RuleTester({ api }) {
  const [tool, setTool] = useState('grep')
  const [input, setInput] = useState('D:\\2026_project\\00_scm\\scm_backend\\src\\AuthService.java')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const handleTest = async (e) => {
    e.preventDefault()
    setError('')
    try {
      const res = await api.call('cbm:rules.test', { tool, input })
      setResult(res)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <form onSubmit={handleTest} className="cbm-card">
      <div style={{ fontWeight: 600, marginBottom: 6 }}>源码判定与路由预测测试器</div>
      <div className="cbm-row" style={{ marginBottom: 6 }}>
        <label htmlFor="cbm-rule-tool" className="cbm-muted">工具</label>
        <select id="cbm-rule-tool" className="cbm-select" value={tool} onChange={(e) => setTool(e.target.value)}>
          <option value="grep">grep</option>
          <option value="read">read</option>
          <option value="bash">bash</option>
        </select>
        <input
          type="text"
          className="cbm-input cbm-mono"
          style={{ flex: 1 }}
          value={input}
          aria-label="测试路径或命令"
          onChange={(e) => setInput(e.target.value)}
        />
        <button type="submit" className="cbm-btn cbm-btn-primary cbm-btn-sm">测试</button>
      </div>
      {error && <div className="cbm-banner-err">{error}</div>}
      {result && (
        <pre className="cbm-pre cbm-mono">{JSON.stringify(result, null, 2)}</pre>
      )}
    </form>
  )
}
