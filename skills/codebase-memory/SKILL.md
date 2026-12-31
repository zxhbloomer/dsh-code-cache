---
name: codebase-memory
description: >
  Use Code Cache (cbm_* tools) for structural code intelligence, symbol search,
  file outlines, minimal code snippets, call-graph tracing, architecture
  summaries, change impact analysis, and index status inspection.
whenToUse: >
  Locating functions, classes, interfaces, or files; inspecting file outlines
  before full reads; tracing inbound or outbound call paths; understanding
  module dependencies; checking git change impact; or verifying index coverage.
---

# Code Cache (`dsh-code-cache`)

Prefer the native typed `cbm_*` tools over broad `grep` or full-file `read` when
the target repository is indexed (and falls within covered scope for `partial`
indexes).

## Available Tools

1. `cbm_projects({ reason })` — List indexed repositories and root paths.
2. `cbm_search({ name_pattern?, label?, file_path_pattern?, project?, repo?, limit? })` — Search AST symbols.
3. `cbm_outline({ file_path, project?, repo? })` — Read a file's symbol outline before opening the whole file.
4. `cbm_snippet({ qualified_name, file_path?, start_line?, max_lines?, end_line?, project?, repo? })` — Fetch one symbol definition with minimal context.
5. `cbm_trace({ symbol, direction?, max_depth?, project?, repo? })` — Trace inbound, outbound, or bidirectional call hierarchies.
6. `cbm_arch({ directory?, depth?, project?, repo? })` — Get component and dependency architecture summaries.
7. `cbm_search_code({ query, file_pattern?, limit?, project?, repo? })` — Fast regex text search over indexed source files.
8. `cbm_index({ repo?, mode?, persistence?, force? })` — Build or rebuild an index through the plugin queue (`fast`, `moderate`, `full`).
9. `cbm_status({ repo?, project? })` — Inspect index status, scope coverage, watcher state, and node/edge counts.
10. `cbm_changes({ repo?, project?, base_branch? })` — Detect affected symbols for current git changes.

## Rules

- Always pass `reason` when calling `cbm_projects`.
- If a repository is in `partial` scope mode, do NOT assume unlisted or excluded directories have no matches. Use `grep` or `read` directly for paths outside `coveredPaths`.
- If a `cbm_*` call reports `degraded` or returns no matches, fall back to `grep` or `read` immediately.
- Never pass `semantic_query` alongside `name_pattern` or `query` (the native wrapper omits empty `semantic_query` keys automatically).
