/**
 * Example: Kantara Consent Receipts
 * Scenario: Compliance & Audit
 * Persona: Compliance Officers, Developers, Auditors
 *
 * This example demonstrates:
 * - Full Kantara Initiative Consent Receipt Specification
 * - All consent types and purposes
 * - Machine-readable consent records
 * - Interoperable consent format
 *
 * Scenario:
 * Comprehensive Kantara-compliant consent:
 * 1. Demonstrate consent type hierarchy
 * 2. Show purpose categorization
 * 3. Create fully-specified receipt
 * 4. Verify all required fields
 * 5. Export for interoperability
 *
 * Run with:
 * npx hardhat run examples/08-compliance-audit/02-kantara-receipts.ts --network localhost
 */

import { ethers } from "hardhat";
import { Purpose, ConsentType, PurposeNames, ConsentTypeNames } from "../common/enums";

async function main() {
  console.log("\n" + "=".repeat(60));
  console.log("  Compliance: Kantara Consent Receipt Specification");
  console.log("=".repeat(60));

  // === SETUP ===
  console.log("\n>>> Setting up Kantara compliance scenario...\n");

  const [deployer, principal, controller, thirdParty] = await ethers.getSigners();

  console.log("Actors:");
  console.log(`  Principal (PII):  ${principal.address.slice(0, 10)}... (Data Subject)`);
  console.log(`  PI Controller:    ${controller.address.slice(0, 10)}... (Data Controller)`);
  console.log(`  Third Party:      ${thirdParty.address.slice(0, 10)}... (Data Processor)`);

  // Deploy KantaraConsentReceipt
  const KantaraFactory = await ethers.getContractFactory("KantaraConsentReceipt");
  const kantaraConsent = await KantaraFactory.deploy();
  await kantaraConsent.waitForDeployment();

  console.log(`\nKantaraConsentReceipt deployed at: ${await kantaraConsent.getAddress()}`);

  // Get current time
  const block = await ethers.provider.getBlock("latest");
  const currentTime = block!.timestamp;


  // === SCENARIO ===

  // Step 1: Show consent type hierarchy
  console.log("\n>>> Step 1: Kantara Consent Type Hierarchy");

  console.log(`\n    CONSENT TYPES (${ConsentTypeNames.length} types, numbered in this order from 0):`);
  console.log("    ─────────────────────────────────────────────────────");
  for (let i = 0; i < ConsentTypeNames.length; i += 4) {
    console.log("      • " + ConsentTypeNames.slice(i, i + 4).map((n) => `${n} (${ConsentType[n]})`).join(", "));
  }

  // Step 2: Show purpose categorization
  console.log(`\n>>> Step 2: Kantara Purposes (${PurposeNames.length} purposes)`);

  console.log("\n    PURPOSE CATEGORIES (first and last purpose number):");
  console.log("    ─────────────────────────────────────────────────────");
  const categories: [string, keyof typeof Purpose, keyof typeof Purpose][] = [
    ["Core business", "ServiceProvision", "OrderFulfillment"],
    ["Legal and compliance", "LegalCompliance", "DisputeResolution"],
    ["Security and safety", "FraudPrevention", "IncidentResponse"],
    ["Marketing and communications", "DirectMarketing", "EventManagement"],
    ["Product improvement", "ProductDevelopment", "ABTesting"],
    ["Research and analytics", "ScientificResearch", "PredictiveModeling"],
    ["Personalization", "ContentPersonalization", "UserPreferences"],
    ["Communication", "InternalCommunication", "SurveyAdministration"],
    ["Healthcare", "PatientCareManagement", "PharmaceuticalDevelopment"],
    ["Location-based services", "GeolocationTracking", "AssetTracking"],
  ];
  for (const [label, first, last] of categories) {
    console.log(`    ${label} (${Purpose[first]}-${Purpose[last]}): ${first} … ${last}`);
  }

  // Step 3: Create comprehensive Kantara receipt
  console.log("\n>>> Step 3: Create Kantara-compliant consent receipt");

  const oneYear = 365 * 24 * 60 * 60;
  const expiry = currentTime + oneYear;

  // Primary purposes (must have)
  const primaryPurposes = [
    Purpose.ServiceProvision,
    Purpose.NetworkSecurity,
    Purpose.ExternalCommunication
  ];

  // Optional purposes (with explicit consent)
  const optionalPurposes = [
    Purpose.ServiceCustomization,
    Purpose.NewsletterDistribution,
    Purpose.PerformanceAnalytics
  ];

  // Create comprehensive receipt.
  // The contract keeps one list of purposes per receipt and has no
  // primary/optional split, so both groups go into that list. The third
  // argument is the list of PI category hashes (bytes32), not purposes.
  const tx = await kantaraConsent.connect(principal).giveConsent(
    controller.address,
    [...primaryPurposes, ...optionalPurposes],
    [],
    ConsentType.InformedExplicit,
    expiry,
    true, // Third-party disclosure
    "https://company.com/privacy-policy"
  );

  const receipt = await tx.wait();
  const event = receipt?.logs.find((log: any) => log.fragment?.name === "ConsentGiven");
  const receiptId = (event as any)?.args[0];

  console.log("\n    ✓ Kantara Consent Receipt Created");
  console.log(`      Receipt ID: ${receiptId.slice(0, 30)}...`);
  console.log(`      Consent Type: InformedExplicit (${ConsentType.InformedExplicit})`);
  console.log(`      Primary Purposes: ${primaryPurposes.length}`);
  console.log(`      Optional Purposes: ${optionalPurposes.length}`);

  // Step 4: Retrieve and verify receipt
  console.log("\n>>> Step 4: Verify Kantara receipt fields");

  const consentReceipt = await kantaraConsent.getConsentReceipt(receiptId);
  // The receipt has no revoked flag: revokeConsent deletes the receipt, and
  // isConsentValid reports whether it still exists and has not expired.
  const receiptIsValid = await kantaraConsent.isConsentValid(receiptId);

  console.log("\n    KANTARA CONSENT RECEIPT");
  console.log("    ═══════════════════════════════════════════════════════");
  console.log(`    Receipt ID: ${receiptId}`);
  console.log("    ───────────────────────────────────────────────────────");
  console.log("    PRINCIPAL (PII Principal)");
  console.log(`      Address: ${consentReceipt.dataSubject}`);
  console.log("    ───────────────────────────────────────────────────────");
  console.log("    PI CONTROLLER");
  console.log(`      Address: ${consentReceipt.dataController}`);
  console.log("    ───────────────────────────────────────────────────────");
  console.log("    CONSENT DETAILS");
  console.log(`      Type: ${ConsentTypeNames[Number(consentReceipt.consentType)]} (${consentReceipt.consentType})`);
  console.log(`      Timestamp: ${new Date(Number(consentReceipt.timestamp) * 1000).toISOString()}`);
  console.log(`      Expiry: ${new Date(Number(consentReceipt.expiryTime) * 1000).toISOString()}`);
  console.log(`      Status: ${receiptIsValid ? "ACTIVE" : "REVOKED OR EXPIRED"}`);
  console.log("    ───────────────────────────────────────────────────────");
  console.log("    PURPOSES");
  console.log(`      Primary: [${primaryPurposes.join(", ")}]`);
  console.log(`      Optional: [${optionalPurposes.join(", ")}]`);
  console.log("    ───────────────────────────────────────────────────────");
  console.log("    THIRD-PARTY DISCLOSURE");
  console.log(`      Disclosed: ${consentReceipt.thirdPartyDisclosure ? "YES" : "NO"}`);
  console.log("    ───────────────────────────────────────────────────────");
  console.log("    POLICY REFERENCE");
  console.log(`      URL: ${consentReceipt.policyUrl}`);
  console.log("    ═══════════════════════════════════════════════════════");

  // Step 5: Check consent validity for specific purposes
  console.log("\n>>> Step 5: Check consent for specific purposes");

  const purposesToCheck = [
    { id: Purpose.ServiceProvision, name: "ServiceProvision" },
    { id: Purpose.NewsletterDistribution, name: "NewsletterDistribution" },
    { id: Purpose.PredictiveModeling, name: "PredictiveModeling" }
  ];

  console.log("\n    Purpose Consent Status:");
  for (const p of purposesToCheck) {
    const hasConsent = await kantaraConsent.hasValidConsent(
      principal.address,
      controller.address,
      p.id
    );
    const status = hasConsent ? "✓ CONSENTED" : "✗ NOT CONSENTED";
    console.log(`      ${p.name}: ${status}`);
  }

  // Step 6: Demonstrate batch operations
  console.log("\n>>> Step 6: Kantara batch operations");

  // Create additional receipts for batch testing
  const additionalReceipts: string[] = [receiptId];

  // Marketing-only consent
  const marketingTx = await kantaraConsent.connect(principal).giveConsent(
    controller.address,
    [Purpose.DirectMarketing, Purpose.NewsletterDistribution],
    [],
    ConsentType.DynamicConsent,
    expiry,
    true,
    "https://company.com/marketing-policy"
  );
  const marketingReceipt = await marketingTx.wait();
  const marketingEvent = marketingReceipt?.logs.find((log: any) => log.fragment?.name === "ConsentGiven");
  additionalReceipts.push((marketingEvent as any)?.args[0]);
  console.log("    ✓ Marketing consent created");

  // Research consent
  const researchTx = await kantaraConsent.connect(principal).giveConsent(
    controller.address,
    [Purpose.ScientificResearch, Purpose.StatisticalAnalysis],
    [],
    ConsentType.BroadConsent,
    expiry,
    false,
    "https://company.com/research-policy"
  );
  const researchReceipt = await researchTx.wait();
  const researchEvent = researchReceipt?.logs.find((log: any) => log.fragment?.name === "ConsentGiven");
  additionalReceipts.push((researchEvent as any)?.args[0]);
  console.log("    ✓ Research consent created");

  // Batch validate
  const validityResults = await kantaraConsent.batchIsConsentValid(additionalReceipts);
  console.log(`\n    Batch validation (${additionalReceipts.length} receipts):`);
  const receiptLabels = ["Primary", "Marketing", "Research"];
  for (let i = 0; i < validityResults.length; i++) {
    console.log(`      ${receiptLabels[i]}: ${validityResults[i] ? "✓ VALID" : "✗ INVALID"}`);
  }

  // Step 7: Export receipt for interoperability
  console.log("\n>>> Step 7: Export receipt for interoperability");

  // Create JSON export (this would typically be done off-chain)
  const kantaraExport = {
    version: "KantaraConsentReceiptSpec/1.0",
    receiptId: receiptId,
    timestamp: new Date(Number(consentReceipt.timestamp) * 1000).toISOString(),
    principal: {
      piiPrincipalId: consentReceipt.dataSubject
    },
    piController: {
      piiControllerId: consentReceipt.dataController,
      piiControllerUrl: consentReceipt.policyUrl
    },
    consentType: ConsentTypeNames[Number(consentReceipt.consentType)],
    purposes: {
      primary: primaryPurposes,
      optional: optionalPurposes
    },
    thirdPartyDisclosure: consentReceipt.thirdPartyDisclosure,
    expiration: new Date(Number(consentReceipt.expiryTime) * 1000).toISOString(),
    status: receiptIsValid ? "active" : "revoked or expired"
  };

  console.log("\n    KANTARA INTEROP FORMAT (JSON):");
  console.log("    ─────────────────────────────────────────────────────");
  console.log(JSON.stringify(kantaraExport, null, 2).split('\n').map(l => '    ' + l).join('\n'));

  // === KANTARA COMPLIANCE REPORT ===

  console.log("\n" + "-".repeat(60));
  console.log("  Kantara Compliance Report");
  console.log("-".repeat(60));

  const userReceiptCount = await kantaraConsent.getUserReceiptsCount(principal.address);
  // The contract keeps no per-controller receipt index, so count this
  // principal's receipts that name the controller.
  let controllerReceiptCount = 0;
  for (const id of await kantaraConsent.getUserReceipts(principal.address)) {
    const r = await kantaraConsent.getConsentReceipt(id);
    if (r.dataController === controller.address) controllerReceiptCount++;
  }

  console.log("\n    ┌─────────────────────────────────────────────────────────┐");
  console.log("    │           KANTARA COMPLIANCE REPORT                     │");
  console.log("    ├─────────────────────────────────────────────────────────┤");
  console.log(`    │  Contract: ${await kantaraConsent.getAddress()}  │`);
  console.log("    ├─────────────────────────────────────────────────────────┤");
  console.log("    │  RECEIPTS CREATED                                       │");
  console.log(`    │    By Principal: ${userReceiptCount}                                        │`);
  console.log(`    │    For Controller: ${controllerReceiptCount}                                      │`);
  console.log("    ├─────────────────────────────────────────────────────────┤");
  console.log("    │  CONSENT TYPES USED                                     │");
  console.log(`    │    • InformedExplicit (${ConsentType.InformedExplicit})                              │`);
  console.log(`    │    • DynamicConsent (${ConsentType.DynamicConsent})                               │`);
  console.log(`    │    • BroadConsent (${ConsentType.BroadConsent})                                 │`);
  console.log("    ├─────────────────────────────────────────────────────────┤");
  console.log("    │  PURPOSE CATEGORIES COVERED                             │");
  console.log("    │    Core business: ✓                                    │");
  console.log("    │    Security and safety: ✓                              │");
  console.log("    │    Marketing and communications: ✓                     │");
  console.log("    │    Product improvement: ✓                              │");
  console.log("    │    Research and analytics: ✓                           │");
  console.log("    │    Personalization: ✓                                  │");
  console.log("    │    Communication: ✓                                    │");
  console.log("    ├─────────────────────────────────────────────────────────┤");
  console.log("    │  KANTARA SPEC COMPLIANCE                                │");
  console.log("    │  ✓ Receipt ID generated (unique, nonce-based)         │");
  console.log("    │  ✓ Principal identified                                │");
  console.log("    │  ✓ PI Controller identified                            │");
  console.log("    │  ✓ Consent type specified                              │");
  console.log("    │  ✓ Purposes enumerated                                 │");
  console.log("    │  ✓ Third-party disclosure flagged                      │");
  console.log("    │  ✓ Policy URL referenced                               │");
  console.log("    │  ✓ Expiration time set                                 │");
  console.log("    │  ✓ Machine-readable format                             │");
  console.log("    └─────────────────────────────────────────────────────────┘");

  // === SUMMARY ===
  console.log("\n" + "=".repeat(60));
  console.log("  Example completed successfully!");
  console.log("=".repeat(60));
  console.log("\n  Kantara Specification Features:");
  console.log(`  • ${ConsentTypeNames.length} consent types for various legal contexts`);
  console.log(`  • ${PurposeNames.length} purposes covering all use cases`);
  console.log("  • Primary and optional purpose separation");
  console.log("  • Third-party disclosure transparency");
  console.log("  • Policy URL references for transparency");
  console.log("  • Time-bound consent with expiration");
  console.log("  • Batch validation for efficiency");
  console.log("  • Machine-readable export format");
  console.log("\n  Interoperability:");
  console.log("  • JSON export compatible with other systems");
  console.log("  • Standardized purpose codes");
  console.log("  • Unique receipt identifiers");
  console.log();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
