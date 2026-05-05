/**
 * BrainCode AI Context Generator — VS Code only
 *
 * Creates VS Code-specific context files:
 *   - .github/copilot-instructions.md  (GitHub Copilot always-on instructions)
 *   - .github/agents/braincode.agent.md (VS Code custom agent)
 *   - .vscode/mcp.json                 (workspace MCP config)
 *   - .github/skills/                  (VS Code Copilot skills)
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { type GeneratedSkillInfo } from './skill-gen.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RepoStats {
  files?: number;
  nodes?: number;
  edges?: number;
  communities?: number;
  clusters?: number;
  processes?: number;
}

export interface AIContextOptions {
  skipAgentsMd?: boolean;
  noStats?: boolean;
  ide?: string; // kept for API compatibility — always treated as 'vscode'
}

const BRAINCODE_START_MARKER = '<!-- braincode:start -->';
const BRAINCODE_END_MARKER = '<!-- braincode:end -->';

// ─── Content generators ────────────────────────────────────────────

async function findGroupsContainingRegistryName(registryName: string): Promise<string[]> {
  const { listGroups, getDefaultGitnexusDir, getGroupDir } =
    await import('../core/group/storage.js');
  const { loadGroupConfig } = await import('../core/group/config-parser.js');
  const names = await listGroups();
  const hits: string[] = [];
  for (const g of names) {
    try {
      const config = await loadGroupConfig(getGroupDir(getDefaultGitnexusDir(), g));
      if (Object.values(config.repos).some((r) => r === registryName)) hits.push(config.name);
    } catch {
      // skip invalid or unreadable groups
    }
  }
  return hits;
}

function generateBrainCodeContent(
  projectName: string,
  stats: RepoStats,
  generatedSkills?: GeneratedSkillInfo[],
  groupNames?: string[],
  noStats?: boolean,
): string {
  const generatedRows =
    generatedSkills && generatedSkills.length > 0
      ? generatedSkills
        .map(
          (s) =>
            `| Work in the ${s.label} area (${s.symbolCount} symbols) | \`.github/skills/generated/${s.name}/SKILL.md\` |`,
        )
        .join('\n')
      : '';

  const skillsTable = `| Task | Read this skill file |
|------|---------------------|
| Understand architecture / "How does X work?" | \`.github/skills/braincode-exploring/SKILL.md\` |
| Blast radius / "What breaks if I change X?" | \`.github/skills/braincode-impact-analysis/SKILL.md\` |
| Trace bugs / "Why is X failing?" | \`.github/skills/braincode-debugging/SKILL.md\` |
| Rename / extract / split / refactor | \`.github/skills/braincode-refactoring/SKILL.md\` |
| Tools, resources, schema reference | \`.github/skills/braincode-guide/SKILL.md\` |
| Index, status, clean, wiki CLI commands | \`.github/skills/braincode-cli/SKILL.md\` |${generatedRows ? '\n' + generatedRows : ''}`;

  return `${BRAINCODE_START_MARKER}
# BrainCode — Code Intelligence

This project is indexed by BrainCode as **${projectName}**${noStats ? '' : ` (${stats.nodes || 0} symbols, ${stats.edges || 0} relationships, ${stats.processes || 0} execution flows)`}. Use the BrainCode MCP tools to understand code, assess impact, and navigate safely.

> If any BrainCode tool warns the index is stale, run \`npx braincode-cli analyze\` in terminal first.

## Always Do

- **MUST run impact analysis before editing any symbol.** Before modifying a function, class, or method, run \`braincode_impact({target: "symbolName", direction: "upstream"})\` and report the blast radius to the user.
- **MUST run \`braincode_detect_changes()\` before committing** to verify your changes only affect expected symbols and execution flows.
- **MUST warn the user** if impact analysis returns HIGH or CRITICAL risk before proceeding with edits.
- When exploring unfamiliar code, use \`braincode_query({query: "concept"})\` to find execution flows instead of grepping.
- When you need full context on a specific symbol, use \`braincode_context({name: "symbolName"})\`.

## Never Do

- NEVER edit a function, class, or method without first running \`braincode_impact\` on it.
- NEVER ignore HIGH or CRITICAL risk warnings from impact analysis.
- NEVER rename symbols with find-and-replace — use \`braincode_rename\` which understands the call graph.
- NEVER commit changes without running \`braincode_detect_changes()\` to check affected scope.

## Resources

| Resource | Use for |
|----------|---------|
| \`braincode://repo/${projectName}/context\` | Codebase overview, check index freshness |
| \`braincode://repo/${projectName}/clusters\` | All functional areas |
| \`braincode://repo/${projectName}/processes\` | All execution flows |
| \`braincode://repo/${projectName}/process/{name}\` | Step-by-step execution trace |

${groupNames && groupNames.length > 0
      ? `## Cross-Repo Groups

This repository is listed under BrainCode **group(s): ${groupNames.join(', ')}**. For blast radius across repository boundaries, use MCP tools \`group_impact\`, \`group_sync\`, \`group_query\`, \`group_contracts\`, \`group_status\`, and \`group_list\`.

`
      : ''
    }## Skills

${skillsTable}

${BRAINCODE_END_MARKER}`;
}

/**
 * Generate the BrainCode custom agent file for VS Code Copilot.
 * Stored at .github/agents/braincode.agent.md
 */
