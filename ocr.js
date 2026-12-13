// Reads a grid timetable: weekdays down the left, period times across the top.
function parseTimetable(words) {
  const w = words.map(x => ({ t: x.text.trim(), x: (x.bbox.x0 + x.bbox.x1) / 2, y: (x.bbox.y0 + x.bbox.y1) / 2 })).filter(x => x.t);
  const days = w.filter(x => /^(mon|tue|wed|thu|fri|sat)(day|sday|nesday|rsday|urday)?\W*$/i.test(x.t)).sort((a, b) => a.y - b.y);
  if (!days.length) return [];
  const width = Math.max(...w.map(x => x.x)), cols = [];
  w.filter(x => x.y < days[0].y).sort((a, b) => a.x - b.x).forEach(x => {
    const times = (x.t.match(/\d{1,2}[:.]\d{2}/g) || []).map(s => {
      let [h, m] = s.split(/[:.]/).map(Number); if (h < 8) h += 12;
      return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
    });
    if (!times.length) return;
    const last = cols[cols.length - 1];
    if (last && x.x - last.x < width * 0.05) last.times.push(...times); else cols.push({ x: x.x, times });
  });
  cols.forEach(c => c.times.sort());
  const gap = days.length > 1 ? (days[days.length - 1].y - days[0].y) / (days.length - 1) : 60;
  const gridLeft = Math.max(...days.map(d => d.x)), rows = [];
  days.forEach(d => cols.forEach(c => {
    if (c.times.length < 2) return;
    const text = w.filter(x => x.x > gridLeft + 20 && Math.abs(x.y - d.y) < gap / 2 &&
      cols.reduce((a, b) => Math.abs(b.x - x.x) < Math.abs(a.x - x.x) ? b : a) === c)
      .sort((a, b) => a.y - b.y || a.x - b.x).map(x => x.t).join(' ').replace(/[|_\[\]]/g, '').trim();
    if (text.length < 2 || /lunch|break/i.test(text)) return;
    const code = (text.match(/\b[A-Z]{1,4}\d{2,4}[A-Z]?\b/) || [''])[0];
    rows.push({ day: 'sun mon tue wed thu fri sat'.split(' ').indexOf(d.t.slice(0, 3).toLowerCase()),
      name: text.replace(code, '').trim() || code, code, type: /\blab\b|practical/i.test(text) ? 'Practical' : 'Theory',
      from: c.times[0], to: c.times[c.times.length - 1], units: 1 });
  }));
  return rows;
}
