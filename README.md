# آخر ظهور — Last Seen

A phone investigation game on Android 4.0.4 (Galaxy Nexus, in the browser).

**Story:** Cairo, December 2012. Bilal, 24, a night-shift taxi driver, wakes up
on Saturday 15 December with a head wound and no memory of the last three
days. His phone remembers everything he forgot: a hit-and-run video, a voice
memo, a threat, and a call log that does not add up. Search the phone — SMS,
Google Talk, Gmail, photos, calls, calendar, websites — find out who was
driving, why Bilal was attacked, and what to do with the video.

**4 chapters · 9-piece evidence pack · 3 endings.** The yellow sticky note on
the home screen holds the current goal; tap it for the notebook (objectives,
hints, evidence pack, deductions, recordings).

## Run it

`file://` will **NOT** work: the story is loaded at runtime from
`story/story.json`, and browsers block that from a bare file. Serve the folder:

```sh
cd the-last-seen-game        # the extracted folder
python3 -m http.server 8000
# open http://localhost:8000/
```

No build step, no accounts, no network at runtime — the only fetch is
`./story/story.json`. Progress is saved in the browser (localStorage key
`last-seen-game-v1`); the header reset button clears it.

## How it is built

- **Shell:** Android Time Machine, Android 4.0.4 (Ice Cream Sandwich) on the
  Galaxy Nexus, by Levente Szabó (AGPL-3.0-only) — see `LICENSE` and
  `THIRD_PARTY_NOTICES.md`. The shell is unmodified except for small,
  clearly-marked `LAST-SEEN` patches (story data injection, real photo/video/
  audio rendering, Talk group chats, story websites, Gmail links).
- **Story:** everything — characters, messages, mails, photos, sites, clues,
  deductions, endings, scripted events — lives in `story/story.json`
  (schema `android-investigation-story/1`). Edit it and reload; no rebuild.
- **Engine:** `last-seen.js` (events E1–E8, evidence pinning, chapters,
  deductions D1/T1/D2, endings, notebook, recordings) + `last-seen.css`.
  `story-loader.js` loads the story before the shell boots.

## Media status

- **Audio — REAL:** the two recordings are the real ElevenLabs recordings,
  wired at their canonical paths and no longer placeholders:
  - `story/assets/audio/memo_after_accident.mp3` — Bilal's memo (19.4 s),
    ElevenLabs voice "Fekry - Egyptian Arabic" as Bilal.
  - `story/assets/audio/voicemail_threat.mp3` — Hamdy's voicemail (10.1 s),
    ElevenLabs voice "Gamal - Authoritative and Resonant" as Hamdy,
    phone-call filtered (highpass 300 Hz + lowpass 3400 Hz + compressor +
    limiter). Both have `placeholder: false` in `story/story.json`, so no
    "temporary recording" badge shows in-game.
- **Video — TEMPORARY (the only stand-in left):**

| File | Status | Swap with |
|---|---|---|
| `story/assets/video/video_hit_run.mp4` | TEMPORARY stand-in: slow Ken Burns zoom on a night-street still (~28 s, 1280×720). No real footage. | The real Flow clip (same path, same filename). Also replace `story/assets/photos/video_poster.jpg` with a frame from it. Then set `videos[0].placeholder` to `false` in `story/story.json`. |

No code change is needed for the swap — same path, same filename.

## Notes for the player

- The phone starts **unlocked** on the home screen — Bilal owns the phone.
- Everything in-world is Egyptian Arabic; the Android chrome is English.
- All names, numbers and the plate (`م ر ك 5182`) are fictional.
- The game never declares Bilal innocent or guilty before the endings;
  accusing himself stays possible in the final decision.
