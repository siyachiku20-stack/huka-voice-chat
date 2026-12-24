"use strict";

const fs = require("node:fs");
const crypto = require("node:crypto");

// Read-only: no network, writes, account identifiers, or profile contents in output.
function buildInventory(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Input must be a Huka JSON object.");
  const profiles = data.profiles;
  if (!profiles || typeof profiles !== "object" || Array.isArray(profiles)) throw new Error("Input must contain a profiles object.");

  const ids = Object.keys(profiles);
  const numericIds = ids.filter(id => /^\d+$/.test(id));
  const malformedIdCount = ids.length - numericIds.length;
  const reservedFloor = 100011;
  const occupiedNewRange = numericIds.filter(id => Number(id) >= reservedFloor);
  const uidCounts = new Map();
  const uidToIds = new Map();
  const hukaIdToUids = new Map();
  const uidSources = new Map();
  const profileUidCounts = new Map();
  const legacyGoogleAccounts = data.googleAccounts && typeof data.googleAccounts === "object" && !Array.isArray(data.googleAccounts) ? data.googleAccounts : {};
  const googleLoginAccounts = data.googleLoginAccounts && typeof data.googleLoginAccounts === "object" && !Array.isArray(data.googleLoginAccounts) ? data.googleLoginAccounts : {};

  const addUidMapping = (uidValue, idValue, source) => {
    const uid = typeof uidValue === "string" ? uidValue.trim() : "";
    const hukaId = String(idValue || "").trim();
    if (!uid || !hukaId) return;
    if (!uidToIds.has(uid)) uidToIds.set(uid, new Set());
    uidToIds.get(uid).add(hukaId);
    if (!hukaIdToUids.has(hukaId)) hukaIdToUids.set(hukaId, new Set());
    hukaIdToUids.get(hukaId).add(uid);
    if (!uidSources.has(uid)) uidSources.set(uid, []);
    uidSources.get(uid).push({hukaId,source});
  };

  for (const id of ids) {
    const profile = profiles[id];
    if (!profile || typeof profile !== "object" || Array.isArray(profile)) continue;
    const uid = typeof profile.googleUid === "string" ? profile.googleUid.trim() : "";
    if (uid) {
      uidCounts.set(uid, (uidCounts.get(uid) || 0) + 1);
      profileUidCounts.set(uid, (profileUidCounts.get(uid) || 0) + 1);
      addUidMapping(uid, id, "profile");
    }
  }
  for (const [uid, id] of Object.entries(legacyGoogleAccounts)) addUidMapping(uid, id, "legacyGoogleAccounts");
  for (const [uid, id] of Object.entries(googleLoginAccounts)) addUidMapping(uid, id, "googleLoginAccounts");

  const conflictingGoogleUidMappingCount = [...uidToIds.values()].filter(mappedIds => mappedIds.size > 1).length;
  const conflictingHukaIdMappingCount = [...hukaIdToUids.values()].filter(mappedUids => mappedUids.size > 1).length;
  const orphanedGoogleUidMappingCount = [...Object.entries(legacyGoogleAccounts), ...Object.entries(googleLoginAccounts)]
    .filter(([uid, id]) => typeof uid !== "string" || !uid.trim() || !profiles[String(id)]).length;

  const duplicateGoogleUidProfileCount = [...uidCounts.values()]
    .filter(count => count > 1).reduce((sum, count) => sum + count, 0);

  // Only report a match when one profile and every present mapping source agree.
  // UID values are represented by a one-way SHA-256 fingerprint, never emitted.
  const uidFingerprint = uid => crypto.createHash("sha256").update(uid).digest("hex").slice(0,16);
  const confirmedLegacyMatches = [];
  const conflictReport = [];
  for (const [uid, mappings] of uidSources.entries()) {
    const idsForUid = [...new Set(mappings.map(item => item.hukaId))].sort();
    const profileIds = [...new Set(mappings.filter(item => item.source === "profile").map(item => item.hukaId))];
    const hasProfile = profileIds.length === 1 && Boolean(profiles[profileIds[0]]);
    const allSourcesAgree = hasProfile && mappings.every(item => item.hukaId === profileIds[0]);
    const fingerprint = uidFingerprint(uid);
    if (hasProfile && allSourcesAgree) {
      confirmedLegacyMatches.push({hukaId:profileIds[0],uidFingerprint:fingerprint});
    } else {
      const hasExternalDisagreement = hasProfile && mappings.some(
        item => item.source !== "profile" && item.hukaId !== profileIds[0]
      );
      conflictReport.push({
        uidFingerprint:fingerprint,
        hukaIds:idsForUid,
        conflictType:!hasProfile ? "missing_or_duplicate_profile_match" :
          hasExternalDisagreement ? "mapping_sources_disagree" : "one_uid_multiple_huka_ids"
      });
    }
  }
  for (const [hukaId, uids] of hukaIdToUids.entries()) {
    if (uids.size > 1) conflictReport.push({
      hukaId,
      uidFingerprints:[...uids].map(uidFingerprint).sort(),
      conflictType:"one_huka_id_multiple_google_uids"
    });
  }
  confirmedLegacyMatches.sort((a,b)=>a.hukaId.localeCompare(b.hukaId));
  conflictReport.sort((a,b)=>(a.hukaId||a.hukaIds?.[0]||"").localeCompare(b.hukaId||b.hukaIds?.[0]||""));
  const occupied = new Set(numericIds.map(Number));
  let firstUnoccupiedSequentialId = reservedFloor;
  while (occupied.has(firstUnoccupiedSequentialId)) firstUnoccupiedSequentialId += 1;

  return {
    readOnly: true,
    profileCount: ids.length,
    numericProfileIdCount: numericIds.length,
    malformedProfileIdCount: malformedIdCount,
    legacyProfilesAtOrAboveReservedFloor: occupiedNewRange.length,
    reservedFloorSlotOccupied: occupied.has(reservedFloor),
    duplicateGoogleUidProfileCount,
    legacyGoogleAccountMappingCount: Object.keys(legacyGoogleAccounts).length,
    googleLoginAccountMappingCount: Object.keys(googleLoginAccounts).length,
    conflictingGoogleUidMappingCount,
    conflictingHukaIdMappingCount,
    orphanedGoogleUidMappingCount,
    confirmedLegacyMatchCount:confirmedLegacyMatches.length,
    conflictReportCount:conflictReport.length,
    confirmedLegacyMatches,
    conflictReport,
    nextUserIdCounter: Number.isSafeInteger(Number(data.nextUserId)) ? Number(data.nextUserId) : null,
    firstUnoccupiedSequentialId,
    migrationRequiredBeforeGoogleLoginRollout:
      occupiedNewRange.length > 0 || malformedIdCount > 0 || duplicateGoogleUidProfileCount > 0 ||
      conflictingGoogleUidMappingCount > 0 || conflictingHukaIdMappingCount > 0 ||
      orphanedGoogleUidMappingCount > 0 || Object.keys(legacyGoogleAccounts).length > 0
  };
}

function main() {
  const inputPath = process.argv[2];
  if (!inputPath) {
    process.stderr.write("Usage: node scripts/legacy-id-inventory.js <sanitized-export.json>\n");
    process.exitCode = 2;
    return;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(inputPath, "utf8"));
    process.stdout.write(JSON.stringify(buildInventory(parsed), null, 2) + "\n");
  } catch (error) {
    process.stderr.write("Inventory failed: " + error.message + "\n");
    process.exitCode = 1;
  }
}

if (require.main === module) main();
module.exports = { buildInventory };
