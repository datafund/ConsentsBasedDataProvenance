/**
 * Contract enums as name-to-number tables.
 *
 * Each list is in the member order of the Solidity enum, so a member's
 * number is its position. test/ExampleEnumTables.test.ts checks every list
 * against the compiled contracts.
 */

function enumOf<T extends readonly string[]>(names: T): { readonly [K in T[number]]: number } {
  return Object.fromEntries(names.map((name, i) => [name, i])) as { [K in T[number]]: number };
}

// KantaraConsentReceipt.ConsentType
export const ConsentTypeNames = [
  "Express", "Implicit", "ThirdParty", "Verbal", "ExplicitAffirmative", "ImplicitOptOut",
  "InformedExplicit", "ParentalConsent", "WrittenConsent", "VerbalConsent", "DigitalConsent",
  "DoubleOptIn", "BroadConsent", "SpecificConsent", "DynamicConsent", "TieredConsent",
  "ConditionalConsent", "WithdrawnConsent", "ImpliedConsent", "ProxyConsent", "PresumedConsent",
  "InformedImplicit", "RenewedConsent", "LimitedConsent", "UnverifiedConsent", "ThirdPartyConsent",
  "BundledConsent", "GranularConsent", "RetrospectiveConsent", "Other"
] as const;
export const ConsentType = enumOf(ConsentTypeNames);

// KantaraConsentReceipt.Purpose
export const PurposeNames = [
  "ServiceProvision", "ContractFulfillment", "CustomerSupport", "AccountManagement",
  "TransactionProcessing", "OrderFulfillment",
  "LegalCompliance", "RegulatoryReporting", "TaxCompliance", "AuditingInternal", "DisputeResolution",
  "FraudPrevention", "IdentityVerification", "NetworkSecurity", "PhysicalSecurity", "IncidentResponse",
  "DirectMarketing", "AdvertisingPersonalization", "MarketResearch", "CustomerFeedback",
  "LoyaltyPrograms", "EventManagement",
  "ProductDevelopment", "QualityAssurance", "UserExperienceOptimization", "PerformanceAnalytics",
  "ABTesting",
  "ScientificResearch", "StatisticalAnalysis", "MarketAnalysis", "BusinessIntelligence",
  "PredictiveModeling",
  "ContentPersonalization", "ServiceCustomization", "RecommendationSystems", "UserPreferences",
  "TechnicalSupport", "SystemMaintenance", "PerformanceMonitoring", "ErrorTracking",
  "BackupRecovery", "LoadBalancing",
  "EmployeeManagement", "PayrollProcessing", "RecruitmentHiring", "PerformanceEvaluation",
  "TrainingDevelopment", "WorkforceAnalytics",
  "BillingInvoicing", "DebtCollection", "FinancialPlanning", "RiskAssessment", "CreditScoring",
  "AssetManagement",
  "InternalCommunication", "ExternalCommunication", "EmergencyNotification",
  "NewsletterDistribution", "SurveyAdministration",
  "SocialNetworking", "CommunityModeration", "UserContentManagement", "CollaborationTools",
  "EducationalContentDelivery", "StudentProgressTracking", "AssessmentEvaluation",
  "CertificationManagement",
  "PatientCareManagement", "HealthMonitoring", "TelehealthServices", "MedicalResearch",
  "PharmaceuticalDevelopment",
  "DeviceManagement", "EnvironmentalMonitoring", "EnergyManagement", "PredictiveMaintenance",
  "GeolocationTracking", "NavigationServices", "ProximityMarketing", "AssetTracking",
  "ContentDelivery", "StreamingServices", "DigitalRightsManagement", "ContentRecommendation",
  "MachineLearning", "NaturalLanguageProcessing", "ComputerVision", "PredictiveAnalytics",
  "CryptocurrencyTransactions", "SmartContractExecution", "DecentralizedIdentity",
  "DisasterRecovery", "SustainabilityInitiatives", "CorporateSocialResponsibility",
  "PartnershipManagement", "RegulatoryCompliance", "IntellectualPropertyProtection",
  "OtherPurpose"
] as const;
export const Purpose = enumOf(PurposeNames);

// ConsentAuditLog.AuditAction
export const AuditActionNames = [
  "ConsentGiven", "ConsentRevoked", "ConsentExpired", "DataRegistered", "DataAccessed",
  "DataTransformed", "DataRestricted", "DataDeleted", "OwnershipTransferred", "AccessGranted",
  "AccessRevoked"
] as const;
export const AuditAction = enumOf(AuditActionNames);
