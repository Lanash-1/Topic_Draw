/*
 * Topic Draw
 *
 * Draws one random topic from a domain for today, for the weekend, or for
 * any time. Everything is stored in this browser's localStorage; there is no
 * server. The built-in library lives in topics.js.
 */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- *
   * Constants
   * ---------------------------------------------------------------- */

  const LIB = window.TOPIC_LIBRARY || [];
  const APP_NAME = 'Topic Draw';
  // The key keeps the app's first name on purpose: renaming it would orphan
  // everything people have already saved in their browsers.
  const STORE_KEY = 'topic-of-the-day:v1';
  const VIEWS = ['draw', 'topics', 'history'];
  const CUSTOM_HUES = [30, 120, 275, 170, 320, 75, 210, 0];

  const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];

  const SLOTS = {
    day: { tab: 'Today', label: 'Day', draw: 'Draw today’s topic' },
    weekend: { tab: 'Weekend', label: 'Weekend', draw: 'Draw the weekend topic' },
    free: { tab: 'Any time', label: 'Any time', draw: 'Draw a topic' }
  };

  // Study prompts for domains that do not bring their own (the ones you create).
  const DEFAULT_PLAN = {
    core: 'What is it, why does it matter, and how does it work? Write the answer in your own words.',
    practice: 'Work through one concrete example from start to finish.',
    edge: 'Where does it fall short? Compare it with the closest alternative.',
    build: 'Make something small with it: a worked example, a diagram, or a one-page guide.'
  };

  /* ---------------------------------------------------------------- *
   * Small helpers
   * ---------------------------------------------------------------- */

  const $ = (sel, root) => (root || document).querySelector(sel);
  const app = $('#app');
  const dlg = $('#dlg');

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const num = (n) => Number(n) || 0;
  const str = (x, max) => (typeof x === 'string' ? x.slice(0, max || 200) : '');
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  let uidCount = 0;
  const uid = () => Date.now().toString(36) + (uidCount++).toString(36) + Math.random().toString(36).slice(2, 6);

  function listJoin(items) {
    if (items.length < 2) return items.join('');
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  }

  /* ---------------------------------------------------------------- *
   * Dates (always the device's local calendar)
   * ---------------------------------------------------------------- */

  const pad2 = (n) => String(n).padStart(2, '0');
  const dayKey = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const utc = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

  function fromKey(k) {
    const p = String(k).split('-').map(Number);
    return new Date(p[0], (p[1] || 1) - 1, p[2] || 1);
  }

  // Saturday of this weekend, or of the coming one on a weekday.
  function weekendStart(d) {
    const wd = d.getDay();
    if (wd === 6) return addDays(d, 0);
    if (wd === 0) return addDays(d, -1);
    return addDays(d, 6 - wd);
  }

  function dayOfYear(d) {
    return Math.round((utc(d) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5);
  }

  function isoWeek(d) {
    const t = new Date(utc(d));
    t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  }

  // What the top of the sheet prints for each slot.
  function sheetDate(mode, now) {
    if (mode === 'free') {
      return { weekday: 'No date', numeral: 'Any<br>time', month: '', meta: 'An extra sheet with no deadline', red: false };
    }
    if (mode === 'weekend') {
      const sat = weekendStart(now);
      const sun = addDays(sat, 1);
      const away = Math.round((utc(sat) - utc(now)) / 864e5);
      const when = away <= 0 ? 'this weekend' : away === 1 ? 'starts tomorrow' : 'starts in ' + away + ' days';
      return {
        weekday: 'Sat + Sun',
        numeral: sat.getDate() + '<span class="dash">–</span>' + sun.getDate(),
        month: sat.getMonth() === sun.getMonth()
          ? MON[sat.getMonth()]
          : MON[sat.getMonth()].slice(0, 3) + ' / ' + MON[sun.getMonth()].slice(0, 3),
        meta: sun.getFullYear() + ' · ' + when,
        red: true
      };
    }
    return {
      weekday: WD[now.getDay()],
      numeral: String(now.getDate()),
      month: MON[now.getMonth()],
      meta: now.getFullYear() + ' · week ' + isoWeek(now) + ' · day ' + dayOfYear(now),
      red: now.getDay() === 0
    };
  }

  /* ---------------------------------------------------------------- *
   * State and storage
   * ---------------------------------------------------------------- */

  function blankState() {
    return {
      v: 1,
      mode: 'day',      // which sheet is showing: day, weekend or free
      domain: 'any',    // where the next draw pulls from
      libDomain: '',    // domain open on the Topics page
      domains: [],      // domains you created: { id, name, hue, topics: [{ id, t }] }
      extra: {},        // topics you added to built-in domains: { domainId: [{ id, t }] }
      removed: {},      // built-in topics you removed: { topicId: 1 }
      off: {},          // domains left out of draws: { domainId: 1 }
      cycle: {},        // when each domain was last started over: { domainId: timestamp }
      log: []           // every topic drawn, newest first
    };
  }

  function cleanTopics(list) {
    return (Array.isArray(list) ? list : [])
      .filter((t) => t && typeof t.id === 'string' && typeof t.t === 'string' && t.t.trim())
      .map((t) => ({ id: t.id, t: str(t.t.trim(), 80) }));
  }

  function cleanEntry(e) {
    return {
      id: str(e.id) || uid(),
      slot: SLOTS[e.slot] ? e.slot : 'free',
      date: /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : dayKey(new Date()),
      topicId: str(e.topicId),
      title: str(e.title, 120),
      desc: str(e.desc, 300),
      keys: Array.isArray(e.keys) ? e.keys.map((k) => str(k, 80)).filter(Boolean).slice(0, 6) : [],
      group: str(e.group, 80),
      domainId: str(e.domainId),
      domainName: str(e.domainName, 80),
      hue: num(e.hue),
      drawnAt: num(e.drawnAt),
      done: !!e.done,
      doneAt: num(e.doneAt),
      steps: Array.isArray(e.steps) ? e.steps.map(Boolean) : [],
      notes: str(e.notes, 20000),
      skipped: Array.isArray(e.skipped) ? e.skipped.filter((x) => typeof x === 'string').slice(-40) : []
    };
  }

  // Accepts anything (old saves, pasted backups) and returns a well-formed state.
  function normalize(raw) {
    const s = blankState();
    if (!raw || typeof raw !== 'object') return s;
    if (SLOTS[raw.mode]) s.mode = raw.mode;
    if (typeof raw.domain === 'string') s.domain = raw.domain;
    if (typeof raw.libDomain === 'string') s.libDomain = raw.libDomain;
    if (Array.isArray(raw.domains)) {
      s.domains = raw.domains
        .filter((d) => d && typeof d.id === 'string' && typeof d.name === 'string' && d.name.trim())
        .map((d) => ({ id: d.id, name: str(d.name.trim(), 40), hue: num(d.hue), topics: cleanTopics(d.topics) }));
    }
    if (raw.extra && typeof raw.extra === 'object') {
      Object.keys(raw.extra).forEach((k) => { s.extra[k] = cleanTopics(raw.extra[k]); });
    }
    ['removed', 'off'].forEach((k) => {
      if (raw[k] && typeof raw[k] === 'object') Object.keys(raw[k]).forEach((id) => { if (raw[k][id]) s[k][id] = 1; });
    });
    if (raw.cycle && typeof raw.cycle === 'object') {
      Object.keys(raw.cycle).forEach((id) => { s.cycle[id] = num(raw.cycle[id]); });
    }
    if (Array.isArray(raw.log)) {
      s.log = raw.log.filter((e) => e && typeof e === 'object' && typeof e.title === 'string').map(cleanEntry);
    }
    return s;
  }

  let storageOk = true;
  let dirty = false;          // notes typed but not yet written to storage

  function loadState() {
    let raw = null;
    try { raw = localStorage.getItem(STORE_KEY); } catch (err) { storageOk = false; }
    if (!raw) return blankState();
    try { return normalize(JSON.parse(raw)); } catch (err) { return blankState(); }
  }

  function save() {
    dirty = false;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      storageOk = true;
    } catch (err) {
      storageOk = false;
    }
  }

  let state = loadState();
  let view = viewFromHash();
  let fresh = false;          // true for the one render right after a draw
  let shownDay = dayKey(new Date());

  /* ---------------------------------------------------------------- *
   * Library: built-in domains merged with your changes
   * ---------------------------------------------------------------- */

  let domainCache = null;
  const invalidate = () => { domainCache = null; };

  function allDomains() {
    if (domainCache) return domainCache;
    const out = LIB.map((d) => {
      const topics = [];
      let builtinTotal = 0;
      d.groups.forEach((g) => {
        g[1].forEach((row) => {
          const id = d.id + '/' + slug(row[0]);
          builtinTotal++;
          if (state.removed[id]) return;
          topics.push({ id: id, title: row[0], desc: row[1] || '', keys: row[2] ? row[2].split('|') : [], group: g[0], custom: false });
        });
      });
      const removedCount = builtinTotal - topics.length;
      (state.extra[d.id] || []).forEach((x) => {
        topics.push({ id: x.id, title: x.t, desc: '', keys: [], group: 'Added by you', custom: true });
      });
      return {
        id: d.id, name: d.name, short: d.short || d.name, hue: d.hue, hint: d.hint || d.name,
        plan: d.plan || DEFAULT_PLAN, builtin: true, removedCount: removedCount, topics: topics
      };
    });
    state.domains.forEach((c) => {
      out.push({
        id: c.id, name: c.name, short: c.name, hue: c.hue, hint: c.name,
        plan: DEFAULT_PLAN, builtin: false, removedCount: 0,
        topics: c.topics.map((x) => ({ id: x.id, title: x.t, desc: '', keys: [], group: '', custom: true }))
      });
    });
    domainCache = out;
    return out;
  }

  const domainById = (id) => allDomains().find((d) => d.id === id) || null;
  const activeDomains = () => allDomains().filter((d) => !state.off[d.id]);
  const libDomain = () => domainById(state.libDomain) || allDomains()[0] || null;

  // Topics drawn since the domain was last started over.
  function usedIds() {
    const set = {};
    state.log.forEach((e) => { if (e.drawnAt > (state.cycle[e.domainId] || 0)) set[e.topicId] = true; });
    return set;
  }

  function doneIds() {
    const set = {};
    state.log.forEach((e) => { if (e.done) set[e.topicId] = true; });
    return set;
  }

  // What the next draw pulls from, with counts.
  function source() {
    let one = state.domain === 'any' ? null : domainById(state.domain);
    if (one && state.off[one.id]) one = null;
    const list = one ? [one] : activeDomains();
    const used = usedIds();
    let total = 0;
    let left = 0;
    list.forEach((d) => d.topics.forEach((t) => { total++; if (!used[t.id]) left++; }));
    return { one: one, list: list, used: used, total: total, left: left };
  }

  /* ---------------------------------------------------------------- *
   * Drawing
   * ---------------------------------------------------------------- */

  // Picks a domain first, then a topic, so that "Any domain" does not
  // favour whichever domain happens to have the most topics.
  function pick(src, avoid) {
    let buckets = [];
    src.list.forEach((d) => {
      const open = d.topics.filter((t) => !src.used[t.id]);
      if (open.length) buckets.push({ d: d, open: open });
    });
    if (!buckets.length) return null;
    const unseen = buckets
      .map((b) => ({ d: b.d, open: b.open.filter((t) => avoid.indexOf(t.id) < 0) }))
      .filter((b) => b.open.length);
    if (unseen.length) buckets = unseen;
    const b = buckets[Math.floor(Math.random() * buckets.length)];
    return { d: b.d, t: b.open[Math.floor(Math.random() * b.open.length)] };
  }

  // The entry keeps its own copy of the topic, so history survives later edits.
  function setTopic(e, got) {
    e.topicId = got.t.id;
    e.title = got.t.title;
    e.desc = got.t.desc;
    e.keys = got.t.keys.slice();
    e.group = got.t.group;
    e.domainId = got.d.id;
    e.domainName = got.d.name;
    e.hue = got.d.hue;
    e.drawnAt = Date.now();
    e.done = false;
    e.doneAt = 0;
    e.steps = [];
    e.notes = '';
  }

  function currentEntry(mode) {
    const now = new Date();
    if (mode === 'free') {
      const e = state.log.find((x) => x.slot === 'free');
      if (!e) return null;
      if (!e.done) return e;
      return dayKey(new Date(e.doneAt)) === dayKey(now) ? e : null;
    }
    const key = mode === 'weekend' ? dayKey(weekendStart(now)) : dayKey(now);
    return state.log.find((x) => x.slot === mode && x.date === key) || null;
  }

  function showDrawn(e) {
    fresh = true;
    commit();
    fresh = false;
    announce('Drawn: ' + e.title + ', ' + e.domainName + '.');
  }

  function drawNew(mode) {
    const got = pick(source(), []);
    if (!got) { commit(); return; }   // the sheet explains why
    const now = new Date();
    const e = {
      id: uid(),
      slot: mode,
      date: mode === 'weekend' ? dayKey(weekendStart(now)) : dayKey(now),
      skipped: []
    };
    setTopic(e, got);
    tearOff();
    state.log.unshift(e);
    showDrawn(e);
  }

  function reroll(e) {
    const src = source();
    const got = pick(src, e.skipped.concat(e.topicId));
    if (!got) {
      toast(src.one ? 'That was the last topic left in ' + src.one.name + '.' : 'That was the last topic left.');
      return;
    }
    e.skipped.push(e.topicId);
    if (e.skipped.length > 40) e.skipped.shift();
    setTopic(e, got);
    tearOff();
    showDrawn(e);
  }

  // The old sheet tears away while the new one is already in place underneath.
  function tearOff() {
    const sheet = $('#sheet');
    if (!sheet || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = sheet.getBoundingClientRect();
    const ghost = sheet.cloneNode(true);
    ghost.removeAttribute('id');
    ghost.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    ghost.setAttribute('aria-hidden', 'true');
    ghost.classList.remove('fresh');
    ghost.classList.add('torn');
    ghost.style.left = r.left + 'px';
    ghost.style.top = r.top + 'px';
    ghost.style.width = r.width + 'px';
    ghost.style.height = r.height + 'px';
    document.body.appendChild(ghost);
    const kill = () => { if (ghost.parentNode) ghost.parentNode.removeChild(ghost); };
    ghost.addEventListener('animationend', kill);
    setTimeout(kill, 1500);
  }

  /* ---------------------------------------------------------------- *
   * Study plan and links for a drawn topic
   * ---------------------------------------------------------------- */

  function planFor(e) {
    const d = domainById(e.domainId);
    const p = (d && d.plan) || DEFAULT_PLAN;
    const outline = 'Skim one good overview and list the ideas that matter most.' +
      (e.keys.length ? ' Start with ' + listJoin(e.keys) + '.' : '');
    const recall = 'Close every tab and write a five-line summary from memory.';

    if (e.slot === 'weekend') {
      return {
        title: 'Plan for the weekend',
        time: 'Two sessions of about two hours',
        steps: [
          { day: 'Saturday', h: 'Get the outline', m: '30 min', t: outline },
          { day: 'Saturday', h: 'Understand the core', m: '60 min', t: p.core },
          { day: 'Saturday', h: 'Find the edges', m: '30 min', t: p.edge },
          { day: 'Sunday', h: 'Make something', m: '90 min', t: p.build },
          { day: 'Sunday', h: 'Teach it', m: '20 min', t: 'Explain it to a friend, or write the explanation you wish you had found on Saturday.' },
          { day: 'Sunday', h: 'Note what comes next', m: '10 min', t: 'Write down three related topics you ran into. Add the good ones to your topics.' }
        ]
      };
    }
    if (e.slot === 'free') {
      return {
        title: 'Plan for a short session',
        time: 'About 45 minutes',
        steps: [
          { h: 'Get the outline', m: '10 min', t: outline },
          { h: 'Understand the core', m: '25 min', t: p.core },
          { h: 'Say it back', m: '10 min', t: recall }
        ]
      };
    }
    return {
      title: 'Plan for today',
      time: 'About 90 minutes',
      steps: [
        { h: 'Get the outline', m: '15 min', t: outline },
        { h: 'Understand the core', m: '35 min', t: p.core },
        { h: 'Put it to work', m: '30 min', t: p.practice },
        { h: 'Say it back', m: '10 min', t: recall }
      ]
    };
  }

  function linksFor(e) {
    const d = domainById(e.domainId);
    const hint = d ? d.hint : e.domainName;
    const q = encodeURIComponent(e.title + ' ' + hint);
    const span = e.slot === 'weekend' ? 'this weekend' : e.slot === 'day' ? 'today' : 'the next hour';
    const prompt = 'I am spending ' + span + ' learning about "' + e.title + '" (' + e.domainName + '). ' +
      'Give me a short overview, then the key ideas in the order I should learn them, and finish with five questions to test me.';
    return [
      ['Web search', 'https://www.google.com/search?q=' + q],
      ['Videos', 'https://www.youtube.com/results?search_query=' + q + '+explained'],
      ['Wikipedia', 'https://en.wikipedia.org/w/index.php?search=' + encodeURIComponent(e.title)],
      ['Ask Claude', 'https://claude.ai/new?q=' + encodeURIComponent(prompt)]
    ];
  }

  /* ---------------------------------------------------------------- *
   * View: Draw
   * ---------------------------------------------------------------- */

  function chip(o) {
    return '<button type="button" class="chip' + (o.cls ? ' ' + o.cls : '') + '" id="' + o.action + '-' + esc(o.arg) + '" data-action="' + o.action + '"' +
      ' data-arg="' + esc(o.arg) + '" aria-pressed="' + (o.on ? 'true' : 'false') + '"' +
      (o.hue != null ? ' style="--hue:' + num(o.hue) + '"' : '') + '>' +
      (o.hue != null ? '<span class="dot" aria-hidden="true"></span>' : '') +
      '<span>' + esc(o.label) + '</span>' +
      (o.count != null ? '<span class="count">' + o.count + '<span class="sr-only"> ' + esc(o.unit) + '</span></span>' : '') +
      '</button>';
  }

  function segHtml(mode) {
    return '<div class="seg" role="group" aria-label="When">' + Object.keys(SLOTS).map((m) => {
      const e = currentEntry(m);
      const mark = e ? (e.done ? 'done' : 'open') : '';
      return '<button type="button" class="seg-btn" id="seg-' + m + '" data-action="mode" data-arg="' + m + '" aria-pressed="' + (m === mode) + '">' +
        SLOTS[m].tab +
        (mark ? '<span class="seg-mark" data-mark="' + mark + '" aria-hidden="true"></span>' +
          '<span class="sr-only">' + (mark === 'done' ? ', done' : ', topic drawn') + '</span>' : '') +
        '</button>';
    }).join('') + '</div>';
  }

  function drawChips(src) {
    const sel = src.one ? src.one.id : 'any';
    let h = '<div class="chips-wrap"><span class="chips-label" id="from-label">Draw from</span>' +
      '<div class="chips" id="draw-chips" role="group" aria-labelledby="from-label">';
    h += chip({ action: 'domain', arg: 'any', label: 'Any domain', on: sel === 'any' });
    activeDomains().forEach((d) => {
      const left = d.topics.filter((t) => !src.used[t.id]).length;
      h += chip({ action: 'domain', arg: d.id, label: d.short, hue: d.hue, on: sel === d.id, count: left, unit: 'left' });
    });
    return h + '</div></div>';
  }

  function topicBody(e, mode) {
    const where = esc(e.domainName) + (e.group ? ' · ' + esc(e.group) : '');
    let actions;
    if (!e.done) {
      actions = '<button type="button" class="btn primary" id="act-a" data-action="done">Mark as done</button>' +
        '<button type="button" class="btn" id="act-b" data-action="reroll">Draw another</button>';
    } else if (mode === 'free') {
      actions = '<button type="button" class="btn primary" id="act-a" data-action="draw">Draw another</button>' +
        '<button type="button" class="btn quiet" id="act-b" data-action="undone">Not done yet</button>';
    } else {
      actions = '<button type="button" class="btn" id="act-a" data-action="extra">Draw an extra topic</button>' +
        '<button type="button" class="btn quiet" id="act-b" data-action="undone">Not done yet</button>';
    }
    return '<p class="eyebrow" style="--hue:' + num(e.hue) + '"><span class="dot" aria-hidden="true"></span>' + where + '</p>' +
      '<h1 class="topic">' + esc(e.title) + '</h1>' +
      (e.desc ? '<p class="lede">' + esc(e.desc) + '.</p>' : '') +
      (e.keys.length ? '<ul class="keys" aria-label="Key ideas">' + e.keys.map((k) => '<li>' + esc(k) + '</li>').join('') + '</ul>' : '') +
      '<div class="sheet-actions">' + actions + '</div>';
  }

  function readyBody(src, mode) {
    const from = src.one ? '<b>' + esc(src.one.name) + '</b>' : 'your ' + plural(src.list.length, 'domain', 'domains');
    const count = src.left === 1 ? 'The last topic' : 'One of ' + src.left + ' topics';
    return '<p class="eyebrow"' + (src.one ? ' style="--hue:' + num(src.one.hue) + '"><span class="dot" aria-hidden="true"></span>' : '>') + 'Nothing drawn yet</p>' +
      '<h1 class="topic ghost">What will it be?</h1>' +
      '<p class="lede">' + count + ' from ' + from + '.</p>' +
      '<div class="sheet-actions"><button type="button" class="btn primary big" id="act-a" data-action="draw">' + SLOTS[mode].draw + '</button></div>';
  }

  function allDrawnBody(src) {
    const where = src.one ? esc(src.one.name) : 'your domains';
    return '<p class="eyebrow">All drawn</p>' +
      '<h1 class="topic ghost">Pad finished</h1>' +
      '<p class="lede">You have been through all ' + src.total + ' topics in ' + where + '. Start over to let them come up again, or draw from somewhere else.</p>' +
      '<div class="sheet-actions"><button type="button" class="btn primary" id="act-a" data-action="restart">Start over</button></div>';
  }

  function noTopicsBody(src) {
    const why = src.one
      ? esc(src.one.name) + ' has no topics yet. Add a few on the Topics page.'
      : 'Every domain is switched off. Switch one on from the Topics page.';
    return '<p class="eyebrow">No topics</p>' +
      '<h1 class="topic ghost">Nothing to draw</h1>' +
      '<p class="lede">' + why + '</p>' +
      '<div class="sheet-actions"><button type="button" class="btn primary" data-action="open-topics" data-arg="' + esc(src.one ? src.one.id : '') + '">Go to Topics</button></div>';
  }

  function padHtml(mode, now, e, src) {
    const dt = sheetDate(mode, now);
    const st = e ? (e.done ? 'done' : 'open') : 'empty';
    let body;
    if (e) body = topicBody(e, mode);
    else if (!src.total) body = noTopicsBody(src);
    else if (!src.left) body = allDrawnBody(src);
    else body = readyBody(src, mode);

    let note = '';
    if (src.total) {
      note = '<p class="pad-note">' + src.left + ' of ' + src.total + ' topics left ' +
        (src.one ? 'in ' + esc(src.one.name) : 'across ' + plural(src.list.length, 'domain', 'domains')) + '</p>';
    }

    return '<div class="pad" data-stack="' + Math.min(2, src.left) + '">' +
      '<div class="board"><i class="hole"></i><span>' + APP_NAME + '</span><i class="hole"></i></div>' +
      '<article class="sheet' + (fresh ? ' fresh' : '') + '" id="sheet" data-slot="' + mode + '" data-state="' + st + '" data-red="' + dt.red + '">' +
        '<div class="sheet-date">' +
          '<p class="weekday">' + dt.weekday + '</p>' +
          '<p class="numeral">' + dt.numeral + '</p>' +
          '<p class="date-meta">' + (dt.month ? '<span class="month">' + dt.month + '</span>' : '') + '<span class="yearline">' + dt.meta + '</span></p>' +
          (st === 'done' ? '<span class="stamp">Done</span>' : '') +
        '</div>' +
        '<div class="sheet-body">' + body + '</div>' +
      '</article>' +
      '</div>' + note;
  }

  function deskHtml(e) {
    const plan = planFor(e);
    let lastDay = '';
    let steps = '';
    plan.steps.forEach((s, i) => {
      if (s.day && s.day !== lastDay) {
        steps += '<h3 class="step-day">' + s.day + '</h3>';
        lastDay = s.day;
      }
      const on = !!e.steps[i];
      steps += '<label class="step' + (on ? ' is-done' : '') + '" for="step-' + i + '">' +
        '<input type="checkbox" id="step-' + i + '" data-step="' + i + '"' + (on ? ' checked' : '') + '>' +
        '<span class="step-text"><span class="step-h"><span class="step-name">' + esc(s.h) + '</span><span class="step-m">' + s.m + '</span></span>' +
        '<span class="step-t">' + esc(s.t) + '</span></span></label>';
    });

    const links = linksFor(e).map((l) =>
      '<a class="btn quiet small" href="' + esc(l[1]) + '" target="_blank" rel="noopener noreferrer">' + l[0] + '<span aria-hidden="true">↗</span></a>'
    ).join('');

    const hint = storageOk
      ? 'Saved in this browser as you type.'
      : 'This browser is blocking storage, so notes last only until you close the page.';

    return '<div class="desk-inner" data-entry="' + esc(e.id) + '">' +
      '<section class="block">' +
        '<div class="block-head"><h2>' + plan.title + '</h2><span class="soft">' + plan.time + '</span></div>' +
        '<div class="steps">' + steps + '</div>' +
      '</section>' +
      '<section class="block">' +
        '<div class="block-head"><h2>Start here</h2><span class="soft">Opens in a new tab</span></div>' +
        '<div class="link-row">' + links + '</div>' +
      '</section>' +
      '<section class="block">' +
        '<div class="block-head"><h2><label for="notes">Notes</label></h2><span class="soft">' + hint + '</span></div>' +
        '<textarea id="notes" data-notes rows="6" placeholder="What did you learn? Write it down while it is fresh.">' + esc(e.notes) + '</textarea>' +
      '</section>' +
      '</div>';
  }

  function whenShort(e) {
    const d = fromKey(e.date);
    return WD[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + MON[d.getMonth()].slice(0, 3);
  }

  function idleHtml() {
    if (!state.log.length) {
      return '<section class="block">' +
        '<div class="block-head"><h2>How it works</h2></div>' +
        '<ol class="how">' +
          '<li><span><b>Pick where to draw from.</b> One domain, or any of them.</span></li>' +
          '<li><span><b>Draw.</b> One topic comes off the pad. It will not come up again until you have been through the rest.</span></li>' +
          '<li><span><b>Study it.</b> Follow the short plan, keep notes, and mark it done.</span></li>' +
        '</ol>' +
        '</section>';
    }
    const rows = state.log.slice(0, 4).map((e) =>
      '<li style="--hue:' + num(e.hue) + '"><span class="dot" aria-hidden="true"></span>' +
      '<span class="recent-title">' + esc(e.title) + '</span>' +
      '<span class="soft">' + whenShort(e) + ' · ' + (e.done ? 'done' : 'open') + '</span></li>'
    ).join('');
    return '<section class="block">' +
      '<div class="block-head"><h2>Recently drawn</h2><a class="soft" href="#history" data-nav="history">All history</a></div>' +
      '<ul class="recent">' + rows + '</ul>' +
      '</section>';
  }

  function viewDraw() {
    const mode = state.mode;
    const e = currentEntry(mode);
    const src = source();
    setTint(e ? e.hue : src.one ? src.one.hue : null);
    return '<div class="draw">' +
      segHtml(mode) + drawChips(src) +
      '<div class="pad-col">' + padHtml(mode, new Date(), e, src) + '</div>' +
      '<div class="desk">' + (e ? deskHtml(e) : idleHtml()) + '</div>' +
      '</div>';
  }

  /* ---------------------------------------------------------------- *
   * View: Topics
   * ---------------------------------------------------------------- */

  function viewTopics() {
    const doms = allDomains();
    const cur = libDomain();
    const used = usedIds();
    const done = doneIds();
    const total = doms.reduce((n, d) => n + d.topics.length, 0);
    setTint(cur ? cur.hue : null);

    let chips = '<div class="chips" id="lib-chips" role="group" aria-label="Domains">';
    doms.forEach((d) => {
      chips += chip({
        action: 'lib', arg: d.id, label: d.short, hue: d.hue, on: cur && d.id === cur.id,
        count: d.topics.length, unit: 'topics', cls: state.off[d.id] ? 'is-off' : ''
      });
    });
    chips += '</div>';

    let panel = '';
    if (cur) {
      const doneCount = cur.topics.filter((t) => done[t.id]).length;
      const usedCount = cur.topics.filter((t) => used[t.id]).length;
      const pct = cur.topics.length ? Math.round((doneCount / cur.topics.length) * 100) : 0;

      let tools = '<label class="check"><input type="checkbox" id="use-domain"' + (state.off[cur.id] ? '' : ' checked') + '>Use when drawing</label>';
      if (usedCount) tools += '<button type="button" class="btn quiet small" data-action="restart-domain">Start over</button>';
      if (!cur.builtin) {
        tools += '<button type="button" class="btn quiet small" data-action="rename-domain">Rename</button>' +
          '<button type="button" class="btn quiet small danger" data-action="delete-domain">Delete</button>';
      }

      let lists = '';
      let lastGroup = null;
      cur.topics.forEach((t) => {
        if (t.group !== lastGroup) {
          if (lastGroup !== null) lists += '</ul>';
          if (t.group) lists += '<h3 class="group">' + esc(t.group) + '</h3>';
          lists += '<ul class="tlist">';
          lastGroup = t.group;
        }
        const tag = done[t.id] ? '<span class="tag good">Done</span>' : used[t.id] ? '<span class="tag">Drawn</span>' : '';
        lists += '<li class="trow">' +
          '<span class="trow-main"><span class="trow-title">' + esc(t.title) + '</span>' +
          (t.desc ? '<span class="trow-desc">' + esc(t.desc) + '</span>' : '') + '</span>' +
          tag +
          '<button type="button" class="icon-btn" data-action="remove-topic" data-arg="' + esc(t.id) + '" aria-label="Remove ' + esc(t.title) + '">×</button>' +
          '</li>';
      });
      if (lastGroup !== null) lists += '</ul>';
      if (!cur.topics.length) lists = '<p class="empty">No topics here yet. Add the first one above.</p>';

      const restore = cur.removedCount
        ? '<p class="soft foot">' + plural(cur.removedCount, 'built-in topic', 'built-in topics') + ' removed. ' +
          '<button type="button" class="link" data-action="restore-removed">Bring ' + (cur.removedCount === 1 ? 'it' : 'them') + ' back</button></p>'
        : '';

      panel = '<section class="panel" style="--hue:' + num(cur.hue) + '">' +
        '<div class="panel-head">' +
          '<div class="panel-title"><h2><span class="dot" aria-hidden="true"></span>' + esc(cur.name) + '</h2>' +
          '<p class="soft">' + doneCount + ' of ' + plural(cur.topics.length, 'topic', 'topics') + ' done' +
            (usedCount > doneCount ? ' · ' + (usedCount - doneCount) + ' drawn and open' : '') +
            (state.off[cur.id] ? ' · left out of draws' : '') + '</p></div>' +
          '<div class="panel-tools">' + tools + '</div>' +
        '</div>' +
        '<div class="meter" role="img" aria-label="' + pct + ' percent done"><span style="width:' + pct + '%"></span></div>' +
        '<form class="add" data-form="add-topic" autocomplete="off">' +
          '<label class="sr-only" for="new-topic">New topic for ' + esc(cur.name) + '</label>' +
          '<input type="text" id="new-topic" name="title" maxlength="80" placeholder="Add a topic to ' + esc(cur.name) + '">' +
          '<button type="submit" class="btn primary">Add</button>' +
        '</form>' +
        '<details class="bulk"><summary>Add several at once</summary>' +
          '<form data-form="add-many">' +
            '<label class="sr-only" for="new-topics">Topics, one per line</label>' +
            '<textarea id="new-topics" name="titles" rows="5" placeholder="One topic per line"></textarea>' +
            '<button type="submit" class="btn">Add all</button>' +
          '</form></details>' +
        lists + restore +
        '</section>';
    }

    return '<div class="page">' +
      '<div class="page-head"><div class="head-row"><h1>Topics</h1>' +
      '<button type="button" class="btn small" id="new-domain" data-action="new-domain">New domain</button></div>' +
      '<p class="soft">' + total + ' topics in ' + plural(doms.length, 'domain', 'domains') + '. Add your own, and remove the ones you will never study.</p></div>' +
      chips + panel +
      '</div>';
  }

  /* ---------------------------------------------------------------- *
   * View: History
   * ---------------------------------------------------------------- */

  function viewHistory() {
    setTint(null);
    const log = state.log.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.drawnAt - a.drawnAt));
    const doneCount = log.filter((e) => e.done).length;

    let body = '';
    if (!log.length) {
      body = '<section class="panel"><p class="empty">Nothing here yet. Topics you draw show up here with your notes.</p>' +
        '<a class="btn primary" href="#draw" data-nav="draw">Draw a topic</a></section>';
    } else {
      let lastMonth = '';
      log.forEach((e) => {
        const d = fromKey(e.date);
        const month = MON[d.getMonth()] + ' ' + d.getFullYear();
        if (month !== lastMonth) {
          if (lastMonth) body += '</ul>';
          body += '<h2 class="month-head">' + month + '</h2><ul class="hlist">';
          lastMonth = month;
        }
        const weekend = e.slot === 'weekend';
        const dayText = weekend ? d.getDate() + '–' + addDays(d, 1).getDate() : String(d.getDate());
        const wdText = weekend ? 'Sat–Sun' : WD[d.getDay()].slice(0, 3);
        body += '<li class="hrow" data-slot="' + e.slot + '" style="--hue:' + num(e.hue) + '">' +
          '<div class="hdate"><span class="hday">' + dayText + '</span><span class="hwd">' + wdText + '</span></div>' +
          '<div class="hmain">' +
            '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>' + esc(e.domainName) + ' · ' + SLOTS[e.slot].label + '</p>' +
            '<h3>' + esc(e.title) + '</h3>' +
            (e.notes.trim() ? '<p class="hnotes">' + esc(e.notes.trim()) + '</p>' : '') +
          '</div>' +
          '<div class="hact">' +
            (e.done ? '<span class="tag good">Done</span>' : '<span class="tag">Open</span>') +
            '<button type="button" class="btn quiet small" id="hd-' + esc(e.id) + '" data-action="toggle-done" data-arg="' + esc(e.id) + '">' + (e.done ? 'Not done' : 'Mark done') + '</button>' +
            '<button type="button" class="btn quiet small" data-action="put-back" data-arg="' + esc(e.id) + '" aria-label="Remove ' + esc(e.title) + ' from history">Remove</button>' +
          '</div>' +
          '</li>';
      });
      body += '</ul>';
    }

    const dataNote = storageOk
      ? 'Everything is saved in this browser, on this device only. Copy a backup to keep it safe or to move it to another device.'
      : 'This browser is blocking storage, so nothing is kept after you close the page. Copy a backup before you leave.';

    return '<div class="page">' +
      '<div class="page-head"><h1>History</h1>' +
      '<p class="soft">' + (log.length
        ? doneCount + ' done · ' + (log.length - doneCount) + ' open · ' + plural(log.length, 'topic', 'topics') + ' drawn'
        : 'What you have drawn and studied.') + '</p></div>' +
      body +
      '<section class="block data">' +
        '<div class="block-head"><h2>Your data</h2></div>' +
        '<p class="soft">' + dataNote + '</p>' +
        '<div class="link-row">' +
          '<button type="button" class="btn quiet small" data-action="backup">Copy backup</button>' +
          '<button type="button" class="btn quiet small" data-action="restore">Restore from backup</button>' +
          '<button type="button" class="btn quiet small danger" data-action="erase">Erase everything</button>' +
        '</div>' +
      '</section>' +
      '</div>';
  }

  /* ---------------------------------------------------------------- *
   * Rendering
   * ---------------------------------------------------------------- */

  // The wall behind the sheet takes a faint tint from the domain in play.
  function setTint(hue) {
    const root = document.documentElement;
    root.style.setProperty('--hue', hue == null ? 255 : num(hue));
    root.style.setProperty('--tint', hue == null ? 0 : 1);
  }

  function render() {
    // Keep focus, caret and sideways scroll across the re-render.
    const active = document.activeElement;
    const focusId = active && active.id && app.contains(active) ? active.id : '';
    const caret = focusId && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
    const scrolls = {};
    app.querySelectorAll('.chips[id]').forEach((el) => { scrolls[el.id] = el.scrollLeft; });

    shownDay = dayKey(new Date());
    app.innerHTML = view === 'topics' ? viewTopics() : view === 'history' ? viewHistory() : viewDraw();
    document.body.setAttribute('data-view', view);
    document.querySelectorAll('.nav a').forEach((a) => {
      if (a.dataset.nav === view) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });

    Object.keys(scrolls).forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.scrollLeft = scrolls[id];
    });
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el) {
        el.focus({ preventScroll: true });
        if (caret && el.setSelectionRange) { try { el.setSelectionRange(caret[0], caret[1]); } catch (err) { /* not a text field */ } }
      }
    }
  }

  function commit() {
    save();
    render();
  }

  function viewFromHash() {
    const h = (location.hash || '').replace('#', '');
    return VIEWS.indexOf(h) >= 0 ? h : 'draw';
  }

  function go(v) {
    view = VIEWS.indexOf(v) >= 0 ? v : 'draw';
    render();
    window.scrollTo(0, 0);
    try { if (location.hash !== '#' + view) location.hash = view; } catch (err) { /* hash not available */ }
  }

  /* ---------------------------------------------------------------- *
   * Toasts, announcements and dialogs
   * ---------------------------------------------------------------- */

  let toastTimer = 0;

  function toast(msg, undo) {
    const el = $('#toast');
    el.innerHTML = '<span>' + esc(msg) + '</span>' + (undo ? '<button type="button">Undo</button>' : '');
    el.hidden = false;
    if (undo) {
      el.querySelector('button').onclick = function () {
        el.hidden = true;
        undo();
      };
    }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, undo ? 7000 : 3500);
  }

  function announce(msg) {
    const el = $('#live');
    el.textContent = '';
    setTimeout(() => { el.textContent = msg; }, 50);
  }

  // In-page dialog. Resolves with the form's values, or null when cancelled.
  function ask(o) {
    return new Promise((resolve) => {
      dlg.innerHTML = '<form method="dialog" novalidate>' +
        '<h2>' + esc(o.title) + '</h2>' +
        (o.body ? '<p>' + o.body + '</p>' : '') +
        (o.fields || '') +
        '<p class="dlg-error" role="alert" hidden></p>' +
        '<div class="dlg-actions">' +
          (o.cancel === false ? '' : '<button type="button" class="btn quiet" data-dlg-cancel>' + esc(o.cancel || 'Cancel') + '</button>') +
          '<button type="submit" class="btn primary' + (o.danger ? ' danger' : '') + '">' + esc(o.ok || 'OK') + '</button>' +
        '</div></form>';
      const form = $('form', dlg);
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        if (dlg.open) dlg.close();
        resolve(value);
      };
      form.onsubmit = function (ev) {
        ev.preventDefault();
        const data = {};
        new FormData(form).forEach((v, k) => { data[k] = String(v); });
        const problem = o.validate ? o.validate(data) : '';
        if (problem) {
          const err = $('.dlg-error', dlg);
          err.textContent = problem;
          err.hidden = false;
          return;
        }
        finish(data);
      };
      const cancel = $('[data-dlg-cancel]', dlg);
      if (cancel) cancel.onclick = () => finish(null);
      dlg.onclose = () => { if (!dlg.open) finish(null); };
      dlg.onclick = (ev) => { if (ev.target === dlg) finish(null); };
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
      const first = $('input, textarea', dlg);
      if (first) {
        first.focus();
        if (first.select) first.select();
      }
    });
  }

  /* ---------------------------------------------------------------- *
   * Library edits
   * ---------------------------------------------------------------- */

  const customRecord = (id) => state.domains.find((c) => c.id === id) || null;

  function addTopics(domainId, titles) {
    const d = domainById(domainId);
    if (!d) return 0;
    const have = {};
    d.topics.forEach((t) => { have[t.title.toLowerCase()] = true; });
    let list;
    if (d.builtin) list = state.extra[d.id] || (state.extra[d.id] = []);
    else list = customRecord(d.id).topics;
    let added = 0;
    titles.forEach((raw) => {
      const t = String(raw).replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!t || have[t.toLowerCase()]) return;
      have[t.toLowerCase()] = true;
      list.push({ id: 'c/' + uid(), t: t });
      added++;
    });
    if (added) invalidate();
    return added;
  }

  function nameProblem(name, exceptId) {
    const n = name.trim().toLowerCase();
    if (!n) return 'Give the domain a name.';
    if (allDomains().some((d) => d.id !== exceptId && d.name.toLowerCase() === n)) return 'You already have a domain with that name.';
    return '';
  }

  /* ---------------------------------------------------------------- *
   * Actions (buttons carry data-action, and sometimes data-arg)
   * ---------------------------------------------------------------- */

  const actions = {
    mode(arg) {
      if (!SLOTS[arg] || state.mode === arg) return;
      state.mode = arg;
      commit();
    },

    domain(arg) {
      state.domain = arg;
      commit();
    },

    draw() {
      const e = currentEntry(state.mode);
      if (e && !e.done) { actions.reroll(); return; }
      if (e && state.mode !== 'free') return;
      drawNew(state.mode);
    },

    async reroll() {
      const e = currentEntry(state.mode);
      if (!e || e.done) return;
      if (e.notes.trim() || e.steps.some(Boolean)) {
        const ok = await ask({
          title: 'Swap this topic?',
          body: 'Your ticks and notes for “' + esc(e.title) + '” will be cleared.',
          ok: 'Swap topic',
          cancel: 'Keep it'
        });
        if (!ok) return;
      }
      reroll(e);
    },

    done() {
      const e = currentEntry(state.mode);
      if (!e) return;
      e.done = true;
      e.doneAt = Date.now();
      commit();
      announce(e.title + ' marked as done.');
    },

    undone() {
      const e = currentEntry(state.mode);
      if (!e) return;
      e.done = false;
      e.doneAt = 0;
      commit();
    },

    // From a finished day or weekend sheet: carry on with an undated one.
    extra() {
      state.mode = 'free';
      const e = currentEntry('free');
      if (e && !e.done) { commit(); return; }
      drawNew('free');
    },

    restart() {
      const now = Date.now();
      source().list.forEach((d) => { state.cycle[d.id] = now; });
      commit();
    },

    'open-topics'(arg) {
      if (arg) state.libDomain = arg;
      save();
      go('topics');
    },

    /* Topics page */

    lib(arg) {
      state.libDomain = arg;
      commit();
    },

    async 'new-domain'() {
      const data = await ask({
        title: 'New domain',
        fields: '<label for="dlg-name">Name</label>' +
          '<input type="text" id="dlg-name" name="name" maxlength="40" placeholder="For example, Photography" autocomplete="off">' +
          '<label for="dlg-topics">Topics, one per line</label>' +
          '<textarea id="dlg-topics" name="topics" rows="6" placeholder="Exposure triangle&#10;Composition&#10;Lighting"></textarea>',
        ok: 'Create domain',
        validate: (d) => nameProblem(d.name)
      });
      if (!data) return;
      const id = 'd/' + uid();
      state.domains.push({ id: id, name: data.name.trim().slice(0, 40), hue: CUSTOM_HUES[state.domains.length % CUSTOM_HUES.length], topics: [] });
      invalidate();
      const added = addTopics(id, data.topics.split(/\r?\n/));
      state.libDomain = id;
      commit();
      toast('Created ' + data.name.trim() + (added ? ' with ' + plural(added, 'topic', 'topics') + '.' : '. Add its first topics below.'));
    },

    async 'rename-domain'() {
      const d = libDomain();
      const rec = d && customRecord(d.id);
      if (!rec) return;
      const data = await ask({
        title: 'Rename domain',
        fields: '<label for="dlg-name">Name</label>' +
          '<input type="text" id="dlg-name" name="name" maxlength="40" value="' + esc(rec.name) + '" autocomplete="off">',
        ok: 'Rename',
        validate: (x) => nameProblem(x.name, rec.id)
      });
      if (!data) return;
      rec.name = data.name.trim().slice(0, 40);
      invalidate();
      commit();
    },

    async 'delete-domain'() {
      const d = libDomain();
      const rec = d && customRecord(d.id);
      if (!rec) return;
      const ok = await ask({
        title: 'Delete ' + rec.name + '?',
        body: 'This removes the domain and its ' + plural(rec.topics.length, 'topic', 'topics') + '. Your history keeps what you already drew.',
        ok: 'Delete domain',
        danger: true
      });
      if (!ok) return;
      state.domains = state.domains.filter((c) => c.id !== rec.id);
      delete state.off[rec.id];
      if (state.domain === rec.id) state.domain = 'any';
      state.libDomain = '';
      invalidate();
      commit();
      toast('Deleted ' + rec.name + '.');
    },

    'restart-domain'() {
      const d = libDomain();
      if (!d) return;
      const before = state.cycle[d.id];
      state.cycle[d.id] = Date.now();
      commit();
      toast('Every topic in ' + d.name + ' can come up again.', () => {
        if (before) state.cycle[d.id] = before; else delete state.cycle[d.id];
        commit();
      });
    },

    'remove-topic'(arg) {
      const d = libDomain();
      const t = d && d.topics.find((x) => x.id === arg);
      if (!t) return;
      let undo;
      if (!t.custom) {
        state.removed[t.id] = 1;
        undo = () => { delete state.removed[t.id]; };
      } else {
        const list = d.builtin ? state.extra[d.id] : customRecord(d.id).topics;
        const i = list.findIndex((x) => x.id === t.id);
        if (i < 0) return;
        const gone = list.splice(i, 1)[0];
        undo = () => { list.splice(Math.min(i, list.length), 0, gone); };
      }
      invalidate();
      commit();
      toast('Removed ' + t.title + '.', () => { undo(); invalidate(); commit(); });
    },

    'restore-removed'() {
      const d = libDomain();
      if (!d) return;
      Object.keys(state.removed).forEach((id) => { if (id.indexOf(d.id + '/') === 0) delete state.removed[id]; });
      invalidate();
      commit();
    },

    /* History page */

    'toggle-done'(arg) {
      const e = state.log.find((x) => x.id === arg);
      if (!e) return;
      e.done = !e.done;
      e.doneAt = e.done ? Date.now() : 0;
      commit();
    },

    'put-back'(arg) {
      const i = state.log.findIndex((x) => x.id === arg);
      if (i < 0) return;
      const gone = state.log.splice(i, 1)[0];
      commit();
      toast('Removed. ' + gone.title + ' can be drawn again.', () => {
        state.log.splice(Math.min(i, state.log.length), 0, gone);
        commit();
      });
    },

    async backup() {
      const text = JSON.stringify(state);
      try {
        await navigator.clipboard.writeText(text);
        toast('Backup copied. Paste it somewhere safe.');
      } catch (err) {
        await ask({
          title: 'Copy your backup',
          body: 'Select all of this text, copy it, and keep it somewhere safe.',
          fields: '<label class="sr-only" for="dlg-backup">Backup text</label><textarea id="dlg-backup" rows="8" readonly>' + esc(text) + '</textarea>',
          ok: 'Close',
          cancel: false
        });
      }
    },

    async restore() {
      let parsed = null;
      const data = await ask({
        title: 'Restore from backup',
        body: 'Paste a backup you copied earlier. It replaces everything saved in this browser.',
        fields: '<label class="sr-only" for="dlg-restore">Backup text</label><textarea id="dlg-restore" name="text" rows="8" placeholder="Paste the backup here"></textarea>',
        ok: 'Restore',
        danger: true,
        validate: (d) => {
          try { parsed = JSON.parse(d.text); } catch (err) { parsed = null; }
          return parsed && typeof parsed === 'object' && Array.isArray(parsed.log)
            ? '' : 'That does not look like a backup from this site. Paste the whole text, unchanged.';
        }
      });
      if (!data || !parsed) return;
      state = normalize(parsed);
      invalidate();
      commit();
      toast('Backup restored.');
    },

    async erase() {
      const ok = await ask({
        title: 'Erase everything?',
        body: 'This clears your history, notes and the topics and domains you added. The built-in topics come back as they were.',
        ok: 'Erase everything',
        danger: true
      });
      if (!ok) return;
      state = blankState();
      invalidate();
      commit();
      toast('Everything erased.');
    }
  };

  /* ---------------------------------------------------------------- *
   * Events
   * ---------------------------------------------------------------- */

  document.addEventListener('click', (ev) => {
    const nav = ev.target.closest('[data-nav]');
    if (nav) {
      ev.preventDefault();
      go(nav.dataset.nav);
      return;
    }
    const btn = ev.target.closest('[data-action]');
    if (btn && actions[btn.dataset.action]) actions[btn.dataset.action](btn.dataset.arg);
  });

  app.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.matches('[data-step]')) {
      const host = t.closest('[data-entry]');
      const e = host && state.log.find((x) => x.id === host.dataset.entry);
      if (!e) return;
      e.steps[Number(t.dataset.step)] = t.checked;
      t.closest('.step').classList.toggle('is-done', t.checked);
      save();
    } else if (t.id === 'use-domain') {
      const d = libDomain();
      if (!d) return;
      if (t.checked) delete state.off[d.id]; else state.off[d.id] = 1;
      if (state.off[state.domain]) state.domain = 'any';
      commit();
    }
  });

  let notesTimer = 0;
  app.addEventListener('input', (ev) => {
    const t = ev.target;
    if (!t.matches('[data-notes]')) return;
    const host = t.closest('[data-entry]');
    const e = host && state.log.find((x) => x.id === host.dataset.entry);
    if (!e) return;
    e.notes = t.value;
    dirty = true;
    clearTimeout(notesTimer);
    notesTimer = setTimeout(save, 400);
  });

  app.addEventListener('submit', (ev) => {
    const form = ev.target.closest('[data-form]');
    if (!form) return;
    ev.preventDefault();
    const d = libDomain();
    if (!d) return;
    if (form.dataset.form === 'add-topic') {
      const value = form.elements.title.value;
      if (!addTopics(d.id, [value])) {
        toast(value.trim() ? 'That topic is already in ' + d.name + '.' : 'Type a topic name first.');
        return;
      }
      commit();
      toast('Added to ' + d.name + '.');
    } else if (form.dataset.form === 'add-many') {
      const added = addTopics(d.id, form.elements.titles.value.split(/\r?\n/));
      if (!added) {
        toast('Nothing new to add.');
        return;
      }
      commit();
      toast('Added ' + plural(added, 'topic', 'topics') + ' to ' + d.name + '.');
    }
  });

  window.addEventListener('hashchange', () => {
    const v = viewFromHash();
    if (v === view) return;
    view = v;
    render();
    window.scrollTo(0, 0);
  });

  // Unsaved keystrokes go to storage before the page is hidden or closed.
  window.addEventListener('pagehide', () => { if (dirty) save(); });

  // A new day brings a new sheet, even if the page was left open overnight.
  function checkDay() {
    if (dayKey(new Date()) !== shownDay) render();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (dirty) save(); } else checkDay();
  });
  window.addEventListener('focus', checkDay);
  setInterval(checkDay, 60000);

  // Another tab changed the saved data: follow it.
  window.addEventListener('storage', (ev) => {
    if (ev.key !== STORE_KEY || dirty) return;
    state = loadState();
    invalidate();
    render();
  });

  render();
})();
