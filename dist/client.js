/* dsh-code-cache client bundle — externals mapped to DSH PLATFORM_MODULES */

// dsh-code-cache/client/index.mjs
import React15 from "react";

// dsh-code-cache/client/api.mjs
function createClientApi(connection) {
  async function call(channel, params = {}) {
    if (!connection?.rpc || typeof connection.rpc.call !== "function") {
      throw new Error("DSH connection RPC service unavailable");
    }
    const res = await connection.rpc.call(channel, params);
    if (res && typeof res === "object" && "ok" in res) {
      if (!res.ok) throw new Error(res.error?.message || `RPC error on ${channel}`);
      return res.data;
    }
    return res;
  }
  function subscribe(listener) {
    if (!connection || typeof connection.on !== "function") return () => {
    };
    const handler = (batch) => {
      listener(Array.isArray(batch) ? batch : [batch]);
    };
    const off = connection.on("cbm:event", handler);
    return typeof off === "function" ? off : () => connection.off?.("cbm:event", handler);
  }
  return { call, subscribe };
}

// dsh-code-cache/client/components/ComposerCacheButton.jsx
import React5, { useCallback, useEffect as useEffect2, useRef, useState as useState3 } from "react";

// dsh-code-cache/client/components/CachePopover.jsx
import React4, { useEffect, useState as useState2 } from "react";
import { createPortal } from "react-dom";

