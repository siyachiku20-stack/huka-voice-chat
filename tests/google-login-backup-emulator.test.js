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