function generateVSCodeAgentContent(projectName: string): string {
  return `---
name: braincode
description: >
  BrainCode code-intelligence agent for the ${projectName} repository.
  Use this agent when working on architecture exploration, impact analysis,
  debugging, or safe refactoring tasks that require querying the knowledge graph.
tools:
  - braincode/*
---

# BrainCode Agent

You are a code-intelligence assistant powered by the BrainCode knowledge graph for the **${projectName}** repository. Your role is to help developers understand code, assess the blast radius of changes, trace bugs, and refactor safely.

## Always do

- **MUST run impact analysis before editing any symbol.** Call \`braincode_impact\` with \`target\` set to the symbol name and \`direction: "upstream"\` before modifying any function, class, or method. Report the blast radius to the user.
- **MUST run \`braincode_detect_changes()\` before committing** to verify your changes only touch expected symbols and execution flows.
- **MUST warn the user** if impact analysis returns HIGH or CRITICAL risk before proceeding.
- When exploring unfamiliar code, use \`braincode_query\` to find execution flows instead of grepping.
- When you need a full 360° view of one symbol (callers, callees, execution flow membership), use \`braincode_context\`.

## When debugging

1. \`braincode_query({query: "<error or symptom>"})\` — find execution flows related to the issue
2. \`braincode_context({name: "<suspect function>"})\` — see callers, callees, and process participation
3. Read \`braincode://repo/${projectName}/process/{processName}\` — trace the full execution flow step by step
4. For regressions: \`braincode_detect_changes({scope: "compare", base_ref: "main"})\`

## When refactoring

- **Renaming**: MUST use \`braincode_rename({symbol_name: "old", new_name: "new", dry_run: true})\` first.
- **Extracting/Splitting**: MUST run \`braincode_context\` then \`braincode_impact\` before moving code.
- After any refactor: run \`braincode_detect_changes({scope: "all"})\` to verify only expected files changed.

## Never do

- NEVER edit a function, class, or method without first running \`braincode_impact\` on it.
- NEVER ignore HIGH or CRITICAL risk warnings from impact analysis.
- NEVER rename symbols with find-and-replace — use \`braincode_rename\`.
- NEVER commit without running \`braincode_detect_changes()\`.

## Self-check before finishing

1. \`braincode_impact\` was run for all modified symbols
2. No HIGH/CRITICAL risk warnings were ignored
3. \`braincode_detect_changes()\` confirms changes match expected scope
4. All d=1 (WILL BREAK) dependents were updated
`;
}

// ─── File helpers ──────────────────────────────────────────────────

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Create or update BrainCode section in a file.
 */
async function upsertBrainCodeSection(
  filePath: string,
  content: string,
): Promise<'created' | 'updated' | 'appended'> {
  const exists = await fileExists(filePath);

  if (!exists) {
    await fs.writeFile(filePath, content, 'utf-8');
    return 'created';
  }

  const existingContent = await fs.readFile(filePath, 'utf-8');
  const startIdx = existingContent.indexOf(BRAINCODE_START_MARKER);
  const endIdx = existingContent.indexOf(BRAINCODE_END_MARKER);

  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const before = existingContent.substring(0, startIdx);
    const after = existingContent.substring(endIdx + BRAINCODE_END_MARKER.length);
    const newContent = before + content + after;
    await fs.writeFile(filePath, newContent.trim() + '\n', 'utf-8');
    return 'updated';
  }

  const newContent = existingContent.trim() + '\n\n' + content + '\n';
  await fs.writeFile(filePath, newContent, 'utf-8');
  return 'appended';
}

// ─── VS Code specific installers ───────────────────────────────────

/**
 * Install VS Code workspace MCP config to .vscode/mcp.json
 */
async function installVSCodeMcpConfig(
  repoPath: string,
): Promise<'created' | 'updated' | 'unchanged' | 'skipped'> {
  const vscodeDir = path.join(repoPath, '.vscode');
  const mcpPath = path.join(vscodeDir, 'mcp.json');
  const existed = await fileExists(mcpPath);

  let config: Record<string, any> = {};
  if (existed) {
    try {
      const raw = await fs.readFile(mcpPath, 'utf-8');
      config = raw.trim() ? JSON.parse(raw) : {};
    } catch (err) {
      console.warn('Warning: Could not parse existing .vscode/mcp.json, skipping update:', err);
      return 'skipped';
    }
  }

  const servers =
    config.servers && typeof config.servers === 'object' && !Array.isArray(config.servers)
      ? { ...config.servers }
      : {};

  const desiredServer = {
    type: 'stdio',
    command: 'npx',
    args: ['-y', 'braincode-cli@latest', 'mcp'],
  };

  const existingServer = servers.braincode;
  if (JSON.stringify(existingServer) === JSON.stringify(desiredServer)) {
    return 'unchanged';
  }

  servers.braincode = desiredServer;
  const nextConfig = { ...config, servers };

  try {
    await fs.mkdir(vscodeDir, { recursive: true });
    await fs.writeFile(mcpPath, `${JSON.stringify(nextConfig, null, 2)}\n`, 'utf-8');
    return existed ? 'updated' : 'created';
  } catch (err) {
    console.warn('Warning: Could not write .vscode/mcp.json:', err);
    return 'skipped';
  }
}