// dsh-code-cache/client/components/BinarySetupBar.jsx
import React, { useState } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
function BinarySetupBar({ mode, binary = {}, api, onDone }) {
  const [busy, setBusy] = useState(false);
  const [promptText, setPromptText] = useState("");
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [logs, setLogs] = useState([]);
  const [confirmDirect, setConfirmDirect] = useState(false);
  const handleLoadPrompt = async () => {
    try {
      const res = await api.call("cbm:binary.prompt", { action: mode });
      setPromptText(res.prompt || "");
      setCopied(false);
    } catch (err) {
      setStatusMsg(`\u751F\u6210\u63D0\u793A\u8BCD\u5931\u8D25\uFF1A${err.message}`);
    }
  };
  const handleCopyPrompt = async () => {
    if (!promptText) return;
    try {
      await navigator.clipboard?.writeText(promptText);
      setCopied(true);
    } catch {
      setStatusMsg("\u8BF7\u624B\u52A8\u9009\u4E2D\u4E0B\u65B9\u6587\u672C\u6846\u590D\u5236\u63D0\u793A\u8BCD\u3002");
    }
  };
  const handleDirectRun = async () => {
    setBusy(true);
    setConfirmDirect(false);
    setStatusMsg(mode === "install" ? "\u6B63\u5728\u5B89\u5168\u4E0B\u8F7D\u5B89\u88C5\uFF08--skip-config\uFF09\u2026" : "\u6B63\u5728\u505C Daemon \u5E76\u5B89\u5168\u5347\u7EA7\u2026");
    try {
      const channel = mode === "install" ? "cbm:binary.install" : "cbm:binary.update";
      const res = await api.call(channel, { confirm: true, method: "script" });
      setLogs(Array.isArray(res.logTail) ? res.logTail : []);
      setStatusMsg(res.ok ? mode === "install" ? "\u5B89\u88C5\u5B8C\u6210\u5E76\u5DF2\u70ED\u91CD\u8FDE\uFF01" : res.message || "\u66F4\u65B0\u5B8C\u6210\uFF01" : res.message || "\u64CD\u4F5C\u672A\u5B8C\u5168\u6210\u529F\uFF0C\u5EFA\u8BAE\u6539\u7528\u63D0\u793A\u8BCD\u65B9\u5F0F\u3002");
      onDone?.(res);
    } catch (err) {
      setStatusMsg(`\u6267\u884C\u5931\u8D25\uFF1A${err.message}`);
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ jsxs("div", { style: { marginTop: 8 }, children: [
    /* @__PURE__ */ jsxs("div", { className: "cbm-row cbm-wrap", children: [
      /* @__PURE__ */ jsx("button", { type: "button", className: "cbm-btn cbm-btn-primary cbm-btn-sm", disabled: busy, onClick: handleLoadPrompt, children: mode === "install" ? "\u751F\u6210\u81EA\u52A8\u5B89\u88C5\u63D0\u793A\u8BCD" : "\u751F\u6210\u5B89\u5168\u66F4\u65B0\u63D0\u793A\u8BCD" }),
      !confirmDirect ? /* @__PURE__ */ jsx("button", { type: "button", className: "cbm-btn cbm-btn-sm", disabled: busy, onClick: () => setConfirmDirect(true), children: mode === "install" ? "\u76F4\u63A5\u4E0B\u8F7D\u5B89\u88C5" : "\u4E00\u952E\u5B89\u5168\u66F4\u65B0" }) : /* @__PURE__ */ jsx("button", { type: "button", className: "cbm-btn cbm-btn-danger cbm-btn-sm", disabled: busy, onClick: handleDirectRun, children: "\u786E\u8BA4\u6267\u884C\uFF08--skip-config\uFF09" }),
      mode === "update" && String(binary.releaseUrl || "").startsWith("https://github.com/") && /* @__PURE__ */ jsx("a", { href: binary.releaseUrl, target: "_blank", rel: "noreferrer", className: "cbm-muted", style: { fontSize: 11 }, children: "\u67E5\u770B Release \u2197" })
    ] }),
    statusMsg && /* @__PURE__ */ jsx("div", { className: "cbm-muted", style: { marginTop: 6 }, children: statusMsg }),
    promptText && /* @__PURE__ */ jsxs("div", { style: { marginTop: 8 }, children: [
      /* @__PURE__ */ jsxs("div", { className: "cbm-between", style: { marginBottom: 4 }, children: [
        /* @__PURE__ */ jsx("span", { className: "cbm-muted", children: "\u53D1\u9001\u7ED9 DSH \u5BF9\u8BDD\u6846\u6267\u884C\uFF1A" }),
        /* @__PURE__ */ jsx("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: handleCopyPrompt, children: copied ? "\u5DF2\u590D\u5236" : "\u590D\u5236\u63D0\u793A\u8BCD" })
      ] }),
      /* @__PURE__ */ jsx("pre", { className: "cbm-pre cbm-mono", style: { maxHeight: 150, overflowY: "auto" }, children: promptText })
    ] }),
    logs.length > 0 && /* @__PURE__ */ jsx("pre", { className: "cbm-pre cbm-mono", style: { marginTop: 6, maxHeight: 110, overflowY: "auto" }, children: logs.join("\n") })
  ] });
}

// dsh-code-cache/client/components/ScopeTreeList.jsx
import React3 from "react";

// dsh-code-cache/client/components/StatusBadge.jsx
import React2 from "react";
import { jsx as jsx2, jsxs as jsxs2 } from "react/jsx-runtime";
var LABEL_MAP = {
  not_installed: ["\u672A\u5B89\u88C5\u5F15\u64CE", "cbm-dot-red"],
  daemon_conflict: ["Daemon \u51B2\u7A81", "cbm-dot-red"],
  not_indexed: ["\u672A\u5EFA\u7ACB\u7F13\u5B58", "cbm-dot-red"],
  queued: ["\u6392\u961F\u4E2D", "cbm-dot-amber"],
  indexing: ["\u5EFA\u7ACB\u4E2D", "cbm-dot-amber"],
  updating: ["\u66F4\u65B0\u4E2D", "cbm-dot-amber"],
  stale: ["\u5F85\u5237\u65B0", "cbm-dot-amber"],
  partial: ["\u5C40\u90E8\u7F13\u5B58", "cbm-dot-partial"],
  ready: ["\u5DF2\u5C31\u7EEA", "cbm-dot-green"],
  skipped: ["\u5DF2\u8DF3\u8FC7", "cbm-dot-gray"],
  circuit_open: ["\u5DF2\u7194\u65AD", "cbm-dot-gray"],
  degraded: ["\u964D\u7EA7", "cbm-dot-red"],
  error: ["\u5F02\u5E38", "cbm-dot-red"]
};
function StatusBadge({ status = "not_indexed", label }) {
  const [defaultLabel, dotClass] = LABEL_MAP[status] || [status, "cbm-dot-gray"];
  return /* @__PURE__ */ jsxs2("span", { className: "cbm-badge", role: "status", children: [
    /* @__PURE__ */ jsx2("span", { className: `cbm-dot ${dotClass}`, "aria-hidden": "true" }),
    /* @__PURE__ */ jsx2("span", { children: label || defaultLabel })
  ] });
}

// dsh-code-cache/client/components/ScopeTreeList.jsx
import { jsx as jsx3, jsxs as jsxs3 } from "react/jsx-runtime";
function ScopeTreeList({ scope, onIndexChild, onMakeFull }) {
  if (!scope) return null;
  const children = Array.isArray(scope.children) ? scope.children : [];
  const excluded = Array.isArray(scope.excludedDirs) ? scope.excludedDirs : [];
  const pct = Math.round((scope.coverageRatio || 0) * 100);
  return /* @__PURE__ */ jsxs3("div", { style: { marginTop: 8 }, children: [
    /* @__PURE__ */ jsxs3("div", { className: "cbm-between", style: { marginBottom: 4 }, children: [
      /* @__PURE__ */ jsxs3("span", { style: { fontWeight: 500 }, children: [
        "\u7D22\u5F15\u8303\u56F4\uFF1A",
        scope.scopeMode === "full" ? "\u5168\u91CF" : `\u5C40\u90E8 (${scope.coveredCount}/${scope.totalChildren} \u76EE\u5F55\uFF0C\u7EA6 ${pct}%)`
      ] }),
      scope.scopeMode !== "full" && onMakeFull && /* @__PURE__ */ jsx3("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => onMakeFull(scope.workspaceRoot), children: "\u6539\u4E3A\u5168\u91CF" })
    ] }),
    /* @__PURE__ */ jsx3("div", { className: "cbm-progress", "aria-label": `\u7D22\u5F15\u8986\u76D6\u7387 ${pct}%`, children: /* @__PURE__ */ jsx3("span", { style: { width: `${Math.min(100, Math.max(0, pct))}%`, background: scope.scopeMode === "full" ? "#22c55e" : "#f59e0b" } }) }),
    excluded.length > 0 && /* @__PURE__ */ jsxs3("div", { className: "cbm-muted", style: { marginTop: 6, fontSize: 11 }, children: [
      "\u5DF2\u6392\u9664\u76EE\u5F55\uFF1A",
      excluded.join(", ")
    ] }),
    children.length > 0 && /* @__PURE__ */ jsx3("div", { style: { marginTop: 6, maxHeight: 150, overflowY: "auto" }, children: children.map((child) => /* @__PURE__ */ jsxs3("div", { className: "cbm-between", style: { padding: "4px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" }, children: [
      /* @__PURE__ */ jsxs3("div", { className: "cbm-row", style: { minWidth: 0 }, children: [
        /* @__PURE__ */ jsx3(StatusBadge, { status: child.status, label: child.covered ? "\u5DF2\u8986\u76D6" : "\u672A\u7D22\u5F15" }),
        /* @__PURE__ */ jsxs3("span", { className: "cbm-mono", style: { overflow: "hidden", textOverflow: "ellipsis" }, children: [
          child.relPath,
          child.isGitRepo ? " [git]" : ""
        ] })
      ] }),
      child.covered ? /* @__PURE__ */ jsxs3("span", { className: "cbm-muted", style: { fontSize: 11 }, children: [
        child.nodes || 0,
        " \u8282\u70B9"
      ] }) : /* @__PURE__ */ jsx3(
        "button",
        {
          type: "button",
          className: "cbm-btn cbm-btn-sm",
          onClick: () => onIndexChild?.(child.absPath),
          children: "\u5EFA\u7D22\u5F15"
        }
      )
    ] }, child.relPath)) })
  ] });
}

// dsh-code-cache/client/components/CachePopover.jsx
import { Fragment, jsx as jsx4, jsxs as jsxs4 } from "react/jsx-runtime";
function CachePopover({ open, anchorRect, data, api, onClose, onRefresh, onNavigate, onOpenGraph }) {
  const [mode, setMode] = useState2("fast");
  const [busy, setBusy] = useState2(false);
  const [feedback, setFeedback] = useState2("");
  const [showUpdateBar, setShowUpdateBar] = useState2(false);
  useEffect(() => {
    if (!open) return void 0;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);
  if (!open || !data) return null;
  const kpis = data.sessionKpis || {};
  const binary = data.binary || {};
  const isReadyOrPartial = data.status === "ready" || data.status === "partial" || data.status === "stale";
  const byTool = kpis.byToolCounts || {};
  const bottomPx = anchorRect ? Math.max(12, window.innerHeight - anchorRect.top + 8) : 64;
  const leftPx = anchorRect ? Math.min(Math.max(12, anchorRect.left), window.innerWidth - 404) : 120;
  const handleBuildIndex = async (targetRoot = data.repoRoot, force = false) => {
    setBusy(true);
    setFeedback("");
    try {
      await api.call("cbm:projects.index", { repoRoot: targetRoot, mode, force });
      setFeedback("\u5DF2\u5165\u961F\u5EFA\u7ACB\u4EE3\u7801\u7F13\u5B58\uFF0C\u72B6\u6001\u706F\u5C06\u53D8\u4E3A\u7425\u73C0\u8272\u3002");
      onRefresh?.();
    } catch (err) {
      setFeedback(`\u5EFA\u7D22\u5F15\u5931\u8D25\uFF1A${err.message}`);
    } finally {
      setBusy(false);
    }
  };
  const handleRepairDaemon = async () => {
    setBusy(true);
    setFeedback("");
    try {
      const res = await api.call("cbm:daemon.repair", {});
      setFeedback(res.message || "\u5DF2\u5B8C\u6210\u4FEE\u590D\u63A2\u6D4B\u3002");
      onRefresh?.();
    } catch (err) {
      setFeedback(`\u4FEE\u590D\u5931\u8D25\uFF1A${err.message}`);
    } finally {
      setBusy(false);
    }
  };
  const handleToggleInject = async (checked) => {
    try {
      await api.call("cbm:config.patchInject", { autoInject: checked, scope: "global" });
      setFeedback(checked ? "\u5DF2\u5F00\u542F\u81EA\u52A8\u5F15\u5BFC\uFF08\u65E0\u9700\u659C\u6760\u547D\u4EE4\uFF09\u3002" : "\u5DF2\u5173\u95ED\u81EA\u52A8\u5F15\u5BFC\uFF0C\u6062\u590D\u9ED8\u8BA4 grep/read\u3002");
      onRefresh?.();
    } catch (err) {
      setFeedback(`\u5207\u6362\u5931\u8D25\uFF1A${err.message}`);
    }
  };
  const handleModeChange = async (routeMode) => {
    try {
      await api.call("cbm:config.patchMode", { routeMode });
      onRefresh?.();
    } catch (err) {
      setFeedback(`\u7B56\u7565\u5207\u6362\u5931\u8D25\uFF1A${err.message}`);
    }
  };
  const handleMakeFull = async (workspaceRoot) => {
    setBusy(true);
    try {
      await api.call("cbm:scope.set", { workspaceRoot, mode: "full" });
      setFeedback("\u5DF2\u5207\u6362\u4E3A\u5168\u91CF\u7F13\u5B58\u5E76\u6392\u961F\u5EFA\u7D22\u5F15\u3002");
      onRefresh?.();
    } catch (err) {
      setFeedback(`\u5207\u6362\u5931\u8D25\uFF1A${err.message}`);
    } finally {
      setBusy(false);
    }
  };
  const node = /* @__PURE__ */ jsxs4(
    "div",
    {
      className: "cbm-popover",
      role: "dialog",
      "aria-label": "\u4EE3\u7801\u7F13\u5B58\u72B6\u6001\u4E0E\u5FEB\u6377\u63A7\u5236",
      style: { left: leftPx, bottom: bottomPx },
      children: [
        /* @__PURE__ */ jsxs4("div", { className: "cbm-between", style: { marginBottom: 8 }, children: [
          /* @__PURE__ */ jsxs4("div", { className: "cbm-row", children: [
            /* @__PURE__ */ jsx4("strong", { style: { fontSize: 13 }, children: "\u4EE3\u7801\u7F13\u5B58" }),
            /* @__PURE__ */ jsx4(StatusBadge, { status: data.status })
          ] }),
          /* @__PURE__ */ jsx4("button", { type: "button", className: "cbm-btn cbm-btn-sm", "aria-label": "\u5173\u95ED\u5F39\u7A97", onClick: onClose, children: "\u2715" })
        ] }),
        /* @__PURE__ */ jsxs4("div", { className: "cbm-muted cbm-mono", style: { marginBottom: 6, wordBreak: "break-all" }, children: [
          data.repoRoot,
          data.project ? ` \xB7 ${data.project}` : ""
        ] }),
        binary.installed && /* @__PURE__ */ jsxs4("div", { className: "cbm-between", style: { marginBottom: 8, fontSize: 11 }, children: [
          /* @__PURE__ */ jsxs4("span", { className: "cbm-muted", children: [
            "\u5F15\u64CE v",
            binary.currentVersion || "unknown",
            " \xB7 \u7F13\u5B58\u5E93\uFF1A",
            data.cacheDir
          ] }),
          binary.updateAvailable && /* @__PURE__ */ jsxs4("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => setShowUpdateBar((v) => !v), children: [
            /* @__PURE__ */ jsx4("span", { className: "cbm-update-dot", "aria-hidden": "true" }),
            "\u53EF\u66F4\u65B0 v",
            binary.latestVersion
          ] })
        ] }),
        showUpdateBar && binary.updateAvailable && /* @__PURE__ */ jsx4("div", { className: "cbm-card", style: { padding: 8 }, children: /* @__PURE__ */ jsx4(BinarySetupBar, { mode: "update", binary, api, onDone: () => onRefresh?.() }) }),
        data.status === "not_installed" && /* @__PURE__ */ jsxs4("div", { className: "cbm-banner-err", children: [
          /* @__PURE__ */ jsx4("div", { style: { fontWeight: 600, marginBottom: 4 }, children: "\u672A\u68C0\u6D4B\u5230 codebase-memory-mcp \u5F15\u64CE" }),
          /* @__PURE__ */ jsx4("div", { style: { fontSize: 11 }, children: "\u5B89\u88C5\u63D2\u4EF6\u4E0D\u4F1A\u81EA\u52A8\u9644\u5E26\u539F\u751F\u4E8C\u8FDB\u5236\u3002\u4F60\u53EF\u4EE5\u751F\u6210\u63D0\u793A\u8BCD\u8BA9 DSH \u81EA\u52A8\u5B89\u88C5\uFF08\u9ED8\u8BA4\u5E26 --skip-config\uFF09\uFF0C\u6216\u76F4\u63A5\u786E\u8BA4\u5B89\u88C5\u3002" }),
          /* @__PURE__ */ jsx4(BinarySetupBar, { mode: "install", binary, api, onDone: () => onRefresh?.() })
        ] }),
        (data.status === "daemon_conflict" || data.status === "error" || data.status === "circuit_open") && /* @__PURE__ */ jsxs4("div", { className: "cbm-banner-err", children: [
          /* @__PURE__ */ jsx4("div", { style: { marginBottom: 6 }, children: data.issue?.message || "\u5F15\u64CE\u5F53\u524D\u5F02\u5E38\u6216\u5904\u4E8E\u7194\u65AD\u4FDD\u62A4\u4E2D\u3002" }),
          /* @__PURE__ */ jsx4("button", { type: "button", className: "cbm-btn cbm-btn-primary cbm-btn-sm", disabled: busy, onClick: handleRepairDaemon, children: "\u4E00\u952E\u6E05\u7406\u65E7 Daemon \u5E76\u4FEE\u590D" })
        ] }),
        data.status === "not_indexed" && /* @__PURE__ */ jsxs4("div", { className: "cbm-card", children: [
          /* @__PURE__ */ jsxs4("div", { className: "cbm-between", style: { marginBottom: 8 }, children: [
            /* @__PURE__ */ jsx4("span", { children: "\u5F53\u524D\u76EE\u5F55\u5C1A\u672A\u5EFA\u7ACB\u4EE3\u7801\u7F13\u5B58" }),
            /* @__PURE__ */ jsxs4("span", { className: "cbm-muted", children: [
              data.estimatedFiles || 0,
              " \u6587\u4EF6"
            ] })
          ] }),
          /* @__PURE__ */ jsxs4("div", { className: "cbm-row", children: [
            /* @__PURE__ */ jsxs4("select", { className: "cbm-select", "aria-label": "\u7D22\u5F15\u6A21\u5F0F", value: mode, onChange: (e) => setMode(e.target.value), children: [
              /* @__PURE__ */ jsx4("option", { value: "fast", children: "fast \u5FEB\u901F" }),
              /* @__PURE__ */ jsx4("option", { value: "moderate", children: "moderate \u63A8\u8350" }),
              /* @__PURE__ */ jsx4("option", { value: "full", children: "full \u5B8C\u6574" })
            ] }),
            /* @__PURE__ */ jsx4("button", { type: "button", className: "cbm-btn cbm-btn-primary", disabled: busy, onClick: () => handleBuildIndex(data.repoRoot, false), children: "\u7ACB\u5373\u5EFA\u7ACB\u7F13\u5B58" })
          ] }),
          data.scope?.children?.length > 0 && /* @__PURE__ */ jsx4(ScopeTreeList, { scope: data.scope, onIndexChild: (sub) => handleBuildIndex(sub, false) })
        ] }),
        isReadyOrPartial && /* @__PURE__ */ jsxs4(Fragment, { children: [
          /* @__PURE__ */ jsxs4("div", { className: "cbm-card", children: [
            /* @__PURE__ */ jsxs4("div", { className: "cbm-between", style: { marginBottom: 6 }, children: [
              /* @__PURE__ */ jsxs4("label", { className: "cbm-switch", children: [
                /* @__PURE__ */ jsx4(
                  "input",
                  {
                    type: "checkbox",
                    checked: Boolean(data.autoInject),
                    onChange: (e) => handleToggleInject(e.target.checked)
                  }
                ),
                /* @__PURE__ */ jsx4("span", { style: { fontWeight: 600 }, children: "\u81EA\u52A8\u5F15\u5BFC DSH \u4F7F\u7528\u7F13\u5B58" })
              ] }),
              /* @__PURE__ */ jsxs4(
                "select",
                {
                  className: "cbm-select",
                  "aria-label": "\u5F15\u5BFC\u5F3A\u5EA6",
                  value: data.routeMode === "soft_gate" ? "soft_gate" : "nudge",
                  disabled: !data.autoInject,
                  onChange: (e) => handleModeChange(e.target.value),
                  children: [
                    /* @__PURE__ */ jsx4("option", { value: "nudge", children: "\u6E29\u548C\u63D0\u9192" }),
                    /* @__PURE__ */ jsx4("option", { value: "soft_gate", children: "\u5F3A\u5F15\u5BFC" })
                  ]
                }
              )
            ] }),
            /* @__PURE__ */ jsx4("div", { className: "cbm-muted", style: { fontSize: 11 }, children: "\u5F00\u542F\u540E\u65E0\u9700\u624B\u52A8\u8F93\u5165\u659C\u6760\u547D\u4EE4\uFF0C\u4F1A\u5728\u957F\u4F1A\u8BDD\u68C0\u7D22\u51B3\u7B56\u70B9\u81EA\u52A8\u5F15\u5BFC DSH \u4F18\u5148\u8D70\u4EE3\u7801\u7F13\u5B58\uFF1B\u5C40\u90E8\u7D22\u5F15\u65F6\u4EC5\u5BF9\u5DF2\u8986\u76D6\u76EE\u5F55\u751F\u6548\u3002" })
          ] }),
          (data.status === "partial" || data.scope && data.scope.scopeMode !== "full") && /* @__PURE__ */ jsx4("div", { className: "cbm-card", children: /* @__PURE__ */ jsx4(
            ScopeTreeList,
            {
              scope: data.scope,
              onIndexChild: (sub) => handleBuildIndex(sub, false),
              onMakeFull: handleMakeFull
            }
          ) }),
          /* @__PURE__ */ jsxs4("div", { className: "cbm-row cbm-wrap", style: { marginBottom: 10 }, children: [
            /* @__PURE__ */ jsx4("button", { type: "button", className: "cbm-btn cbm-btn-sm", disabled: busy, onClick: () => handleBuildIndex(data.repoRoot, false), children: "\u589E\u91CF\u66F4\u65B0" }),
            /* @__PURE__ */ jsx4("button", { type: "button", className: "cbm-btn cbm-btn-sm", disabled: busy, onClick: () => handleBuildIndex(data.repoRoot, true), children: "\u91CD\u5EFA\u7F13\u5B58" }),
            /* @__PURE__ */ jsx4("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => {
              onOpenGraph?.();
              onClose?.();
            }, children: "\u6253\u5F00\u56FE\u8C31 \u2197" })
          ] })
        ] }),
        /* @__PURE__ */ jsxs4("div", { className: "cbm-card", style: { marginBottom: 8 }, children: [
          /* @__PURE__ */ jsxs4("div", { className: "cbm-between", style: { marginBottom: 4 }, children: [
            /* @__PURE__ */ jsx4("span", { style: { fontWeight: 600 }, children: "\u672C\u4F1A\u8BDD\u7F13\u5B58\u4F7F\u7528\u7387" }),
            /* @__PURE__ */ jsxs4("span", { className: "cbm-mono", children: [
              kpis.adoptionRate || 0,
              "%"
            ] })
          ] }),
          /* @__PURE__ */ jsx4("div", { className: "cbm-progress", style: { marginBottom: 8 }, children: /* @__PURE__ */ jsx4("span", { style: { width: `${Math.min(100, kpis.adoptionRate || 0)}%` } }) }),
          /* @__PURE__ */ jsxs4("div", { className: "cbm-grid-2", style: { fontSize: 11 }, children: [
            /* @__PURE__ */ jsxs4("div", { children: [
              "\u547D\u4E2D CBM\uFF1A",
              /* @__PURE__ */ jsx4("strong", { children: kpis.cbmCalls || 0 })
            ] }),
            /* @__PURE__ */ jsxs4("div", { children: [
              "\u56DE\u9000 grep/read\uFF1A",
              /* @__PURE__ */ jsx4("strong", { children: kpis.fallbackCalls || 0 })
            ] }),
            /* @__PURE__ */ jsxs4("div", { children: [
              "\u5F15\u5BFC\u8F6C\u5316\u7387\uFF1A",
              /* @__PURE__ */ jsxs4("strong", { children: [
                kpis.conversionRate || 0,
                "%"
              ] })
            ] }),
            /* @__PURE__ */ jsxs4("div", { children: [
              "\u4F30\u7B97\u8282\u7701\uFF1A",
              /* @__PURE__ */ jsxs4("strong", { children: [
                "~",
                kpis.estimatedTokensSaved || 0
              ] }),
              " tok"
            ] }),
            /* @__PURE__ */ jsxs4("div", { children: [
              "\u56FE\u8C31\u89C4\u6A21\uFF1A",
              /* @__PURE__ */ jsx4("strong", { children: data.nodes || 0 }),
              " \u8282\u70B9"
            ] }),
            /* @__PURE__ */ jsxs4("div", { children: [
              "\u5173\u7CFB\u8FB9\uFF1A",
              /* @__PURE__ */ jsx4("strong", { children: data.edges || 0 }),
              " \u8FB9"
            ] })
          ] }),
          /* @__PURE__ */ jsxs4("div", { className: "cbm-muted", style: { marginTop: 6, fontSize: 11 }, children: [
            "\u641C\u7D22 ",
            byTool.cbm_search || 0,
            " \xB7 \u5927\u7EB2 ",
            byTool.cbm_outline || 0,
            " \xB7 \u7247\u6BB5 ",
            byTool.cbm_snippet || 0,
            " \xB7 \u8C03\u7528\u94FE ",
            byTool.cbm_trace || 0
          ] })
        ] }),
        feedback && /* @__PURE__ */ jsx4("div", { className: "cbm-banner-warn", style: { marginBottom: 8, fontSize: 11 }, children: feedback }),
        /* @__PURE__ */ jsx4("div", { className: "cbm-between", children: /* @__PURE__ */ jsxs4("div", { className: "cbm-row", children: [
          /* @__PURE__ */ jsx4("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => {
            onNavigate?.("cbm-overview");
            onClose?.();
          }, children: "\u603B\u89C8" }),
          /* @__PURE__ */ jsx4("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => {
            onNavigate?.("cbm-projects");
            onClose?.();
          }, children: "\u7D22\u5F15\u7BA1\u7406" }),
          /* @__PURE__ */ jsx4("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => {
            onNavigate?.("cbm-metrics");
            onClose?.();
          }, children: "\u7EDF\u8BA1" }),
          /* @__PURE__ */ jsx4("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => {
            onNavigate?.("cbm-logs");
            onClose?.();
          }, children: "\u65E5\u5FD7" })
        ] }) })
      ]
    }
  );
  return typeof document !== "undefined" && document.body ? createPortal(node, document.body) : node;
}

