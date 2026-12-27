/**
 * Echo-signed Stage-B release evidence. Generated only after the exact RC
 * passed the two-hour / fifty-delivery gate and independent review.
 */
export const SHIPPED_CODEX_STAGE_B_RELEASE_EVIDENCE: unknown = {
  "schemaVersion": 1,
  "echoPublicKeyPem": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAkP0XcmzguyXQCal0tKCxHz/oURMEfguZscGavbmf/14=\n-----END PUBLIC KEY-----\n",
  "artifact": {
    "schemaVersion": 1,
    "packageVersion": "1.3.2690",
    "gitCommit": "597fea6e5e3684a7e0913e6242de0c80d04008fc",
    "configSha256": "018d8e91978755abfb021968781d805098d98f9f2c64d70b728d2c18b205d5e8",
    "echoMachineId": "m_e8c9b243c449b1337713bc29d47a6f3a",
    "startedAt": 1798339953938,
    "endedAt": 1798347407316,
    "deliveryCount": 67,
    "caseCounts": {
      "identical": 4,
      "multiline": 2,
      "active-turn": 2,
      "resize": 2,
      "outage": 2,
      "transfer": 1
    },
    "failures": {
      "falseUnknown": 0,
      "falseExhaustion": 0,
      "duplicateKeyOwnership": 0,
      "lostInbound": 0,
      "staleOwnerAction": 0
    },
    "rawEvidenceDigests": [
      "c17f36dad6b7d15e4a6e4ffa3e93b3987b6e78f0d24624b801c74f1634466b37",
      "d6a69b2e2b2616e82a5eea33f2421542c5f8f40028edc856a8b1a6016fc36ea1",
      "b656a9efcf4b67a45ca738d725998c01e99c1b13e75066a1802cf178704bd9d4",
      "a45e291d5e9d9ba50a12c8e5250297cda059959c871232c29898663b685af9ce",
      "fd27b50d07b39011efe10eaf5f55ad081ebdf9353ea25c9ca960b4ebda83fb46",
      "37e5f7c391862255363abc9aa7fb6c16d2f1e40e8fe91ed3a09e1dc97018f002",
      "5d2928bbb4c684e1c27c1cfe6cf5c3050550ed41b8662aa1f386d4d48d0a5da6"
    ],
    "reviewerDecision": "approved",
    "signature": "NSjsRVJz3ZKwmazfMTraSp04K+mwwtAITDtpgMX/abQwftNigEXT2IFhHtABYxjJvoWJjsnMn/RjjGpF9rJ4Bw=="
  }
};
