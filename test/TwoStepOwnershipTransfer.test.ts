import { expect } from "chai";
import { ethers } from "hardhat";
import { DataProvenance } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// Transfer rule: the owner proposes, the new owner accepts, the owner can cancel.
// Only an Active record moves, and each user's record list holds current holdings once.
describe("Two-step ownership transfer", function () {
  let dataProvenance: DataProvenance;
  let owner: SignerWithAddress;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;
  let stranger: SignerWithAddress;
  let operator: SignerWithAddress;

  const RESTRICTED = 1;
  const DELETED = 2;

  const DATA_HASH_1 = ethers.keccak256(ethers.toUtf8Bytes("data1"));
  const DATA_HASH_2 = ethers.keccak256(ethers.toUtf8Bytes("data2"));

  beforeEach(async function () {
    [owner, user1, user2, stranger, operator] = await ethers.getSigners();
    dataProvenance = await (await ethers.getContractFactory("DataProvenance")).deploy();
    await dataProvenance.connect(owner).grantRole(await dataProvenance.OPERATOR_ROLE(), operator.address);
    await dataProvenance.connect(user1).registerData(DATA_HASH_1, "personal");
  });

  it("a proposal alone does not move the record; acceptance does", async function () {
    await expect(dataProvenance.connect(user1).proposeDataOwnershipTransfer(DATA_HASH_1, user2.address))
      .to.emit(dataProvenance, "DataOwnershipTransferProposed")
      .withArgs(DATA_HASH_1, user1.address, user2.address);
    expect((await dataProvenance.getDataRecord(DATA_HASH_1)).owner).to.equal(user1.address);
    expect(await dataProvenance.pendingDataOwner(DATA_HASH_1)).to.equal(user2.address);

    await expect(dataProvenance.connect(user2).acceptDataOwnershipTransfer(DATA_HASH_1))
      .to.emit(dataProvenance, "DataOwnershipTransferred")
      .withArgs(DATA_HASH_1, user1.address, user2.address);
    expect((await dataProvenance.getDataRecord(DATA_HASH_1)).owner).to.equal(user2.address);
    expect(await dataProvenance.pendingDataOwner(DATA_HASH_1)).to.equal(ethers.ZeroAddress);
  });

  it("only the proposed address can accept", async function () {
    await dataProvenance.connect(user1).proposeDataOwnershipTransfer(DATA_HASH_1, user2.address);
    await expect(dataProvenance.connect(stranger).acceptDataOwnershipTransfer(DATA_HASH_1))
      .to.be.revertedWith("Not the proposed owner");
    await expect(dataProvenance.connect(user1).acceptDataOwnershipTransfer(DATA_HASH_1))
      .to.be.revertedWith("Not the proposed owner");
  });

  it("nothing can be accepted without a proposal", async function () {
    await expect(dataProvenance.connect(user2).acceptDataOwnershipTransfer(DATA_HASH_1))
      .to.be.revertedWith("Not the proposed owner");
  });

  it("only the owner can propose, and not to zero or to itself", async function () {
    await expect(dataProvenance.connect(stranger).proposeDataOwnershipTransfer(DATA_HASH_1, stranger.address))
      .to.be.revertedWith("Not the owner");
    await expect(dataProvenance.connect(user1).proposeDataOwnershipTransfer(DATA_HASH_1, ethers.ZeroAddress))
      .to.be.revertedWith("Invalid new owner");
    await expect(dataProvenance.connect(user1).proposeDataOwnershipTransfer(DATA_HASH_1, user1.address))
      .to.be.revertedWith("Already the owner");
  });

  it("the owner can cancel a pending proposal, and only the owner", async function () {
    await dataProvenance.connect(user1).proposeDataOwnershipTransfer(DATA_HASH_1, user2.address);
    await expect(dataProvenance.connect(stranger).cancelDataOwnershipTransfer(DATA_HASH_1))
      .to.be.revertedWith("Not the owner");
    await expect(dataProvenance.connect(user1).cancelDataOwnershipTransfer(DATA_HASH_1))
      .to.emit(dataProvenance, "DataOwnershipTransferCancelled")
      .withArgs(DATA_HASH_1, user1.address, user2.address);
    await expect(dataProvenance.connect(user2).acceptDataOwnershipTransfer(DATA_HASH_1))
      .to.be.revertedWith("Not the proposed owner");
    await expect(dataProvenance.connect(user1).cancelDataOwnershipTransfer(DATA_HASH_1))
      .to.be.revertedWith("No pending transfer");
  });

  it("a record that is not Active cannot be proposed", async function () {
    await dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_1, RESTRICTED);
    await expect(dataProvenance.connect(user1).proposeDataOwnershipTransfer(DATA_HASH_1, user2.address))
      .to.be.revertedWith("Data is not active");

    await dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, DELETED);
    await expect(dataProvenance.connect(user1).proposeDataOwnershipTransfer(DATA_HASH_1, user2.address))
      .to.be.revertedWith("Data is not active");
  });

  it("a record that stopped being Active after the proposal cannot be accepted", async function () {
    await dataProvenance.connect(user1).proposeDataOwnershipTransfer(DATA_HASH_1, user2.address);
    await dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_1, RESTRICTED);
    await expect(dataProvenance.connect(user2).acceptDataOwnershipTransfer(DATA_HASH_1))
      .to.be.revertedWith("Data is not active");
    expect((await dataProvenance.getDataRecord(DATA_HASH_1)).owner).to.equal(user1.address);
  });

  it("on acceptance the record leaves the former owner's list and joins the new owner's once", async function () {
    await dataProvenance.connect(user1).registerData(DATA_HASH_2, "financial");
    for (let i = 0; i < 3; i++) {
      await dataProvenance.connect(user1).proposeDataOwnershipTransfer(DATA_HASH_1, user2.address);
      await dataProvenance.connect(user2).acceptDataOwnershipTransfer(DATA_HASH_1);
      expect(await dataProvenance.getUserDataRecords(user1.address)).to.deep.equal([DATA_HASH_2]);
      expect(await dataProvenance.getUserDataRecords(user2.address)).to.deep.equal([DATA_HASH_1]);

      await dataProvenance.connect(user2).proposeDataOwnershipTransfer(DATA_HASH_1, user1.address);
      await dataProvenance.connect(user1).acceptDataOwnershipTransfer(DATA_HASH_1);
      expect(await dataProvenance.getUserDataRecordsCount(user2.address)).to.equal(0);
      expect(await dataProvenance.getUserDataRecordsCount(user1.address)).to.equal(2);
    }
    const held = await dataProvenance.getUserDataRecords(user1.address);
    expect([...held].sort()).to.deep.equal([DATA_HASH_1, DATA_HASH_2].sort());
  });

  it("the direct one-step transfer no longer exists", async function () {
    expect((dataProvenance as any).transferDataOwnership).to.equal(undefined);
  });
});
