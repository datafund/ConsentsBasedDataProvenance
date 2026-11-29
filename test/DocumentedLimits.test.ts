import { expect } from "chai";
import * as fs from "fs";
import * as path from "path";

// The README and the NatSpec state plainly what the contracts do not prove, and the README's
// API and deletion and consent claims describe what the contracts do.
describe("Documented limits", function () {
  const root = path.join(__dirname, "..");
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf-8");
  const provenance = fs.readFileSync(path.join(root, "contracts", "DataProvenance.sol"), "utf-8");

  it("says a data hash and a storage reference belong to whoever registers them first", function () {
    expect(readme).to.include("A data hash and a storage reference belong to whoever registers them first");
    expect(readme).to.include("Registration is not proof of authorship");
    expect(provenance).to.include("A data hash and a storage reference belong to whoever registers them first");
    expect(provenance).to.include("Registration is not proof of authorship");
  });

  it("says access records are self-declared, capped at 1,000, and not evidence of who accessed data", function () {
    expect(readme).to.include("Access records are self-declared");
    expect(readme).to.include("capped at 1,000 addresses per record");
    expect(readme).to.include("not evidence of who accessed the data");
    expect(provenance).to.include("Self-declared: any address can record an access");
    expect(provenance).to.include("is not evidence of");
  });

  it("lists the two-step ownership transfer and admin hand-over, not the removed one-step transfer", function () {
    expect(readme).to.not.include("transferDataOwnership(");
    for (const fn of [
      "proposeDataOwnershipTransfer(", "acceptDataOwnershipTransfer(", "cancelDataOwnershipTransfer(",
      "pendingDataOwner(", "proposeAdmin(", "acceptAdmin(", "pendingAdmin(",
    ]) {
      expect(readme).to.include(fn);
    }
  });

  it("makes no deletion or consent claim the contracts do not meet", function () {
    for (const claim of [
      "GDPR-compliant data deletion",
      "GDPR right-to-erasure",
      "Marked for deletion",
      "Enforces consent verification before all data operations",
      "Coordinator enforcing consent before data operations",
      "Immutable audit trail for all consent and data operations",
    ]) {
      expect(readme).to.not.include(claim);
    }
    expect(readme).to.include("marks the registry record Deleted in the same call");
    expect(readme).to.include("`Deleted`: Final.");
  });
});
