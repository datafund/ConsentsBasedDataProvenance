import { expect } from "chai";
import { ethers } from "hardhat";
import { ConsentReceipt, DataProvenance, IntegratedConsentProvenanceSystem } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// No record may exist at bytes32(0): it is the "not found" value of the
// storage-reference lookup. Every record-creating path refuses it.
describe("Zero hash is never a record", function () {
  let dataProvenance: DataProvenance;
  let consentReceipt: ConsentReceipt;
  let integratedSystem: IntegratedConsentProvenanceSystem;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;

  const DATA_HASH_1 = ethers.keccak256(ethers.toUtf8Bytes("data1"));
  const DATA_HASH_2 = ethers.keccak256(ethers.toUtf8Bytes("data2"));
  const STORAGE_REF = ethers.keccak256(ethers.toUtf8Bytes("swarm_ref"));

  beforeEach(async function () {
    [, user1, user2] = await ethers.getSigners();
    dataProvenance = await (await ethers.getContractFactory("DataProvenance")).deploy();
    consentReceipt = await (await ethers.getContractFactory("ConsentReceipt")).deploy();
    integratedSystem = await (await ethers.getContractFactory("IntegratedConsentProvenanceSystem")).deploy(
      await consentReceipt.getAddress(),
      await dataProvenance.getAddress()
    );
  });

  it("recordTransformation refuses the zero hash as the new record", async function () {
    await dataProvenance.connect(user1).registerData(DATA_HASH_1, "personal");
    await expect(
      dataProvenance.connect(user1).recordTransformation(DATA_HASH_1, ethers.ZeroHash, "anonymize")
    ).to.be.revertedWith("Invalid data hash");
    expect((await dataProvenance.getDataRecord(ethers.ZeroHash)).owner).to.equal(ethers.ZeroAddress);
  });

  it("recordMergeTransformation refuses the zero hash as the new record", async function () {
    await dataProvenance.connect(user1).registerData(DATA_HASH_1, "personal");
    await dataProvenance.connect(user1).registerData(DATA_HASH_2, "financial");
    await expect(
      dataProvenance.connect(user1).recordMergeTransformation([DATA_HASH_1, DATA_HASH_2], ethers.ZeroHash, "join", "merged")
    ).to.be.revertedWith("Invalid data hash");
    expect((await dataProvenance.getDataRecord(ethers.ZeroHash)).owner).to.equal(ethers.ZeroAddress);
  });

  it("the coordinator's transform and merge refuse the zero hash as the new record", async function () {
    await consentReceipt.connect(user1)["giveConsent(string)"]("research");
    await integratedSystem.connect(user1)["registerDataWithConsent(bytes32,string,string)"](DATA_HASH_1, "personal", "research");
    await integratedSystem.connect(user1)["registerDataWithConsent(bytes32,string,string)"](DATA_HASH_2, "personal", "research");
    await expect(
      integratedSystem.connect(user1).transformDataWithConsent(DATA_HASH_1, ethers.ZeroHash, "anonymize", "research")
    ).to.be.revertedWith("Invalid data hash");
    await expect(
      integratedSystem.connect(user1).mergeDataWithConsent([DATA_HASH_1, DATA_HASH_2], ethers.ZeroHash, "join", "merged", "research")
    ).to.be.revertedWith("Invalid data hash");
  });

  it("a storage reference cannot end up on two records through a zero-hash record", async function () {
    await dataProvenance.connect(user1).registerData(DATA_HASH_1, "personal");
    await expect(
      dataProvenance.connect(user1).recordTransformation(DATA_HASH_1, ethers.ZeroHash, "anonymize")
    ).to.be.revertedWith("Invalid data hash");
    await expect(
      dataProvenance.connect(user1).setStorageRef(ethers.ZeroHash, STORAGE_REF)
    ).to.be.revertedWith("Not the owner");

    await dataProvenance.connect(user2)["registerData(bytes32,string,bytes32)"](DATA_HASH_2, "financial", STORAGE_REF);
    expect(await dataProvenance.getDataHashByStorageRef(STORAGE_REF)).to.equal(DATA_HASH_2);
  });
});
