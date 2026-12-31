/* dsh-code-cache client bundle — registered with the DSH browser module loader */
window.__ModuleLoader__.load({
  id: 'dsh-code-cache',
  factory(require) {
var __dshCodeCacheClient = (() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __export = (target, all) => {
    for (var name2 in all)
      __defProp(target, name2, { get: all[name2], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // client/index.mjs
  var index_exports = {};
  __export(index_exports, {
    apply: () => apply,
    default: () => index_default,
    name: () => name
  });
  var import_react15 = __toESM(__require("react"), 1);

  // client/api.mjs
  function createClientApi(connection) {
    async function call(channel, params = {}) {
      if (!connection?.rpc || typeof connection.rpc.call !== "function") {
        throw new Error("DSH connection RPC service unavailable");
      }
      const endpoint = channel.startsWith("cbm:") ? channel.slice("cbm:".length) : channel;
      const res = await connection.rpc.call("/cbm", endpoint, params);
      if (!res?.ok) throw new Error(res?.error?.message || `RPC error on ${channel}`);
      return res.value;
    }
    function subscribe(listener) {
      if (typeof listener !== "function") return () => {
      };
      const timer = setInterval(() => listener([]), 5e3);
      return () => clearInterval(timer);
    }
    return { call, subscribe };
  }

  // client/components/ComposerCacheButton.jsx
  var import_react5 = __toESM(__require("react"), 1);

  // client/components/CachePopover.jsx
  var import_react4 = __toESM(__require("react"), 1);
  var import_react_dom = __require("react-dom");

  // client/components/BinarySetupBar.jsx
  var import_react = __toESM(__require("react"), 1);
  function BinarySetupBar({ mode, binary = {}, api, onDone }) {
    const [busy, setBusy] = (0, import_react.useState)(false);
    const [promptText, setPromptText] = (0, import_react.useState)("");
    const [copied, setCopied] = (0, import_react.useState)(false);
    const [statusMsg, setStatusMsg] = (0, import_react.useState)("");
    const [logs, setLogs] = (0, import_react.useState)([]);
    const [confirmDirect, setConfirmDirect] = (0, import_react.useState)(false);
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
    return /* @__PURE__ */ import_react.default.createElement("div", { style: { marginTop: 8 } }, /* @__PURE__ */ import_react.default.createElement("div", { className: "cbm-row cbm-wrap" }, /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-primary cbm-btn-sm", disabled: busy, onClick: handleLoadPrompt }, mode === "install" ? "\u751F\u6210\u81EA\u52A8\u5B89\u88C5\u63D0\u793A\u8BCD" : "\u751F\u6210\u5B89\u5168\u66F4\u65B0\u63D0\u793A\u8BCD"), !confirmDirect ? /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", disabled: busy, onClick: () => setConfirmDirect(true) }, mode === "install" ? "\u76F4\u63A5\u4E0B\u8F7D\u5B89\u88C5" : "\u4E00\u952E\u5B89\u5168\u66F4\u65B0") : /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-danger cbm-btn-sm", disabled: busy, onClick: handleDirectRun }, "\u786E\u8BA4\u6267\u884C\uFF08--skip-config\uFF09"), mode === "update" && String(binary.releaseUrl || "").startsWith("https://github.com/") && /* @__PURE__ */ import_react.default.createElement("a", { href: binary.releaseUrl, target: "_blank", rel: "noreferrer", className: "cbm-muted", style: { fontSize: 11 } }, "\u67E5\u770B Release \u2197")), statusMsg && /* @__PURE__ */ import_react.default.createElement("div", { className: "cbm-muted", style: { marginTop: 6 } }, statusMsg), promptText && /* @__PURE__ */ import_react.default.createElement("div", { style: { marginTop: 8 } }, /* @__PURE__ */ import_react.default.createElement("div", { className: "cbm-between", style: { marginBottom: 4 } }, /* @__PURE__ */ import_react.default.createElement("span", { className: "cbm-muted" }, "\u53D1\u9001\u7ED9 DSH \u5BF9\u8BDD\u6846\u6267\u884C\uFF1A"), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: handleCopyPrompt }, copied ? "\u5DF2\u590D\u5236" : "\u590D\u5236\u63D0\u793A\u8BCD")), /* @__PURE__ */ import_react.default.createElement("pre", { className: "cbm-pre cbm-mono", style: { maxHeight: 150, overflowY: "auto" } }, promptText)), logs.length > 0 && /* @__PURE__ */ import_react.default.createElement("pre", { className: "cbm-pre cbm-mono", style: { marginTop: 6, maxHeight: 110, overflowY: "auto" } }, logs.join("\n")));
  }

  // client/components/ScopeTreeList.jsx
  var import_react3 = __toESM(__require("react"), 1);

  // client/components/StatusBadge.jsx
  var import_react2 = __toESM(__require("react"), 1);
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
    return /* @__PURE__ */ import_react2.default.createElement("span", { className: "cbm-badge", role: "status" }, /* @__PURE__ */ import_react2.default.createElement("span", { className: `cbm-dot ${dotClass}`, "aria-hidden": "true" }), /* @__PURE__ */ import_react2.default.createElement("span", null, label || defaultLabel));
  }

  // client/components/ScopeTreeList.jsx
  function ScopeTreeList({ scope, onIndexChild, onMakeFull }) {
    if (!scope) return null;
    const children = Array.isArray(scope.children) ? scope.children : [];
    const excluded = Array.isArray(scope.excludedDirs) ? scope.excludedDirs : [];
    const pct = Math.round((scope.coverageRatio || 0) * 100);
    return /* @__PURE__ */ import_react3.default.createElement("div", { style: { marginTop: 8 } }, /* @__PURE__ */ import_react3.default.createElement("div", { className: "cbm-between", style: { marginBottom: 4 } }, /* @__PURE__ */ import_react3.default.createElement("span", { style: { fontWeight: 500 } }, "\u7D22\u5F15\u8303\u56F4\uFF1A", scope.scopeMode === "full" ? "\u5168\u91CF" : `\u5C40\u90E8 (${scope.coveredCount}/${scope.totalChildren} \u76EE\u5F55\uFF0C\u7EA6 ${pct}%)`), scope.scopeMode !== "full" && onMakeFull && /* @__PURE__ */ import_react3.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => onMakeFull(scope.workspaceRoot) }, "\u6539\u4E3A\u5168\u91CF")), /* @__PURE__ */ import_react3.default.createElement("div", { className: "cbm-progress", "aria-label": `\u7D22\u5F15\u8986\u76D6\u7387 ${pct}%` }, /* @__PURE__ */ import_react3.default.createElement("span", { style: { width: `${Math.min(100, Math.max(0, pct))}%`, background: scope.scopeMode === "full" ? "#22c55e" : "#f59e0b" } })), excluded.length > 0 && /* @__PURE__ */ import_react3.default.createElement("div", { className: "cbm-muted", style: { marginTop: 6, fontSize: 11 } }, "\u5DF2\u6392\u9664\u76EE\u5F55\uFF1A", excluded.join(", ")), children.length > 0 && /* @__PURE__ */ import_react3.default.createElement("div", { style: { marginTop: 6, maxHeight: 150, overflowY: "auto" } }, children.map((child) => /* @__PURE__ */ import_react3.default.createElement("div", { key: child.relPath, className: "cbm-between", style: { padding: "4px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" } }, /* @__PURE__ */ import_react3.default.createElement("div", { className: "cbm-row", style: { minWidth: 0 } }, /* @__PURE__ */ import_react3.default.createElement(StatusBadge, { status: child.status, label: child.covered ? "\u5DF2\u8986\u76D6" : "\u672A\u7D22\u5F15" }), /* @__PURE__ */ import_react3.default.createElement("span", { className: "cbm-mono", style: { overflow: "hidden", textOverflow: "ellipsis" } }, child.relPath, child.isGitRepo ? " [git]" : "")), child.covered ? /* @__PURE__ */ import_react3.default.createElement("span", { className: "cbm-muted", style: { fontSize: 11 } }, child.nodes || 0, " \u8282\u70B9") : /* @__PURE__ */ import_react3.default.createElement(
      "button",
      {
        type: "button",
        className: "cbm-btn cbm-btn-sm",
        onClick: () => onIndexChild?.(child.absPath)
      },
      "\u5EFA\u7D22\u5F15"
    )))));
  }

  // client/job-state.mjs
  function jobStateOf(job = {}) {
    if (job.jobState) return job.jobState;
    if (job.status === "queued") return "queued";
    if (job.status === "indexing") return "running";
    if (job.status === "error") return "failed";
    return job.status || "queued";
  }
  function jobLabel(job = {}) {
    const state = jobStateOf(job);
    if (state === "queued") return "\u6392\u961F\u4E2D";
    if (state === "running") return job.phase === "deleting" ? "\u6B63\u5728\u6E05\u7406\u65E7\u7D22\u5F15" : "\u6B63\u5728\u5EFA\u7ACB\u7D22\u5F15";
    if (state === "cancelling") return "\u6B63\u5728\u53D6\u6D88";
    if (state === "succeeded") return "\u5DF2\u5B8C\u6210";
    if (state === "cancelled") return "\u5DF2\u53D6\u6D88";
    if (state === "failed") return "\u5931\u8D25";
    return state;
  }

  // client/components/CachePopover.jsx
  function CachePopover({ open, anchorRect, data, api, onClose, onRefresh, onNavigate, onOpenGraph }) {
    const [mode, setMode] = (0, import_react4.useState)("fast");
    const [busy, setBusy] = (0, import_react4.useState)(false);
    const [feedback, setFeedback] = (0, import_react4.useState)("");
    const [showUpdateBar, setShowUpdateBar] = (0, import_react4.useState)(false);
    const [jobs, setJobs] = (0, import_react4.useState)([]);
    (0, import_react4.useEffect)(() => {
      if (!open) return void 0;
      const onKeyDown = (event) => {
        if (event.key === "Escape") onClose?.();
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, [open, onClose]);
    const repoRoot = data?.repoRoot;
    (0, import_react4.useEffect)(() => {
      if (!open || !repoRoot || !api?.call) return void 0;
      let alive = true;
      const loadJobs = async () => {
        try {
          const res = await api.call("cbm:projects.list", { refresh: false });
          if (!alive) return;
          const mine = (res?.jobs || []).filter((j) => j.repoRoot === repoRoot);
          setJobs(mine);
        } catch {
        }
      };
      void loadJobs();
      const timer = setInterval(() => {
        void loadJobs();
      }, 1e3);
      return () => {
        alive = false;
        clearInterval(timer);
      };
    }, [open, repoRoot, api]);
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
    const node = /* @__PURE__ */ import_react4.default.createElement(
      "div",
      {
        className: "cbm-popover",
        role: "dialog",
        "aria-label": "\u4EE3\u7801\u7F13\u5B58\u72B6\u6001\u4E0E\u5FEB\u6377\u63A7\u5236",
        style: { left: leftPx, bottom: bottomPx }
      },
      /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-between", style: { marginBottom: 8 } }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-row" }, /* @__PURE__ */ import_react4.default.createElement("strong", { style: { fontSize: 13 } }, "\u4EE3\u7801\u7F13\u5B58"), /* @__PURE__ */ import_react4.default.createElement(StatusBadge, { status: data.status })), /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", "aria-label": "\u5173\u95ED\u5F39\u7A97", onClick: onClose }, "\u2715")),
      /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-muted cbm-mono", style: { marginBottom: 6, wordBreak: "break-all" } }, data.repoRoot, data.project ? ` \xB7 ${data.project}` : ""),
      binary.installed && /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-between", style: { marginBottom: 8, fontSize: 11 } }, /* @__PURE__ */ import_react4.default.createElement("span", { className: "cbm-muted" }, "\u5F15\u64CE v", binary.currentVersion || "unknown", " \xB7 \u7F13\u5B58\u5E93\uFF1A", data.cacheDir), binary.updateAvailable && /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => setShowUpdateBar((v) => !v) }, /* @__PURE__ */ import_react4.default.createElement("span", { className: "cbm-update-dot", "aria-hidden": "true" }), "\u53EF\u66F4\u65B0 v", binary.latestVersion)),
      showUpdateBar && binary.updateAvailable && /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-card", style: { padding: 8 } }, /* @__PURE__ */ import_react4.default.createElement(BinarySetupBar, { mode: "update", binary, api, onDone: () => onRefresh?.() })),
      jobs.length > 0 && /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-card", style: { padding: 8, marginBottom: 8 }, "aria-live": "polite" }, jobs.map((job) => /* @__PURE__ */ import_react4.default.createElement("div", { key: job.taskId, className: "cbm-job", "data-job-state": jobStateOf(job) }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-between" }, /* @__PURE__ */ import_react4.default.createElement("span", { className: "cbm-muted" }, "\u540E\u53F0\u4EFB\u52A1", job.rebuild ? "\uFF08\u91CD\u5EFA\uFF09" : ""), /* @__PURE__ */ import_react4.default.createElement("span", null, jobLabel(job))), /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-progress cbm-progress-indeterminate", role: "progressbar", "aria-label": `\u540E\u53F0\u4EFB\u52A1\uFF1A${jobLabel(job)}` }, /* @__PURE__ */ import_react4.default.createElement("span", null))))),
      data.status === "not_installed" && /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-banner-err" }, /* @__PURE__ */ import_react4.default.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "\u672A\u68C0\u6D4B\u5230 codebase-memory-mcp \u5F15\u64CE"), /* @__PURE__ */ import_react4.default.createElement("div", { style: { fontSize: 11 } }, "\u5B89\u88C5\u63D2\u4EF6\u4E0D\u4F1A\u81EA\u52A8\u9644\u5E26\u539F\u751F\u4E8C\u8FDB\u5236\u3002\u4F60\u53EF\u4EE5\u751F\u6210\u63D0\u793A\u8BCD\u8BA9 DSH \u81EA\u52A8\u5B89\u88C5\uFF08\u9ED8\u8BA4\u5E26 --skip-config\uFF09\uFF0C\u6216\u76F4\u63A5\u786E\u8BA4\u5B89\u88C5\u3002"), /* @__PURE__ */ import_react4.default.createElement(BinarySetupBar, { mode: "install", binary, api, onDone: () => onRefresh?.() })),
      (data.status === "daemon_conflict" || data.status === "error" || data.status === "circuit_open") && /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-banner-err" }, /* @__PURE__ */ import_react4.default.createElement("div", { style: { marginBottom: 6 } }, data.issue?.message || "\u5F15\u64CE\u5F53\u524D\u5F02\u5E38\u6216\u5904\u4E8E\u7194\u65AD\u4FDD\u62A4\u4E2D\u3002"), /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-primary cbm-btn-sm", disabled: busy, onClick: handleRepairDaemon }, "\u4E00\u952E\u6E05\u7406\u65E7 Daemon \u5E76\u4FEE\u590D")),
      data.status === "not_indexed" && /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-card" }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-between", style: { marginBottom: 8 } }, /* @__PURE__ */ import_react4.default.createElement("span", null, "\u5F53\u524D\u76EE\u5F55\u5C1A\u672A\u5EFA\u7ACB\u4EE3\u7801\u7F13\u5B58"), /* @__PURE__ */ import_react4.default.createElement("span", { className: "cbm-muted" }, data.estimatedFiles || 0, " \u6587\u4EF6")), /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-row" }, /* @__PURE__ */ import_react4.default.createElement("select", { className: "cbm-select", "aria-label": "\u7D22\u5F15\u6A21\u5F0F", value: mode, onChange: (e) => setMode(e.target.value) }, /* @__PURE__ */ import_react4.default.createElement("option", { value: "fast" }, "fast \u5FEB\u901F"), /* @__PURE__ */ import_react4.default.createElement("option", { value: "moderate" }, "moderate \u63A8\u8350"), /* @__PURE__ */ import_react4.default.createElement("option", { value: "full" }, "full \u5B8C\u6574")), /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-primary", disabled: busy, onClick: () => handleBuildIndex(data.repoRoot, false) }, "\u7ACB\u5373\u5EFA\u7ACB\u7F13\u5B58")), data.scope?.children?.length > 0 && /* @__PURE__ */ import_react4.default.createElement(ScopeTreeList, { scope: data.scope, onIndexChild: (sub) => handleBuildIndex(sub, false) })),
      isReadyOrPartial && /* @__PURE__ */ import_react4.default.createElement(import_react4.default.Fragment, null, /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-card" }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-between", style: { marginBottom: 6 } }, /* @__PURE__ */ import_react4.default.createElement("label", { className: "cbm-switch" }, /* @__PURE__ */ import_react4.default.createElement(
        "input",
        {
          type: "checkbox",
          checked: Boolean(data.autoInject),
          onChange: (e) => handleToggleInject(e.target.checked)
        }
      ), /* @__PURE__ */ import_react4.default.createElement("span", { style: { fontWeight: 600 } }, "\u81EA\u52A8\u5F15\u5BFC DSH \u4F7F\u7528\u7F13\u5B58")), /* @__PURE__ */ import_react4.default.createElement(
        "select",
        {
          className: "cbm-select",
          "aria-label": "\u5F15\u5BFC\u5F3A\u5EA6",
          value: data.routeMode === "soft_gate" ? "soft_gate" : "nudge",
          disabled: !data.autoInject,
          onChange: (e) => handleModeChange(e.target.value)
        },
        /* @__PURE__ */ import_react4.default.createElement("option", { value: "nudge" }, "\u6E29\u548C\u63D0\u9192"),
        /* @__PURE__ */ import_react4.default.createElement("option", { value: "soft_gate" }, "\u5F3A\u5F15\u5BFC")
      )), /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-muted", style: { fontSize: 11 } }, "\u5F00\u542F\u540E\u65E0\u9700\u624B\u52A8\u8F93\u5165\u659C\u6760\u547D\u4EE4\uFF0C\u4F1A\u5728\u957F\u4F1A\u8BDD\u68C0\u7D22\u51B3\u7B56\u70B9\u81EA\u52A8\u5F15\u5BFC DSH \u4F18\u5148\u8D70\u4EE3\u7801\u7F13\u5B58\uFF1B\u5C40\u90E8\u7D22\u5F15\u65F6\u4EC5\u5BF9\u5DF2\u8986\u76D6\u76EE\u5F55\u751F\u6548\u3002")), (data.status === "partial" || data.scope && data.scope.scopeMode !== "full") && /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-card" }, /* @__PURE__ */ import_react4.default.createElement(
        ScopeTreeList,
        {
          scope: data.scope,
          onIndexChild: (sub) => handleBuildIndex(sub, false),
          onMakeFull: handleMakeFull
        }
      )), /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-row cbm-wrap", style: { marginBottom: 10 } }, /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", disabled: busy, onClick: () => handleBuildIndex(data.repoRoot, false) }, "\u589E\u91CF\u66F4\u65B0"), /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", disabled: busy, onClick: () => handleBuildIndex(data.repoRoot, true) }, "\u91CD\u5EFA\u7F13\u5B58"), /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => {
        onOpenGraph?.();
        onClose?.();
      } }, "\u6253\u5F00\u56FE\u8C31 \u2197"))),
      /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-card", style: { marginBottom: 8 } }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-between", style: { marginBottom: 4 } }, /* @__PURE__ */ import_react4.default.createElement("span", { style: { fontWeight: 600 } }, "\u672C\u4F1A\u8BDD\u7F13\u5B58\u4F7F\u7528\u7387"), /* @__PURE__ */ import_react4.default.createElement("span", { className: "cbm-mono" }, kpis.adoptionRate || 0, "%")), /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-progress", style: { marginBottom: 8 } }, /* @__PURE__ */ import_react4.default.createElement("span", { style: { width: `${Math.min(100, kpis.adoptionRate || 0)}%` } })), /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-grid-2", style: { fontSize: 11 } }, /* @__PURE__ */ import_react4.default.createElement("div", null, "\u547D\u4E2D CBM\uFF1A", /* @__PURE__ */ import_react4.default.createElement("strong", null, kpis.cbmCalls || 0)), /* @__PURE__ */ import_react4.default.createElement("div", null, "\u56DE\u9000 grep/read\uFF1A", /* @__PURE__ */ import_react4.default.createElement("strong", null, kpis.fallbackCalls || 0)), /* @__PURE__ */ import_react4.default.createElement("div", null, "\u5F15\u5BFC\u8F6C\u5316\u7387\uFF1A", /* @__PURE__ */ import_react4.default.createElement("strong", null, kpis.conversionRate || 0, "%")), /* @__PURE__ */ import_react4.default.createElement("div", null, "\u4F30\u7B97\u8282\u7701\uFF1A", /* @__PURE__ */ import_react4.default.createElement("strong", null, "~", kpis.estimatedTokensSaved || 0), " tok"), /* @__PURE__ */ import_react4.default.createElement("div", null, "\u56FE\u8C31\u89C4\u6A21\uFF1A", /* @__PURE__ */ import_react4.default.createElement("strong", null, data.nodes || 0), " \u8282\u70B9"), /* @__PURE__ */ import_react4.default.createElement("div", null, "\u5173\u7CFB\u8FB9\uFF1A", /* @__PURE__ */ import_react4.default.createElement("strong", null, data.edges || 0), " \u8FB9")), /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-muted", style: { marginTop: 6, fontSize: 11 } }, "\u641C\u7D22 ", byTool.cbm_search || 0, " \xB7 \u5927\u7EB2 ", byTool.cbm_outline || 0, " \xB7 \u7247\u6BB5 ", byTool.cbm_snippet || 0, " \xB7 \u8C03\u7528\u94FE ", byTool.cbm_trace || 0)),
      feedback && /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-banner-warn", style: { marginBottom: 8, fontSize: 11 } }, feedback),
      /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-between" }, /* @__PURE__ */ import_react4.default.createElement("div", { className: "cbm-row" }, /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => {
        onNavigate?.("cbm-overview");
        onClose?.();
      } }, "\u603B\u89C8"), /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => {
        onNavigate?.("cbm-projects");
        onClose?.();
      } }, "\u7D22\u5F15\u7BA1\u7406"), /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => {
        onNavigate?.("cbm-metrics");
        onClose?.();
      } }, "\u7EDF\u8BA1"), /* @__PURE__ */ import_react4.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => {
        onNavigate?.("cbm-logs");
        onClose?.();
      } }, "\u65E5\u5FD7")))
    );
    return typeof document !== "undefined" && document.body ? (0, import_react_dom.createPortal)(node, document.body) : node;
  }

  // client/components/ComposerCacheButton.jsx
  var DOT_CLASS = {
    red: "cbm-dot-red",
    amber: "cbm-dot-amber",
    partial_green: "cbm-dot-partial",
    green: "cbm-dot-green",
    gray: "cbm-dot-gray"
  };
  function ComposerCacheButton({ api, cwd, sessionId, compact = false, onNavigate, onOpenGraph }) {
    const btnRef = (0, import_react5.useRef)(null);
    const [open, setOpen] = (0, import_react5.useState)(false);
    const [anchorRect, setAnchorRect] = (0, import_react5.useState)(null);
    const [data, setData] = (0, import_react5.useState)(null);
    const load = (0, import_react5.useCallback)(async () => {
      try {
        const res = await api.call("cbm:badge.status", { cwd, sessionId });
        setData(res);
      } catch {
      }
    }, [api, cwd, sessionId]);
    (0, import_react5.useEffect)(() => {
      void load();
      const timer = setInterval(() => {
        void load();
      }, 15e3);
      return () => {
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
    return /* @__PURE__ */ import_react5.default.createElement(import_react5.default.Fragment, null, /* @__PURE__ */ import_react5.default.createElement(
      "button",
      {
        ref: btnRef,
        type: "button",
        className: "cbm-btn",
        title: tooltip,
        "aria-expanded": open,
        "aria-haspopup": "dialog",
        onClick: handleToggle
      },
      /* @__PURE__ */ import_react5.default.createElement("span", { className: `cbm-dot ${DOT_CLASS[color] || "cbm-dot-gray"}`, "aria-hidden": "true" }),
      !compact && /* @__PURE__ */ import_react5.default.createElement("span", null, "\u4EE3\u7801\u7F13\u5B58", statusLabel ? `\uFF1A${statusLabel}` : ""),
      data?.binary?.updateAvailable && /* @__PURE__ */ import_react5.default.createElement("span", { className: "cbm-update-dot", title: `\u53EF\u66F4\u65B0\u81F3 v${data.binary.latestVersion}` })
    ), /* @__PURE__ */ import_react5.default.createElement(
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
    ));
  }

  // client/pages/LogsPage.jsx
  var import_react8 = __toESM(__require("react"), 1);

  // client/components/NavHeader.jsx
  var import_react6 = __toESM(__require("react"), 1);
  var TABS = [
    { kind: "cbm-overview", label: "\u603B\u89C8" },
    { kind: "cbm-projects", label: "\u7D22\u5F15\u7BA1\u7406" },
    { kind: "cbm-metrics", label: "\u547D\u4E2D\u4E0E\u63D0\u901F" },
    { kind: "cbm-logs", label: "\u65E5\u5FD7\u6392\u9519" }
  ];
  function NavHeader({ active, onNavigate, onOpenGraph, onOpenSettings }) {
    return /* @__PURE__ */ import_react6.default.createElement("nav", { className: "cbm-nav", "aria-label": "\u4EE3\u7801\u7F13\u5B58\u9875\u9762\u5BFC\u822A" }, TABS.map((tab) => /* @__PURE__ */ import_react6.default.createElement(
      "button",
      {
        key: tab.kind,
        type: "button",
        className: `cbm-nav-tab ${active === tab.kind ? "active" : ""}`,
        "aria-current": active === tab.kind ? "page" : void 0,
        onClick: () => onNavigate?.(tab.kind)
      },
      tab.label
    )), /* @__PURE__ */ import_react6.default.createElement("button", { type: "button", className: "cbm-nav-tab", onClick: () => onOpenGraph?.() }, "\u56FE\u8C31 \u2197"), /* @__PURE__ */ import_react6.default.createElement("button", { type: "button", className: "cbm-nav-tab", onClick: () => onOpenSettings?.() }, "\u8BBE\u7F6E \u2699"));
  }

  // client/components/RuleTester.jsx
  var import_react7 = __toESM(__require("react"), 1);
  function RuleTester({ api }) {
    const [tool, setTool] = (0, import_react7.useState)("grep");
    const [input, setInput] = (0, import_react7.useState)("D:\\2026_project\\00_scm\\scm_backend\\src\\AuthService.java");
    const [result, setResult] = (0, import_react7.useState)(null);
    const [error, setError] = (0, import_react7.useState)("");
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
    return /* @__PURE__ */ import_react7.default.createElement("form", { onSubmit: handleTest, className: "cbm-card" }, /* @__PURE__ */ import_react7.default.createElement("div", { style: { fontWeight: 600, marginBottom: 6 } }, "\u6E90\u7801\u5224\u5B9A\u4E0E\u8DEF\u7531\u9884\u6D4B\u6D4B\u8BD5\u5668"), /* @__PURE__ */ import_react7.default.createElement("div", { className: "cbm-row", style: { marginBottom: 6 } }, /* @__PURE__ */ import_react7.default.createElement("label", { htmlFor: "cbm-rule-tool", className: "cbm-muted" }, "\u5DE5\u5177"), /* @__PURE__ */ import_react7.default.createElement("select", { id: "cbm-rule-tool", className: "cbm-select", value: tool, onChange: (e) => setTool(e.target.value) }, /* @__PURE__ */ import_react7.default.createElement("option", { value: "grep" }, "grep"), /* @__PURE__ */ import_react7.default.createElement("option", { value: "read" }, "read"), /* @__PURE__ */ import_react7.default.createElement("option", { value: "bash" }, "bash")), /* @__PURE__ */ import_react7.default.createElement(
      "input",
      {
        type: "text",
        className: "cbm-input cbm-mono",
        style: { flex: 1 },
        value: input,
        "aria-label": "\u6D4B\u8BD5\u8DEF\u5F84\u6216\u547D\u4EE4",
        onChange: (e) => setInput(e.target.value)
      }
    ), /* @__PURE__ */ import_react7.default.createElement("button", { type: "submit", className: "cbm-btn cbm-btn-primary cbm-btn-sm" }, "\u6D4B\u8BD5")), error && /* @__PURE__ */ import_react7.default.createElement("div", { className: "cbm-banner-err" }, error), result && /* @__PURE__ */ import_react7.default.createElement("pre", { className: "cbm-pre cbm-mono" }, JSON.stringify(result, null, 2)));
  }

  // client/pages/LogsPage.jsx
  function LogsPage({ api, onNavigate, onOpenGraph, onOpenSettings }) {
    const [items, setItems] = (0, import_react8.useState)([]);
    const [errorSigs, setErrorSigs] = (0, import_react8.useState)([]);
    const [totalBytes, setTotalBytes] = (0, import_react8.useState)(0);
    const [level, setLevel] = (0, import_react8.useState)("");
    const [eventFilter, setEventFilter] = (0, import_react8.useState)("");
    const [query, setQuery] = (0, import_react8.useState)("");
    const [follow, setFollow] = (0, import_react8.useState)(true);
    const [selected, setSelected] = (0, import_react8.useState)(null);
    const [error, setError] = (0, import_react8.useState)("");
    const load = (0, import_react8.useCallback)(async () => {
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
    (0, import_react8.useEffect)(() => {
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
    return /* @__PURE__ */ import_react8.default.createElement("main", { className: "cbm-page" }, /* @__PURE__ */ import_react8.default.createElement(NavHeader, { active: "cbm-logs", onNavigate, onOpenGraph, onOpenSettings }), error && /* @__PURE__ */ import_react8.default.createElement("div", { className: "cbm-banner-err" }, error), /* @__PURE__ */ import_react8.default.createElement("section", { className: "cbm-card cbm-row cbm-wrap" }, /* @__PURE__ */ import_react8.default.createElement("select", { className: "cbm-select", "aria-label": "\u65E5\u5FD7\u7EA7\u522B", value: level, onChange: (e) => setLevel(e.target.value) }, /* @__PURE__ */ import_react8.default.createElement("option", { value: "" }, "\u5168\u90E8\u7EA7\u522B"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "error" }, "error"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "warn" }, "warn"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "info" }, "info"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "debug" }, "debug")), /* @__PURE__ */ import_react8.default.createElement("select", { className: "cbm-select", "aria-label": "\u4E8B\u4EF6\u524D\u7F00", value: eventFilter, onChange: (e) => setEventFilter(e.target.value) }, /* @__PURE__ */ import_react8.default.createElement("option", { value: "" }, "\u5168\u90E8\u4E8B\u4EF6"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "index." }, "index.*"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "watcher." }, "watcher.*"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "tool." }, "tool.*"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "nudge." }, "nudge.*"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "gate." }, "gate.*"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "correction." }, "correction.*"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "daemon." }, "daemon.*"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "binary." }, "binary.*"), /* @__PURE__ */ import_react8.default.createElement("option", { value: "scope." }, "scope.*")), /* @__PURE__ */ import_react8.default.createElement("input", { type: "text", className: "cbm-input", placeholder: "\u5173\u952E\u8BCD\u7B5B\u9009", value: query, onChange: (e) => setQuery(e.target.value), style: { flex: 1, minWidth: 110 } }), /* @__PURE__ */ import_react8.default.createElement("label", { className: "cbm-switch" }, /* @__PURE__ */ import_react8.default.createElement("input", { type: "checkbox", checked: follow, onChange: (e) => setFollow(e.target.checked) }), /* @__PURE__ */ import_react8.default.createElement("span", null, "\u5B9E\u65F6")), /* @__PURE__ */ import_react8.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleClear(true) }, "\u8F6E\u8F6C"), /* @__PURE__ */ import_react8.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-danger cbm-btn-sm", onClick: () => handleClear(false) }, "\u6E05\u7A7A")), /* @__PURE__ */ import_react8.default.createElement(RuleTester, { api }), errorSigs.length > 0 && /* @__PURE__ */ import_react8.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react8.default.createElement("div", { style: { fontWeight: 600, marginBottom: 6 } }, "\u9519\u8BEF\u7B7E\u540D\u805A\u5408"), errorSigs.slice(0, 8).map((s) => /* @__PURE__ */ import_react8.default.createElement("div", { key: s.sig, className: "cbm-between", style: { padding: "4px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" } }, /* @__PURE__ */ import_react8.default.createElement("span", { className: "cbm-mono" }, s.sig), /* @__PURE__ */ import_react8.default.createElement("span", { className: "cbm-muted" }, s.count, " \u6B21 \xB7 \u5DF2\u7EA0\u9519 ", s.correctionsSent)))), /* @__PURE__ */ import_react8.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "cbm-between", style: { marginBottom: 6 } }, /* @__PURE__ */ import_react8.default.createElement("strong", null, "\u7ED3\u6784\u5316\u4E8B\u4EF6\u6D41\uFF08", items.length, " \u6761\uFF09"), /* @__PURE__ */ import_react8.default.createElement("span", { className: "cbm-muted" }, "\u6587\u4EF6\u5927\u5C0F\uFF1A", Math.round(totalBytes / 1024), " KB")), items.length === 0 ? /* @__PURE__ */ import_react8.default.createElement("div", { className: "cbm-muted" }, "\u6682\u65E0\u5339\u914D\u65E5\u5FD7\u3002") : items.map((item) => /* @__PURE__ */ import_react8.default.createElement("div", { key: item.id, className: "cbm-log-item", onClick: () => setSelected(item) }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "cbm-between" }, /* @__PURE__ */ import_react8.default.createElement("span", { className: "cbm-mono" }, "[", item.level, "] ", item.event), /* @__PURE__ */ import_react8.default.createElement("span", { className: "cbm-muted", style: { fontSize: 10 } }, item.ts?.slice(11, 19))), /* @__PURE__ */ import_react8.default.createElement("div", { className: "cbm-muted" }, item.summary)))), selected && /* @__PURE__ */ import_react8.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "cbm-between", style: { marginBottom: 4 } }, /* @__PURE__ */ import_react8.default.createElement("strong", null, "\u4E8B\u4EF6\u8BE6\u60C5\uFF08\u5DF2\u8131\u654F\uFF09"), /* @__PURE__ */ import_react8.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => setSelected(null) }, "\u5173\u95ED")), /* @__PURE__ */ import_react8.default.createElement("pre", { className: "cbm-pre cbm-mono" }, JSON.stringify(selected, null, 2))));
  }

  // client/pages/MetricsPage.jsx
  var import_react12 = __toESM(__require("react"), 1);

  // client/components/FunnelChart.jsx
  var import_react9 = __toESM(__require("react"), 1);
  function FunnelChart({ funnel = {} }) {
    const total = Math.max(1, funnel.eligibleTotal || 0);
    const rows = [
      { label: "\u6E90\u7801\u63A2\u7D22\u603B\u6570", value: funnel.eligibleTotal || 0, color: "#64748b" },
      { label: "\u4E3B\u52A8\u547D\u4E2D CBM", value: funnel.cbmHits || 0, color: "#22c55e" },
      { label: "\u89E6\u53D1\u63D0\u9192/\u8F6F\u62E6\u622A", value: funnel.triggered || 0, color: "#f59e0b" },
      { label: "\u4E0B\u4E00\u6B65\u771F\u5B9E\u5207\u6362 CBM", value: funnel.followupSwitched || 0, color: "#38bdf8" }
    ];
    return /* @__PURE__ */ import_react9.default.createElement("div", { style: { display: "flex", flexDirection: "column", gap: 6 } }, rows.map((row) => {
      const pct = Math.min(100, Math.round(row.value / total * 100));
      return /* @__PURE__ */ import_react9.default.createElement("div", { key: row.label }, /* @__PURE__ */ import_react9.default.createElement("div", { className: "cbm-between", style: { fontSize: 11, marginBottom: 2 } }, /* @__PURE__ */ import_react9.default.createElement("span", null, row.label), /* @__PURE__ */ import_react9.default.createElement("span", { className: "cbm-mono" }, row.value, " (", pct, "%)")), /* @__PURE__ */ import_react9.default.createElement("div", { className: "cbm-progress" }, /* @__PURE__ */ import_react9.default.createElement("span", { style: { width: `${pct}%`, background: row.color } })));
    }), (funnel.unscopedFallbacks || 0) > 0 && /* @__PURE__ */ import_react9.default.createElement("div", { className: "cbm-muted", style: { fontSize: 11 } }, "\u672A\u8986\u76D6\u8303\u56F4\u5408\u7406\u56DE\u9000\uFF1A", funnel.unscopedFallbacks, " \u6B21\uFF08\u4E0D\u8BA1\u5165\u6F0F\u7528\u5206\u6BCD\uFF09"));
  }

  // client/components/LatencyChart.jsx
  var import_react10 = __toESM(__require("react"), 1);
  function LatencyChart({ items = [] }) {
    if (!items.length) return /* @__PURE__ */ import_react10.default.createElement("div", { className: "cbm-muted" }, "\u6682\u65E0\u8017\u65F6\u6570\u636E\u3002");
    const maxMs = Math.max(10, ...items.map((item) => item.p95Ms || item.avgMs || 0));
    return /* @__PURE__ */ import_react10.default.createElement("div", { style: { display: "flex", flexDirection: "column", gap: 7 } }, items.slice(0, 10).map((item) => {
      const p50Pct = Math.min(100, Math.round((item.p50Ms || 0) / maxMs * 100));
      const p95Pct = Math.min(100, Math.round((item.p95Ms || 0) / maxMs * 100));
      const isCbm = String(item.tool).startsWith("cbm_");
      return /* @__PURE__ */ import_react10.default.createElement("div", { key: item.tool }, /* @__PURE__ */ import_react10.default.createElement("div", { className: "cbm-between", style: { fontSize: 11, marginBottom: 2 } }, /* @__PURE__ */ import_react10.default.createElement("span", { className: "cbm-mono" }, item.tool), /* @__PURE__ */ import_react10.default.createElement("span", { className: "cbm-muted" }, "P50 ", item.p50Ms, "ms \xB7 P95 ", item.p95Ms, "ms")), /* @__PURE__ */ import_react10.default.createElement("div", { className: "cbm-progress", style: { position: "relative" } }, /* @__PURE__ */ import_react10.default.createElement("span", { style: { width: `${p95Pct}%`, background: isCbm ? "rgba(34,197,94,0.35)" : "rgba(245,158,11,0.35)" } }), /* @__PURE__ */ import_react10.default.createElement(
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
      )));
    }));
  }

  // client/components/TrendChart.jsx
  var import_react11 = __toESM(__require("react"), 1);
  function TrendChart({ series = [] }) {
    if (!series.length) return /* @__PURE__ */ import_react11.default.createElement("div", { className: "cbm-muted" }, "\u6682\u65E0\u8D8B\u52BF\u6570\u636E\u3002");
    const maxVal = Math.max(1, ...series.map((s) => (s.cbmCalls || 0) + (s.fallbackCalls || 0)));
    const width = 320;
    const height = 74;
    const barW = Math.max(3, Math.floor(width / series.length) - 2);
    return /* @__PURE__ */ import_react11.default.createElement("svg", { viewBox: `0 0 ${width} ${height}`, style: { width: "100%", height: 74 }, role: "img", "aria-label": "\u6BCF\u5C0F\u65F6 CBM \u4E0E\u56DE\u9000\u8C03\u7528\u8D8B\u52BF" }, series.map((point, idx) => {
      const x = idx * (barW + 2);
      const cbmH = Math.round((point.cbmCalls || 0) / maxVal * (height - 10));
      const fbH = Math.round((point.fallbackCalls || 0) / maxVal * (height - 10));
      return /* @__PURE__ */ import_react11.default.createElement("g", { key: point.hour }, /* @__PURE__ */ import_react11.default.createElement("rect", { x, y: height - fbH, width: barW, height: fbH, rx: 1, fill: "rgba(245,158,11,0.55)" }), /* @__PURE__ */ import_react11.default.createElement("rect", { x, y: height - fbH - cbmH, width: barW, height: cbmH, rx: 1, fill: "#22c55e" }));
    }));
  }

  // client/pages/MetricsPage.jsx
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
    const [data, setData] = (0, import_react12.useState)(null);
    const [range, setRange] = (0, import_react12.useState)("all");
    const [confirmReset, setConfirmReset] = (0, import_react12.useState)(false);
    const [error, setError] = (0, import_react12.useState)("");
    const load = (0, import_react12.useCallback)(async () => {
      try {
        setError("");
        const res = await api.call("cbm:metrics.query", { range });
        setData(res);
      } catch (err) {
        setError(err.message);
      }
    }, [api, range]);
    (0, import_react12.useEffect)(() => {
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
    return /* @__PURE__ */ import_react12.default.createElement("main", { className: "cbm-page" }, /* @__PURE__ */ import_react12.default.createElement(NavHeader, { active: "cbm-metrics", onNavigate, onOpenGraph, onOpenSettings }), error && /* @__PURE__ */ import_react12.default.createElement("div", { className: "cbm-banner-err" }, error), /* @__PURE__ */ import_react12.default.createElement("section", { className: "cbm-card cbm-between cbm-wrap" }, /* @__PURE__ */ import_react12.default.createElement("div", { className: "cbm-row" }, /* @__PURE__ */ import_react12.default.createElement("select", { className: "cbm-select", "aria-label": "\u7EDF\u8BA1\u8303\u56F4", value: range, onChange: (e) => setRange(e.target.value) }, /* @__PURE__ */ import_react12.default.createElement("option", { value: "session" }, "\u5F53\u524D\u4F1A\u8BDD"), /* @__PURE__ */ import_react12.default.createElement("option", { value: "24h" }, "24 \u5C0F\u65F6"), /* @__PURE__ */ import_react12.default.createElement("option", { value: "7d" }, "7 \u5929"), /* @__PURE__ */ import_react12.default.createElement("option", { value: "30d" }, "30 \u5929"), /* @__PURE__ */ import_react12.default.createElement("option", { value: "all" }, "\u5168\u90E8")), /* @__PURE__ */ import_react12.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: load }, "\u5237\u65B0")), /* @__PURE__ */ import_react12.default.createElement("div", { className: "cbm-row" }, /* @__PURE__ */ import_react12.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleExport("json") }, "\u5BFC\u51FA JSON"), /* @__PURE__ */ import_react12.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleExport("csv") }, "\u5BFC\u51FA CSV"), !confirmReset ? /* @__PURE__ */ import_react12.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-danger cbm-btn-sm", onClick: () => setConfirmReset(true) }, "\u91CD\u7F6E") : /* @__PURE__ */ import_react12.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-danger cbm-btn-sm", onClick: handleReset }, "\u786E\u8BA4\u6E05\u7A7A"))), /* @__PURE__ */ import_react12.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react12.default.createElement("div", { style: { fontWeight: 600, marginBottom: 8 } }, "\u91C7\u7EB3\u7387\u4E0E\u5F15\u5BFC\u8F6C\u5316\u6F0F\u6597"), /* @__PURE__ */ import_react12.default.createElement(FunnelChart, { funnel: data?.funnel })), /* @__PURE__ */ import_react12.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react12.default.createElement("div", { className: "cbm-between", style: { marginBottom: 6 } }, /* @__PURE__ */ import_react12.default.createElement("strong", null, "\u4E0A\u4E0B\u6587\u4E0E Token \u8282\u7701\u4F30\u7B97"), /* @__PURE__ */ import_react12.default.createElement("span", { className: "cbm-mono" }, "~", data?.savings?.estimatedTokensSaved || 0, " tokens")), /* @__PURE__ */ import_react12.default.createElement("div", { className: "cbm-muted" }, data?.savings?.note || "\u4F30\u7B97\u503C\u6309 chars/4 \u8BA1\u7B97")), /* @__PURE__ */ import_react12.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react12.default.createElement("div", { style: { fontWeight: 600, marginBottom: 8 } }, "\u5DE5\u5177\u8017\u65F6\u5BF9\u6BD4\uFF08P50 / P95\uFF09"), /* @__PURE__ */ import_react12.default.createElement(LatencyChart, { items: data?.latency || [] })), /* @__PURE__ */ import_react12.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react12.default.createElement("div", { style: { fontWeight: 600, marginBottom: 6 } }, "\u6BCF\u5C0F\u65F6\u8C03\u7528\u8D8B\u52BF\uFF08\u7EFF=CBM\uFF0C\u7425\u73C0=\u56DE\u9000\uFF09"), /* @__PURE__ */ import_react12.default.createElement(TrendChart, { series: data?.series || [] })), /* @__PURE__ */ import_react12.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react12.default.createElement("div", { style: { fontWeight: 600, marginBottom: 6 } }, "\u8DEF\u7531\u6A21\u5F0F\u5BF9\u6BD4"), /* @__PURE__ */ import_react12.default.createElement("table", { className: "cbm-table" }, /* @__PURE__ */ import_react12.default.createElement("thead", null, /* @__PURE__ */ import_react12.default.createElement("tr", null, /* @__PURE__ */ import_react12.default.createElement("th", null, "\u6A21\u5F0F"), /* @__PURE__ */ import_react12.default.createElement("th", null, "\u91C7\u7EB3\u7387"), /* @__PURE__ */ import_react12.default.createElement("th", null, "\u8F6C\u5316\u7387"), /* @__PURE__ */ import_react12.default.createElement("th", null, "\u62A5\u9519\u6570"))), /* @__PURE__ */ import_react12.default.createElement("tbody", null, Object.entries(data?.byMode || {}).map(([mode, b]) => /* @__PURE__ */ import_react12.default.createElement("tr", { key: mode }, /* @__PURE__ */ import_react12.default.createElement("td", { className: "cbm-mono" }, mode), /* @__PURE__ */ import_react12.default.createElement("td", null, b.adoptionRate, "%"), /* @__PURE__ */ import_react12.default.createElement("td", null, b.conversionRate, "%"), /* @__PURE__ */ import_react12.default.createElement("td", null, b.errors)))))), /* @__PURE__ */ import_react12.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react12.default.createElement("div", { style: { fontWeight: 600, marginBottom: 6 } }, "\u70ED\u70B9\u6CC4\u6F0F\u699C\uFF08\u5DF2\u8986\u76D6\u4F46\u4ECD\u7528 grep/read\uFF09"), (data?.hotspots || []).length === 0 ? /* @__PURE__ */ import_react12.default.createElement("div", { className: "cbm-muted" }, "\u6682\u65E0\u70ED\u70B9\u6CC4\u6F0F\u3002") : (data.hotspots || []).map((spot, idx) => /* @__PURE__ */ import_react12.default.createElement("div", { key: `${spot.target}-${idx}`, className: "cbm-between", style: { padding: "4px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" } }, /* @__PURE__ */ import_react12.default.createElement("span", { className: "cbm-mono" }, spot.tool, " \xB7 ", spot.target), /* @__PURE__ */ import_react12.default.createElement("span", { className: "cbm-muted" }, spot.count, " \u6B21", spot.lastNudged ? " \xB7 \u5DF2\u63D0\u9192" : "")))));
  }

  // client/pages/OverviewPage.jsx
  var import_react13 = __toESM(__require("react"), 1);
  function OverviewPage({ api, onNavigate, onOpenGraph, onOpenSettings }) {
    const [data, setData] = (0, import_react13.useState)(null);
    const [error, setError] = (0, import_react13.useState)("");
    const [showUpdate, setShowUpdate] = (0, import_react13.useState)(false);
    const load = (0, import_react13.useCallback)(async () => {
      try {
        setError("");
        const res = await api.call("cbm:overview", {});
        setData(res);
      } catch (err) {
        setError(err.message);
      }
    }, [api]);
    (0, import_react13.useEffect)(() => {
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
    return /* @__PURE__ */ import_react13.default.createElement("main", { className: "cbm-page" }, /* @__PURE__ */ import_react13.default.createElement(NavHeader, { active: "cbm-overview", onNavigate, onOpenGraph, onOpenSettings }), error && /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-banner-err" }, error), !daemon.available && /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-banner-err" }, /* @__PURE__ */ import_react13.default.createElement("strong", null, "\u672A\u5B89\u88C5 codebase-memory-mcp \u5F15\u64CE"), /* @__PURE__ */ import_react13.default.createElement(BinarySetupBar, { mode: "install", api, onDone: load })), daemon.circuit?.open && /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-banner-warn cbm-between" }, /* @__PURE__ */ import_react13.default.createElement("span", null, "\u7194\u65AD\u5668\u5DF2\u5F00\u542F\uFF08\u8FDE\u7EED\u5931\u8D25 ", daemon.circuit.consecutiveFailures, " \u6B21\uFF09\uFF0C\u5F53\u524D\u81EA\u52A8\u653E\u884C\u9ED8\u8BA4 grep/read\u3002"), /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: handleRepair }, "\u91CD\u7F6E\u5E76\u4FEE\u590D")), /* @__PURE__ */ import_react13.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-between", style: { marginBottom: 6 } }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-row" }, /* @__PURE__ */ import_react13.default.createElement(
      StatusBadge,
      {
        status: daemon.available ? daemon.running ? "ready" : "stale" : "not_installed",
        label: !daemon.available ? "\u5F15\u64CE\u672A\u5B89\u88C5" : daemon.running ? "Daemon \u8FD0\u884C\u4E2D" : "Daemon \u672A\u542F\u52A8"
      }
    ), /* @__PURE__ */ import_react13.default.createElement("span", { className: "cbm-muted" }, "\u63D2\u4EF6 v", data?.pluginVersion || "1.0.0", " \xB7 \u5F15\u64CE v", daemon.version || "\u2014")), daemon.updateAvailable && /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => setShowUpdate((v) => !v) }, /* @__PURE__ */ import_react13.default.createElement("span", { className: "cbm-update-dot", "aria-hidden": "true" }), " \u53EF\u66F4\u65B0 v", daemon.latestVersion)), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-muted cbm-mono", style: { wordBreak: "break-all" } }, daemon.exePath || "\u672A\u627E\u5230\u53EF\u6267\u884C\u6587\u4EF6"), showUpdate && daemon.updateAvailable && /* @__PURE__ */ import_react13.default.createElement(BinarySetupBar, { mode: "update", binary: daemon, api, onDone: load })), /* @__PURE__ */ import_react13.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-between", style: { marginBottom: 6 } }, /* @__PURE__ */ import_react13.default.createElement("strong", null, "\u5F53\u524D\u4ED3\u5E93"), /* @__PURE__ */ import_react13.default.createElement(StatusBadge, { status: repo.status || "not_indexed" })), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-mono cbm-muted", style: { marginBottom: 6, wordBreak: "break-all" } }, repo.repoRoot || "\u2014", " ", repo.project ? `(${repo.project})` : ""), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-muted", style: { marginBottom: 8 } }, "\u6A21\u5F0F\uFF1A", repo.mode || "\u2014", " \xB7 \u8282\u70B9\uFF1A", repo.nodes || 0, " \xB7 \u8FB9\uFF1A", repo.edges || 0, " \xB7 Watcher\uFF1A", repo.watcherActive ? "\u6D3B\u8DC3" : "\u672A\u6FC0\u6D3B"), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-row cbm-wrap" }, /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-primary cbm-btn-sm", onClick: () => handleIndex("fast", false) }, "\u7ACB\u5373\u7D22\u5F15 (fast)"), /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleIndex("moderate", true) }, "\u91CD\u5EFA (moderate)"), /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => onOpenGraph?.() }, "\u6253\u5F00\u56FE\u8C31"), /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: handleRepair }, "\u4FEE\u590D Daemon"))), /* @__PURE__ */ import_react13.default.createElement("section", { className: "cbm-grid-4", style: { marginBottom: 10 } }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-kpi" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-kpi-label" }, "CBM \u91C7\u7EB3\u7387"), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-kpi-value" }, kpis.adoptionRate || 0, "%")), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-kpi" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-kpi-label" }, "\u5F15\u5BFC\u8F6C\u5316\u7387"), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-kpi-value" }, kpis.conversionRate || 0, "%")), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-kpi" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-kpi-label" }, "\u4F30\u7B97\u8282\u7701 Token"), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-kpi-value" }, "~", kpis.estimatedTokensSaved || 0)), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-kpi" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-kpi-label" }, "CBM \u547D\u4E2D / \u56DE\u9000"), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-kpi-value" }, kpis.cbmCalls || 0, " / ", kpis.fallbackCalls || 0))), /* @__PURE__ */ import_react13.default.createElement("section", { className: "cbm-card cbm-between cbm-wrap" }, /* @__PURE__ */ import_react13.default.createElement("label", { className: "cbm-switch" }, /* @__PURE__ */ import_react13.default.createElement("input", { type: "checkbox", checked: Boolean(cfg.autoInject), onChange: (e) => handleInject(e.target.checked) }), /* @__PURE__ */ import_react13.default.createElement("span", null, "\u81EA\u52A8\u5F15\u5BFC DSH \u4F7F\u7528\u7F13\u5B58")), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-row" }, ["observe", "nudge", "soft_gate"].map((mode) => /* @__PURE__ */ import_react13.default.createElement(
      "button",
      {
        key: mode,
        type: "button",
        className: `cbm-btn cbm-btn-sm ${cfg.routeMode === mode ? "cbm-btn-primary" : ""}`,
        onClick: () => handleMode(mode)
      },
      mode === "observe" ? "\u4EC5\u8BB0\u5F55" : mode === "nudge" ? "\u6E29\u548C\u63D0\u9192" : "\u5F3A\u5F15\u5BFC"
    )))), /* @__PURE__ */ import_react13.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-between", style: { marginBottom: 6 } }, /* @__PURE__ */ import_react13.default.createElement("strong", null, "\u6700\u8FD1\u51B3\u7B56\u4E8B\u4EF6\uFF08\u6700\u65B0 15 \u6761\uFF09"), /* @__PURE__ */ import_react13.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => onNavigate("cbm-logs") }, "\u5168\u90E8\u65E5\u5FD7")), (data?.recentEvents || []).length === 0 ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-muted" }, "\u6682\u65E0\u4E8B\u4EF6\u8BB0\u5F55\u3002") : (data.recentEvents || []).map((ev) => /* @__PURE__ */ import_react13.default.createElement("div", { key: ev.id, className: "cbm-log-item", onClick: () => onNavigate("cbm-logs") }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-between" }, /* @__PURE__ */ import_react13.default.createElement("span", { className: "cbm-mono" }, ev.event), /* @__PURE__ */ import_react13.default.createElement("span", { className: "cbm-muted", style: { fontSize: 10 } }, ev.durationMs != null ? `${ev.durationMs}ms` : "")), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cbm-muted", style: { fontSize: 11 } }, ev.summary)))));
  }

  // client/pages/ProjectsPage.jsx
  var import_react14 = __toESM(__require("react"), 1);
  function formatBytes(bytes = 0) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  function ProjectsPage({ api, onNavigate, onOpenGraph, onOpenSettings }) {
    const [data, setData] = (0, import_react14.useState)(null);
    const [filter, setFilter] = (0, import_react14.useState)("");
    const [statusFilter, setStatusFilter] = (0, import_react14.useState)("");
    const [newPath, setNewPath] = (0, import_react14.useState)("");
    const [newMode, setNewMode] = (0, import_react14.useState)("fast");
    const [persistence, setPersistence] = (0, import_react14.useState)(false);
    const [excludeInput, setExcludeInput] = (0, import_react14.useState)("");
    const [detailText, setDetailText] = (0, import_react14.useState)("");
    const [error, setError] = (0, import_react14.useState)("");
    const load = (0, import_react14.useCallback)(async (refresh = false) => {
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
    (0, import_react14.useEffect)(() => {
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
          await api.call("cbm:projects.index", { repoRoot, mode: "moderate", force: true, rebuild: true });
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
    return /* @__PURE__ */ import_react14.default.createElement("main", { className: "cbm-page" }, /* @__PURE__ */ import_react14.default.createElement(NavHeader, { active: "cbm-projects", onNavigate, onOpenGraph, onOpenSettings }), error && /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-banner-err" }, error), /* @__PURE__ */ import_react14.default.createElement("section", { className: "cbm-card cbm-between cbm-wrap" }, /* @__PURE__ */ import_react14.default.createElement("div", null, "\u603B\u8BA1 ", /* @__PURE__ */ import_react14.default.createElement("strong", null, summary.total || 0), " \xB7 \u5C31\u7EEA ", /* @__PURE__ */ import_react14.default.createElement("strong", null, summary.ready || 0), " \xB7 \u5C40\u90E8 ", /* @__PURE__ */ import_react14.default.createElement("strong", null, summary.partial || 0), " \xB7 \u5F85\u5237\u65B0 ", /* @__PURE__ */ import_react14.default.createElement("strong", null, summary.stale || 0), " \xB7 \u5F02\u5E38/\u8DF3\u8FC7 ", /* @__PURE__ */ import_react14.default.createElement("strong", null, summary.errorOrSkipped || 0)), /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-muted" }, "\u7F13\u5B58\u5360\u7528\uFF1A", formatBytes(usage.bytes), " (", usage.files || 0, " \u6587\u4EF6)")), /* @__PURE__ */ import_react14.default.createElement("form", { onSubmit: handleAddIndex, className: "cbm-card" }, /* @__PURE__ */ import_react14.default.createElement("div", { style: { fontWeight: 600, marginBottom: 6 } }, "\u624B\u52A8\u6DFB\u52A0\u5E76\u5EFA\u7ACB\u7D22\u5F15"), /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-row cbm-wrap" }, /* @__PURE__ */ import_react14.default.createElement(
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
    ), /* @__PURE__ */ import_react14.default.createElement("select", { className: "cbm-select", "aria-label": "\u7D22\u5F15\u6A21\u5F0F", value: newMode, onChange: (e) => setNewMode(e.target.value) }, /* @__PURE__ */ import_react14.default.createElement("option", { value: "fast" }, "fast"), /* @__PURE__ */ import_react14.default.createElement("option", { value: "moderate" }, "moderate"), /* @__PURE__ */ import_react14.default.createElement("option", { value: "full" }, "full")), /* @__PURE__ */ import_react14.default.createElement("label", { className: "cbm-switch" }, /* @__PURE__ */ import_react14.default.createElement("input", { type: "checkbox", checked: persistence, onChange: (e) => setPersistence(e.target.checked) }), /* @__PURE__ */ import_react14.default.createElement("span", null, "persistence")), /* @__PURE__ */ import_react14.default.createElement("button", { type: "submit", className: "cbm-btn cbm-btn-primary cbm-btn-sm" }, "\u5EFA\u7ACB\u7D22\u5F15"))), /* @__PURE__ */ import_react14.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-between cbm-wrap", style: { marginBottom: 8 } }, /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-row" }, /* @__PURE__ */ import_react14.default.createElement("input", { type: "text", className: "cbm-input", placeholder: "\u641C\u7D22\u8DEF\u5F84\u6216 project", value: filter, onChange: (e) => setFilter(e.target.value) }), /* @__PURE__ */ import_react14.default.createElement("select", { className: "cbm-select", "aria-label": "\u6309\u72B6\u6001\u7B5B\u9009", value: statusFilter, onChange: (e) => setStatusFilter(e.target.value) }, /* @__PURE__ */ import_react14.default.createElement("option", { value: "" }, "\u5168\u90E8\u72B6\u6001"), /* @__PURE__ */ import_react14.default.createElement("option", { value: "ready" }, "\u5DF2\u5C31\u7EEA"), /* @__PURE__ */ import_react14.default.createElement("option", { value: "partial" }, "\u5C40\u90E8\u7F13\u5B58"), /* @__PURE__ */ import_react14.default.createElement("option", { value: "stale" }, "\u5F85\u5237\u65B0"), /* @__PURE__ */ import_react14.default.createElement("option", { value: "skipped" }, "\u5DF2\u8DF3\u8FC7"), /* @__PURE__ */ import_react14.default.createElement("option", { value: "error" }, "\u5F02\u5E38"))), /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-row" }, /* @__PURE__ */ import_react14.default.createElement(
      "input",
      {
        type: "text",
        className: "cbm-input",
        placeholder: "\u6392\u9664\u76EE\u5F55\uFF08\u9017\u53F7\u5206\u9694\uFF09",
        value: excludeInput,
        onChange: (e) => setExcludeInput(e.target.value),
        style: { width: 150 }
      }
    ), /* @__PURE__ */ import_react14.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => load(true) }, "\u5237\u65B0\u5168\u90E8"))), /* @__PURE__ */ import_react14.default.createElement("div", { style: { overflowX: "auto" } }, /* @__PURE__ */ import_react14.default.createElement("table", { className: "cbm-table" }, /* @__PURE__ */ import_react14.default.createElement("thead", null, /* @__PURE__ */ import_react14.default.createElement("tr", null, /* @__PURE__ */ import_react14.default.createElement("th", null, "\u4ED3\u5E93 / Project"), /* @__PURE__ */ import_react14.default.createElement("th", null, "\u72B6\u6001 / \u8303\u56F4"), /* @__PURE__ */ import_react14.default.createElement("th", null, "\u89C4\u6A21"), /* @__PURE__ */ import_react14.default.createElement("th", null, "\u64CD\u4F5C"))), /* @__PURE__ */ import_react14.default.createElement("tbody", null, (data?.projects || []).map((p) => /* @__PURE__ */ import_react14.default.createElement("tr", { key: p.repoRoot }, /* @__PURE__ */ import_react14.default.createElement("td", null, /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-mono", style: { wordBreak: "break-all" } }, p.repoRoot), /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-muted" }, p.project, p.isWorktree ? " \xB7 worktree" : ""), (p.lastError || p.skipReason) && /* @__PURE__ */ import_react14.default.createElement("div", { style: { color: "#fca5a5" } }, p.lastError || p.skipReason)), /* @__PURE__ */ import_react14.default.createElement("td", null, /* @__PURE__ */ import_react14.default.createElement(StatusBadge, { status: p.status }), /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-muted" }, p.scopeMode || "full")), /* @__PURE__ */ import_react14.default.createElement("td", { className: "cbm-mono" }, p.nodes || 0, " \u8282\u70B9", /* @__PURE__ */ import_react14.default.createElement("br", null), p.edges || 0, " \u8FB9"), /* @__PURE__ */ import_react14.default.createElement("td", null, /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-row cbm-wrap" }, /* @__PURE__ */ import_react14.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "update") }, "\u66F4\u65B0"), /* @__PURE__ */ import_react14.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "rebuild") }, "\u91CD\u5EFA"), /* @__PURE__ */ import_react14.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "changes") }, "\u53D8\u66F4"), /* @__PURE__ */ import_react14.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "coverage") }, "\u8986\u76D6\u7387"), excludeInput.trim() && /* @__PURE__ */ import_react14.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "exclude") }, "\u6392\u9664"), p.status === "skipped" && /* @__PURE__ */ import_react14.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "allow") }, "\u5F3A\u5236\u653E\u884C"), /* @__PURE__ */ import_react14.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-danger cbm-btn-sm", onClick: () => handleProjectAction(p.repoRoot, "remove") }, "\u79FB\u9664"))))))))), detailText && /* @__PURE__ */ import_react14.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-between", style: { marginBottom: 4 } }, /* @__PURE__ */ import_react14.default.createElement("strong", null, "\u68C0\u67E5\u7ED3\u679C"), /* @__PURE__ */ import_react14.default.createElement("button", { type: "button", className: "cbm-btn cbm-btn-sm", onClick: () => setDetailText("") }, "\u5173\u95ED")), /* @__PURE__ */ import_react14.default.createElement("pre", { className: "cbm-pre cbm-mono" }, detailText)), /* @__PURE__ */ import_react14.default.createElement("section", { className: "cbm-card" }, /* @__PURE__ */ import_react14.default.createElement("strong", null, "\u540E\u53F0\u4EFB\u52A1\uFF08", (data?.jobs || []).filter((j) => jobStateOf(j) !== "succeeded").length || 0, " \u6392\u961F\u6216\u8FDB\u884C\u4E2D\uFF09\xB7 \u6700\u8FD1\u4EFB\u52A1"), (data?.jobs || []).map((j) => /* @__PURE__ */ import_react14.default.createElement("div", { key: j.taskId, className: "cbm-job", "data-job-state": jobStateOf(j) }, /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-between" }, /* @__PURE__ */ import_react14.default.createElement("span", { className: "cbm-mono" }, j.repoRoot, " (", j.mode, "/", j.source, j.rebuild ? "/\u91CD\u5EFA" : "", ")"), /* @__PURE__ */ import_react14.default.createElement("span", { className: "cbm-muted" }, jobLabel(j))), jobStateOf(j) !== "succeeded" && /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-progress cbm-progress-indeterminate", role: "progressbar", "aria-label": `${j.repoRoot}\uFF1A${jobLabel(j)}` }, /* @__PURE__ */ import_react14.default.createElement("span", null)))), (data?.history || []).length === 0 ? /* @__PURE__ */ import_react14.default.createElement("div", { className: "cbm-muted", style: { marginTop: 4 } }, "\u6682\u65E0\u5DF2\u5B8C\u6210\u4EFB\u52A1\u3002") : (data.history || []).slice(0, 10).map((t) => /* @__PURE__ */ import_react14.default.createElement("div", { key: t.taskId, className: "cbm-between", style: { padding: "4px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" } }, /* @__PURE__ */ import_react14.default.createElement("span", { className: "cbm-mono" }, t.repoRoot, " (", t.mode, "/", t.source, t.rebuild ? "/\u91CD\u5EFA" : "", ")"), /* @__PURE__ */ import_react14.default.createElement("span", { className: "cbm-muted" }, jobLabel(t), " \xB7 ", t.status, " \xB7 ", t.durationMs || 0, "ms")))));
  }

  // client/navigation.mjs
  function createNavigation(scope, api) {
    const navigate = (kind) => {
      try {
        scope.get("sidebarRight")?.openTab?.(kind);
      } catch {
      }
    };
    const openGraph = async () => {
      try {
        const daemon = await api.call("cbm:daemon.status", {});
        if (daemon?.uiUrl) {
          scope.get("sidebarRight")?.openTab?.("browser", { params: { url: daemon.uiUrl } });
        }
      } catch {
      }
    };
    const openSettings = () => {
      try {
        const settings = scope.get("settingsNavigation");
        if (typeof settings?.open === "function") {
          settings.open({ section: "code-cache" });
          return;
        }
        scope.get("commands")?.execute?.("settings", "code-cache");
      } catch {
      }
    };
    return { navigate, openGraph, openSettings };
  }

  // client/styles.mjs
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
.cbm-progress-indeterminate > span {
  width: 35%; animation: cbm-indeterminate 1.4s ease-in-out infinite;
}
@keyframes cbm-indeterminate {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(300%); }
}
.cbm-job { padding: 4px 0; display: flex; flex-direction: column; gap: 4px; }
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

  // client/index.mjs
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
      const { navigate, openGraph, openSettings } = createNavigation(connScope, api);
      function ComposerButtonSeat(props = {}) {
        const useSession = typeof props.useSession === "function" ? props.useSession : null;
        const cwd = useSession ? useSession((session) => session?.cwd) : props.cwd;
        return import_react15.default.createElement(ComposerCacheButton, {
          api,
          cwd,
          sessionId: props.sessionId,
          compact: Boolean(props.compact),
          onNavigate: navigate,
          onOpenGraph: openGraph
        });
      }
      const mountUi = (uiScope) => {
        uiScope.effect(() => uiScope.slots.inject(
          "conversation.input.left",
          () => uiScope.slots.register({
            name: "conversation.input.left",
            id: "dsh-code-cache/composer-button",
            order: 45
          }, ComposerButtonSeat)
        ), "code-cache-ui: composer button");
        for (const spec of TAB_SPECS) {
          const TabSeat = () => import_react15.default.createElement(spec.Component, {
            api,
            onNavigate: navigate,
            onOpenGraph: openGraph,
            onOpenSettings: openSettings
          });
          uiScope.effect(() => uiScope.slots.inject(
            "sidebar.right.pane.tab",
            () => uiScope.slots.register({
              name: "sidebar.right.pane.tab",
              key: spec.id
            }, TabSeat)
          ), `code-cache-ui: tab body ${spec.kind}`);
          uiScope.effect(() => uiScope.sidebarRightTabs.register({
            id: spec.id,
            kind: spec.kind,
            priority: "extension",
            title: () => spec.title,
            keepMounted: true,
            guide: [{ id: spec.kind, order: spec.order, title: () => spec.title }]
          }), `code-cache-ui: tab type ${spec.kind}`);
        }
      };
      if (typeof connScope.inject === "function") {
        connScope.inject(["slots", "sidebarRightTabs"], mountUi);
      }
    });
  }
  var index_default = { name, apply };
  return __toCommonJS(index_exports);
})();

    return __dshCodeCacheClient;
  },
});
