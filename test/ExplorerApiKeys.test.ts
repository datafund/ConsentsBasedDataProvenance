import { expect } from "chai";
import { Etherscan } from "@nomicfoundation/hardhat-verify/internal/etherscan";

// An explorer API key is only ever handed to the explorer that issued it.
// Base Sepolia verification goes to Blockscout, which needs no key, so a
// Basescan key set in the environment must not be sent there.
describe("Explorer API keys in the verification config", function () {
  const DUMMY_BASESCAN_KEY = "DUMMY-BASESCAN-KEY-0000";
  const DUMMY_ETHERSCAN_KEY = "DUMMY-ETHERSCAN-KEY-0000";

  function loadConfigWithEnv(): any {
    const saved = { b: process.env.BASESCAN_API_KEY, e: process.env.ETHERSCAN_API_KEY };
    process.env.BASESCAN_API_KEY = DUMMY_BASESCAN_KEY;
    process.env.ETHERSCAN_API_KEY = DUMMY_ETHERSCAN_KEY;
    const configPath = require.resolve("../hardhat.config");
    delete require.cache[configPath];
    try {
      return require(configPath).default;
    } finally {
      delete require.cache[configPath];
      if (saved.b === undefined) delete process.env.BASESCAN_API_KEY; else process.env.BASESCAN_API_KEY = saved.b;
      if (saved.e === undefined) delete process.env.ETHERSCAN_API_KEY; else process.env.ETHERSCAN_API_KEY = saved.e;
    }
  }

  function providerFor(chainId: number): any {
    return { send: async () => "0x" + chainId.toString(16) };
  }

  it("does not send a key from the environment to a Blockscout explorer", async function () {
    const config = loadConfigWithEnv();
    const customChains = config.etherscan.customChains;
    expect(customChains.length).to.be.greaterThan(0);

    for (const chain of customChains) {
      const chainConfig = await Etherscan.getCurrentChainConfig(chain.network, providerFor(chain.chainId), customChains);
      const client = Etherscan.fromChainConfig(config.etherscan.apiKey, chainConfig);
      expect(new URL(client.apiUrl).hostname, chain.network).to.match(/blockscout\.com$/);
      expect(client.apiKey, chain.network).to.not.equal(DUMMY_BASESCAN_KEY);
      expect(client.apiKey, chain.network).to.not.equal(DUMMY_ETHERSCAN_KEY);
    }
  });
});
