import { expect } from "chai";
import { ethers } from "hardhat";
import { ConsentReceipt } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// Revoking consent advances the user's signature nonce, so no signed consent the user handed out
// earlier can be submitted afterwards; a signature made after the revocation still works.
// revokeConsentForPurpose revokes every live entry of the caller for one purpose in one call.
describe("ConsentReceipt: revocation cancels outstanding signed consents", function () {
  let consent: ConsentReceipt;
  let alice: SignerWithAddress;
  let relayer: SignerWithAddress;

  async function sign(signer: SignerWithAddress, purpose: string, nonce: bigint, deadline: number) {
    const domain = {
      name: "ConsentReceipt",
      version: "1",
      chainId: (await ethers.provider.getNetwork()).chainId,
      verifyingContract: await consent.getAddress(),
    };
    const types = {
      Consent: [
        { name: "user", type: "address" },
        { name: "purpose", type: "string" },
        { name: "expiryTime", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    };
    const value = { user: signer.address, purpose, expiryTime: 0, nonce, deadline };
    return ethers.Signature.from(await signer.signTypedData(domain, types, value));
  }

  async function deadline() {
    return (await ethers.provider.getBlock("latest"))!.timestamp + 3600;
  }

  beforeEach(async function () {
    [, alice, relayer] = await ethers.getSigners();
    consent = await (await ethers.getContractFactory("ConsentReceipt")).deploy();
  });

  it("a signature handed out before a revocation cannot restore the consent after it", async function () {
    const d = await deadline();
    const held = await sign(alice, "research", 0n, d);
    await consent.connect(alice)["giveConsent(string)"]("research");
    await consent.connect(alice).revokeConsent(0);
    expect(await consent.getNonce(alice.address)).to.equal(1);

    await expect(consent.connect(relayer).giveConsentBySig(alice.address, "research", 0, d, held.v, held.r, held.s))
      .to.be.revertedWith("Invalid signature");
    expect(await consent.getConsentStatus(alice.address, "research")).to.equal(false);
  });

  it("a signed consent given after the revocation still works", async function () {
    await consent.connect(alice)["giveConsent(string)"]("research");
    await consent.connect(alice).revokeConsent(0);
    const d = await deadline();
    const fresh = await sign(alice, "research", await consent.getNonce(alice.address), d);
    await consent.connect(relayer).giveConsentBySig(alice.address, "research", 0, d, fresh.v, fresh.r, fresh.s);
    expect(await consent.getConsentStatus(alice.address, "research")).to.equal(true);
  });

  it("revokeConsentForPurpose revokes every live entry for the purpose and only that purpose", async function () {
    await consent.connect(alice)["giveConsent(string)"]("research");
    await consent.connect(alice)["giveConsent(string)"]("billing");
    await consent.connect(alice)["giveConsent(string)"]("research");
    await consent.connect(alice).revokeConsent(0);

    await expect(consent.connect(alice).revokeConsentForPurpose("research"))
      .to.emit(consent, "ConsentRevoked");
    expect(await consent.getConsentStatus(alice.address, "research")).to.equal(false);
    expect(await consent.getConsentStatus(alice.address, "billing")).to.equal(true);
    const entries = await consent.getUserConsents(alice.address);
    expect(entries.map((e) => e.isValid)).to.deep.equal([false, true, false]);
  });

  it("revokeConsentForPurpose also cancels a held signature", async function () {
    const d = await deadline();
    const held = await sign(alice, "research", 0n, d);
    await consent.connect(alice)["giveConsent(string)"]("research");
    await consent.connect(alice).revokeConsentForPurpose("research");
    await expect(consent.connect(relayer).giveConsentBySig(alice.address, "research", 0, d, held.v, held.r, held.s))
      .to.be.revertedWith("Invalid signature");
  });
});