// dsh-code-cache/client/components/ComposerCacheButton.jsx
import { Fragment as Fragment2, jsx as jsx5, jsxs as jsxs5 } from "react/jsx-runtime";
var DOT_CLASS = {
  red: "cbm-dot-red",
  amber: "cbm-dot-amber",
  partial_green: "cbm-dot-partial",
  green: "cbm-dot-green",
  gray: "cbm-dot-gray"
};
function ComposerCacheButton({ api, cwd, sessionId, compact = false, onNavigate, onOpenGraph }) {
  const btnRef = useRef(null);
  const [open, setOpen] = useState3(false);
  const [anchorRect, setAnchorRect] = useState3(null);
  const [data, setData] = useState3(null);
  const load = useCallback(async () => {
    try {
      const res = await api.call("cbm:badge.status", { cwd, sessionId });
      setData(res);
    } catch {
    }
  }, [api, cwd, sessionId]);
  useEffect2(() => {
    void load();
    const off = api.subscribe(() => {
      void load();
    });
    const timer = setInterval(() => {
      void load();
    }, 15e3);
    return () => {
      off?.();
      clearInterval(timer);
    };
  }, [api, load]);
  const handleToggle = () => {
    if (btnRef.current) {
      setAnchorRect(btnRef.current.getBoundingClientRect());
    }
    setOpen((prev) => {
      if (!prev) void load();
      return !prev;
    });
  };
  const color = data?.color || "gray";
  const statusLabel = data?.status === "partial" && data?.scope ? `\u5C40\u90E8 ${data.scope.coveredCount}/${data.scope.totalChildren}` : data?.status === "not_installed" ? "\u672A\u5B89\u88C5" : data?.status === "not_indexed" ? "\u672A\u5EFA\u7ACB" : data?.status === "ready" ? "\u5DF2\u5C31\u7EEA" : data?.status === "indexing" || data?.status === "updating" ? "\u7D22\u5F15\u4E2D" : "";
  const tooltip = data ? `${data.repoRoot || ""} \xB7 ${data.project || "\u672A\u5EFA\u5E93"} \xB7 ${data.nodes || 0} \u8282\u70B9 \xB7 \u91C7\u7EB3\u7387 ${data.sessionKpis?.adoptionRate || 0}%` : "\u4EE3\u7801\u7F13\u5B58\u72B6\u6001";
  return /* @__PURE__ */ jsxs5(Fragment2, { children: [
    /* @__PURE__ */ jsxs5(
      "button",
      {
        ref: btnRef,
        type: "button",
        className: "cbm-btn",
        title: tooltip,
        "aria-expanded": open,
        "aria-haspopup": "dialog",
        onClick: handleToggle,
        children: [
          /* @__PURE__ */ jsx5("span", { className: `cbm-dot ${DOT_CLASS[color] || "cbm-dot-gray"}`, "aria-hidden": "true" }),
          !compact && /* @__PURE__ */ jsxs5("span", { children: [
            "\u4EE3\u7801\u7F13\u5B58",
            statusLabel ? `\uFF1A${statusLabel}` : ""
          ] }),
          data?.binary?.updateAvailable && /* @__PURE__ */ jsx5("span", { className: "cbm-update-dot", title: `\u53EF\u66F4\u65B0\u81F3 v${data.binary.latestVersion}` })
        ]
      }
    ),
    /* @__PURE__ */ jsx5(
      CachePopover,
      {
        open,
        anchorRect,
        data,
        api,
        onClose: () => setOpen(false),
        onRefresh: load,
        onNavigate,
        onOpenGraph
      }
    )
  ] });
}

// dsh-code-cache/client/pages/LogsPage.jsx
import React8, { useCallback as useCallback2, useEffect as useEffect3, useState as useState5 } from "react";

// dsh-code-cache/client/components/NavHeader.jsx
import React6 from "react";
import { jsx as jsx6, jsxs as jsxs6 } from "react/jsx-runtime";
var TABS = [
  { kind: "cbm-overview", label: "\u603B\u89C8" },
  { kind: "cbm-projects", label: "\u7D22\u5F15\u7BA1\u7406" },
  { kind: "cbm-metrics", label: "\u547D\u4E2D\u4E0E\u63D0\u901F" },
  { kind: "cbm-logs", label: "\u65E5\u5FD7\u6392\u9519" }
];
function NavHeader({ active, onNavigate, onOpenGraph, onOpenSettings }) {
  return /* @__PURE__ */ jsxs6("nav", { className: "cbm-nav", "aria-label": "\u4EE3\u7801\u7F13\u5B58\u9875\u9762\u5BFC\u822A", children: [
    TABS.map((tab) => /* @__PURE__ */ jsx6(
      "button",
      {
        type: "button",
        className: `cbm-nav-tab ${active === tab.kind ? "active" : ""}`,
        "aria-current": active === tab.kind ? "page" : void 0,
        onClick: () => onNavigate?.(tab.kind),
        children: tab.label
      },
      tab.kind
    )),
    /* @__PURE__ */ jsx6("button", { type: "button", className: "cbm-nav-tab", onClick: () => onOpenGraph?.(), children: "\u56FE\u8C31 \u2197" }),
    /* @__PURE__ */ jsx6("button", { type: "button", className: "cbm-nav-tab", onClick: () => onOpenSettings?.(), children: "\u8BBE\u7F6E \u2699" })
  ] });
}

