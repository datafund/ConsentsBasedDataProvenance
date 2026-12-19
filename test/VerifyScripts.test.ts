import { expect } from "chai";
import * as fs from "fs";
import * as path from "path";
import { config } from "hardhat";

// `hardhat ignition verify` takes a deployment ID: the folder name under
// ignition/deployments, which Ignition names chain-<chainId>. Each
// verify:<network> script names a deployment folder that exists, for the
// chain that network is configured with.
describe("verify scripts name an existing Ignition deployment", function () {
  const root = path.join(__dirname, "..");
  const scripts: Record<string, string> = JSON.parse(
    fs.readFileSync(path.join(root, "package.json"), "utf-8")
  ).scripts;
  const verifyScripts = Object.entries(scripts).filter(([name]) => name.startsWith("verify:"));

  it("has at least one verify script", function () {
    expect(verifyScripts.length).to.be.greaterThan(0);
  });

  it("passes chain-<chainId> of the script's network, and that folder exists", function () {
    for (const [name, command] of verifyScripts) {
      const network = name.slice("verify:".length);
      const chainId = (config.networks[network] as { chainId?: number } | undefined)?.chainId;
      expect(chainId, `${name}: chainId of network "${network}"`).to.be.a("number");

      const match = command.match(/^hardhat ignition verify (\S+)$/);
      expect(match, `${name}: "${command}"`).to.not.equal(null);
      const deploymentId = match![1];

      expect(deploymentId, name).to.equal(`chain-${chainId}`);
      expect(fs.existsSync(path.join(root, "ignition", "deployments", deploymentId)), `${name}: ignition/deployments/${deploymentId}`).to.equal(true);
    }
  });
});
