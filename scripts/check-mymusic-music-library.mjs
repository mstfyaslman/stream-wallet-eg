import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const html = readFileSync("mymusic/music-library.html", "utf8");
const api = readFileSync("functions/api/translate-captions.js", "utf8");
for (const feature of [
  'id="catalogQuery"', '/api/song-search', 'id="catalogAudio"',
  'id="audioFile"', 'id="lyricsText"', 'id="lyricLayout"',
  'id="fontUp"', 'id="fontDown"', 'id="fullScreen"',
  'id="downloadPoster"', 'navigator.share', 'function parseLrc',
  'TIT2:"title"', 'TPE1:"artist"', 'TALB:"album"'
]) assert.ok(html.includes(feature), `Missing MyMusic feature: ${feature}`);
for (const language of ["Arabic","English","French","Spanish","German","Hindi","Turkish","Italian","Portuguese","Japanese","Korean"]) {
  assert.ok(api.includes(`${language}:"${language}"`), `Missing translation language: ${language}`);
}
assert.ok(api.includes("GEMINI_API_KEY"), "Gemini server-side key check missing");
assert.ok(api.includes("SOCIAL_KV"), "Translation rate-limit KV check missing");

const scripts = [...html.matchAll(new RegExp("<script>([\\s\\S]*?)<\\/script>", "g"))];
assert.equal(scripts.length, 1, "Expected one inline application script");
const dir = mkdtempSync(join(tmpdir(), "mymusic-check-"));
try {
  const inline = join(dir, "music-library-inline.js");
  writeFileSync(inline, scripts[0][1]);
  for (const file of [inline, "functions/api/translate-captions.js"]) {
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    assert.equal(result.status, 0, `Syntax check failed for ${file}: ${result.stderr}`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log("MyMusic music-library checks passed.");
