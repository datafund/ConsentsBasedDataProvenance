import { expect } from "chai";
import * as fs from "fs";
import * as path from "path";

// The Docker image installs the dependency tree pinned in package-lock.json:
// the lockfile is in the image before the install step, and the install is
// `npm ci`, which refuses to deviate from it.
describe("Docker image installs the locked dependencies", function () {
  const instructions = fs
    .readFileSync(path.join(__dirname, "..", "Dockerfile"), "utf-8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

  it("copies package-lock.json before installing, and installs with npm ci", function () {
    const install = instructions.findIndex((l) => /^RUN\s+npm\s+(install|i|ci)\b/.test(l));
    expect(install, "an npm install step").to.be.greaterThan(-1);
    expect(instructions[install]).to.match(/^RUN\s+npm\s+ci\b/);

    const lockCopy = instructions.findIndex((l) => /^COPY\s/.test(l) && /package-lock\.json/.test(l));
    expect(lockCopy, "a COPY of package-lock.json").to.be.greaterThan(-1);
    expect(lockCopy).to.be.lessThan(install);
  });
});
