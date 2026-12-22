(function () {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = (v, d = 0) => Number(v).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const compact = v => { const a = Math.abs(v); return a >= 1e6 ? fmt(v / 1e6, 2) + 'M' : a >= 1e4 ? fmt(v / 1e3, 1) + 'k' : fmt(v, a < 10 ? 1 : 0); };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gauss(r) { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
const kpiHTML = rows => rows.map(([l, v, s, h]) => `<div class="kpi${h ? ' hot' : ''}"><div class="l">${esc(l)}</div><div class="v">${esc(v)}</div><div class="s">${esc(s)}</div></div>`).join('');

/* ================= Page motion ================= */
const nav = document.querySelector('.nav');
const onScroll = () => nav.classList.toggle('solid', scrollY > 40);
addEventListener('scroll', onScroll, { passive: true }); onScroll();

if (!reduce && 'IntersectionObserver' in window) {
  document.documentElement.classList.add('anim');
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.rv').forEach(el => io.observe(el));
}

document.querySelectorAll('.glow').forEach(el => {
  el.addEventListener('pointermove', e => {
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--mx', x * 100 + '%'); el.style.setProperty('--my', y * 100 + '%');
    if (!reduce && el.classList.contains('tilt')) el.style.transform = `rotateX(${((0.5 - y) * 10).toFixed(2)}deg) rotateY(${((x - 0.5) * 12).toFixed(2)}deg)`;
  });
  el.addEventListener('pointerleave', () => { el.style.transform = ''; });
});

// play background videos only while visible (saves battery); none under reduced motion
const vids = document.querySelectorAll('video');
if (reduce) vids.forEach(v => { v.removeAttribute('autoplay'); v.pause(); });
else if ('IntersectionObserver' in window) {
  const vo = new IntersectionObserver(es => es.forEach(e => {
    const v = e.target;
    if (e.isIntersecting) { if (v.preload === 'none') v.preload = 'auto'; const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause();
  }), { rootMargin: '200px' });
  vids.forEach(v => vo.observe(v));
}

/* ================= Demo 1: Forecasting ================= */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PRE = {
  revenue() {
    const r = rng(7), seas = [-14, -18, -6, -2, 1, -3, -5, -1, 4, 9, 26, 38], rows = [];
    for (let i = 0; i < 48; i++) rows.push({ label: MON[i % 12] + ' ' + (2023 + Math.floor(i / 12)), value: Math.round((120 + 1.6 * i + seas[i % 12] * (1 + i / 80) + gauss(r) * 4) * 1000) });
    return { rows, m: 12, h: 12, unit: '$', per: 'month', next: k => { const j = 47 + k; return MON[j % 12] + ' ' + (2023 + Math.floor(j / 12)); } };
  },
  dau() {
    const r = rng(11), wk = [300, 450, 480, 420, 150, -700, -1100], rows = [];
    const day = i => new Date(2026, 6, 20 + i), lab = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    for (let i = 0; i < 140; i++) { const d = day(i); rows.push({ label: lab(d), value: Math.round(8200 + i * 14 + wk[(d.getDay() + 6) % 7] + gauss(r) * 260) }); }
    return { rows, m: 7, h: 28, unit: '', per: 'day', next: k => lab(day(139 + k)) };
  }
};

function hw(y, m, a, b, g) {
  const n = y.length; let s1 = 0, s2 = 0;
  for (let i = 0; i < m; i++) { s1 += y[i]; s2 += y[i + m]; }
  s1 /= m; s2 /= m;
  let T = (s2 - s1) / m, L = s1 + T * (m - 1) / 2;
  const S = new Array(n), err = [];
  for (let i = 0; i < m; i++) S[i] = y[i] - (s1 + T * (i - (m - 1) / 2));
  let sse = 0;
  for (let t = m; t < n; t++) {
    const f = L + T + S[t - m], e = y[t] - f; sse += e * e; err.push(e);
    const Ln = a * (y[t] - S[t - m]) + (1 - a) * (L + T);
    T = b * (Ln - L) + (1 - b) * T; L = Ln;
    S[t] = g * (y[t] - L) + (1 - g) * S[t - m];
  }
  return { sse, L, T, S, err, a, b, g, m, n };
}
const hwFore = (md, h) => Array.from({ length: h }, (_, i) => md.L + (i + 1) * md.T + md.S[md.n - md.m + (i % md.m)]);
function hwBest(y, m) {
  let best = null;
  for (let ai = 0; ai < 10; ai++) for (const b of [0.01, 0.05, 0.1, 0.2, 0.3]) for (let gi = 0; gi < 10; gi++) {
    const r = hw(y, m, 0.05 + ai * 0.1, b, 0.05 + gi * 0.1);
    if (!best || r.sse < best.sse) best = r;
  }
  return best;
}
function ticks(a, b, c) {
  const span = (b - a) || Math.abs(a) || 1, p = 10 ** Math.floor(Math.log10(span / c));
  const st = [1, 2, 2.5, 5, 10].map(k => k * p).find(s => span / s <= c) || 10 * p;
  const lo = Math.floor(a / st) * st, hi = Math.ceil(b / st) * st, out = [];
  for (let v = lo; v <= hi + st * 1e-6; v += st) out.push(v);
  return { out, lo, hi: hi > lo ? hi : lo + st };
}

let D = null; const F = {};
function setPreset(k) { D = PRE[k](); $('fm').value = String(D.m); $('fh').value = D.h; runF(); }
function runF() {
  const m = +$('fm').value, H = +$('fh').value;
  $('fhv').textContent = H; $('fmsg').textContent = '';
  const y = D.rows.map(r => r.value), n = y.length;
  if (n < 2 * m + 3) { $('fmsg').textContent = `This data has ${n} rows. A season length of ${m} needs at least ${2 * m + 3}.`; return; }
  const test = Math.min(m, n - 2 * m), tr = y.slice(0, n - test), act = y.slice(n - test);
  const bt = hwFore(hwBest(tr, m), test), nv = act.map((_, i) => tr[tr.length - m + (i % m)]);
  const mape = p => { let s = 0, c = 0; act.forEach((a, i) => { if (a) { s += Math.abs((a - p[i]) / a); c++; } }); return c ? s / c * 100 : NaN; };
  const md = hwBest(y, m), fc = hwFore(md, H);
  const sig = Math.sqrt(md.err.reduce((s, e) => s + e * e, 0) / md.err.length);
  const band = fc.map((_, k) => { let v = 1; for (let j = 1; j <= k; j++) v += (md.a * (1 + j * md.b)) ** 2; return 1.2816 * sig * Math.sqrt(v); });
  const labels = D.rows.map(r => r.label); for (let k = 1; k <= H; k++) labels.push(D.next(k));
  Object.assign(F, { y, fc, band, bt, labels, unit: D.unit, n, md });
  const avg = a => a.reduce((s, v) => s + v, 0) / a.length, last = y.slice(-H), ch = (avg(fc) / avg(last) - 1) * 100;
  const pk = fc.indexOf(Math.max(...fc)), mm = mape(bt), mb = mape(nv);
  $('fkpis').innerHTML = kpiHTML([
    [`Average per ${D.per}, next ${H}`, D.unit + compact(avg(fc)), `${ch >= 0 ? '+' : ''}${fmt(ch, 1)}% vs previous ${last.length}`, 1],
    ['Backtest error (MAPE)', fmt(mm, 1) + '%', `Seasonal-naive baseline: ${fmt(mb, 1)}%`, 0],
    ['Peak period ahead', labels[n + pk], `${D.unit}${compact(fc[pk])} expected`, 0]
  ]);
  $('fparams').textContent = `Holt-Winters additive · α ${md.a.toFixed(2)} · β ${md.b} · γ ${md.g.toFixed(2)} · season ${m}. Shaded band: 80% interval. Dashed: backtest on the last ${test} periods.`;
  drawF(true); readF(n - 1);
}
function drawF(animate) {
  const svg = $('fchart'); if (!F.y) return;
  const W = Math.max(300, svg.clientWidth), H = 320, P = { l: 58, r: 16, t: 18, b: 32 };
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const { y, fc, band: bd, bt, n } = F, N = n + fc.length;
  const tk = ticks(Math.min(...y, ...fc.map((v, i) => v - bd[i])), Math.max(...y, ...fc.map((v, i) => v + bd[i])), 5);
  const X = i => P.l + (W - P.l - P.r) * i / (N - 1), Y = v => P.t + (H - P.t - P.b) * (1 - (v - tk.lo) / (tk.hi - tk.lo));
  const path = pts => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const dr = animate && !reduce ? ' draw' : '', pl = animate && !reduce ? ' pathLength="1"' : '';
  let s = '';
  for (const t of tk.out) s += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(t)}" y2="${Y(t)}" class="grid"/><text x="${P.l - 8}" y="${Y(t) + 4}" text-anchor="end" class="ax">${esc(F.unit + compact(t))}</text>`;
  s += `<rect x="${X(n - 1)}" y="${P.t}" width="${X(N - 1) - X(n - 1)}" height="${H - P.t - P.b}" class="fzone"/>`;
  const up = fc.map((v, i) => [X(n + i), Y(v + bd[i])]), dn = fc.map((v, i) => [X(n + i), Y(v - bd[i])]).reverse();
  s += `<path d="${path([[X(n - 1), Y(y[n - 1])], ...up, ...dn])}Z" class="bandp"/>`;
  s += `<path d="${path(y.map((v, i) => [X(i), Y(v)]))}" class="hist${dr}"${pl}/>`;
  s += `<path d="${path(bt.map((v, i) => [X(n - bt.length + i), Y(v)]))}" class="bt"/>`;
  s += `<path d="${path([[X(n - 1), Y(y[n - 1])], ...fc.map((v, i) => [X(n + i), Y(v)])])}" class="fc${dr}"${pl}/>`;
  const step = Math.ceil(N / Math.max(2, Math.floor((W - P.l) / 96)));
  for (let i = 0; i < N - step / 2; i += step) s += `<text x="${X(i)}" y="${H - 9}" text-anchor="${i ? 'middle' : 'start'}" class="ax">${esc(F.labels[i])}</text>`;
  s += `<text x="${X(n - 1) + 8}" y="${P.t + 16}" class="lbl" fill="var(--cyan)">Forecast</text>`;
  s += `<text x="${Math.max(P.l + 4, X(n - bt.length) - 6)}" y="${P.t + 16}" text-anchor="end" class="lbl" fill="var(--teal)">Backtest</text>`;
  s += `<line id="fcur" y1="${P.t}" y2="${H - P.b}" class="cur" x1="-9" x2="-9"/>`;
  svg.innerHTML = s;
  Object.assign(F, { X, P, W, N });
}
function readF(i) {
  const n = F.n, lab = F.labels[i], u = F.unit; let t;
  if (i < n) {
    t = `${lab} · actual ${u}${fmt(F.y[i])}`;
    const bi = i - (n - F.bt.length); if (bi >= 0) t += ` · backtest ${u}${fmt(F.bt[bi])}`;
  } else {
    const k = i - n;
    t = `${lab} · forecast ${u}${fmt(F.fc[k])} · 80% range ${u}${fmt(F.fc[k] - F.band[k])} to ${u}${fmt(F.fc[k] + F.band[k])}`;
  }
  $('fread').textContent = t;
  const c = $('fcur'); if (c && F.X) { const x = F.X(i); c.setAttribute('x1', x); c.setAttribute('x2', x); }
}
function parseCsv(txt) {
  const rows = [];
  for (const line of txt.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const c = line.split(/[,;\t]/).map(s => s.trim().replace(/^"|"$/g, ''));
    const v = parseFloat(c[c.length - 1].replace(/[$\s]/g, ''));
    if (!isFinite(v)) continue;
    rows.push({ label: c.length > 1 ? c[0] : String(rows.length + 1), value: v });
  }
  return rows;
}
function useCsv(txt) {
  const rows = parseCsv(txt);
  if (rows.length < 5) { $('fmsg').textContent = 'Could not read enough rows. Use two columns per line: period,value.'; return; }
  D = { rows, m: +$('fm').value, h: +$('fh').value, unit: '', per: 'period', next: k => '+' + k };
  $('fpre').value = 'custom'; runF();
}
$('fpre').addEventListener('change', e => { if (e.target.value === 'custom') { $('fdet').open = true; $('fcsv').focus(); } else setPreset(e.target.value); });
$('fm').addEventListener('change', runF);
$('fh').addEventListener('input', runF);
$('frun').addEventListener('click', () => useCsv($('fcsv').value));
$('ffile').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { $('fcsv').value = t; useCsv(t); }); });
$('fdl').addEventListener('click', () => {
  if (!F.fc) return;
  const q = x => /[,"]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x;
  const csv = ['period,forecast,low_80,high_80', ...F.fc.map((v, i) => [q(String(F.labels[F.n + i])), v.toFixed(2), (v - F.band[i]).toFixed(2), (v + F.band[i]).toFixed(2)].join(','))].join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'forecast.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
const fsvg = $('fchart');
fsvg.addEventListener('pointermove', e => {
  if (!F.X) return;
  const r = fsvg.getBoundingClientRect(), i = Math.round((e.clientX - r.left - F.P.l) / (F.W - F.P.l - F.P.r) * (F.N - 1));
  readF(Math.max(0, Math.min(F.N - 1, i)));
});
const fro = new ResizeObserver(() => { if (F.y && Math.abs(fsvg.clientWidth - (F.W || 0)) > 2) { drawF(false); readF(F.n - 1); } });
fro.observe(fsvg);
setPreset('revenue');

/* ================= Demo 2: Churn ================= */
const FEAT = [['tenure', 'Tenure'], ['spend', 'Monthly spend'], ['tickets', 'Support tickets'], ['inactive', 'Days inactive'], ['annual', 'Annual contract'], ['autopay', 'Autopay on']];
const ACT = { tenure: 'Schedule an onboarding check-in call', spend: 'Review plan fit or offer a right-sized plan', tickets: 'Escalate open issues to senior support', inactive: 'Send a re-engagement campaign', annual: 'Offer an annual plan discount', autopay: 'Prompt the customer to switch on autopay' };
let CM, CT, seed = 3;
function genCust(s, n) {
  const r = rng(s), out = [];
  for (let i = 0; i < n; i++) {
    const tenure = Math.max(1, Math.round(r() ** 1.4 * 72));
    const annual = r() < 0.2 + tenure / 160 ? 1 : 0, autopay = r() < 0.55 ? 1 : 0;
    const spend = Math.round(Math.min(150, Math.max(20, 65 + gauss(r) * 22)));
    const tickets = Math.min(8, Math.floor(-Math.log(1 - r()) * 1.3));
    const inactive = Math.min(60, Math.round(-Math.log(1 - r()) * 9));
    const z = -0.2 - 0.05 * tenure + 0.014 * (spend - 65) + 0.5 * tickets - 1.5 * annual + 0.065 * inactive - 0.6 * autopay + gauss(r) * 0.4;
    out.push({ id: 'C-' + (10400 + i), tenure, spend, tickets, inactive, annual, autopay, y: r() < 1 / (1 + Math.exp(-z)) ? 1 : 0 });
  }
  return out;
}
function trainLR(data) {
  const keys = FEAT.map(f => f[0]), mu = {}, sd = {};
  for (const k of keys) { const v = data.map(d => d[k]); mu[k] = v.reduce((a, b) => a + b, 0) / v.length; sd[k] = Math.sqrt(v.reduce((a, b) => a + (b - mu[k]) ** 2, 0) / v.length) || 1; }
  const X = data.map(d => keys.map(k => (d[k] - mu[k]) / sd[k])), Y = data.map(d => d.y), n = X.length, J = keys.length;
  let w = new Array(J).fill(0), b = 0;
  for (let it = 0; it < 600; it++) {
    const gw = new Array(J).fill(0); let gb = 0;
    for (let i = 0; i < n; i++) {
      let z = b; for (let j = 0; j < J; j++) z += w[j] * X[i][j];
      const e = 1 / (1 + Math.exp(-z)) - Y[i]; gb += e;
      for (let j = 0; j < J; j++) gw[j] += e * X[i][j];
    }
    b -= 0.5 * gb / n; w = w.map((v, j) => v - 0.5 * (gw[j] / n + 0.001 * v));
  }
  return { keys, mu, sd, w, b };
}
const prob = (m, d) => { let z = m.b; m.keys.forEach((k, j) => { z += m.w[j] * (d[k] - m.mu[k]) / m.sd[k]; }); return 1 / (1 + Math.exp(-z)); };
function auc(ps, ys) {
  const idx = ps.map((_, i) => i).sort((a, b) => ps[a] - ps[b]); let rs = 0, np = 0, nn = 0;
  idx.forEach((i, rank) => { if (ys[i]) { rs += rank + 1; np++; } else nn++; });
  return np && nn ? (rs - np * (np + 1) / 2) / (np * nn) : NaN;
}
function fitChurn() {
  const all = genCust(seed, 2400), cut = Math.round(all.length * 0.7);
  CM = trainLR(all.slice(0, cut)); CT = all.slice(cut);
  CT.forEach(d => { d.p = prob(CM, d); });
  CM.auc = auc(CT.map(d => d.p), CT.map(d => d.y));
  const rate = all.reduce((s, d) => s + d.y, 0) / all.length;
  $('cinfo').textContent = `Trained on ${fmt(cut)} customers and tested on ${fmt(CT.length)} it never saw. Churn rate in this sample: ${fmt(rate * 100, 1)}%.`;
  drawImp(); evalTh(); scoreC(); topList();
}
function evalTh() {
  const t = +$('cth').value / 100; $('cthv').textContent = t.toFixed(2);
  let tp = 0, fp = 0, fn = 0, tn = 0;
  CT.forEach(d => { const f = d.p >= t; if (f && d.y) tp++; else if (f) fp++; else if (d.y) fn++; else tn++; });
  const acc = (tp + tn) / CT.length, pre = tp / ((tp + fp) || 1), rec = tp / ((tp + fn) || 1);
  $('ckpis').innerHTML = kpiHTML([
    ['ROC AUC on test set', fmt(CM.auc, 3), '1.0 is perfect ranking, 0.5 is random', 1],
    [`Recall at ${t.toFixed(2)}`, fmt(rec * 100, 0) + '%', `${tp} of ${tp + fn} churners caught`, 0],
    ['Precision', fmt(pre * 100, 0) + '%', `${tp + fp} flagged · accuracy ${fmt(acc * 100, 0)}%`, 0]
  ]);
}
function drawImp() {
  const mx = Math.max(...CM.w.map(Math.abs));
  $('cimp').innerHTML = CM.keys.map((k, j) => ({ l: FEAT[j][1], w: CM.w[j] })).sort((a, b) => Math.abs(b.w) - Math.abs(a.w))
    .map(f => `<div class="bar"><span>${esc(f.l)}</span><i class="${f.w > 0 ? 'up' : 'dn'}" style="--w:${(Math.abs(f.w) / mx * 100).toFixed(1)}%"></i><b class="${f.w > 0 ? 'up' : 'dn'}">${f.w > 0 ? '+' : '−'}${Math.abs(f.w).toFixed(2)}</b></div>`).join('');
}
const custForm = () => ({ tenure: +$('c_tenure').value, spend: +$('c_spend').value, tickets: +$('c_tickets').value, inactive: +$('c_inactive').value, annual: +$('c_annual').value, autopay: +$('c_autopay').value });
function scoreC() {
  const d = custForm();
  $('o_tenure').textContent = d.tenure + ' mo'; $('o_spend').textContent = '$' + d.spend; $('o_tickets').textContent = d.tickets; $('o_inactive').textContent = d.inactive + ' d';
  const p = prob(CM, d), band = p >= 0.5 ? ['High risk', 'var(--coral)'] : p >= 0.25 ? ['Medium risk', 'var(--amber)'] : ['Low risk', 'var(--teal)'];
  const g = $('cgauge'); g.style.setProperty('--p', (p * 100).toFixed(1)); g.style.setProperty('--c', band[1]);
  $('cprob').textContent = fmt(p * 100, 0) + '%'; $('cband').textContent = band[0]; $('cband').style.color = band[1];
  const con = CM.keys.map((k, j) => ({ k, l: FEAT[j][1], c: CM.w[j] * (d[k] - CM.mu[k]) / CM.sd[k] })).sort((a, b) => Math.abs(b.c) - Math.abs(a.c)).slice(0, 3);
  $('cdrv').innerHTML = con.map(x => `<li><span class="${x.c > 0 ? 'up' : 'dn'}">${x.c > 0 ? '▲ Raises risk' : '▼ Lowers risk'}</span> · ${esc(x.l)}${x.c > 0 ? `<small>Action: ${esc(ACT[x.k])}</small>` : ''}</li>`).join('');
}
function topList() {
  const top = CT.slice().sort((a, b) => b.p - a.p).slice(0, 8);
  $('ctop').innerHTML = top.map(d => `<tr data-id="${d.id}"><td>${d.id}</td><td>${d.tenure} mo</td><td><span class="risk" style="--p:${(d.p * 100).toFixed(0)}%">${fmt(d.p * 100, 0)}%</span></td><td class="${d.y ? 'up' : 'dn'}">${d.y ? 'Churned' : 'Stayed'}</td></tr>`).join('');
  $('ctop').querySelectorAll('tr').forEach((tr, i) => {
    ['Customer', 'Tenure', 'Risk', 'Outcome'].forEach((l, j) => { tr.cells[j].dataset.l = l; });
    tr.addEventListener('click', () => {
      const d = top[i];
      ['tenure', 'spend', 'tickets', 'inactive', 'annual', 'autopay'].forEach(k => { $('c_' + k).value = d[k]; });
      scoreC(); $('cgauge').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    });
  });
}
['c_tenure', 'c_spend', 'c_tickets', 'c_inactive', 'c_annual', 'c_autopay'].forEach(id => $(id).addEventListener('input', scoreC));
$('cth').addEventListener('input', evalTh);
$('cretrain').addEventListener('click', () => { seed++; fitChurn(); });
fitChurn();

/* ================= Demo 3: Document assistant ================= */
const DOCS = [
  { t: 'Returns & refunds', x: 'Items can be returned within 30 days of delivery for a full refund. Products must be unused and in their original packaging. Refunds go back to the original payment method within 5 to 7 business days after the return is inspected. Items marked final sale cannot be returned. Return shipping is free on orders over $75; otherwise a $6.95 label fee is deducted from the refund.' },
  { t: 'Shipping', x: 'Standard shipping takes 3 to 5 business days and is free on orders over $50. Express shipping arrives in 1 to 2 business days and costs $14.95. Orders placed before 2 pm Eastern ship the same business day. We currently ship to the United States and Canada. Canadian orders may be charged import duties at delivery.' },
  { t: 'Warranty', x: 'All electronics carry a one-year limited warranty against manufacturing defects. Damage from drops, water or unauthorised repairs is not covered by the warranty. To make a warranty claim, contact support with your order number and a photo of the fault. Approved claims are repaired or replaced within 10 business days. Extended two-year protection can be added at checkout for 12% of the item price.' },
  { t: 'Account & billing', x: 'You can update your payment method under Account, then Billing. Invoices are emailed on the first day of each month. Failed payments are retried after 3 days and again after 7 days. Accounts with two failed payment retries are paused until the balance is paid. Business customers can request net-30 invoicing by contacting the sales team.' },
  { t: 'Support hours', x: 'Live chat is open Monday to Friday from 8 am to 8 pm Eastern, and on weekends from 10 am to 4 pm. Email support replies within one business day. Priority phone support is included with Business plans. Most order problems can be tracked from the Orders page using your order number.' }
];
const STOP = new Set('a an the and or but of to in on for with is are was be can do does did how what when where which who why i my me you your we our it its this that these those if at by from as about into than then so not no any all there their they will would should could have has had get much many long'.split(' '));
const SYN = { cost: ['fee', 'price'], price: ['cost', 'fee'], fee: ['cost', 'price'], money: ['refund'], deliver: ['ship'], delivery: ['ship', 'arrive'], arrive: ['ship'], broken: ['defect', 'fault', 'damage'], damaged: ['damage', 'defect'], open: ['hour'], hours: ['open'], card: ['payment'], pay: ['payment'], cancel: ['return', 'refund'], send: ['return', 'ship'], back: ['return', 'refund'], phone: ['call'], much: ['cost'] };
const stem = w => { if (w.length > 3) { w = w.replace(/(ing|ed|es|s)$/, ''); if (/(.)\1$/.test(w)) w = w.slice(0, -1); } return w; };
const toks = s => { const out = []; (s.toLowerCase().match(/[a-z0-9]+/g) || []).forEach(w => { (SYN[w] || []).forEach(x => out.push(stem(x))); if (!STOP.has(w)) out.push(stem(w)); }); return out; };
let IDX = null;
function buildIndex() {
  const sents = [];
  DOCS.forEach((d, di) => { const tt = toks(d.t); d.x.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).filter(s => s.trim()).forEach((s, si) => sents.push({ di, si, s: s.trim(), tk: toks(s).concat(tt) })); });
  const df = {}; sents.forEach(o => new Set(o.tk).forEach(w => { df[w] = (df[w] || 0) + 1; }));
  const N = sents.length, idf = w => Math.log((N + 1) / ((df[w] || 0) + 1)) + 1;
  const vec = tk => { const v = {}; tk.forEach(w => { v[w] = (v[w] || 0) + 1; }); let nn = 0; for (const w in v) { v[w] *= idf(w); nn += v[w] ** 2; } nn = Math.sqrt(nn) || 1; for (const w in v) v[w] /= nn; return v; };
  sents.forEach(o => { o.v = vec(o.tk); });
  IDX = { sents, vec, vocab: Object.keys(df).length };
  $('docs').innerHTML = DOCS.map((d, i) => `<span>${esc(d.t)}<b>${sents.filter(o => o.di === i).length}</b></span>`).join('') + `<span class="note" style="border:0;background:none">${sents.length} passages · ${IDX.vocab} terms indexed</span>`;
}
function search(q) {
  const qv = IDX.vec(toks(q));
  return IDX.sents.map(o => { let s = 0; for (const w in qv) if (o.v[w]) s += qv[w] * o.v[w]; return { o, s }; }).sort((a, b) => b.s - a.s);
}
function answer(q) {
  const res = search(q), top = res[0];
  if (!top || top.s < 0.12) return `<div class="who">Assistant</div>I couldn't find that in the indexed documents. Try other words, or add a document below.`;
  let txt = top.o.s;
  const nx = IDX.sents.find(o => o.di === top.o.di && o.si === top.o.si + 1), nxs = nx && res.find(r => r.o === nx);
  if (nxs && nxs.s > top.s * 0.6) txt += ' ' + nx.s;
  const seen = new Set(), src = [];
  for (const r of res) { if (r.s < 0.08 || seen.has(r.o.di)) continue; seen.add(r.o.di); src.push(r); if (src.length === 3) break; }
  return `<div class="who">Assistant</div>${esc(txt)}<div class="src">${src.map((r, i) => `<span class="${i ? '' : 'top'}">${esc(DOCS[r.o.di].t)} · match ${r.s.toFixed(2)}</span>`).join('')}</div>`;
}
function bubble(cls, html) { const b = document.createElement('div'); b.className = 'b ' + cls; b.innerHTML = html; $('chat').appendChild(b); $('chat').scrollTop = $('chat').scrollHeight; return b; }
function ask(q, instant) {
  q = q.trim(); if (!q) return;
  bubble('u', esc(q));
  if (instant || reduce) { bubble('a', answer(q)); return; }
  const t = bubble('a typing', '<span></span><span></span><span></span>');
  setTimeout(() => { t.className = 'b a'; t.innerHTML = answer(q); $('chat').scrollTop = $('chat').scrollHeight; }, 650);
}
const SUG = ['How long do refunds take?', 'Is shipping free?', 'Does the warranty cover water damage?', 'When is live chat open?', 'What happens if my payment fails?'];
$('sugg').innerHTML = SUG.map(s => `<button class="chip" type="button">${esc(s)}</button>`).join('');
$('sugg').querySelectorAll('button').forEach(b => b.addEventListener('click', () => ask(b.textContent)));
$('askf').addEventListener('submit', e => { e.preventDefault(); ask($('q').value); $('q').value = ''; });
$('dadd').addEventListener('click', () => {
  const t = $('dtitle').value.trim(), x = $('dtext').value.trim();
  if (!t || x.length < 20) { $('dmsg').textContent = 'Add a title and at least a sentence of text.'; return; }
  DOCS.push({ t, x }); buildIndex(); $('dtitle').value = ''; $('dtext').value = '';
  $('dmsg').textContent = `Indexed “${t}”. Ask a question about it.`;
});
buildIndex();
ask('How long do refunds take?', true);

/* ================= Industries ================= */
const IND = [
  ['E-commerce', ['Demand and stock forecasting', 'Competitor price monitoring via scraping', 'Product recommendations']],
  ['Travel', ['Fare and occupancy forecasting', 'Review sentiment analysis', 'Itinerary assistant on travel policies']],
  ['Construction', ['Cost and schedule overrun prediction', 'Material price tracking', 'Q&A over specs and contracts']],
  ['Healthcare', ['Patient volume forecasting', 'Appointment no-show prediction', 'Assistant over clinical guidelines']],
  ['Social apps', ['Engagement and retention prediction', 'Feed ranking signals', 'ML-assisted content moderation']],
  ['CRM', ['Lead scoring', 'Churn prediction and next-best action', 'Sales pipeline forecasting']],
  ['SaaS', ['Usage analytics dashboards', 'Churn and expansion signals', 'Revenue (MRR) forecasting']],
  ['E-learning', ['Dropout risk prediction', 'Course recommendations', 'AI tutor over course content']],
  ['Video streaming', ['Watch-time forecasting', 'Content recommendations', 'Traffic and CDN demand planning']]
];
$('ind').innerHTML = IND.map(([t, l], i) => `<div class="icard glow rv${i % 3 ? ' d' + (i % 3) : ''}"><h3>${esc(t)}</h3><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('');
$('ind').querySelectorAll('.glow').forEach(el => {
  el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); el.style.setProperty('--mx', (e.clientX - r.left) + 'px'); el.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
});
if (document.documentElement.classList.contains('anim')) {
  const io2 = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io2.unobserve(e.target); } }), { threshold: 0.1 });
  $('ind').querySelectorAll('.rv').forEach(el => io2.observe(el));
}
})();
