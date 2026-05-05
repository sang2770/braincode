/**
 * BrainCode Setup Command
 *
 * One-time global MCP configuration writer for VS Code only.
 * Detects VS Code / VS Code Insiders and writes the MCP config
 * so the BrainCode MCP server is available in all projects.
 *
 * Supported targets:
 *   - VS Code stable  → ~/Library/Application Support/Code/User/mcp.json  (macOS)
 *   - VS Code Insiders → ~/Library/Application Support/Code - Insiders/User/mcp.json
 *   - Linux/Windows paths handled automatically
 */

import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { execFileSync } from 'child_process';
import { getGlobalDir } from '../storage/repo-manager.js';

interface SetupResult {
  configured: string[];
  skipped: string[];
  errors: string[];
}

// ─── MCP entry resolution ──────────────────────────────────────────

/**
 * Resolve the absolute path to the `braincode` binary if installed globally.
 * Falls back to npx when not found.
 */
function resolveBraincodeBin(): string | null {
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    const resolved = execFileSync(cmd, ['braincode'], {
      encoding: 'utf-8',
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .split('\n')[0]
      .trim();
    return resolved || null;
  } catch {
    return null;
  }
}

function getMcpEntry(): { command: string; args: string[] } {
  const bin = resolveBraincodeBin();
  if (bin) {
    return { command: bin, args: ['mcp'] };
  }
  // Fallback: npx (works without a global install)
  if (process.platform === 'win32') {
    return { command: 'cmd', args: ['/c', 'npx', '-y', 'braincode-cli@latest', 'mcp'] };
  }
  return { command: 'npx', args: ['-y', 'braincode-cli@latest', 'mcp'] };
}

// ─── JSON helpers ──────────────────────────────────────────────────

async function readJsonFile(filePath: string): Promise<any | null> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeJsonFile(filePath: string, data: any): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2) + '\n', 'utf-8');
}

