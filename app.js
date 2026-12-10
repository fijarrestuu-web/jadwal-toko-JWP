'use strict';
/* ===================== JADWAL TOKO — aplikasi (Supabase) ===================== */
const CFG = window.APP_CONFIG || {};
const NAMA_HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const HARI3 = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const HARI2 = ['SN', 'SL', 'RB', 'KM', 'JM', 'SB', 'MG'];   // singkatan yang dipakai di file JPF
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const PER_PAGE = 40;

const S = {
  user: null, per: null, d: null, page: 'dash', busy: false,
  jd: { q: '', branch: '', grup: '', p: 0 },           // jadwal toko
  ds: { q: '', branch: '', st: '', p: 0 },             // daftar on/off di dashboard
  hk: { kode: '', q: '', hari: [], mulai: '', grup: false },
  gs: { branch: '', kodes: [], q: '', mulai: '', hari: 1, ket: '', pv: null },
  adm: { tab: 'user', users: null, log: null }
};
let sb = null;

/* ---------- util ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const fmt = n => Math.round(Number(n) || 0).toLocaleString('id-ID');
const rpFmt = n => { n = Number(n) || 0; return n >= 1e9 ? (n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' M' : n >= 1e6 ? (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt' : fmt(n); };
const pct = (a, b) => b > 0 ? Math.round(a / b * 1000) / 10 : 0;
const isoDow = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
const tglID = s => { if (!s) return '-'; const [y, m, d] = String(s).slice(0, 10).split('-'); return `${+d} ${BULAN[m - 1].slice(0, 3)} ${y}`; };
const perLabel = p => `${BULAN[+p.slice(5) - 1]} ${p.slice(0, 4)}`;
const perShift = (p, n) => { const d = new Date(Date.UTC(+p.slice(0, 4), +p.slice(5) - 1 + n, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; };
const dayWord = a => a && a.length ? a.map(x => HARI3[x - 1]).join(', ') : '-';
const ICON = {
  dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
  jadwal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M8 14l2.5 2.5L16 12"/></svg>',
  hari: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  geser: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/><path d="M5 5v14" opacity=".4"/></svg>',
  admin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.5 3.2-5.5 6.5-5.5s5.9 2 6.5 5.5M17 11l2 2 3-4"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>',
  dl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12M7 11l5 5 5-5M4 20h16"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  ck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>'
};

function toast(msg, err) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, err ? 7000 : 3200);
}
function openModal(html, wide) {
  const m = $('#modal'); m.innerHTML = `<div class="box${wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false;
  const f = m.querySelector('input,select,button.pri'); if (f) f.focus();
}
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

async function rpc(fn, args) {
  const { data, error } = await sb.rpc(fn, args === undefined ? undefined : { p: args });
  if (error) throw new Error(error.message || String(error));
  return data;
}
async function run(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (e) { toast(e.message || String(e), true); }
}

/* ---------- login ---------- */
async function boot() {
  const bad = !CFG.SUPABASE_URL || /XXXX/.test(CFG.SUPABASE_URL) || !CFG.SUPABASE_ANON_KEY || /isi_dengan/.test(CFG.SUPABASE_ANON_KEY);
  if (bad || !window.supabase) {
    $('#app').innerHTML = `<div class="login"><div class="card" style="max-width:460px"><h2>Konfigurasi belum diisi</h2><p class="mute">Buka <b>config.js</b>, isi <b>SUPABASE_URL</b> dan <b>SUPABASE_ANON_KEY</b> (Supabase &gt; Project Settings &gt; API), lalu muat ulang halaman.</p></div></div>`;
    return;
  }
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  const { data } = await sb.auth.getSession();
  if (data && data.session) await enter(); else viewLogin();
}
function viewLogin(msg) {
  $('#app').innerHTML = `<div class="login"><form id="lf" autocomplete="on">
    <div class="brand"><svg width="34" height="34" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#12202b"/><path d="M8 17l5 5 11-12" fill="none" stroke="#3ddc84" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg><div><b>Jadwal Toko</b><span>${esc(CFG.NAMA_DC || '')}</span></div></div>
    <div class="field"><label class="f" for="lu">Username</label><input class="inp" id="lu" name="username" autocomplete="username" required></div>
    <div class="field"><label class="f" for="lp">Password</label><input class="inp" id="lp" name="password" type="password" autocomplete="current-password" required></div>
    <button class="btn pri" style="width:100%;justify-content:center" id="lb">Masuk</button>
    <div class="err" id="le">${esc(msg || '')}</div></form></div>`;
  $('#lf').onsubmit = async e => {
    e.preventDefault(); $('#lb').disabled = true; $('#le').textContent = '';
    let u = $('#lu').value.trim(); if (u.indexOf('@') < 0) u += (CFG.LOGIN_DOMAIN || '');
    const { error } = await sb.auth.signInWithPassword({ email: u, password: $('#lp').value });
    if (error) { $('#le').textContent = 'Username atau password salah'; $('#lb').disabled = false; return; }
    await enter();
  };
}
async function enter() {
  try {
    const me = await rpc('app_me');
    if (!me) { await sb.auth.signOut(); return viewLogin('Akun belum aktif. Hubungi admin.'); }
    S.user = me;
    await load(S.per || undefined, true);
  } catch (e) { viewLogin(e.message); }
}
async function logout() { await sb.auth.signOut(); S.user = null; S.d = null; viewLogin(); }

/* ---------- data ---------- */
async function load(per, first) {
  const d = await rpc('app_state', per ? { periode: per } : {});
  S.d = d; S.per = d.periode; derive();
  if (first) { S.page = 'dash'; shell(); }
  render();
}
async function reload() { try { const d = await rpc('app_state', { periode: S.per }); S.d = d; derive(); render(); } catch (e) { toast(e.message, true); } }

function derive() {
  const d = S.d, [y, m] = d.periode.split('-').map(Number);
  d.y = y; d.m = m;
  d.tk = {}; d.toko.forEach(t => { d.tk[t.k] = t; });
  d.aktifN = d.toko.filter(t => t.a).length;
  d.plan = d.plan || {}; d.sl = d.sl || {};
  const last = d.sl_terakhir ? String(d.sl_terakhir).slice(0, 10) : '';
  d.cut = !last ? 0 : last.slice(0, 7) === d.periode ? +last.slice(8) : last > d.periode + '-31' ? d.nd : 0;
  d.todayDay = String(d.hari_ini).slice(0, 7) === d.periode ? +String(d.hari_ini).slice(8) : 0;
  d.planDay = new Array(d.nd + 1).fill(0); d.aktDay = new Array(d.nd + 1).fill(0);
  const br = {};
  d.branch.forEach(b => { br[b] = { b, toko: 0, plan: 0, akt: 0 }; });
  d.toko.forEach(t => { if (!br[t.b]) br[t.b] = { b: t.b, toko: 0, plan: 0, akt: 0 }; if (t.a) br[t.b].toko++; });
  Object.keys(d.plan).forEach(k => { const t = d.tk[k]; d.plan[k].forEach(day => { d.planDay[day]++; if (t && day <= d.cut) br[t.b].plan++; }); });
  Object.keys(d.sl).forEach(k => { const t = d.tk[k]; if (!t || !t.a) return; d.sl[k].forEach(day => { d.aktDay[day]++; if (day <= d.cut) br[t.b].akt++; }); });
  d.brStat = Object.values(br).filter(x => x.toko || x.plan);
  d.planCut = d.planDay.slice(1, d.cut + 1).reduce((a, b) => a + b, 0);
  d.aktCut = d.aktDay.slice(1, d.cut + 1).reduce((a, b) => a + b, 0);
  let rp = 0, qty = 0; Object.keys(d.sl_harian || {}).forEach(k => { if (+k <= d.cut) { rp += +d.sl_harian[k].rp; qty += +d.sl_harian[k].qty; } });
  d.rpCut = rp; d.qtyCut = qty;
  // monitoring
  d.offSL = d.toko.filter(t => !t.a && (d.sl[t.k] || []).length);
  d.missed = [];
  if (d.cut) d.toko.forEach(t => {
    if (!t.a) return; const have = new Set(d.sl[t.k] || []);
    const miss = (d.plan[t.k] || []).filter(x => x <= d.cut && !have.has(x));
    if (miss.length) d.missed.push({ t, miss });
  });
  d.missed.sort((a, b) => b.miss.length - a.miss.length || a.t.k.localeCompare(b.t.k));
  d.grupMap = {}; d.grup.forEach(g => { d.grupMap[g.nama] = g; });
}
const can = r => { const o = { viewer: 1, editor: 2, admin: 3 }; return o[S.user.role] >= o[r]; };

