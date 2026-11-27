#!/usr/bin/env node
// The 10:00 checklist as one command. Reads .env. Each step is timed; the first failure stops the run.
//
//   npm run bootstrap -- --dry-run                 local rehearsal: no push, no deploy; DB + smoke test against .env
//   npm run bootstrap -- --url https://…           push, deploy to the team's Qovery project, migrate, seed, smoke test
//   options: --repo owner/name (create the GitHub remote if none)  --live (one real model call through the server)
//            --skip-push  --skip-deploy (e.g. when Qovery redeploys on push by itself)
//            --skip-db (the deployed database isn't reachable from this laptop: the container sets it up at start)
// Qovery is the only deploy target. The model is Claude through the hackathon gateway (HACKATHON_AI_* on the service).
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const dry = flag("dry-run");
const url = (opt("url") ?? process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const results = [];

const has = (cmd) => spawnSync("sh", ["-c", `command -v ${cmd}`], { stdio: "ignore" }).status === 0;
function run(cmd, argv, { capture = false } = {}) {
  const r = spawnSync(cmd, argv, { stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit", encoding: "utf8" });
  if (r.status !== 0) throw new Error(`${cmd} ${argv.join(" ")} failed${capture ? `: ${r.stderr || r.stdout}` : ""}`);
  return capture ? r.stdout.trim() : "";
}

async function step(name, fn) {
  const t0 = Date.now();
  process.stdout.write(`\n▶ ${name}\n`);
  try {
    const note = (await fn()) ?? "";
    results.push({ name, status: "passed", ms: Date.now() - t0, note });
    console.log(`  ✓ ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s) ${note}`);
  } catch (e) {
    results.push({ name, status: "FAILED", ms: Date.now() - t0, note: e.message });
    summary();
    console.error(`\n✗ ${name}: ${e.message}`);
    process.exit(1);
  }
}
const skip = (name, why) => results.push({ name, status: "skipped", ms: 0, note: why });

async function getJson(path, init) {
  const res = await fetch(url + path, { ...init, signal: AbortSignal.timeout(15000) });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${init?.method ?? "GET"} ${path} → ${res.status} ${JSON.stringify(body)}`);
  return body;
}

function summary() {
  console.log("\n── summary ──");
  for (const r of results) console.log(`${r.status.padEnd(8)} ${String((r.ms / 1000).toFixed(1)).padStart(6)} s  ${r.name}  ${r.note}`);
  const total = results.reduce((s, r) => s + r.ms, 0);
  console.log(`total ${(total / 1000).toFixed(1)} s${dry ? " (dry run)" : ""}`);
}

// 1. Push, adding the remote if it does not exist yet
if (dry || flag("skip-push")) skip("push", dry ? "dry run" : "--skip-push");
else
  await step("push and check CI", () => {
    let remote = "";
    try {
      remote = execFileSync("git", ["remote", "get-url", "origin"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch {}
    if (!remote) {
      const repo = opt("repo");
      if (!repo) throw new Error("no git remote. Pass --repo owner/name to create it with gh (ask Alex first)");
      run("gh", ["repo", "create", repo, "--public", "--source", ".", "--remote", "origin", "--push"]);
    } else run("git", ["push", "-u", "origin", "HEAD"]);
    if (has("gh")) {
      spawnSync("sleep", ["5"]);
      return run("gh", ["run", "list", "--limit", "1", "--json", "status,conclusion,displayTitle", "--jq", '.[0] | "CI: \\(.status) \\(.conclusion // "") \\(.displayTitle)"'], { capture: true });
    }
    return "gh not installed: check CI on GitHub";
  });

// 2. Database: we take a connection string (Supabase in Paris, or what the Qovery environment provides).
//    Tables, and the demo data if it is empty, before the deploy. The container runs the same setup at start, so
//    this step only matters when the database is reachable from here; a second run never resets the demo state.
if (flag("skip-db")) skip("database", "--skip-db (the container sets it up at start)");
else
  await step("database: tables, and demo data if empty", () => {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is empty in .env (pooled connection string), or pass --skip-db");
    return run("node", ["db/cli.ts", "setup"], { capture: true }).split("\n")[0];
  });

// 3. Deploy
if (dry || flag("skip-deploy")) skip("deploy", dry ? "dry run" : "--skip-deploy");
else
  await step("deploy to Qovery", () => {
    if (!has("qovery")) throw new Error("qovery CLI missing: run the setup commands from the team space (hackathon2026.qovery.com), then qovery context set");
    run("qovery", ["application", "deploy", "--watch"]);
    return "environment values live in the Qovery console (see docs/cards/first-hour.md)";
  });

// 4. Smoke test: health, the working slice, the model
await step(`health ${url}/api/health`, async () => {
  const h = await getJson("/api/health");
  if (!h.ok) throw new Error(`not healthy: ${JSON.stringify(h)}`);
  return `db ${h.db}, model ${h.model}, commit ${h.commit}`;
});
await step("working slice: note → row → model → latest", async () => {
  const text = `bootstrap smoke test ${new Date().toISOString()}`;
  const created = await getJson("/api/notes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId: "s1", text }) });
  const latest = await getJson("/api/notes/latest");
  if (latest?.id !== created.id || !latest.reply) throw new Error(`latest note is not the one just written: ${JSON.stringify(latest)}`);
  return `reply: "${latest.reply.slice(0, 60)}"`;
});
if (flag("live"))
  await step("live model, through the server", async () => {
    const res = await fetch(url + "/api/health/model", { signal: AbortSignal.timeout(20000) });
    const m = await res.json().catch(() => ({}));
    if (!m.ok) throw new Error(`${m.provider ?? "?"}: ${m.reason ?? res.status}`);
    return `${m.provider} answered in ${m.ms} ms`;
  });
else skip("live model", "pass --live (one real call through the gateway, with the server's HACKATHON_AI_* values)");

// 5. Addresses
summary();
console.log(`\nAddresses (post these in the team chat; secrets stay in the host's settings):
  landing     ${url}/
  big screen  ${url}/screen
  desk        ${url}/desk
  health      ${url}/api/health
  phone API   ${url}   (Settings → API address in the app, or EXPO_PUBLIC_API_URL for builds)`);
