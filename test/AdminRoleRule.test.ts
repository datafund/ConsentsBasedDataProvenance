import { expect } from "chai";
import { ethers } from "hardhat";
import { DataProvenance } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// Admin rule: the last admin cannot renounce or be revoked, admin hand-over is
// two-step, and contractAdmin always names a current holder of the admin role.
describe("Admin role rule", function () {
  let dataProvenance: DataProvenance;
  let owner: SignerWithAddress;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;
  let ADMIN_ROLE: string;

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();
    dataProvenance = await (await ethers.getContractFactory("DataProvenance")).deploy();
    ADMIN_ROLE = await dataProvenance.ADMIN_ROLE();
  });

  describe("Last admin", function () {
    it("the last admin cannot renounce the admin role", async function () {
      await expect(dataProvenance.connect(owner).renounceRole(ADMIN_ROLE))
        .to.be.revertedWith("Cannot remove last admin");
      expect(await dataProvenance.getRoleMemberCount(ADMIN_ROLE)).to.equal(1);
      expect(await dataProvenance.hasRole(ADMIN_ROLE, owner.address)).to.be.true;
    });

    it("the last admin cannot be revoked", async function () {
      await expect(dataProvenance.connect(owner).revokeRole(ADMIN_ROLE, owner.address))
        .to.be.revertedWith("Cannot remove last admin");
      expect(await dataProvenance.getRoleMemberCount(ADMIN_ROLE)).to.equal(1);
    });

    it("an additional admin can still renounce or be revoked", async function () {
      await dataProvenance.connect(owner).grantRole(ADMIN_ROLE, user1.address);
      await dataProvenance.connect(user1).renounceRole(ADMIN_ROLE);
      expect(await dataProvenance.hasRole(ADMIN_ROLE, user1.address)).to.be.false;

      await dataProvenance.connect(owner).grantRole(ADMIN_ROLE, user1.address);
      await dataProvenance.connect(owner).revokeRole(ADMIN_ROLE, user1.address);
      expect(await dataProvenance.hasRole(ADMIN_ROLE, user1.address)).to.be.false;
    });
  });

  describe("contractAdmin names a current holder", function () {
    it("contractAdmin cannot renounce the admin role while other admins exist", async function () {
      await dataProvenance.connect(owner).grantRole(ADMIN_ROLE, user1.address);
      await expect(dataProvenance.connect(owner).renounceRole(ADMIN_ROLE))
        .to.be.revertedWith("Hand over contractAdmin first");
      expect(await dataProvenance.hasRole(ADMIN_ROLE, await dataProvenance.contractAdmin())).to.be.true;
    });

    it("another admin cannot revoke contractAdmin's admin role", async function () {
      await dataProvenance.connect(owner).grantRole(ADMIN_ROLE, user1.address);
      await expect(dataProvenance.connect(user1).revokeRole(ADMIN_ROLE, owner.address))
        .to.be.revertedWith("Hand over contractAdmin first");
      expect(await dataProvenance.hasRole(ADMIN_ROLE, await dataProvenance.contractAdmin())).to.be.true;
    });
  });

  describe("Two-step hand-over", function () {
    it("a proposal alone changes nothing; acceptance hands the admin seat over", async function () {
      await expect(dataProvenance.connect(owner).proposeAdmin(user1.address))
        .to.emit(dataProvenance, "AdminTransferProposed")
        .withArgs(owner.address, user1.address);
      expect(await dataProvenance.contractAdmin()).to.equal(owner.address);
      expect(await dataProvenance.hasRole(ADMIN_ROLE, user1.address)).to.be.false;
      expect(await dataProvenance.pendingAdmin()).to.equal(user1.address);

      await expect(dataProvenance.connect(user1).acceptAdmin())
        .to.emit(dataProvenance, "AdminTransferred")
        .withArgs(owner.address, user1.address);
      expect(await dataProvenance.contractAdmin()).to.equal(user1.address);
      expect(await dataProvenance.hasRole(ADMIN_ROLE, user1.address)).to.be.true;
      expect(await dataProvenance.hasRole(ADMIN_ROLE, owner.address)).to.be.false;
      expect(await dataProvenance.getRoleMemberCount(ADMIN_ROLE)).to.equal(1);
      expect(await dataProvenance.pendingAdmin()).to.equal(ethers.ZeroAddress);
    });

    it("only the proposed address can accept", async function () {
      await dataProvenance.connect(owner).proposeAdmin(user1.address);
      await expect(dataProvenance.connect(user2).acceptAdmin()).to.be.revertedWith("Not the proposed admin");
      await expect(dataProvenance.connect(owner).acceptAdmin()).to.be.revertedWith("Not the proposed admin");
    });

    it("nothing can be accepted without a proposal", async function () {
      await expect(dataProvenance.connect(user1).acceptAdmin()).to.be.revertedWith("Not the proposed admin");
    });

    it("only contractAdmin can propose, and proposing the zero address cancels", async function () {
      await dataProvenance.connect(owner).grantRole(ADMIN_ROLE, user1.address);
      await expect(dataProvenance.connect(user1).proposeAdmin(user2.address))
        .to.be.revertedWith("Not the contract admin");
      await expect(dataProvenance.connect(owner).proposeAdmin(owner.address))
        .to.be.revertedWith("Already the contract admin");

      await dataProvenance.connect(owner).proposeAdmin(user2.address);
      await dataProvenance.connect(owner).proposeAdmin(ethers.ZeroAddress);
      await expect(dataProvenance.connect(user2).acceptAdmin()).to.be.revertedWith("Not the proposed admin");
    });

    it("hand-over to an address that already holds the admin role keeps one entry for it", async function () {
      await dataProvenance.connect(owner).grantRole(ADMIN_ROLE, user1.address);
      await dataProvenance.connect(owner).proposeAdmin(user1.address);
      await dataProvenance.connect(user1).acceptAdmin();
      expect(await dataProvenance.contractAdmin()).to.equal(user1.address);
      expect(await dataProvenance.getRoleMemberCount(ADMIN_ROLE)).to.equal(1);
      expect(await dataProvenance.getRoleMember(ADMIN_ROLE, 0)).to.equal(user1.address);
    });
  });
});