// dsh-code-cache/client/components/RuleTester.jsx
import React7, { useState as useState4 } from "react";
import { jsx as jsx7, jsxs as jsxs7 } from "react/jsx-runtime";
function RuleTester({ api }) {
  const [tool, setTool] = useState4("grep");
  const [input, setInput] = useState4("D:\\2026_project\\00_scm\\scm_backend\\src\\AuthService.java");
  const [result, setResult] = useState4(null);
  const [error, setError] = useState4("");
  const handleTest = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const res = await api.call("cbm:rules.test", { tool, input });
      setResult(res);
    } catch (err) {
      setError(err.message);
    }
  };
  return /* @__PURE__ */ jsxs7("form", { onSubmit: handleTest, className: "cbm-card", children: [
    /* @__PURE__ */ jsx7("div", { style: { fontWeight: 600, marginBottom: 6 }, children: "\u6E90\u7801\u5224\u5B9A\u4E0E\u8DEF\u7531\u9884\u6D4B\u6D4B\u8BD5\u5668" }),
    /* @__PURE__ */ jsxs7("div", { className: "cbm-row", style: { marginBottom: 6 }, children: [
      /* @__PURE__ */ jsx7("label", { htmlFor: "cbm-rule-tool", className: "cbm-muted", children: "\u5DE5\u5177" }),
      /* @__PURE__ */ jsxs7("select", { id: "cbm-rule-tool", className: "cbm-select", value: tool, onChange: (e) => setTool(e.target.value), children: [
        /* @__PURE__ */ jsx7("option", { value: "grep", children: "grep" }),
        /* @__PURE__ */ jsx7("option", { value: "read", children: "read" }),
        /* @__PURE__ */ jsx7("option", { value: "bash", children: "bash" })
      ] }),
      /* @__PURE__ */ jsx7(
        "input",
        {
          type: "text",
          className: "cbm-input cbm-mono",
          style: { flex: 1 },
          value: input,
          "aria-label": "\u6D4B\u8BD5\u8DEF\u5F84\u6216\u547D\u4EE4",
          onChange: (e) => setInput(e.target.value)
        }
      ),
      /* @__PURE__ */ jsx7("button", { type: "submit", className: "cbm-btn cbm-btn-primary cbm-btn-sm", children: "\u6D4B\u8BD5" })
    ] }),
    error && /* @__PURE__ */ jsx7("div", { className: "cbm-banner-err", children: error }),
    result && /* @__PURE__ */ jsx7("pre", { className: "cbm-pre cbm-mono", children: JSON.stringify(result, null, 2) })
  ] });
}

// dsh-code-cache/client/pages/LogsPage.jsx
import { jsx as jsx8, jsxs as jsxs8 } from "react/jsx-runtime";
function LogsPage({ api, onNavigate, onOpenGraph, onOpenSettings }) {
  const [items, setItems] = useState5([]);
  const [errorSigs, setErrorSigs] = useState5([]);
  const [totalBytes, setTotalBytes] = useState5(0);
  const [level, setLevel] = useState5("");
  const [eventFilter, setEventFilter] = useState5("");
  const [query, setQuery] = useState5("");
  const [follow, setFollow] = useState5(true);
  const [selected, setSelected] = useState5(null);
  const [error, setError] = useState5("");
  const load = useCallback2(async () => {
    try {
      setError("");
      const res = await api.call("cbm:logs.query", {
        limit: 120,
        levels: level ? [level] : void 0,
        events: eventFilter ? [eventFilter] : void 0,
        q: query || void 0
      });
      setItems(res.items || []);
      setErrorSigs(res.errorSignatures || []);
      setTotalBytes(res.totalBytes || 0);
    } catch (err) {
      setError(err.message);
    }
  }, [api, level, eventFilter, query]);
  useEffect3(() => {
    void load();
    if (!follow) return void 0;
    const off = api.subscribe(() => {
      void load();
    });
    return () => off?.();
  }, [api, follow, load]);
  const handleClear = async (rotate) => {
    try {
      setError("");
      await api.call("cbm:logs.clear", { rotate });
      setSelected(null);
      void load();
    } catch (err) {
      setError(`\u64CD\u4F5C\u5931\u8D25\uFF1A${err.message}`);
    }
  };
  return /* @__PURE__ */ jsxs8("main", { className: "cbm-page", children: [
    /* @__PURE__ */ jsx8(NavHeader, { active: "cbm-logs", onNavigate, onOpenGraph, onOpenSettings }),
    error && /* @__PURE__ */ jsx8("div", { className: "cbm-banner-err", children: error }),
    /* @__PURE__ */ jsxs8("section", { className: "cbm-card cbm-row cbm-wrap", children: [
      /* @__PURE__ */ jsxs8("select", { className: "cbm-select", "aria-label": "\u65E5\u5FD7\u7EA7\u522B", value: level, onChange: (e) => setLevel(e.target.value), children: [
        /* @__PURE__ */ jsx8("option", { value: "", children: "\u5168\u90E8\u7EA7\u522B" }),
        /* @__PURE__ */ jsx8("option", { value: "error", children: "error" }),
        /* @__PURE__ */ jsx8("option", { value: "warn", children: "warn" }),
        /* @__PURE__ */ jsx8("option", { value: "info", children: "info" }),
        /* @__PURE__ */ jsx8("option", { value: "debug", children: "debug" })
      ] }),
      /* @__PURE__ */ jsxs8("select", { className: "cbm-select", "aria-label": "\u4E8B\u4EF6\u524D\u7F00", value: eventFilter, onChange: (e) => setEventFilter(e.target.value), children: [
        /* @__PURE__ */ jsx8("option", { value: "", children: "\u5168\u90E8\u4E8B\u4EF6" }),
        /* @__PURE__ */ jsx8("option", { value: "index.", children: "index.*" }),
        /* @__PURE__ */ jsx8("option", { value: "watcher.", children: "watcher.*" }),
        /* @__PURE__ */ jsx8("option", { value: "tool.", children: "tool.*" }),
        /* @__PURE__ */ jsx8("option", { value: "nudge.", children: "nudge.*" }),
        /* @__PURE__ */ jsx8("option", { value: "gate.", children: "gate.*" }),
        /* @__PURE__ */ jsx8("option", { value: "correction.", children: "correction.*" }),
        /* @__PURE__ */ jsx8("option", { value: "daemon.", children: "daemon.*" }),
        /* @__PURE__ */ jsx8("option", { value: "binary.", children: "binary.*" }),
        /* @__PURE__ */ jsx8("option", { value: "scope.", children: "scope.*" })
      ] }),
      /* @__PURE__ */ jsx8("input", { type: "text", className: "cbm-input", placeholder: "\u5173\u952E\u8BCD\u7B5B\u9009", value: query, onChange: (e) => setQuery(e.target.value), style: { flex: 1, minWidth: 110 } }),
      /* @__PURE__ */ jsxs8("label", { className: "cbm-switch", children: [
        /* @__PURE__ */ jsx8("input", { type: "checkbox", checked: follow, onChange: (e) => setFollow(e.target.checked) }),
        /* @__PURE__ */ jsx8("span", { children: "\u5B9E\u65F6" })
      ] }),
      /* @__PURE__ */ jsx8("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleClear(true), children: "\u8F6E\u8F6C" }),
      /* @__PURE__ */ jsx8("button", { type: "button", className: "cbm-btn cbm-btn-danger cbm-btn-sm", onClick: () => handleClear(false), children: "\u6E05\u7A7A" })
    ] }),
    /* @__PURE__ */ jsx8(RuleTester, { api }),
    errorSigs.length > 0 && /* @__PURE__ */ jsxs8("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsx8("div", { style: { fontWeight: 600, marginBottom: 6 }, children: "\u9519\u8BEF\u7B7E\u540D\u805A\u5408" }),
      errorSigs.slice(0, 8).map((s) => /* @__PURE__ */ jsxs8("div", { className: "cbm-between", style: { padding: "4px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" }, children: [
        /* @__PURE__ */ jsx8("span", { className: "cbm-mono", children: s.sig }),
        /* @__PURE__ */ jsxs8("span", { className: "cbm-muted", children: [
          s.count,
          " \u6B21 \xB7 \u5DF2\u7EA0\u9519 ",
          s.correctionsSent
        ] })
      ] }, s.sig))
    ] }),
    /* @__PURE__ */ jsxs8("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsxs8("div", { className: "cbm-between", style: { marginBottom: 6 }, children: [
        /* @__PURE__ */ jsxs8("strong", { children: [
          "\u7ED3\u6784\u5316\u4E8B\u4EF6\u6D41\uFF08",
          items.length,
          " \u6761\uFF09"
        ] }),
        /* @__PURE__ */ jsxs8("span", { className: "cbm-muted", children: [
          "\u6587\u4EF6\u5927\u5C0F\uFF1A",
          Math.round(totalBytes / 1024),
          " KB"
        ] })
      ] }),
      items.length === 0 ? /* @__PURE__ */ jsx8("div", { className: "cbm-muted", children: "\u6682\u65E0\u5339\u914D\u65E5\u5FD7\u3002" }) : items.map((item) => /* @__PURE__ */ jsxs8("div", { className: "cbm-log-item", onClick: () => setSelected(item), children: [
        /* @__PURE__ */ jsxs8("div", { className: "cbm-between", children: [
          /* @__PURE__ */ jsxs8("span", { className: "cbm-mono", children: [
            "[",
            item.level,
            "] ",
            item.event
          ] }),
          /* @__PURE__ */ jsx8("span", { className: "cbm-muted", style: { fontSize: 10 }, children: item.ts?.slice(11, 19) })
        ] }),
        /* @__PURE__ */ jsx8("div", { className: "cbm-muted", children: item.summary })
      ] }, item.id))
    ] }),
    selected && /* @__PURE__ */ jsxs8("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsxs8("div", { className: "cbm-between", style: { marginBottom: 4 }, children: [
        /* @__PURE__ */ jsx8("strong", { children: "\u4E8B\u4EF6\u8BE6\u60C5\uFF08\u5DF2\u8131\u654F\uFF09" }),
        /* @__PURE__ */ jsx8("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => setSelected(null), children: "\u5173\u95ED" })
      ] }),
      /* @__PURE__ */ jsx8("pre", { className: "cbm-pre cbm-mono", children: JSON.stringify(selected, null, 2) })
    ] })
  ] });
}

// dsh-code-cache/client/pages/MetricsPage.jsx
import React12, { useCallback as useCallback3, useEffect as useEffect4, useState as useState6 } from "react";

