import { expect } from "chai";
import { ethers } from "hardhat";
import { ConsentService } from "../examples/09-integration-patterns/02-backend-service";

describe("Example: backend ConsentService", function () {
  it("reports consent as invalid after a revocation, however the revocation was made", async function () {
    const [, user] = await ethers.getSigners();
    const consentReceipt = await (await ethers.getContractFactory("ConsentReceipt")).deploy();
    const service = new ConsentService(consentReceipt, 60_000);

    // Revocation sent straight to the contract by the user, not through the service.
    await consentReceipt.connect(user)["giveConsent(string)"]("analytics");
    expect((await service.checkConsent(user.address, "analytics")).isValid).to.equal(true);
    await consentReceipt.connect(user).revokeConsent(0);
    expect(await consentReceipt.getConsentStatus(user.address, "analytics")).to.equal(false);
    expect((await service.checkConsent(user.address, "analytics")).isValid).to.equal(false);

    // Revocation through the service, checked with a lowercase address.
    await service.grantConsent(user, "marketing");
    const lower = user.address.toLowerCase();
    expect((await service.checkConsent(lower, "marketing")).isValid).to.equal(true);
    expect((await service.revokeConsent(user, 1)).success).to.equal(true);
    expect((await service.checkConsent(lower, "marketing")).isValid).to.equal(false);
  });
});
