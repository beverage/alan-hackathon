// API layer: the working slice through the real route handlers and a real Postgres (TEST_DATABASE_URL).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setNow, stubProvider } from "@base/core";
import { connect } from "@base/db";
import { migrate, seed } from "../../../db/run.ts";
import { setProvider } from "../src/server/model.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_web_${process.pid}`;

describe.skipIf(!url)("working slice: route -> row -> model -> route", () => {
  const admin = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(admin, schema);
    await seed(admin);
    setProvider(stubProvider({ "note.reply": "Nice one." }));
    setNow("2026-12-02T12:25:00");
  });
  afterAll(async () => {
    setProvider(null);
    setNow(null);
    await admin.unsafe(`drop schema if exists "${schema}" cascade`);
    await admin.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("creates a note, stores the model's reply, and serves it as the latest", async () => {
    const { POST } = await import("../app/api/notes/route.ts");
    const { GET } = await import("../app/api/notes/latest/route.ts");
    const res = await POST(new Request("http://t/api/notes", { method: "POST", body: JSON.stringify({ userId: "u1", text: "hello" }) }));
    expect(res.status).toBe(201);
    const latest = await (await GET()).json();
    expect(latest).toMatchObject({ userId: "u1", text: "hello", reply: "Nice one.", createdAt: "2026-12-02T12:25:00" });
  });

  it("rejects a bad request with 400 and an unknown user with 404", async () => {
    const { POST } = await import("../app/api/notes/route.ts");
    const bad = await POST(new Request("http://t/api/notes", { method: "POST", body: JSON.stringify({ userId: "u1" }) }));
    expect(bad.status).toBe(400);
    const unknown = await POST(new Request("http://t/api/notes", { method: "POST", body: JSON.stringify({ userId: "nobody", text: "x" }) }));
    expect(unknown.status).toBe(404);
  });

  it("makes one model call through the configured provider", async () => {
    const { GET } = await import("../app/api/health/model/route.ts");
    expect(await (await GET()).json()).toMatchObject({ ok: true, provider: "stub", source: "model" });
  });

  it("reports health with the database up", async () => {
    const { GET } = await import("../app/api/health/route.ts");
    expect(await (await GET()).json()).toMatchObject({ ok: true, db: "ok", model: "stub" });
  });
});
