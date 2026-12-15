import { expect } from "chai";
import { ethers } from "hardhat";
import { ConsentReceipt } from "../typechain-types";
import { GracefulConsentChecker } from "../examples/09-integration-patterns/04-error-handling";

describe("Example: GracefulConsentChecker", function () {
  it("denies when the chain read fails, even if a grant was cached before the user revoked", async function () {
    const [, user] = await ethers.getSigners();
    const consentReceipt = await (await ethers.getContractFactory("ConsentReceipt")).deploy();

    let readFails = false;
    const handle = {
      getConsentStatus: (u: string, p: string) =>
        readFails
          ? Promise.reject(new Error("could not detect network"))
          : consentReceipt.getConsentStatus(u, p),
    } as unknown as ConsentReceipt;
    const checker = new GracefulConsentChecker(handle, 60_000);

    await consentReceipt.connect(user)["giveConsent(string)"]("test_purpose");
    expect((await checker.checkConsent(user.address, "test_purpose")).data).to.equal(true);

    await consentReceipt.connect(user).revokeConsent(0);
    readFails = true;

    const result = await checker.checkConsent(user.address, "test_purpose");
    expect(result.data).to.equal(false);
    expect(result.success).to.equal(false);
  });
});
