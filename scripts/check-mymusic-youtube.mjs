import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (path) => fs.readFileSync(new URL("../" + path, import.meta.url), "utf8");
const api = read("functions/api/mymusic-youtube.js");
const page = read("mymusic/youtube-studio.html");
const home = read("mymusic/index.html");
const creator = read("mymusic/creator-studio.html");
const musicLibrary = read("mymusic/music-library.html");
const sw = read("mymusic/sw.js");
const privacy = read("mymusic/privacy.html");
const terms = read("mymusic/terms.html");

new vm.Script(api.replace("export async function onRequest", "async function onRequest"), { filename: "mymusic-youtube.js" });
for (const [match, index] of [...musicLibrary.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].entries()) {
  new vm.Script(match[1], { filename: "music-library-inline-" + index + ".js" });
}
for (const [match, index] of [...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].entries()) {
  new vm.Script(match[1], { filename: "youtube-studio-inline-" + index + ".js" });
}

assert.match(api, /youtube\.readonly/, "OAuth must request read-only YouTube access");
assert.doesNotMatch(api, /youtube\.upload/, "No upload permission should be requested in this beta");
assert.match(api, /code_challenge_method[\s\S]{0,80}S256/, "OAuth must use PKCE S256");
assert.match(api, /oauth-state:/, "OAuth state must be stored server-side");
assert.match(api, /sealAccount\(\{\s*verifier/, "Temporary OAuth PKCE verifier must be encrypted at rest");
assert.match(api, /safeEqual\(state, savedState\)/, "OAuth callback must validate state cookie");
assert.match(api, /oauth2\.googleapis\.com\/revoke/, "Disconnect must revoke Google authorization");
assert.match(api, /AES-GCM/, "OAuth account records must be encrypted before storage");
assert.match(api, /sealAccount\(account, env\.AUTH_SESSION_SECRET\)/, "OAuth tokens must be stored encrypted");
assert.match(api, /Set-Cookie[\s\S]{0,100}clearSession/, "Logout must clear the session cookie");
assert.match(api, /publicRateLimit\(request, env/, "Public YouTube API calls must be rate limited");
assert.match(api, /owned-playlist/, "Owned playlists must have a dedicated route");
assert.match(api, /public-playlist/, "Public playlists must have a dedicated route");

for (const id of ["connectBtn","disconnectBtn","ownedChannels","publicQuery","publicSearchBtn","playlistSelect","videos","youtubePlayer","playChannelListBtn","aiDraftBtn","copyDraftBtn"]) {
  assert.ok(page.includes('id="' + id + '"'), "Missing YouTube studio control: " + id);
}
assert.match(home, /youtube-studio\.html/, "MyMusic home must link to YouTube Studio");
assert.match(home, /music-library\.html/, "MyMusic home must link to the MP3 and lyrics workshop");
assert.match(musicLibrary, /audio\/mpeg/, "MP3 workshop must accept MP3 audio");
assert.match(musicLibrary, /translate-captions/, "Synced lyric translation must use the translation endpoint");
assert.match(musicLibrary, /requestFullscreen/, "Lyrics must support full-screen display");
assert.match(musicLibrary, /downloadPoster/, "Social designs must be exportable");
assert.match(sw, /music-library\.html/, "PWA shell must include the MP3 workshop");
assert.match(creator, /youtube-studio\.html/, "Creator Studio must link to YouTube Studio");
assert.match(sw, /youtube-studio\.html/, "PWA shell must include YouTube Studio");
assert.match(privacy, /موافقة Google الرسمية/, "Privacy page must disclose the official Google consent flow");
assert.match(terms, /مشغل YouTube الرسمي/, "Terms must disclose official YouTube player requirements");

console.log("MyMusic YouTube static checks passed.");
