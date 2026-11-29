import { expect } from "chai";
import { ethers } from "hardhat";
import { ConsentReceipt, DataProvenance, IntegratedConsentProvenanceSystem } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// The coordinator's consent-checked access answer comes from the record's registrant, the record's
// registry status and the registrant's consent for the stored purpose. A caller's consent to
// itself is not enough for someone else's record. The access event names the real caller.
describe("Coordinator: consent-checked access follows the registrant's consent", function () {
  let consent: ConsentReceipt;
  let registry: DataProvenance;
  let integrated: IntegratedConsentProvenanceSystem;
  let admin: SignerWithAddress;
  let alice: SignerWithAddress;
  let bob: SignerWithAddress;
  let operator: SignerWithAddress;

  const H = (s: string) => ethers.keccak256(ethers.toUtf8Bytes(s));
  const RESTRICTED = 1;

  beforeEach(async function () {
    [admin, alice, bob, operator] = await ethers.getSigners();
    consent = await (await ethers.getContractFactory("ConsentReceipt")).deploy();
    registry = await (await ethers.getContractFactory("DataProvenance")).deploy();
    integrated = await (await ethers.getContractFactory("IntegratedConsentProvenanceSystem")).deploy(
      await consent.getAddress(), await registry.getAddress());
    await consent.connect(alice)["giveConsent(string)"]("research");
    await integrated.connect(alice)["registerDataWithConsent(bytes32,string,string)"](H("alice-data"), "dataset", "research");
  });

  it("a caller's consent to itself does not allow access after the registrant revoked", async function () {
    await consent.connect(alice).revokeConsent(0);
    await consent.connect(bob)["giveConsent(string)"]("research");
    expect(await integrated.isDataAccessAllowed(bob.address, H("alice-data"))).to.equal(false);
    await expect(integrated.connect(bob).accessDataWithConsent(H("alice-data"), "research"))
      .to.be.revertedWith("No valid consent for this purpose");
  });

  it("the answer is false for a record that is not Active, even while the registrant consents", async function () {
    await registry.connect(admin).grantRole(await registry.OPERATOR_ROLE(), operator.address);
    await registry.connect(operator).operatorSetDataStatus(H("alice-data"), RESTRICTED);
    await consent.connect(bob)["giveConsent(string)"]("research");
    expect(await integrated.isDataAccessAllowed(bob.address, H("alice-data"))).to.equal(false);
    expect(await integrated.isDataAccessAllowed(alice.address, H("alice-data"))).to.equal(false);
  });

  it("the answer comes from the registrant's consent for the stored purpose, not from the caller's", async function () {
    // Bob has no consent of his own; Alice, the registrant, consents to the stored purpose.
    expect(await integrated.isDataAccessAllowed(bob.address, H("alice-data"))).to.equal(true);
    await expect(integrated.connect(bob).accessDataWithConsent(H("alice-data"), "research"))
      .to.emit(integrated, "DataAccessedWithConsent")
      .withArgs(H("alice-data"), bob.address, "research");
  });

  it("a purpose other than the one stored with the record is refused", async function () {
    await consent.connect(bob)["giveConsent(string)"]("marketing");
    await expect(integrated.connect(bob).accessDataWithConsent(H("alice-data"), "marketing"))
      .to.be.revertedWith("No valid consent for this purpose");
  });

  it("a record not registered through the coordinator has no registrant and is refused", async function () {
    await registry.connect(alice)["registerData(bytes32,string)"](H("direct"), "dataset");
    await consent.connect(bob)["giveConsent(string)"]("research");
    expect(await integrated.isDataAccessAllowed(bob.address, H("direct"))).to.equal(false);
    await expect(integrated.connect(bob).accessDataWithConsent(H("direct"), "research"))
      .to.be.revertedWith("No valid consent for this purpose");
  });
});
