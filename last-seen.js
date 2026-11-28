/* LAST-SEEN — «آخر ظهور» game engine, v2.
   Runs on top of the Android 7.1.2 (Nexus 6P) shell. All story content lives
   in story/story.json; this file only renders it and runs the game logic:
   scripted events (E1–E8), evidence pinning, chapters + gates, deductions
   D1/T1/D2, endings, the notebook + sticky-note goal, and the recordings
   player. The shell's save (localStorage key last-seen-game-v2) holds the
   game state under data.lastSeen, so progress survives reloads.
   Story chats are Google Talk in the data but Hangouts on the phone (Talk was
   dead by 2017): the engine seeds them into c.data.hangouts at first run.
   The engine registers as the 'last-seen' module (app: false) and gets its
   shell context in init(c); everything else is built there. */
(function () {
  'use strict';
  var S = window.__LAST_SEEN_STORY__;
  var NG = window.NG || {};

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstChild;
  }

  /* ---------- missing-story fallback (e.g. opened via file://) ---------- */
  if (!S) {
    var screen0 = document.getElementById('screen');
    var note = el('<div id="ls-overlay-root" class="open"><div class="ls-sheet">' +
      '<h2>آخر ظهور — Last Seen</h2>' +
      '<p>القصة (story.json) ما اتحمّلتش. اللعبة لازم تتفتح من سيرفر محلي، مش من ملف مباشرة:</p>' +
      '<p dir="ltr" style="text-align:left">python3 -m http.server<br>http://localhost:8000/</p>' +
      '<p class="ls-muted">Story file (story.json) did not load. Serve the game folder over HTTP.</p>' +
      '<button class="ls-btn primary" data-ls="reload">إعادة المحاولة — Retry</button>' +
      '</div></div>');
    if (screen0) screen0.appendChild(note);
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-ls="reload"]')) location.reload();
    }, true);
    window.__LAST_SEEN_ENGINE__ = {
      renderSite: function () { return null; },
      linkifyBody: function (t) { return esc(t).replace(/\n/g, '<br>'); },
      openNotification: function () {}
    };
    return;
  }

  /* ---------- first-run seeding ---------- */
  function seedHangouts(c) {
    var byId = {};
    (S.contacts || []).forEach(function (ct) {
      byId[ct.id] = {id: ct.id, name: ct.name, email: ct.email || '', phone: ct.phone || ''};
    });
    var grouped = {};
    (S.talkChats || []).forEach(function (t) {
      (grouped[t.contact] = grouped[t.contact] || []).push(t);
    });
    var byTime = function (a, b) { return Date.parse(a.time) - Date.parse(b.time); };
    var nextMsg = 1;
    function toMsg(t) {
      var m = {id: nextMsg++, mine: !!t.mine, text: t.body, time: Date.parse(t.time)};
      if (t.fromName) m.fromName = t.fromName;
      return m;
    }
    var threads = [1, 2, 3].map(function (cid) {
      var msgs = (grouped[cid] || []).slice().sort(byTime);
      return {id: cid, lsStory: true, participants: [byId[cid]], read: true, messages: msgs.map(toMsg)};
    });
    var g9 = (grouped[9] || []).slice().sort(byTime);
    threads.push({
      id: 9, lsStory: true, name: (S.talkGroupNames && S.talkGroupNames['9']) || 'سواقين الموقف',
      participants: [byId[1], byId[2], byId[3]].filter(Boolean), read: true, messages: g9.map(toMsg)
    });
    c.data.hangouts = {
      threads: threads, nextThread: 10, nextMessage: nextMsg, drafts: {}, blocked: [],
      prefs: {notifications: true, vibrate: true, dndUntil: 0, shareStatus: true, shareDevice: true, shareCall: true, improve: false},
      signedOut: false
    };
  }
  function freshChrome() {
    return {
      fre: 2, tabs: [{id: 1, history: ['chrome-native://newtab/'], index: 0}], incTabs: [],
      cur: 1, curInc: 0, incognito: false,
      bookmarks: ['cairo-news.example', 'zaki-contracting.example'],
      visits: {}, log: [], closed: [], report: true, nextId: 2
    };
  }
  function freshHome() {
    return {pages: [[
      {type: 'widget', w: 'digital', spanX: 5, spanY: 2, x: 0, y: 0},
      {type: 'app', app: 'messenger', x: 0, y: 2},
      {type: 'app', app: 'hangouts', x: 1, y: 2},
      {type: 'app', app: 'gmail', x: 2, y: 2},
      {type: 'app', app: 'photos', x: 3, y: 2},
      {type: 'app', app: 'chrome', x: 4, y: 2},
      {type: 'app', app: 'phone', x: 0, y: 3},
      {type: 'app', app: 'contacts', x: 1, y: 3},
      {type: 'app', app: 'calendar', x: 2, y: 3},
      {type: 'app', app: 'keep', x: 3, y: 3},
      {type: 'app', app: 'settings', x: 4, y: 3}
    ]], hotseat: ['phone', 'contacts', 'allapps', 'messenger', 'chrome']};
  }

  /* ---------- engine init (called by the core at boot) ---------- */
  function initEngine(c) {
    var screen = document.getElementById('screen');
    if (!screen) return;
    var fresh = !c.data.lastSeen;

    /* The bridge the shell patches (Gmail linkify, Chrome story URLs, the
       calendar's game clock, notifications) talk to. */
    window.__LAST_SEEN__ = {
      data: c.data, ui: c.ui,
      save: function () { c.save(); },
      now: function () { return NG.deviceDate(c).getTime(); },
      render: function () { c.render(); },
      renderStatus: function () { c.renderStatus(); },
      openApp: function (view, sub) { c.open(view, sub || ''); },
      openBrowserUrl: function (url) { c.open('chrome', 'url:' + url); },
      toast: function (msg) { c.toast(msg); }
    };
    window.__LAST_SEEN_NOW__ = function () { return NG.deviceDate(c).getTime(); };

    var H = window.__LAST_SEEN__;
    var data = H.data, ui = H.ui;
    if (!data.lastSeen || typeof data.lastSeen !== 'object') {
      data.lastSeen = { chapter: 1, flags: {}, pinned: [], eventsFired: {}, audioNew: {}, d1Attempts: 0, t1Attempts: 0, d2Done: null, introSeen: false, startedAt: Date.now() };
    }
    var L = data.lastSeen;
    if (!L.flags) L.flags = {};
    if (!Array.isArray(L.pinned)) L.pinned = [];
    if (!L.eventsFired) L.eventsFired = {};
    if (!L.audioNew) L.audioNew = {};

    /* story photo id -> numeric gallery id (the shell uses numbers). */
    var photoNum = {};
    (data.photos || []).forEach(function (p) { if (p.storyId) photoNum[p.storyId] = p.id; });
    var videoNum = photoNum['hit_run'];

    var save = function () { try { H.save(); } catch (e) {} };
    var nowMs = function () { try { return H.now(); } catch (e) { return Date.now(); } };
    var chapter = function () { return L.chapter || 1; };
    var chapterDef = function (n) { return S.chapters[n - 1]; };
    var isPinned = function (id) { return L.pinned.indexOf(id) !== -1; };
    var flag = function (name) {
      if (!L.flags[name]) { L.flags[name] = true; save(); }
      checkGates();
    };

    /* ---------- first-run setup (never overwrites a returning player's state) ---------- */
    if (fresh) {
      seedHangouts(c);
      data.chrome = freshChrome();
      data.home = freshHome();
      data.gmailSetup = 2;
      data.calendarOobe = true;
      if (data.photoLibrary) data.photoLibrary.seen = true;
    } else {
      if (!data.hangouts) seedHangouts(c);
      if (!data.chrome) data.chrome = freshChrome();
      if (!data.home) data.home = freshHome();
      if (data.gmailSetup == null) data.gmailSetup = 2;
      if (data.calendarOobe == null) data.calendarOobe = true;
    }
    /* Keep note: the chapter goal, kept in Google Keep (ng-keep.js). */
    var keepNoteId = 'ls-goal';
    function goalText() {
      var ch = chapterDef(chapter());
      return 'الفصل ' + chapter() + ': ' + ch.title + '\n' + ch.objective + '\nتلميح: ' + ch.hint;
    }
    function syncKeepNote() {
      var notes = data.keepNotes;
      if (!Array.isArray(notes)) {
        data.keepNotes = [{id: keepNoteId, title: 'آخر ظهور', text: goalText(), list: null, color: 3, archived: false, trashed: false, pinned: true, at: Date.parse('2017-12-16T08:00:00+02:00')}];
        return;
      }
      var n = notes.find(function (x) { return x.id === keepNoteId; });
      if (!n) {
        notes.unshift({id: keepNoteId, title: 'آخر ظهور', text: goalText(), list: null, color: 3, archived: false, trashed: false, pinned: true, at: Date.parse('2017-12-16T08:00:00+02:00')});
      } else if (n._lsChapter !== chapter()) {
        n.text = goalText();
        n._lsChapter = chapter();
      }
    }
    syncKeepNote();
    save();

    /* ---------- notifications (real shell notifications via NG.notify) ---------- */
    function pushNotif(n) {
      var app = n.app || 'messenger';
      var open = null, ls = null;
      if (app === 'messaging') open = ['messenger', 'conv:' + n.target];
      else if (app === 'talk') { app = 'hangouts'; open = ['hangouts', 'chat:' + n.target]; }
      else if (app === 'browser') open = ['chrome', 'url:' + n.url];
      else if (app === 'phone') open = ['phone', 'history'];
      else if (app === 'recordings') ls = {app: 'recordings', target: n.target};
      var icon = (NG.appsData && NG.appsData[app] && NG.appsData[app].icon) || 'assets/sui-ic_android.svg';
      NG.notify(c, {app: app, icon: icon, title: n.title, text: n.detail || n.text || '', open: open, ls: ls || undefined, heads: true});
    }

    /* ---------- scripted events E1–E8 ---------- */
    function fire(trigger) {
      (S.eventsScript || []).forEach(function (ev) {
        if (ev.trigger !== trigger || L.eventsFired[ev.id]) return;
        L.eventsFired[ev.id] = true;
        save();
        setTimeout(function () { executeEvent(ev); }, (ev.delaySec || 8) * 1000);
      });
    }
    function executeEvent(ev) {
      var a = ev.action || {};
      if (a.type === 'sms') {
        var threads = data.sms || (data.sms = []);
        var th = threads.find(function (t) { return t.id === a.contact; });
        var maxId = threads.reduce(function (m, t) { return Math.max(m, 0, ...t.messages.map(function (x) { return x.id; })); }, 0);
        if (!th) {
          var ct = (S.contacts || []).find(function (x) { return x.id === a.contact; }) || {};
          th = {id: a.contact, number: ct.phone || '', read: false, messages: []};
          threads.push(th);
        }
        th.messages.push({id: maxId + 1, mine: false, text: a.body, time: nowMs()});
        th.read = false;
      } else if (a.type === 'talk') {
        (a.messages || []).forEach(function (body) {
          NG.hangoutsModel.append(c, a.contact, {mine: false, text: body, time: a.time ? Date.parse(a.time) : nowMs()});
        });
        var ht = NG.hangoutsModel.find(c, a.contact);
        if (ht) ht.read = false;
      } else if (a.type === 'notify_audio') {
        L.audioNew[a.audio] = true;
      } else if (a.type === 'missed_call') {
        NG.people.log(c, {number: a.number, time: nowMs(), duration: 0, type: 'missed'});
      }
      if (a.notification) pushNotif(a.notification);
      save();
      try { H.render(); } catch (e) {}
    }

    /* ---------- chapters + gates ---------- */
    function advanceTo(n) {
      if (chapter() >= n) return;
      L.chapter = n;
      syncKeepNote();
      save();
      showView('chapter', { n: n });
      if (n === 4) fire('chapter4_entered');
    }
    function checkGates() {
      var F = L.flags;
      if (chapter() === 1 && F.video_opened &&
          ['lawyer_read', 'news_read', 'sayed_read'].filter(function (k) { return F[k]; }).length >= 2) advanceTo(2);
      if (chapter() === 2 && F.d1_passed) advanceTo(3);
      if (chapter() === 3 && F.t1_passed) advanceTo(4);
    }

    /* ---------- pinning ---------- */
    function togglePin(id) {
      var i = L.pinned.indexOf(id);
      if (i === -1) L.pinned.push(id); else L.pinned.splice(i, 1);
      save();
      if (L.pinned.length >= 7) fire('pack_pinned_7');
      if (overlayRoot.classList.contains('open') && currentView === 'notebook') renderSheet();
      syncPinButton();
    }

    /* ---------- engine DOM: sticky note + overlay ---------- */
    var sticky = el('<div id="ls-sticky" data-ls="notebook" role="button" tabindex="0"></div>');
    screen.appendChild(sticky);
    var overlayRoot = el('<div id="ls-overlay-root"></div>');
    screen.appendChild(overlayRoot);
    var currentView = null, viewData = null;
    var session = { t1Order: null, d2Step: 0, d2Answers: [], d2Msg: '' };

    var stickyHtml = null;
    function updateSticky() {
      var ch = chapterDef(chapter());
      var html = '<b>الفصل ' + chapter() + ': ' + esc(ch.title) + '</b>' +
        esc(ch.objective) + '<br><small>دفتر الملاحظات — اضغط هنا</small>';
      /* Write only when the text actually changed: rewriting innerHTML on
         every sync cycle re-triggers the MutationObserver, which re-runs
         sync, which rewrites again — a self-sustaining loop that also
         destroyed and recreated the pin button every frame (see
         syncPinButton). */
      if (html !== stickyHtml) { sticky.innerHTML = html; stickyHtml = html; }
      var disp = (ui.view === 'home' && !ui.overlay && !ui.sleeping) ? '' : 'none';
      if (sticky.style.display !== disp) sticky.style.display = disp;
    }

    function openOverlay() { overlayRoot.classList.add('open'); }
    function closeOverlay() {
      overlayRoot.classList.remove('open');
      overlayRoot.innerHTML = '';
      currentView = null;
    }
    function showView(view, data2) {
      currentView = view;
      viewData = data2 || {};
      renderSheet();
      openOverlay();
    }
    function sheet(html) {
      overlayRoot.innerHTML = '<div class="ls-sheet"><button class="ls-close" data-ls="close" aria-label="Close">×</button>' + html + '</div>';
    }

    function packRow(item) {
      var pinned = isPinned(item.id);
      return '<div class="ls-pack-row"><span>' + esc(item.label) +
        '<small>' + esc(item.hint) + '</small></span>' +
        '<button class="ls-pin-mini' + (pinned ? ' pinned' : '') + '" data-ls="pin" data-id="' + esc(item.id) + '">' +
        (pinned ? '✓ مثبّت' : 'ثبّت') + '</button></div>';
    }

    function renderSheet() {
      if (currentView === 'notebook') {
        var ch = chapterDef(chapter());
        var d1 = L.flags.d1_passed, t1 = L.flags.t1_passed, d2 = L.d2Done;
        sheet('<h2>دفتر الملاحظات</h2>' +
          '<p><b>الفصل ' + chapter() + ': ' + esc(ch.title) + '</b></p>' +
          '<p>' + esc(ch.objective) + '</p>' +
          '<p class="ls-muted">تلميح: ' + esc(ch.hint) + '</p>' +
          '<h3>حزمة الأدلة (' + L.pinned.length + '/9)</h3>' +
          S.pack.map(packRow).join('') +
          '<h3>الاستنتاجات</h3>' +
          '<button class="ls-btn" data-ls="d1" ' + (chapter() < 2 ? 'disabled' : '') + '>استنتاج 1: إيه اللي حصل لبلال يوم الخميس؟' +
          '<span class="ls-sub">' + (d1 ? '✓ اتحل' : chapter() < 2 ? 'بيتفتح في الفصل 2' : 'لسه ما اتحلّش') + '</span></button>' +
          '<button class="ls-btn" data-ls="t1" ' + (chapter() < 3 ? 'disabled' : '') + '>ترتيب الأحداث: الأربعاء والخميس' +
          '<span class="ls-sub">' + (t1 ? '✓ اتحل' : chapter() < 3 ? 'بيتفتح في الفصل 3' : 'لسه ما اتحلّش') + '</span></button>' +
          '<button class="ls-btn" data-ls="d2" ' + (chapter() < 4 ? 'disabled' : '') + '>القرار النهائي: الفيديو' +
          '<span class="ls-sub">' + (d2 ? '✓ اتاخد القرار: ' + esc(d2) : chapter() < 4 ? 'بيتفتح في الفصل 4' : 'مثبّت ' + L.pinned.length + ' من 9 أدلة') + '</span></button>' +
          '<h3>التسجيلات</h3>' +
          '<button class="ls-btn" data-ls="recordings">التسجيلات الصوتية (' + S.audios.length + ')' +
          (S.audios.some(function (a) { return L.audioNew[a.id]; }) ? ' <span class="ls-badge">جديد</span>' : '') +
          '<span class="ls-sub">الميمو والبريد الصوتي — اسمعهم هنا، هما دليلين في الحزمة</span></button>' +
          '<button class="ls-btn" data-ls="reset">إعادة اللعب من الأول<span class="ls-sub">بيمسح التقدم والحفظ</span></button>');
      } else if (currentView === 'recordings') {
        /* "جديد" is per-recording until the player actually opens this page;
           opening it marks them heard (cleared below, after the sheet is
           built from the pre-clear flags). */
        var isNew = {};
        S.audios.forEach(function (a) { isNew[a.id] = !!L.audioNew[a.id]; });
        sheet('<h2>التسجيلات</h2>' + S.audios.map(function (a) {
          var packId = a.id === 'memo' ? 'memo' : 'threat';
          var pinned = isPinned(packId);
          return '<h3>' + esc(a.title) + (isNew[a.id] ? ' <span class="ls-badge">جديد</span>' : '') +
            /* The "temporary (silent)" badge only ever applies to a placeholder
               recording. The real audios are real speech, so they must never
               carry it — rendering it only for placeholders (plus the CSS
               [hidden] guard) makes that impossible by construction. */
            (a.placeholder ? '<span class="ls-badge ls-audio-badge" data-audio="' + esc(a.id) + '" hidden>تسجيل مؤقت (صامت)</span>' : '') + '</h3>' +
            '<p class="ls-muted">' + esc(a.date) + '</p>' +
            '<audio class="ls-audio" controls preload="metadata" src="' + esc(a.file) + '"></audio>' +
            '<p class="ls-transcript">' + esc(a.transcript) + '</p>' +
            '<button class="ls-pin-mini' + (pinned ? ' pinned' : '') + '" data-ls="pin" data-id="' + packId + '">' +
            (pinned ? '✓ مثبّت في الحزمة' : 'ثبّت الدليل') + '</button>';
        }).join('') + '<button class="ls-btn" data-ls="notebook">رجوع للدفتر</button>');
        var hadNew = false;
        S.audios.forEach(function (a) { if (L.audioNew[a.id]) { L.audioNew[a.id] = false; hadNew = true; } });
        if (hadNew) save();
        S.audios.forEach(function (a) { detectSilence(a); });
      } else if (currentView === 'chapter') {
        var n = viewData.n, c2 = chapterDef(n);
        sheet('<h2>الفصل ' + n + ': ' + esc(c2.title) + '</h2><p>' + esc(c2.objective) + '</p>' +
          '<p class="ls-muted">تلميح: ' + esc(c2.hint) + '</p>' +
          '<button class="ls-btn primary" data-ls="close">تمام</button>');
      } else if (currentView === 'intro') {
        sheet('<div class="ls-intro-title">آخر ظهور</div><p>' + esc(S.meta.intro) + '</p>' +
          '<p class="ls-muted">القاهرة، ديسمبر 2017 — السبت 16 ديسمبر. فتّش موبايلك: الرسايل، Hangouts، الإيميل، الصور، المكالمات. الملاحظة الصفرا على الشاشة الرئيسية فيها هدفك ودفتر ملاحظاتك.</p>' +
          '<button class="ls-btn primary" data-ls="intro-done">ابدأ</button>');
      } else if (currentView === 'd1') {
        var d1d = S.deductions.d1;
        sheet('<h2>استنتاج 1</h2><p>' + esc(d1d.question) + '</p>' +
          (session.d1Msg ? '<p class="ls-wrong">' + esc(session.d1Msg) + '</p>' : '') +
          d1d.options.map(function (o, i) {
            return '<button class="ls-btn ls-opt" data-ls="d1-pick" data-i="' + i + '">' + esc(o) + '</button>';
          }).join(''));
      } else if (currentView === 't1') {
        var t1d = S.deductions.t1;
        if (!session.t1Order) session.t1Order = t1d.shuffle.slice();
        sheet('<h2>ترتيب الأحداث</h2><p>' + esc(t1d.title) + '</p>' +
          '<p class="ls-muted">رتّب من الأول للآخر. استخدم الأسهم. (من غير أوقات مكتوبة — رتّب من الأدلة والسياق.)</p>' +
          (session.t1Msg ? '<p class="ls-wrong">' + esc(session.t1Msg) + '</p>' : '') +
          session.t1Order.map(function (idx, pos) {
            return '<div class="ls-t1-row"><span>' + (pos + 1) + '. ' + esc(t1d.items[idx]) + '</span>' +
              '<button data-ls="t1-up" data-i="' + pos + '" ' + (pos === 0 ? 'disabled' : '') + '>↑</button>' +
              '<button data-ls="t1-down" data-i="' + pos + '" ' + (pos === session.t1Order.length - 1 ? 'disabled' : '') + '>↓</button></div>';
          }).join('') +
          '<button class="ls-btn primary" data-ls="t1-confirm">تأكيد الترتيب</button>');
      } else if (currentView === 'd2') {
        var d2d = S.deductions.d2;
        var step = session.d2Step;
        if (step >= d2d.questions.length) { renderEnding(); return; }
        var q = d2d.questions[step];
        sheet('<h2>القرار النهائي</h2><p class="ls-muted">سؤال ' + (step + 1) + ' من ' + d2d.questions.length +
          ' — مثبّت ' + L.pinned.length + ' من 9 أدلة</p><p>' + esc(q.q) + '</p>' +
          q.options.map(function (o, i) {
            return '<button class="ls-btn ls-opt" data-ls="d2-pick" data-i="' + i + '">' + esc(o.text) + '</button>';
          }).join(''));
      }
    }

    function renderEnding() {
      var r = viewData.result;
      var html = '';
      if (r.ending === 'a') {
        html = '<h2>النهاية أ — ' + esc(S.endings.a.title) + '</h2><p>' + esc(S.endings.a.text) + '</p>';
      } else if (r.ending === 'b') {
        html = '<h2>النهاية ب — ' + esc(S.endings.b.title) + '</h2><p>' + esc(S.endings.b.text) + '</p>' +
          (r.thin ? '<p class="ls-muted">حزمتك كانت ناقصة أوي (أقل من 5) — القضية وصلت بس ضعيفة.</p>' : '');
      } else {
        var v = S.endings.c.variants[r.variant];
        html = '<h2>النهاية ج — ' + esc(v.title) + '</h2><p>' + esc(v.text) + '</p>' +
          '<button class="ls-btn primary" data-ls="retry-ch4">إعادة من الفصل 4 (التقدم محفوظ)</button>';
      }
      html += '<button class="ls-btn" data-ls="reset">العب من جديد</button>' +
        '<button class="ls-btn" data-ls="close">إغلاق</button>';
      currentView = 'ending';
      sheet(html);
    }

    function evaluateD2() {
      var d2 = S.deductions.d2;
      for (var i = 0; i < d2.questions.length; i++) {
        var res = d2.questions[i].options[session.d2Answers[i]].result;
        if (res !== 'correct') return { ending: 'c', variant: res };
      }
      var n = L.pinned.length;
      if (n >= 9) return { ending: 'a' };
      return { ending: 'b', thin: n < 5 };
    }

    /* ---------- silent-placeholder detection for the recordings ---------- */
    var silenceCache = {};
    function detectSilence(a) {
      if (silenceCache[a.id] !== undefined) { paintSilenceBadge(a.id, silenceCache[a.id]); return; }
      if (typeof fetch === 'function' && (window.AudioContext || window.webkitAudioContext)) {
        fetch(a.file).then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
          var AC = window.AudioContext || window.webkitAudioContext;
          var ctx = new AC();
          return ctx.decodeAudioData(buf).then(function (decoded) {
            var ch = decoded.getChannelData(0), max = 0;
            for (var i = 0; i < ch.length; i += 97) { var v = Math.abs(ch[i]); if (v > max) max = v; }
            ctx.close();
            silenceCache[a.id] = max < 0.005;
            paintSilenceBadge(a.id, silenceCache[a.id]);
          }).catch(function () { ctx.close(); silenceCache[a.id] = !!a.placeholder; paintSilenceBadge(a.id, silenceCache[a.id]); });
        }).catch(function () { silenceCache[a.id] = !!a.placeholder; paintSilenceBadge(a.id, silenceCache[a.id]); });
      } else {
        silenceCache[a.id] = !!a.placeholder;
        paintSilenceBadge(a.id, silenceCache[a.id]);
      }
    }
    function paintSilenceBadge(id, silent) {
      var badge = overlayRoot.querySelector('.ls-audio-badge[data-audio="' + id + '"]');
      if (badge) badge.hidden = !silent;
    }

    /* ---------- contextual pin button inside shell apps ---------- */
    var pinBtn = null, pinTimer = null;
    function packForContext() {
      if (ui.view === 'photos' && c.ui.photos && (c.ui.photos.page === 'photo' || c.ui.photos.page === 'editor')) {
        var p = NG.photoLibrary.find(c, c.ui.photos.photo);
        if (p && p.kind === 'video') return 'video';
        if (p && p.storyId) {
          var hit = S.pack.find(function (it) { return it.target.kind === 'photo' && it.target.ref === p.storyId; });
          if (hit) return hit.id;
        }
      }
      if (ui.view === 'messenger' && c.ui.messenger && typeof c.ui.messenger.screen === 'string' && c.ui.messenger.screen.indexOf('conv:') === 0) {
        var tid = c.ui.messenger.screen.slice(5);
        var hit2 = S.pack.find(function (it) { return it.target.kind === 'sms' && String(it.target.ref) === tid; });
        if (hit2) return hit2.id;
      }
      if (ui.view === 'hangouts' && c.ui.hangouts && typeof c.ui.hangouts.screen === 'string' && c.ui.hangouts.screen.indexOf('chat:') === 0) {
        var hid = c.ui.hangouts.screen.slice(5);
        var hit3 = S.pack.find(function (it) { return it.target.kind === 'talk' && String(it.target.ref) === hid; });
        if (hit3) return hit3.id;
      }
      if (ui.view === 'phone' && c.ui.phone && c.ui.phone.tab === 1) return 'call_sayed';
      return null;
    }
    function syncPinButton() {
      var id = packForContext();
      if (!id || overlayRoot.classList.contains('open')) {
        if (pinTimer) { clearTimeout(pinTimer); pinTimer = null; }
        if (pinBtn) { pinBtn.remove(); pinBtn = null; }
        return;
      }
      var pinned = isPinned(id);
      /* NEVER replace the button node for the same context: it used to be
         removed and recreated on every sync cycle (~60×/s — sync runs on
         every MutationObserver tick). A real tap's pointerdown then lands on
         one node and its pointerup on the replacement, so the click fires on
         their common ancestor (#viewport) instead of the button — and
         element-based clicks go stale between lookup and tap. Update the
         one node in place; replace it only when the context changes or the
         viewport was rebuilt (isConnected false). */
      if (pinBtn && pinBtn.isConnected && pinBtn.dataset.id === id) {
        pinBtn.classList.toggle('pinned', pinned);
        pinBtn.textContent = pinned ? '✓ مثبّت في حزمة الأدلة' : '📌 ثبّت الدليل';
        return;
      }
      /* The shell slides the viewport in on every view change (the 350 ms
         'open' transition: translateY(8%), ~47 px on this phone). A button
         appended mid-slide sits that far below its settled spot — in
         Hangouts that is on top of the navigation bar, so a tap there hits
         the Home key and the phone goes home instead of pinning. Wait the
         slide out (one 400 ms retry; the retry re-reads the context, so a
         stale button can never appear). */
      var vp = c.el.viewport;
      if (vp && typeof vp.getAnimations === 'function' &&
          vp.getAnimations().some(function (a) { return a.playState === 'running'; })) {
        if (!pinTimer) {
          pinTimer = setTimeout(function () { pinTimer = null; syncPinButton(); }, 400);
        }
        return;
      }
      if (pinTimer) { clearTimeout(pinTimer); pinTimer = null; }
      if (pinBtn) { pinBtn.remove(); pinBtn = null; }
      pinBtn = el('<button class="ls-pin-btn' + (pinned ? ' pinned' : '') + '" data-ls="pin" data-id="' + esc(id) + '">' +
        (pinned ? '✓ مثبّت في حزمة الأدلة' : '📌 ثبّت الدليل') + '</button>');
      c.el.viewport.appendChild(pinBtn);
    }

    /* ---------- state observation (flags, chapter gates) ---------- */
    var syncQueued = false;
    function sync() {
      if (syncQueued) return;
      syncQueued = true;
      requestAnimationFrame(function () {
        syncQueued = false;
        try {
          var ph = c.ui.photos;
          if (ui.view === 'photos' && ph && (ph.page === 'photo' || ph.page === 'editor')) {
            var p = NG.photoLibrary.find(c, ph.photo);
            if (p && p.kind === 'video') { flag('video_opened'); fire('video_opened'); }
            if (p && p.storyId === 'hamdy_car') { flag('hamdy_car_photo_opened'); fire('hamdy_car_photo_opened'); }
            if (p && p.storyId === 'argument_stand') { flag('argument_photo_opened'); fire('argument_photo_opened'); }
          }
          if (ui.view === 'gmail' && c.ui.gmail && c.ui.gmail.screen === 'conv:2') {
            flag('lawyer_read');
            fire('lawyer_mail_opened');
          }
          if (ui.view === 'chrome' && c.data.chrome) {
            var s = c.data.chrome;
            var tabs = s.incognito ? s.incTabs : s.tabs;
            var tb = (tabs || []).find(function (x) { return x.id === (s.incognito ? s.curInc : s.cur); }) || (tabs || [])[(tabs || []).length - 1];
            var url = tb ? tb.history[tb.index] : '';
            if (url && url.indexOf('cairo-news.example') === 0) flag('news_read');
          }
          if (ui.view === 'messenger' && c.ui.messenger && c.ui.messenger.screen === 'conv:4') flag('sayed_read');
          updateSticky();
          syncPinButton();
        } catch (e) {}
      });
    }
    new MutationObserver(sync).observe(screen, { childList: true, subtree: true, attributes: true });
    window.addEventListener('resize', sync);

    /* ---------- in-site search (capture: runs before the core's submit handler) ---------- */
    document.addEventListener('submit', function (e) {
      var form = e.target.closest ? e.target.closest('form[data-form="web-search"]') : null;
      if (!form) return;
      e.preventDefault();
      e.stopPropagation();
      var q = (form.elements.query && form.elements.query.value || '').trim();
      if (q) H.openBrowserUrl('search:' + q);
    }, true);

    /* ---------- clicks on engine UI (capture: the shell ignores data-ls) ---------- */
    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-ls]') : null;
      if (!t) return;
      var action = t.dataset.ls;
      if (action === 'reload') { location.reload(); return; }
      e.stopPropagation();
      e.preventDefault();
      if (action === 'close') closeOverlay();
      else if (action === 'notebook') showView('notebook');
      else if (action === 'recordings') showView('recordings');
      else if (action === 'intro-done') {
        L.introSeen = true;
        save();
        closeOverlay();
        fire('game_start');
      } else if (action === 'pin') togglePin(t.dataset.id);
      else if (action === 'd1') { session.d1Msg = ''; showView('d1'); }
      else if (action === 'd1-pick') {
        var d1 = S.deductions.d1, i = Number(t.dataset.i);
        if (i === d1.correct) {
          L.flags.d1_passed = true;
          L.d1Attempts = (L.d1Attempts || 0) + 1;
          save();
          fire('d1_passed');
          closeOverlay();
          checkGates();
          try { H.toast('صح. ده اللي حصل فعلا.'); } catch (err) {}
        } else {
          L.d1Attempts = (L.d1Attempts || 0) + 1;
          save();
          session.d1Msg = 'غلط — فكّر تاني في الأدلة اللي جمعتها.';
          renderSheet();
        }
      } else if (action === 't1') { session.t1Order = null; session.t1Msg = ''; showView('t1'); }
      else if (action === 't1-up' || action === 't1-down') {
        var pos = Number(t.dataset.i), swap = action === 't1-up' ? pos - 1 : pos + 1;
        if (swap < 0 || swap >= session.t1Order.length) return;
        var tmp = session.t1Order[pos];
        session.t1Order[pos] = session.t1Order[swap];
        session.t1Order[swap] = tmp;
        renderSheet();
      } else if (action === 't1-confirm') {
        var t1 = S.deductions.t1;
        var ok = session.t1Order.every(function (idx, pos) { return idx === t1.order[pos]; });
        if (ok) {
          L.flags.t1_passed = true;
          save();
          closeOverlay();
          checkGates();
          try { H.toast('الترتيب صح.'); } catch (err) {}
        } else {
          session.t1Msg = 'الترتيب غلط — راجع الأدلة (الميمو اتسجل بعد الحادثة على طول).';
          renderSheet();
        }
      } else if (action === 'd2') { session.d2Step = 0; session.d2Answers = []; showView('d2'); }
      else if (action === 'd2-pick') {
        session.d2Answers[session.d2Step] = Number(t.dataset.i);
        session.d2Step++;
        if (session.d2Step >= S.deductions.d2.questions.length) {
          var result = evaluateD2();
          L.d2Done = result.ending === 'a' ? 'الحقيقة كاملة' : result.ending === 'b' ? 'نص الحقيقة' : 'خطوة غلط';
          save();
          viewData = { result: result };
          renderEnding();
        } else renderSheet();
      } else if (action === 'retry-ch4') {
        session.d2Step = 0; session.d2Answers = [];
        closeOverlay();
      } else if (action === 'reset') {
        if (t.dataset.armed) {
          try { localStorage.removeItem('last-seen-game-v2'); } catch (err) {}
          location.reload();
        } else {
          t.dataset.armed = '1';
          t.textContent = 'متأكد؟ اضغط تاني للمسح وإعادة اللعب';
        }
      }
    }, true);

    /* ---------- fake sites (rendered from story.json, never fetched) ---------- */
    function siteLink(url, title, snippet) {
      if (!url) return '<div class="web-result"><strong>' + esc(title) + '</strong><small>' + esc(snippet || '') + '</small></div>';
      return '<div class="web-result"><a href="#" data-action="ls-go" data-url="' + esc(url) + '"><strong>' + esc(title) + '</strong></a><small>' + esc(url) + '</small>' +
        (snippet ? '<p>' + esc(snippet) + '</p>' : '') + '</div>';
    }
    var AR_WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    function fmtStoryDate(iso) {
      if (!iso) return '';
      var m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
      if (!m) return esc(iso);
      var out = AR_WEEKDAYS[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()] + ' ' + (+m[3]) + ' ' + AR_MONTHS[+m[2] - 1] + ' ' + m[1];
      if (m[4] !== undefined) {
        var h = +m[4], ap = h >= 12 ? 'م' : 'ص';
        h = h % 12; if (h === 0) h = 12;
        out += '، ' + h + ':' + m[5] + ' ' + ap;
      }
      return out;
    }
    function siteNav(site) {
      var items = ['<a href="#" data-action="ls-go" data-url="' + esc(site.url) + '">الرئيسية</a>'];
      if (site.id === 'company') {
        (site.pages || []).forEach(function (p) {
          items.push('<a href="#" data-action="ls-go" data-url="' + esc(p.url) + '">' + esc(p.title) + '</a>');
        });
      } else {
        var seen = {};
        (site.pages || []).forEach(function (p) {
          if (p.section && !seen[p.section]) {
            seen[p.section] = 1;
            items.push('<a href="#" data-action="ls-go" data-url="' + esc(p.url) + '">' + esc(p.section) + '</a>');
          }
        });
      }
      return '<div class="ls-web-nav">' + items.join('') + '</div>';
    }
    function masthead(site) {
      return '<div class="ls-web-masthead"><div class="ls-web-masthead-name">' + esc(site.name) + '</div>' +
        (site.tagline ? '<div class="ls-web-masthead-tag">' + esc(site.tagline) + '</div>' : '') +
        siteNav(site) + '</div>';
    }
    function webFooter(site) {
      return '<div class="ls-web-footer">© 2017 ' + esc(site.name) + ' — جميع الحقوق محفوظة</div>';
    }
    function renderSite(url) {
      if (!url) return null;
      var page = null, site = null;
      (S.sites || []).forEach(function (s) {
        (s.pages || []).forEach(function (p) { if (p.url === url) { page = p; site = s; } });
        if (s.url === url) site = s;
      });
      if (page) {
        var paras = String(page.body).split(/\n\n+/).map(function (par) { return '<p>' + esc(par) + '</p>'; }).join('');
        var html = '<div class="ls-web ls-web-site-' + esc(site.id) + '" dir="rtl">' + masthead(site) +
          (page.section ? '<div class="ls-web-kicker">' + esc(page.section) + '</div>' : '') +
          '<h2 class="ls-web-title">' + esc(page.title) + '</h2>' +
          '<p class="ls-web-byline">' + (page.author ? esc(page.author) + ' · ' : '') + fmtStoryDate(page.date) + '</p><hr>' +
          paras;
        if ((page.links || []).length) {
          html += '<div class="ls-web-related"><b>موضوعات ذات صلة</b>' +
            page.links.map(function (l) { return siteLink(l.url, l.text, ''); }).join('') + '</div>';
        }
        html += siteLink(site.url, 'رجوع لـ ' + site.name, '');
        html += webFooter(site) + '</div>';
        return html;
      }
      if (site && url === site.url) {
        if (site.id === 'search') {
          return '<div class="ls-web ls-web-site-search" dir="rtl">' + masthead(site) +
            '<form class="ls-web-searchbox" data-form="web-search"><input name="query" aria-label="بحث" placeholder="ابحث هنا..." required><button type="submit">بحث</button></form>' +
            '<div class="ls-web-related"><b>عمليات بحث شائعة</b>' +
            ['حادث فيصل', 'شركة زكي', 'سيد عبد الله', 'القصر العيني', 'قطع غيار'].map(function (t) { return siteLink('search:' + t, t, ''); }).join('') + '</div>' +
            webFooter(site) + '</div>';
        }
        var pages = site.pages || [];
        var out = '<div class="ls-web ls-web-site-' + esc(site.id) + '" dir="rtl">' + masthead(site) +
          '<p class="ls-web-dateline">' + fmtStoryDate(S.meta.gameDay) + '</p>';
        var lead = pages[0];
        if (lead) {
          out += '<div class="ls-web-lead">' +
            (lead.section ? '<div class="ls-web-kicker">' + esc(lead.section) + '</div>' : '') +
            '<a href="#" data-action="ls-go" data-url="' + esc(lead.url) + '"><strong>' + esc(lead.title) + '</strong></a>' +
            '<p>' + esc(String(lead.body).split(/\n\n+/)[0].slice(0, 140)) + '…</p>' +
            '<small>' + fmtStoryDate(lead.date) + '</small></div>';
        }
        pages.slice(1).forEach(function (p) {
          out += siteLink(p.url, p.title, (p.section ? p.section + ' · ' : '') + fmtStoryDate(p.date));
        });
        out += webFooter(site) + '</div>';
        return out;
      }
      if (url.indexOf('search:') === 0) {
        var term = url.slice(7);
        var searchSite = (S.sites || []).find(function (s) { return s.id === 'search'; });
        if (!searchSite) searchSite = { id: 'search', name: 'ابحث', url: 'search:', tagline: '' };
        var results = searchSite.results ? searchSite.results[term] : null;
        var res = '<div class="ls-web ls-web-site-search" dir="rtl">' + masthead(searchSite) +
          '<form class="ls-web-searchbox" data-form="web-search"><input name="query" aria-label="بحث" value="' + esc(term) + '" required><button type="submit">بحث</button></form>' +
          '<h2>نتائج البحث</h2><p>نتائج عن <strong>' + esc(term) + '</strong>' +
          (results ? ' — ' + results.length + (results.length === 1 ? ' نتيجة' : ' نتائج') : '') + '</p>';
        if (results) res += results.map(function (r) { return siteLink(r.url, r.title, r.snippet); }).join('');
        else res += '<p>لا توجد نتائج.</p>';
        res += webFooter(searchSite) + '</div>';
        return res;
      }
      return null;
    }
    function siteTitle(url) {
      if (!url) return 'آخر ظهور';
      var page = null, site = null;
      (S.sites || []).forEach(function (s) {
        (s.pages || []).forEach(function (p) { if (p.url === url) { page = p; site = s; } });
        if (s.url === url) site = s;
      });
      if (page) return page.title;
      if (site) return site.name;
      if (url.indexOf('search:') === 0) return 'بحث: ' + url.slice(7);
      return 'آخر ظهور';
    }
    function isStoryUrl(url) { return renderSite(url) !== null; }
    function linkifyBody(text) {
      var out = esc(text).replace(/\n/g, '<br>');
      out = out.replace(/(cairo-news\.example\/[a-z-]+|zaki-contracting\.example\/[a-z-]+)/g,
        '<button type="button" class="ls-link" data-action="ls-go" data-url="$1">$1</button>');
      return out;
    }

    /* ---------- opening a game notification ---------- */
    function openNotification(note) {
      var target = (note && note.ls) || {};
      data.notifications = (data.notifications || []).filter(function (n) { return n !== note; });
      save();
      try { H.renderStatus(); } catch (e) {}
      ui.overlay = '';
      if (target.app === 'messenger') {
        H.openApp('messenger', 'conv:' + target.target);
      } else if (target.app === 'hangouts') {
        H.openApp('hangouts', 'chat:' + target.target);
      } else if (target.app === 'browser' && target.url) {
        H.openBrowserUrl(target.url);
        return;
      } else if (target.app === 'phone') {
        H.openApp('phone', 'history');
      } else if (target.app === 'recordings') {
        if (target.target) L.audioNew[target.target] = true;
        save();
        showView('recordings');
        return;
      } else {
        return;
      }
      try { H.render(); } catch (e) {}
    }

    /* ---------- the shell's story-page provider (NG.web.page asks it first) ---------- */
    (NG.webPages = NG.webPages || []).push(function (raw) {
      var html = renderSite(raw);
      if (html !== null) return {url: raw, title: siteTitle(raw), html: html, secure: false};
      /* Typed in Chrome's address bar, a game address is normalized first
         (NG.web.normalize: "cairo-news.example" -> "http://cairo-news.example",
         and the omnibox suggestion goes through the same path) — but the
         story URLs are bare, so the bare form never matches. Accept the
         scheme/www-stripped form and answer with the canonical bare URL,
         exactly like a link tap: the tab then stores the bare URL, so the
         news_read flag and bookmarks behave the same as from a link. */
      var canon = String(raw || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
      if (canon && canon !== raw) {
        html = renderSite(canon);
        if (html !== null) return {url: canon, title: siteTitle(canon), html: html, secure: false};
      }
      return null;
    });

    /* ---------- public surface for the shell patches ---------- */
    window.__LAST_SEEN_ENGINE__ = {
      renderSite: renderSite,
      siteTitle: siteTitle,
      isStoryUrl: isStoryUrl,
      linkifyBody: linkifyBody,
      openNotification: openNotification,
      story: S
    };

    /* ---------- boot ---------- */
    sync();
    if (!L.introSeen) {
      showView('intro');
    } else {
      fire('game_start');
    }
  }

  if (NG.register) {
    NG.register('last-seen', {
      app: false,
      render: function () { return ''; },
      init: initEngine
    });
  }
})();
