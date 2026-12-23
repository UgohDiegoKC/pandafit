import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { isLocalDatabase } from "@/db/is-local";

describe("seed guard", () => {
  it("only treats files and this machine as local", () => {
    for (const url of ["file:./data/pandafit.db", ":memory:", "http://127.0.0.1:8080", "http://localhost:8080"]) expect(isLocalDatabase(url), url).toBe(true);
    for (const url of ["libsql://pandafit-me.turso.io", "https://localhost.example.com", "libsql://localhost@db.example.com", "nonsense", ""]) expect(isLocalDatabase(url), url).toBe(false);
  });

  it("refuses to seed a remote database before touching it", () => {
    const run = () => execFileSync("npx", ["tsx", "--conditions=react-server", "scripts/seed.ts"], { env: { ...process.env, DATABASE_URL: "libsql://db.invalid" }, stdio: "pipe", encoding: "utf8" });
    expect(run).toThrow(/Refusing to seed/);
  }, 20_000);
});
