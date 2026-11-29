import { expect } from "chai";
import { ethers } from "hardhat";
import { ConsentReceipt, DataProvenance, IntegratedConsentProvenanceSystem } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// The coordinator stays the registry owner of records registered through it and records the
// registrant of each hash. Only the registrant may transform or merge such a record through the
// coordinator, and only while the registrant consents to the purpose stored with the record.
// The registrant can take registry ownership: the coordinator proposes, the registrant accepts.
describe("Coordinator: only the registrant transforms or merges", function () {
  let consent: ConsentReceipt;
  let registry: DataProvenance;
  let integrated: IntegratedConsentProvenanceSystem;
  let alice: SignerWithAddress;
  let bob: SignerWithAddress;
  let carol: SignerWithAddress;

  const H = (s: string) => ethers.keccak256(ethers.toUtf8Bytes(s));

  beforeEach(async function () {
    [, alice, bob, carol] = await ethers.getSigners();
    consent = await (await ethers.getContractFactory("ConsentReceipt")).deploy();
    registry = await (await ethers.getContractFactory("DataProvenance")).deploy();
    integrated = await (await ethers.getContractFactory("IntegratedConsentProvenanceSystem")).deploy(
      await consent.getAddress(), await registry.getAddress());
    await consent.connect(alice)["giveConsent(string)"]("research");
    await integrated.connect(alice)["registerDataWithConsent(bytes32,string,string)"](H("alice-data"), "dataset", "research");
  });

  it("records the registrant of each hash, and the coordinator stays the registry owner", async function () {
    expect(await integrated.dataRegistrant(H("alice-data"))).to.equal(alice.address);
    expect((await registry.getDataRecord(H("alice-data"))).owner).to.equal(await integrated.getAddress());
    await integrated.connect(alice).transformDataWithConsent(H("alice-data"), H("alice-v2"), "cleaned", "research");
    expect(await integrated.dataRegistrant(H("alice-v2"))).to.equal(alice.address);
  });

  it("another account with consent of its own cannot transform the registrant's record", async function () {
    await consent.connect(bob)["giveConsent(string)"]("advertising");
    await expect(
      integrated.connect(bob).transformDataWithConsent(H("alice-data"), H("bob-derived"), "resold", "advertising")
    ).to.be.revertedWith("Not the registrant");
    expect((await registry.getTransformationLinks(H("alice-data"))).length).to.equal(0);
  });

  it("another account cannot merge other users' records", async function () {
    await consent.connect(bob)["giveConsent(string)"]("research");
    await integrated.connect(bob)["registerDataWithConsent(bytes32,string,string)"](H("bob-data"), "dataset", "research");
    await consent.connect(carol)["giveConsent(string)"]("anything");
    await expect(
      integrated.connect(carol).mergeDataWithConsent([H("alice-data"), H("bob-data")], H("carol-merged"), "merged", "dataset", "anything")
    ).to.be.revertedWith("Not the registrant");
    // Bob cannot merge Alice's record with his own either.
    await expect(
      integrated.connect(bob).mergeDataWithConsent([H("bob-data"), H("alice-data")], H("bob-merged"), "merged", "dataset", "research")
    ).to.be.revertedWith("Not the registrant");
  });

  it("another account cannot use up the registrant's transformation slots", async function () {
    await consent.connect(bob)["giveConsent(string)"]("x");
    await expect(
      integrated.connect(bob).transformDataWithConsent(H("alice-data"), H("junk-0"), "junk", "x")
    ).to.be.revertedWith("Not the registrant");
    await integrated.connect(alice).transformDataWithConsent(H("alice-data"), H("alice-v2"), "cleaned", "research");
  });

  it("the registrant cannot transform or merge once it no longer consents to the record's stored purpose", async function () {
    await consent.connect(alice)["giveConsent(string)"]("marketing");
    await integrated.connect(alice)["registerDataWithConsent(bytes32,string,string)"](H("alice-data-2"), "dataset", "research");
    await consent.connect(alice).revokeConsent(0);
    await expect(
      integrated.connect(alice).transformDataWithConsent(H("alice-data"), H("alice-v2"), "cleaned", "marketing")
    ).to.be.revertedWith("No valid consent for the record's purpose");
    await expect(
      integrated.connect(alice).mergeDataWithConsent([H("alice-data"), H("alice-data-2")], H("alice-merged"), "merged", "dataset", "marketing")
    ).to.be.revertedWith("No valid consent for the record's purpose");
  });

  it("the registrant can take registry ownership: the coordinator proposes, the registrant accepts", async function () {
    await expect(integrated.connect(bob).proposeOwnershipToRegistrant(H("alice-data"))).to.be.revertedWith("Not the registrant");
    await integrated.connect(alice).proposeOwnershipToRegistrant(H("alice-data"));
    expect(await registry.pendingDataOwner(H("alice-data"))).to.equal(alice.address);
    await registry.connect(alice).acceptDataOwnershipTransfer(H("alice-data"));
    expect((await registry.getDataRecord(H("alice-data"))).owner).to.equal(alice.address);
    // Now the registrant acts on the record directly.
    await registry.connect(alice).recordTransformation(H("alice-data"), H("alice-v2"), "cleaned");
  });
});
