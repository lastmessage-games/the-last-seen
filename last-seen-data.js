/* LAST-SEEN — «آخر ظهور» story data for the Android 7.1.2 (Nexus 6P) shell.
   Parse-time overrides of NG.defaults (and NG.account), loaded AFTER every
   ng-*.js module has registered its demo defaults and BEFORE the core boots
   on DOMContentLoaded — so the first load already sees Bilal's phone, never
   the demo phone's. All story content comes from story/story.json (loaded
   synchronously by story-loader.js into window.__LAST_SEEN_STORY__); this
   file only maps it onto the Nougat data model:
   - contacts -> NG.defaults.contacts (story fields kept; favorite -> starred)
   - callHistory -> NG.defaults.calls (ids 1..10, `connected` dropped)
   - messages -> NG.defaults.sms (threads grouped by contact, thread id = contact id)
   - gmail -> NG.defaults.mail (NUMERIC ids 1..5 + storyId: ng-gmail finds mail by +id)
   - photos + videos -> NG.defaults.photos (video id 100, photos 101..; real files)
   - events -> NG.defaults.events (night shifts end 06:00, others +1h)
   - notifications -> [] (clean shade; E8's police missed call must not be spoiled)
   - photoLibrary.seen = true (no Photos onboarding)
   The Talk chats live in the engine (last-seen.js), which writes them into
   c.data.hangouts at first run — Hangouts, not Talk: Talk was dead by 2017.
   Game clock: the phone runs on Sat 16 Dec 2017 08:00 (Africa/Cairo) from the
   moment the page loads (timeOffset = game start minus real now). */
(function () {
  'use strict';
  var S = window.__LAST_SEEN_STORY__;
  if (!S) return; // story-loader failed (e.g. file://) — the engine shows the notice instead
  var NG = window.NG;
  if (!NG) return;

  var GAME_START = Date.parse('2017-12-16T08:00:00+02:00');
  window.__LAST_SEEN_OFFSET__ = GAME_START - Date.now();

  function plusHour(hm) {
    var parts = String(hm || '20:00').split(':');
    var h = (+parts[0] + 1) % 24, m = parts[1] || '00';
    return (h < 10 ? '0' : '') + h + ':' + m;
  }

  /* ---------- account ---------- */
  NG.account = {name: 'بلال', email: 'bilal@gmail.com'};

  /* ---------- contacts & calls ---------- */
  NG.defaults.contacts = (S.contacts || []).map(function (ct) {
    var o = {id: ct.id, name: ct.name, phone: ct.phone};
    if (ct.email) o.email = ct.email;
    if (ct.favorite) o.starred = true;
    if (ct.photo) o.photo = ct.photo; // unused by the shell (letter tiles); kept for traceability
    return o;
  });
  NG.defaults.calls = (S.callHistory || []).map(function (call, i) {
    return {id: i + 1, number: call.number, time: call.time, duration: call.duration || 0, type: call.type};
  });

  /* ---------- SMS threads (thread id = contact id) ---------- */
  var smsByContact = {};
  (S.messages || []).forEach(function (m) {
    (smsByContact[m.contact] = smsByContact[m.contact] || []).push(m);
  });
  NG.defaults.sms = Object.keys(smsByContact).sort(function (a, b) { return a - b; }).map(function (cid) {
    var ct = (S.contacts || []).find(function (c) { return c.id === +cid; }) || {};
    var msgs = smsByContact[cid].slice().sort(function (a, b) { return a.timestamp - b.timestamp; });
    return {
      id: +cid,
      number: ct.phone || '',
      read: msgs.every(function (m) { return m.read !== false; }),
      messages: msgs.map(function (m) {
        return {id: m.id, mine: !!m.mine, text: m.body, time: m.timestamp};
      })
    };
  });

  /* ---------- Gmail (numeric ids; the story id is kept as storyId) ---------- */
  var mailOrder = ['mail_company', 'mail_lawyer', 'mail_bill', 'mail_ad', 'mail_booking'];
  NG.defaults.mail = mailOrder.map(function (sid, i) {
    var m = (S.gmail || []).find(function (g) { return g.id === sid; });
    if (!m) return null;
    return {
      id: i + 1, storyId: sid, from: m.from, email: m.address, subject: m.subject,
      body: m.body, time: m.created, unread: !m.read, starred: !!m.starred,
      important: !!m.important, cat: 'primary', box: 'inbox'
    };
  }).filter(Boolean);

  /* ---------- Photos + the hit-and-run video (real files) ---------- */
  var photos = [];
  var video = (S.videos || [])[0];
  if (video) {
    photos.push({
      id: 100, kind: 'video', time: video.created, duration: (video.duration || 28) * 1000,
      album: 'camera', file: video.file, poster: video.poster,
      caption: video.caption, note: video.note, storyId: 'hit_run'
    });
  }
  (S.photos || []).forEach(function (p, i) {
    photos.push({
      id: 101 + i, kind: 'photo', time: p.created, album: p.album || 'camera',
      file: 'story/assets/photos/' + p.file,
      caption: p.caption, note: p.note, storyId: p.id
    });
  });
  NG.defaults.photos = photos;
  NG.defaults.photoLibrary = {seen: true, backup: false, quality: 'original', albums: [], columns: 3};

  /* ---------- Calendar events ---------- */
  NG.defaults.events = (S.events || []).map(function (e) {
    var end = String(e.title || '').indexOf('وردية ليلية') !== -1 ? '06:00' : plusHour(e.time);
    return {id: e.id, title: e.title, date: e.date, start: e.time, end: end, allDay: false, where: '', note: e.description || ''};
  });

  /* ---------- clean notification shade ---------- */
  NG.defaults.notifications = [];

  /* ---------- settings: game clock + disabled apps ---------- */
  Object.assign(NG.defaults.settings, {
    autoTime: false, autoZone: false, timeZone: 'Africa/Cairo', time24: true,
    timeOffset: window.__LAST_SEEN_OFFSET__,
    // LAST-SEEN: the shell locks the phone after 10 s without input whenever a
    // screen timeout is set — that would lock the player mid-evidence. Never.
    // The power button still locks manually.
    screenTimeout: -1,
    // LAST-SEEN: everything the story does not use is off (launcher + drawer hide them).
    // Kept: messenger, hangouts, gmail, contacts, phone, photos, calendar, chrome,
    // keep, settings, clock (home widget + alarms). The Google app ('search') is off
    // too — the home search bar and the Now page are hidden in ng-launcher.js.
    disabledApps: [
      'play-store', 'maps', 'earth', 'youtube', 'drive', 'docs', 'sheets', 'slides',
      'news-weather', 'newsstand', 'play-books', 'play-movies', 'play-music', 'fit',
      'android-pay', 'calculator', 'search', 'documents', 'play-games', 'google-plus',
      'camera', 'device-policy', 'project-fi'
    ]
  });
})();
