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
  assert.equal(JSON.stringify(report).includes("PRIVATE_UID"), false);
});
