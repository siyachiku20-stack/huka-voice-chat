"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildInventory } = require("../scripts/legacy-id-inventory");

test("legacy inventory is read-only and detects occupied reserved IDs without exposing identifiers", () => {
  const report = buildInventory({
    nextUserId: 100001,
    profiles: {
      "100": { name: "PRIVATE_NAME", googleUid: "PRIVATE_UID" },
      "100011": { name: "OTHER_PRIVATE_NAME" },
      "100012": { googleUid: "PRIVATE_UID" },
      "legacy-key": { name: "PRIVATE_NAME_3" }
    }
  });
  assert.equal(report.readOnly, true);
  assert.equal(report.profileCount, 4);
  assert.equal(report.legacyProfilesAtOrAboveReservedFloor, 2);
  assert.equal(report.reservedFloorSlotOccupied, true);
  assert.equal(report.duplicateGoogleUidProfileCount, 2);
  assert.equal(report.malformedProfileIdCount, 1);
  assert.equal(report.firstUnoccupiedSequentialId, 100013);
  assert.equal(JSON.stringify(report).includes("PRIVATE"), false);
});

test("empty valid profile map reports the reserved floor as available", () => {
  const report = buildInventory({ profiles: {}, nextUserId: 100001 });
  assert.equal(report.firstUnoccupiedSequentialId, 100011);
  assert.equal(report.migrationRequiredBeforeGoogleLoginRollout, false);
});

test("invalid export shape is rejected", () => {
  assert.throws(() => buildInventory({}), /profiles object/);
});

test("legacy Google UID maps are counted without exposing UIDs and conflicts require review", () => {
  const report = buildInventory({
    profiles: {
      "100011": { googleUid: "PRIVATE_UID_A" },
      "100012": { googleUid: "PRIVATE_UID_B" }
    },
    googleAccounts: {
      "PRIVATE_UID_A": "100011",
      "PRIVATE_UID_B": "100013",
      "PRIVATE_UID_ORPHAN": "100099"
    },
    googleLoginAccounts: {
      "PRIVATE_UID_A": "100011"
    }
  });
  assert.equal(report.legacyGoogleAccountMappingCount, 3);
  assert.equal(report.googleLoginAccountMappingCount, 1);
  assert.equal(report.conflictingGoogleUidMappingCount, 1);
  assert.equal(report.conflictingHukaIdMappingCount, 0);
  assert.equal(report.orphanedGoogleUidMappingCount, 2);
  assert.equal(report.migrationRequiredBeforeGoogleLoginRollout, true);
  assert.equal(report.confirmedLegacyMatchCount, 1);
  assert.equal(report.confirmedLegacyMatches[0].hukaId, "100011");
  assert.ok(report.conflictReportCount >= 1);
  assert.equal(JSON.stringify(report).includes("PRIVATE_UID"), false);
});

test("one Huka ID mapped to multiple different Google UIDs is detected without exposing UIDs", () => {
  const report = buildInventory({
    profiles: {
      "100011": { googleUid: "PRIVATE_UID_A" }
    },
    googleAccounts: {
      "PRIVATE_UID_B": "100011"
    },
    googleLoginAccounts: {
      "PRIVATE_UID_A": "100011"
    }
  });
  assert.equal(report.conflictingGoogleUidMappingCount, 0);
  assert.equal(report.conflictingHukaIdMappingCount, 1);
  assert.equal(report.orphanedGoogleUidMappingCount, 0);
  assert.equal(report.migrationRequiredBeforeGoogleLoginRollout, true);
  assert.ok(report.conflictReport.some(item => item.conflictType === "one_huka_id_multiple_google_uids"));
  assert.equal(JSON.stringify(report).includes("PRIVATE_UID"), false);
});


test("only a single fully agreeing UID-to-profile mapping is listed as confirmed", () => {
  const report = buildInventory({
    profiles: {
      "100006": { id: "100006", googleUid: "PRIVATE_MATCH_UID" },
      "100007": { id: "100007", googleUid: "PRIVATE_CONFLICT_UID" }
    },
    googleAccounts: {
      "PRIVATE_MATCH_UID": "100006",
      "PRIVATE_CONFLICT_UID": "100008",
      "PRIVATE_ORPHAN_UID": "100099"
    },
    googleLoginAccounts: {
      "PRIVATE_MATCH_UID": "100006"
    }
  });
  assert.equal(report.confirmedLegacyMatchCount, 1);
  assert.deepEqual(report.confirmedLegacyMatches[0], {
    hukaId: "100006",
    uidFingerprint: report.confirmedLegacyMatches[0].uidFingerprint
  });
  assert.match(report.confirmedLegacyMatches[0].uidFingerprint, /^[a-f0-9]{16}$/);
  assert.ok(report.conflictReport.some(item => item.conflictType === "mapping_sources_disagree"));
  assert.ok(report.conflictReport.some(item => item.conflictType === "missing_or_duplicate_profile_match"));
  const serialized = JSON.stringify(report);
  assert.equal(serialized.includes("PRIVATE_MATCH_UID"), false);
  assert.equal(serialized.includes("PRIVATE_CONFLICT_UID"), false);
  assert.equal(serialized.includes("PRIVATE_ORPHAN_UID"), false);
});