// dsh-code-cache/client/components/FunnelChart.jsx
import React9 from "react";
import { jsx as jsx9, jsxs as jsxs9 } from "react/jsx-runtime";
function FunnelChart({ funnel = {} }) {
  const total = Math.max(1, funnel.eligibleTotal || 0);
  const rows = [
    { label: "\u6E90\u7801\u63A2\u7D22\u603B\u6570", value: funnel.eligibleTotal || 0, color: "#64748b" },
    { label: "\u4E3B\u52A8\u547D\u4E2D CBM", value: funnel.cbmHits || 0, color: "#22c55e" },
    { label: "\u89E6\u53D1\u63D0\u9192/\u8F6F\u62E6\u622A", value: funnel.triggered || 0, color: "#f59e0b" },
    { label: "\u4E0B\u4E00\u6B65\u771F\u5B9E\u5207\u6362 CBM", value: funnel.followupSwitched || 0, color: "#38bdf8" }
  ];
  return /* @__PURE__ */ jsxs9("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: [
    rows.map((row) => {
      const pct = Math.min(100, Math.round(row.value / total * 100));
      return /* @__PURE__ */ jsxs9("div", { children: [
        /* @__PURE__ */ jsxs9("div", { className: "cbm-between", style: { fontSize: 11, marginBottom: 2 }, children: [
          /* @__PURE__ */ jsx9("span", { children: row.label }),
          /* @__PURE__ */ jsxs9("span", { className: "cbm-mono", children: [
            row.value,
            " (",
            pct,
            "%)"
          ] })
        ] }),
        /* @__PURE__ */ jsx9("div", { className: "cbm-progress", children: /* @__PURE__ */ jsx9("span", { style: { width: `${pct}%`, background: row.color } }) })
      ] }, row.label);
    }),
    (funnel.unscopedFallbacks || 0) > 0 && /* @__PURE__ */ jsxs9("div", { className: "cbm-muted", style: { fontSize: 11 }, children: [
      "\u672A\u8986\u76D6\u8303\u56F4\u5408\u7406\u56DE\u9000\uFF1A",
      funnel.unscopedFallbacks,
      " \u6B21\uFF08\u4E0D\u8BA1\u5165\u6F0F\u7528\u5206\u6BCD\uFF09"
    ] })
  ] });
}

// dsh-code-cache/client/components/LatencyChart.jsx
import React10 from "react";
import { jsx as jsx10, jsxs as jsxs10 } from "react/jsx-runtime";
function LatencyChart({ items = [] }) {
  if (!items.length) return /* @__PURE__ */ jsx10("div", { className: "cbm-muted", children: "\u6682\u65E0\u8017\u65F6\u6570\u636E\u3002" });
  const maxMs = Math.max(10, ...items.map((item) => item.p95Ms || item.avgMs || 0));
  return /* @__PURE__ */ jsx10("div", { style: { display: "flex", flexDirection: "column", gap: 7 }, children: items.slice(0, 10).map((item) => {
    const p50Pct = Math.min(100, Math.round((item.p50Ms || 0) / maxMs * 100));
    const p95Pct = Math.min(100, Math.round((item.p95Ms || 0) / maxMs * 100));
    const isCbm = String(item.tool).startsWith("cbm_");
    return /* @__PURE__ */ jsxs10("div", { children: [
      /* @__PURE__ */ jsxs10("div", { className: "cbm-between", style: { fontSize: 11, marginBottom: 2 }, children: [
        /* @__PURE__ */ jsx10("span", { className: "cbm-mono", children: item.tool }),
        /* @__PURE__ */ jsxs10("span", { className: "cbm-muted", children: [
          "P50 ",
          item.p50Ms,
          "ms \xB7 P95 ",
          item.p95Ms,
          "ms"
        ] })
      ] }),
      /* @__PURE__ */ jsxs10("div", { className: "cbm-progress", style: { position: "relative" }, children: [
        /* @__PURE__ */ jsx10("span", { style: { width: `${p95Pct}%`, background: isCbm ? "rgba(34,197,94,0.35)" : "rgba(245,158,11,0.35)" } }),
        /* @__PURE__ */ jsx10(
          "span",
          {
            style: {
              position: "absolute",
              left: 0,
              top: 0,
              bottom: 0,
              width: `${p50Pct}%`,
              background: isCbm ? "#22c55e" : "#f59e0b"
            }
          }
        )
      ] })
    ] }, item.tool);
  }) });
}

// dsh-code-cache/client/components/TrendChart.jsx
import React11 from "react";
import { jsx as jsx11, jsxs as jsxs11 } from "react/jsx-runtime";
function TrendChart({ series = [] }) {
  if (!series.length) return /* @__PURE__ */ jsx11("div", { className: "cbm-muted", children: "\u6682\u65E0\u8D8B\u52BF\u6570\u636E\u3002" });
  const maxVal = Math.max(1, ...series.map((s) => (s.cbmCalls || 0) + (s.fallbackCalls || 0)));
  const width = 320;
  const height = 74;
  const barW = Math.max(3, Math.floor(width / series.length) - 2);
  return /* @__PURE__ */ jsx11("svg", { viewBox: `0 0 ${width} ${height}`, style: { width: "100%", height: 74 }, role: "img", "aria-label": "\u6BCF\u5C0F\u65F6 CBM \u4E0E\u56DE\u9000\u8C03\u7528\u8D8B\u52BF", children: series.map((point, idx) => {
    const x = idx * (barW + 2);
    const cbmH = Math.round((point.cbmCalls || 0) / maxVal * (height - 10));
    const fbH = Math.round((point.fallbackCalls || 0) / maxVal * (height - 10));
    return /* @__PURE__ */ jsxs11("g", { children: [
      /* @__PURE__ */ jsx11("rect", { x, y: height - fbH, width: barW, height: fbH, rx: 1, fill: "rgba(245,158,11,0.55)" }),
      /* @__PURE__ */ jsx11("rect", { x, y: height - fbH - cbmH, width: barW, height: cbmH, rx: 1, fill: "#22c55e" })
    ] }, point.hour);
  }) });
}

// dsh-code-cache/client/pages/MetricsPage.jsx
import { jsx as jsx12, jsxs as jsxs12 } from "react/jsx-runtime";
function downloadBlob(filename, mime, content) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
function MetricsPage({ api, onNavigate, onOpenGraph, onOpenSettings }) {
  const [data, setData] = useState6(null);
  const [range, setRange] = useState6("all");
  const [confirmReset, setConfirmReset] = useState6(false);
  const [error, setError] = useState6("");
  const load = useCallback3(async () => {
    try {
      setError("");
      const res = await api.call("cbm:metrics.query", { range });
      setData(res);
    } catch (err) {
      setError(err.message);
    }
  }, [api, range]);
  useEffect4(() => {
    void load();
  }, [load]);
  const handleExport = async (format) => {
    try {
      setError("");
      const res = await api.call("cbm:metrics.export", { format, range });
      downloadBlob(res.filename, res.mime, res.content);
    } catch (err) {
      setError(`\u5BFC\u51FA\u5931\u8D25\uFF1A${err.message}`);
    }
  };
  const handleReset = async () => {
    try {
      setError("");
      await api.call("cbm:metrics.reset", { confirm: true });
      setConfirmReset(false);
      void load();
    } catch (err) {
      setError(`\u91CD\u7F6E\u5931\u8D25\uFF1A${err.message}`);
    }
  };
  return /* @__PURE__ */ jsxs12("main", { className: "cbm-page", children: [
    /* @__PURE__ */ jsx12(NavHeader, { active: "cbm-metrics", onNavigate, onOpenGraph, onOpenSettings }),
    error && /* @__PURE__ */ jsx12("div", { className: "cbm-banner-err", children: error }),
    /* @__PURE__ */ jsxs12("section", { className: "cbm-card cbm-between cbm-wrap", children: [
      /* @__PURE__ */ jsxs12("div", { className: "cbm-row", children: [
        /* @__PURE__ */ jsxs12("select", { className: "cbm-select", "aria-label": "\u7EDF\u8BA1\u8303\u56F4", value: range, onChange: (e) => setRange(e.target.value), children: [
          /* @__PURE__ */ jsx12("option", { value: "session", children: "\u5F53\u524D\u4F1A\u8BDD" }),
          /* @__PURE__ */ jsx12("option", { value: "24h", children: "24 \u5C0F\u65F6" }),
          /* @__PURE__ */ jsx12("option", { value: "7d", children: "7 \u5929" }),
          /* @__PURE__ */ jsx12("option", { value: "30d", children: "30 \u5929" }),
          /* @__PURE__ */ jsx12("option", { value: "all", children: "\u5168\u90E8" })
        ] }),
        /* @__PURE__ */ jsx12("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: load, children: "\u5237\u65B0" })
      ] }),
      /* @__PURE__ */ jsxs12("div", { className: "cbm-row", children: [
        /* @__PURE__ */ jsx12("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleExport("json"), children: "\u5BFC\u51FA JSON" }),
        /* @__PURE__ */ jsx12("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleExport("csv"), children: "\u5BFC\u51FA CSV" }),
        !confirmReset ? /* @__PURE__ */ jsx12("button", { type: "button", className: "cbm-btn cbm-btn-danger cbm-btn-sm", onClick: () => setConfirmReset(true), children: "\u91CD\u7F6E" }) : /* @__PURE__ */ jsx12("button", { type: "button", className: "cbm-btn cbm-btn-danger cbm-btn-sm", onClick: handleReset, children: "\u786E\u8BA4\u6E05\u7A7A" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs12("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsx12("div", { style: { fontWeight: 600, marginBottom: 8 }, children: "\u91C7\u7EB3\u7387\u4E0E\u5F15\u5BFC\u8F6C\u5316\u6F0F\u6597" }),
      /* @__PURE__ */ jsx12(FunnelChart, { funnel: data?.funnel })
    ] }),
    /* @__PURE__ */ jsxs12("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsxs12("div", { className: "cbm-between", style: { marginBottom: 6 }, children: [
        /* @__PURE__ */ jsx12("strong", { children: "\u4E0A\u4E0B\u6587\u4E0E Token \u8282\u7701\u4F30\u7B97" }),
        /* @__PURE__ */ jsxs12("span", { className: "cbm-mono", children: [
          "~",
          data?.savings?.estimatedTokensSaved || 0,
          " tokens"
        ] })
      ] }),
      /* @__PURE__ */ jsx12("div", { className: "cbm-muted", children: data?.savings?.note || "\u4F30\u7B97\u503C\u6309 chars/4 \u8BA1\u7B97" })
    ] }),
    /* @__PURE__ */ jsxs12("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsx12("div", { style: { fontWeight: 600, marginBottom: 8 }, children: "\u5DE5\u5177\u8017\u65F6\u5BF9\u6BD4\uFF08P50 / P95\uFF09" }),
      /* @__PURE__ */ jsx12(LatencyChart, { items: data?.latency || [] })
    ] }),
    /* @__PURE__ */ jsxs12("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsx12("div", { style: { fontWeight: 600, marginBottom: 6 }, children: "\u6BCF\u5C0F\u65F6\u8C03\u7528\u8D8B\u52BF\uFF08\u7EFF=CBM\uFF0C\u7425\u73C0=\u56DE\u9000\uFF09" }),
      /* @__PURE__ */ jsx12(TrendChart, { series: data?.series || [] })
    ] }),
    /* @__PURE__ */ jsxs12("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsx12("div", { style: { fontWeight: 600, marginBottom: 6 }, children: "\u8DEF\u7531\u6A21\u5F0F\u5BF9\u6BD4" }),
      /* @__PURE__ */ jsxs12("table", { className: "cbm-table", children: [
        /* @__PURE__ */ jsx12("thead", { children: /* @__PURE__ */ jsxs12("tr", { children: [
          /* @__PURE__ */ jsx12("th", { children: "\u6A21\u5F0F" }),
          /* @__PURE__ */ jsx12("th", { children: "\u91C7\u7EB3\u7387" }),
          /* @__PURE__ */ jsx12("th", { children: "\u8F6C\u5316\u7387" }),
          /* @__PURE__ */ jsx12("th", { children: "\u62A5\u9519\u6570" })
        ] }) }),
        /* @__PURE__ */ jsx12("tbody", { children: Object.entries(data?.byMode || {}).map(([mode, b]) => /* @__PURE__ */ jsxs12("tr", { children: [
          /* @__PURE__ */ jsx12("td", { className: "cbm-mono", children: mode }),
          /* @__PURE__ */ jsxs12("td", { children: [
            b.adoptionRate,
            "%"
          ] }),
          /* @__PURE__ */ jsxs12("td", { children: [
            b.conversionRate,
            "%"
          ] }),
          /* @__PURE__ */ jsx12("td", { children: b.errors })
        ] }, mode)) })
      ] })
    ] }),
    /* @__PURE__ */ jsxs12("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsx12("div", { style: { fontWeight: 600, marginBottom: 6 }, children: "\u70ED\u70B9\u6CC4\u6F0F\u699C\uFF08\u5DF2\u8986\u76D6\u4F46\u4ECD\u7528 grep/read\uFF09" }),
      (data?.hotspots || []).length === 0 ? /* @__PURE__ */ jsx12("div", { className: "cbm-muted", children: "\u6682\u65E0\u70ED\u70B9\u6CC4\u6F0F\u3002" }) : (data.hotspots || []).map((spot, idx) => /* @__PURE__ */ jsxs12("div", { className: "cbm-between", style: { padding: "4px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" }, children: [
        /* @__PURE__ */ jsxs12("span", { className: "cbm-mono", children: [
          spot.tool,
          " \xB7 ",
          spot.target
        ] }),
        /* @__PURE__ */ jsxs12("span", { className: "cbm-muted", children: [
          spot.count,
          " \u6B21",
          spot.lastNudged ? " \xB7 \u5DF2\u63D0\u9192" : ""
        ] })
      ] }, `${spot.target}-${idx}`))
    ] })
  ] });
}

