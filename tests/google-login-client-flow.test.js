"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = name => fs.readFileSync(path.join(__dirname, "..", "public", name), "utf8");

test("Google login page sends Firebase ID token to the server and uses a fixed redirect", () => {
  const html = read("login.html");
  assert.match(html, /signInWithPopup\(provider\)/);
  assert.match(html, /user\.getIdToken\(\)/);
  assert.match(html, /fetch\(["']\/api\/auth\/google["']/);
  assert.match(html, /idToken:\s*idToken/);
  assert.match(html, /redirectPath === ["']\/staff["'] \? ["']\/staff["'] : ["']\/index\.html["']/);
  assert.doesNotMatch(html, /window\.location\.(?:href|replace)\s*=\s*[^;]*data\./);
});

test("Home page waits for Firebase auth and includes a fresh token in Socket.IO registration", () => {
  const html = read("index.html");
  assert.match(html, /firebase\.auth\(\)/);
  assert.match(html, /onAuthStateChanged\(async user/);
  assert.match(html, /user\.getIdToken\(true\)/);
  assert.match(html, /socket\.auth\s*=\s*\{idToken:hukaIdToken\}/);
  assert.match(html, /socket\.emit\(['"]register['"],\s*\{[\s\S]*?idToken:hukaIdToken/);
  assert.match(html, /startHukaAuthSocket\(socket\)/);
});

test("Room page initializes Firebase auth before connecting and registers with a fresh token", () => {
  const html = read("room.html");
  const js = read("room.js");
  assert.match(html, /firebase-auth-compat\.js/);
  assert.match(js, /firebase\.initializeApp\(HUKA_FIREBASE_CONFIG\)/);
  assert.match(js, /hukaAuth\.onAuthStateChanged\(async user/);
  assert.match(js, /user\.getIdToken\(true\)/);
  assert.match(js, /socket\.connect\(\)/);
  assert.match(js, /socket\.emit\(["']register["'],\s*\{[\s\S]*?idToken:\s*hukaIdToken/);
});
