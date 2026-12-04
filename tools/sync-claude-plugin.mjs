#!/usr/bin/env node
// Builds the Claude marketplace plugin folder from the canonical skill.
//
// Claude Desktop, Cowork and claude.ai validate each marketplace plugin on their own servers. A plugin
// whose source is the repository root ("./") pulls in the whole repo (CI, tests, install.sh, the
// Codex catalog, README assets) and a skill folder whose name differs from its SKILL.md `name`; that
// layout failed hosted validation ("1 plugin failed validation"). This script writes a dedicated
// plugin folder instead:
//
//   plugins/taste-skill/.claude-plugin/plugin.json
//   plugins/taste-skill/LICENSE
//   plugins/taste-skill/skills/design-taste-frontend/   (copy of skills/taste-skill/)
//
// Edit only skills/taste-skill/, then run:  node tools/sync-claude-plugin.mjs
// CI runs:                                  node tools/sync-claude-plugin.mjs --check
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'skills', 'taste-skill');
const PLUGIN = join(ROOT, 'plugins', 'taste-skill');
const SKILL_NAME = 'design-taste-frontend';
const check = process.argv.includes('--check');
const SKIP = new Set(['.DS_Store', 'Thumbs.db', 'node_modules', '.taste-skill', '.taste-pro']);

const files = (dir) => {
  const out = [];
  const rec = (d) => { for (const n of readdirSync(d).filter((n) => !SKIP.has(n)).sort()) { const p = join(d, n); statSync(p).isDirectory() ? rec(p) : out.push(relative(dir, p).split(sep).join('/')); } };
  if (existsSync(dir)) rec(dir);
  return out;
};

const fm = readFileSync(join(SRC, 'SKILL.md'), 'utf8').match(/^---\r?\n(?:[\s\S]*?\n)?name:\s*([^\r\n]+)/);
if (!fm || fm[1].trim() !== SKILL_NAME) { console.error(`skills/taste-skill/SKILL.md name must be ${SKILL_NAME}`); process.exit(1); }

const market = JSON.parse(readFileSync(join(ROOT, '.claude-plugin', 'marketplace.json'), 'utf8'));
const entry = market.plugins.find((p) => p.name === 'taste-skill');
const manifest = {
  name: entry.name,
  version: entry.version,
  description: entry.description,
  author: entry.author,
  homepage: entry.homepage,
  repository: entry.repository,
  license: entry.license,
  keywords: entry.keywords,
};
const manifestText = JSON.stringify(manifest, null, 2) + '\n';

const expected = new Map([
  ['.claude-plugin/plugin.json', Buffer.from(manifestText)],
  ['LICENSE', readFileSync(join(ROOT, 'LICENSE'))],
  ...files(SRC).map((f) => [`skills/${SKILL_NAME}/${f}`, readFileSync(join(SRC, f))]),
]);

if (check) {
  const actual = files(PLUGIN);
  const problems = [];
  for (const f of actual) if (!expected.has(f)) problems.push(`extra: plugins/taste-skill/${f}`);
  for (const [f, buf] of expected) {
    const p = join(PLUGIN, f);
    if (!existsSync(p)) problems.push(`missing: plugins/taste-skill/${f}`);
    else if (!readFileSync(p).equals(buf)) problems.push(`differs: plugins/taste-skill/${f}`);
  }
  if (problems.length) {
    console.error(problems.slice(0, 20).join('\n') + (problems.length > 20 ? `\n... ${problems.length - 20} more` : ''));
    console.error('plugins/taste-skill is out of date: run node tools/sync-claude-plugin.mjs');
    process.exit(1);
  }
  console.log(`plugins/taste-skill is up to date (${expected.size} files)`);
} else {
  rmSync(PLUGIN, { recursive: true, force: true });
  for (const [f, buf] of expected) { const p = join(PLUGIN, f); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, buf); }
  console.log(`wrote plugins/taste-skill (${expected.size} files)`);
}