async function dirExists(dirPath: string): Promise<boolean> {
  try {
    const stat = await fs.stat(dirPath);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

// ─── VS Code MCP config ────────────────────────────────────────────

/**
 * Merge braincode entry into a VS Code MCP config object.
 * VS Code uses the top-level `servers` key (not `mcpServers`).
 */
function mergeVSCodeMcpConfig(existing: any): any {
  if (!existing || typeof existing !== 'object') existing = {};
  if (!existing.servers || typeof existing.servers !== 'object') existing.servers = {};
  const entry = getMcpEntry();
  existing.servers.braincode = {
    type: 'stdio',
    command: entry.command,
    args: entry.args,
  };
  return existing;
}

interface VSCodeConfigTarget {
  name: string;
  configPath: string;
}

/**
 * Resolve VS Code user MCP config paths for the current platform.
 * Covers stable and Insiders variants.
 */
function getVSCodeConfigTargets(): VSCodeConfigTarget[] {
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return [
      { name: 'VS Code', configPath: path.join(appData, 'Code', 'User', 'mcp.json') },
      {
        name: 'VS Code Insiders',
        configPath: path.join(appData, 'Code - Insiders', 'User', 'mcp.json'),
      },
    ];
  }

  if (process.platform === 'darwin') {
    const appSupport = path.join(os.homedir(), 'Library', 'Application Support');
    return [
      { name: 'VS Code', configPath: path.join(appSupport, 'Code', 'User', 'mcp.json') },
      {
        name: 'VS Code Insiders',
        configPath: path.join(appSupport, 'Code - Insiders', 'User', 'mcp.json'),
      },
    ];
  }

  // Linux
  return [
    {
      name: 'VS Code',
      configPath: path.join(os.homedir(), '.config', 'Code', 'User', 'mcp.json'),
    },
    {
      name: 'VS Code Insiders',
      configPath: path.join(os.homedir(), '.config', 'Code - Insiders', 'User', 'mcp.json'),
    },
  ];
}

async function setupVSCode(result: SetupResult): Promise<void> {
  const targets = getVSCodeConfigTargets();
  let configuredAny = false;

  for (const target of targets) {
    const userDir = path.dirname(target.configPath);
    if (!(await dirExists(userDir))) {
      result.skipped.push(`${target.name} (not installed)`);
      continue;
    }

    try {
      const existing = await readJsonFile(target.configPath);
      const updated = mergeVSCodeMcpConfig(existing);
      await writeJsonFile(target.configPath, updated);
      result.configured.push(`${target.name} MCP`);
      configuredAny = true;
    } catch (err: any) {
      result.errors.push(`${target.name}: ${err.message}`);
    }
  }

  if (!configuredAny) {
    // If no VS Code user dir was found at all, give a helpful message
    const allSkipped = targets.every((t) =>
      result.skipped.includes(`${t.name} (not installed)`),
    );
    if (allSkipped) {
      result.errors.push(
        'VS Code not detected. Install VS Code and re-run `braincode setup`.',
      );
    }
  }
}

// ─── Skill installation ────────────────────────────────────────────

import { fileURLToPath } from 'url';
import { glob } from 'glob';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Recursively copy a directory tree.
 */
async function copyDirRecursive(src: string, dest: string): Promise<void> {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDirRecursive(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

/**
 * Install BrainCode skills to a target directory.
 * Each skill is installed as {targetDir}/braincode-{skillName}/SKILL.md
 */
async function installSkillsTo(targetDir: string): Promise<string[]> {
  const installed: string[] = [];
  const skillsRoot = path.join(__dirname, '..', '..', 'skills');

  let flatFiles: string[] = [];
  let dirSkillFiles: string[] = [];
  try {
    [flatFiles, dirSkillFiles] = await Promise.all([
      glob('*.md', { cwd: skillsRoot }),
      glob('*/SKILL.md', { cwd: skillsRoot }),
    ]);
  } catch {
    return [];
  }

  const skillSources = new Map<string, { isDirectory: boolean }>();
  for (const relPath of dirSkillFiles) {
    skillSources.set(path.dirname(relPath), { isDirectory: true });
  }
  for (const relPath of flatFiles) {
    const skillName = path.basename(relPath, '.md');
    if (!skillSources.has(skillName)) {
      skillSources.set(skillName, { isDirectory: false });
    }
  }

  for (const [skillName, source] of skillSources) {
    const skillDir = path.join(targetDir, skillName);
    try {
      if (source.isDirectory) {
        await copyDirRecursive(path.join(skillsRoot, skillName), skillDir);
      } else {
        const content = await fs.readFile(path.join(skillsRoot, `${skillName}.md`), 'utf-8');
        await fs.mkdir(skillDir, { recursive: true });
        await fs.writeFile(path.join(skillDir, 'SKILL.md'), content, 'utf-8');
      }
      installed.push(skillName);
    } catch {
      // Source skill not found — skip
    }
  }

  return installed;
}

/**
 * Install skills to VS Code's GitHub Copilot skill location.
 * VS Code reads skills from .github/skills/ in the workspace,
 * but for global user-level skills we use ~/.vscode/skills/.
 */
async function installVSCodeSkills(result: SetupResult): Promise<void> {
  // VS Code doesn't have a standard global skills directory yet.
  // We install to ~/.vscode/extensions/braincode/skills/ as a convention.
  const vscodeUserDir = path.join(os.homedir(), '.vscode');
  if (!(await dirExists(vscodeUserDir))) {
    // VS Code not installed — already reported above
    return;
  }

  const skillsDir = path.join(vscodeUserDir, 'braincode', 'skills');
  try {
    const installed = await installSkillsTo(skillsDir);
    if (installed.length > 0) {
      result.configured.push(
        `VS Code skills (${installed.length} skills → ~/.vscode/braincode/skills/)`,
      );
    }
  } catch (err: any) {
    result.errors.push(`VS Code skills: ${err.message}`);
  }
}

// ─── Main command ──────────────────────────────────────────────────

export const setupCommand = async () => {
  console.log('');
  console.log('  BrainCode Setup');
  console.log('  ===============');
  console.log('  VS Code MCP configuration');
  console.log('');

  // Ensure global directory exists
  const globalDir = getGlobalDir();
  await fs.mkdir(globalDir, { recursive: true });

  const result: SetupResult = {
    configured: [],
    skipped: [],
    errors: [],
  };

  // Configure VS Code MCP
  await setupVSCode(result);

  // Install skills for VS Code
  await installVSCodeSkills(result);

  // ─── Print results ─────────────────────────────────────────────

  if (result.configured.length > 0) {
    console.log('  Configured:');
    for (const name of result.configured) {
      console.log(`    ✓ ${name}`);
    }
  }

  if (result.skipped.length > 0) {
    console.log('');
    console.log('  Skipped:');
    for (const name of result.skipped) {
      console.log(`    - ${name}`);
    }
  }

  if (result.errors.length > 0) {
    console.log('');
    console.log('  Errors:');
    for (const err of result.errors) {
      console.log(`    ✗ ${err}`);
    }
  }

  console.log('');
  console.log('  Next steps:');
  console.log('    1. Restart VS Code (or reload the window)');
  console.log('    2. cd into any git repo');
  console.log('    3. Run: braincode analyze');
  console.log('    4. Open the repo in VS Code — MCP is ready!');
  console.log('');
  console.log('  VS Code MCP config location:');

  const targets = getVSCodeConfigTargets();
  for (const t of targets) {
    console.log(`    ${t.name}: ${t.configPath}`);
  }
  console.log('');
};
