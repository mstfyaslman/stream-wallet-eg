# MyMusic secure media library — implementation plan

## Scope and separation
- MyMusic is an independent music magazine and user media library.
- Do not alter Stream Wallet / Stream Sales behavior, credentials, routes, or branding.
- Never put private user audio/video files in Git, GitHub releases, or public static assets.

## Phone-to-site import
- The browser can only read files the user explicitly selects through the Android file picker (or a separately authorized Google Drive picker).
- Selected files must be uploaded to a private Cloudflare R2 bucket through an authenticated Worker/API route. The current static player uses browser object URLs only; it does not upload files.
- Upload must fail closed until authentication and the R2 binding are configured. Do not simulate success.
- Require an explicit ownership/licence declaration and moderation status before any user upload can be published or shared.
- Keep original private uploads private. Create a separate publication derivative only after rights review and user consent.

## Privacy and security controls
- Enforce authenticated ownership checks on every read, write, delete, and share operation.
- Allowlist audio/video MIME types and inspect file signatures; enforce file-size and duration limits; rate-limit uploads; scan files before processing.
- Store objects under random opaque identifiers, never user filenames or public predictable paths.
- Strip GPS, device, filesystem-path, and other personal metadata from publication derivatives. Preserve required artist, title, album, copyright, and licence attribution fields.
- Keep storage bucket private; use short-lived signed playback/download URLs. Never expose R2 credentials, API secrets, internal object keys, or phone metadata.
- Use HTTPS, CSRF protections, strict CORS, secure session cookies, audit logs, and abuse reporting.
- A website cannot secure the entire Android phone or inspect unrelated files. It can protect only data the user explicitly shares with MyMusic.

## Download experience
- Offer download only when the recording and any associated artwork/lyrics/translation are licensed for that use.
- Set safe download filename from approved artist/title/album metadata, not the phone's original path.
- Embed approved artist/title/album metadata in the downloadable copy where format support permits; offer translation as a separate UTF-8 SRT/VTT/TXT file when a verified timed or text translation exists.
- Never fabricate lyrics or translations. Display rights/source information.

## Magazine experience
- International/non-Arabic music discovery only for this release: artist profiles, albums/playlists, release coverage, sourced news, and light music trivia. Do not add an Arabic-song catalogue.
- News must be tied to the exact artist and track tags read locally from MP3 files explicitly selected by the user. Search for the artist's current news and that track's news; show publication dates, source titles, and source URLs. Do not substitute the original filename for missing artist/title tags.
- Production/publishing company news may be searched only when the exact company appears in the selected MP3's publisher tag (`TPUB`); never guess or introduce other companies. If the tag is absent, omit company news.
- `functions/api/mymusic/news.js` is a dedicated MyMusic-only endpoint; it must not reuse or alter the shared Stream Wallet Gemini prompt/route. It requests Google Search grounding and returns only the current request's summary and source links, with `Cache-Control: no-store`.
- Keep grounded results request-scoped; do not create a shared news cache or republish results to unrelated users. Show source attribution and any required Search Suggestions according to Google's current grounding terms.
- Before enabling the endpoint in Cloudflare, configure `GEMINI_API_KEY`, `MYMUSIC_NEWS_ENABLED=true`, `MYMUSIC_NEWS_MODEL` (if overriding the default), and a `MYMUSIC_NEWS_RATE_LIMITER` rate-limiting binding. The endpoint fails closed when the enable flag or rate limiter is missing. Test the deployed model and Google Search grounding before claiming live news works.
- Keep news and trivia distinct: verified news vs. clearly labelled light entertainment.
- Use MyMusic branding, dark black/navy surfaces, burgundy/red accents; no gold, cyan, or purple.


