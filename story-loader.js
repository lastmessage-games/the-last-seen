/* LAST-SEEN: loads story/story.json BEFORE the shell boots, so simulator.js can
   replace its demo data with the game story at first run.
   Synchronous XHR on purpose: the shell reads the story during its own load,
   and there is no async boot step to wait on. Works over http:// (the game
   must be served, e.g. `python3 -m http.server`); file:// cannot fetch it,
   and in that case the shell falls back to its demo data and the engine shows
   a notice. No network beyond this one same-origin fetch. */
(function () {
  'use strict';
  window.__LAST_SEEN_STORY__ = null;
  window.__LAST_SEEN_STORY_ERROR__ = null;
  try {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', './story/story.json', false);
    xhr.send(null);
    if (xhr.status === 200 || xhr.status === 0) {
      window.__LAST_SEEN_STORY__ = JSON.parse(xhr.responseText);
    } else {
      window.__LAST_SEEN_STORY_ERROR__ = 'HTTP ' + xhr.status;
    }
  } catch (err) {
    window.__LAST_SEEN_STORY_ERROR__ = String((err && err.message) || err);
  }
})();
