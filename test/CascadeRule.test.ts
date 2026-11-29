import { expect } from "chai";
import { ethers } from "hardhat";
import { ConsentReceipt, DataProvenance, IntegratedConsentProvenanceSystem } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// The restriction cascade after a revocation reports how many records it restricted and how many
// it could not restrict (left Active), never counts a skipped record as restricted, and has a
// paged form (offset, limit) so that a long list never makes the call impossible.
describe("Coordinator: the restriction cascade reports what it could not restrict", function () {
  let consent: ConsentReceipt;
  let registry: DataProvenance;
  let integrated: IntegratedConsentProvenanceSystem;
  let admin: SignerWithAddress;
  let alice: SignerWithAddress;
  let bob: SignerWithAddress;
  let operator: SignerWithAddress;

  const H = (s: string) => ethers.keccak256(ethers.toUtf8Bytes(s));
  const ACTIVE = 0n, RESTRICTED = 1n, DELETED = 2n;

  beforeEach(async function () {
    [admin, alice, bob, operator] = await ethers.getSigners();
    consent = await (await ethers.getContractFactory("ConsentReceipt")).deploy();
    registry = await (await ethers.getContractFactory("DataProvenance")).deploy();
    integrated = await (await ethers.getContractFactory("IntegratedConsentProvenanceSystem")).deploy(
      await consent.getAddress(), await registry.getAddress());
    await consent.connect(alice)["giveConsent(string)"]("research");
  });

  it("a record registered for the user by a delegate stays Active and is reported as not restricted", async function () {
    await registry.connect(alice).setDelegate(bob.address, true);
    await registry.connect(alice).setDelegate(await integrated.getAddress(), true);
    await integrated.connect(bob)["registerDataForWithConsent(bytes32,string,string,address)"](
      H("alice-delegated"), "dataset", "research", alice.address);
    await integrated.connect(alice)["registerDataWithConsent(bytes32,string,string)"](H("alice-own"), "dataset", "research");

    await consent.connect(alice).revokeConsent(0);
    await expect(integrated.connect(alice).restrictDataForPurpose("research"))
      .to.emit(integrated, "ConsentRevokedWithDataRestriction")
      .withArgs(alice.address, 0, 1, 1);
    expect((await registry.getDataRecord(H("alice-delegated"))).status).to.equal(ACTIVE);
    expect((await registry.getDataRecord(H("alice-own"))).status).to.equal(RESTRICTED);
  });

  it("a Deleted record is left Deleted and not counted as restricted", async function () {
    await registry.connect(admin).grantRole(await registry.OPERATOR_ROLE(), operator.address);
    await integrated.connect(alice)["registerDataWithConsent(bytes32,string,string)"](H("alice-data"), "dataset", "research");
    await registry.connect(operator).operatorSetDataStatus(H("alice-data"), DELETED);

    await consent.connect(alice).revokeConsent(0);
    await expect(integrated.connect(alice).restrictDataForPurpose("research"))
      .to.emit(integrated, "ConsentRevokedWithDataRestriction")
      .withArgs(alice.address, 0, 0, 0);
    expect((await registry.getDataRecord(H("alice-data"))).status).to.equal(DELETED);
  });

  it("the paged form covers the whole list across calls, with truthful counts per call", async function () {
    for (const name of ["a", "b", "c"]) {
      await integrated.connect(alice)["registerDataWithConsent(bytes32,string,string)"](H(name), "dataset", "research");
    }
    expect(await integrated.getUserRegisteredDataCount(alice.address)).to.equal(3);
    await consent.connect(alice).revokeConsent(0);

    await expect(integrated.connect(alice).restrictDataForPurposePaged("research", 0, 2))
      .to.emit(integrated, "ConsentRevokedWithDataRestriction")
      .withArgs(alice.address, 0, 2, 0);
    expect((await registry.getDataRecord(H("c"))).status).to.equal(ACTIVE);

    await expect(integrated.connect(alice).restrictDataForPurposePaged("research", 2, 2))
      .to.emit(integrated, "ConsentRevokedWithDataRestriction")
      .withArgs(alice.address, 0, 1, 0);
    for (const name of ["a", "b", "c"]) {
      expect((await registry.getDataRecord(H(name))).status).to.equal(RESTRICTED);
    }

    await expect(integrated.connect(alice).restrictDataForPurposePaged("research", 3, 2))
      .to.emit(integrated, "ConsentRevokedWithDataRestriction")
      .withArgs(alice.address, 0, 0, 0);
  });

  it("the paged form also refuses while consent is still valid", async function () {
    await expect(integrated.connect(alice).restrictDataForPurposePaged("research", 0, 10))
      .to.be.revertedWith("Consent still valid");
  });
});
