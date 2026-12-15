import { expect } from "chai";
import { ethers } from "hardhat";
import { safeConsentOperation } from "../examples/09-integration-patterns/04-error-handling";

describe("Example: safeConsentOperation", function () {
  it("sends a consent transaction once when waiting for its receipt fails", async function () {
    const [, user] = await ethers.getSigners();
    const consentReceipt = await (await ethers.getContractFactory("ConsentReceipt")).deploy();

    let waits = 0;
    const result = await safeConsentOperation(async () => {
      const tx = await consentReceipt.connect(user)["giveConsent(string)"]("complete_flow_test");
      // The first wait for a receipt fails as a dropped connection would.
      return {
        hash: tx.hash,
        wait: () => (++waits === 1 ? Promise.reject(new Error("connection timeout")) : tx.wait()),
      };
    }, "Grant Consent");

    expect(result.success).to.equal(true);
    expect(await consentReceipt.getUserConsentsCount(user.address)).to.equal(1n);

    // Revoking the one consent the app knows about ends consent.
    await consentReceipt.connect(user).revokeConsent(0);
    expect(await consentReceipt.getConsentStatus(user.address, "complete_flow_test")).to.equal(false);
  });
});
