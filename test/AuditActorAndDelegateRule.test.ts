import { expect } from "chai";
import { ethers } from "hardhat";
import { ConsentAuditLog, ConsentProxy } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// Audit entries name the authorised recorder that called recordAudit (msg.sender), not the
// account that signed the transaction. Granting a delegation again after revoking it does not
// list the pair twice.
describe("Audit log actor and delegate lists", function () {
  let auditLog: ConsentAuditLog;
  let proxy: ConsentProxy;
  let admin: SignerWithAddress;
  let user: SignerWithAddress;
  let delegate: SignerWithAddress;

  // A minimal forwarding contract: calldata = 32-byte target address, then the call to forward.
  // It calls the target with the rest of the calldata and bubbles up a revert.
  const FORWARDER_RUNTIME =
    "36602090038060206000376000600082600060006000355af16026573d600060003e3d6000fd5b00";

  async function deployForwarder(): Promise<string> {
    const initcode = "0x602880600b6000396000f3" + FORWARDER_RUNTIME;
    const tx = await admin.sendTransaction({ data: initcode });
    const receipt = await tx.wait();
    return receipt!.contractAddress!;
  }

  beforeEach(async function () {
    [admin, user, delegate] = await ethers.getSigners();
    auditLog = await (await ethers.getContractFactory("ConsentAuditLog")).deploy();
    proxy = await (await ethers.getContractFactory("ConsentProxy")).deploy();
  });

  it("an entry recorded by a contract recorder names that contract, not the transaction sender", async function () {
    const recorder = await deployForwarder();
    await auditLog.connect(admin).setAuthorizedRecorder(recorder, true);

    const subject = ethers.keccak256(ethers.toUtf8Bytes("subject"));
    const call = auditLog.interface.encodeFunctionData("recordAudit", [0, subject, ethers.ZeroHash, "via recorder"]);
    const data = ethers.AbiCoder.defaultAbiCoder().encode(["address"], [await auditLog.getAddress()]) + call.slice(2);
    await expect(user.sendTransaction({ to: recorder, data }))
      .to.emit(auditLog, "AuditRecorded")
      .withArgs(0, 0, recorder, subject);

    expect((await auditLog.getAuditEntry(0)).actor).to.equal(recorder);
    expect(await auditLog.getActorAuditCount(recorder)).to.equal(1);
    expect(await auditLog.getActorAuditCount(user.address)).to.equal(0);
  });

  it("granting a delegation again after revoking it lists the delegate once", async function () {
    const now = (await ethers.provider.getBlock("latest"))!.timestamp;
    await proxy.connect(user).grantDelegation(delegate.address, now + 3600, []);
    await proxy.connect(user).revokeDelegation(delegate.address);
    await proxy.connect(user).grantDelegation(delegate.address, now + 7200, []);

    expect(await proxy.getDelegates(user.address)).to.deep.equal([delegate.address]);
    expect(await proxy.getDelegators(delegate.address)).to.deep.equal([user.address]);
    expect(await proxy.isDelegationValid(user.address, delegate.address)).to.equal(true);
  });
});
