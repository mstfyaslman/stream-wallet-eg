import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const api=readFileSync("functions/api/mymusic-artists.js","utf8");
const page=readFileSync("mymusic/artists.html","utf8");
const home=readFileSync("mymusic/index.html","utf8");
const sw=readFileSync("mymusic/sw.js","utf8");
for(const token of ["action===\"search\"","action===\"artist\"","action===\"album\"","action===\"news\"","news.google.com/rss/search","reuters.com","apnews.com","billboard.com","alarabiya.net","api.deezer.com","en.wikipedia.org/api/rest_v1/page/summary","artistBio","AbortSignal.timeout","SOCIAL_KV","expirationTtl","preview"])assert.ok(api.includes(token),"Missing artist API capability: "+token);
for(const token of ['id="artistSearch"','id="searchResults"','id="profilePanel"','role="dialog"','id="closeProfile"','id="artistAlbums"','id="artistTracks"','id="artistNews"','id="artistBio"','id="bioSource"','id="songNews"','data-song-news','id="followArtist"','id="myAlbums"','id="createAlbum"','localStorage','data-save-track','rel="noopener noreferrer"'])assert.ok(page.includes(token),"Missing artist hub UI: "+token);
assert.ok(home.includes('href="/mymusic/artists.html"'),"Artist hub navigation link missing");
assert.ok(sw.includes('"/mymusic/artists.html"'),"Artist hub missing from PWA shell");
assert.ok(sw.includes("mymusic-shell-v4"),"PWA cache version not bumped");
const scriptStart=page.indexOf("<script>");
const scriptEnd=page.indexOf("</script>",scriptStart);
assert.ok(scriptStart>=0&&scriptEnd>scriptStart,"Expected one artist hub application script");
const dir=mkdtempSync(join(tmpdir(),"mymusic-artists-check-"));
try{
 const app=join(dir,"artists-inline.js"),server=join(dir,"mymusic-artists.mjs");
 writeFileSync(app,page.slice(scriptStart+8,scriptEnd));writeFileSync(server,api);
 for(const file of [app,server]){const r=spawnSync(process.execPath,["--check",file],{encoding:"utf8"});assert.equal(r.status,0,"Syntax error in "+file+": "+r.stderr);}
}finally{rmSync(dir,{recursive:true,force:true});}
console.log("MyMusic global artist hub checks passed.");
