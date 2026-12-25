"use strict";

/*
 * Exercises the real daily Firestore backup function from server.js against
 * the isolated Firebase Emulator. No production credentials or project.
 *
 * Run through firebase emulators:exec with demo-huka-voice-chat.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const admin = require("firebase-admin");

const PROJECT_ID = "demo-huka-backup-tests";
assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Refusing to run without FIRESTORE_EMULATOR_HOST");
assert.match(String(process.env.GCLOUD_PROJECT || PROJECT_ID), /^demo-/,
  "Refusing to run unless the Firebase project is an isolated demo project");

const app = admin.initializeApp({ projectId: PROJECT_ID }, "huka-backup-emulator-tests");
const firestore = app.firestore();
const source = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
const start = source.indexOf("async function runAutomaticFirestoreBackup()");
const end = source.indexOf("\n\n/* UNIQUE SEQUENTIAL IDS", start);
assert.ok(start >= 0 && end > start, "Could not locate automatic Firestore backup function");

const FIRESTORE_MAPS = [
  "profiles", "staffRoles", "rooms", "inbox", "notifications",
  "runtimeErrors", "blockedUsers", "families", "events", "supportTickets",
  "contentItems", "appSettings", "ownerActivity", "securityEvents",
  "cpRequests", "cdKeys", "googleAccounts", "googleLoginAccounts",
  "adminCoinGrants", "giftOverrides", "giftTransactions", "coinSellers",
  "coinSales", "ownerRewardCatalog"
];
const cloneForFirestore = value => JSON.parse(JSON.stringify(value));
const firestoreDocId = key => Buffer.from(String(key), "utf8").toString("base64url");
const runtimeErrors = [];
const recordRuntimeError = (...args) => runtimeErrors.push(args);
const db = {
  nextUserId: 100014,
  nextRoomId: 100003,
  nextGoogleUserId: 100013,
  profiles: { "100011": { id: "100011", googleUid: "test-google-uid", name: "Emulator User" } },
  googleLoginAccounts: { "test-google-uid": "100011" },
  rooms: { "100001": { id: "100001", title: "Emulator Room" } },
  appSettings: { registrationEnabled: true },
  staffRoles: {}, inbox: {}, notifications: {}, runtimeErrors: {}, blockedUsers: {},
  families: {}, events: {}, supportTickets: {}, contentItems: {}, ownerActivity: {},
  securityEvents: {}, cpRequests: {}, cdKeys: {}, googleAccounts: {},
  adminCoinGrants: {}, giftOverrides: {}, giftTransactions: {}, coinSellers: {},
  coinSales: {}, ownerRewardCatalog: {}
};
const harness = new Function(
  "firestore", "db", "FIRESTORE_MAPS", "cloneForFirestore",
  "firestoreDocId", "recordRuntimeError", "console",
  "let automaticBackupRunning = false;\n" +
  "let lastAutomaticBackup = { at: 0, ok: null, error: \"\" };\n" +
  source.slice(start, end) +
  "\nreturn { runAutomaticFirestoreBackup, getState: () => ({ automaticBackupRunning, lastAutomaticBackup }) };"
)(firestore, db, FIRESTORE_MAPS, cloneForFirestore, firestoreDocId, recordRuntimeError, console);

async function clearBackups() {
  const snapshot = await firestore.collection("huka_voice_chat_backups").get();
  for (const doc of snapshot.docs) await firestore.recursiveDelete(doc.ref);
}
async function clearAuth() {
  const users = firestore.collection("huka_voice_chat_auth").doc("registry").collection("google_users");
  const snapshot = await users.get();
  if (!snapshot.empty) {
    const batch = firestore.batch();
    for (const doc of snapshot.docs) batch.delete(doc.ref);
    await batch.commit();
  }
  await firestore.collection("huka_voice_chat_auth").doc("meta").delete();
}

test.beforeEach(async () => {
  await clearBackups();
  await clearAuth();
  runtimeErrors.length = 0;
  db.googleLoginAccounts = { "test-google-uid": "100011" };
  for (const key of Object.keys(db)) {
    if (key !== "nextUserId" && key !== "nextRoomId" && key !== "nextGoogleUserId" &&
        key !== "profiles" && key !== "rooms" && key !== "googleLoginAccounts") {
      db[key] = {};
    }
  }
  db.profiles = { "100011": { id: "100011", googleUid: "test-google-uid", name: "Emulator User" } };
  db.rooms = { "100001": { id: "100001", title: "Emulator Room" } };
  db.nextGoogleUserId = 100013;
  await firestore.collection("huka_voice_chat_auth").doc("registry").collection("google_users")
    .doc(firestoreDocId("test-google-uid"))
    .set({ uid: "test-google-uid", hukaId: "100011", kind: "user" });
  await firestore.collection("huka_voice_chat_auth").doc("meta").set({ nextGoogleUserId: 100013 });
});
test.after(async () => {
  await clearBackups();
  await clearAuth();
  await app.delete();
});

test("daily backup stores application maps, authoritative Google UID mappings, and allocator metadata", async () => {
  await harness.runAutomaticFirestoreBackup();
  const backups = await firestore.collection("huka_voice_chat_backups").get();
  assert.equal(backups.size, 1);
  const backup = backups.docs[0];
  const metadata = backup.data();
  assert.equal(metadata.status, "completed");
  assert.equal(metadata.googleAuthMappingsBackedUp, 1);
  assert.equal(metadata.nextUserId, 100014);
  assert.equal(metadata.nextRoomId, 100003);

  const profileRecords = await backup.ref.collection("maps").doc("profiles").collection("records").get();
  assert.equal(profileRecords.size, 1);
  assert.equal(profileRecords.docs[0].data().__hukaKey, "100011");
  assert.equal(profileRecords.docs[0].data().value.googleUid, "test-google-uid");

  const authRecords = await backup.ref.collection("auth").doc("google_users").collection("records").get();
  assert.equal(authRecords.size, 1);
  assert.equal(authRecords.docs[0].data().hukaId, "100011");
  const authMeta = await backup.ref.collection("auth").doc("meta").get();
  assert.equal(authMeta.data().nextGoogleUserId, 100013);
  assert.equal(harness.getState().lastAutomaticBackup.ok, true);
  assert.deepEqual(runtimeErrors, []);
});

test("recent completed backup prevents duplicate backup creation within the daily window", async () => {
  await firestore.collection("huka_voice_chat_backups").doc("recent-test-backup").set({
    createdAt: Date.now(), status: "completed", schemaVersion: 1
  });
  await harness.runAutomaticFirestoreBackup();
  const backups = await firestore.collection("huka_voice_chat_backups").get();
  assert.equal(backups.size, 1);
  assert.equal(harness.getState().lastAutomaticBackup.ok, true);
  assert.deepEqual(runtimeErrors, []);
});


const restoreRouteStart = source.indexOf('app.post("/api/owner/google-identities/restore"');
const restoreHandlerStart = source.indexOf("async (req, res) => {", restoreRouteStart);
const restoreHandlerEnd = source.indexOf("\n});\napp.get(\"/api/owner/complaints\"", restoreHandlerStart);
assert.ok(restoreRouteStart >= 0 && restoreHandlerStart > restoreRouteStart && restoreHandlerEnd > restoreHandlerStart,
  "Could not locate Google identity restore handler");
const restoreHandler = new Function(
  "firestore", "db", "firestoreDocId", "FIRESTORE_ROOT", "saveDB", "recordOwnerActivity", "recordRuntimeError",
  "return (" + source.slice(restoreHandlerStart, restoreHandlerEnd + 2) + ");"
)(firestore, db, firestoreDocId, "huka_voice_chat", () => {}, () => {}, recordRuntimeError);

function mockResponse() {
  return {
    statusCode: 200,
    payload: null,
    set() { return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.payload = value; return this; }
  };
}
async function seedIdentityBackup(backupId, identitySnapshotConsistent = false) {
  const backupRef = firestore.collection("huka_voice_chat_backups").doc(backupId);
  const records = [
    { uid: "test-google-uid", hukaId: "100011", kind: "user" },
    { uid: "restore-google-uid", hukaId: "100012", kind: "user" }
  ];
  await backupRef.set({ createdAt: Date.now(), status: "completed", identitySnapshotConsistent, googleAuthMappingsBackedUp: records.length });
  const recordRef = backupRef.collection("auth").doc("google_users").collection("records");
  for (const item of records) await recordRef.doc(firestoreDocId(item.uid)).set(item);
  await backupRef.collection("auth").doc("meta").set({ nextGoogleUserId: 100013 });
  db.profiles["100012"] = { id: "100012", googleUid: "restore-google-uid", name: "Restore Test User" };
  await firestore.collection("huka_voice_chat").doc("state").collection("profiles")
    .doc(firestoreDocId("100012")).set({ id: "100012", googleUid: "restore-google-uid" });
}

test("Google identity restore dry-run detects missing mapping without changing live registry", async () => {
  await seedIdentityBackup("backup-dry-run-001");
  const response = mockResponse();
  await restoreHandler({ body: { backupId: "backup-dry-run-001" } }, response);
  assert.equal(response.statusCode, 200);
  assert.equal(response.payload.ok, true);
  assert.equal(response.payload.dryRun, true);
  assert.equal(response.payload.plan.missingMappings, 1);
  const live = await firestore.collection("huka_voice_chat_auth").doc("registry").collection("google_users").get();
  assert.equal(live.size, 1);
  assert.equal(db.googleLoginAccounts["restore-google-uid"], undefined);
});

test("Google identity restore refuses Apply for an inconsistent backup without changing live identity data", async () => {
  await seedIdentityBackup("backup-apply-test-001");
  const response = mockResponse();
  await restoreHandler({
    body: { backupId: "backup-apply-test-001", dryRun: false, confirmText: "RESTORE GOOGLE IDENTITIES" }
  }, response);
  assert.equal(response.statusCode, 409);
  assert.equal(response.payload.ok, false);
  assert.match(response.payload.message, /not a verified consistent snapshot/i);
  const live = await firestore.collection("huka_voice_chat_auth").doc("registry").collection("google_users").get();
  assert.equal(live.size, 1);
  assert.equal(db.googleLoginAccounts["restore-google-uid"], undefined);
  const meta = await firestore.collection("huka_voice_chat_auth").doc("meta").get();
  assert.equal(meta.data().nextGoogleUserId, 100013);
});

test("Google identity restore applies a verified consistent snapshot without lowering the allocator", async () => {
  await seedIdentityBackup("backup-apply-consistent-001", true);
  const response = mockResponse();
  await restoreHandler({
    body: { backupId: "backup-apply-consistent-001", dryRun: false, confirmText: "RESTORE GOOGLE IDENTITIES" }
  }, response);
  assert.equal(response.statusCode, 200, JSON.stringify(response.payload));
  assert.equal(response.payload.ok, true);
  assert.equal(response.payload.dryRun, false);
  assert.equal(response.payload.restoredMappings, 1);
  const restored = await firestore.collection("huka_voice_chat_auth").doc("registry")
    .collection("google_users").doc(firestoreDocId("restore-google-uid")).get();
  assert.equal(restored.data().hukaId, "100012");
  const meta = await firestore.collection("huka_voice_chat_auth").doc("meta").get();
  assert.equal(meta.data().nextGoogleUserId, 100013);
  assert.equal(db.nextGoogleUserId, 100013);
});
