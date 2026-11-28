import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module, no types
import { decide, findSecrets, findUserIds, isSecretFile, writtenPaths } from "../guard.mjs";

// Fake keys are assembled at runtime so this file itself passes the guard.
const anthropicKey = "sk-ant-" + "api03-" + "x".repeat(40);
const awsKey = "AKIA" + "ABCDEFGHIJKLMNOP";

describe("guard: key literals", () => {
  it("finds keys and real database passwords", () => {
    expect(findSecrets(`const k = "${anthropicKey}"`)).toEqual(["Anthropic key"]);
    expect(findSecrets(`id=${awsKey}`)).toEqual(["AWS access key"]);
    expect(findSecrets("AWS_BEARER_TOKEN_BEDROCK=" + "ABSK" + "Q".repeat(60))).toEqual(["Bedrock API key"]);
    expect(findSecrets("postgres://app:" + "s3cretPw9@db.example.com:6543/postgres")).toEqual(["database password"]);
  });
  it("lets placeholders through", () => {
    expect(findSecrets("postgres://user:password@localhost:5432/hack")).toEqual([]);
    expect(findSecrets("postgres://postgres:postgres@localhost:5432/ci")).toEqual([]);
    expect(findSecrets("MODEL_API_KEY=")).toEqual([]);
  });
});

describe("guard: Thryve user ids", () => {
  // Assembled at runtime, like the keys above, so this file itself passes the guard.
  const id = "U" + "0896";
  it("finds a dataset user id wherever it sits", () => {
    expect(findUserIds(`{ "sophie": "${id}" }`)).toEqual([id]);
    expect(findUserIds(`${id},${id} and ${id}.`)).toEqual([id]);
  });
  it("ignores look-alikes: other lengths, a letter before, lower case", () => {
    expect(findUserIds(`U${"12345"} MU${"0896"} u${"0896"} \\u0041`)).toEqual([]);
  });
});

describe("guard: secret files", () => {
  it("blocks .env files but not the example", () => {
    expect(isSecretFile(".env")).toBe(true);
    expect(isSecretFile("apps/web/.env.local")).toBe(true);
    expect(isSecretFile(".env.example")).toBe(false);
  });
  it("reads paths from Claude and Codex tool calls", () => {
    expect(writtenPaths({ file_path: "a.ts" })).toEqual(["a.ts"]);
    expect(writtenPaths({ patch: "*** Begin Patch\n*** Add File: .env\n+X=1\n*** End Patch" })).toEqual([".env"]);
  });
});

describe("guard: PreToolUse decisions", () => {
  const write = (extra = {}) => ({ tool_name: "Write", session_id: "s1", tool_input: { file_path: "x.ts", content: "ok" }, ...extra });
  it("allows a normal write on a branch", () => {
    expect(decide(write(), { branch: "alex/slice", lock: null })).toBeNull();
  });
  it("denies writes on main", () => {
    expect(decide(write(), { branch: "main", lock: null })).toMatch(/don't edit on main/);
  });
  it("denies a second session in the same checkout, but not a stale lock", () => {
    const now = Date.now();
    expect(decide(write(), { branch: "b", lock: { session: "other", at: now - 1000 }, now })).toMatch(/another agent session/);
    expect(decide(write(), { branch: "b", lock: { session: "other", at: now - 60 * 60 * 1000 }, now })).toBeNull();
  });
  it("denies a key in any tool call, including shell commands", () => {
    expect(decide({ tool_name: "Bash", tool_input: { command: `curl -H "x-api-key: ${anthropicKey}"` } }, { branch: "b" })).toMatch(/Anthropic key/);
  });
  it("denies writing .env", () => {
    expect(decide(write({ tool_input: { file_path: ".env", content: "A=1" } }), { branch: "b" })).toMatch(/agents don't write \.env/);
  });
});
