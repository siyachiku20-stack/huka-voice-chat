"use strict";

const fs = require("node:fs");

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

  for (const id of ids) {
    const profile = profiles[id];
    if (!profile || typeof profile !== "object" || Array.isArray(profile)) continue;
    const uid = typeof profile.googleUid === "string" ? profile.googleUid.trim() : "";
    if (uid) uidCounts.set(uid, (uidCounts.get(uid) || 0) + 1);
  }

  const duplicateGoogleUidProfileCount = [...uidCounts.values()]
    .filter(count => count > 1).reduce((sum, count) => sum + count, 0);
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
    nextUserIdCounter: Number.isSafeInteger(Number(data.nextUserId)) ? Number(data.nextUserId) : null,
    firstUnoccupiedSequentialId,
    migrationRequiredBeforeGoogleLoginRollout:
      occupiedNewRange.length > 0 || malformedIdCount > 0 || duplicateGoogleUidProfileCount > 0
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
