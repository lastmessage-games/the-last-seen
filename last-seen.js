/* LAST-SEEN — «آخر ظهور» game engine.
   Runs on top of the Android 4.0.4 shell (simulator.js). All story content lives
   in story/story.json; this file only renders it and runs the game logic:
   scripted events (E1–E8), evidence pinning, chapters + gates, deductions
   D1/T1/D2, endings, the notebook + sticky-note goal, and the recordings
   player. The shell's save (localStorage key last-seen-game-v1) holds the
   game state under data.lastSeen, so progress survives reloads. */
(function () {
  'use strict';
  var S = window.__LAST_SEEN_STORY__;
  var H = window.__LAST_SEEN__;
  var screen = document.getElementById('screen');
  var viewport = document.getElementById('viewport');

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
  if (!S || !H || !screen || !viewport) {
    var note = el('<div id="ls-overlay-root" class="open"><div class="ls-sheet">' +
      '<h2>آخر ظهور — Last Seen</h2>' +
      '<p>القصة (story.json) ما اتحمّلتش. اللعبة لازم تتفتح من سيرفر محلي، مش من ملف مباشرة:</p>' +
      '<p dir="ltr" style="text-align:left">python3 -m http.server<br>http://localhost:8000/</p>' +
      '<p class="ls-muted">Story file (story.json) did not load. Serve the game folder over HTTP.</p>' +
      '<button class="ls-btn primary" data-ls="reload">إعادة المحاولة — Retry</button>' +
      '</div></div>');
    if (screen) screen.appendChild(note);
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-ls="reload"]')) location.reload();
    }, true);
    window.__LAST_SEEN_ENGINE__ = { renderSite: function () { return null; }, linkifyBody: function (t) { return esc(t).replace(/\n/g, '<br>'); } };
    return;
  }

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
  if (data.storyPhotoNum) Object.assign(photoNum, data.storyPhotoNum);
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

  /* ---------- notifications ---------- */
  function pushNotif(n) {
    data.notifications = data.notifications || [];
    data.notifications.unshift({ id: 'ls-' + Date.now() + '-' + Math.floor(Math.random() * 1000), title: n.title, detail: n.detail, ls: n.ls || {} });
    save();
    try { H.renderStatus(); } catch (e) {}
    if (ui.overlay === 'shade') { try { H.renderOverlay(); } catch (e) {} }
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
      var maxId = data.messages.reduce(function (m, x) { return Math.max(m, Number(x.id) || 0); }, 0);
      data.messages.push({ id: maxId + 1, contact: a.contact, body: a.body, mine: false, timestamp: nowMs(), read: false });
    } else if (a.type === 'talk') {
      (a.messages || []).forEach(function (body) {
        data.talkChats.push({ contact: a.contact, body: body, mine: false, time: a.time || '' });
      });
    } else if (a.type === 'notify_audio') {
      L.audioNew[a.audio] = true;
    } else if (a.type === 'missed_call') {
      data.callHistory.push({ number: a.number, time: nowMs(), duration: 0, connected: false, type: 'missed' });
    }
    if (a.notification) pushNotif(a.notification);
    save();
    try { H.render(); } catch (e) {}
  }

  /* ---------- chapters + gates ---------- */
  function advanceTo(n) {
    if (chapter() >= n) return;
    L.chapter = n;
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

  function updateSticky() {
    var ch = chapterDef(chapter());
    sticky.innerHTML = '<b>الفصل ' + chapter() + ': ' + esc(ch.title) + '</b>' +
      esc(ch.objective) + '<br><small>دفتر الملاحظات — اضغط هنا</small>';
    sticky.style.display = (ui.view === 'home' && !ui.overlay && !ui.locked) ? '' : 'none';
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
        '<span class="ls-sub">الميمو والبريد الصوتي</span></button>' +
        '<button class="ls-btn" data-ls="reset">إعادة اللعب من الأول<span class="ls-sub">بيمسح التقدم والحفظ</span></button>');
    } else if (currentView === 'recordings') {
      sheet('<h2>التسجيلات</h2>' + S.audios.map(function (a) {
        var packId = a.id === 'memo' ? 'memo' : 'threat';
        var pinned = isPinned(packId);
        return '<h3>' + esc(a.title) + (L.audioNew[a.id] ? ' <span class="ls-badge">جديد</span>' : '') +
          '<span class="ls-badge ls-audio-badge" data-audio="' + esc(a.id) + '" hidden>تسجيل مؤقت (صامت)</span></h3>' +
          '<p class="ls-muted">' + esc(a.date) + '</p>' +
          '<audio class="ls-audio" controls preload="metadata" src="' + esc(a.file) + '"></audio>' +
          '<p class="ls-transcript">' + esc(a.transcript) + '</p>' +
          '<button class="ls-pin-mini' + (pinned ? ' pinned' : '') + '" data-ls="pin" data-id="' + packId + '">' +
          (pinned ? '✓ مثبّت في الحزمة' : 'ثبّت الدليل') + '</button>';
      }).join('') + '<button class="ls-btn" data-ls="notebook">رجوع للدفتر</button>');
      S.audios.forEach(function (a) { detectSilence(a); });
    } else if (currentView === 'chapter') {
      var n = viewData.n, c = chapterDef(n);
      sheet('<h2>الفصل ' + n + ': ' + esc(c.title) + '</h2><p>' + esc(c.objective) + '</p>' +
        '<p class="ls-muted">تلميح: ' + esc(c.hint) + '</p>' +
        '<button class="ls-btn primary" data-ls="close">تمام</button>');
    } else if (currentView === 'intro') {
      sheet('<div class="ls-intro-title">آخر ظهور</div><p>' + esc(S.meta.intro) + '</p>' +
        '<p class="ls-muted">القاهرة، ديسمبر 2012 — السبت 15 ديسمبر. فتّش موبايلك: الرسايل، Talk، الإيميل، الصور، المكالمات. الملاحظة الصفرا على الشاشة الرئيسية فيها هدفك ودفتر ملاحظاتك.</p>' +
        '<button class="ls-btn primary" data-ls="intro-done">ابدأ</button>');
    } else if (currentView === 'd1') {
      var d1 = S.deductions.d1;
      sheet('<h2>استنتاج 1</h2><p>' + esc(d1.question) + '</p>' +
        (session.d1Msg ? '<p class="ls-wrong">' + esc(session.d1Msg) + '</p>' : '') +
        d1.options.map(function (o, i) {
          return '<button class="ls-btn ls-opt" data-ls="d1-pick" data-i="' + i + '">' + esc(o) + '</button>';
        }).join(''));
    } else if (currentView === 't1') {
      var t1 = S.deductions.t1;
      if (!session.t1Order) session.t1Order = t1.shuffle.slice();
      sheet('<h2>ترتيب الأحداث</h2><p>' + esc(t1.title) + '</p>' +
        '<p class="ls-muted">رتّب من الأول للآخر. استخدم الأسهم. (من غير أوقات مكتوبة — رتّب من الأدلة والسياق.)</p>' +
        (session.t1Msg ? '<p class="ls-wrong">' + esc(session.t1Msg) + '</p>' : '') +
        session.t1Order.map(function (idx, pos) {
          return '<div class="ls-t1-row"><span>' + (pos + 1) + '. ' + esc(t1.items[idx]) + '</span>' +
            '<button data-ls="t1-up" data-i="' + pos + '" ' + (pos === 0 ? 'disabled' : '') + '>↑</button>' +
            '<button data-ls="t1-down" data-i="' + pos + '" ' + (pos === session.t1Order.length - 1 ? 'disabled' : '') + '>↓</button></div>';
        }).join('') +
        '<button class="ls-btn primary" data-ls="t1-confirm">تأكيد الترتيب</button>');
    } else if (currentView === 'd2') {
      var d2 = S.deductions.d2;
      var step = session.d2Step;
      if (step >= d2.questions.length) { renderEnding(); return; }
      var q = d2.questions[step];
      sheet('<h2>القرار النهائي</h2><p class="ls-muted">سؤال ' + (step + 1) + ' من ' + d2.questions.length +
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
  var pinBtn = null;
  function packForContext() {
    if (ui.view === 'gallery' && ui.sub === 'photo') {
      var p = (data.photos || []).find(function (x) { return x.id === ui.selectedPhoto; });
      if (p && p.storyId) {
        var hit = S.pack.find(function (it) { return it.target.kind === 'photo' && it.target.ref === p.storyId; });
        if (hit) return hit.id;
      }
    }
    if (ui.view === 'gallery' && ui.sub === 'movie') return 'video';
    if (ui.view === 'messaging' && ui.sub === 'thread') {
      var hit2 = S.pack.find(function (it) { return it.target.kind === 'sms' && String(it.target.ref) === String(ui.thread); });
      if (hit2) return hit2.id;
    }
    if (ui.view === 'talk' && ui.gaSub === 'chat') {
      var hit3 = S.pack.find(function (it) { return it.target.kind === 'talk' && String(it.target.ref) === String(ui.gaChat); });
      if (hit3) return hit3.id;
    }
    if (ui.view === 'phone' && ui.phoneTab === 'history') return 'call_sayed';
    return null;
  }
  function syncPinButton() {
    var id = packForContext();
    if (pinBtn) { pinBtn.remove(); pinBtn = null; }
    if (!id || overlayRoot.classList.contains('open')) return;
    var pinned = isPinned(id);
    pinBtn = el('<button class="ls-pin-btn' + (pinned ? ' pinned' : '') + '" data-ls="pin" data-id="' + esc(id) + '">' +
      (pinned ? '✓ مثبّت في حزمة الأدلة' : '📌 ثبّت الدليل') + '</button>');
    viewport.appendChild(pinBtn);
  }

  /* ---------- state observation (flags, chapter gates, SMS read) ---------- */
  var syncQueued = false;
  function sync() {
    if (syncQueued) return;
    syncQueued = true;
    requestAnimationFrame(function () {
      syncQueued = false;
      try {
        if (ui.view === 'gallery' && ui.sub === 'movie') flag('video_opened');
        if (ui.view === 'gallery' && ui.sub === 'photo') {
          if (ui.selectedPhoto === photoNum['hamdy_car']) flag('hamdy_car_photo_opened');
          if (ui.selectedPhoto === photoNum['argument_stand']) flag('argument_photo_opened');
        }
        if (ui.view === 'gmail' && ui.sub === 'conversation' && ui.g4Id === 'mail_lawyer') {
          flag('lawyer_read');
          fire('lawyer_mail_opened');
        }
        if (ui.view === 'browser' && typeof ui.browserUrl === 'string' && ui.browserUrl.indexOf('cairo-news.example') === 0) flag('news_read');
        if (ui.view === 'messaging' && ui.sub === 'thread') {
          var changed = false;
          data.messages.forEach(function (m) {
            if (String(m.contact) === String(ui.thread) && m.read === false) { m.read = true; changed = true; }
          });
          if (changed) save();
          if (String(ui.thread) === '4') flag('sayed_read');
        }
        updateSticky();
        syncPinButton();
      } catch (e) {}
    });
  }
  new MutationObserver(sync).observe(viewport, { childList: true, subtree: true, attributes: true });
  window.addEventListener('resize', sync);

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
        try { localStorage.removeItem('last-seen-game-v1'); } catch (err) {}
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
    return '<div class="web-result"><a href="#" data-action="browser-link" data-url="' + esc(url) + '"><strong>' + esc(title) + '</strong></a><small>' + esc(url) + '</small>' +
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
    var items = ['<a href="#" data-action="browser-link" data-url="' + esc(site.url) + '">الرئيسية</a>'];
    if (site.id === 'company') {
      (site.pages || []).forEach(function (p) {
        items.push('<a href="#" data-action="browser-link" data-url="' + esc(p.url) + '">' + esc(p.title) + '</a>');
      });
    } else {
      var seen = {};
      (site.pages || []).forEach(function (p) {
        if (p.section && !seen[p.section]) {
          seen[p.section] = 1;
          items.push('<a href="#" data-action="browser-link" data-url="' + esc(p.url) + '">' + esc(p.section) + '</a>');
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
    return '<div class="ls-web-footer">© 2012 ' + esc(site.name) + ' — جميع الحقوق محفوظة</div>';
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
          '<a href="#" data-action="browser-link" data-url="' + esc(lead.url) + '"><strong>' + esc(lead.title) + '</strong></a>' +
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
  function isStoryUrl(url) { return renderSite(url) !== null; }
  function linkifyBody(text) {
    var out = esc(text).replace(/\n/g, '<br>');
    out = out.replace(/(cairo-news\.example\/[a-z-]+|zaki-contracting\.example\/[a-z-]+)/g,
      '<button type="button" class="ls-link" data-action="browser-link" data-url="$1">$1</button>');
    return out;
  }

  /* ---------- opening a game notification ---------- */
  function openNotification(note) {
    var target = (note && note.ls) || {};
    data.notifications = (data.notifications || []).filter(function (n) { return n !== note; });
    save();
    try { H.renderStatus(); } catch (e) {}
    ui.overlay = '';
    if (target.app === 'messaging') {
      H.openApp('messaging');
      ui.thread = target.target; ui.sub = 'thread';
    } else if (target.app === 'talk') {
      H.openApp('talk');
      ui.gaSub = 'chat'; ui.gaChat = target.target;
    } else if (target.app === 'browser' && target.url) {
      H.openBrowserUrl(target.url);
      return;
    } else if (target.app === 'phone') {
      H.openApp('phone');
      ui.phoneTab = 'history';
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

  /* ---------- public surface for the shell patches ---------- */
  window.__LAST_SEEN_ENGINE__ = {
    renderSite: renderSite,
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
})();
