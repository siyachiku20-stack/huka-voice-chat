"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildInventory } = require("../scripts/legacy-id-inventory");

test("legacy inventory is read-only and detects occupied reserved IDs without exposing raw identifiers", () => {
  const report = buildInventory({nextUserId:100001,profiles:{
    "100":{name:"PRIVATE_NAME",googleUid:"PRIVATE_UID"},
    "100011":{name:"OTHER_PRIVATE_NAME"},
    "100012":{googleUid:"PRIVATE_UID"},
    "legacy-key":{name:"PRIVATE_NAME_3"}
  }});
  assert.equal(report.readOnly,true);
  assert.equal(report.profileCount,4);
  assert.equal(report.legacyProfilesAtOrAboveReservedFloor,2);
  assert.equal(report.reservedFloorSlotOccupied,true);
  assert.equal(report.duplicateGoogleUidProfileCount,2);
  assert.equal(report.malformedProfileIdCount,1);
  assert.equal(report.firstUnoccupiedSequentialId,100013);
  assert.equal(JSON.stringify(report).includes("PRIVATE"),false);
});

test("Firestore-style document IDs use __hukaKey as the Huka ID",()=>{
  const report=buildInventory({nextUserId:100007,profiles:{
    "MTAwMDAx":{__hukaKey:"100001"},
    "MTAwMDAy":{__hukaKey:"100002"},
    "MTAwMDAz":{__hukaKey:"100003"},
    "MTAwMDAx0":{__hukaKey:"100004"},
    "MTAwMDA1":{__hukaKey:"100005"},
    "MTAwMDA2":{__hukaKey:"100006"}
  }});
  assert.equal(report.profileCount,6);
  assert.equal(report.numericProfileIdCount,6);
  assert.equal(report.malformedProfileIdCount,0);
  assert.equal(report.duplicateHukaKeyCount,0);
  assert.equal(report.legacyProfilesAtOrAboveReservedFloor,0);
  assert.equal(report.firstUnoccupiedSequentialId,100011);
  assert.equal(report.unresolvedIdentityProfileCount,6);
  assert.equal(report.migrationRequiredBeforeGoogleLoginRollout,true);
});

test("duplicate __hukaKey values are reported as conflicts and block rollout",()=>{
  const report=buildInventory({profiles:{
    "firestore-doc-a":{__hukaKey:"100001"},
    "firestore-doc-b":{__hukaKey:"100001"}
  }});
  assert.equal(report.duplicateHukaKeyCount,1);
  assert.ok(report.conflictReport.some(x=>x.conflictType==="duplicate_profile_huka_key" && x.hukaId==="100001"));
  assert.equal(report.migrationRequiredBeforeGoogleLoginRollout,true);
});

test("numeric document key that disagrees with __hukaKey is reported",()=>{
  const report=buildInventory({profiles:{"100001":{__hukaKey:"100005"}}});
  assert.equal(report.documentKeyMismatchCount,1);
  assert.equal(report.migrationRequiredBeforeGoogleLoginRollout,true);
});

test("empty valid profile map reports reserved floor as available",()=>{
  const report=buildInventory({profiles:{},nextUserId:100001});
  assert.equal(report.firstUnoccupiedSequentialId,100011);
  assert.equal(report.migrationRequiredBeforeGoogleLoginRollout,false);
});

test("invalid export shape is rejected",()=>{
  assert.throws(()=>buildInventory({}),/profiles object/);
});

test("mapping-only legacy entries are never called confirmed; newer map entries trigger review",()=>{
  const report=buildInventory({profiles:{"100006":{id:"100006"}},googleLoginAccounts:{"PRIVATE_UID":"100006"}});
  assert.equal(report.confirmedLegacyMatchCount,0);
  assert.equal(report.conflictReport[0].conflictType,"missing_or_duplicate_profile_match");
  assert.equal(report.migrationRequiredBeforeGoogleLoginRollout,true);
  assert.equal(JSON.stringify(report).includes("PRIVATE_UID"),false);
});

test("only one fully agreeing UID-to-profile mapping is confirmed",()=>{
  const report=buildInventory({
    profiles:{"100006":{googleUid:"PRIVATE_MATCH_UID"},"100007":{googleUid:"PRIVATE_CONFLICT_UID"}},
    googleAccounts:{"PRIVATE_MATCH_UID":"100006","PRIVATE_CONFLICT_UID":"100008","PRIVATE_ORPHAN_UID":"100099"},
    googleLoginAccounts:{"PRIVATE_MATCH_UID":"100006"}
  });
  assert.equal(report.confirmedLegacyMatchCount,1);
  assert.equal(report.confirmedLegacyMatches[0].hukaId,"100006");
  assert.match(report.confirmedLegacyMatches[0].uidFingerprint,/^[a-f0-9]{16}$/);
  assert.ok(report.conflictReport.some(x=>x.conflictType==="mapping_sources_disagree"));
  assert.ok(report.conflictReport.some(x=>x.conflictType==="missing_or_duplicate_profile_match"));
  const serialized=JSON.stringify(report);
  for(const value of ["PRIVATE_MATCH_UID","PRIVATE_CONFLICT_UID","PRIVATE_ORPHAN_UID"]) assert.equal(serialized.includes(value),false);
});

test("one Huka ID mapped to multiple Google UIDs is detected",()=>{
  const report=buildInventory({
    profiles:{"100011":{googleUid:"PRIVATE_UID_A"}},
    googleAccounts:{"PRIVATE_UID_B":"100011"},
    googleLoginAccounts:{"PRIVATE_UID_A":"100011"}
  });
  assert.equal(report.conflictingHukaIdMappingCount,1);
  assert.ok(report.conflictReport.some(x=>x.conflictType==="one_huka_id_multiple_google_uids"));
  assert.equal(JSON.stringify(report).includes("PRIVATE_UID"),false);
});

test("non-numeric mapping targets are ignored and counted as orphaned",()=>{
  const report=buildInventory({profiles:{"100006":{}},googleAccounts:{"PRIVATE_UID":"legacy-key"}});
  assert.equal(report.orphanedGoogleUidMappingCount,1);
  assert.equal(report.confirmedLegacyMatchCount,0);
});


test("profiles without Google UID are explicitly unresolved and block rollout",()=>{
  const report=buildInventory({profiles:{
    "MTAwMDAx":{__hukaKey:"100001"},
    "MTAwMDAy":{__hukaKey:"100002"}
  }});
  assert.equal(report.unresolvedIdentityProfileCount,2);
  assert.equal(report.confirmedLegacyMatchCount,0);
  assert.equal(report.migrationRequiredBeforeGoogleLoginRollout,true);
});
