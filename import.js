/*
 * Topics from any AI: the prompt to copy into it, and how its answer is read.
 *
 * The Android app's ImportText.kt does the same, and its repository has a
 * script (tools/check_import.mjs) that checks the two agree. Change them
 * together.
 *
 * The answer is plain lines rather than JSON: an answer that is cut off, or
 * has one bad quote, still gives every topic up to there.
 */
(function () {
  'use strict';

  const DOMAIN_GAP = '[write your domain here]';
  const COUNT_MIN = 5;
  const COUNT_MAX = 100;
  const COUNT_DEFAULT = 20;
  const MAX_TOPICS = 500;   // the most topics taken from one answer
  const EXAMPLE = 'Knife skills | Cutting food safely and evenly | claw grip; rocking cut; sharpening';

  // [key, label, how the prompt says it]
  const LEVELS = [
    ['beginner', 'Beginner', 'Beginner'],
    ['intermediate', 'Intermediate', 'Intermediate'],
    ['advanced', 'Advanced', 'Advanced'],
    ['mixed', 'Mixed', 'Mixed, from beginner to advanced']
  ];

  // Cleans a title the way typed ones are: one space between words, at most 80 characters.
  const cleanTitle = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 80);

  function clampCount(n) {
    const v = Math.round(Number(n)) || COUNT_DEFAULT;
    return Math.min(COUNT_MAX, Math.max(COUNT_MIN, v));
  }

  // The prompt to copy. `domains` is one or several, separated by commas.
  function prompt(domains, count, level) {
    const names = String(domains).split(/[,\n]/).map(cleanTitle).filter(Boolean);
    const lv = LEVELS.find((l) => l[0] === level) || LEVELS[0];
    return [
      'Create a list of study topics for me.',
      '',
      'Domains: ' + (names.join(', ') || DOMAIN_GAP),
      'Topics per domain: ' + clampCount(count),
      'Level: ' + lv[2],
      '',
      'Rules:',
      '- For each domain, write a line "Domain: " and its name, then one topic per line.',
      '- Write each topic as: name | one-line description | three key ideas separated by semicolons',
      '- A name is 1 to 6 words and is one specific thing to study, not the domain itself.',
      '- Match the level, put the simplest topics first, and do not repeat topics.',
      '- No numbering, links or other text. Put the whole answer in one code block.',
      '',
      'Example:',
      'Domain: Cooking',
      EXAMPLE
    ].join('\n');
  }

  const ODD_SPACE = /[\u00a0\u2007\u202f\t]/g;
  const NO_WIDTH = /[\u200b\u2060\ufeff]/g;
  const QUOTED = /^ *> ?/;
  const LEADER = /^ *(?:[-*•·–]|\d{1,3}[.)]) +(?:\[[ xX]\] +)?/;
  const HEADING = /^ *#{1,6} +/;
  const DOMAIN = /^domain(?: *\d+)? *: *(.+)$/i;
  const COUNTED = / *\(\d+ topics?\)$/i;
  const WRAPPED = /^["“'`*_]+(.*?)["”'`*_]+$/;
  const RULER = /^:?-+:?$/;
  const HEADER_NAME = /^(?:topic|name|title|topic name)$/i;
  const ROW_NUMBER = /^\d{1,3}[.)]?$/;
  const TITLE_END = /: +| +[–—-] +/;

  function tidy(s) {
    const t = s.replace(/\*\*/g, '').trim();
    const m = WRAPPED.exec(t);
    return (m ? m[1] : t).trim();
  }

  const domainName = (s) =>
    cleanTitle(tidy(s.split('|')[0]).replace(COUNTED, '').replace(/[: ]+$/, '')).slice(0, 40).trim();

  function keysOf(s) {
    const semi = s.indexOf(';') >= 0;
    const seen = {};
    return s.split(semi ? ';' : ',')
      .map((k) => tidy(k).replace(/[. ]+$/, ''))
      .map((k) => (semi ? k : k.replace(/^and +/i, '')))
      .filter(Boolean)
      .map((k) => k.slice(0, 80))
      .filter((k) => { const l = '$' + k.toLowerCase(); return seen[l] ? false : (seen[l] = true); })
      .slice(0, 6);
  }

  function draft(title, desc, keys) {
    const t = cleanTitle(tidy(title).replace(/[: ]+$/, ''));
    if (!t) return null;
    return { t: t, d: tidy(desc).replace(/ +/g, ' ').replace(/[. ]+$/, '').slice(0, 300), k: keysOf(keys) };
  }

  // Reads "name | description | idea; idea; idea", or a row of a Markdown table.
  function pipeLine(line) {
    const row = line.trim();
    const table = row[0] === '|';
    let cells = row.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    if (cells.every((c) => !c || RULER.test(c))) return null;
    if (table && cells.length > 2 && (ROW_NUMBER.test(cells[0]) || cells[0] === '#')) cells = cells.slice(1);
    if (HEADER_NAME.test(tidy(cells[0])) && /description/i.test(cells[1] || '')) return null;
    return draft(cells[0], cells[1] || '', cells.slice(2).join(';'));
  }

  // Reads an AI's answer into [{ name, topics: [{ t, d, k }] }]. A domain starts
  // at a "Domain:" line or, when there are none, at a Markdown heading. Anything
  // before the first one is left out, and so is chat: a line counts as a topic
  // when it has a "|", a bullet or a number.
  function parse(text) {
    const lines = String(text).replace(ODD_SPACE, ' ').replace(NO_WIDTH, '').split(/\r\n|\n|\r/).map((l) => l.replace(QUOTED, ''));
    const named = (line) => {
      const m = DOMAIN.exec(tidy(line.replace(HEADING, '').replace(LEADER, '')));
      return m ? m[1] : null;
    };
    const headings = !lines.some((l) => named(l) !== null);

    const out = [];
    let cur = null;
    let indent = -1;      // of the domain's first bullet: deeper ones are notes on a topic
    let total = 0;
    lines.forEach((line) => {
      if (!line.trim() || line.trim().indexOf('```') === 0) return;
      const isHeading = HEADING.test(line);
      let name = named(line);
      if (name === null && headings && isHeading && line.indexOf('|') < 0) name = line.replace(HEADING, '');
      if (name !== null) {
        const n = domainName(name);
        if (!n) return;
        cur = out.find((d) => d.name.toLowerCase() === n.toLowerCase());
        if (!cur) {
          cur = { name: n, topics: [], seen: {} };
          out.push(cur);
        }
        indent = -1;
        return;
      }
      if (!cur || isHeading || line.trim() === EXAMPLE || total >= MAX_TOPICS) return;
      const bare = line.replace(LEADER, '');
      let t;
      if (line.indexOf('|') >= 0) {
        t = pipeLine(bare);
      } else {
        if (bare === line) return;
        const depth = line.length - line.replace(/^ +/, '').length;
        if (indent < 0) indent = depth;
        if (depth > indent) return;
        const plain = bare.replace(/\*\*/g, '');
        const end = TITLE_END.exec(plain);
        t = end ? draft(plain.slice(0, end.index), plain.slice(end.index + end[0].length), '') : draft(plain, '', '');
      }
      if (!t || cur.seen['$' + t.t.toLowerCase()]) return;
      cur.seen['$' + t.t.toLowerCase()] = true;
      cur.topics.push(t);
      total++;
    });
    return out.filter((d) => d.topics.length).map((d) => ({ name: d.name, topics: d.topics }));
  }

  window.TOPIC_IMPORT = {
    LEVELS: LEVELS, COUNT_MIN: COUNT_MIN, COUNT_MAX: COUNT_MAX, COUNT_DEFAULT: COUNT_DEFAULT,
    clampCount: clampCount, prompt: prompt, parse: parse
  };
})();
