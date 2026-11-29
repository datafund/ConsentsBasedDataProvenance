import { expect } from "chai";
import hre, { ethers } from "hardhat";
import { DataDeletion, DataProvenance } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import ConsentSystemV3Module from "../ignition/modules/ConsentSystemV3";

// Deletion rule: completing a deletion marks the registry record Deleted in the same call, and a
// deletion proof can also be completed for a record the registry already shows as Deleted.
// Either order ends with both contracts agreeing.
describe("Deletion rule", function () {
  let dataProvenance: DataProvenance;
  let dataDeletion: DataDeletion;
  let admin: SignerWithAddress;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;
  let operator: SignerWithAddress;

  const DELETED = 2;
  const DATA_HASH_1 = ethers.keccak256(ethers.toUtf8Bytes("user_data"));
  const DATA_HASH_2 = ethers.keccak256(ethers.toUtf8Bytes("derived_data"));

  async function expectBothDeleted(dataHash: string) {
    expect((await dataProvenance.getDataRecord(dataHash)).status).to.equal(DELETED);
    const [deleted, proof] = await dataDeletion.verifyDeletion(dataHash);
    expect(deleted).to.be.true;
    expect(proof.requester).to.equal(user1.address);
    expect(await dataDeletion.isDataAccessible(dataHash)).to.be.false;
  }

  beforeEach(async function () {
    [admin, user1, user2, operator] = await ethers.getSigners();
    dataProvenance = await (await ethers.getContractFactory("DataProvenance")).deploy();
    dataDeletion = await (await ethers.getContractFactory("DataDeletion")).deploy(await dataProvenance.getAddress());
    const OPERATOR_ROLE = await dataProvenance.OPERATOR_ROLE();
    await dataProvenance.connect(admin).grantRole(OPERATOR_ROLE, await dataDeletion.getAddress());
    await dataProvenance.connect(admin).grantRole(OPERATOR_ROLE, operator.address);
    await dataProvenance.connect(user1).registerData(DATA_HASH_1, "personal");
  });

  it("completing a deletion marks the registry record Deleted in the same call", async function () {
    await expect(dataDeletion.connect(user1).requestDeletion(DATA_HASH_1, "GDPR request"))
      .to.emit(dataProvenance, "DataStatusChanged")
      .withArgs(DATA_HASH_1, 0, DELETED);
    await expectBothDeleted(DATA_HASH_1);
  });

  it("a record with a deletion proof can no longer be accessed or transformed", async function () {
    await dataDeletion.connect(user1).requestDeletion(DATA_HASH_1, "GDPR request");
    await expect(dataProvenance.connect(user2).recordAccess(DATA_HASH_1)).to.be.revertedWith("Data is not active");
    await expect(dataProvenance.connect(user1).recordTransformation(DATA_HASH_1, DATA_HASH_2, "copy"))
      .to.be.revertedWith("Data is not active");
  });

  it("a deletion proof can be completed for a record the owner already marked Deleted", async function () {
    await dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, DELETED);
    await expect(dataDeletion.connect(user1).requestDeletion(DATA_HASH_1, "GDPR request"))
      .to.emit(dataDeletion, "DeletionCompleted");
    await expectBothDeleted(DATA_HASH_1);
  });

  it("a deletion proof can be completed for a record an operator marked Deleted", async function () {
    await dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_1, DELETED);
    await expect(dataDeletion.connect(user1).requestDeletion(DATA_HASH_1, "GDPR request"))
      .to.emit(dataDeletion, "DeletionCompleted");
    await expectBothDeleted(DATA_HASH_1);
  });

  it("only the record's owner can complete a deletion, and only once", async function () {
    await expect(dataDeletion.connect(user2).requestDeletion(DATA_HASH_1, "not mine"))
      .to.be.revertedWith("Not the data owner");
    await dataDeletion.connect(user1).requestDeletion(DATA_HASH_1, "GDPR request");
    await expect(dataDeletion.connect(user1).requestDeletion(DATA_HASH_1, "again"))
      .to.be.revertedWith("Already deleted");
  });

  it("the current deployment module gives the deletion contract the operator role and no admin role", async function () {
    const deployed = await hre.ignition.deploy(ConsentSystemV3Module);
    const provenance = deployed.dataProvenance as unknown as DataProvenance;
    const deletion = deployed.dataDeletion as unknown as DataDeletion;
    const deletionAddress = await deletion.getAddress();

    expect(await provenance.hasRole(await provenance.OPERATOR_ROLE(), deletionAddress)).to.be.true;
    expect(await provenance.hasRole(await provenance.ADMIN_ROLE(), deletionAddress)).to.be.false;

    await provenance.connect(user1).registerData(DATA_HASH_1, "personal");
    await deletion.connect(user1).requestDeletion(DATA_HASH_1, "GDPR request");
    expect((await provenance.getDataRecord(DATA_HASH_1)).status).to.equal(DELETED);
  });
});
