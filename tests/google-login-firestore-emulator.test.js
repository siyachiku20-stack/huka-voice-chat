"use strict";

/*
 * Exercises the exact Google identity provisioning functions extracted from
 * server.js against the Firebase Emulator. It never contacts a live Firebase
 * project and never loads production credentials.
 *
 * Run only through:
 *   firebase emulators:exec --only firestore --project demo-huka-voice-chat "npm run test:firestore"
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const admin = require("firebase-admin");

const PROJECT_ID = "demo-huka-voice-chat";
assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Refusing to run without FIRESTORE_EMULATOR_HOST");
assert.match(String(process.env.GCLOUD_PROJECT || PROJECT_ID), /^demo-/,
  "Refusing to run unless the Firebase project is an isolated demo project");

const app = admin.initializeApp({ projectId: PROJECT_ID }, "huka-google-login-emulator-tests");
const firestore = app.firestore();
const source = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
const start = source.indexOf("function createFreshGoogleProfile(");
const end = source.indexOf("\nfunction getUser(", start);
assert.ok(start >= 0 && end > start, "Could not locate Google identity functions in server.js");

const context = {
  Buffer,
  Date,
  Math,
  Number,
  Object,
  Promise,
  String,
  Boolean,
  process: { env: { HUKA_OWNER_GOOGLE_UID: "verified-owner-test-uid" } },
  firebaseReady: true,
  firestore,
  FIRESTORE_ROOT: "huka_voice_chat",
  WELCOME_REWARD_COINS: 1000,
  firestoreDocId: value => Buffer.from(String(value), "utf8").toString("base64url"),
  clean: (value, max) => String(value || "").replace(/[<>]/g, "").slice(0, max),
  saveDB: () => {},
  db: {
    profiles: {},
    googleAccounts: {},
    googleLoginAccounts: {},
    nextGoogleUserId: 100011,
    appSettings: { registrationEnabled: true, maintenanceMode: false }
  }
};
// Compile the extracted functions in this Node.js realm. That keeps their
// async transaction callbacks native Promises recognized by the Admin SDK.
const identityFunctions = new Function(
  "Buffer", "Date", "Math", "Number", "Object", "Promise", "String", "Boolean",
  "process", "firebaseReady", "firestore", "FIRESTORE_ROOT", "WELCOME_REWARD_COINS",
  "firestoreDocId", "clean", "saveDB", "db",
  source.slice(start, end) +
    "\nreturn { createFreshGoogleProfile, ensureGoogleLoginProfile };"
)(
  context.Buffer, context.Date, context.Math, context.Number, context.Object,
  context.Promise, context.String, context.Boolean, context.process,
  context.firebaseReady, context.firestore, context.FIRESTORE_ROOT,
  context.WELCOME_REWARD_COINS, context.firestoreDocId, context.clean,
  context.saveDB, context.db
);
const ensureGoogleLoginProfile = identityFunctions.ensureGoogleLoginProfile;

const freshDb = () => {
  for (const key of Object.keys(context.db)) delete context.db[key];
  Object.assign(context.db, {
    profiles: {},
    googleAccounts: {},
    googleLoginAccounts: {},
    nextGoogleUserId: 100011,
    appSettings: { registrationEnabled: true, maintenanceMode: false }
  });
  return context.db;
};
const decoded = (uid, name = "Test User") => ({
  uid, name, email: uid + "@example.invalid", email_verified: true,
  firebase: { sign_in_provider: "google.com" }
});
async function deleteCollectionDocuments(collectionRef) {
  const snapshot = await collectionRef.get();
  if (!snapshot.empty) {
    const batch = firestore.batch();
    for (const document of snapshot.docs) batch.delete(document.ref);
    await batch.commit();
  }
}
async function clearEmulatorData() {
  await deleteCollectionDocuments(
    firestore.collection("huka_voice_chat_auth").doc("registry").collection("google_users")
  );
  await deleteCollectionDocuments(
    firestore.collection("huka_voice_chat").doc("state").collection("profiles")
  );
  await firestore.collection("huka_voice_chat_auth").doc("meta").delete();
}

test.beforeEach(async () => {
  await clearEmulatorData();
  freshDb();
});
test.after(async () => {
  await clearEmulatorData();
  await app.delete();
});

test("first Google login reserves the first safe ID and repeat login restores the same profile", async () => {
  const first = await ensureGoogleLoginProfile(decoded("uid-repeat"), "Test User");
  assert.equal(first.id, "100011");
  assert.equal(first.isNewUser, true);
  assert.equal(context.db.profiles["100011"].googleUid, "uid-repeat");
  const again = await ensureGoogleLoginProfile(decoded("uid-repeat"), "Changed Name");
  assert.equal(again.id, "100011");
  assert.equal(again.isNewUser, false);
  assert.equal(again.profile.name, "Test User");
});

test("concurrent new logins reserve distinct sequential IDs", async () => {
  const results = await Promise.all([
    ensureGoogleLoginProfile(decoded("uid-concurrent-a")),
    ensureGoogleLoginProfile(decoded("uid-concurrent-b"))
  ]);
  assert.deepEqual(results.map(item => item.id).sort(), ["100011", "100012"]);
  const mappings = await firestore.collection("huka_voice_chat_auth").doc("registry").collection("google_users").get();
  assert.equal(mappings.size, 2);
  const meta = await firestore.collection("huka_voice_chat_auth").doc("meta").get();
  assert.equal(meta.data().nextGoogleUserId, 100013);
});

test("occupied legacy ID fails closed without overwriting the legacy profile", async () => {
  context.db.profiles["100011"] = { id: "100011", name: "Legacy profile", coins: 77 };
  await assert.rejects(
    ensureGoogleLoginProfile(decoded("uid-collision")),
    error => error.statusCode === 503
  );
  assert.equal(context.db.profiles["100011"].name, "Legacy profile");
  const mappings = await firestore.collection("huka_voice_chat_auth").doc("registry").collection("google_users").get();
  assert.equal(mappings.size, 0);
});

test("registration and maintenance switches block new identities", async () => {
  context.db.appSettings.registrationEnabled = false;
  await assert.rejects(ensureGoogleLoginProfile(decoded("uid-disabled")), error => error.statusCode === 403);
  context.db.appSettings.registrationEnabled = true;
  context.db.appSettings.maintenanceMode = true;
  await assert.rejects(ensureGoogleLoginProfile(decoded("uid-maintenance")), error => error.statusCode === 503);
  const mappings = await firestore.collection("huka_voice_chat_auth").doc("registry").collection("google_users").get();
  assert.equal(mappings.size, 0);
});

test("Owner UID maps only to the protected Owner profile and refuses conflicting profile links", async () => {
  context.db.profiles["100001"] = { id: "100001", name: "Huka Owner" };
  const owner = await ensureGoogleLoginProfile(decoded("verified-owner-test-uid"));
  assert.equal(owner.id, "100001");
  assert.equal(owner.isNewUser, false);
  const ownerMapping = await firestore.collection("huka_voice_chat_auth").doc("registry")
    .collection("google_users").doc(Buffer.from("verified-owner-test-uid").toString("base64url")).get();
  assert.equal(ownerMapping.data().hukaId, "100001");

  freshDb();
  context.db.profiles["100001"] = { id: "100001", googleUid: "different-existing-uid" };
  await assert.rejects(
    ensureGoogleLoginProfile(decoded("verified-owner-test-uid")),
    error => error.statusCode === 409
  );
});

test("existing UID mapping with a mismatched profile fails closed", async () => {
  const uid = "uid-mismatch";
  const docId = Buffer.from(uid).toString("base64url");
  await firestore.collection("huka_voice_chat_auth").doc("registry").collection("google_users")
    .doc(docId).set({ uid, hukaId: "100011", kind: "user" });
  context.db.profiles["100011"] = { id: "100011", googleUid: "someone-else" };
  await assert.rejects(
    ensureGoogleLoginProfile(decoded(uid)),
    error => error.statusCode === 409
  );
});

test("a pre-existing reservation can be safely completed after an interrupted profile save", async () => {
  const uid = "uid-resume";
  const docId = Buffer.from(uid).toString("base64url");
  await firestore.collection("huka_voice_chat_auth").doc("registry").collection("google_users")
    .doc(docId).set({ uid, hukaId: "100011", kind: "user" });
  await firestore.collection("huka_voice_chat").doc("state").collection("profiles")
    .doc(Buffer.from("100011").toString("base64url"))
    .set({ __hukaKey: "100011", __authReservation: true, id: "100011" });
  context.db.profiles["100011"] = { __authReservation: true, id: "100011" };
  const result = await ensureGoogleLoginProfile(decoded(uid));
  assert.equal(result.id, "100011");
  assert.equal(result.isNewUser, true);
  assert.equal(result.profile.googleUid, uid);
  assert.equal(result.profile.__authReservation, undefined);
});
