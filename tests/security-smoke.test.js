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

test("Owner login has rate limiting and secure key comparison", () => {
  assert.match(server, /HUKA_OWNER_KEY/);
  assert.match(server, /timingSafeEqual/);
  assert.match(server, /hukaOwnerLoginAttempts/);
  assert.match(server, /15\s*\*\s*60\s*\*\s*1000/);
});

test("Owner-only staff permission and emergency controls are guarded", () => {
  assert.match(server, /app\.post\(["']\/api\/owner\/staff\/permissions["'],\s*requireHukaOwner/);
  assert.match(server, /app\.post\(["']\/api\/owner\/staff\/emergency-access["'],\s*requireHukaOwner/);
  assert.match(server, /staffAccessBlocked/);
});

test("Staff approval request endpoint requires a staff session", () => {
  assert.match(server, /app\.post\(["']\/api\/staff\/approval-requests["'],\s*requireHukaStaff/);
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


test("Account deletion is wired in the app and requires verified Google identity", () => {
  const profilePage = fs.readFileSync(path.join(root, "public", "profile.html"), "utf8");
  assert.match(profilePage, /id="hukaDeleteAccountNow"/);
  assert.match(profilePage, /emitRequest\("delete-my-account",\s*\{\s*idToken:\s*hukaIdToken\s*\}\)/);
  assert.match(server, /socket\.on\("delete-my-account",\s*async\s*\(data, callback\)/);
  assert.match(server, /admin\.auth\(\)\.verifyIdToken/);
  assert.match(server, /admin\.auth\(\)\.deleteUser\(googleUid\)/);
  assert.match(server, /accountDeletion:\s*\(firebaseReady && firestore\)\s*\?\s*"enabled"\s*:\s*"unavailable"/);
});

test("Owner identity is Huka ID 100002", () => {
  assert.match(server, /const ownerProfileId = "100002"/);
  assert.match(ownerPage, /Huka ID 100002/);
});

test("One-time test coin grant remains isolated to its original profile", () => {
  const grantRoute = server.slice(server.indexOf('app.post("/api/admin/grant-test-coins"'), server.indexOf("const ALLOWED_SEATS", server.indexOf('app.post("/api/admin/grant-test-coins"')));
  assert.match(grantRoute, /db\.profiles\["100003"\]/);
  assert.match(grantRoute, /profileId: "100003"/);
  assert.doesNotMatch(grantRoute, /100002/);
});
