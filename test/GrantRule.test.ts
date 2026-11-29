import { expect } from "chai";
import { ethers } from "hardhat";
import { DataAccessControl, DataProvenance } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// Grant rule: a grant records who granted it and is valid only while that grantor still owns
// the record; the access check also requires the registry record to exist and be Active; a new
// grant is refused for a record that is not Active.
describe("Access grant rule", function () {
  let dataProvenance: DataProvenance;
  let accessControl: DataAccessControl;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;
  let grantee: SignerWithAddress;
  let operator: SignerWithAddress;

  const RESTRICTED = 1;
  const DELETED = 2;
  const READ = 1;
  const FULL = 3;

  const DATA_HASH_1 = ethers.keccak256(ethers.toUtf8Bytes("data1"));
  const UNREGISTERED = ethers.keccak256(ethers.toUtf8Bytes("never registered"));

  async function inThirtyDays(): Promise<number> {
    const block = await ethers.provider.getBlock("latest");
    return block!.timestamp + 86400 * 30;
  }

  beforeEach(async function () {
    let admin: SignerWithAddress;
    [admin, user1, user2, grantee, operator] = await ethers.getSigners();
    dataProvenance = await (await ethers.getContractFactory("DataProvenance")).deploy();
    accessControl = await (await ethers.getContractFactory("DataAccessControl")).deploy(await dataProvenance.getAddress());
    await dataProvenance.connect(admin).grantRole(await dataProvenance.OPERATOR_ROLE(), operator.address);
    await dataProvenance.connect(user1).registerData(DATA_HASH_1, "personal");
  });

  it("a grant records its grantor", async function () {
    await accessControl.connect(user1).grantAccess(DATA_HASH_1, grantee.address, READ, await inThirtyDays(), ethers.ZeroHash);
    expect((await accessControl.getAccessGrant(DATA_HASH_1, grantee.address)).grantor).to.equal(user1.address);
  });

  it("a grant stops being valid once its grantor no longer owns the record", async function () {
    await accessControl.connect(user1).grantAccess(DATA_HASH_1, grantee.address, FULL, await inThirtyDays(), ethers.ZeroHash);
    await dataProvenance.connect(user1).proposeDataOwnershipTransfer(DATA_HASH_1, user2.address);
    await dataProvenance.connect(user2).acceptDataOwnershipTransfer(DATA_HASH_1);

    expect(await accessControl.checkAccess(DATA_HASH_1, grantee.address, READ)).to.be.false;
    expect(await accessControl.isAccessValid(DATA_HASH_1, grantee.address)).to.be.false;
  });

  it("the new owner's own grant to the same grantee is valid", async function () {
    await accessControl.connect(user1).grantAccess(DATA_HASH_1, grantee.address, FULL, await inThirtyDays(), ethers.ZeroHash);
    await dataProvenance.connect(user1).proposeDataOwnershipTransfer(DATA_HASH_1, user2.address);
    await dataProvenance.connect(user2).acceptDataOwnershipTransfer(DATA_HASH_1);

    await accessControl.connect(user2).grantAccess(DATA_HASH_1, grantee.address, READ, await inThirtyDays(), ethers.ZeroHash);
    expect(await accessControl.checkAccess(DATA_HASH_1, grantee.address, READ)).to.be.true;
    expect(await accessControl.getDataGrantees(DATA_HASH_1)).to.deep.equal([grantee.address]);
  });

  it("the access check says no while the record is Restricted", async function () {
    await accessControl.connect(user1).grantAccess(DATA_HASH_1, grantee.address, READ, await inThirtyDays(), ethers.ZeroHash);
    await dataProvenance.connect(operator).operatorSetDataStatus(DATA_HASH_1, RESTRICTED);

    expect(await accessControl.checkAccess(DATA_HASH_1, grantee.address, READ)).to.be.false;
    expect(await accessControl.isAccessValid(DATA_HASH_1, grantee.address)).to.be.false;
  });

  it("the access check says no once the record is Deleted", async function () {
    await accessControl.connect(user1).grantAccess(DATA_HASH_1, grantee.address, READ, await inThirtyDays(), ethers.ZeroHash);
    await dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, DELETED);

    expect(await accessControl.checkAccess(DATA_HASH_1, grantee.address, READ)).to.be.false;
    expect(await accessControl.isAccessValid(DATA_HASH_1, grantee.address)).to.be.false;
  });

  it("the access check says no for a record that does not exist", async function () {
    expect(await accessControl.checkAccess(UNREGISTERED, grantee.address, READ)).to.be.false;
    expect(await accessControl.isAccessValid(UNREGISTERED, grantee.address)).to.be.false;
  });

  it("a new grant is refused for a record that is not Active", async function () {
    await dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, RESTRICTED);
    await expect(
      accessControl.connect(user1).grantAccess(DATA_HASH_1, grantee.address, READ, await inThirtyDays(), ethers.ZeroHash)
    ).to.be.revertedWith("Data is not active");

    await dataProvenance.connect(user1).setDataStatus(DATA_HASH_1, DELETED);
    await expect(
      accessControl.connect(user1).grantAccess(DATA_HASH_1, grantee.address, READ, await inThirtyDays(), ethers.ZeroHash)
    ).to.be.revertedWith("Data is not active");
  });
});