## In-site AI assistant and creator studio
- `functions/api/mymusic/assistant.js` is a separate MyMusic route for visitor-selected ChatGPT or Gemini text assistance. It does not reuse the Stream Wallet OpenAI/Gemini routes and never sends the selected MP3 bytes, original filename, device identifier, or file path.
- Before enabling it in Cloudflare, configure `MYMUSIC_ASSISTANT_ENABLED=true`, `MYMUSIC_NEWS_RATE_LIMITER`, `GEMINI_API_KEY`, and the separate `MYMUSIC_OPENAI_API_KEY` secret. Optional model overrides are `MYMUSIC_GEMINI_MODEL` and `MYMUSIC_OPENAI_MODEL`. The route fails closed when disabled, rate limiting is missing, or a provider key is absent.
- OpenAI requests use the Responses API with `store:false`; Gemini requests use GenerateContent. API use can incur provider charges. The site must disclose this before offering paid AI usage to visitors; never expose provider keys in browser code.
- The MyMusic Studio motion creator renders an animated waveform video locally in the browser. Audio is included only when the browser supports capturing the selected local audio stream; otherwise the export is silent and the UI reports that limitation. Native share-sheet handoff or manual upload is not the same as direct social publishing.
- Direct Facebook/YouTube/Instagram publishing and follower analytics require each visitor's explicit OAuth authorization, the platforms' approved scopes, and their current API review. Do not claim these functions are live until verified.
- A visitor may create an animated MyMusic-branded post locally and use the device share sheet or download it. This is not direct platform publishing and does not reveal the visitor's audience/follower list.
- An optional display alias may change the title shown in MyMusic layouts only. News lookup, artist attribution, copyright and licence fields must retain the original ID3 title and artist values.
- Saved song searches are stored in that visitor's browser storage only; they contain the selected artist/title/album/publisher text, never the audio file or phone path.
- The Jotform community template/component intake is https://form.jotform.com/263522275392055. Contributions remain private for review and require rights confirmation and approval before they appear in the public template library.

## MyMusic line-by-line Arabic translation
- `functions/api/mymusic/translate.js` is a MyMusic-only Gemini translation endpoint; the MyMusic page must not call the shared `/api/gemini` route owned by the other Stream product.
- Enable only after setting `MYMUSIC_TRANSLATION_ENABLED=true`, `GEMINI_API_KEY`, and the `MYMUSIC_NEWS_RATE_LIMITER` binding. Optional model override: `MYMUSIC_TRANSLATION_MODEL` (otherwise it uses the MyMusic news model or the documented default).
- The visitor must supply text they have permission to translate. The endpoint caps request size and line count, uses same-origin checks and rate limiting, and returns no-store responses.
- The prompt requests one Arabic translation line for each source line in the same order. If Gemini returns a different number of lines, the endpoint rejects the result rather than displaying a potentially misaligned translation.
- This is line alignment, not word-level or timestamp synchronization. Timed lyrics/subtitles require a separately licensed timed source such as LRC/WebVTT and a track-matching integration.

## MyMusic AI Radio
- The radio is designed to play in the page without an app or sign-in. It is not an active public broadcast until `MYMUSIC_RADIO_URL` points to a licensed HTTPS stream and `MYMUSIC_RADIO_LICENSE_CONFIRMED=true` is set after the broadcast permission is obtained.
- `/api/mymusic/radio` redirects the audio player to the configured stream; this is a public stream endpoint, so it cannot make the stream URL secret from listeners. Prefer a provider-managed stream URL. Use a browser-supported audio format (for example MP3/AAC); HLS requires a compatible HLS player.
- Optional `MYMUSIC_RADIO_METADATA_URL` may point to an owner-configured HTTPS JSON feed with current `artist`, `title`, and `album` fields. The status endpoint exposes only these cleaned fields. Lyrics and translation are returned only when `MYMUSIC_RADIO_LYRICS_LICENSE_CONFIRMED=true` and the configured metadata feed supplies them under a valid licence. The app must not invent current-track metadata or reproduce unlicensed lyrics.
- The radio has no login gate. Rights confirmation is a server-side launch condition, not a listener sign-in requirement.

## Current known blockers
- No confirmed MyMusic authentication provider or OAuth credentials are configured.
- No licensed radio stream URL, rights confirmation, or now-playing/lyrics metadata feed has been configured.
- No confirmed private R2 bucket binding/upload API is configured.
- Existing mymusic.html local file selection creates browser object URLs only; it does not upload files to MyMusic.
- MyMusic news endpoint, Gemini model access, rate-limiter binding, and Google Search grounding must be deployed and tested before claiming live news works. The shared `/api/gemini` route belongs to Stream Wallet and must not be modified for MyMusic news.
- Jotform artist submission form is for submissions/review, not a substitute for the private user library.
