const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const myMusicWorker = fs.readFileSync("mymusic-pwa-sw.js", "utf8");
const legacyMyMusicWorker = fs.readFileSync("sw.js", "utf8");
const walletWorker = fs.readFileSync("service-worker.js", "utf8");
const home = fs.readFileSync("index.html", "utf8");
const nogoumPage = fs.readFileSync("mymusic-nogoum.html", "utf8");
const manifest = JSON.parse(fs.readFileSync("manifest.webmanifest", "utf8"));

test("MyMusic service workers only remove their own cache namespace", () => {
  assert.match(myMusicWorker, /CACHE_PREFIX='mymusic-pwa-shell-'/);
  assert.match(myMusicWorker, /key===LEGACY_CACHE/);
  assert.match(legacyMyMusicWorker, /CACHE_PREFIX = "mymusic-legacy-shell-"/);
  assert.match(legacyMyMusicWorker, /key === LEGACY_CACHE_NAME/);
  assert.doesNotMatch(myMusicWorker, /CACHE_PREFIX='mymusic-shell-'/);
  assert.doesNotMatch(legacyMyMusicWorker, /CACHE_PREFIX = "mymusic-shell-"/);
});

test("MyMusic workers do not cache same-origin API responses", () => {
  assert.match(myMusicWorker, /url\.pathname\.startsWith\('\/api\/'\)/);
  assert.match(legacyMyMusicWorker, /url\.pathname\.startsWith\("\/api\/"\)/);
});

test("Stream Wallet keeps its own cache namespace cleanup", () => {
  assert.match(walletWorker, /key\.startsWith\("stream-wallet-shell-"\)/);
});

test("public MyMusic pages identify the Nogoum FM area as an independent proposal", () => {
  assert.match(home, /ليست الموقع الرسمي للمحطة ولا تعلن عن شراكة أو تفويض/);
  assert.match(nogoumPage, /لا يمثل المحطة ولا يعلن عن شراكة أو اعتماد/);
  assert.doesNotMatch(home, /<span class="brand-nogoum">نجوم FM/);
  assert.doesNotMatch(home, /حصري نجوم FM/);
  assert.doesNotMatch(nogoumPage, /OFFICIAL RADIO PLAYER|حصري نجوم FM/);
});

test("PWA manifest presents MyMusic as an independent magazine", () => {
  assert.equal(manifest.name, "MyMusic • مجلة مستقلة");
});

const platformChoice = fs.readFileSync("platform-choice.html", "utf8");

test("legacy platform entry points to MyMusic first and keeps Wallet separate", () => {
  assert.match(platformChoice, /<title>MyMusic Egypt \| الصفحة الرئيسية<\/title>/);
  assert.match(platformChoice, /href="\/">دخول MyMusic/);
  assert.match(platformChoice, /href="https:\/\/streamwallet-eg\.com\//);
  assert.match(platformChoice, /مشروع Stream Wallet المحفوظ/);
});
