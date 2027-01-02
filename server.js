"use strict";

/* =========================================
   HUKA VOICE CHAT - SERVER
   Express + Socket.IO
========================================= */

const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { Server } = require("socket.io");
const admin = require("firebase-admin");
let firebaseReady = false;
let firebaseStorageBucketName = String(process.env.FIREBASE_STORAGE_BUCKET || "").trim();

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  maxHttpBufferSize: 1e6
});

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const DB_FILE = path.join(__dirname, "huka-data.json");

// FIREBASE ADMIN INITIALIZATION
try {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const serviceAccount = JSON.parse(
      process.env.FIREBASE_SERVICE_ACCOUNT
    );

    if (!firebaseStorageBucketName && serviceAccount.project_id) {
      firebaseStorageBucketName = serviceAccount.project_id + ".firebasestorage.app";
    }

    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        ...(firebaseStorageBucketName ? { storageBucket: firebaseStorageBucketName } : {})
      });
    }

    firebaseReady = true;
    console.log("Firebase Admin Connected");
  } else {
    console.log("Firebase Service Account Missing");
  }
} catch (error) {
  firebaseReady = false;
  console.error("Firebase Admin Error:", error.message);
}

app.use(express.json({ limit: "1mb", verify: (req, res, buffer) => { req.rawBody = Buffer.from(buffer); } }));
app.use(express.static(PUBLIC_DIR));

app.get("/", (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    app: "Huka Voice Chat",
    status: "running"
  });
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.get("/api/public/app-settings", (req,res) => {
  const settings=db.appSettings||{};
  const announcement=Object.values(db.contentItems||{}).filter(item=>item.ownerManaged===true&&item.enabled===true).sort((a,b)=>Number(b.updatedAt||0)-Number(a.updatedAt||0)).slice(0,1).map(item=>({title:String(item.title||""),message:String(item.message||""),updatedAt:Number(item.updatedAt)||0}))[0]||null;
  res.set("Cache-Control","no-store");
  res.json({ok:true,maintenanceMode:settings.maintenanceMode===true,features:getOwnerFeatureFlags(),thirdPartyGames:getPublicThirdPartyGames(),appVersion:String(require("./package.json").version||"1.0.0"),minAppVersion:String(settings.minAppVersion||""),announcement});
});

app.get("/api/config", (req, res) => {
  const support=db.appSettings?.support||{};
  res.set("Cache-Control","no-store");
  res.json({ok:true,managerUrl:String(support.whatsappUrl||support.websiteUrl||process.env.MANAGER_URL||""),customerSupportUrl:String(support.websiteUrl||""),supportEmail:String(support.email||"")});
});

// GOOGLE LOGIN TOKEN VERIFY
app.post("/api/auth/google", async (req, res) => {
  try {
    if (db.appSettings?.googleLoginEnabled === false) return res.status(403).json({ ok:false, message:"Google Login is temporarily disabled by Huka Owner." });
    if (!firebaseReady) {
      return res.status(503).json({
        ok: false,
        message: "Google Login service unavailable"
      });
    }

    const idToken = req.body?.idToken;

    if (!idToken) {
      return res.status(400).json({
        ok: false,
        message: "Google token missing"
      });
    }

    const decoded = await admin.auth().verifyIdToken(idToken);

    res.json({
      ok: true,
      uid: decoded.uid,
      email: decoded.email || "",
      name: decoded.name || ""
    });

  } catch (error) {
    console.error("Google Login Error:", error.message);

    res.status(401).json({
      ok: false,
      message: "Google verification failed"
    });
  }
});

/* =========================================
   DATABASE
========================================= */

let db = {
  nextUserId: 100001,
  nextRoomId: 100001,
  profiles: {},
  staffRoles: {},
  giftOverrides: {},
  giftTransactions: [],
  coinSellers: {},
  coinSales: [],
  ownerRewardCatalog: {},
  accountDeletionAudit: {},
  googleAccounts: {},
  rooms: {},
  inbox: {},
  notifications: {},
  runtimeErrors: {},
  blockedUsers: {},
  families: {},
  events: {},
  supportTickets: {},
  contentItems: {},
  appSettings: { maintenanceMode: false, registrationEnabled: true },
  ownerActivity: [],
  securityEvents: {},
  cpRequests: {},
  cdKeys: { HUKA100: { reward: 100000, usedBy: [] } }
};

try {
  if (fs.existsSync(DB_FILE)) {
    const saved = JSON.parse(
      fs.readFileSync(DB_FILE, "utf8")
    );

    db = {
      ...db,
      ...saved,
      profiles: saved.profiles || {},
      giftTransactions: Array.isArray(saved.giftTransactions) ? saved.giftTransactions : [],
      coinSellers: saved.coinSellers || {},
      coinSales: Array.isArray(saved.coinSales) ? saved.coinSales : [],
      ownerRewardCatalog: saved.ownerRewardCatalog || {},
      rooms: saved.rooms || {}, 
      inbox: saved.inbox || {},
      notifications: saved.notifications || {},
      runtimeErrors: saved.runtimeErrors || {},
      blockedUsers: saved.blockedUsers || {},
      families: saved.families || {},
      events: saved.events || {},
      supportTickets: saved.supportTickets || {},
      contentItems: saved.contentItems || {},
      appSettings: { ...(saved.appSettings || {}), maintenanceMode: saved.appSettings?.maintenanceMode === true, registrationEnabled: saved.appSettings?.registrationEnabled !== false, googleLoginEnabled: saved.appSettings?.googleLoginEnabled !== false, minAppVersion: String(saved.appSettings?.minAppVersion || "").slice(0,30) },
      ownerActivity: Array.isArray(saved.ownerActivity) ? saved.ownerActivity : [],
      securityEvents: saved.securityEvents || {},
      cpRequests: saved.cpRequests || {},
      cdKeys: saved.cdKeys || { HUKA100: { reward: 100000, usedBy: [] } }
    };
  }
} catch (error) {
  console.error("Database load error:", error.message);
}

// Public Paid Store profile frames: available to every user; Owner-only frame remains separate.
db.ownerRewardCatalog ||= {};
db.ownerRewardCatalog.golden_profile_frame = {
  ...(db.ownerRewardCatalog.golden_profile_frame || {}),
  id: "golden_profile_frame",
  name: "Golden",
  type: "frame",
  assetUrl: "/assets/fdc0732a3b66489fa67a33518bb7f2b9.gif",
  assetFormat: "gif",
  levelRequired: 1,
  distribution: "paid",
  priceCoins: 500000,
  durationDays: 3,
  enabled: true
};
db.ownerRewardCatalog.gold_wings_frame = {
  ...(db.ownerRewardCatalog.gold_wings_frame || {}),
  id: "gold_wings_frame",
  name: "Gold Wings",
  type: "frame",
  assetUrl: "/assets/gold_wings_shield_frame.gif",
  assetFormat: "gif",
  levelRequired: 1,
  distribution: "paid",
  priceCoins: 500000,
  durationDays: 3,
  enabled: true
};
db.ownerRewardCatalog.gold_crown_frame = {
  ...(db.ownerRewardCatalog.gold_crown_frame || {}),
  id: "gold_crown_frame",
  name: "Gold Crown",
  type: "frame",
  assetUrl: "/assets/gold_crown_sword_frame.gif",
  assetFormat: "gif",
  levelRequired: 1,
  distribution: "paid",
  priceCoins: 500000,
  durationDays: 3,
  enabled: true
};
db.ownerRewardCatalog.pink_heart_frame = {
  ...(db.ownerRewardCatalog.pink_heart_frame || {}),
  id: "pink_heart_frame",
  name: "Pink Heart",
  type: "frame",
  assetUrl: "/assets/pink_heart_wings_frame.gif",
  assetFormat: "gif",
  levelRequired: 1,
  distribution: "paid",
  priceCoins: 500000,
  durationDays: 3,
  enabled: true
};
db.ownerRewardCatalog.image_5_frame = {
  ...(db.ownerRewardCatalog.image_5_frame || {}),
  id: "image_5_frame",
  name: "Frame 5",
  type: "frame",
  assetUrl: "/assets/images%20(5).jpeg",
  assetFormat: "jpeg",
  levelRequired: 1,
  distribution: "paid",
  priceCoins: 300999,
  durationDays: 3,
  enabled: true
};
db.ownerRewardCatalog.emerald_inferno_frame = {
  ...(db.ownerRewardCatalog.emerald_inferno_frame || {}),
  id: "emerald_inferno_frame",
  name: "Emerald Inferno",
  type: "frame",
  assetUrl: "/assets/Emerald%20and%20Inferno%20Avatar%20Frames%20Animation.gif",
  assetFormat: "gif",
  levelRequired: 1,
  distribution: "paid",
  priceCoins: 999999,
  durationDays: 3,
  enabled: true
};
db.ownerRewardCatalog.image_2_frame = {
  ...(db.ownerRewardCatalog.image_2_frame || {}),
  id: "image_2_frame",
  name: "Frame 7",
  type: "frame",
  assetUrl: "/assets/images%20(2).jpeg",
  assetFormat: "jpeg",
  levelRequired: 1,
  distribution: "paid",
  priceCoins: 300999,
  durationDays: 3,
  enabled: true
};
try { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }
catch (error) { console.error("Paid profile frame catalog save failed:", error.message); }

const FIRESTORE_MAPS = [
  "profiles",
  "staffRoles",
  "rooms",
  "inbox",
  "notifications",
  "runtimeErrors",
  "blockedUsers",
  "families",
  "events",
  "supportTickets",
  "contentItems",
  "appSettings",
  "ownerActivity",
  "securityEvents",
  "cpRequests",
  "cdKeys",
  "googleAccounts",
  "adminCoinGrants",
  "giftOverrides",
  "giftTransactions",
  "coinSellers",
  "coinSales",
  "ownerRewardCatalog",
  "accountDeletionAudit"
];

const FIRESTORE_ROOT = "huka_voice_chat";
let firestore = null;
let firestoreSaveTimer = null;
let firestoreSaveQueue = Promise.resolve();
let firestoreCache = new Map();
let lastLocalDatabaseSave = { at: 0, ok: null, error: "" };
let lastFirestoreDatabaseSave = { at: 0, ok: null, error: "" };

if (firebaseReady) {
  try {
    firestore = admin.firestore();
    console.log("Firestore persistence enabled");
  } catch (error) {
    firebaseReady = false;
    console.error("Firestore initialization failed:", error.message);
  }
}

function cloneForFirestore(value) {
  return JSON.parse(JSON.stringify(value));
}

function firestoreDocId(key) {
  return Buffer.from(String(key), "utf8").toString("base64url");
}

function splitFirestorePayload(payload, maxBytes = 600000) {
  const chunks = [];
  let current = "";
  let currentBytes = 0;
  for (const character of payload) {
    const characterBytes = Buffer.byteLength(character, "utf8");
    if (current && currentBytes + characterBytes > maxBytes) {
      chunks.push(current);
      current = "";
      currentBytes = 0;
    }
    current += character;
    currentBytes += characterBytes;
  }
  if (current || chunks.length === 0) chunks.push(current);
  return chunks;
}

async function loadFirestoreDB() {
  if (!firestore) return;

  const rootRef = firestore.collection(FIRESTORE_ROOT).doc("state");
  const rootSnapshot = await rootRef.get();
  const remote = {};
  let remoteDocumentCount = 0;

  for (const mapName of FIRESTORE_MAPS) {
    const snapshot = await rootRef.collection(mapName).get();
    const map = {};
    const cache = new Map();

    for (const document of snapshot.docs) {
      let stored = document.data() || {};
      const key = String(stored.__hukaKey ?? document.id);
      if (stored.__hukaChunked === true) {
        const expectedChunks = Number(stored.__hukaChunkCount) || 0;
        const chunkSnapshot = await document.ref.collection("__hukaChunks").get();
        const chunks = chunkSnapshot.docs
          .map(item => item.data() || {})
          .sort((a, b) => Number(a.chunkIndex) - Number(b.chunkIndex));
        if (chunks.length !== expectedChunks || chunks.some((item, index) => Number(item.chunkIndex) !== index || typeof item.payload !== "string")) {
          throw new Error("Firestore chunk verification failed for " + mapName + "/" + key + "; refusing incomplete data load");
        }
        stored = JSON.parse(chunks.map(item => item.payload).join(""));
      }
      let value;
      if (Object.prototype.hasOwnProperty.call(stored, "__hukaValue")) {
        // Primitive map values are stored explicitly so strings/numbers survive Firestore round-trips.
        value = stored.__hukaValue;
      } else {
        value = { ...stored };
        delete value.__hukaKey;
        // Backward compatibility: older Firestore writes spread string values
        // into numeric character keys (for example "100002" -> 0:"1"...5:"3").
        if (mapName === "googleAccounts") {
          const keys = Object.keys(value);
          if (keys.length && keys.every(item => /^\d+$/.test(item))) {
            value = keys.sort((a,b) => Number(a)-Number(b)).map(item => String(value[item])).join("");
          }
        }
      }
      map[key] = value;
      cache.set(document.id, JSON.stringify(stored));
      remoteDocumentCount++;
    }

    remote[mapName] = map;
    firestoreCache.set(mapName, cache);
  }

  if (rootSnapshot.exists) {
    const metadata = rootSnapshot.data() || {};
    if (Number.isFinite(Number(metadata.nextUserId))) {
      remote.nextUserId = Number(metadata.nextUserId);
    }
    if (Number.isFinite(Number(metadata.nextRoomId))) {
      remote.nextRoomId = Number(metadata.nextRoomId);
    }
  }

  const rootData = rootSnapshot.exists ? (rootSnapshot.data() || {}) : {};
  if (rootData.initialized === true) {
    db = {
      ...db,
      ...remote,
      profiles: remote.profiles || {},
      staffRoles: remote.staffRoles || {},
      rooms: remote.rooms || {},
      inbox: remote.inbox || {},
      blockedUsers: remote.blockedUsers || {},
      families: remote.families || {},
      cpRequests: remote.cpRequests || {},
      cdKeys: remote.cdKeys || db.cdKeys,
      googleAccounts: remote.googleAccounts || {},
      adminCoinGrants: remote.adminCoinGrants || {},
      giftTransactions: Array.isArray(remote.giftTransactions) ? remote.giftTransactions : [],
      coinSellers: remote.coinSellers || {},
      coinSales: Array.isArray(remote.coinSales) ? remote.coinSales : [],
      ownerRewardCatalog: { ...(remote.ownerRewardCatalog || {}), ...(db.ownerRewardCatalog?.golden_profile_frame ? { golden_profile_frame: db.ownerRewardCatalog.golden_profile_frame } : {}), ...(db.ownerRewardCatalog?.gold_wings_frame ? { gold_wings_frame: db.ownerRewardCatalog.gold_wings_frame } : {}), ...(db.ownerRewardCatalog?.gold_crown_frame ? { gold_crown_frame: db.ownerRewardCatalog.gold_crown_frame } : {}), ...(db.ownerRewardCatalog?.pink_heart_frame ? { pink_heart_frame: db.ownerRewardCatalog.pink_heart_frame } : {}), ...(db.ownerRewardCatalog?.image_5_frame || db.ownerRewardCatalog?.emerald_inferno_frame || db.ownerRewardCatalog?.image_2_frame ? { image_5_frame: db.ownerRewardCatalog.image_5_frame } : {}), ...(db.ownerRewardCatalog?.emerald_inferno_frame || db.ownerRewardCatalog?.image_2_frame ? { emerald_inferno_frame: db.ownerRewardCatalog.emerald_inferno_frame } : {}), ...(db.ownerRewardCatalog?.image_2_frame ? { image_2_frame: db.ownerRewardCatalog.image_2_frame } : {}) }
    };
    if (db.ownerRewardCatalog?.golden_profile_frame || db.ownerRewardCatalog?.gold_wings_frame || db.ownerRewardCatalog?.gold_crown_frame || db.ownerRewardCatalog?.pink_heart_frame || db.ownerRewardCatalog?.image_5_frame || db.ownerRewardCatalog?.emerald_inferno_frame || db.ownerRewardCatalog?.image_2_frame) await persistFirestoreSnapshot(db);
    console.log("Firestore database loaded:", remoteDocumentCount, "records");
  } else {
    console.log("Firestore has no completed migration; preserving local database and syncing it");
    await persistFirestoreSnapshot(db);
  }
}

async function persistFirestoreSnapshot(snapshot) {
  if (!firestore) return;

  const rootRef = firestore.collection(FIRESTORE_ROOT).doc("state");
  const metadata = {
    nextUserId: Number(snapshot.nextUserId) || 100001,
    nextRoomId: Number(snapshot.nextRoomId) || 100001,
    updatedAt: Date.now(),
    schemaVersion: 1
    // Do not set initialized=false during routine saves. If a write is
    // interrupted, startup must still know that Firestore already contains
    // the authoritative database and must not overwrite it with local state.
  };

  await rootRef.set(metadata, { merge: true });

  for (const mapName of FIRESTORE_MAPS) {
    const source = snapshot[mapName] && typeof snapshot[mapName] === "object"
      ? snapshot[mapName]
      : {};
    const previous = firestoreCache.get(mapName) || new Map();

    // Refuse a catastrophic empty snapshot for the primary identity/data maps.
    // A transient bad in-memory state must never erase the whole live dataset.
    if (["profiles", "rooms", "googleAccounts"].includes(mapName) &&
        previous.size > 0 && Object.keys(source).length === 0) {
      throw new Error("Refusing empty Firestore snapshot for protected map: " + mapName);
    }

    const next = new Map();
    const writes = [];
    const chunkCleanup = [];

    for (const [key, value] of Object.entries(source)) {
      const docId = firestoreDocId(key);
      const recordRef = rootRef.collection(mapName).doc(docId);
      const clonedValue = cloneForFirestore(value);
      const fullStored = clonedValue !== null && typeof clonedValue === "object" && !Array.isArray(clonedValue)
        ? { ...clonedValue, __hukaKey: String(key) }
        : { __hukaKey: String(key), __hukaValue: clonedValue };
      const serialized = JSON.stringify(fullStored);
      next.set(docId, serialized);

      if (previous.get(docId) !== serialized) {
        if (Buffer.byteLength(serialized, "utf8") > 700000) {
          const chunks = splitFirestorePayload(serialized, 600000);
          // Write all payload chunks first. The existing parent document remains
          // readable until the complete new payload is safely present.
          for (let offset = 0; offset < chunks.length; offset += 400) {
            const batch = firestore.batch();
            for (let index = offset; index < Math.min(chunks.length, offset + 400); index++) {
              const chunkRef = recordRef.collection("__hukaChunks").doc("chunk-" + String(index).padStart(6, "0"));
              batch.set(chunkRef, { chunkIndex: index, payload: chunks[index] });
            }
            await batch.commit();
          }
          writes.push({
            type: "set",
            docId,
            stored: { __hukaKey: String(key), __hukaChunked: true, __hukaChunkCount: chunks.length }
          });
          chunkCleanup.push({ recordRef, keep: chunks.length });
        } else {
          writes.push({ type: "set", docId, stored: fullStored });
          chunkCleanup.push({ recordRef, keep: 0 });
        }
      }
    }

    for (const docId of previous.keys()) {
      if (!next.has(docId)) {
        const recordRef = rootRef.collection(mapName).doc(docId);
        writes.push({ type: "delete", docId });
        chunkCleanup.push({ recordRef, keep: 0 });
      }
    }

    for (let offset = 0; offset < writes.length; offset += 400) {
      const batch = firestore.batch();
      for (const item of writes.slice(offset, offset + 400)) {
        const ref = rootRef.collection(mapName).doc(item.docId);
        if (item.type === "delete") batch.delete(ref);
        else batch.set(ref, item.stored);
      }
      await batch.commit();
    }

    // Remove obsolete child chunks only after the new parent document is committed.
    for (const item of chunkCleanup) {
      const oldChunks = await item.recordRef.collection("__hukaChunks").get();
      const obsolete = oldChunks.docs.filter(doc => {
        const index = Number((doc.data() || {}).chunkIndex);
        return !Number.isInteger(index) || index < 0 || index >= item.keep;
      });
      for (let offset = 0; offset < obsolete.length; offset += 400) {
        const batch = firestore.batch();
        for (const doc of obsolete.slice(offset, offset + 400)) batch.delete(doc.ref);
        await batch.commit();
      }
    }

    firestoreCache.set(mapName, next);
  }

  await rootRef.set({ initialized: true, updatedAt: Date.now() }, { merge: true });
  lastFirestoreDatabaseSave = { at: Date.now(), ok: true, error: "" };
  console.log("Firestore database saved");
}


/* DAILY FIRESTORE SNAPSHOTS
   Writes a complete snapshot, verifies every map's record count, then
   retains a configurable history. Firebase billing/storage limits still apply. */
let automaticBackupRunning = false;
let lastAutomaticBackup = { at: 0, ok: null, error: "" };
async function runAutomaticFirestoreBackup() {
  if (!firestore || automaticBackupRunning) return;
  automaticBackupRunning = true;
  const backupId = "daily-" + new Date().toISOString().replace(/[:.]/g, "-");
  const backupRef = firestore.collection("huka_voice_chat_backups").doc(backupId);
  try {
    // Avoid a composite Firestore index: query completed backups by status,
    // then select the newest timestamp locally.
    const latest = await firestore.collection("huka_voice_chat_backups").where("status", "==", "completed").get();
    const latestAt = latest.docs.reduce((max, doc) => Math.max(max, Number(doc.data()?.createdAt) || 0), 0);
    if (latestAt && Date.now() - latestAt < 23 * 60 * 60 * 1000) {
      lastAutomaticBackup = { at: latestAt, ok: true, error: "" };
      return;
    }

    const snapshot = cloneForFirestore(db);
    const recordCounts = {};
    for (const mapName of FIRESTORE_MAPS) {
      const source = snapshot[mapName] && typeof snapshot[mapName] === "object" ? snapshot[mapName] : {};
      recordCounts[mapName] = Object.keys(source).length;
    }
    await backupRef.set({ createdAt: Date.now(), status: "writing", schemaVersion: 1, retentionPolicy: "lifetime", recordCounts });
    for (const mapName of FIRESTORE_MAPS) {
      const source = snapshot[mapName] && typeof snapshot[mapName] === "object" ? snapshot[mapName] : {};
      const records = backupRef.collection("maps").doc(mapName).collection("records");
      const entries = Object.entries(source);
      for (let offset = 0; offset < entries.length; offset += 350) {
        const batch = firestore.batch();
        const oversized = [];
        for (const [key, value] of entries.slice(offset, offset + 350)) {
          const recordRef = records.doc(firestoreDocId(key));
          const backupRecord = { __hukaKey: String(key), value: cloneForFirestore(value) };
          const serialized = JSON.stringify(backupRecord);
          if (Buffer.byteLength(serialized, "utf8") > 700000) {
            oversized.push({ recordRef, serialized });
            batch.set(recordRef, { __hukaKey: String(key), __hukaChunked: true, __hukaChunkCount: splitFirestorePayload(serialized, 600000).length });
          } else {
            batch.set(recordRef, backupRecord);
          }
        }
        await batch.commit();
        for (const item of oversized) {
          const chunks = splitFirestorePayload(item.serialized, 600000);
          for (let chunkOffset = 0; chunkOffset < chunks.length; chunkOffset += 400) {
            const chunkBatch = firestore.batch();
            for (let index = chunkOffset; index < Math.min(chunks.length, chunkOffset + 400); index++) {
              chunkBatch.set(item.recordRef.collection("__hukaChunks").doc("chunk-" + String(index).padStart(6, "0")), { chunkIndex: index, payload: chunks[index] });
            }
            await chunkBatch.commit();
          }
        }
      }
    }

    // Verify stored document counts before declaring this backup restorable.
    for (const mapName of FIRESTORE_MAPS) {
      const records = backupRef.collection("maps").doc(mapName).collection("records");
      const stored = await records.count().get();
      const actual = Number(stored.data()?.count) || 0;
      if (actual !== recordCounts[mapName]) {
        throw new Error("Backup verification failed for " + mapName + ": expected " + recordCounts[mapName] + ", found " + actual);
      }
    }

    await backupRef.set({ status: "completed", completedAt: Date.now(), nextUserId: Number(snapshot.nextUserId) || 100001, nextRoomId: Number(snapshot.nextRoomId) || 100001, verified: true }, { merge: true });

    // Lifetime retention: verified backups are never automatically pruned.
    // Storage/billing limits still apply; configure monitoring and external exports.
    lastAutomaticBackup = { at: Date.now(), ok: true, error: "" };
    console.log("Verified automatic Firestore backup completed:", backupId);
  } catch (error) {
    lastAutomaticBackup = { at: Date.now(), ok: false, error: String(error.message || "Automatic backup failed").slice(0, 180) };
    try { await backupRef.set({ status: "failed", error: lastAutomaticBackup.error, failedAt: Date.now() }, { merge: true }); } catch (_) {}
    recordRuntimeError("automatic_backup_failed", error, "Firestore daily backup");
  } finally {
    automaticBackupRunning = false;
  }
}

/* UNIQUE SEQUENTIAL IDS
   Keep numeric IDs increasing and never overwrite an existing profile or room. */
function allocateSequentialId(mapName, counterName) {
  db[mapName] ||= {};
  const minimumId = mapName === "profiles" ? 100002 : 100001;
  let candidate = Math.max(minimumId, Number(db[counterName]) || minimumId);

  for (const key of Object.keys(db[mapName])) {
    if (/^\d+$/.test(String(key))) {
      candidate = Math.max(candidate, Number(key) + 1);
    }
  }

  while (Object.prototype.hasOwnProperty.call(db[mapName], String(candidate))) {
    candidate++;
  }

  db[counterName] = candidate + 1;
  return String(candidate);
}

function pushHukaNotification(profileId, entry) {
  const id = "NTF-" + Date.now() + "-" + crypto.randomBytes(4).toString("hex");
  db.notifications ||= {};
  db.notifications[String(profileId)] ||= [];
  const item = { id, at: Date.now(), read: false, title: String(entry.title || "Huka update").slice(0, 90), message: String(entry.message || "").slice(0, 300), type: String(entry.type || "info").slice(0, 30), data: entry.data && typeof entry.data === "object" ? entry.data : {} };
  db.notifications[String(profileId)].unshift(item);
  db.notifications[String(profileId)] = db.notifications[String(profileId)].slice(0, 100);
  for (const [socketId, onlineUser] of online.entries()) if (String(onlineUser.id) === String(profileId)) io.to(socketId).emit("huka-notification", item);
  saveDB();
  return item;
}

function saveDB() {
  try {
    const temp = DB_FILE + ".tmp";
    fs.writeFileSync(temp, JSON.stringify(db, null, 2));
    fs.renameSync(temp, DB_FILE);
    lastLocalDatabaseSave = { at: Date.now(), ok: true, error: "" };
  } catch (error) {
    lastLocalDatabaseSave = { at: Date.now(), ok: false, error: String(error.message || "Local save failed").slice(0, 180) };
    console.error("Local database save error:", error.message);
  }

  if (firestore) {
    clearTimeout(firestoreSaveTimer);
    firestoreSaveTimer = setTimeout(() => {
      const snapshot = cloneForFirestore(db);
      firestoreSaveQueue = firestoreSaveQueue
        .then(() => persistFirestoreSnapshot(snapshot))
        .catch(error => {
          lastFirestoreDatabaseSave = { at: Date.now(), ok: false, error: String(error.message || "Firestore save failed").slice(0, 180) };
          console.error("Firestore database save error:", error.message);
        });
    }, 500);
  }
}





/* =========================================
   SECURE OWNER PANEL FOUNDATION
   Configure HUKA_OWNER_KEY in Render Environment.
========================================= */
const hukaOwnerSessions = new Map();
const hukaOwnerLoginAttempts = new Map();

function ownerKeyMatches(candidate) {
  const expected = String(process.env.HUKA_OWNER_KEY || "");
  const supplied = String(candidate || "");
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function ownerRecoveryKeyMatches(candidate) {
  const expected = String(process.env.HUKA_OWNER_RECOVERY_KEY || "");
  const supplied = String(candidate || "");
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected), b = Buffer.from(supplied);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function requireHukaOwner(req, res, next) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const session = hukaOwnerSessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    if (token) hukaOwnerSessions.delete(token);
    return res.status(401).json({ ok: false, message: "Owner login required." });
  }
  session.expiresAt = Date.now() + 4 * 60 * 60 * 1000;
  next();
}

app.get("/owner", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.sendFile(path.join(PUBLIC_DIR, "owner.html"));
});

function recordSecurityEvent(entry) {
  db.securityEvents ||= {};
  const id = "security_" + Date.now() + "_" + crypto.randomBytes(5).toString("hex");
  db.securityEvents[id] = { id, at: Date.now(), ...entry };
  const ordered = Object.values(db.securityEvents).sort((a,b) => Number(b.at)-Number(a.at)).slice(0,1000);
  db.securityEvents = Object.fromEntries(ordered.map(item => [String(item.id), item]));
}
app.post("/api/owner/login", async (req, res) => {
  const ip = String(req.ip || req.socket.remoteAddress || "unknown");
  const attempt = hukaOwnerLoginAttempts.get(ip) || { count: 0, resetAt: Date.now() + 15 * 60 * 1000 };
  if (attempt.resetAt <= Date.now()) { attempt.count = 0; attempt.resetAt = Date.now() + 15 * 60 * 1000; }
  if (attempt.count >= 8) {
    recordSecurityEvent({type:"security_alert",source:"owner",action:"login_rate_limited",details:"Owner login rate limit reached"}); saveDB();
    return res.status(429).json({ ok:false, message:"Too many attempts. Try again later." });
  }
  attempt.count += 1;
  hukaOwnerLoginAttempts.set(ip, attempt);
  try {
    if (!firebaseReady) return res.status(503).json({ok:false,message:"Google verification service unavailable."});
    const idToken = String(req.body?.idToken || "");
    if (!idToken) return res.status(400).json({ok:false,message:"Google sign-in is required."});
    const decoded = await admin.auth().verifyIdToken(idToken);
    const uid = String(decoded.uid || "");
    const ownerProfileId = "100002";
    const profile = db.profiles?.[ownerProfileId];
    db.googleAccounts ||= {};
    const rawGoogleMapping = db.googleAccounts[uid];
    let mappedProfileId = "";
    if (rawGoogleMapping && typeof rawGoogleMapping === "object" && !Array.isArray(rawGoogleMapping)) {
      if (Object.prototype.hasOwnProperty.call(rawGoogleMapping, "__hukaValue")) {
        mappedProfileId = String(rawGoogleMapping.__hukaValue || "");
      } else {
        const legacyKeys = Object.keys(rawGoogleMapping);
        if (legacyKeys.length && legacyKeys.every(key => /^\d+$/.test(key))) {
          mappedProfileId = legacyKeys.sort((a,b) => Number(a)-Number(b)).map(key => String(rawGoogleMapping[key])).join("");
        }
      }
    } else {
      mappedProfileId = String(rawGoogleMapping || "");
    }
    // Repair only when the Firebase-verified UID also matches the existing
    // Owner profile. Never overwrite a mapping to a different Huka ID.
    if (profile && String(profile.googleUid || "") === uid && (!rawGoogleMapping || (mappedProfileId === ownerProfileId && typeof rawGoogleMapping !== "string"))) {
      db.googleAccounts[uid] = ownerProfileId;
      mappedProfileId = ownerProfileId;
      saveDB();
    }
    if (!profile || String(profile.googleUid || "") !== uid || mappedProfileId !== ownerProfileId) {
      recordSecurityEvent({type:"security_alert",source:"owner",action:"failed_owner_google_login",profileId:ownerProfileId,details:"Google UID is not mapped to the designated Owner Huka ID"});
      saveDB();
      return res.status(403).json({ok:false,message:"This Google account is not verified as the Owner account for Huka ID 100002."});
    }
    hukaOwnerLoginAttempts.delete(ip);
    const token = crypto.randomBytes(32).toString("hex");
    hukaOwnerSessions.set(token, { profileId:ownerProfileId, uid, expiresAt:Date.now()+4*60*60*1000, createdAt:Date.now() });
    recordSecurityEvent({type:"login",source:"owner",action:"owner_google_login_success",profileId:ownerProfileId,userName:String(profile.name||"Huka Owner"),details:"Owner Panel accessed with verified Google account"});
    saveDB();
    res.set("Cache-Control","no-store");
    return res.json({ok:true,token,profileId:ownerProfileId,expiresIn:14400});
  } catch (error) {
    recordSecurityEvent({type:"security_alert",source:"owner",action:"failed_owner_google_login",details:"Owner Google token verification failed"});
    saveDB();
    return res.status(401).json({ok:false,message:"Google sign-in verification failed. Please sign in again."});
  }
});

app.post("/api/owner/logout", requireHukaOwner, (req, res) => {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  hukaOwnerSessions.delete(token);
  recordSecurityEvent({type:"session",source:"owner",action:"owner_logout",profileId:String(hukaOwnerSessions.get(token)?.profileId||"100002"),userName:"Huka Owner",details:"Owner Panel logout"});
  saveDB();
  res.json({ ok: true });
});

app.post("/api/owner/security/revoke-session", requireHukaOwner, (req, res) => {
  const requestedId = String(req.body?.profileId || "").trim();
  if (!/^\d{1,20}$/.test(requestedId)) return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
  if (requestedId === "100" || requestedId === "100002") return res.status(403).json({ok:false,message:"Owner session cannot be revoked from this control."});
  const targetId = requestedId;
  const sockets = [...online.entries()].filter(([,user]) => String(user.id) === targetId || String(user.displayId) === targetId);
  if (!sockets.length) return res.status(404).json({ok:false,message:"No active app session found for this Huka ID."});
  const target = sockets[0][1];
  for (const [socketId] of sockets) { const client = io.sockets.sockets.get(socketId); if (client) client.disconnect(true); online.delete(socketId); }
  recordSecurityEvent({type:"session",source:"owner",action:"owner_revoked_user_session",profileId:String(target.displayId||target.id),userName:String(target.name||"Huka User"),details:"Owner ended "+sockets.length+" active app session(s)"});
  saveDB();
  res.json({ok:true,revoked:sockets.length,message:"Active session(s) ended."});
});
app.post("/api/owner/security/revoke-all-owner-sessions", requireHukaOwner, (req, res) => {
  const revoked = [...hukaOwnerSessions.values()].filter(session => session.expiresAt > Date.now()).length;
  hukaOwnerSessions.clear();
  recordSecurityEvent({type:"session",source:"owner",action:"owner_all_sessions_revoked",profileId:"100",userName:"Huka Owner",details:"Owner ended all active Owner Panel sessions ("+revoked+")"});
  saveDB();
  res.set("Cache-Control","no-store");
  res.json({ok:true,revoked,message:"All Owner Panel sessions have been logged out. Sign in again to continue."});
});
app.get("/api/owner/security", requireHukaOwner, (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase().slice(0,60);
  const events = Object.values(db.securityEvents || {}).sort((a,b)=>Number(b.at)-Number(a.at)).filter(item => !search || [item.profileId,item.userName,item.source,item.action,item.details].some(value=>String(value||"").toLowerCase().includes(search))).slice(0,200).map(item=>({id:String(item.id),at:Number(item.at)||0,type:String(item.type||"event"),source:String(item.source||"app"),action:String(item.action||""),profileId:String(item.profileId||""),userName:String(item.userName||""),details:String(item.details||"")}));
  const sessions = [...online.entries()].map(([socketId,user])=>({sessionId:socketId,profileId:String(user.displayId||user.id||""),userName:String(user.name||"Huka User"),connectedAt:Number(io.sockets.sockets.get(socketId)?.data?.connectedAt)||0,roomId:String(io.sockets.sockets.get(socketId)?.data?.roomId||"")}));
  for (const session of hukaOwnerSessions.values()) if (session.expiresAt>Date.now()) sessions.push({sessionId:"owner-session",profileId:"100",userName:"Huka Owner",connectedAt:Number(session.createdAt)||0,roomId:"",source:"Owner Panel"});
  const alerts = Object.values(db.securityEvents||{}).filter(item=>item.type==="security_alert").sort((a,b)=>Number(b.at)-Number(a.at)).slice(0,100).map(item=>({id:String(item.id),at:Number(item.at)||0,action:String(item.action||""),details:String(item.details||"")}));
  res.set("Cache-Control","no-store"); res.json({ok:true,events,sessions,alerts,totals:{events:Object.keys(db.securityEvents||{}).length,activeSessions:sessions.length,alerts:alerts.length}});
});
// OWNER-VERIFIED LINK: owner must independently verify ownership of the old Huka ID.
app.post("/api/owner/accounts/link-google", requireHukaOwner, async (req, res) => {
  try {
    if (!firebaseReady) return res.status(503).json({ ok: false, message: "Google service unavailable." });
    const profileId = String(req.body?.profileId || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!/^\d{4,20}$/.test(profileId) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ ok: false, message: "Enter a valid Huka ID and Google email." });
    }
    const profile = db.profiles?.[profileId];
    if (!profile || String(profile.id) !== profileId) return res.status(404).json({ ok: false, message: "Huka ID not found." });
    if (profile.googleUid) return res.status(409).json({ ok: false, message: "This Huka ID already has a Google account linked." });
    const account = await admin.auth().getUserByEmail(email);
    if (!account.emailVerified) return res.status(400).json({ ok: false, message: "Google email must be verified first." });
    db.googleAccounts ||= {};
    const uid = String(account.uid);
    const existing = db.googleAccounts[uid];
    const linkedProfile = Object.entries(db.profiles || {}).find(([, p]) => String(p.googleUid || "") === uid);
    if ((existing && String(existing) !== profileId) || (linkedProfile && linkedProfile[0] !== profileId)) {
      return res.status(409).json({ ok: false, message: "This Google account is already linked to another Huka ID." });
    }
    profile.googleUid = uid;
    profile.googleEmail = String(account.email || email).toLowerCase();
    db.googleAccounts[uid] = profileId;
    saveDB();
    return res.json({ ok: true, profileId, email: profile.googleEmail, message: "Google account linked. Existing Huka data was preserved." });
  } catch (error) {
    if (error.code === "auth/user-not-found") return res.status(404).json({ ok: false, message: "Google account not found in Firebase Authentication. Ask the user to sign in with Google once, then retry." });
    console.error("Owner Google link error:", error.message);
    return res.status(500).json({ ok: false, message: "Could not link Google account." });
  }
});


const HUKA_STAFF_ROLES = [
  { id: "super_admin", name: "Super Admin", description: "Owner ke diye hue high-level app permissions" },
  { id: "admin", name: "Admin", description: "Daily app management" },
  { id: "moderator", name: "Moderator", description: "Chat and room moderation" },
  { id: "host", name: "Host", description: "Apne room ka management" },
  { id: "family", name: "Family Manager", description: "Family and member management" },
  { id: "event_manager", name: "Event Manager", description: "Events and competitions" },
  { id: "support", name: "Customer Support", description: "User help and complaints" },
  { id: "finance", name: "Finance", description: "Wallet and gift reports" },
  { id: "vip_manager", name: "VIP/SVIP Manager", description: "VIP and SVIP management" },
  { id: "content_manager", name: "Content Manager", description: "Banners, notices and app content" },
  { id: "coin_seller", name: "Coin Seller", description: "Owner-appointed Coin Seller; coin sales are managed through Owner controls" }
];

// Owner-only Google account replacement. Owner confirms the old link and Firebase verifies the new email.
app.post("/api/owner/accounts/change-google", requireHukaOwner, async (req, res) => {
  try {
    if (!firebaseReady) return res.status(503).json({ok:false,message:"Google service unavailable."});
    const profileId=String(req.body?.profileId||"").trim(),oldEmail=String(req.body?.oldEmail||"").trim().toLowerCase(),newEmail=String(req.body?.newEmail||"").trim().toLowerCase();
    if (!/^\d{4,20}$/.test(profileId)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(oldEmail)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)||oldEmail===newEmail) return res.status(400).json({ok:false,message:"Enter Huka ID, current linked email and a different new email."});
    const profile=db.profiles?.[profileId];
    if(!profile||String(profile.id)!==profileId)return res.status(404).json({ok:false,message:"Huka ID not found."});
    if(!profile.googleUid||String(profile.googleEmail||"").toLowerCase()!==oldEmail)return res.status(409).json({ok:false,message:"Current email does not match the account linked to this Huka ID."});
    const account=await admin.auth().getUserByEmail(newEmail);
    if(!account.emailVerified)return res.status(400).json({ok:false,message:"The new Google email must be verified first."});
    const uid=String(account.uid);
    const linked=Object.entries(db.profiles||{}).find(([id,p])=>id!==profileId&&String(p?.googleUid||"")===uid);
    if(linked||(db.googleAccounts?.[uid]&&String(db.googleAccounts[uid])!==profileId))return res.status(409).json({ok:false,message:"This Google account is already linked to another Huka ID."});
    const oldUid=String(profile.googleUid);db.googleAccounts||={};
    if(db.googleAccounts[oldUid]&&String(db.googleAccounts[oldUid])===profileId)delete db.googleAccounts[oldUid];
    profile.googleUid=uid;profile.googleEmail=String(account.email||newEmail).toLowerCase();db.googleAccounts[uid]=profileId;
    let revoked=0;for(const [token,session] of hukaStaffSessions.entries())if(String(session.profileId)===profileId){hukaStaffSessions.delete(token);revoked++;}
    recordSecurityEvent({type:"security_alert",source:"owner",action:"google_account_changed",profileId:String(profile.displayId||profileId),userName:String(profile.name||"Huka User"),details:"Owner replaced the linked Google account after confirming the current email and verified new email; staff sessions revoked: "+revoked});
    saveDB();res.set("Cache-Control","no-store");return res.json({ok:true,profileId,email:profile.googleEmail,revokedStaffSessions:revoked,message:"Google account changed. Active Staff Panel sessions were logged out."});
  }catch(error){
    if(error.code==="auth/user-not-found")return res.status(404).json({ok:false,message:"New Google account not found. Ask the user to sign in once, then retry."});
    console.error("Owner Google account change error:",error.message);return res.status(500).json({ok:false,message:"Could not change the linked Google account."});
  }
});

app.get("/api/owner/accounts/google", requireHukaOwner, (req, res) => {
  const accounts = Object.entries(db.profiles || {})
    .filter(([, profile]) => profile && profile.googleUid && profile.googleEmail)
    .map(([profileId, profile]) => ({
      profileId: String(profileId),
      email: String(profile.googleEmail).toLowerCase(),
      name: String(profile.name || "Huka User")
    }))
    .sort((a, b) => Number(a.profileId) - Number(b.profileId));
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, accounts });
});

const HUKA_PERMISSION_CATALOG = [{id:"staff_manage",name:"Create & Remove Host / Staff"},{id:"users",name:"User Directory"},{id:"user_moderation",name:"User Moderation Tools"},{id:"user_ban",name:"Ban Users"},{id:"user_unban",name:"Unban Users"},{id:"rooms",name:"Room Management"},{id:"room_seat_moderation",name:"Lock / Unlock Room Seats"},{id:"wallet",name:"Coin Management"},{id:"coin_sales_view",name:"View Coin Seller Sales"},{id:"svip",name:"SVIP Management"},{id:"gifts",name:"Gift Tools"},{id:"families",name:"Family Management"},{id:"events",name:"Event Management"},{id:"support",name:"Customer Support"},{id:"content",name:"Content Management"},{id:"reports",name:"Reports & Analytics"},{id:"my_room",name:"Host Room Tools"}];
function effectiveHukaStaffModules(assignment){const base=HUKA_STAFF_MODULES[assignment?.role]||[];const override=assignment?.permissions;if(!override||typeof override!=="object")return [...base];if(Number(override.expiresAt)>0&&Number(override.expiresAt)<=Date.now())return [...base];const allowed=new Set(base);for(const id of Array.isArray(override.deny)?override.deny:[])allowed.delete(id);for(const id of Array.isArray(override.allow)?override.allow:[])if(HUKA_PERMISSION_CATALOG.some(item=>item.id===id))allowed.add(id);return [...allowed];}
app.get("/api/owner/staff", requireHukaOwner, (req, res) => {
  db.staffRoles ||= {};
  res.set("Cache-Control", "no-store");
  res.json({
    ok: true,
    roles: HUKA_STAFF_ROLES,
    assignments: Object.entries(db.staffRoles).map(([profileId, item]) => ({
      profileId,
      role: item.role,
      roleName: HUKA_STAFF_ROLES.find(role => role.id === item.role)?.name || item.role,
      assignedAt: item.assignedAt || 0,
      active: item.active !== false,
      googleLinked: Boolean(db.profiles?.[profileId]?.googleUid)
    }))
  });
});

app.post("/api/owner/staff/assign", requireHukaOwner, (req, res) => {
  const profileId = String(req.body?.profileId || "").trim();
  const role = String(req.body?.role || "").trim();
  if (!/^\d{4,20}$/.test(profileId)) {
    return res.status(400).json({ ok: false, message: "Valid numeric user ID required." });
  }
  if (!HUKA_STAFF_ROLES.some(item => item.id === role)) {
    return res.status(400).json({ ok: false, message: "Select a valid staff role." });
  }
  const profile = db.profiles?.[profileId];
  if (!profile || String(profile.id) !== profileId) {
    return res.status(404).json({ ok: false, message: "User ID not found." });
  }
  db.staffRoles ||= {};
  const previousRole = db.staffRoles[profileId]?.role || "";
  db.staffRoles[profileId] = { role, assignedAt: Date.now(), active: true, assignedById: "100002", assignedByRole: "owner", ownerManaged: true };
  db.coinSellers ||= {};
  if (role === "coin_seller") {
    const existingSeller = db.coinSellers[profileId] || {};
    db.coinSellers[profileId] = { profileId, name: String(profile.name || "Huka User"), active: true, stock: Math.max(0, Number(existingSeller.stock) || 0), commissionRate: Math.max(0, Number(existingSeller.commissionRate) || 0), createdAt: Number(existingSeller.createdAt) || Date.now(), updatedAt: Date.now() };
  } else if (previousRole === "coin_seller" && db.coinSellers[profileId]) {
    db.coinSellers[profileId].active = false;
    db.coinSellers[profileId].updatedAt = Date.now();
  }
  saveDB();
  res.json({ ok: true, profileId, role, roleName: HUKA_STAFF_ROLES.find(item => item.id === role).name });
});

app.post("/api/owner/staff/remove", requireHukaOwner, (req, res) => {
  const profileId = String(req.body?.profileId || "").trim();
  if (!/^\\d{4,20}$/.test(profileId)) return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
  if (profileId === "100" || profileId === "100002") return res.status(403).json({ok:false,message:"Owner role cannot be removed."});
  const assignment = db.staffRoles?.[profileId];
  if (!assignment) return res.status(404).json({ ok: false, message: "Staff assignment not found." });
  const removedRole = String(assignment.role || "");
  delete db.staffRoles[profileId];
  if (removedRole === "coin_seller" && db.coinSellers?.[profileId]) {
    db.coinSellers[profileId].active = false;
    db.coinSellers[profileId].updatedAt = Date.now();
  }
  let revokedStaffSessions = 0;
  for (const [sessionToken, session] of hukaStaffSessions.entries()) {
    if (String(session.profileId) === profileId) {
      hukaStaffSessions.delete(sessionToken);
      revokedStaffSessions++;
    }
  }
  const profile = db.profiles?.[profileId] || {};
  recordSecurityEvent({type:"staff",source:"owner",action:"staff_role_removed",profileId:String(profile.displayId||profileId),userName:String(profile.name||"Huka User"),details:"Owner removed "+removedRole+" role; revoked "+revokedStaffSessions+" active Staff Panel session(s)."});
  recordOwnerActivity({type:"staff",action:"staff_role_removed",profileId,userName:String(profile.name||"Huka User"),details:"Owner removed "+removedRole+" role and revoked active staff sessions."});
  saveDB();
  res.set("Cache-Control","no-store");
  res.json({ ok: true, profileId, removedRole, revokedStaffSessions, message:"Staff role removed. Active Staff Panel sessions have been logged out." });
});
app.get("/api/owner/staff/permissions/:profileId",requireHukaOwner,(req,res)=>{const profileId=String(req.params.profileId||"").trim(),assignment=db.staffRoles?.[profileId];if(!assignment||assignment.active===false)return res.status(404).json({ok:false,message:"Active staff assignment not found."});res.set("Cache-Control","no-store");res.json({ok:true,profileId,role:assignment.role,roleName:HUKA_STAFF_ROLES.find(x=>x.id===assignment.role)?.name||assignment.role,modules:HUKA_PERMISSION_CATALOG,base:HUKA_STAFF_MODULES[assignment.role]||[],effective:effectiveHukaStaffModules(assignment),permissions:assignment.permissions||{allow:[],deny:[]}});});
app.post("/api/owner/staff/permissions",requireHukaOwner,(req,res)=>{const profileId=String(req.body?.profileId||"").trim(),assignment=db.staffRoles?.[profileId];if(!assignment||assignment.active===false)return res.status(404).json({ok:false,message:"Active staff assignment not found."});const valid=new Set(HUKA_PERMISSION_CATALOG.map(x=>x.id));const allow=Array.isArray(req.body?.allow)?[...new Set(req.body.allow.map(String))]:[];const deny=Array.isArray(req.body?.deny)?[...new Set(req.body.deny.map(String))]:[];if([...allow,...deny].some(id=>!valid.has(id)))return res.status(400).json({ok:false,message:"Unknown permission selected."});const hours=Math.max(0,Math.min(8760,Number(req.body?.durationHours)||0));const previous=assignment.permissions||{allow:[],deny:[]};assignment.permissions={allow:allow.filter(id=>!deny.includes(id)),deny,expiresAt:hours?Date.now()+hours*3600000:0};assignment.permissionsUpdatedAt=Date.now();assignment.permissionsUpdatedBy="100002";db.staffPermissionHistory||=[];db.staffPermissionHistory.unshift({profileId,at:Date.now(),by:"100002",allow:assignment.permissions.allow,deny,expiresAt:assignment.permissions.expiresAt,previous});db.staffPermissionHistory=db.staffPermissionHistory.slice(0,2000);recordOwnerActivity({type:"staff",action:"permissions_updated",profileId,userName:String(db.profiles?.[profileId]?.name||"Staff"),details:"Custom staff permissions updated"+(hours?" for "+hours+" hour(s)":" permanently")});saveDB();res.json({ok:true,message:"Custom permissions saved."+(hours?" Temporary access expires automatically.":""),effective:effectiveHukaStaffModules(assignment)});});
app.post("/api/owner/staff/permissions/reset",requireHukaOwner,(req,res)=>{const profileId=String(req.body?.profileId||"").trim(),assignment=db.staffRoles?.[profileId];if(!assignment)return res.status(404).json({ok:false,message:"Staff assignment not found."});db.staffPermissionHistory||=[];db.staffPermissionHistory.unshift({profileId,at:Date.now(),by:"100002",action:"reset_to_role_defaults",previous:assignment.permissions||null});db.staffPermissionHistory=db.staffPermissionHistory.slice(0,2000);delete assignment.permissions;delete assignment.permissionsUpdatedAt;delete assignment.permissionsUpdatedBy;recordOwnerActivity({type:"staff",action:"permissions_reset",profileId,userName:String(db.profiles?.[profileId]?.name||"Staff"),details:"Restored default role permissions"});saveDB();res.json({ok:true,message:"Default role permissions restored.",effective:effectiveHukaStaffModules(assignment)});});


app.get("/api/owner/staff/governance",requireHukaOwner,(req,res)=>{db.staffPermissionHistory||=[];db.staffActivityLog||=[];db.staffApprovalRequests||=[];res.set("Cache-Control","no-store");res.json({ok:true,permissionHistory:db.staffPermissionHistory.slice(0,150),activity:db.staffActivityLog.slice(0,200),approvals:db.staffApprovalRequests.slice(0,150),staff:Object.entries(db.staffRoles||{}).map(([profileId,a])=>({profileId,role:a.role,active:a.active!==false,blocked:a.staffAccessBlocked===true,expiresAt:Number(a.permissions?.expiresAt)||0}))});});
app.post("/api/owner/staff/emergency-access",requireHukaOwner,(req,res)=>{const profileId=String(req.body?.profileId||"").trim(),a=db.staffRoles?.[profileId];if(!a||profileId==="100002"||profileId==="100")return res.status(404).json({ok:false,message:"Staff member not found or protected."});a.staffAccessBlocked=req.body?.blocked===true;let revoked=0;if(a.staffAccessBlocked){for(const [t,x] of hukaStaffSessions.entries())if(String(x.profileId)===profileId){hukaStaffSessions.delete(t);revoked++;}}recordOwnerActivity({type:"staff",action:a.staffAccessBlocked?"emergency_access_block":"emergency_access_restore",profileId,userName:String(db.profiles?.[profileId]?.name||"Staff"),details:"Owner "+(a.staffAccessBlocked?"blocked":"restored")+" staff access; "+revoked+" session(s) revoked."});saveDB();res.json({ok:true,blocked:a.staffAccessBlocked,revokedSessions:revoked});});
app.post("/api/staff/approval-requests",requireHukaStaff,(req,res)=>{db.staffApprovalRequests||=[];const action=String(req.body?.action||"").trim().slice(0,80),details=String(req.body?.details||"").trim().slice(0,500);if(!action||details.length<5)return res.status(400).json({ok:false,message:"Add an action and details."});const item={id:"staff_approval_"+Date.now()+"_"+crypto.randomBytes(4).toString("hex"),profileId:String(req.hukaStaff.profileId),role:req.hukaStaff.role,action,details,status:"pending",createdAt:Date.now()};db.staffApprovalRequests.unshift(item);db.staffApprovalRequests=db.staffApprovalRequests.slice(0,1000);saveDB();res.json({ok:true,request:item,message:"Approval request sent to Owner."});});
app.post("/api/owner/staff/approval-decision",requireHukaOwner,(req,res)=>{db.staffApprovalRequests||=[];const item=db.staffApprovalRequests.find(x=>x.id===String(req.body?.id||""));if(!item)return res.status(404).json({ok:false,message:"Approval request not found."});if(item.status!=="pending")return res.status(409).json({ok:false,message:"Request already reviewed."});const decision=String(req.body?.decision||"");if(!["approved","rejected"].includes(decision))return res.status(400).json({ok:false,message:"Invalid decision."});item.status=decision;item.reviewedAt=Date.now();item.reviewedBy="100002";item.ownerNote=String(req.body?.note||"").slice(0,300);saveDB();res.json({ok:true,message:"Request "+decision+"."});});
// Staff sessions are short-lived and held in memory; every staff API checks role server-side.
const hukaStaffSessions = new Map();

function requireHukaStaff(req, res, next) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const session = hukaStaffSessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    if (token) hukaStaffSessions.delete(token);
    return res.status(401).json({ ok: false, message: "Staff login required." });
  }
  const assignment = db.staffRoles?.[session.profileId];
  if (!assignment || assignment.active === false || assignment.staffAccessBlocked === true || assignment.role !== session.role) {
    hukaStaffSessions.delete(token);
    return res.status(403).json({ ok: false, message: "Your staff access is no longer active." });
  }
  req.hukaStaff = session;
  next();
}

const HUKA_STAFF_MODULES = {
  // Staff user directory is read-only; Ban/Unban is Owner-only.
  super_admin: ["users", "rooms", "wallet", "svip", "gifts", "families", "events", "support", "content", "reports"],
  admin: ["users", "rooms", "gifts", "families", "events", "support", "content", "reports"],
  moderator: ["rooms", "users", "support"],
  host: ["my_room"],
  family: ["families"],
  event_manager: ["events"],
  support: ["support", "users"],
  // Finance can view reports, not adjust user wallets.
  finance: ["reports"],
  vip_manager: ["svip", "users"],
  content_manager: ["content"],
  // Coin Seller has no general staff-dashboard modules.
  coin_seller: []
};


function staffAssignableRoles(role) {
 const rank={super_admin:90,admin:80,moderator:30,host:20,family:20,event_manager:20,support:20,finance:20,vip_manager:20,content_manager:20,coin_seller:0};
 return HUKA_STAFF_ROLES.filter(item=>item.id!=="super_admin"&&item.id!=="coin_seller"&&(rank[item.id]||0)<(rank[role]||0));
}
// Staff appointments and removals are Owner-only. Keep legacy staff endpoints closed.
app.post("/api/staff/roles/assign",requireHukaStaff,(req,res)=>{
  return res.status(403).json({ok:false,message:"Only Owner ID 100002 can assign staff roles."});
});
app.post("/api/staff/roles/remove",requireHukaStaff,(req,res)=>{
  return res.status(403).json({ok:false,message:"Only Owner ID 100002 can remove staff roles."});
});

app.get("/api/staff/coin-seller-sales",requireHukaStaff,(req,res,next)=>requireStaffModule("coin_sales_view",req,res,next),(req,res)=>{const sales=Array.isArray(db.coinSales)?db.coinSales:[];res.set("Cache-Control","no-store");res.json({ok:true,totalSales:sales.length,recentSales:sales.slice(-100).reverse().map(x=>({sellerId:String(x.sellerId||""),buyerId:String(x.buyerId||""),amount:Number(x.amount)||0,status:String(x.status||""),commissionCoins:Number(x.commissionCoins)||0,at:Number(x.at)||0,reference:String(x.reference||"")}))});});

app.get("/staff", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.sendFile(path.join(PUBLIC_DIR, "staff.html"));
});



/* Staff-managed announcements and in-app content catalogue. */

/* Public, read-only feed for enabled staff announcements. */
app.get("/api/content/announcements", (req, res) => {
  const items = Object.values(db.contentItems || {})
    .filter(item => item.enabled === true && String(item.audience || "all") === "all")
    .sort((a,b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0))
    .slice(0, 10)
    .map(item => ({
      id: String(item.id || ""),
      title: String(item.title || "").slice(0, 80),
      message: String(item.message || "").slice(0, 1200),
      type: String(item.type || "notice")
    }));
  res.set("Cache-Control", "no-store");
  res.json({ok:true, items});
});

app.get("/api/staff/content", requireHukaStaff, (req, res, next) =>
  requireStaffModule("content", req, res, next), (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 80);
  const items = Object.values(db.contentItems || {}).filter(item =>
    !search || String(item.title || "").toLowerCase().includes(search) ||
    String(item.id || "").toLowerCase().includes(search) ||
    String(item.message || "").toLowerCase().includes(search)
  ).sort((a,b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0))
   .slice(0, 100).map(item => ({...item}));
  res.set("Cache-Control", "no-store");
  res.json({ok:true, items});
});
app.post("/api/staff/content/save", requireHukaStaff, (req, res, next) =>
  requireStaffModule("content", req, res, next), (req, res) => {
  db.contentItems ||= {};
  const itemId = String(req.body?.itemId || "").trim();
  const existing = itemId ? db.contentItems[itemId] : null;
  if (itemId && !existing) return res.status(404).json({ok:false,message:"Content item not found."});
  const title = String(req.body?.title || "").trim().slice(0, 80);
  const message = String(req.body?.message || "").trim().slice(0, 1200);
  const type = String(req.body?.type || "notice").trim();
  const audience = String(req.body?.audience || "all").trim();
  if (title.length < 3) return res.status(400).json({ok:false,message:"Title must be at least 3 characters."});
  if (message.length < 5) return res.status(400).json({ok:false,message:"Message must be at least 5 characters."});
  if (!["notice","maintenance","promotion","update"].includes(type)) return res.status(400).json({ok:false,message:"Choose a valid content type."});
  if (!["all","rooms","new_users"].includes(audience)) return res.status(400).json({ok:false,message:"Choose a valid audience."});
  const id = itemId || ("CT" + Date.now() + Math.random().toString(36).slice(2,6).toUpperCase());
  const item = existing || {id, createdAt:Date.now(), history:[]};
  Object.assign(item,{title,message,type,audience,enabled:req.body?.enabled === true,updatedAt:Date.now(),updatedBy:String(req.hukaStaff.profileId)});
  item.history ||= [];
  item.history.unshift({action:existing?"update":"create",staffId:String(req.hukaStaff.profileId),createdAt:Date.now()});
  item.history = item.history.slice(0,50);
  db.contentItems[id] = item;
  saveDB();
  res.json({ok:true,message:existing?"Content updated.":"Content created.",item});
});
app.post("/api/staff/content/toggle", requireHukaStaff, (req, res, next) =>
  requireStaffModule("content", req, res, next), (req, res) => {
  const item = db.contentItems?.[String(req.body?.itemId || "")];
  if (!item) return res.status(404).json({ok:false,message:"Content item not found."});
  item.enabled = req.body?.enabled === true;
  item.updatedAt = Date.now(); item.updatedBy = String(req.hukaStaff.profileId);
  item.history ||= [];
  item.history.unshift({action:item.enabled?"enable":"disable",staffId:String(req.hukaStaff.profileId),createdAt:Date.now()});
  item.history = item.history.slice(0,50);
  saveDB();
  res.json({ok:true,message:item.enabled?"Content enabled.":"Content disabled."});
});

app.get("/api/staff/reports", requireHukaStaff, (req, res, next) =>
  requireStaffModule("reports", req, res, next), (req, res) => {
  const profiles = Object.entries(db.profiles || {}).filter(([id]) => String(id) !== "100002");
  const allProfiles = Object.values(db.profiles || {});
  const allRooms = new Set([...Object.keys(db.rooms || {}), ...rooms.keys()]);
  const tickets = Object.values(db.supportTickets || {});
  const events = Object.values(db.events || {});
  const now = Date.now();
  const recent = timestamp => Number(timestamp || 0) >= now - 7 * 24 * 60 * 60 * 1000;
  let totalCoins = 0, totalGifts = 0, activeSvip = 0, walletActions = 0, walletAdded = 0, walletDeducted = 0;
  let staffActions = 0, staffWalletActions = 0, staffSvipActions = 0, staffFamilyActions = 0, staffEventActions = 0, staffSupportActions = 0;
  for (const profile of allProfiles) {
    totalCoins += Math.max(0, Number(profile.coins) || 0);
    totalGifts += Math.max(0, Number(profile.totalGifts) || 0);
    if (Number(profile.svipUntil) > now && Number(profile.svipLevel) > 0) activeSvip++;
    for (const item of (Array.isArray(profile.walletHistory) ? profile.walletHistory : Object.values(profile.walletHistory || {}))) {
      walletActions++;
      const amount = Number(item.amount) || 0;
      if (amount > 0) walletAdded += amount;
      if (amount < 0) walletDeducted += Math.abs(amount);
      if (item.staffId) { staffActions++; staffWalletActions++; }
    }
    for (const item of profile.svipHistory || []) if (item.staffId) { staffActions++; staffSvipActions++; }
  }
  for (const family of Object.values(db.families || {})) {
    for (const item of family.managementHistory || []) if (item.staffId) { staffActions++; staffFamilyActions++; }
  }
  for (const event of events) {
    for (const item of event.history || []) if (item.staffId) { staffActions++; staffEventActions++; }
  }
  for (const ticket of tickets) {
    for (const item of ticket.history || []) if (item.staffId) { staffActions++; staffSupportActions++; }
    for (const item of ticket.replies || []) if (item.staffId) { staffActions++; staffSupportActions++; }
  }
  const ticketCounts = {pending:0,in_progress:0,resolved:0};
  for (const ticket of tickets) if (Object.prototype.hasOwnProperty.call(ticketCounts,ticket.status)) ticketCounts[ticket.status]++;
  const roles = Object.values(db.staffRoles || {});
  const roleCounts = {};
  for (const value of roles) {
    const role = typeof value === "string" ? value : value?.role;
    if (role) roleCounts[role] = (roleCounts[role] || 0) + 1;
  }
  const report = {
    generatedAt: now,
    users: {total:profiles.length, blocked:Object.keys(db.blockedUsers || {}).filter(id=>String(id)!=="100002").length},
    rooms: {total:allRooms.size, online:[...rooms.values()].filter(room=>room.members?.size>0).length},
    wallet: {totalCoins, walletActions, coinsAdded:walletAdded, coinsDeducted:walletDeducted},
    gifts: {totalSent:totalGifts, catalogueEnabled:getEffectiveGifts().length},
    svip: {active:activeSvip},
    events: {total:events.length, enabled:events.filter(event=>event.enabled===true).length},
    support: {total:tickets.length,...ticketCounts},
    staff: {assigned:Object.keys(db.staffRoles || {}).length, roles:roleCounts, auditedActions:staffActions,
      walletActions:staffWalletActions, svipActions:staffSvipActions, familyActions:staffFamilyActions,
      eventActions:staffEventActions, supportActions:staffSupportActions}
  };
  res.set("Cache-Control","no-store");
  res.json({ok:true,report});
});

app.get("/api/staff/me", requireHukaStaff, (req, res) => {
  const profile = db.profiles?.[req.hukaStaff.profileId];
  const role = HUKA_STAFF_ROLES.find(item => item.id === req.hukaStaff.role);
  if (!profile || !role) return res.status(403).json({ ok: false, message: "Staff profile unavailable." });
  res.set("Cache-Control", "no-store");
  res.json({
    ok: true,
    profileId: req.hukaStaff.profileId,
    name: profile.name || "Huka User",
    role: role.id,
    roleName: role.name,
    modules: effectiveHukaStaffModules(db.staffRoles?.[req.hukaStaff.profileId]),
    defaultModules: HUKA_STAFF_MODULES[role.id] || [],
    canManageStaff: role.id === "super_admin" || role.id === "admin",
    assignableRoles: staffAssignableRoles(role.id)
  });
});

app.post("/api/staff/logout", requireHukaStaff, (req, res) => {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  hukaStaffSessions.delete(token);
  res.json({ ok: true });
});

// STAFF GOOGLE LOGIN: verify Google identity and match the Owner-assigned Huka profile.
app.post("/api/staff/google-login", async (req, res) => {
  try {
    if (!firebaseReady) {
      return res.status(503).json({ ok: false, message: "Google Login service unavailable." });
    }
    const idToken = String(req.body?.idToken || "");
    if (!idToken) return res.status(400).json({ ok: false, message: "Google token missing." });

    const decoded = await admin.auth().verifyIdToken(idToken);
    const googleUid = String(decoded.uid || "");
    const match = Object.entries(db.profiles || {}).find(([, profile]) =>
      String(profile.googleUid || "") === googleUid
    );

    if (!match) {
      return res.status(403).json({ ok: false, message: "This Google account is not linked to a Huka profile. First link Google from that Huka account." });
    }

    const [profileId, profile] = match;
    const assignment = db.staffRoles?.[profileId];
    if (!assignment || assignment.active === false) {
      return res.status(403).json({ ok: false, message: "No active staff role is assigned to this Huka ID." });
    }

    const role = HUKA_STAFF_ROLES.find(item => item.id === assignment.role);
    if (!role) return res.status(403).json({ ok: false, message: "Staff role is not valid." });

    const staffToken = crypto.randomBytes(32).toString("hex");
    hukaStaffSessions.set(staffToken, {
      profileId,
      role: role.id,
      expiresAt: Date.now() + 2 * 60 * 60 * 1000
    });

    res.set("Cache-Control", "no-store");
    return res.json({
      ok: true,
      token: staffToken,
      expiresIn: 7200,
      profileId,
      name: profile.name || "Huka User",
      role: role.id,
      roleName: role.name,
      email: decoded.email || ""
    });
  } catch (error) {
    console.error("Staff Google Login Error:", error.message);
    return res.status(401).json({ ok: false, message: "Google verification failed." });
  }
});


function requireHukaCoinSeller(req,res,next){
  if(req.hukaStaff?.role!=="coin_seller") return res.status(403).json({ok:false,message:"Coin Seller access only."});
  const seller=db.coinSellers?.[String(req.hukaStaff.profileId)];
  if(!seller||seller.active!==true) return res.status(403).json({ok:false,message:"Your Coin Seller assignment is inactive."});
  req.hukaCoinSeller=seller;
  next();
}

app.get("/coin-seller",(req,res)=>{
  res.set("Cache-Control","no-store");
  res.sendFile(path.join(PUBLIC_DIR,"coin-seller.html"));
});

app.get("/api/coin-seller/me",requireHukaStaff,requireHukaCoinSeller,(req,res)=>{
  const seller=req.hukaCoinSeller;
  const sales=(db.coinSales||[]).filter(x=>String(x.sellerId)===String(req.hukaStaff.profileId)).slice(-50).reverse();
  res.set("Cache-Control","no-store");
  res.json({ok:true,profileId:String(req.hukaStaff.profileId),name:String(db.profiles?.[req.hukaStaff.profileId]?.name||"Coin Seller"),stock:Math.max(0,Number(seller.stock)||0),commissionRate:Math.max(0,Number(seller.commissionRate)||0),sales});
});

app.post("/api/coin-seller/sale",requireHukaStaff,requireHukaCoinSeller,(req,res)=>{
  const sellerId=String(req.hukaStaff.profileId);
  const buyerId=String(req.body?.buyerId||"").trim();
  const amount=Number(req.body?.amount);
  const reference=String(req.body?.reference||"").trim().slice(0,100);
  if(!/^\\d{1,20}$/.test(buyerId)||buyerId===sellerId||buyerId==="100002"||buyerId==="100") return res.status(400).json({ok:false,message:"Enter a valid non-owner Buyer Huka ID different from yours."});
  if(!Number.isSafeInteger(amount)||amount<1||amount>1000000000) return res.status(400).json({ok:false,message:"Enter a positive whole-number coin amount."});
  const seller=db.coinSellers?.[sellerId], buyer=db.profiles?.[buyerId];
  if(!seller||seller.active!==true) return res.status(403).json({ok:false,message:"Seller access is inactive."});
  if(!buyer) return res.status(404).json({ok:false,message:"Buyer Huka ID not found."});
  const stock=Math.max(0,Number(seller.stock)||0);
  if(stock<amount) return res.status(400).json({ok:false,message:"Not enough coin stock. Contact Huka Owner."});
  const oldCoins=Math.max(0,Math.floor(Number(buyer.coins)||0)),newCoins=oldCoins+amount;
  if(!Number.isSafeInteger(newCoins)) return res.status(400).json({ok:false,message:"Buyer wallet balance would exceed the safe limit."});
  const commissionRate=Math.max(0,Number(seller.commissionRate)||0);
  const commissionCoins=Math.floor(amount*commissionRate/100);
  const sale={id:"coin_sale_"+Date.now()+"_"+crypto.randomBytes(5).toString("hex"),sellerId,buyerId,amount,commissionRate,commissionCoins,reference,at:Date.now(),status:"completed"};
  seller.stock=stock-amount;seller.updatedAt=Date.now();
  buyer.coins=newCoins;buyer.walletHistory||=[];
  buyer.walletHistory.unshift({id:sale.id,type:"coin_seller_purchase",amount,note:"Coins supplied by Huka Coin Seller "+sellerId,oldBalance:oldCoins,newBalance:newCoins,date:Date.now()});
  buyer.walletHistory=buyer.walletHistory.slice(0,100);
  db.coinSales||=[];db.coinSales.push(sale);db.coinSales=db.coinSales.slice(-5000);
  recordOwnerActivity({type:"coin_seller",action:"seller_sale",profileId:sellerId,userName:String(db.profiles?.[sellerId]?.name||"Coin Seller"),amount,details:"Buyer "+buyerId+"; reference "+reference});
  saveDB();
  for(const [socketId,user] of online.entries()){
    if(String(user.id)===buyerId||String(user.displayId)===buyerId){user.coins=newCoins;io.to(socketId).emit("profile-update",{id:buyerId,coins:newCoins});}
  }
  res.json({ok:true,message:"Sale recorded and buyer Huka Wallet credited.",sale:{id:sale.id,buyerId,amount},remainingStock:seller.stock,buyerBalance:newCoins});
});

function requireStaffModule(moduleName, req, res, next) {
  const assignment = db.staffRoles?.[req.hukaStaff?.profileId];
  const allowed = effectiveHukaStaffModules(assignment);
  if (!allowed.includes(moduleName)) {
    return res.status(403).json({ ok: false, message: "Your staff role does not have access to this module." });
  }
  db.staffActivityLog ||= []; db.staffActivityLog.unshift({profileId:String(req.hukaStaff?.profileId||""),role:String(req.hukaStaff?.role||""),at:Date.now(),method:String(req.method||""),path:String(req.originalUrl||req.path||"").split("?")[0].slice(0,180),module:String(moduleName)}); db.staffActivityLog=db.staffActivityLog.slice(0,5000); saveDB();
  next();
}

function requireAnyStaffModule(moduleNames, req, res, next) {
  const assignment=db.staffRoles?.[req.hukaStaff?.profileId],allowed=effectiveHukaStaffModules(assignment);
  if(!moduleNames.some(name=>allowed.includes(name)))return res.status(403).json({ok:false,message:"Your Owner-assigned permissions do not allow this action."});
  db.staffActivityLog||=[];db.staffActivityLog.unshift({profileId:String(req.hukaStaff?.profileId||""),role:String(req.hukaStaff?.role||""),at:Date.now(),method:String(req.method||""),path:String(req.originalUrl||req.path||"").split("?")[0].slice(0,180),module:moduleNames.filter(name=>allowed.includes(name)).join(",")});db.staffActivityLog=db.staffActivityLog.slice(0,5000);saveDB();next();
}

// Staff wallet view and audited coin adjustments. Wallet permission is checked server-side.
app.get("/api/staff/wallet/users", requireHukaStaff, (req, res, next) =>
  requireStaffModule("wallet", req, res, next), (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 60);
  const users = Object.entries(db.profiles || {})
    .filter(([id, profile]) => {
      const publicId = id === "100002" ? "100" : id;
      return id !== "100002" && (!search || publicId.includes(search) ||
        String(profile?.name || "").toLowerCase().includes(search));
    })
    .slice(0, 100)
    .map(([id, profile]) => ({
      profileId: id,
      displayId: id,
      name: String(profile?.name || "Huka User"),
      coins: Math.max(0, Math.floor(Number(profile?.coins) || 0)),
      level: Number(profile?.level) || 1
    }));
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, users });
});

app.post("/api/staff/wallet/adjust", requireHukaStaff, (req, res, next) =>
  requireStaffModule("wallet", req, res, next), (req, res) => {
  const requestedId = String(req.body?.profileId || "").trim();
  const action = String(req.body?.action || "").trim();
  const amount = Number(req.body?.amount);
  const reason = String(req.body?.reason || "").trim().slice(0, 250);
  if (!/^\d{1,20}$/.test(requestedId)) return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
  if (requestedId === "100" || requestedId === "100002") return res.status(403).json({ok:false,message:"The Owner wallet cannot be changed by Staff."});
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000000) return res.status(400).json({ok:false,message:"Coin amount must be 1 to 1,000,000."});
  if (!["add","deduct"].includes(action)) return res.status(400).json({ok:false,message:"Choose add or deduct."});
  if (reason.length < 4) return res.status(400).json({ok:false,message:"Enter a reason of at least 4 characters."});
  const profile = db.profiles?.[requestedId];
  if (!profile) return res.status(404).json({ok:false,message:"User not found."});
  const oldCoins = Math.max(0, Math.floor(Number(profile.coins) || 0));
  const newCoins = action === "add" ? oldCoins + amount : oldCoins - amount;
  if (!Number.isSafeInteger(newCoins) || newCoins < 0) return res.status(400).json({ok:false,message:"Not enough coins for this deduction."});
  profile.coins = newCoins;
  profile.walletHistory ||= [];
  profile.walletHistory.unshift({
    id: "staff_wallet_" + Date.now() + "_" + crypto.randomBytes(4).toString("hex"),
    type: action === "add" ? "staff_coin_add" : "staff_coin_deduct",
    amount: action === "add" ? amount : -amount,
    note: reason,
    staffId: String(req.hukaStaff.profileId),
    oldBalance: oldCoins,
    newBalance: newCoins,
    date: Date.now()
  });
  profile.walletHistory = profile.walletHistory.slice(0, 100);
  saveDB();
  for (const [socketId, onlineUser] of online.entries()) {
    if (String(onlineUser.id) === requestedId) {
      onlineUser.coins = newCoins;
      io.to(socketId).emit("profile-update", { id: requestedId, coins: newCoins });
    }
  }
  res.set("Cache-Control", "no-store");
  return res.json({ok:true,profileId:requestedId,oldCoins,coins:newCoins,changed:action === "add" ? amount : -amount,message:"Wallet updated and history saved."});
});

// Staff SVIP management. Only SVIP-authorized roles can grant, extend, or remove access.
app.get("/api/staff/svip/users", requireHukaStaff, (req, res, next) =>
  requireStaffModule("svip", req, res, next), (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 60);
  const now = Date.now();
  const users = Object.entries(db.profiles || {})
    .filter(([id, profile]) => id !== "100002" &&
      (!search || id.toLowerCase().includes(search) ||
       String(profile?.name || "").toLowerCase().includes(search)))
    .slice(0, 100)
    .map(([id, profile]) => {
      const until = Number(profile?.svipUntil) || 0;
      const active = until > now && Number(profile?.svipLevel) >= 1;
      return {
        profileId: id,
        name: String(profile?.name || "Huka User"),
        svipLevel: active ? Number(profile.svipLevel) : 0,
        svipUntil: active ? until : 0
      };
    });
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, users });
});

app.post("/api/staff/svip/adjust", requireHukaStaff, (req, res, next) =>
  requireStaffModule("svip", req, res, next), (req, res) => {
  const profileId = String(req.body?.profileId || "").trim();
  const action = String(req.body?.action || "").trim();
  const level = Number(req.body?.level);
  const days = Number(req.body?.days);
  const reason = String(req.body?.reason || "").trim().slice(0, 250);
  if (!/^\d{1,20}$/.test(profileId)) return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
  if (profileId === "100002") return res.status(403).json({ok:false,message:"The Owner SVIP cannot be changed by Staff."});
  const profile = db.profiles?.[profileId];
  if (!profile) return res.status(404).json({ok:false,message:"User not found."});
  if (!["grant","remove"].includes(action)) return res.status(400).json({ok:false,message:"Choose grant or remove."});
  if (reason.length < 4) return res.status(400).json({ok:false,message:"Enter a reason of at least 4 characters."});
  if (action === "grant" && (!Number.isInteger(level) || level < 1 || level > 11)) {
    return res.status(400).json({ok:false,message:"SVIP level must be from 1 to 11."});
  }
  if (action === "grant" && (!Number.isInteger(days) || days < 1 || days > 3650)) {
    return res.status(400).json({ok:false,message:"Duration must be 1 to 3650 days."});
  }
  const now = Date.now();
  const oldLevel = Number(profile.svipUntil) > now ? Number(profile.svipLevel) || 1 : 0;
  const oldUntil = Number(profile.svipUntil) > now ? Number(profile.svipUntil) : 0;
  if (action === "grant") {
    profile.svipLevel = level;
    profile.svipUntil = Math.max(now, oldUntil) + days * 86400000;
  } else {
    profile.svipLevel = 0;
    profile.svipUntil = 0;
  }
  profile.svipHistory ||= [];
  profile.svipHistory.unshift({
    action,
    oldLevel,
    oldUntil,
    newLevel: action === "grant" ? level : 0,
    newUntil: action === "grant" ? profile.svipUntil : 0,
    days: action === "grant" ? days : 0,
    reason,
    staffId: String(req.hukaStaff.profileId),
    date: now
  });
  profile.svipHistory = profile.svipHistory.slice(0, 100);
  saveDB();
  for (const [socketId, onlineUser] of online.entries()) {
    if (String(onlineUser.id) === profileId) {
      io.to(socketId).emit("profile-update", {
        id: profileId,
        svipLevel: action === "grant" ? level : 0,
        svipUntil: action === "grant" ? profile.svipUntil : 0
      });
      const currentRoom = getRoom(io.sockets.sockets.get(socketId));
      if (currentRoom) updateRoom(currentRoom);
    }
  }
  res.set("Cache-Control", "no-store");
  return res.json({
    ok: true,
    profileId,
    svipLevel: action === "grant" ? level : 0,
    svipUntil: action === "grant" ? profile.svipUntil : 0,
    message: action === "grant" ? "SVIP granted/extended and history saved." : "SVIP removed and history saved."
  });
});


// Staff gift catalogue management. Overrides are persisted without modifying base gift definitions.
function getEffectiveGifts() {
  return GIFTS.map(gift => ({ ...gift, ...(db.giftOverrides?.[gift.id] || {}) }))
    .filter(gift => gift.enabled !== false);
}
app.get("/api/staff/gifts", requireHukaStaff, (req, res, next) =>
  requireStaffModule("gifts", req, res, next), (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 60);
  const gifts = GIFTS.map(gift => ({ ...gift, ...(db.giftOverrides?.[gift.id] || {}) }))
    .filter(gift => !search || gift.name.toLowerCase().includes(search) || gift.id.includes(search))
    .map(({ id, name, icon, category, price, enabled }) => ({
      id, name, icon, category, price, enabled: enabled !== false
    }));
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, gifts });
});
app.post("/api/staff/gifts/update", requireHukaStaff, (req, res, next) =>
  requireStaffModule("gifts", req, res, next), (req, res) => {
  const id = String(req.body?.id || "").trim();
  const base = GIFTS.find(gift => gift.id === id);
  if (!base) return res.status(404).json({ ok: false, message: "Gift not found." });
  const name = String(req.body?.name || "").trim().slice(0, 40);
  const icon = String(req.body?.icon || "").trim().slice(0, 12);
  const category = String(req.body?.category || "").trim().slice(0, 60);
  const price = Number(req.body?.price);
  const enabled = req.body?.enabled === true;
  if (name.length < 2 || !icon || !GIFT_CATEGORIES.includes(category) ||
      !Number.isSafeInteger(price) || price < 1 || price > 1000000000) {
    return res.status(400).json({ ok: false, message: "Check gift name, icon, category and price (1–1,000,000,000)." });
  }
  db.giftOverrides ||= {};
  db.giftOverrides[id] = { name, icon, category, price, enabled, updatedAt: Date.now(), updatedBy: String(req.hukaStaff.profileId) };
  saveDB();
  return res.json({ ok: true, message: "Gift settings saved.", gift: { id, name, icon, category, price, enabled } });
});


function recordStaffFamilyChange(family, staffId, action, details = {}) {
  family.managementHistory ||= [];
  family.managementHistory.unshift({ action, details, staffId: String(staffId), date: Date.now() });
  family.managementHistory = family.managementHistory.slice(0, 100);
}


app.get("/api/staff/support", requireHukaStaff, (req, res, next) =>
  requireStaffModule("support", req, res, next), (req, res) => {
  db.supportTickets ||= {};
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 60);
  const tickets = Object.values(db.supportTickets).filter(ticket =>
    (["admin","super_admin"].includes(req.hukaStaff.role) || !ticket.assignedTo || String(ticket.assignedTo)===String(req.hukaStaff.profileId)) &&
    (!search || [ticket.id,ticket.category,ticket.subject,ticket.message,ticket.userId,ticket.userName,ticket.status,ticket.assignedToName].some(value => String(value || "").toLowerCase().includes(search)))
  ).sort((a,b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0))
   .slice(0, 150).map(ticket=>({...ticket,assignedToName:String(ticket.assignedToName||"Unassigned")}));
  res.set("Cache-Control", "no-store");
  res.json({ok:true,tickets});
});
app.post("/api/owner/support/assign", requireHukaOwner, (req,res) => {
  const ticketId=String(req.body?.ticketId||"").trim(), staffId=String(req.body?.staffId||"").trim();
  const ticket=db.supportTickets?.[ticketId], assignment=db.staffRoles?.[staffId], profile=db.profiles?.[staffId];
  if(!ticket)return res.status(404).json({ok:false,message:"Ticket not found."});
  if(!/^\d{4,20}$/.test(staffId)||!assignment||assignment.active===false||!HUKA_STAFF_MODULES[assignment.role]?.includes("support")||!profile)
    return res.status(400).json({ok:false,message:"Enter an active Support-authorized staff Huka ID."});
  ticket.assignedTo=staffId;ticket.assignedToName=String(profile.name||"Support Staff");ticket.updatedAt=Date.now();
  ticket.history||=[];ticket.history.unshift({status:ticket.status,assignedTo:staffId,staffId:"100002",createdAt:Date.now()});ticket.history=ticket.history.slice(0,50);
  recordOwnerActivity({type:"support",action:"ticket_assigned",profileId:String(ticket.userId||""),userName:String(ticket.userName||"Huka User"),details:"Assigned ticket "+ticketId+" to Support staff "+staffId});
  saveDB();res.json({ok:true,message:"Ticket assigned to "+ticket.assignedToName+"."});
});
app.post("/api/staff/support/update", requireHukaStaff, (req, res, next) =>
  requireStaffModule("support", req, res, next), (req, res) => {
  db.supportTickets ||= {};
  const id = String(req.body?.ticketId || "").trim();
  const ticket = db.supportTickets[id];
  if (!ticket) return res.status(404).json({ok:false,message:"Ticket not found."});
  const status = String(req.body?.status || ticket.status);
  const reply = String(req.body?.reply || "").trim().slice(0, 2000);
  if (!["pending","in_progress","resolved"].includes(status))
    return res.status(400).json({ok:false,message:"Choose a valid ticket status."});
  if (req.body?.reply !== undefined && !reply)
    return res.status(400).json({ok:false,message:"Reply cannot be empty."});
  ticket.status = status;
  if (req.body?.reply !== undefined) {
    ticket.replies ||= [];
    ticket.replies.unshift({text:reply,staffId:String(req.hukaStaff.profileId),staffName:String(req.hukaStaff.name || "Staff"),createdAt:Date.now()});
    ticket.replies = ticket.replies.slice(0, 30);
    ticket.lastReplyAt = Date.now();
  }
  ticket.updatedAt = Date.now();
  ticket.history ||= [];
  ticket.history.unshift({status,staffId:String(req.hukaStaff.profileId),createdAt:Date.now()});
  ticket.history = ticket.history.slice(0, 50);
  saveDB();
  res.json({ok:true,message:"Support ticket updated.",ticket});
});

function recordStaffEventChange(event, staffId, action, details = {}) {
  event.history ||= [];
  event.history.unshift({ action, details, staffId: String(staffId), date: Date.now() });
  event.history = event.history.slice(0, 50);
}
app.get("/api/staff/events", requireHukaStaff, (req, res, next) =>
  requireStaffModule("events", req, res, next), (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 60);
  const events = Object.values(db.events || {}).filter(event =>
    !search || String(event.title || "").toLowerCase().includes(search) ||
    String(event.id || "").toLowerCase().includes(search)
  ).sort((a,b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0))
   .slice(0, 100).map(event => ({...event}));
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, events });
});
app.post("/api/staff/events/save", requireHukaStaff, (req, res, next) =>
  requireStaffModule("events", req, res, next), (req, res) => {
  db.events ||= {};
  const eventId = String(req.body?.eventId || "").trim();
  const existing = eventId ? db.events[eventId] : null;
  if (eventId && !existing) return res.status(404).json({ok:false,message:"Event not found."});
  const title = String(req.body?.title || "").trim().slice(0, 60);
  const description = String(req.body?.description || "").trim().slice(0, 300);
  const type = String(req.body?.type || "event").trim();
  const startAt = req.body?.startAt ? Date.parse(req.body.startAt) : 0;
  const endAt = req.body?.endAt ? Date.parse(req.body.endAt) : 0;
  const rewardCoins = Number(req.body?.rewardCoins);
  if (title.length < 3) return res.status(400).json({ok:false,message:"Event title must be at least 3 characters."});
  if (!["event","competition","game"].includes(type)) return res.status(400).json({ok:false,message:"Choose a valid event type."});
  if ((req.body?.startAt && !Number.isFinite(startAt)) || (req.body?.endAt && !Number.isFinite(endAt)) ||
      (startAt && endAt && endAt <= startAt)) return res.status(400).json({ok:false,message:"Check the event dates. End must be after start."});
  if (!Number.isSafeInteger(rewardCoins) || rewardCoins < 0 || rewardCoins > 1000000000)
    return res.status(400).json({ok:false,message:"Reward must be a whole number from 0 to 1,000,000,000 coins."});
  const id = eventId || ("EV" + Date.now() + Math.random().toString(36).slice(2,6).toUpperCase());
  const event = existing || { id, createdAt: Date.now(), history: [] };
  Object.assign(event, { title, description, type, startAt, endAt, rewardCoins,
    enabled: req.body?.enabled === true, updatedAt: Date.now(), updatedBy: String(req.hukaStaff.profileId) });
  recordStaffEventChange(event, req.hukaStaff.profileId, existing ? "update" : "create",
    { title, type, rewardCoins, enabled: event.enabled });
  db.events[id] = event; saveDB();
  res.json({ok:true,message:existing ? "Event updated." : "Event created.",event});
});
app.post("/api/staff/events/toggle", requireHukaStaff, (req, res, next) =>
  requireStaffModule("events", req, res, next), (req, res) => {
  const id = String(req.body?.eventId || "");
  const event = db.events?.[id];
  if (!event) return res.status(404).json({ok:false,message:"Event not found."});
  event.enabled = req.body?.enabled === true;
  event.updatedAt = Date.now(); event.updatedBy = String(req.hukaStaff.profileId);
  recordStaffEventChange(event, req.hukaStaff.profileId, event.enabled ? "enable" : "disable");
  saveDB();
  res.json({ok:true,message:event.enabled ? "Event enabled." : "Event disabled."});
});

app.get("/api/staff/families", requireHukaStaff, (req, res, next) =>
  requireStaffModule("families", req, res, next), (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 60);
  const families = Object.values(db.families || {}).filter(f => {
    const ids = (f.members || []).map(String).join(" ");
    return !search || String(f.name || "").toLowerCase().includes(search) ||
      String(f.id || "").toLowerCase().includes(search) ||
      String(f.ownerId || "").includes(search) || ids.includes(search);
  }).slice(0, 100).map(f => ({
    id: String(f.id), name: String(f.name || "Family"), logo: String(f.logo || "👨‍👩‍👧‍👦"),
    ownerId: String(f.ownerId), memberCount: (f.members || []).length,
    members: (f.members || []).map(id => {
      const p = db.profiles?.[String(id)] || {};
      return { id: String(id), name: String(p.name || p.username || "Huka User"),
        role: String(f.ownerId) === String(id) ? "Owner" :
          (f.admins || []).some(a => String(a) === String(id)) ? "Family Manager" : "Member" };
    }), admins: (f.admins || []).map(String), code: String(f.code || "")
  }));
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, families });
});
app.post("/api/staff/families/update", requireHukaStaff, (req, res, next) =>
  requireStaffModule("families", req, res, next), (req, res) => {
  const id = String(req.body?.familyId || "").trim();
  const family = db.families?.[id];
  if (!family) return res.status(404).json({ ok: false, message: "Family not found." });
  const name = String(req.body?.name || "").trim().slice(0, 30);
  const logo = String(req.body?.logo || "").trim().slice(0, 16);
  if (name.length < 3 || !logo) return res.status(400).json({ ok: false, message: "Enter a family name (3–30 characters) and logo emoji." });
  const before = { name: family.name, logo: family.logo || "👨‍👩‍👧‍👦" };
  family.name = name; family.logo = logo;
  recordStaffFamilyChange(family, req.hukaStaff.profileId, "update_details", { before, name, logo });
  saveDB(); familyBroadcast(family);
  res.json({ ok: true, message: "Family details saved." });
});
app.post("/api/staff/families/member", requireHukaStaff, (req, res, next) =>
  requireStaffModule("families", req, res, next), (req, res) => {
  const familyId = String(req.body?.familyId || "").trim();
  const memberId = String(req.body?.memberId || "").trim();
  const action = String(req.body?.action || "").trim();
  const family = db.families?.[familyId];
  if (!family) return res.status(404).json({ ok: false, message: "Family not found." });
  if (!/^\d{1,20}$/.test(memberId) || !db.profiles?.[memberId]) return res.status(404).json({ ok: false, message: "Valid Huka user not found." });
  family.members ||= []; family.admins ||= [];
  if (action === "add") {
    if (family.members.some(id => String(id) === memberId)) return res.status(409).json({ ok: false, message: "User is already a member." });
    const profile = db.profiles[memberId];
    if (profile.familyId && db.families[profile.familyId]) return res.status(409).json({ ok: false, message: "User already belongs to another family." });
    if (family.members.length >= 50) return res.status(400).json({ ok: false, message: "Family has reached its 50-member limit." });
    family.members.push(memberId); profile.familyId = familyId;
    recordStaffFamilyChange(family, req.hukaStaff.profileId, "add_member", { memberId });
  } else if (action === "remove") {
    if (String(family.ownerId) === memberId) return res.status(403).json({ ok: false, message: "Family owner cannot be removed. Transfer ownership first." });
    if (!family.members.some(id => String(id) === memberId)) return res.status(404).json({ ok: false, message: "Member is not in this family." });
    family.members = family.members.filter(id => String(id) !== memberId);
    family.admins = family.admins.filter(id => String(id) !== memberId);
    db.profiles[memberId].familyId = "";
    for (const [socketId, connectedSocket] of io.sockets.sockets) {
      const connectedUser = getUser(connectedSocket);
      if (connectedUser && String(connectedUser.id) === memberId) {
        connectedSocket.leave("family_" + familyId);
        connectedSocket.emit("family:removed", { message: "You have been removed from this family by Staff." });
      }
    }
    recordStaffFamilyChange(family, req.hukaStaff.profileId, "remove_member", { memberId });
  } else if (action === "manager") {
    if (!family.members.some(id => String(id) === memberId)) return res.status(404).json({ ok: false, message: "User is not a family member." });
    if (String(family.ownerId) === memberId) return res.status(400).json({ ok: false, message: "Family owner already has the highest role." });
    if (!family.admins.some(id => String(id) === memberId)) family.admins.push(memberId);
    recordStaffFamilyChange(family, req.hukaStaff.profileId, "appoint_family_manager", { memberId });
  } else if (action === "demote") {
    if (!family.admins.some(id => String(id) === memberId)) return res.status(404).json({ ok: false, message: "Family Manager not found." });
    family.admins = family.admins.filter(id => String(id) !== memberId);
    recordStaffFamilyChange(family, req.hukaStaff.profileId, "remove_family_manager", { memberId });
  } else return res.status(400).json({ ok: false, message: "Unknown family action." });
  saveDB(); familyBroadcast(family);
  res.json({ ok: true, message: "Family membership updated.", familyId });
});

app.get("/api/staff/users", requireHukaStaff, (req, res, next) =>
  requireAnyStaffModule(["users","user_ban","user_unban"], req, res, next), (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 60);
  const users = Object.entries(db.profiles || {})
    .filter(([id, profile]) => {
      const publicId = id === "100002" ? "100" : id;
      return !search || publicId.includes(search) ||
        String(profile?.name || "").toLowerCase().includes(search);
    })
    .slice(0, 100)
    .map(([id, profile]) => ({
      profileId: id === "100002" ? "100" : id,
      name: String(profile?.name || "Huka User"),
      level: Number(profile?.level) || 1,
      svipLevel: Number(profile?.svipUntil) > Date.now() ? Number(profile?.svipLevel) || 1 : 0,
      googleLinked: Boolean(profile?.googleUid),
      blocked: profile?.moderation?.blocked === true,
      blockReason: profile?.moderation?.blocked === true ? String(profile.moderation.reason || "") : ""
    }));
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, users });
});

// Staff user moderation: server-side permission check, persisted reason and audit trail.
app.post("/api/staff/users/block", requireHukaStaff, (req, res, next) =>
  requireStaffModule("user_ban", req, res, next), (req, res) => {
  const requestedId = String(req.body?.profileId || "").trim();
  const reason = String(req.body?.reason || "").trim().slice(0, 250);
  if (!/^\d{1,20}$/.test(requestedId)) return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
  if (reason.length < 4) return res.status(400).json({ok:false,message:"Please enter a reason (at least 4 characters)."});
  const profileId = requestedId === "100" ? "100002" : requestedId;
  const profile = db.profiles?.[profileId];
  if (!profile) return res.status(404).json({ok:false,message:"User not found."});
  if (profileId === "100002") return res.status(403).json({ok:false,message:"The Owner account cannot be blocked by Staff."});
  profile.moderation ||= {};
  profile.moderation.blocked = true;
  profile.moderation.reason = reason;
  profile.moderation.blockedAt = Date.now();
  profile.moderation.blockedBy = String(req.hukaStaff.profileId);
  profile.moderationHistory ||= [];
  profile.moderationHistory.unshift({action:"block",reason,by:String(req.hukaStaff.profileId),at:Date.now()});
  profile.moderationHistory = profile.moderationHistory.slice(0, 50);
  saveDB();
  for (const [socketId, onlineUser] of online.entries()) {
    if (String(onlineUser.id) === profileId) {
      const activeSocket = io.sockets.sockets.get(socketId);
      if (activeSocket) activeSocket.disconnect(true);
    }
  }
  res.set("Cache-Control", "no-store");
  return res.json({ok:true,profileId:profileId === "100002" ? "100" : profileId,blocked:true,message:"User blocked. Active session disconnected."});
});

app.post("/api/staff/users/unblock", requireHukaStaff, (req, res, next) =>
  requireStaffModule("user_unban", req, res, next), (req, res) => {
  const requestedId = String(req.body?.profileId || "").trim();
  if (!/^\d{1,20}$/.test(requestedId)) return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
  const profileId = requestedId === "100" ? "100002" : requestedId;
  const profile = db.profiles?.[profileId];
  if (!profile) return res.status(404).json({ok:false,message:"User not found."});
  profile.moderation ||= {};
  profile.moderation.blocked = false;
  profile.moderation.unblockedAt = Date.now();
  profile.moderation.unblockedBy = String(req.hukaStaff.profileId);
  profile.moderationHistory ||= [];
  profile.moderationHistory.unshift({action:"unblock",reason:"",by:String(req.hukaStaff.profileId),at:Date.now()});
  profile.moderationHistory = profile.moderationHistory.slice(0, 50);
  saveDB();
  res.set("Cache-Control", "no-store");
  return res.json({ok:true,profileId:profileId === "100002" ? "100" : profileId,blocked:false,message:"User unblocked. They can sign in again."});
});

app.get("/api/staff/rooms", requireHukaStaff, (req, res, next) =>
  requireAnyStaffModule(["rooms","room_seat_moderation"], req, res, next), (req, res) => {
  const roomIds = new Set([...Object.keys(db.rooms || {}), ...rooms.keys()]);
  const roomList = [...roomIds].slice(0, 150).map(id => {
    const live = rooms.get(String(id));
    const saved = db.rooms?.[id] || {};
    const room = live || saved;
    return {
      roomId: String(id),
      name: String(room?.name || room?.roomName || "Huka Room"),
      ownerId: String(room?.ownerId || room?.hostId || ""),
      status: live?.members?.size ? "online" : "offline",
      members: live?.members?.size || 0,
      locked: room?.staffModeration?.locked === true,
      lockReason: room?.staffModeration?.locked === true ? String(room.staffModeration.reason || "") : "",
      seatCount: Number(room?.seats?.length || saved?.seats?.length || 9),
      seatLocks: Array.isArray(room?.seatLocks) ? room.seatLocks : Array.isArray(saved?.seatLocks) ? saved.seatLocks : []
    };
  });
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, rooms: roomList });
});

app.post("/api/staff/rooms/lock", requireHukaStaff, (req, res, next) =>
  requireStaffModule("rooms", req, res, next), (req, res) => {
  const roomId = String(req.body?.roomId || "").trim();
  const reason = String(req.body?.reason || "").trim().slice(0, 250);
  if (!/^\d{1,20}$/.test(roomId)) return res.status(400).json({ok:false,message:"Enter a valid Room ID."});
  if (reason.length < 4) return res.status(400).json({ok:false,message:"Please enter a reason (at least 4 characters)."});
  const live = rooms.get(roomId);
  const saved = db.rooms?.[roomId];
  if (!live && !saved) return res.status(404).json({ok:false,message:"Room not found."});
  const record = live || saved;
  record.staffModeration ||= {};
  record.staffModeration.locked = true;
  record.staffModeration.reason = reason;
  record.staffModeration.lockedAt = Date.now();
  record.staffModeration.lockedBy = String(req.hukaStaff.profileId);
  if (live) updateRoom(live);
  else { db.rooms[roomId].staffModeration = {...record.staffModeration}; saveDB(); }
  res.set("Cache-Control", "no-store");
  return res.json({ok:true,roomId,locked:true,message:"Room locked. New members cannot join until Staff unlocks it."});
});

app.post("/api/staff/rooms/unlock", requireHukaStaff, (req, res, next) =>
  requireStaffModule("rooms", req, res, next), (req, res) => {
  const roomId = String(req.body?.roomId || "").trim();
  if (!/^\d{1,20}$/.test(roomId)) return res.status(400).json({ok:false,message:"Enter a valid Room ID."});
  const live = rooms.get(roomId);
  const saved = db.rooms?.[roomId];
  if (!live && !saved) return res.status(404).json({ok:false,message:"Room not found."});
  const record = live || saved;
  record.staffModeration ||= {};
  record.staffModeration.locked = false;
  record.staffModeration.unlockedAt = Date.now();
  record.staffModeration.unlockedBy = String(req.hukaStaff.profileId);
  if (live) updateRoom(live);
  else { db.rooms[roomId].staffModeration = {...record.staffModeration}; saveDB(); }
  res.set("Cache-Control", "no-store");
  return res.json({ok:true,roomId,locked:false,message:"Staff room lock removed. Room owners' normal room settings are unchanged."});
});

/* Owner direct controls: owner session is required; the protected Owner profile is never a target. */

// Unified, persistent Owner Activity Log. Older per-user histories remain readable below.
function recordUserActivity(profileId, entry) {
  const profile = db.profiles?.[String(profileId)];
  if (!profile || String(profileId) === "100002") return;
  profile.activityHistory ||= [];
  profile.activityHistory.unshift({
    id: "user_activity_" + Date.now() + "_" + crypto.randomBytes(4).toString("hex"),
    at: Date.now(),
    type: String(entry.type || "activity").slice(0, 30),
    action: String(entry.action || "activity").slice(0, 40),
    details: String(entry.details || "").slice(0, 180),
    roomId: String(entry.roomId || "").slice(0, 30),
    roomName: String(entry.roomName || "").slice(0, 80),
    giftName: String(entry.giftName || "").slice(0, 80),
    amount: Number(entry.amount) || 0
  });
  profile.activityHistory = profile.activityHistory.slice(0, 300);
}

function recordOwnerActivity(entry) {
  if (!Array.isArray(db.ownerActivity)) db.ownerActivity = [];
  db.ownerActivity.unshift({
    id: "owner_activity_" + Date.now() + "_" + crypto.randomBytes(5).toString("hex"),
    by: "owner",
    at: Date.now(),
    ...entry
  });
  db.ownerActivity = db.ownerActivity.slice(0, 5000);
}


app.get("/api/owner/cd-keys", requireHukaOwner, (req, res) => {
  db.cdKeys ||= {};
  const items = Object.entries(db.cdKeys).map(([code, key]) => ({
    code, reward: Math.max(0, Number(key?.reward) || 0),
    usageLimit: Number.isFinite(Number(key?.usageLimit)) && Number(key.usageLimit) > 0 ? Number(key.usageLimit) : 0,
    usedCount: Array.isArray(key?.usedBy) ? key.usedBy.length : 0,
    expiresAt: Number(key?.expiresAt) || 0, enabled: key?.enabled !== false,
    createdAt: Number(key?.createdAt) || 0,
    redemptions: Array.isArray(key?.redemptions) ? key.redemptions.slice(-100).reverse() : []
  })).sort((a,b) => b.createdAt-a.createdAt);
  res.set("Cache-Control", "no-store");
  res.json({ok:true, items});
});

app.post("/api/owner/cd-keys/create", requireHukaOwner, (req, res) => {
  db.cdKeys ||= {};
  const supplied = String(req.body?.code || "").trim().toUpperCase();
  const code = supplied || ("HUKA-" + crypto.randomBytes(5).toString("hex").toUpperCase());
  if (!/^[A-Z0-9_-]{4,30}$/.test(code)) return res.status(400).json({ok:false,message:"Code must be 4–30 letters, numbers, hyphens or underscores."});
  if (db.cdKeys[code]) return res.status(409).json({ok:false,message:"This CD-KEY already exists."});
  const reward = Number(req.body?.reward), usageLimit = Number(req.body?.usageLimit), expiresInDays = Number(req.body?.expiresInDays) || 0;
  if (!Number.isSafeInteger(reward) || reward < 1 || reward > 1000000000) return res.status(400).json({ok:false,message:"Reward must be between 1 and 1,000,000,000 Coins."});
  if (!Number.isSafeInteger(usageLimit) || usageLimit < 1 || usageLimit > 1000000) return res.status(400).json({ok:false,message:"Usage limit must be between 1 and 1,000,000."});
  if (!Number.isInteger(expiresInDays) || expiresInDays < 0 || expiresInDays > 3650) return res.status(400).json({ok:false,message:"Expiry must be 0–3650 days."});
  const now = Date.now();
  db.cdKeys[code] = {reward, usageLimit, usedBy:[], redemptions:[], expiresAt:expiresInDays ? now + expiresInDays*86400000 : 0, enabled:true, createdAt:now, createdBy:"100002"};
  recordOwnerActivity({type:"cdkey",action:"create",profileId:"100002",userName:"Huka Owner",details:"Created CD-KEY "+code+" for "+reward.toLocaleString("en-IN")+" Coins"});
  saveDB();
  res.json({ok:true,code,message:"CD-KEY created successfully."});
});

app.post("/api/owner/cd-keys/toggle", requireHukaOwner, (req, res) => {
  const code = String(req.body?.code || "").trim().toUpperCase(), key = db.cdKeys?.[code];
  if (!key) return res.status(404).json({ok:false,message:"CD-KEY not found."});
  key.enabled = req.body?.enabled === true;
  recordOwnerActivity({type:"cdkey",action:key.enabled?"enable":"disable",profileId:"100002",userName:"Huka Owner",details:(key.enabled?"Enabled":"Disabled")+" CD-KEY "+code});
  saveDB();
  res.json({ok:true,message:key.enabled?"CD-KEY enabled.":"CD-KEY disabled."});
});

// OWNER REWARD ASSET UPLOAD — authenticated Owner only.
// Assets are stored in Firebase Cloud Storage so Render restarts/redeploys do not erase them.
app.post("/api/owner/rewards/upload", requireHukaOwner,
  express.raw({ type: () => true, limit: "25mb" }),
  async (req, res) => {
    const requestedFormat = String(req.headers["x-asset-format"] || "").toLowerCase();
    const bytes = req.body;
    if (!Buffer.isBuffer(bytes) || !bytes.length) return res.status(400).json({ok:false,message:"Choose a valid animation file."});
    const isPng = bytes.length >= 8 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const isGif = bytes.length >= 6 && ["GIF87a","GIF89a"].includes(bytes.subarray(0,6).toString("ascii"));
    const isApng = isPng && bytes.includes(Buffer.from("acTL"));
    const isWebp = bytes.length >= 12 && bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP";
    const isSvga = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
    const isMp4 = bytes.length >= 12 && bytes.toString("ascii",4,8) === "ftyp";
    const format = isApng ? "apng" : isGif ? "gif" : isWebp ? "webp" : isSvga ? "svga" : isMp4 ? "mp4" : isPng ? "png" : "";
    if (!format) return res.status(400).json({ok:false,message:"Unsupported file content. Choose a real PNG, GIF, APNG, WebP, SVGA or MP4 file."});
    if (requestedFormat && requestedFormat !== format && !(requestedFormat === "png" && format === "apng")) return res.status(400).json({ok:false,message:"Detected " + format.toUpperCase() + " file, but " + requestedFormat.toUpperCase() + " was selected. Select the detected format and retry."});
    if (!firebaseReady) return res.status(503).json({ok:false,message:"Firebase Admin is not connected. Configure FIREBASE_SERVICE_ACCOUNT first."});
    const bucketName = firebaseStorageBucketName || String(admin.app().options.storageBucket || "").trim();
    if (!bucketName) return res.status(503).json({ok:false,message:"Set FIREBASE_STORAGE_BUCKET to your Firebase Storage bucket name."});
    const fileName = "reward_" + Date.now() + "_" + crypto.randomBytes(8).toString("hex") + "." + format;
    const objectPath = "owner-rewards/" + fileName;
    const token = crypto.randomBytes(24).toString("hex");
    const contentType = ({png:"image/png",gif:"image/gif",apng:"image/apng",webp:"image/webp",svga:"application/zip",mp4:"video/mp4"})[format];
    try {
      const bucket = admin.storage().bucket(bucketName);
      await bucket.file(objectPath).save(bytes, {
        resumable: false,
        metadata: {
          contentType,
          cacheControl: "public, max-age=31536000, immutable",
          metadata: { firebaseStorageDownloadTokens: token }
        }
      });
      const assetUrl = "https://firebasestorage.googleapis.com/v0/b/" + bucket.name + "/o/" + encodeURIComponent(objectPath) + "?alt=media&token=" + token;
      return res.json({ok:true,assetUrl,assetFormat:format,message:"Animation uploaded to permanent Firebase Cloud Storage."});
    } catch (error) {
      console.error("Owner reward cloud upload failed:", error.message);
      return res.status(503).json({ok:false,message:"Firebase Storage is not ready. Enable Storage on the Blaze plan and verify FIREBASE_STORAGE_BUCKET."});
    }
  }
);

// OWNER REWARD CATALOG: custom Frames and Room Entries, plus direct user grants.
app.get("/api/owner/rewards", requireHukaOwner, (req,res) => {
 db.ownerRewardCatalog ||= {};
 res.set("Cache-Control","no-store");
 res.json({ok:true,items:Object.values(db.ownerRewardCatalog),users:Object.entries(db.profiles||{}).filter(([id])=>id!=="100002").map(([id,p])=>({profileId:id,name:String(p?.name||"Huka User")})).slice(0,500)});
});
app.post("/api/owner/rewards/catalog", requireHukaOwner, (req,res) => {
 const action=String(req.body?.action||"add");
 const id=String(req.body?.id||"").trim();
 db.ownerRewardCatalog ||= {};
 if(action==="toggle"){
  const reward=db.ownerRewardCatalog[id];
  if(!id||!reward)return res.status(404).json({ok:false,message:"Reward not found."});
  reward.enabled=reward.enabled!==true;
  recordOwnerActivity({type:"reward",action:reward.enabled?"catalog_enable":"catalog_disable",profileId:"100002",userName:"Huka Owner",details:(reward.enabled?"Enabled ":"Disabled ")+reward.name+" in "+(reward.distribution==="paid"?"Paid Store":"Free catalog")});
  saveDB();
  return res.json({ok:true,enabled:reward.enabled,message:reward.name+(reward.enabled?" is now visible":" is now hidden")+" in the catalog."});
 }
 if(action==="remove"){
  if(!id||!db.ownerRewardCatalog[id])return res.status(404).json({ok:false,message:"Reward not found."});
  delete db.ownerRewardCatalog[id];saveDB();
  recordOwnerActivity({type:"reward",action:"catalog_remove",profileId:"100002",userName:"Huka Owner",details:"Removed reward "+id});saveDB();
  return res.json({ok:true,message:"Reward removed from catalog. Existing user grants are unchanged."});
 }
 const name=clean(req.body?.name,60),type=String(req.body?.type||"");
 const assetUrl=String(req.body?.assetUrl||"").trim().slice(0,1000);
 const assetFormat=String(req.body?.assetFormat||"").toLowerCase();
 const levelRequired=Number(req.body?.levelRequired||1);
 if(!name||!["frame","entry"].includes(type))return res.status(400).json({ok:false,message:"Enter a name and choose Frame or Entry."});
 if(!/^https:\/\//i.test(assetUrl) && !/^\/uploads\/owner-rewards\/[a-zA-Z0-9_.-]+\.(png|gif|apng|webp|svga|mp4)$/i.test(assetUrl) && !(/^\/assets\/[a-zA-Z0-9_.() -]+\.(png|gif|apng|webp)$/i.test(assetUrl)&&!assetUrl.includes("..")))return res.status(400).json({ok:false,message:"Choose a valid saved frame asset."});
 if(!["png","gif","apng","webp","svga","mp4"].includes(assetFormat))return res.status(400).json({ok:false,message:"Supported formats: PNG, GIF, APNG, animated WebP, SVGA and MP4 video frames."});
 if(!Number.isInteger(levelRequired)||levelRequired<1||levelRequired>100)return res.status(400).json({ok:false,message:"Required level must be 1 to 100."});
 const rewardId="owner_reward_"+Date.now()+"_"+crypto.randomBytes(3).toString("hex");
 const distribution=String(req.body?.distribution||"free");const priceCoins=Number(req.body?.priceCoins||0);
 if(!["free","paid"].includes(distribution))return res.status(400).json({ok:false,message:"Choose Free Grant or Paid Store."});
 if(distribution==="paid"&&(!Number.isSafeInteger(priceCoins)||priceCoins<1||priceCoins>1000000000))return res.status(400).json({ok:false,message:"Paid Store price must be 1 to 1,000,000,000 Coins."});
 db.ownerRewardCatalog[rewardId]={id:rewardId,name,type,assetUrl,assetFormat,levelRequired,distribution,priceCoins:distribution==="paid"?priceCoins:0,createdAt:Date.now(),enabled:true};
 recordOwnerActivity({type:"reward",action:"catalog_add",profileId:"100002",userName:"Huka Owner",details:"Added "+type+" "+name});
 saveDB();res.json({ok:true,item:db.ownerRewardCatalog[rewardId],message:"Reward added to Owner catalog."});
});
app.post("/api/owner/rewards/grant", requireHukaOwner, (req,res) => {
 const profileId=String(req.body?.profileId||"").trim(),rewardId=String(req.body?.rewardId||"").trim();
 const days=Number(req.body?.days||0),reason=clean(req.body?.reason||"Owner reward grant",200);
 if(!/^\d{1,20}$/.test(profileId)||profileId==="100")return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
 const profile=db.profiles?.[profileId],reward=db.ownerRewardCatalog?.[rewardId];
 if(!profile)return res.status(404).json({ok:false,message:"User not found."});
 if(!reward||reward.enabled!==true)return res.status(404).json({ok:false,message:"Reward not found or disabled."});
 if(reward.distribution==="paid")return res.status(400).json({ok:false,message:"Paid Store items cannot be given through Free Grant."});
 if(!Number.isInteger(days)||days<0||days>3650)return res.status(400).json({ok:false,message:"Duration must be 0 (permanent) or 1 to 3650 days."});
 profile.ownerGrantedRewards=Array.isArray(profile.ownerGrantedRewards)?profile.ownerGrantedRewards:[];
 const existing=profile.ownerGrantedRewards.find(x=>x.rewardId===rewardId);
 const now=Date.now(),expiresAt=days===0?0:now+days*86400000;
 if(existing){existing.grantedAt=now;existing.expiresAt=expiresAt;existing.grantedBy="100002";existing.reason=reason;}
 else profile.ownerGrantedRewards.push({rewardId,name:reward.name,type:reward.type,assetUrl:reward.assetUrl,assetFormat:reward.assetFormat||"",levelRequired:reward.levelRequired,grantedAt:now,expiresAt,grantedBy:"100002",reason});
 profile.ownerGrantedRewards=profile.ownerGrantedRewards.slice(-100);
 recordOwnerActivity({type:"reward",action:"grant",profileId,userName:String(profile.name||"Huka User"),reason,details:"Granted "+reward.type+" "+reward.name+(days?" for "+days+" days":" permanently")});
 saveDB();res.json({ok:true,message:reward.name+" grant saved for Huka ID "+profileId+".",profileId,rewardId});
});
// OWNER-ONLY PROFILE FRAME: this route can grant a frame only to reserved Huka ID 100001.
app.post("/api/owner/rewards/grant-owner-frame", requireHukaOwner, (req,res) => {
 const rewardId=String(req.body?.rewardId||"").trim(),profile=db.profiles?.["100002"],reward=db.ownerRewardCatalog?.[rewardId];
 if(!profile)return res.status(404).json({ok:false,message:"Reserved Owner profile 100002 was not found."});
 if(!reward||reward.enabled!==true||reward.type!=="frame")return res.status(404).json({ok:false,message:"Choose an enabled Profile Frame."});
 if(reward.distribution==="paid")return res.status(400).json({ok:false,message:"Owner DP frames must be a free Owner-only grant."});
 profile.ownerGrantedRewards=Array.isArray(profile.ownerGrantedRewards)?profile.ownerGrantedRewards:[];
 const now=Date.now(),existing=profile.ownerGrantedRewards.find(x=>x.rewardId===rewardId);
 const grant={rewardId,name:reward.name,type:"frame",assetUrl:reward.assetUrl,assetFormat:reward.assetFormat||"",levelRequired:1,grantedAt:now,expiresAt:0,grantedBy:"100002",reason:"Reserved Owner animated DP frame"};
 if(existing)Object.assign(existing,grant);else profile.ownerGrantedRewards.push(grant);
 profile.frame=rewardId;
 recordOwnerActivity({type:"reward",action:"owner_dp_frame_enabled",profileId:"100002",userName:"Huka Owner",details:"Enabled Owner-only DP frame "+reward.name});
 saveDB();res.json({ok:true,message:reward.name+" is now assigned only to Owner Huka ID 100002."});
});
app.post("/api/owner/rewards/grant-all", requireHukaOwner, (req,res) => {
 const rewardId=String(req.body?.rewardId||"").trim();
 const days=Number(req.body?.days||0),reason=clean(req.body?.reason||"Owner reward grant to all users",200);
 const includeOwner=req.body?.includeOwner===true;
 const reward=db.ownerRewardCatalog?.[rewardId];
 if(!reward||reward.enabled!==true)return res.status(404).json({ok:false,message:"Reward not found or disabled."});
 if(reward.distribution==="paid")return res.status(400).json({ok:false,message:"Paid Store items cannot be granted to all users."});
 if(!Number.isInteger(days)||days<0||days>3650)return res.status(400).json({ok:false,message:"Duration must be 0 (permanent) or 1 to 3650 days."});
 const now=Date.now(),expiresAt=days===0?0:now+days*86400000;
 let granted=0;
 for(const [profileId,profile] of Object.entries(db.profiles||{})){
  if(profileId==="100"||(!includeOwner&&profileId==="100002")||!profile)continue;
  profile.ownerGrantedRewards=Array.isArray(profile.ownerGrantedRewards)?profile.ownerGrantedRewards:[];
  const existing=profile.ownerGrantedRewards.find(x=>x.rewardId===rewardId);
  if(existing){existing.grantedAt=now;existing.expiresAt=expiresAt;existing.grantedBy="100002";existing.reason=reason;}
  else profile.ownerGrantedRewards.push({rewardId,name:reward.name,type:reward.type,assetUrl:reward.assetUrl,assetFormat:reward.assetFormat||"",levelRequired:reward.levelRequired,grantedAt:now,expiresAt,grantedBy:"100002",reason});
  profile.ownerGrantedRewards=profile.ownerGrantedRewards.slice(-100);
  granted++;
 }
 recordOwnerActivity({type:"reward",action:"grant_all",profileId:"100002",userName:"Huka Owner",reason,details:"Granted "+reward.type+" "+reward.name+" to "+granted+" users"+(days?" for "+days+" days":" permanently")});
 saveDB();
 res.json({ok:true,granted,message:reward.name+" granted to "+granted+" users"+(includeOwner?" including Owner.":" (Owner excluded).")});
});
app.post("/api/owner/rewards/revoke", requireHukaOwner, (req,res) => {
 const profileId=String(req.body?.profileId||"").trim(),rewardId=String(req.body?.rewardId||"").trim();
 if(!/^\d{1,20}$/.test(profileId)||profileId==="100")return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
 const profile=db.profiles?.[profileId];if(!profile)return res.status(404).json({ok:false,message:"User not found."});
 const before=Array.isArray(profile.ownerGrantedRewards)?profile.ownerGrantedRewards.length:0;
 profile.ownerGrantedRewards=(profile.ownerGrantedRewards||[]).filter(x=>x.rewardId!==rewardId);
 if(profile.ownerGrantedRewards.length===before)return res.status(404).json({ok:false,message:"Granted reward not found."});
 recordOwnerActivity({type:"reward",action:"revoke",profileId,userName:String(profile.name||"Huka User"),details:"Owner revoked reward "+rewardId});
 saveDB();res.json({ok:true,message:"Reward grant revoked."});
});

app.get("/api/owner/users", requireHukaOwner, (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 60);
  const users = Object.entries(db.profiles || {})
    .filter(([id, profile]) => id !== "100002" && (
      !search || id.includes(search) || String(profile?.name || "").toLowerCase().includes(search)
    ))
    .slice(0, 100)
    .map(([id, profile]) => ({
      profileId: id,
      name: String(profile?.name || "Huka User"),
      level: Number(profile?.level) || 1,
      coins: Math.max(0, Math.floor(Number(profile?.coins) || 0)),
      blocked: profile?.moderation?.blocked === true && (!Number(profile?.moderation?.blockedUntil) || Number(profile.moderation.blockedUntil) > Date.now()),
      blockedUntil: Number(profile?.moderation?.blockedUntil) || 0,
      svipLevel: Number(profile?.svipUntil) > Date.now() ? Number(profile?.svipLevel) || 0 : 0,
      svipUntil: Number(profile?.svipUntil) > Date.now() ? Number(profile?.svipUntil) : 0
    }));
  res.set("Cache-Control", "no-store");
  res.json({ok:true,users});
});

app.post("/api/owner/users/profile-details", requireHukaOwner, (req, res) => {
  const profileId = String(req.body?.profileId || "").trim();
  if (!/^\d{1,20}$/.test(profileId)) return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
  if (profileId === "100" || profileId === "100002") return res.status(403).json({ok:false,message:"Owner profile details are protected."});
  const profile = db.profiles?.[profileId];
  if (!profile) return res.status(404).json({ok:false,message:"User not found."});
  const age = Number(req.body?.age), country = clean(req.body?.country,60), gender = clean(req.body?.gender,20);
  if (!Number.isInteger(age) || age < 13 || age > 120) return res.status(400).json({ok:false,message:"Age must be between 13 and 120."});
  if (!country) return res.status(400).json({ok:false,message:"Country is required."});
  if (!["Male","Female","Other","Prefer not to say"].includes(gender)) return res.status(400).json({ok:false,message:"Select a valid gender option."});
  const previous = {age:profile.age ?? null,country:profile.country || "",gender:profile.gender || ""};
  profile.age=age; profile.country=country; profile.gender=gender;
  recordOwnerActivity({type:"profile",action:"owner_profile_details_updated",profileId,userName:String(profile.name||"Huka User"),details:"Owner updated age, country and gender",previousAge:previous.age,newAge:age,previousCountry:previous.country,newCountry:country,previousGender:previous.gender,newGender:gender});
  saveDB();
  for (const [socketId, onlineUser] of online.entries()) if (String(onlineUser.id)===profileId) io.to(socketId).emit("profile-update",{id:profileId,age,country,gender});
  res.set("Cache-Control","no-store");
  res.json({ok:true,profileId,age,country,gender,message:"Age, Country and Gender updated by Owner."});
});

app.post("/api/owner/users/moderation", requireHukaOwner, (req, res) => {
  const requestedId = String(req.body?.profileId || "").trim();
  const action = String(req.body?.action || "").trim();
  const reason = String(req.body?.reason || "").trim().slice(0, 250);
  if (!/^\d{1,20}$/.test(requestedId)) return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
  if (!["block","unblock"].includes(action)) return res.status(400).json({ok:false,message:"Choose block or unblock."});
  const profileId = requestedId === "100" ? "100002" : requestedId;
  if (profileId === "100002") return res.status(403).json({ok:false,message:"Owner account cannot be blocked."});
  const profile = db.profiles?.[profileId];
  if (!profile) return res.status(404).json({ok:false,message:"User not found."});
  profile.moderation ||= {};
  const durationHours = Number(req.body?.durationHours);
  const allowedDurations = [1, 6, 12, 24, 72, 168, 720, 0];
  if (action === "block" && !allowedDurations.includes(durationHours)) return res.status(400).json({ok:false,message:"Choose 1h, 6h, 12h, 24h, 3d, 7d, 30d, or Permanent."});
  profile.moderation.blocked = action === "block";
  if (action === "block") {
    profile.moderation.reason = reason;
    profile.moderation.blockedAt = Date.now();
    profile.moderation.blockedUntil = durationHours === 0 ? 0 : Date.now() + durationHours * 60 * 60 * 1000;
    profile.moderation.blockedBy = "owner";
  } else {
    profile.moderation.blockedUntil = 0;
    profile.moderation.unblockedAt = Date.now();
    profile.moderation.unblockedBy = "owner";
  }
  profile.moderationHistory ||= [];
  profile.moderationHistory.unshift({action,reason:action === "block" ? reason : "",by:"owner",at:Date.now()});
  profile.moderationHistory = profile.moderationHistory.slice(0,50);
  recordOwnerActivity({type:"moderation",action,profileId,userName:String(profile.name || "Huka User"),reason:action === "block" ? reason : "",details:action === "block" ? "User blocked" : "User unblocked"});
  saveDB();
  if (action === "block") {
    for (const [socketId, onlineUser] of online.entries()) {
      if (String(onlineUser.id) === profileId) {
        const activeSocket = io.sockets.sockets.get(socketId);
        if (activeSocket) activeSocket.disconnect(true);
      }
    }
  }
  res.set("Cache-Control","no-store");
  res.json({ok:true,profileId,blocked:action === "block",message:action === "block" ? "User blocked and active session disconnected." : "User unblocked."});
});

app.post("/api/owner/users/wallet", requireHukaOwner, (req, res) => {
  const profileId = String(req.body?.profileId || "").trim();
  const action = String(req.body?.action || "").trim();
  const amount = Number(req.body?.amount);
  const reason = String(req.body?.reason || "").trim().slice(0,250);
  if (!/^\d{1,20}$/.test(profileId)) return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
  if (profileId === "100" || profileId === "100002") return res.status(403).json({ok:false,message:"Owner wallet is protected from dashboard adjustments."});
  if (!["add","deduct"].includes(action)) return res.status(400).json({ok:false,message:"Choose add or deduct."});
  if (!Number.isSafeInteger(amount) || amount < 1) return res.status(400).json({ok:false,message:"Enter a positive whole-number coin amount within the safe integer limit."});
  if (reason.length < 4) return res.status(400).json({ok:false,message:"Enter a reason of at least 4 characters."});
  const profile = db.profiles?.[profileId];
  if (!profile) return res.status(404).json({ok:false,message:"User not found."});
  const oldCoins = Math.max(0,Math.floor(Number(profile.coins)||0));
  const newCoins = action === "add" ? oldCoins + amount : oldCoins - amount;
  if (!Number.isSafeInteger(newCoins) || newCoins < 0) return res.status(400).json({ok:false,message:"Insufficient coins for deduction."});
  profile.coins = newCoins;
  profile.walletHistory ||= [];
  profile.walletHistory.unshift({id:"owner_wallet_"+Date.now()+"_"+crypto.randomBytes(4).toString("hex"),type:action === "add" ? "owner_coin_add" : "owner_coin_deduct",amount:action === "add" ? amount : -amount,note:reason,ownerId:"100002",oldBalance:oldCoins,newBalance:newCoins,date:Date.now()});
  profile.walletHistory = profile.walletHistory.slice(0,100);
  recordOwnerActivity({type:"wallet",action,profileId,userName:String(profile.name || "Huka User"),reason,amount:action === "add" ? amount : -amount,oldBalance:oldCoins,newBalance:newCoins,details:action === "add" ? "Coins added" : "Coins deducted"});
  saveDB();
  for (const [socketId, user] of online.entries()) if (String(user.id) === profileId) {
    user.coins = newCoins;
    io.to(socketId).emit("profile-update",{id:profileId,coins:newCoins});
  }
  res.set("Cache-Control","no-store");
  res.json({ok:true,profileId,oldCoins,coins:newCoins,message:"Wallet updated."});
});

app.post("/api/owner/users/svip", requireHukaOwner, (req, res) => {
  const profileId = String(req.body?.profileId || "").trim();
  const action = String(req.body?.action || "").trim();
  const level = Number(req.body?.level);
  const days = Number(req.body?.days);
  const reason = String(req.body?.reason || "").trim().slice(0,250);
  if (!/^\d{1,20}$/.test(profileId)) return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
  if (profileId === "100" || profileId === "100002") return res.status(403).json({ok:false,message:"Owner SVIP is protected from dashboard adjustments."});
  if (!["grant","remove"].includes(action)) return res.status(400).json({ok:false,message:"Choose grant or remove."});
  if (reason.length < 4) return res.status(400).json({ok:false,message:"Enter a reason of at least 4 characters."});
  if (action === "grant" && (!Number.isInteger(level) || level < 1 || level > 11)) return res.status(400).json({ok:false,message:"SVIP level must be 1 to 11."});
  if (action === "grant" && (!Number.isInteger(days) || days < 1 || days > 3650)) return res.status(400).json({ok:false,message:"Duration must be 1 to 3650 days."});
  const profile = db.profiles?.[profileId];
  if (!profile) return res.status(404).json({ok:false,message:"User not found."});
  const now = Date.now();
  const oldLevel = Number(profile.svipUntil) > now ? Number(profile.svipLevel) || 1 : 0;
  const oldUntil = Number(profile.svipUntil) > now ? Number(profile.svipUntil) : 0;
  if (action === "grant") {
    profile.svipLevel = level;
    profile.svipUntil = Math.max(now,oldUntil) + days * 86400000;
  } else {
    profile.svipLevel = 0;
    profile.svipUntil = 0;
  }
  profile.svipHistory ||= [];
  profile.svipHistory.unshift({action,oldLevel,oldUntil,newLevel:action === "grant" ? level : 0,newUntil:action === "grant" ? profile.svipUntil : 0,days:action === "grant" ? days : 0,reason,ownerId:"100002",date:now});
  profile.svipHistory = profile.svipHistory.slice(0,100);
  recordOwnerActivity({type:"svip",action,profileId,userName:String(profile.name || "Huka User"),reason,oldLevel,newLevel:action === "grant" ? level : 0,oldUntil,newUntil:action === "grant" ? profile.svipUntil : 0,details:action === "grant" ? "SVIP granted / extended" : "SVIP removed"});
  saveDB();
  for (const [socketId,user] of online.entries()) if (String(user.id) === profileId) {
    io.to(socketId).emit("profile-update",{id:profileId,svipLevel:action === "grant" ? level : 0,svipUntil:action === "grant" ? profile.svipUntil : 0});
    const currentRoom = getRoom(io.sockets.sockets.get(socketId));
    if (currentRoom) updateRoom(currentRoom);
  }
  res.set("Cache-Control","no-store");
  res.json({ok:true,profileId,svipLevel:action === "grant" ? level : 0,svipUntil:action === "grant" ? profile.svipUntil : 0,message:action === "grant" ? "SVIP granted/extended." : "SVIP removed."});
});



app.get("/api/owner/rooms", requireHukaOwner, (req, res) => {
  const roomIds = new Set([...Object.keys(db.rooms || {}), ...rooms.keys()]);
  const roomList = [...roomIds].slice(0, 300).map(id => {
    const live = rooms.get(String(id));
    const saved = db.rooms?.[id] || {};
    const room = live || saved;
    return {
      roomId: String(id),
      name: String(room?.name || room?.roomName || "Huka Room"),
      ownerId: String(room?.ownerId || room?.hostId || ""),
      ownerName: String(room?.ownerName || room?.hostName || "Unknown"),
      status: live?.members?.size ? "online" : "offline",
      members: live?.members?.size || 0,
      locked: room?.staffModeration?.locked === true,
      lockReason: room?.staffModeration?.locked === true ? String(room.staffModeration.reason || "") : ""
    };
  }).sort((a,b)=>Number(b.status==="online")-Number(a.status==="online") || a.roomId.localeCompare(b.roomId));
  res.set("Cache-Control","no-store");
  res.json({ok:true,total:roomList.length,rooms:roomList});
});
app.post("/api/owner/rooms/lock", requireHukaOwner, (req, res) => {
  if(db.appSettings?.ownerPrivacy?.allowOwnerRoomModeration===false)return res.status(403).json({ok:false,message:"Owner room moderation is disabled in Privacy Settings."});
  const roomId=String(req.body?.roomId||"").trim(),reason=String(req.body?.reason||"").trim().slice(0,250);
  if(!/^\d{1,20}$/.test(roomId))return res.status(400).json({ok:false,message:"Enter a valid Room ID."});
  if(reason.length<4)return res.status(400).json({ok:false,message:"Please enter a reason (at least 4 characters)."});
  const live=rooms.get(roomId),saved=db.rooms?.[roomId];
  if(!live&&!saved)return res.status(404).json({ok:false,message:"Room not found."});
  const record=live||saved;record.staffModeration||={};record.staffModeration.locked=true;
  record.staffModeration.reason=reason;record.staffModeration.lockedAt=Date.now();record.staffModeration.lockedBy="100";
  if(live)updateRoom(live);else{db.rooms[roomId].staffModeration={...record.staffModeration};saveDB();}
  recordOwnerActivity({type:"room",action:"room_lock",profileId:"100",userName:"Huka Owner",details:"Locked room "+roomId+": "+reason});
  return res.json({ok:true,roomId,locked:true,message:"Room locked. New members cannot join until unlocked."});
});
app.post("/api/owner/rooms/unlock", requireHukaOwner, (req, res) => {
  if(db.appSettings?.ownerPrivacy?.allowOwnerRoomModeration===false)return res.status(403).json({ok:false,message:"Owner room moderation is disabled in Privacy Settings."});
  const roomId=String(req.body?.roomId||"").trim();
  if(!/^\d{1,20}$/.test(roomId))return res.status(400).json({ok:false,message:"Enter a valid Room ID."});
  const live=rooms.get(roomId),saved=db.rooms?.[roomId];
  if(!live&&!saved)return res.status(404).json({ok:false,message:"Room not found."});
  const record=live||saved;record.staffModeration||={};record.staffModeration.locked=false;
  record.staffModeration.unlockedAt=Date.now();record.staffModeration.unlockedBy="100";
  if(live)updateRoom(live);else{db.rooms[roomId].staffModeration={...record.staffModeration};saveDB();}
  recordOwnerActivity({type:"room",action:"room_unlock",profileId:"100",userName:"Huka Owner",details:"Unlocked room "+roomId});
  return res.json({ok:true,roomId,locked:false,message:"Room unlocked."});
});

app.post("/api/owner/rooms/rename", requireHukaOwner, (req, res) => {
  const roomId = String(req.body?.roomId || "").trim();
  const name = String(req.body?.name || "").trim().replace(/\\s+/g, " ").slice(0, 40);
  if (!/^\d{1,20}$/.test(roomId) || name.length < 3) return res.status(400).json({ok:false,message:"Enter a valid Room ID and a room name (3–40 characters)."});
  const live = rooms.get(roomId), saved = db.rooms?.[roomId];
  if (!live && !saved) return res.status(404).json({ok:false,message:"Room not found."});
  const room = live || saved;
  const oldName = String(room.name || room.roomName || "Huka Room");
  room.name = name;
  if (live) updateRoom(live); else { saved.name = name; saveDB(); }
  recordOwnerActivity({type:"room",action:"room_rename",profileId:"100",userName:"Huka Owner",details:"Renamed room "+roomId+" from "+oldName+" to "+name});
  updateRooms();
  res.json({ok:true,message:"Room name updated."});
});
app.post("/api/owner/rooms/transfer", requireHukaOwner, (req, res) => {
  const roomId = String(req.body?.roomId || "").trim();
  const requestedOwner = String(req.body?.ownerId || "").trim();
  if (!/^\\d{1,20}$/.test(roomId) || !/^\\d{1,20}$/.test(requestedOwner)) return res.status(400).json({ok:false,message:"Enter valid Room ID and Huka ID."});
  const ownerId = requestedOwner === "100" ? "100002" : requestedOwner;
  const profile = db.profiles?.[ownerId];
  if (!profile) return res.status(404).json({ok:false,message:"New room owner Huka ID was not found."});
  const live = rooms.get(roomId), saved = db.rooms?.[roomId];
  if (!live && !saved) return res.status(404).json({ok:false,message:"Room not found."});
  const room = live || saved, previousOwner = String(room.ownerId || "");
  if (previousOwner === ownerId) return res.status(400).json({ok:false,message:"This user already owns the room."});
  room.admins ||= live ? new Set() : [];
  if (live) {
    room.admins.delete(ownerId);
    if (previousOwner && db.profiles?.[previousOwner]) room.admins.add(previousOwner);
    room.ownerId = ownerId;
    room.ownerName = String(profile.name || profile.username || "Huka User");
    updateRoom(live);
  } else {
    const admins = new Set((room.admins || []).map(String));
    admins.delete(ownerId);
    if (previousOwner && db.profiles?.[previousOwner]) admins.add(previousOwner);
    room.admins = [...admins];
    room.ownerId = ownerId;
    room.ownerName = String(profile.name || profile.username || "Huka User");
    saved.ownerId = ownerId; saved.ownerName = room.ownerName; saved.admins = room.admins;
    saveDB();
  }
  recordOwnerActivity({type:"room",action:"room_owner_transfer",profileId:ownerId,userName:String(profile.name||"Huka User"),details:"Transferred room "+roomId+" from Huka ID "+previousOwner+" to "+ownerId});
  updateRooms();
  res.json({ok:true,message:"Room ownership transferred. Previous owner was retained as an admin when their profile exists."});
});
app.post("/api/owner/rooms/delete", requireHukaOwner, (req, res) => {
  const roomId = String(req.body?.roomId || "").trim();
  if (!/^\\d{1,20}$/.test(roomId)) return res.status(400).json({ok:false,message:"Enter a valid Room ID."});
  const live = rooms.get(roomId), saved = db.rooms?.[roomId];
  if (!live && !saved) return res.status(404).json({ok:false,message:"Room not found."});
  if (live && live.members?.size > 0) return res.status(409).json({ok:false,message:"This room is online. Ask everyone to leave before deleting it."});
  const roomName = String((live || saved).name || "Huka Room");
  if (live) rooms.delete(roomId);
  delete db.rooms[roomId];
  saveDB();
  recordOwnerActivity({type:"room",action:"room_delete",profileId:"100",userName:"Huka Owner",details:"Deleted offline room "+roomId+" ("+roomName+")"});
  updateRooms();
  res.json({ok:true,message:"Offline room deleted."});
});

app.get("/api/owner/user-activity", requireHukaOwner, (req, res) => {
  const requested = String(req.query.profileId || "").trim();
  if (!/^\d{1,20}$/.test(requested)) return res.status(400).json({ok:false,message:"Enter a valid Huka ID."});
  const profileId = requested === "100" ? "100002" : requested;
  if (profileId === "100002") return res.status(403).json({ok:false,message:"Owner account activity is not shown in this user history."});
  const profile = db.profiles?.[profileId];
  if (!profile) return res.status(404).json({ok:false,message:"Huka user not found."});
  const name = String(profile.name || "Huka User");
  const events = [];
  for (const item of (Array.isArray(profile.activityHistory) ? profile.activityHistory : Object.values(profile.activityHistory || {}))) if (item && typeof item === "object") events.push({...item, profileId, userName:name});
  for (const visit of (Array.isArray(profile.visitedRoomCards) ? profile.visitedRoomCards : Object.values(profile.visitedRoomCards || {}))) {
    const at = Number(visit.lastVisitedAt) || 0;
    if (at) events.push({id:"room_visit_"+profileId+"_"+visit.id+"_"+at,type:"room",action:"room_visit",details:"Visited room",roomId:String(visit.id||""),roomName:String(visit.name||"Huka Room"),at,profileId,userName:name,legacy:true});
  }
  for (const item of (Array.isArray(profile.walletHistory) ? profile.walletHistory : Object.values(profile.walletHistory || {}))) {
    if (!item || typeof item !== "object") continue;
    const at = Number(item.date) || 0;
    if (at) events.push({id:String(item.id||("wallet_"+profileId+"_"+at)),type:"wallet",action:Number(item.amount)>=0?"coins_added":"coins_deducted",details:String(item.note||"Wallet update"),amount:Number(item.amount)||0,at,profileId,userName:name,legacy:true});
  }
  for (const item of (Array.isArray(db.ownerActivity) ? db.ownerActivity : Object.values(db.ownerActivity || {}))) if (item && String(item.profileId||"")===profileId) events.push({...item,profileId,userName:name});
  for (const item of Object.values(db.securityEvents || {})) if (String(item.profileId||"")===profileId && item.type==="login") events.push({...item,id:item.id||("login_"+item.at),type:"login",at:Number(item.at)||0,profileId,userName:name});
  const unique = new Map();
  for (const item of events) if (item.id && Number(item.at)) unique.set(String(item.id),item);
  const sorted = [...unique.values()].sort((a,b)=>Number(b.at)-Number(a.at)).slice(0,200);
  res.set("Cache-Control","no-store");
  res.json({ok:true,profile:{profileId,name,level:Number(profile.level)||1,coins:Number(profile.coins)||0},total:unique.size,items:sorted});
});

app.get("/api/owner/activity", requireHukaOwner, (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 60);
  const items = new Map();
  const add = item => {
    if (!item || !item.id || !Number(item.at)) return;
    items.set(String(item.id), item);
  };

  for (const item of (Array.isArray(db.ownerActivity) ? db.ownerActivity : Object.values(db.ownerActivity || {}))) add(item);

  // Include older actions already saved in each profile's history.
  for (const [profileId, profile] of Object.entries(db.profiles || {})) {
    if (profileId === "100002" || !profile) continue;
    const userName = String(profile.name || "Huka User");
    for (const item of (Array.isArray(profile.moderationHistory) ? profile.moderationHistory : Object.values(profile.moderationHistory || {}))) {
      if (!item || typeof item !== "object" || item.by !== "owner") continue;
      const at = Number(item.at) || 0;
      add({id:"legacy_moderation_"+profileId+"_"+at+"_"+item.action,type:"moderation",action:item.action,profileId,userName,reason:String(item.reason || ""),details:item.action === "block" ? "User blocked" : "User unblocked",at,by:"owner",legacy:true});
    }
    for (const item of (Array.isArray(profile.walletHistory) ? profile.walletHistory : Object.values(profile.walletHistory || {}))) {
      if (!item || typeof item !== "object") continue;
      if (!item.ownerId && !String(item.type || "").startsWith("owner_coin_")) continue;
      const at = Number(item.date) || 0;
      const action = Number(item.amount) >= 0 ? "add" : "deduct";
      add({id:String(item.id || ("legacy_wallet_"+profileId+"_"+at)),type:"wallet",action,profileId,userName,reason:String(item.note || ""),amount:Number(item.amount) || 0,oldBalance:Number(item.oldBalance) || 0,newBalance:Number(item.newBalance) || 0,details:action === "add" ? "Coins added" : "Coins deducted",at,by:"owner",legacy:true});
    }
    for (const item of (Array.isArray(profile.svipHistory) ? profile.svipHistory : Object.values(profile.svipHistory || {}))) {
      if (!item || typeof item !== "object" || !item.ownerId) continue;
      const at = Number(item.date) || 0;
      add({id:"legacy_svip_"+profileId+"_"+at+"_"+item.action,type:"svip",action:item.action,profileId,userName,reason:String(item.reason || ""),oldLevel:Number(item.oldLevel) || 0,newLevel:Number(item.newLevel) || 0,oldUntil:Number(item.oldUntil) || 0,newUntil:Number(item.newUntil) || 0,details:item.action === "grant" ? "SVIP granted / extended" : "SVIP removed",at,by:"owner",legacy:true});
    }
  }

  let activity = [...items.values()].sort((a,b) => Number(b.at) - Number(a.at));
  if (search) activity = activity.filter(item =>
    String(item.profileId || "").toLowerCase().includes(search) ||
    String(item.userName || "").toLowerCase().includes(search) ||
    String(item.type || "").toLowerCase().includes(search) ||
    String(item.action || "").toLowerCase().includes(search) ||
    String(item.reason || "").toLowerCase().includes(search)
  );
  res.set("Cache-Control", "no-store");
  res.json({ok:true,total:activity.length,items:activity.slice(0,200)});
});

const OWNER_FEATURE_DEFAULTS = Object.freeze({voiceChat:true,textChat:true,gifts:true,roomCreation:true,privateRooms:true,eventsGames:true,greedyBaby:true,wheelGame:true,thirdPartyGames:true,followSystem:true});
function getOwnerFeatureFlags(){const saved=db.appSettings?.features||{};return Object.fromEntries(Object.entries(OWNER_FEATURE_DEFAULTS).map(([key,value])=>[key,saved[key]===undefined?value:saved[key]===true]));}
app.post("/api/owner/feature-controls", requireHukaOwner, (req,res)=>{
 const incoming=req.body?.features;
 if(!incoming||typeof incoming!=="object"||Array.isArray(incoming))return res.status(400).json({ok:false,message:"Invalid feature settings."});
 const previous=getOwnerFeatureFlags(),next={...previous};
 for(const key of Object.keys(OWNER_FEATURE_DEFAULTS))if(typeof incoming[key]==="boolean")next[key]=incoming[key];
 const changed=Object.keys(next).filter(key=>next[key]!==previous[key]);
 db.appSettings||={};db.appSettings.features=next;db.appSettings.updatedAt=Date.now();db.appSettings.updatedBy="100";
 if(changed.length)recordOwnerActivity({type:"feature_control",action:"update_features",profileId:"100",userName:"Huka Owner",details:changed.map(key=>key+":"+(next[key]?"ON":"OFF")).join(", ")});
 saveDB();res.json({ok:true,features:next,message:changed.length?"Feature controls saved.":"No feature changes."});
});

function getPublicThirdPartyGames(){
 return (Array.isArray(db.appSettings?.thirdPartyGames)?db.appSettings.thirdPartyGames:[])
  .filter(game=>game&&game.enabled===true&&game.gameUrl)
  .map(game=>({id:String(game.id||""),name:String(game.name||"Game"),icon:String(game.icon||"🎮"),description:String(game.description||""),gameUrl:String(game.gameUrl||"")}));
}
app.get("/api/owner/third-party-games", requireHukaOwner, (req,res)=>{
 res.set("Cache-Control","no-store");
 res.json({ok:true,games:Array.isArray(db.appSettings?.thirdPartyGames)?db.appSettings.thirdPartyGames:[]});
});
app.post("/api/owner/third-party-games", requireHukaOwner, (req,res)=>{
 const incoming=req.body?.games;
 if(!Array.isArray(incoming)||incoming.length>30)return res.status(400).json({ok:false,message:"Provide up to 30 games."});
 const clean=[];
 for(const item of incoming){
  if(!item||typeof item!=="object")return res.status(400).json({ok:false,message:"Invalid game entry."});
  const name=String(item.name||"").trim().slice(0,60);
  const icon=String(item.icon||"🎮").trim().slice(0,12)||"🎮";
  const description=String(item.description||"").trim().slice(0,180);
  const gameUrl=String(item.gameUrl||"").trim().slice(0,1000);
  const apiUrl=String(item.apiUrl||"").trim().slice(0,1000);
  const webhookUrl=String(item.webhookUrl||"").trim().slice(0,1000);
  if(name.length<2)return res.status(400).json({ok:false,message:"Each game needs a name (at least 2 characters)."});
  for(const [label,value] of [["Game URL",gameUrl],["API URL",apiUrl],["Webhook URL",webhookUrl]]){
   if(value){try{const parsed=new URL(value);if(parsed.protocol!=="https:")throw new Error();}catch(e){return res.status(400).json({ok:false,message:label+" must be a valid HTTPS URL."});}}
  }
  if(!gameUrl)return res.status(400).json({ok:false,message:"Each game needs a Game URL."});
  let config=item.config;
  if(typeof config==="string"){try{config=config.trim()?JSON.parse(config):{};}catch(e){return res.status(400).json({ok:false,message:"Game Config must be valid JSON."});}}
  if(!config||typeof config!=="object"||Array.isArray(config))return res.status(400).json({ok:false,message:"Game Config must be a JSON object."});
  if(Buffer.byteLength(JSON.stringify(config),"utf8")>10000)return res.status(400).json({ok:false,message:"Game Config is too large (10 KB max)."});
  const id=String(item.id||"").trim().slice(0,80)||("game_"+crypto.randomBytes(8).toString("hex"));
  clean.push({id,name,icon,description,gameUrl,apiUrl,webhookUrl,config,enabled:item.enabled!==false,updatedAt:Date.now()});
 }
 db.appSettings||={};db.appSettings.thirdPartyGames=clean;db.appSettings.updatedAt=Date.now();db.appSettings.updatedBy="100";
 recordOwnerActivity({type:"game_management",action:"update_third_party_games",profileId:"100",userName:"Huka Owner",details:clean.length+" third-party game(s) saved"});
 saveDB();
 res.json({ok:true,message:"Third-party game list saved.",games:clean});
});


/* HUKA GAME PROVIDER - first-party API and signed event receiver.
   Configure HUKA_GAME_PROVIDER_SECRET in the server environment.
   Signature: HMAC-SHA256(secret, "<unix_timestamp>.<raw_request_body>").
   Headers: X-Huka-Timestamp and X-Huka-Signature (hex or sha256=<hex>).
*/
function getHukaProviderGames(){
 const flags=getOwnerFeatureFlags();
 return [
  {id:"greedy-baby",name:"Greedy Baby",enabled:flags.greedyBaby===true,mode:"entertainment"},
  {id:"lucky-wheel",name:"Lucky Wheel",enabled:flags.wheelGame===true,mode:"entertainment"}
 ];
}
function hukaProviderStatus(){
 return {name:"Huka Game Provider",version:"1.0",apiBase:"/api/provider/v1",secretConfigured:Boolean(process.env.HUKA_GAME_PROVIDER_SECRET),authentication:"HMAC-SHA256",webhookPath:"/api/provider/v1/events"};
}
app.get("/api/provider/v1/health",(req,res)=>{
 res.set("Cache-Control","no-store");
 res.json({ok:true,provider:"Huka Game Provider",version:"1.0",status:"running"});
});
app.get("/api/provider/v1/games",(req,res)=>{
 res.set("Cache-Control","no-store");
 res.json({ok:true,provider:"Huka Game Provider",games:getHukaProviderGames()});
});
app.get("/api/owner/game-provider",requireHukaOwner,(req,res)=>{
 const events=Array.isArray(db.appSettings?.hukaGameProviderEvents)?db.appSettings.hukaGameProviderEvents:[];
 res.set("Cache-Control","no-store");
 res.json({ok:true,provider:hukaProviderStatus(),recentEvents:events.slice(-20).reverse().map(item=>({eventId:item.eventId,gameId:item.gameId,type:item.type,receivedAt:item.receivedAt}))});
});
app.post("/api/provider/v1/events",(req,res)=>{
 const secret=String(process.env.HUKA_GAME_PROVIDER_SECRET||"");
 if(!secret)return res.status(503).json({ok:false,message:"Huka Game Provider secret is not configured."});
 const timestamp=String(req.get("X-Huka-Timestamp")||"");
 const supplied=String(req.get("X-Huka-Signature")||"").replace(/^sha256=/i,"").toLowerCase();
 const seconds=Number(timestamp);
 if(!/^\d{10}$/.test(timestamp)||!Number.isFinite(seconds)||Math.abs(Date.now()/1000-seconds)>300){
  return res.status(401).json({ok:false,message:"Invalid or expired provider timestamp."});
 }
 const raw=Buffer.isBuffer(req.rawBody)?req.rawBody:Buffer.from("");
 if(raw.length>8192)return res.status(413).json({ok:false,message:"Provider event is too large."});
 const expected=crypto.createHmac("sha256",secret).update(timestamp+"."+raw.toString("utf8")).digest("hex");
 const a=Buffer.from(expected,"hex"),b=Buffer.from(supplied,"hex");
 if(!/^[a-f0-9]{64}$/.test(supplied)||a.length!==b.length||!crypto.timingSafeEqual(a,b)){
  return res.status(401).json({ok:false,message:"Provider signature verification failed."});
 }
 const event=req.body&&typeof req.body==="object"&&!Array.isArray(req.body)?req.body:{};
 const eventId=String(event.eventId||"").trim().slice(0,100);
 const gameId=String(event.gameId||"").trim().slice(0,80);
 const type=String(event.type||"").trim().slice(0,80);
 if(!/^[A-Za-z0-9._:-]{8,100}$/.test(eventId)||!getHukaProviderGames().some(game=>game.id===gameId)||!/^game\.[a-z0-9._-]{1,70}$/.test(type)){
  return res.status(400).json({ok:false,message:"Invalid provider event fields."});
 }
 db.appSettings||={};
 const history=Array.isArray(db.appSettings.hukaGameProviderEvents)?db.appSettings.hukaGameProviderEvents:[];
 if(history.some(item=>item.eventId===eventId))return res.json({ok:true,duplicate:true,message:"Event already received."});
 const safePayload=event.data&&typeof event.data==="object"&&!Array.isArray(event.data)?event.data:{};
 history.push({eventId,gameId,type,data:safePayload,receivedAt:Date.now()});
 db.appSettings.hukaGameProviderEvents=history.slice(-500);
 saveDB();
 res.status(202).json({ok:true,accepted:true,eventId});
});

app.get("/api/owner/app-settings", requireHukaOwner, (req, res) => {
  db.appSettings ||= {maintenanceMode:false,registrationEnabled:true};
  res.set("Cache-Control","no-store");
  res.json({ok:true,settings:{maintenanceMode:db.appSettings.maintenanceMode===true,registrationEnabled:db.appSettings.registrationEnabled!==false,googleLoginEnabled:db.appSettings.googleLoginEnabled!==false,minAppVersion:String(db.appSettings.minAppVersion||""),features:getOwnerFeatureFlags()},announcements:Object.values(db.contentItems||{}).filter(item=>item.ownerManaged===true).sort((a,b)=>Number(b.updatedAt||0)-Number(a.updatedAt||0)).slice(0,50)});
});

app.get("/api/owner/privacy-settings", requireHukaOwner, (req,res) => {
  const saved=db.appSettings?.ownerPrivacy||{};
  res.set("Cache-Control","no-store");
  res.json({ok:true,settings:{
    hideOwnerRoomFromPublic:saved.hideOwnerRoomFromPublic===true,
    hideOwnerOnlineStatus:saved.hideOwnerOnlineStatus===true,
    hideOwnerProfileId:saved.hideOwnerProfileId===true,
    anonymousProfileVisits:saved.anonymousProfileVisits===true,
    allowOwnerRoomModeration:saved.allowOwnerRoomModeration!==false,
    allowOwnerSeatModeration:saved.allowOwnerSeatModeration!==false
  }});
});

app.post("/api/owner/privacy-settings", requireHukaOwner, (req,res) => {
  const body=req.body||{};
  const next={
    hideOwnerRoomFromPublic:body.hideOwnerRoomFromPublic===true,
    hideOwnerOnlineStatus:body.hideOwnerOnlineStatus===true,
    hideOwnerProfileId:body.hideOwnerProfileId===true,
    anonymousProfileVisits:body.anonymousProfileVisits===true,
    allowOwnerRoomModeration:body.allowOwnerRoomModeration!==false,
    allowOwnerSeatModeration:body.allowOwnerSeatModeration!==false
  };
  db.appSettings||={};
  db.appSettings.ownerPrivacy=next;
  db.appSettings.ownerPrivacyUpdatedAt=Date.now();
  recordOwnerActivity({type:"privacy_settings",action:"update_owner_privacy_settings",profileId:"100",userName:"Huka Owner",details:Object.entries(next).map(([k,v])=>k+"="+v).join("; ")});
  saveDB();
  io.emit("online-count",getPublicOnlineCount());
  updateRooms();
  res.json({ok:true,message:"Owner privacy preferences saved and supported public privacy controls refreshed. Room voice presence remains visible while the Owner participates.",settings:next});
});

app.post("/api/owner/rooms/seat-lock", requireHukaOwner, (req,res) => {
  const roomId=String(req.body?.roomId||"").trim();
  const seatNumber=Number(req.body?.seat);
  const locked=req.body?.locked===true;
  if(!/^\\d{1,20}$/.test(roomId)||!Number.isInteger(seatNumber)||seatNumber<1||seatNumber>20)
    return res.status(400).json({ok:false,message:"Enter a valid room ID and seat number."});
  const saved=db.rooms?.[roomId];
  const live=rooms.get(roomId);
  if(!saved&&!live)return res.status(404).json({ok:false,message:"Room not found."});
  const seatCount=live?.seats?.length||saved?.seats?.length||0;
  if(seatNumber>seatCount)return res.status(400).json({ok:false,message:"That seat does not exist in this room."});
  if(db.appSettings?.ownerPrivacy?.allowOwnerSeatModeration===false)
    return res.status(403).json({ok:false,message:"Owner seat moderation is disabled in Privacy Settings."});
  const locks=Array.isArray(live?.seatLocks)?live.seatLocks.slice():Array.isArray(saved?.seatLocks)?saved.seatLocks.slice():[];
  while(locks.length<seatCount)locks.push(false);
  locks[seatNumber-1]=locked;
  if(live){live.seatLocks=locks;updateRoom(live);}
  if(saved){saved.seatLocks=locks;}
  else if(live){db.rooms[roomId] ||= {};db.rooms[roomId].seatLocks=locks;}
  recordOwnerActivity({type:"room_moderation",action:locked?"seat_locked":"seat_unlocked",profileId:"100",userName:"Huka Owner",details:"Room "+roomId+", seat "+seatNumber});
  saveDB();
  res.json({ok:true,roomId,seat:seatNumber,locked,message:locked?"Seat locked.":"Seat unlocked."});
});

app.post("/api/staff/rooms/seat-lock", requireHukaStaff, (req,res,next) =>
  requireStaffModule("room_seat_moderation",req,res,next), (req,res) => {
  const roomId=String(req.body?.roomId||"").trim(), seatNumber=Number(req.body?.seat), locked=req.body?.locked===true;
  if(!/^\d{1,20}$/.test(roomId)||!Number.isInteger(seatNumber)||seatNumber<1||seatNumber>20)
    return res.status(400).json({ok:false,message:"Enter a valid room ID and seat number."});
  const live=rooms.get(roomId),saved=db.rooms?.[roomId],room=live||saved;
  if(!room)return res.status(404).json({ok:false,message:"Room not found."});
  const count=Number(live?.seats?.length||saved?.seats?.length||0);
  if(seatNumber>count)return res.status(400).json({ok:false,message:"That seat does not exist."});
  const locks=Array.isArray(room.seatLocks)?room.seatLocks.slice():[];
  while(locks.length<count)locks.push(false);
  locks[seatNumber-1]=locked;room.seatLocks=locks;
  if(live)updateRoom(live);else{saved.seatLocks=locks;saveDB();}
  db.staffActivityLog||=[];db.staffActivityLog.unshift({profileId:String(req.hukaStaff.profileId),role:String(req.hukaStaff.role),at:Date.now(),method:"POST",path:"/api/staff/rooms/seat-lock",module:"room_seat_moderation",details:(locked?"Locked":"Unlocked")+" seat "+seatNumber+" in room "+roomId});db.staffActivityLog=db.staffActivityLog.slice(0,5000);
  saveDB();res.json({ok:true,roomId,seat:seatNumber,locked,message:locked?"Seat locked.":"Seat unlocked."});
});

app.post("/api/owner/app-settings", requireHukaOwner, (req, res) => {
  db.appSettings ||= {maintenanceMode:false,registrationEnabled:true};
  const maintenanceMode=req.body?.maintenanceMode===true;
  const registrationEnabled=req.body?.registrationEnabled===true;
  const googleLoginEnabled=req.body?.googleLoginEnabled!==false;
  const minAppVersion=String(req.body?.minAppVersion||"").trim().slice(0,30);
  const changed=[];
  if(db.appSettings.maintenanceMode!==maintenanceMode)changed.push("maintenance mode "+(maintenanceMode?"enabled":"disabled"));
  if(db.appSettings.registrationEnabled!==registrationEnabled)changed.push("new registrations "+(registrationEnabled?"enabled":"disabled"));
  if(db.appSettings.googleLoginEnabled!==googleLoginEnabled)changed.push("Google Login "+(googleLoginEnabled?"enabled":"disabled"));
  if(String(db.appSettings.minAppVersion||"")!==minAppVersion)changed.push("minimum app version updated");
  db.appSettings={...db.appSettings,maintenanceMode,registrationEnabled,googleLoginEnabled,minAppVersion,updatedAt:Date.now(),updatedBy:"100"};
  if(changed.length)recordOwnerActivity({type:"app_settings",action:"update_app_settings",profileId:"100",userName:"Huka Owner",details:changed.join("; ")});
  saveDB();
  res.json({ok:true,message:changed.length?"App settings saved.":"No settings changed.",settings:db.appSettings});
});

app.post("/api/owner/support-settings", requireHukaOwner, (req,res)=>{
 const whatsappUrl=String(req.body?.whatsappUrl||"").trim().slice(0,500);
 const email=String(req.body?.email||"").trim().slice(0,254);
 const websiteUrl=String(req.body?.websiteUrl||"").trim().slice(0,500);
 if((whatsappUrl&&!whatsappUrl.startsWith("https://"))||(websiteUrl&&!websiteUrl.startsWith("https://")))return res.status(400).json({ok:false,message:"Links must use HTTPS."});
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({ok:false,message:"Enter a valid support email."});
 db.appSettings||={};db.appSettings.support={whatsappUrl,email,websiteUrl};db.appSettings.updatedAt=Date.now();db.appSettings.updatedBy="100";
 recordOwnerActivity({type:"support_settings",action:"update_support_contacts",profileId:"100",userName:"Huka Owner",details:"Official support contacts updated"});
 saveDB();res.json({ok:true,message:"Official support contacts saved."});
});
app.post("/api/owner/app-announcement", requireHukaOwner, (req, res) => {
  db.contentItems ||= {};
  const title=String(req.body?.title||"").trim().slice(0,80);
  const message=String(req.body?.message||"").trim().slice(0,1200);
  if(title.length<3)return res.status(400).json({ok:false,message:"Announcement title must be at least 3 characters."});
  if(message.length<5)return res.status(400).json({ok:false,message:"Announcement message must be at least 5 characters."});
  const id="OWNER_"+Date.now()+"_"+crypto.randomBytes(3).toString("hex");
  const item={id,title,message,type:"notice",audience:"all",enabled:true,ownerManaged:true,createdAt:Date.now(),updatedAt:Date.now(),updatedBy:"100",history:[{action:"owner_create",staffId:"100",createdAt:Date.now()}]};
  db.contentItems[id]=item;
  recordOwnerActivity({type:"announcement",action:"publish_announcement",profileId:"100",userName:"Huka Owner",details:"Published: "+title});
  saveDB();
  res.json({ok:true,message:"Announcement published.",item});
});

app.post("/api/owner/app-announcement/toggle", requireHukaOwner, (req, res) => {
  const item=db.contentItems?.[String(req.body?.itemId||"")];
  if(!item||item.ownerManaged!==true)return res.status(404).json({ok:false,message:"Owner announcement not found."});
  item.enabled=req.body?.enabled===true;item.updatedAt=Date.now();item.updatedBy="100";
  item.history||=[];item.history.unshift({action:item.enabled?"owner_enable":"owner_disable",staffId:"100",createdAt:Date.now()});item.history=item.history.slice(0,50);
  recordOwnerActivity({type:"announcement",action:item.enabled?"enable_announcement":"disable_announcement",profileId:"100",userName:"Huka Owner",details:(item.enabled?"Enabled: ":"Disabled: ")+String(item.title||"Announcement")});
  saveDB();res.json({ok:true,message:item.enabled?"Announcement enabled.":"Announcement disabled."});
});


app.get("/api/owner/data-protection", requireHukaOwner, (req, res) => {
  const profiles = db.profiles && typeof db.profiles === "object" ? db.profiles : {};
  const numericIds = Object.keys(profiles).filter(id => /^\d+$/.test(id)).map(Number);
  const highestId = numericIds.length ? Math.max(...numericIds) : 100001;
  const ownerProfile = profiles["100002"];
  const nextUserId = Number(db.nextUserId) || 100001;
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, generatedAt: Date.now(), checks: {
    ownerProfile: Boolean(ownerProfile && String(ownerProfile.id) === "100002"),
    ownerPublicIdReserved: true, nextUserIdSafe: nextUserId > highestId,
    accountDeletion: (firebaseReady && firestore) ? "enabled" : "unavailable"
  }, counts: { profiles: Object.keys(profiles).length, highestNumericId: highestId, nextUserId: Math.max(nextUserId, highestId + 1) } });
});

app.get("/api/owner/backup/history", requireHukaOwner, (req, res) => {
  const items = Array.isArray(db.backupHistory) ? db.backupHistory.slice(0, 50) : [];
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, items });
});
app.get("/api/owner/backup", requireHukaOwner, (req, res) => {
  const createdAt = new Date().toISOString();
  db.backupHistory ||= [];
  db.backupHistory.unshift({ id: "BKP-" + Date.now(), type: "download", createdAt, status: "completed", createdBy: "Huka Owner" });
  db.backupHistory = db.backupHistory.slice(0, 50);
  recordOwnerActivity({ type: "backup", action: "backup_export", profileId: "100", userName: "Huka Owner", details: "Database backup exported" });
  const backup = { format: "huka-voice-chat-backup", version: 1, createdAt, data: JSON.parse(JSON.stringify(db)) };
  saveDB();
  res.set("Cache-Control", "no-store");
  res.set("Content-Type", "application/json; charset=utf-8");
  res.set("Content-Disposition", 'attachment; filename="huka-voice-chat-backup.json"');
  res.send(JSON.stringify(backup));
});
app.post("/api/owner/backup/restore", requireHukaOwner, (req, res) => {
  const backup = req.body;
  if (String(req.body?.confirmText || "").trim() !== "RESTORE") return res.status(400).json({ ok: false, message: "Type RESTORE in the confirmation field before restoring." });
  if (!backup || backup.format !== "huka-voice-chat-backup" || backup.version !== 1 || !backup.data || typeof backup.data !== "object" || Array.isArray(backup.data)) return res.status(400).json({ ok: false, message: "Invalid Huka backup file." });
  const incoming = backup.data;
  const required = ["profiles","rooms","inbox","blockedUsers","families","events","supportTickets","contentItems"];
  for (const key of required) if (!incoming[key] || typeof incoming[key] !== "object" || Array.isArray(incoming[key])) return res.status(400).json({ ok: false, message: "Backup is missing valid " + key + " data." });
  if (!incoming.profiles["100002"] || String(incoming.profiles["100002"].id) !== "100002") return res.status(400).json({ ok: false, message: "Backup must contain protected Owner profile 100002." });
  const objectOrEmpty = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
  // Keep the currently active Owner profile intact even when restoring an older backup.
  const protectedOwnerProfile = db.profiles?.["100002"] || incoming.profiles["100002"];
  const restoredProfiles = { ...incoming.profiles, "100002": protectedOwnerProfile };
  const currentNumericProfileIds = Object.keys(db.profiles || {}).filter(id => /^\d+$/.test(id)).map(Number);
  const restored = {
    ...db, nextUserId: Math.max(100001, Number(incoming.nextUserId) || 100001, Number(db.nextUserId) || 100001, ...currentNumericProfileIds.map(id => id + 1)), nextRoomId: Math.max(100001, Number(incoming.nextRoomId) || 100001),
    profiles: restoredProfiles, rooms: incoming.rooms, inbox: incoming.inbox, blockedUsers: incoming.blockedUsers,
    families: incoming.families, events: incoming.events, supportTickets: incoming.supportTickets, contentItems: incoming.contentItems,
    staffRoles: objectOrEmpty(incoming.staffRoles), giftOverrides: objectOrEmpty(incoming.giftOverrides), googleAccounts: objectOrEmpty(incoming.googleAccounts),
    appSettings: { ...(db.appSettings || {}), ...(objectOrEmpty(incoming.appSettings)), maintenanceMode: incoming.appSettings?.maintenanceMode === true, registrationEnabled: incoming.appSettings?.registrationEnabled !== false, googleLoginEnabled: incoming.appSettings?.googleLoginEnabled !== false, minAppVersion: String(incoming.appSettings?.minAppVersion || "").slice(0,30) },
    ownerActivity: Array.isArray(incoming.ownerActivity) ? incoming.ownerActivity.slice(0, 5000) : [],
    securityEvents: objectOrEmpty(incoming.securityEvents), cpRequests: objectOrEmpty(incoming.cpRequests), cdKeys: objectOrEmpty(incoming.cdKeys), adminCoinGrants: objectOrEmpty(incoming.adminCoinGrants)
  };
  const numericIds = map => Object.keys(map).filter(id => /^\d+$/.test(id)).map(Number);
  restored.nextUserId = Math.max(restored.nextUserId, 100001, ...numericIds(restored.profiles).map(id => id + 1));
  restored.nextRoomId = Math.max(restored.nextRoomId, 100001, ...numericIds(restored.rooms).map(id => id + 1));
  db = restored;
  db.backupHistory ||= [];
  db.backupHistory.unshift({ id: "BKP-" + Date.now(), type: "restore", createdAt: new Date().toISOString(), status: "completed", createdBy: "Huka Owner" });
  db.backupHistory = db.backupHistory.slice(0, 50);
  recordOwnerActivity({ type: "backup", action: "backup_restore", profileId: "100", userName: "Huka Owner", details: "Database restored from uploaded backup" });
  saveDB();
  res.json({ ok: true, message: "Backup restored. Database save has been started.", restoredAt: Date.now(), users: Object.keys(db.profiles).length, rooms: Object.keys(db.rooms).length });
});
app.get("/api/owner/complaints", requireHukaOwner, (req,res)=>{
 const search=String(req.query.search||"").trim().toLowerCase().slice(0,80);
 const tickets=Object.values(db.supportTickets||{}).map(t=>({kind:"ticket",id:String(t.id),userId:String(t.userId||""),userName:String(t.userName||"Huka User"),subject:String(t.subject||"Support request"),category:String(t.category||"General Help"),assignedTo:String(t.assignedTo||""),assignedToName:String(t.assignedToName||"Unassigned"),message:String(t.message||""),status:String(t.status||"pending"),createdAt:Number(t.createdAt)||0,replies:Array.isArray(t.replies)?t.replies:[]}));
 const feedback=[];for(const [uid,p] of Object.entries(db.profiles||{})){if(uid==="100002")continue;(Array.isArray(p.feedback)?p.feedback:[]).forEach((v,i)=>feedback.push({kind:"feedback",id:"feedback:"+uid+":"+i,userId:uid,userName:String(p.name||"Huka User"),subject:"Profile feedback",message:String(v.message||""),status:String(v.status||"new"),createdAt:Number(v.date)||0}));}
 const items=[...tickets,...feedback].filter(x=>!search||[x.id,x.userId,x.userName,x.subject,x.message,x.status].some(v=>String(v||"").toLowerCase().includes(search))).sort((a,b)=>b.createdAt-a.createdAt).slice(0,250);
 res.set("Cache-Control","no-store");res.json({ok:true,total:items.length,items});
});
app.post("/api/owner/complaints/update", requireHukaOwner, (req,res)=>{
 const kind=String(req.body?.kind||""),id=String(req.body?.id||"").trim(),status=String(req.body?.status||"");
 if(!["ticket","feedback"].includes(kind)||!id)return res.status(400).json({ok:false,message:"Invalid record."});
 if(!["pending","in_progress","resolved","reviewed"].includes(status))return res.status(400).json({ok:false,message:"Invalid status."});
 if(kind==="ticket"){const t=db.supportTickets?.[id];if(!t)return res.status(404).json({ok:false,message:"Ticket not found."});if(!["pending","in_progress","resolved"].includes(status))return res.status(400).json({ok:false,message:"Invalid ticket status."});const replyText=String(req.body?.reply||"").trim().slice(0,2000);if(req.body?.reply!==undefined&&!replyText)return res.status(400).json({ok:false,message:"Reply cannot be empty."});t.status=status;if(req.body?.reply!==undefined){t.replies||=[];t.replies.unshift({text:replyText,staffId:"100",staffName:"Huka Owner",createdAt:Date.now()});t.replies=t.replies.slice(0,30);}t.updatedAt=Date.now();t.history||=[];t.history.unshift({status,staffId:"100",createdAt:Date.now()});t.history=t.history.slice(0,50);recordOwnerActivity({type:"support",action:"ticket_update",profileId:String(t.userId||""),userName:String(t.userName||"Huka User"),details:"Updated support ticket "+id+" to "+status});}
 else{const m=id.match(/^feedback:(\d+):(\d+)$/);if(!m)return res.status(400).json({ok:false,message:"Invalid feedback reference."});const p=db.profiles?.[m[1]],v=p?.feedback?.[Number(m[2])];if(!v)return res.status(404).json({ok:false,message:"Feedback not found; refresh."});v.status="reviewed";v.reviewedAt=Date.now();v.reviewedBy="owner";recordOwnerActivity({type:"feedback",action:"feedback_reviewed",profileId:m[1],userName:String(p.name||"Huka User"),details:"Reviewed profile feedback"});}
 saveDB();res.json({ok:true,message:"Record updated."});
});

/* OWNER-ONLY COIN SELLER MANAGEMENT */
app.get("/api/owner/coin-sellers", requireHukaOwner, (req, res) => {
  const sellers = Object.values(db.coinSellers || {}).sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0));
  const sales = Array.isArray(db.coinSales) ? db.coinSales : [];
  res.set("Cache-Control","no-store");
  res.json({ok:true,sellers:sellers.map(x=>({...x,profileId:String(x.profileId),stock:Math.max(0,Number(x.stock)||0),commissionRate:Math.max(0,Number(x.commissionRate)||0)})),recentSales:sales.slice(-100).reverse(),totalSales:sales.length});
});
app.post("/api/owner/coin-sellers/assign", requireHukaOwner, (req,res) => {
  const profileId=String(req.body?.profileId||"").trim(), stock=Number(req.body?.stock||0), commissionRate=Number(req.body?.commissionRate||0);
  if(!/^\d{1,20}$/.test(profileId)||profileId==="100"||profileId==="100002") return res.status(400).json({ok:false,message:"Enter a valid non-Owner Huka ID."});
  if(!db.profiles?.[profileId]) return res.status(404).json({ok:false,message:"Huka user not found."});
  if(!Number.isSafeInteger(stock)||stock<0) return res.status(400).json({ok:false,message:"Enter a valid whole-number coin stock."});
  if(!Number.isFinite(commissionRate)||commissionRate<0||commissionRate>50) return res.status(400).json({ok:false,message:"Commission must be between 0 and 50 percent."});
  db.coinSellers ||= {}; const existing=db.coinSellers[profileId];
  const nextStock=Math.max(0,Number(existing?.stock)||0)+stock;
  if(!Number.isSafeInteger(nextStock)) return res.status(400).json({ok:false,message:"Seller stock would exceed the safe coin limit."});
  db.coinSellers[profileId]={profileId,name:String(db.profiles[profileId].name||"Huka User"),active:true,stock:nextStock,commissionRate,createdAt:Number(existing?.createdAt)||Date.now(),updatedAt:Date.now()};
  db.staffRoles ||= {};
  db.staffRoles[profileId]={role:"coin_seller",assignedAt:Date.now(),active:true,assignedById:"100002",assignedByRole:"owner"};
  recordOwnerActivity({type:"coin_seller",action:existing?"seller_stock_added":"seller_assigned",profileId,userName:String(db.profiles[profileId].name||"Huka User"),amount:stock,details:"Assigned/added "+stock+" Coins of seller inventory; commission "+commissionRate+"%"});
  saveDB();res.json({ok:true,message:existing?"Seller stock updated.":"Coin Seller assigned successfully.",seller:db.coinSellers[profileId]});
});
app.post("/api/owner/wallet/credit", requireHukaOwner, (req,res) => {
  let profileId=String(req.body?.profileId||"").trim();
  const amount=Number(req.body?.amount);
  const note=String(req.body?.note||"Owner wallet credit").trim().slice(0,120)||"Owner wallet credit";
  if(profileId==="100") profileId="100002";
  if(!/^\d{1,20}$/.test(profileId)) return res.status(400).json({ok:false,message:"Enter a valid existing Huka ID."});
  if(!Number.isSafeInteger(amount)||amount<1) return res.status(400).json({ok:false,message:"Enter a positive whole-number coin amount."});
  const profile=db.profiles?.[profileId];
  if(!profile) return res.status(404).json({ok:false,message:"Huka user not found."});
  const oldCoins=Math.max(0,Math.floor(Number(profile.coins)||0));
  const newCoins=oldCoins+amount;
  if(!Number.isSafeInteger(newCoins)) return res.status(400).json({ok:false,message:"Wallet balance would exceed the safe limit."});
  profile.coins=newCoins;
  profile.walletHistory||=[];
  const entry={id:"owner_coin_"+Date.now()+"_"+crypto.randomBytes(4).toString("hex"),type:"owner_credit",amount,note,oldBalance:oldCoins,newBalance:newCoins,date:Date.now()};
  profile.walletHistory.unshift(entry);
  profile.walletHistory=profile.walletHistory.slice(0,100);
  recordOwnerActivity({type:"wallet",action:"owner_direct_coin_credit",profileId,userName:String(profile.name||"Huka User"),amount,details:note});
  saveDB();
  for(const [socketId,user] of online.entries()){
    if(String(user.id)===profileId||String(user.displayId)===profileId){
      user.coins=newCoins;
      io.to(socketId).emit("profile-update",{id:profileId,coins:newCoins});
    }
  }
  res.json({ok:true,message:"Coins credited directly to the user's Huka Wallet.",profileId,granted:amount,balance:newCoins});
});

app.post("/api/owner/coin-sellers/sale", requireHukaOwner, (req,res) => {
  const sellerId=String(req.body?.sellerId||"").trim(), buyerId=String(req.body?.buyerId||"").trim(), amount=Number(req.body?.amount), reference=String(req.body?.reference||"").trim().slice(0,100);
  if(!/^\d{1,20}$/.test(sellerId)||!/^\d{1,20}$/.test(buyerId)||sellerId===buyerId) return res.status(400).json({ok:false,message:"Enter valid, different Seller and Buyer Huka IDs."});
  if(!Number.isSafeInteger(amount)||amount<1) return res.status(400).json({ok:false,message:"Enter a positive whole-number coin amount."});
  const seller=db.coinSellers?.[sellerId], buyer=db.profiles?.[buyerId];
  if(!seller||seller.active!==true) return res.status(404).json({ok:false,message:"Active Coin Seller not found."});
  if(!buyer) return res.status(404).json({ok:false,message:"Buyer Huka ID not found."});
  if(Number(seller.stock)<amount) return res.status(400).json({ok:false,message:"Seller does not have enough coin stock."});
  const oldCoins=Math.max(0,Math.floor(Number(buyer.coins)||0)), newCoins=oldCoins+amount;
  if(!Number.isSafeInteger(newCoins)) return res.status(400).json({ok:false,message:"Buyer coin balance would exceed the safe limit."});
  const commissionCoins=Math.floor(amount*(Number(seller.commissionRate)||0)/100);
  const sale={id:"coin_sale_"+Date.now()+"_"+crypto.randomBytes(5).toString("hex"),sellerId,buyerId,amount,commissionRate:Number(seller.commissionRate)||0,commissionCoins,reference,at:Date.now(),status:"completed"};
  seller.stock=Number(seller.stock)-amount;seller.updatedAt=Date.now();buyer.coins=newCoins;buyer.walletHistory||=[];
  buyer.walletHistory.unshift({id:sale.id,type:"coin_seller_purchase",amount,note:"Coins supplied by Huka Coin Seller "+sellerId,oldBalance:oldCoins,newBalance:newCoins,date:sale.at});buyer.walletHistory=buyer.walletHistory.slice(0,100);
  db.coinSales||=[];db.coinSales.unshift(sale);db.coinSales=db.coinSales.slice(0,10000);
  recordOwnerActivity({type:"coin_seller",action:"seller_sale_completed",profileId:buyerId,userName:String(buyer.name||"Huka User"),amount,details:"Seller "+sellerId+" sold "+amount+" Coins; commission accrued "+commissionCoins+" Coins"});
  saveDB();res.json({ok:true,message:"Sale recorded; buyer Coins credited and seller stock reduced.",sale,buyerBalance:newCoins});
});
app.post("/api/owner/coin-sellers/remove", requireHukaOwner, (req,res) => {
  const profileId=String(req.body?.profileId||"").trim(), seller=db.coinSellers?.[profileId];
  if(!/^\d{4,20}$/.test(profileId)||profileId==="100"||profileId==="100002") return res.status(400).json({ok:false,message:"Enter a valid non-Owner Huka ID."});
  if(!seller) return res.status(404).json({ok:false,message:"Coin Seller not found."});
  seller.active=false;seller.updatedAt=Date.now();
  if (db.staffRoles?.[profileId]?.role === "coin_seller") delete db.staffRoles[profileId];
  let revokedStaffSessions=0;
  for(const [sessionToken,session] of hukaStaffSessions.entries()){
    if(String(session.profileId)===profileId){hukaStaffSessions.delete(sessionToken);revokedStaffSessions++;}
  }
  recordOwnerActivity({type:"coin_seller",action:"seller_deactivated",profileId,userName:String(seller.name||"Huka User"),details:"Coin Seller access deactivated; remaining stock "+Number(seller.stock||0)+"; revoked "+revokedStaffSessions+" active staff session(s)."});
  recordSecurityEvent({type:"staff",source:"owner",action:"coin_seller_removed",profileId,userName:String(seller.name||"Huka User"),details:"Owner deactivated Coin Seller access and revoked active Staff Panel sessions."});
  saveDB();res.set("Cache-Control","no-store");res.json({ok:true,message:"Coin Seller access removed. Active Staff Panel sessions have been logged out; remaining stock is retained in the record.",revokedStaffSessions});
});

app.get("/api/owner/gift-transactions", requireHukaOwner, (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 80);
  const type = String(req.query.type || "all");
  const all = Array.isArray(db.giftTransactions) ? db.giftTransactions : [];
  const items = all.filter(item => {
    if (type !== "all" && String(item.type || "room") !== type) return false;
    if (!search) return true;
    return [item.id, item.senderId, item.senderName, item.receiverId, item.receiverName, item.giftName, item.roomId, item.roomName, item.type, item.status].some(value => String(value || "").toLowerCase().includes(search));
  }).sort((a, b) => Number(b.at) - Number(a.at)).slice(0, 500);
  const totalCoins = items.reduce((sum, item) => sum + Math.max(0, Number(item.totalCost) || 0), 0);
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, total: items.length, totalCoins, items });
});

app.get("/api/owner/analytics", requireHukaOwner, (req, res) => {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const users = Object.entries(db.profiles || {}).filter(([id]) => String(id) !== "100002").map(([, profile]) => profile);
  const roomsList = Object.values(db.rooms || {});
  const tickets = Object.values(db.supportTickets || {});
  const giftsSent = users.reduce((sum, profile) => sum + (Array.isArray(profile.giftHistory) ? profile.giftHistory.length : 0), 0);
  const growth = Array.from({ length: 7 }, (_, index) => {
    const start = new Date(now - (6 - index) * dayMs);
    start.setHours(0, 0, 0, 0);
    const end = start.getTime() + dayMs;
    const count = users.filter(profile => {
      const created = Number(profile.createdAt || profile.registeredAt || profile.createdOn || profile.joinedAt || 0);
      return created >= start.getTime() && created < end;
    }).length;
    return { date: start.toISOString().slice(0, 10), users: count };
  });
  const totalCoins = users.reduce((sum, profile) => sum + Math.max(0, Number(profile.coins) || 0), 0);
  const activeSvip = users.filter(profile => Number(profile.svipLevel) > 0 && Number(profile.svipUntil) > now).length;
  res.set("Cache-Control", "no-store");
  res.json({
    ok: true,
    generatedAt: now,
    summary: {
      totalUsers: users.length,
      onlineUsers: online.size,
      savedRooms: roomsList.length,
      activeRooms: [...rooms.values()].filter(room => room.members && room.members.size > 0).length,
      totalCoins,
      activeSvip,
      blockedUsers: Object.keys(db.blockedUsers || {}).filter(id => String(id) !== "100002").length,
      openSupport: tickets.filter(ticket => ticket.status === "pending" || ticket.status === "in_progress").length,
      giftHistoryRecords: giftsSent
    },
    userGrowth: growth
  });
});

app.get("/api/owner/monitoring", requireHukaOwner, (req, res) => {
  const items = Object.values(db.runtimeErrors || {}).sort((a,b) => Number(b.at)-Number(a.at)).slice(0,100);
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, total: Object.keys(db.runtimeErrors || {}).length, items });
});

app.get("/api/owner/health", requireHukaOwner, async (req, res) => {
  const now = Date.now();
  let firestoreConnected = false;
  let firestoreError = "";
  let firestoreLatencyMs = null;
  if (firestore) {
    const startedAt = Date.now();
    try {
      await Promise.race([firestore.collection(FIRESTORE_ROOT).doc("state").get(), new Promise((_, reject) => setTimeout(() => reject(new Error("Database check timed out")), 3000))]);
      firestoreConnected = true;
      firestoreLatencyMs = Date.now() - startedAt;
    } catch (error) { firestoreError = String(error.message || "Firestore connection failed").slice(0, 180); }
  } else { firestoreError = "Firebase/Firestore is not configured on this server."; }
  const localDatabaseAvailable = fs.existsSync(DB_FILE) || lastLocalDatabaseSave.ok === true;
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, generatedAt: now,
    server: { status: "running", uptimeSeconds: Math.floor(process.uptime()), appVersion: String(require("./package.json").version || "1.0.0") },
    database: {
      local: { status: localDatabaseAvailable ? "available" : "not_saved_yet", lastSaveAt: lastLocalDatabaseSave.at || null, lastSaveOk: lastLocalDatabaseSave.ok, lastSaveError: lastLocalDatabaseSave.error },
      firestore: { status: firestoreConnected ? "connected" : (firestore ? "disconnected" : "not_configured"), latencyMs: firestoreLatencyMs, lastSaveAt: lastFirestoreDatabaseSave.at || null, lastSaveOk: lastFirestoreDatabaseSave.ok, lastSaveError: lastFirestoreDatabaseSave.error, connectionError: firestoreError }
    },
    automaticBackup: { configured: Boolean(firestore), running: automaticBackupRunning, lastAt: lastAutomaticBackup.at || null, lastOk: lastAutomaticBackup.ok, lastError: lastAutomaticBackup.error || "" },
    counts: { totalUsers: Object.keys(db.profiles || {}).filter(id => String(id) !== "100002").length, onlineUsers: online.size, runtimeErrors: Object.keys(db.runtimeErrors || {}).length }
  });
});
app.get("/api/owner/live-activity", requireHukaOwner, (req, res) => {
  const now = Date.now();
  const onlineUsers = [...online.entries()].map(([socketId, user]) => {
    const socket = io.sockets.sockets.get(socketId);
    const roomId = String(socket?.data?.roomId || "");
    const room = roomId ? rooms.get(roomId) : null;
    return { profileId:String(user.displayId||user.id||""), name:String(user.name||"Huka User"), level:Number(user.level)||1, roomId, roomName:String(room?.name||(roomId?db.rooms?.[roomId]?.name:"")||""), connectedAt:Number(socket?.data?.connectedAt)||0 };
  }).sort((a,b)=>a.name.localeCompare(b.name));
  const activeRooms = [...rooms.values()].filter(room=>room.members?.size>0).map(room=>({roomId:String(room.id||""),roomName:String(room.name||"Huka Room"),ownerName:String(room.ownerName||""),members:Number(room.members?.size)||0})).sort((a,b)=>b.members-a.members);
  const loginEvents = Object.values(db.securityEvents||{}).filter(item=>item.type==="login"||item.type==="security_alert").map(item=>({kind:"login",at:Number(item.at)||0,title:String(item.userName||item.profileId||"User"),details:String(item.details||item.action||"Login activity")}));
  const giftEvents = (Array.isArray(db.giftTransactions)?db.giftTransactions:[]).slice(0,30).map(item=>({kind:"gift",at:Number(item.at)||0,title:String(item.giftName||"Gift"),details:String(item.senderName||"User")+" → "+String(item.receiverName||"Everyone")+" · "+(Number(item.totalCost)||0).toLocaleString("en-IN")+" Coins"}));
  const recentActivity=[...loginEvents,...giftEvents].sort((a,b)=>b.at-a.at).slice(0,30);
  res.set("Cache-Control","no-store");
  res.json({ok:true,generatedAt:now,totals:{onlineUsers:onlineUsers.length,activeRooms:activeRooms.length,recentActivity:recentActivity.length},onlineUsers,activeRooms,recentActivity});
});
app.get("/api/owner/overview", requireHukaOwner, (req, res) => {
  const profiles = Object.entries(db.profiles || {}).filter(([id]) => String(id) !== "100002");
  const allProfiles = Object.values(db.profiles || {});
  const roomRecords = Object.values(db.rooms || {});
  const tickets = Object.values(db.supportTickets || {});
  const events = Object.values(db.events || {});
  const contentItems = Object.values(db.contentItems || {});
  const now = Date.now();
  const totalCoins = allProfiles.reduce((sum, profile) => sum + Math.max(0, Number(profile.coins) || 0), 0);
  const activeSvip = allProfiles.filter(profile => Number(profile.svipLevel) > 0 && Number(profile.svipUntil) > now).length;
  const ticketCounts = { pending: 0, inProgress: 0, resolved: 0 };
  for (const ticket of tickets) {
    if (ticket.status === "pending") ticketCounts.pending++;
    else if (ticket.status === "in_progress") ticketCounts.inProgress++;
    else if (ticket.status === "resolved") ticketCounts.resolved++;
  }
  res.set("Cache-Control", "no-store");
  res.json({
    ok: true,
    generatedAt: now,
    stats: {
      users: profiles.length,
      online: online.size,
      blocked: Object.keys(db.blockedUsers || {}).filter(id => String(id) !== "100002").length,
      rooms: roomRecords.length,
      activeRooms: [...rooms.values()].filter(room => room.members && room.members.size > 0).length,
      gifts: typeof getEffectiveGifts === "function" ? getEffectiveGifts().length : (Array.isArray(GIFTS) ? GIFTS.length : 0),
      families: Object.keys(db.families || {}).length,
      coins: totalCoins,
      activeSvip,
      events: events.length,
      enabledEvents: events.filter(event => event.enabled === true).length,
      supportOpen: ticketCounts.pending + ticketCounts.inProgress,
      supportTotal: tickets.length,
      announcements: contentItems.filter(item => item.enabled === true && String(item.audience || "all") === "all").length,
      staff: Object.keys(db.staffRoles || {}).length
    },
    modules: [
      { id: "users", name: "Users & Accounts", status: "available" },
      { id: "rooms", name: "Rooms & Moderation", status: "available" },
      { id: "wallet", name: "Coins & Wallet", status: "available" },
      { id: "svip", name: "VIP / SVIP 1–11", status: "available" },
      { id: "gifts", name: "Gifts & Store", status: "available" },
      { id: "families", name: "Family Management", status: "available" },
      { id: "events", name: "Events & Games Listings", status: "available" },
      { id: "support", name: "Customer Support", status: "available" },
      { id: "content", name: "Content & Announcements", status: "available" },
      { id: "reports", name: "Reports & Analytics", status: "available" },
      { id: "staff", name: "Staff Roles & Access", status: "owner" }
    ]
  });
});

app.get("/admin-test-coins", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.type("html").send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Huka Test Coins</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#160d24;color:#fff;font:16px Arial}
main{width:min(90%,420px);padding:24px;border-radius:18px;background:#211333;box-sizing:border-box}
h2{color:#ff62bd}input,button{box-sizing:border-box;width:100%;padding:14px;margin:10px 0;border-radius:10px;border:0;font-size:16px}
button{background:#d946a6;color:#fff;font-weight:bold}small{color:#d8c8e6}#result{white-space:pre-wrap}
</style></head><body><main><h2>Huka — Test Coin Grant</h2>
<p>One-time test grant: <b>300,000,000 coins</b> to profile ID <b>100001</b> only.</p>
<p><small>Enter the private key you set in Render. Do not share it. This action cannot be repeated.</small></p>
<form id="grantForm"><input id="secret" type="password" autocomplete="off" placeholder="Private admin key" required>
<button type="submit">Grant test coins</button></form><p id="result" role="status"></p>
<script>
document.getElementById("grantForm").addEventListener("submit", async function(e){
 e.preventDefault();
 if(!confirm("Grant 300,000,000 test coins to profile 100002 once?")) return;
 const key=document.getElementById("secret").value;
 const out=document.getElementById("result");
 out.textContent="Processing...";
 try{
  const r=await fetch("/api/admin/grant-test-coins",{method:"POST",headers:{"x-huka-admin-key":key}});
  const data=await r.json();
  out.textContent=data.ok
   ? "Success! Profile ID: "+data.profileId+"\\nCoins granted: "+Number(data.granted).toLocaleString("en-IN")+"\\nTotal coins: "+Number(data.coins).toLocaleString("en-IN")
   : "Not completed: "+(data.message||"Request failed");
  if(data.ok){document.getElementById("secret").value="";document.querySelector("button").disabled=true;}
 }catch(err){out.textContent="Network error. Please check the site and try again.";}
});
</script></main></body></html>`);
});

/* TEMPORARY ONE-TIME TEST COIN GRANT
   Fixed target: profile 100003 only.
   Remove this route and HUKA_ADMIN_COIN_KEY after use. */
app.post("/api/admin/grant-test-coins", (req, res) => {
  const configuredKey = process.env.HUKA_ADMIN_COIN_KEY || "";
  const suppliedKey = req.get("x-huka-admin-key") || "";

  if (!configuredKey || !suppliedKey) {
    return res.status(401).json({ ok: false, message: "Unauthorized" });
  }

  const expected = Buffer.from(configuredKey);
  const supplied = Buffer.from(suppliedKey);

  if (
    expected.length !== supplied.length ||
    !crypto.timingSafeEqual(expected, supplied)
  ) {
    return res.status(401).json({ ok: false, message: "Unauthorized" });
  }

  const grantId = "test-gift-svip-100001-300000000";
  db.adminCoinGrants ||= {};

  if (db.adminCoinGrants[grantId]) {
    return res.status(409).json({
      ok: false,
      message: "This one-time test grant has already been used"
    });
  }

  const profile = db.profiles["100003"];

  if (!profile || String(profile.id) !== "100003") {
    return res.status(404).json({
      ok: false,
      message: "Profile 100001 was not found; no coins were changed"
    });
  }

  const amount = 300000000;
  profile.coins = (Number(profile.coins) || 0) + amount;
  profile.walletHistory ||= [];
  profile.walletHistory.unshift({
    type: "admin_test_grant",
    amount,
    description: "One-time gift and SVIP testing coins",
    date: Date.now()
  });
  profile.walletHistory = profile.walletHistory.slice(0, 100);

  db.adminCoinGrants[grantId] = {
    profileId: "100003",
    amount,
    grantedAt: Date.now()
  };

  saveDB();

  for (const [socketId, user] of online.entries()) {
    if (String(user.id) === "100003") {
      user.coins = profile.coins;
      io.to(socketId).emit("profile-update", {
        id: "100003",
        coins: profile.coins
      });
    }
  }

  return res.json({
    ok: true,
    profileId: "100003",
    granted: amount,
    coins: profile.coins
  });
});

const ALLOWED_SEATS = [9, 11, 15, 20];

/* =========================================
   HUKA VOICE CHAT
   500 GIFTS + 5 CATEGORIES
========================================= */
/* =========================================
   HUKA VOICE CHAT
   103 UNIQUE USER-SELECTED GIFTS
========================================= */

const GIFT_CATEGORIES = [
  "💗 Love & Friendship",
  "🎉 Party & Fun",
  "👑 Royal & Luxury",
  "🚗 Vehicles & Travel",
  "✨ Special & Celebration"
];

const GIFTS = [
  {
    "id": "huka_gift_001",
    "name": "Lucky Coins",
    "icon": "🪙",
    "category": "👑 Royal & Luxury",
    "price": 500,
    "image": "",
    "animation": "money"
  },
  {
    "id": "huka_gift_002",
    "name": "Teddy Love",
    "icon": "🧸",
    "category": "💗 Love & Friendship",
    "price": 300000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_003",
    "name": "Heart",
    "icon": "💖",
    "category": "💗 Love & Friendship",
    "price": 500000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_004",
    "name": "Royal Throne",
    "icon": "👑",
    "category": "👑 Royal & Luxury",
    "price": 300000,
    "image": "",
    "animation": "royal"
  },
  {
    "id": "huka_gift_005",
    "name": "Golden Romance",
    "icon": "💛",
    "category": "✨ Special & Celebration",
    "price": 600000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_006",
    "name": "Supreme King",
    "icon": "🤴",
    "category": "👑 Royal & Luxury",
    "price": 750000,
    "image": "",
    "animation": "royal"
  },
  {
    "id": "huka_gift_007",
    "name": "Bestie Moment",
    "icon": "👯",
    "category": "💗 Love & Friendship",
    "price": 60000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_008",
    "name": "Friend Glory",
    "icon": "🏆",
    "category": "💗 Love & Friendship",
    "price": 150000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_009",
    "name": "Money Magic",
    "icon": "💸",
    "category": "👑 Royal & Luxury",
    "price": 50000,
    "image": "",
    "animation": "money"
  },
  {
    "id": "huka_gift_010",
    "name": "Romantic Night",
    "icon": "🌙",
    "category": "💗 Love & Friendship",
    "price": 500000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_011",
    "name": "India Love",
    "icon": "🇮🇳",
    "category": "👑 Royal & Luxury",
    "price": 900000,
    "image": "",
    "animation": "india"
  },
  {
    "id": "huka_gift_012",
    "name": "Party Drum",
    "icon": "🥁",
    "category": "🎉 Party & Fun",
    "price": 3000,
    "image": "",
    "animation": "party"
  },
  {
    "id": "huka_gift_013",
    "name": "Party Guitar",
    "icon": "🎸",
    "category": "🎉 Party & Fun",
    "price": 7000,
    "image": "",
    "animation": "party"
  },
  {
    "id": "huka_gift_014",
    "name": "Party Guitarist",
    "icon": "🎤",
    "category": "🎉 Party & Fun",
    "price": 150000,
    "image": "",
    "animation": "party"
  },
  {
    "id": "huka_gift_015",
    "name": "Party Band",
    "icon": "🎺",
    "category": "🎉 Party & Fun",
    "price": 350000,
    "image": "",
    "animation": "party"
  },
  {
    "id": "huka_gift_016",
    "name": "Cologne",
    "icon": "🧴",
    "category": "✨ Special & Celebration",
    "price": 20000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_017",
    "name": "Piano Prince",
    "icon": "🎹",
    "category": "👑 Royal & Luxury",
    "price": 200000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_018",
    "name": "Masked Ball",
    "icon": "🎭",
    "category": "🎉 Party & Fun",
    "price": 300000,
    "image": "",
    "animation": "party"
  },
  {
    "id": "huka_gift_019",
    "name": "Rolls-Royce",
    "icon": "🚘",
    "category": "🚗 Vehicles & Travel",
    "price": 600000,
    "image": "",
    "animation": "car"
  },
  {
    "id": "huka_gift_020",
    "name": "Helicopter",
    "icon": "🚁",
    "category": "🚗 Vehicles & Travel",
    "price": 800000,
    "image": "",
    "animation": "air"
  },
  {
    "id": "huka_gift_021",
    "name": "Money Rose",
    "icon": "🌹",
    "category": "👑 Royal & Luxury",
    "price": 120000,
    "image": "",
    "animation": "money"
  },
  {
    "id": "huka_gift_022",
    "name": "Heart of the Ocean",
    "icon": "🌊",
    "category": "💗 Love & Friendship",
    "price": 300000,
    "image": "",
    "animation": "fantasy"
  },
  {
    "id": "huka_gift_023",
    "name": "Undersea Dragon",
    "icon": "🐉",
    "category": "✨ Special & Celebration",
    "price": 1200000,
    "image": "",
    "animation": "fantasy"
  },
  {
    "id": "huka_gift_024",
    "name": "Lipstick",
    "icon": "💄",
    "category": "✨ Special & Celebration",
    "price": 30000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_025",
    "name": "Rose Chocolate",
    "icon": "🌹🍫",
    "category": "💗 Love & Friendship",
    "price": 60000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_026",
    "name": "Love Spaceship",
    "icon": "🚀",
    "category": "🚗 Vehicles & Travel",
    "price": 120000,
    "image": "",
    "animation": "air"
  },
  {
    "id": "huka_gift_027",
    "name": "Ferris Wheel",
    "icon": "🎡",
    "category": "🚗 Vehicles & Travel",
    "price": 120000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_028",
    "name": "Love Bear",
    "icon": "🧸",
    "category": "💗 Love & Friendship",
    "price": 180000,
    "image": "",
    "animation": "fantasy"
  },
  {
    "id": "huka_gift_029",
    "name": "Confession",
    "icon": "💌",
    "category": "💗 Love & Friendship",
    "price": 580000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_030",
    "name": "Golden Boat",
    "icon": "🛥️",
    "category": "🚗 Vehicles & Travel",
    "price": 300000,
    "image": "",
    "animation": "fantasy"
  },
  {
    "id": "huka_gift_031",
    "name": "Money Printer",
    "icon": "🖨️",
    "category": "👑 Royal & Luxury",
    "price": 600000,
    "image": "",
    "animation": "money"
  },
  {
    "id": "huka_gift_032",
    "name": "Rose Crown",
    "icon": "🌹👑",
    "category": "👑 Royal & Luxury",
    "price": 120000,
    "image": "",
    "animation": "royal"
  },
  {
    "id": "huka_gift_033",
    "name": "Loon's Treasure",
    "icon": "💰",
    "category": "👑 Royal & Luxury",
    "price": 800000,
    "image": "",
    "animation": "money"
  },
  {
    "id": "huka_gift_034",
    "name": "Tycoon's Arrival",
    "icon": "💼",
    "category": "👑 Royal & Luxury",
    "price": 1300000,
    "image": "",
    "animation": "money"
  },
  {
    "id": "huka_gift_035",
    "name": "Blossom Voyage",
    "icon": "🌸",
    "category": "🚗 Vehicles & Travel",
    "price": 1500000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_036",
    "name": "My Only Love",
    "icon": "💞",
    "category": "💗 Love & Friendship",
    "price": 20000000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_037",
    "name": "Golden Love",
    "icon": "💛",
    "category": "💗 Love & Friendship",
    "price": 13000000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_038",
    "name": "Palki",
    "icon": "🛕",
    "category": "👑 Royal & Luxury",
    "price": 300000,
    "image": "",
    "animation": "india"
  },
  {
    "id": "huka_gift_039",
    "name": "Lungi",
    "icon": "🩳",
    "category": "💗 Love & Friendship",
    "price": 300000,
    "image": "",
    "animation": "india"
  },
  {
    "id": "huka_gift_040",
    "name": "Sari",
    "icon": "🥻",
    "category": "💗 Love & Friendship",
    "price": 300000,
    "image": "",
    "animation": "india"
  },
  {
    "id": "huka_gift_041",
    "name": "Makeup Box",
    "icon": "💄",
    "category": "💗 Love & Friendship",
    "price": 350000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_042",
    "name": "Tomato",
    "icon": "🍅",
    "category": "🎉 Party & Fun",
    "price": 30000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_043",
    "name": "Slippers",
    "icon": "🩴",
    "category": "🎉 Party & Fun",
    "price": 30000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_044",
    "name": "Throwing Eggs",
    "icon": "🥚",
    "category": "🎉 Party & Fun",
    "price": 30000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_045",
    "name": "Iced Lemon Drink",
    "icon": "🍋",
    "category": "🎉 Party & Fun",
    "price": 50000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_046",
    "name": "Couple Rings",
    "icon": "💍",
    "category": "💗 Love & Friendship",
    "price": 300000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_047",
    "name": "Wedding Dress",
    "icon": "👰",
    "category": "💗 Love & Friendship",
    "price": 600000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_048",
    "name": "Huka Love",
    "icon": "💜",
    "category": "💗 Love & Friendship",
    "price": 900000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_049",
    "name": "Swan Lake",
    "icon": "🦢",
    "category": "💗 Love & Friendship",
    "price": 140000,
    "image": "",
    "animation": "fantasy"
  },
  {
    "id": "huka_gift_050",
    "name": "Golden Flower",
    "icon": "🌻",
    "category": "✨ Special & Celebration",
    "price": 240000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_051",
    "name": "Golden Cruise",
    "icon": "🚢",
    "category": "🚗 Vehicles & Travel",
    "price": 300000,
    "image": "",
    "animation": "fantasy"
  },
  {
    "id": "huka_gift_052",
    "name": "Crystal Shoe",
    "icon": "👠",
    "category": "👑 Royal & Luxury",
    "price": 150000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_053",
    "name": "Rose Girl",
    "icon": "🌹",
    "category": "💗 Love & Friendship",
    "price": 90000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_054",
    "name": "Angel",
    "icon": "👼",
    "category": "👑 Royal & Luxury",
    "price": 120000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_055",
    "name": "Birthday Gift",
    "icon": "🎁",
    "category": "🎉 Party & Fun",
    "price": 300000,
    "image": "",
    "animation": "birthday"
  },
  {
    "id": "huka_gift_056",
    "name": "Birthday Cake",
    "icon": "🎂",
    "category": "🎉 Party & Fun",
    "price": 300000,
    "image": "",
    "animation": "birthday"
  },
  {
    "id": "huka_gift_057",
    "name": "Happy Birthday",
    "icon": "🎉",
    "category": "🎉 Party & Fun",
    "price": 600000,
    "image": "",
    "animation": "birthday"
  },
  {
    "id": "huka_gift_058",
    "name": "Rose",
    "icon": "🌹",
    "category": "💗 Love & Friendship",
    "price": 5000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_059",
    "name": "Finger Heart",
    "icon": "🫰",
    "category": "💗 Love & Friendship",
    "price": 7500,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_060",
    "name": "Glow Stick",
    "icon": "🪄",
    "category": "🎉 Party & Fun",
    "price": 8000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_061",
    "name": "Kiss",
    "icon": "💋",
    "category": "💗 Love & Friendship",
    "price": 12000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_062",
    "name": "Coffee",
    "icon": "☕",
    "category": "🎉 Party & Fun",
    "price": 15000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_063",
    "name": "Love Heart",
    "icon": "❤️",
    "category": "💗 Love & Friendship",
    "price": 60000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_064",
    "name": "Love",
    "icon": "💕",
    "category": "💗 Love & Friendship",
    "price": 150000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_065",
    "name": "Love Balloon",
    "icon": "🎈",
    "category": "💗 Love & Friendship",
    "price": 240000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_066",
    "name": "Chocolate",
    "icon": "🍫",
    "category": "💗 Love & Friendship",
    "price": 150000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_067",
    "name": "Ring",
    "icon": "💍",
    "category": "💗 Love & Friendship",
    "price": 240000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_068",
    "name": "Coke Cheers",
    "icon": "🥤",
    "category": "🎉 Party & Fun",
    "price": 120000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_069",
    "name": "Forever Friends",
    "icon": "🤝",
    "category": "💗 Love & Friendship",
    "price": 600000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_070",
    "name": "Friends Party",
    "icon": "🥳",
    "category": "🎉 Party & Fun",
    "price": 300000,
    "image": "",
    "animation": "party"
  },
  {
    "id": "huka_gift_071",
    "name": "Friends Car Team",
    "icon": "🚗",
    "category": "🚗 Vehicles & Travel",
    "price": 900000,
    "image": "",
    "animation": "car"
  },
  {
    "id": "huka_gift_072",
    "name": "Coins Brother",
    "icon": "🪙",
    "category": "👑 Royal & Luxury",
    "price": 1200000,
    "image": "",
    "animation": "money"
  },
  {
    "id": "huka_gift_073",
    "name": "Moon Bear",
    "icon": "🐻",
    "category": "💗 Love & Friendship",
    "price": 900000,
    "image": "",
    "animation": "fantasy"
  },
  {
    "id": "huka_gift_074",
    "name": "Love Guardian",
    "icon": "🛡️",
    "category": "💗 Love & Friendship",
    "price": 130000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_075",
    "name": "Moon Couple",
    "icon": "🌙",
    "category": "💗 Love & Friendship",
    "price": 900000,
    "image": "",
    "animation": "fantasy"
  },
  {
    "id": "huka_gift_076",
    "name": "Desert Couple",
    "icon": "🏜️",
    "category": "💗 Love & Friendship",
    "price": 1200000,
    "image": "",
    "animation": "fantasy"
  },
  {
    "id": "huka_gift_077",
    "name": "Light Of Love",
    "icon": "✨",
    "category": "💗 Love & Friendship",
    "price": 1500000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_078",
    "name": "New Moon",
    "icon": "🌑",
    "category": "💗 Love & Friendship",
    "price": 25000,
    "image": "",
    "animation": "fantasy"
  },
  {
    "id": "huka_gift_079",
    "name": "Rolex",
    "icon": "⌚",
    "category": "👑 Royal & Luxury",
    "price": 240000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_080",
    "name": "Jewel",
    "icon": "💎",
    "category": "👑 Royal & Luxury",
    "price": 150000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_081",
    "name": "Palace Of Love",
    "icon": "🏰",
    "category": "👑 Royal & Luxury",
    "price": 750000,
    "image": "",
    "animation": "royal"
  },
  {
    "id": "huka_gift_082",
    "name": "Money Gun",
    "icon": "💵",
    "category": "👑 Royal & Luxury",
    "price": 150000,
    "image": "",
    "animation": "money"
  },
  {
    "id": "huka_gift_083",
    "name": "Royal Rolls-Royce",
    "icon": "🚘👑",
    "category": "🚗 Vehicles & Travel",
    "price": 1500000,
    "image": "",
    "animation": "car"
  },
  {
    "id": "huka_gift_084",
    "name": "Cricket",
    "icon": "🏏",
    "category": "✨ Special & Celebration",
    "price": 600000,
    "image": "",
    "animation": "cricket"
  },
  {
    "id": "huka_gift_085",
    "name": "Golden Lion",
    "icon": "🦁",
    "category": "👑 Royal & Luxury",
    "price": 800000,
    "image": "",
    "animation": "royal"
  },
  {
    "id": "huka_gift_086",
    "name": "Love Cake",
    "icon": "🍰",
    "category": "💗 Love & Friendship",
    "price": 900000,
    "image": "",
    "animation": "birthday"
  },
  {
    "id": "huka_gift_087",
    "name": "Love Dance",
    "icon": "💃",
    "category": "💗 Love & Friendship",
    "price": 1200000,
    "image": "",
    "animation": "party"
  },
  {
    "id": "huka_gift_088",
    "name": "Love Plane",
    "icon": "✈️",
    "category": "🚗 Vehicles & Travel",
    "price": 1500000,
    "image": "",
    "animation": "air"
  },
  {
    "id": "huka_gift_089",
    "name": "Great India",
    "icon": "🇮🇳",
    "category": "👑 Royal & Luxury",
    "price": 600000,
    "image": "",
    "animation": "india"
  },
  {
    "id": "huka_gift_090",
    "name": "Love India",
    "icon": "❤️🇮🇳",
    "category": "👑 Royal & Luxury",
    "price": 900000,
    "image": "",
    "animation": "india"
  },
  {
    "id": "huka_gift_091",
    "name": "Indian Fighter",
    "icon": "🛩️",
    "category": "👑 Royal & Luxury",
    "price": 700000,
    "image": "",
    "animation": "india"
  },
  {
    "id": "huka_gift_092",
    "name": "Golden Palace",
    "icon": "🏯",
    "category": "👑 Royal & Luxury",
    "price": 1200000,
    "image": "",
    "animation": "royal"
  },
  {
    "id": "huka_gift_093",
    "name": "Lion Throne",
    "icon": "🦁👑",
    "category": "👑 Royal & Luxury",
    "price": 1600000,
    "image": "",
    "animation": "royal"
  },
  {
    "id": "huka_gift_094",
    "name": "Golden Boss",
    "icon": "👑",
    "category": "👑 Royal & Luxury",
    "price": 1300000,
    "image": "",
    "animation": "royal"
  },
  {
    "id": "huka_gift_095",
    "name": "Paris Night",
    "icon": "🗼",
    "category": "✨ Special & Celebration",
    "price": 1200000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_096",
    "name": "Star Couple",
    "icon": "🌟",
    "category": "💗 Love & Friendship",
    "price": 1000000,
    "image": "",
    "animation": "love"
  },
  {
    "id": "huka_gift_097",
    "name": "Luxury Entrance",
    "icon": "🚪",
    "category": "👑 Royal & Luxury",
    "price": 1500000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_098",
    "name": "Rolex Watch",
    "icon": "⌚💎",
    "category": "👑 Royal & Luxury",
    "price": 750000,
    "image": "",
    "animation": "sparkle"
  },
  {
    "id": "huka_gift_099",
    "name": "Luxury Garage",
    "icon": "🏎️",
    "category": "🚗 Vehicles & Travel",
    "price": 1700000,
    "image": "",
    "animation": "car"
  },
  {
    "id": "huka_gift_100",
    "name": "Luxury Plane",
    "icon": "🛫",
    "category": "🚗 Vehicles & Travel",
    "price": 1900000,
    "image": "",
    "animation": "air"
  },
  {
    "id": "huka_gift_101",
    "name": "Plane Confession",
    "icon": "💌✈️",
    "category": "🚗 Vehicles & Travel",
    "price": 2500000,
    "image": "",
    "animation": "air"
  },
  {
    "id": "huka_gift_102",
    "name": "Diamond Luxury Car",
    "icon": "💎🚘",
    "category": "🚗 Vehicles & Travel",
    "price": 2700000,
    "image": "",
    "animation": "car"
  },
  {
    "id": "huka_gift_103",
    "name": "Mighty Lion",
    "icon": "🦁",
    "category": "👑 Royal & Luxury",
    "price": 1700000,
    "image": "",
    "animation": "royal"
  }
];

/* ---------- VERIFY GIFTS ---------- */

if (GIFTS.length !== 103) {
  throw new Error(`Gift count must be exactly 103. Found: ${GIFTS.length}`);
}

if (new Set(GIFTS.map(gift => gift.id)).size !== 103) {
  throw new Error("Gift IDs must be unique");
}

if (new Set(GIFTS.map(gift => gift.name.toLowerCase())).size !== 103) {
  throw new Error("Gift names must be unique");
}

for (const gift of GIFTS) {
  if (!GIFT_CATEGORIES.includes(gift.category) || !gift.animation) {
    throw new Error(`Invalid gift configuration: ${gift.name}`);
  }
}



/* ---------- EMOJIS ---------- */

const ALLOWED_EMOJIS = [
  "😀", "😂", "🥰", "😍", "😘", "👍",
  "👎", "😎", "🤩", "😭", "😡", "🤔",
  "💋", "😁", "🤣", "🥹", "😊", "😜",
  "🤗", "🥳", "😇", "🙈", "🫶", "✨"
];

/* =========================================
   FRAMES - 50 DESIGNS
========================================= */

const BASIC_FRAMES = [
  {
    id: "frame_free",
    name: "Basic Frame",
    price: 0,
    free: true,
    icon: "🖼️",
    gradient: "linear-gradient(135deg,#d1d5db,#6b7280)"
  },
  {
    id: "frame_pink",
    name: "Pink Love",
    price: 500,
    free: false,
    icon: "💗",
    gradient: "linear-gradient(135deg,#ff4fa3,#ffb6d9)"
  },
  {
    id: "frame_blue",
    name: "Blue Galaxy",
    price: 1000,
    free: false,
    icon: "🌌",
    gradient: "linear-gradient(135deg,#2563eb,#a855f7)"
  },
  {
    id: "frame_gold",
    name: "Golden Royal",
    price: 2500,
    free: false,
    icon: "👑",
    gradient: "linear-gradient(135deg,#facc15,#b45309)"
  },
  {
    id: "frame_diamond",
    name: "Diamond Frame",
    price: 5000,
    free: false,
    icon: "💎",
    gradient: "linear-gradient(135deg,#67e8f9,#2563eb)"
  },
  {
    id: "frame_rainbow",
    name: "Rainbow Frame",
    price: 7500,
    free: false,
    icon: "🌈",
    gradient: "linear-gradient(135deg,#ff0000,#ff9900,#ffff00,#00cc66,#3399ff,#9933ff)"
  },
  {
    id: "frame_vip",
    name: "VIP Frame",
    price: 10000,
    free: false,
    icon: "⭐",
    gradient: "linear-gradient(135deg,#9333ea,#facc15,#ec4899)"
  },
  {
    id: "frame_svip",
    name: "SVIP Diamond Frame",
    price: 50000,
    free: false,
    tier: "SVIP",
    icon: "💎",
    gradient: "linear-gradient(135deg,#00e5ff,#a855f7,#ff4fd8,#fff1a8)"
  }
];

const EXTRA_FRAME_NAMES = [
  "Royal Purple", "Ocean Wave", "Red Fire", "Emerald Green",
  "Silver Shine", "Sunset Glow", "Moon Light", "Crystal Blue",
  "Rose Gold", "Dark Galaxy", "Neon Pink", "Neon Green",
  "Ice Queen", "Golden Star", "Magic Purple", "Aqua Dream",
  "Ruby Red", "Sapphire", "Jade Royal", "Lavender Love",
  "Electric Blue", "Orange Flame", "Mystic Night", "Pearl White",
  "Cyber Neon", "Butterfly", "Flower Garden", "Aurora",
  "Diamond Rose", "Royal Crown", "Star Light", "Galaxy Ring",
  "Rainbow Pearl", "Pink Princess", "Blue Angel", "Golden Dragon",
  "Cosmic Heart", "Emerald Crown", "Luxury Shine", "Magic Rainbow",
  "Huka Special", "Huka Legend", "Huka Premium"
];

const FRAME_ICONS = [
  "💜", "🌊", "🔥", "💚", "🥈",
  "🌅", "🌙", "🧊", "🌹", "🌌",
  "💖", "🍀", "❄️", "⭐", "🔮",
  "🩵", "♦️", "💠", "🍃", "💐",
  "⚡", "🧡", "🌃", "🤍", "💫",
  "🦋", "🌸", "🌈", "💎", "👑",
  "✨", "🌠", "🦄", "👸", "👼",
  "🐉", "💗", "💚", "💰", "🌈",
  "❤️", "🏆", "💎"
];

const EXTRA_FRAMES = EXTRA_FRAME_NAMES.map((name, index) => {
  const hue = (index * 29 + 15) % 360;
  const hue2 = (hue + 75) % 360;
  const hue3 = (hue + 155) % 360;

  return {
    id: `frame_${String(index + 8).padStart(2, "0")}`,
    name,
    price: (index + 1) * 500 + 500,
    free: false,
    icon: FRAME_ICONS[index],
    gradient: `linear-gradient(135deg,hsl(${hue},90%,60%),hsl(${hue2},90%,55%),hsl(${hue3},85%,60%))`
  };
});

const FRAMES = [...BASIC_FRAMES, ...EXTRA_FRAMES];

function getFrameDesign(frameId) {
  return FRAMES.find(frame => frame.id === frameId) || FRAMES[0];
     }

/* =========================================
   HUKA COMPLETE BAG ITEM STORE
========================================= */

const VEHICLE_LIST = [
  ["Royal Car", "🚗"],
  ["Sports Car", "🏎️"],
  ["Luxury Car", "🚘"],
  ["Super Car", "🏎️"],
  ["Golden Car", "🚕"],
  ["Pink Car", "🚗"],
  ["Blue Racing Car", "🏎️"],
  ["Neon Car", "🚙"],
  ["Royal Jeep", "🚙"],
  ["Monster Truck", "🛻"],
  ["Royal Bike", "🏍️"],
  ["Sports Bike", "🏍️"],
  ["Golden Bike", "🏍️"],
  ["Red Bike", "🏍️"],
  ["Blue Bike", "🏍️"],
  ["Super Bike", "🏍️"],
  ["Royal Scooter", "🛵"],
  ["Luxury Scooter", "🛵"],
  ["Golden Horse", "🐎"],
  ["White Horse", "🐎"],
  ["Black Horse", "🐎"],
  ["Royal Horse", "🐎"],
  ["Pegasus", "🪽"],
  ["Unicorn Ride", "🦄"],
  ["Royal Bicycle", "🚲"],
  ["Mountain Bike", "🚵"],
  ["Golden Yacht", "🛥️"],
  ["Luxury Yacht", "🛥️"],
  ["Royal Ship", "🚢"],
  ["Speed Boat", "🚤"],
  ["Private Jet", "🛩️"],
  ["Royal Airplane", "✈️"],
  ["Golden Plane", "✈️"],
  ["Helicopter", "🚁"],
  ["Royal Helicopter", "🚁"],
  ["Space Rocket", "🚀"],
  ["Galaxy Rocket", "🚀"],
  ["Royal Train", "🚆"],
  ["Bullet Train", "🚄"],
  ["Luxury Bus", "🚌"],
  ["Royal Bus", "🚌"],
  ["Golden Truck", "🚚"],
  ["Luxury Van", "🚐"],
  ["Royal Carriage", "🐴"],
  ["Magic Carpet", "🪄"],
  ["Dragon Ride", "🐉"],
  ["Golden Phoenix 🔥", "🔥"],
  ["Galaxy Vehicle", "🌌"],
  ["Diamond Vehicle", "💎"],
  ["Huka Royal Vehicle", "👑"],
  ["Royal Wolf 🐺", "🐺"],
  ["Thunder Dragon 🐉⚡", "🐉"],
  ["Celestial Pegasus 🪽🐎", "🪽"],
  ["Imperial Golden Elephant 🐘👑", "🐘"],
  ["The Golden Emperor Lion 🦁👑", "🦁"],
  ["Golden Royal Tiger 🐅👑", "🐅"],
  ["Diamond Ice Panther 🐆💎❄️", "🐆"],
  ["Royal Thunder Griffin 🦅⚡👑", "🦅"],
  ["Celestial Crystal Dragon 🐲💎🌈", "🐲"],
  ["Royal Celestial Serpent 🐍🌌👑", "🐍"],
  ["Crystal Stag 🦌", "🦌"],
  ["Royal Shadow Panther 🐆🌑", "🐆"],
  ["Royal Chhota Bheem 👑🧡", "🧡"],
  ["Royal Monkey King 🐵👑", "🐵"],
  ["Royal Hanuman Ji 🚩👑", "🙏"],
  ["Royal Makara King 🐉🌊👑", "🐉"],
  ["Royal Garuda King 🦅👑", "🦅"],
  ["Royal Galaxy Waterfall 🌌💦👑", "🌌"],
  ["Royal Thunder Samurai ⚔️🌩️👑", "⚔️"]
];

const BAG_DESIGNS = {
  chatBubble: [
    ["Pink Love Bubble", "💗"],
    ["Blue Galaxy Bubble", "🌌"],
    ["Golden Royal Bubble", "👑"],
    ["Diamond Bubble", "💎"],
    ["Rainbow Bubble", "🌈"],
    ["Neon Bubble", "💫"],
    ["Heart Bubble", "❤️"],
    ["Fire Bubble", "🔥"],
    ["Star Bubble", "⭐"],
    ["Royal Purple Bubble", "💜"],
    ["Ocean Bubble", "🌊"],
    ["Crystal Bubble", "🧊"]
  ],

  profileCard: [
    ["Pink Princess Card", "👸"],
    ["Royal King Card", "🤴"],
    ["Golden VIP Card", "👑"],
    ["Diamond Card", "💎"],
    ["Galaxy Card", "🌌"],
    ["Love Card", "💗"],
    ["Rainbow Card", "🌈"],
    ["Neon Card", "✨"],
    ["Butterfly Card", "🦋"],
    ["Royal Empire Card", "🏰"]
  ],

  rgbName: [
    ["Rainbow RGB", "🌈"],
    ["Neon Pink", "💗"],
    ["Neon Blue", "💙"],
    ["Neon Purple", "💜"],
    ["Golden Glow", "✨"],
    ["Fire RGB", "🔥"],
    ["Diamond RGB", "💎"],
    ["Galaxy RGB", "🌌"]
  ],

  entryEffect: [
    ["Rose Entry", "🌹"],
    ["Heart Entry", "💗"],
    ["Golden Entry", "👑"],
    ["Diamond Entry", "💎"],
    ["Fire Entry", "🔥"],
    ["Rainbow Entry", "🌈"],
    ["Butterfly Entry", "🦋"],
    ["Star Entry", "⭐"],
    ["Galaxy Entry", "🌌"],
    ["Royal Entry", "🏰"]
  ],

  micEffect: [
    ["Pink Mic", "🎤"],
    ["Golden Mic", "🎙️"],
    ["Diamond Mic", "💎"],
    ["Rainbow Mic", "🌈"],
    ["Fire Mic", "🔥"],
    ["Galaxy Mic", "🌌"],
    ["Neon Mic", "✨"],
    ["Royal Mic", "👑"]
  ],

  nameDecoration: [
    ["Royal Crown", "👑"],
    ["Golden Star", "⭐"],
    ["Pink Heart", "💗"],
    ["Diamond Decoration", "💎"],
    ["Butterfly Decoration", "🦋"],
    ["Angel Wings", "🪽"],
    ["Fire Decoration", "🔥"],
    ["Rainbow Decoration", "🌈"],
    ["Royal Rose", "🌹"],
    ["Galaxy Decoration", "🌌"]
  ],

  specialEffect: [
    ["Royal Aura", "👑"],
    ["Diamond Aura", "💎"],
    ["Rainbow Aura", "🌈"],
    ["Galaxy Aura", "🌌"],
    ["Fire Aura", "🔥"],
    ["Angel Aura", "😇"],
    ["Butterfly Aura", "🦋"],
    ["Legendary Aura", "✨"]
  ]
};

const BAG_ITEMS = [];

// Existing frames also appear in Bag.
for (const frame of FRAMES) {
  BAG_ITEMS.push({
    id: frame.id,
    name: frame.name,
    category: "frame",
    icon: frame.icon,
    price: frame.price,
    free: Boolean(frame.free),
    design: frame.gradient
  });
}

// Purple Royal Crown Frame — regular Dress & Bag Store listing.
BAG_ITEMS.push({
  id: "frame_purple_royal_crown",
  name: "Purple Royal Crown Frame",
  category: "frame",
  icon: "👑",
  assetUrl: "/assets/purple-royal-crown-frame.webp",
  assetFormat: "webp",
  price: 100999,
  free: false
});

// Generate exactly 50 vehicles.
VEHICLE_LIST.forEach((vehicle, index) => {
  BAG_ITEMS.push({
    id: `vehicle_${index + 1}`,
    name: vehicle[0],
    category: "vehicle",
    icon: vehicle[1],
    assetUrl: vehicle[0] === "Royal Wolf 🐺" ? "/assets/TA-2026-12-22-14-19-28-__Name___R.mp4" : vehicle[0] === "Golden Phoenix 🔥" ? "/assets/TA-2026-12-22-14-49-08-Createastu.mp4" : vehicle[0] === "Thunder Dragon 🐉⚡" ? "/assets/TA-2026-12-22-15-08-09-Createa10-.mp4" : vehicle[0] === "Celestial Pegasus 🪽🐎" ? "/assets/taaft-video-c6516a16-f5d7-47cf-8653-f53b19e91a9c.mp4" : vehicle[0] === "Imperial Golden Elephant 🐘👑" ? "/assets/taaft-video-154208a1-2a3c-4471-93a2-c2de73d01289.mp4" : vehicle[0] === "The Golden Emperor Lion 🦁👑" ? "/assets/taaft-video-edb9b59c-97ca-41d4-a280-31b5ce404fc2.mp4" : vehicle[0] === "Golden Royal Tiger 🐅👑" ? "/assets/taaft-video-64740a2c-f2b0-4e13-93f7-d502c6dc7fde.mp4" : vehicle[0] === "Diamond Ice Panther 🐆💎❄️" ? "/assets/taaft-video-b93b189a-f36f-4e16-b94a-63db7fbdd027.mp4" : vehicle[0] === "Royal Thunder Griffin 🦅⚡👑" ? "/assets/taaft-video-ffe50e40-ff6f-421f-b41e-069aa2e2121a.mp4" : vehicle[0] === "Celestial Crystal Dragon 🐲💎🌈" ? "/assets/taaft-video-25c5bdb8-7ff6-4d4b-8522-abc35c7a718d.mp4" : vehicle[0] === "Royal Celestial Serpent 🐍🌌👑" ? "/assets/Serpent_emerging_from_cosmic_portal_f7a21bd5.mp4" : vehicle[0] === "Crystal Stag 🦌" ? "/assets/Crystal_stag_animation_f34e9243.mp4" : vehicle[0] === "Royal Shadow Panther 🐆🌑" ? "/assets/Panther_emerges_and_roars_d34724bb.mp4" : vehicle[0] === "Royal Chhota Bheem 👑🧡" ? "/assets/Character_making_royal_entrance_846c2ea4.mp4" : vehicle[0] === "Royal Monkey King 🐵👑" ? "/assets/TA-2026-12-23-06-11-57-Createapre.mp4" : vehicle[0] === "Royal Hanuman Ji 🚩👑" ? "/assets/TA-2026-12-23-06-20-15-Createares.mp4" : vehicle[0] === "Royal Makara King 🐉🌊👑" ? "/assets/taaft-video-d6cdf410-3584-4888-85d0-7f07c4aec41e.mp4" : vehicle[0] === "Royal Garuda King 🦅👑" ? "/assets/taaft-video-d87c068f-16ca-4fab-a1eb-dc7893408a3a.mp4" : vehicle[0] === "Royal Galaxy Waterfall 🌌💦👑" ? "/assets/TA-2026-12-23-07-02-59-__RoyalGal.mp4" : vehicle[0] === "Royal Thunder Samurai ⚔️🌩️👑" ? "/assets/TA-2026-12-23-14-15-01-__RoyalThu.mp4" : "",
    price: vehicle[0] === "Royal Wolf 🐺" ? 170000 : vehicle[0] === "Golden Phoenix 🔥" ? 1500000 : vehicle[0] === "Thunder Dragon 🐉⚡" ? 2000000 : vehicle[0] === "Celestial Pegasus 🪽🐎" ? 2200000 : vehicle[0] === "Imperial Golden Elephant 🐘👑" ? 2800000 : vehicle[0] === "The Golden Emperor Lion 🦁👑" ? 3500000 : vehicle[0] === "Golden Royal Tiger 🐅👑" ? 3500000 : vehicle[0] === "Diamond Ice Panther 🐆💎❄️" ? 3800000 : vehicle[0] === "Royal Thunder Griffin 🦅⚡👑" ? 4500000 : vehicle[0] === "Celestial Crystal Dragon 🐲💎🌈" ? 5000000 : vehicle[0] === "Royal Celestial Serpent 🐍🌌👑" ? 5500000 : vehicle[0] === "Crystal Stag 🦌" ? 6300000 : vehicle[0] === "Royal Shadow Panther 🐆🌑" ? 7000000 : vehicle[0] === "Royal Chhota Bheem 👑🧡" ? 2100000 : vehicle[0] === "Royal Monkey King 🐵👑" ? 3500000 : vehicle[0] === "Royal Hanuman Ji 🚩👑" ? 4000000 : vehicle[0] === "Royal Makara King 🐉🌊👑" ? 2500000 : vehicle[0] === "Royal Garuda King 🦅👑" ? 3000000 : vehicle[0] === "Royal Galaxy Waterfall 🌌💦👑" ? 2399999 : vehicle[0] === "Royal Thunder Samurai ⚔️🌩️👑" ? 1500999 : (index + 1) * 1000,
    free: false
  });
});

// Generate all other Bag categories.
for (const [category, designs] of Object.entries(BAG_DESIGNS)) {
  designs.forEach((item, index) => {
    BAG_ITEMS.push({
      id: `${category}_${index + 1}`,
      name: item[0],
      category,
      icon: item[1],
      price: (index + 1) * 500,
      free: false
    });
  });
}

const BAG_CATEGORIES = [
  "all",
  "frame",
  "vehicle",
  "chatBubble",
  "profileCard",
  "rgbName",
  "entryEffect",
  "micEffect",
  "nameDecoration",
  "specialEffect"
];

// Temporary Rocket Event Bag ownership (24 hours).
function cleanExpiredRocketRewards(profile) {
  profile.temporaryRocketRewards ||= {};
  const now = Date.now();
  for (const [itemId, expiresAt] of Object.entries(profile.temporaryRocketRewards)) {
    if (Number(expiresAt) <= now) {
      delete profile.temporaryRocketRewards[itemId];
      if (profile.frame === itemId) profile.frame = "frame_free";
      if (profile.equippedCosmetics?.entryEffect === itemId) {
        profile.equippedCosmetics.entryEffect = "";
      }
    }
  }
}

function cleanExpiredVehicleItems(profile) {
  profile.temporaryVehicleItems ||= {};
  profile.bagItems ||= [];
  const now = Date.now();
  // Migrate previously owned vehicles to a fresh 72-hour trial window.
  for (const itemId of [...profile.bagItems]) {
    const item = BAG_ITEMS.find(entry => entry.id === itemId && entry.category === "vehicle");
    if (item) {
      profile.temporaryVehicleItems[itemId] ||= now + 72 * 60 * 60 * 1000;
      profile.bagItems = profile.bagItems.filter(id => id !== itemId);
    }
  }
  for (const [itemId, expiresAt] of Object.entries(profile.temporaryVehicleItems)) {
    if (Number(expiresAt) <= now) {
      delete profile.temporaryVehicleItems[itemId];
      if (profile.equippedCosmetics?.vehicle === itemId) profile.equippedCosmetics.vehicle = "";
    }
  }
}
function cleanExpiredFrameItems(profile) {
  profile.temporaryFrameItems ||= {};
  const now = Date.now();
  for (const [itemId, expiresAt] of Object.entries(profile.temporaryFrameItems)) {
    if (Number(expiresAt) <= now) {
      delete profile.temporaryFrameItems[itemId];
      if (profile.frame === itemId) profile.frame = "frame_free";
    }
  }
}
function isProfileItemOwned(profile, item) {
  cleanExpiredRocketRewards(profile);
  cleanExpiredVehicleItems(profile);
  cleanExpiredFrameItems(profile);
  const permanent = item.category === "frame"
    ? (profile.ownedFrames || []).includes(item.id)
    : item.category === "vehicle"
      ? false
      : (profile.bagItems || []).includes(item.id);
  return permanent ||
    Number(profile.temporaryRocketRewards?.[item.id]) > Date.now() ||
    (item.category === "vehicle" && Number(profile.temporaryVehicleItems?.[item.id]) > Date.now()) ||
    (item.category === "frame" && Number(profile.temporaryFrameItems?.[item.id]) > Date.now());
}

function grantTemporaryRocketItem(profile, itemId) {
  const item = BAG_ITEMS.find(entry => entry.id === itemId);
  if (!item) return;
  profile.temporaryRocketRewards ||= {};
  const permanent = item.category === "frame"
    ? (profile.ownedFrames || []).includes(itemId)
    : (profile.bagItems || []).includes(itemId);
  if (permanent) return;
  profile.temporaryRocketRewards[itemId] = Date.now() + 24 * 60 * 60 * 1000;
}

/* =========================================
   ROOM TASKS
========================================= */

const ROOM_TASKS = [
  {
    id: "join_room",
    name: "Join a Room",
    description: "Join any voice room",
    reward: 100
  },
  {
    id: "send_message",
    name: "Send a Message",
    description: "Send a chat message",
    reward: 100
  },
  {
    id: "send_gift",
    name: "Send a Gift",
    description: "Send a gift to a user",
    reward: 200
  },
  {
    id: "take_seat",
    name: "Take a Seat",
    description: "Join a room seat",
    reward: 100
  },
  {
    id: "use_emoji",
    name: "Send an Emoji",
    description: "Send an emoji in a room",
    reward: 100
  }
];

/* =========================================
   BOUNTY HUNTER - 30 DAILY TASKS
========================================= */

const BOUNTY_HUNTER_TASKS = [
  ["room_10", "Stay in a room for 10 minutes", "roomMinutes", 10, 100000],
  ["room_20", "Stay in a room for 20 minutes", "roomMinutes", 20, 150000],
  ["room_30", "Stay in a room for 30 minutes", "roomMinutes", 30, 200000],

  ["seat_10", "Sit on a voice seat for 10 minutes", "seatMinutes", 10, 125000],
  ["seat_20", "Sit on a voice seat for 20 minutes", "seatMinutes", 20, 175000],
  ["seat_30", "Sit on a voice seat for 30 minutes", "seatMinutes", 30, 250000],

  ["msg_10", "Send 10 room messages", "messages", 10, 110000],
  ["msg_25", "Send 25 room messages", "messages", 25, 160000],
  ["msg_50", "Send 50 room messages", "messages", 50, 220000],

  ["welcome_3", "Welcome 3 members", "welcomes", 3, 130000],
  ["welcome_5", "Welcome 5 members", "welcomes", 5, 190000],
  ["welcome_10", "Welcome 10 members", "welcomes", 10, 300000],

  ["mic_15", "Keep your mic active for 15 minutes", "micMinutes", 15, 150000],
  ["mic_30", "Keep your mic active for 30 minutes", "micMinutes", 30, 250000],
  ["mic_60", "Keep your mic active for 60 minutes", "micMinutes", 60, 400000],

  ["gift_1", "Receive 1 gift", "giftsReceived", 1, 120000],
  ["gift_3", "Receive 3 gifts", "giftsReceived", 3, 200000],
  ["gift_5", "Receive 5 gifts", "giftsReceived", 5, 350000],

  ["members_5", "Meet 5 different members", "uniqueMembers", 5, 140000],
  ["members_10", "Meet 10 different members", "uniqueMembers", 10, 230000],

  ["event_join", "Join a room event", "eventsJoined", 1, 180000],
  ["event_complete", "Complete a room event", "eventsCompleted", 1, 300000],

  ["rooms_2", "Visit 2 different rooms", "roomsVisited", 2, 130000],
  ["rooms_5", "Visit 5 different rooms", "roomsVisited", 5, 210000],

  ["active_15", "Stay active for 15 minutes", "activeMinutes", 15, 160000],
  ["active_30", "Stay active for 30 minutes", "activeMinutes", 30, 260000],

  ["voice_3", "Complete 3 voice conversations", "voiceConversations", 3, 220000],
  ["voice_5", "Complete 5 voice conversations", "voiceConversations", 5, 320000],

  ["daily_challenge", "Complete daily room challenge", "dailyChallenges", 1, 500000],
  ["special_challenge", "Complete daily special challenge", "specialChallenges", 1, 1000000]
].map(([id, name, metric, target, reward]) => ({
  id,
  name,
  metric,
  target,
  reward
}));

/* =========================================
   BOUNTY HUNTER - OWNER SPECIAL TASKS
========================================= */

const BOUNTY_HUNTER_SPECIAL_TASKS = [
  {
    id: "owner_room_10h",
    name: "Keep room active for 10 hours",
    metric: "ownerRoomMinutes",
    target: 600,
    reward: 5000000
  },
  {
    id: "owner_members_5h",
    name: "Keep 5 users active for 5 hours",
    metric: "ownerMembersMinutes",
    target: 300,
    reward: 7500000
  },
  {
    id: "owner_new_users_10",
    name: "Get 10 new users to join room",
    metric: "ownerNewUsers",
    target: 10,
    reward: 10000000
  },
  {
    id: "owner_voice_event_10",
    name: "Host a voice event with 10 users",
    metric: "ownerVoiceEvents",
    target: 1,
    reward: 15000000
  },
  {
    id: "owner_all_first_4",
    name: "Complete first 4 owner tasks",
    metric: "ownerFirstFour",
    target: 4,
    reward: 50000000
  }
];

// GOOGLE ACCOUNT LINKS
db.googleAccounts ||= {};

const online = new Map();
const rooms = new Map();
function getPublicOnlineCount(){
  const count=online.size;
  if(db.appSettings?.ownerPrivacy?.hideOwnerOnlineStatus!==true)return count;
  const ownerSockets=[...online.values()].filter(user=>String(user.id)==="100002").length;
  return Math.max(0,count-ownerSockets);
}

// Restore saved rooms from database
for (const [id, savedRoom] of Object.entries(db.rooms || {})) {
  rooms.set(id, {
    ...savedRoom,
     
    bountyFiveSeatDate: savedRoom.bountyFiveSeatDate || getIndiaDate(),
    bountyFiveSeatRemainderMs: Number(savedRoom.bountyFiveSeatRemainderMs) || 0,
    bountyFiveSeatStartedAt: 0,
     
    admins: new Set(savedRoom.admins || []),
    members: new Set(),
    kickedUsers: Array.isArray(savedRoom.kickedUsers) ? savedRoom.kickedUsers : [],
    joinedHistory: Array.isArray(savedRoom.joinedHistory) ? savedRoom.joinedHistory : [],
    seats: Array(savedRoom.seats?.length || 9).fill(null),
    micStates: new Map(),
    messages: savedRoom.messages || [],
    giftRanking: new Map(
      savedRoom.giftRanking || []
    ),
    trophyScore: Number(savedRoom.trophyScore) || 0,

    // RESTORE ROCKET EVENT
    rocketRanking: new Map(
      savedRoom.rocketRanking || []
    ),
    rocketPoints: Number(savedRoom.rocketPoints) || 0,
    rocketLaunchedLevel: Number(savedRoom.rocketLaunchedLevel) || 0,
    rocketRewardedLevels: new Set(savedRoom.rocketRewardedLevels || []),
    musicPlaylist: Array.isArray(savedRoom.musicPlaylist) ? savedRoom.musicPlaylist : [],
    musicState: savedRoom.musicState?.status === "playing" ? { ...savedRoom.musicState, status: "paused" } : (savedRoom.musicState || { status: "stopped", songId: "", currentTime: 0 }),
    onlineMusicState: savedRoom.onlineMusicState?.status === "playing" ? { ...savedRoom.onlineMusicState, status: "paused" } : (savedRoom.onlineMusicState || { status: "stopped", videoId: "", currentTime: 0 })
  });
}

/* =========================================
   HELPERS
========================================= */

function clean(value, max = 100) {
  return String(value ?? "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, max);
}

function getIndiaDate() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts
      .filter(part => part.type !== "literal")
      .map(part => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

const WELCOME_REWARD_COINS = 10000000;
const DAILY_REWARD_COINS = 1000000;

// CP PARTNER VOICE TIME TRACKER
const cpVoiceSessions = new Map();

const CP_VOICE_TASK = {
  duration: 10 * 60 * 1000,
  coins: 15000,
  xp: 3000
};

function reply(callback, data) {
  if (typeof callback === "function") {
    callback(data);
  }
}

function getUser(socket) {
  return online.get(socket.id) || null;
}

function getProfile(socket) {
  const user = getUser(socket);
  return user ? db.profiles[user.id] : null;
}

/* =========================================
   BOUNTY HUNTER - DAILY PROGRESS HELPER
========================================= */

function ensureBountyHunterState(profile) {
  profile.bountyHunter ||= {
    date: getIndiaDate(),
    progress: {},
    claims: [],
    history: [],
    specialProgress: {},
    specialClaims: [],
    welcomedMembers: [],
    visitedRooms: [],
    metMembers: []
  };

  const state = profile.bountyHunter;

  if (state.date !== getIndiaDate()) {
    state.date = getIndiaDate();
    state.progress = {};
    state.claims = [];
    state.specialProgress = {};
    state.specialClaims = [];
    state.welcomedMembers = [];
    state.visitedRooms = [];
    state.metMembers = [];
  }

  state.progress ||= {};
  state.claims ||= [];
  state.history ||= [];
  state.welcomedMembers ||= [];
  state.visitedRooms ||= [];
  state.metMembers ||= [];
  state.specialProgress ||= {};
  state.specialClaims ||= [];

  return state;
}

function addBountyProgress(profile, metric, amount = 1) {
  const state = ensureBountyHunterState(profile);

  state.progress[metric] =
    (Number(state.progress[metric]) || 0) + amount;

  return state.progress[metric];
}

/* BOUNTY HUNTER SPECIAL PROGRESS */

function addBountySpecialProgress(profile, taskId, amount = 1) {
  const state = ensureBountyHunterState(profile);

  const task = BOUNTY_HUNTER_SPECIAL_TASKS.find(
    item => item.id === taskId
  );

  if (!task) return 0;

  state.specialProgress[taskId] =
    Math.min(
      task.target,
      (Number(state.specialProgress[taskId]) || 0) + amount
    );

  return state.specialProgress[taskId];
}

/* BOUNTY HUNTER: OWNER 5 SEAT TIMER */

function updateBountyFiveSeatTimer(room) {
  if (!room) return;

  const now = Date.now();
  const today = getIndiaDate();

  room.seats ||= [];

  if (room.bountyFiveSeatDate !== today) {
    room.bountyFiveSeatDate = today;
    room.bountyFiveSeatRemainderMs = 0;
    delete room.bountyFiveSeatStartedAt;
  }

  const seatedCount = room.seats.filter(Boolean).length;
  const startedAt = Number(room.bountyFiveSeatStartedAt) || 0;

  if (seatedCount >= 5) {
    if (!startedAt) {
      room.bountyFiveSeatStartedAt = now;
      return;
    }

    const elapsed = Math.max(0, now - startedAt);
    const totalMs =
      (Number(room.bountyFiveSeatRemainderMs) || 0) + elapsed;

    const minutes = Math.floor(totalMs / 60000);

    if (minutes > 0) {
      const ownerProfile = db.profiles[String(room.ownerId)];

      if (ownerProfile) {
        addBountySpecialProgress(
          ownerProfile,
          "owner_members_5h",
          minutes
        );

        room.bountyFiveSeatRemainderMs = totalMs % 60000;
        room.bountyFiveSeatStartedAt = now;
        saveDB();
      }
    }

    return;
  }

  if (startedAt) {
    const elapsed = Math.max(0, now - startedAt);

    room.bountyFiveSeatRemainderMs =
      (Number(room.bountyFiveSeatRemainderMs) || 0) + elapsed;

    const minutes = Math.floor(
      room.bountyFiveSeatRemainderMs / 60000
    );

    if (minutes > 0) {
      const ownerProfile = db.profiles[String(room.ownerId)];

      if (ownerProfile) {
        addBountySpecialProgress(
          ownerProfile,
          "owner_members_5h",
          minutes
        );

        room.bountyFiveSeatRemainderMs %= 60000;
        saveDB();
      }
    }

    delete room.bountyFiveSeatStartedAt;
  }
}

/* =========================================
   HUKA FAMILY SYSTEM - HELPER FUNCTIONS
========================================= */

function getFamilyMemberInfo(memberId, family) {
  const profile = db.profiles[String(memberId)] || {};

  return {
    id: memberId,
    name: profile.username || profile.name || "Huka User",
    avatar: profile.avatar || profile.dp || "",
    role: String(memberId) === String(family.ownerId)
      ? "Owner"
      : (family.admins || []).some(id => String(id) === String(memberId))
        ? "Admin"
        : "Member"
  };
}

function getFamilyData(family) {
  if (!family) return null;

  family.members ||= [];
  family.admins ||= [];
  family.chat ||= [];

  return {
    id: family.id,
    name: family.name,
    logo: family.logo || "👨‍👩‍👧‍👦",
    code: family.code,
    ownerId: family.ownerId,
    members: family.members.map(id =>
      getFamilyMemberInfo(id, family)
    ),
    memberCount: family.members.length,
    admins: family.admins,
    createdAt: family.createdAt,
    weeklyRanking: getFamilyWeeklyRanking(family),
    weeklyHistory: family.weeklyHistory || [],
    introduction: clean(family.introduction || "", 240),
    country: clean(family.country || "", 60)
  };
}

function getFamilyWeekKey() {
  const today = getIndiaDate();
  const date = new Date(today + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}
const FAMILY_WEEKLY_REWARDS = {
  1: { family: 1000000, admin: 50000, member: 10000 },
  2: { family: 500000, admin: 25000, member: 5000 },
  3: { family: 250000, admin: 10000, member: 2000 }
};

function getGlobalFamilyWeeklyRanking(weekKey = getFamilyWeekKey()) {
  return Object.values(db.families || {}).filter(family =>
    family && family.weeklyRanking && family.weeklyRanking.weekKey === weekKey
  ).map(family => ({
    familyId: String(family.id),
    name: family.name || "Huka Family",
    logo: family.logo || "👨‍👩‍👧‍👦",
    points: Object.values(family.weeklyRanking.members || {}).reduce(
      (sum, stats) => sum + Math.max(0, Number(stats.points) || 0), 0
    ),
    memberCount: (family.members || []).length
  })).sort((a,b) => b.points - a.points || a.name.localeCompare(b.name))
    .map((family,index) => ({...family,rank:index+1}));
}

function settleFamilyWeeklyRewards(weekKey) {
  db.familyWeeklySettlements ||= {};
  if (db.familyWeeklySettlements[weekKey]) return db.familyWeeklySettlements[weekKey];

  const ranking = getGlobalFamilyWeeklyRanking(weekKey);
  const winners = ranking.filter(item => item.points > 0).slice(0,3);
  const settlement = {weekKey, winners:[], settledAt:Date.now()};
  winners.forEach(winner => {
    const family = db.families[winner.familyId];
    if (!family) return;
    const reward = FAMILY_WEEKLY_REWARDS[winner.rank];
    if (!reward) return;
    const ownerId = String(family.ownerId);
    const adminIds = [...new Set((family.admins || []).map(String))]
      .filter(id => id !== ownerId && (family.members || []).some(memberId => String(memberId) === id));
    const memberIds = [...new Set((family.members || []).map(String))]
      .filter(id => id !== ownerId && !adminIds.includes(id));
    const paid = [];

    const credit = (userId, amount, role) => {
      const profile = db.profiles[String(userId)];
      if (!profile || amount <= 0) return;
      const payoutId = [weekKey, family.id, winner.rank, String(userId), role].join(":");
      profile.familyWeeklyRewardIds ||= [];
      if (profile.familyWeeklyRewardIds.includes(payoutId)) return;
      profile.coins = (Number(profile.coins) || 0) + amount;
      profile.familyWeeklyRewardIds.unshift(payoutId);
      profile.familyWeeklyRewardIds = profile.familyWeeklyRewardIds.slice(0,500);
      addWalletHistory(profile, "family_weekly_reward", amount,
        "Family Rank " + winner.rank + " " + role + " reward");
      paid.push({userId:String(userId),role,amount});
      for (const [socketId, onlineUser] of online.entries()) {
        if (String(onlineUser.id) === String(userId)) {
          onlineUser.coins = profile.coins;
          io.to(socketId).emit("profile-update", {id:String(userId),coins:profile.coins});
        }
      }
    };

    credit(ownerId, reward.family, "owner");
    adminIds.forEach(id => credit(id, reward.admin, "admin"));
    memberIds.forEach(id => credit(id, reward.member, "member"));
    settlement.winners.push({
      familyId:family.id, familyName:family.name || "Huka Family",
      rank:winner.rank, points:winner.points, rewards:reward, paid
    });
  });

  db.familyWeeklySettlements[weekKey] = settlement;
  saveDB();
  return settlement;
}

function ensureFamilyWeeklyRanking(family) {
  family.weeklyRanking ||= { weekKey: getFamilyWeekKey(), members: {} };
  const currentWeek = getFamilyWeekKey();
  if (family.weeklyRanking.weekKey !== currentWeek) {
    const previous = family.weeklyRanking;
    const winners = Object.entries(previous.members || {}).map(([userId, stats]) => ({ userId, ...stats }))
      .sort((a,b) => (Number(b.points)||0) - (Number(a.points)||0)).slice(0,3);
    const globalSettlement = settleFamilyWeeklyRewards(previous.weekKey);
    family.weeklyHistory ||= [];
    if (winners.length) {
      const awards = ["🥇 Family Champion","🥈 Family Runner-up","🥉 Family Star"];
      winners.forEach((winner,index) => {
        const profile = db.profiles[String(winner.userId)];
        if (!profile) return;
        profile.familyWeeklyAwards ||= [];
        if (!profile.familyWeeklyAwards.some(item => item.weekKey === previous.weekKey && item.familyId === family.id)) {
          profile.familyWeeklyAwards.unshift({weekKey:previous.weekKey,familyId:family.id,familyName:family.name||"Huka Family",rank:index+1,title:awards[index],points:Number(winner.points)||0,awardedAt:Date.now()});
          profile.familyWeeklyAwards = profile.familyWeeklyAwards.slice(0,50);
        }
      });
      const globalResult = (globalSettlement.winners || []).find(item => String(item.familyId) === String(family.id));
      family.weeklyHistory.unshift({weekKey:previous.weekKey,winners,globalRank:globalResult?.rank || null,globalRewards:globalResult?.rewards || null,closedAt:Date.now()});
      family.weeklyHistory = family.weeklyHistory.slice(0,12);
    }
    family.weeklyRanking = {weekKey:currentWeek,members:{}};
    saveDB();
  }
  return family.weeklyRanking;
}
function addFamilyWeeklyPoints(userId,type,amount) {
  const profile = db.profiles[String(userId)];
  const family = profile?.familyId ? db.families[profile.familyId] : null;
  if (!family || !(family.members||[]).some(id=>String(id)===String(userId))) return;
  const ranking = ensureFamilyWeeklyRanking(family), today = getIndiaDate();
  const stats = ranking.members[String(userId)] ||= {userId:String(userId),points:0,voiceMinutes:0,voiceMinutesByDay:{},giftPoints:0,giftSpendRemainder:0,activeDays:[]};
  stats.voiceMinutesByDay ||= {};
  if (type === "active") {
    if (!stats.activeDays.includes(today)) { stats.activeDays.push(today); stats.points += 100; }
  } else if (type === "voice") {
    const already = Number(stats.voiceMinutesByDay[today]) || 0;
    const minutes = Math.min(Math.max(0, 120 - already), Math.max(0, Math.floor(Number(amount) || 0)));
    stats.voiceMinutesByDay[today] = already + minutes;
    stats.voiceMinutes += minutes;
    stats.points += minutes;
  } else if (type === "gift") {
    const combined = (Number(stats.giftSpendRemainder) || 0) + Math.max(0, Number(amount) || 0);
    const points = Math.floor(combined / 1000);
    stats.giftSpendRemainder = combined % 1000;
    stats.giftPoints += points;
    stats.points += points;
  }
  saveDB();
  familyBroadcast(family);
}
function getFamilyWeeklyRanking(family) {
  const ranking=ensureFamilyWeeklyRanking(family);
  const members=Object.entries(ranking.members||{}).map(([id,stats])=>{
    const info=getFamilyMemberInfo(id,family);
    return {id,name:info.name,avatar:info.avatar,points:Number(stats.points)||0,voiceMinutes:Number(stats.voiceMinutes)||0,giftPoints:Number(stats.giftPoints)||0,activeDays:(stats.activeDays||[]).length};
  }).sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));
  const globalFamilies = getGlobalFamilyWeeklyRanking(ranking.weekKey);
  const familyRank = globalFamilies.find(item => String(item.familyId) === String(family.id))?.rank || null;
  return {weekKey:ranking.weekKey,members:members.slice(0,20),familyRank,globalFamilies:globalFamilies.slice(0,20),rewardAmounts:FAMILY_WEEKLY_REWARDS,rewards:[{rank:1,title:"🥇 Family Champion"},{rank:2,title:"🥈 Family Runner-up"},{rank:3,title:"🥉 Family Star"}],scoring:{voice:"1 point per verified voice minute (maximum 120 minutes per member per day)",gifts:"1 point per 1,000 gift coins spent",active:"100 points for each unique active day"}};
}
function familyBroadcast(family) {
  if (!family) return;
  io.to("family_" + family.id).emit("family:updated", {...getFamilyData(family),weeklyRanking:getFamilyWeeklyRanking(family)});
}

function addWalletHistory(profile, type, amount, note) {
  profile.walletHistory ||= [];
  profile.walletHistory.unshift({
    id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    type: clean(type, 30),
    amount: Number(amount) || 0,
    note: clean(note, 100),
    date: Date.now()
  });
  profile.walletHistory = profile.walletHistory.slice(0, 100);
}

// EXP required for each transition: Level 1->2 through Level 99->100.
// Each level has its own increasing threshold; values are cumulative per-level requirements.
const LEVEL_XP_REQUIREMENTS = [
  25000,
  65000,
  130000,
  175000,
  250000,
  295000,
  360000,
  415000,
  498000,
  568000,
  653000,
  750000,
  875000,
  980000,
  1100000,
  1250000,
  1380000,
  1520000,
  1680000,
  1850000,
  2050000,
  2250000,
  2480000,
  2750000,
  3000000,
  3145000,
  3355000,
  3530000,
  3795000,
  3985000,
  4305000,
  4535000,
  4820000,
  4980000,
  5330000,
  5575000,
  5875000,
  6080000,
  6470000,
  6740000,
  7070000,
  7255000,
  7675000,
  7930000,
  8295000,
  8465000,
  8700000,
  8900000,
  9190000,
  9405000,
  9750000,
  10005000,
  10315000,
  10500000,
  10875000,
  11145000,
  11470000,
  11700000,
  12115000,
  12410000,
  12765000,
  12975000,
  13420000,
  13700000,
  14090000,
  14285000,
  14545000,
  14770000,
  15085000,
  15325000,
  15695000,
  15975000,
  16310000,
  16520000,
  16920000,
  17215000,
  17565000,
  17820000,
  18260000,
  18580000,
  18960000,
  19195000,
  19665000,
  19970000,
  20385000,
  20605000,
  20890000,
  21140000,
  21480000,
  21745000,
  22140000,
  22445000,
  22805000,
  23040000,
  23465000,
  23785000,
  24160000,
  24440000,
  24905000
];

function getLevelStartXP(level) {
  const safeLevel = Math.max(1, Math.min(100, Math.floor(Number(level) || 1)));
  let total = 0;
  for (let index = 0; index < safeLevel - 1; index++) {
    total += LEVEL_XP_REQUIREMENTS[index] || 0;
  }
  return total;
}

function updateLevel(profile) {
  const earned = Math.max(0, Number(profile.totalExperience) || 0);
  let level = 1;
  let threshold = 0;

  while (level < 100) {
    const needed = LEVEL_XP_REQUIREMENTS[level - 1];
    if (earned < threshold + needed) break;
    threshold += needed;
    level++;
  }

  profile.level = level;
  return level;
}

/* =========================================
   LEVEL XP PROGRESS SYSTEM
========================================= */

function getLevelProgress(profile) {
  const totalXP = Math.max(0, Number(profile.totalExperience) || 0);
  const level = updateLevel(profile);
  const currentLevelXP = getLevelStartXP(level);
  const requiredXP = level >= 100 ? 0 : LEVEL_XP_REQUIREMENTS[level - 1];

  return {
    level,
    currentXP: level >= 100 ? 0 : Math.max(0, totalXP - currentLevelXP),
    requiredXP,
    totalXP
  };
}

/* =========================================
   HUKA LEVEL 1-100 REWARD SYSTEM
========================================= */

const LEVEL_SPECIAL_REWARDS = [
  "Bronze Crown",
  "Silver Crown",
  "Golden Crown",
  "Pink Heart Frame",
  "Purple Galaxy Frame",
  "Royal Butterfly Frame",
  "Diamond Avatar",
  "Golden Wings",
  "Level 10 Royal Medal",
  "Rainbow Name Effect",
  "Fire Avatar Effect",
  "Ice Avatar Effect",
  "Star Profile Frame",
  "Royal Rose Gift",
  "Golden Butterfly Effect",
  "Diamond Name Decoration",
  "Moonlight Frame",
  "Phoenix Medal",
  "Level 20 Royal Wings",
  "Neon Avatar Effect",
  "Crystal Frame",
  "Golden Star Gift",
  "Rainbow Wings",
  "Level 25 Diamond Crown",
  "Galaxy Name Effect",
  "Royal Tiger Frame",
  "Shooting Star Effect",
  "Emerald Medal",
  "Level 30 Dragon Frame",
  "Golden Phoenix Effect",
  "Crystal Butterfly Gift",
  "Ocean Avatar Frame",
  "Diamond Heart Medal",
  "Royal Unicorn Frame",
  "Lightning Name Effect",
  "Golden Eagle Wings",
  "Aurora Avatar Effect",
  "Ruby Medal",
  "Level 40 Imperial Crown",
  "Cosmic Profile Frame",
  "Golden Lion Effect",
  "Diamond Rose Gift",
  "Royal Moon Frame",
  "Sapphire Medal",
  "Rainbow Dragon Effect",
  "Golden Phoenix Frame",
  "Starlight Avatar Effect",
  "Royal Heart Medal",
  "Level 50 Legendary Crown",
  "Galaxy Dragon Wings",
  "Diamond Butterfly Frame",
  "Royal Fire Gift",
  "Golden Universe Effect",
  "Level 55 Emperor Medal",
  "Crystal Dragon Frame",
  "Rainbow Phoenix Wings",
  "Royal Diamond Gift",
  "Eternal Star Medal",
  "Level 60 Emperor Crown",
  "Golden Galaxy Frame",
  "Cosmic Butterfly Effect",
  "Royal Universe Gift",
  "Diamond Tiger Wings",
  "Level 65 Mythical Medal",
  "Eternal Phoenix Frame",
  "Golden Angel Effect",
  "Royal Crystal Gift",
  "Galaxy Lion Medal",
  "Level 70 Legendary Wings",
  "Diamond Universe Frame",
  "Royal Aurora Effect",
  "Golden Dragon Gift",
  "Eternal Butterfly Medal",
  "Level 75 Royal Emperor Frame",
  "Cosmic Angel Wings",
  "Diamond Phoenix Effect",
  "Royal Galaxy Gift",
  "Golden Universe Medal",
  "Level 80 Mythical Crown",
  "Eternal Dragon Frame",
  "Diamond Angel Effect",
  "Royal Cosmic Gift",
  "Golden Phoenix Medal",
  "Level 85 Supreme Wings",
  "Eternal Galaxy Frame",
  "Diamond Universe Effect",
  "Royal Star Gift",
  "Mythical Dragon Medal",
  "Level 90 Supreme Crown",
  "Eternal Angel Frame",
  "Royal Phoenix Effect",
  "Diamond Galaxy Gift",
  "Supreme Universe Medal",
  "Level 95 Immortal Wings",
  "Eternal Royal Frame",
  "Supreme Dragon Effect",
  "Legendary Galaxy Gift",
  "Immortal Diamond Medal",
  "Ultimate Royal Crown + Immortal Frame + Legendary Aura"
];

/* =========================================
   ADD XP AND LEVEL REWARDS
========================================= */

function addExperience(profile, amount) {
  const today = getIndiaDate();

  if (profile.xpDailyDate !== today) {
    profile.xpDailyDate = today;
    profile.xpEarnedToday = 0;
  }

  const earnedToday = Number(profile.xpEarnedToday) || 0;
  const remaining = Math.max(0, 100 - earnedToday);

  const reward = Math.min(
    Math.max(0, Number(amount) || 0),
    remaining
  );

  if (reward <= 0) return 0;

  const oldLevel = updateLevel(profile);

  profile.totalExperience =
    (Number(profile.totalExperience) || 0) + reward;

  profile.xpEarnedToday = earnedToday + reward;

  const newLevel = updateLevel(profile);

  profile.claimedLevelRewards =
    Array.isArray(profile.claimedLevelRewards)
      ? profile.claimedLevelRewards
      : [];

  profile.levelRewardItems =
    Array.isArray(profile.levelRewardItems)
      ? profile.levelRewardItems
      : [];

  // Give separate rewards for every new level
  for (
    let level = oldLevel + 1;
    level <= Math.min(newLevel, 100);
    level++
  ) {
    if (profile.claimedLevelRewards.includes(level)) {
      continue;
    }

    // Level 2 = 100000 coins
    // Every next level adds 50000 coins
    const coinsReward = level * 50000;

    profile.coins =
      (Number(profile.coins) || 0) + coinsReward;

    const specialReward =
      LEVEL_SPECIAL_REWARDS[level - 2];

    profile.claimedLevelRewards.push(level);

    profile.levelRewardItems.push({
      level: level,
      name: specialReward,
      claimed: true,
      date: new Date().toISOString()
    });

    addWalletHistory(
      profile,
      "reward",
      coinsReward,
      `Level ${level} Up Reward`
    );
  }

  if (newLevel > oldLevel) emitHukaLevelUp(profile, oldLevel, newLevel);
  return reward;
}

function emitHukaLevelUp(profile, oldLevel, newLevel) {
  const profileEntry=Object.entries(db.profiles||{}).find(([,item])=>item===profile);
  if(!profileEntry || Number(newLevel)<=Number(oldLevel))return;
  const profileId=String(profileEntry[0]);
  for(const [socketId,onlineUser] of online.entries()){
    if(String(onlineUser.id)===profileId){
      io.to(socketId).emit("huka-level-up",{oldLevel:Number(oldLevel),newLevel:Number(newLevel),isLegendary:Number(newLevel)>=100});
    }
  }
}

/* =========================================
   CP SPACE + ANNIVERSARY + MEMORIES
========================================= */

function ensureCPProfile(profile) {
  profile.cpPartnerId ||= "";

  profile.cpXP = Number(profile.cpXP) || 0;
  profile.cpWeeklyXP = Number(profile.cpWeeklyXP) || 0;
  profile.cpMonthlyXP = Number(profile.cpMonthlyXP) || 0;
  profile.cpDailyXP = Number(profile.cpDailyXP) || 0;

  // CP Anniversary Data
  profile.cpPairedAt = Number(profile.cpPairedAt) || 0;
  profile.cpAnniversaryNotifiedYear =
    Number(profile.cpAnniversaryNotifiedYear) || 0;

  // CP Memories
  if (!Array.isArray(profile.cpMemories)) {
    profile.cpMemories = [];
  }

  const today = getIndiaDate();

  if (profile.cpDailyDate !== today) {
    profile.cpDailyDate = today;
    profile.cpDailyXP = 0;
  }

  const date = new Date(today + "T00:00:00Z");
  const day = (date.getUTCDay() + 6) % 7;

  date.setUTCDate(date.getUTCDate() - day);

  const weekKey = date.toISOString().slice(0, 10);
  const monthKey = today.slice(0, 7);

  if (profile.cpWeekKey !== weekKey) {
    profile.cpWeekKey = weekKey;
    profile.cpWeeklyXP = 0;
  }

  if (profile.cpMonthKey !== monthKey) {
    profile.cpMonthKey = monthKey;
    profile.cpMonthlyXP = 0;
  }
}

function getCPLevel(xp) {
  return Math.min(30, Math.max(
    1,
    Math.floor(Math.sqrt(Math.max(0, Number(xp) || 0) / 100)) + 1
  ));
}

function getCPProgress(profile) {
  ensureCPProfile(profile);

  const xp = profile.cpXP;
  const level = getCPLevel(xp);

  const currentXP = (level - 1) ** 2 * 100;
  const nextXP = level ** 2 * 100;

  return {
    level,
    totalXP: xp,
    currentXP: level >= 30 ? 0 : xp - currentXP,
    requiredXP: level >= 30 ? 0 : nextXP - currentXP
  };
}

/* =========================================
   CP PARTNER VOICE TIME SYSTEM
========================================= */

function findUserSocketInRoom(room, userId) {
  return [...room.members].find(socketId => {
    return online.get(socketId)?.id === userId;
  }) || null;
}

function startCPVoiceSession(room, user) {
  if (!room || !user) return;

  const profile = db.profiles[user.id];
  if (!profile?.cpPartnerId) return;

  const partnerId = profile.cpPartnerId;
  const partner = db.profiles[partnerId];

  if (!partner || partner.cpPartnerId !== user.id) return;

  const userSocket = findUserSocketInRoom(room, user.id);
  const partnerSocket = findUserSocketInRoom(room, partnerId);

  if (!userSocket || !partnerSocket) return;

  const sortedIds = [user.id, partnerId].sort();
  const sessionKey =
    `${room.id}:${sortedIds[0]}:${sortedIds[1]}`;

  if (cpVoiceSessions.has(sessionKey)) return;

  const session = {
    roomId: room.id,
    userIds: sortedIds,
    startedAt: Date.now(),
    timer: null
  };

  session.timer = setTimeout(() => {
    const currentRoom = rooms.get(session.roomId);

    if (!currentRoom) {
      cpVoiceSessions.delete(sessionKey);
      return;
    }

    const currentA = db.profiles[session.userIds[0]];
    const currentB = db.profiles[session.userIds[1]];

    const stillTogether =
      currentA &&
      currentB &&
      currentA.cpPartnerId === currentB.id &&
      currentB.cpPartnerId === currentA.id &&
      findUserSocketInRoom(currentRoom, currentA.id) &&
      findUserSocketInRoom(currentRoom, currentB.id);

    if (!stillTogether) {
      cpVoiceSessions.delete(sessionKey);
      return;
    }

    const result = completeCPDailyTask(
      currentA,
      currentB,
      "voice_10_minutes",
      CP_VOICE_TASK.coins,
      CP_VOICE_TASK.xp
    );

    if (result.ok) {
      for (const [socketId, onlineUser] of online.entries()) {
        if (
          onlineUser.id === currentA.id ||
          onlineUser.id === currentB.id
        ) {
          const currentProfile = db.profiles[onlineUser.id];

          if (currentProfile) {
            onlineUser.coins =
              Number(currentProfile.coins) || 0;

            io.to(socketId).emit("profile-update", {
              id: onlineUser.id,
              coins: currentProfile.coins,
              diamonds: currentProfile.diamonds
            });
          }
        }
      }
    }

    cpVoiceSessions.delete(sessionKey);

  }, CP_VOICE_TASK.duration);

  cpVoiceSessions.set(sessionKey, session);
}

function stopCPVoiceSession(roomId, userId) {
  for (const [key, session] of cpVoiceSessions.entries()) {
    if (
      session.roomId === roomId &&
      session.userIds.includes(userId)
    ) {
      clearTimeout(session.timer);
      cpVoiceSessions.delete(key);
    }
  }
     }

function addCPExperience(profileA, profileB, amount) {
  ensureCPProfile(profileA);
  ensureCPProfile(profileB);

  if (
    profileA.cpPartnerId !== profileB.id ||
    profileB.cpPartnerId !== profileA.id
  ) {
    return 0;
  }

  const earnedToday = Math.min(
    profileA.cpDailyXP,
    profileB.cpDailyXP
  );

  const remaining = Math.max(0, 100 - earnedToday);

  const reward = Math.min(
    Math.max(0, Number(amount) || 0),
    remaining
  );

  if (reward <= 0) return 0;

  for (const profile of [profileA, profileB]) {
    profile.cpXP += reward;
    profile.cpWeeklyXP += reward;
    profile.cpMonthlyXP += reward;
    profile.cpDailyXP = earnedToday + reward;
  }

  return reward;
}

/* =========================================
   CP TASK XP REWARDS
========================================= */

function addCPTaskExperience(profileA, profileB, amount) {
  ensureCPProfile(profileA);
  ensureCPProfile(profileB);

  if (
    profileA.cpPartnerId !== profileB.id ||
    profileB.cpPartnerId !== profileA.id
  ) {
    return 0;
  }

  const reward = Math.max(
    0,
    Math.floor(Number(amount) || 0)
  );

  if (reward <= 0) return 0;

  for (const profile of [profileA, profileB]) {
    profile.cpXP += reward;
    profile.cpWeeklyXP += reward;
    profile.cpMonthlyXP += reward;
    profile.cpDailyXP += reward;
  }

  return reward;
}

/* =========================================
   CP DAILY TASK + BONUS REWARD SYSTEM
========================================= */

function completeCPDailyTask(
  profileA,
  profileB,
  taskId,
  coinReward,
  xpReward
) {
  ensureCPProfile(profileA);
  ensureCPProfile(profileB);

  if (
    profileA.cpPartnerId !== profileB.id ||
    profileB.cpPartnerId !== profileA.id
  ) {
    return {
      ok: false,
      message: "CP Partner not found"
    };
  }

  const today = getIndiaDate();

  const taskIds = [
    "send_cp_gift",
    "save_memory",
    "send_partner_message",
    "voice_10_minutes"
  ];

  for (const profile of [profileA, profileB]) {
    profile.cpDailyTaskClaims ||= {};
    profile.cpDailyBonusClaims ||= {};

    if (profile.cpTaskDate !== today) {
      profile.cpTaskDate = today;
      profile.cpDailyTaskClaims = {};
      profile.cpDailyBonusClaims = {};
    }
  }

  if (
    profileA.cpDailyTaskClaims[taskId] === today ||
    profileB.cpDailyTaskClaims[taskId] === today
  ) {
    return {
      ok: false,
      message: "Aaj ka task reward pehle mil chuka hai."
    };
  }

  const coins = Math.max(
    0,
    Math.floor(Number(coinReward) || 0)
  );

  const xp = Math.max(
    0,
    Math.floor(Number(xpReward) || 0)
  );

  // MARK TASK COMPLETED
  profileA.cpDailyTaskClaims[taskId] = today;
  profileB.cpDailyTaskClaims[taskId] = today;

  const completedCount = taskIds.filter(id =>
    profileA.cpDailyTaskClaims[id] === today
  ).length;

  let bonusCoins = 0;
  let bonusXP = 0;

  // 3 TASK BONUS
  if (
    completedCount >= 3 &&
    !profileA.cpDailyBonusClaims.three_tasks &&
    !profileB.cpDailyBonusClaims.three_tasks
  ) {
    bonusCoins += 25000;
    bonusXP += 5000;

    profileA.cpDailyBonusClaims.three_tasks = today;
    profileB.cpDailyBonusClaims.three_tasks = today;
  }

  // ALL 4 TASKS BONUS
  if (
    completedCount >= 4 &&
    !profileA.cpDailyBonusClaims.all_tasks &&
    !profileB.cpDailyBonusClaims.all_tasks
  ) {
    bonusCoins += 100000;
    bonusXP += 20000;

    profileA.cpDailyBonusClaims.all_tasks = today;
    profileB.cpDailyBonusClaims.all_tasks = today;
  }

  // GIVE REWARDS TO BOTH PARTNERS
  for (const profile of [profileA, profileB]) {
    profile.coins =
      (Number(profile.coins) || 0) + coins + bonusCoins;

    if (coins > 0) {
      addWalletHistory(
        profile,
        "cp-task",
        coins,
        "CP Daily Task Reward"
      );
    }

    if (bonusCoins > 0) {
      addWalletHistory(
        profile,
        "cp-bonus",
        bonusCoins,
        "CP Daily Bonus Reward"
      );
    }
  }

  const xpAdded = addCPTaskExperience(
    profileA,
    profileB,
    xp + bonusXP
  );

  // UPDATE ONLINE USERS
  for (const [socketId, onlineUser] of online.entries()) {
    if (
      onlineUser.id === profileA.id ||
      onlineUser.id === profileB.id
    ) {
      const profile = db.profiles[onlineUser.id];

      if (profile) {
        onlineUser.coins =
          Number(profile.coins) || 0;

        io.to(socketId).emit("profile-update", {
          id: onlineUser.id,
          coins: profile.coins,
          diamonds: profile.diamonds
        });
      }
    }
  }

  saveDB();

  emitCPUpdate(profileA.id);
  emitCPUpdate(profileB.id);

  return {
    ok: true,
    coins: coins + bonusCoins,
    xpAdded,
    bonusCoins,
    bonusXP,
    completedCount
  };
}

function emitCPUpdate(userId) {
  for (const [socketId, user] of online.entries()) {
    if (user.id === userId) {
      io.to(socketId).emit("cp-space-update", {
        updated: true
      });
    }
  }
}

function getRoom(socket) {
  return rooms.get(socket.data.roomId) || null;
}

function isOwner(room, user) {
  return Boolean(room && user && room.ownerId === user.id);
}

function isAdmin(room, user) {
  return Boolean(room && user && (room.ownerId === user.id || room.admins.has(user.id)));
}

/* ROOM MUSIC UPLOAD - OWNER / ADMIN ONLY */
const ROOM_MUSIC_DIR = path.join(PUBLIC_DIR, "uploads", "music");
fs.mkdirSync(ROOM_MUSIC_DIR, { recursive: true });
const ROOM_MUSIC_TYPES = {
  "audio/mpeg": ".mp3", "audio/mp3": ".mp3",
  "audio/mp4": ".m4a", "audio/x-m4a": ".m4a",
  "audio/aac": ".aac", "audio/wav": ".wav", "audio/x-wav": ".wav",
  "audio/ogg": ".ogg", "audio/webm": ".webm"
};

app.post("/api/room-music/upload",
  express.raw({ type: () => true, limit: "15mb" }),
  (req, res) => {
    const socketId = String(req.headers["x-socket-id"] || "");
    const roomId = clean(req.headers["x-room-id"], 20);
    const clientSocket = io.sockets.sockets.get(socketId);
    const user = clientSocket ? getUser(clientSocket) : null;
    const room = rooms.get(roomId);
    const mime = String(req.headers["x-audio-type"] || req.headers["content-type"] || "").split(";")[0].toLowerCase();
    const extension = ROOM_MUSIC_TYPES[mime];

    if (!clientSocket || !user || !room || clientSocket.data.roomId !== roomId ||
        !isMember(room, clientSocket) || !isAdmin(room, user)) {
      return res.status(403).json({ ok: false, message: "Only Room Owner/Admin can upload music." });
    }
    if (!extension || !Buffer.isBuffer(req.body) || !req.body.length) {
      return res.status(400).json({ ok: false, message: "Unsupported or empty audio file." });
    }
    if (room.musicPlaylist?.length >= 10) {
      return res.status(400).json({ ok: false, message: "Room playlist can contain up to 10 songs." });
    }

    let originalName = "Room Song";
    try { originalName = clean(decodeURIComponent(String(req.headers["x-song-name"] || "")), 80) || originalName; } catch {}
    const songId = "music_" + crypto.randomBytes(12).toString("hex");
    const fileName = songId + extension;
    try {
      fs.writeFileSync(path.join(ROOM_MUSIC_DIR, fileName), req.body, { flag: "wx" });
    } catch (error) {
      console.error("Room music upload error:", error.message);
      return res.status(500).json({ ok: false, message: "Song upload failed." });
    }

    const song = {
      id: songId, name: originalName, url: "/uploads/music/" + fileName,
      mime, addedBy: String(user.id), addedByName: user.name || "Room Admin",
      addedAt: Date.now()
    };
    room.musicPlaylist ||= [];
    room.musicPlaylist.push(song);
    updateRoom(room);
    io.to(room.id).emit("room-music-playlist", room.musicPlaylist);
    return res.json({ ok: true, song, message: "Song added to room playlist." });
  }
);

function isMember(room, socket) {
  return Boolean(room && room.members.has(socket.id));
}

function findGift(giftId) {
  return getEffectiveGifts().find(gift =>
    gift.id === String(giftId) ||
    gift.name.toLowerCase() === String(giftId).toLowerCase()
  );
}

function getMembers(room) {
  return [...room.members].map(socketId => {
    const user = online.get(socketId);
    if (!user) return null;

    const profile = db.profiles[user.id] || {};
    cleanExpiredRocketRewards(profile);
    cleanExpiredVehicleItems(profile);
    if (user.frame !== (profile.frame || "frame_free")) {
      user.frame = profile.frame || "frame_free";
    }

    const svipUntil = Number(profile.svipUntil) || 0;
    const svipActive = svipUntil > Date.now();

    const seatIndex = room.seats.findIndex(
      seat => seat && seat.socketId === socketId
    );

    return {
      id: user.id,
      userId: user.id,
      displayId: String(user.id) === "100002" && db.appSettings?.ownerPrivacy?.hideOwnerProfileId === true
        ? "Huka User"
        : (profile.customId && Number(profile.customId.expiresAt || 0) > Date.now()
          ? String(profile.customId.value || "")
          : (String(user.id) === "100002" ? "100" : String(user.id))),
      equippedLevelTheme: Number(profile.equippedLevelTheme) || 0,
      equippedLevelVehicle: Number(profile.equippedLevelVehicle) || 0,
      equippedLevelEntrance: Number(profile.equippedLevelEntrance) || 0,
      equippedLevelChatBubble: Number(profile.equippedLevelChatBubble) || 0,
      equippedLevelNameplate: Number(profile.equippedLevelNameplate) || 0,
      equippedVehicle: (() => {
        const vehicleId = String(profile.equippedCosmetics?.vehicle || "");
        const vehicle = BAG_ITEMS.find(item => item.id === vehicleId && item.category === "vehicle");
        return vehicle ? { id: vehicle.id, name: vehicle.name, icon: vehicle.icon, assetUrl: vehicle.assetUrl || "" } : null;
      })(),
      level100Legend: Number(profile.level) >= 100,
      name: user.name,
      avatar: profile.avatar || user.avatar || "",
      level: user.level || 1,

      frame: user.frame || "frame_free",
      frameData: (()=>{const grant=(profile.ownerGrantedRewards||[]).find(x=>x.rewardId===String(user.frame||profile.frame||"")&&x.type==="frame"&&(!Number(x.expiresAt)||Number(x.expiresAt)>Date.now()));return grant?{id:grant.rewardId,name:grant.name,gradient:"linear-gradient(135deg,#f6d365,#a855f7)",imageUrl:grant.assetUrl,assetFormat:grant.assetFormat||""}:getFrameDesign(user.frame||"frame_free");})(),
      equippedOwnerEntry: (()=>{const id=String(profile.equippedCosmetics?.entryEffect||"");return (profile.ownerGrantedRewards||[]).find(x=>x.rewardId===id&&x.type==="entry"&&(!Number(x.expiresAt)||Number(x.expiresAt)>Date.now()))||null;})(),

      svipLevel: svipActive
        ? Number(profile.svipLevel) || 1
        : 0,

      svipUntil: svipUntil,

      socketId,
      seat: seatIndex === -1 ? null : seatIndex + 1,
      micOn: room.micStates.get(socketId) !== false,
      isOwner: String(room.ownerId) === String(user.id) || String(user.id) === "100002",
      isAdmin: room.admins.has(user.id),
      staffRole: String(user.id) === "100002" ? "owner" : (db.staffRoles?.[String(user.id)]?.active !== false ? (db.staffRoles?.[String(user.id)]?.role || "") : ""),
      isCoinSeller: db.coinSellers?.[String(user.id)]?.active === true
    };
  }).filter(Boolean);
}

function getRanking(room) {
  return [...room.giftRanking.values()]
    .sort((a, b) => b.coins - a.coins)
    .slice(0, 20);
}

// ROCKET EVENT RANKING
function getRocketRanking(room) {
  return [...(room.rocketRanking || new Map()).values()]
    .sort((a, b) => b.points - a.points)
    .slice(0, 20);
}
// PAY ROCKET REWARDS ONCE PER LEVEL USING THE LAUNCH-TIME SNAPSHOT
const ROCKET_REWARD_TABLE = {
  1: { coins: [62500, 42500, 30500], exp: 20000, frame: "frame_blue", entry: "entryEffect_4" },
  2: { coins: [150000, 120000, 80000], exp: 50000, frame: "frame_11", entry: "entryEffect_7" },
  3: { coins: [230000, 160000, 100000], exp: 90000, frame: "frame_21", entry: "entryEffect_3" },
  4: { coins: [350000, 220000, 130000], exp: 150000, frame: "frame_10", entry: "entryEffect_5" },
  5: { coins: [500000, 380000, 240000], exp: 250000, frame: "frame_08", entry: "entryEffect_10" }
};

function scheduleRocketRewards(room, level) {
  room.rocketRewardedLevels ||= new Set();
  level = Math.max(1, Math.min(5, Number(level) || 1));
  if (room.rocketRewardedLevels.has(level)) return;

  const levelReward = ROCKET_REWARD_TABLE[level];
  const rankingSnapshot = getRocketRanking(room).slice(0, 3);
  const topIds = new Set(rankingSnapshot.map(item => String(item.userId)));
  const participantIds = [...new Set(
    getMembers(room).map(member => String(member.userId || member.id))
  )];
  const rewards = [];

  rankingSnapshot.forEach((winner, index) => {
    const userId = String(winner.userId);
    if (!db.profiles[userId]) return;
    rewards.push({
      userId,
      name: winner.name || "User",
      amount: levelReward.coins[index],
      rank: index + 1,
      exp: levelReward.exp,
      frameId: index < 2 ? levelReward.frame : "",
      entryId: index === 0 ? levelReward.entry : ""
    });
  });

  participantIds.forEach(userId => {
    if (topIds.has(userId) || !db.profiles[userId]) return;
    rewards.push({
      userId,
      name: db.profiles[userId].name || "User",
      amount: Math.floor(Math.random() * 9901) + 100,
      rank: 0,
      exp: 0,
      frameId: "",
      entryId: ""
    });
  });

  room.rocketRewardedLevels.add(level);
  updateRoom(room);

  setTimeout(() => {
    const paid = [];
    rewards.forEach(reward => {
      const profile = db.profiles[reward.userId];
      if (!profile) return;

      profile.coins = (Number(profile.coins) || 0) + reward.amount;
      if (reward.exp > 0) {
        profile.totalExperience = (Number(profile.totalExperience) || 0) + reward.exp;
        updateLevel(profile);
      }

      if (reward.frameId) grantTemporaryRocketItem(profile, reward.frameId);
      if (reward.entryId) grantTemporaryRocketItem(profile, reward.entryId);

      addWalletHistory(profile, "rocket_reward", reward.amount,
        reward.rank
          ? `Rocket Lv.${level} Top ${reward.rank} reward`
          : `Rocket Lv.${level} participation reward`);

      for (const [socketId, onlineUser] of online.entries()) {
        if (String(onlineUser.id) !== reward.userId) continue;
        if (reward.frameId && !profile.ownedFrames?.includes(reward.frameId)) {
          onlineUser.frame = reward.frameId;
          profile.frame = reward.frameId;
        }
        onlineUser.level = Number(profile.level) || 1;
        io.to(socketId).emit("profile-update", {
          id: reward.userId,
          coins: profile.coins,
          level: profile.level,
          totalExperience: profile.totalExperience
        });
      }

      paid.push({
        userId: reward.userId,
        name: reward.name,
        amount: reward.amount,
        rank: reward.rank,
        exp: reward.exp,
        frameId: reward.frameId,
        entryId: reward.entryId
      });
    });
    saveDB();
    io.to(room.id).emit("rocket-rewards", { level, rewards: paid });
    updateRoom(room);
  }, 3000);
}

function getRoomList() {
  const hideOwnerRoom = db.appSettings?.ownerPrivacy?.hideOwnerRoomFromPublic === true;
  // Merge persisted rooms with live state so empty rooms remain visible.
  const roomMap = new Map();
  for (const [id, saved] of Object.entries(db.rooms || {})) {
    if (!saved || typeof saved !== "object") continue;
    const roomId = String(saved.id || id);
    roomMap.set(roomId, {
      id: roomId, name: saved.name || "Huka Room", dp: saved.dp || "",
      ownerName: saved.ownerName || saved.owner || "Room Host", ownerId: String(saved.ownerId || ""),
      members: { size: 0 }, seats: Array.isArray(saved.seats) ? saved.seats : [],
      seatCount: Number(saved.seatCount) || 9, settings: saved.settings || {}, locked: saved.locked === true
    });
  }
  for (const room of rooms.values()) {
    if (room) roomMap.set(String(room.id), room);
  }
  return [...roomMap.values()]
    .filter(room => !(hideOwnerRoom && String(room.ownerId) === "100002"))
    .map(room => {
      const ownerProfile = db.profiles?.[String(room.ownerId || "")] || {};
      const ownerName = String(
        ownerProfile.name || ownerProfile.username || ownerProfile.displayName ||
        room.ownerName || room.owner || "Room Host"
      );
      return {
        id: room.id, name: room.name, dp: room.dp || "",
        owner: ownerName, ownerName, ownerId: room.ownerId,
        members: Number(room.members?.size) || 0,
        seats: room.seats?.length || room.seatCount || 9,
        locked: room.settings?.locked || room.locked
      };
    });
}

function updateRooms() {
  io.emit("room-list", getRoomList());
}

function updateRoom(room) {
  if (!room) return;

  // BOUNTY HUNTER: UPDATE 5 SEAT TIMER
  updateBountyFiveSeatTimer(room);

  // SAVE ROOM DATA
  db.rooms ||= {};

  db.rooms[room.id] = {
    id: room.id,
    name: room.name,
    dp: room.dp || "",
    ownerId: room.ownerId,
    ownerName: room.ownerName,
    admins: [...room.admins],
    kickedUsers: room.kickedUsers || [],
    joinedHistory: room.joinedHistory || [],
    seats: room.seats,
    seatLocks: Array.isArray(room.seatLocks) ? room.seatLocks : [],
    bountyFiveSeatDate: room.bountyFiveSeatDate || getIndiaDate(),
    bountyFiveSeatRemainderMs: Number(room.bountyFiveSeatRemainderMs) || 0,
    messages: room.messages || [],
    giftRanking: [...room.giftRanking],
     
     // ROCKET EVENT SAVE
    rocketRanking: [...room.rocketRanking],
    rocketPoints: Number(room.rocketPoints) || 0,
    rocketLaunchedLevel: Number(room.rocketLaunchedLevel) || 0,
    rocketRewardedLevels: [...(room.rocketRewardedLevels || new Set())],
    musicPlaylist: room.musicPlaylist || [],
    musicState: room.musicState || { status: "stopped", songId: "", currentTime: 0 },
    onlineMusicState: room.onlineMusicState || { status: "stopped", videoId: "", currentTime: 0 },
    social: room.social || { packets: [], micPk: null, pk: null, effect: { background: "", entry: "none", gift: "none" }, pkHistory: [] },
     
    settings: room.settings,
    staffModeration: room.staffModeration || { locked: false },
    createdAt: room.createdAt
  };

  saveDB();

  const members = getMembers(room);
  const roomAdmins = [...new Set([String(room.ownerId), ...[...room.admins].map(String)])].map(id => {
    const profile = db.profiles[id] || {};
    return {
      userId: id,
      name: id === String(room.ownerId) ? (room.ownerName || profile.name || "Room Owner") : (profile.name || "User"),
      avatar: profile.avatar || "",
      isOwner: id === String(room.ownerId)
    };
  });

  io.to(room.id).emit("members-update", {
    members,
    seats: room.seats,
    roomAdmins,
    kickedUsers: room.kickedUsers || [],
    joinedHistory: room.joinedHistory || [],
    room
  });

  io.to(room.id).emit("room-update", {
    id: room.id,
    name: room.name,
    dp: room.dp || "",
    owner: room.ownerName,
    ownerName: room.ownerName,
    ownerId: room.ownerId,
    description: room.settings.description,
    seats: room.seats,
    settings: room.settings
  });

  io.to(room.id).emit("seats-update", room.seats);

  io.to(room.id).emit("room-settings-update", {
    name: room.name,
    description: room.settings.description,
    seats: room.seats.length,
    locked: room.settings.locked,
    allowYoutube: room.settings.allowYoutube,
    dp: room.dp || ""
  });

  io.to(room.id).emit("gift-ranking", getRanking(room));
  io.to(room.id).emit("rocket-ranking", getRocketRanking(room));
  io.to(room.id).emit("room-music-playlist", room.musicPlaylist || []);
  io.to(room.id).emit("room-music-state", room.musicState || { status: "stopped", songId: "", currentTime: 0 });
  io.to(room.id).emit("room-online-music-state", room.onlineMusicState || { status: "stopped", videoId: "", currentTime: 0 });
   
  for (const socketId of room.members) {
    const memberSocket = io.sockets.sockets.get(socketId);
    const member = online.get(socketId);

    if (memberSocket && member) {
      memberSocket.emit("admin-status", {
        isAdmin: isAdmin(room, member)
      });
    }
  }

  updateRooms();
}

function removeFromSeat(room, socketId) {
  room.seats = room.seats.map(seat =>
    seat && seat.socketId === socketId ? null : seat
  );
}

function completeTask(userId, taskId) {
  const profile = db.profiles[userId];
  const task = ROOM_TASKS.find(item => item.id === taskId);

  if (!profile || !task) return;

  profile.taskProgress ||= {};
  profile.claimedTasks ||= [];

  if (profile.claimedTasks.includes(taskId)) return;

  profile.taskProgress[taskId] = true;
}

function claimTask(userId, taskId) {
  const profile = db.profiles[userId];
  const task = ROOM_TASKS.find(item => item.id === taskId);

  if (!profile || !task) {
    return {
      ok: false,
      message: "Task not found"
    };
  }

  profile.taskProgress ||= {};
  profile.claimedTasks ||= [];

  if (!profile.taskProgress[taskId]) {
    return {
      ok: false,
      message: "Complete the task first"
    };
  }

  if (profile.claimedTasks.includes(taskId)) {
    return {
      ok: false,
      message: "Reward already claimed"
    };
  }

  profile.claimedTasks.push(taskId);
  profile.coins += task.reward;

  saveDB();

  return {
    ok: true,
    reward: task.reward,
    coins: profile.coins
  };
}

function leaveRoom(socket) {
  const roomId = socket.data.roomId;
  if (!roomId) return;

  const room = rooms.get(roomId);
  const user = getUser(socket);

  // FAMILY WEEKLY RANKING: SAVE MIC TIME WHEN LEAVING OR DISCONNECTING
  if (socket.data.familyWeeklyMicStartedAt && user) {
    const familyMinutes = Math.floor((Date.now() - socket.data.familyWeeklyMicStartedAt) / 60000);
    if (familyMinutes > 0) addFamilyWeeklyPoints(user.id, "voice", familyMinutes);
  }
  delete socket.data.familyWeeklyMicStartedAt;
   
  // BOUNTY HUNTER: ROOM TIME TRACKING
  const bountyStart = socket.data.bountyJoinedAt;
  const bountyProfile = getProfile(socket);

  if (bountyStart && bountyProfile) {
    const minutes = Math.floor((Date.now() - bountyStart) / 60000);

    if (minutes > 0) {
      addBountyProgress(bountyProfile, "roomMinutes", minutes);
      saveDB();
    }
  }

  delete socket.data.bountyJoinedAt;
  delete socket.data.bountyRoomId;
   
// BOUNTY HUNTER: SAVE MIC TIME ON ROOM LEAVE
const micStart = socket.data.bountyMicStartedAt;
const micProfile = getProfile(socket);

if (micStart && micProfile) {
  const micMinutes = Math.floor(
    (Date.now() - micStart) / 60000
  );

  if (micMinutes > 0) {
    addBountyProgress(micProfile, "micMinutes", micMinutes);
    saveDB();
  }
}

delete socket.data.bountyMicStartedAt;
   
// BOUNTY HUNTER: SAVE SEAT TIME ON ROOM LEAVE
const seatStart = socket.data.bountySeatStartedAt;
const seatProfile = getProfile(socket);

if (seatStart && seatProfile) {
  const seatMinutes = Math.floor(
    (Date.now() - seatStart) / 60000
  );

  if (seatMinutes > 0) {
    addBountyProgress(seatProfile, "seatMinutes", seatMinutes);
    saveDB();
  }
}

delete socket.data.bountySeatStartedAt;
delete socket.data.bountySeatRoomId;
   
  // STOP CP PARTNER VOICE SESSION
  stopCPVoiceSession(roomId, user?.id);
   
  if (room) {
    room.members.delete(socket.id);
    room.micStates.delete(socket.id);

    removeFromSeat(room, socket.id);
     
    updateBountyFiveSeatTimer(room);
     
    socket.to(roomId).emit("system-message", {
      message: `${user?.name || "User"} left the room.`
    });

    socket.to(roomId).emit("voice-peer-left", {
      socketId: socket.id
    });

    socket.leave(roomId);

    updateRoom(room);
 }
   
  socket.data.roomId = null;
}

/* =========================================
   SOCKET CONNECTION
========================================= */

io.on("connection", socket => {
  socket.data.connectedAt = Date.now();
  socket.data.roomId = null;
  socket.data.userId = null;

  /* =======================================
     REGISTER
  ======================================= */

  socket.on("register", async (data, callback) => {
    const requestedName=clean(data?.name,20)||"Huka User";
    let decoded;
    try{
      if(!firebaseReady||!data?.idToken)return reply(callback,{ok:false,error:"Please login with Google first."});
      decoded=await admin.auth().verifyIdToken(String(data.idToken));
    }catch(error){return reply(callback,{ok:false,error:"Google session expired. Please login again."});}
    const googleUid=String(decoded.uid||"");
    db.googleAccounts||={};
    let id=String(db.googleAccounts[googleUid]||"");
    let profile=id?db.profiles[id]:null;

    // A saved UID mapping is authoritative. Never silently allocate a second
    // Huka ID when its profile is missing or the mapping is inconsistent.
    if(id && !profile){
      recordSecurityEvent({type:"security_alert",source:"google",action:"broken_google_account_mapping",details:"Saved Google UID mapping points to a missing Huka profile"});
      saveDB();
      return reply(callback,{ok:false,error:"Your existing Huka ID mapping needs recovery. No new ID was created. Please contact Huka Support."});
    }

    const legacyMatches=Object.entries(db.profiles||{}).filter(([,p])=>String(p.googleUid||"")===googleUid);
    if(legacyMatches.length>1){
      recordSecurityEvent({type:"security_alert",source:"google",action:"duplicate_google_uid_profiles",details:"More than one Huka profile is linked to the same Google UID"});
      saveDB();
      return reply(callback,{ok:false,error:"Multiple Huka IDs are linked to this Google account. Login is paused to protect your data. Please contact Huka Support."});
    }
    if(legacyMatches.length===1){
      const legacyId=String(legacyMatches[0][0]);
      if(id && id!==legacyId){
        recordSecurityEvent({type:"security_alert",source:"google",action:"google_mapping_conflict",details:"Google UID mapping conflicts with the profile Google UID"});
        saveDB();
        return reply(callback,{ok:false,error:"Your Google account mapping has a conflict. No new ID was created. Please contact Huka Support."});
      }
      if(!id){id=legacyId;profile=legacyMatches[0][1];}
    }
    db.appSettings ||= {maintenanceMode:false,registrationEnabled:true};
    if (db.appSettings.googleLoginEnabled === false) return reply(callback,{ok:false,error:"Google Login is temporarily disabled by Huka Owner."});
    if (db.appSettings.maintenanceMode === true && (!profile || String(profile.id || id) !== "100002")) {
      return reply(callback,{ok:false,error:"Huka Voice Chat is temporarily under maintenance. Please try again later."});
    }
    if (!profile && db.appSettings.registrationEnabled === false) {
      return reply(callback,{ok:false,error:"New account registration is temporarily disabled."});
    }
    let isNewUser=false;
    if(!profile){
      id=allocateSequentialId("profiles","nextUserId");isNewUser=true;
      profile={id,name:clean(decoded.name||requestedName,20)||requestedName,avatar:decoded.picture||"/assets/huka-default-dp.svg",bio:"",country:"",gender:"",coins:WELCOME_REWARD_COINS,diamonds:0,level:1,totalGifts:0,totalExperience:0,claimedLevelRewards:[],levelRewardItems:[],walletHistory:[],svipUntil:0,medals:[],familyId:"",redeemedKeys:[],feedback:[],frame:"frame_free",ownedFrames:["frame_free"],bagItems:[],equippedCosmetics:{vehicle:"",chatBubble:"",profileCard:"",rgbName:"",entryEffect:"",micEffect:"",nameDecoration:"",specialEffect:""},following:[],taskProgress:{},claimedTasks:[],dailyRewardDate:"",createdAt:Date.now(),googleUid,googleEmail:String(decoded.email||"").toLowerCase()};
      db.profiles[id]=profile;
    }else{
      if(profile.googleUid&&String(profile.googleUid)!==googleUid)return reply(callback,{ok:false,error:"This Huka ID belongs to a different Google account."});
      profile.googleUid=googleUid;profile.googleEmail=String(decoded.email||profile.googleEmail||"").toLowerCase();
      if(!profile.name)profile.name=requestedName;
    }
    db.googleAccounts[googleUid]=id;
    // Enforce Owner/Staff moderation before opening a user session.
    if (profile.moderation?.blocked === true && (!Number(profile.moderation.blockedUntil) || Number(profile.moderation.blockedUntil) > Date.now())) {
      return reply(callback, { ok:false, error:"This Huka account is blocked until " + (profile.moderation.blockedUntil ? new Date(profile.moderation.blockedUntil).toLocaleString() : "further notice") + ". Contact Huka Support." });
    } else if (profile.moderation?.blocked === true) {
      profile.moderation.blocked = false;
      profile.moderation.unblockedAt = Date.now();
      profile.moderation.unblockedBy = "automatic_expiry";
      saveDB();
    }
    // Keep 100001 as the stable internal key; show 100 as the owner's public Huka ID.
    profile.displayId = id === "100002" ? "100" : id;
    profile.coins=Number(profile.coins)||0;profile.diamonds=Number(profile.diamonds)||0;
    profile.ownedFrames||=["frame_free"];profile.bagItems||=[];
    profile.equippedCosmetics||={vehicle:"",chatBubble:"",profileCard:"",rgbName:"",entryEffect:"",micEffect:"",nameDecoration:"",specialEffect:""};
    profile.following||=[];profile.taskProgress||={};profile.claimedTasks||=[];profile.dailyRewardDate||="";
    profile.totalExperience=Number(profile.totalExperience)||0;profile.claimedLevelRewards||=[];profile.levelRewardItems||=[];profile.walletHistory||=[];
    profile.svipUntil=Number(profile.svipUntil)||0;profile.medals||=[];profile.familyId||="";profile.redeemedKeys||=[];profile.feedback||=[];
    if(!profile.avatar||profile.avatar==="/assets/default-avatar.png")profile.avatar="/assets/huka-default-dp.svg";
    socket.data.googleUid=googleUid;socket.data.userId=id;
    const user={id,displayId:profile.displayId||id,name:profile.name,avatar:profile.avatar||"/assets/huka-default-dp.svg",coins:Number(profile.coins)||0,diamonds:Number(profile.diamonds)||0,level:Number(profile.level)||1,frame:profile.frame||"frame_free"};
    recordUserActivity(id,{type:"login",action:"google_login",details:"Google account login successful"});
    profile.frame||="frame_free";online.set(socket.id,user);recordSecurityEvent({type:"login",source:"google",action:"google_login_success",profileId:String(profile.displayId||id),userName:String(profile.name||"Huka User"),details:"Google account login successful"});saveDB();
    reply(callback,{ok:true,isNewUser,welcomeReward:isNewUser?WELCOME_REWARD_COINS:0,user});io.emit("online-count",getPublicOnlineCount());
  });

// Direct client-side Google linking is disabled. Use Owner-verified account linking.
socket.on("link-google-account", (data, callback) => {
  return reply(callback, {
    ok: false,
    message: "Google linking requires Owner verification to protect existing Huka IDs."
  });
});
   
// =====================================
// GET LEVEL PROGRESS
// =====================================

socket.on("get-level-progress", callback => {
  const user = getUser(socket);

  if (!user) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const profile = db.profiles[user.id];

  if (!profile) {
    return reply(callback, {
      ok: false,
      message: "Profile not found"
    });
  }

  const progress = getLevelProgress(profile);

  saveDB();

  reply(callback, {
    ok: true,
    level: progress.level,
    xp: progress.totalXP,
    currentXP: progress.currentXP,
    requiredXP: progress.requiredXP,
    xpToNextLevel: Math.max(
      0,
      progress.requiredXP - progress.currentXP
    )
  });
});
   
/* =======================================
     PROFILE
======================================= */

socket.on("get-profile", (data, callback) => {
  const user = getUser(socket);

  if (!user) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const targetId = clean(data?.userId, 20);
  const profile = db.profiles[targetId || user.id];

  if (!profile) {
    return reply(callback, {
      ok: false,
      message: "Profile not found"
    });
  }

  // =====================================
  // VISITORS TRACKING SYSTEM
  // =====================================

  profile.visitors ||= [];

  const targetProfileId = String(profile.id || targetId || user.id);
  const viewerProfile = db.profiles[user.id];

  // Apni profile dekhne par visit count nahi badhega
  if (String(user.id) !== targetProfileId && viewerProfile) {

    let visitor = profile.visitors.find(v =>
      String(v.userId) === String(user.id)
    );

    if (visitor) {
      // Purane visitor ka count badhao
      visitor.count = Number(visitor.count || 0) + 1;
      visitor.lastSeenAt = Date.now();
    } else {
      // Naya visitor add karo
      visitor = {
        userId: String(user.id),
        name: viewerProfile.name || user.name || "User",
        avatar: viewerProfile.avatar || user.avatar || "",
        anonymous: String(user.id) === "100002" && db.appSettings?.ownerPrivacy?.anonymousProfileVisits === true,
        count: 1,
        lastSeenAt: Date.now()
      };

      profile.visitors.push(visitor);
    }

    // Visitor ka latest naam aur DP update karo
    visitor.name = viewerProfile.name || user.name || "User";
    visitor.avatar = viewerProfile.avatar || user.avatar || "";
    visitor.anonymous = String(user.id) === "100002" && db.appSettings?.ownerPrivacy?.anonymousProfileVisits === true;
    
    saveDB();
  }

  const result = { ...profile };
  const activeOwnerFrameId = String(profile.frame || "");
  result.equippedOwnerFrame = (profile.ownerGrantedRewards || []).find(x =>
    x.rewardId === activeOwnerFrameId && x.type === "frame" &&
    (!Number(x.expiresAt) || Number(x.expiresAt) > Date.now())
  ) || null;
  const activeOwnerEntryId = String(profile.equippedCosmetics?.entryEffect || "");
  result.equippedOwnerEntry = (profile.ownerGrantedRewards || []).find(x =>
    x.rewardId === activeOwnerEntryId && x.type === "entry" &&
    (!Number(x.expiresAt) || Number(x.expiresAt) > Date.now())
  ) || null;
  // Public ID is display-only; lookups and permissions continue using internal IDs.
  const activeCustomId = profile.customId && Number(profile.customId.expiresAt || 0) > Date.now() ? String(profile.customId.value || "") : "";
  if (profile.customId && !activeCustomId) { profile.customId = null; saveDB(); }
  result.displayId = String(profile.id || targetId || user.id) === "100002" && db.appSettings?.ownerPrivacy?.hideOwnerProfileId === true ? "Huka User" : (activeCustomId || (String(profile.id || targetId || user.id) === "100002" ? "100" : String(profile.id || targetId || user.id)));
  result.customId = activeCustomId ? { value:activeCustomId, expiresAt:Number(profile.customId.expiresAt), level:Number(profile.customId.level) } : null;
  result.claimedCustomIdRewards = Array.isArray(profile.claimedCustomIdRewards) ? profile.claimedCustomIdRewards : [];
  result.staffRole = String(profile.id || targetId || user.id) === "100002"
    ? "owner"
    : (db.staffRoles?.[String(profile.id || targetId || user.id)]?.active !== false
        ? (db.staffRoles?.[String(profile.id || targetId || user.id)]?.role || "")
        : "");
  result.isCoinSeller = db.coinSellers?.[String(profile.id || targetId || user.id)]?.active === true;

  // FOLLOWERS AND FOLLOWING COUNTS
  result.following ||= [];

  result.followingCount = result.following.length;

// FOLLOWING FULL USER DETAILS
const followingList = result.following
  .map(item => {
    const followingId = String(
      typeof item === "object"
        ? item.userId || item.id
        : item
    );

    const followingProfile = db.profiles[followingId];

    if (!followingProfile) return null;

    return {
      userId: followingId,
      name: followingProfile.name || "User",
      avatar: followingProfile.avatar || ""
    };
  })
  .filter(Boolean);

result.following = followingList;
   
  const followersList = Object.values(db.profiles)
  .filter(p =>
    Array.isArray(p.following) &&
    p.following.map(String).includes(targetProfileId)
  )
  .map(p => ({
    userId: String(p.id),
    name: p.name || "User",
    avatar: p.avatar || ""
  }));

result.followersCount = followersList.length;

result.followers = String(user.id) === targetProfileId
  ? followersList
  : [];

  result.isFollowing = Boolean(
    viewerProfile &&
    Array.isArray(viewerProfile.following) &&
    viewerProfile.following.map(String).includes(targetProfileId)
  );

  // VISITORS COUNT AND LIST
  result.visitorsCount = profile.visitors.length;

  // Visitors ki list sirf apni profile ke owner ko milegi
  result.visitors = String(user.id) === targetProfileId
    ? profile.visitors.map(visitor => visitor.anonymous === true
        ? { userId:"", name:"Huka User", avatar:"", count:Number(visitor.count)||1, lastSeenAt:Number(visitor.lastSeenAt)||0, anonymous:true }
        : visitor)
    : [];

  result.levelProgress = getLevelProgress(profile);
  // Public CP summary for the room mini-profile (only partner's public DP/name).
  const cpPartnerId = String(profile.cpPartnerId || "");
  const cpPartnerProfile = cpPartnerId ? db.profiles[cpPartnerId] : null;
  result.cpPartner = cpPartnerProfile && String(cpPartnerProfile.cpPartnerId || "") === String(profile.id || targetId)
    ? { id: cpPartnerId, name: cpPartnerProfile.name || "CP Partner", avatar: cpPartnerProfile.avatar || "" }
    : null;
  result.cpLevel = getCPProgress(profile).level;

  result.levelRewards = Array.from({ length: 100 }, (_, index) => {
    const level = index + 1;

    const claimed =
      Array.isArray(profile.claimedLevelRewards) &&
      profile.claimedLevelRewards.includes(level);

    return {
      level,
      coins: level < 2 ? 0 : level * 50000,
      name: level === 1
        ? "Starter Badge"
        : LEVEL_SPECIAL_REWARDS[level - 2],
      owned: level === 1 || claimed
    };
  });

  // Do not expose private information.
  delete result.taskProgress;
  delete result.walletHistory;
  delete result.feedback;
  delete result.redeemedKeys;

  reply(callback, {
    ok: true,
    profile: result
  });
});
   
  /* =====================================
     BLOCKED USERS SYSTEM
  ===================================== */

  // BLOCK USER
  socket.on("block-user", (data, callback) => {
    const user = getUser(socket);

    if (!user) {
      return reply(callback, {
        ok: false,
        message: "Register first"
      });
    }

    const targetId = clean(data?.userId, 20);

    if (!targetId || targetId === String(user.id)) {
      return reply(callback, {
        ok: false,
        message: "Invalid user"
      });
    }

    if (!db.profiles[targetId]) {
      return reply(callback, {
        ok: false,
        message: "User not found"
      });
    }

    db.blockedUsers ||= {};
    db.blockedUsers[user.id] ||= [];

    if (!db.blockedUsers[user.id].map(String).includes(targetId)) {
      db.blockedUsers[user.id].push(targetId);
    }

    saveDB();

    reply(callback, {
      ok: true,
      message: "User blocked successfully"
    });
  });


  // GET BLOCKED USERS
  socket.on("get-blocked-users", (data, callback) => {
    const user = getUser(socket);

    if (!user) {
      return reply(callback, {
        ok: false,
        message: "Register first"
      });
    }

    db.blockedUsers ||= {};

    const blockedIds = db.blockedUsers[user.id] || [];

    const blockedList = blockedIds
      .map(id => {
        const profile = db.profiles[String(id)];

        if (!profile) return null;

        return {
          userId: String(profile.id),
          name: profile.name || "User",
          avatar: profile.avatar || ""
        };
      })
      .filter(Boolean);

    reply(callback, {
      ok: true,
      users: blockedList
    });
  });


  // UNBLOCK USER
  socket.on("unblock-user", (data, callback) => {
    const user = getUser(socket);

    if (!user) {
      return reply(callback, {
        ok: false,
        message: "Register first"
      });
    }

    const targetId = clean(data?.userId, 20);

    db.blockedUsers ||= {};
    db.blockedUsers[user.id] ||= [];

    db.blockedUsers[user.id] =
      db.blockedUsers[user.id].filter(
        id => String(id) !== targetId
      );

    saveDB();

    reply(callback, {
      ok: true,
      message: "User unblocked successfully"
    });
  });
   
  socket.on("equip-level-reward", (data, callback) => {
    const user = getUser(socket);
    if (!user) return reply(callback, {ok:false,message:"Register first."});
    const target = db.profiles[user.id];
    if (!target) return reply(callback, {ok:false,message:"Profile not found."});
    const kind = String(data?.kind || "");
    const rewardLevel = Number(data?.level);
    const themes = {5:{name:"Aurora Theme",a:"#087d79",b:"#003b43"},15:{name:"Starlight Theme",a:"#314b9e",b:"#071c55"},25:{name:"Cosmic Theme",a:"#245cb1",b:"#071b4c"},35:{name:"Mystic Garden",a:"#087d91",b:"#073c4a"},45:{name:"Golden Sky",a:"#98712b",b:"#302044"},55:{name:"Purple Galaxy",a:"#713d9b",b:"#1d1748"},65:{name:"Ocean Dream",a:"#087c9d",b:"#06334e"},75:{name:"Royal Night",a:"#674aa5",b:"#17163f"},85:{name:"Emerald World",a:"#14795d",b:"#092e38"},95:{name:"Celestial Theme",a:"#4c70b7",b:"#101c4b"}};
    const vehicles = {25:"Speed Bike",35:"Desert Buggy",45:"Sky Cruiser",55:"Royal Racer",65:"Emerald Rider",75:"Night Runner",85:"Golden Champion",95:"Galaxy Rover"};
    const entrances = {1:"Bronze Glow",10:"Emerald Trail",20:"Ocean Wave",30:"Royal Violet",40:"Rose Ember",50:"Golden Spark",60:"Emerald Crown",70:"Celestial Blue",80:"Royal Flame",90:"Diamond Light",100:"Legendary Aura"};
    const chatBubbles = {5:"Soft Glow",15:"Ocean Glass",25:"Violet Dream",35:"Rose Light",50:"Golden Wave",65:"Emerald Shine",80:"Diamond Ice",100:"Legendary Bubble"};
    const nameplates = {10:"Rookie Star",20:"Ocean Elite",30:"Royal Violet",40:"Rose Master",50:"Golden Legend",60:"Emerald King",70:"Celestial",80:"Royal Phoenix",90:"Diamond Lord",100:"Huka Legend"};
    const level = Number(getLevelProgress(target).level || 1);
    if (kind === "theme") {
      const reward = themes[rewardLevel];
      if (!reward || level < rewardLevel) return reply(callback,{ok:false,message:"Pehle required Level unlock karo."});
      target.equippedLevelTheme = rewardLevel;
    } else if (kind === "vehicle") {
      const reward = vehicles[rewardLevel];
      if (!reward || level < rewardLevel) return reply(callback,{ok:false,message:"Pehle required Level unlock karo."});
      target.equippedLevelVehicle = rewardLevel;
    } else if (kind === "entrance") {
      const reward = entrances[rewardLevel];
      if (!reward || level < rewardLevel) return reply(callback,{ok:false,message:"Pehle required Level unlock karo."});
      target.equippedLevelEntrance = rewardLevel;
    } else if (kind === "chatBubble") {
      if (!chatBubbles[rewardLevel] || level < rewardLevel) return reply(callback,{ok:false,message:"Pehle required Level unlock karo."});
      target.equippedLevelChatBubble = rewardLevel;
    } else if (kind === "nameplate") {
      if (!nameplates[rewardLevel] || level < rewardLevel) return reply(callback,{ok:false,message:"Pehle required Level unlock karo."});
      target.equippedLevelNameplate = rewardLevel;
    } else return reply(callback,{ok:false,message:"Invalid reward type."});
    saveDB();
    reply(callback,{ok:true,kind,level:rewardLevel,equippedLevelTheme:Number(target.equippedLevelTheme)||0,equippedLevelVehicle:Number(target.equippedLevelVehicle)||0,equippedLevelEntrance:Number(target.equippedLevelEntrance)||0,equippedLevelChatBubble:Number(target.equippedLevelChatBubble)||0,equippedLevelNameplate:Number(target.equippedLevelNameplate)||0});
    io.emit("profile-level-reward-update",{profileId:String(user.id),kind,level:rewardLevel});
    const activeRoom = getRoom(socket);
    if (activeRoom && isMember(activeRoom, socket)) updateRoom(activeRoom);
  });

  socket.on("claim-custom-id", (data, callback) => {
    const user = getUser(socket);
    if (!user) return reply(callback, {ok:false,message:"Register first."});
    const profile = db.profiles[user.id];
    if (!profile) return reply(callback, {ok:false,message:"Profile not found."});
    const milestone = Number(data?.level);
    const rewardDays = {8:10,16:20,24:30,32:40,40:50,48:60,56:70,64:80,72:90,80:100,88:120,96:150};
    const days = rewardDays[milestone];
    const currentLevel = Number(getLevelProgress(profile).level || 1);
    const customId = String(data?.customId || "").trim();
    if (!days || currentLevel < milestone) return reply(callback, {ok:false,message:"Pehle required Level unlock karo."});
    if (!/^\d{7}$/.test(customId) || customId.startsWith("0")) return reply(callback, {ok:false,message:"Custom ID exactly 7 digits ka hona chahiye aur 0 se start nahi ho sakta."});
    profile.claimedCustomIdRewards ||= [];
    if (profile.claimedCustomIdRewards.includes(milestone)) return reply(callback, {ok:false,message:"Is Level ka Custom ID reward pehle claim ho chuka hai."});
    const now = Date.now();
    const taken = Object.values(db.profiles).some(other => String(other.id) !== String(user.id) && other.customId && Number(other.customId.expiresAt || 0) > now && String(other.customId.value) === customId);
    if (taken) return reply(callback, {ok:false,message:"Ye Custom ID pehle se use ho raha hai. Dusra 7-digit ID chuno."});
    profile.customId = {value:customId,level:milestone,expiresAt:now+days*86400000};
    profile.claimedCustomIdRewards.push(milestone);
    saveDB();
    const response={value:customId,level:milestone,expiresAt:profile.customId.expiresAt};
    reply(callback,{ok:true,customId:response,displayId:customId,message:"Custom ID successfully active ho gaya."});
    io.emit("profile-custom-id-update",{profileId:String(user.id),displayId:customId});
  });

  socket.on("profile-update", (data, callback) => {
    const user = getUser(socket);

    if (!user) {
      return reply(callback, { ok: false });
    }

    const profile = db.profiles[user.id];

    if (data.name !== undefined) {
      profile.name = clean(data.name, 20) || profile.name;
      user.name = profile.name;
    }

    if (data.avatar !== undefined) {
      profile.avatar = clean(data.avatar, 500000) || "/assets/default-avatar.png";
      user.avatar = profile.avatar;
    }

    if (data.coverImage !== undefined) {
      const svipLevel = Number(profile.svipLevel || 0);
      const svipExpiry = Number(profile.svipUntil || 0);
      if (!(svipLevel >= 5 && svipLevel <= 11 && svipExpiry > Date.now())) {
        return reply(callback, {ok:false,message:"Profile Cover ke liye active SVIP 5 ya usse upar chahiye."});
      }
      const coverImage = String(data.coverImage || "");
      if (coverImage && (!coverImage.startsWith("data:image/jpeg;base64,") || coverImage.length > 500000)) {
        return reply(callback, {ok:false,message:"Cover image invalid hai ya size limit se badi hai."});
      }
      profile.coverImage = coverImage;
    }

    if (data.bio !== undefined) {
      profile.bio = clean(data.bio, 250);
    }

    if (data.country !== undefined) {
      const nextCountry = clean(data.country, 60);
      if (profile.country && nextCountry !== profile.country) return reply(callback, {ok:false,message:"Country can only be changed by Huka Owner."});
      if (!profile.country) profile.country = nextCountry;
    }
    if (data.gender !== undefined) {
      const gender = clean(data.gender, 20);
      if (!["Male", "Female", "Other", "Prefer not to say"].includes(gender)) return reply(callback, {ok:false,message:"Select a valid gender option."});
      if (profile.gender && gender !== profile.gender) return reply(callback, {ok:false,message:"Gender can only be changed by Huka Owner."});
      if (!profile.gender) profile.gender = gender;
    }
    if (data.age !== undefined) {
      const age = Number(data.age);
      if (!Number.isInteger(age) || age < 13 || age > 120) return reply(callback, {ok:false,message:"Enter a valid age."});
      if (profile.age !== undefined && profile.age !== null && profile.age !== "" && Number(profile.age) !== age) return reply(callback, {ok:false,message:"Age can only be changed by Huka Owner."});
      if (profile.age === undefined || profile.age === null || profile.age === "") profile.age = age;
    }

    saveDB();

    reply(callback, {
      ok: true,
      profile
    });

    socket.emit("profile-update", profile);
  });

/* =======================================
   FOLLOW / UNFOLLOW SYSTEM
======================================= */

socket.on("follow-user", (data, callback) => {
  if (getOwnerFeatureFlags().followSystem !== true) return reply(callback,{ok:false,message:"Follow system is temporarily disabled by Huka Owner."});

  const user = getUser(socket);
  const targetId = clean(data?.userId, 20);

  if (!user || !db.profiles[targetId] || targetId === user.id) {
    return reply(callback, {
      ok: false,
      message: "Invalid user"
    });
  }

  const profile = db.profiles[user.id];
  const targetProfile = db.profiles[targetId];

  profile.following ||= [];
  targetProfile.following ||= [];

  const alreadyFollowing = profile.following
    .map(String)
    .includes(String(targetId));

  if (alreadyFollowing) {
    profile.following = profile.following.filter(
      id => String(id) !== String(targetId)
    );
  } else {
    profile.following.push(String(targetId));
  }

  saveDB();

  const followingCount = profile.following.length;

  const followersCount = Object.values(db.profiles).filter(p =>
    Array.isArray(p.following) &&
    p.following.map(String).includes(String(targetId))
  ).length;

  const targetFollowingCount = targetProfile.following.length;

  const myFollowersCount = Object.values(db.profiles).filter(p =>
    Array.isArray(p.following) &&
    p.following.map(String).includes(String(user.id))
  ).length;

  reply(callback, {
    ok: true,
    following: !alreadyFollowing,
    followersCount,
    followingCount: targetFollowingCount
  });

  // LIVE PROFILE UPDATE
  io.emit("profile-follow-update", {
    profileId: String(targetId),
    followersCount,
    followingCount: targetFollowingCount
  });

  io.emit("profile-follow-update", {
    profileId: String(user.id),
    followersCount: myFollowersCount,
    followingCount
  });
});

  /* =======================================
     FRAMES / BAG
  ======================================= */

  socket.on("get-frames", callback => {
    const user = getUser(socket);
    const profile = getProfile(socket);

    if (!user || !profile) {
      return reply(callback, {
        ok: false,
        message: "Register first"
      });
    }

    reply(callback, {
      ok: true,
      frames: FRAMES,
      ownedFrames: profile.ownedFrames || ["frame_free"],
      activeFrame: profile.frame || "frame_free",
      coins: profile.coins
    });
  });

  socket.on("buy-frame", (data, callback) => {
    const user = getUser(socket);
    const profile = getProfile(socket);

    if (!user || !profile) {
      return reply(callback, { ok: false });
    }

    const frame = FRAMES.find(item => item.id === data?.frameId);

    if (!frame) {
      return reply(callback, {
        ok: false,
        message: "Frame not found"
      });
    }

    profile.ownedFrames ||= ["frame_free"];

    if (profile.ownedFrames.includes(frame.id)) {
      return reply(callback, {
        ok: false,
        message: "Frame already owned"
      });
    }

    if (profile.coins < frame.price) {
      return reply(callback, {
        ok: false,
        message: "Not enough coins"
      });
    }

    profile.coins -= frame.price;
    addWalletHistory(profile, "purchase", -frame.price, `Bought ${frame.name}`);
    profile.ownedFrames.push(frame.id);

    user.coins = profile.coins;

    saveDB();

    reply(callback, {
      ok: true,
      coins: profile.coins,
      ownedFrames: profile.ownedFrames
    });
  });

  socket.on("equip-frame", (data, callback) => {
    const user = getUser(socket);
    const profile = getProfile(socket);

    if (!user || !profile) {
      return reply(callback, { ok: false });
    }

    const frameId = clean(data?.frameId, 50);

    profile.ownedFrames ||= ["frame_free"];
    const frameItem = BAG_ITEMS.find(item => item.id === frameId && item.category === "frame");

    if (!frameItem || !isProfileItemOwned(profile, frameItem)) {
      return reply(callback, {
        ok: false,
        message: "You do not own this frame"
      });
    }

    profile.frame = frameId;
    user.frame = frameId;

    saveDB();

    const currentRoom = getRoom(socket);
    if (currentRoom) {
      updateRoom(currentRoom);
    }

    reply(callback, {
      ok: true,
      frame: frameId,
      frameData: getFrameDesign(frameId)
    });
  });
   
/* =========================================
   COMPLETE BAG SYSTEM
========================================= */

// GET BAG
socket.on("get-bag", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  profile.bagItems ||= [];
  profile.ownedFrames ||= ["frame_free"];
  profile.equippedCosmetics ||= {};
  cleanExpiredRocketRewards(profile);
  cleanExpiredVehicleItems(profile);
  cleanExpiredFrameItems(profile);
  saveDB();

  const now=Date.now();
  const granted=(profile.ownerGrantedRewards||[]).filter(x=>!Number(x.expiresAt)||Number(x.expiresAt)>now);

  const ownedItems = [
    ...profile.ownedFrames,
    ...profile.bagItems,
    ...Object.keys(profile.temporaryFrameItems || {}).filter(itemId => Number(profile.temporaryFrameItems[itemId]) > now),
    ...Object.keys(profile.temporaryVehicleItems || {}).filter(itemId => Number(profile.temporaryVehicleItems[itemId]) > now),
    ...granted.map(x=>x.rewardId),
    ...Object.keys(profile.temporaryRocketRewards || {})
      .filter(itemId => Number(profile.temporaryRocketRewards[itemId]) > Date.now())
  ];

  const customItems=granted.map(x=>({id:x.rewardId,name:x.name,category:x.type==="frame"?"frame":"entryEffect",price:0,icon:x.type==="frame"?"🖼️":"✨",assetUrl:x.assetUrl,assetFormat:x.assetFormat||"",ownerGranted:true,expiresAt:Number(x.expiresAt)||0}));
  const catalogItems=Object.values(db.ownerRewardCatalog||{}).filter(x=>x.enabled===true&&x.distribution==="paid").map(x=>({id:x.id,name:x.name,category:x.type==="frame"?"frame":"entryEffect",price:Number(x.priceCoins)||0,icon:x.type==="frame"?"🖼️":"✨",assetUrl:x.assetUrl,assetFormat:x.assetFormat||"",ownerCatalog:true,levelRequired:Number(x.levelRequired)||1,durationDays:Number(x.durationDays)||0,expiresAt:Number((profile.ownerGrantedRewards||[]).filter(r=>r.rewardId===x.id).sort((a,b)=>Number(b.grantedAt||0)-Number(a.grantedAt||0))[0]?.expiresAt)||0}));
  reply(callback, {
    ok: true,
    // Hide legacy generic frames and starter vehicles from the Store while preserving custom rewards and premium vehicles.
    items: [...BAG_ITEMS.filter(item => item.category !== "frame" && !(item.category === "vehicle" && Number(String(item.id).replace("vehicle_", "")) <= 51)),...customItems],
    ownerCatalogItems: catalogItems,
    categories: BAG_CATEGORIES,
    ownedItems: [...new Set(ownedItems)],
    temporaryItems: { ...profile.temporaryRocketRewards, ...profile.temporaryVehicleItems, ...profile.temporaryFrameItems },
    vehicleExpiries: { ...profile.temporaryVehicleItems },
    frameExpiries: { ...profile.temporaryFrameItems },
    equipped: {
      frame: profile.frame || "frame_free",
      ...profile.equippedCosmetics
    },
    coins: Number(profile.coins) || 0
  });
});

 
// BUY BAG ITEM
socket.on("buy-bag-item", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const itemId = clean(data?.itemId, 80);
  const item = BAG_ITEMS.find(x => x.id === itemId);
  const custom = db.ownerRewardCatalog?.[itemId];
  if (!item && custom && custom.enabled===true && custom.distribution==="paid") {
    const price=Math.floor(Number(custom.priceCoins)||0);
    profile.ownerGrantedRewards=Array.isArray(profile.ownerGrantedRewards)?profile.ownerGrantedRewards:[];
    if(profile.ownerGrantedRewards.some(x=>x.rewardId===itemId&&(!Number(x.expiresAt)||Number(x.expiresAt)>Date.now())))return reply(callback,{ok:false,message:"Item already owned."});
    if(price<1||!Number.isSafeInteger(price))return reply(callback,{ok:false,message:"Store item price is invalid."});
    const requiredLevel=Math.max(1,Number(custom.levelRequired)||1);
    if((Number(profile.level)||1)<requiredLevel)return reply(callback,{ok:false,message:"You need Level "+requiredLevel+" to buy this item."});
    if((Number(profile.coins)||0)<price)return reply(callback,{ok:false,message:"Not enough Coins."});
    profile.coins-=price;
    const purchasedAt=Date.now();
    const durationDays=Math.max(0,Number(custom.durationDays)||0);
    profile.ownerGrantedRewards.push({rewardId:itemId,name:custom.name,type:custom.type,assetUrl:custom.assetUrl,assetFormat:custom.assetFormat||"",levelRequired:custom.levelRequired,grantedAt:purchasedAt,expiresAt:durationDays>0?purchasedAt+durationDays*86400000:0,grantedBy:"store",reason:"Paid Store purchase"});
    profile.ownerGrantedRewards=profile.ownerGrantedRewards.slice(-100);
    addWalletHistory(profile,"purchase",-price,"Bought "+custom.name+" from Paid Store");
    user.coins=profile.coins;saveDB();socket.emit("profile-update",{id:user.id,coins:profile.coins});
    return reply(callback,{ok:true,message:custom.name+" purchased and added to My Bag.",item:{id:itemId,name:custom.name,category:custom.type==="frame"?"frame":"entryEffect",price,assetUrl:custom.assetUrl,assetFormat:custom.assetFormat||"",expiresAt:durationDays>0?purchasedAt+durationDays*86400000:0},coins:profile.coins});
  }
  if (!item) return reply(callback,{ok:false,message:"Item not found or unavailable."});

  profile.bagItems ||= [];
  profile.ownedFrames ||= ["frame_free"];

  const owned = isProfileItemOwned(profile, item);

  if (owned) {
    return reply(callback, {
      ok: false,
      message: "Item already owned"
    });
  }

  const price = Math.max(0, Number(item.price) || 0);

  if (profile.coins < price) {
    return reply(callback, {
      ok: false,
      message: "Not enough Coins"
    });
  }

  profile.coins -= price;

  if (item.category === "frame") {
    profile.temporaryFrameItems ||= {};
    profile.temporaryFrameItems[item.id] = Date.now() + 72 * 60 * 60 * 1000;
  } else if (item.category === "vehicle") {
    profile.temporaryVehicleItems ||= {};
    profile.temporaryVehicleItems[item.id] = Date.now() + 72 * 60 * 60 * 1000;
  } else {
    profile.bagItems.push(item.id);
  }

  addWalletHistory(
    profile,
    "purchase",
    -price,
    (item.category === "vehicle" || item.category === "frame") ? `Bought ${item.name} · 3 days` : `Bought ${item.name}`
  );

  user.coins = profile.coins;

  saveDB();

  socket.emit("profile-update", {
    id: user.id,
    coins: profile.coins
  });

  reply(callback, {
    ok: true,
    message: item.category === "vehicle" ? "Vehicle added to My Bag for 3 days." : item.category === "frame" ? "Frame added to My Dress for 3 days." : "Item added to Bag",
    item,
    expiresAt: item.category === "vehicle" ? profile.temporaryVehicleItems[item.id] : item.category === "frame" ? profile.temporaryFrameItems[item.id] : 0,
    coins: profile.coins
  });
});



// SEND FRAME TO ANOTHER HUKA USER (72-hour access)
socket.on("send-frame", (data, callback) => {
  const sender = getUser(socket);
  const senderProfile = getProfile(socket);
  if (!sender || !senderProfile) return reply(callback, {ok:false,message:"Register first."});
  const itemId = clean(data?.itemId, 80);
  const targetId = clean(data?.targetId, 40);
  const item = BAG_ITEMS.find(x => x.id === itemId && x.category === "frame");
  if (!item || !/^\\d{1,12}$/.test(targetId)) return reply(callback,{ok:false,message:"Frame or Huka ID is invalid."});
  if (String(sender.id) === targetId) return reply(callback,{ok:false,message:"Apne aap ko Frame send nahi kar sakte."});
  const recipientProfile = db.profiles?.[targetId];
  if (!recipientProfile) return reply(callback,{ok:false,message:"Huka ID nahi mila."});
  recipientProfile.temporaryFrameItems ||= {};
  const expiry = Date.now() + 72 * 60 * 60 * 1000;
  const price = Math.max(0, Number(item.price) || 0);
  if ((Number(senderProfile.coins) || 0) < price) return reply(callback,{ok:false,message:"Not enough Coins."});
  senderProfile.coins = (Number(senderProfile.coins) || 0) - price;
  sender.coins = senderProfile.coins;
  recipientProfile.temporaryFrameItems[itemId] = expiry;
  addWalletHistory(senderProfile,"frame-send",-price,"Sent " + item.name + " to Huka ID " + targetId + " · 3 days");
  addWalletHistory(recipientProfile,"frame-received",0,"Received " + item.name + " from Huka ID " + sender.id + " · 3 days");
  saveDB();
  socket.emit("profile-update",{id:sender.id,coins:senderProfile.coins});
  const recipientSocket = [...online.entries()].find(([,onlineUser]) => String(onlineUser.id) === targetId)?.[0];
  if (recipientSocket) io.to(recipientSocket).emit("profile-update",{id:targetId,coins:recipientProfile.coins});
  reply(callback,{ok:true,message:item.name + " sent to Huka ID " + targetId + " for 3 days.",coins:senderProfile.coins,expiresAt:expiry});
});

// SEND VEHICLE TO ANOTHER HUKA USER (72-hour access)
socket.on("send-vehicle", (data, callback) => {
  const sender = getUser(socket);
  const senderProfile = getProfile(socket);
  if (!sender || !senderProfile) return reply(callback, {ok:false,message:"Register first."});
  const itemId = clean(data?.itemId, 80);
  const targetId = clean(data?.targetId, 40);
  const item = BAG_ITEMS.find(x => x.id === itemId && x.category === "vehicle");
  if (!item || !/^\d{1,12}$/.test(targetId)) return reply(callback,{ok:false,message:"Vehicle or Huka ID is invalid."});
  if (String(sender.id) === targetId) return reply(callback,{ok:false,message:"Apne aap ko vehicle send nahi kar sakte."});
  const recipientProfile = db.profiles?.[targetId];
  if (!recipientProfile) return reply(callback,{ok:false,message:"Huka ID nahi mila."});
  const price = Math.max(0, Number(item.price) || 0);
  if ((Number(senderProfile.coins) || 0) < price) return reply(callback,{ok:false,message:"Not enough Coins."});
  senderProfile.coins = (Number(senderProfile.coins) || 0) - price;
  sender.coins = senderProfile.coins;
  recipientProfile.temporaryVehicleItems ||= {};
  recipientProfile.temporaryVehicleItems[itemId] = Date.now() + 72 * 60 * 60 * 1000;
  addWalletHistory(senderProfile,"vehicle-send",-price,`Sent ${item.name} to Huka ID ${targetId}`);
  addWalletHistory(recipientProfile,"vehicle-received",0,`Received ${item.name} from Huka ID ${sender.id} · 3 days`);
  saveDB();
  socket.emit("profile-update",{id:sender.id,coins:senderProfile.coins});
  const recipientSocket = [...online.entries()].find(([,onlineUser]) => String(onlineUser.id) === targetId)?.[0];
  if (recipientSocket) io.to(recipientSocket).emit("profile-update",{id:targetId,coins:recipientProfile.coins});
  reply(callback,{ok:true,message:`${item.name} sent to Huka ID ${targetId} for 3 days.`,coins:senderProfile.coins,expiresAt:recipientProfile.temporaryVehicleItems[itemId]});
});

// EQUIP BAG ITEM
socket.on("equip-bag-item", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const itemId = clean(data?.itemId, 120);
  const customGrant=(profile.ownerGrantedRewards||[]).find(x=>x.rewardId===itemId&&(!Number(x.expiresAt)||Number(x.expiresAt)>Date.now()));
  if(customGrant){
    const requiredLevel=Math.max(1,Number(customGrant.levelRequired)||1);
    if((Number(profile.level)||1)<requiredLevel)return reply(callback,{ok:false,message:"You need Level "+requiredLevel+" to equip this item."});
    profile.equippedCosmetics ||= {};
    if(customGrant.type==="frame"){profile.frame=itemId;user.frame=itemId;}
    else if(customGrant.type==="entry")profile.equippedCosmetics.entryEffect=itemId;
    else return reply(callback,{ok:false,message:"Unsupported reward type."});
    saveDB();const activeRoom=getRoom(socket);if(activeRoom)updateRoom(activeRoom);
    return reply(callback,{ok:true,message:"Owner reward equipped.",equipped:{frame:profile.frame||"frame_free",...profile.equippedCosmetics}});
  }
  const item = BAG_ITEMS.find(x => x.id === itemId);

  if (!item) {
    return reply(callback, {
      ok: false,
      message: "Item not found"
    });
  }

  profile.bagItems ||= [];
  profile.ownedFrames ||= ["frame_free"];
  profile.equippedCosmetics ||= {};
  cleanExpiredVehicleItems(profile);

  const owned = isProfileItemOwned(profile, item);

  if (!owned) {
    return reply(callback, {
      ok: false,
      message: "Buy this item first"
    });
  }

  if (item.category === "frame") {
    profile.frame = item.id;
    user.frame = item.id;
  } else {
    profile.equippedCosmetics[item.category] = item.id;
  }

  saveDB();

  const room = getRoom(socket);

  if (room) {
    updateRoom(room);
  }

  reply(callback, {
    ok: true,
    message: "Item equipped",
    equipped: {
      frame: profile.frame || "frame_free",
      ...profile.equippedCosmetics
    }
  });
});


// UNEQUIP BAG ITEM
socket.on("unequip-bag-item", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const requestedItemId = clean(data?.itemId, 120);
  const ownedCustom = (profile.ownerGrantedRewards || []).find(x => x.rewardId === requestedItemId && (!Number(x.expiresAt) || Number(x.expiresAt) > Date.now()));
  const category = clean(data?.category || (ownedCustom ? (ownedCustom.type === "frame" ? "frame" : "entryEffect") : ""), 40);

  if (category === "frame") {
    profile.frame = "frame_free";
    user.frame = "frame_free";
  } else if (
    BAG_CATEGORIES.includes(category) &&
    category !== "all"
  ) {
    profile.equippedCosmetics ||= {};
    profile.equippedCosmetics[category] = "";
  } else {
    return reply(callback, {
      ok: false,
      message: "Invalid category"
    });
  }

  saveDB();

  const room = getRoom(socket);

  if (room) {
    updateRoom(room);
  }

  reply(callback, {
    ok: true,
    message: "Item unequipped"
  });
});

  /* =======================================
     ROOM TASKS
  ======================================= */ 
    
   socket.on("get-room-tasks", callback => {
    const user = getUser(socket);
    const profile = getProfile(socket);

    if (!user || !profile) {
      return reply(callback, { ok: false });
    }

    const tasks = ROOM_TASKS.map(task => ({
      ...task,
      completed: Boolean(profile.taskProgress?.[task.id]),
      claimed: Boolean(profile.claimedTasks?.includes(task.id))
    }));

    reply(callback, {
      ok: true,
      tasks,
      coins: profile.coins,
      totalRewards: ROOM_TASKS.reduce(
        (sum, task) => sum + task.reward,
        0
      )
    });
  });

  socket.on("claim-room-task", (data, callback) => {
    const user = getUser(socket);

    if (!user) {
      return reply(callback, { ok: false });
    }

    const result = claimTask(
      user.id,
      clean(data?.taskId, 50)
    );

    if (result.ok) {
      user.coins = result.coins;

      socket.emit("profile-update", {
        id: user.id,
        coins: result.coins
      });
    }

    reply(callback, result);
  });

  /* =======================================
     DAILY LOGIN REWARD
     10 lakh virtual coins, once per India day
  ======================================= */

  socket.on("get-daily-tasks", callback => {
    const user = getUser(socket);
    const profile = getProfile(socket);

    if (!user || !profile) {
      return reply(callback, {
        ok: false,
        message: "Register first"
      });
    }

    const today = getIndiaDate();
    const claimed = profile.dailyRewardDate === today;

    reply(callback, {
      ok: true,
      tasks: [
        {
          id: "daily_login",
          name: "Daily Login Reward",
          description: "Claim your daily login reward",
          reward: DAILY_REWARD_COINS,
          completed: claimed,
          claimed
        }
      ],
      coins: Number(profile.coins) || 0,
      canClaim: !claimed,
      reward: DAILY_REWARD_COINS,
      date: today,
      nextReset: "12:00 AM India Time"
    });
  });

  socket.on("claim-daily-task", (data, callback) => {
    const user = getUser(socket);
    const profile = getProfile(socket);

    if (!user || !profile) {
      return reply(callback, {
        ok: false,
        message: "Register first"
      });
    }

    const today = getIndiaDate();

    if (profile.dailyRewardDate === today) {
      return reply(callback, {
        ok: false,
        message: "Today's reward has already been claimed",
        coins: Number(profile.coins) || 0,
        claimed: true
      });
    }

    profile.coins = (Number(profile.coins) || 0) +
      DAILY_REWARD_COINS;
    profile.dailyRewardDate = today;
    addWalletHistory(profile, "reward", DAILY_REWARD_COINS, "Daily login reward");
    user.coins = profile.coins;

    saveDB();

    const result = {
      ok: true,
      reward: DAILY_REWARD_COINS,
      coins: profile.coins,
      claimed: true,
      date: today
    };

    socket.emit("profile-update", {
      id: user.id,
      coins: profile.coins
    });

    reply(callback, result);
  });

  /* =========================================
     GREEDY BABY - READ-ONLY HUKA WALLET
     Shows the user's existing coin balance and
     transaction history. Gameplay does not debit
     or wager Huka coins.
  ========================================= */
  socket.on("get-greedy-baby-wallet", (data, callback) => {
    const user = getUser(socket);
    const profile = getProfile(socket);
    if (!user || !profile) {
      return reply(callback, { ok: false, message: "Register first." });
    }

    profile.walletHistory ||= [];
    return reply(callback, {
      ok: true,
      coins: Math.max(0, Number(profile.coins) || 0),
      history: profile.walletHistory.slice(0, 10)
    });
  });

  /* =========================================
     GREEDY BABY - FREE PLAY POINTS
     No Huka coin stake, deduction, or cash value.
  ========================================= */
  socket.on("get-greedy-baby-points", (data, callback) => {
    const user = getUser(socket);
    const profile = getProfile(socket);
    if (!user || !profile) {
      return reply(callback, { ok: false, message: "Register first." });
    }

    profile.greedyBabyPoints = Math.max(0, Number(profile.greedyBabyPoints) || 0);
    profile.greedyBabyHistory ||= [];
    saveDB();

    return reply(callback, {
      ok: true,
      points: profile.greedyBabyPoints,
      history: profile.greedyBabyHistory.slice(0, 20)
    });
  });

  socket.on("get-greedy-baby-leaderboard", (data, callback) => {
    const user = getUser(socket);
    if (!user) return reply(callback, { ok: false, message: "Register first." });
    const leaderboard = Object.values(db.profiles || {})
      .map(profile => ({
        name: clean(profile.name || "Huka User", 30),
        points: Math.max(0, Number(profile.greedyBabyPoints) || 0)
      }))
      .filter(profile => profile.points > 0)
      .sort((a, b) => b.points - a.points)
      .slice(0, 10);
    return reply(callback, { ok: true, leaderboard });
  });

  socket.on("play-greedy-baby-round", (data, callback) => {
    const gameFlags=getOwnerFeatureFlags();
    if (gameFlags.eventsGames !== true || gameFlags.greedyBaby !== true) return reply(callback,{ok:false,message:"Greedy Baby is temporarily disabled by Huka Owner."});

    const user = getUser(socket);
    const profile = getProfile(socket);
    if (!user || !profile) {
      return reply(callback, { ok: false, message: "Register first." });
    }

    const options = [
      "Green Pepper", "Pumpkin", "Shrimp", "Mushroom",
      "Meat", "Watermelon", "Burger", "Carrot"
    ];
    const selectedOption = clean(data?.option, 30);
    const roundId = clean(data?.roundId, 80);

    if (!options.includes(selectedOption) || !roundId) {
      return reply(callback, { ok: false, message: "Invalid game round." });
    }

    profile.greedyBabyPoints = Math.max(0, Number(profile.greedyBabyPoints) || 0);
    profile.greedyBabyHistory ||= [];

    // A round ID can only be scored once for this player.
    if (profile.greedyBabyHistory.some(item => item.roundId === roundId)) {
      return reply(callback, {
        ok: false,
        duplicate: true,
        message: "This round was already played.",
        points: profile.greedyBabyPoints
      });
    }

    const winningOption = options[Math.floor(Math.random() * options.length)];
    const won = selectedOption === winningOption;
    const earnedPoints = won ? 10 : 0;

    profile.greedyBabyPoints += earnedPoints;
    const result = {
      roundId,
      selectedOption,
      winningOption,
      outcome: won ? "WON" : "TRY_AGAIN",
      earnedPoints,
      points: profile.greedyBabyPoints,
      date: Date.now()
    };

    profile.greedyBabyHistory.unshift(result);
    profile.greedyBabyHistory = profile.greedyBabyHistory.slice(0, 50);
    saveDB();

    return reply(callback, { ok: true, ...result });
  });

  /* =======================================
     ROOM LIST
  ======================================= */

  socket.on("get-visited-rooms", (data, callback) => {
    const user = getUser(socket);
    if (!user) return reply(callback, { ok: false, rooms: [], message: "Register first" });

    const profile = db.profiles[String(user.id)] || {};
    const roomsVisited = Array.isArray(profile.visitedRoomCards)
      ? profile.visitedRoomCards.map(item => ({ ...item }))
      : [];

    // Always include the user's permanent room in Mine, even if they have not
    // visited it during this session or it is currently offline.
    const ownRoom = Object.values(db.rooms || {}).find(
      savedRoom => String(savedRoom.ownerId) === String(user.id)
    );

    if (ownRoom && !roomsVisited.some(item => String(item.id) === String(ownRoom.id))) {
      roomsVisited.unshift({
        id: String(ownRoom.id),
        name: ownRoom.name || `${user.name}'s Room`,
        dp: ownRoom.dp || "",
        owner: ownRoom.ownerName || user.name || "Room Host",
        ownerId: String(ownRoom.ownerId),
        lastVisitedAt: Number(ownRoom.createdAt) || Date.now(),
        isOwnRoom: true
      });
    } else if (ownRoom) {
      const ownCard = roomsVisited.find(item => String(item.id) === String(ownRoom.id));
      Object.assign(ownCard, {
        name: ownRoom.name || ownCard.name,
        dp: ownRoom.dp || ownCard.dp || "",
        owner: ownRoom.ownerName || ownCard.owner || user.name,
        ownerId: String(ownRoom.ownerId),
        isOwnRoom: true
      });
    }

    reply(callback, { ok: true, rooms: roomsVisited });
  });

  socket.on("get-my-room", (data, callback) => {
    const user = getUser(socket);
    if (!user) return reply(callback, { ok: false, message: "Register first" });

    const ownRoom = Object.values(db.rooms || {}).find(
      savedRoom => String(savedRoom.ownerId) === String(user.id)
    );

    if (!ownRoom) return reply(callback, { ok: true, room: null });

    reply(callback, {
      ok: true,
      room: {
        id: String(ownRoom.id),
        name: ownRoom.name || `${user.name}'s Room`,
        dp: ownRoom.dp || "",
        owner: ownRoom.ownerName || user.name,
        ownerId: String(ownRoom.ownerId)
      }
    });
  });

  // Public search for registered Huka members and rooms. Only public profile fields are returned.
  socket.on("search-huka", (data, callback) => {
    const user = getUser(socket);
    if (!user) return reply(callback, { ok: false, message: "Register first", users: [], rooms: [] });
    const query = clean(data?.query, 60).toLowerCase();
    if (query.length < 2) return reply(callback, { ok: true, users: [], rooms: [] });
    const users = Object.entries(db.profiles || {})
      .filter(([id, profile]) => String(id) !== String(user.id) && (
        String(id).toLowerCase().includes(query) ||
        String(profile?.name || "").toLowerCase().includes(query)
      ))
      .slice(0, 20)
      .map(([id, profile]) => ({
        id: String(id),
        name: String(profile?.name || "Huka User"),
        avatar: String(profile?.avatar || ""),
        level: Number(profile?.level) || 1
      }));
    const rooms = getRoomList()
      .filter(room => String(room?.name || "").toLowerCase().includes(query) ||
        String(room?.owner || room?.ownerName || "").toLowerCase().includes(query) ||
        String(room?.id || "").toLowerCase().includes(query))
      .slice(0, 20)
      .map(room => ({
        id: String(room.id),
        name: String(room.name || "Voice Room"),
        owner: String(room.owner || room.ownerName || "Room Host"),
        members: Number(room.members) || 0
      }));
    reply(callback, { ok: true, users, rooms });
  });

  // Real all-time public rankings from persisted Huka profiles and live rooms.
  socket.on("get-public-ranking", (data, callback) => {
    const user = getUser(socket);
    if (!user) return reply(callback, { ok: false, message: "Register first", ranking: [] });
    const category = ["coins", "gifts", "level", "hosts"].includes(data?.category) ? data.category : "coins";
    let ranking = [];
    if (category === "hosts") {
      ranking = getRoomList().map(room => ({
        id: String(room.ownerId || ""),
        name: String(room.owner || room.ownerName || "Room Host"),
        room: String(room.name || "Voice Room"),
        score: Number(room.members) || 0
      })).filter(item => item.id);
    } else {
      ranking = Object.entries(db.profiles || {}).map(([id, profile]) => ({
        id: String(id),
        name: String(profile?.name || "Huka User"),
        avatar: String(profile?.avatar || ""),
        score: category === "coins" ? Math.max(0, Number(profile?.coins) || 0)
          : category === "gifts" ? Math.max(0, Number(profile?.totalGifts) || 0)
          : Math.max(1, Number(profile?.level) || 1)
      }));
    }
    ranking.sort((a, b) => b.score - a.score);
    reply(callback, { ok: true, category, period: "all-time", ranking: ranking.slice(0, 50) });
  });

  socket.on("get-rooms", (data, callback) => {
    const roomList = getRoomList();
    socket.emit("room-list", roomList);
    reply(callback, {
      ok: true,
      rooms: roomList
    });
  });

  socket.on("room-list", (data, callback) => {
    const roomList = getRoomList();
    socket.emit("room-list", roomList);
    reply(callback, {
      ok: true,
      rooms: roomList
    });
  });

  /* =======================================
     CREATE ROOM
  ======================================= */

socket.on("create-room", (data, callback) => {
  if (getOwnerFeatureFlags().roomCreation !== true) return reply(callback,{ok:false,message:"Room creation is temporarily disabled by Huka Owner."});

  const user = getUser(socket);

  if (!user) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  // Each user may own only one permanent room.
  // Return the saved room instead of creating another one.
  db.rooms ||= {};
  const existingOwnedRoom = Object.values(db.rooms).find(
    savedRoom => String(savedRoom.ownerId) === String(user.id)
  );
  if (existingOwnedRoom) {
    return reply(callback, {
      ok: false,
      code: "ROOM_ALREADY_EXISTS",
      message: "You already have a permanent room. Open your existing room.",
      room: {
        id: String(existingOwnedRoom.id),
        name: existingOwnedRoom.name || `${user.name}'s Room`,
        dp: existingOwnedRoom.dp || "",
        owner: existingOwnedRoom.ownerName || user.name,
        ownerId: String(user.id)
      }
    });
  }

  if (socket.data.roomId) {
    leaveRoom(socket);
  }

  const id = allocateSequentialId("rooms", "nextRoomId");

  const requestedSeats = Number(data?.seats);
  const seatCount = ALLOWED_SEATS.includes(requestedSeats)
    ? requestedSeats
    : 9;

  const room = {
    id,
    name: clean(data?.name, 35) || `${user.name}'s Room`,
    dp: "/assets/huka-default-dp.svg",
    ownerId: user.id,
    ownerName: user.name,

    admins: new Set(),
    members: new Set(),
    kickedUsers: [],
    joinedHistory: [],

    seats: Array(seatCount).fill(null),
    micStates: new Map(),

    messages: [],
    giftRanking: new Map(),
    trophyScore: 0,
     
    // ROCKET EVENT
    rocketRanking: new Map(),
    rocketPoints: 0, 
    rocketLaunchedLevel: 0,
    rocketRewardedLevels: new Set(),
    musicPlaylist: [],
    musicState: { status: "stopped", songId: "", currentTime: 0 },
     
    settings: {
      locked: false,
      allowYoutube: true,
      description: clean(data?.description, 150)
    },

    createdAt: Date.now()
  };

  rooms.set(id, room);

  // SAVE ROOM IN DATABASE
  db.rooms ||= {};

  db.rooms[id] = {
    id: room.id,
    name: room.name,
    dp: room.dp,
    ownerId: room.ownerId,
    ownerName: room.ownerName,
    admins: [],
    kickedUsers: [],
    joinedHistory: [],
    seats: room.seats,
    messages: [],
    giftRanking: [],
    trophyScore: room.trophyScore,

    // ROCKET EVENT SAVE
    rocketRanking: [],
    rocketPoints: 0,
    rocketLaunchedLevel: 0,
    rocketRewardedLevels: [],
    musicPlaylist: [],
    musicState: { status: "stopped", songId: "", currentTime: 0 },
     
    settings: room.settings,
    createdAt: room.createdAt
  };
   
  saveDB();

  reply(callback, {
    ok: true,
    id,
    seats: seatCount
  });

  updateRooms();
});

/* =======================================
     JOIN ROOM
  ======================================= */

  socket.on("join-room", (data, callback) => {
    if (getOwnerFeatureFlags().privateRooms !== true) { const requested=String(data?.roomId||""); const saved=db.rooms?.[requested]; const live=rooms.get(requested); if(saved?.settings?.private===true||live?.settings?.private===true) return reply(callback,{ok:false,message:"Private rooms are temporarily disabled by Huka Owner."}); }

    const user = getUser(socket);
    const roomId = clean(data?.roomId, 20);
    let room = rooms.get(roomId);

    // Reopen an offline room from its persistent database record when a user joins it.
    if (!room && db.rooms && db.rooms[roomId]) {
      const savedRoom = db.rooms[roomId];
      room = {
        ...savedRoom,
        admins: new Set(savedRoom.admins || []),
        members: new Set(),
        kickedUsers: Array.isArray(savedRoom.kickedUsers) ? savedRoom.kickedUsers : [],
        joinedHistory: Array.isArray(savedRoom.joinedHistory) ? savedRoom.joinedHistory : [],
        seats: Array(savedRoom.seats?.length || 9).fill(null),
        micStates: new Map(),
        messages: Array.isArray(savedRoom.messages) ? savedRoom.messages : [],
        giftRanking: new Map(savedRoom.giftRanking || []),
        trophyScore: Number(savedRoom.trophyScore) || 0,
        rocketRanking: new Map(savedRoom.rocketRanking || []),
        rocketPoints: Number(savedRoom.rocketPoints) || 0,
        rocketLaunchedLevel: Number(savedRoom.rocketLaunchedLevel) || 0,
        rocketRewardedLevels: new Set(savedRoom.rocketRewardedLevels || []),
        musicPlaylist: Array.isArray(savedRoom.musicPlaylist) ? savedRoom.musicPlaylist : [],
        musicState: savedRoom.musicState?.status === "playing" ? { ...savedRoom.musicState, status: "paused" } : (savedRoom.musicState || { status: "stopped", songId: "", currentTime: 0 }),
        onlineMusicState: savedRoom.onlineMusicState?.status === "playing" ? { ...savedRoom.onlineMusicState, status: "paused" } : (savedRoom.onlineMusicState || { status: "stopped", videoId: "", currentTime: 0 }),
        social: savedRoom.social || { packets: [], micPk: null, pk: null, effect: { background: "", entry: "none", gift: "none" }, pkHistory: [] },
        settings: savedRoom.settings || { locked: false, allowYoutube: true, description: "" }
      };
      rooms.set(roomId, room);
      updateRooms();
    }

    if (!user) {
      return reply(callback, {
        ok: false,
        message: "Register first"
      });
    }

    if (!room) {
      return reply(callback, {
        ok: false,
        message: "Room not found"
      });
    }

    const activeKick = (room.kickedUsers || []).find(entry => String(entry.userId) === String(user.id));
    if (activeKick) {
      return reply(callback, { ok: false, message: "You are kicked from this room until an admin removes the kick." });
    }

    if (room.staffModeration?.locked === true) {
      return reply(callback, {
        ok: false,
        message: "This room is temporarily locked by Huka Staff."
      });
    }

    if (room.settings.locked && !isAdmin(room, user)) {
      return reply(callback, {
        ok: false,
        message: "This room is locked"
      });
    }

    if (socket.data.roomId) {
      leaveRoom(socket);
    }

    socket.join(roomId);
    socket.data.roomId = roomId;

    room.members.add(socket.id);

    room.joinedHistory ||= [];
    const joinedProfileForHistory = db.profiles[user.id] || {};
    room.joinedHistory.push({
      userId: String(user.id),
      name: user.name || "User",
      avatar: joinedProfileForHistory.avatar || user.avatar || "",
      joinedAt: Date.now()
    });
    if (room.joinedHistory.length > 100) room.joinedHistory = room.joinedHistory.slice(-100);
     
// BOUNTY HUNTER: ROOM SESSION START
socket.data.bountyRoomId = roomId;
socket.data.bountyJoinedAt = Date.now();
     
// BOUNTY HUNTER: OWNER ROOM SESSION
if (String(room.ownerId) === String(user.id)) {
  room.bountyOwnerStartedAt ||= Date.now();
}    
     
    // START CP PARTNER VOICE SESSION
    startCPVoiceSession(room, user);
     
    room.micStates.set(socket.id, true);

    const joinedProfile = db.profiles[user.id];
    addFamilyWeeklyPoints(user.id, "active", 1);

    // Persist every room this user has visited, including a snapshot for rooms that later go offline.
    joinedProfile.visitedRoomCards ||= [];
    const savedVisit = joinedProfile.visitedRoomCards.find(item => String(item.id) === String(roomId));
    const visitCard = {
      id: String(room.id),
      name: room.name || "Huka Room",
      dp: room.dp || "",
      owner: room.ownerName || user.name || "Room Host",
      ownerId: String(room.ownerId || ""),
      lastVisitedAt: Date.now()
    };
    if (savedVisit) Object.assign(savedVisit, visitCard);
    else joinedProfile.visitedRoomCards.unshift(visitCard);
    recordUserActivity(user.id,{type:"room",action:"room_join",details:"Joined a voice room",roomId:room.id,roomName:room.name||"Huka Room"});
    // Keep every visited room in the user's permanent Mine list; do not auto-expire older rooms.
    saveDB();

    joinedProfile.roomJoins =
      (Number(joinedProfile.roomJoins) || 0) + 1;

 // BOUNTY HUNTER: UNIQUE ROOMS VISITED
const bountyState = ensureBountyHunterState(joinedProfile);

bountyState.visitedRooms ||= [];

if (!bountyState.visitedRooms.includes(roomId)) {
  bountyState.visitedRooms.push(roomId);
  addBountyProgress(joinedProfile, "roomsVisited", 1);
  saveDB();
}
     
// BOUNTY HUNTER: UNIQUE MEMBERS MET
const bountyMembers = getMembers(room);
const bountyState2 = ensureBountyHunterState(joinedProfile);

bountyState2.metMembers ||= [];

for (const member of bountyMembers) {
  const memberId = String(member.id || member.userId || "");

  if (
    memberId &&
    memberId !== String(user.id) &&
    !bountyState2.metMembers.includes(memberId)
  ) {
    bountyState2.metMembers.push(memberId);
    addBountyProgress(joinedProfile, "uniqueMembers", 1);
  }
}
     
    // Give 10 XP for joining a room.
    // Maximum 100 XP per day.
    addExperience(joinedProfile, 10);

    user.level = joinedProfile.level;
    user.coins = Number(joinedProfile.coins) || 0;

    socket.emit("profile-update", {
      id: user.id,
      level: joinedProfile.level,
      coins: joinedProfile.coins
    });
     
    saveDB();
    completeTask(user.id, "join_room");
  
    reply(callback, {
      ok: true,
      room: {
        id: room.id,
        name: room.name,
        owner: room.ownerName,
        ownerName: room.ownerName,
        ownerId: room.ownerId
      },
      messages: room.messages,
      seats: room.seats,
      settings: room.settings,
      theme: room.settings?.theme || "",
      members: getMembers(room),
      musicPlaylist: room.musicPlaylist || [],
      musicState: room.musicState || { status: "stopped", songId: "", currentTime: 0 },
      onlineMusicState: room.onlineMusicState || { status: "stopped", videoId: "", currentTime: 0 }
    });

    socket.to(roomId).emit("system-message", {
      message: `${user.name} joined the room.`
    });

    socket.emit("voice-existing-peers",
      [...room.members].filter(id => id !== socket.id)
    );

    socket.to(roomId).emit("voice-peer-joined", {
      socketId: socket.id
    });

    updateRoom(room);

// SVIP SPECIAL ROOM ENTRY
const joinedMember = getMembers(room).find(
  member => String(member.id) === String(user.id)
);

if (
  joinedMember &&
  joinedMember.svipLevel >= 1 &&
  joinedMember.svipLevel <= 11 &&
  joinedMember.svipUntil > Date.now()
) {
  io.to(roomId).emit("svip-entry", joinedMember);
}

// ROOM-SCOPED ENTRY EFFECT: broadcast only to members of this room.
const roomEntryEffect = String(room.social?.effect?.entry || "none");
if (["golden","heart","star","butterfly"].includes(roomEntryEffect)) {
  io.to(roomId).emit("room-entry-effect", {
    roomId: String(room.id), userId: String(user.id), userName: String(user.name || "User"), effect: roomEntryEffect, at: Date.now()
  });
}

saveDB();
  });

/* =========================================
   BOUNTY HUNTER: WELCOME MEMBER
========================================= */

socket.on("welcome-member", (data, callback) => {
  const user = getUser(socket);
  const room = getRoom(socket);

  if (!user || !room || !isMember(room, socket)) {
    return reply(callback, {
      ok: false,
      message: "Join a room first."
    });
  }

  const targetId = clean(data?.targetId, 30);

  if (!targetId || targetId === String(user.id)) {
    return reply(callback, {
      ok: false,
      message: "Invalid member."
    });
  }

  const target = getMembers(room).find(
    member => String(member.id || member.userId) === targetId
  );

  if (!target) {
    return reply(callback, {
      ok: false,
      message: "Member is not in this room."
    });
  }

  const profile = getProfile(socket);

  if (!profile) {
    return reply(callback, {
      ok: false,
      message: "Profile not found."
    });
  }

  const state = ensureBountyHunterState(profile);
  state.welcomedMembers ||= [];

  if (state.welcomedMembers.includes(targetId)) {
    return reply(callback, {
      ok: false,
      message: "You already welcomed this member today."
    });
  }

  state.welcomedMembers.push(targetId);
  addBountyProgress(profile, "welcomes", 1);

  saveDB();

  return reply(callback, {
    ok: true,
    message: "Member welcomed!"
  });
});
     
/* =========================================
   BOUNTY HUNTER: LOAD DAILY TASKS
========================================= */

socket.on("get-bounty-hunter", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Profile not found."
    });
  }

  const state = ensureBountyHunterState(profile);

  // DAILY TASKS
  const tasks = BOUNTY_HUNTER_TASKS.map(task => {
    const progress = Number(state.progress[task.metric]) || 0;

    return {
      ...task,
      progress: Math.min(progress, task.target),
      completed: progress >= task.target,
      claimed: state.claims.includes(task.id)
    };
  });

  // OWNER SPECIAL TASKS
  const room = getRoom(socket);
   
  if (room) {
    updateBountyFiveSeatTimer(room);
  }
   
  const isOwner =
    room &&
    String(room.ownerId) === String(user.id);

  const specialTasks = isOwner
    ? BOUNTY_HUNTER_SPECIAL_TASKS.map(task => {
        const progress =
          Number(state.specialProgress[task.id]) || 0;

        return {
          ...task,
          progress: Math.min(progress, task.target),
          completed: progress >= task.target,
          claimed: state.specialClaims.includes(task.id)
        };
      })
    : [];

  saveDB();

  return reply(callback, {
    ok: true,
    date: state.date,
    tasks,
    specialTasks,
    isOwner,
    history: state.history || []
  });
});
     
/* =========================================
   BOUNTY HUNTER: CLAIM DAILY REWARD
========================================= */

socket.on("claim-bounty-task", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Profile not found."
    });
  }

  const taskId = clean(data?.taskId, 50);
  const task = BOUNTY_HUNTER_TASKS.find(
    item => item.id === taskId
  );

  if (!task) {
    return reply(callback, {
      ok: false,
      message: "Invalid task."
    });
  }

  const state = ensureBountyHunterState(profile);

  if (state.claims.includes(task.id)) {
    return reply(callback, {
      ok: false,
      message: "Reward already claimed."
    });
  }

  const progress = Number(state.progress[task.metric]) || 0;

  if (progress < task.target) {
    return reply(callback, {
      ok: false,
      message: "Task not completed yet."
    });
  }

  const reward = Number(task.reward) || 0;

  if (reward <= 0) {
    return reply(callback, {
      ok: false,
      message: "Invalid reward."
    });
  }

  profile.coins =
    (Number(profile.coins) || 0) + reward;

  state.claims.push(task.id);

  state.history.unshift({
    taskId: task.id,
    name: task.name,
    reward,
    date: Date.now()
  });

  state.history = state.history.slice(0, 100);

  addWalletHistory(
    profile,
    "reward",
    reward,
    `Bounty Hunter: ${task.name}`
  );

  saveDB();

  return reply(callback, {
    ok: true,
    message: "Reward claimed!",
    reward,
    coins: profile.coins
  });
});
   
/* =========================================
   BOUNTY HUNTER: CLAIM SPECIAL REWARD
========================================= */

socket.on("claim-bounty-special-task", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);
  const room = getRoom(socket);

  if (!user || !profile || !room) {
    return reply(callback, {
      ok: false,
      message: "Join your room first."
    });
  }

  // OWNER ONLY
  if (String(room.ownerId) !== String(user.id)) {
    return reply(callback, {
      ok: false,
      message: "Only room owner can claim this reward."
    });
  }

  const taskId = clean(data?.taskId, 50);

  const task = BOUNTY_HUNTER_SPECIAL_TASKS.find(
    item => item.id === taskId
  );

  if (!task) {
    return reply(callback, {
      ok: false,
      message: "Invalid special task."
    });
  }

  const state = ensureBountyHunterState(profile);

  if (state.specialClaims.includes(task.id)) {
    return reply(callback, {
      ok: false,
      message: "Reward already claimed."
    });
  }

  const progress =
    Number(state.specialProgress[task.id]) || 0;

  if (progress < task.target) {
    return reply(callback, {
      ok: false,
      message: "Special task not completed yet."
    });
  }

  const reward = Number(task.reward) || 0;

  if (reward <= 0) {
    return reply(callback, {
      ok: false,
      message: "Invalid reward."
    });
  }

  profile.coins =
    (Number(profile.coins) || 0) + reward;

  state.specialClaims.push(task.id);

  state.history.unshift({
    taskId: task.id,
    name: task.name,
    reward,
    date: Date.now(),
    type: "special"
  });

  state.history = state.history.slice(0, 100);

  addWalletHistory(
    profile,
    "reward",
    reward,
    `Bounty Hunter Special: ${task.name}`
  );

  saveDB();

  return reply(callback, {
    ok: true,
    message: "Special reward claimed!",
    reward,
    coins: profile.coins
  });
});
   
   socket.on("leave-room", (data, callback) => {
    leaveRoom(socket);
    reply(callback, { ok: true });
  });

  /* =======================================
     SEATS
  ======================================= */

  socket.on("take-seat", (data, callback) => {
    const room = getRoom(socket);
    const user = getUser(socket);

    if (!room || !user || !isMember(room, socket)) {
      return reply(callback, {
        ok: false,
        message: "Join a room first"
      });
    }

    const seatNumber = typeof data === "object"
      ? Number(data.seat)
      : Number(data);

    const index = seatNumber - 1;

    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= room.seats.length
    ) {
      return reply(callback, {
        ok: false,
        message: "Invalid seat"
      });
    }

    room.seatLocks ||= Array(room.seats.length).fill(false);
    if (room.seatLocks[index] === true) {
      return reply(callback, { ok:false, message:"This seat is locked by room moderation." });
    }

    if (room.seats[index]) {
      return reply(callback, {
        ok: false,
        message: "Seat is occupied"
      });
    }

    removeFromSeat(room, socket.id);

    room.seats[index] = {
      socketId: socket.id,
      userId: user.id,
      id: user.id,
      name: user.name
    };

   updateBountyFiveSeatTimer(room);
     
// BOUNTY HUNTER: SEAT SESSION START
socket.data.bountySeatStartedAt = Date.now();
socket.data.bountySeatRoomId = socket.data.roomId;
     
    completeTask(user.id, "take_seat");

    reply(callback, { ok: true });

    updateRoom(room);
    saveDB();
  });
   
  socket.on("leave-seat", (data, callback) => {
    const room = getRoom(socket);

    if (!room) {
      return reply(callback, {
        ok: false,
        message: "Join a room first"
      });
    }
     
// BOUNTY HUNTER: SEAT TIME SAVE
const seatStart = socket.data.bountySeatStartedAt;
const seatProfile = getProfile(socket);

if (seatStart && seatProfile) {
  const minutes = Math.floor((Date.now() - seatStart) / 60000);
  if (minutes > 0) {
    addBountyProgress(seatProfile, "seatMinutes", minutes);
    saveDB();
  }
}

delete socket.data.bountySeatStartedAt;
delete socket.data.bountySeatRoomId;
     
    removeFromSeat(room, socket.id);

    updateBountyFiveSeatTimer(room);
     
    reply(callback, { ok: true });

    updateRoom(room);
  });

  /* =======================================
     CHAT
  ======================================= */

  socket.on("room-message", (data, callback) => {
    if (getOwnerFeatureFlags().textChat !== true) return reply(callback,{ok:false,message:"Text chat is temporarily disabled by Huka Owner."});

    const room = getRoom(socket);
    const user = getUser(socket);

    const messageText = clean(
      data?.message || data?.text,
      500
    );
     
// BOUNTY HUNTER: WELCOME MEMBERS
const welcomeMatch = messageText.match(/^\/welcome\s+(\d+)$/i);

if (welcomeMatch) {
  const targetId = welcomeMatch[1];
  const targetIsInRoom = getMembers(room || { members: new Set() })
    .some(member => String(member.id) === targetId);

  if (
    room &&
    user &&
    targetIsInRoom &&
    targetId !== String(user.id)
  ) {
    const profile = getProfile(socket);

    if (profile) {
      addBountyProgress(profile, "welcomes", 1);
      saveDB();
    }
  }
}
     
    if (!room || !user || !isMember(room, socket) || !messageText) {
      return reply(callback, {
        ok: false,
        message: "Invalid message"
      });
    }

      const message = {
      username: user.name,
      name: user.name,
      userId: user.id,
      message: messageText,
      text: messageText,
      time: Date.now()
    };

    room.messages.push(message);
     
// BOUNTY HUNTER: MESSAGE PROGRESS
const bountyProfile = getProfile(socket);

if (bountyProfile) {
  addBountyProgress(bountyProfile, "messages", 1);
}
     
    if (room.messages.length > 100) {
      room.messages.shift();
    }

    completeTask(user.id, "send_message");

    // CP PARTNER MESSAGE DAILY TASK
    const senderProfile = db.profiles[user.id];

    if (senderProfile) {
      const partnerId = senderProfile.cpPartnerId;
      const partnerProfile = partnerId
        ? db.profiles[partnerId]
        : null;

    if (partnerProfile) {
      completeCPDailyTask(
        senderProfile,
        partnerProfile,
        "send_partner_message",
        10000,
        2000
     );
   }
 }
     
    io.to(room.id).emit("room-message", message);

    saveDB();
    reply(callback, { ok: true });
  });

  /* =======================================
     CLEAR CHAT
  ======================================= */

  socket.on("clear-chat", (data, callback) => {
    const room = getRoom(socket);
    const user = getUser(socket);

    if (!room || !isAdmin(room, user)) {
      return reply(callback, {
        ok: false,
        message: "Only Owner/Admin can clear chat"
      });
    }

    room.messages = [];

    io.to(room.id).emit("chat-cleared", {
      by: user.name,
      time: Date.now()
    });

    reply(callback, { ok: true });
  });

  /* =======================================
     EMOJI
  ======================================= */

  socket.on("send-emoji", (data, callback) => {
    const room = getRoom(socket);
    const user = getUser(socket);
    const emoji = clean(data?.emoji, 12);

    if (!room || !user || !isMember(room, socket)) {
      return reply(callback, { ok: false });
    }

    if (!ALLOWED_EMOJIS.includes(emoji)) {
      return reply(callback, {
        ok: false,
        message: "Invalid emoji"
      });
    }

    completeTask(user.id, "use_emoji");

    io.to(room.id).emit("emoji-event", {
      username: user.name,
      name: user.name,
      userId: user.id,
      emoji,
      time: Date.now()
    });

    saveDB();
    reply(callback, { ok: true });
  });

  /* =======================================
     GIFTS
  ======================================= */


  /* HUKA ROOM SOCIAL: SERVER-AUTHORITATIVE PACKETS, MIC PK, PK AND EFFECTS */
  socket.on("social-room-state", (data, callback) => {
    const room = getRoom(socket);
    if (!room || !isMember(room, socket)) return reply(callback, {ok:false,message:"Join a room first."});
    room.social ||= {packets:[],micPk:null,effect:{background:"",entry:"none",gift:"none"},pkHistory:[]};
    reply(callback,{ok:true,packets:room.social.packets.slice(-20),micPk:room.social.micPk,pk:room.social.pk||null,effect:room.social.effect,pkHistory:room.social.pkHistory.slice(-20)});
  });

  socket.on("lucky-packet-create", (data, callback) => {
    const room=getRoom(socket), user=getUser(socket), profile=getProfile(socket);
    if(!room||!user||!profile||!isMember(room,socket)) return reply(callback,{ok:false,message:"Join a room first."});
    const total=Math.floor(Number(data?.total)||0), count=Math.floor(Number(data?.recipients)||0), seconds=Math.max(30,Math.min(120,Number(data?.seconds)||30));
    if(total<1||total>1000000||count<1||count>100||total%count!==0) return reply(callback,{ok:false,message:"Coins must divide equally among 1–100 recipients. Maximum 1,000,000."});
    if(profile.coins<total) return reply(callback,{ok:false,message:"Not enough Huka Coins."});
    room.social ||= {packets:[],micPk:null,effect:{background:"",entry:"none",gift:"none"},pkHistory:[]};
    room.social.packets ||= [];
    if(room.social.packets.filter(p=>p.status==="open"&&p.expiresAt>Date.now()).length>=5) return reply(callback,{ok:false,message:"This room already has 5 open packets."});
    profile.coins-=total; user.coins=profile.coins;
    addWalletHistory(profile,"lucky_packet_send",-total,"Sent equal-share Lucky Packet");
    const packet={id:"lp_"+crypto.randomBytes(10).toString("hex"),roomId:room.id,senderId:String(user.id),senderName:user.name,total,perRecipient:total/count,recipientCount:count,claimedIds:[],claimed:[],createdAt:Date.now(),expiresAt:Date.now()+seconds*1000,status:"open"};
    room.social.packets.push(packet); room.social.packets=room.social.packets.slice(-50);
    setTimeout(()=>{const liveRoom=rooms.get(room.id);const livePacket=liveRoom?.social?.packets?.find(item=>item.id===packet.id);if(!livePacket||livePacket.status!=="open")return;const refund=(livePacket.recipientCount-livePacket.claimedIds.length)*livePacket.perRecipient;const senderProfile=db.profiles[livePacket.senderId];if(senderProfile&&refund>0){senderProfile.coins=(Number(senderProfile.coins)||0)+refund;addWalletHistory(senderProfile,"lucky_packet_refund",refund,"Unclaimed Lucky Packet balance returned");for(const [sid,member] of online.entries())if(String(member.id)===String(livePacket.senderId))io.to(sid).emit("profile-update",{id:livePacket.senderId,coins:senderProfile.coins});}livePacket.status="expired";updateRoom(liveRoom);io.to(liveRoom.id).emit("lucky-packet-update",{packet:livePacket,expired:true,refund});},seconds*1000);
    updateRoom(room); io.to(room.id).emit("lucky-packet-update",{packet,coins:profile.coins});
    reply(callback,{ok:true,packet,coins:profile.coins});
  });

  socket.on("lucky-packet-open", (data, callback) => {
    const room=getRoom(socket), user=getUser(socket), profile=getProfile(socket), packetId=String(data?.packetId||"");
    if(!room||!user||!profile||!isMember(room,socket)) return reply(callback,{ok:false,message:"Join a room first."});
    const packet=(room.social?.packets||[]).find(p=>p.id===packetId);
    if(!packet||packet.status!=="open"||packet.expiresAt<=Date.now()) return reply(callback,{ok:false,message:"Packet is closed or expired."});
    if(packet.senderId===String(user.id)) return reply(callback,{ok:false,message:"Sender cannot open their own packet."});
    if(packet.claimedIds.includes(String(user.id))) return reply(callback,{ok:false,message:"You already opened this packet."});
    if(packet.claimedIds.length>=packet.recipientCount) return reply(callback,{ok:false,message:"Packet is empty."});
    profile.coins=(Number(profile.coins)||0)+packet.perRecipient; user.coins=profile.coins;
    packet.claimedIds.push(String(user.id)); packet.claimed.push({userId:String(user.id),name:user.name,amount:packet.perRecipient,at:Date.now()});
    if(packet.claimedIds.length>=packet.recipientCount) packet.status="claimed";
    addWalletHistory(profile,"lucky_packet_receive",packet.perRecipient,"Received equal-share Lucky Packet");
    io.to(socket.id).emit("profile-update",{id:String(user.id),coins:profile.coins});
    updateRoom(room); io.to(room.id).emit("lucky-packet-update",{packet,recipient:{userId:String(user.id),name:user.name,amount:packet.perRecipient},coins:profile.coins});
    reply(callback,{ok:true,amount:packet.perRecipient,coins:profile.coins,packet});
  });

  socket.on("mic-pk-start", (data, callback) => {
    const room=getRoom(socket), user=getUser(socket);
    if(!room||!user||!isMember(room,socket)||!isAdmin(room,user)) return reply(callback,{ok:false,message:"Only Room Owner/Admin can start MIC PK."});
    const seconds=Math.max(60,Math.min(300,Number(data?.seconds)||60));
    room.social ||= {packets:[],micPk:null,effect:{background:"",entry:"none",gift:"none"},pkHistory:[]};
    if(room.social.micPk?.status==="live") return reply(callback,{ok:false,message:"MIC PK is already running."});
    room.social.micPk={id:"mic_"+crypto.randomBytes(8).toString("hex"),status:"live",teamA:[],teamB:[],scoreA:0,scoreB:0,startedAt:Date.now(),endsAt:Date.now()+seconds*1000};
    updateRoom(room); io.to(room.id).emit("mic-pk-update",room.social.micPk); reply(callback,{ok:true,micPk:room.social.micPk});
  });
  socket.on("mic-pk-join-team", (data, callback) => {
    const room=getRoom(socket),user=getUser(socket),pk=room?.social?.micPk,team=String(data?.team||"");
    if(!room||!user||!isMember(room,socket)||!pk||pk.status!=="live"||pk.endsAt<=Date.now()||!["A","B"].includes(team)) return reply(callback,{ok:false,message:"MIC PK is not active."});
    pk.teamA=pk.teamA.filter(id=>id!==String(user.id));pk.teamB=pk.teamB.filter(id=>id!==String(user.id));
    (team==="A"?pk.teamA:pk.teamB).push(String(user.id));
    updateRoom(room); io.to(room.id).emit("mic-pk-update",pk);reply(callback,{ok:true,micPk:pk});
  });
  socket.on("mic-pk-point", (data, callback) => {
    const room=getRoom(socket),user=getUser(socket),pk=room?.social?.micPk,team=String(data?.team||"");
    if(!room||!user||!isMember(room,socket)||!pk||pk.status!=="live"||pk.endsAt<=Date.now()||!isAdmin(room,user)||!["A","B"].includes(team)) return reply(callback,{ok:false,message:"Only Room Owner/Admin can add points during a live MIC PK."});
    if(team==="A")pk.scoreA++;else pk.scoreB++;
    io.to(room.id).emit("mic-pk-update",pk);reply(callback,{ok:true,micPk:pk});
  });

  socket.on("pk-invite", (data, callback) => {
    const room=getRoom(socket),user=getUser(socket),targetId=clean(data?.roomId,20),target=rooms.get(targetId),seconds=Math.max(60,Math.min(300,Number(data?.seconds)||60)),mode=String(data?.mode)==="team"?"team":"1v1";
    if(!room||!user||!isMember(room,socket)||!isAdmin(room,user)) return reply(callback,{ok:false,message:"Only Room Owner/Admin can invite another room."});
    if(!target||target.id===room.id||!target.members?.size) return reply(callback,{ok:false,message:"Target room is not active or available."});
    const invite={id:"pk_"+crypto.randomBytes(8).toString("hex"),fromRoomId:room.id,fromRoomName:room.name,toRoomId:target.id,fromUserId:String(user.id),fromName:user.name,mode,seconds,createdAt:Date.now(),expiresAt:Date.now()+60000};
    target.pkInvites ||= [];target.pkInvites.push(invite);target.pkInvites=target.pkInvites.slice(-20);
    for(const sid of target.members){const targetSocket=io.sockets.sockets.get(sid),targetUser=targetSocket?getUser(targetSocket):null;if(targetSocket&&targetUser&&isAdmin(target,targetUser))io.to(sid).emit("pk-invite-received",invite);}
    reply(callback,{ok:true,invite});
  });
  socket.on("pk-invite-respond", (data, callback) => {
    const room=getRoom(socket),user=getUser(socket),inviteId=String(data?.inviteId||""),accept=data?.accept===true;
    if(!room||!user||!isMember(room,socket)||!isAdmin(room,user)) return reply(callback,{ok:false,message:"Only Room Owner/Admin can respond to PK invites."});
    const invite=(room.pkInvites||[]).find(x=>x.id===inviteId&&x.toRoomId===room.id);
    const source=invite?rooms.get(invite.fromRoomId):null;
    if(!invite||invite.expiresAt<=Date.now()||!source) return reply(callback,{ok:false,message:"Invite expired or source room unavailable."});
    invite.status=accept?"accepted":"rejected";invite.respondedAt=Date.now();
    if(accept){
      const match={id:invite.id,mode:invite.mode,roomA:source.id,roomB:room.id,scoreA:0,scoreB:0,status:"live",startedAt:Date.now(),endsAt:Date.now()+invite.seconds*1000};
      source.social ||= {packets:[],micPk:null,effect:{background:"",entry:"none",gift:"none"},pkHistory:[]};
      room.social ||= {packets:[],micPk:null,effect:{background:"",entry:"none",gift:"none"},pkHistory:[]};
      source.social.pk=match;room.social.pk=match;
      updateRoom(source);updateRoom(room);io.to(source.id).emit("pk-match-update",match);io.to(room.id).emit("pk-match-update",match);
    }else{
      io.to(source.id).emit("pk-invite-response",{inviteId,status:"rejected",roomId:room.id});
    }
    reply(callback,{ok:true,status:invite.status});
  });
  socket.on("pk-point", (data, callback) => {
    const room=getRoom(socket),user=getUser(socket),pk=room?.social?.pk;
    if(!room||!user||!isMember(room,socket)||!isAdmin(room,user)||!pk||pk.status!=="live"||pk.endsAt<=Date.now()) return reply(callback,{ok:false,message:"No live PK or permission denied."});
    const source=rooms.get(pk.roomA),target=rooms.get(pk.roomB);
    if(!source||!target) return reply(callback,{ok:false,message:"One of the rooms is no longer active."});
    if(room.id===pk.roomA)pk.scoreA++;else if(room.id===pk.roomB)pk.scoreB++;else return reply(callback,{ok:false,message:"Room is not part of this PK."});
    updateRoom(source);updateRoom(target);io.to(source.id).emit("pk-match-update",pk);io.to(target.id).emit("pk-match-update",pk);reply(callback,{ok:true,pk});
  });
  socket.on("room-effect-set", (data, callback) => {
    const room=getRoom(socket),user=getUser(socket),allowed=["","golden","heart","star","butterfly","firework","snow"],background=String(data?.background||""),entry=String(data?.entry||"none"),gift=String(data?.gift||"none");
    if(!room||!user||!isMember(room,socket)||!isAdmin(room,user)) return reply(callback,{ok:false,message:"Only Room Owner/Admin can change room effects."});
    if(!allowed.includes(background)||!["none","golden","heart","star","butterfly"].includes(entry)||!["none","golden","heart","star","firework"].includes(gift)) return reply(callback,{ok:false,message:"Invalid effect."});
    room.social ||= {packets:[],micPk:null,effect:{background:"",entry:"none",gift:"none"},pkHistory:[]};
    room.social.effect={background,entry,gift,updatedBy:String(user.id),updatedAt:Date.now()};
    updateRoom(room);io.to(room.id).emit("room-effect-update",room.social.effect);reply(callback,{ok:true,effect:room.social.effect});
  });

  socket.on("get-gifts", (data, callback) => {
    reply(callback, {
      ok: true,
      gifts: getEffectiveGifts(),
      categories: GIFT_CATEGORIES
    });
  });

  socket.on("send-gift", (data, callback) => {
    if (getOwnerFeatureFlags().gifts !== true) return reply(callback,{ok:false,message:"Gifts are temporarily disabled by Huka Owner."});

    const room = getRoom(socket);
    const user = getUser(socket);
    const profile = getProfile(socket);

    if (!room || !user || !profile || !isMember(room, socket)) {
      return reply(callback, {
        ok: false,
        message: "Join a room first"
      });
    }

    const gift = findGift(data?.giftId || data?.gift);
    const receiverId = clean(
      data?.receiverId || data?.to,
      20
    );

    const quantity = Math.max(
      1,
      Math.min(10, Number(data?.quantity) || 1)
    );

    if (!gift) {
      return reply(callback, {
        ok: false,
        message: "Gift not found"
      });
    }

    const totalCost = gift.price * quantity;

    if (profile.coins < totalCost) {
      return reply(callback, {
        ok: false,
        message: "Not enough coins"
      });
    }

    let receiver = null;

    if (receiverId && receiverId !== "Everyone") {
      for (const socketId of room.members) {
        const member = online.get(socketId);

        if (member?.id === receiverId) {
          receiver = db.profiles[receiverId];
          break;
        }
      }

      if (!receiver) {
        return reply(callback, {
          ok: false,
          message: "Receiver is not in this room"
        });
      }
    }

    if (gift.id === "huka_gift_001" && !receiver) {
      return reply(callback, {
        ok: false,
        message: "Lucky Coins gift can only be sent to one room member"
      });
    }

    profile.coins -= totalCost;
// GIFT XP REWARD
const giftOldLevel=updateLevel(profile);
profile.totalExperience =
  (Number(profile.totalExperience) || 0) + totalCost;

const giftNewLevel=updateLevel(profile);
if(giftNewLevel>giftOldLevel)emitHukaLevelUp(profile,giftOldLevel,giftNewLevel);
     
    // CP XP is earned only when gifting to your CP Partner.
    if (
      receiver &&
      profile.cpPartnerId === receiverId &&
      receiver.cpPartnerId === user.id
    ) {
      const cpReward = Math.max(
        1,
        Math.floor(totalCost / 1000)
      );

      addCPExperience(profile, receiver, cpReward);

      emitCPUpdate(user.id);
      emitCPUpdate(receiverId);
    }
    addWalletHistory(profile, "gift", -totalCost, `Sent ${quantity} x ${gift.name}`);

    let luckyCoinsReward = 0;

    if (receiver) {
      receiver.diamonds =
        (Number(receiver.diamonds) || 0) + totalCost;

      if (gift.id === "huka_gift_001") {
        luckyCoinsReward = 500 + Math.floor(Math.random() * 9501);
        receiver.luckyCoins = (Number(receiver.luckyCoins) || 0) + luckyCoinsReward;
        receiver.walletHistory ||= [];
        receiver.walletHistory.unshift({
          id: `lucky_coins_${Date.now()}`,
          type: "lucky-coins",
          amount: luckyCoinsReward,
          note: `Lucky Coins reward from ${user.name}`,
          date: Date.now()
        });
        receiver.walletHistory = receiver.walletHistory.slice(0, 100);
      }

      receiver.totalGifts =
        (Number(receiver.totalGifts) || 0) + quantity;
       
// BOUNTY HUNTER: GIFT RECEIVED
addBountyProgress(receiver, "giftsReceived", quantity);
       
      receiver.walletHistory ||= [];
      receiver.walletHistory.unshift({
        id: `gift_${Date.now()}`,
        type: "gift",
        amount: totalCost,
        note: `Received ${quantity} x ${gift.name} (Diamonds)`,
        date: Date.now()
      });

      receiver.walletHistory = receiver.walletHistory.slice(0, 100);
    }

    user.coins = profile.coins;

const rankingId = user.id;

const ranking = room.giftRanking.get(rankingId) || {
  userId: user.id,
  name: user.name,
  gifts: 0,
  coins: 0
};

    ranking.gifts += quantity;
    ranking.coins += totalCost;

    room.giftRanking.set(rankingId, ranking);
     
// ROCKET EVENT POINTS
room.rocketRanking ||= new Map();

const rocketUser = room.rocketRanking.get(rankingId) || {
  userId: user.id,
  name: user.name,
  avatar: profile.avatar || "",
  points: 0
};

rocketUser.name = user.name;
rocketUser.avatar = profile.avatar || rocketUser.avatar;
rocketUser.points += totalCost;

room.rocketRanking.set(rankingId, rocketUser);
room.rocketPoints = (Number(room.rocketPoints) || 0) + totalCost;
const rocketLevels = [100000, 170000, 250000, 400000, 700000];
const reachedLevel = rocketLevels.filter(limit => room.rocketPoints >= limit).length;
const previousLevel = Number(room.rocketLaunchedLevel) || 0;

if (reachedLevel > previousLevel) {
  for (let level = previousLevel + 1; level <= reachedLevel; level++) {
    io.to(room.id).emit("rocket-launch", { level, points: room.rocketPoints });
    scheduleRocketRewards(room, level);
  }
  room.rocketLaunchedLevel = reachedLevel;
}
     
// ROOM TROPHY SCORE
room.trophyScore =
  (Number(room.trophyScore) || 0) + totalCost;

// Update Trophy Score for everyone in the room
io.to(room.id).emit("room-trophy-update", {
  score: room.trophyScore
});
     
// SAVE UPDATED TROPHY + ROCKET SCORE
db.rooms ||= {};

if (db.rooms[room.id]) {
  db.rooms[room.id].trophyScore = room.trophyScore;
  db.rooms[room.id].rocketRanking = [...room.rocketRanking];
  db.rooms[room.id].rocketPoints = room.rocketPoints;
  db.rooms[room.id].rocketLaunchedLevel = room.rocketLaunchedLevel;
  db.rooms[room.id].rocketRewardedLevels = [...(room.rocketRewardedLevels || new Set())];
}

saveDB();
     
    db.giftTransactions ||= [];
    db.giftTransactions.unshift({id:"gift_tx_"+Date.now()+"_"+crypto.randomBytes(4).toString("hex"),type:"room",senderId:String(user.id),senderName:String(user.name||"Huka User"),receiverId:receiver?String(receiver.id||receiverId):"",receiverName:String(receiver?.name||"Everyone"),giftId:String(gift.id),giftName:String(gift.name||"Gift"),quantity,unitPrice:Number(gift.price)||0,totalCost,roomId:String(room.id||""),roomName:String(room.name||"Huka Room"),status:"completed",at:Date.now()});
    db.giftTransactions = db.giftTransactions.slice(0, 10000);
    addFamilyWeeklyPoints(user.id, "gift", totalCost);

    completeTask(user.id, "send_gift");

  recordUserActivity(user.id,{type:"gift",action:"gift_sent",details:"Sent "+String(gift.name||"gift")+" to "+String(receiver?.name||"Everyone"),roomId:room.id,roomName:room.name||"Huka Room",giftName:gift.name,amount:totalCost});

  const event = {
  roomId: String(room.id),
  roomGiftEffect: String(room.social?.effect?.gift || "none"),
  senderName: user.name,
  username: user.name,
  from: user.name,
  fromId: user.id,
  senderId: user.id,

  receiverId: receiverId || null,
  receiverName: receiver?.name || "Everyone",
  to: receiver?.name || "Everyone",

  giftId: gift.id,
  giftName: gift.name,
  gift: gift.name,
  giftIcon: gift.icon,
  giftImage: gift.image,
  animation: gift.animation,
  category: gift.category,

  price: gift.price,
  cost: totalCost,
  luckyCoinsReward,
  quantity,
  combo: quantity,

  time: Date.now()
};
     
    saveDB();

socket.emit("profile-update", {
  id: user.id,
  name: user.name,
  coins: profile.coins,
  diamonds: profile.diamonds,
  level: profile.level,
  totalExperience: profile.totalExperience,
  levelProgress: getLevelProgress(profile)
});
     
    io.to(room.id).emit("gift-event", event);
    io.to(room.id).emit("gift-ranking", getRanking(room));
    io.to(room.id).emit("rocket-ranking", getRocketRanking(room)); 
    io.to(room.id).emit("rocket-progress-update", {
      points: room.rocketPoints,
      launchedLevel: room.rocketLaunchedLevel
    });
     
    reply(callback, {
      ok: true,
      coins: profile.coins,
      diamonds: profile.diamonds
    });
  });
   
/* =========================================
   CP PARTNER GIFT SYSTEM
========================================= */

socket.on("send-cp-gift", (data, callback) => {

  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  ensureCPProfile(profile);

  const partnerId = profile.cpPartnerId;
  const partner = partnerId
    ? db.profiles[partnerId]
    : null;

  if (
    !partner ||
    partner.cpPartnerId !== user.id
  ) {
    return reply(callback, {
      ok: false,
      message: "CP Partner not found"
    });
  }

  const gift = findGift(data?.giftId);

  if (!gift) {
    return reply(callback, {
      ok: false,
      message: "Gift not found"
    });
  }

  const quantity = Math.max(
    1,
    Math.min(10, Number(data?.quantity) || 1)
  );

  const totalCost = gift.price * quantity;

  if (
    !Number.isSafeInteger(totalCost) ||
    totalCost <= 0 ||
    Number(profile.coins || 0) < totalCost
  ) {
    return reply(callback, {
      ok: false,
      message: "Not enough coins"
    });
  }

  // Deduct sender coins.
  profile.coins -= totalCost;

  // Add receiver diamonds.
  partner.diamonds =
    (Number(partner.diamonds) || 0) + totalCost;

  partner.totalGifts =
    (Number(partner.totalGifts) || 0) + quantity;

  // Wallet history.
  addWalletHistory(
    profile,
    "gift",
    -totalCost,
    `Sent ${quantity} x ${gift.name} to CP Partner`
  );

  partner.walletHistory ||= [];

  partner.walletHistory.unshift({
    id: `cp_gift_${Date.now()}`,
    type: "gift",
    amount: totalCost,
    note: `Received ${quantity} x ${gift.name} from CP Partner`,
    date: Date.now()
  });

  partner.walletHistory =
    partner.walletHistory.slice(0, 100);

  // CP XP reward.
  const cpReward = Math.max(
    1,
    Math.floor(totalCost / 1000)
  );

  const xpAdded = addCPExperience(
    profile,
    partner,
    cpReward
  );
   
  // CP DAILY GIFT TASK REWARD
  const giftTaskReward = completeCPDailyTask(
    profile,
    partner,
    "send_cp_gift",
    10000,
    2000
  );
   
  db.giftTransactions ||= [];
  db.giftTransactions.unshift({id:"gift_tx_"+Date.now()+"_"+crypto.randomBytes(4).toString("hex"),type:"cp",senderId:String(user.id),senderName:String(user.name||"Huka User"),receiverId:String(partner.id),receiverName:String(partner.name||"Huka User"),giftId:String(gift.id),giftName:String(gift.name||"Gift"),quantity,unitPrice:Number(gift.price)||0,totalCost,roomId:"",roomName:"CP Partner",status:"completed",at:Date.now()});
  db.giftTransactions = db.giftTransactions.slice(0, 10000);
  addFamilyWeeklyPoints(user.id, "gift", totalCost);

  // Update online user coins.
  user.coins = profile.coins;

  const event = {
    senderId: user.id,
    senderName: user.name,
    receiverId: partner.id,
    receiverName: partner.name,
    giftId: gift.id,
    giftName: gift.name,
    giftIcon: gift.icon,
    quantity,
    totalCost,
    xpAdded,
    time: Date.now()
  };

  saveDB();

  // Update sender.
  socket.emit("profile-update", {
    id: user.id,
    coins: profile.coins,
    diamonds: profile.diamonds
  });

  socket.emit("cp-gift-sent", event);

  // Notify partner on all their active connections.
  for (const [socketId, onlineUser] of online.entries()) {
    if (onlineUser.id === partner.id) {
      io.to(socketId).emit("cp-gift-received", event);
      io.to(socketId).emit("profile-update", {
        id: partner.id,
        coins: partner.coins,
        diamonds: partner.diamonds
      });
    }
  }

  emitCPUpdate(user.id);
  emitCPUpdate(partner.id);

  reply(callback, {
    ok: true,
    message: "CP Gift sent successfully",
    coins: profile.coins,
    diamonds: partner.diamonds,
    xpAdded
  });

});
   

  /* ROOM MUSIC CONTROL - SERVER CHECKS OWNER / ADMIN PERMISSION */
  socket.on("room-music-play", (data, callback) => {
    const room = getRoom(socket), user = getUser(socket);
    if (!room || !user || !isMember(room, socket) || !isAdmin(room, user))
      return reply(callback, { ok: false, message: "Only Room Owner/Admin can control music." });
    const songId = clean(data?.songId, 80);
    if (!(room.musicPlaylist || []).some(song => song.id === songId))
      return reply(callback, { ok: false, message: "Song not found in playlist." });
    room.musicState = { status: "playing", songId, startedAt: Date.now(), currentTime: 0 };
    updateRoom(room); reply(callback, { ok: true });
  });

  socket.on("room-music-pause", (data, callback) => {
    const room = getRoom(socket), user = getUser(socket);
    if (!room || !user || !isMember(room, socket) || !isAdmin(room, user))
      return reply(callback, { ok: false, message: "Only Room Owner/Admin can control music." });
    const state = room.musicState || {};
    if (state.status === "playing") {
      state.currentTime = Math.max(0, (Date.now() - Number(state.startedAt || Date.now())) / 1000);
      state.status = "paused"; delete state.startedAt; room.musicState = state; updateRoom(room);
    }
    reply(callback, { ok: true });
  });

  socket.on("room-music-resume", (data, callback) => {
    const room = getRoom(socket), user = getUser(socket);
    if (!room || !user || !isMember(room, socket) || !isAdmin(room, user))
      return reply(callback, { ok: false, message: "Only Room Owner/Admin can control music." });
    const state = room.musicState || {};
    if (!(room.musicPlaylist || []).some(song => song.id === state.songId))
      return reply(callback, { ok: false, message: "Song not found." });
    state.status = "playing";
    state.startedAt = Date.now() - Math.max(0, Number(state.currentTime) || 0) * 1000;
    room.musicState = state; updateRoom(room); reply(callback, { ok: true });
  });

  socket.on("room-music-stop", (data, callback) => {
    const room = getRoom(socket), user = getUser(socket);
    if (!room || !user || !isMember(room, socket) || !isAdmin(room, user))
      return reply(callback, { ok: false, message: "Only Room Owner/Admin can control music." });
    room.musicState = { status: "stopped", songId: "", currentTime: 0 };
    updateRoom(room); reply(callback, { ok: true });
  });

  /* ONLINE SONG: official YouTube embeds play separately on each member device. */
  socket.on("room-online-music-share", (data, callback) => {
    const room=getRoom(socket), user=getUser(socket);
    if(!room||!user||!isMember(room,socket)||!isAdmin(room,user))return reply(callback,{ok:false,message:"Only Room Owner/Admin can share online songs."});
    if(!room.settings.allowYoutube)return reply(callback,{ok:false,message:"YouTube sharing is disabled in this room."});
    let url;try{url=new URL(clean(data?.url,500));}catch{return reply(callback,{ok:false,message:"Invalid YouTube link."});}
    const hosts=["youtube.com","www.youtube.com","m.youtube.com","music.youtube.com","youtu.be","www.youtu.be"];
    if(url.protocol!=="https:"||!hosts.includes(url.hostname))return reply(callback,{ok:false,message:"Only YouTube links are allowed."});
    let videoId="";
    if(url.hostname.includes("youtu.be"))videoId=url.pathname.split("/").filter(Boolean)[0]||"";
    else if(url.pathname==="/watch")videoId=url.searchParams.get("v")||"";
    else{const p=url.pathname.split("/").filter(Boolean);if(["embed","shorts","live"].includes(p[0]))videoId=p[1]||"";}
    if(!/^[A-Za-z0-9_-]{11}$/.test(videoId))return reply(callback,{ok:false,message:"YouTube video ID valid nahi hai."});
    room.onlineMusicState={status:"ready",videoId,currentTime:0,startedAt:0,sharedBy:user.name,updatedAt:Date.now()};
    updateRoom(room);reply(callback,{ok:true});
  });
  socket.on("room-online-music-play",(data,callback)=>{
    const room=getRoom(socket),user=getUser(socket);
    if(!room||!user||!isMember(room,socket)||!isAdmin(room,user))return reply(callback,{ok:false,message:"Only Room Owner/Admin can control online music."});
    const state=room.onlineMusicState||{};if(!state.videoId)return reply(callback,{ok:false,message:"Pehle online song share karo."});
    state.status="playing";state.startedAt=Date.now()-(Math.max(0,Number(state.currentTime)||0)*1000);room.onlineMusicState=state;
    updateRoom(room);reply(callback,{ok:true});
  });
  socket.on("room-online-music-pause",(data,callback)=>{
    const room=getRoom(socket),user=getUser(socket);
    if(!room||!user||!isMember(room,socket)||!isAdmin(room,user))return reply(callback,{ok:false,message:"Only Room Owner/Admin can control online music."});
    const state=room.onlineMusicState||{};
    if(state.status==="playing")state.currentTime=Math.max(0,(Date.now()-Number(state.startedAt||Date.now()))/1000);
    if(state.videoId)state.status="paused";room.onlineMusicState=state;
    updateRoom(room);reply(callback,{ok:true});
  });
  socket.on("room-online-music-stop",(data,callback)=>{
    const room=getRoom(socket),user=getUser(socket);
    if(!room||!user||!isMember(room,socket)||!isAdmin(room,user))return reply(callback,{ok:false,message:"Only Room Owner/Admin can control online music."});
    room.onlineMusicState={status:"stopped",videoId:"",currentTime:0,startedAt:0};
    updateRoom(room);reply(callback,{ok:true});
  });

  /* =======================================
     MIC STATE
  ======================================= */    

    socket.on("mic-state", (data, callback) => {
    if (getOwnerFeatureFlags().voiceChat !== true) return reply(callback,{ok:false,message:"Voice chat is temporarily disabled by Huka Owner."});

    const room = getRoom(socket);
    const user = getUser(socket);

    if (!room || !user || !isMember(room, socket)) {
      return reply(callback, { ok: false });
    }

    const micOn = data?.micOn !== undefined
      ? Boolean(data.micOn)
      : !Boolean(data?.muted);

    room.micStates.set(socket.id, micOn);
       
// FAMILY WEEKLY RANKING: VERIFIED MIC SESSION TIME
if (micOn && !socket.data.familyWeeklyMicStartedAt) socket.data.familyWeeklyMicStartedAt = Date.now();
if (!micOn && socket.data.familyWeeklyMicStartedAt) {
  const minutes = Math.floor((Date.now() - socket.data.familyWeeklyMicStartedAt) / 60000);
  if (minutes > 0) addFamilyWeeklyPoints(user.id, "voice", minutes);
  delete socket.data.familyWeeklyMicStartedAt;
}

// BOUNTY HUNTER: MIC TIME TRACKING
const micProfile = getProfile(socket);

if (micOn && !socket.data.bountyMicStartedAt) {
  socket.data.bountyMicStartedAt = Date.now();
}

if (!micOn && socket.data.bountyMicStartedAt) {
  const micMinutes = Math.floor(
    (Date.now() - socket.data.bountyMicStartedAt) / 60000
  );

  if (micProfile && micMinutes > 0) {
    addBountyProgress(micProfile, "micMinutes", micMinutes);
    saveDB();
  }

  delete socket.data.bountyMicStartedAt;
}
       
    io.to(room.id).emit("mic-update", {
      socketId: socket.id,
      userId: user.id,
      micOn
    });

    reply(callback, { ok: true });
  });

  /* =======================================
     FORCE MUTE
  ======================================= */

  socket.on("force-mute", (data, callback) => {
    const room = getRoom(socket);
    const user = getUser(socket);
    const targetId = clean(data?.userId, 20);

    if (!room || !isAdmin(room, user)) {
      return reply(callback, {
        ok: false,
        message: "Permission denied"
      });
    }

    let found = false;

    for (const socketId of room.members) {
      const member = online.get(socketId);

      if (member?.id === targetId) {
        room.micStates.set(socketId, false);

        io.to(socketId).emit("force-mute", {
          muted: true
        });

        io.to(room.id).emit("mic-update", {
          socketId,
          userId: targetId,
          micOn: false
        });

        found = true;
        break;
      }
    }

    reply(callback, {
      ok: found,
      message: found ? "Muted" : "User not found"
    });
  });

  /* =======================================
     ADMIN MANAGEMENT
  ======================================= */

  socket.on("add-room-admin", (data, callback) => {
    const room = getRoom(socket);
    const user = getUser(socket);
    const targetId = clean(data?.userId, 20);

    if (!room || !isOwner(room, user)) {
      return reply(callback, {
        ok: false,
        message: "Only owner can add admins"
      });
    }

    if (!db.profiles[targetId] || targetId === room.ownerId) {
      return reply(callback, {
        ok: false,
        message: "User not found"
      });
    }

    room.admins.add(targetId);

    reply(callback, { ok: true });

    updateRoom(room);
  });

  socket.on("remove-room-admin", (data, callback) => {
    const room = getRoom(socket);
    const user = getUser(socket);
    const targetId = clean(data?.userId, 20);

    if (!room || !isOwner(room, user)) {
      return reply(callback, {
        ok: false,
        message: "Only owner can remove admins"
      });
    }

    room.admins.delete(targetId);

    reply(callback, { ok: true });

    updateRoom(room);
  });

  /* =======================================
     KICK MEMBER
  ======================================= */

  socket.on("kick-member", (data, callback) => {
    const room = getRoom(socket);
    const user = getUser(socket);
    const targetId = clean(data?.userId, 20);

    if (!room || !isAdmin(room, user)) {
      return reply(callback, {
        ok: false,
        message: "Permission denied"
      });
    }

    if (targetId === room.ownerId) {
      return reply(callback, {
        ok: false,
        message: "Owner cannot be kicked"
      });
    }

    const targetMember = [...room.members]
      .map(socketId => ({ socketId, member: online.get(socketId) }))
      .find(entry => String(entry.member?.id) === String(targetId));

    if (!targetMember) {
      return reply(callback, { ok: false, message: "Member not found" });
    }

    if (room.admins.has(targetId) && !isOwner(room, user)) {
      return reply(callback, { ok: false, message: "Only the owner can kick an admin" });
    }

    const targetProfile = db.profiles[targetId] || {};
    room.kickedUsers ||= [];
    room.kickedUsers = room.kickedUsers.filter(entry => String(entry.userId) !== String(targetId));
    room.kickedUsers.push({
      userId: String(targetId),
      name: targetMember.member.name || "User",
      avatar: targetProfile.avatar || targetMember.member.avatar || "",
      kickedBy: String(user.id),
      kickedByName: user.name || "Admin",
      kickedAt: Date.now()
    });

    const targetSocket = io.sockets.sockets.get(targetMember.socketId);
    if (targetSocket) {
      targetSocket.emit("kicked-from-room", { message: "You were removed from this room" });
      leaveRoom(targetSocket);
    }

    updateRoom(room);
    reply(callback, { ok: true, message: "Member kicked from room" });
  });

  socket.on("unkick-member", (data, callback) => {
    const room = getRoom(socket);
    const user = getUser(socket);
    const targetId = clean(data?.userId, 20);

    if (!room || !isAdmin(room, user)) {
      return reply(callback, { ok: false, message: "Permission denied" });
    }

    room.kickedUsers ||= [];
    const before = room.kickedUsers.length;
    room.kickedUsers = room.kickedUsers.filter(entry => String(entry.userId) !== String(targetId));
    if (room.kickedUsers.length === before) {
      return reply(callback, { ok: false, message: "Kick record not found" });
    }

    updateRoom(room);
    reply(callback, { ok: true, message: "Kick removed. User can join again." });
  });

  /* =======================================
     MIC CONTROL
  ======================================= */

  socket.on("toggle-mic", (data, callback) => {
    if (getOwnerFeatureFlags().voiceChat !== true) return reply(callback,{ok:false,message:"Voice chat is temporarily disabled by Huka Owner."});

    const room = getRoom(socket);

    if (!room || !isMember(room, socket)) {
      return reply(callback, {
        ok: false,
        message: "Join a room first"
      });
    }

    const current = room.micStates.get(socket.id) !== false;
    const micOn = data?.micOn === undefined
      ? !current
      : Boolean(data.micOn);

    room.micStates.set(socket.id, micOn);

    io.to(room.id).emit("mic-update", {
      socketId: socket.id,
      micOn
    });

    updateRoom(room);

    reply(callback, {
      ok: true,
      micOn
    });
  });
   
  /* =======================================
     ROOM SETTINGS
  ======================================= */

  socket.on("update-room-settings", (data, callback) => {
    const room = getRoom(socket);
    const user = getUser(socket);

    if (!room || !user || !isMember(room, socket)) {
      return reply(callback, {
        ok: false,
        message: "Join a room first"
      });
    }
     
    if (!room.settings) {
       room.settings = {};
    }
     
    if (!isAdmin(room, user)) {
      return reply(callback, {
        ok: false,
        message: "Only Owner/Admin can update settings"
      });
    }

    if (data?.name !== undefined) {
      room.name = clean(data.name, 35) || room.name;
    }

    if (data?.description !== undefined) {
      room.settings.description = clean(data.description, 150);
    }

    if (data?.locked !== undefined) {
      if (!isOwner(room, user)) {
        return reply(callback, {
          ok: false,
          message: "Only owner can lock the room"
        });
      }

      room.settings.locked = Boolean(data.locked);
    }

    if (data?.allowYoutube !== undefined) {
      room.settings.allowYoutube = Boolean(data.allowYoutube);
    }

    if (data?.youtubeAllowed !== undefined) {
      room.settings.allowYoutube = Boolean(data.youtubeAllowed);
    }

    if (data?.seats !== undefined) {
      if (!isOwner(room, user)) {
        return reply(callback, {
          ok: false,
          message: "Only owner can change seat count"
        });
      }

      const count = Number(data.seats);

      if (!ALLOWED_SEATS.includes(count)) {
        return reply(callback, {
          ok: false,
          message: "Choose 9, 11, 15 or 20 seats"
        });
      }

      if (count < room.seats.length) {
        const removedSeats = room.seats.slice(count);

        if (removedSeats.some(Boolean)) {
          return reply(callback, {
            ok: false,
            message: "Some seats are occupied"
          });
        }
      }

      room.seats = Array(count)
        .fill(null)
        .map((_, index) => room.seats[index] || null);
    }

    // ROOM DP UPDATE
    if (data?.dp !== undefined) {
      if (!isOwner(room, user)) {
        return reply(callback, {
          ok: false,
          message: "Only room owner can change Room DP"
        });
      }

      const dp = String(data.dp || "");

      if (dp.length > 3 * 1024 * 1024) {
        return reply(callback, {
          ok: false,
          message: "Room DP is too large"
        });
      }

      if (dp && !dp.startsWith("data:image/")) {
        return reply(callback, {
          ok: false,
          message: "Invalid Room DP image"
        });
      }

      room.dp = dp;
    }

    updateRoom(room);

    io.to(room.id).emit("room-settings-update", {
      name: room.name,
      description: room.settings.description || "",
      locked: Boolean(room.settings.locked),
      allowYoutube: room.settings.allowYoutube !== false,
      seats: room.seats.length,
      dp: room.dp || ""
    });

    reply(callback, {
      ok: true,
      message: "Settings updated"
    });
  });

  /* ROOM THEME - ROOM OWNER ONLY */
  socket.on("update-room-theme", (data, callback) => {
    const room = getRoom(socket);
    const user = getUser(socket);
    if (!room || !user || !isMember(room, socket)) {
      return reply(callback, { ok: false, message: "Join a room first." });
    }
    if (!isOwner(room, user)) {
      return reply(callback, { ok: false, message: "Only Room Owner can change the room theme." });
    }
    const theme = String(data?.theme ?? "");
    const isPreset = /^(?:[0-9])$/.test(theme);
    const imagePayload = theme.split(",")[1] || "";
    const isImage = ["png", "jpeg", "jpg", "webp", "gif"].some(type => theme.startsWith("data:image/" + type + ";base64,")) && /^[A-Za-z0-9+/=]+$/.test(imagePayload);
    if (!isPreset && !isImage) {
      return reply(callback, { ok: false, message: "Invalid room theme." });
    }
    if (isImage && theme.length > 2800000) {
      return reply(callback, { ok: false, message: "Theme image maximum 2 MB honi chahiye." });
    }
    room.settings ||= {};
    room.settings.theme = theme;
    updateRoom(room);
    io.to(room.id).emit("room-theme-update", { theme });
    reply(callback, { ok: true, message: "Room theme updated." });
  });
   
  /* =======================================
     YOUTUBE SHARING
  ======================================= */

  socket.on("share-youtube", (data, callback) => {
    const room = getRoom(socket);
    const user = getUser(socket);

    if (!room || !user || !isMember(room, socket)) {
      return reply(callback, {
        ok: false,
        message: "Join a room first"
      });
    }

    if (!room.settings.allowYoutube) {
      return reply(callback, {
        ok: false,
        message: "YouTube sharing is disabled"
      });
    }

    if (!isAdmin(room, user)) {
      return reply(callback, {
        ok: false,
        message: "Only Owner/Admin can share links"
      });
    }

    let url;

    try {
      url = new URL(clean(data?.url, 500));
    } catch {
      return reply(callback, {
        ok: false,
        message: "Invalid link"
      });
    }

    const validHosts = [
      "youtube.com",
      "www.youtube.com",
      "m.youtube.com",
      "youtu.be",
      "www.youtu.be"
    ];

    if (url.protocol !== "https:" || !validHosts.includes(url.hostname)) {
      return reply(callback, {
        ok: false,
        message: "Only YouTube links are allowed"
      });
    }

    const event = {
      url: url.toString(),
      by: user.name,
      username: user.name,
      time: Date.now()
    };

    io.to(room.id).emit("youtube-shared", event);
    io.to(room.id).emit("youtube-link", event);

    reply(callback, { ok: true });
  });

  /* =======================================
     INBOX
  ======================================= */

  socket.on("get-notifications", callback => {
    const user = getUser(socket);
    if (!user) return reply(callback, { ok: false, message: "Register first" });
    const items = (db.notifications?.[String(user.id)] || []).slice(0, 100);
    reply(callback, { ok: true, notifications: items, unread: items.filter(item => !item.read).length });
  });

  socket.on("mark-notification-read", (data, callback) => {
    const user = getUser(socket);
    if (!user) return reply(callback, { ok: false, message: "Register first" });
    const items = db.notifications?.[String(user.id)] || [];
    const item = items.find(entry => entry.id === String(data?.id || ""));
    if (!item) return reply(callback, { ok: false, message: "Notification not found" });
    item.read = true; item.readAt = Date.now(); saveDB();
    reply(callback, { ok: true });
  });

  socket.on("get-inbox", callback => {
    const user = getUser(socket);

    if (!user) {
      return reply(callback, {
        ok: false,
        message: "Register first"
      });
    }

    const messages = db.inbox[user.id] || [];

    socket.emit("inbox-messages", messages);
    socket.emit("inbox-data", messages);

    reply(callback, {
      ok: true,
      messages
    });
  });

  socket.on("send-dm", (data, callback) => {
    const user = getUser(socket);
    const targetId = clean(data?.to, 20);
    const messageText = clean(data?.text, 500);

    if (!user || !db.profiles[targetId] || !messageText) {
      return reply(callback, {
        ok: false,
        message: "Invalid message"
      });
    }

    // Enforce blocks in both directions for private messages.
    const senderBlocks = Array.isArray(db.blockedUsers?.[String(user.id)])
      ? db.blockedUsers[String(user.id)].map(String)
      : [];
    const recipientBlocks = Array.isArray(db.blockedUsers?.[String(targetId)])
      ? db.blockedUsers[String(targetId)].map(String)
      : [];
    if (senderBlocks.includes(String(targetId)) || recipientBlocks.includes(String(user.id))) {
      return reply(callback, {
        ok: false,
        message: "Private Chat is unavailable because a block is active."
      });
    }

    const message = {
      from: user.name,
      fromId: user.id,
      fromAvatar: user.avatar || db.profiles[String(user.id)]?.avatar || "",
      to: db.profiles[targetId].name,
      toId: targetId,
      toAvatar: db.profiles[targetId]?.avatar || "",
      message: messageText,
      text: messageText,
      time: Date.now()
    };

    db.inbox[targetId] ||= [];
    db.inbox[user.id] ||= [];

    db.inbox[targetId].push(message);
    db.inbox[user.id].push(message);

    db.inbox[targetId] = db.inbox[targetId].slice(-500);
    db.inbox[user.id] = db.inbox[user.id].slice(-500);
    pushHukaNotification(targetId, { type: "message", title: "New message", message: String(user.name || "A Huka user") + " sent you a message.", data: { fromId: String(user.id) } });

    saveDB();

    for (const [socketId, onlineUser] of online.entries()) {
      if (onlineUser.id === targetId) {
        io.to(socketId).emit("new-dm", message);
      }
    }

    reply(callback, {
      ok: true,
      message
    });
  }); 

     /* =======================================
     WEBRTC SIGNALING
  ======================================= */

  socket.on("voice-offer", data => {
    if (getOwnerFeatureFlags().voiceChat !== true) return;

    const room = getRoom(socket);
    if (!room || !isMember(room, socket)) return;

    const targetId = clean(data?.to || data?.targetId, 100);
    const target = io.sockets.sockets.get(targetId);

    if (
      !target ||
      target.data.roomId !== room.id ||
      !data?.offer
    ) return;

    target.emit("voice-offer", {
      from: socket.id,
      offer: data.offer
    });
  });

  socket.on("voice-answer", data => {
    if (getOwnerFeatureFlags().voiceChat !== true) return;

    const room = getRoom(socket);
    if (!room || !isMember(room, socket)) return;

    const targetId = clean(data?.to || data?.targetId, 100);
    const target = io.sockets.sockets.get(targetId);

    if (
      !target ||
      target.data.roomId !== room.id ||
      !data?.answer
    ) return;

    target.emit("voice-answer", {
      from: socket.id,
      answer: data.answer
    });
  });

  socket.on("voice-ice", data => {
    if (getOwnerFeatureFlags().voiceChat !== true) return;

    const room = getRoom(socket);
    if (!room || !isMember(room, socket)) return;

    const targetId = clean(data?.to || data?.targetId, 100);
    const target = io.sockets.sockets.get(targetId);

    if (
      !target ||
      target.data.roomId !== room.id ||
      !data?.candidate
    ) return;

    target.emit("voice-ice", {
      from: socket.id,
      candidate: data.candidate
    });
  });

  /* =======================================
     PROFILE EXTRAS: WALLET / SVIP / MEDALS / FAMILY / CD KEY
  ======================================= */

  socket.on("get-wallet-history", callback => {
    const profile = getProfile(socket);
    if (!profile) return reply(callback, { ok: false, message: "Register first" });
    reply(callback, { ok: true, coins: Number(profile.coins) || 0, diamonds: Number(profile.diamonds) || 0, history: profile.walletHistory || [] });
  });

  // Return only actual Coin recharge transactions for the signed-in user's own profile.
  socket.on("get-coin-recharge-records", callback => {
    const profile = getProfile(socket);
    if (!profile) return reply(callback, { ok: false, message: "Register first" });

    const rechargeTypes = new Set(["coin_recharge", "coins_recharge", "coin_topup", "coin_top_up", "payment_coin_recharge"]);
    const records = (Array.isArray(profile.walletHistory) ? profile.walletHistory : [])
      .filter(item => rechargeTypes.has(String(item?.type || "").toLowerCase()))
      .slice(0, 100)
      .map(item => ({
        coins: Number(item.coins ?? item.coinsAdded ?? item.amount) || 0,
        paidAmount: item.paidAmount ?? item.pricePaid ?? item.currencyAmount ?? "",
        price: item.price ?? "",
        paymentMethod: String(item.paymentMethod || item.method || "").slice(0, 60),
        orderId: String(item.orderId || item.transactionId || item.id || "").slice(0, 120),
        status: String(item.status || "Successful").slice(0, 30),
        date: Number(item.date || item.createdAt || item.timestamp) || 0
      }));
    reply(callback, { ok: true, records });
  });

const SVIP_PLANS = [
  { id: "svip1", level: 1, price: 1000000 },
  { id: "svip2", level: 2, price: 2500000 },
  { id: "svip3", level: 3, price: 5000000 },
  { id: "svip4", level: 4, price: 10000000 },
  { id: "svip5", level: 5, price: 20000000 },
  { id: "svip6", level: 6, price: 30500000 },
  { id: "svip7", level: 7, price: 50000000 },
  { id: "svip8", level: 8, price: 70500000 },
  { id: "svip9", level: 9, price: 100000000 },
  { id: "svip10", level: 10, price: 150000000 },
  { id: "svip11", level: 11, price: 250000000 }
];

// GET SVIP
socket.on("get-svip", callback => {
  const profile = getProfile(socket);

  if (!profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const active = Number(profile.svipUntil) > Date.now();

  reply(callback, {
    ok: true,
    active,
    level: active ? Number(profile.svipLevel) || 1 : 0,
    until: Number(profile.svipUntil) || 0,
    coins: Number(profile.coins) || 0,
    plans: SVIP_PLANS.map(plan => ({
      ...plan,
      days: 30,
      name: `SVIP ${plan.level}`
    }))
  });
});

// BUY SVIP
socket.on("buy-svip", (data, callback) => {
  const profile = getProfile(socket);
  const user = getUser(socket);

  if (!profile || !user) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const plan = SVIP_PLANS.find(
    item => item.id === clean(data?.planId, 20)
  );

  if (!plan) {
    return reply(callback, {
      ok: false,
      message: "Invalid SVIP plan"
    });
  }

  profile.coins = Number(profile.coins) || 0;

  if (profile.coins < plan.price) {
    return reply(callback, {
      ok: false,
      message: "Not enough Coins"
    });
  }

  profile.coins -= plan.price;

  const start = Math.max(
    Date.now(),
    Number(profile.svipUntil) || 0
  );

  profile.svipUntil = start + 30 * 86400000;
  profile.svipLevel = plan.level;

  addWalletHistory(
    profile,
    "purchase",
    -plan.price,
    `Bought SVIP ${plan.level} - 30 Days`
  );

  user.coins = profile.coins;

  saveDB();

  socket.emit("profile-update", {
    id: user.id,
    coins: profile.coins,
    svipUntil: profile.svipUntil,
    svipLevel: profile.svipLevel
  });
   
  const currentRoom = getRoom(socket);

  if (currentRoom) {
    updateRoom(currentRoom);
  }
   
  reply(callback, {
    ok: true,
    message: `SVIP ${plan.level} activated for 30 days!`,
    coins: profile.coins,
    level: profile.svipLevel,
    until: profile.svipUntil
  });
});
   
// =====================================
// HUKA SVIP DAILY REWARDS
// =====================================

const SVIP_DAILY_REWARDS = {
  1: 10000,
  2: 25000,
  3: 50000,
  4: 100000,
  5: 200000,
  6: 300000,
  7: 500000,
  8: 750000,
  9: 1000000,
  10: 1500000,
  11: 2500000
};

// GET DAILY REWARD STATUS
socket.on("get-svip-daily-reward", (data, callback) => {
  const profile = getProfile(socket);

  if (!profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const level = Number(profile.svipLevel || 0);
  const expiry = Number(profile.svipUntil || 0);

  if (level < 1 || level > 11 || expiry <= Date.now()) {
    return reply(callback, {
      ok: false,
      message: "Active SVIP required"
    });
  }

  const lastClaim = Number(profile.svipDailyLastClaim || 0);
  const nextClaim = lastClaim + 86400000;

  reply(callback, {
    ok: true,
    level,
    reward: SVIP_DAILY_REWARDS[level],
    claimed: lastClaim > 0 && Date.now() < nextClaim,
    nextClaim
  });
});

// CLAIM DAILY REWARD
socket.on("claim-svip-daily-reward", (data, callback) => {
  const profile = getProfile(socket);
  const user = getUser(socket);

  if (!profile || !user) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const level = Number(profile.svipLevel || 0);
  const expiry = Number(profile.svipUntil || 0);

  if (level < 1 || level > 11 || expiry <= Date.now()) {
    return reply(callback, {
      ok: false,
      message: "Active SVIP required"
    });
  }

  const now = Date.now();
  const lastClaim = Number(profile.svipDailyLastClaim || 0);

  if (lastClaim > 0 && now - lastClaim < 86400000) {
    return reply(callback, {
      ok: false,
      message: "Daily reward already claimed"
    });
  }

  const reward = SVIP_DAILY_REWARDS[level];

  profile.coins = (Number(profile.coins) || 0) + reward;
  profile.svipDailyLastClaim = now;

  user.coins = profile.coins;

  addWalletHistory(
    profile,
    "reward",
    reward,
    `SVIP ${level} Daily Reward`
  );

  saveDB();

  socket.emit("profile-update", {
    id: user.id,
    coins: profile.coins
  });

  reply(callback, {
    ok: true,
    message: `${reward} Coins received!`,
    reward,
    coins: profile.coins,
    level,
    nextClaim: now + 86400000
  });
});
   
  socket.on("get-medals", callback => {
    const p = getProfile(socket);
    if (!p) return reply(callback, {ok:false,message:"Profile not found"});
    p.medals = Array.isArray(p.medals) ? p.medals : [];
    const bounty = ensureBountyHunterState(p);
    const rooms = Math.max(Number(p.roomJoins)||0, Number(bounty.progress?.roomsVisited)||0);
    const gifts = Math.max(0, Number(p.totalGifts)||0);
    const level = Math.max(1, Number(p.level)||1);
    const familyAwards = Array.isArray(p.familyWeeklyAwards) ? p.familyWeeklyAwards : [];
    const rocketRewards = (Array.isArray(p.walletHistory)?p.walletHistory:[]).filter(item=>String(item.type||"")==="rocket_reward");
    const rocketTop = rocketRewards.some(item=>/Top [1-3] reward/i.test(String(item.note||"")));
    const rocketFirst = rocketRewards.some(item=>/Top 1 reward/i.test(String(item.note||"")));
    const svipActive = Number(p.svipUntil) > Date.now();
    const definitions = [
      {id:"first_room",name:"Room Explorer",icon:"🎙️",category:"special",description:"Join your first voice room.",earned:rooms>=1,progressText:`Rooms visited: ${rooms}/1`},
      {id:"room_rover",name:"Room Traveller",icon:"🧭",category:"special",description:"Visit 10 different rooms.",earned:(Number(bounty.progress?.roomsVisited)||0)>=10,progressText:`Different rooms: ${Number(bounty.progress?.roomsVisited)||0}/10`},
      {id:"room_legend",name:"Room Legend",icon:"🌟",category:"special",description:"Visit 25 different rooms.",earned:(Number(bounty.progress?.roomsVisited)||0)>=25,progressText:`Different rooms: ${Number(bounty.progress?.roomsVisited)||0}/25`},
      {id:"gifter",name:"Gift Receiver",icon:"🎁",category:"special",description:"Receive your first gift.",earned:gifts>=1,progressText:`Gifts received: ${gifts}/1`},
      {id:"gift_collector",name:"Gift Collector",icon:"💝",category:"special",description:"Receive 10 gifts.",earned:gifts>=10,progressText:`Gifts received: ${gifts}/10`},
      {id:"gift_master",name:"Gift Master",icon:"💎",category:"special",description:"Receive 50 gifts.",earned:gifts>=50,progressText:`Gifts received: ${gifts}/50`},
      {id:"level_5",name:"Rising Star",icon:"⭐",category:"special",description:"Reach Huka Level 5.",earned:level>=5,progressText:`Current level: ${level}/5`},
      {id:"level_10",name:"Huka Pro",icon:"🏅",category:"special",description:"Reach Huka Level 10.",earned:level>=10,progressText:`Current level: ${level}/10`},
      {id:"svip",name:"SVIP Member",icon:"👑",category:"vip",description:"Activate an SVIP membership.",earned:svipActive,progressText:svipActive?"Active SVIP membership":"Activate an SVIP membership to unlock."},
      {id:"svip_elite",name:"SVIP Elite",icon:"💫",category:"vip",description:"Reach an active SVIP level 7 or higher.",earned:svipActive && Number(p.svipLevel)>=7,progressText:`Active SVIP level: ${svipActive?Number(p.svipLevel)||0:0}/7`},
      {id:"svip_legend",name:"SVIP Legend",icon:"🏆",category:"vip",description:"Reach active SVIP level 11.",earned:svipActive && Number(p.svipLevel)>=11,progressText:`Active SVIP level: ${svipActive?Number(p.svipLevel)||0:0}/11`},
      {id:"family_top3",name:"Family Rank Star",icon:"🥉",category:"rank",description:"Finish in the top 3 of your Family weekly member ranking.",earned:familyAwards.some(item=>Number(item.rank)>=1 && Number(item.rank)<=3),progressText:"Earn a top 3 weekly Family member ranking."},
      {id:"family_champion",name:"Family Champion",icon:"🥇",category:"rank",description:"Finish at rank 1 in a Family weekly member ranking.",earned:familyAwards.some(item=>Number(item.rank)===1),progressText:"Reach rank 1 in a weekly Family member ranking."},
      {id:"rocket_participant",name:"Rocket Event Participant",icon:"🚀",category:"event",description:"Receive a reward for taking part in a Rocket Event.",earned:rocketRewards.length>0,progressText:"Take part in a Rocket Event to unlock."},
      {id:"rocket_podium",name:"Rocket Event Top 3",icon:"🏆",category:"event",description:"Finish in the top 3 of a Rocket Event.",earned:rocketTop,progressText:"Finish in the top 3 of a Rocket Event."},
      {id:"rocket_champion",name:"Rocket Champion",icon:"👑",category:"rank",description:"Finish first in a Rocket Event.",earned:rocketFirst,progressText:"Reach rank 1 in a Rocket Event."}
    ];
    const saved = new Map(p.medals.filter(item=>item && typeof item==="object").map(item=>[String(item.id),item]));
    let changed = false;
    const medals = definitions.map(definition => {
      const previous = saved.get(definition.id);
      const earned = Boolean(definition.earned || previous?.earned);
      const record = {...definition,earned,unlockedAt:earned?(Number(previous?.unlockedAt)||Date.now()):0};
      if (earned && (!previous || !previous.unlockedAt)) changed = true;
      return record;
    });
    p.medals = medals;
    if (changed) saveDB();
    reply(callback,{ok:true,medals,unlockedCount:medals.filter(item=>item.earned).length,totalCount:medals.length});
  });

/* =========================================
   HUKA FAMILY SYSTEM
   Owner + Admin + Members + Family Chat
========================================= */

function getFamilyMemberInfo(memberId, family) {
  const profile = db.profiles[String(memberId)] || {};

  return {
    id: memberId,
    name: profile.username || profile.name || "Huka User",
    avatar: profile.avatar || profile.dp || "",
    role: memberId === family.ownerId
      ? "Owner"
      : (family.admins || []).includes(memberId)
        ? "Admin"
        : "Member"
  };
}

function getFamilyData(family) {
  if (!family) return null;

  family.members ||= [];
  family.admins ||= [];
  family.chat ||= [];

  return {
    id: family.id,
    name: family.name,
    logo: family.logo || "👨‍👩‍👧‍👦",
    introduction: family.introduction || "",
    country: family.country || "",
    code: family.code,
    ownerId: family.ownerId,
    members: family.members.map(id =>
      getFamilyMemberInfo(id, family)
    ),
    memberCount: family.members.length,
    admins: family.admins,
    createdAt: family.createdAt,
    weeklyRanking: getFamilyWeeklyRanking(family),
    weeklyHistory: family.weeklyHistory || []
  };
}

function familyBroadcast(family) {
  if (!family) return;
  io.to("family_" + family.id).emit("family:updated", getFamilyData(family));
}

/* =========================================
   GET FAMILY
========================================= */

socket.on("get-family", callback => {
  const p = getProfile(socket);
  const u = getUser(socket);

  if (!p || !u) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const family = p.familyId
    ? db.families[p.familyId]
    : null;

  if (!family) {
    const activeSvipLevel = Number(p.svipUntil) > Date.now() ? Number(p.svipLevel) || 0 : 0;
    return reply(callback, {
      ok: true,
      family: null,
      activeSvipLevel,
      canCreateFamily: activeSvipLevel >= 7 && activeSvipLevel <= 11
    });
  }

  family.members ||= [];
  family.admins ||= [];
  family.chat ||= [];

  socket.join("family_" + family.id);

  reply(callback, {
    ok: true,
    family: getFamilyData(family),
    weeklyRanking: getFamilyWeeklyRanking(family),
    chat: family.chat.slice(-50)
  });
});


/* CREATE FAMILY */

socket.on("create-family", (data, callback) => {
  const p = getProfile(socket);
  const u = getUser(socket);

  if (!p || !u) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const activeSvipLevel = Number(p.svipUntil) > Date.now() ? Number(p.svipLevel) || 0 : 0;
  if (activeSvipLevel < 7 || activeSvipLevel > 11) {
    return reply(callback, {
      ok: false,
      message: "Only active SVIP 7, 8, 9, 10 or 11 members can create a Family. Join an existing Family or upgrade your SVIP."
    });
  }

  if (p.familyId && db.families[p.familyId]) {
    return reply(callback, {
      ok: false,
      message: "Leave your current family first"
    });
  }

  const name = clean(data?.name, 30);
  const logo = clean(data?.logo || "👨‍👩‍👧‍👦", 8);
  const introduction = clean(data?.introduction || "", 240);
  const country = clean(data?.country || "", 60);
  const allowedCountries = ["India","Saudi Arabia","Bangladesh","Pakistan","Nepal","UAE","Other"];

  if (country && !allowedCountries.includes(country)) {
    return reply(callback, { ok:false, message:"Please choose a valid Family country." });
  }
  if (introduction.length > 240) {
    return reply(callback, { ok:false, message:"Family introduction is too long." });
  }

  if (name.length < 3) {
    return reply(callback, {
      ok: false,
      message: "Family name must be at least 3 characters"
    });
  }

  const id = "F" + Date.now() +
    Math.random().toString(36).slice(2, 6).toUpperCase();

  let code;

  do {
    code = Math.random()
      .toString(36)
      .slice(2, 8)
      .toUpperCase();
  } while (
    Object.values(db.families).some(f => f.code === code)
  );

  const family = {
    id,
    name,
    logo,
    introduction,
    country: country || "India",
    code,
    ownerId: u.id,
    admins: [],
    members: [u.id],
    chat: [],
    createdAt: Date.now()
  };

  db.families[id] = family;
  p.familyId = id;

  socket.join("family_" + id);

  saveDB();

  reply(callback, {
    ok: true,
    family: getFamilyData(family)
  });

  familyBroadcast(family);
});


/* =========================================
   JOIN FAMILY
========================================= */

socket.on("join-family", (data, callback) => {
  const p = getProfile(socket);
  const u = getUser(socket);

  if (!p || !u) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  if (p.familyId && db.families[p.familyId]) {
    return reply(callback, {
      ok: false,
      message: "You are already in a family"
    });
  }

  const code = clean(data?.code, 12).toUpperCase();

  const family = Object.values(db.families)
    .find(f => f.code === code);

  if (!family) {
    return reply(callback, {
      ok: false,
      message: "Family code not found"
    });
  }

  family.members ||= [];
  family.admins ||= [];
  family.chat ||= [];

  if (family.members.length >= 50) {
    return reply(callback, {
      ok: false,
      message: "Family is full"
    });
  }

  if (family.members.some(id => String(id) === String(u.id))) {
    return reply(callback, {
      ok: false,
      message: "Already a family member"
    });
  }

  family.members.push(u.id);
  p.familyId = family.id;

  socket.join("family_" + family.id);

  saveDB();

  reply(callback, {
    ok: true,
    family: getFamilyData(family)
  });

  familyBroadcast(family);
});


/* =========================================
   PROMOTE MEMBER TO ADMIN - OWNER ONLY
========================================= */

socket.on("family-promote-admin", (data, callback) => {
  const p = getProfile(socket);
  const u = getUser(socket);

  if (!p || !u || !p.familyId) {
    return reply(callback, {
      ok: false,
      message: "Family not found"
    });
  }

  const family = db.families[p.familyId];

  if (!family || String(family.ownerId) !== String(u.id)) {
    return reply(callback, {
      ok: false,
      message: "Only Owner can manage Admins"
    });
  }

  const memberId = String(data?.memberId || "");

  if (!family.members.some(id => String(id) === memberId)) {
    return reply(callback, {
      ok: false,
      message: "Member not found"
    });
  }

  family.admins ||= [];

  if (String(family.ownerId) === memberId) {
    return reply(callback, {
      ok: false,
      message: "Owner is already the highest role"
    });
  }

  if (family.admins.some(id => String(id) === memberId)) {
    return reply(callback, {
      ok: false,
      message: "This member is already an Admin"
    });
  }

  family.admins.push(memberId);

  saveDB();

  reply(callback, {
    ok: true,
    message: "Member promoted to Admin"
  });

  familyBroadcast(family);
});
   

/* REMOVE ADMIN - OWNER ONLY */

socket.on("family-remove-admin", (data, callback) => {
  const p = getProfile(socket);
  const u = getUser(socket);

  if (!p || !u || !p.familyId) {
    return reply(callback, {
      ok: false,
      message: "Family not found"
    });
  }

  const family = db.families[p.familyId];

    if (!family || String(family.ownerId) !== String(u.id)) {
    return reply(callback, {
      ok: false,
      message: "Only Owner can remove Admins"
    });
  }

  const memberId = String(data?.memberId);
   
  if (!(family.admins || []).some(id => String(id) === memberId)) {
    return reply(callback, {
      ok: false,
      message: "Admin not found"
    });
}
   
  family.admins = (family.admins || [])
    .filter(id => String(id) !== memberId);

  saveDB();

  reply(callback, {
    ok: true,
    message: "Admin removed"
  });

  familyBroadcast(family);
});


/* REMOVE FAMILY MEMBER */

socket.on("family-remove-member", (data, callback) => {
  const p = getProfile(socket);
  const u = getUser(socket);

  if (!p || !u || !p.familyId) {
    return reply(callback, {
      ok: false,
      message: "Family not found"
    });
  }

  const family = db.families[p.familyId];

  if (!family) {
    return reply(callback, {
      ok: false,
      message: "Family not found"
    });
  }

  const memberId = String(data?.memberId);
  const isOwner = String(family.ownerId) === String(u.id);
  const isAdmin = (family.admins || [])
    .some(id => String(id) === String(u.id));

  if (!isOwner && !isAdmin) {
    return reply(callback, {
      ok: false,
      message: "Only Owner or Admin can remove members"
    });
  }

  if (memberId === String(family.ownerId)) {
    return reply(callback, {
      ok: false,
      message: "Owner cannot be removed"
    });
  }

  const targetIsAdmin = (family.admins || [])
    .some(id => String(id) === memberId);

  if (targetIsAdmin && !isOwner) {
    return reply(callback, {
      ok: false,
      message: "Only Owner can remove an Admin"
    });
  }

  if (!family.members.some(id => String(id) === memberId)) {
    return reply(callback, {
      ok: false,
      message: "Member not found"
    });
  }

  family.members = family.members
    .filter(id => String(id) !== memberId);

  family.admins = (family.admins || [])
    .filter(id => String(id) !== memberId);
   
// Removed member ke sabhi active sockets ko family room se nikalo
for (const [socketId, connectedSocket] of io.sockets.sockets) {
    const connectedUser = getUser(connectedSocket);

    if (connectedUser && String(connectedUser.id) === memberId) {
        connectedSocket.leave("family_" + family.id);

        connectedSocket.emit("family:removed", {
            message: "You have been removed from this family."
        });
    }
     }
   
  Object.values(db.profiles).forEach(profile => {
    if (String(profile.id) === memberId) {
      profile.familyId = "";
    }
  });

  saveDB();

  reply(callback, {
    ok: true,
    message: "Member removed"
  });

  familyBroadcast(family);
});


/* FAMILY CHAT */

socket.on("family-chat", (data, callback) => {
  const p = getProfile(socket);
  const u = getUser(socket);

  if (!p || !u || !p.familyId) {
    return reply(callback, {
      ok: false,
      message: "Join a family first"
    });
  }

  const family = db.families[p.familyId];

  if (!family || !(family.members || []).some(id => String(id) === String(u.id))) {
    return reply(callback, {
      ok: false,
      message: "Family not found"
    });
  }

  const message = clean(data?.message, 300);

  if (!message) {
    return reply(callback, {
      ok: false,
      message: "Write a message first"
    });
  }

  family.chat ||= [];

  const chatMessage = {
    id: "FC" + Date.now(),
    userId: u.id,
    username: p.username || p.name || "Huka User",
    message,
    time: Date.now()
  };

  family.chat.push(chatMessage);

  family.chat = family.chat.slice(-100);

  saveDB();

  io.to("family_" + family.id).emit(
    "family:chat",
    chatMessage
  );

  reply(callback, {
    ok: true
  });
});


/* LEAVE FAMILY */

socket.on("leave-family", callback => {
  const p = getProfile(socket);
  const u = getUser(socket);

  if (!p || !u || !p.familyId) {
    return reply(callback, {
      ok: false,
      message: "You are not in a family"
    });
  }

  const family = db.families[p.familyId];

  if (family) {
    family.members ||= [];
    family.admins ||= [];

    family.members = family.members
      .filter(id => String(id) !== String(u.id));

    family.admins = family.admins
      .filter(id => String(id) !== String(u.id));

    if (String(family.ownerId) === String(u.id)) {
      const nextOwner =
        family.admins[0] || family.members[0];

      if (nextOwner) {
        family.ownerId = nextOwner;
        family.admins = family.admins
          .filter(id => String(id) !== String(nextOwner));
      }
    }

     // Leave karne wale user ke sabhi active sockets ko family room se nikalo
    for (const [socketId, connectedSocket] of io.sockets.sockets) {
      const connectedUser = getUser(connectedSocket);

      if (connectedUser && String(connectedUser.id) === String(u.id)) {
        connectedSocket.leave("family_" + family.id);
      }
    }

    if (family.members.length === 0) {
      delete db.families[family.id];
    } else {
      familyBroadcast(family);
    }
  }

  p.familyId = "";

  saveDB();

  reply(callback, {
    ok: true,
    message: "You left the family"
  });
});

  socket.on("redeem-cdkey", (data, callback) => {
    const p = getProfile(socket); const u = getUser(socket);
    if (!p || !u) return reply(callback, { ok: false, message: "Register first" });
    const code = clean(data?.code, 30).toUpperCase(); const key = db.cdKeys[code];
    if (!key) return reply(callback, { ok: false, message: "Invalid CD-KEY" });
    if (key.enabled === false) return reply(callback, { ok: false, message: "This CD-KEY is disabled" });
    if (Number(key.expiresAt) > 0 && Number(key.expiresAt) <= Date.now()) return reply(callback, { ok: false, message: "This CD-KEY has expired" });
    key.usedBy ||= []; key.redemptions ||= []; p.redeemedKeys ||= [];
    if (key.usedBy.includes(u.id) || p.redeemedKeys.includes(code)) return reply(callback, { ok: false, message: "This key has already been used" });
    const usageLimit = Number(key.usageLimit) || 0;
    if (usageLimit > 0 && key.usedBy.length >= usageLimit) return reply(callback, { ok: false, message: "This CD-KEY has reached its usage limit" });
    const reward = Math.max(0, Number(key.reward) || 0);
    if (!Number.isSafeInteger(reward) || reward < 1) return reply(callback, { ok: false, message: "This CD-KEY has no valid reward" });
    key.usedBy.push(u.id); key.redemptions.push({profileId:String(u.id),name:String(p.name||u.name||"Huka User"),at:Date.now(),reward});
    p.redeemedKeys.push(code); p.coins = (Number(p.coins) || 0) + reward; u.coins = p.coins;
    addWalletHistory(p, "reward", reward, `CD-KEY ${code}`); saveDB();
    socket.emit("profile-update", { id: u.id, coins: p.coins });
    reply(callback, { ok: true, reward, coins: p.coins, message: `You received ${reward.toLocaleString()} Coins` });
  });

  socket.on("delete-my-account", async (data, callback) => {
    const user = getUser(socket);
    const profile = getProfile(socket);
    if (!user || !profile) return reply(callback, { ok: false, message: "Please log in again before deleting your account." });
    if (!firebaseReady || !firestore) return reply(callback, { ok: false, message: "Account deletion is temporarily unavailable. Please contact Huka Support." });
    const userId = String(user.id);
    const googleUid = String(socket.data.googleUid || "");
    if (!googleUid || String(socket.data.userId || "") !== userId) return reply(callback, { ok: false, message: "Your verified Google session could not be confirmed. Please log in again." });
    let decoded;
    try {
      decoded = await admin.auth().verifyIdToken(String(data?.idToken || ""));
    } catch (_) {
      return reply(callback, { ok: false, message: "Your Google session has expired. Please log in again and retry." });
    }
    if (String(decoded.uid || "") !== googleUid) return reply(callback, { ok: false, message: "Account verification failed. Please log in again." });
    if (userId === "100002") return reply(callback, { ok: false, message: "The primary Owner account cannot be deleted from the user screen. Contact the project administrator for a verified ownership and transfer review." });

    let before = null;
    try {
      // Leave active rooms before removing the account record.
      leaveRoom(socket);
      before = cloneForFirestore(db);
      const identityKeys = new Set(["userid","profileid","memberid","fromid","toid","senderid","receiverid","createdby","updatedby","targetid","inviterid","inviteeid","hostuserid","adminuserid","staffuserid","googleuid","uid"]);
      const idListKeys = new Set(["following","followers","memberids","userids","blockedids","adminids","moderatorids","hostids","members","users","participants","admins","moderators","hosts","memberlist"]);
      const scrubReferences = (value, parentKey = "") => {
        if (Array.isArray(value)) {
          return value
            .filter(item => {
              if (item && typeof item === "object") {
                return !Object.entries(item).some(([key, itemValue]) => {
                  const normalizedKey = String(key).toLowerCase();
                  const identityMatch = identityKeys.has(normalizedKey) && (String(itemValue) === userId || String(itemValue) === googleUid);
                  const listEntryMatch = idListKeys.has(String(parentKey).toLowerCase()) && ["id","hukaid"].includes(normalizedKey) && String(itemValue) === userId;
                  return identityMatch || listEntryMatch;
                });
              }
              return !(idListKeys.has(String(parentKey).toLowerCase()) && (String(item) === userId || String(item) === googleUid));
            })
            .map(item => scrubReferences(item, parentKey));
        }
        if (!value || typeof value !== "object") return value;
        const matchesDeletedUser = Object.entries(value).some(([key, itemValue]) =>
          identityKeys.has(String(key).toLowerCase()) && (String(itemValue) === userId || String(itemValue) === googleUid)
        );
        const cleaned = {};
        for (const [key, itemValue] of Object.entries(value)) {
          const normalizedKey = String(key).toLowerCase();
          if (identityKeys.has(normalizedKey) && (String(itemValue) === userId || String(itemValue) === googleUid)) continue;
          if (matchesDeletedUser && ["name","username","displayname","avatar","email","googleemail"].includes(normalizedKey)) {
            cleaned[key] = normalizedKey === "avatar" ? "" : "Deleted User";
            continue;
          }
          cleaned[key] = scrubReferences(itemValue, key);
        }
        return cleaned;
      };

      delete db.profiles[userId];
      delete db.googleAccounts[googleUid];
      for (const mapName of ["inbox","notifications","blockedUsers","staffRoles","coinSellers"]) {
        if (db[mapName] && typeof db[mapName] === "object") delete db[mapName][userId];
      }
      db.supportTickets = Object.fromEntries(Object.entries(db.supportTickets || {}).filter(([, ticket]) => String(ticket?.userId || "") !== userId));
      db.cpRequests = Object.fromEntries(Object.entries(db.cpRequests || {}).filter(([, request]) => String(request?.fromId || "") !== userId && String(request?.toId || "") !== userId));
      for (const mapName of FIRESTORE_MAPS) {
        if (["googleAccounts","accountDeletionAudit"].includes(mapName)) continue;
        if (db[mapName] && typeof db[mapName] === "object") db[mapName] = scrubReferences(db[mapName], mapName);
      }
      db.accountDeletionAudit ||= {};
      const deletionId = "DEL-" + Date.now().toString(36).toUpperCase() + "-" + crypto.randomBytes(3).toString("hex").toUpperCase();
      db.accountDeletionAudit[deletionId] = { id: deletionId, completedAt: Date.now(), outcome: "completed" };
      const auditEntries = Object.entries(db.accountDeletionAudit).sort((a,b) => Number(b[1]?.completedAt || 0) - Number(a[1]?.completedAt || 0)).slice(0, 500);
      db.accountDeletionAudit = Object.fromEntries(auditEntries);

      saveDB();
      await persistFirestoreSnapshot(cloneForFirestore(db));
      await admin.auth().deleteUser(googleUid);

      for (const [socketId, onlineUser] of online.entries()) {
        if (String(onlineUser.id) === userId) {
          online.delete(socketId);
          const connectedSocket = io.sockets.sockets.get(socketId);
          if (connectedSocket && connectedSocket.id !== socket.id) connectedSocket.disconnect(true);
        }
      }
      reply(callback, { ok: true, message: "Your Huka account and linked Google sign-in have been deleted." });
      setTimeout(() => socket.disconnect(true), 250);
      io.emit("online-count", getPublicOnlineCount());
    } catch (error) {
      console.error("Huka account deletion failed:", error?.message || error);
      if (before) {
        try {
          db = before;
          saveDB();
          await persistFirestoreSnapshot(cloneForFirestore(db));
        } catch (restoreError) {
          console.error("Huka account deletion rollback failed:", restoreError?.message || restoreError);
        }
      }
      return reply(callback, { ok: false, message: "We could not complete account deletion. Your request was not confirmed as complete. Please contact Huka Support." });
    }
  });

  socket.on("create-support-ticket", (data, callback) => {
    const user = getUser(socket);
    const profile = getProfile(socket);
    if (!user || !profile) return reply(callback, {ok:false,message:"Please login first."});
    db.supportTickets ||= {};
    const category = clean(data?.category, 40) || "Other";
    const allowedCategories = ["Account & Login","Account Deletion","Coins & Wallet","SVIP","Payment","Report a User","Technical Issue","Other"];
    if (!allowedCategories.includes(category)) return reply(callback,{ok:false,message:"Choose a valid support category."});
    const subject = clean(data?.subject, 80);
    const message = clean(data?.message, 1500);
    if (subject.length < 3) return reply(callback,{ok:false,message:"Subject must be at least 3 characters."});
    if (message.length < 10) return reply(callback,{ok:false,message:"Please write at least 10 characters."});
    const openCount = Object.values(db.supportTickets).filter(t =>
      String(t.userId) === String(user.id) && t.status !== "resolved"
    ).length;
    if (openCount >= 5) return reply(callback,{ok:false,message:"You have 5 open tickets. Please wait for a reply."});
    const id = "HKS-" + Date.now().toString(36).toUpperCase() + "-" + crypto.randomBytes(2).toString("hex").toUpperCase();
    const ticket = {id,userId:String(user.id),userName:clean(profile.name || user.name || "Huka User",30),
      userAvatar:String(profile.avatar || ""),category,subject,message,status:"pending",replies:[],
      history:[{status:"pending",createdAt:Date.now()}],createdAt:Date.now(),updatedAt:Date.now()};
    db.supportTickets[id] = ticket;
    saveDB();
    reply(callback,{ok:true,message:"Support request submitted. Ticket ID: "+id,ticket:{id,status:ticket.status,subject:ticket.subject}});
  });

  socket.on("send-support-message", (data, callback) => {
    const user=getUser(socket), ticketId=String(data?.ticketId||"").trim(), message=clean(data?.message,1500);
    if(!user)return reply(callback,{ok:false,message:"Please login first."});
    const ticket=db.supportTickets?.[ticketId];
    if(!ticket||String(ticket.userId)!==String(user.id))return reply(callback,{ok:false,message:"Support ticket not found."});
    if(ticket.status==="resolved")return reply(callback,{ok:false,message:"This ticket is resolved. Submit a new ticket for more help."});
    if(message.length<2)return reply(callback,{ok:false,message:"Write at least 2 characters."});
    ticket.replies||=[];ticket.replies.unshift({text:message,staffId:String(user.id),staffName:String(ticket.userName||"User"),senderRole:"user",createdAt:Date.now()});
    ticket.replies=ticket.replies.slice(0,50);ticket.status="in_progress";ticket.updatedAt=Date.now();saveDB();
    reply(callback,{ok:true,message:"Message sent to Customer Service."});
  });
  socket.on("get-my-support-tickets", (callback) => {
    const user = getUser(socket);
    if (!user) return reply(callback,{ok:false,message:"Please login first."});
    const tickets = Object.values(db.supportTickets || {}).filter(t=>String(t.userId)===String(user.id))
      .sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0)).slice(0,30)
      .map(t=>({id:t.id,category:t.category||"General Help",subject:t.subject,message:t.message,status:t.status,createdAt:t.createdAt,
        updatedAt:t.updatedAt,replies:(t.replies||[]).map(r=>({text:r.text,staffName:r.staffName,createdAt:r.createdAt}))}));
    reply(callback,{ok:true,tickets});
  });

  socket.on("send-profile-feedback", (data, callback) => {
    const p = getProfile(socket); const u = getUser(socket);
    if (!p || !u) return reply(callback, { ok: false, message: "Register first" });
    const message = clean(data?.message, 500);
    if (message.length < 5) return reply(callback, { ok: false, message: "Please enter at least 5 characters" });
    p.feedback ||= []; p.feedback.unshift({ message, date: Date.now() }); p.feedback = p.feedback.slice(0, 20); saveDB();
    reply(callback, { ok: true, message: "Feedback submitted" });
  });

   
/* =========================================
   CP SPACE REQUESTS AND PARTNERS
========================================= */

// GET CP SPACE
socket.on("get-cp-space", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  ensureCPProfile(profile);

  const today = getIndiaDate();

  profile.cpDailyTaskClaims ||= {};
  profile.cpDailyBonusClaims ||= {};

  if (profile.cpTaskDate !== today) {
    profile.cpTaskDate = today;
    profile.cpDailyTaskClaims = {};
    profile.cpDailyBonusClaims = {};
  }

  // CURRENT USER DETAILS
  const selfData = {
    id: user.id,
    name: profile.name || user.name || "Huka User",
    avatar: profile.avatar || ""
  };

  // CP PARTNER
  const partner = profile.cpPartnerId
    ? db.profiles[profile.cpPartnerId]
    : null;

  const incomingRequests = Object.values(db.cpRequests)
    .filter(request => request.toId === user.id)
    .map(request => ({
      id: request.id,
      fromId: request.fromId,
      fromName: db.profiles[request.fromId]?.name || "Huka User",
      fromAvatar: db.profiles[request.fromId]?.avatar || ""
    }));

  const outgoingRequests = Object.values(db.cpRequests)
    .filter(request => request.fromId === user.id)
    .map(request => ({
      id: request.id,
      toId: request.toId,
      toName: db.profiles[request.toId]?.name || "Huka User"
    }));

  let partnerData = null;

  if (partner && partner.cpPartnerId === user.id) {
    ensureCPProfile(partner);

    const pairedAt = Number(profile.cpPairedAt) || 0;

    const daysTogether = pairedAt
      ? Math.max(
          1,
          Math.floor((Date.now() - pairedAt) / 86400000) + 1
        )
      : 0;

    partnerData = {
      id: partner.id,
      name: partner.name || "CP Partner",
      avatar: partner.avatar || "",
      level: getCPLevel(profile.cpXP),
      xp: profile.cpXP,
      pairedAt,
      daysTogether,
      anniversaryDate: pairedAt
        ? new Date(pairedAt).toISOString().slice(0, 10)
        : "",
      memories: profile.cpMemories || []
    };
  }

  saveDB();

  reply(callback, {
    ok: true,

    // USER AND PARTNER
    self: selfData,
    partner: partnerData,

    pairedAt: profile.cpPairedAt || 0,
    progress: getCPProgress(profile),

    incomingRequests,
    outgoingRequests,

    // CP DAILY TASK STATUS
    taskDate: profile.cpTaskDate,
    dailyTaskClaims: profile.cpDailyTaskClaims || {},
    dailyBonusClaims: profile.cpDailyBonusClaims || {}
  });
});

   
/* =========================================
   CP MEMORIES SYSTEM
========================================= */

// SAVE CP MEMORY
socket.on("add-cp-memory", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  ensureCPProfile(profile);

  const partner = db.profiles[profile.cpPartnerId];

  if (!partner || partner.cpPartnerId !== user.id) {
    return reply(callback, {
      ok: false,
      message: "CP Partner not found"
    });
  }

  const title = String(data?.title || "").trim().slice(0, 60);
  const description = String(data?.description || "")
    .trim()
    .slice(0, 300);

  if (!title) {
    return reply(callback, {
      ok: false,
      message: "Memory title required"
    });
  }

  const memory = {
    id: "cp_memory_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
    title,
    description,
    createdBy: user.id,
    createdByName: user.name,
    createdAt: Date.now()
  };

  profile.cpMemories.unshift(memory);
  partner.cpMemories ||= [];
  partner.cpMemories.unshift({ ...memory });

  profile.cpMemories = profile.cpMemories.slice(0, 50);
  partner.cpMemories = partner.cpMemories.slice(0, 50);
 
  // CP MEMORY DAILY TASK REWARD
  const taskReward = completeCPDailyTask(
    profile,
    partner,
    "save_memory",
    10000,
    2000
  );

  if (!taskReward.ok) {
    console.log("CP Memory Task:", taskReward.message);
            }
   
  saveDB();

  emitCPUpdate(user.id);
  emitCPUpdate(partner.id);

  reply(callback, {
    ok: true,
    message: "CP Memory saved successfully",
    memory
  });
});


// DELETE CP MEMORY
socket.on("delete-cp-memory", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  ensureCPProfile(profile);

  const partner = db.profiles[profile.cpPartnerId];

  if (!partner || partner.cpPartnerId !== user.id) {
    return reply(callback, {
      ok: false,
      message: "CP Partner not found"
    });
  }

  const memoryId = String(data?.memoryId || "");

  const memory = profile.cpMemories.find(
    item => item.id === memoryId
  );

  if (!memory) {
    return reply(callback, {
      ok: false,
      message: "Memory not found"
    });
  }

  profile.cpMemories = profile.cpMemories.filter(
    item => item.id !== memoryId
  );

  partner.cpMemories = (partner.cpMemories || []).filter(
    item => item.id !== memoryId
  );

  saveDB();

  emitCPUpdate(user.id);
  emitCPUpdate(partner.id);

  reply(callback, {
    ok: true,
    message: "CP Memory deleted"
  });
});

   
// SEND CP REQUEST
socket.on("send-cp-request", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const targetId = clean(data?.userId, 20);
  const target = db.profiles[targetId];

  if (!target || targetId === user.id) {
    return reply(callback, {
      ok: false,
      message: "Invalid user"
    });
  }

  ensureCPProfile(profile);
  ensureCPProfile(target);

  if (profile.cpPartnerId || target.cpPartnerId) {
    return reply(callback, {
      ok: false,
      message: "One of the users already has a CP Partner"
    });
  }

  const existing = Object.values(db.cpRequests).find(request =>
    (request.fromId === user.id && request.toId === targetId) ||
    (request.fromId === targetId && request.toId === user.id)
  );

  if (existing) {
    return reply(callback, {
      ok: false,
      message: "A CP request is already pending"
    });
  }

  const requestId =
    "CP_" + Date.now() + "_" +
    Math.random().toString(36).slice(2, 8);

  db.cpRequests[requestId] = {
    id: requestId,
    fromId: user.id,
    toId: targetId,
    createdAt: Date.now()
  };

  saveDB();

  emitCPUpdate(targetId);

  reply(callback, {
    ok: true,
    message: "CP Request sent",
    requestId
  });
});


// ACCEPT OR REJECT CP REQUEST
socket.on("respond-cp-request", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const requestId = clean(data?.requestId, 100);
  const request = db.cpRequests[requestId];

  if (!request || request.toId !== user.id) {
    return reply(callback, {
      ok: false,
      message: "CP request not found"
    });
  }

  const sender = db.profiles[request.fromId];

  if (!sender) {
    delete db.cpRequests[requestId];
    saveDB();

    return reply(callback, {
      ok: false,
      message: "User not found"
    });
  }

  if (data?.accept !== true) {
    delete db.cpRequests[requestId];
    saveDB();

    emitCPUpdate(request.fromId);

    return reply(callback, {
      ok: true,
      message: "CP request rejected"
    });
  }

  ensureCPProfile(profile);
  ensureCPProfile(sender);

  if (profile.cpPartnerId || sender.cpPartnerId) {
    return reply(callback, {
      ok: false,
      message: "One of the users already has a CP Partner"
    });
  }

  profile.cpPartnerId = sender.id;
  sender.cpPartnerId = user.id;

  profile.cpXP = 0;
  sender.cpXP = 0;

  profile.cpWeeklyXP = 0;
  sender.cpWeeklyXP = 0;

  profile.cpMonthlyXP = 0;
  sender.cpMonthlyXP = 0;

  profile.cpDailyXP = 0;
  sender.cpDailyXP = 0;

  profile.cpPairedAt = Date.now();
  sender.cpPairedAt = Date.now();

  // Remove requests involving either partner.
  for (const [id, item] of Object.entries(db.cpRequests)) {
    if (
      item.fromId === user.id ||
      item.toId === user.id ||
      item.fromId === sender.id ||
      item.toId === sender.id
    ) {
      delete db.cpRequests[id];
    }
  }

  saveDB();

  emitCPUpdate(user.id);
  emitCPUpdate(sender.id);

  reply(callback, {
    ok: true,
    message: "CP Partner connected"
  });
});


// UNPAIR CP PARTNER
socket.on("unpair-cp", (data, callback) => {
  const user = getUser(socket);
  const profile = getProfile(socket);

  if (!user || !profile) {
    return reply(callback, {
      ok: false,
      message: "Register first"
    });
  }

  const partnerId = profile.cpPartnerId;

  if (!partnerId) {
    return reply(callback, {
      ok: false,
      message: "You do not have a CP Partner"
    });
  }

  const partner = db.profiles[partnerId];

  profile.cpPartnerId = "";
  profile.cpXP = 0;
  profile.cpWeeklyXP = 0;
  profile.cpMonthlyXP = 0;
  profile.cpDailyXP = 0;

  if (partner && partner.cpPartnerId === user.id) {
    partner.cpPartnerId = "";
    partner.cpXP = 0;
    partner.cpWeeklyXP = 0;
    partner.cpMonthlyXP = 0;
    partner.cpDailyXP = 0;
  }

  saveDB();

  emitCPUpdate(user.id);
  emitCPUpdate(partnerId);

  reply(callback, {
    ok: true,
    message: "CP Partner removed"
  });
});


// CP WEEKLY AND MONTHLY RANKING
socket.on("get-cp-ranking", (data, callback) => {
  const period = data?.period === "monthly"
    ? "monthly"
    : "weekly";

  const pairs = [];
  const added = new Set();

  for (const profile of Object.values(db.profiles)) {
    ensureCPProfile(profile);

    const partnerId = profile.cpPartnerId;
    if (!partnerId || added.has(profile.id)) continue;

    const partner = db.profiles[partnerId];

    if (!partner || partner.cpPartnerId !== profile.id) {
      continue;
    }

    added.add(profile.id);
    added.add(partner.id);

    const xp = period === "monthly"
      ? profile.cpMonthlyXP
      : profile.cpWeeklyXP;

    pairs.push({
      userId: profile.id,
      partnerId: partner.id,
      name: profile.name,
      partnerName: partner.name,
      avatar: profile.avatar || "",
      partnerAvatar: partner.avatar || "",
      level: getCPLevel(profile.cpXP),
      xp
    });
  }

  pairs.sort((a, b) => b.xp - a.xp);

  reply(callback, {
    ok: true,
    period,
    ranking: pairs.slice(0, 50)
  });
});
   
  /* =======================================
     DISCONNECT
  ======================================= */

  socket.on("disconnect", () => {
    leaveRoom(socket);
    online.delete(socket.id);

    io.emit("online-count", getPublicOnlineCount());
  });

});

/* HUKA FAMILY: AUTOMATIC WEEKLY RANKING CLOSE (IST WEEK KEY) */
setInterval(() => {
  let changed = false;
  for (const family of Object.values(db.families || {})) {
    if (!family) continue;
    const before = family.weeklyRanking?.weekKey || "";
    ensureFamilyWeeklyRanking(family);
    if (before && before !== family.weeklyRanking?.weekKey) {
      familyBroadcast(family);
      changed = true;
    }
  }
  if (changed) saveDB();
}, 60 * 1000);

/* BOUNTY HUNTER: 5 SEAT TIMER UPDATE */

setInterval(() => {
  for (const room of rooms.values()) {
    updateBountyFiveSeatTimer(room);

    db.rooms ||= {};

    if (db.rooms[room.id]) {
      db.rooms[room.id].bountyFiveSeatDate =
        room.bountyFiveSeatDate;

      db.rooms[room.id].bountyFiveSeatRemainderMs =
        room.bountyFiveSeatRemainderMs;
    }
  }

  saveDB();
}, 60000);

function recordRuntimeError(kind, error, context = "") {
  db.runtimeErrors ||= {};
  const id = "ERR-" + Date.now() + "-" + crypto.randomBytes(3).toString("hex");
  db.runtimeErrors[id] = { id, at: Date.now(), kind: String(kind).slice(0, 40), context: String(context).slice(0, 120), message: String(error?.message || error || "Unknown error").slice(0, 300) };
  const keep = Object.values(db.runtimeErrors).sort((a,b) => b.at-a.at).slice(0, 200);
  db.runtimeErrors = Object.fromEntries(keep.map(item => [item.id, item]));
  console.error("[HUKA_RUNTIME]", kind, context, error?.stack || error);
  saveDB();
}

app.use((error, req, res, next) => {
  recordRuntimeError("http_error", error, String(req.method || "") + " " + String(req.path || "").slice(0, 80));
  if (res.headersSent) return next(error);
  res.status(500).json({ ok: false, message: "A server error occurred. The issue has been recorded for Owner review." });
});

process.on("unhandledRejection", reason => recordRuntimeError("unhandled_rejection", reason, "process"));

/* =========================================
   START SERVER
========================================= */

async function startServer() {
  if (firestore) {
    try {
      await loadFirestoreDB();
      runAutomaticFirestoreBackup().catch(error => recordRuntimeError("automatic_backup_failed", error, "startup"));
      setInterval(() => runAutomaticFirestoreBackup().catch(error => recordRuntimeError("automatic_backup_failed", error, "scheduled")), 60 * 60 * 1000);
    } catch (error) {
      console.error("Firestore startup load failed:", error.message);
      console.error("Server will not start to avoid using unsaved local-only data.");
      process.exit(1);
      return;
    }
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log("=================================");
    console.log("HUKA VOICE CHAT SERVER STARTED");
    console.log("Port:", PORT);
    console.log("Public folder:", PUBLIC_DIR);
    console.log("Gifts:", GIFTS.length);
    console.log("Frames:", FRAMES.length);
    console.log("Firestore:", firestore ? "enabled" : "disabled");
    console.log("=================================");
  });
}

startServer();
