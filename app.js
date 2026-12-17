/*
 * Topic Draw
 *
 * Draws one random topic from a domain, then lets you give it a day or a
 * range of days to study it in. Everything is stored in this browser's
 * localStorage, so the site
 * works with no server at all. Signing in is optional (see the Sync section
 * and sync-firebase.js) and keeps a copy in the visitor's own account.
 * The ready-made library lives in topics.js, and import.js has the prompt
 * and the reader for lists made with any AI. A new visitor starts with no
 * topics and picks one or the other.
 */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- *
   * Constants
   * ---------------------------------------------------------------- */

  const LIB = window.TOPIC_LIBRARY || [];
  const IMPORT = window.TOPIC_IMPORT;
  const EXPORT = window.TOPIC_EXPORT;
  const APP_NAME = 'Topic Draw';
  // The key keeps the app's first name on purpose: renaming it would orphan
  // everything people have already saved in their browsers.
  const STORE_KEY = 'topic-of-the-day:v1';
  // "Pick from three" is a choice for this device only, so it is kept apart from the data.
  const THREE_KEY = 'topic-of-the-day:three';
  const VIEWS = ['draw', 'topics', 'calendar', 'history'];   // the tabs; 'topic' and 'add' open over them
  const CUSTOM_HUES = [30, 120, 275, 170, 320, 75, 210, 0];
  // The library syncs as one item, and the sync service refuses one of 250,000 characters or more.
  const MAX_LIBRARY = 240000;

  const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];

  // Entries used to be drawn for a sheet: a day, a weekend, or any time. New
  // ones are all 'free' and carry their own dates; the slot is kept so older
  // entries keep their ids and can work out their dates (see cleanTimeline).
  const SLOT_KEYS = ['day', 'weekend', 'free'];

  // The steps of each study plan, so that a tick can follow its step when the
  // dates change and the plan with them.
  const PLAN_STEPS = {
    short: ['outline', 'core', 'recall'],
    day: ['outline', 'core', 'practice', 'recall'],
    multi: ['outline', 'core', 'edge', 'build', 'teach', 'next']
  };
  const PLAN_KINDS = Object.keys(PLAN_STEPS);
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  // A finished topic comes back for review after 3 days, then 2 weeks, then 2
  // months. "Shaky" starts it over at 3 days; "stop" ends the reviews.
  const REVIEW_DAYS = [3, 14, 60];
  const REVIEW_RESULTS = ['ok', 'shaky', 'stop'];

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

  const todayKey = () => dayKey(new Date());
  const addDaysKey = (k, n) => dayKey(addDays(fromKey(k), n));
  const daysBetween = (a, b) => Math.round((utc(fromKey(b)) - utc(fromKey(a))) / 864e5);

  // Days from start to end, counting both.
  const daysIn = (a, b) => daysBetween(a, b) + 1;

  function dayOfYear(d) {
    return Math.round((utc(d) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5);
  }

  function isoWeek(d) {
    const t = new Date(utc(d));
    t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  }

  // What the top of the sheet prints: today while nothing has dates, then the
  // topic's day or range of days.
  function sheetDate(e, now) {
    const today = dayKey(now);
    if (!e || !assigned(e)) {
      return {
        weekday: WD[now.getDay()],
        numeral: String(now.getDate()),
        month: MON[now.getMonth()],
        meta: now.getFullYear() + ' · ' + (e ? 'no dates yet' : 'week ' + isoWeek(now) + ' · day ' + dayOfYear(now)),
        red: now.getDay() === 0,
        range: false
      };
    }
    const a = fromKey(e.start);
    const b = fromKey(e.end);
    const late = isTimesUp(e, today);
    const st = timelineStatus(e, today);
    if (e.start === e.end) {
      return {
        weekday: WD[a.getDay()],
        numeral: String(a.getDate()),
        month: MON[a.getMonth()],
        meta: a.getFullYear() + ' · ' + esc(st),
        red: late || a.getDay() === 0,
        range: false
      };
    }
    const n = daysIn(e.start, e.end);
    return {
      // Past a week the weekdays repeat, so it says how long instead.
      weekday: n > 7 ? n + ' days' : WD[a.getDay()].slice(0, 3) + ' – ' + WD[b.getDay()].slice(0, 3),
      numeral: a.getDate() + '<span class="dash">–</span>' + b.getDate(),
      month: a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()
        ? MON[a.getMonth()]
        : MON[a.getMonth()].slice(0, 3) + ' / ' + MON[b.getMonth()].slice(0, 3),
      meta: b.getFullYear() + ' · ' + n + ' days · ' + esc(st),
      red: late,
      range: true
    };
  }

  /* ---------------------------------------------------------------- *
   * State and storage
   * ---------------------------------------------------------------- */

  function blankState() {
    return {
      v: 1,
      mode: 'day',      // unused: kept so that older saves and backups still match
      domain: 'any',    // where the next draw pulls from
      libDomain: '',    // domain open on the Topics page
      // Topics you added are { id, t }, plus d and k (a description and key
      // ideas) when they were imported with them.
      domains: [],      // domains you created: { id, name, hue, topics: [...] }
      presets: {},      // ready-made domains that are loaded: { domainId: 1 }, or null for all of them
      extra: {},        // topics you added to ready-made domains: { domainId: [...] }
      removed: {},      // ready-made topics you removed: { topicId: 1 }
      off: {},          // domains left out of draws: { domainId: 1 }
      cycle: {},        // when each domain was last started over: { domainId: timestamp }
      libAt: 0,         // when any of the library fields above last changed
      log: [],          // every topic drawn, newest first
      gone: {},         // history entries removed while syncing: { entryId: when }
      sync: { uid: '', since: 0 },   // the account this device's data belongs to, and how far it has read
      dirty: {}         // what still has to be sent to that account: { entryId or 'library': 1 }
    };
  }

  const cleanKeys = (list) => (Array.isArray(list) ? list.map((k) => str(k, 80)).filter(Boolean).slice(0, 6) : []);

  // A topic you added, as it is stored.
  function topicRecord(id, title, desc, keys) {
    const t = { id: id, t: title };
    if (desc) t.d = desc;
    if (keys.length) t.k = keys;
    return t;
  }

  function cleanTopics(list) {
    return (Array.isArray(list) ? list : [])
      .filter((t) => t && typeof t.id === 'string' && typeof t.t === 'string' && t.t.trim())
      .map((t) => topicRecord(t.id, str(t.t.trim(), 80), str(t.d, 300), cleanKeys(t.k)));
  }

  // Entries from before timelines have no start: they get their dates from the
  // sheet they were drawn for. This is worked out on reading and not sent back.
  function cleanTimeline(e, slot, date, done, doneAt) {
    if (typeof e.start === 'string') {
      const day = (k) => (typeof e[k] === 'string' && DATE_RE.test(e[k]) ? dayKey(fromKey(e[k])) : '');
      let a = day('start');
      let b = day('end');
      if (!a || !b) {
        a = '';
        b = '';
      } else if (b < a) {
        const t = a;
        a = b;
        b = t;
      }
      const plan = PLAN_KINDS.indexOf(e.plan) >= 0 ? e.plan : a ? planKindFor(daysIn(a, b)) : 'day';
      return { start: a, end: b, plan: plan };
    }
    if (slot === 'day') return { start: date, end: date, plan: 'day' };
    if (slot === 'weekend') return { start: date, end: addDaysKey(date, 1), plan: 'multi' };
    if (!done) return { start: '', end: '', plan: 'short' };
    const end = doneAt > 0 ? dayKey(new Date(doneAt)) : date;
    return end < date ? { start: end, end: date, plan: 'short' } : { start: date, end: end, plan: 'short' };
  }

  function cleanEntry(e) {
    const slot = SLOT_KEYS.indexOf(e.slot) >= 0 ? e.slot : 'free';
    const date = DATE_RE.test(e.date) ? e.date : dayKey(new Date());
    const drawnAt = num(e.drawnAt);
    const done = !!e.done;
    const doneAt = num(e.doneAt);
    const tl = cleanTimeline(e, slot, date, done, doneAt);
    return {
      // Entries drawn for a day or a weekend had one entry per sheet, so their
      // id was their date. New entries are all 'free', with an id of their own.
      id: slot === 'free' ? (str(e.id).replace(/[^\w-]/g, '').replace(/^library$/, '') || uid()) : slot + '-' + date,
      slot: slot,
      date: date,
      topicId: str(e.topicId),
      title: str(e.title, 120),
      desc: str(e.desc, 300),
      keys: cleanKeys(e.keys),
      group: str(e.group, 80),
      domainId: str(e.domainId),
      domainName: str(e.domainName, 80),
      hue: num(e.hue),
      createdAt: num(e.createdAt) || drawnAt,
      updatedAt: num(e.updatedAt) || Math.max(drawnAt, num(e.doneAt), 1),
      drawnAt: drawnAt,
      done: done,
      doneAt: doneAt,
      steps: Array.isArray(e.steps) ? e.steps.map(Boolean) : [],
      notes: str(e.notes, 20000),
      skipped: Array.isArray(e.skipped) ? e.skipped.filter((x) => typeof x === 'string').slice(-40) : [],
      start: tl.start,     // yyyy-mm-dd, or '' until it is given dates
      end: tl.end,
      plan: tl.plan,       // day (4 steps), multi (6 steps over the days) or short (3 steps, older entries)
      letGoAt: num(e.letGoAt),  // when it was let go and kept as not finished, or 0
      reviews: cleanReviews(e.reviews)   // [{ at, result }], oldest first
    };
  }

  function cleanReviews(list) {
    return (Array.isArray(list) ? list : [])
      .filter((r) => r && typeof r === 'object' && REVIEW_RESULTS.indexOf(r.result) >= 0 && num(r.at) > 0)
      .map((r) => ({ at: Math.trunc(num(r.at)), result: r.result }))
      .sort((a, b) => a.at - b.at)
      .slice(-20);
  }

  // Accepts anything (old saves, pasted backups, data from the account) and
  // returns a well-formed state. `own` is true only for this device's own save,
  // whose sync bookkeeping is kept.
  function normalize(raw, own) {
    const s = blankState();
    if (!raw || typeof raw !== 'object') return s;
    if (SLOT_KEYS.indexOf(raw.mode) >= 0) s.mode = raw.mode;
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
    // Not there: saved when every ready-made domain was always in the library, so it has them all.
    if (!raw.presets || typeof raw.presets !== 'object' || Array.isArray(raw.presets)) s.presets = null;
    ['removed', 'off', 'presets'].forEach((k) => {
      if (s[k] && raw[k] && typeof raw[k] === 'object') Object.keys(raw[k]).forEach((id) => { if (raw[k][id]) s[k][id] = 1; });
    });
    if (raw.cycle && typeof raw.cycle === 'object') {
      Object.keys(raw.cycle).forEach((id) => { s.cycle[id] = num(raw.cycle[id]); });
    }
    s.libAt = num(raw.libAt);
    if (Array.isArray(raw.log)) {
      const seen = {};
      s.log = raw.log
        .filter((e) => e && typeof e === 'object' && typeof e.title === 'string')
        .map(cleanEntry)
        .filter((e) => (seen[e.id] ? false : (seen[e.id] = true)));
      sortLog(s.log);
    }
    if (own) {
      if (raw.gone && typeof raw.gone === 'object') Object.keys(raw.gone).forEach((id) => { s.gone[id] = num(raw.gone[id]); });
      if (raw.dirty && typeof raw.dirty === 'object') Object.keys(raw.dirty).forEach((id) => { s.dirty[id] = 1; });
      if (raw.sync && typeof raw.sync === 'object') s.sync = { uid: str(raw.sync.uid), since: num(raw.sync.since) };
    }
    return s;
  }

  // Newest first; entries created at the same moment keep their order.
  function sortLog(log) {
    log.sort((a, b) => b.createdAt - a.createdAt);
  }

  let storageOk = true;
  let unsaved = false;        // notes typed but not yet written to storage

  function loadState() {
    let raw = null;
    try { raw = localStorage.getItem(STORE_KEY); } catch (err) { storageOk = false; }
    if (!raw) return blankState();
    try { return normalize(JSON.parse(raw), true); } catch (err) { return blankState(); }
  }

  function save() {
    unsaved = false;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      storageOk = true;
    } catch (err) {
      storageOk = false;
    }
  }

  let state = loadState();
  let view = 'draw';
  let topicId = '';           // the entry open on the topic page
  let lastTab = 'draw';       // the tab a topic page was opened from

  // What is typed and ticked on the Add topics page. It is kept here and not
  // only in the page, because every render rebuilds the page, and one often
  // comes just as you return from the AI with its answer (see syncIfStale).
  const adder = {
    mode: 'ready',      // or 'ai'
    unpicked: {},       // ready-made domains unticked: { domainId: true }
    domains: '',
    count: IMPORT.COUNT_DEFAULT,
    level: 'beginner',
    text: '',           // the AI's answer
    found: null,        // the topics in it, once checked
    unticked: {},       // topics in it left out: { 'domain index/topic index': true }
    problem: ''
  };

  route((location.hash || '').replace('#', ''));
  let fresh = false;          // true for the one render right after a draw
  let three = null;           // the topics offered by "Pick from three", while the sheet shows them
  let drawThree = false;      // whether a draw offers three topics (this device's choice)
  try { drawThree = localStorage.getItem(THREE_KEY) === '1'; } catch (err) { /* storage blocked: off */ }
  let shownDay = dayKey(new Date());

  /* ---------------------------------------------------------------- *
   * Library: the ready-made domains you loaded, with your changes, and your own
   * ---------------------------------------------------------------- */

  let domainCache = null;
  const invalidate = () => { domainCache = null; };

  const presetLoaded = (id) => !state.presets || !!state.presets[id];
  const topicOf = (x, group) => ({ id: x.id, title: x.t, desc: x.d || '', keys: x.k || [], group: group, custom: true });

  function allDomains() {
    if (domainCache) return domainCache;
    const out = LIB.filter((d) => presetLoaded(d.id)).map((d) => {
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
      (state.extra[d.id] || []).forEach((x) => { topics.push(topicOf(x, 'Added by you')); });
      return {
        id: d.id, name: d.name, short: d.short || d.name, hue: d.hue, hint: d.hint || d.name,
        plan: d.plan || DEFAULT_PLAN, builtin: true, removedCount: removedCount, topics: topics
      };
    });
    state.domains.forEach((c) => {
      out.push({
        id: c.id, name: c.name, short: c.name, hue: c.hue, hint: c.name,
        plan: DEFAULT_PLAN, builtin: false, removedCount: 0,
        topics: c.topics.map((x) => topicOf(x, ''))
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
  // favour whichever domain happens to have the most topics. Given `now`, a
  // domain you have not drawn from in a while is more likely to come up: up
  // to three times as likely after four weeks. Domains in `skip` (the ones
  // already offered when picking from three) are passed over while another
  // domain has something to offer.
  function pick(src, avoid, now, skip) {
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
    if (skip) {
      const others = buckets.filter((b) => !skip[b.d.id]);
      if (others.length) buckets = others;
    }
    let b = buckets[buckets.length - 1];
    if (now && buckets.length > 1) {
      const last = lastDrawn();
      // Days since the last draw, 0 to 28; never drawn counts as 28.
      const weights = buckets.map((x) => 1 + Math.min(28, Math.max(0, last[x.d.id] ? (now - last[x.d.id]) / 864e5 : 28)) / 14);
      let r = Math.random() * weights.reduce((n, w) => n + w, 0);
      for (let i = 0; i < buckets.length; i++) {
        r -= weights[i];
        if (r < 0) { b = buckets[i]; break; }
      }
    } else {
      b = buckets[Math.floor(Math.random() * buckets.length)];
    }
    return { d: b.d, t: b.open[Math.floor(Math.random() * b.open.length)] };
  }

  // When each domain was last drawn from: { domainId: drawnAt }.
  function lastDrawn() {
    const out = {};
    state.log.forEach((e) => { if (e.drawnAt > (out[e.domainId] || 0)) out[e.domainId] = e.drawnAt; });
    return out;
  }

  // Up to three topics to choose from, from different domains while there
  // are enough of them. Fewer when fewer are left.
  function pickThree(avoid) {
    const src = source();
    const now = Date.now();
    const got = [];
    const doms = {};
    for (let i = 0; i < 3; i++) {
      const g = pick(src, avoid.concat(got.map((x) => x.t.id)), now, doms);
      if (!g || got.some((x) => x.t.id === g.t.id)) break;   // nothing else left
      got.push(g);
      doms[g.d.id] = true;
    }
    return got;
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
    e.reviews = [];
  }

  function showDrawn(e) {
    fresh = true;
    commit();
    fresh = false;
    announce('Drawn: ' + e.title + ', ' + e.domainName + '.');
  }

  // A new topic comes with no dates: the sheet asks for them next. `chosen`
  // is a topic picked from three, and `passed` the ones offered beside it,
  // which Swap then leaves alone for a while.
  function drawNew(chosen, passed) {
    if (openEntry()) return;
    three = null;
    const got = chosen || pick(source(), [], Date.now());
    if (!got) { commit(); return; }   // the sheet explains why
    const e = {
      id: uid(),
      slot: 'free',
      date: todayKey(),   // the day it was drawn, never changed
      createdAt: Date.now(),
      skipped: (passed || []).slice(),
      start: '',
      end: '',
      plan: 'day',
      letGoAt: 0,
      reviews: []
    };
    setTopic(e, got);
    tearOff();
    delete state.gone[e.id];
    state.log = state.log.filter((x) => x.id !== e.id);
    state.log.unshift(e);
    touch(e);
    showDrawn(e);
  }

  function reroll(e) {
    const src = source();
    const got = pick(src, e.skipped.concat(e.topicId), Date.now());
    if (!got) {
      toast(src.one ? 'That was the last topic left in ' + src.one.name + '.' : 'That was the last topic left.');
      return;
    }
    e.skipped.push(e.topicId);
    if (e.skipped.length > 40) e.skipped.shift();
    setTopic(e, got);
    touch(e);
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
   * Timelines: a topic is drawn first, then given a day or a range of
   * days. One topic is on the go at a time, the newest, until it is done
   * or let go.
   * ---------------------------------------------------------------- */

  const assigned = (e) => !!(e.start && e.end);
  const isLetGo = (e) => e.letGoAt > 0;
  const isOpen = (e) => !e.done && !isLetGo(e);   // neither done nor let go
  const entryDays = (e) => (assigned(e) ? daysIn(e.start, e.end) : 0);
  const entryById = (id) => state.log.find((x) => x.id === id) || null;

  function planKindFor(days) {
    return days <= 1 ? 'day' : 'multi';
  }

  // Moves ticks from one plan to another by step; steps the new plan lacks are dropped.
  function remapSteps(steps, from, to) {
    if (from === to) return steps;
    const ticked = {};
    PLAN_STEPS[from].forEach((id, i) => { if (steps[i]) ticked[id] = true; });
    const out = PLAN_STEPS[to].map((id) => !!ticked[id]);
    return out.some(Boolean) ? out : [];
  }

  // The topic on the go: the newest one, unless it is done or let go.
  function openEntry() {
    const e = state.log[0];
    return e && isOpen(e) ? e : null;
  }

  // What the Draw page shows: the topic on the go, or the newest one if it was finished today.
  function currentEntry() {
    const e = state.log[0];
    if (!e) return null;
    if (isOpen(e)) return e;
    return e.done && dayKey(new Date(e.doneAt)) === todayKey() ? e : null;
  }

  // The end date has passed and the topic is still open.
  function isTimesUp(e, today) {
    return isOpen(e) && assigned(e) && e.end < today;
  }

  // Gives an entry its dates, or changes them. The plan follows the number of days.
  function setTimeline(e, start, end) {
    const a = start <= end ? start : end;
    const b = start <= end ? end : start;
    const kind = planKindFor(daysIn(a, b));
    if (e.start === a && e.end === b && e.plan === kind) return;
    e.steps = remapSteps(e.steps, e.plan, kind);
    e.start = a;
    e.end = b;
    e.plan = kind;
    touch(e);
  }

  // Quick ways to give a topic more time. They count from its end date, or
  // from yesterday once that has passed, so that one more day reaches today.
  function extendOptions(e, today) {
    const yesterday = addDaysKey(today, -1);
    const base = assigned(e) && e.end > yesterday ? e.end : yesterday;
    return [['+1 day', 1], ['+3 days', 3], ['+1 week', 7]].map((o) => ({ label: o[0], end: addDaysKey(base, o[1]) }));
  }

  // Moves the end date and keeps the start, unless the new end comes before it.
  function extendTo(e, end) {
    const start = assigned(e) && e.start <= end ? e.start : end;
    setTimeline(e, start, end);
  }

  // Finishing early brings the end back to today, so the calendar shows the
  // days the topic was actually studied.
  function setDone(e, done) {
    e.done = done;
    e.doneAt = done ? Date.now() : 0;
    if (done) {
      e.letGoAt = 0;
      const today = todayKey();
      if (assigned(e) && e.end > today) {
        if (e.start > today) e.start = today;
        e.end = today;
      }
    }
    touch(e);
  }

  // "Let it go", keeping it in history as not finished.
  function setLetGo(e, letGo) {
    if (isLetGo(e) === letGo) return;
    e.letGoAt = letGo ? Date.now() : 0;
    touch(e);
  }

  /* Reviews of finished topics */

  // Where an entry's reviews stand. `next` is the day the next review is due,
  // or '' when there is none: not done, stopped, all three done, or no date
  // to count from. `count` is the reviews answered (not the stop).
  function reviewInfo(e) {
    let level = 0;
    let count = 0;
    let stopped = false;
    e.reviews.forEach((r) => {
      if (r.result === 'ok') { level++; count++; }
      else if (r.result === 'shaky') { level = 0; count++; }
      else stopped = true;
    });
    const last = e.reviews[e.reviews.length - 1] || null;
    const base = last ? last.at : e.doneAt;
    const next = !e.done || stopped || level >= REVIEW_DAYS.length || base <= 0
      ? '' : addDaysKey(dayKey(new Date(base)), REVIEW_DAYS[level]);
    return { level: level, count: count, stopped: stopped, last: last, base: base, next: next };
  }

  // Finished topics due for review, the longest waiting first.
  function dueReviews(today) {
    return state.log
      .map((e) => ({ e: e, r: reviewInfo(e) }))
      .filter((x) => x.r.next && x.r.next <= today)
      .sort((a, b) => (a.r.next < b.r.next ? -1 : a.r.next > b.r.next ? 1 : 0) ||
        a.e.doneAt - b.e.doneAt || (a.e.id < b.e.id ? -1 : a.e.id > b.e.id ? 1 : 0));
  }

  function addReview(e, result) {
    const r = { at: Date.now(), result: result };
    e.reviews = e.reviews.concat(r).slice(-20);
    touch(e);
    return r;
  }

  // The Undo of addReview.
  function dropReview(e, at) {
    if (!e.reviews.some((r) => r.at === at)) return;
    e.reviews = e.reviews.filter((r) => r.at !== at);
    touch(e);
  }

  /* Words */

  // "Mon 15 Dec".
  function shortDate(k) {
    const d = fromKey(k);
    return WD[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + MON[d.getMonth()].slice(0, 3);
  }

  // "Mon 15 Dec", "15–18 Dec", "30 Nov – 2 Dec" or "29 Dec 2026 – 2 Jan 2027".
  function rangeText(e) {
    if (!assigned(e)) return '';
    const a = fromKey(e.start);
    const b = fromKey(e.end);
    const m = (d) => MON[d.getMonth()].slice(0, 3);
    if (e.start === e.end) return shortDate(e.start);
    if (a.getFullYear() !== b.getFullYear()) return a.getDate() + ' ' + m(a) + ' ' + a.getFullYear() + ' – ' + b.getDate() + ' ' + m(b) + ' ' + b.getFullYear();
    if (a.getMonth() === b.getMonth()) return a.getDate() + '–' + b.getDate() + ' ' + m(b);
    return a.getDate() + ' ' + m(a) + ' – ' + b.getDate() + ' ' + m(b);
  }

  const inDays = (n) => (n === 1 ? 'tomorrow' : 'in ' + n + ' days');
  // "16 days ago", from the day of a timestamp to today.
  const daysAgo = (at, today) => plural(daysBetween(dayKey(new Date(at)), today), 'day', 'days') + ' ago';

  // Where a topic stands against its dates: "ends in 2 days", "starts tomorrow", "time's up"...
  function timelineStatus(e, today) {
    if (e.done) return 'done';
    if (isLetGo(e)) return 'not finished';
    if (!assigned(e)) return 'no dates yet';
    if (e.end < today) return 'time’s up';
    if (today < e.start) return 'starts ' + inDays(daysBetween(today, e.start));
    if (e.start === e.end) return 'today';
    if (e.end === today) return 'ends today';
    return 'ends ' + inDays(daysBetween(today, e.end));
  }

  // One line for lists and the topic page: "15–18 Dec · 4 days · ends in 2 days".
  // Without `status`, just the dates, for where a tag already says how it stands.
  function timelineText(e, today, status) {
    if (!assigned(e)) return 'No dates yet';
    const n = entryDays(e);
    let head;
    if (n === 1) head = e.start === today ? 'Today' : e.start === addDaysKey(today, 1) ? 'Tomorrow' : shortDate(e.start);
    else head = rangeText(e) + ' · ' + n + ' days';
    const st = timelineStatus(e, today);
    return status === false || st === 'today' || (n === 1 && st === 'starts tomorrow') ? head : head + ' · ' + st;
  }

  // How a list labels an entry: Done, Open, Time's up (only the topic on the go) or Not finished.
  function statusLabel(e, today, isCurrent) {
    if (e.done) return 'Done';
    if (isLetGo(e)) return 'Not finished';
    if (!assigned(e)) return 'No dates yet';
    if (e.end < today) return isCurrent ? 'Time’s up' : 'Not finished';
    return 'Open';
  }

  function statusTag(e, today, isCurrent) {
    return '<span class="tag' + (e.done ? ' good' : '') + '">' + statusLabel(e, today, isCurrent) + '</span>';
  }

  // "Mon 15 Dec" for one day, the range for more, or the day it was drawn while it has no dates.
  function whenShort(e) {
    return assigned(e) ? rangeText(e) : shortDate(e.date);
  }

  /* Calendar */

  // The days an entry covers: its dates, or the day it was drawn while it has none.
  function calendarSpan(e) {
    return assigned(e) ? [e.start, e.end] : [e.date, e.date];
  }

  function entriesOn(k) {
    return state.log.filter((e) => {
      const sp = calendarSpan(e);
      return sp[0] <= k && k <= sp[1];
    });
  }

  // A month laid out in weeks from Monday: '' for the blanks around it.
  function monthCells(y, m) {
    const first = new Date(y, m, 1);
    const lead = (first.getDay() + 6) % 7;
    const count = new Date(y, m + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push('');
    for (let d = 1; d <= count; d++) cells.push(dayKey(new Date(y, m, d)));
    while (cells.length % 7) cells.push('');
    return cells;
  }

  // Where the i-th of six steps falls in a plan of `days` days.
  const spreadDay = (i, days) => Math.round(i * (days - 1) / 5);

  /* ---------------------------------------------------------------- *
   * Study plan and links for a drawn topic
   * ---------------------------------------------------------------- */

  function planFor(e) {
    const d = domainById(e.domainId);
    const p = (d && d.plan) || DEFAULT_PLAN;
    const outline = 'Skim one good overview and list the ideas that matter most.' +
      (e.keys.length ? ' Start with ' + listJoin(e.keys) + '.' : '');
    const recall = 'Close every tab and write a five-line summary from memory.';

    if (e.plan === 'multi') {
      // Six steps over the days: two days split them three and three, more days spread them out.
      const days = entryDays(e) || 2;
      const first = assigned(e) ? fromKey(e.start) : null;
      const dayLabel = (i) => {
        const k = spreadDay(i, days);
        if (!first) return 'Day ' + (k + 1);
        const day = addDays(first, k);
        return days <= 2 ? WD[day.getDay()] : shortDate(dayKey(day));
      };
      const weekend = days === 2 && first && first.getDay() === 6;
      return {
        title: weekend ? 'Plan for the weekend' : days === 1 ? 'Plan for the day' : 'Plan for ' + days + ' days',
        time: days === 1 ? 'Six steps, about four hours' : days === 2 ? 'Two sessions of about two hours' : 'Six sessions over ' + days + ' days',
        steps: [
          { h: 'Get the outline', m: '30 min', t: outline },
          { h: 'Understand the core', m: '60 min', t: p.core },
          { h: 'Find the edges', m: '30 min', t: p.edge },
          { h: 'Make something', m: '90 min', t: p.build },
          { h: 'Teach it', m: '20 min', t: 'Explain it to a friend, or write the explanation you wish you had found ' + (weekend ? 'on Saturday.' : 'at the start.') },
          { h: 'Note what comes next', m: '10 min', t: 'Write down three related topics you ran into. Add the good ones to your topics.' }
        ].map((s, i) => Object.assign(s, { day: dayLabel(i) }))
      };
    }
    if (e.plan === 'short') {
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
      title: 'Plan for the day',
      time: 'About 90 minutes',
      steps: [
        { h: 'Get the outline', m: '15 min', t: outline },
        { h: 'Understand the core', m: '35 min', t: p.core },
        { h: 'Put it to work', m: '30 min', t: p.practice },
        { h: 'Say it back', m: '10 min', t: recall }
      ]
    };
  }

  // How long an entry gives you, in words.
  function spanFor(e) {
    if (e.plan === 'short') return 'the next hour';
    const n = entryDays(e);
    return n <= 1 ? 'a day' : n + ' days';
  }

  function linksFor(e) {
    const d = domainById(e.domainId);
    const hint = d ? d.hint : e.domainName;
    const q = encodeURIComponent(e.title + ' ' + hint);
    const prompt = 'I am spending ' + spanFor(e) + ' learning about "' + e.title + '" (' + e.domainName + '). ' +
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

  const btn = (label, action, cls, id, arg) =>
    '<button type="button" class="btn' + (cls ? ' ' + cls : '') + '"' + (id ? ' id="' + id + '"' : '') +
    ' data-action="' + action + '"' + (arg ? ' data-arg="' + esc(arg) + '"' : '') + '>' + label + '</button>';

  function topicHead(e) {
    const where = esc(e.domainName) + (e.group ? ' · ' + esc(e.group) : '');
    return '<div class="topic-top">' +
        '<p class="eyebrow" style="--hue:' + num(e.hue) + '"><span class="dot" aria-hidden="true"></span>' + where + '</p>' +
        '<button type="button" class="icon-btn" id="copy-topic" data-action="copy-topic" data-arg="' + esc(e.id) + '" aria-label="Copy topic" title="Copy topic">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="12" height="12" rx="2"></rect><path d="M15.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"></path></svg>' +
        '</button>' +
      '</div>' +
      '<h1 class="topic">' + esc(e.title) + '</h1>' +
      (e.desc ? '<p class="lede">' + esc(e.desc) + '.</p>' : '') +
      (e.keys.length ? '<ul class="keys" aria-label="Key ideas">' + e.keys.map((k) => '<li>' + esc(k) + '</li>').join('') + '</ul>' : '');
  }

  // The sheet's buttons follow the topic: no dates yet, on the go, time's up, or done today.
  function topicBody(e, timesUp) {
    let actions;
    if (e.done) {
      actions = btn('Draw the next topic', 'draw', 'primary', 'act-a') +
        btn('Not done yet', 'undone', 'quiet', 'act-b');
    } else if (!assigned(e)) {
      actions = '<p class="sheet-ask" id="ask-when">When will you study this?</p>' +
        '<div class="sheet-row" role="group" aria-labelledby="ask-when">' +
          btn('Today', 'study-today', 'primary', 'act-a') + btn('Pick dates', 'pick-dates', '', 'act-b') +
        '</div>' +
        '<div class="sheet-more">' + btn('Swap topic', 'reroll', 'quiet small', 'act-c') + '</div>';
    } else if (timesUp) {
      actions = '<p class="sheet-late" role="status">Time’s up. It was due by ' + shortDate(e.end) + '.</p>' +
        '<div class="sheet-row">' + btn('More time', 'extend', 'primary', 'act-a') + btn('Mark as done', 'done', '', 'act-b') + '</div>' +
        '<div class="sheet-more">' + btn('Let it go', 'let-go', 'quiet small', 'act-c') + '</div>';
    } else {
      actions = '<div class="sheet-row">' + btn('Mark as done', 'done', 'primary', 'act-a') + btn('Swap topic', 'reroll', '', 'act-b') + '</div>' +
        '<div class="sheet-more">' +
          btn('More time', 'extend', 'quiet small', 'act-c') +
          btn('Change dates', 'pick-dates', 'quiet small', 'act-d') +
          btn('Let it go', 'let-go', 'quiet small', 'act-e') +
        '</div>';
    }
    return topicHead(e) + '<div class="sheet-actions">' + actions + '</div>';
  }

  function readyBody(src) {
    const from = src.one ? '<b>' + esc(src.one.name) + '</b>' : 'your ' + plural(src.list.length, 'domain', 'domains');
    const count = src.left === 1 ? 'The last topic' : 'One of ' + src.left + ' topics';
    return '<p class="eyebrow"' + (src.one ? ' style="--hue:' + num(src.one.hue) + '"><span class="dot" aria-hidden="true"></span>' : '>') + 'Nothing drawn yet</p>' +
      '<h1 class="topic ghost">What will it be?</h1>' +
      '<p class="lede">' + count + ' from ' + from + '.</p>' +
      '<div class="sheet-actions"><button type="button" class="btn primary big" id="act-a" data-action="draw">Draw a topic</button></div>';
  }

  // "Pick from three": the topics offered, one card each. Choosing one draws it.
  function threeBody(list, src) {
    const cards = list.map((x, i) =>
      '<button type="button" class="choice-card" id="pick-' + i + '" data-action="take-three" data-arg="' + esc(x.t.id) + '" style="--hue:' + num(x.d.hue) + '">' +
        '<span class="eyebrow"><span class="dot" aria-hidden="true"></span>' + esc(x.d.name) + '</span>' +
        '<span class="choice-title">' + esc(x.t.title) + '</span>' +
        (x.t.desc ? '<span class="choice-desc">' + esc(x.t.desc) + '.</span>' : '') +
      '</button>').join('');
    return '<p class="eyebrow" id="pick-label">Pick one</p>' +
      '<div class="choices" role="group" aria-labelledby="pick-label">' + cards + '</div>' +
      '<div class="sheet-actions"><div class="sheet-more">' +
        (src.left > list.length ? btn('Three others', 'three-others', 'quiet small', 'act-b') : '') +
        btn('Cancel', 'three-cancel', 'quiet small', 'act-c') +
      '</div></div>';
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

  function padHtml(now, e, src) {
    const dt = sheetDate(e, now);
    const st = e ? (e.done ? 'done' : 'open') : 'empty';
    let body;
    if (e) body = topicBody(e, isTimesUp(e, dayKey(now)));
    else if (three) body = threeBody(three, src);
    else if (!src.total) body = noTopicsBody(src);
    else if (!src.left) body = allDrawnBody(src);
    else body = readyBody(src);

    let note = '';
    if (src.total) {
      note = '<p class="pad-note">' + src.left + ' of ' + src.total + ' topics left ' +
        (src.one ? 'in ' + esc(src.one.name) : 'across ' + plural(src.list.length, 'domain', 'domains')) + '</p>' +
        '<p class="pad-three"><label class="check"><input type="checkbox" id="draw-three"' + (drawThree ? ' checked' : '') + '>Pick from three</label></p>';
    }

    return '<div class="pad" data-stack="' + Math.min(2, src.left) + '">' +
      '<div class="board"><i class="hole"></i><span>' + APP_NAME + '</span><i class="hole"></i></div>' +
      '<article class="sheet' + (fresh ? ' fresh' : '') + '" id="sheet" data-range="' + dt.range + '" data-state="' + st + '" data-red="' + dt.red + '">' +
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

  // Finished topics that are due for review, on the Draw page.
  function reviewsDueHtml() {
    const today = todayKey();
    const due = dueReviews(today);
    if (!due.length) return '';
    const rows = due.slice(0, 3).map((x) =>
      '<li style="--hue:' + num(x.e.hue) + '"><a href="#topic/' + esc(x.e.id) + '" data-nav="topic/' + esc(x.e.id) + '">' +
      '<span class="dot" aria-hidden="true"></span>' +
      '<span class="recent-title">' + esc(x.e.title) + '</span>' +
      '<span class="soft">' + (x.r.last ? 'last reviewed ' : 'finished ') + daysAgo(x.r.base, today) + '</span></a></li>'
    ).join('');
    return '<section class="block">' +
      '<div class="block-head"><h2>Time to review</h2><span class="soft">' + due.length + ' due</span></div>' +
      '<ul class="recent">' + rows + '</ul>' +
      '</section>';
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
    const today = todayKey();
    const rows = state.log.slice(0, 4).map((e, i) =>
      '<li style="--hue:' + num(e.hue) + '"><a href="#topic/' + esc(e.id) + '" data-nav="topic/' + esc(e.id) + '">' +
      '<span class="dot" aria-hidden="true"></span>' +
      '<span class="recent-title">' + esc(e.title) + '</span>' +
      '<span class="soft">' + whenShort(e) + ' · ' + statusLabel(e, today, i === 0).toLowerCase() + '</span></a></li>'
    ).join('');
    return '<section class="block">' +
      '<div class="block-head"><h2>Recently drawn</h2><a class="soft" href="#history" data-nav="history">All history</a></div>' +
      '<ul class="recent">' + rows + '</ul>' +
      '</section>';
  }

  // Shown while the library is empty: two ways to fill it.
  function welcomeHtml(tag) {
    const topics = LIB.reduce((n, d) => n + presetSize(d), 0);
    const way = (mode, title, text) =>
      '<button type="button" class="way" data-action="add-page" data-arg="' + mode + '"><b>' + title + '</b><span>' + text + '</span></button>';
    return '<section class="panel welcome">' +
      '<' + tag + '>What do you want to study?</' + tag + '>' +
      '<p class="soft">Topic Draw picks one topic at a time from your list. Choose how to start the list. You can add to it later.</p>' +
      '<div class="ways">' +
        way('ready', 'Ready-made topics', plural(LIB.length, 'domain', 'domains') + ' with ' + topics + ' topics, from software and finance to history. Take all of them or just some.') +
        way('ai', 'Make a list with AI', 'Choose your domain, number of topics and level. Copy the prompt into any AI app, then paste its answer here.') +
      '</div>' +
      '<p class="soft">Or <button type="button" class="link" data-action="new-domain">add a domain by hand</button>.</p>' +
      '</section>';
  }

  function viewDraw() {
    if (three && (openEntry() || !drawThree)) three = null;   // drawn meanwhile, here or on another device
    // While three topics are on offer, the sheet is a fresh one for today.
    const e = three ? null : currentEntry();
    const src = source();
    const empty = !allDomains().length;
    setTint(e ? e.hue : src.one ? src.one.hue : null);
    return '<div class="draw">' +
      (empty ? '' : drawChips(src)) +
      '<div class="pad-col">' + (empty && !e ? welcomeHtml('h1') : padHtml(new Date(), e, src)) + '</div>' +
      // The plan and notes wait until the topic has its dates.
      '<div class="desk">' + reviewsDueHtml() + (e && assigned(e) ? deskHtml(e) : idleHtml()) +
        '<p class="sync-line soft" data-sync-slot="line">' + syncLineHtml() + '</p></div>' +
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

    if (!doms.length) {
      return '<div class="page"><div class="page-head"><h1>Topics</h1></div>' + welcomeHtml('h2') + '</div>';
    }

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
      if (!cur.builtin) tools += '<button type="button" class="btn quiet small" data-action="rename-domain">Rename</button>';
      tools += '<button type="button" class="btn quiet small danger" data-action="delete-domain">Delete</button>';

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
        ? '<p class="soft foot">' + plural(cur.removedCount, 'ready-made topic', 'ready-made topics') + ' removed. ' +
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
      '<div class="head-tools">' +
        '<button type="button" class="btn small primary" id="add-page" data-action="add-page">Add topics</button>' +
        '<button type="button" class="btn small" id="new-domain" data-action="new-domain">New domain</button>' +
      '</div></div>' +
      '<p class="soft">' + total + ' topics in ' + plural(doms.length, 'domain', 'domains') + '. Add your own, and remove the ones you will never study.</p></div>' +
      chips + panel +
      '</div>';
  }

  /* ---------------------------------------------------------------- *
   * View: Add topics (ready-made domains, or a list made with any AI)
   * ---------------------------------------------------------------- */

  const presetSize = (d) => d.groups.reduce((n, g) => n + g[1].length, 0);
  const domainNamed = (name) => allDomains().find((d) => d.name.toLowerCase() === name.toLowerCase()) || null;
  const adderPrompt = () => IMPORT.prompt(adder.domains, adder.count, adder.level);

  // Ready-made domains that can be loaded: not there yet, and no domain of yours has the name.
  const openPresets = () => LIB.filter((d) => !presetLoaded(d.id) && !domainNamed(d.name));
  const pickedPresets = () => openPresets().filter((d) => !adder.unpicked[d.id]);

  function readyHtml() {
    const open = openPresets();
    const picked = pickedPresets();
    const topics = picked.reduce((n, d) => n + presetSize(d), 0);
    const rows = LIB.map((d) => {
      const can = open.indexOf(d) >= 0;
      const note = can ? plural(presetSize(d), 'topic', 'topics') + ': ' + d.groups.map((g) => g[0]).join(', ')
        : presetLoaded(d.id) ? 'Already in your topics' : 'You have a domain with this name';
      return '<li><label class="trow pick" for="preset-' + esc(d.id) + '" style="--hue:' + num(d.hue) + '">' +
        '<input type="checkbox" id="preset-' + esc(d.id) + '" data-preset="' + esc(d.id) + '"' +
          (can ? (adder.unpicked[d.id] ? '' : ' checked') : ' checked disabled') + '>' +
        '<span class="trow-main"><span class="trow-title"><span class="dot" aria-hidden="true"></span>' + esc(d.name) + '</span>' +
        '<span class="trow-desc">' + esc(note) + '</span></span></label></li>';
    }).join('');
    return '<section class="panel">' +
      '<p class="soft">' + (open.length
        ? 'Tick the domains you want. Each topic has a short description and key ideas. You can remove topics later.'
        : 'You have every ready-made domain already.') + '</p>' +
      '<ul class="tlist">' + rows + '</ul>' +
      (open.length
        ? '<div class="panel-foot"><button type="button" class="btn primary" id="add-presets" data-action="add-presets"' + (picked.length ? '' : ' disabled') + '>' +
            (picked.length ? 'Add ' + plural(picked.length, 'domain', 'domains') : 'Tick a domain to add') + '</button>' +
            (picked.length ? '<span class="soft">' + topics + ' topics</span>' : '') + '</div>'
        : '') +
      '</section>';
  }

  // The topics in the checked answer, with what would happen to each.
  function foundRows() {
    return adder.found.map((d, i) => {
      const mine = domainNamed(d.name);
      const have = {};
      if (mine) mine.topics.forEach((t) => { have[t.title.toLowerCase()] = true; });
      return {
        name: d.name,
        mine: mine,
        topics: d.topics.map((t, j) => ({ key: i + '/' + j, topic: t, had: !!have[t.t.toLowerCase()] }))
      };
    });
  }

  const wanted = (row) => !row.had && !adder.unticked[row.key];

  function foundHtml() {
    if (adder.problem) return '<p class="dlg-error" role="alert">' + esc(adder.problem) + '</p>';
    if (!adder.found) return '';
    const doms = foundRows();
    const total = doms.reduce((n, d) => n + d.topics.length, 0);
    const n = doms.reduce((k, d) => k + d.topics.filter(wanted).length, 0);
    const add = (id) => '<button type="button" class="btn primary" id="' + id + '" data-action="add-found"' + (n ? '' : ' disabled') + '>' +
      (n ? 'Add ' + plural(n, 'topic', 'topics') : 'Nothing to add') + '</button>';
    return '<div class="panel-foot" role="status"><span><b>Found ' + plural(total, 'topic', 'topics') + ' in ' + plural(doms.length, 'domain', 'domains') + '.</b> ' +
        '<span class="soft">Untick any you do not want.</span></span>' + add('add-found-a') + '</div>' +
      doms.map((d) =>
        '<h3 class="group">' + esc(d.name) + '</h3>' +
        '<p class="soft found-note">' + (d.mine ? 'Adds to the domain you have' : 'New domain') + '</p>' +
        '<ul class="tlist">' + d.topics.map((r) =>
          '<li><label class="trow pick" for="found-' + r.key + '">' +
            '<input type="checkbox" id="found-' + r.key + '" data-found="' + r.key + '"' + (wanted(r) ? ' checked' : '') + (r.had ? ' disabled' : '') + '>' +
            '<span class="trow-main"><span class="trow-title">' + esc(r.topic.t) + '</span>' +
            (r.topic.d ? '<span class="trow-desc">' + esc(r.topic.d) + '</span>' : '') + '</span>' +
            (r.had ? '<span class="tag">Have it</span>' : '') + '</label></li>').join('') +
        '</ul>').join('') +
      (total > 8 ? '<div class="panel-foot">' + add('add-found-b') + '</div>' : '');
  }

  function aiHtml() {
    return '<section class="panel ai-step">' +
        '<div class="panel-title"><h2>1. Copy the prompt</h2></div>' +
        '<div class="field"><label for="ai-domains">Domains</label>' +
          '<input type="text" id="ai-domains" data-adder="domains" maxlength="300" autocomplete="off" placeholder="For example, Photography, Music theory" value="' + esc(adder.domains) + '">' +
          '<p class="soft">One or several, separated by commas.</p></div>' +
        '<div class="field"><label for="ai-count">Topics per domain</label>' +
          '<input type="number" id="ai-count" data-adder="count" inputmode="numeric" min="' + IMPORT.COUNT_MIN + '" max="' + IMPORT.COUNT_MAX + '" value="' + esc(adder.count) + '"></div>' +
        '<div class="field"><span class="label" id="ai-level-label">Level</span>' +
          '<div class="levels" role="group" aria-labelledby="ai-level-label">' +
            IMPORT.LEVELS.map((l) => chip({ action: 'ai-level', arg: l[0], label: l[1], on: adder.level === l[0] })).join('') +
          '</div></div>' +
        '<pre class="prompt" id="ai-prompt" tabindex="0" aria-label="Prompt">' + esc(adderPrompt()) + '</pre>' +
        '<div class="panel-foot"><button type="button" class="btn primary" id="copy-prompt" data-action="copy-prompt">Copy prompt</button>' +
          '<span class="soft">Paste it into ChatGPT, Claude, Gemini or any other AI.</span></div>' +
      '</section>' +
      '<section class="panel ai-step">' +
        '<div class="panel-title"><h2>2. Paste the answer</h2></div>' +
        '<div class="field"><label for="ai-text">The AI’s answer</label>' +
          '<textarea id="ai-text" data-adder="text" rows="7" placeholder="Domain: Photography&#10;Exposure triangle | How aperture, shutter speed and ISO trade off | aperture; shutter speed; ISO">' + esc(adder.text) + '</textarea></div>' +
        '<div class="panel-foot"><button type="button" class="btn" id="check-found" data-action="check-found">Check</button>' +
          '<span class="soft">You see the topics before anything is added.</span></div>' +
        '<div id="ai-found">' + foundHtml() + '</div>' +
      '</section>';
  }

  function viewAdd() {
    setTint(null);
    return '<div class="page topic-page">' +
      '<p class="back-row"><a class="back" href="#' + lastTab + '" data-nav="back"><span aria-hidden="true">‹ </span>' + TAB_NAMES[lastTab] + '</a></p>' +
      '<div class="page-head"><h1>Add topics</h1></div>' +
      '<div class="levels" role="group" aria-label="Where the topics come from">' +
        chip({ action: 'add-page', arg: 'ready', label: 'Ready-made', on: adder.mode === 'ready' }) +
        chip({ action: 'add-page', arg: 'ai', label: 'With AI', on: adder.mode === 'ai' }) +
      '</div>' +
      (adder.mode === 'ai' ? aiHtml() : readyHtml()) +
      '</div>';
  }

  /* ---------------------------------------------------------------- *
   * View: History
   * ---------------------------------------------------------------- */

  // Monday of the week a day is in.
  const mondayOf = (k) => addDaysKey(k, -((fromKey(k).getDay() + 6) % 7));

  // How you are getting on: counts, the last six months day by day, and the
  // domains you have not drawn from for a while.
  function progressHtml(today) {
    const log = state.log;
    const doneDay = (e) => dayKey(new Date(e.doneAt));
    const fin = log.filter((e) => e.done);
    const timed = fin.filter((e) => e.doneAt > 0);
    const thisMonth = timed.filter((e) => doneDay(e).slice(0, 7) === today.slice(0, 7)).length;

    // Weeks in a row with a topic finished. This week still counts while it has none yet.
    const weeks = {};
    timed.forEach((e) => { weeks[mondayOf(doneDay(e))] = true; });
    let wk = mondayOf(today);
    if (!weeks[wk]) wk = addDaysKey(wk, -7);
    let streak = 0;
    while (weeks[wk]) { streak++; wk = addDaysKey(wk, -7); }

    const letGo = log.filter((e) => !e.done && e.letGoAt > 0).length;
    const closed = fin.length + letGo;
    const dated = fin.filter(assigned);
    const avg = dated.length ? Math.round(dated.reduce((n, e) => n + entryDays(e), 0) / dated.length * 10) / 10 : 0;

    const tile = (label, value, sub) =>
      '<div class="tile"><span class="tile-label">' + label + '</span><span class="tile-value">' + value + '</span><span class="tile-sub">' + sub + '</span></div>';
    const tiles = tile('Finished', fin.length, thisMonth + ' this month') +
      tile('Week streak', streak, streak === 0 ? 'finish one this week to start' : streak === 1 ? 'week in a row' : 'weeks in a row') +
      tile('Finish rate', closed ? Math.round(100 * fin.length / closed) + '%' : '–', letGo + ' let go') +
      tile('Average', dated.length ? (avg === 1 ? '1 day' : avg + ' days') : '–', 'per finished topic');

    // 26 weeks, Monday to Sunday in each column, ending with this week.
    const first = addDaysKey(mondayOf(today), -25 * 7);
    const level = {};
    timed.forEach((e) => { level[doneDay(e)] = 2; });
    log.forEach((e) => {
      if (!assigned(e)) return;
      let end = e.end;
      if (!e.done && isLetGo(e)) {
        const gone = dayKey(new Date(e.letGoAt));   // a let-go topic stops on the day it was let go
        if (gone < end) end = gone;
      }
      if (end > today) end = today;   // open ones run to today; nothing is shown ahead of it
      for (let k = e.start < first ? first : e.start; k <= end; k = addDaysKey(k, 1)) {
        if (!level[k]) level[k] = 1;
      }
    });
    let cells = '';
    let on = 0;
    let finishedDays = 0;
    for (let i = 0; i < 26 * 7; i++) {
      const k = addDaysKey(first, i);
      const l = k > today ? '' : String(level[k] || 0);
      if (l === '1') on++;
      if (l === '2') finishedDays++;
      cells += '<span data-l="' + l + '"></span>';
    }
    const heat = '<div class="heat" role="img" aria-label="The last six months: ' +
      plural(on + finishedDays, 'day', 'days') + ' with a topic on, and ' + plural(finishedDays, 'day', 'days') + ' you finished one.">' + cells + '</div>';

    // Domains with topics still to draw that you have left alone for two weeks or more.
    const last = lastDrawn();
    const used = usedIds();
    const stale = activeDomains()
      .filter((d) => d.topics.some((t) => !used[t.id]))
      .map((d) => ({ d: d, at: last[d.id] || 0 }))
      .filter((x) => !x.at || daysBetween(dayKey(new Date(x.at)), today) >= 14)
      .sort((a, b) => a.at - b.at)
      .slice(0, 3);
    const staleHtml = stale.length
      ? '<h3 class="group">Not drawn lately</h3><ul class="stale">' + stale.map((x) =>
          '<li style="--hue:' + num(x.d.hue) + '"><span class="dot" aria-hidden="true"></span>' +
          '<span class="stale-name">' + esc(x.d.name) + '</span>' +
          '<span class="soft">' + (x.at ? 'last drawn ' + daysAgo(x.at, today) : 'never drawn') + '</span>' +
          btn('Draw from it', 'draw-from', 'quiet small', '', x.d.id) + '</li>').join('') + '</ul>'
      : '';

    return '<section class="block progress">' +
      '<div class="block-head"><h2>Progress</h2></div>' +
      '<div class="tiles">' + tiles + '</div>' +
      heat +
      '<p class="soft heat-note">The last six months, a square a day. Faint: a topic was on. Solid: you finished one.</p>' +
      staleHtml +
      '</section>';
  }

  function viewHistory() {
    setTint(null);
    const today = todayKey();
    const cur = currentEntry();
    // Newest first by the day each topic starts (or was drawn, while it has no dates).
    const log = state.log.slice().sort((a, b) => {
      const x = calendarSpan(a)[0];
      const y = calendarSpan(b)[0];
      return x < y ? 1 : x > y ? -1 : b.drawnAt - a.drawnAt;
    });
    const doneCount = log.filter((e) => e.done).length;

    let body = '';
    if (!log.length) {
      body = '<section class="panel"><p class="empty">Nothing here yet. Topics you draw show up here with your notes.</p>' +
        '<a class="btn primary" href="#draw" data-nav="draw">Draw a topic</a></section>';
    } else {
      let lastMonth = '';
      log.forEach((e) => {
        const sp = calendarSpan(e);
        const d = fromKey(sp[0]);
        const b = fromKey(sp[1]);
        const month = MON[d.getMonth()] + ' ' + d.getFullYear();
        if (month !== lastMonth) {
          if (lastMonth) body += '</ul>';
          body += '<h2 class="month-head">' + month + '</h2><ul class="hlist">';
          lastMonth = month;
        }
        const range = sp[0] !== sp[1];
        const n = daysIn(sp[0], sp[1]);
        const dayText = range ? d.getDate() + '–' + b.getDate() : String(d.getDate());
        // Past a week the weekdays repeat, so it says how long instead.
        const wdText = n > 7 ? n + ' days' : range ? WD[d.getDay()].slice(0, 3) + '–' + WD[b.getDay()].slice(0, 3) : WD[d.getDay()].slice(0, 3);
        const when = assigned(e) ? whenShort(e) + (n > 1 ? ' · ' + n + ' days' : '') : 'no dates yet';
        body += '<li class="hrow" data-range="' + range + '" style="--hue:' + num(e.hue) + '">' +
          '<div class="hdate"><span class="hday">' + dayText + '</span><span class="hwd">' + wdText + '</span></div>' +
          '<div class="hmain">' +
            '<p class="eyebrow"><span class="dot" aria-hidden="true"></span>' + esc(e.domainName) + ' · ' + when + '</p>' +
            '<h3><a href="#topic/' + esc(e.id) + '" data-nav="topic/' + esc(e.id) + '">' + esc(e.title) + '</a></h3>' +
            (e.notes.trim() ? '<p class="hnotes">' + esc(e.notes.trim()) + '</p>' : '') +
          '</div>' +
          '<div class="hact">' +
            statusTag(e, today, !!cur && cur.id === e.id) +
            '<button type="button" class="btn quiet small" id="hd-' + esc(e.id) + '" data-action="toggle-done" data-arg="' + esc(e.id) + '">' + (e.done ? 'Not done' : 'Mark done') + '</button>' +
            '<button type="button" class="btn quiet small" data-action="put-back" data-arg="' + esc(e.id) + '" aria-label="Remove ' + esc(e.title) + ' from history">Remove</button>' +
          '</div>' +
          '</li>';
      });
      body += '</ul>';
    }

    let dataNote;
    if (!storageOk) dataNote = 'This browser is blocking storage, so nothing is kept after you close the page. Copy a backup before you leave.';
    else if (sync.user) dataNote = 'A backup is a copy of everything as text. It is worth taking one before you erase or restore.';
    else dataNote = 'Everything is saved in this browser, on this device only. Copy a backup to keep it safe or to move it to another device.';

    return '<div class="page">' +
      '<div class="page-head"><h1>History</h1>' +
      '<p class="soft">' + (log.length
        ? doneCount + ' done · ' + (log.length - doneCount) + ' not done · ' + plural(log.length, 'topic', 'topics') + ' drawn'
        : 'What you have drawn and studied.') + '</p></div>' +
      (log.length ? progressHtml(today) : '') +
      body +
      '<section class="block data">' +
        '<div class="block-head"><h2>' + (sync.backend ? 'Sync and backup' : 'Your data') + '</h2></div>' +
        '<div class="sync-box" data-sync-slot="box">' + syncBoxHtml() + '</div>' +
        '<p class="soft">' + dataNote + '</p>' +
        '<div class="link-row">' +
          (log.length ? '<button type="button" class="btn quiet small" data-action="export-md">Export notes as Markdown</button>' : '') +
          '<button type="button" class="btn quiet small" data-action="backup">Copy backup</button>' +
          '<button type="button" class="btn quiet small" data-action="restore">Restore from backup</button>' +
          '<button type="button" class="btn quiet small danger" data-action="erase">Erase everything</button>' +
        '</div>' +
      '</section>' +
      '</div>';
  }

  /* ---------------------------------------------------------------- *
   * View: Calendar
   * ---------------------------------------------------------------- */

  let calMonth = '';   // yyyy-mm shown, or '' for this month
  let calDay = '';     // the day picked, or '' for today

  function viewCalendar() {
    setTint(null);
    const today = todayKey();
    const ym = (calMonth || today.slice(0, 7)).split('-').map(Number);
    const y = ym[0];
    const m = ym[1] - 1;
    const first = dayKey(new Date(y, m, 1));
    const last = dayKey(new Date(y, m + 1, 0));
    const sel = calDay && calDay >= first && calDay <= last ? calDay : first <= today && today <= last ? today : first;
    const cur = currentEntry();
    const isCur = (e) => !!cur && cur.id === e.id;

    const inMonth = state.log.filter((e) => {
      const sp = calendarSpan(e);
      return sp[0] <= last && sp[1] >= first;
    });
    const doneN = inMonth.filter((e) => e.done).length;
    const summary = inMonth.length
      ? plural(inMonth.length, 'topic', 'topics') + ' · ' + doneN + ' done in ' + MON[m]
      : 'Nothing in ' + MON[m] + '.';

    let grid = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w) => '<span class="cal-wd" aria-hidden="true">' + w + '</span>').join('');
    monthCells(y, m).forEach((k) => {
      if (!k) { grid += '<span class="cal-blank"></span>'; return; }
      const d = fromKey(k);
      const on = entriesOn(k);
      const label = WD[d.getDay()] + ' ' + d.getDate() + (k === today ? ', today' : '') + (on.length ? ', ' + plural(on.length, 'topic', 'topics') : '');
      const dots = on.slice(0, 3).map((e) =>
        '<span class="dot' + (e.done ? '' : ' ring') + '" style="--hue:' + num(e.hue) + '"></span>').join('') +
        (on.length > 3 ? '<span class="cal-more">+' + (on.length - 3) + '</span>' : '');
      grid += '<button type="button" class="cal-day" id="cal-' + k + '" data-action="cal-day" data-arg="' + k + '"' +
        ' aria-pressed="' + (k === sel) + '" aria-label="' + label + '"' +
        (k === today ? ' data-today="true"' : '') + (on.length ? ' data-busy="true"' : '') + '>' +
        '<span class="cal-n" aria-hidden="true">' + d.getDate() + '</span>' +
        '<span class="cal-dots" aria-hidden="true">' + dots + '</span></button>';
    });

    const onDay = entriesOn(sel);
    const sd = fromKey(sel);
    let list;
    if (!onDay.length) {
      list = '<p class="empty">' + (sel === today ? 'Nothing planned for today.' : 'Nothing on this day.') + '</p>';
    } else {
      list = '<ul class="hlist day-list">' + onDay.map((e) =>
        '<li><a class="day-row" href="#topic/' + esc(e.id) + '" data-nav="topic/' + esc(e.id) + '" style="--hue:' + num(e.hue) + '">' +
          '<span class="dot" aria-hidden="true"></span>' +
          '<span class="day-main"><span class="day-title">' + esc(e.title) + '</span>' +
          '<span class="soft">' + esc(e.domainName) + ' · ' + whenShort(e) + '</span></span>' +
          statusTag(e, today, isCur(e)) +
        '</a></li>').join('') + '</ul>';
    }

    const away = calMonth && calMonth !== today.slice(0, 7);
    return '<div class="page cal-page">' +
      '<div class="page-head"><div class="head-row"><h1>Calendar</h1>' +
        (away || sel !== today ? '<button type="button" class="btn small" id="cal-today" data-action="cal-today">Today</button>' : '') +
      '</div><p class="soft">' + summary + '</p></div>' +
      '<div class="cal-cols">' +
        '<section class="panel cal-panel">' +
          '<div class="cal-head">' +
            '<button type="button" class="btn quiet small" id="cal-prev" data-action="cal-month" data-arg="-1" aria-label="Previous month">‹</button>' +
            '<h2 id="cal-title">' + MON[m] + ' ' + y + '</h2>' +
            '<button type="button" class="btn quiet small" id="cal-next" data-action="cal-month" data-arg="1" aria-label="Next month">›</button>' +
          '</div>' +
          '<div class="cal-grid" role="group" aria-labelledby="cal-title">' + grid + '</div>' +
        '</section>' +
        '<section class="cal-list" aria-labelledby="cal-day-head">' +
          '<h2 class="month-head" id="cal-day-head">' + WD[sd.getDay()] + ' ' + sd.getDate() + ' ' + MON[sd.getMonth()] + '</h2>' +
          list +
        '</section>' +
      '</div>' +
      '</div>';
  }

  /* ---------------------------------------------------------------- *
   * View: one topic, from the calendar, history or the Draw page
   * ---------------------------------------------------------------- */

  const TAB_NAMES = { draw: 'Draw', topics: 'Topics', calendar: 'Calendar', history: 'History' };

  function timelinePanel(e, today, isCurrent) {
    const id = e.id;
    let btns = e.done
      ? btn('Not done', 'undone', 'quiet small', 'tl-done', id)
      : btn('Mark as done', 'done', 'primary small', 'tl-done', id);
    if (!assigned(e)) {
      btns += btn('Today', 'study-today', 'small', 'tl-today', id) + btn('Pick dates', 'pick-dates', 'quiet small', 'tl-dates', id);
    } else {
      btns += btn(e.done ? 'Correct dates' : 'Change dates', 'pick-dates', 'quiet small', 'tl-dates', id);
      if (!e.done) btns += btn('More time', 'extend', 'quiet small', 'tl-more', id);
    }
    if (isLetGo(e)) btns += btn('Pick it up again', 'pick-up', 'quiet small', 'tl-letgo', id);
    else if (!e.done) btns += btn('Let it go', 'let-go', 'quiet small', 'tl-letgo', id);

    const on = (t) => shortDate(dayKey(new Date(t)));
    let meta = 'Drawn ' + on(e.drawnAt || e.createdAt);
    if (e.done && e.doneAt) meta += ' · done ' + on(e.doneAt);
    if (isLetGo(e)) meta += ' · let go ' + on(e.letGoAt);
    const late = assigned(e) && e.done && e.doneAt && dayKey(new Date(e.doneAt)) > e.end;

    return '<section class="block">' +
      '<div class="block-head"><h2>Dates</h2></div>' +
      '<div class="panel tl-panel">' +
        '<p class="tl-line"><b>' + esc(timelineText(e, today, isOpen(e) && !isTimesUp(e, today))) + '</b>' + statusTag(e, today, isCurrent) + '</p>' +
        '<p class="soft tl-meta">' + meta + '</p>' +
        '<div class="link-row">' + btns + '</div>' +
        (late ? '<p class="soft tl-meta">Finished after its end date. Correct the dates if you kept studying it.</p>' : '') +
      '</div>' +
      '</section>';
  }

  // Reviewing a finished topic: due, waiting for its day, or over.
  function reviewPanel(e, today) {
    if (!e.done) return '';
    const r = reviewInfo(e);
    let body;
    if (r.stopped) {
      body = '<p class="soft">You stopped reviewing this topic.</p>';
    } else if (r.level >= REVIEW_DAYS.length) {
      body = '<p class="soft">Reviewed ' + plural(r.count, 'time', 'times') + '. Nothing left to review.</p>';
    } else if (!r.next) {
      return '';   // finished before the app kept the time, so there is no day to count from
    } else if (r.next <= today) {
      const n = daysBetween(dayKey(new Date(r.base)), today);
      body = '<p class="soft">It has been ' + plural(n, 'day', 'days') + ' since you ' + (r.last ? 'last reviewed' : 'finished') +
          ' it. Try to recall the key ideas before you look at your notes.</p>' +
        '<div class="link-row">' +
          btn('I remembered it', 'review-ok', 'primary', 'rv-ok', e.id) +
          btn('It was shaky', 'review-shaky', '', 'rv-shaky', e.id) +
        '</div>' +
        '<div class="link-row rv-more">' + btn('Stop reviewing', 'review-stop', 'quiet small', 'rv-stop', e.id) + '</div>';
    } else {
      body = '<p class="soft">Next review on ' + shortDate(r.next) + '.' +
        (r.count ? ' Reviewed ' + plural(r.count, 'time', 'times') + ' so far: last time ' +
          (r.last.result === 'ok' ? 'remembered' : 'it was shaky') + '.' : '') + '</p>';
    }
    return '<section class="block">' +
      '<div class="block-head"><h2>Review</h2></div>' +
      '<div class="panel review-panel">' + body + '</div>' +
      '</section>';
  }

  function viewTopic() {
    const e = entryById(topicId);
    const back = '<p class="back-row"><a class="back" href="#' + lastTab + '" data-nav="back"><span aria-hidden="true">‹ </span>' + TAB_NAMES[lastTab] + '</a></p>';
    if (!e) {
      setTint(null);
      return '<div class="page topic-page">' + back +
        '<section class="panel"><p class="empty">This topic is no longer in your history.</p></section></div>';
    }
    setTint(e.hue);
    const cur = currentEntry();
    return '<div class="page topic-page">' + back +
      '<header class="topic-head">' + topicHead(e) + '</header>' +
      timelinePanel(e, todayKey(), !!cur && cur.id === e.id) +
      reviewPanel(e, todayKey()) +
      deskHtml(e) +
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
    if (view !== 'draw') three = null;   // an offer lasts while you look at it
    app.innerHTML = view === 'topics' ? viewTopics() : view === 'history' ? viewHistory()
      : view === 'calendar' ? viewCalendar() : view === 'topic' ? viewTopic() : view === 'add' ? viewAdd() : viewDraw();
    document.body.setAttribute('data-view', view);
    // A topic page and the Add topics page keep the tab they were opened from lit.
    const over = view === 'topic' || view === 'add';
    const tab = over ? lastTab : view;
    document.querySelectorAll('.nav a').forEach((a) => {
      if (a.dataset.nav === tab) a.setAttribute('aria-current', over ? 'true' : 'page');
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

  // '#calendar', '#topic/<id>', '#add/ai' and so on. 'back' leaves a page opened over a tab for that tab.
  function route(target) {
    if (target === 'back') target = lastTab;
    const m = /^topic\/([\w-]+)$/.exec(target);
    if (m) {
      if (VIEWS.indexOf(view) >= 0) lastTab = view;
      view = 'topic';
      topicId = m[1];
      return;
    }
    const a = /^add(?:\/(ready|ai))?$/.exec(target);
    if (a) {
      if (VIEWS.indexOf(view) >= 0) lastTab = view;
      view = 'add';
      if (a[1]) adder.mode = a[1];
      return;
    }
    view = VIEWS.indexOf(target) >= 0 ? target : 'draw';
    lastTab = view;
  }

  const hashFor = () => (view === 'topic' ? 'topic/' + topicId : view === 'add' ? 'add/' + adder.mode : view);

  function go(target) {
    route(target);
    render();
    window.scrollTo(0, 0);
    try { if (location.hash !== '#' + hashFor()) location.hash = hashFor(); } catch (err) { /* hash not available */ }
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
    toastTimer = setTimeout(() => { el.hidden = true; }, undo ? 7000 : Math.max(3500, msg.length * 70));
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
      dlg.onclick = (ev) => {
        if (ev.target === dlg) { finish(null); return; }
        // A button with data-pick answers the dialog by itself.
        const pickBtn = ev.target.closest('[data-pick]');
        if (pickBtn) finish({ pick: pickBtn.dataset.pick });
      };
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
      const first = $(o.focus || 'input, textarea', dlg);
      if (first) {
        first.focus();
        if (first.select && /^(text|textarea)$/.test(first.type)) first.select();
      }
    });
  }

  // Copies text, or shows it for copying by hand when the clipboard is out of reach.
  async function copyText(text, o) {
    try {
      await navigator.clipboard.writeText(text);
      toast(o.done);
    } catch (err) {
      await ask({
        title: o.title,
        body: o.body,
        fields: '<label class="sr-only" for="dlg-copy">' + esc(o.label) + '</label><textarea id="dlg-copy" rows="' + o.rows + '" readonly>' + esc(text) + '</textarea>',
        ok: 'Close',
        cancel: false
      });
    }
  }

  // One radio choice with a line of explanation.
  function choice(name, value, on, title, text) {
    return '<label class="choice"><input type="radio" name="' + name + '" value="' + value + '"' + (on ? ' checked' : '') + '>' +
      '<span><b>' + title + '</b><span class="choice-t">' + text + '</span></span></label>';
  }

  // Resolves with { start, end }, or null. One day leaves both the same.
  function askDates(e) {
    const today = todayKey();
    return ask({
      title: 'When will you study this?',
      body: esc(e.title),
      fields: '<div class="dlg-dates">' +
          '<span><label for="dlg-start">From</label><input type="date" id="dlg-start" name="start" value="' + (e.start || today) + '"></span>' +
          '<span><label for="dlg-end">To</label><input type="date" id="dlg-end" name="end" value="' + (e.end || e.start || today) + '"></span>' +
        '</div>' +
        '<p class="dlg-hint">One day gets a 90-minute plan. Two days or more get six steps spread over the days.</p>',
      ok: 'Set dates',
      validate: (d) => (!DATE_RE.test(d.start) ? 'Pick the first day.' : d.end && !DATE_RE.test(d.end) ? 'Pick the last day, or clear it.' : '')
    }).then((d) => d && { start: d.start, end: d.end || d.start });
  }

  // Resolves with the new end date, or null.
  function askExtend(e) {
    const opts = extendOptions(e, todayKey());
    return ask({
      title: 'More time',
      body: assigned(e) ? 'Now until ' + shortDate(e.end) + '.' : '',
      fields: '<div class="dlg-picks">' + opts.map((o) =>
          '<button type="button" class="btn" data-pick="' + o.end + '">' + o.label + ' · until ' + shortDate(o.end) + '</button>').join('') +
        '</div>' +
        '<label for="dlg-end">Or pick the last day</label>' +
        '<input type="date" id="dlg-end" name="end" value="' + opts[0].end + '"' + (assigned(e) ? ' min="' + e.start + '"' : '') + '>',
      ok: 'Set last day',
      focus: '[data-pick]',
      validate: (d) => (DATE_RE.test(d.end) ? '' : 'Pick the last day.')
    }).then((d) => d && (d.pick || d.end));
  }

  /* ---------------------------------------------------------------- *
   * Library edits
   * ---------------------------------------------------------------- */

  const customRecord = (id) => state.domains.find((c) => c.id === id) || null;

  // Adds topics to a domain, leaving out the ones it has. Each is a title, or
  // { t, d, k } with a description and key ideas. The caller saves and syncs.
  function putTopics(domainId, items) {
    const d = domainById(domainId);
    if (!d) return 0;
    const have = {};
    d.topics.forEach((t) => { have[t.title.toLowerCase()] = true; });
    let list;
    if (d.builtin) list = state.extra[d.id] || (state.extra[d.id] = []);
    else list = customRecord(d.id).topics;
    let added = 0;
    items.forEach((raw) => {
      const item = typeof raw === 'string' ? { t: raw, d: '', k: [] } : raw;
      const t = item.t.replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!t || have[t.toLowerCase()]) return;
      have[t.toLowerCase()] = true;
      list.push(topicRecord('c/' + uid(), t, item.d, item.k));
      added++;
    });
    if (added) invalidate();
    return added;
  }

  function addTopics(domainId, titles) {
    const added = putTopics(domainId, titles);
    if (added) touchLibrary();
    return added;
  }

  function putDomain(name) {
    const id = 'd/' + uid();
    state.domains.push({ id: id, name: name, hue: CUSTOM_HUES[state.domains.length % CUSTOM_HUES.length], topics: [] });
    invalidate();
    return id;
  }

  // Loads ready-made domains into the library.
  function addPresets(ids) {
    ids.forEach((id) => {
      if (state.presets) state.presets[id] = 1;
      delete state.off[id];
    });
    state.libDomain = ids[0];
    invalidate();
    touchLibrary();
  }

  // Adds an AI's list to the library: [{ name, topics: [{ t, d, k }] }]. A domain
  // you already have, going by its name, gets the topics it lacks; any other is
  // created. Returns { topics, tooBig }.
  function importDomains(list) {
    const before = JSON.stringify(libraryPart());
    let topics = 0;
    let first = '';
    list.forEach((d) => {
      if (!d.topics.length) return;
      const mine = domainNamed(d.name);
      const id = mine ? mine.id : putDomain(d.name);
      const added = putTopics(id, d.topics);
      topics += added;
      if (added && !first) first = id;
    });
    const tooBig = JSON.stringify(libraryPart()).length > MAX_LIBRARY;
    if (!topics || tooBig) {
      setLibrary(JSON.parse(before));
      return { topics: 0, tooBig: tooBig };
    }
    state.libDomain = first;
    touchLibrary();
    return { topics: topics, tooBig: false };
  }

  function nameProblem(name, exceptId) {
    const n = name.trim().toLowerCase();
    if (!n) return 'Give the domain a name.';
    if (allDomains().some((d) => d.id !== exceptId && d.name.toLowerCase() === n)) return 'You already have a domain with that name.';
    return '';
  }

  /* ---------------------------------------------------------------- *
   * Sync (optional)
   *
   * With no sync service the site runs from localStorage alone and none
   * of this does anything. With one (see sync-firebase.js), a signed-in
   * visitor's data is kept as one item per history entry plus one item
   * for the library. Every item carries the time it last changed, and on
   * every device the newer version of an item wins. Removing a history
   * entry leaves a marker behind, so that the removal travels too and
   * the entry does not come back from another device.
   * ---------------------------------------------------------------- */

  const PULL_OVERLAP = 2 * 60 * 1000;   // re-read a little, in case two devices saved at the same moment
  const LIBRARY_FIELDS = ['domains', 'extra', 'removed', 'off', 'cycle', 'presets'];

  const sync = {
    backend: null,    // the sync service, once it has loaded
    ready: false,     // true once we know whether anyone is signed in
    user: null,       // { uid, name, email }
    busy: false,
    again: false,     // something changed while a sync was running
    error: '',
    at: 0,            // when the last sync finished
    timer: 0
  };

  // Every change to an entry or to the library goes through one of these
  // three, so that sync knows what to send.
  function touch(e, delay) {
    e.updatedAt = Date.now();
    if (state.sync.uid) state.dirty[e.id] = 1;
    queueSync(delay);
  }

  function touchLibrary() {
    state.libAt = Date.now();
    if (state.sync.uid) state.dirty.library = 1;
    queueSync();
  }

  function dropEntry(i) {
    const gone = state.log.splice(i, 1)[0];
    if (state.sync.uid) {
      state.gone[gone.id] = Date.now();
      state.dirty[gone.id] = 1;
      queueSync();
    }
    return gone;
  }

  // The Undo of dropEntry, unless the same entry came back in the meantime.
  function undrop(gone) {
    if (state.log.some((x) => x.id === gone.id)) return;
    delete state.gone[gone.id];
    state.log.push(gone);
    sortLog(state.log);
    touch(gone);
    commit();
  }

  function libraryPart() {
    const out = {};
    LIBRARY_FIELDS.forEach((k) => { out[k] = state[k]; });
    return out;
  }

  function hasLibraryEdits() {
    return state.domains.length > 0 ||
      ['removed', 'off', 'cycle', 'presets'].some((k) => Object.keys(state[k] || {}).length > 0) ||
      Object.keys(state.extra).some((k) => state.extra[k].length > 0);
  }

  function setLibrary(raw) {
    const lib = normalize(raw);
    LIBRARY_FIELDS.forEach((k) => { state[k] = lib[k]; });
    invalidate();
  }

  // Used once, when a device that already has edits of its own joins an
  // account: keep everything from both sides.
  function mergeLibrary(raw) {
    const lib = normalize(raw);
    const addMissing = (into, from) => {
      const have = {};
      into.forEach((t) => { have[t.id] = true; });
      from.forEach((t) => { if (!have[t.id]) into.push(t); });
    };
    lib.domains.forEach((d) => {
      const mine = state.domains.find((x) => x.id === d.id);
      if (mine) addMissing(mine.topics, d.topics); else state.domains.push(d);
    });
    Object.keys(lib.extra).forEach((k) => { addMissing(state.extra[k] || (state.extra[k] = []), lib.extra[k]); });
    Object.keys(lib.removed).forEach((k) => { state.removed[k] = 1; });
    Object.keys(lib.off).forEach((k) => { state.off[k] = 1; });
    state.presets = state.presets && lib.presets ? Object.assign(state.presets, lib.presets) : null;
    Object.keys(lib.cycle).forEach((k) => { state.cycle[k] = Math.max(state.cycle[k] || 0, lib.cycle[k]); });
    invalidate();
  }

  // Takes items read from the account and keeps whichever side is newer.
  // Returns true if anything on this device changed.
  function applyRemote(items, first) {
    let changed = false;
    items.forEach((it) => {
      if (it.id === 'library') {
        if (it.kind !== 'library' || it.deleted) return;
        let lib = null;
        try { lib = JSON.parse(it.json); } catch (err) { return; }
        if (first && hasLibraryEdits()) {
          mergeLibrary(lib);
          state.libAt = Date.now();
          state.dirty.library = 1;
        } else if (first || it.updatedAt > state.libAt) {
          setLibrary(lib);
          state.libAt = it.updatedAt;
          delete state.dirty.library;
        } else {
          if (it.updatedAt < state.libAt) state.dirty.library = 1;
          return;
        }
        changed = true;
        return;
      }
      if (it.kind !== 'entry') return;
      const i = state.log.findIndex((e) => e.id === it.id);
      const mine = i >= 0 ? state.log[i].updatedAt : (state.gone[it.id] || 0);
      if (it.updatedAt <= mine) {
        if (it.updatedAt < mine) state.dirty[it.id] = 1;   // the account is behind: send ours again
        return;
      }
      if (it.deleted) {
        if (i >= 0) state.log.splice(i, 1);
        state.gone[it.id] = it.updatedAt;
      } else {
        let raw = null;
        try { raw = JSON.parse(it.json); } catch (err) { return; }
        if (!raw || typeof raw.title !== 'string') return;
        const e = cleanEntry(raw);
        e.id = it.id;
        e.updatedAt = it.updatedAt;
        if (i >= 0) state.log[i] = e; else state.log.push(e);
        delete state.gone[it.id];
      }
      delete state.dirty[it.id];
      changed = true;
    });
    if (changed) {
      sortLog(state.log);
      invalidate();
    }
    return changed;
  }

  // A device that has just joined an account sends up whatever the account
  // lacks, or holds an older version of.
  function afterFirstLink(items) {
    const theirs = {};
    items.forEach((it) => { theirs[it.id] = it.updatedAt; });
    state.log.forEach((e) => { if (!(theirs[e.id] >= e.updatedAt)) state.dirty[e.id] = 1; });
    if (theirs.library == null) {
      // History without a library: the account is from when every ready-made domain
      // was always there, and its library was never changed. It still has them all.
      if (!hasLibraryEdits() && items.some((it) => it.kind === 'entry')) {
        state.presets = null;
        invalidate();
      }
      if (hasLibraryEdits() || !state.presets) {
        state.libAt = state.libAt || Date.now();
        state.dirty.library = 1;
      }
    }
  }

  function dirtyItems() {
    const out = [];
    Object.keys(state.dirty).forEach((id) => {
      if (id === 'library') {
        out.push({ id: id, kind: 'library', updatedAt: state.libAt, deleted: false, json: JSON.stringify(libraryPart()) });
        return;
      }
      const e = state.log.find((x) => x.id === id);
      if (e) out.push({ id: id, kind: 'entry', updatedAt: e.updatedAt, deleted: false, json: JSON.stringify(e) });
      else if (state.gone[id]) out.push({ id: id, kind: 'entry', updatedAt: state.gone[id], deleted: true, json: '' });
      else delete state.dirty[id];
    });
    return out;
  }

  // Sent items stop being dirty, unless they changed again while on their way.
  function settle(sent) {
    sent.forEach((it) => {
      let now;
      if (it.kind === 'library') {
        now = state.libAt;
      } else {
        const e = state.log.find((x) => x.id === it.id);
        now = e ? e.updatedAt : state.gone[it.id];
      }
      if (now === it.updatedAt) delete state.dirty[it.id];
    });
  }

  function syncProblem(err) {
    const text = ((err && err.code) || '') + ' ' + ((err && err.message) || '');
    if (navigator.onLine === false || /unavailable|network|offline|fetch/i.test(text)) {
      return 'Waiting for a connection. Your changes are safe on this device and will sync later.';
    }
    if (/permission-denied/.test(text)) return 'The sync service refused the request. If this is your site, check its database rules.';
    if (/resource-exhausted/.test(text)) return 'The sync service has reached its limit for today. It will catch up tomorrow.';
    return 'Could not sync just now. It will try again shortly.';
  }

  // One round: read what other devices changed, then send what this one did.
  async function runSync() {
    clearTimeout(sync.timer);
    if (!sync.backend || !sync.user) return;
    if (sync.busy) {
      sync.again = true;
      return;
    }
    const uid = sync.user.uid;
    const stillHere = () => sync.user && sync.user.uid === uid;
    let changed = false;
    sync.busy = true;
    paintSync();
    try {
      if (state.sync.uid && state.sync.uid !== uid) {
        // This device holds another account's data. Start clean rather than
        // mix two people's history.
        state = blankState();
        invalidate();
        changed = true;
      }
      const first = !state.sync.uid;
      const got = await sync.backend.pull(uid, first ? 0 : Math.max(0, state.sync.since - PULL_OVERLAP));
      if (!stillHere()) return;
      changed = applyRemote(got.items, first) || changed;
      if (first) {
        state.sync.uid = uid;
        afterFirstLink(got.items);
      }
      got.items.forEach((it) => { if (it.syncedAt > state.sync.since) state.sync.since = it.syncedAt; });
      if (changed || first || got.items.length) save();

      const out = dirtyItems();
      if (out.length) {
        await sync.backend.push(uid, out);
        if (!stillHere()) return;
        settle(out);
        save();
      }
      sync.error = '';
      sync.at = Date.now();
    } catch (err) {
      sync.error = syncProblem(err);
      sync.timer = setTimeout(runSync, 60000);
    } finally {
      sync.busy = false;
      if (changed) render(); else paintSync();
      if (sync.again) {
        sync.again = false;
        queueSync(300);
      }
    }
  }

  function queueSync(delay) {
    if (!sync.backend || !sync.user) return;
    clearTimeout(sync.timer);
    sync.timer = setTimeout(runSync, delay == null ? 1500 : delay);
  }

  // Looks for changes from other devices when the page comes back into
  // view, and every few minutes while it stays open.
  function syncIfStale(maxAge) {
    if (sync.backend && sync.user && !sync.busy && Date.now() - sync.at >= maxAge) runSync();
  }

  function onUser(user) {
    sync.ready = true;
    sync.user = user;
    sync.error = '';
    sync.at = 0;
    render();
    if (user) runSync();
  }

  function startSync() {
    const service = window.TOPIC_SYNC;
    if (!service || typeof service.start !== 'function') return;
    Promise.resolve()
      .then(() => service.start())
      .then((backend) => {
        if (!backend) return;
        sync.backend = backend;
        render();
        backend.onUser(onUser);
      })
      .catch(() => { /* no sync here; the site works without it */ });
  }

  function syncStatus() {
    if (sync.busy) return 'Syncing…';
    if (sync.error) return sync.error;
    if (sync.at) return 'Last synced at ' + new Date(sync.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '.';
    return '';
  }

  // The account box on the History page.
  function syncBoxHtml() {
    if (!sync.backend) return '';
    if (!sync.ready) return '<p class="soft">Checking whether you are signed in…</p>';
    if (!sync.user) {
      return '<p>' + (state.sync.uid
          ? 'You have been signed out. Sign in again to carry on syncing.'
          : 'Sign in with Google to keep your topics, history and notes in step on every device you use.') + '</p>' +
        '<p class="soft">What you save is then stored online, where the person who runs this site can also see it.</p>' +
        '<div class="link-row"><button type="button" class="btn primary small" id="sign-in" data-action="sign-in">Sign in with Google</button></div>';
    }
    return '<p>Signed in as <b>' + esc(sync.user.email || sync.user.name || 'your Google account') + '</b>. ' + esc(syncStatus()) + '</p>' +
      '<div class="link-row">' +
        '<button type="button" class="btn quiet small" id="sync-now" data-action="sync-now">Sync now</button>' +
        '<button type="button" class="btn quiet small" id="sign-out" data-action="sign-out">Sign out</button>' +
      '</div>';
  }

  // The one-line status under the plan on the Draw page.
  function syncLineHtml() {
    if (!sync.backend || !sync.ready) return '';
    if (!sync.user) return 'Saved on this device only. <a href="#history" data-nav="history">Sign in to sync</a>';
    if (sync.error) return esc(sync.error);
    if (sync.busy || !sync.at) return 'Syncing…';
    return 'In sync with ' + esc(sync.user.email || 'your account') + '.';
  }

  // Refreshes just the sync status, leaving the rest of the page alone.
  function paintSync() {
    const active = document.activeElement;
    const focusId = active && active.id && active.closest('[data-sync-slot]') ? active.id : '';
    document.querySelectorAll('[data-sync-slot]').forEach((el) => {
      el.innerHTML = el.dataset.syncSlot === 'box' ? syncBoxHtml() : syncLineHtml();
    });
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el) el.focus({ preventScroll: true });
    }
  }

  /* ---------------------------------------------------------------- *
   * Actions (buttons carry data-action, and sometimes data-arg)
   * ---------------------------------------------------------------- */

  // Answers a review on a topic page, with an Undo.
  function review(id, result) {
    const e = entryById(id);
    if (!e) return;
    const due = reviewInfo(e).next;
    if (!due || due > todayKey()) return;   // answered already, perhaps by a second click
    const r = addReview(e, result);
    commit();
    const next = reviewInfo(e).next;
    toast(result === 'stop' ? 'Stopped reviewing ' + e.title + '.'
      : next ? 'Next review on ' + shortDate(next) + '.'
        : 'That was the last review of ' + e.title + '.', () => {
      const x = entryById(id);
      if (!x) return;
      dropReview(x, r.at);
      commit();
    });
  }

  // Shows the topics to pick from on the sheet.
  function offerThree(list) {
    three = list;
    render();
    const first = $('#pick-0');
    if (first) first.focus();
    announce('Pick one: ' + list.map((x) => x.t.title).join(', ') + '.');
  }

  const actions = {
    domain(arg) {
      state.domain = arg;
      three = null;   // what was on offer came from somewhere else
      commit();
    },

    draw() {
      if (openEntry()) return;   // one topic at a time
      if (!allDomains().length) { go('add'); return; }   // nothing to draw from
      if (!drawThree) { drawNew(); return; }
      const got = pickThree([]);
      if (got.length < 2) { drawNew(got[0]); return; }   // nothing to choose between
      offerThree(got);
    },

    'take-three'(arg) {
      if (!three || openEntry()) return;
      const got = three.find((x) => x.t.id === arg);
      // The library may have changed since: take the topic as it is now, if it can still be drawn.
      const d = got && domainById(got.d.id);
      const t = d && d.topics.find((x) => x.id === arg);
      if (!t || source().used[t.id]) {
        three = null;
        render();
        toast('That topic can no longer be drawn.');
        return;
      }
      drawNew({ d: d, t: t }, three.filter((x) => x !== got).map((x) => x.t.id));
    },

    'three-others'() {
      if (!three) return;
      const got = pickThree(three.map((x) => x.t.id));
      if (got.length) offerThree(got);
    },

    'three-cancel'() {
      three = null;
      render();
      const a = $('#act-a');
      if (a) a.focus();
    },

    // The title and the line under it, as they read on the sheet.
    async 'copy-topic'(arg) {
      const e = entryById(arg);
      if (!e) return;
      await copyText(e.title + (e.desc ? '\n' + e.desc + '.' : ''), {
        done: 'Topic copied.',
        title: 'Copy this topic',
        body: 'Select this text and copy it.',
        label: 'Topic text',
        rows: 4
      });
    },

    async reroll() {
      const e = openEntry();
      if (!e) return;
      if (e.notes.trim() || e.steps.some(Boolean)) {
        const ok = await ask({
          title: 'Swap this topic?',
          body: 'Your ticks and notes for “' + esc(e.title) + '” will be cleared. Its dates stay.',
          ok: 'Swap topic',
          cancel: 'Keep it'
        });
        if (!ok || openEntry() !== e) return;
      }
      reroll(e);
    },

    // These act on the topic named in data-arg (on a topic page), or on the Draw page's.
    done(arg) {
      const e = arg ? entryById(arg) : currentEntry();
      if (!e || e.done) return;
      setDone(e, true);
      commit();
      announce(e.title + ' marked as done.');
    },

    undone(arg) {
      const e = arg ? entryById(arg) : currentEntry();
      if (!e || !e.done) return;
      setDone(e, false);
      commit();
    },

    'study-today'(arg) {
      const e = arg ? entryById(arg) : currentEntry();
      if (!e) return;
      setTimeline(e, todayKey(), todayKey());
      commit();
    },

    async 'pick-dates'(arg) {
      const e = arg ? entryById(arg) : currentEntry();
      if (!e) return;
      const got = await askDates(e);
      const now = got && entryById(e.id);
      if (!now) return;
      setTimeline(now, got.start, got.end);
      commit();
    },

    async extend(arg) {
      const e = arg ? entryById(arg) : currentEntry();
      if (!e || e.done) return;
      const end = await askExtend(e);
      const now = end && entryById(e.id);
      if (!now) return;
      extendTo(now, end);
      commit();
      toast('Dates now ' + rangeText(now) + '.');
    },

    async 'let-go'(arg) {
      const e = arg ? entryById(arg) : currentEntry();
      if (!e || !isOpen(e)) return;
      const data = await ask({
        title: 'Let it go?',
        fields: choice('letgo', 'keep', true, 'Keep as not finished',
            esc(e.title) + ' stays in your history and calendar. It will not be drawn again until you start ' + esc(e.domainName) + ' over.') +
          choice('letgo', 'back', false, 'Put it back', 'It leaves your history, notes included, and can be drawn again.'),
        ok: 'Let it go'
      });
      const now = data && entryById(e.id);
      if (!now) return;
      if (data.letgo === 'back') {
        const gone = dropEntry(state.log.indexOf(now));
        save();
        if (view === 'topic') go('back'); else render();
        toast('Put back. ' + gone.title + ' can be drawn again.', () => undrop(gone));
      } else {
        setLetGo(now, true);
        commit();
        toast(now.title + ' kept as not finished.', () => {
          const x = entryById(now.id);
          if (!x) return;
          setLetGo(x, false);
          commit();
        });
      }
    },

    'pick-up'(arg) {
      const e = entryById(arg);
      if (!e) return;
      setLetGo(e, false);
      commit();
    },

    'review-ok'(arg) { review(arg, 'ok'); },
    'review-shaky'(arg) { review(arg, 'shaky'); },
    'review-stop'(arg) { review(arg, 'stop'); },

    'draw-from'(arg) {
      if (!domainById(arg) || state.off[arg]) return;
      state.domain = arg;
      three = null;
      save();
      go('draw');
    },

    /* Calendar */

    'cal-month'(arg) {
      const today = todayKey();
      const ym = (calMonth || today.slice(0, 7)).split('-').map(Number);
      const first = dayKey(new Date(ym[0], ym[1] - 1 + (Number(arg) || 0), 1));
      calMonth = first.slice(0, 7);
      calDay = calMonth === today.slice(0, 7) ? today : first;
      render();
    },

    'cal-day'(arg) {
      if (!DATE_RE.test(arg)) return;
      calDay = arg;
      render();
    },

    'cal-today'() {
      calMonth = '';
      calDay = '';
      render();
    },

    restart() {
      const now = Date.now();
      source().list.forEach((d) => { state.cycle[d.id] = now; });
      touchLibrary();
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
      const id = putDomain(data.name.trim().slice(0, 40));
      const added = putTopics(id, data.topics.split(/\r?\n/));
      touchLibrary();
      state.libDomain = id;
      save();
      go('topics');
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
      touchLibrary();
      commit();
    },

    async 'delete-domain'() {
      const d = libDomain();
      if (!d) return;
      const ok = await ask({
        title: 'Delete ' + d.name + '?',
        body: 'This removes the domain and its ' + plural(d.topics.length, 'topic', 'topics') +
          (d.builtin ? ', with any you added to it. You can add the ready-made topics again later.' : '.') +
          ' Your history keeps what you already drew.',
        ok: 'Delete domain',
        danger: true
      });
      if (!ok || !domainById(d.id)) return;
      if (d.builtin) {
        // Your changes to it go too, so that adding it again starts fresh.
        if (!state.presets) {
          state.presets = {};
          LIB.forEach((x) => { state.presets[x.id] = 1; });
        }
        delete state.presets[d.id];
        delete state.extra[d.id];
        Object.keys(state.removed).forEach((id) => { if (id.indexOf(d.id + '/') === 0) delete state.removed[id]; });
      } else {
        state.domains = state.domains.filter((c) => c.id !== d.id);
      }
      delete state.off[d.id];
      if (state.domain === d.id) state.domain = 'any';
      state.libDomain = '';
      invalidate();
      touchLibrary();
      commit();
      toast('Deleted ' + d.name + '.');
    },

    'restart-domain'() {
      const d = libDomain();
      if (!d) return;
      const before = state.cycle[d.id];
      state.cycle[d.id] = Date.now();
      touchLibrary();
      commit();
      toast('Every topic in ' + d.name + ' can come up again.', () => {
        if (before) state.cycle[d.id] = before; else delete state.cycle[d.id];
        touchLibrary();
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
      touchLibrary();
      commit();
      toast('Removed ' + t.title + '.', () => { undo(); invalidate(); touchLibrary(); commit(); });
    },

    'restore-removed'() {
      const d = libDomain();
      if (!d) return;
      Object.keys(state.removed).forEach((id) => { if (id.indexOf(d.id + '/') === 0) delete state.removed[id]; });
      invalidate();
      touchLibrary();
      commit();
    },

    /* Add topics page */

    'add-page'(arg) {
      go(arg ? 'add/' + arg : 'add');
    },

    'add-presets'() {
      const picked = pickedPresets();
      if (!picked.length) return;
      const wasEmpty = !allDomains().length;
      addPresets(picked.map((d) => d.id));
      adder.unpicked = {};
      save();
      go(wasEmpty ? 'draw' : 'topics');
      toast('Added ' + (picked.length === 1 ? picked[0].name : plural(picked.length, 'domain', 'domains')) +
        ' with ' + plural(picked.reduce((n, d) => n + presetSize(d), 0), 'topic', 'topics') + '.');
    },

    'ai-level'(arg) {
      adder.level = arg;
      render();
    },

    async 'copy-prompt'() {
      await copyText(adderPrompt(), {
        done: adder.domains.trim() ? 'Prompt copied. Paste it into any AI.' : 'Prompt copied. Write your domain in it before you send it.',
        title: 'Copy the prompt',
        body: 'Select all of this text and copy it.',
        label: 'Prompt',
        rows: 10
      });
    },

    'check-found'() {
      const found = IMPORT.parse(adder.text);
      adder.unticked = {};
      adder.found = found.length ? found : null;
      adder.problem = found.length ? '' : adder.text.trim()
        ? 'No topics found. Copy the AI’s whole answer, including the “Domain:” lines.'
        : 'Paste the AI’s answer first.';
      render();
    },

    'add-found'() {
      if (!adder.found) return;
      const list = foundRows().map((d) => ({ name: d.name, topics: d.topics.filter(wanted).map((r) => r.topic) }));
      const wasEmpty = !allDomains().length;
      const got = importDomains(list);
      if (!got.topics) {
        render();
        toast(got.tooBig ? 'That is more than your library can hold. Untick some topics and try again.' : 'Nothing new to add.');
        return;
      }
      adder.text = '';
      adder.found = null;
      adder.unticked = {};
      save();
      go(wasEmpty ? 'draw' : 'topics');
      toast('Added ' + plural(got.topics, 'topic', 'topics') + '.');
    },

    /* History page */

    'toggle-done'(arg) {
      const e = entryById(arg);
      if (!e) return;
      setDone(e, !e.done);
      commit();
    },

    // Every topic as a Markdown file, in one zip.
    'export-md'() {
      const today = todayKey();
      const cur = currentEntry();
      const taken = {};
      const files = state.log.map((e) => {
        const plan = planFor(e);
        return {
          name: EXPORT.fileName(e, taken),
          text: EXPORT.markdown(e, {
            // A straight apostrophe in "time's up", as the Android app writes it.
            status: statusLabel(e, today, !!cur && cur.id === e.id).toLowerCase().replace(/\u2019/g, "'"),
            finished: e.done && e.doneAt > 0 ? dayKey(new Date(e.doneAt)) : '',
            planTitle: plan.title,
            plan: plan.steps.map((st, i) => ({ heading: st.h, minutes: st.m, done: e.steps[i] === true })),
            reviews: e.reviews.map((r) => ({ day: dayKey(new Date(r.at)), result: r.result })),
            explanation: ''   // the explainer runs only in the Android app
          })
        };
      });
      if (!files.length) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([EXPORT.zip(files)], { type: 'application/zip' }));
      a.download = 'topic-draw-notes-' + today + '.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      toast('Exported ' + plural(files.length, 'topic', 'topics') + '.');
    },

    'put-back'(arg) {
      const i = state.log.findIndex((x) => x.id === arg);
      if (i < 0) return;
      const gone = dropEntry(i);
      commit();
      toast('Removed. ' + gone.title + ' can be drawn again.', () => undrop(gone));
    },

    async backup() {
      // A backup holds the data, not which account this device syncs with.
      const copy = Object.assign({}, state);
      delete copy.sync;
      delete copy.dirty;
      delete copy.gone;
      await copyText(JSON.stringify(copy), {
        done: 'Backup copied. Paste it somewhere safe.',
        title: 'Copy your backup',
        body: 'Select all of this text, copy it, and keep it somewhere safe.',
        label: 'Backup text',
        rows: 8
      });
    },

    async restore() {
      let parsed = null;
      const data = await ask({
        title: 'Restore from backup',
        body: state.sync.uid
          ? 'Paste a backup you copied earlier. Its contents are merged into your account, as the newest version of each item.'
          : 'Paste a backup you copied earlier. It replaces everything saved in this browser.',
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
      const fresh = normalize(parsed);
      if (!state.sync.uid) {
        state = fresh;
      } else {
        const now = Date.now();
        fresh.log.forEach((e) => {
          state.log = state.log.filter((x) => x.id !== e.id);
          state.log.push(e);
          delete state.gone[e.id];
          e.updatedAt = now;
          state.dirty[e.id] = 1;
        });
        sortLog(state.log);
        LIBRARY_FIELDS.forEach((k) => { state[k] = fresh[k]; });
        touchLibrary();
      }
      invalidate();
      commit();
      queueSync(200);
      toast(state.sync.uid ? 'Backup merged into your account.' : 'Backup restored.');
    },

    async erase() {
      const ok = await ask({
        title: 'Erase everything?',
        body: 'This clears your history, notes, topics and domains. You start again with an empty list.' +
          (state.sync.uid ? ' It also clears them from your account, on every device.' : ''),
        ok: 'Erase everything',
        danger: true
      });
      if (!ok) return;
      if (!state.sync.uid) {
        state = blankState();
      } else {
        // Stay signed in, and let the erasure travel to the other devices.
        const now = Date.now();
        state.log.forEach((e) => { state.gone[e.id] = now; state.dirty[e.id] = 1; });
        state.log = [];
        state.domains = [];
        ['extra', 'removed', 'off', 'cycle', 'presets'].forEach((k) => { state[k] = {}; });
        state.domain = 'any';
        state.libDomain = '';
        touchLibrary();
      }
      invalidate();
      save();
      go('draw');
      toast('Everything erased.');
    },

    /* Sync */

    'sign-in'() {
      if (!sync.backend) return;
      sync.backend.signIn().catch((err) => {
        const code = (err && err.code) || '';
        if (/popup-closed|cancelled-popup/.test(code)) return;
        if (/popup-blocked/.test(code)) toast('Your browser blocked the sign-in window. Allow pop-ups for this site and try again.');
        else if (/unauthorized-domain/.test(code)) toast('Sign-in is not set up for this web address yet.');
        else if (/network/.test(code)) toast('Could not reach Google. Check your connection and try again.');
        else toast('Sign-in did not work. Try again.');
      });
    },

    'sync-now'() {
      runSync();
    },

    async 'sign-out'() {
      if (!sync.backend || !sync.user) return;
      await runSync();   // last chance to send what is waiting
      const waiting = Object.keys(state.dirty).length;
      const ok = await ask({
        title: 'Sign out?',
        body: 'Your topics, history and notes stay in your account and are removed from this device.' +
          (waiting ? ' ' + plural(waiting, 'change has', 'changes have') + ' not synced yet and will be lost.' : ''),
        ok: 'Sign out',
        danger: waiting > 0
      });
      if (!ok || !sync.user) return;
      try {
        await sync.backend.signOut();
      } catch (err) {
        toast('Could not sign out. Try again.');
        return;
      }
      sync.user = null;
      clearTimeout(sync.timer);
      state = blankState();
      invalidate();
      commit();
      toast('Signed out.');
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
      touch(e);
      save();
    } else if (t.id === 'draw-three') {
      drawThree = t.checked;
      try { localStorage.setItem(THREE_KEY, drawThree ? '1' : '0'); } catch (err) { /* kept for this visit only */ }
      if (!drawThree && three) {
        three = null;
        render();
      }
    } else if (t.id === 'use-domain') {
      const d = libDomain();
      if (!d) return;
      if (t.checked) delete state.off[d.id]; else state.off[d.id] = 1;
      if (state.off[state.domain]) state.domain = 'any';
      touchLibrary();
      commit();
    } else if (t.matches('[data-preset]')) {
      if (t.checked) delete adder.unpicked[t.dataset.preset]; else adder.unpicked[t.dataset.preset] = true;
      render();
    } else if (t.matches('[data-found]')) {
      if (t.checked) delete adder.unticked[t.dataset.found]; else adder.unticked[t.dataset.found] = true;
      render();
    } else if (t.id === 'ai-count') {
      adder.count = IMPORT.clampCount(t.value);
      t.value = adder.count;
      $('#ai-prompt').textContent = adderPrompt();
    }
  });

  let notesTimer = 0;
  app.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.matches('[data-adder]')) {
      adder[t.dataset.adder] = t.value;
      if (t.dataset.adder === 'text') {
        // What was found belongs to the text that was checked.
        adder.found = null;
        adder.problem = '';
        $('#ai-found').innerHTML = '';
      } else {
        $('#ai-prompt').textContent = adderPrompt();
      }
      return;
    }
    if (!t.matches('[data-notes]')) return;
    const host = t.closest('[data-entry]');
    const e = host && state.log.find((x) => x.id === host.dataset.entry);
    if (!e) return;
    e.notes = t.value;
    unsaved = true;
    touch(e, 2500);   // wait for a pause in the typing before sending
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
    const was = hashFor();
    route((location.hash || '').replace('#', ''));
    if (hashFor() === was) return;
    render();
    window.scrollTo(0, 0);
  });

  // Unsaved keystrokes go to storage before the page is hidden or closed.
  window.addEventListener('pagehide', () => { if (unsaved) save(); });

  // A new day brings a new sheet, even if the page was left open overnight.
  function checkDay() {
    if (dayKey(new Date()) !== shownDay) render();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (unsaved) save();
    } else {
      checkDay();
      syncIfStale(20000);
    }
  });
  window.addEventListener('focus', () => { checkDay(); syncIfStale(20000); });
  window.addEventListener('online', () => syncIfStale(0));
  setInterval(checkDay, 60000);
  setInterval(() => { if (!document.hidden) syncIfStale(170000); }, 180000);

  // Another tab changed the saved data: follow it.
  window.addEventListener('storage', (ev) => {
    if (ev.key !== STORE_KEY || unsaved) return;
    state = loadState();
    invalidate();
    render();
  });

  render();
  startSync();
})();
