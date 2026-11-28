import { expect } from "chai";
import { ethers } from "hardhat";
import { ConsentReceipt, DataProvenance, IntegratedConsentProvenanceSystem } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// Status rule: Deleted is final for everyone, and a Restricted status set by an
// operator can be lifted only by an operator.
describe("Record status rule", function () {
  let dataProvenance: DataProvenance;
  let owner: SignerWithAddress;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;
  let operator: SignerWithAddress;

  const ACTIVE = 0;
  const RESTRICTED = 1;
  const DELETED = 2;

  const DATA_HASH_1 = ethers.keccak256(ethers.toUtf8Bytes("data1"));
  const DATA_HASH_2 = ethers.keccak256(ethers.toUtf8Bytes("data2"));
  const DATA_HASH_3 = ethers.keccak256(ethers.toUtf8Bytes("data3"));
  const STORAGE_REF = ethers.keccak256(ethers.toUtf8Bytes("swarm_ref"));

  beforeEach(async function () {
    [owner, user1, user2, operator] = await ethers.getSigners();
    dataProvenance = await (await ethers.getContractFactory("DataProvenance")).deploy();
    await dataProvenance.connect(owner).grantRole(await dataProvenance.OPERATOR_ROLE(), operator.address);
    await dataProvenance.connect(user1).registerData(DATA_HASH_1, "personal");
  });

  describe("Deleted is final", function () {
    it("the owner cannot move a Deleted record to any other status", async function () {
      await dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, DELETED);
      for (const next of [ACTIVE, RESTRICTED]) {
        await expect(dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, next))
          .to.be.revertedWith("Data is deleted");
      }
      expect((await dataProvenance.getDataRecord(DATA_HASH_1)).status).to.equal(DELETED);
    });

    it("an operator cannot move a Deleted record to any other status", async function () {
      await dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, DELETED);
      for (const next of [ACTIVE, RESTRICTED]) {
        await expect(dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_1, next))
          .to.be.revertedWith("Data is deleted");
      }
    });

    it("the owner cannot undo a deletion an operator made", async function () {
      await dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_1, DELETED);
      await expect(dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, ACTIVE))
        .to.be.revertedWith("Data is deleted");
    });

    it("the batch call cannot move a Deleted record either", async function () {
      await dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, DELETED);
      await expect(dataProvenance.connect(user1).batchSetDataStatus([DATA_HASH_1], [ACTIVE]))
        .to.be.revertedWith("Data is deleted");
    });

    it("a Deleted record cannot be transformed, merged or given a storage reference", async function () {
      await dataProvenance.connect(user1).registerData(DATA_HASH_2, "personal");
      await dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, DELETED);

      await expect(dataProvenance.connect(user1).recordTransformation(DATA_HASH_1, DATA_HASH_3, "copy"))
        .to.be.revertedWith("Data is not active");
      await expect(
        dataProvenance.connect(user1).recordMergeTransformation([DATA_HASH_1, DATA_HASH_2], DATA_HASH_3, "join", "merged")
      ).to.be.revertedWith("Source data is not active");
      await expect(dataProvenance.connect(user1).setStorageRef(DATA_HASH_1, STORAGE_REF))
        .to.be.revertedWith("Data is deleted");
      expect(await dataProvenance.getDataHashByStorageRef(STORAGE_REF)).to.equal(ethers.ZeroHash);
    });

    it("the purpose restriction cascade leaves a Deleted record Deleted", async function () {
      const consentReceipt: ConsentReceipt = await (await ethers.getContractFactory("ConsentReceipt")).deploy();
      const integratedSystem: IntegratedConsentProvenanceSystem = await (
        await ethers.getContractFactory("IntegratedConsentProvenanceSystem")
      ).deploy(await consentReceipt.getAddress(), await dataProvenance.getAddress());

      await consentReceipt.connect(user2)["giveConsent(string)"]("analytics");
      await integratedSystem.connect(user2).registerDataWithConsent(DATA_HASH_2, "personal", "analytics");
      await dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_2, DELETED);
      await consentReceipt.connect(user2).revokeConsent(0);

      await integratedSystem.connect(user2).restrictDataForPurpose("analytics");

      expect((await dataProvenance.getDataRecord(DATA_HASH_2)).status).to.equal(DELETED);
    });
  });

  describe("Who may lift a restriction", function () {
    it("the owner cannot lift a restriction an operator set", async function () {
      await dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_1, RESTRICTED);
      await expect(dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, ACTIVE))
        .to.be.revertedWith("Restricted by operator");
      await expect(dataProvenance.connect(user1).recordTransformation(DATA_HASH_1, DATA_HASH_2, "copy"))
        .to.be.revertedWith("Data is not active");
    });

    it("an operator can lift a restriction an operator set", async function () {
      await dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_1, RESTRICTED);
      await expect(dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_1, ACTIVE))
        .to.emit(dataProvenance, "DataStatusChanged")
        .withArgs(DATA_HASH_1, RESTRICTED, ACTIVE);
    });

    it("the owner can lift a restriction the owner set", async function () {
      await dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, RESTRICTED);
      await expect(dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, ACTIVE))
        .to.emit(dataProvenance, "DataStatusChanged")
        .withArgs(DATA_HASH_1, RESTRICTED, ACTIVE);
    });

    it("after an operator lifts its restriction, a new owner restriction is the owner's to lift", async function () {
      await dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_1, RESTRICTED);
      await dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_1, ACTIVE);
      await dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, RESTRICTED);
      await expect(dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, ACTIVE))
        .to.emit(dataProvenance, "DataStatusChanged");
    });

    it("the owner can still delete a record an operator restricted", async function () {
      await dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_1, RESTRICTED);
      await expect(dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, DELETED))
        .to.emit(dataProvenance, "DataStatusChanged")
        .withArgs(DATA_HASH_1, RESTRICTED, DELETED);
    });
  });
});
