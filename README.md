# Consent-Based Data Provenance System

A comprehensive Ethereum smart contract system for managing user consent and data provenance on-chain. The system provides consent tracking, Kantara Initiative-compliant consent receipts, and complete data lineage management.

> **Testnet deployment:** The DataProvenance contract is currently deployed on Base Sepolia (testnet). The other contracts in this repository (ConsentReceipt, Kantara, etc.) are available for local development but not yet deployed on a public network.
## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Contract Documentation](#contract-documentation)
- [Usage Examples](#usage-examples)
- [Testing](#testing)
- [Security](#security)
- [API Reference](#api-reference)
- [License](#license)

## Features

- **Consent Management**: Give, revoke, and track user consent with expiration support
- **Kantara-Compliant Receipts**: Full implementation of Kantara Initiative consent receipt specification with 30+ consent types and 70+ purpose categories
- **Data Provenance**: Track data ownership and transformations using content hashes, plus self-declared access records (see [What the contracts do not prove](#what-the-contracts-do-not-prove))
- **EIP-712 Signatures**: Meta-transaction support for gasless consent operations
- **Role-Based Access Control**: Admin, Operator, and Auditor roles with granular permissions
- **Delegated Operations**: Authorize delegates to register data on behalf of users
- **Audit Logging**: Append-only log that authorized recorders write to. Each entry names the recorder that submitted it (`msg.sender`) as actor. No other contract in this repository writes to it, so it holds only the entries a recorder submits
- **Batch Operations**: Gas-efficient batch processing for multiple operations
- **Data Access Control**: Granular access levels (Read, Transform, Full) with time-limited grants. A grant counts only while the record is Active and the account that made the grant still owns it
- **Deletion Records**: The owner requests deletion and gets an on-chain proof record; the same call marks the registry record Deleted, which is final. The contracts erase nothing: the proof records the request and its time, not that any copy of the data was removed
- **Purpose Registry**: Standardized purpose definitions aligned with GDPR legal bases

## Architecture

The system consists of interconnected smart contracts organized in layers:

```
┌─────────────────────────────────────────────────────────────────┐
│                    Application Layer                             │
├─────────────────────────────────────────────────────────────────┤
│  IntegratedConsentProvenanceSystem                              │
│  (Coordinator linking consent verification with data operations)│
└─────────────────────────────────────────────────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
┌───────────────┐    ┌───────────────┐    ┌───────────────┐
│ConsentReceipt │    │DataProvenance │    │   Supporting  │
│    (Basic)    │    │  (Tracking)   │    │   Contracts   │
└───────────────┘    └───────────────┘    └───────────────┘
        │                     │                     │
        ▼                     ▼                     ▼
┌───────────────┐    ┌───────────────┐    ┌───────────────┐
│   Kantara     │    │DataAccessCtrl │    │ ConsentProxy  │
│ConsentReceipt │    │               │    │ (Delegation)  │
└───────────────┘    └───────────────┘    └───────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
┌───────────────┐  ┌───────────────┐  ┌───────────────┐
│ DataDeletion  │  │  AuditLog     │  │PurposeRegistry│
└───────────────┘  └───────────────┘  └───────────────┘
```

### Core Contracts

| Contract | Purpose |
|----------|---------|
| `ConsentReceipt` | Basic consent tracking with EIP-712 meta-transactions |
| `KantaraConsentReceipt` | Full Kantara Initiative-compliant consent receipts |
| `DataProvenance` | Data ownership, transformation, and access tracking with RBAC |
| `IntegratedConsentProvenanceSystem` | Coordinator that checks consent before the data operations it performs: the caller's for registration, the registrant's for access, transformation and merge (calls made directly to `DataProvenance` are not consent-checked) |

### Supporting Contracts

| Contract | Purpose |
|----------|---------|
| `DataAccessControl` | Granular access level management (Read/Transform/Full) |
| `ConsentProxy` | Purpose-scoped delegation with time limits |
| `ConsentAuditLog` | Append-only audit log written by authorized recorders (no other contract writes to it) |
| `DataDeletion` | Deletion requests with on-chain proof records; marks the registry record Deleted |
| `PurposeRegistry` | Standardized purpose definitions |

## Prerequisites

- Node.js >= 18.0.0
- npm >= 9.0.0
- Docker and Docker Compose (optional, for containerized development)

## Installation

### Using npm (Local Development)

```bash
# Clone the repository
git clone https://github.com/datafund/ConsentsBasedDataProvenance.git
cd ConsentsBasedDataProvenance

# Install dependencies
npm install

# Compile contracts
npm run compile
```

### Using Docker

```bash
# Start the Hardhat node
docker-compose up -d

# Compile contracts
docker-compose exec hardhat npx hardhat compile

# Run tests
docker-compose exec hardhat npx hardhat test
```

## Quick Start

### 1. Start a Local Node

```bash
# Using npm
npm run node

# Using Docker
docker-compose up
```

### 2. Deploy Contracts

```bash
# Using npm
npm run deploy:local

# Using Docker
docker-compose exec hardhat npx hardhat run scripts/deploy.ts --network localhost
```

### 3. Interact with Contracts

```typescript
import { ethers } from "hardhat";

// Get deployed contracts
const consentReceipt = await ethers.getContractAt("ConsentReceipt", CONSENT_ADDRESS);
const dataProvenance = await ethers.getContractAt("DataProvenance", PROVENANCE_ADDRESS);

// Give consent for a purpose
await consentReceipt.giveConsent("analytics");

// Register data with consent verification
const dataHash = ethers.keccak256(ethers.toUtf8Bytes("my-data"));
await integratedSystem.registerDataWithConsent(dataHash, "document", "analytics");
```

## Contract Documentation

### ConsentReceipt

Basic consent management with purpose-based tracking and EIP-712 signature support.

```solidity
// Give consent for a purpose
function giveConsent(string memory _purpose) public;
function giveConsent(string memory _purpose, uint256 _expiryTime) public;

// Give consent via meta-transaction (gasless)
function giveConsentBySig(
    address _user,
    string memory _purpose,
    uint256 _expiryTime,
    uint256 _deadline,
    uint8 _v, bytes32 _r, bytes32 _s
) public;

// Revoke consent (one entry, or every live entry for a purpose)
function revokeConsent(uint256 _index) public;
function revokeConsentForPurpose(string memory _purpose) public;

// Check consent status
function getConsentStatus(address _user, string memory _purpose) public view returns (bool);

// Batch operations
function batchGiveConsent(string[] memory _purposes, uint256[] memory _expiryTimes) public;
function batchRevokeConsent(uint256[] memory _indices) public;
```

`revokeConsent` revokes one consent entry. If the user gave consent for the same purpose more than once, `getConsentStatus` stays `true` while any other entry for that purpose is live; `revokeConsentForPurpose` revokes every live entry of the caller for one purpose in one call. Every revocation (`revokeConsent`, `batchRevokeConsent`, `revokeConsentForPurpose`) advances the user's signature nonce, so a signed consent handed out earlier and not yet submitted can no longer be submitted with `giveConsentBySig`. A new signature made with the current nonce (`getNonce`) after the revocation works.

### KantaraConsentReceipt

Full Kantara Initiative specification with 30 consent types and 70+ purpose categories.

```solidity
// Give comprehensive consent
function giveConsent(
    address _dataController,
    Purpose[] memory _purposes,
    bytes32[] memory _piCategories,
    ConsentType _consentType,
    uint256 _expiryTime,
    bool _thirdPartyDisclosure,
    string memory _policyUrl
) public returns (bytes32 receiptId);

// Check consent validity
function hasValidConsent(
    address _dataSubject,
    address _dataController,
    Purpose _purpose
) public view returns (bool);

// Revoke consent
function revokeConsent(bytes32 _receiptId) public;
```

**Consent Types Include:**
- `Express`, `Implicit`, `ThirdParty`, `Verbal`
- `ExplicitAffirmative`, `InformedExplicit`, `DoubleOptIn`
- `ParentalConsent`, `ProxyConsent`, `DynamicConsent`
- And 20+ more...

**Purpose Categories Include:**
- Service & Contract: `ServiceProvision`, `ContractFulfillment`, `CustomerSupport`
- Legal: `LegalCompliance`, `RegulatoryReporting`, `AuditingInternal`
- Marketing: `DirectMarketing`, `AdvertisingPersonalization`, `MarketResearch`
- And 60+ more...

### DataProvenance

Data lineage tracking with RBAC, delegated ownership, and bidirectional lineage traversal.

```solidity
// Register data (first come, first served; registration is not proof of authorship)
function registerData(bytes32 _dataHash, string memory _dataType) public;
function registerData(bytes32 _dataHash, string memory _dataType, bytes32 _storageRef) public;
function registerDataFor(bytes32 _dataHash, string memory _dataType, address _actualOwner) public;
function registerDataFor(bytes32 _dataHash, string memory _dataType, address _actualOwner, bytes32 _storageRef) public;

// Storage reference lookup (e.g. Swarm hash → content hash)
function getDataHashByStorageRef(bytes32 _storageRef) public view returns (bytes32);

// Set storage reference after registration (set-once, immutable after)
function setStorageRef(bytes32 _dataHash, bytes32 _storageRef) public;

// Record data transformation (single source → derived output)
function recordTransformation(
    bytes32 _originalDataHash,
    bytes32 _newDataHash,
    string memory _transformation
) public;

// Record merge/join transformation (multiple sources → single output)
function recordMergeTransformation(
    bytes32[] memory _sourceDataHashes,
    bytes32 _newDataHash,
    string memory _transformation,
    string memory _newDataType
) public;

// Lineage traversal
function getTransformationLinks(bytes32 _dataHash) public view returns (TransformationLink[] memory); // Forward: parent → children (with descriptions)
function getChildHashes(bytes32 _dataHash) public view returns (bytes32[] memory);                     // Forward: parent → children (hashes only)
function getTransformationParents(bytes32 _dataHash) public view returns (bytes32[] memory);           // Reverse: child → parents

// Record data access (self-declared: any address can call it for any Active record)
function recordAccess(bytes32 _dataHash) public;

// Ownership transfer, two steps: the owner proposes, the proposed owner accepts.
// Only an Active record can be proposed or accepted.
function proposeDataOwnershipTransfer(bytes32 _dataHash, address _newOwner) public; // Owner; replaces an earlier proposal
function cancelDataOwnershipTransfer(bytes32 _dataHash) public;                     // Owner
function acceptDataOwnershipTransfer(bytes32 _dataHash) public;                     // Proposed owner
function pendingDataOwner(bytes32 _dataHash) public view returns (address);

// Status
function setDataStatus(bytes32 _dataHash, DataStatus _newStatus) public; // Owner
function restrictedByOperator(bytes32 _dataHash) public view returns (bool);

// Delegation
function setDelegate(address _delegate, bool _authorized) public;

// RBAC
function grantRole(bytes32 role, address account) public;   // Admin only
function revokeRole(bytes32 role, address account) public;  // Admin only; the last admin cannot be revoked
function renounceRole(bytes32 role) public;                 // The last admin cannot renounce
function operatorSetDataStatus(bytes32 _dataHash, DataStatus _newStatus) public; // Operator role

// contractAdmin hand-over, two steps
function proposeAdmin(address newAdmin) public; // contractAdmin only; the zero address cancels
function acceptAdmin() public;                  // Proposed admin; the previous contractAdmin loses the admin role
function pendingAdmin() public view returns (address);

// Batch operations
function batchRegisterData(bytes32[] memory _dataHashes, string[] memory _dataTypes) public;
function batchRegisterData(bytes32[] memory _dataHashes, string[] memory _dataTypes, bytes32[] memory _storageRefs) public;
function batchRecordAccess(bytes32[] memory _dataHashes) public;
```

**Lineage Traversal:**

| Direction | Method | Returns |
|-----------|--------|---------|
| Forward (parent → children) | `getChildHashes(hash)` | `bytes32[]` of child hashes |
| Forward (with descriptions) | `getTransformationLinks(hash)` | `TransformationLink[]` (hash + description) |
| Reverse (child → parents) | `getTransformationParents(hash)` | `bytes32[]` — 1 element for transforms, N for merges, empty for roots |

**Data Statuses:**
- `Active`: Normal operational state. Only an Active record can be accessed, transformed, merged, transferred, or given a new access grant.
- `Restricted`: Not Active. A restriction an operator set can be lifted only by an operator; a restriction the owner set, the owner can lift.
- `Deleted`: Final. No status change leaves it, for the owner or an operator. A Deleted record cannot be transformed, merged, transferred, accessed, or given a storage reference. The data itself is not erased anywhere.

**Roles:**
- `ADMIN_ROLE`: Can grant/revoke roles. The last holder cannot renounce it or be revoked, and `contractAdmin` always names a current holder
- `OPERATOR_ROLE`: Can change data status for compliance (never out of Deleted). The `ConsentSystemV3` Ignition module grants it to `DataDeletion`, which uses it only to mark a record Deleted
- `AUDITOR_ROLE`: Read-only access for auditing

### IntegratedConsentProvenanceSystem

Checks consent in `ConsentReceipt` before each data operation it performs: the caller's (or the actual owner's) consent for a registration, and the registrant's consent for the record's stored purpose for access, transformation and merge. It does not guard `DataProvenance`: calls made directly to the registry are not consent-checked.

```solidity
// Consent-verified operations
function registerDataWithConsent(
    bytes32 _dataHash,
    string memory _dataType,
    string memory _consentPurpose
) public;

function registerDataWithConsent(
    bytes32 _dataHash,
    string memory _dataType,
    string memory _consentPurpose,
    bytes32 _storageRef
) public;

function registerDataForWithConsent(
    bytes32 _dataHash,
    string memory _dataType,
    string memory _consentPurpose,
    address _actualOwner
) public;

function registerDataForWithConsent(
    bytes32 _dataHash,
    string memory _dataType,
    string memory _consentPurpose,
    address _actualOwner,
    bytes32 _storageRef
) public;

function accessDataWithConsent(bytes32 _dataHash, string memory _consentPurpose) public;

function transformDataWithConsent(
    bytes32 _originalDataHash,
    bytes32 _newDataHash,
    string memory _transformation,
    string memory _consentPurpose
) public;

function mergeDataWithConsent(
    bytes32[] memory _sourceDataHashes,
    bytes32 _newDataHash,
    string memory _transformation,
    string memory _newDataType,
    string memory _consentPurpose
) public;

// Hand registry ownership to the registrant (the registrant then accepts in DataProvenance)
function proposeOwnershipToRegistrant(bytes32 _dataHash) public;
function dataRegistrant(bytes32 _dataHash) public view returns (address);

// Restrict data after consent revocation
function restrictDataForPurpose(string memory _consentPurpose) public;
function restrictDataForPurposePaged(string memory _consentPurpose, uint256 _offset, uint256 _limit) public;
function getUserRegisteredDataCount(address _user) public view returns (uint256);
```

What the coordinator does today:
- A record registered with `registerDataWithConsent`, `transformDataWithConsent`, or `mergeDataWithConsent` is owned in `DataProvenance` by the coordinator, not by the user. The coordinator records the registrant of each hash (`dataRegistrant`; for `registerDataForWithConsent`, the actual owner). While the coordinator owns the record, the user cannot transfer it, set its status, grant access to it through `DataAccessControl`, or request its deletion through `DataDeletion`.
- The registrant can take registry ownership of its record: `proposeOwnershipToRegistrant(dataHash)` makes the coordinator propose the registrant in `DataProvenance` (Active records only), and the registrant then calls `acceptDataOwnershipTransfer(dataHash)` there. After that the coordinator can no longer transform, merge or restrict the record.
- `transformDataWithConsent` and `mergeDataWithConsent` accept only the registrant of every source record, and only while that registrant has consent both for the purpose it names and for the purpose stored with each source record. The new record is registered to the caller under the named purpose.
- `accessDataWithConsent` and `isDataAccessAllowed` answer from the record's registrant, the record's registry status and the registrant's consent for the purpose stored with the record. The caller's own consent does not count: the answer is `true` for any caller while the registrant consents and the record is Active, and `false` for a record that was not registered through the coordinator. `accessDataWithConsent` also refuses a purpose other than the stored one. Its `DataAccessedWithConsent` event names the real caller; the registry's accessor list records the coordinator's address, as for any self-declared access.
- `restrictDataForPurpose` can restrict only records the coordinator owns in the registry. It looks at the caller's Active records under the purpose: each one the coordinator owns is restricted; each one it does not own (a record registered with `registerDataForWithConsent` is owned by the actual owner, and a record whose registrant took ownership is owned by the registrant) stays Active. The event `ConsentRevokedWithDataRestriction` reports both numbers (`restrictedDataCount`, `unrestrictedDataCount`); a record left Active is never counted as restricted, and the user must restrict it directly in `DataProvenance`. Records already Restricted or Deleted are left as they are and counted in neither number. `restrictDataForPurposePaged(purpose, offset, limit)` does the same for one page of `getUserRegisteredData(user)` (length: `getUserRegisteredDataCount(user)`), with counts for that page, so a long list can be covered over several calls.

### DataAccessControl

```solidity
function grantAccess(bytes32 _dataHash, address _grantee, AccessLevel _level, uint256 _validUntil, bytes32 _consentReceiptId) external; // Owner, Active record only
function revokeAccess(bytes32 _dataHash, address _grantee) external;                           // Owner
function changeAccessLevel(bytes32 _dataHash, address _grantee, AccessLevel _newLevel) external; // Owner
function checkAccess(bytes32 _dataHash, address _accessor, AccessLevel _requiredLevel) external view returns (bool);
function isAccessValid(bytes32 _dataHash, address _accessor) external view returns (bool);
```

Each grant records its `grantor`. `checkAccess` and `isAccessValid` return `true` only while the grant is active and unexpired, the registry record exists and is Active, and the grantor still owns the record. After an ownership transfer, grants the former owner made stop counting; the new owner makes its own. The consent receipt id stored with a grant is not checked against any consent contract.

### DataDeletion

```solidity
function requestDeletion(bytes32 _dataHash, string memory _reason) external; // Registry owner, once per record
function verifyDeletion(bytes32 _dataHash) external view returns (bool deleted, DeletionProof memory proof);
function isDataAccessible(bytes32 _dataHash) external view returns (bool);
```

`requestDeletion` records a proof and marks the registry record Deleted in the same call. It also works for a record the registry already shows as Deleted, so either order ends with both contracts agreeing. `DataDeletion` needs `OPERATOR_ROLE` in `DataProvenance` for this; the `ConsentSystemV3` Ignition module grants it. The proof hash is derived from the record hash, the requester, the block time, and the previous block hash. It records the request; it does not show that any copy of the data was erased.

## Usage Examples

### Basic Consent Flow

```typescript
// User gives consent for marketing
await consentReceipt.connect(user)["giveConsent(string)"]("marketing");

// Check if consent exists
const hasConsent = await consentReceipt.getConsentStatus(user.address, "marketing");
console.log("Has marketing consent:", hasConsent); // true

// Revoke consent
await consentReceipt.connect(user).revokeConsent(0);
```

### Consent with Expiration

```typescript
// Give consent that expires in 30 days
const thirtyDays = 30 * 24 * 60 * 60;
const block = await ethers.provider.getBlock("latest");
const expiryTime = block.timestamp + thirtyDays;

await consentReceipt.connect(user)["giveConsent(string,uint256)"]("analytics", expiryTime);
```

### Meta-Transaction (Gasless Consent)

```typescript
// User signs consent off-chain
const domain = {
  name: "ConsentReceipt",
  version: "1",
  chainId: (await ethers.provider.getNetwork()).chainId,
  verifyingContract: await consentReceipt.getAddress()
};

const types = {
  Consent: [
    { name: "user", type: "address" },
    { name: "purpose", type: "string" },
    { name: "expiryTime", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" }
  ]
};

const nonce = await consentReceipt.getNonce(user.address);
const deadline = Math.floor(Date.now() / 1000) + 3600;

const value = {
  user: user.address,
  purpose: "analytics",
  expiryTime: 0,
  nonce: nonce,
  deadline: deadline
};

const signature = await user.signTypedData(domain, types, value);
const sig = ethers.Signature.from(signature);

// Relayer submits on behalf of user
await consentReceipt.connect(relayer).giveConsentBySig(
  user.address,
  "analytics",
  0,
  deadline,
  sig.v, sig.r, sig.s
);
```

### Data Registration with Consent

```typescript
// User gives consent
await consentReceipt.connect(user)["giveConsent(string)"]("analytics");

// Register data (requires consent)
const dataHash = ethers.keccak256(ethers.toUtf8Bytes("user-document-content"));
await integratedSystem.connect(user).registerDataWithConsent(
  dataHash,
  "document",
  "analytics"
);

// Track transformation
const newHash = ethers.keccak256(ethers.toUtf8Bytes("transformed-content"));
await integratedSystem.connect(user).transformDataWithConsent(
  dataHash,
  newHash,
  "anonymization",
  "analytics"
);
```

### Delegated Registration

```typescript
// Owner authorizes delegate
await dataProvenance.connect(owner).setDelegate(delegate.address, true);
await dataProvenance.connect(owner).setDelegate(await integratedSystem.getAddress(), true);

// Owner gives consent
await consentReceipt.connect(owner)["giveConsent(string)"]("research");

// Delegate registers data on owner's behalf
const dataHash = ethers.keccak256(ethers.toUtf8Bytes("research-data"));
await integratedSystem.connect(delegate).registerDataForWithConsent(
  dataHash,
  "research-data",
  "research",
  owner.address
);
```

### Kantara-Compliant Consent

```typescript
// Give comprehensive consent following Kantara specification
const tx = await kantaraConsent.connect(user).giveConsent(
  dataControllerAddress,
  [0, 1], // ServiceProvision, ContractFulfillment
  [ethers.keccak256(ethers.toUtf8Bytes("email")), ethers.keccak256(ethers.toUtf8Bytes("name"))],
  10, // ExplicitAffirmative consent type
  expiryTime,
  true, // Allow third-party disclosure
  "https://example.com/privacy-policy"
);

const receipt = await tx.wait();
const receiptId = receipt.logs[0].args[0]; // Get receipt ID from event

// Verify consent
const isValid = await kantaraConsent.hasValidConsent(
  user.address,
  dataControllerAddress,
  0 // ServiceProvision
);
```

## Interactive Examples

The `examples/` directory contains **40+ runnable TypeScript scripts** demonstrating real-world usage across multiple industries:

| Category | Examples | Description |
|----------|----------|-------------|
| [Getting Started](examples/01-getting-started/) | 4 | Basic consent, expiry, revocation, integrated system |
| [Healthcare](examples/02-healthcare/) | 5 | Patient consent, HIPAA, medical records, deletion |
| [Financial Services](examples/03-financial-services/) | 5 | KYC, credit checks, regulatory reporting |
| [Marketing](examples/04-marketing/) | 5 | Email consent, cookies, GDPR/CCPA compliance |
| [Research](examples/05-research/) | 4 | Study enrollment, anonymization, multi-institution |
| [IoT & Supply Chain](examples/06-iot-supply-chain/) | 4 | Device registration, sensor data, manufacturing |
| [Advanced Patterns](examples/07-advanced-patterns/) | 5 | Meta-transactions, delegation, RBAC, batch ops |
| [Compliance & Audit](examples/08-compliance-audit/) | 5 | GDPR, Kantara, audit queries, breach investigation |
| [Integration Patterns](examples/09-integration-patterns/) | 4 | Events, backend services, error handling |

### Running Examples

```bash
# Start local blockchain
docker-compose up -d

# Run any example via npm script
npm run example:basic-consent
npm run example:healthcare:hipaa
npm run example:compliance:gdpr
npm run example:integration:events

# Or run directly
npx hardhat run examples/01-getting-started/04-integrated-system.ts --network localhost
```

See [`examples/README.md`](examples/README.md) for the complete guide.

## Testing

### Run All Tests

```bash
# Using npm
npm test

# Using Docker
docker-compose exec hardhat npx hardhat test
```

### Run Specific Test Files

```bash
# Run security tests
npx hardhat test test/Security.test.ts

# Run integration tests
npx hardhat test test/Integration.test.ts

# Run with gas reporting
REPORT_GAS=true npx hardhat test
```

### Continuous integration

The [CI workflow](.github/workflows/ci.yml) runs on every pull request and on every push to `development` and `main`. It uses Node.js 20 and runs these steps from a fresh checkout:

1. `npm ci`
2. `npx hardhat compile`
3. `npm run typecheck:examples`
4. `npx hardhat test`

Step 3 type-checks every script under `examples/` against the contract types that step 2 generates in `typechain-types/`. It fails when an example calls a function, reads a field or passes an argument the contracts do not have.

The job needs no secrets or `.env` file. Because it starts from a fresh checkout, it fails if a file the tests need is missing from the repository, for example because `.gitignore` excludes it.

To run the same checks locally before you open a pull request:

```bash
npm ci && npx hardhat compile && npm run typecheck:examples && npx hardhat test
```

To reproduce the fresh-checkout condition, clone your branch into an empty directory and run the same command there.

### Test Coverage

```bash
npm run test:coverage
```

### Test Suite Structure

```
test/
├── ConsentReceipt.test.ts        # Basic consent tests
├── KantaraConsentReceipt.test.ts # Kantara compliance tests
├── DataProvenance.test.ts        # Data tracking tests
├── IntegratedConsentProvenanceSystem.test.ts
├── Integration.test.ts           # End-to-end tests
├── Security.test.ts              # Security/attack tests
├── ConsentAuditLog.test.ts
├── ConsentProxy.test.ts
├── DataAccessControl.test.ts
├── DataDeletion.test.ts
└── PurposeRegistry.test.ts
```

**Current Test Count: 299 tests**

## Limits and Bounds

All contracts enforce limits to control gas costs and prevent abuse. These are per-record or per-call — they don't limit the overall system size.

### Per-Record Limits

| Limit | Value | Meaning |
|-------|-------|---------|
| `MAX_TRANSFORMATIONS` | 100 | Max transformations branching from a single data record. Each new version is its own record with its own budget, so provenance chains can be arbitrarily deep. |
| `MAX_MERGE_SOURCES` | 50 | Max source datasets in a single `recordMergeTransformation` call. |
| `MAX_ACCESSORS` | 1000 | Max unique addresses recorded as accessors of a single data record. Duplicates are deduplicated automatically. |
| `MAX_ACCESS_DURATION` | 2 years | Longest access grant via DataAccessControl. |
| `MAX_DELEGATION_DURATION` | 1 year | Longest consent delegation via ConsentProxy. |

### String Length Limits

| Field | Max Length |
|-------|-----------|
| `dataType` | 64 chars |
| `transformation` | 256 chars |
| `purpose` (ConsentReceipt) | 256 chars |
| `policyUrl` (KantaraConsentReceipt) | 512 chars |

### Batch Operation Limits

| Operation | Max Items per Call |
|-----------|-------------------|
| `batchRegisterData` | 50 |
| `batchRecordAccess` | 100 |
| `batchSetDataStatus` | 50 |
| `batchGiveConsent` | 50 |
| `batchRevokeConsent` | 50 |
| Kantara `batchRevokeConsent` | 50 |
| Kantara `batchCheckConsent` | 100 |
| Kantara purposes per receipt | 20 |
| Kantara PI categories per receipt | 50 |

### What's Not Limited

- **Total records** — no cap on how many data records exist system-wide
- **Provenance chain depth** — each transformation creates a new record, so chains can go as deep as needed
- **Total users** — no cap on addresses interacting with the contracts
- **Contract storage** — grows as needed (each write costs gas, reads are free)

## Security

### Security Features

1. **Input Validation**
   - String length limits (see table above)
   - Zero address checks
   - Empty input rejection

2. **Bounded Arrays**
   - All per-record and batch limits enforced (see table above)

3. **Access Control**
   - Role-Based Access Control (RBAC) for administrative functions
   - Owner-only operations for data modification
   - Delegate authorization with revocation

4. **Replay Protection**
   - Nonce-based receipt ID generation
   - EIP-712 signatures with deadline and nonce
   - DOMAIN_SEPARATOR includes chainId

5. **State Management**
   - Accessor deduplication prevents storage bloat
   - Status change validation (no duplicate state changes)
   - Expiration handling for consent and delegations

### Security Test Coverage

The security test suite (`test/Security.test.ts`) includes 91 tests covering:

- **RBAC Bypass Attempts**: Non-admin role manipulation, privilege escalation
- **Delegation Exploits**: Unauthorized delegation, revoked delegate actions
- **Ownership Attacks**: Non-owner transfers, status changes
- **DoS/Resource Exhaustion**: Array bounds, batch limits
- **EIP-712 Signature Attacks**: Replay, expired signatures, wrong signer, tampering
- **Cross-Contract Attacks**: State desynchronization, front-running
- **Input Validation**: Zero values, empty strings, length limits

### Known Limitations

1. **On-Chain Data**: All consent records are stored on-chain. Consider privacy implications.
2. **Gas Costs**: Large batch operations may exceed block gas limits.
3. **Immutability**: Once registered, data hashes cannot be modified (by design).

### What the contracts do not prove

- **Registration is first come, first served.** A data hash and a storage reference belong to whoever registers them first. Registration is not proof of authorship, and a storage reference on a record is not proof that its owner stores the data there.
- **Access records are self-declared.** Any address can call `recordAccess` for any Active record. The stored accessor list is capped at 1,000 addresses per record, so strangers can fill it and every new accessor is refused from then on. The list and the `DataAccessed` events are not evidence of who accessed the data.
- **Deletion is a record, not an erasure.** `DataDeletion` and the Deleted status record that the owner asked for deletion. Neither removes data stored off-chain, and the on-chain history of the record stays readable.

## API Reference

### Events

#### ConsentReceipt Events
```solidity
event ConsentGiven(address indexed user, string purpose, uint256 timestamp, uint256 expiryTime);
event ConsentRevoked(address indexed user, string purpose, uint256 timestamp);
event ConsentGivenBySig(address indexed user, string purpose, address indexed relayer);
```

#### DataProvenance Events
```solidity
event DataRegistered(bytes32 indexed dataHash, address indexed owner, string dataType);
event StorageRefLinked(bytes32 indexed dataHash, bytes32 indexed storageRef);
event DataTransformed(bytes32 indexed originalDataHash, bytes32 indexed newDataHash, string transformation);
event DataMerged(bytes32 indexed newDataHash, bytes32[] sourceDataHashes, string transformation);
event DataAccessed(bytes32 indexed dataHash, address indexed accessor);
event DataStatusChanged(bytes32 indexed dataHash, DataStatus oldStatus, DataStatus newStatus);
event DataOwnershipTransferProposed(bytes32 indexed dataHash, address indexed owner, address indexed proposedOwner);
event DataOwnershipTransferCancelled(bytes32 indexed dataHash, address indexed owner, address indexed proposedOwner);
event DataOwnershipTransferred(bytes32 indexed dataHash, address indexed previousOwner, address indexed newOwner);
event AdminTransferProposed(address indexed currentAdmin, address indexed proposedAdmin);
event AdminTransferred(address indexed previousAdmin, address indexed newAdmin);
event DelegateAuthorized(address indexed owner, address indexed delegate, bool authorized);
event RoleGranted(bytes32 indexed role, address indexed account, address indexed sender);
event RoleRevoked(bytes32 indexed role, address indexed account, address indexed sender);
```

#### KantaraConsentReceipt Events
```solidity
event ConsentGiven(bytes32 indexed receiptId, address indexed dataSubject, address indexed dataController, uint256 expiryTime);
event ConsentRevoked(bytes32 indexed receiptId, address indexed dataSubject);
event ConsentUpdated(bytes32 indexed receiptId, address indexed dataSubject);
```

### Error Messages

| Error | Contract | Meaning |
|-------|----------|---------|
| `Purpose cannot be empty` | ConsentReceipt | Empty purpose string provided |
| `Purpose too long` | ConsentReceipt | Purpose exceeds 256 characters |
| `Expiry must be in future` | ConsentReceipt | Expiry timestamp is in the past |
| `Invalid consent index` | ConsentReceipt | Index out of bounds |
| `Consent already revoked` | ConsentReceipt | Attempting to revoke inactive consent |
| `Signature expired` | ConsentReceipt | EIP-712 signature deadline passed |
| `Invalid signature` | ConsentReceipt | Signature verification failed |
| `Invalid data hash` | DataProvenance | Zero hash provided |
| `Data type cannot be empty` | DataProvenance | Empty data type string |
| `Data already registered` | DataProvenance | Hash already exists |
| `Not the owner` | DataProvenance | Caller is not data owner |
| `Data is not active` | DataProvenance, DataAccessControl | Data status is Restricted or Deleted |
| `Data is deleted` | DataProvenance | Deleted is final; the record's status or storage reference cannot change |
| `Restricted by operator` | DataProvenance | Only an operator can lift a restriction an operator set |
| `Not the proposed owner` | DataProvenance | Caller is not the pending owner of the record |
| `Cannot remove last admin` | DataProvenance | The last admin cannot renounce or be revoked |
| `Hand over contractAdmin first` | DataProvenance | `contractAdmin` keeps the admin role until `acceptAdmin` |
| `Already deleted` | DataDeletion | A deletion proof already exists for this record |
| `Max transformations reached` | DataProvenance | 100 transformation limit hit |
| `Max accessors reached` | DataProvenance | 1000 accessor limit hit |
| `Storage ref already mapped` | DataProvenance | Storage reference already linked to another data hash |
| `Storage ref already set` | DataProvenance | Storage reference is immutable once set (set-once) |
| `Storage ref cannot equal data hash` | DataProvenance | Storage reference must differ from the data hash |
| `Invalid storage ref` | DataProvenance | Storage reference cannot be zero hash |
| `Storage refs length mismatch` | DataProvenance | Batch storageRefs array length doesn't match data hashes |
| `Not authorized delegate` | DataProvenance | Caller not authorized to act for owner |
| `AccessControl: admin role required` | DataProvenance | Caller lacks admin role |
| `No valid consent for this purpose` | IntegratedSystem | Required consent not found |
| `Consent still valid` | IntegratedSystem | Cannot restrict while consent active |

## Deployment

### Local Deployment

```bash
# Legacy deploy script
npm run deploy:local

# Hardhat Ignition (deploys all 9 contracts with dependency ordering)
npm run node                        # Start local node in another terminal
npm run deploy:ignition:local
```

### Testnet Deployment

Supported testnets: **Sepolia**, **Gnosis Chiado**, **Base Sepolia**.

```bash
# 1. Copy .env.example and configure
cp .env.example .env
# Edit .env: set TESTNET_DEPLOYER_PRIVATE_KEY and (optionally) RPC URLs / API keys

# 2. Deploy to a testnet
npm run deploy:ignition:sepolia
npm run deploy:ignition:chiado
npm run deploy:ignition:baseSepolia
```

Ignition deploys all 9 contracts in dependency order:
- **Batch 1**: ConsentReceipt, DataProvenance, KantaraConsentReceipt, ConsentAuditLog, ConsentProxy, PurposeRegistry
- **Batch 2**: DataAccessControl, DataDeletion, IntegratedConsentProvenanceSystem

`DataDeletion` needs `OPERATOR_ROLE` in `DataProvenance` to mark records Deleted. The `ConsentSystemV3` module grants it after deployment. The `npm run deploy:ignition:*` scripts deploy the older `ConsentSystem` module, which does not; in such a deployment, an admin must call `grantRole(OPERATOR_ROLE, <DataDeletion address>)` on `DataProvenance`, or every `requestDeletion` reverts.

Deployed addresses are saved to `ignition/deployments/chain-<chainId>/deployed_addresses.json` and a human-readable summary is auto-generated at [`deployments.md`](deployments.md).

### Contract Verification

Contracts can be verified on Blockscout (no API key needed) — verification is manual, not automatic. Base Sepolia and Chiado use Blockscout. Sepolia uses Etherscan (requires `ETHERSCAN_API_KEY`).

```bash
# Verify individual contracts on Blockscout (no API key needed)
npx hardhat verify --network baseSepolia <CONTRACT_ADDRESS>
npx hardhat verify --network chiado <CONTRACT_ADDRESS>

# Verify on Etherscan (requires ETHERSCAN_API_KEY in .env)
npx hardhat verify --network sepolia <CONTRACT_ADDRESS>
```

### Deployed Contracts

See [`deployments.md`](deployments.md) for the auto-generated reference. Summary:

| Network | Contract | Address | Explorer |
|---------|----------|---------|----------|
| Base Sepolia | ConsentAuditLog | `0x656b9B4727098660B30cFd815cF46CEc24afA4fF` | [Blockscout](https://base-sepolia.blockscout.com/address/0x656b9B4727098660B30cFd815cF46CEc24afA4fF) |
| Base Sepolia | ConsentProxy | `0x5BC4bbe441955cb49641A1aC6F7a7741c90D2b59` | [Blockscout](https://base-sepolia.blockscout.com/address/0x5BC4bbe441955cb49641A1aC6F7a7741c90D2b59) |
| Base Sepolia | ConsentReceipt | `0x94C77AF951a767C4DF17AD167b1e55A2da97AAD4` | [Blockscout](https://base-sepolia.blockscout.com/address/0x94C77AF951a767C4DF17AD167b1e55A2da97AAD4) |
| Base Sepolia | DataAccessControl | `0xDE1A5B2bB0Ad8927085104E88A66B036717E291b` | [Blockscout](https://base-sepolia.blockscout.com/address/0xDE1A5B2bB0Ad8927085104E88A66B036717E291b) |
| Base Sepolia | DataDeletion | `0x7C2fF5E24f464038FcF19Ba0136d81C108CE5d7a` | [Blockscout](https://base-sepolia.blockscout.com/address/0x7C2fF5E24f464038FcF19Ba0136d81C108CE5d7a) |
| Base Sepolia | DataProvenance | `0x3945aDfd5Df9ab2F5cB4Ca0eb3D4384CC3650322` | [Blockscout](https://base-sepolia.blockscout.com/address/0x3945aDfd5Df9ab2F5cB4Ca0eb3D4384CC3650322) |
| Base Sepolia | IntegratedConsentProvenanceSystem | `0x94737bD199Fd7E5AdF4316615B246409d08397Ce` | [Blockscout](https://base-sepolia.blockscout.com/address/0x94737bD199Fd7E5AdF4316615B246409d08397Ce) |
| Base Sepolia | KantaraConsentReceipt | `0x66418Fa9b3644d567D77111079cB6FF9A0CBaDBf` | [Blockscout](https://base-sepolia.blockscout.com/address/0x66418Fa9b3644d567D77111079cB6FF9A0CBaDBf) |
| Base Sepolia | PurposeRegistry | `0xB4b74917920b83B7f7f101B2CaAB288c4F21135D` | [Blockscout](https://base-sepolia.blockscout.com/address/0xB4b74917920b83B7f7f101B2CaAB288c4F21135D) |

#### Previous Deployments (Superseded)

| Network | Contract | Address | Explorer | Notes |
|---------|----------|---------|----------|-------|
| Base Sepolia | All contracts (v3) | See below | | storageRef without setStorageRef |
| Base Sepolia | DataProvenance (v3) | `0xb309dDe00819668ac74075813108659d4332D2cC` | [Blockscout](https://base-sepolia.blockscout.com/address/0xb309dDe00819668ac74075813108659d4332D2cC) | |
| Base Sepolia | IntegratedConsentProvenanceSystem (v3) | `0x4AC4bBB4E12C4450209C9b8C82a13428C2f21db5` | [Blockscout](https://base-sepolia.blockscout.com/address/0x4AC4bBB4E12C4450209C9b8C82a13428C2f21db5) | |
| Base Sepolia | All contracts (v2) | See below | | Pre-storageRef |
| Base Sepolia | DataProvenance (v2) | `0xD4a724CD7f5C4458cD2d884C2af6f011aC3Af80a` | [Blockscout](https://base-sepolia.blockscout.com/address/0xD4a724CD7f5C4458cD2d884C2af6f011aC3Af80a) | |
| Base Sepolia | DataProvenance (v1) | `0x9a3c6F47B69211F05891CCb7aD33596290b9fE64` | [Blockscout](https://base-sepolia.blockscout.com/address/0x9a3c6F47B69211F05891CCb7aD33596290b9fE64#code) | Pre-TransformationLink struct, standalone deploy |

### ABIs

ABIs are available from multiple sources:
- **`dist/abis/<ContractName>.json`** — ABI-only JSON files, auto-generated after each deployment (`npm run post-deploy`)
- **Blockscout** (verified contracts only): Contract page → "Contract" tab → ABI section, or API: `https://base-sepolia.blockscout.com/api?module=contract&action=getabi&address=<ADDRESS>`
- **Local build**: Run `npx hardhat compile`, full artifacts in `artifacts/contracts/<Name>.sol/<Name>.json`

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines

- All contracts use Solidity 0.8.20
- Follow existing code style and patterns
- Add tests for new functionality
- Update documentation as needed

## License

MIT License - see [LICENSE](LICENSE) file for details.

## Acknowledgments

- [Kantara Initiative](https://kantarainitiative.org/) - Consent receipt specification
- [OpenZeppelin](https://openzeppelin.com/) - Security patterns and best practices
- [Hardhat](https://hardhat.org/) - Development environment
