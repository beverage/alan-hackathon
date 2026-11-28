#!/usr/bin/env node
// Is this machine ready? One line per check:
//   ok    done
//   todo  do this now (the fix is printed under it)
//   wait  nothing to do yet: it opens on Saturday at 9:00, or Alex hands it over
//   note  only a person can do or confirm this
//
//   npm run doctor             quick checks, a few seconds
//   npm run doctor -- --full   also runs the type check and the tests
//
// It prints the names of settings, never their values. Exit code 1 if anything is "todo".
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir, totalmem } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** Doors open: the Qovery invite, the team's AI key and the data access all unlock then. */
export const UNLOCK = Date.parse("2026-11-28T09:00:00+01:00");
const EXAMPLE_DB = "postgres://user:password@localhost:5432/hack";

export function nodeOk(version, min = [22, 18]) {
  const [major, minor] = version.replace(/^v/, "").split(".").map(Number);
  return major > min[0] || (major === min[0] && minor >= min[1]);
}

export function parseEnv(text) {
  const out = {};
  for (const line of text.split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

/** What .env still needs, by name only. `now` decides between "wait" (before the doors open) and "todo". */
export function envRows(text, now = Date.now()) {
  const env = parseEnv(text);
  const later = now < UNLOCK ? "wait" : "todo";
  const rows = [];
  const dbSet = Boolean(env.DATABASE_URL) && env.DATABASE_URL !== EXAMPLE_DB;
  rows.push(
    dbSet
      ? { status: "ok", name: ".env: DATABASE_URL is set" }
      : { status: later, name: ".env: DATABASE_URL", fix: "Alex hands the value over in person on Saturday. Never through the chat." },
  );
  rows.push(
    env.DB_SCHEMA && env.DB_SCHEMA !== "app"
      ? { status: "ok", name: ".env: DB_SCHEMA is your own" }
      : { status: "todo", name: ".env: DB_SCHEMA", fix: "set DB_SCHEMA to your first name, lowercase, so your data doesn't collide with anyone's" },
  );
  rows.push(
    env.MODEL_PROVIDER === "stub"
      ? { status: "ok", name: ".env: MODEL_PROVIDER=stub (local calls cost nothing)" }
      : { status: "note", name: ".env: MODEL_PROVIDER is not stub", fix: "real model calls spend the team's $150. Keep MODEL_PROVIDER=stub unless you are testing one" },
  );
  return rows;
}

/** git@github.com:owner/repo.git (or ssh://git@github.com/owner/repo) → https://github.com/owner/repo.git */
export function httpsUrl(url) {
  const m = /^(?:ssh:\/\/)?git@([^:/]+)[:/](.+?)(?:\.git)?$/.exec(url);
  return m ? `https://${m[1]}/${m[2]}.git` : url;
}

/** The laptop: a Unix shell, and enough memory to run what a lane needs. */
export function gearRows(memoryBytes, platform) {
  const gb = Math.round(memoryBytes / 2 ** 30);
  const rows = [];
  if (platform === "win32") rows.push({ status: "todo", name: "Windows", fix: "work in WSL: the guard hooks and the scripts expect a Unix shell" });
  rows.push(
    gb >= 16
      ? { status: "ok", name: `Memory: ${gb} GB` }
      : { status: "note", name: `Memory: ${gb} GB`, fix: "under 16 GB, run only what your lane needs (the web app or the phone's Metro, not both) and point the rest at the deployed API" },
  );
  return rows;
}

/**
 * The repo, the tools and the sign-ins, from what main() found on this machine.
 * Signing in works any time; the GitHub repo and the team's Qovery project open on Saturday at 9:00.
 */
export function toolRows(found, now = Date.now()) {
  const early = now < UNLOCK;
  const rows = [];
  const add = (ok, name, fix, otherwise = "todo") => rows.push(ok ? { status: "ok", name } : { status: otherwise, name, fix });
  add(
    Boolean(found.remote),
    "Git remote",
    early
      ? "the repo goes on GitHub on Saturday at 9:00: clone it then, from the address in the team chat"
      : "no remote: clone from the team's GitHub address, with your own GitHub account invited to it",
    early ? "wait" : "todo",
  );
  if (/^(ssh:\/\/|git@)/.test(found.remote || ""))
    rows.push({ status: "note", name: "Git remote uses SSH", fix: `venue Wi-Fi can block SSH: git remote set-url origin ${httpsUrl(found.remote)}` });
  add(
    found.agents.length > 0,
    `Coding agent: ${found.agents.join(", ") || "no claude or codex command"}`,
    "fine if you use the Claude desktop app or an editor extension; otherwise install Claude Code or Codex and sign in, with your own subscription",
    "note",
  );
  add(found.gh, "GitHub CLI", "brew install gh   (for pushing branches and opening pull requests)");
  if (found.gh) add(found.ghAuth, "GitHub sign-in", "gh auth login   (opens a browser: use the GitHub account Alex invites to the repo)");
  add(found.qovery, "Qovery CLI", "curl -s https://get.qovery.com | bash");
  if (found.qovery) add(found.qoveryAuth, "Qovery sign-in", "qovery auth   (opens a browser: the same login as hackathon2026.qovery.com)");
  add(
    found.qoverySkill,
    "Qovery skill for your agent",
    "curl -fsSL https://skill.qovery.com/install.sh | bash   (the plain command: --project would write into this repo's tracked skills folder)",
  );
  rows.push({
    status: "note",
    name: "Hackathon account and team",
    fix: "sign up at hackathon2026.qovery.com with the email you used on Luma, then join the team with the team password",
  });
  rows.push({
    status: early ? "wait" : "note",
    name: "Qovery team project",
    fix: "the invite arrives on Saturday at 9:00; then run qovery context set and pick the team's project",
  });
  return rows;
}

export function exitCode(rows) {
  return rows.some((r) => r.status === "todo") ? 1 : 0;
}

export function format(rows) {
  const lines = [];
  for (const r of rows) {
    lines.push(`${r.status.padEnd(5)} ${r.name}`);
    if (r.fix && r.status !== "ok") lines.push(`      ${r.status === "todo" ? "fix: " : ""}${r.fix}`);
  }
  const count = (s) => rows.filter((r) => r.status === s).length;
  lines.push(`── ${count("ok")} ok · ${count("todo")} todo · ${count("wait")} wait · ${count("note")} note`);
  return lines.join("\n");
}

const has = (cmd) => spawnSync("sh", ["-c", `command -v ${cmd}`], { stdio: "ignore" }).status === 0;
const sh = (cmd, argv, timeout = 15000) => spawnSync(cmd, argv, { encoding: "utf8", timeout, stdio: ["ignore", "pipe", "pipe"] });

// On a Mac (27 Nov) the installer wrote to ~/.claude/skills, ~/.agents/skills and ~/.config/opencode/skills.
// Where it writes for Codex is not yet seen.
function qoverySkillInstalled() {
  const dirs = [".claude/skills", ".agents/skills", ".codex/skills", ".config/opencode/skills"].map((d) => join(homedir(), d));
  return dirs.some((d) => existsSync(d) && readdirSync(d).some((n) => n.toLowerCase().startsWith("qovery")));
}

function checkDatabase() {
  const code =
    "process.loadEnvFile('.env'); const { connect } = await import('./db/client.ts'); const sql = connect();" +
    " try { await sql`select 1`; } finally { await sql.end({ timeout: 2 }); }";
  return sh(process.execPath, ["--input-type=module", "-e", code], 10000).status === 0;
}

function main() {
  const full = process.argv.includes("--full");
  const now = Date.now();
  const rows = [];
  const add = (ok, name, fix, otherwise = "todo") => rows.push(ok ? { status: "ok", name } : { status: otherwise, name, fix });

  // The machine
  add(nodeOk(process.versions.node), `Node ${process.versions.node}`, "needs 22.18 or newer: brew install node@22");
  rows.push(...gearRows(totalmem(), process.platform));
  const installed = existsSync("node_modules/.bin/vitest");
  add(installed, "Packages installed", "npm install");
  add(sh("git", ["config", "core.hooksPath"]).stdout.trim() === ".githooks", "Pre-commit guard is on", "npm install (it turns the guard on)");
  add(existsSync(".claude/skills/setup/SKILL.md"), "Skills visible to Claude Code and Codex", "npm install (it links .claude/skills to .agents/skills)");

  // The repo, the coding agent, GitHub and Qovery (Qovery's commands are the ones on hackathon2026.qovery.com)
  const gh = has("gh");
  const qovery = has("qovery");
  rows.push(
    ...toolRows(
      {
        remote: sh("git", ["remote", "get-url", "origin"]).stdout.trim(),
        agents: ["claude", "codex"].filter(has),
        gh,
        ghAuth: gh && sh("gh", ["auth", "status"]).status === 0, // exits 0 only when signed in
        qovery,
        qoveryAuth: qovery && sh("qovery", ["auth", "status"]).status === 0, // a live call; exits 0 only when signed in
        qoverySkill: qoverySkillInstalled(),
      },
      now,
    ),
  );

  // This clone
  if (!existsSync(".env")) rows.push({ status: "todo", name: ".env", fix: "cp .env.example .env   (you, not your agent: agents don't write .env)" });
  else {
    const envText = readFileSync(".env", "utf8");
    const env = envRows(envText, now);
    rows.push(...env);
    if (env[0].status === "ok" && installed) add(checkDatabase(), "Database answers", "not reachable: check DATABASE_URL with Alex, then npm run db:reset");
  }

  if (full && installed) {
    const tc = sh("npm", ["run", "typecheck"], 180000);
    add(tc.status === 0, "Type check", "npm run typecheck, and read the first error");
    const t = sh("npm", ["test"], 180000);
    add(t.status === 0, "Tests", "npm test, and read the first failure");
  } else if (!full) rows.push({ status: "note", name: "Type check and tests not run", fix: "npm run doctor -- --full" });

  console.log(format(rows));
  process.exit(exitCode(rows));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
