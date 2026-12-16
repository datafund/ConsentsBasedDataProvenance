import { expect } from "chai";
import * as fs from "fs";
import * as path from "path";

// The Docker build context (the repository root, copied with `COPY . .`)
// leaves out local secrets and machine-local files.
describe("Docker build context excludes local files", function () {
  const ignorePath = path.join(__dirname, "..", ".dockerignore");

  // Minimal .dockerignore matching for top-level names: `*` wildcards,
  // `!` exceptions, last matching line wins.
  function excluded(name: string): boolean {
    const lines = fs.existsSync(ignorePath)
      ? fs.readFileSync(ignorePath, "utf-8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"))
      : [];
    let result = false;
    for (const line of lines) {
      const negate = line.startsWith("!");
      const pattern = (negate ? line.slice(1) : line).replace(/^\/+|\/+$/g, "");
      const re = new RegExp("^" + pattern.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*") + "$");
      if (re.test(name)) result = !negate;
    }
    return result;
  }

  it("leaves out .env and its variants, git metadata and local build output", function () {
    for (const name of [".env", ".env.local", ".env.production", ".git", "node_modules", "artifacts", "cache", "typechain-types", "coverage"]) {
      expect(excluded(name), name).to.equal(true);
    }
  });

  it("keeps the files the image build needs", function () {
    for (const name of ["package.json", "package-lock.json", "hardhat.config.ts", "contracts", "scripts", "test", ".env.example"]) {
      expect(excluded(name), name).to.equal(false);
    }
  });
});
