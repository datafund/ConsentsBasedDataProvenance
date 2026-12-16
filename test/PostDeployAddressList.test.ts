import { expect } from "chai";
import { spawnSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

// The generated address list publishes, per chain, the contracts of one
// Ignition module only. If publishing would pair a contract from one module
// with contracts from another, the generator fails and writes nothing.
describe("post-deploy address list", function () {
  this.timeout(60000);

  const NAMES = [
    "ConsentAuditLog", "ConsentProxy", "ConsentReceipt", "DataProvenance", "KantaraConsentReceipt",
    "PurposeRegistry", "DataAccessControl", "DataDeletion", "IntegratedConsentProvenanceSystem",
  ];

  function addr(n: number): string {
    return "0x" + n.toString(16).padStart(40, "0");
  }

  function moduleKeys(module: string, base: number, names = NAMES): Record<string, string> {
    const out: Record<string, string> = {};
    names.forEach((name, i) => (out[`${module}#${name}`] = addr(base + i)));
    return out;
  }

  function runGenerator(addresses: Record<string, string>) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "post-deploy-"));
    fs.mkdirSync(path.join(root, "scripts"));
    fs.copyFileSync(path.join(__dirname, "..", "scripts", "post-deploy.ts"), path.join(root, "scripts", "post-deploy.ts"));
    const chainDir = path.join(root, "ignition", "deployments", "chain-84532");
    fs.mkdirSync(chainDir, { recursive: true });
    fs.writeFileSync(path.join(chainDir, "deployed_addresses.json"), JSON.stringify(addresses, null, 2));
    const result = spawnSync(
      process.execPath,
      ["-r", require.resolve("ts-node/register"), path.join(root, "scripts", "post-deploy.ts")],
      {
        cwd: root,
        env: {
          ...process.env,
          TS_NODE_TRANSPILE_ONLY: "true",
          TS_NODE_SKIP_PROJECT: "true",
          TS_NODE_COMPILER_OPTIONS: JSON.stringify({ module: "commonjs", moduleResolution: "node" }),
        },
        encoding: "utf-8",
      }
    );
    const mdPath = path.join(root, "deployments.md");
    const md = fs.existsSync(mdPath) ? fs.readFileSync(mdPath, "utf-8") : null;
    fs.rmSync(root, { recursive: true, force: true });
    return { status: result.status, stderr: result.stderr, md };
  }

  it("publishes the latest complete module when every generation is complete", function () {
    const { status, stderr, md } = runGenerator({ ...moduleKeys("ConsentSystemV2", 0x100), ...moduleKeys("ConsentSystemV3", 0x200) });
    expect(status, stderr).to.equal(0);
    expect(md).to.not.equal(null);
    expect(md).to.contain(addr(0x200 + NAMES.indexOf("DataProvenance")));
    expect(md).to.not.contain(addr(0x100 + NAMES.indexOf("DataProvenance")));
  });

  it("refuses a later DataProvenance from another module next to the earlier satellites", function () {
    const { status, stderr, md } = runGenerator({
      ...moduleKeys("ConsentSystemV3", 0x200),
      "DataProvenance#DataProvenance": addr(0xd1),
    });
    expect(md).to.equal(null);
    expect(status).to.not.equal(0);
    expect(stderr).to.contain("deployment generations");
  });

  it("refuses an incomplete newer module", function () {
    const { status, stderr, md } = runGenerator({
      ...moduleKeys("ConsentSystemV3", 0x200),
      ...moduleKeys("ConsentSystemV4", 0x300, ["ConsentReceipt", "DataProvenance"]),
    });
    expect(md).to.equal(null);
    expect(status).to.not.equal(0);
    expect(stderr).to.contain("deployment generations");
  });
});