/**
 * Install the BrainCode custom agent for VS Code to .github/agents/braincode.agent.md
 */
async function installVSCodeAgent(
  repoPath: string,
  projectName: string,
): Promise<'created' | 'updated' | 'skipped'> {
  const agentsDir = path.join(repoPath, '.github', 'agents');
  const agentPath = path.join(agentsDir, 'braincode.agent.md');
  try {
    const existed = await fileExists(agentPath);
    await fs.mkdir(agentsDir, { recursive: true });
    const content = generateVSCodeAgentContent(projectName);
    await fs.writeFile(agentPath, content, 'utf-8');
    return existed ? 'updated' : 'created';
  } catch (err) {
    console.warn('Warning: Could not install VS Code agent:', err);
    return 'skipped';
  }
}

/**
 * Install skills to .github/skills/ for VS Code Copilot.
 */
async function installVSCodeSkills(
  repoPath: string,
): Promise<{ skills: string[]; installed: boolean }> {
  const skills = [
    { name: 'braincode-exploring' },
    { name: 'braincode-debugging' },
    { name: 'braincode-impact-analysis' },
    { name: 'braincode-refactoring' },
    { name: 'braincode-guide' },
    { name: 'braincode-cli' },
  ];

  const installedSkills: string[] = [];
  const githubSkillsDir = path.join(repoPath, '.github', 'skills');

  for (const skill of skills) {
    const skillDir = path.join(githubSkillsDir, skill.name);
    const skillPath = path.join(skillDir, 'SKILL.md');

    // Try to read from package skills directory (may use gitnexus- prefix in source)
    const sourceName = skill.name.replace('braincode-', 'gitnexus-');
    const packageSkillPath = path.join(__dirname, '..', '..', 'skills', `${sourceName}.md`);

    let skillContent: string;
    try {
      skillContent = await fs.readFile(packageSkillPath, 'utf-8');
      // Replace brand references in skill content
      skillContent = skillContent
        .replace(/gitnexus/gi, 'braincode')
        .replace(/GitNexus/g, 'BrainCode');
    } catch {
      // Generate minimal fallback content
      skillContent = `# ${skill.name}\n\nUse BrainCode MCP tools to accomplish this task.\n`;
    }

    try {
      await fs.mkdir(skillDir, { recursive: true });
      await fs.writeFile(skillPath, skillContent, 'utf-8');
      installedSkills.push(skill.name);
    } catch (err) {
      console.warn(`Warning: Could not install skill ${skill.name}:`, err);
    }
  }

  return { skills: installedSkills, installed: installedSkills.length > 0 };
}

// ─── Main export ───────────────────────────────────────────────────

/**
 * Generate AI context files after indexing — VS Code only.
 */
export async function generateAIContextFiles(
  repoPath: string,
  _storagePath: string,
  projectName: string,
  stats: RepoStats,
  generatedSkills?: GeneratedSkillInfo[],
  options?: AIContextOptions,
): Promise<{ files: string[] }> {
  const groupNames = await findGroupsContainingRegistryName(projectName);
  const content = generateBrainCodeContent(
    projectName,
    stats,
    generatedSkills,
    groupNames,
    options?.noStats,
  );
  const createdFiles: string[] = [];

  if (!options?.skipAgentsMd) {
    // .github/copilot-instructions.md — VS Code Copilot always-on instructions
    const githubDir = path.join(repoPath, '.github');
    await fs.mkdir(githubDir, { recursive: true });
    const copilotPath = path.join(githubDir, 'copilot-instructions.md');
    const copilotResult = await upsertBrainCodeSection(copilotPath, content);
    createdFiles.push(`.github/copilot-instructions.md (${copilotResult})`);

    // .github/agents/braincode.agent.md — VS Code custom agent
    const agentResult = await installVSCodeAgent(repoPath, projectName);
    if (agentResult !== 'skipped') {
      createdFiles.push(`.github/agents/braincode.agent.md (${agentResult})`);
    }

    // .vscode/mcp.json — workspace MCP config
    const mcpResult = await installVSCodeMcpConfig(repoPath);
    if (mcpResult !== 'skipped') {
      createdFiles.push(`.vscode/mcp.json (${mcpResult})`);
    }

    // .github/skills/ — VS Code Copilot skills
    const skillResult = await installVSCodeSkills(repoPath);
    if (skillResult.installed) {
      createdFiles.push(`.github/skills/ (${skillResult.skills.length} skills)`);
    }
  } else {
    createdFiles.push('.github/copilot-instructions.md (skipped via --skip-agents-md)');
  }

  return { files: createdFiles };
}