/* ---------- kerangka ---------- */
const MENU = [['dash', 'Dashboard', 'dash', 'viewer'], ['jadwal', 'Jadwal Toko', 'jadwal', 'viewer'], ['hari', 'Atur Hari Kirim', 'hari', 'viewer'], ['geser', 'Geser Jadwal', 'geser', 'viewer'], ['admin', 'Pengaturan', 'admin', 'admin']];
function shell() {
  $('#app').innerHTML = `<div class="shell"><aside class="side">
    <div class="brand"><svg width="34" height="34" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#243b4a"/><path d="M8 17l5 5 11-12" fill="none" stroke="#3ddc84" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg><div><b>Jadwal Toko</b><span>${esc(CFG.NAMA_DC || '')}</span></div></div>
    <nav class="nav" id="nav">${MENU.filter(m => can(m[3])).map(m => `<button data-nav="${m[0]}">${ICON[m[2]]}<span>${m[1]}</span></button>`).join('')}</nav>
    <div class="who"><b>${esc(S.user.username)}</b><span class="small">${esc(S.user.role)}</span><br><button data-act="logout">Keluar</button></div>
  </aside><main class="main" id="main"></main></div>`;
}
function head(title, sub, extra) {
  return `<div class="top"><div class="ttl"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${extra || ''}${monthPicker()}</div>`;
}
function monthPicker() {
  return `<div class="month"><button data-act="mprev" aria-label="Bulan sebelumnya">&#9664;</button><b>${perLabel(S.per)}</b><button data-act="mnext" aria-label="Bulan berikutnya">&#9654;</button></div>`;
}
function render() {
  if (!S.d || !$('#main')) return;
  document.querySelectorAll('#nav button').forEach(b => { if (b.dataset.nav === S.page) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  const v = { dash: vDash, jadwal: vJadwal, hari: vHari, geser: vGeser, admin: vAdmin }[S.page];
  $('#main').innerHTML = v();
  if (S.page === 'geser') geserPreviewSoon();
  if (S.page === 'admin') admLoad();
}
function go(p, kode) {
  S.page = p; if (kode) { S.hk.kode = kode; S.hk.hari = null; S.hk.q = ''; }
  render(); window.scrollTo(0, 0);
}

/* ---------- grafik batang (SVG) ---------- */
function barChart(a, b, nd, opt) {
  opt = opt || {}; const W = 880, H = opt.h || 230, L = 38, B = 24, T = 10, R = 4, ph = H - B - T;
  let mx = Math.max(1, ...a.slice(1), ...b.slice(1)); const step = mx > 400 ? 250 : mx > 150 ? 100 : mx > 60 ? 50 : 10; mx = Math.ceil(mx / step) * step;
  const gw = (W - L - R) / nd, bw = Math.max(3, Math.min(11, gw * .36));
  let g = '';
  for (let i = 0; i <= 4; i++) { const y = T + ph - ph * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#e6ebe9"/><text x="${L - 6}" y="${y + 4}" text-anchor="end" font-size="11" fill="#8c9aa3">${fmt(mx * i / 4)}</text>`; }
  let bars = '', xs = '';
  for (let day = 1; day <= nd; day++) {
    const x0 = L + (day - 1) * gw + gw / 2, dow = isoDow(S.d.y, S.d.m, day), wk = dow >= 6;
    const ha = ph * (a[day] || 0) / mx, hb = ph * (b[day] || 0) / mx;
    if (wk) bars += `<rect x="${x0 - gw / 2}" y="${T}" width="${gw}" height="${ph}" fill="#f3f6f5"/>`;
    bars += `<rect x="${x0 - bw - 1}" y="${T + ph - ha}" width="${bw}" height="${ha}" rx="2" fill="${opt.ca || '#9fb2c3'}"/>`;
    if (b[day] != null && (opt.showZero || b[day] > 0)) bars += `<rect x="${x0 + 1}" y="${T + ph - hb}" width="${bw}" height="${hb}" rx="2" fill="${opt.cb || '#1f9d63'}"/>`;
    bars += `<rect class="hov" data-day="${day}" x="${x0 - gw / 2}" y="${T}" width="${gw}" height="${ph + B}" fill="transparent"/>`;
    xs += `<text x="${x0}" y="${H - 7}" text-anchor="middle" font-size="11" fill="${day === S.d.todayDay ? '#16212a' : '#8c9aa3'}" font-weight="${day === S.d.todayDay ? 700 : 400}">${day}</text>`;
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label || 'Grafik per tanggal')}" data-chart="${opt.id || 'c'}">${g}${bars}${xs}</svg>`;
}
let TIP = null;
function wireChart(el, text) {
  if (!TIP) { TIP = document.createElement('div'); TIP.className = 'tip'; TIP.hidden = true; document.body.appendChild(TIP); }
  el.addEventListener('mousemove', e => {
    const r = e.target.closest('.hov'); if (!r) { TIP.hidden = true; return; }
    TIP.innerHTML = text(+r.dataset.day); TIP.hidden = false; TIP.style.left = Math.min(innerWidth - 200, e.clientX + 14) + 'px'; TIP.style.top = (e.clientY + 14) + 'px';
  });
  el.addEventListener('mouseleave', () => { TIP.hidden = true; });
}

/* ===================== DASHBOARD ===================== */
function vDash() {
  const d = S.d, ok = d.cut > 0, p = pct(d.aktCut, d.planCut);
  const up = can('editor') ? `<button class="btn pri" data-act="upload">${ICON.up}Upload SL</button>` : '';
  const sub = ok ? `Aktual dihitung dari SL sampai ${tglID(d.sl_terakhir)}.` : `Belum ada SL untuk ${perLabel(S.per)}. Upload file Per Toko untuk melihat aktual.`;
  const mon = monitor();
  return head('Dashboard', sub, up) +
    `<div class="grid kpis">
      <div class="kpi"><div class="l">Toko aktif</div><div class="v">${fmt(d.aktifN)}</div><div class="s">dari ${fmt(d.toko.length)} toko terdaftar</div></div>
      <div class="kpi"><div class="l">Plan s/d tgl ${d.cut || '-'}</div><div class="v">${fmt(d.planCut)}</div><div class="s">${fmt(d.planDay.reduce((a, b) => a + b, 0))} plan sebulan penuh</div></div>
      <div class="kpi"><div class="l">Aktual s/d tgl ${d.cut || '-'}</div><div class="v">${fmt(d.aktCut)}</div><div class="s">${ok ? `${p}% dari plan` : 'menunggu SL'}</div></div>
      <div class="kpi"><div class="l">Nilai kirim (Rp)</div><div class="v">${rpFmt(d.rpCut)}</div><div class="s">${fmt(d.qtyCut)} qty ship</div></div>
    </div>
    <div class="grid two">
      <div class="card"><header><h2>Plan dan aktual per tanggal</h2><div class="legend"><span><i style="background:#9fb2c3"></i>Plan (toko)</span><span><i style="background:#1f9d63"></i>Aktual SL (toko)</span></div></header>
        ${barChart(d.planDay, d.aktDay, d.nd, { id: 'dash', h: 330, label: 'Plan dan aktual per tanggal' })}</div>
      <div class="card"><header><h2>Per branch</h2></header>${branchTable()}</div>
    </div>
    <div class="grid two" style="margin-top:14px;align-items:start">
      <div class="card"><header><h2>Aktifkan / nonaktifkan toko</h2></header>${dsFilters()}<div id="dsList">${dsList()}</div></div>
      <div class="card"><header><h2>Perlu dicek</h2>${mon.n ? `<span class="pill a">${fmt(mon.n)}</span>` : '<span class="pill g">aman</span>'}</header>${mon.html}</div>
    </div>`;
}
function branchTable() {
  const rows = S.d.brStat.map(b => `<tr><td><b>${esc(b.b)}</b><div class="small mute">${fmt(b.toko)} toko aktif</div></td><td class="r">${fmt(b.plan)}</td><td class="r">${fmt(b.akt)}</td>
    <td style="width:90px"><div class="small r">${b.plan ? pct(b.akt, b.plan) + '%' : '-'}</div><div class="bar"><i style="width:${Math.min(100, pct(b.akt, b.plan))}%"></i></div></td></tr>`).join('');
  return `<table><thead><tr><th>Branch</th><th class="r">Plan</th><th class="r">Aktual</th><th>%</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="empty">Belum ada data</td></tr>'}</tbody></table>`;
}
function monitor() {
  const d = S.d; let n = 0, h = '';
  if (d.tidak_dikenal.length) {
    n += d.tidak_dikenal.length;
    h += `<details class="acc" open><summary><span class="pill r">${d.tidak_dikenal.length}</span><b>Kode di SL belum terdaftar</b></summary><div class="body">${d.tidak_dikenal.map(k => `<div class="it"><b class="mono">${esc(k)}</b><span class="grow mute small">Tidak ada di daftar toko</span>${can('editor') ? `<button class="btn sm" data-act="tokoBaru" data-k="${esc(k)}">Tambah</button>` : ''}</div>`).join('')}</div></details>`;
  }
  if (d.offSL.length) {
    n += d.offSL.length;
    h += `<details class="acc" open><summary><span class="pill r">${d.offSL.length}</span><b>Toko OFF tapi masih ada SL</b></summary><div class="body">${d.offSL.map(t => `<div class="it"><b class="mono">${esc(t.k)}</b><div class="grow"><span>${esc(t.n)}</span><span class="small mute">${(d.sl[t.k] || []).length} hari ada SL (tgl ${d.sl[t.k].join(', ')})</span></div>${can('editor') ? `<button class="btn sm" data-act="on" data-k="${esc(t.k)}">Aktifkan</button>` : ''}</div>`).join('')}</div></details>`;
  }
  if (d.missed.length) {
    n += d.missed.length;
    h += `<details class="acc"><summary><span class="pill a">${d.missed.length}</span><b>Plan belum ada SL (s/d tgl ${d.cut})</b></summary><div class="body">${d.missed.slice(0, 150).map(x => `<div class="it"><b class="mono">${esc(x.t.k)}</b><div class="grow"><span>${esc(x.t.n)}</span><span class="small mute">${esc(x.t.b)} &middot; tgl ${x.miss.join(', ')}</span></div><a class="small" href="#" data-act="goHari" data-k="${esc(x.t.k)}">atur</a></div>`).join('')}${d.missed.length > 150 ? `<div class="it small mute">...dan ${d.missed.length - 150} toko lain</div>` : ''}</div></details>`;
  }
  if (!n) h = `<div class="alert g"><div><b>Semua sesuai</b>Tidak ada toko yang perlu dicek${d.cut ? '' : ' (belum ada SL bulan ini)'}.</div></div>`;
  return { n, html: h };
}
function dsFiltered() {
  const f = S.ds, q = f.q.toLowerCase();
  return S.d.toko.filter(t => (!q || (t.k + ' ' + t.n + ' ' + (t.i || '')).toLowerCase().includes(q)) && (!f.branch || t.b === f.branch) && (!f.st || (f.st === 'on') === t.a));
}
function dsFilters() {
  const d = S.d;
  return `<div class="row" style="margin-bottom:10px"><input class="inp grow" id="dsq" placeholder="Cari kode atau nama toko" value="${esc(S.ds.q)}">
    <select class="inp" style="width:auto" id="dsb"><option value="">Semua branch</option>${d.branch.map(b => `<option${S.ds.branch === b ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>
    <select class="inp" style="width:auto" id="dss"><option value="">ON dan OFF</option><option value="on"${S.ds.st === 'on' ? ' selected' : ''}>Hanya ON</option><option value="off"${S.ds.st === 'off' ? ' selected' : ''}>Hanya OFF</option></select></div>`;
}
function dsList() {
  const all = dsFiltered(), pages = Math.max(1, Math.ceil(all.length / 12)); S.ds.p = Math.min(S.ds.p, pages - 1);
  const rows = all.slice(S.ds.p * 12, S.ds.p * 12 + 12).map(t => `<tr><td><b class="mono">${esc(t.k)}</b></td><td>${esc(t.n)}<div class="small mute">${esc(t.b)}${t.g ? ' &middot; ' + esc(t.g) : ''}</div></td>
    <td>${dchips(t.h)}</td><td class="r"><button class="sw" role="switch" aria-checked="${t.a}" aria-label="Toko ${esc(t.k)} ${t.a ? 'ON' : 'OFF'}" data-act="sw" data-k="${esc(t.k)}"${can('editor') ? '' : ' disabled'}></button></td></tr>`).join('');
  return `<table><tbody>${rows || '<tr><td class="empty">Tidak ada toko yang cocok</td></tr>'}</tbody></table>
    <div class="pager"><span>${fmt(all.length)} toko</span><span class="sp"></span><button class="btn sm" data-act="dsp" data-n="-1"${S.ds.p <= 0 ? ' disabled' : ''}>Sebelumnya</button><span>${S.ds.p + 1} / ${pages}</span><button class="btn sm" data-act="dsp" data-n="1"${S.ds.p >= pages - 1 ? ' disabled' : ''}>Berikutnya</button></div>`;
}
function dchips(h) { h = h || []; return `<span class="dchips" title="${esc(dayWord(h))}">${HARI2.map((x, i) => `<i class="${h.includes(i + 1) ? 'on' : ''}">${x}</i>`).join('')}</span>`; }
async function setAktif(kodes, aktif) {
  await run(async () => { await rpc('toko_aktif', { kodes, aktif }); kodes.forEach(k => { if (S.d.tk[k]) S.d.tk[k].a = aktif; }); derive(); render(); await reload(); }, aktif ? 'Toko diaktifkan' : 'Toko dinonaktifkan');
}

/* ===================== JADWAL TOKO ===================== */
function vJadwal() {
  const d = S.d;
  return head('Jadwal Toko', 'Plan kirim per toko. Centang hijau = ada kiriman pada tanggal itu. Toko yang OFF tidak ditampilkan.',
    `<button class="btn" data-act="csv">${ICON.dl}Unduh CSV</button>`) +
    `<div class="card flush"><div class="row" style="padding:12px">
      <input class="inp grow" id="jq" placeholder="Cari kode atau nama toko" value="${esc(S.jd.q)}">
      <select class="inp" style="width:auto" id="jb"><option value="">Semua branch</option>${d.branch.map(b => `<option${S.jd.branch === b ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>
      <select class="inp" style="width:auto" id="jg"><option value="">Semua group</option>${jGroups().map(g => `<option${S.jd.grup === g ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select></div>
      <div id="jmat">${jMatrix()}</div></div>`;
}
function jGroups() { const b = S.jd.branch; return [...new Set(S.d.toko.filter(t => t.a && (!b || t.b === b) && t.g).map(t => t.g))].sort(); }
function jFiltered() {
  const f = S.jd, q = f.q.toLowerCase();
  return S.d.toko.filter(t => t.a && (!q || (t.k + ' ' + t.n + ' ' + (t.i || '')).toLowerCase().includes(q)) && (!f.branch || t.b === f.branch) && (!f.grup || t.g === f.grup));
}
function jMatrix() {
  const d = S.d, all = jFiltered(), pages = Math.max(1, Math.ceil(all.length / PER_PAGE)); S.jd.p = Math.min(S.jd.p, pages - 1);
  const page = all.slice(S.jd.p * PER_PAGE, S.jd.p * PER_PAGE + PER_PAGE);
  let th = '', foot = '';
  const tot = new Array(d.nd + 1).fill(0); all.forEach(t => (d.plan[t.k] || []).forEach(x => tot[x]++));
  for (let i = 1; i <= d.nd; i++) { const wk = isoDow(d.y, d.m, i) >= 6, c = (wk ? 'wk ' : '') + (i === d.todayDay ? 'td0' : ''); th += `<th class="dn ${c}">${i}<small>${HARI3[isoDow(d.y, d.m, i) - 1]}</small></th>`; foot += `<td class="${c}">${tot[i] || ''}</td>`; }
  const rows = page.map(t => {
    const set = new Set(d.plan[t.k] || []); let tds = '';
    for (let i = 1; i <= d.nd; i++) { const wk = isoDow(d.y, d.m, i) >= 6, c = (wk ? 'wk ' : '') + (i === d.todayDay ? 'td0' : ''); tds += `<td class="c ${c}">${set.has(i) ? `<span class="ck" title="${i} ${BULAN[d.m - 1]}">${ICON.ck}</span>` : ''}</td>`; }
    return `<tr><td class="hd"><a data-act="goHari" data-k="${esc(t.k)}" title="Atur hari kirim"><b class="mono">${esc(t.k)}</b> &nbsp;${esc(t.n)}</a><div class="small mute">${esc(t.b)}${t.g ? ' &middot; ' + esc(t.g) : ''} &middot; ${esc(dayWord(t.h))}</div></td>${tds}</tr>`;
  }).join('');
  return `<div class="tscroll"><table class="matrix"><thead><tr><th class="hd">Toko (${fmt(all.length)})</th>${th}</tr></thead><tbody>${rows || `<tr><td class="hd empty" colspan="${d.nd + 1}">Tidak ada toko yang cocok</td></tr>`}</tbody>
    <tfoot><tr><td class="hd">Total plan (semua hasil filter)</td>${foot}</tr></tfoot></table></div>
    <div class="pager"><span>Toko ${all.length ? S.jd.p * PER_PAGE + 1 : 0}-${Math.min(all.length, S.jd.p * PER_PAGE + PER_PAGE)} dari ${fmt(all.length)}</span><span class="sp"></span>
    <button class="btn sm" data-act="jp" data-n="-1"${S.jd.p <= 0 ? ' disabled' : ''}>Sebelumnya</button><span>${S.jd.p + 1} / ${pages}</span><button class="btn sm" data-act="jp" data-n="1"${S.jd.p >= pages - 1 ? ' disabled' : ''}>Berikutnya</button></div>`;
}
function csvJadwal() {
  const d = S.d, head = ['Kode', 'Nama', 'Branch', 'Group'].concat(Array.from({ length: d.nd }, (_, i) => `${pad(i + 1)}`));
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const lines = [head.map(q).join(',')];
  jFiltered().forEach(t => { const s = new Set(d.plan[t.k] || []); lines.push([t.k, t.n, t.b, t.g].map(q).concat(Array.from({ length: d.nd }, (_, i) => s.has(i + 1) ? 1 : 0)).join(',')); });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }));
  a.download = `jadwal_toko_${S.per}.csv`; document.body.appendChild(a); a.click(); a.remove();
}

/* ===================== ATUR HARI KIRIM ===================== */
function vHari() {
  const d = S.d, h = S.hk, t = h.kode ? d.tk[h.kode] : null;
  if (t && h.hari === null) { h.hari = (t.h || []).slice(); h.mulai = String(d.hari_ini).slice(0, 10); h.grup = false; }
  const left = `<div class="card"><header><h2>Pilih toko</h2>${can('editor') ? `<button class="btn sm" data-act="tokoBaru">${ICON.plus}Toko baru</button>` : ''}</header>
    <input class="inp" id="hq" placeholder="Ketik kode atau nama toko" value="${esc(h.q)}" autocomplete="off"><div class="pick" id="hpick" style="margin-top:10px">${hPick()}</div></div>`;
  return head('Atur Hari Kirim', 'Pilih toko, lihat hari yang sedang aktif (lampu hijau menyala), lalu ubah bila perlu.') +
    `<div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);align-items:start">${left}<div id="hform">${t ? hForm(t) : `<div class="card empty">Pilih toko di sebelah kiri untuk melihat hari kirimnya.</div>`}</div></div>`;
}
function hPick() {
  const q = S.hk.q.toLowerCase(), d = S.d;
  const list = d.toko.filter(t => !q || (t.k + ' ' + t.n + ' ' + (t.i || '')).toLowerCase().includes(q)).slice(0, 40);
  return list.map(t => `<button data-act="hpick" data-k="${esc(t.k)}" aria-selected="${t.k === S.hk.kode}"><b class="mono">${esc(t.k)}</b><span class="grow" style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.n)}</span>${t.a ? '' : '<span class="pill r">OFF</span>'}${dchips(t.h)}</button>`).join('') || '<div class="empty">Toko tidak ditemukan</div>';
}
function hForm(t) {
  const d = S.d, h = S.hk, cur = t.h || [], same = h.hari.length === cur.length && h.hari.every(x => cur.includes(x));
  const kawan = t.g ? d.toko.filter(x => x.g === t.g && x.k !== t.k).length : 0, plan = new Set(d.plan[t.k] || []);
  let mini = ''; for (let i = 1; i <= d.nd; i++) mini += `<span class="${plan.has(i) ? 'on' : ''} ${isoDow(d.y, d.m, i) >= 6 ? 'wk' : ''}" title="${i} ${BULAN[d.m - 1]} (${HARI3[isoDow(d.y, d.m, i) - 1]})">${i}</span>`;
  return `<div class="card"><header><div style="flex:1"><h2 style="font-size:17px">${esc(t.n)}</h2><div class="mute small"><b class="mono">${esc(t.k)}</b> &middot; ${esc(t.b)}${t.g ? ' &middot; group ' + esc(t.g) : ''} ${t.a ? '<span class="pill g">ON</span>' : '<span class="pill r">OFF</span>'}</div></div></header>
    <div class="lamps${can('editor') ? '' : ' ro'}" role="group" aria-label="Hari kirim">${NAMA_HARI.map((n, i) => `<button class="lamp" aria-pressed="${h.hari.includes(i + 1)}" data-act="lamp" data-n="${i + 1}"${can('editor') ? '' : ' disabled'}><span class="bulb"></span>${HARI3[i]}<span class="st">${cur.includes(i + 1) ? 'aktif' : ''}</span></button>`).join('')}</div>
    <p class="small mute" style="margin:10px 2px 0">Hari aktif sekarang: <b>${esc(dayWord(cur))}</b>${t.hn ? ` &middot; <span class="pill b">mulai ${tglID(t.hn.mulai)}: ${esc(dayWord(t.hn.hari))}</span>` : ''}</p>
    ${can('editor') ? `<div class="row" style="margin-top:14px;align-items:flex-end"><div style="width:190px"><label class="f" for="hm">Berlaku mulai tanggal</label><input class="inp" type="date" id="hm" value="${esc(h.mulai)}"></div>
      ${kawan ? `<label class="row small" style="gap:6px;padding-bottom:8px"><input type="checkbox" id="hg"${h.grup ? ' checked' : ''}> Terapkan juga ke ${fmt(kawan)} toko lain di group ${esc(t.g)}</label>` : ''}
      <span class="grow"></span><button class="btn pri" data-act="hsave"${same && !h.grup ? ' disabled' : ''}>Simpan hari kirim</button></div>
      <p class="small mute" style="margin:8px 0 0">Jadwal sebelum tanggal tersebut tidak berubah.</p>` : ''}
  </div>
  <div class="card" style="margin-top:14px"><header><h2>Plan ${perLabel(S.per)}</h2><span class="pill">${plan.size} kiriman</span></header><div class="mini">${mini}</div>
    <div style="margin-top:12px" class="row"><span class="small mute">Status toko</span><button class="sw" role="switch" aria-checked="${t.a}" data-act="sw" data-k="${esc(t.k)}"${can('editor') ? '' : ' disabled'} aria-label="ON atau OFF"></button><span class="small">${t.a ? 'ON: masuk jadwal dan data' : 'OFF: tidak masuk jadwal dan data'}</span></div></div>`;
}
function tokoBaruModal(kode) {
  const d = S.d;
  openModal(`<h2>Tambah toko baru</h2>
    <div class="row"><div class="field grow"><label class="f" for="nk">Kode toko</label><input class="inp" id="nk" maxlength="12" value="${esc(kode || '')}" style="text-transform:uppercase"></div><div class="field" style="width:110px"><label class="f" for="ni">Inisial</label><input class="inp" id="ni" maxlength="6" style="text-transform:uppercase"></div></div>
    <div class="field"><label class="f" for="nn">Nama toko</label><input class="inp" id="nn"></div>
    <div class="row"><div class="field grow"><label class="f" for="nb">Branch</label><select class="inp" id="nb">${d.branch.map(b => `<option>${esc(b)}</option>`).join('')}</select></div>
    <div class="field grow"><label class="f" for="ng">Group (opsional)</label><input class="inp" id="ng" list="glist" placeholder="mis. BDG01"><datalist id="glist">${d.grup.map(g => `<option value="${esc(g.nama)}">${esc(dayWord(g.hari))}</option>`).join('')}</datalist></div></div>
    <div class="field"><label class="f">Hari kirim <span class="faint">(kosongkan untuk ikut group)</span></label><div class="row" id="nh">${HARI3.map((x, i) => `<label class="pill" style="cursor:pointer"><input type="checkbox" value="${i + 1}"> ${x}</label>`).join('')}</div></div>
    <div class="field" style="width:200px"><label class="f" for="nm">Mulai kirim tanggal</label><input class="inp" type="date" id="nm" value="${esc(String(d.hari_ini).slice(0, 10))}"></div>
    <div class="acts"><button class="btn" data-act="close">Batal</button><button class="btn pri" data-act="nbSave">Simpan toko</button></div>`);
}

/* ===================== GESER JADWAL ===================== */
function gsInit() {
  const g = S.gs, d = S.d;
  if (!g.mulai || g.mulai.slice(0, 7) !== S.per) { const t = String(d.hari_ini).slice(0, 10); g.mulai = t.slice(0, 7) === S.per ? t : S.per + '-01'; g.pv = null; }
}
function vGeser() {
  gsInit(); const g = S.gs, d = S.d;
  const form = `<div class="card"><header><h2>Geser jadwal</h2></header>
    <p class="small mute" style="margin:-4px 0 14px">Contoh: geser <b>1 hari</b> mulai Senin. Plan Senin (900) pindah ke Selasa, plan Selasa (800) pindah ke Rabu, dan seterusnya sampai akhir bulan. Tanggal mulai menjadi kosong.</p>
    <div class="field"><label class="f" for="gb">Branch</label><select class="inp" id="gb"><option value="">Semua branch</option>${d.branch.map(b => `<option${g.branch === b ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></div>
    <div class="field"><label class="f" for="gq">Toko tertentu <span class="faint">(opsional; kosong = semua toko di branch)</span></label>
      <input class="inp" id="gq" placeholder="Ketik kode atau nama toko untuk menambah" autocomplete="off" value="${esc(g.q)}"><div class="pick" id="gpick" style="margin-top:6px" ${g.q ? '' : 'hidden'}>${gPick()}</div>
      <div class="chips" id="gchips">${gChips()}</div></div>
    <div class="row"><div class="field grow"><label class="f" for="gm">Mulai tanggal</label><input class="inp" type="date" id="gm" value="${esc(g.mulai)}" min="${S.per}-01" max="${S.per}-${pad(d.nd)}"></div>
      <div class="field" style="width:130px"><label class="f" for="gh">Geser (hari)</label><input class="inp" type="number" id="gh" min="1" max="14" value="${g.hari}"></div></div>
    <div class="field"><label class="f" for="gk">Keterangan</label><input class="inp" id="gk" placeholder="mis. SO Plumbon" value="${esc(g.ket)}"></div>
    ${can('editor') ? `<button class="btn pri" data-act="gsave" id="gsave" disabled>Simpan geser</button>` : '<p class="small mute">Peran Anda hanya bisa melihat.</p>'}</div>`;
  const right = `<div class="card"><header><h2>Pratinjau plan per tanggal</h2><div class="legend"><span><i style="background:#9fb2c3"></i>Sebelum</span><span><i style="background:#2f6fed"></i>Sesudah</span></div></header><div id="gpv" class="mute small">Menghitung...</div></div>`;
  const list = `<div class="card flush" style="margin-top:14px"><header style="padding:14px 16px 0"><h2>Geser yang berlaku di ${perLabel(S.per)}</h2></header>
    <table><thead><tr><th>Mulai</th><th>Geser</th><th>Cakupan</th><th>Keterangan</th><th>Oleh</th><th></th></tr></thead><tbody>
    ${d.geser.map(x => `<tr><td>${tglID(x.mulai)}</td><td><span class="pill b">+${x.hari} hari</span></td><td>${esc(x.branch || 'Semua branch')}${x.kode_list ? `<div class="small mute">${x.kode_list.length} toko: ${esc(x.kode_list.slice(0, 4).join(', '))}${x.kode_list.length > 4 ? '...' : ''}</div>` : ''}</td><td>${esc(x.ket || '')}</td><td class="small mute">${esc(x.oleh || '')}</td>
      <td class="r">${can('editor') ? `<button class="btn sm dng" data-act="gdel" data-id="${x.id}">Hapus</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Belum ada geser di bulan ini. Jadwal mengikuti hari kirim standar.</td></tr>'}</tbody></table></div>`;
  return head('Geser Jadwal (SO / Libur)', 'Untuk stock opname atau hari libur: majukan seluruh plan ke hari berikutnya.') +
    `<div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);align-items:start"><div>${form}</div><div>${right}</div></div>${list}`;
}
function gPick() {
  const g = S.gs, q = g.q.toLowerCase(); if (!q) return '';
  return S.d.toko.filter(t => t.a && (!g.branch || t.b === g.branch) && !g.kodes.includes(t.k) && (t.k + ' ' + t.n + ' ' + (t.i || '')).toLowerCase().includes(q)).slice(0, 8)
    .map(t => `<button data-act="gadd" data-k="${esc(t.k)}"><b class="mono">${esc(t.k)}</b><span style="flex:1">${esc(t.n)}</span><span class="small mute">${esc(t.b)}</span></button>`).join('') || '<div class="empty">Tidak ditemukan</div>';
}
function gChips() { return S.gs.kodes.map(k => `<span class="chip">${esc(k)}<button data-act="grem" data-k="${esc(k)}" aria-label="Hapus ${esc(k)}">&times;</button></span>`).join(''); }
function gBody() { const g = S.gs; return { mulai: g.mulai, hari: +g.hari, branch: g.branch, kode_list: g.kodes, ket: g.ket }; }
let gTimer = 0;
function geserPreviewSoon() {
  clearTimeout(gTimer); const g = S.gs, ok = g.mulai && g.hari >= 1 && g.hari <= 14;
  const btn = $('#gsave'); if (btn) btn.disabled = true;
  if (!ok) return;
  gTimer = setTimeout(async () => {
    const my = JSON.stringify(gBody());
    try {
      const pv = await rpc('geser_preview', gBody()); if (my !== JSON.stringify(gBody()) || S.page !== 'geser') return;
      g.pv = pv; const box = $('#gpv'); if (!box) return;
      const a = new Array(S.d.nd + 1).fill(0), b = new Array(S.d.nd + 1).fill(0);
      Object.keys(pv.sebelum).forEach(k => { a[+k] = +pv.sebelum[k]; }); Object.keys(pv.sesudah).forEach(k => { b[+k] = +pv.sesudah[k]; });
      box.className = ''; box.innerHTML = `<div class="alert ${pv.toko ? 'a' : 'r'}"><div><b>${fmt(pv.toko)} toko terdampak</b>${pv.toko ? 'Plan toko ini bergeser mulai ' + tglID(g.mulai) + '.' : 'Tidak ada plan yang berubah. Cek branch, toko, dan tanggal mulai.'}</div></div>` +
        barChart(a, b, S.d.nd, { id: 'gs', ca: '#9fb2c3', cb: '#2f6fed', showZero: true, label: 'Pratinjau sebelum dan sesudah geser' });
      wireChart($('svg[data-chart="gs"]'), day => `<b>Tgl ${day}</b><br>Sebelum: ${fmt(a[day])}<br>Sesudah: ${fmt(b[day])}`);
      const s = $('#gsave'); if (s) s.disabled = !pv.toko;
    } catch (e) { const box = $('#gpv'); if (box) box.textContent = e.message; }
  }, 300);
}

/* ===================== PENGATURAN ===================== */
function vAdmin() {
  return head('Pengaturan', 'Kelola pengguna dan lihat riwayat perubahan.') +
    `<div class="row" style="margin-bottom:12px"><button class="btn${S.adm.tab === 'user' ? ' pri' : ''}" data-act="atab" data-t="user">Pengguna</button><button class="btn${S.adm.tab === 'log' ? ' pri' : ''}" data-act="atab" data-t="log">Riwayat</button></div><div id="adm" class="card flush"><div class="empty">Memuat...</div></div>`;
}
async function admLoad() {
  const box = $('#adm'); if (!box) return;
  try {
    if (S.adm.tab === 'user') {
      S.adm.users = await rpc('profil_list'); if (!$('#adm')) return;
      box.innerHTML = `<div class="alert a" style="margin:12px"><div><b>Menambah pengguna baru</b>Buat akun di Supabase &gt; Authentication &gt; Users &gt; Add user (email <span class="mono">username${esc(CFG.LOGIN_DOMAIN || '')}</span>, centang Auto Confirm). Setelah itu akun muncul di sini sebagai viewer; atur perannya.</div></div>
        <table><thead><tr><th>Username</th><th>Peran</th><th>Aktif</th><th></th></tr></thead><tbody>${S.adm.users.map(u => `<tr data-uid="${u.id}"><td><b>${esc(u.username)}</b><div class="small mute">${esc(u.email || '')}</div></td>
        <td><select class="inp" style="width:auto" data-f="role"><option${u.role === 'admin' ? ' selected' : ''}>admin</option><option${u.role === 'editor' ? ' selected' : ''}>editor</option><option${u.role === 'viewer' ? ' selected' : ''}>viewer</option></select></td>
        <td><button class="sw" role="switch" aria-checked="${u.aktif}" data-act="uact" aria-label="Aktif"></button></td><td class="r"><button class="btn sm pri" data-act="usave">Simpan</button></td></tr>`).join('')}</tbody></table>
        <p class="small mute" style="padding:0 12px 12px">admin: semua. editor: ubah jadwal, ON/OFF, upload SL. viewer: hanya melihat.</p>`;
    } else {
      S.adm.log = await rpc('riwayat_list', {}); if (!$('#adm')) return;
      box.innerHTML = `<div class="tscroll"><table><thead><tr><th>Waktu</th><th>Oleh</th><th>Aksi</th><th>Toko</th><th>Detail</th></tr></thead><tbody>${S.adm.log.map(x => `<tr><td class="nowrap small">${esc(new Date(x.waktu).toLocaleString('id-ID'))}</td><td>${esc(x.oleh || '')}</td><td><span class="pill">${esc(x.aksi)}</span></td><td class="mono">${esc(x.kode || '')}</td><td class="small mute" style="max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(JSON.stringify(x.detail))}">${esc(JSON.stringify(x.detail || {}))}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Belum ada riwayat</td></tr>'}</tbody></table></div>`;
    }
  } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}

/* ===================== UPLOAD SL ===================== */
// Pembaca .xlsx / .csv tanpa library: xlsx = zip berisi XML.
async function inflate(u8) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
async function unzip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf); let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('File bukan .xlsx yang valid');
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const out = {}, dec = new TextDecoder();
  for (let i = 0; i < n; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
    out[name] = { method, cs, off };
  }
  return { u8, v, files: out, async text(name) {
    const f = this.files[name]; if (!f) return null;
    const ln = this.v.getUint16(f.off + 26, true), le = this.v.getUint16(f.off + 28, true), st = f.off + 30 + ln + le, raw = this.u8.subarray(st, st + f.cs);
    return dec.decode(f.method === 0 ? raw : await inflate(raw));
  } };
}
const colNum = ref => { let n = 0; const m = /^[A-Z]+/.exec(ref)[0]; for (const c of m) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
async function readXlsx(buf) {
  const z = await unzip(buf), xml = s => new DOMParser().parseFromString(s, 'application/xml');
  const ss = []; const sst = await z.text('xl/sharedStrings.xml');
  if (sst) xml(sst).querySelectorAll('si').forEach(si => ss.push([...si.querySelectorAll('t')].map(t => t.textContent).join('')));
  const wb = xml(await z.text('xl/workbook.xml')), rels = xml(await z.text('xl/_rels/workbook.xml.rels')), rel = {};
  rels.querySelectorAll('Relationship').forEach(r => { rel[r.getAttribute('Id')] = r.getAttribute('Target'); });
  const sheets = [...wb.querySelectorAll('sheet')].map(s => { let t = rel[s.getAttribute('r:id')] || ''; t = t.replace(/^\/?(xl\/)?/, 'xl/'); return { name: s.getAttribute('name'), path: t }; });
  const res = [];
  for (const sh of sheets) {
    const txt = await z.text(sh.path); if (!txt) continue;
    const doc = xml(txt), rows = [];
    doc.querySelectorAll('sheetData > row').forEach(r => {
      const row = [];
      r.querySelectorAll(':scope > c').forEach(c => {
        const t = c.getAttribute('t'), vEl = c.querySelector('v'); let val = vEl ? vEl.textContent : null;
        if (t === 's') val = ss[+val]; else if (t === 'inlineStr') val = [...c.querySelectorAll('t')].map(x => x.textContent).join(''); else if (t !== 'str' && t !== 'b' && val !== null && val !== '') val = Number(val);
        row[colNum(c.getAttribute('r'))] = val === undefined ? null : val;
      });
      rows.push(row);
    });
    res.push({ name: sh.name, rows });
  }
  return res;
}
function readCsv(text) {
  text = text.replace(/^﻿/, ''); const first = text.split(/\r?\n/)[0] || '', sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { row.push(cur); cur = ''; } else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (c !== '\r') cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return [{ name: 'csv', rows }];
}
const normH = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');
const ALIAS = { tanggal: ['tanggal', 'tanggalpb', 'tgl', 'date'], kode: ['kodetoko', 'kdstore', 'kodestore', 'kode'], qpb: ['qtypb'], qpick: ['qtypick'], qship: ['qtyship'], rpb: ['rppb'], rpick: ['rppick'], rship: ['rpship'] };
function toIso(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') { if (v < 30000 || v > 80000) return null; const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
  const s = String(v).trim(); let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  if ((m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(s))) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  return null;
}
const toInt = v => { const n = Number(String(v == null ? 0 : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? Math.round(n) : 0; };
function parseSL(sheets) {
  for (const sh of sheets) {
    let hi = -1, map = null;
    for (let i = 0; i < Math.min(15, sh.rows.length); i++) {
      const hs = (sh.rows[i] || []).map(normH), m = {};
      Object.keys(ALIAS).forEach(k => { const ix = hs.findIndex(h => ALIAS[k].includes(h)); if (ix >= 0) m[k] = ix; });
      if (m.tanggal != null && m.kode != null && (m.qship != null || m.rship != null)) { hi = i; map = m; break; }
    }
    if (hi < 0) continue;
    const agg = new Map(); let bad = 0;
    for (let i = hi + 1; i < sh.rows.length; i++) {
      const r = sh.rows[i]; if (!r) continue;
      const tgl = toIso(r[map.tanggal]), kode = String(r[map.kode] == null ? '' : r[map.kode]).trim().toUpperCase();
      if (!tgl || !kode) { if (r.some(x => x != null && x !== '')) bad++; continue; }
      const g = k => map[k] == null ? 0 : toInt(r[map[k]]), key = tgl + '|' + kode, row = agg.get(key) || [tgl, kode, 0, 0, 0, 0, 0, 0];
      row[2] += g('qpb'); row[3] += g('qpick'); row[4] += g('qship'); row[5] += g('rpb'); row[6] += g('rpick'); row[7] += g('rship'); agg.set(key, row);
    }
    if (agg.size) return { rows: [...agg.values()], bad, sheet: sh.name };
  }
  throw new Error('Kolom tidak ditemukan. File harus punya kolom Tanggal, Kode Toko, Qty Ship dan Rp Ship (format laporan Per Toko).');
}
function uploadModal() {
  S.up = null;
  openModal(`<h2>Upload SL (laporan Per Toko)</h2>
    <label class="drop" id="drop" for="upf"><b>Pilih file</b> atau tarik ke sini<br><span class="small">.xlsx atau .csv &middot; kolom dibaca: Tanggal, Kode Toko, Qty, Rp</span><input type="file" id="upf" accept=".xlsx,.csv" hidden></label>
    <div id="upinfo"></div><div class="acts"><button class="btn" data-act="close">Tutup</button><button class="btn pri" id="upgo" data-act="upgo" disabled>Upload</button></div>`, true);
  const f = $('#upf'), drop = $('#drop');
  f.onchange = () => f.files[0] && upFile(f.files[0]);
  ['dragover', 'dragenter'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { if (e.dataTransfer.files[0]) upFile(e.dataTransfer.files[0]); });
}
async function upFile(file) {
  const box = $('#upinfo'); box.innerHTML = '<p class="mute">Membaca file...</p>'; $('#upgo').disabled = true;
  try {
    const sheets = /\.csv$/i.test(file.name) ? readCsv(await file.text()) : await readXlsx(await file.arrayBuffer());
    const r = parseSL(sheets), rows = r.rows, dates = [...new Set(rows.map(x => x[0]))].sort();
    const kodes = new Set(rows.map(x => x[1])), unk = [...kodes].filter(k => !S.d.tk[k]);
    const sumQ = rows.reduce((a, x) => a + x[4], 0), sumR = rows.reduce((a, x) => a + x[7], 0);
    S.up = { file: file.name, rows, dates, unk };
    box.innerHTML = `<div class="sum"><div><span>File</span><b>${esc(file.name)}</b></div><div><span>Tanggal</span><b>${tglID(dates[0])} - ${tglID(dates[dates.length - 1])} (${dates.length} hari)</b></div>
      <div><span>Baris / toko</span><b>${fmt(rows.length)} / ${fmt(kodes.size)}</b></div><div><span>Qty Ship / Rp Ship</span><b>${fmt(sumQ)} / ${rpFmt(sumR)}</b></div></div>
      <div class="alert a"><div>Data pada ${dates.length > 1 ? 'tanggal-tanggal' : 'tanggal'} ini yang sudah ada akan <b>diganti</b> oleh isi file.</div></div>
      ${unk.length ? `<div class="alert r"><div><b>${unk.length} kode belum terdaftar</b><span class="small">${esc(unk.slice(0, 12).join(', '))}${unk.length > 12 ? '...' : ''}. Tetap diupload; tambahkan tokonya dari Dashboard.</span></div></div>` : ''}
      ${r.bad ? `<p class="small mute">${r.bad} baris dilewati (tanggal atau kode kosong).</p>` : ''}<div class="prog" hidden><i></i></div>`;
    $('#upgo').disabled = !can('editor');
  } catch (e) { box.innerHTML = `<div class="alert r"><div>${esc(e.message)}</div></div>`; }
}
async function upGo() {
  const u = S.up; if (!u) return; const btn = $('#upgo'); btn.disabled = true; btn.textContent = 'Mengupload...';
  const bar = $('.prog'), fill = $('.prog i'); bar.hidden = false;
  try {
    await rpc('sl_mulai', { tanggal: u.dates });
    const CH = 2000;
    for (let i = 0; i < u.rows.length; i += CH) { await rpc('sl_tambah', { rows: u.rows.slice(i, i + CH) }); fill.style.width = Math.min(100, (i + CH) / u.rows.length * 100) + '%'; }
    const res = await rpc('sl_selesai', { file: u.file, baris: u.rows.length, min: u.dates[0], max: u.dates[u.dates.length - 1] });
    closeModal(); toast(`SL terupload: ${fmt(u.rows.length)} baris${res.tidak_dikenal.length ? `, ${res.tidak_dikenal.length} kode belum terdaftar` : ''}`);
    const per = u.dates[u.dates.length - 1].slice(0, 7); S.up = null; await load(per);
  } catch (e) { toast(e.message, true); btn.disabled = false; btn.textContent = 'Coba upload lagi'; }
}

/* ===================== event ===================== */
document.addEventListener('click', async e => {
  const nav = e.target.closest('[data-nav]'); if (nav) { go(nav.dataset.nav); return; }
  const el = e.target.closest('[data-act]'); if (!el) { if (e.target.id === 'modal') closeModal(); return; }
  const a = el.dataset.act, k = el.dataset.k, d = S.d;
  if (el.tagName === 'A') e.preventDefault();
  switch (a) {
    case 'logout': logout(); break;
    case 'close': closeModal(); break;
    case 'mprev': case 'mnext': { S.jd.p = 0; S.gs.mulai = ''; await run(() => load(perShift(S.per, a === 'mnext' ? 1 : -1))); break; }
    case 'sw': { const t = d.tk[k]; if (t && can('editor')) setAktif([k], !t.a); break; }
    case 'on': setAktif([k], true); break;
    case 'dsp': S.ds.p += +el.dataset.n; $('#dsList').innerHTML = dsList(); break;
    case 'jp': S.jd.p += +el.dataset.n; $('#jmat').innerHTML = jMatrix(); break;
    case 'csv': csvJadwal(); break;
    case 'goHari': go('hari', k); break;
    case 'upload': uploadModal(); break;
    case 'upgo': upGo(); break;
    case 'tokoBaru': tokoBaruModal(k); break;
    case 'hpick': S.hk.kode = k; S.hk.hari = null; S.hk.grup = false; render(); break;
    case 'lamp': { const n = +el.dataset.n, h = S.hk.hari, i = h.indexOf(n); if (i >= 0) h.splice(i, 1); else h.push(n); h.sort(); $('#hform').innerHTML = hForm(d.tk[S.hk.kode]); break; }
    case 'hsave': {
      const t = d.tk[S.hk.kode], kodes = [t.k]; if (S.hk.grup && t.g) d.toko.forEach(x => { if (x.g === t.g && x.k !== t.k) kodes.push(x.k); });
      if (!S.hk.hari.length) return toast('Pilih minimal 1 hari kirim', true);
      await run(async () => { await rpc('hari_simpan', { kodes, hari: S.hk.hari, berlaku_mulai: S.hk.mulai }); S.hk.hari = null; await reload(); }, `Hari kirim disimpan untuk ${kodes.length} toko`); break;
    }
    case 'nbSave': {
      const hari = [...document.querySelectorAll('#nh input:checked')].map(x => +x.value);
      await run(async () => { const r = await rpc('toko_simpan', { baru: true, kode: $('#nk').value, ins: $('#ni').value, nama: $('#nn').value, branch: $('#nb').value, grup: $('#ng').value, hari, berlaku_mulai: $('#nm').value }); closeModal(); S.hk.kode = r.kode; S.hk.hari = null; await reload(); }, 'Toko ditambahkan'); break;
    }
    case 'gadd': S.gs.kodes.push(k); S.gs.q = ''; $('#gq').value = ''; $('#gpick').hidden = true; $('#gchips').innerHTML = gChips(); geserPreviewSoon(); break;
    case 'grem': S.gs.kodes = S.gs.kodes.filter(x => x !== k); $('#gchips').innerHTML = gChips(); $('#gpick').innerHTML = gPick(); geserPreviewSoon(); break;
    case 'gsave': {
      if (!confirm(`Geser ${S.gs.hari} hari mulai ${tglID(S.gs.mulai)} untuk ${S.gs.pv ? S.gs.pv.toko : '?'} toko?`)) return;
      await run(async () => { await rpc('geser_simpan', gBody()); S.gs.kodes = []; S.gs.ket = ''; await reload(); }, 'Geser disimpan'); break;
    }
    case 'gdel': if (confirm('Hapus geser ini? Jadwal kembali seperti semula.')) await run(async () => { await rpc('geser_hapus', { id: +el.dataset.id }); await reload(); }, 'Geser dihapus'); break;
    case 'atab': S.adm.tab = el.dataset.t; render(); break;
    case 'uact': el.setAttribute('aria-checked', el.getAttribute('aria-checked') !== 'true'); break;
    case 'usave': { const tr = el.closest('tr'); await run(async () => { await rpc('profil_simpan', { id: tr.dataset.uid, role: tr.querySelector('[data-f=role]').value, aktif: tr.querySelector('[data-act=uact]').getAttribute('aria-checked') === 'true' }); await admLoad(); }, 'Pengguna disimpan'); break; }
  }
});
document.addEventListener('input', e => {
  const id = e.target.id;
  if (id === 'dsq') { S.ds.q = e.target.value; S.ds.p = 0; $('#dsList').innerHTML = dsList(); }
  else if (id === 'jq') { S.jd.q = e.target.value; S.jd.p = 0; $('#jmat').innerHTML = jMatrix(); }
  else if (id === 'hq') { S.hk.q = e.target.value; $('#hpick').innerHTML = hPick(); }
  else if (id === 'gq') { S.gs.q = e.target.value; const p = $('#gpick'); p.hidden = !S.gs.q; p.innerHTML = gPick(); }
  else if (id === 'gh') { S.gs.hari = e.target.value; geserPreviewSoon(); }
  else if (id === 'gk') S.gs.ket = e.target.value;
  else if (id === 'hm') { S.hk.mulai = e.target.value; }
});
document.addEventListener('change', e => {
  const id = e.target.id;
  if (id === 'dsb') { S.ds.branch = e.target.value; S.ds.p = 0; $('#dsList').innerHTML = dsList(); }
  else if (id === 'dss') { S.ds.st = e.target.value; S.ds.p = 0; $('#dsList').innerHTML = dsList(); }
  else if (id === 'jb') { S.jd.branch = e.target.value; S.jd.grup = ''; S.jd.p = 0; render(); }
  else if (id === 'jg') { S.jd.grup = e.target.value; S.jd.p = 0; $('#jmat').innerHTML = jMatrix(); }
  else if (id === 'hg') { S.hk.grup = e.target.checked; $('#hform').innerHTML = hForm(S.d.tk[S.hk.kode]); }
  else if (id === 'gb') { S.gs.branch = e.target.value; S.gs.kodes = []; render(); }
  else if (id === 'gm') { S.gs.mulai = e.target.value; geserPreviewSoon(); }
});
document.addEventListener('mouseover', e => {
  const c = e.target.closest && e.target.closest('svg[data-chart="dash"]');
  if (c && !c.dataset.w) { c.dataset.w = 1; wireChart(c, day => `<b>Tgl ${day} (${HARI3[isoDow(S.d.y, S.d.m, day) - 1]})</b><br>Plan: ${fmt(S.d.planDay[day])} toko<br>Aktual: ${day <= S.d.cut ? fmt(S.d.aktDay[day]) + ' toko' : 'belum ada SL'}`); }
});

boot();
