/**
 * Huka Voice Chat source-level security smoke tests.
 * Run with: npm test
 *
 * These tests inspect route guards and security controls in server.js.
 * They do not replace live Firebase, browser, database, or deployment tests.
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const server = fs.readFileSync(path.join(root, "server.js"), "utf8");
const ownerPage = fs.readFileSync(path.join(root, "public", "owner.html"), "utf8");
const staffPage = fs.readFileSync(path.join(root, "public", "staff.html"), "utf8");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

function route(method, routePath) {
  const escaped = routePath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("app\\." + method + "\\(\\s*['\"]" + escaped + "['\"]\\s*,([\\s\\S]{0,180})").exec(server)?.[1] || "";
}

test("package exposes npm test", () => {
  assert.match(pkg.scripts?.test || "", /node --check server\.js && node --test/);
});

test("health endpoints are present", () => {
  assert.match(server, /app\.get\(["']\/health["']/);
  assert.match(server, /app\.get\(["']\/api\/health["']/);
});

test("Legacy key-only Owner login is disabled", () => {
  const start = server.indexOf('app.post("/api/owner/login"');
  const end = server.indexOf('app.post("/api/owner/google-login"', start);
  const handler = server.slice(start, end);
  assert.match(handler, /status\(403\)/);
  assert.match(handler, /Key-only Owner login is disabled/);
  assert.doesNotMatch(ownerPage, /id="loginForm"/);
  assert.doesNotMatch(ownerPage, /ownerKey/);
});

test("Owner Google login requires verified Google token and exact configured Owner UID", () => {
  const start = server.indexOf('app.post("/api/owner/google-login"');
  const end = server.indexOf('app.post("/api/owner/logout"', start);
  const handler = server.slice(start, end);
  assert.ok(start >= 0 && end > start, "Owner Google login route must be present");
  assert.match(handler, /verifyIdToken\(idToken,true\)/);
  assert.match(handler, /sign_in_provider !== "google.com"/);
  assert.match(handler, /email_verified !== true/);
  assert.match(handler, /decoded\.uid\) !== ownerUid/);
  assert.match(handler, /ensureGoogleLoginProfile\(decoded,"Huka Owner"\)/);
  assert.match(handler, /identity\.id\) !== "100001"/);
  assert.match(handler, /hukaOwnerSessions\.set/);
  assert.match(ownerPage, /ownerGoogleLogin/);
  assert.match(ownerPage, /Continue with Google/);
  assert.match(ownerPage, /api\/owner\/google-login/);
});
test("Owner-only staff permission and emergency controls are guarded", () => {
  assert.match(server, /app\.post\(["']\/api\/owner\/staff\/permissions["'],\s*requireHukaOwner/);
  assert.match(server, /app\.post\(["']\/api\/owner\/staff\/emergency-access["'],\s*requireHukaOwner/);
  assert.match(server, /staffAccessBlocked/);
});

test("Staff approval request endpoint requires a staff session", () => {
  assert.match(server, /app\.post\(["']\/api\/staff\/approval-requests["'],\s*requireHukaStaff/);
});

test("Staff Google login requires a non-revoked verified Google provider token", () => {
  const start = server.indexOf('app.post("/api/staff/google-login"');
  const end = server.indexOf("function requireHukaCoinSeller", start);
  const handler = server.slice(start, end);
  assert.ok(start >= 0 && end > start, "Staff Google login route must be present");
  assert.match(handler, /verifyIdToken\(idToken, true\)/);
  assert.match(handler, /firebase\?\.sign_in_provider/);
  assert.match(handler, /email_verified !== true/);
});

test("Google account link and change endpoints require Owner", () => {
  assert.match(server, /app\.post\(["']\/api\/owner\/accounts\/link-google["'],\s*requireHukaOwner/);
  assert.match(server, /app\.post\(["']\/api\/owner\/accounts\/change-google["'],\s*requireHukaOwner/);
  assert.match(server, /admin\.auth\(\)\.verifyIdToken/);
});

test("backup export and restore endpoints require Owner", () => {
  assert.match(server, /app\.get\(["']\/api\/owner\/backup["'],\s*requireHukaOwner/);
  assert.match(server, /app\.post\(["']\/api\/owner\/backup\/restore["'],\s*requireHukaOwner/);
  assert.match(server, /confirmText[\s\S]{0,100}RESTORE/);
});

test("Owner and Staff panels include their expected security workflows", () => {
  assert.match(ownerPage, /Backup/i);
  assert.match(ownerPage, /Permission/i);
  assert.match(staffPage, /approval/i);
});


test("Google login requires a verified Google provider token and Owner UID enrollment", () => {
  assert.match(server, /verifyIdToken\(idToken, true\)/);
  assert.match(server, /sign_in_provider\s*!==\s*["']google\.com["']/);
  assert.match(server, /email_verified\s*!==\s*true/);
  assert.match(server, /HUKA_OWNER_GOOGLE_UID/);
  assert.match(server, /Owner Google account setup is still required/);
});

test("Google UID registry uses a valid Firestore document subcollection path", () => {
  assert.match(server, /doc\(["']registry["']\)\.collection\(["']google_users["']\)/);
  assert.doesNotMatch(server, /collection\(["']huka_voice_chat_auth["']\)\.collection\(["']google_users["']\)/);
});

test("Owner Huka ID cannot be mapped to a second Google UID", () => {
  const start = server.indexOf("async function ensureGoogleLoginProfile");
  const end = server.indexOf("function getUser(socket)", start);
  const handler = server.slice(start, end);
  assert.match(handler, /where\(["']hukaId["'],\s*["']==["'],\s*["']100001["']\)/);
  assert.match(handler, /ownerMappings\.docs\.some\(doc => doc\.id !== firestoreDocId\(uid\)\)/);
});

test("New Google ID allocation checks the authoritative UID registry before reservation", () => {
  const start = server.indexOf("async function ensureGoogleLoginProfile");
  const end = server.indexOf("function getUser(socket)", start);
  const handler = server.slice(start, end);
  assert.match(handler, /where\(["']hukaId["'],\s*["']==["'],\s*String\(candidate\)\)/);
  assert.match(handler, /candidateMappings\.empty/);
});

test("New Google identities use a dedicated Firestore mapping and transactional ID reservation", () => {
  assert.match(server, /collection\(["']huka_voice_chat_auth["']\)/);
  assert.match(server, /collection\(["']google_users["']\)/);
  assert.match(server, /firestore\.runTransaction/);
  assert.match(server, /Math\.max\(100011/);
  assert.match(server, /The next reserved Google Huka ID is occupied by legacy data/);
  assert.match(server, /tx\.create\(reservedProfileRef/);
});

test("Legacy Google Huka IDs are adopted only with verified profile and conflict checks", () => {
  const start = server.indexOf("async function ensureGoogleLoginProfile");
  const end = server.indexOf("function getUser(socket)", start);
  const handler = server.slice(start, end);
  assert.ok(start >= 0 && end > start, "Google identity provisioner must be present");
  assert.match(handler, /db\.googleAccounts\?\.\[uid\]/);
  assert.match(handler, /legacyProfile\.id\) !== legacyMappedId/);
  assert.match(handler, /duplicateUidProfile/);
  assert.match(handler, /duplicateLegacyId/);
  assert.match(handler, /registry\.where\(["']hukaId["'],\s*["']==["'],\s*legacyMappedId\)/);
  assert.match(handler, /tx\.create\(uidRef,\{uid,hukaId:legacyMappedId,kind:["']legacy_migration["']/);
  assert.match(handler, /No account data was changed/);
  assert.match(handler, /No changes were made/);
});

test("Manual backup restore preserves live Google identity mappings and never rolls back the allocator", () => {
  const start = server.indexOf('app.post("/api/owner/backup/restore"');
  const end = server.indexOf('app.get("/api/owner/complaints"', start);
  const restoreHandler = server.slice(start, end);
  assert.ok(start >= 0 && end > start, "backup restore handler must be present");
  assert.match(restoreHandler, /googleLoginAccounts:\s*objectOrEmpty\(db\.googleLoginAccounts\)/);
  assert.match(restoreHandler, /nextGoogleUserId:\s*Math\.max\(100011,\s*Number\(db\.nextGoogleUserId\)/);
});

test("Automatic backups include authoritative Google UID mappings", () => {
  assert.match(server, /authUsersSnapshot\s*=\s*await firestore\.collection\(["']huka_voice_chat_auth["']\)/);
  assert.match(server, /googleAuthMappingsBackedUp/);
  assert.match(server, /identitySnapshotConsistent: false/);
  assert.match(server, /identitySnapshotNote/);
});

test("Login page offers Google first and keeps staff login on the same Google flow", () => {
  const loginPage = fs.readFileSync(path.join(root, "public", "login.html"), "utf8");
  assert.match(loginPage, /Continue with Google/);
  assert.match(loginPage, /auth\.signInWithPopup/);
  assert.match(loginPage, /fetch\(["']\/api\/auth\/google["']/);
  assert.match(loginPage, /function staffGoogleLogin\(\)\s*\{[\s\S]*?window\.location\.assign\(["']\/staff["']\)/);
  assert.doesNotMatch(loginPage, /googleLogin\(["']\/staff["']\)/);
  assert.doesNotMatch(loginPage, /Mobile Number Login/);
  const staffPage = fs.readFileSync(path.join(root, "public", "staff.html"), "utf8");
  assert.match(staffPage, /fetch\(["']\/api\/staff\/google-login["']/);
});


test("Home and room registration do not trust client-stored Huka IDs", () => {
  const home = fs.readFileSync(path.join(root, "public", "index.html"), "utf8");
  const room = fs.readFileSync(path.join(root, "public", "room.js"), "utf8");
  const homeRegister = home.slice(home.indexOf("socket.emit('register'"), home.indexOf("socket.emit('register'") + 500);
  const roomRegister = room.slice(room.indexOf('socket.emit("register"'), room.indexOf('socket.emit("register"') + 500);
  assert.doesNotMatch(homeRegister, /profileId\s*:/);
  assert.doesNotMatch(roomRegister, /profileId\s*:/);
  assert.match(homeRegister, /idToken\s*:/);
  assert.match(roomRegister, /idToken\s*:/);
});

test("Huka ID mapping validator accepts six-digit and longer sequential IDs", () => {
  assert.ok(server.includes('if (!/^\\d{6,}$/.test(mappedId) || Number(mappedId) < 100011'));

});

test("Google identity backup restore is Owner-only, dry-run first, and merge-only", () => {
  assert.match(server, /app\.post\(["']\/api\/owner\/google-identities\/restore["'],\s*requireHukaOwner/);
  const start = server.indexOf('app.post("/api/owner/google-identities/restore"');
  const end = server.indexOf('app.get("/api/owner/complaints"', start);
  const handler = server.slice(start, end);
  assert.ok(start >= 0 && end > start, "Google identity restore route must be present");
  assert.match(handler, /dryRun/);
  assert.match(handler, /RESTORE GOOGLE IDENTITIES/);
  assert.match(handler, /firestore\.runTransaction/);
  assert.match(handler, /tx\.create/);
  assert.match(handler, /if \(!dryRun\)/);
  assert.match(handler, /identitySnapshotConsistent !== true/);
  assert.doesNotMatch(handler, /batch\.set/);
  assert.match(handler, /liveByUid/);
  assert.match(handler, /liveByHukaId/);
  assert.match(handler, /profile\.googleUid/);
  assert.match(handler, /\/\^\\d\{6,\}\$\//, "numeric Huka ID validator must use a digit class");
  assert.match(handler, /missing\.length > 400/);
  assert.match(handler, /hukaId === "100001"/);
  assert.doesNotMatch(handler, /batch\.delete|\.delete\(/);
});

test("Owner Panel exposes dry-run-first Google identity recovery controls", () => {
  assert.match(server, /app\.get\(["']\/api\/owner\/google-identities\/backups["'],\s*requireHukaOwner/);
  assert.match(ownerPage, /googleIdentityBackupSelect/);
  assert.match(ownerPage, /previewGoogleIdentityRestore/);
  assert.match(ownerPage, /applyGoogleIdentityRestore/);
  assert.match(ownerPage, /RESTORE GOOGLE IDENTITIES/);
  assert.match(ownerPage, /google-identities\/restore/);
  assert.match(ownerPage, /googleIdentityRestorePreview/);
});

test("Owner Panel inline JavaScript parses", () => {
  const scripts = [...ownerPage.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1].trim()).filter(Boolean);
  assert.ok(scripts.length > 0, "Owner Panel inline scripts must be present");
  scripts.forEach((script,index) => { try { new vm.Script(script,{filename:"owner-inline-"+index+".js"}); } catch (error) { assert.fail("Owner inline script "+index+" failed: "+error.stack); } });
});

test("Owner Google UID enrollment rejects conflicting legacy and profile mappings", () => {
  const start = server.indexOf("if (uid === ownerUid)");
  const end = server.indexOf("const transactionResult", start);
  const ownerBranch = server.slice(start, end);
  assert.ok(start >= 0 && end > start, "Owner identity branch must be present");
  assert.match(ownerBranch, /ownerProfile\.googleUid/);
  assert.match(ownerBranch, /db\.googleAccounts\?\.\[uid\]/);
  assert.match(ownerBranch, /db\.googleLoginAccounts\[uid\]/);
  assert.match(ownerBranch, /duplicateUidProfile/);
  assert.match(ownerBranch, /Owner Google identity conflicts with an existing profile mapping/);
});


test("Social room state requires both a registered user and current room membership", () => {
  const start = server.indexOf('socket.on("social-room-state"');
  const end = server.indexOf('socket.on("lucky-packet-create"', start);
  const handler = server.slice(start, end);
  assert.ok(start >= 0 && end > start, "social-room-state handler must be present");
  assert.match(handler, /const user = getUser\(socket\)/);
  assert.match(handler, /!user \|\| !room \|\| !isMember\(room, socket\)/);
});

test("Every private Socket.IO handler requires a registered user session", () => {
  const connectionStart = server.indexOf('io.on("connection"');
  const connectionEnd = server.lastIndexOf("});");
  assert.ok(connectionStart >= 0 && connectionEnd > connectionStart, "Socket.IO connection handler must be present");
  const connection = server.slice(connectionStart, connectionEnd);
  const handlerPattern = /socket\.on\((['"])(.*?)\1\s*,\s*(?:async\s*)?\([^)]*\)\s*=>\s*\{/gs;
  const handlers = [...connection.matchAll(handlerPattern)];
  assert.ok(handlers.length >= 50, "Expected the room and account Socket.IO handlers to be scanned");
  for (let index = 0; index < handlers.length; index++) {
    const eventName = handlers[index][2];
    // Public read-only catalog/room discovery and socket lifecycle cleanup do not expose account data.
    if (["register", "link-google-account", "get-rooms", "room-list", "leave-room", "get-gifts", "disconnect"].includes(eventName)) continue;
    const bodyStart = handlers[index].index + handlers[index][0].length;
    const bodyEnd = index + 1 < handlers.length ? handlers[index + 1].index : connection.length;
    const body = connection.slice(bodyStart, bodyEnd);
    assert.match(body, /getUser\(socket\)|getProfile\(socket\)|online\.get\(socket\.id\)|socket\.data\.userId|isMember\(room,\s*socket\)/,
      "Socket.IO event " + eventName + " must check the registered session");
  }
});
