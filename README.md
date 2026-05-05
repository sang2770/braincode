# BrainCode CLI

Graph-powered code intelligence for **VS Code**. Index any codebase, query via MCP or CLI.

Forked from [GitNexus](https://github.com/abhigyanpatwari/GitNexus) — stripped to VS Code only (no Claude Code, no Cursor, no Codex, no OpenCode).

---

## Quick Start

```bash
# Install globally
npm install -g braincode-cli

# One-time VS Code MCP setup
braincode setup

# Index your repo (run from repo root)
braincode analyze
```

That's it. After `analyze`, VS Code GitHub Copilot gets full code intelligence via MCP.

---

## VS Code Integration

`braincode setup` writes the MCP config to VS Code's user settings:

| Platform | Config path |
|----------|-------------|
| macOS | `~/Library/Application Support/Code/User/mcp.json` |
| Linux | `~/.config/Code/User/mcp.json` |
| Windows | `%APPDATA%\Code\User\mcp.json` |

`braincode analyze` creates workspace-level files:

| File | Purpose |
|------|---------|
| `.github/copilot-instructions.md` | GitHub Copilot always-on instructions |
| `.github/agents/braincode.agent.md` | VS Code custom agent definition |
| `.vscode/mcp.json` | Workspace MCP config |
| `.github/skills/` | VS Code Copilot skill files |

---

## CLI Commands

```bash
braincode setup                   # Configure MCP for VS Code (one-time)
braincode analyze [path]          # Index a repository
braincode analyze --force         # Force full re-index
braincode analyze --embeddings    # Enable semantic search (slower)
braincode analyze --skills        # Generate repo-specific skill files
braincode mcp                     # Start MCP server (stdio)
braincode serve                   # Start local HTTP server (port 4747)
braincode list                    # List all indexed repositories
braincode status                  # Show index status for current repo
braincode clean                   # Delete index for current repo
braincode wiki [path]             # Generate repository wiki

# Direct tool commands (no MCP overhead)
braincode query <search_query>    # Search the knowledge graph
braincode context [name]          # 360-degree view of a symbol
braincode impact <target>         # Blast radius analysis
braincode cypher <query>          # Raw Cypher query
```

---

## MCP Tools

16 tools exposed via MCP:

| Tool | What It Does |
|------|-------------|
| `list_repos` | Discover all indexed repositories |
| `query` | Process-grouped hybrid search (BM25 + semantic + RRF) |
| `context` | 360-degree symbol view — callers, callees, processes |
| `impact` | Blast radius analysis with depth grouping |
| `detect_changes` | Git-diff impact — maps changed lines to affected processes |
| `rename` | Multi-file coordinated rename with graph + text search |
| `cypher` | Raw Cypher graph queries |
| `group_list` | List configured repository groups |
| `group_sync` | Extract contracts and match across repos |
| `group_contracts` | Inspect extracted contracts and cross-links |
| `group_query` | Search execution flows across all repos in a group |
| `group_status` | Check staleness of repos in a group |

---

## Storage

```
<repo>/.braincode/
  ├── lbug           # LadybugDB database
  ├── lbug.wal       # Write-ahead log
  ├── lbug.lock      # Single-writer lock
  └── meta.json      # lastCommit, indexedAt, stats

~/.braincode/
  └── registry.json  # Global repo registry (MCP discovery)
```

---

## Development

```bash
# Install dependencies
npm install

# Build
npm run build

# Run in dev mode (tsx watch)
npm run dev

# Typecheck
npm run typecheck

# Test
npm test
```

### Prerequisites

- Node.js >= 20
- `python3`, `make`, `g++` (for native tree-sitter bindings)

---

## Differences from GitNexus

| Feature | GitNexus | BrainCode CLI |
|---------|----------|---------------|
| VS Code MCP | ✓ | ✓ |
| Claude Code | ✓ | ✗ |
| Cursor | ✓ | ✗ |
| Codex | ✓ | ✗ |
| OpenCode | ✓ | ✗ |
| Storage dir | `.gitnexus/` | `.braincode/` |
| Global dir | `~/.gitnexus/` | `~/.braincode/` |
| Ignore file | `.gitnexusignore` | `.braincodeIgnore` |
| Env var | `GITNEXUS_HOME` | `BRAINCODE_HOME` |

---

## License

MIT
