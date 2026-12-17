/*
 * Your notes as Markdown: one file per drawn topic, and a zip to carry them
 * home in one download. The files open as they are in Obsidian, Notion or
 * any text editor.
 *
 * The Android app's ExportMd.kt writes the same files, and its repository
 * has a script (tools/check_export.mjs) that checks the two agree on shared
 * samples. Change them together.
 */
(function () {
  'use strict';

  const WORDS = { ok: 'remembered', shaky: 'shaky', stop: 'stopped reviewing' };

  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const lf = (s) => String(s || '').replace(/\r\n?/g, '\n');

  // Characters that file systems or note apps will not take in a name.
  const BAD_NAME = /[\\/:*?"<>|#^[\]\u0000-\u001f\u007f]/g;

  // One topic as a Markdown file. `x` holds what the app works out for it:
  // { status, finished, planTitle, plan: [{ heading, minutes, done }],
  //   reviews: [{ day, result }], explanation }.
  function markdown(e, x) {
    const dated = !!(e.start && e.end);
    const plan = x.plan || [];
    const reviews = x.reviews || [];

    // Front matter in JSON's quoting, which YAML reads as it is.
    const front = ['---', 'title: ' + JSON.stringify(e.title), 'domain: ' + JSON.stringify(e.domainName)];
    if (e.group) front.push('group: ' + JSON.stringify(e.group));
    front.push('status: ' + JSON.stringify(x.status));
    front.push('drawn: ' + e.date);
    if (dated) front.push('start: ' + e.start, 'end: ' + e.end);
    if (x.finished) front.push('finished: ' + x.finished);
    const tag = slug(e.domainName);
    front.push('tags: [topic-draw' + (tag ? ', ' + tag : '') + ']', '---');

    const blocks = [front.join('\n'), '# ' + e.title];
    if (e.desc) blocks.push(/[.!?]$/.test(e.desc) ? e.desc : e.desc + '.');
    if (e.keys.length) blocks.push('## Key ideas\n\n' + e.keys.map((k) => '- ' + k).join('\n'));
    if (dated && plan.length) {
      blocks.push('## ' + x.planTitle + '\n\n' +
        plan.map((s) => '- [' + (s.done ? 'x' : ' ') + '] ' + s.heading + ' (' + s.minutes + ')').join('\n'));
    }
    if (e.notes.trim()) blocks.push('## Notes\n\n' + lf(e.notes).replace(/^(?:[ \t]*\n)+/, '').trimEnd());
    if (reviews.length) blocks.push('## Reviews\n\n' + reviews.map((r) => '- ' + r.day + ': ' + WORDS[r.result]).join('\n'));
    const text = lf(x.explanation).trim();
    if (text) {
      // Its headings go one level down, so that they sit under this one.
      blocks.push('## Explanation (written on this phone)\n\n' +
        text.split('\n').map((line) => line.replace(/^(#{1,5}) /, '#$1 ')).join('\n'));
    }
    return blocks.join('\n\n') + '\n';
  }

  // "2026-12-15 Exposure triangle.md": the first day, then the title. A name
  // already in `taken` (an object used as a set, of lowercase names) gets
  // " (2)", " (3)"... so that no file overwrites another in the same export.
  function fileName(e, taken) {
    const day = e.start && e.end ? e.start : e.date;
    const title = String(e.title || '').replace(BAD_NAME, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).trimEnd() || 'Untitled';
    let name = day + ' ' + title + '.md';
    for (let n = 2; taken[name.toLowerCase()]; n++) name = day + ' ' + title + ' (' + n + ').md';
    taken[name.toLowerCase()] = true;
    return name;
  }

  let crcTable = null;

  function crc32(bytes) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
      }
    }
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // A zip of text files, stored as they are: notes are small, and every
  // system can open a zip like this. Names are UTF-8 (flag bit 11), so titles
  // in any language come through. `files` is [{ name, text }].
  function zip(files, when) {
    const enc = new TextEncoder();
    const d = when || new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parts = [];
    const central = [];
    let offset = 0;

    files.forEach((f) => {
      const name = enc.encode(f.name);
      const data = enc.encode(f.text);
      const crc = crc32(data);

      const local = new Uint8Array(30 + name.length);
      const l = new DataView(local.buffer);
      l.setUint32(0, 0x04034b50, true);   // local file header
      l.setUint16(4, 20, true);           // version needed: 2.0
      l.setUint16(6, 0x0800, true);       // the name is UTF-8
      l.setUint16(8, 0, true);            // stored
      l.setUint16(10, time, true);
      l.setUint16(12, date, true);
      l.setUint32(14, crc, true);
      l.setUint32(18, data.length, true);
      l.setUint32(22, data.length, true);
      l.setUint16(26, name.length, true);
      local.set(name, 30);
      parts.push(local, data);

      const c = new Uint8Array(46 + name.length);
      const v = new DataView(c.buffer);
      v.setUint32(0, 0x02014b50, true);   // central directory header
      v.setUint16(4, 20, true);           // made by: 2.0
      v.setUint16(6, 20, true);
      v.setUint16(8, 0x0800, true);
      v.setUint16(10, 0, true);
      v.setUint16(12, time, true);
      v.setUint16(14, date, true);
      v.setUint32(16, crc, true);
      v.setUint32(20, data.length, true);
      v.setUint32(24, data.length, true);
      v.setUint16(28, name.length, true);
      v.setUint32(42, offset, true);      // where its local header starts
      c.set(name, 46);
      central.push(c);

      offset += local.length + data.length;
    });

    const size = central.reduce((n, c) => n + c.length, 0);
    const end = new Uint8Array(22);
    const x = new DataView(end.buffer);
    x.setUint32(0, 0x06054b50, true);     // end of central directory
    x.setUint16(8, files.length, true);
    x.setUint16(10, files.length, true);
    x.setUint32(12, size, true);
    x.setUint32(16, offset, true);

    const out = new Uint8Array(offset + size + end.length);
    let at = 0;
    parts.concat(central, [end]).forEach((p) => { out.set(p, at); at += p.length; });
    return out;
  }

  window.TOPIC_EXPORT = { markdown: markdown, fileName: fileName, zip: zip };
})();
