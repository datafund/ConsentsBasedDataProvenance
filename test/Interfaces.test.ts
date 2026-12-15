import { expect } from "chai";
import { artifacts, ethers } from "hardhat";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

// No contract inherits its interface, so the compiler does not compare them.
// These tests do: every declaration in an interface must match the contract.
describe("Interfaces", function () {
  const PAIRS: [string, string][] = [
    ["IDataProvenance", "DataProvenance"],
    ["IConsentReceipt", "ConsentReceipt"],
    ["IKantaraConsentReceipt", "KantaraConsentReceipt"],
  ];

  async function loadPair(interfaceName: string, contractName: string) {
    const declared = new ethers.Interface((await artifacts.readArtifact(interfaceName)).abi);
    const compiled = new ethers.Interface((await artifacts.readArtifact(contractName)).abi);
    return { declared, compiled };
  }

  for (const [interfaceName, contractName] of PAIRS) {
    describe(`${interfaceName} and ${contractName}`, function () {
      it("should declare only function selectors that the contract has", async function () {
        const { declared, compiled } = await loadPair(interfaceName, contractName);
        const missing: string[] = [];

        declared.forEachFunction((fragment) => {
          if (compiled.getFunction(fragment.selector) === null) {
            missing.push(`${fragment.selector} ${fragment.format("sighash")}`);
          }
        });

        expect(declared.fragments.length).to.be.greaterThan(0);
        expect(missing).to.deep.equal([]);
      });

      it("should declare only event topics that the contract has", async function () {
        const { declared, compiled } = await loadPair(interfaceName, contractName);
        const missing: string[] = [];

        declared.forEachEvent((fragment) => {
          if (compiled.getEvent(fragment.topicHash) === null) {
            missing.push(`${fragment.topicHash} ${fragment.format("sighash")}`);
          }
        });

        expect(missing).to.deep.equal([]);
      });

      // A selector or topic does not cover return types, the order of struct
      // fields, indexed flags or parameter names. The full signature does.
      it("should declare the same full signatures as the contract", async function () {
        const { declared, compiled } = await loadPair(interfaceName, contractName);
        const different: string[] = [];

        declared.forEachFunction((fragment) => {
          const actual = compiled.getFunction(fragment.selector);
          if (actual !== null && actual.format("full") !== fragment.format("full")) {
            different.push(`interface: ${fragment.format("full")} | contract: ${actual.format("full")}`);
          }
        });
        declared.forEachEvent((fragment) => {
          const actual = compiled.getEvent(fragment.topicHash);
          if (actual !== null && actual.format("full") !== fragment.format("full")) {
            different.push(`interface: ${fragment.format("full")} | contract: ${actual.format("full")}`);
          }
        });

        expect(different).to.deep.equal([]);
      });
    });
  }

  describe("calls through the interface type", function () {
    let user1: SignerWithAddress;
    let dataController: SignerWithAddress;

    beforeEach(async function () {
      [, user1, dataController] = await ethers.getSigners();
    });

    it("should read a DataProvenance record through IDataProvenance", async function () {
      const deployed = await (await ethers.getContractFactory("DataProvenance")).deploy();
      await deployed.waitForDeployment();
      const viaInterface = await ethers.getContractAt("IDataProvenance", await deployed.getAddress());

      const dataHash = ethers.keccak256(ethers.toUtf8Bytes("interface-data"));
      const storageRef = ethers.keccak256(ethers.toUtf8Bytes("interface-storage-ref"));
      const dataType = "interface-check-data-type";

      const tx = await viaInterface
        .connect(user1)
        ["registerData(bytes32,string,bytes32)"](dataHash, dataType, storageRef);
      const receipt = await tx.wait();
      const block = await ethers.provider.getBlock(receipt!.blockNumber);

      const record = await viaInterface.getDataRecord(dataHash);
      expect(record.dataHash).to.equal(dataHash);
      expect(record.owner).to.equal(user1.address);
      expect(record.timestamp).to.equal(block!.timestamp);
      expect(record.dataType).to.equal(dataType);
      expect(record.storageRef).to.equal(storageRef);
      expect(record.status).to.equal(0); // DataStatus.Active
    });

    it("should decode the ConsentReceipt ConsentRevoked event through IConsentReceipt", async function () {
      const deployed = await (await ethers.getContractFactory("ConsentReceipt")).deploy();
      await deployed.waitForDeployment();
      const viaInterface = await ethers.getContractAt("IConsentReceipt", await deployed.getAddress());

      await viaInterface.connect(user1)["giveConsent(string)"]("interface-check-purpose");

      const tx = await viaInterface.connect(user1).revokeConsent(0);
      const receipt = await tx.wait();
      const block = await ethers.provider.getBlock(receipt!.blockNumber);

      await expect(tx)
        .to.emit(viaInterface, "ConsentRevoked")
        .withArgs(user1.address, "interface-check-purpose", block!.timestamp);
    });

    describe("IKantaraConsentReceipt", function () {
      const expiryTime = Math.floor(Date.now() / 1000) + 86400 * 365;
      const piCategories = [ethers.keccak256(ethers.toUtf8Bytes("email"))];
      const policyUrl = "https://example.com/interface-check";

      async function giveConsentThroughInterface() {
        const deployed = await (await ethers.getContractFactory("KantaraConsentReceipt")).deploy();
        await deployed.waitForDeployment();
        const viaInterface = await ethers.getContractAt("IKantaraConsentReceipt", await deployed.getAddress());

        const tx = await viaInterface.connect(user1).giveConsent(
          dataController.address,
          [16, 27], // Purpose.DirectMarketing, Purpose.ScientificResearch
          piCategories,
          4, // ConsentType.ExplicitAffirmative
          expiryTime,
          true,
          policyUrl
        );
        const receipt = await tx.wait();
        const block = await ethers.provider.getBlock(receipt!.blockNumber);
        const [receiptId] = await viaInterface.getUserReceipts(user1.address);
        return { viaInterface, tx, block, receiptId };
      }

      it("should decode the KantaraConsentReceipt ConsentGiven event", async function () {
        const { viaInterface, tx, receiptId } = await giveConsentThroughInterface();

        await expect(tx)
          .to.emit(viaInterface, "ConsentGiven")
          .withArgs(receiptId, user1.address, dataController.address, expiryTime);
      });

      it("should read a KantaraConsentReceipt receipt", async function () {
        const { viaInterface, block, receiptId } = await giveConsentThroughInterface();

        const stored = await viaInterface.getConsentReceipt(receiptId);
        expect(stored.receiptId).to.equal(receiptId);
        expect(stored.timestamp).to.equal(block!.timestamp);
        expect(stored.dataSubject).to.equal(user1.address);
        expect(stored.dataController).to.equal(dataController.address);
        expect(stored.purposes).to.deep.equal([16n, 27n]);
        expect(stored.piCategories).to.deep.equal(piCategories);
        expect(stored.consentType).to.equal(4);
        expect(stored.expiryTime).to.equal(expiryTime);
        expect(stored.thirdPartyDisclosure).to.be.true;
        expect(stored.policyUrl).to.equal(policyUrl);
      });
    });
  });
});
