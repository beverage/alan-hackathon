#!/usr/bin/env node
// The three guards, one script, used by Claude Code and Codex hooks, the git pre-commit hook and CI:
//   1. no secrets in files: agents never write .env files; nobody commits them
//   2. no key literals: nothing that looks like an API key, token, private key or a real database password
//   3. one agent session per worktree, and never on main: agents edit on a branch, in their own worktree
//   4. no Thryve user id (U and four digits) in a committed file: ids stay in data/, which git ignores
//      (commits and CI only, so an agent can still write data/move-together/cast.json)
//
//   node scripts/guard.mjs --hook     PreToolUse hook (reads the tool call as JSON on stdin)
//   node scripts/guard.mjs --release  SessionEnd hook: frees this checkout for the next session
//   node scripts/guard.mjs --staged   pre-commit: checks staged files
//   node scripts/guard.mjs --all      CI: checks every tracked file
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const KEY_PATTERNS = [
  ["Anthropic key", /sk-ant-[A-Za-z0-9_-]{20,}/],
  ["OpenAI-style key", /\bsk-(?:proj-)?[A-Za-z0-9]{32,}/],
  ["AWS access key", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["Bedrock API key", /\bABSK[A-Za-z0-9+/=]{40,}/],
  ["GitHub token", /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/],
  ["Slack token", /\bxox[abposr]-[A-Za-z0-9-]{10,}/],
  ["Supabase/JWT secret", /\beyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/],
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
];
const PLACEHOLDER_PASSWORDS = new Set(["password", "postgres", "pass", "secret", "test"]);
const DB_URL = /postgres(?:ql)?:\/\/[^:\s/@"']+:([^@\s"']+)@/g;

/** Returns the names of the secrets found in a piece of text. */
export function findSecrets(text) {
  const found = KEY_PATTERNS.filter(([, re]) => re.test(text)).map(([name]) => name);
  for (const m of text.matchAll(DB_URL)) {
    const pw = m[1];
    if (!PLACEHOLDER_PASSWORDS.has(pw) && !/^[<$[{]/.test(pw)) found.push("database password");
  }
  return [...new Set(found)];
}

/** Thryve dataset user ids (a capital U and four digits) in a piece of text. The dataset's terms forbid publishing them. */
export function findUserIds(text) {
  return [...new Set(text.match(/\bU\d{4}\b/g) ?? [])];
}

/** .env, .env.local, apps/web/.env.production … but not .env.example */
export function isSecretFile(path) {
  const name = path.split(/[\\/]/).pop() ?? "";
  return /^\.env(\..+)?$/.test(name) && name !== ".env.example";
}

const WRITE_TOOLS = /^(Write|Edit|MultiEdit|NotebookEdit|apply_patch|ApplyPatch)$/i;
const LOCK_TTL_MS = 10 * 60 * 1000;

function git(args, cwd) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

/** Paths a tool call writes to: Claude's file_path / notebook_path, or the files named in a Codex patch. */
export function writtenPaths(input) {
  const paths = [input?.file_path, input?.notebook_path, input?.path].filter(Boolean);
  const patch = typeof input?.patch === "string" ? input.patch : typeof input?.input === "string" ? input.input : "";
  for (const m of patch.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)) paths.push(m[1].trim());
  return paths;
}

/** Decides a PreToolUse call. Returns null to allow, or the reason to deny. */
export function decide(payload, { branch, lock, now = Date.now() } = {}) {
  const input = payload.tool_input ?? {};
  const secrets = findSecrets(JSON.stringify(input));
  if (secrets.length)
    return `Blocked: this contains what looks like a ${secrets.join(", ")}. Secrets live in .env (filled by a person) or in the host's settings, never in files, commands or chat.`;
  if (!WRITE_TOOLS.test(payload.tool_name ?? "")) return null;
  const secretFile = writtenPaths(input).find(isSecretFile);
  if (secretFile) return `Blocked: agents don't write ${secretFile}. Ask the person to fill it in from .env.example.`;
  if (branch === "main" && !process.env.GUARD_ALLOW_MAIN)
    return "Blocked: don't edit on main. Work in your own worktree and branch: `git worktree add ../4kthisrepo-<task> -b <task>`, then open a PR.";
  if (lock && payload.session_id && lock.session !== payload.session_id && now - lock.at < LOCK_TTL_MS)
    return "Blocked: another agent session edited this checkout in the last 10 minutes. One session per worktree: `git worktree add ../4kthisrepo-<task> -b <task>` and start this session there. If no other session is running, delete .git/agent-session.json (or the worktree's) and retry.";
  return null;
}

function readLock(cwd) {
  const gitDir = git(["rev-parse", "--absolute-git-dir"], cwd);
  const file = gitDir ? join(gitDir, "agent-session.json") : null;
  return { file, lock: file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null };
}

/** SessionEnd: the session gives its checkout back. */
function release() {
  const payload = JSON.parse(readFileSync(0, "utf8") || "{}");
  const { file, lock } = readLock(payload.cwd || process.cwd());
  if (file && lock && lock.session === payload.session_id) unlinkSync(file);
}

function hook() {
  const payload = JSON.parse(readFileSync(0, "utf8") || "{}");
  const cwd = payload.cwd || process.cwd();
  const { file: lockFile, lock } = readLock(cwd);
  const reason = decide(payload, { branch: git(["branch", "--show-current"], cwd), lock });
  if (reason) {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } }));
    return;
  }
  if (lockFile && payload.session_id && WRITE_TOOLS.test(payload.tool_name ?? ""))
    writeFileSync(lockFile, JSON.stringify({ session: payload.session_id, at: Date.now() }));
}

function scanFiles(files, read) {
  const problems = [];
  for (const f of files) {
    if (isSecretFile(f)) problems.push(`${f}: secret file must not be committed`);
    if (/^data\//.test(f)) problems.push(`${f}: data/ holds private datasets (Thryve) that must never be published`);
    let text;
    try {
      text = read(f);
    } catch {
      continue; // deleted or unreadable
    }
    if (text.includes("\0")) continue; // binary
    for (const s of findSecrets(text)) problems.push(`${f}: looks like a ${s}`);
    if (findUserIds(text).length) problems.push(`${f}: names a Thryve user id: keep ids in data/ (git ignores it), never in a tracked file`);
  }
  return problems;
}

function main() {
  const mode = process.argv[2];
  if (mode === "--hook") return hook();
  if (mode === "--release") return release();
  const staged = mode === "--staged";
  if (!staged && mode !== "--all") {
    console.error("usage: guard.mjs --hook | --staged | --all");
    process.exit(2);
  }
  const list = staged ? git(["diff", "--cached", "--name-only", "--diff-filter=ACMR"]) : git(["ls-files"]);
  const files = list.split("\n").filter(Boolean);
  const read = staged ? (f) => execFileSync("git", ["show", `:${f}`], { encoding: "utf8" }) : (f) => readFileSync(f, "utf8");
  const problems = scanFiles(files, read);
  if (problems.length) {
    console.error(`guard: ${problems.length} problem(s)\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`guard: ${files.length} file(s) clean`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
