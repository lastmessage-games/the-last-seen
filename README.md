# آخر ظهور — The Last Seen

A phone investigation game. Cairo, December 2017.

Bilal, a 24-year-old night-shift taxi driver, wakes up on Saturday 16 December 2017 with a head injury and no memory of the last three days. His phone remembers everything: a hit-and-run video, a voice memo, a threat, and a call log that does not add up.

Search his SMS, Hangouts chats, mail, photos, calls and browser history to find out who was driving — and what to do with the video.

## How to play

Open `index.html` over HTTP (a local server or any static host — `file://` does not work because the story is loaded at runtime). The phone boots straight into Bilal's Nexus 6P. There is no lock code: the game starts on the home screen.

- The yellow Keep note on the home screen always shows your current goal.
- Pin anything that looks like evidence with the 📌 button (top right). Nine items belong in the evidence pack.
- Answer the notebook's questions (D1, T1, D2) to open the next chapter. There are four chapters and three endings.
- Progress is saved in your browser (localStorage key `last-seen-game-v2`). The reset button in the page header starts over.

## What is in this build

- **Shell:** Android 7.1.2 Nougat on a Nexus 6P, from [Android Time Machine](https://github.com/szabolevi98/android-time-machine) by szabolevi98, AGPL-3.0-only. See `LICENSE` and `THIRD_PARTY_NOTICES.md`.
- **Story:** fully decoupled in `story/story.json` (schema `android-investigation-story/1`) — edit the story without touching the shell. Photos, audio and the stand-in video live in `story/assets/`.
- **Era:** December 2017 (the story was moved from December 2012 to match the Nougat phone; dates, carrier and news filler were updated, the plot was not).
- **Apps:** only the apps the story uses are on the home screen and in the drawer — Messenger (SMS), Hangouts, Gmail, People, Phone, Photos, Calendar, Chrome, Keep, Clock and Settings. Everything else is removed or hidden.
- **Talk → Hangouts:** the story's chat conversations were written for Google Talk; Talk was dead by 2017, so they run in Hangouts, its successor — same conversations, same senders and times, re-dated to 2017.
- **Audio:** Bilal's voice memo and Hamdy's threatening voicemail are real recordings. The hit-and-run video is a Ken Burns stand-in clip (`story/assets/video/video_hit_run.mp4`, `placeholder: true`) and can be swapped for a real clip later.

## License

The shell is AGPL-3.0-only (see `LICENSE`). A modified version used over a network must offer its source — this repository is that source.