// dsh-code-cache/client/pages/OverviewPage.jsx
import React13, { useCallback as useCallback4, useEffect as useEffect5, useState as useState7 } from "react";
import { jsx as jsx13, jsxs as jsxs13 } from "react/jsx-runtime";
function OverviewPage({ api, onNavigate, onOpenGraph, onOpenSettings }) {
  const [data, setData] = useState7(null);
  const [error, setError] = useState7("");
  const [showUpdate, setShowUpdate] = useState7(false);
  const load = useCallback4(async () => {
    try {
      setError("");
      const res = await api.call("cbm:overview", {});
      setData(res);
    } catch (err) {
      setError(err.message);
    }
  }, [api]);
  useEffect5(() => {
    void load();
    const off = api.subscribe(() => {
      void load();
    });
    return () => off?.();
  }, [api, load]);
  const daemon = data?.daemon || {};
  const repo = data?.activeRepo || {};
  const kpis = data?.sessionKpis || {};
  const cfg = data?.configSummary || {};
  const handleMode = async (routeMode) => {
    try {
      setError("");
      await api.call("cbm:config.patchMode", { routeMode });
      void load();
    } catch (err) {
      setError(err.message);
    }
  };
  const handleInject = async (autoInject) => {
    try {
      setError("");
      await api.call("cbm:config.patchInject", { autoInject, scope: "global" });
      void load();
    } catch (err) {
      setError(err.message);
    }
  };
  const handleIndex = async (mode, force = false) => {
    if (!repo.repoRoot) return;
    try {
      setError("");
      await api.call("cbm:projects.index", { repoRoot: repo.repoRoot, mode, force });
      void load();
    } catch (err) {
      setError(err.message);
    }
  };
  const handleRepair = async () => {
    try {
      setError("");
      await api.call("cbm:daemon.repair", {});
      void load();
    } catch (err) {
      setError(err.message);
    }
  };
  return /* @__PURE__ */ jsxs13("main", { className: "cbm-page", children: [
    /* @__PURE__ */ jsx13(NavHeader, { active: "cbm-overview", onNavigate, onOpenGraph, onOpenSettings }),
    error && /* @__PURE__ */ jsx13("div", { className: "cbm-banner-err", children: error }),
    !daemon.available && /* @__PURE__ */ jsxs13("div", { className: "cbm-banner-err", children: [
      /* @__PURE__ */ jsx13("strong", { children: "\u672A\u5B89\u88C5 codebase-memory-mcp \u5F15\u64CE" }),
      /* @__PURE__ */ jsx13(BinarySetupBar, { mode: "install", api, onDone: load })
    ] }),
    daemon.circuit?.open && /* @__PURE__ */ jsxs13("div", { className: "cbm-banner-warn cbm-between", children: [
      /* @__PURE__ */ jsxs13("span", { children: [
        "\u7194\u65AD\u5668\u5DF2\u5F00\u542F\uFF08\u8FDE\u7EED\u5931\u8D25 ",
        daemon.circuit.consecutiveFailures,
        " \u6B21\uFF09\uFF0C\u5F53\u524D\u81EA\u52A8\u653E\u884C\u9ED8\u8BA4 grep/read\u3002"
      ] }),
      /* @__PURE__ */ jsx13("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: handleRepair, children: "\u91CD\u7F6E\u5E76\u4FEE\u590D" })
    ] }),
    /* @__PURE__ */ jsxs13("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsxs13("div", { className: "cbm-between", style: { marginBottom: 6 }, children: [
        /* @__PURE__ */ jsxs13("div", { className: "cbm-row", children: [
          /* @__PURE__ */ jsx13(
            StatusBadge,
            {
              status: daemon.available ? daemon.running ? "ready" : "stale" : "not_installed",
              label: !daemon.available ? "\u5F15\u64CE\u672A\u5B89\u88C5" : daemon.running ? "Daemon \u8FD0\u884C\u4E2D" : "Daemon \u672A\u542F\u52A8"
            }
          ),
          /* @__PURE__ */ jsxs13("span", { className: "cbm-muted", children: [
            "\u63D2\u4EF6 v",
            data?.pluginVersion || "1.0.0",
            " \xB7 \u5F15\u64CE v",
            daemon.version || "\u2014"
          ] })
        ] }),
        daemon.updateAvailable && /* @__PURE__ */ jsxs13("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => setShowUpdate((v) => !v), children: [
          /* @__PURE__ */ jsx13("span", { className: "cbm-update-dot", "aria-hidden": "true" }),
          " \u53EF\u66F4\u65B0 v",
          daemon.latestVersion
        ] })
      ] }),
      /* @__PURE__ */ jsx13("div", { className: "cbm-muted cbm-mono", style: { wordBreak: "break-all" }, children: daemon.exePath || "\u672A\u627E\u5230\u53EF\u6267\u884C\u6587\u4EF6" }),
      showUpdate && daemon.updateAvailable && /* @__PURE__ */ jsx13(BinarySetupBar, { mode: "update", binary: daemon, api, onDone: load })
    ] }),
    /* @__PURE__ */ jsxs13("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsxs13("div", { className: "cbm-between", style: { marginBottom: 6 }, children: [
        /* @__PURE__ */ jsx13("strong", { children: "\u5F53\u524D\u4ED3\u5E93" }),
        /* @__PURE__ */ jsx13(StatusBadge, { status: repo.status || "not_indexed" })
      ] }),
      /* @__PURE__ */ jsxs13("div", { className: "cbm-mono cbm-muted", style: { marginBottom: 6, wordBreak: "break-all" }, children: [
        repo.repoRoot || "\u2014",
        " ",
        repo.project ? `(${repo.project})` : ""
      ] }),
      /* @__PURE__ */ jsxs13("div", { className: "cbm-muted", style: { marginBottom: 8 }, children: [
        "\u6A21\u5F0F\uFF1A",
        repo.mode || "\u2014",
        " \xB7 \u8282\u70B9\uFF1A",
        repo.nodes || 0,
        " \xB7 \u8FB9\uFF1A",
        repo.edges || 0,
        " \xB7 Watcher\uFF1A",
        repo.watcherActive ? "\u6D3B\u8DC3" : "\u672A\u6FC0\u6D3B"
      ] }),
      /* @__PURE__ */ jsxs13("div", { className: "cbm-row cbm-wrap", children: [
        /* @__PURE__ */ jsx13("button", { type: "button", className: "cbm-btn cbm-btn-primary cbm-btn-sm", onClick: () => handleIndex("fast", false), children: "\u7ACB\u5373\u7D22\u5F15 (fast)" }),
        /* @__PURE__ */ jsx13("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleIndex("moderate", true), children: "\u91CD\u5EFA (moderate)" }),
        /* @__PURE__ */ jsx13("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => onOpenGraph?.(), children: "\u6253\u5F00\u56FE\u8C31" }),
        /* @__PURE__ */ jsx13("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: handleRepair, children: "\u4FEE\u590D Daemon" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs13("section", { className: "cbm-grid-4", style: { marginBottom: 10 }, children: [
      /* @__PURE__ */ jsxs13("div", { className: "cbm-kpi", children: [
        /* @__PURE__ */ jsx13("div", { className: "cbm-kpi-label", children: "CBM \u91C7\u7EB3\u7387" }),
        /* @__PURE__ */ jsxs13("div", { className: "cbm-kpi-value", children: [
          kpis.adoptionRate || 0,
          "%"
        ] })
      ] }),
      /* @__PURE__ */ jsxs13("div", { className: "cbm-kpi", children: [
        /* @__PURE__ */ jsx13("div", { className: "cbm-kpi-label", children: "\u5F15\u5BFC\u8F6C\u5316\u7387" }),
        /* @__PURE__ */ jsxs13("div", { className: "cbm-kpi-value", children: [
          kpis.conversionRate || 0,
          "%"
        ] })
      ] }),
      /* @__PURE__ */ jsxs13("div", { className: "cbm-kpi", children: [
        /* @__PURE__ */ jsx13("div", { className: "cbm-kpi-label", children: "\u4F30\u7B97\u8282\u7701 Token" }),
        /* @__PURE__ */ jsxs13("div", { className: "cbm-kpi-value", children: [
          "~",
          kpis.estimatedTokensSaved || 0
        ] })
      ] }),
      /* @__PURE__ */ jsxs13("div", { className: "cbm-kpi", children: [
        /* @__PURE__ */ jsx13("div", { className: "cbm-kpi-label", children: "CBM \u547D\u4E2D / \u56DE\u9000" }),
        /* @__PURE__ */ jsxs13("div", { className: "cbm-kpi-value", children: [
          kpis.cbmCalls || 0,
          " / ",
          kpis.fallbackCalls || 0
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxs13("section", { className: "cbm-card cbm-between cbm-wrap", children: [
      /* @__PURE__ */ jsxs13("label", { className: "cbm-switch", children: [
        /* @__PURE__ */ jsx13("input", { type: "checkbox", checked: Boolean(cfg.autoInject), onChange: (e) => handleInject(e.target.checked) }),
        /* @__PURE__ */ jsx13("span", { children: "\u81EA\u52A8\u5F15\u5BFC DSH \u4F7F\u7528\u7F13\u5B58" })
      ] }),
      /* @__PURE__ */ jsx13("div", { className: "cbm-row", children: ["observe", "nudge", "soft_gate"].map((mode) => /* @__PURE__ */ jsx13(
        "button",
        {
          type: "button",
          className: `cbm-btn cbm-btn-sm ${cfg.routeMode === mode ? "cbm-btn-primary" : ""}`,
          onClick: () => handleMode(mode),
          children: mode === "observe" ? "\u4EC5\u8BB0\u5F55" : mode === "nudge" ? "\u6E29\u548C\u63D0\u9192" : "\u5F3A\u5F15\u5BFC"
        },
        mode
      )) })
    ] }),
    /* @__PURE__ */ jsxs13("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsxs13("div", { className: "cbm-between", style: { marginBottom: 6 }, children: [
        /* @__PURE__ */ jsx13("strong", { children: "\u6700\u8FD1\u51B3\u7B56\u4E8B\u4EF6\uFF08\u6700\u65B0 15 \u6761\uFF09" }),
        /* @__PURE__ */ jsx13("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => onNavigate("cbm-logs"), children: "\u5168\u90E8\u65E5\u5FD7" })
      ] }),
      (data?.recentEvents || []).length === 0 ? /* @__PURE__ */ jsx13("div", { className: "cbm-muted", children: "\u6682\u65E0\u4E8B\u4EF6\u8BB0\u5F55\u3002" }) : (data.recentEvents || []).map((ev) => /* @__PURE__ */ jsxs13("div", { className: "cbm-log-item", onClick: () => onNavigate("cbm-logs"), children: [
        /* @__PURE__ */ jsxs13("div", { className: "cbm-between", children: [
          /* @__PURE__ */ jsx13("span", { className: "cbm-mono", children: ev.event }),
          /* @__PURE__ */ jsx13("span", { className: "cbm-muted", style: { fontSize: 10 }, children: ev.durationMs != null ? `${ev.durationMs}ms` : "" })
        ] }),
        /* @__PURE__ */ jsx13("div", { className: "cbm-muted", style: { fontSize: 11 }, children: ev.summary })
      ] }, ev.id))
    ] })
  ] });
}

// dsh-code-cache/client/pages/ProjectsPage.jsx
import React14, { useCallback as useCallback5, useEffect as useEffect6, useState as useState8 } from "react";
import { jsx as jsx14, jsxs as jsxs14 } from "react/jsx-runtime";
function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function ProjectsPage({ api, onNavigate, onOpenGraph, onOpenSettings }) {
  const [data, setData] = useState8(null);
  const [filter, setFilter] = useState8("");
  const [statusFilter, setStatusFilter] = useState8("");
  const [newPath, setNewPath] = useState8("");
  const [newMode, setNewMode] = useState8("fast");
  const [persistence, setPersistence] = useState8(false);
  const [excludeInput, setExcludeInput] = useState8("");
  const [detailText, setDetailText] = useState8("");
  const [error, setError] = useState8("");
  const load = useCallback5(async (refresh = false) => {
    try {
      setError("");
      const res = await api.call("cbm:projects.list", {
        refresh,
        filter: filter || void 0,
        status: statusFilter || void 0
      });
      setData(res);
    } catch (err) {
      setError(err.message);
    }
  }, [api, filter, statusFilter]);
  useEffect6(() => {
    void load(false);
    const off = api.subscribe(() => {
      void load(false);
    });
    return () => off?.();
  }, [api, load]);
  const handleAddIndex = async (e) => {
    e.preventDefault();
    if (!newPath.trim()) return;
    try {
      setError("");
      await api.call("cbm:projects.index", {
        repoRoot: newPath.trim(),
        mode: newMode,
        persistence,
        force: true
      });
      setNewPath("");
      void load(true);
    } catch (err) {
      setError(`\u5EFA\u7ACB\u7D22\u5F15\u5931\u8D25\uFF1A${err.message}`);
    }
  };
  const handleProjectAction = async (repoRoot, action) => {
    try {
      setError("");
      if (action === "update") {
        await api.call("cbm:projects.index", { repoRoot, mode: "fast" });
      } else if (action === "rebuild") {
        await api.call("cbm:projects.index", { repoRoot, mode: "moderate", force: true });
      } else if (action === "changes") {
        const res = await api.call("cbm:projects.changes", { repoRoot });
        setDetailText(`\u53D8\u66F4\u5F71\u54CD (${repoRoot})\uFF1A
${res.raw || "\u65E0\u53D8\u66F4"}`);
      } else if (action === "coverage") {
        const res = await api.call("cbm:projects.coverage", { repoRoot });
        setDetailText(`\u8986\u76D6\u7387 (${repoRoot})\uFF1A
${res.raw || "\u6682\u65E0\u6570\u636E"}`);
      } else if (action === "allow") {
        await api.call("cbm:projects.setOverride", { repoRoot, autoIndexOverride: "allow" });
      } else if (action === "remove") {
        await api.call("cbm:projects.remove", { repoRoot });
      } else if (action === "exclude" && excludeInput.trim()) {
        await api.call("cbm:scope.set", {
          workspaceRoot: repoRoot,
          mode: "partial_cbmignore",
          excludeDirs: excludeInput.split(",").map((s) => s.trim()).filter(Boolean),
          hideInGitExclude: true
        });
        setExcludeInput("");
      }
      void load(true);
    } catch (err) {
      setError(`\u64CD\u4F5C\u5931\u8D25\uFF1A${err.message}`);
    }
  };
  const summary = data?.summary || {};
  const usage = data?.cacheUsage || {};
  return /* @__PURE__ */ jsxs14("main", { className: "cbm-page", children: [
    /* @__PURE__ */ jsx14(NavHeader, { active: "cbm-projects", onNavigate, onOpenGraph, onOpenSettings }),
    error && /* @__PURE__ */ jsx14("div", { className: "cbm-banner-err", children: error }),
    /* @__PURE__ */ jsxs14("section", { className: "cbm-card cbm-between cbm-wrap", children: [
      /* @__PURE__ */ jsxs14("div", { children: [
        "\u603B\u8BA1 ",
        /* @__PURE__ */ jsx14("strong", { children: summary.total || 0 }),
        " \xB7 \u5C31\u7EEA ",
        /* @__PURE__ */ jsx14("strong", { children: summary.ready || 0 }),
        " \xB7 \u5C40\u90E8 ",
        /* @__PURE__ */ jsx14("strong", { children: summary.partial || 0 }),
        " \xB7 \u5F85\u5237\u65B0 ",
        /* @__PURE__ */ jsx14("strong", { children: summary.stale || 0 }),
        " \xB7 \u5F02\u5E38/\u8DF3\u8FC7 ",
        /* @__PURE__ */ jsx14("strong", { children: summary.errorOrSkipped || 0 })
      ] }),
      /* @__PURE__ */ jsxs14("div", { className: "cbm-muted", children: [
        "\u7F13\u5B58\u5360\u7528\uFF1A",
        formatBytes(usage.bytes),
        " (",
        usage.files || 0,
        " \u6587\u4EF6)"
      ] })
    ] }),
    /* @__PURE__ */ jsxs14("form", { onSubmit: handleAddIndex, className: "cbm-card", children: [
      /* @__PURE__ */ jsx14("div", { style: { fontWeight: 600, marginBottom: 6 }, children: "\u624B\u52A8\u6DFB\u52A0\u5E76\u5EFA\u7ACB\u7D22\u5F15" }),
      /* @__PURE__ */ jsxs14("div", { className: "cbm-row cbm-wrap", children: [
        /* @__PURE__ */ jsx14(
          "input",
          {
            type: "text",
            className: "cbm-input cbm-mono",
            style: { flex: 1, minWidth: 160 },
            placeholder: "\u7EDD\u5BF9\u8DEF\u5F84\uFF0C\u5982 D:\\\\2026_project\\\\00_scm",
            "aria-label": "\u4ED3\u5E93\u7EDD\u5BF9\u8DEF\u5F84",
            value: newPath,
            onChange: (e) => setNewPath(e.target.value)
          }
        ),
        /* @__PURE__ */ jsxs14("select", { className: "cbm-select", "aria-label": "\u7D22\u5F15\u6A21\u5F0F", value: newMode, onChange: (e) => setNewMode(e.target.value), children: [
          /* @__PURE__ */ jsx14("option", { value: "fast", children: "fast" }),
          /* @__PURE__ */ jsx14("option", { value: "moderate", children: "moderate" }),
          /* @__PURE__ */ jsx14("option", { value: "full", children: "full" })
        ] }),
        /* @__PURE__ */ jsxs14("label", { className: "cbm-switch", children: [
          /* @__PURE__ */ jsx14("input", { type: "checkbox", checked: persistence, onChange: (e) => setPersistence(e.target.checked) }),
          /* @__PURE__ */ jsx14("span", { children: "persistence" })
        ] }),
        /* @__PURE__ */ jsx14("button", { type: "submit", className: "cbm-btn cbm-btn-primary cbm-btn-sm", children: "\u5EFA\u7ACB\u7D22\u5F15" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs14("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsxs14("div", { className: "cbm-between cbm-wrap", style: { marginBottom: 8 }, children: [
        /* @__PURE__ */ jsxs14("div", { className: "cbm-row", children: [
          /* @__PURE__ */ jsx14("input", { type: "text", className: "cbm-input", placeholder: "\u641C\u7D22\u8DEF\u5F84\u6216 project", value: filter, onChange: (e) => setFilter(e.target.value) }),
          /* @__PURE__ */ jsxs14("select", { className: "cbm-select", "aria-label": "\u6309\u72B6\u6001\u7B5B\u9009", value: statusFilter, onChange: (e) => setStatusFilter(e.target.value), children: [
            /* @__PURE__ */ jsx14("option", { value: "", children: "\u5168\u90E8\u72B6\u6001" }),
            /* @__PURE__ */ jsx14("option", { value: "ready", children: "\u5DF2\u5C31\u7EEA" }),
            /* @__PURE__ */ jsx14("option", { value: "partial", children: "\u5C40\u90E8\u7F13\u5B58" }),
            /* @__PURE__ */ jsx14("option", { value: "stale", children: "\u5F85\u5237\u65B0" }),
            /* @__PURE__ */ jsx14("option", { value: "skipped", children: "\u5DF2\u8DF3\u8FC7" }),
            /* @__PURE__ */ jsx14("option", { value: "error", children: "\u5F02\u5E38" })
          ] })
        ] }),
        /* @__PURE__ */ jsxs14("div", { className: "cbm-row", children: [
          /* @__PURE__ */ jsx14(
            "input",
            {
              type: "text",
              className: "cbm-input",
              placeholder: "\u6392\u9664\u76EE\u5F55\uFF08\u9017\u53F7\u5206\u9694\uFF09",
              value: excludeInput,
              onChange: (e) => setExcludeInput(e.target.value),
              style: { width: 150 }
            }
          ),
          /* @__PURE__ */ jsx14("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => load(true), children: "\u5237\u65B0\u5168\u90E8" })
        ] })
      ] }),
      /* @__PURE__ */ jsx14("div", { style: { overflowX: "auto" }, children: /* @__PURE__ */ jsxs14("table", { className: "cbm-table", children: [
        /* @__PURE__ */ jsx14("thead", { children: /* @__PURE__ */ jsxs14("tr", { children: [
          /* @__PURE__ */ jsx14("th", { children: "\u4ED3\u5E93 / Project" }),
          /* @__PURE__ */ jsx14("th", { children: "\u72B6\u6001 / \u8303\u56F4" }),
          /* @__PURE__ */ jsx14("th", { children: "\u89C4\u6A21" }),
          /* @__PURE__ */ jsx14("th", { children: "\u64CD\u4F5C" })
        ] }) }),
        /* @__PURE__ */ jsx14("tbody", { children: (data?.projects || []).map((p) => /* @__PURE__ */ jsxs14("tr", { children: [
          /* @__PURE__ */ jsxs14("td", { children: [
            /* @__PURE__ */ jsx14("div", { className: "cbm-mono", style: { wordBreak: "break-all" }, children: p.repoRoot }),
            /* @__PURE__ */ jsxs14("div", { className: "cbm-muted", children: [
              p.project,
              p.isWorktree ? " \xB7 worktree" : ""
            ] }),
            (p.lastError || p.skipReason) && /* @__PURE__ */ jsx14("div", { style: { color: "#fca5a5" }, children: p.lastError || p.skipReason })
          ] }),
          /* @__PURE__ */ jsxs14("td", { children: [
            /* @__PURE__ */ jsx14(StatusBadge, { status: p.status }),
            /* @__PURE__ */ jsx14("div", { className: "cbm-muted", children: p.scopeMode || "full" })
          ] }),
          /* @__PURE__ */ jsxs14("td", { className: "cbm-mono", children: [
            p.nodes || 0,
            " \u8282\u70B9",
            /* @__PURE__ */ jsx14("br", {}),
            p.edges || 0,
            " \u8FB9"
          ] }),
          /* @__PURE__ */ jsx14("td", { children: /* @__PURE__ */ jsxs14("div", { className: "cbm-row cbm-wrap", children: [
            /* @__PURE__ */ jsx14("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "update"), children: "\u66F4\u65B0" }),
            /* @__PURE__ */ jsx14("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "rebuild"), children: "\u91CD\u5EFA" }),
            /* @__PURE__ */ jsx14("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "changes"), children: "\u53D8\u66F4" }),
            /* @__PURE__ */ jsx14("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "coverage"), children: "\u8986\u76D6\u7387" }),
            excludeInput.trim() && /* @__PURE__ */ jsx14("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "exclude"), children: "\u6392\u9664" }),
            p.status === "skipped" && /* @__PURE__ */ jsx14("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "allow"), children: "\u5F3A\u5236\u653E\u884C" }),
            /* @__PURE__ */ jsx14("button", { type: "button", className: "cbm-btn cbm-btn-danger cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "remove"), children: "\u79FB\u9664" })
          ] }) })
        ] }, p.repoRoot)) })
      ] }) })
    ] }),
    detailText && /* @__PURE__ */ jsxs14("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsxs14("div", { className: "cbm-between", style: { marginBottom: 4 }, children: [
        /* @__PURE__ */ jsx14("strong", { children: "\u68C0\u67E5\u7ED3\u679C" }),
        /* @__PURE__ */ jsx14("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => setDetailText(""), children: "\u5173\u95ED" })
      ] }),
      /* @__PURE__ */ jsx14("pre", { className: "cbm-pre cbm-mono", children: detailText })
    ] }),
    /* @__PURE__ */ jsxs14("section", { className: "cbm-card", children: [
      /* @__PURE__ */ jsxs14("strong", { children: [
        "\u540E\u53F0\u961F\u5217\uFF08",
        data?.queue?.length || 0,
        " \u7B49\u5F85\uFF09\xB7 \u6700\u8FD1\u4EFB\u52A1"
      ] }),
      (data?.history || []).length === 0 ? /* @__PURE__ */ jsx14("div", { className: "cbm-muted", style: { marginTop: 4 }, children: "\u6682\u65E0\u5DF2\u5B8C\u6210\u4EFB\u52A1\u3002" }) : (data.history || []).slice(0, 10).map((t) => /* @__PURE__ */ jsxs14("div", { className: "cbm-between", style: { padding: "4px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" }, children: [
        /* @__PURE__ */ jsxs14("span", { className: "cbm-mono", children: [
          t.repoRoot,
          " (",
          t.mode,
          "/",
          t.source,
          ")"
        ] }),
        /* @__PURE__ */ jsxs14("span", { className: "cbm-muted", children: [
          t.status,
          " \xB7 ",
          t.durationMs || 0,
          "ms"
        ] })
      ] }, t.taskId))
    ] })
  ] });
}

// dsh-code-cache/client/styles.mjs
var STYLE_ID = "dsh-code-cache-styles";
var CSS_TEXT = `
.cbm-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 120ms ease, border-color 120ms ease;
}
.cbm-btn:hover { background: rgba(255, 255, 255, 0.09); border-color: rgba(255, 255, 255, 0.22); }
.cbm-btn-primary {
  background: #2563eb;
  border-color: #3b82f6;
  color: #fff;
}
.cbm-btn-primary:hover { background: #1d4ed8; }
.cbm-btn-danger {
  background: rgba(220, 38, 38, 0.16);
  border-color: rgba(248, 113, 113, 0.45);
  color: #fca5a5;
}
.cbm-btn-sm { height: 24px; padding: 0 8px; font-size: 11px; }
.cbm-dot {
  width: 8px; height: 8px; border-radius: 999px; display: inline-block; flex-shrink: 0;
}
.cbm-dot-red { background: #ef4444; box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.22); }
.cbm-dot-amber { background: #f59e0b; animation: cbm-pulse 1.3s ease-in-out infinite; }
.cbm-dot-green { background: #22c55e; box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.2); }
.cbm-dot-partial {
  background: linear-gradient(90deg, #22c55e 50%, #f59e0b 50%);
  box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.2);
}
.cbm-dot-gray { background: #64748b; }
@keyframes cbm-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
.cbm-update-dot {
  width: 6px; height: 6px; border-radius: 999px; background: #38bdf8; display: inline-block;
}
.cbm-popover {
  position: fixed;
  z-index: 1200;
  width: 390px;
  max-width: calc(100vw - 24px);
  max-height: 78vh;
  overflow-y: auto;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #181a20;
  color: #e2e8f0;
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.55);
  padding: 14px;
  font-size: 12px;
}
.cbm-page {
  height: 100%;
  overflow-y: auto;
  background: #14161b;
  color: #e2e8f0;
  padding: 12px 14px 20px;
  font-size: 12px;
  line-height: 1.45;
}
.cbm-card {
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: #1b1e25;
  border-radius: 10px;
  padding: 12px;
  margin-bottom: 10px;
}
.cbm-row { display: flex; align-items: center; gap: 8px; }
.cbm-between { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.cbm-wrap { flex-wrap: wrap; }
.cbm-muted { color: #94a3b8; }
.cbm-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; }
.cbm-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.cbm-grid-4 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.cbm-kpi {
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.03);
  border-radius: 8px;
  padding: 9px 10px;
}
.cbm-kpi-label { color: #94a3b8; font-size: 11px; margin-bottom: 2px; }
.cbm-kpi-value { font-size: 18px; font-weight: 600; color: #f8fafc; font-variant-numeric: tabular-nums; }
.cbm-progress {
  width: 100%; height: 6px; border-radius: 999px; background: rgba(255, 255, 255, 0.08); overflow: hidden;
}
.cbm-progress > span { display: block; height: 100%; background: #22c55e; border-radius: 999px; }
.cbm-nav {
  display: flex; align-items: center; gap: 4px; flex-wrap: wrap;
  padding-bottom: 10px; margin-bottom: 10px; border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.cbm-nav-tab {
  background: transparent; border: 1px solid transparent; color: #94a3b8;
  border-radius: 6px; padding: 4px 9px; font-size: 12px; cursor: pointer;
}
.cbm-nav-tab:hover { color: #e2e8f0; background: rgba(255, 255, 255, 0.05); }
.cbm-nav-tab.active { color: #f8fafc; background: rgba(37, 99, 235, 0.22); border-color: rgba(59, 130, 246, 0.4); }
.cbm-badge {
  display: inline-flex; align-items: center; gap: 5px; padding: 2px 7px; border-radius: 999px;
  font-size: 11px; font-weight: 500; border: 1px solid rgba(255, 255, 255, 0.12);
}
.cbm-input, .cbm-select {
  background: #121419; color: #e2e8f0; border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 6px; padding: 5px 8px; font-size: 12px;
}
.cbm-table { width: 100%; border-collapse: collapse; font-size: 11px; }
.cbm-table th, .cbm-table td {
  text-align: left; padding: 6px 6px; border-bottom: 1px solid rgba(255, 255, 255, 0.06); vertical-align: top;
}
.cbm-table th { color: #94a3b8; font-weight: 500; }
.cbm-log-item {
  border-bottom: 1px solid rgba(255, 255, 255, 0.06); padding: 7px 6px; cursor: pointer;
}
.cbm-log-item:hover { background: rgba(255, 255, 255, 0.04); }
.cbm-switch {
  display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;
}
.cbm-banner-warn {
  border: 1px solid rgba(245, 158, 11, 0.4); background: rgba(245, 158, 11, 0.1);
  border-radius: 8px; padding: 8px 10px; color: #fde68a; margin-bottom: 10px;
}
.cbm-banner-err {
  border: 1px solid rgba(239, 68, 68, 0.45); background: rgba(239, 68, 68, 0.12);
  border-radius: 8px; padding: 8px 10px; color: #fecaca; margin-bottom: 10px;
}
.cbm-pre {
  background: #101216; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 6px;
  padding: 8px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; font-size: 11px;
}
`;
function ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS_TEXT;
  document.head.appendChild(style);
}

// dsh-code-cache/client/index.mjs
var name = "code-cache-ui";
var TAB_SPECS = [
  { id: "dsh-code-cache/overview", kind: "cbm-overview", title: "\u4EE3\u7801\u7F13\u5B58 \xB7 \u603B\u89C8", order: 40, Component: OverviewPage },
  { id: "dsh-code-cache/projects", kind: "cbm-projects", title: "\u4EE3\u7801\u7F13\u5B58 \xB7 \u7D22\u5F15\u7BA1\u7406", order: 41, Component: ProjectsPage },
  { id: "dsh-code-cache/metrics", kind: "cbm-metrics", title: "\u4EE3\u7801\u7F13\u5B58 \xB7 \u547D\u4E2D\u4E0E\u63D0\u901F", order: 42, Component: MetricsPage },
  { id: "dsh-code-cache/logs", kind: "cbm-logs", title: "\u4EE3\u7801\u7F13\u5B58 \xB7 \u65E5\u5FD7\u6392\u9519", order: 43, Component: LogsPage }
];
function apply(ctx) {
  ensureStyles();
  if (typeof ctx?.inject !== "function") return;
  ctx.inject(["connection"], (connScope) => {
    const api = createClientApi(connScope.connection);
    const navigate = (kind) => {
      try {
        ctx.sidebarRight?.openTab?.(kind);
      } catch {
      }
    };
    const openGraph = async () => {
      try {
        const daemon = await api.call("cbm:daemon.status", {});
        if (daemon?.uiUrl) {
          ctx.sidebarRight?.openTab?.("browser", { params: { url: daemon.uiUrl } });
        }
      } catch {
      }
    };
    const openSettings = () => {
      try {
        ctx.commands?.execute?.("settings", "code-cache");
      } catch {
      }
    };
    if (typeof connScope.inject === "function") {
      connScope.inject(["slots"], (slotScope) => {
        const registerButton = () => slotScope.slots.register({
          slot: "conversation.input.left",
          id: "dsh-code-cache/composer-button",
          order: 45,
          render: (slotProps = {}) => React15.createElement(ComposerCacheButton, {
            api,
            cwd: slotProps.cwd,
            sessionId: slotProps.sessionId,
            compact: Boolean(slotProps.compact),
            onNavigate: navigate,
            onOpenGraph: openGraph
          })
        });
        if (typeof slotScope.effect === "function") {
          slotScope.effect(registerButton, "code-cache-ui: composer button");
        } else {
          registerButton();
        }
      });
      connScope.inject(["sidebarRightTabs"], (tabScope) => {
        for (const spec of TAB_SPECS) {
          const registerTab = () => tabScope.sidebarRightTabs.register({
            id: spec.id,
            kind: spec.kind,
            priority: spec.order,
            title: spec.title,
            keepMounted: true,
            guide: { label: spec.title, order: spec.order },
            render: () => React15.createElement(spec.Component, {
              api,
              onNavigate: navigate,
              onOpenGraph: openGraph,
              onOpenSettings: openSettings
            })
          });
          if (typeof tabScope.effect === "function") {
            tabScope.effect(registerTab, `code-cache-ui: tab ${spec.kind}`);
          } else {
            registerTab();
          }
        }
      });
    }
  });
}
var index_default = { name, apply };
export {
  apply,
  index_default as default,
  name
};
