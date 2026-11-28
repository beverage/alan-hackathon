import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module, no types
import { UNLOCK, envRows, exitCode, format, gearRows, httpsUrl, nodeOk, parseEnv, toolRows } from "../doctor.mjs";

const before = UNLOCK - 1000;
const after = UNLOCK + 1000;
// A made-up connection string, assembled at runtime so this file itself passes the guard.
const realDb = "postgres://team:" + "Zq8rT2mLx" + "@db.example.com:6543/postgres";

describe("doctor: node version", () => {
  it("accepts 22.18 and newer, refuses older", () => {
    expect(nodeOk("22.18.0")).toBe(true);
    expect(nodeOk("v22.23.5")).toBe(true);
    expect(nodeOk("24.0.0")).toBe(true);
    expect(nodeOk("22.17.9")).toBe(false);
    expect(nodeOk("20.11.0")).toBe(false);
  });
});

describe("doctor: .env", () => {
  it("reads keys, ignoring comments and quotes", () => {
    expect(parseEnv('# a comment\nDB_SCHEMA="sam"\nMODEL_PROVIDER=stub\n')).toEqual({ DB_SCHEMA: "sam", MODEL_PROVIDER: "stub" });
  });
  it("waits for the database value before the doors open, and asks for it after", () => {
    const example = "DATABASE_URL=postgres://user:password@localhost:5432/hack\nDB_SCHEMA=app\nMODEL_PROVIDER=stub\n";
    expect(envRows(example, before).map((r: { status: string }) => r.status)).toEqual(["wait", "todo", "ok"]);
    expect(envRows(example, after)[0].status).toBe("todo");
  });
  it("is satisfied by a filled file, and never prints a value", () => {
    const rows = envRows(`DATABASE_URL=${realDb}\nDB_SCHEMA=sam\nMODEL_PROVIDER=stub\n`, after);
    expect(rows.map((r: { status: string }) => r.status)).toEqual(["ok", "ok", "ok"]);
    expect(format(rows)).not.toContain("Zq8rT2mLx");
    expect(format(rows)).not.toContain("db.example.com");
  });
  it("only notes a real model provider", () => {
    const rows = envRows(`DATABASE_URL=${realDb}\nDB_SCHEMA=sam\n`, after);
    expect(rows[2].status).toBe("note");
    expect(exitCode(rows)).toBe(0);
  });
});

describe("doctor: repo, tools and sign-ins", () => {
  type Row = { status: string; name: string; fix?: string };
  const ready = { remote: "https://github.com/team/repo.git", agents: ["claude"], gh: true, ghAuth: true, qovery: true, qoveryAuth: true, qoverySkill: true };
  const status = (rows: Row[], name: string) => rows.find((r) => r.name.startsWith(name))?.status;

  it("a ready machine has nothing to do; the team project waits for the invite, then is a note", () => {
    const early = toolRows(ready, before);
    expect(exitCode(early)).toBe(0);
    expect(status(early, "Qovery team project")).toBe("wait");
    expect(status(toolRows(ready, after), "Qovery team project")).toBe("note");
  });
  it("no remote waits until the repo goes on GitHub at 9:00, then is a todo", () => {
    expect(status(toolRows({ ...ready, remote: "" }, before), "Git remote")).toBe("wait");
    expect(status(toolRows({ ...ready, remote: "" }, after), "Git remote")).toBe("todo");
  });
  it("an SSH remote is a note with the HTTPS address, since venue Wi-Fi can block SSH", () => {
    expect(status(toolRows(ready, after), "Git remote uses SSH")).toBeUndefined();
    const rows = toolRows({ ...ready, remote: "git@github.com:team/repo.git" }, after);
    expect(status(rows, "Git remote uses SSH")).toBe("note");
    expect(rows.find((r: Row) => r.name === "Git remote uses SSH")?.fix).toContain("git remote set-url origin https://github.com/team/repo.git");
    expect(exitCode(rows)).toBe(0);
  });
  it("turns SSH addresses into HTTPS ones", () => {
    expect(httpsUrl("git@github.com:team/repo.git")).toBe("https://github.com/team/repo.git");
    expect(httpsUrl("git@github.com:team/repo")).toBe("https://github.com/team/repo.git");
    expect(httpsUrl("ssh://git@github.com/team/repo.git")).toBe("https://github.com/team/repo.git");
  });
  it("signing in to Qovery and GitHub is a todo tonight already", () => {
    const rows = toolRows({ ...ready, qoveryAuth: false, ghAuth: false }, before);
    expect(status(rows, "Qovery sign-in")).toBe("todo");
    expect(status(rows, "GitHub sign-in")).toBe("todo");
    expect(rows.find((r: Row) => r.name === "GitHub sign-in")?.fix).toContain("gh auth login");
  });
  it("a missing CLI asks for the install and skips its sign-in row", () => {
    const rows = toolRows({ ...ready, gh: false, ghAuth: false, qovery: false, qoveryAuth: false }, before);
    expect(rows.find((r: Row) => r.name === "GitHub CLI")?.fix).toContain("brew install gh");
    expect(status(rows, "GitHub sign-in")).toBeUndefined();
    expect(status(rows, "Qovery sign-in")).toBeUndefined();
  });
  it("no agent command is only a note: the desktop app or an editor extension is fine", () => {
    const rows = toolRows({ ...ready, agents: [] }, before);
    expect(status(rows, "Coding agent")).toBe("note");
    expect(exitCode(rows)).toBe(0);
  });
});

describe("doctor: the laptop", () => {
  const GB = 2 ** 30;
  it("16 GB or more is ok; less is only a note", () => {
    expect(gearRows(16 * GB, "darwin")).toEqual([{ status: "ok", name: "Memory: 16 GB" }]);
    const small = gearRows(8 * GB, "linux");
    expect(small[0].status).toBe("note");
    expect(exitCode(small)).toBe(0);
  });
  it("native Windows is a todo: work in WSL", () => {
    const rows = gearRows(32 * GB, "win32");
    expect(rows[0]).toMatchObject({ status: "todo", name: "Windows" });
    expect(rows[0].fix).toContain("WSL");
  });
});

describe("doctor: result", () => {
  it("fails only on todo", () => {
    expect(exitCode([{ status: "ok" }, { status: "wait" }, { status: "note" }])).toBe(0);
    expect(exitCode([{ status: "ok" }, { status: "todo" }])).toBe(1);
  });
});
