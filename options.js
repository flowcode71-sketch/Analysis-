'use strict'; /* Options indicators: S/R zones, Gamma levels, GEX 1-10, Options ladder, Key levels. Reads options.json (frozen). */
(() => {
  const MAP = { BTCUSDT: 'BTC', XAUUSD: 'GOLD' }, EXP = ['nearest', '0dte', 'week', 'month', 'all'], MET = ['gex', 'oi'];
  const NAMES = { zones: 'S/R zones', gamma: 'Gamma levels', top: 'GEX 1-10', ladder: 'Options ladder', keys: 'Key levels' };
  const DEF = {
    zones: { on: true },
    gamma: { on: false, expiry: 'nearest', metric: 'gex', bars: true, heat: false, colPos: '#2bb3a3', colNeg: '#ef6461', blur: 12, intensity: 60, width: 2, labels: true },
    top: { on: false, expiry: 'nearest', n: 10, from: 'whole', tags: true, colPos: '#2bb3a3', colNeg: '#ef6461' },
    ladder: { on: false, expiry: 'nearest', metric: 'gex', spacing: 1, change: true, pos: 'right', width: 150, contrast: 60 },
    keys: { on: false, n: 8, dist: 15, merge: 0.3, min: 1 } };
  const F = { zones: [],
    gamma: [['expiry', 'Expiry', 'sel', EXP, 'in'], ['metric', 'Metric', 'sel', MET, 'in'], ['bars', 'Profile bars', 'chk', 0, 'in'], ['heat', 'Heatmap', 'chk', 0, 'in'],
      ['colPos', 'Positive colour', 'col', 0, 'st'], ['colNeg', 'Negative colour', 'col', 0, 'st'], ['blur', 'Blur', 'num', 0, 'st'], ['intensity', 'Intensity %', 'num', 0, 'st'], ['width', 'Line width', 'num', 0, 'st'], ['labels', 'Labels', 'chk', 0, 'st']],
    top: [['expiry', 'Expiry', 'sel', EXP, 'in'], ['n', 'Levels (1-10)', 'num', 0, 'in'], ['from', 'Draw from', 'sel', ['whole', 'session'], 'st'], ['tags', 'Price tags', 'chk', 0, 'st'], ['colPos', 'Positive colour', 'col', 0, 'st'], ['colNeg', 'Negative colour', 'col', 0, 'st']],
    ladder: [['expiry', 'Expiry', 'sel', EXP, 'in'], ['metric', 'Metric', 'sel', MET, 'in'], ['spacing', 'Strike spacing (x)', 'num', 0, 'in'], ['change', 'Change since last run', 'chk', 0, 'in'], ['pos', 'Position', 'sel', ['right', 'left'], 'st'], ['width', 'Width px', 'num', 0, 'st'], ['contrast', 'Contrast %', 'num', 0, 'st']],
    keys: [['n', 'Levels (1-8)', 'num', 0, 'in'], ['dist', 'Max distance % from price', 'num', 0, 'in'], ['merge', 'Merge distance %', 'num', 0, 'in'], ['min', 'Minimum sources', 'num', 0, 'in']] };
  const clone = o => JSON.parse(JSON.stringify(o));
  let S = clone(DEF);
  try { const s = JSON.parse(localStorage.getItem('mc.opt')); if (s) for (const k in DEF) S[k] = { ...DEF[k], ...s[k] }; } catch {}
  const persist = () => { try { localStorage.setItem('mc.opt', JSON.stringify(S)); } catch {} };
  let data = null, err = '', prev = null, actx, ladderOpen = innerWidth > 700, kc = null;
  const el = (t, p = {}, ...k) => Object.assign(document.createElement(t), p, { }), $$ = id => document.getElementById(id);
  const cv = el('canvas'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3';
  const bar = el('div'); bar.style.cssText = 'font:12px system-ui;color:#8a9bb0;padding:4px 8px';
  const lb = el('button', { textContent: 'Ladder ▾', onclick: () => { ladderOpen = !ladderOpen; } });
  $$('wrap').append(cv); $$('alerts').after(bar);
  Object.keys(NAMES).forEach(k => { const l = el('label'), c = el('input', { type: 'checkbox', checked: S[k].on, onchange: e => { S[k].on = e.target.checked; persist(); } });
    l.append(c, ' ' + NAMES[k] + ' '); l.style.marginRight = '6px'; $$('inds').append(l); });
  /* ---- settings panel ---- */
  const panel = el('div'); panel.hidden = true;
  panel.style.cssText = 'position:fixed;right:8px;top:48px;z-index:20;background:#16212e;color:#d6e0ea;border:1px solid #2a3a4d;border-radius:8px;padding:10px;width:min(320px,92vw);font:13px system-ui;max-height:80vh;overflow:auto';
  let cur = 'gamma', tab = 'in', snap = null;
  function render() {
    panel.replaceChildren();
    const sel = el('select', { onchange: e => { cur = e.target.value; render(); } });
    Object.keys(NAMES).forEach(k => sel.append(el('option', { value: k, textContent: NAMES[k], selected: k === cur })));
    const tabs = el('div'); [['in', 'Inputs'], ['st', 'Style']].forEach(([t, n]) => tabs.append(el('button', { textContent: n, className: t === tab ? 'on' : '', onclick: () => { tab = t; render(); } })));
    panel.append(sel, tabs);
    const fs = F[cur].filter(f => f[4] === tab);
    if (!fs.length) panel.append(el('p', { textContent: 'No settings on this tab.' }));
    fs.forEach(([k, label, type, opts]) => {
      const row = el('label'); row.style.cssText = 'display:flex;justify-content:space-between;margin:6px 0;gap:8px'; row.append(label);
      let i;
      if (type === 'sel') { i = el('select', { onchange: e => { S[cur][k] = e.target.value; persist(); } }); opts.forEach(o => i.append(el('option', { value: o, textContent: o, selected: o === S[cur][k] }))); }
      else if (type === 'chk') i = el('input', { type: 'checkbox', checked: S[cur][k], onchange: e => { S[cur][k] = e.target.checked; persist(); } });
      else if (type === 'col') i = el('input', { type: 'color', value: S[cur][k], oninput: e => { S[cur][k] = e.target.value; persist(); } });
      else i = el('input', { type: 'number', value: S[cur][k], step: 'any', style: 'width:80px', onchange: e => { const v = +e.target.value; if (v >= 0) { S[cur][k] = v; persist(); } } });
      row.append(i); panel.append(row);
    });
    panel.append(el('button', { textContent: 'Defaults', onclick: () => { S[cur] = { ...DEF[cur], on: S[cur].on }; persist(); render(); } }),
      el('button', { textContent: 'Revert', onclick: () => { S[cur] = { ...snap[cur] }; persist(); render(); } }),
      el('button', { textContent: 'Done', onclick: () => { panel.hidden = true; } }));
  }
  $$('inds').append(el('button', { textContent: 'Options settings', onclick: () => { snap = clone(S); panel.hidden = !panel.hidden; if (!panel.hidden) render(); } }));
  document.body.append(panel);
  fetch('options.json', { cache: 'no-store' }).then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); })
    .then(j => data = j).catch(e => err = 'No options data yet (' + e.message + '). Run the GitHub workflow once.');
  const beep = () => { try { actx = actx || new AudioContext(); const o = actx.createOscillator(); o.connect(actx.destination); o.frequency.value = 880; o.start(); o.stop(actx.currentTime + .25); } catch {} };
  const fmt = n => n.toLocaleString('en', { maximumFractionDigits: n > 1000 ? 0 : 2 }), cmp = n => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  const rgba = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
  const rows = (a, e) => a.b[e] || [];
  const val = (r, m) => m === 'oi' ? r[2] : r[1];
  /* ---- price-based levels from the bars on the chart ---- */
  function priceLevels() {
    if (kc && Date.now() - kc.t < 1000 && kc.n === bars.length) return kc.v;
    const L = [], last = bars[bars.length - 1], d = 86400, c = Math.floor(last.t / d) * d, wk = Math.floor((last.t - 4 * d) / (7 * d)) * 7 * d + 4 * d;
    const D = new Date(last.t * 1000), ms = Date.UTC(D.getUTCFullYear(), D.getUTCMonth(), 1) / 1000, pm = Date.UTC(D.getUTCFullYear(), D.getUTCMonth() - 1, 1) / 1000;
    const rng = (s, e) => { const b = bars.filter(x => x.t >= s && x.t < e); return b.length && bars[0].t <= s ? { hi: Math.max(...b.map(x => x.high)), lo: Math.min(...b.map(x => x.low)), open: b[0].open } : null; };
    const add = (r, h, l) => { if (r) { if (h) L.push({ p: r.hi, s: h }); if (l) L.push({ p: r.lo, s: l }); } };
    add(rng(c - d, c), 'PDH', 'PDL'); add(rng(wk - 7 * d, wk), 'PWH', 'PWL'); add(rng(pm, ms), 'PMH', 'PML'); add(rng(wk, wk + d), 'MonH', 'MonL');
    [[c, 'DO'], [wk, 'WO'], [ms, 'MO']].forEach(([s, n]) => { const r = rng(s, 1e12); if (r) L.push({ p: r.open, s: n }); });
    const lo = Math.min(...bars.map(x => x.low)), hi = Math.max(...bars.map(x => x.high)), N = 60, bw = (hi - lo) / N || 1, bin = Array(N).fill(0);
    bars.forEach(b => { bin[Math.min(N - 1, Math.floor(((b.high + b.low + b.close) / 3 - lo) / bw))] += b.volume; });
    const tot = bin.reduce((x, y) => x + y, 0);
    if (tot > 0) { let p = bin.indexOf(Math.max(...bin)), a = p, z = p, acc = bin[p]; while (acc < 0.7 * tot && (a > 0 || z < N - 1)) { const u = a > 0 ? bin[a - 1] : -1, v = z < N - 1 ? bin[z + 1] : -1; if (u >= v) acc += bin[--a]; else acc += bin[++z]; }
      L.push({ p: lo + (p + .5) * bw, s: 'POC' }, { p: lo + (z + 1) * bw, s: 'VAH' }, { p: lo + a * bw, s: 'VAL' }); }
    kc = { t: Date.now(), n: bars.length, v: L }; return L;
  }
  function draw() {
    requestAnimationFrame(draw);
    try { drawAll(); } catch (e) { console.error(e); }
  }
  function drawAll() {
    const r = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
    const ready = typeof chart !== 'undefined' && chart && typeof main !== 'undefined' && main && bars.length, a = data && data.assets[MAP[sym]];
    lb.remove();
    if (!ready) return;
    if (!MAP[sym]) { bar.textContent = 'Options levels: BTC and gold only. Forex uses the TradingView widget, so site Key levels cannot be drawn there.'; return; }
    const px = bars[bars.length - 1].close;
    if (!a) { bar.textContent = err || 'No options data for ' + MAP[sym] + ' yet.'; if (S.keys.on) keysDraw(g, null, px); return; }
    const age = (Date.now() - new Date(a.asOf)) / 36e5;
    bar.innerHTML = `${a.source}. Updated ${new Date(a.asOf).toLocaleString('en-GB', { timeZone: 'Africa/Nairobi' })} EAT (${age.toFixed(0)}h ago). ` +
      `Price ${a.flip == null ? 'has no gamma flip' : px > a.flip ? 'is ABOVE flip (positive gamma)' : 'is BELOW flip (negative gamma)'}. GEX uses estimated dealer sign.` +
      (age > 72 ? ' <b style="color:#ef6461">DATA OLD</b>' : '') + (a.notes.length ? '<br>' + a.notes.join(' ') : '');
    if (S.ladder.on) bar.append(' ', lb);
    const W = chart.timeScale().width(), H = chart.panes()[0].getHeight(), y = p => main.priceToCoordinate(p);
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.font = '11px system-ui';
    const line = (p, col, wd, dash, txt, x0 = 0) => { const yy = y(p); if (yy == null) return; g.strokeStyle = col; g.lineWidth = wd; g.setLineDash(dash); g.beginPath(); g.moveTo(x0, yy); g.lineTo(W, yy); g.stroke(); g.setLineDash([]); if (txt) { g.fillStyle = col; g.fillText(txt, x0 + 6, yy - 4); } };
    const wallsOf = rs => rs.length ? { cw: rs.reduce((m, q) => q[1] > m[1] ? q : m), pw: rs.reduce((m, q) => q[1] < m[1] ? q : m), pk: rs.reduce((m, q) => Math.abs(q[1]) > Math.abs(m[1]) ? q : m) } : null;
    if (S.zones.on) { // Indicator 5
      const zone = (z, col, br) => { const y1 = y(z.hi), y2 = y(z.lo); if (y1 == null || y2 == null) return; g.fillStyle = col + (br ? '12' : '33'); g.fillRect(0, y1, W, y2 - y1); g.fillStyle = col;
        g.fillText(`${z.label}${br ? ' Broken' : ''} ${fmt(z.lo)}-${fmt(z.hi)} score ${z.score} @${z.strike}`, 6, y1 + 12); };
      a.resistance.forEach(z => zone(z, '#ef6461', px > z.hi)); a.support.forEach(z => zone(z, '#2bb3a3', px < z.lo));
    }
    if (a.flip != null && (S.zones.on || S.gamma.on)) line(a.flip, '#ffd400', 2, [], 'Gamma flip ' + fmt(a.flip));
    if (S.gamma.on) {
      const s = S.gamma, rs = rows(a, s.expiry), mx = Math.max(1e-9, ...rs.map(q => Math.abs(val(q, s.metric)))), wl = wallsOf(rs);
      if (!rs.length) bar.append(' Gamma levels: no contracts for expiry "' + s.expiry + '".');
      rs.forEach(q => { const yy = y(q[0]), v = val(q, s.metric), k = Math.abs(v) / mx; if (yy == null) return; const col = v >= 0 ? s.colPos : s.colNeg;
        const bh = 3 + k * 14; g.save(); g.shadowColor = col; g.shadowBlur = s.blur; g.fillStyle = rgba(col, Math.min(1, k * s.intensity / 100)); g.fillRect(0, yy - bh / 2, W, bh); g.restore();
        if (s.heat) { g.fillStyle = rgba(col, k * .15); g.fillRect(0, yy - 12, W, 24); }
        if (s.bars) { g.fillStyle = rgba(col, .8); g.fillRect(W - k * 90, yy - 2, k * 90, 4); } });
      if (wl) { const t = s.labels; line(wl.cw[0], s.colPos, s.width, [], t ? 'Call wall ' + fmt(wl.cw[0]) : ''); line(wl.pw[0], s.colNeg, s.width, [], t ? 'Put wall ' + fmt(wl.pw[0]) : ''); line(wl.pk[0], '#c58cff', s.width, [4, 4], t ? 'Peak GEX ' + fmt(wl.pk[0]) : ''); }
    }
    if (S.top.on) {
      const s = S.top, top = [...rows(a, s.expiry)].sort((p, q) => Math.abs(q[1]) - Math.abs(p[1])).slice(0, Math.min(10, Math.max(1, s.n)));
      const d = 86400, x0 = s.from === 'session' ? (typeof xOf === 'function' ? xOf(Math.floor(bars[bars.length - 1].t / d) * d) ?? 0 : 0) : 0;
      top.forEach((q, i) => { const col = q[1] >= 0 ? s.colPos : s.colNeg; line(q[0], col, i < 3 ? 2 : 1, i < 3 ? [] : [6, 4], `#${i + 1} ${cmp(q[1])}`, x0);
        const yy = y(q[0]); if (s.tags && yy != null) { g.fillStyle = col; g.fillRect(W - 62, yy - 8, 60, 16); g.fillStyle = '#0f1620'; g.fillText(fmt(q[0]), W - 58, yy + 4); } });
    }
    g.restore();
    if (S.ladder.on && ladderOpen) ladderDraw(g, a, W, H, y);
    if (S.keys.on) { g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); keysDraw(g, a, px, y); g.restore(); }
    // sound alert: entering a zone or crossing the flip
    if (prev != null && S.zones.on) { const inZ = p => [...a.resistance, ...a.support].some(z => p >= z.lo && p <= z.hi);
      if ((inZ(px) && !inZ(prev)) || (a.flip != null && (prev - a.flip) * (px - a.flip) < 0)) beep(); }
    prev = px;
  }
  function ladderDraw(g, a, W, H, y) {
    const s = S.ladder; let rs = rows(a, s.expiry); const k = Math.max(1, Math.round(s.spacing));
    if (k > 1) { const o = []; for (let i = 0; i < rs.length; i += k) { const c = rs.slice(i, i + k); o.push([c.reduce((t, q) => t + q[0], 0) / c.length, c.reduce((t, q) => t + q[1], 0), c.reduce((t, q) => t + q[2], 0), c.some(q => q[3] == null) ? null : c.reduce((t, q) => t + q[3], 0)]); } rs = o; }
    if (!rs.length) return;
    const mx = Math.max(1e-9, ...rs.map(q => Math.abs(val(q, s.metric)))), wl = wallsOf2(rs), x0 = s.pos === 'right' ? W - s.width : 0;
    const near = p => rs.reduce((m, q) => Math.abs(q[0] - p) < Math.abs(m[0] - p) ? q : m);
    const tag = new Map(); if (a.flip != null) tag.set(near(a.flip), 'FLIP'); if (wl) { tag.set(wl.cw, (tag.get(wl.cw) ? tag.get(wl.cw) + '+' : '') + 'CW'); tag.set(wl.pw, (tag.get(wl.pw) ? tag.get(wl.pw) + '+' : '') + 'PW'); }
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.font = '10px system-ui';
    rs.forEach((q, i) => { const yy = y(q[0]); if (yy == null) return; const v = val(q, s.metric), kk = Math.abs(v) / mx, nb = rs[i + 1] || rs[i - 1], hh = Math.max(10, nb ? Math.abs(y(nb[0]) - yy) : 12);
      g.fillStyle = rgba(v >= 0 ? '#2bb3a3' : '#ef6461', .1 + kk * s.contrast / 100 * .8); g.fillRect(x0, yy - hh / 2, s.width, hh - 1);
      g.fillStyle = '#e6eef7'; g.fillText(`${tag.get(q) ? tag.get(q) + ' ' : ''}${fmt(q[0])} ${cmp(v)}${s.change && q[3] != null ? ' ' + (q[3] > 0 ? '+' : '') + cmp(q[3]) : ''}`, x0 + 3, yy + 3); });
    g.restore();
  }
  const wallsOf2 = rs => rs.length ? { cw: rs.reduce((m, q) => q[1] > m[1] ? q : m), pw: rs.reduce((m, q) => q[1] < m[1] ? q : m) } : null;
  function keysDraw(g, a, px, y = p => main.priceToCoordinate(p)) {
    const s = S.keys, L = priceLevels().slice();
    if (a) { const wl = wallsOf2(rows(a, 'all')); if (wl) L.push({ p: wl.cw[0], s: 'CW', o: 1 }, { p: wl.pw[0], s: 'PW', o: 1 }); if (a.flip != null) L.push({ p: a.flip, s: 'FLIP', o: 1 });
      rows(a, 'all').filter(q => q[3] != null && q[3] > 0 && q[3] >= 0.2 * q[2]).sort((p, q) => q[3] - p[3]).slice(0, 2).forEach(q => L.push({ p: q[0], s: 'newOI', o: 1 })); }
    L.sort((p, q) => p.p - q.p); const cl = [], gap = px * s.merge / 100;
    L.forEach(l => { const c = cl[cl.length - 1]; if (c && l.p - c.max <= gap) { c.v.push(l); c.max = l.p; } else cl.push({ v: [l], max: l.p }); });
    const out = cl.map(c => ({ p: c.v.reduce((t, l) => t + l.p, 0) / c.v.length, src: [...new Set(c.v.map(l => l.s))], lo: c.v[0].p, hi: c.max }))
      .filter(c => Math.abs(c.p - px) / px * 100 <= s.dist && c.src.length >= s.min).sort((p, q) => q.src.length - p.src.length || Math.abs(p.p - px) - Math.abs(q.p - px)).slice(0, Math.min(8, s.n));
    out.forEach((c, i) => { const y1 = y(c.hi + gap / 2), y2 = y(c.lo - gap / 2), yy = y(c.p); if (yy == null) return; g.fillStyle = 'rgba(224,169,59,.15)'; g.fillRect(0, y1, g.canvas.width, y2 - y1);
      g.strokeStyle = '#e0a93b'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, yy); g.lineTo(g.canvas.width, yy); g.stroke(); g.fillStyle = '#e0a93b'; g.font = '11px system-ui'; g.fillText(`#${i + 1} ${fmt(c.p)} [${c.src.join(' ')}]`, 6, yy - 3); });
  }
  draw();
})();
