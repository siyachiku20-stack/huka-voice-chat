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
