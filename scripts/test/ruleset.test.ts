import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The rule Alex turns on for main before the fan-out (docs/cards/first-hour.md).
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const ruleset = JSON.parse(read(".github/rulesets/main.json"));
const rule = (type: string) => ruleset.rules.find((r: { type: string }) => r.type === type);

describe("the rule on main", () => {
  it("requires only checks that CI runs, or no pull request could ever merge", () => {
    // A job without a `name:` reports its check under the job's id.
    const jobs = [...read(".github/workflows/ci.yml").split(/^jobs:$/m)[1].matchAll(/^  ([\w-]+):$/gm)].map((m) => m[1]);
    const required = rule("required_status_checks").parameters.required_status_checks.map((c: { context: string }) => c.context);
    expect(required.length).toBeGreaterThan(0);
    for (const check of required) expect(jobs).toContain(check);
  });
  it("needs a pull request but no approval: pull requests merge on green CI", () => {
    expect(rule("pull_request").parameters.required_approving_review_count).toBe(0);
  });
});
