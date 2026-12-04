/* Unmass — turn photos of a book into an e-book. Everything stays on this device. */
'use strict';
{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
const thNum = n => String(n).replace(/\d/g, d => '๐๑๒๓๔๕๖๗๘๙'[d]);
const TH = /[฀-๿]/;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const toBlob = (c, q = .9) => new Promise(r => c.toBlob(r, 'image/jpeg', q));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LIB = {
  jszip: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  jspdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  tess: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'
};
function loadScript(src) {
  return new Promise((ok, no) => {
    if (document.querySelector('script[src="' + src + '"]')) return ok();
    const s = document.createElement('script'); s.src = src; s.onload = ok;
    s.onerror = () => { s.remove(); no(new Error('ต้องต่ออินเทอร์เน็ตครั้งแรกเพื่อโหลดเครื่องมือนี้')); };
    document.head.appendChild(s);
  });
}
const lsGet = (k, d) => { try { const v = localStorage.getItem('unmass.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem('unmass.' + k, JSON.stringify(v)); } catch (e) {} };

/* ---------- icons + mascot ---------- */
const I = {
  back: '<path d="M15 5l-7 7 7 7"/>', check: '<path d="M5 12l5 5 9-10"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="4"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  auto: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><path d="M10 13l2 2 3-4"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6h14v-6"/>',
  left: '<path d="M14 6l-6 6 6 6"/>', right: '<path d="M10 6l6 6-6 6"/>',
  undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 010 12h-2"/>',
  rot: '<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  text: '<path d="M5 6h14M12 6v13M8 19h8"/>', edge: '<path d="M4 7q8-4 16 0v12q-8-4-16 0z"/>',
  brush: '<path d="M18 3l3 3-9 9-3-3z"/><path d="M9 12c-3 0-5 2-5 5 0 1-1 2-2 2 4 2 8 1 9-3"/>',
  book: '<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z"/><path d="M12 6v14"/>',
  pdf: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>', photo: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'
};
const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
const MAS = { read: 'read', work: 'calm', happy: 'happy', huh: 'huh', calm: 'calm' };
function mascot(mood = 'read', cls = '') {
  return `<img class="mas ${cls}${mood === 'work' ? ' spin' : ''}" src="mas-${MAS[mood] || 'calm'}.webp" alt="" width="140" height="140" draggable="false">`;
}

/* ---------- toast + sheet ---------- */
let tt;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3600); }
let sheetDone = null;
function openSheet(html, onMount) {
  $('#sheet').innerHTML = html; $('#scrim').classList.add('on');
  return new Promise(res => { sheetDone = res; if (onMount) onMount($('#sheet'), closeSheet); });
}
function closeSheet(v) { $('#scrim').classList.remove('on'); const d = sheetDone; sheetDone = null; if (d) d(v); }
$('#scrim').addEventListener('click', e => { if (e.target.id === 'scrim') closeSheet(null); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetDone) closeSheet(null); });
function confirmSheet(title, body, yes, danger) {
  return openSheet(`<h3>${esc(title)}</h3><p class="mute">${esc(body)}</p><div class="end"><button class="btn" data-x="0">ยกเลิก</button><button class="btn pri" data-x="1" ${danger ? 'style="background:var(--warn);border-color:var(--warn);color:#fff"' : ''}>${esc(yes)}</button></div>`,
    (s, done) => s.querySelectorAll('[data-x]').forEach(b => b.onclick = () => done(b.dataset.x === '1')));
}

/* ---------- storage ---------- */
const DB = {
  db: null,
  open() {
    return new Promise(r => {
      try {
        const q = indexedDB.open('unmass', 1);
        q.onupgradeneeded = () => { const d = q.result; d.createObjectStore('books', { keyPath: 'id' }); d.createObjectStore('pages', { keyPath: 'id' }); d.createObjectStore('blobs'); };
        q.onsuccess = () => { this.db = q.result; r(true); }; q.onerror = () => r(false);
      } catch (e) { r(false); }
    });
  },
  req(store, mode, fn) {
    return new Promise(ok => {
      if (!this.db) return ok(null);
      try { const t = this.db.transaction(store, mode), rq = fn(t.objectStore(store)); t.oncomplete = () => ok(rq ? rq.result : null); t.onerror = t.onabort = () => ok(null); }
      catch (e) { ok(null); }
    });
  },
  put(s, v, k) { return this.req(s, 'readwrite', o => k === undefined ? o.put(v) : o.put(v, k)); },
  get(s, k) { return this.req(s, 'readonly', o => o.get(k)); },
  del(s, k) { return this.req(s, 'readwrite', o => o.delete(k)); },
  all(s) { return this.req(s, 'readonly', o => o.getAll()); }
};
const MEM = new Map(), URLS = new Map();
async function putBlob(k, b) { if (!DB.db) MEM.set(k, b); else await DB.put('blobs', b, k); dropUrl(k); }
async function getBlob(k) { return MEM.get(k) || (DB.db ? await DB.get('blobs', k) : null); }
async function delBlob(k) { MEM.delete(k); dropUrl(k); await DB.del('blobs', k); }
async function blobUrl(k) { if (URLS.has(k)) return URLS.get(k); const b = await getBlob(k); if (!b) return ''; const u = URL.createObjectURL(b); URLS.set(k, u); return u; }
function dropUrl(k) { const u = URLS.get(k); if (u) { URL.revokeObjectURL(u); URLS.delete(k); } }
async function hydrate(root = document) { for (const im of $$('img[data-k]', root)) { const u = await blobUrl(im.dataset.k); if (u) im.src = u; } }

const S = { books: new Map(), pages: new Map(), pending: 0, ocr: { on: false, stop: false, msg: '' } };
const pagesOf = b => b.order.map(id => S.pages.get(id)).filter(Boolean);
const missionNo = b => 'Mission ' + String([...S.books.values()].sort((x, y) => x.created - y.created).indexOf(b) + 1).padStart(3, '0');
const saveBook = b => { b.updated = Date.now(); return DB.put('books', b); };
const savePage = p => DB.put('pages', p);

/* ---------- episodes: each reading session is one "ตอน" inside the same book ---------- */
const EP_GAP = 6 * 3600e3;
function epsList(book) {
  if (!book.eps || !book.eps.length) { book.eps = [{ id: uid(), n: 1, at: book.created || Date.now(), start: null, read: false }]; DB.put('books', book); }
  const first = book.eps[0].id, ids = new Set(book.eps.map(e => e.id));
  for (const p of pagesOf(book)) if (!p.ep || !ids.has(p.ep)) { p.ep = first; savePage(p); }
  return book.eps;
}
function epRange(ep, ps) {
  if (!ps.length) return null;
  let a = null;
  if (ep.start != null && ep.start !== '') a = +ep.start;
  else { const i = ps.findIndex(p => p.pageNo != null); if (i >= 0) a = ps[i].pageNo - i; }
  return a == null || a < 1 ? null : [a, a + ps.length - 1];
}
function epsOf(book, onlyPages) {
  const list = epsList(book), all = pagesOf(book), out = [];
  for (const ep of list) {
    const ps = all.filter(p => p.ep === ep.id);
    if (!ps.length && ep !== list[list.length - 1]) continue;
    out.push({ ep, pages: ps, range: epRange(ep, ps) });
  }
  out.forEach((e, i) => {
    e.label = `ตอน ${e.ep.n}` + (e.range ? ` · หน้า ${e.range[0]}–${e.range[1]}` : '');
    const pv = out[i - 1], nx = out[i + 1];
    e.gap = pv && pv.range && e.range && e.range[0] > pv.range[1] + 1 ? [pv.range[1] + 1, e.range[0] - 1] : null;
    e.nextStart = nx && nx.range ? nx.range[0] : null;
  });
  return onlyPages ? out.filter(e => e.pages.length) : out;
}
function newEpisode(book) {
  const list = epsList(book), last = list[list.length - 1];
  if (!pagesOf(book).some(p => p.ep === last.id)) return last;
  const ep = { id: uid(), n: Math.max(...list.map(e => e.n)) + 1, at: Date.now(), start: null, read: false };
  list.push(ep); return ep;
}
function targetEp(book) {
  const list = epsList(book), last = list[list.length - 1];
  return Date.now() - (last.last || last.at) > EP_GAP ? newEpisode(book) : last;
}
const dayTh = t => { const d = new Date(t), n = new Date(), y = new Date(n - 864e5); return d.toDateString() === n.toDateString() ? 'วันนี้' : d.toDateString() === y.toDateString() ? 'เมื่อวาน' : d.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' }); };

/* ---------- image worker ---------- */
const PW = {
  w: null, n: 0, cb: new Map(),
  async init() {
    if (window.Worker && 'OffscreenCanvas' in window) {
      try {
        this.w = new Worker('proc.js');
        this.w.onmessage = e => { const { id, ok, r, err } = e.data, c = this.cb.get(id); if (!c) return; this.cb.delete(id); ok ? c[0](r) : c[1](new Error(err)); };
        const good = await Promise.race([this.call('ping', {}), sleep(4000).then(() => false)]);
        if (good) return;
        this.w.terminate(); this.w = null;
      } catch (e) { this.w = null; }
    }
    await loadScript('proc.js');
  },
  call(type, a) {
    if (this.w) return new Promise((ok, no) => { const id = ++this.n; this.cb.set(id, [ok, no]); this.w.postMessage({ id, type, ...a }); });
    return window.UnmassProc[type](a);
  }
};
let chain = Promise.resolve();
const queue = fn => (chain = chain.then(fn).catch(e => console.error(e)));

async function renderPage(pg) {
  const book = S.books.get(pg.bookId), photo = await getBlob('ph:' + pg.photo);
  if (!photo) return;
  const r = await PW.call('render', { photoId: pg.photo, photo, pts: pg.pts, mode: pg.mode || book.opts.mode, finger: pg.finger ?? book.opts.finger, erase: pg.erase });
  await putBlob('out:' + pg.id, r.out); await putBlob('th:' + pg.id, r.thumb);
  Object.assign(pg, { w: r.w, h: r.h, sig: r.sig, v: (pg.v || 0) + 1 });
  await savePage(pg);
}
function addPhotos(book, files) {
  const list = [...files].filter(f => !f.type || f.type.startsWith('image/'));
  if (!list.length) return;
  S.pending += list.length; refreshBusy();
  const ep = targetEp(book); ep.last = Date.now(); saveBook(book);
  for (const f of list) queue(async () => {
    try {
      const r = await PW.call('importPhoto', { blob: f, spread: book.opts.spread, rot: 0 });
      const ph = uid(); await putBlob('ph:' + ph, r.photo);
      for (let i = 0; i < r.sets.length; i++) {
        const pg = { id: uid(), bookId: book.id, photo: ph, side: i, pts: r.sets[i], erase: [], text: '', words: [], ocr: 0, chapter: null, asImage: false, mode: null, finger: null, ep: ep.id };
        S.pages.set(pg.id, pg); book.order.push(pg.id);
        await renderPage(pg);
      }
      await saveBook(book); bumpCover(book);
    } catch (e) { console.error(e); toast('เปิดรูปไม่ได้ 1 รูป'); }
    S.pending--; refreshBusy(); if (cur.name === 'book' && cur.book === book) { drawPages(book); drawStat(book); drawEpHint(book); const m = $('#bMis'); if (m) m.textContent = `${missionNo(book)} · ${book.order.length} pages`; }
  });
}

/* ---------- checks: double shots & skipped pages ---------- */
function inkSim(a, b) {
  if (!a || !b) return 0;
  const W = 160, H = 220, bit = (s, i) => (s[i >> 3] >> (i & 7)) & 1;
  const cover = (A, B) => {
    let n = 0, hit = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (!bit(A, i)) continue; n++;
      if (bit(B, i) || bit(B, i - 1) || bit(B, i + 1) || bit(B, i - W) || bit(B, i + W)) hit++;
    }
    return n < 80 ? -1 : hit / n;
  };
  const p = cover(a, b), q = cover(b, a);
  return p < 0 || q < 0 ? 0 : Math.min(p, q);
}
function bigrams(s) { s = s.replace(/\s+/g, ''); const m = new Set(); for (let i = 0; i < s.length - 1; i++) m.add(s.slice(i, i + 2)); return m; }
function textSim(a, b) { if (!a || !b || a.length < 60 || b.length < 60) return 0; const A = bigrams(a), B = bigrams(b); let n = 0; for (const x of A) if (B.has(x)) n++; return n / Math.max(A.size, B.size); }
function checks(book) {
  const ps = pagesOf(book), w = new Map();
  for (let i = 1; i < ps.length; i++) {
    const a = ps[i - 1], b = ps[i];
    if (a.ep !== b.ep) continue;
    for (const [q, t] of [[a, 'หน้าก่อน'], [ps[i - 2], 'สองหน้าก่อน']]) if (q && (textSim(q.text, b.text) > .8 || inkSim(q.sig, b.sig) > .93)) { w.set(b.id, 'อาจถ่ายซ้ำกับ' + t); break; }
    if (a.pageNo != null && b.pageNo != null) {
      if (b.pageNo - a.pageNo > 1) w.set(b.id, `อาจข้ามหน้า (เลขหน้า ${a.pageNo} แล้วข้ามไป ${b.pageNo})`);
      else if (b.pageNo === a.pageNo) w.set(b.id, 'เลขหน้าซ้ำกับหน้าก่อน');
    }
  }
  return w;
}

/* ---------- OCR ---------- */
const OCR = {
  w: null, loading: null,
  async worker() {
    if (this.w) return this.w;
    if (!this.loading) this.loading = (async () => {
      await loadScript(LIB.tess);
      return Tesseract.createWorker('tha+eng', 1, { logger: m => { if (m.status && m.status !== 'recognizing text') ocrNote(OCRMSG[m.status] || 'กำลังเตรียมตัวอ่าน', m.progress); } });
    })();
    try { this.w = await this.loading; } catch (e) { this.loading = null; throw e; }
    return this.w;
  },
  async page(pg) {
    const w = await this.worker(), b = await getBlob('out:' + pg.id);
    const { data } = await w.recognize(b, {}, { text: true, blocks: true });
    Object.assign(pg, parseOcr(data, pg.h || 1), { ocr: 1 });
    await savePage(pg);
  }
};
const OCRMSG = { 'loading tesseract core': 'กำลังโหลดตัวอ่าน', 'initializing tesseract': 'กำลังเตรียมตัวอ่าน', 'loading language traineddata': 'กำลังโหลดภาษาไทย (ครั้งแรกเท่านั้น)', 'initializing api': 'เกือบพร้อมแล้ว' };
function joinTh(a, b) { if (!a) return b; if (!b) return a; return a + (TH.test(a.slice(-1)) && TH.test(b[0]) ? '' : ' ') + b; }
const toDigits = s => s.replace(/[๐-๙]/g, d => '๐๑๒๓๔๕๖๗๘๙'.indexOf(d));
function parseOcr(data, H) {
  const words = [], paras = []; let pageNo = null;
  const addWord = w => words.push({ t: w.text, c: Math.round(w.confidence), b: [w.bbox.x0, w.bbox.y0, w.bbox.x1, w.bbox.y1] });
  const blocks = data.blocks || [];
  if (blocks.length) {
    for (const bl of blocks) for (const p of bl.paragraphs || []) {
      let s = '';
      for (const l of p.lines || []) {
        const t = (l.text || '').trim(); if (!t) continue;
        const bb = l.bbox, band = (bb.y1 < H * 0.1) || (bb.y0 > H * 0.9);
        const n = toDigits(t).replace(/[-–—\s.]/g, '');
        if (band && /^\d{1,4}$/.test(n)) { pageNo = +n; continue; }
        (l.words || []).forEach(addWord);
        s = joinTh(s, t);
      }
      if (s.trim()) paras.push(s.trim());
    }
  } else {
    (data.words || []).forEach(addWord);
    (data.text || '').split(/\n\s*\n/).forEach(p => { const s = p.split('\n').map(x => x.trim()).filter(Boolean).reduce(joinTh, ''); if (s) paras.push(s); });
  }
  const doubt = words.filter(w => w.c < 65 && /[฀-๿a-zA-Z]/.test(w.t)).length;
  return { text: paras.join('\n\n'), words, pageNo, doubt };
}
function ocrNote(msg, p) { S.ocr.msg = msg + (p != null && p < 1 ? ` ${Math.round(p * 100)}%` : ''); const el = $('#ocrMsg'); if (el) el.textContent = S.ocr.msg; }
async function ocrBook(book, onlyEmpty = true) {
  if (S.ocr.on) return;
  const todo = pagesOf(book).filter(p => !p.asImage && (!onlyEmpty || !p.ocr));
  if (!todo.length) return toast('อ่านครบทุกหน้าแล้ว');
  S.ocr = { on: true, stop: false, msg: 'กำลังเตรียมตัวอ่าน…', book: book.id, done: 0, total: todo.length };
  drawStat(book);
  try {
    for (const p of todo) {
      if (S.ocr.stop) break;
      ocrNote(`กำลังอ่านหน้า ${book.order.indexOf(p.id) + 1}`);
      await OCR.page(p); S.ocr.done++;
      drawStat(book); if (cur.name === 'book') drawPages(book);
    }
    if (!S.ocr.stop) toast('อ่านข้อความเสร็จแล้ว ลองไล่ดูคำที่ไฮไลต์ไว้นะ');
  } catch (e) { console.error(e); toast(e.message.includes('อินเทอร์เน็ต') ? e.message : 'อ่านข้อความไม่สำเร็จ ลองใหม่อีกครั้ง'); }
  S.ocr.on = false; S.ocr.msg = ''; drawStat(book); bumpCover(book);
}

/* ---------- covers ---------- */
const PALS = [
  { bg: '#14213d', dot: '#7aa2ff', card: '#f7f8fc', ink: '#14213d' },
  { bg: '#2f5bea', dot: '#c9d7ff', card: '#ffffff', ink: '#14213d' },
  { bg: '#f24c28', dot: '#ffd0c4', card: '#ffffff', ink: '#14213d' },
  { bg: '#0b1020', dot: '#ffc54d', card: '#f7f8fc', ink: '#14213d' },
  { bg: '#e9edf7', dot: '#2f5bea', card: '#ffffff', ink: '#14213d' }
];
const hashStr = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
function wrapText(x, text, maxW) {
  const seg = window.Intl && Intl.Segmenter ? [...new Intl.Segmenter('th', { granularity: 'word' }).segment(text)].map(s => s.segment) : [...text];
  const L = []; let cur = '';
  for (const w of seg) { if (x.measureText(cur + w).width > maxW && cur) { L.push(cur.trim()); cur = w.trimStart(); } else cur += w; }
  if (cur.trim()) L.push(cur.trim()); return L;
}
let masImg = null;
async function mascotImage() {
  if (masImg) return masImg;
  const im = new Image(); im.src = 'mas-calm.webp';
  try { await im.decode(); masImg = im; } catch (e) {}
  return masImg;
}
async function makeCover(book, W = 1200) {
  if (book.cover === 'page' && book.order.length) {
    const b = await getBlob('out:' + book.order[0]);
    if (b) { const bm = await createImageBitmap(b), H = Math.round(W * 1.5), c = mk(W, H), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); const s = Math.max(W / bm.width, H / bm.height); x.drawImage(bm, (W - bm.width * s) / 2, (H - bm.height * s) / 2, bm.width * s, bm.height * s); return toBlob(c, .88); }
  }
  try { await document.fonts.load(`700 ${W * .09}px "Chakra Petch"`); await document.fonts.load(`500 ${W * .04}px "Noto Sans Thai"`); await document.fonts.load(`500 ${W * .03}px "IBM Plex Mono"`); } catch (e) {}
  const H = Math.round(W * 1.5), c = mk(W, H), x = c.getContext('2d'), P = PALS[(book.palette ?? hashStr(book.id)) % PALS.length], u = W / 100;
  x.fillStyle = P.bg; x.fillRect(0, 0, W, H);
  let seed = hashStr(book.id + (book.title || '')); const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  x.strokeStyle = P.dot; x.lineWidth = .8 * u;
  for (const [rx, ry, rt] of [[70, 22, -.25], [52, 15, -.25]]) { x.beginPath(); x.ellipse(62 * u, 22 * u, rx * u, ry * u, rt, 0, 7); x.stroke(); }
  x.fillStyle = P.dot; x.beginPath(); x.arc(62 * u, 22 * u, 9 * u, 0, 7); x.fill();
  const star = (sx, sy, r) => { x.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, rr = k % 2 ? r * .38 : r; x.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); } x.closePath(); x.fill(); };
  for (let k = 0; k < 26; k++) { const sx = rnd() * W, sy = rnd() * 44 * u, r = (rnd() < .25 ? 1.8 : .9) * u; if (rnd() < .5) star(sx, sy, r * 1.6); else { x.beginPath(); x.arc(sx, sy, r * .6, 0, 7); x.fill(); } }
  for (let k = 0; k < 8; k++) { const sx = rnd() * W, sy = (120 + rnd() * 26) * u; x.beginPath(); x.arc(sx, sy, .7 * u, 0, 7); x.fill(); }
  const cx = 9 * u, cy = 46 * u, cw = W - 18 * u, ch = 70 * u, rr = 7 * u;
  x.fillStyle = P.card; x.beginPath(); x.roundRect ? x.roundRect(cx, cy, cw, ch, rr) : x.rect(cx, cy, cw, ch); x.fill();
  x.fillStyle = P.ink; x.textBaseline = 'top';
  let fs = 10 * u, lines;
  do { x.font = `700 ${fs}px "Chakra Petch", sans-serif`; lines = wrapText(x, book.title || 'หนังสือของฉัน', cw - 14 * u); fs *= .9; } while (lines.length > 4 && fs > 4 * u);
  fs /= .9; let y = cy + 9 * u;
  for (const l of lines) { x.fillText(l, cx + 7 * u, y); y += fs * 1.28; }
  if (book.author) { x.globalAlpha = .75; x.font = `500 ${4.4 * u}px "Noto Sans Thai", sans-serif`; x.fillText(book.author, cx + 7 * u, y + 2.5 * u); x.globalAlpha = 1; }
  const m = await mascotImage(); if (m) x.drawImage(m, W - 40 * u, cy + ch - 26 * u, 36 * u, 36 * u);
  x.globalAlpha = .75; x.font = `500 ${2.9 * u}px "IBM Plex Mono", monospace`; x.fillStyle = P.ink; x.fillText(('UNMASS · ' + missionNo(book)).toUpperCase().split('').join(String.fromCharCode(8202)), cx + 7 * u, cy + ch - 9 * u); x.globalAlpha = 1;
  const sw = [['#f24c28', .5], ['#2f5bea', .33], ['#ffb627', .17]]; let sx0 = cx; for (const [c2, f] of sw) { x.fillStyle = c2; x.fillRect(sx0, cy + ch - 3.2 * u, cw * f, 1.2 * u); sx0 += cw * f; }
  return toBlob(c, .9);
}
const coverBusy = new Set();
function bumpCover(book) { delBlob('cv:' + book.id); if (cur.name === 'lib') drawLib(); }
async function coverUrl(book) {
  const k = 'cv:' + book.id; let u = await blobUrl(k); if (u) return u;
  if (coverBusy.has(book.id)) return ''; coverBusy.add(book.id);
  try { await putBlob(k, await makeCover(book, 360)); } finally { coverBusy.delete(book.id); }
  return blobUrl(k);
}

/* ---------- routing ---------- */
let cur = { name: 'lib' };
function go(h) { if (location.hash !== h) location.hash = h; else route(); }
window.addEventListener('hashchange', route);
function route() {
  stopEditor();
  const h = location.hash.slice(1);
  if (h.startsWith('book-') && S.books.has(h.slice(5))) return viewBook(S.books.get(h.slice(5)));
  if (h.startsWith('page-') && S.pages.has(h.slice(5))) { const p = S.pages.get(h.slice(5)); return viewPage(S.books.get(p.bookId), p); }
  viewLib();
}
const top = html => { $('#top').innerHTML = html; };
const view = html => { $('#view').innerHTML = html; window.scrollTo(0, 0); };

/* ---------- library ---------- */
function viewLib() { cur = { name: 'lib' }; drawLib(true); }
async function drawLib(first) {
  const books = [...S.books.values()].sort((a, b) => b.updated - a.updated);
  top(`<div class="brand">${mascot('read', 'bob').replace('width="140" height="140"', 'width="48" height="48"')}<b>Un<i>mass</i></b></div><div class="acts"><button class="iconbtn" id="gear" aria-label="ตั้งค่า">${ic('gear')}</button></div>`);
  const card = b => {
    const ps = pagesOf(b), done = ps.filter(p => p.ocr || p.asImage).length;
    return `<button class="book" data-b="${esc(b.id)}"><div class="cv"><img data-cv="${esc(b.id)}" alt=""></div><span class="mission">${missionNo(b)} · ${ps.length} pages</span><b>${esc(b.title || 'หนังสือไม่มีชื่อ')}</b><span class="small mute">${ps.length} หน้า${ps.length ? ` · อ่านแล้ว ${done}` : ''}</span>${ps.length ? `<div class="bar"><i style="width:${Math.round(done / ps.length * 100)}%"></i></div>` : ''}</button>`;
  };
  const allP = books.reduce((n, b) => n + b.order.length, 0), readP = books.reduce((n, b) => n + pagesOf(b).filter(p => p.ocr || p.asImage).length, 0);
  const html = `<section class="hello">${mascot(books.length ? 'read' : 'happy', 'bob')}<div><h2>ชั้นหนังสือไร้น้ำหนัก</h2><p class="mute" style="margin:4px 0 0">${books.length ? 'ทุกเล่มที่กำลังปลดมวลอยู่ในภารกิจนี้' : 'ปลดมวลออกจากหนังสือเล่มหนัก ให้ลอยติดตัวไปได้ทุกที่'}</p></div></section>
  ${books.length ? `<div class="stats"><div><span class="lab">Missions</span><span class="big">${books.length}</span></div><div><span class="lab">Pages scanned</span><span class="big">${allP}</span></div><div><span class="lab">Text read</span><span class="big">${allP ? Math.round(readP / allP * 100) : 0}<small style="font-size:.5em">%</small></span></div></div>` : ''}
  <div class="shelf"><button class="book newbook" id="newBook"><div class="cv"><span class="plus">${ic('plus')}</span></div><b>เล่มใหม่</b><span class="small mute">ปลดมวลเล่มถัดไป</span></button>${books.map(card).join('')}</div>
  <div class="foot"><span class="small mute" id="store">ทุกอย่างเก็บไว้ใน iPad เครื่องนี้เท่านั้น</span><button class="btn sm" id="offline">${ic('dl')} เตรียมใช้ออฟไลน์</button></div>`;
  if (first || cur.name === 'lib') { $('#view').innerHTML = html; if (first) window.scrollTo(0, 0); }
  $('#newBook').onclick = newBook;
  $('#gear').onclick = settingsSheet;
  $('#offline').onclick = prepareOffline;
  $$('.book[data-b]').forEach(b => b.onclick = () => go('#book-' + b.dataset.b));
  for (const im of $$('img[data-cv]')) { const b = S.books.get(im.dataset.cv); const u = await coverUrl(b); if (u && im.isConnected) im.src = u; }
  storeInfo();
}
async function storeInfo() {
  try { const e = await navigator.storage.estimate(); const el = $('#store'); if (el) el.textContent = `ทุกอย่างเก็บไว้ในเครื่องนี้เท่านั้น · ใช้พื้นที่ ${(e.usage / 1048576).toFixed(0)} MB`; } catch (e) {}
}
async function newBook() {
  const r = await openSheet(`<h3>เล่มใหม่</h3><p class="mute small">ใส่ชื่อไว้ก่อน แก้ทีหลังได้</p>
    <label class="f" for="nbT">ชื่อหนังสือ</label><input type="text" id="nbT" autocomplete="off">
    <label class="f" for="nbA">ผู้แต่ง</label><input type="text" id="nbA" autocomplete="off">
    <div class="end"><button class="btn" data-x="0">ยกเลิก</button><button class="btn pri" data-x="1">เริ่มเลย</button></div>`,
    (s, done) => { setTimeout(() => $('#nbT').focus(), 250); s.querySelectorAll('[data-x]').forEach(b => b.onclick = () => done(b.dataset.x === '1' ? { t: $('#nbT').value.trim(), a: $('#nbA').value.trim() } : null)); });
  if (!r) return;
  const b = { id: uid(), title: r.t || 'หนังสือไม่มีชื่อ', author: r.a, created: Date.now(), updated: Date.now(), order: [], opts: { spread: true, mode: 'bw', finger: true }, cover: 'auto', palette: Math.floor(Math.random() * PALS.length) };
  S.books.set(b.id, b); await saveBook(b); go('#book-' + b.id);
}
function settingsSheet() {
  openSheet(`<h3>เกี่ยวกับ Unmass</h3>
  <p>แอปนี้ทำงานในเครื่องทั้งหมด รูปและข้อความไม่ถูกส่งไปที่ไหน การอ่านตัวหนังสือใช้ Tesseract ซึ่งต้องต่อเน็ตครั้งแรกเพื่อโหลดภาษาไทย หลังจากนั้นใช้ออฟไลน์ได้</p>
  <p class="mute small">ถ้าลบข้อมูลเว็บไซต์ใน Safari หนังสือที่ทำค้างไว้จะหายไปด้วย ส่งออกเป็นอีบุ๊กเก็บไว้ทุกครั้งที่ทำเสร็จ</p>
  <div class="end"><button class="btn pri" data-x>ปิด</button></div>`, (s, done) => s.querySelector('[data-x]').onclick = () => done());
}
async function prepareOffline() {
  const b = $('#offline'); b.disabled = true; b.textContent = 'กำลังเตรียม…';
  try { await Promise.all([loadScript(LIB.jszip), loadScript(LIB.jspdf)]); await OCR.worker(); toast('พร้อมใช้ออฟไลน์แล้ว'); b.textContent = 'พร้อมใช้ออฟไลน์แล้ว'; }
  catch (e) { toast('ต้องต่ออินเทอร์เน็ตก่อน แล้วลองอีกครั้ง'); b.disabled = false; b.innerHTML = ic('dl') + ' เตรียมใช้ออฟไลน์'; }
}

/* ---------- book view ---------- */
function viewBook(book) {
  cur = { name: 'book', book };
  top(`<button class="iconbtn" id="back" aria-label="กลับไปชั้นหนังสือ">${ic('back')}</button><h1 id="bTitle" style="cursor:pointer"><span class="mission" id="bMis" style="display:block">${missionNo(book)} · ${book.order.length} pages</span>${esc(book.title)}</h1><div class="acts"><button class="btn pri" id="exp">${ic('share')} ส่งออก</button></div>`);
  $('#back').onclick = () => go('#');
  $('#bTitle').onclick = () => editBook(book);
  $('#exp').onclick = () => exportSheet(book);
  const o = book.opts;
  view(`<div class="addbar">
    <div class="card addcard">
      <div class="row"><button class="btn pri" id="camAuto">${ic('cam')} สแกนด้วยกล้อง</button>
      <label class="btn" for="fAlbum">${ic('img')} เลือกรูปจากอัลบั้ม</label><input id="fAlbum" type="file" accept="image/*" multiple hidden>
      <input id="fCam" type="file" accept="image/*" capture="environment" hidden></div>
      <div class="row ephint" id="epHint"></div>
      <div class="row"><label class="tog"><input type="checkbox" id="oSpread" ${o.spread ? 'checked' : ''}> ภาพละ 2 หน้า</label><label class="tog"><input type="checkbox" id="oFinger" ${o.finger ? 'checked' : ''}> ลบนิ้วอัตโนมัติ</label>
      <div class="seg" role="group" aria-label="โหมดภาพ">${[['bw', 'ขาวดำ'], ['color', 'สี'], ['raw', 'ภาพดิบ']].map(([k, t]) => `<button data-mode="${k}" aria-pressed="${o.mode === k}">${t}</button>`).join('')}</div></div>
    </div>
    <div class="card stat" id="stat"></div>
  </div>
  <div id="busy"></div><div id="pages"></div>`);
  $('#fAlbum').onchange = e => { addPhotos(book, e.target.files); e.target.value = ''; };
  $('#fCam').onchange = e => { addPhotos(book, e.target.files); e.target.value = ''; };
  $('#camAuto').onclick = () => openCamera(book);
  $('#oSpread').onchange = e => { o.spread = e.target.checked; saveBook(book); };
  const rerenderAll = () => { const ps = pagesOf(book).filter(p => (p.mode == null) || true); S.pending += ps.length; refreshBusy(); for (const p of ps) queue(async () => { await renderPage(p); S.pending--; refreshBusy(); if (cur.book === book) drawPages(book); }); };
  $('#oFinger').onchange = e => { o.finger = e.target.checked; saveBook(book); if (book.order.length) rerenderAll(); };
  $$('[data-mode]').forEach(b => b.onclick = () => { o.mode = b.dataset.mode; $$('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x === b)); saveBook(book); if (book.order.length) rerenderAll(); });
  const v = $('#view');
  v.ondragover = e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); };
  v.ondrop = e => { const f = [...(e.dataTransfer?.files || [])]; if (f.length) { e.preventDefault(); addPhotos(book, f); toast(`กำลังเพิ่ม ${f.length} รูป`); } };
  drawStat(book); refreshBusy(); drawPages(book); drawEpHint(book);
}
function drawEpHint(book) {
  const el = $('#epHint'); if (!el) return;
  const all = epsOf(book), last = all[all.length - 1], prev = [...all].reverse().find(e => e.range);
  const next = !last.pages.length || Date.now() - (last.ep.last || last.ep.at) > EP_GAP;
  el.innerHTML = `<span class="small"><b>รูปที่เพิ่มต่อจากนี้ → ${next && last.pages.length ? `ตอน ${last.ep.n + 1} (ใหม่)` : `ตอน ${last.ep.n}`}</b>${prev ? ` · ครั้งก่อนถ่ายถึงหน้า ${prev.range[1]}` : ''}</span>
    ${!next ? `<button class="btn sm ghost" id="epNew">${ic('plus')} เริ่มตอนใหม่</button>` : ''}`;
  const b = $('#epNew'); if (b) b.onclick = async () => { const ep = newEpisode(book); ep.last = Date.now(); await saveBook(book); toast(`เริ่มตอน ${ep.n} แล้ว รูปต่อจากนี้จะอยู่ในตอนนี้`); drawPages(book); drawEpHint(book); };
}
async function epSheet(book, e) {
  const r = await openSheet(`<h3>ตอน ${e.ep.n}</h3>
    <p class="small mute" style="margin:0">ถ่ายเมื่อ${dayTh(e.ep.at)} · ${e.pages.length} หน้า</p>
    <label class="f" for="epS">เริ่มที่หน้าไหนในเล่มจริง</label><input type="number" inputmode="numeric" min="1" id="epS" value="${e.ep.start ?? ''}" placeholder="${e.range ? e.range[0] + ' (อ่านจากเลขหน้าให้แล้ว)' : 'เช่น 40'}">
    <label class="tog" style="margin-top:12px"><input type="checkbox" id="epR" ${e.ep.read ? 'checked' : ''}> อ่านตอนนี้จบแล้ว</label>
    <div class="end" style="justify-content:space-between"><button class="btn" data-x="exp">${ic('share')} ส่งออกเฉพาะตอนนี้</button><span class="row"><button class="btn" data-x="0">ยกเลิก</button><button class="btn pri" data-x="1">บันทึก</button></span></div>`,
    (s, done) => s.querySelectorAll('[data-x]').forEach(b => b.onclick = () => done(b.dataset.x === '0' ? null : { x: b.dataset.x, st: $('#epS').value.trim(), rd: $('#epR').checked })));
  if (!r) return;
  e.ep.start = r.st ? Math.max(1, parseInt(r.st, 10)) : null; e.ep.read = r.rd; await saveBook(book);
  drawPages(book); drawEpHint(book);
  if (r.x === 'exp') exportSheet(book, e.ep.id);
}
async function editBook(book) {
  const r = await openSheet(`<h3>ข้อมูลหนังสือ</h3>
    <label class="f" for="ebT">ชื่อหนังสือ</label><input type="text" id="ebT" value="${esc(book.title)}">
    <label class="f" for="ebA">ผู้แต่ง</label><input type="text" id="ebA" value="${esc(book.author || '')}">
    <div class="end" style="justify-content:space-between"><button class="btn" data-x="del" style="color:var(--warn)">${ic('trash')} ลบเล่มนี้</button><span class="row"><button class="btn" data-x="0">ยกเลิก</button><button class="btn pri" data-x="1">บันทึก</button></span></div>`,
    (s, done) => s.querySelectorAll('[data-x]').forEach(b => b.onclick = () => done(b.dataset.x === '1' ? { t: $('#ebT').value.trim(), a: $('#ebA').value.trim() } : b.dataset.x === 'del' ? 'del' : null)));
  if (r === 'del') {
    if (!await confirmSheet('ลบเล่มนี้?', `รูปและข้อความทั้ง ${book.order.length} หน้าจะหายไปจากเครื่องนี้ และเอากลับมาไม่ได้`, 'ลบเล่มนี้', true)) return;
    for (const p of pagesOf(book)) await removePage(book, p, true);
    S.books.delete(book.id); await DB.del('books', book.id); await delBlob('cv:' + book.id); go('#'); return;
  }
  if (!r) return;
  book.title = r.t || book.title; book.author = r.a; await saveBook(book); bumpCover(book); viewBook(book);
}
function drawStat(book) {
  const el = $('#stat'); if (!el || cur.book !== book) return;
  const ps = pagesOf(book), done = ps.filter(p => p.ocr || p.asImage).length, w = checks(book), running = S.ocr.on && S.ocr.book === book.id;
  const pct = ps.length ? Math.round(done / ps.length * 100) : 0;
  el.innerHTML = `<div class="row" style="justify-content:space-between;align-items:flex-end"><div><span class="lab">Text read · ${done}/${ps.length} หน้า</span><div class="big">${pct}<small style="font-size:.5em">%</small></div></div>
    ${running ? `<button class="btn sm" id="ocrStop">หยุด</button>` : `<button class="btn sm pri" id="ocrAll" ${ps.length && done < ps.length ? '' : 'disabled'}>${ic('text')} อ่านทุกหน้า</button>`}</div>
    <div class="meter"><i style="width:${ps.length ? Math.round(done / ps.length * 100) : 0}%"></i></div>
    <span class="small mute" id="ocrMsg">${esc(running ? S.ocr.msg : ps.length ? 'อ่านเสร็จแล้วตรวจคำที่ไฮไลต์ได้ในแต่ละหน้า' : 'เพิ่มรูปก่อน แล้วค่อยให้อ่านข้อความ')}</span>
    ${w.size ? `<div class="warns">${[...w].map(([id, m]) => `<button data-p="${esc(id)}">หน้า ${book.order.indexOf(id) + 1}: ${esc(m)}</button>`).join('')}</div>` : ''}`;
  const a = $('#ocrAll'); if (a) a.onclick = () => ocrBook(book);
  const s = $('#ocrStop'); if (s) s.onclick = () => { S.ocr.stop = true; ocrNote('จะหยุดหลังจบหน้านี้'); };
  $$('.warns [data-p]', el).forEach(b => b.onclick = () => go('#page-' + b.dataset.p));
}
function refreshBusy() {
  const el = $('#busy'); if (!el) return;
  el.innerHTML = S.pending > 0 ? `<div class="busy">${mascot('work', 'bob')}<span>กำลังปรับหน้าให้เรียบ… เหลืออีก ${S.pending} ภาพ</span></div>` : '';
}
async function drawPages(book) {
  const el = $('#pages'); if (!el) return;
  const ps = pagesOf(book), w = checks(book);
  if (!ps.length && !S.pending) {
    el.innerHTML = `<div class="empty">${mascot('read', 'bob')}<h2 style="font-size:26px">ยังไม่มีหน้าเลย</h2><p class="mute" style="margin:0;max-width:30em">กางหนังสือวางบนโต๊ะ ถ่ายทีละ 2 หน้า แล้วเลือกรูปเข้ามาทีเดียวหลายรูปได้เลย</p>
    <div class="tips"><div><b>พื้นสีเข้ม</b>วางบนโต๊ะหรือผ้าสีเข้ม จะหาขอบกระดาษได้แม่นขึ้น</div><div><b>แสงสว่างทั่วถึง</b>เลี่ยงเงามือและเงาโทรศัพท์ที่ทับหน้ากระดาษ</div><div><b>ถ่ายตรงจากด้านบน</b>ให้หนังสือเต็มภาพ และจับแค่ริมขอบกระดาษ</div></div></div>`;
    return;
  }
  const card = p => { const i = book.order.indexOf(p.id); return `<button class="pg" data-p="${esc(p.id)}" aria-label="หน้า ${i + 1}">${p.chapter != null ? `<span class="rib">บทใหม่</span>` : ''}${w.has(p.id) ? `<span class="wn" title="${esc(w.get(p.id))}">!</span>` : ''}<div class="ppr"><img data-k="th:${esc(p.id)}" alt=""></div><span>${i + 1}${p.ocr ? '<i class="dot" aria-label="มีข้อความแล้ว"></i>' : ''}</span></button>`; };
  const eps = epsOf(book, true);
  el.innerHTML = `<p class="small mute" style="margin:0 0 12px">แตะค้างที่หน้าแล้วลากเพื่อสลับลำดับ หรือลากรูปจากแอปรูปภาพมาวางที่นี่ได้</p>` + eps.map(e => `
    ${e.gap ? `<div class="epgap">ข้ามหน้า ${e.gap[0]}–${e.gap[1]}</div>` : ''}
    <section class="ep${e.ep.read ? ' read' : ''}"><button class="eph" data-ep="${esc(e.ep.id)}"><span class="epn">${e.ep.read ? ic('check') : e.ep.n}</span><span class="ept"><b>${esc(e.label)}</b><span class="small mute">${dayTh(e.ep.at)} · ${e.pages.length} หน้า${e.ep.read ? ' · อ่านแล้ว' : ''}${e.range ? '' : ' · แตะเพื่อใส่เลขหน้า'}</span></span></button>
    <div class="pages">${e.pages.map(card).join('')}</div></section>`).join('');
  $$('.pg', el).forEach(b => b.onclick = () => { if (!noClick) go('#page-' + b.dataset.p); });
  $$('.eph', el).forEach(b => b.onclick = () => { const e = eps.find(x => x.ep.id === b.dataset.ep); if (e) epSheet(book, e); });
  hydrate(el); enableReorder(el, book);
}
let noClick = false;
function enableReorder(el, book) {
  if (el.dataset.ro) return; el.dataset.ro = 1;
  let t = null, drag = null, st = null;
  el.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });
  el.addEventListener('contextmenu', e => { if (e.target.closest('.pg')) e.preventDefault(); });
  el.addEventListener('pointerdown', e => {
    const b = e.target.closest('.pg'); if (!b || e.button > 0) return;
    st = { x: e.clientX, y: e.clientY, id: e.pointerId };
    t = setTimeout(() => { drag = b; b.classList.add('lift'); try { b.setPointerCapture(st.id); } catch (er) {} if (navigator.vibrate) navigator.vibrate(15); }, 380);
  });
  el.addEventListener('pointermove', e => {
    if (!st) return;
    if (!drag) { if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8) { clearTimeout(t); st = null; } return; }
    drag.style.transform = `translate(${e.clientX - st.x}px,${e.clientY - st.y}px) scale(1.06)`;
    drag.style.visibility = 'hidden'; const o = document.elementFromPoint(e.clientX, e.clientY); drag.style.visibility = '';
    const over = o && o.closest('.pg');
    $$('.pg', el).forEach(x => x.classList.toggle('drop', x === over && x !== drag));
  });
  const end = async () => {
    clearTimeout(t);
    if (drag) {
      const over = $('.pg.drop', el), id = drag.dataset.p; drag = null; noClick = true; setTimeout(() => noClick = false, 80);
      if (over) { const to = book.order.indexOf(over.dataset.p), mv = S.pages.get(id), tg = S.pages.get(over.dataset.p); if (mv && tg && mv.ep !== tg.ep) { mv.ep = tg.ep; await savePage(mv); } book.order.splice(book.order.indexOf(id), 1); book.order.splice(to, 0, id); await saveBook(book); toast(`ย้ายไปเป็นหน้า ${to + 1} แล้ว`); bumpCover(book); }
      drawPages(book); drawStat(book);
    }
    st = null;
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
async function removePage(book, p, quiet) {
  book.order = book.order.filter(id => id !== p.id); S.pages.delete(p.id);
  await DB.del('pages', p.id); await delBlob('out:' + p.id); await delBlob('th:' + p.id);
  if (![...S.pages.values()].some(q => q.photo === p.photo)) await delBlob('ph:' + p.photo);
  if (!quiet) { await saveBook(book); bumpCover(book); }
}

/* ---------- page editor ---------- */
let ED = null;
function stopEditor() { if (ED && ED.ro) ED.ro.disconnect(); ED = null; }
const K6 = ['tl', 'tm', 'tr', 'br', 'bm', 'bl'];
const ctl = (a, m, b) => ({ x: 2 * m.x - (a.x + b.x) / 2, y: 2 * m.y - (a.y + b.y) / 2 });
function viewPage(book, pg, tab) {
  cur = { name: 'page', book, pg };
  const ps = pagesOf(book), i = ps.indexOf(pg);
  tab = tab || lsGet('tab', 'edge');
  top(`<button class="iconbtn" id="back" aria-label="กลับไปภาพรวมเล่ม">${ic('back')}</button><h1>หน้า ${i + 1} <span class="mute" style="font-size:16px">/ ${ps.length}</span></h1>
  <div class="acts"><button class="iconbtn" id="prev" aria-label="หน้าก่อน" ${i ? '' : 'disabled style="opacity:.35"'}>${ic('left')}</button><button class="iconbtn" id="next" aria-label="หน้าถัดไป" ${i < ps.length - 1 ? '' : 'disabled style="opacity:.35"'}>${ic('right')}</button></div>`);
  $('#back').onclick = () => go('#book-' + book.id);
  $('#prev').onclick = () => i && go('#page-' + ps[i - 1].id);
  $('#next').onclick = () => i < ps.length - 1 && go('#page-' + ps[i + 1].id);
  const warn = checks(book).get(pg.id);
  view(`<div class="tabs"><div class="seg" role="tablist">${[['edge', 'ขอบหน้า', 'edge'], ['erase', 'ลบรอย', 'brush'], ['text', 'ข้อความ', 'text']].map(([k, t]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${t}</button>`).join('')}</div></div>
  ${warn ? `<div class="busy" style="background:var(--butter)">${mascot('huh')}<span>${esc(warn)}</span></div>` : ''}
  <div class="pv"><div id="tab"></div>
  <aside class="opts" aria-label="ตัวเลือกของหน้านี้">
    <label class="tog"><input type="checkbox" id="chap" ${pg.chapter != null ? 'checked' : ''}> เริ่มบทใหม่ที่หน้านี้</label>
    <input type="text" id="chapT" placeholder="ชื่อบท เช่น บทที่ ๑ เด็กชายกับแมว" value="${esc(pg.chapter || '')}" ${pg.chapter != null ? '' : 'hidden'}>
    <label class="tog"><input type="checkbox" id="asImg" ${pg.asImage ? 'checked' : ''}> ใส่หน้านี้เป็นรูป (เช่น ภาพประกอบ ตาราง)</label>
    <span style="flex-basis:100%;height:0"></span>
    <div class="seg" role="group" aria-label="โหมดภาพหน้านี้">${[[null, 'ตามเล่ม'], ['bw', 'ขาวดำ'], ['color', 'สี'], ['raw', 'ดิบ']].map(([k, t]) => `<button data-pm="${k}" aria-pressed="${pg.mode === k}">${t}</button>`).join('')}</div>
    <button class="btn sm" id="rot">${ic('rot')} หมุนภาพ</button>
    <button class="btn sm" id="mvL">${ic('left')} ย้ายก่อน</button><button class="btn sm" id="mvR">ย้ายหลัง ${ic('right')}</button>
    <button class="btn sm" id="del" style="color:var(--warn)">${ic('trash')} ลบหน้า</button>
    <span class="small mute kbd">แป้นลูกศรซ้ายขวาเพื่อเปลี่ยนหน้า · 1 2 3 เพื่อสลับแท็บ</span>
  </aside></div>`);
  $$('[data-tab]').forEach(b => b.onclick = () => { lsSet('tab', b.dataset.tab); $$('[data-tab]').forEach(x => x.setAttribute('aria-pressed', x === b)); stopEditor(); drawTab(book, pg, b.dataset.tab); });
  $('#chap').onchange = e => { pg.chapter = e.target.checked ? ($('#chapT').value.trim()) : null; $('#chapT').hidden = !e.target.checked; if (e.target.checked) $('#chapT').focus(); savePage(pg); };
  $('#chapT').oninput = e => { pg.chapter = e.target.value; savePage(pg); };
  $('#asImg').onchange = e => { pg.asImage = e.target.checked; savePage(pg); };
  $$('[data-pm]').forEach(b => b.onclick = async () => { pg.mode = b.dataset.pm === 'null' ? null : b.dataset.pm; $$('[data-pm]').forEach(x => x.setAttribute('aria-pressed', x === b)); await rerender(book, pg); });
  $('#rot').onclick = () => rotatePhoto(book, pg);
  $('#mvL').onclick = () => movePage(book, pg, -1); $('#mvR').onclick = () => movePage(book, pg, 1);
  $('#del').onclick = async () => {
    if (!await confirmSheet('ลบหน้านี้?', 'หน้านี้จะหายไปจากเล่ม เอากลับมาไม่ได้', 'ลบหน้า', true)) return;
    const nx = ps[i + 1] || ps[i - 1]; await removePage(book, pg); go(nx ? '#page-' + nx.id : '#book-' + book.id);
  };
  drawTab(book, pg, tab);
}
async function rerender(book, pg) {
  const t = $('#tab'); if (t) t.style.opacity = .6;
  await new Promise(r => queue(async () => { await renderPage(pg); r(); }));
  if (t) t.style.opacity = 1;
  if (cur.pg === pg) { const im = $('#res'); if (im) im.src = await blobUrl('out:' + pg.id); if (ED && ED.onRender) ED.onRender(); }
}
async function movePage(book, pg, d) {
  const i = book.order.indexOf(pg.id), j = i + d; if (j < 0 || j >= book.order.length) return;
  [book.order[i], book.order[j]] = [book.order[j], book.order[i]]; await saveBook(book); viewPage(book, pg);
  toast(`ย้ายไปเป็นหน้า ${j + 1} แล้ว`);
}
async function rotatePhoto(book, pg) {
  const old = await getBlob('ph:' + pg.photo); if (!old) return;
  const sibs = pagesOf(book).filter(p => p.photo === pg.photo);
  const r = await PW.call('importPhoto', { blob: old, spread: sibs.length > 1, rot: 90 });
  const ph = uid(), oldId = pg.photo; await putBlob('ph:' + ph, r.photo);
  sibs.forEach((p, k) => { p.photo = ph; p.pts = r.sets[Math.min(p.side || k, r.sets.length - 1)]; p.words = []; });
  await delBlob('ph:' + oldId);
  for (const p of sibs) await renderPage(p);
  viewPage(book, pg); toast('หมุนภาพแล้ว');
}
function drawTab(book, pg, tab) {
  if (tab === 'erase') return tabErase(book, pg);
  if (tab === 'text') return tabText(book, pg);
  return tabEdge(book, pg);
}

/* edge tab */
async function tabEdge(book, pg) {
  $('#tab').innerHTML = `<div class="ed2"><div><div class="stage" id="stage"><canvas id="ed"></canvas></div><p class="hint">ลากจุดสีส้มให้ตรงมุมกระดาษ จุดขาวตรงกลางให้ตรงกับเส้นโค้งของขอบบนและล่าง</p></div>
  <div class="side"><div class="paper"><img id="res" alt="หน้าที่ปรับแล้ว"></div><div class="row"><button class="btn sm" id="auto">${ic('edge')} หาขอบใหม่</button><label class="tog"><input type="checkbox" id="pFinger" ${(pg.finger ?? book.opts.finger) ? 'checked' : ''}> ลบนิ้ว</label></div></div></div>`;
  $('#res').src = await blobUrl('out:' + pg.id);
  const photo = await getBlob('ph:' + pg.photo); if (!photo) return;
  const bm = await createImageBitmap(photo), cv = $('#ed'), x = cv.getContext('2d'), stage = $('#stage');
  const sibs = pagesOf(book).filter(p => p.photo === pg.photo);
  ED = { bm, drag: null, ptr: null };
  const V = {};
  const scr = p => ({ x: V.ox + p.x * bm.width * V.s, y: V.oy + p.y * bm.height * V.s });
  function draw() {
    if (!ED || !cv.isConnected) return;
    const W = stage.clientWidth, H = stage.clientHeight, r = devicePixelRatio || 1;
    if (cv.width !== Math.round(W * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
    x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, W, H);
    V.s = Math.min((W - 24) / bm.width, (H - 24) / bm.height); V.ox = (W - bm.width * V.s) / 2; V.oy = (H - bm.height * V.s) / 2;
    x.drawImage(bm, V.ox, V.oy, bm.width * V.s, bm.height * V.s);
    for (const p of sibs) {
      const act = p === pg, P = {}; for (const k of K6) P[k] = scr(p.pts[k]);
      const cT = ctl(P.tl, P.tm, P.tr), cB = ctl(P.bl, P.bm, P.br);
      x.beginPath(); x.moveTo(P.tl.x, P.tl.y); x.quadraticCurveTo(cT.x, cT.y, P.tr.x, P.tr.y); x.lineTo(P.br.x, P.br.y); x.quadraticCurveTo(cB.x, cB.y, P.bl.x, P.bl.y); x.closePath();
      if (act) { x.fillStyle = 'rgba(255,162,131,.16)'; x.fill(); x.setLineDash([]); x.lineWidth = 3; x.strokeStyle = '#ffa283'; }
      else { x.setLineDash([7, 7]); x.lineWidth = 2; x.strokeStyle = 'rgba(255,247,239,.75)'; }
      x.stroke(); x.setLineDash([]);
      if (act) for (const k of K6) { const q = P[k], mid = k[1] === 'm'; x.beginPath(); x.arc(q.x, q.y, mid ? 10 : 12, 0, 7); x.fillStyle = mid ? '#fff' : '#ffa283'; x.fill(); x.lineWidth = 3; x.strokeStyle = mid ? '#f07c58' : '#fff'; x.stroke(); }
    }
    if (ED.drag && ED.ptr) {   // magnifier so the finger does not hide the corner
      const q = scr(pg.pts[ED.drag]), R = 62, Z = 3, lx = Math.min(W - R - 8, Math.max(R + 8, q.x)), ly = q.y - R - 46 < R + 8 ? q.y + R + 46 : q.y - R - 46;
      x.save(); x.beginPath(); x.arc(lx, ly, R, 0, 7); x.clip();
      const sx = (q.x - V.ox) / V.s, sy = (q.y - V.oy) / V.s, sr = R / (V.s * Z);
      x.fillStyle = '#2f2622'; x.fillRect(lx - R, ly - R, R * 2, R * 2);
      x.drawImage(bm, sx - sr, sy - sr, sr * 2, sr * 2, lx - R, ly - R, R * 2, R * 2);
      x.strokeStyle = '#ffa283'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(lx - 12, ly); x.lineTo(lx + 12, ly); x.moveTo(lx, ly - 12); x.lineTo(lx, ly + 12); x.stroke();
      x.restore(); x.beginPath(); x.arc(lx, ly, R, 0, 7); x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke();
    }
  }
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.onpointerdown = e => {
    const m = pos(e); let best = null, bd = 34;
    for (const k of K6) { const q = scr(pg.pts[k]), d = Math.hypot(q.x - m.x, q.y - m.y); if (d < bd) { bd = d; best = k; } }
    if (!best) { for (const p of sibs) if (p !== pg) for (const k of K6) { const q = scr(p.pts[k]); if (Math.hypot(q.x - m.x, q.y - m.y) < 30) return go('#page-' + p.id); } return; }
    ED.drag = best; ED.ptr = m; ED.off = { x: scr(pg.pts[best]).x - m.x, y: scr(pg.pts[best]).y - m.y };
    cv.setPointerCapture(e.pointerId); e.preventDefault(); draw();
  };
  cv.onpointermove = e => {
    if (!ED || !ED.drag) return; const m = pos(e); ED.ptr = m;
    const p = pg.pts[ED.drag];
    p.x = Math.min(1, Math.max(0, (m.x + ED.off.x - V.ox) / (bm.width * V.s)));
    p.y = Math.min(1, Math.max(0, (m.y + ED.off.y - V.oy) / (bm.height * V.s)));
    draw();
  };
  cv.onpointerup = cv.onpointercancel = async () => { if (!ED || !ED.drag) return; ED.drag = null; ED.ptr = null; draw(); pg.words = []; await rerender(book, pg); };
  $('#auto').onclick = async () => {
    const r = await PW.call('importPhoto', { blob: photo, spread: sibs.length > 1, rot: 0 });
    pg.pts = r.sets[Math.min(pg.side || 0, r.sets.length - 1)]; draw(); await rerender(book, pg);
  };
  $('#pFinger').onchange = async e => { pg.finger = e.target.checked; await rerender(book, pg); };
  ED.ro = new ResizeObserver(draw); ED.ro.observe(stage); draw();
}

/* erase tab */
async function tabErase(book, pg) {
  const size = lsGet('brush', .025);
  $('#tab').innerHTML = `<div class="ed2"><div><div class="paper brush" id="bwrap"><canvas id="bc"></canvas></div><p class="hint" id="bhint"></p></div>
  <div class="side card" style="padding:18px"><h3 style="font-size:20px">แปรงลบรอย</h3>
  <div class="seg" role="group" aria-label="ขนาดแปรง">${[[.012, 'เล็ก'], [.025, 'กลาง'], [.05, 'ใหญ่']].map(([v, t]) => `<button data-sz="${v}" aria-pressed="${v === size}">${t}</button>`).join('')}</div>
  <div class="row"><button class="btn sm" id="undo" ${pg.erase.length ? '' : 'disabled'}>${ic('undo')} ย้อนกลับ</button><button class="btn sm" id="clr" ${pg.erase.length ? '' : 'disabled'}>ล้างทั้งหมด</button></div>
  <p class="small mute" style="margin:0">ถ้านิ้วบังตัวหนังสืออยู่ ตัวหนังสือตรงนั้นจะหายไปด้วย ลองถ่ายหน้านั้นใหม่จะดีกว่า</p></div></div>`;
  let brush = size;
  $$('[data-sz]').forEach(b => b.onclick = () => { brush = +b.dataset.sz; lsSet('brush', brush); $$('[data-sz]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  const cv = $('#bc'), x = cv.getContext('2d');
  let img = null;
  async function load() { const b = await getBlob('out:' + pg.id); img = await createImageBitmap(b); cv.width = img.width; cv.height = img.height; x.drawImage(img, 0, 0); }
  await load();
  ED = { onRender: load };
  let stroke = null;
  const pos = e => { const r = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const paint = () => { x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineCap = x.lineJoin = 'round'; x.lineWidth = stroke.r * 2 * cv.width; const p = stroke.p, n = p.length; if (n === 1) { x.beginPath(); x.arc(p[0][0] * cv.width, p[0][1] * cv.height, stroke.r * cv.width, 0, 7); x.fill(); } else { x.beginPath(); x.moveTo(p[n - 2][0] * cv.width, p[n - 2][1] * cv.height); x.lineTo(p[n - 1][0] * cv.width, p[n - 1][1] * cv.height); x.stroke(); } };
  let pen = lsGet('pen', false);
  const setTA = () => { cv.style.touchAction = pen ? 'pan-x pan-y pinch-zoom' : 'none'; const h = $('#bhint'); if (h) h.textContent = pen ? 'ใช้ Apple Pencil ป้ายลบรอย ส่วนนิ้วใช้เลื่อนหน้าจอได้ตามปกติ' : 'ใช้นิ้วหรือ Apple Pencil ป้ายทับรอยนิ้ว เงา หรือคราบ ให้กลายเป็นกระดาษขาว'; };
  setTA();
  cv.onpointerdown = e => {
    if (e.pointerType === 'pen' && !pen) { pen = true; lsSet('pen', true); setTA(); }
    if (pen && e.pointerType === 'touch') return;
    const pr = e.pointerType === 'pen' && e.pressure > 0 ? .6 + e.pressure * .8 : 1;
    stroke = { r: brush * pr, p: [pos(e)] }; cv.setPointerCapture(e.pointerId); paint(); e.preventDefault();
  };
  cv.onpointermove = e => { if (!stroke) return; const p = pos(e), l = stroke.p[stroke.p.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) < .003) return; stroke.p.push(p.map(v => Math.round(v * 1e4) / 1e4)); paint(); };
  cv.onpointerup = cv.onpointercancel = async () => { if (!stroke) return; pg.erase.push(stroke); stroke = null; $('#undo').disabled = $('#clr').disabled = false; await rerender(book, pg); };
  $('#undo').onclick = async () => { pg.erase.pop(); await rerender(book, pg); $('#undo').disabled = $('#clr').disabled = !pg.erase.length; };
  $('#clr').onclick = async () => { pg.erase = []; await rerender(book, pg); $('#undo').disabled = $('#clr').disabled = true; };
}

/* text tab */
async function tabText(book, pg) {
  const showHl = lsGet('hl', true);
  $('#tab').innerHTML = `<div class="ed2"><div><div class="paper"><img id="res" alt="หน้าที่ปรับแล้ว"><canvas class="hl" id="hl"></canvas></div>
  <label class="tog" style="margin-top:8px"><input type="checkbox" id="hlOn" ${showHl ? 'checked' : ''}> ไฮไลต์คำที่ตัวอ่านไม่แน่ใจ</label></div>
  <div class="side"><div class="row"><button class="btn sm pri" id="ocr1">${ic('text')} ${pg.ocr ? 'อ่านหน้านี้ใหม่' : 'อ่านข้อความหน้านี้'}</button><span class="small mute" id="ocrMsg">${pg.ocr ? (pg.doubt ? `มี ${pg.doubt} คำที่ควรตรวจ` : 'ดูเรียบร้อยดี') : ''}</span></div>
  <textarea class="txt" id="txt" placeholder="ยังไม่มีข้อความ กดอ่านข้อความด้านบน หรือพิมพ์เองก็ได้" aria-label="ข้อความในหน้านี้">${esc(pg.text)}</textarea>
  <p class="small mute" style="margin:0">เว้นบรรทัดว่างหนึ่งบรรทัดเพื่อขึ้นย่อหน้าใหม่</p></div></div>`;
  const im = $('#res'); im.src = await blobUrl('out:' + pg.id);
  const hl = $('#hl');
  function drawHl() {
    if (!hl.isConnected || !im.naturalWidth) return;
    hl.width = im.clientWidth; hl.height = im.clientHeight; const x = hl.getContext('2d'); x.clearRect(0, 0, hl.width, hl.height);
    if (!$('#hlOn').checked || !pg.w) return;
    const s = hl.width / pg.w; x.fillStyle = 'rgba(255,200,97,.45)';
    for (const w of pg.words || []) if (w.c < 65 && /[฀-๿a-zA-Z]/.test(w.t)) x.fillRect(w.b[0] * s - 2, w.b[1] * s - 2, (w.b[2] - w.b[0]) * s + 4, (w.b[3] - w.b[1]) * s + 4);
  }
  im.onload = drawHl; if (im.complete) drawHl();
  ED = { ro: new ResizeObserver(drawHl) }; ED.ro.observe(im);
  $('#hlOn').onchange = e => { lsSet('hl', e.target.checked); drawHl(); };
  $('#txt').oninput = e => { pg.text = e.target.value; if (!pg.ocr && pg.text.trim()) pg.ocr = 1; clearTimeout(ED.t); ED.t = setTimeout(() => savePage(pg), 400); };
  $('#ocr1').onclick = async () => {
    if (S.ocr.on) return toast('กำลังอ่านทั้งเล่มอยู่ รอสักครู่นะ');
    const b = $('#ocr1'); b.disabled = true; ocrNote('กำลังเตรียมตัวอ่าน…');
    try { await OCR.page(pg); if (cur.pg === pg) { $('#txt').value = pg.text; ocrNote(pg.doubt ? `มี ${pg.doubt} คำที่ควรตรวจ` : pg.text ? 'ดูเรียบร้อยดี' : 'ไม่พบข้อความในหน้านี้'); drawHl(); } }
    catch (e) { ocrNote(e.message.includes('อินเทอร์เน็ต') ? e.message : 'อ่านไม่สำเร็จ ลองอีกครั้ง'); }
    b.disabled = false;
  };
}

/* ---------- export ---------- */
const xmlEsc = esc;
const fname = (b, ext) => ((b.title || 'หนังสือ').replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '').trim().slice(0, 80) || 'หนังสือ') + '.' + ext;
const paraList = t => (t || '').split(/\n\s*\n/).map(p => p.split('\n').map(l => l.trim()).filter(Boolean).reduce(joinTh, '')).filter(Boolean);
const xhtml = (t, body, head = '') => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="th" lang="th"><head><meta charset="UTF-8"/><title>${t}</title>${head}<link rel="stylesheet" type="text/css" href="style.css"/></head><body>${body}</body></html>`;
/* sections for export: episodes, each split by chapter marks */
function sectionsOf(book, epId) {
  const all = epsOf(book, true), multi = all.length > 1;
  const eps = epId ? all.filter(e => e.ep.id === epId) : all;
  let chN = 0;
  return { multi, eps: eps.map(e => {
    const subs = []; let c = null;
    e.pages.forEach(p => {
      if (p.chapter != null) { chN++; c = { title: (p.chapter || '').trim() || `บทที่ ${thNum(chN)}`, pages: [], marked: true }; subs.push(c); }
      else if (!c) { c = { title: multi ? e.label : 'เริ่มเรื่อง', pages: [], marked: false }; subs.push(c); }
      c.pages.push(p);
    });
    return { ...e, subs };
  }) };
}
const epEndNote = e => `จบตอน ${e.ep.n}` + (e.range ? ` · ตัดจากหน้า ${e.range[0]}–${e.range[1]} ของเล่มจริง` : '') + (e.nextStart ? ` · ตอนต่อไปเริ่มหน้า ${e.nextStart}` : '');
async function dividerPage(book, e, W = 1000, H = 1400) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#f7f8fc'; x.fillRect(0, 0, W, H);
  x.textAlign = 'center'; x.fillStyle = '#5d6b8a';
  x.font = '500 30px "IBM Plex Mono","Noto Sans Thai",monospace';
  if (e.gap) x.fillText(`— ข้ามหน้า ${e.gap[0]}–${e.gap[1]} —`, W / 2, H * .36);
  x.fillStyle = '#2f5bea'; x.beginPath(); x.arc(W / 2, H * .44, 46, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.font = '700 48px "Chakra Petch",sans-serif'; x.fillText(String(e.ep.n), W / 2, H * .44 + 17);
  x.fillStyle = '#14213d'; x.font = '700 64px "Chakra Petch","Noto Sans Thai",sans-serif'; x.fillText(`ตอน ${e.ep.n}`, W / 2, H * .53);
  x.font = '500 38px "Noto Sans Thai",sans-serif'; x.fillStyle = '#5d6b8a';
  x.fillText(e.range ? `หน้า ${e.range[0]}–${e.range[1]}` : `${e.pages.length} หน้า`, W / 2, H * .58);
  x.font = '400 28px "Noto Sans Thai",sans-serif'; x.fillText(`ถ่ายเมื่อ ${new Date(e.ep.at).toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })}`, W / 2, H * .63);
  x.fillStyle = '#f24c28'; x.fillRect(W / 2 - 40, H * .67, 80, 6);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .9));
}
function opf(book, man, spine, fxl) {
  const mod = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  return `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bid" xml:lang="th"${fxl ? ' prefix="rendition: http://www.idpf.org/vocab/rendition/#"' : ''}><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bid">urn:uuid:${book.uuid}</dc:identifier><dc:title>${xmlEsc(book.title || 'หนังสือ')}</dc:title><dc:creator>${xmlEsc(book.author || 'ไม่ระบุ')}</dc:creator><dc:language>th</dc:language><meta property="dcterms:modified">${mod}</meta><meta name="cover" content="cover-img"/>${fxl ? '<meta property="rendition:layout">pre-paginated</meta><meta property="rendition:spread">auto</meta>' : ''}</metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="style.css" media-type="text/css"/><item id="cover-img" href="img/cover.jpg" media-type="image/jpeg" properties="cover-image"/><item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>${man}</manifest><spine><itemref idref="cover"/>${spine}</spine></package>`;
}
async function epubBase(book, coverBlob) {
  await loadScript(LIB.jszip);
  if (!book.uuid) { book.uuid = crypto.randomUUID ? crypto.randomUUID() : uid(); await saveBook(book); }
  const z = new JSZip(), orig = z.file.bind(z);
  z.file = (n, d, o) => d === undefined ? orig(n) : orig(n, d, Object.assign({ createFolders: false }, o));
  z.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  z.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  z.file('META-INF/com.apple.ibooks.display-options.xml', '<?xml version="1.0" encoding="UTF-8"?><display_options><platform name="*"><option name="specified-fonts">false</option></platform></display_options>');
  z.file('OEBPS/img/cover.jpg', coverBlob);
  return z;
}
async function buildTextEpub(book, opt, coverBlob, epId) {
  const z = await epubBase(book, coverBlob), sec = sectionsOf(book, epId);
  z.file('OEBPS/style.css', 'body{margin:0 5%;line-height:1.75}h2{font-size:1.4em;margin:1.2em 0 1em;text-align:center;line-height:1.4}h3{font-size:1.15em;margin:1.4em 0 .8em;text-align:center}p{text-indent:1.6em;margin:0 0 .45em}figure{margin:1em 0;text-align:center}figure img{max-width:100%;max-height:92vh}.cover{margin:0;padding:0;text-align:center}.cover img{max-width:100%;max-height:100vh}.gap,.when,.end{text-indent:0;text-align:center;color:#6b7590;font-size:.85em}.gap{margin:1.5em 0 .5em}.when{margin:-.6em 0 1.6em}.end{margin:2.4em 0 1em;padding-top:1em;border-top:1px solid #ccd3e2}');
  z.file('OEBPS/cover.xhtml', xhtml('ปก', `<div class="cover"><img src="img/cover.jpg" alt="${xmlEsc(book.title)}"/></div>`));
  let man = '', spine = '', nav = '', n = 0, imgN = 0;
  for (const e of sec.eps) {
    let sub = '';
    for (let si = 0; si < e.subs.length; si++) {
      const ch = e.subs[si], items = []; n++;
      for (const p of ch.pages) {
        const ps = p.asImage ? [] : paraList(p.text);
        if (p.asImage || !ps.length) { const k = ++imgN; z.file(`OEBPS/img/p${k}.jpg`, await getBlob('out:' + p.id)); man += `<item id="i${k}" href="img/p${k}.jpg" media-type="image/jpeg"/>`; items.push({ img: k }); continue; }
        ps.forEach((t, j) => { const last = items[items.length - 1]; if (j === 0 && opt.join && last && last.p != null) last.p = joinTh(last.p, t); else items.push({ p: t }); });
      }
      let head = '';
      if (si === 0 && sec.multi) head = (e.gap ? `<p class="gap">— ข้ามหน้า ${e.gap[0]}–${e.gap[1]} —</p>` : '') + `<h2>${xmlEsc(e.label)}</h2><p class="when">ถ่ายเมื่อ ${xmlEsc(new Date(e.ep.at).toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }))}</p>`;
      if (ch.marked) head += sec.multi ? `<h3>${xmlEsc(ch.title)}</h3>` : `<h2>${xmlEsc(ch.title)}</h2>`;
      else if (!sec.multi && e.subs.length > 1) head += `<h2>${xmlEsc(ch.title)}</h2>`;
      const tail = sec.multi && si === e.subs.length - 1 ? `<p class="end">${xmlEsc(epEndNote(e))}</p>` : '';
      const body = head + items.map(it => it.img ? `<figure><img src="img/p${it.img}.jpg" alt="หน้า"/></figure>` : `<p>${xmlEsc(it.p)}</p>`).join('') + tail;
      z.file(`OEBPS/c${n}.xhtml`, xhtml(xmlEsc(ch.title), body));
      man += `<item id="c${n}" href="c${n}.xhtml" media-type="application/xhtml+xml"/>`; spine += `<itemref idref="c${n}"/>`;
      if (sec.multi) { if (si === 0) nav += `<li><a href="c${n}.xhtml">${xmlEsc(e.label)}</a>`; if (ch.marked) sub += `<li><a href="c${n}.xhtml">${xmlEsc(ch.title)}</a></li>`; }
      else nav += `<li><a href="c${n}.xhtml">${xmlEsc(ch.title)}</a></li>`;
    }
    if (sec.multi) nav += (sub ? `<ol>${sub}</ol>` : '') + '</li>';
  }
  z.file('OEBPS/nav.xhtml', xhtml('สารบัญ', `<nav epub:type="toc"><h2>สารบัญ</h2><ol>${nav}</ol></nav>`));
  z.file('OEBPS/content.opf', opf(epMeta(book, epId), man, spine, false));
  return z.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
}
const epMeta = (book, epId) => { if (!epId) return book; const e = (book.eps || []).find(x => x.id === epId); return { ...book, uuid: book.uuid + '-' + epId, title: `${book.title || 'หนังสือ'} · ตอน ${e ? e.n : ''}` }; };
async function pageSeq(book, epId) {
  const sec = sectionsOf(book, epId), seq = [];
  for (const e of sec.eps) {
    if (sec.multi) seq.push({ blob: await dividerPage(book, e), w: 1000, h: 1400, nav: e.label });
    e.subs.forEach((ch, si) => ch.pages.forEach((p, i) => seq.push({ page: p, w: p.w || 1000, h: p.h || 1400, nav: !sec.multi && i === 0 ? ch.title : sec.multi && ch.marked && i === 0 ? ch.title : null, sub: sec.multi })));
  }
  return seq;
}
async function buildImageEpub(book, coverBlob, epId) {
  const z = await epubBase(book, coverBlob), seq = await pageSeq(book, epId);
  z.file('OEBPS/style.css', 'html,body{margin:0;padding:0}img{display:block}');
  const cb = await createImageBitmap(coverBlob);
  z.file('OEBPS/cover.xhtml', xhtml('ปก', `<img src="img/cover.jpg" width="${cb.width}" height="${cb.height}" alt=""/>`, `<meta name="viewport" content="width=${cb.width}, height=${cb.height}"/>`));
  let man = '', spine = '', nav = '', open = false;
  for (let i = 0; i < seq.length; i++) {
    const q = seq[i], k = i + 1;
    z.file(`OEBPS/img/p${k}.jpg`, q.blob || await getBlob('out:' + q.page.id));
    z.file(`OEBPS/p${k}.xhtml`, xhtml(`หน้า ${k}`, `<img src="img/p${k}.jpg" width="${q.w}" height="${q.h}" alt=""/>`, `<meta name="viewport" content="width=${q.w}, height=${q.h}"/>`));
    man += `<item id="i${k}" href="img/p${k}.jpg" media-type="image/jpeg"/><item id="p${k}" href="p${k}.xhtml" media-type="application/xhtml+xml"/>`;
    spine += `<itemref idref="p${k}"/>`;
    if (q.nav && q.blob) { nav += (open ? '</ol></li>' : '') + `<li><a href="p${k}.xhtml">${xmlEsc(q.nav)}</a><ol>`; open = true; }
    else if (q.nav) nav += `<li><a href="p${k}.xhtml">${xmlEsc(q.nav)}</a></li>`;
  }
  if (open) nav += '</ol></li>';
  nav = nav.replace(/<ol><\/ol>/g, '');
  if (!nav) nav = '<li><a href="p1.xhtml">เริ่มอ่าน</a></li>';
  z.file('OEBPS/nav.xhtml', xhtml('สารบัญ', `<nav epub:type="toc"><h2>สารบัญ</h2><ol>${nav}</ol></nav>`));
  z.file('OEBPS/content.opf', opf(epMeta(book, epId), man, spine, true));
  return z.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
}
async function buildPdf(book, coverBlob, epId) {
  await loadScript(LIB.jspdf);
  const { jsPDF } = window.jspdf; let doc = null;
  const add = async (blob, w, h) => {
    const o = w > h ? 'l' : 'p';
    if (!doc) doc = new jsPDF({ unit: 'px', format: [w, h], orientation: o, hotfixes: ['px_scaling'], compress: true }); else doc.addPage([w, h], o);
    doc.addImage(new Uint8Array(await blob.arrayBuffer()), 'JPEG', 0, 0, w, h);
  };
  const cb = await createImageBitmap(coverBlob); await add(coverBlob, cb.width, cb.height);
  for (const q of await pageSeq(book, epId)) await add(q.blob || await getBlob('out:' + q.page.id), q.w, q.h);
  doc.setProperties({ title: book.title || '', author: book.author || '' });
  return doc.output('blob');
}
async function exportSheet(book, onlyEp) {
  if (!pagesOf(book).length) return toast('เพิ่มหน้าก่อนนะ แล้วค่อยรวมเล่ม');
  const eps = epsOf(book, true), multi = eps.length > 1;
  let scope = onlyEp || null;
  const psOf = () => scope ? pagesOf(book).filter(p => p.ep === scope) : pagesOf(book);
  let ps = psOf();
  const read = ps.filter(p => p.ocr || p.asImage).length;
  let kind = read === ps.length ? 'text' : 'image';
  const lastEp = eps[eps.length - 1];
  const cv = await coverUrl(book);
  const C = (k, icn, t, d) => `<button class="choice" data-k="${k}" aria-pressed="${kind === k}"><span class="ic">${ic(icn)}</span><span><b>${t}</b><span class="small mute">${d}</span></span></button>`;
  openSheet(`<h3>รวมเล่ม “${esc(book.title)}”</h3>
  <div class="coverrow"><img id="cvPrev" src="${cv}" alt="ปกหนังสือ"><div class="side" style="gap:8px"><b>หน้าปก</b>
  <div class="seg"><button data-cv="auto" aria-pressed="${book.cover !== 'page'}">ปกน่ารัก</button><button data-cv="page" aria-pressed="${book.cover === 'page'}">ใช้หน้าแรก</button></div>
  <button class="btn sm ghost" id="shuf" ${book.cover === 'page' ? 'hidden' : ''}>สุ่มสีปกใหม่</button></div></div>
  ${multi ? `<div style="margin:4px 0 14px"><b style="display:block;margin-bottom:8px">ส่งออกส่วนไหน</b><div class="seg"><button data-sc="" aria-pressed="${!scope}">ทั้งเล่ม · ${eps.length} ตอน</button><button data-sc="${esc(onlyEp || lastEp.ep.id)}" aria-pressed="${!!scope}">${esc(scope ? 'ตอน ' + eps.find(e => e.ep.id === scope).ep.n : 'ตอนล่าสุด (' + lastEp.ep.n + ')')}</button></div>
  <p class="small mute" style="margin:8px 0 0" id="scNote">${scope ? 'ได้ไฟล์เล็กแยกของตอนนี้ ชื่อไฟล์ลงท้ายด้วยเลขตอน' : 'ทุกตอนอยู่ในไฟล์เดียว มีสารบัญแยกตอนและป้ายบอกหน้าที่ข้าม ส่งซ้ำแล้วเลือกแทนที่ไฟล์เดิมใน Books'}</p></div>` : ''}
  <div class="choices">
  ${C('text', 'book', 'อีบุ๊กแบบข้อความ', `ขยายตัวอักษรได้ เปลี่ยนฟอนต์และธีมกลางคืนได้ · อ่านข้อความแล้ว ${read}/${ps.length} หน้า${read < ps.length ? ' หน้าที่ยังไม่อ่านจะใส่เป็นรูป' : ''}`)}
  ${C('image', 'photo', 'อีบุ๊กแบบรูปหน้ากระดาษ', 'เหมือนเล่มจริงทุกหน้า ไม่มีคำผิด แต่ขยายตัวอักษรไม่ได้')}
  ${C('pdf', 'pdf', 'PDF', 'เปิดได้ทุกแอป เหมาะกับการเก็บสำรองหรือพิมพ์')}
  </div>
  <label class="tog" id="joinRow" ${kind === 'text' ? '' : 'hidden'}><input type="checkbox" id="join" ${lsGet('join', true) ? 'checked' : ''}> ต่อย่อหน้าที่ถูกตัดข้ามหน้าให้เป็นย่อหน้าเดียว</label>
  <div class="end"><button class="btn" data-x="0">ยกเลิก</button><button class="btn pri" id="mk">สร้างไฟล์</button></div>`, (s, done) => {
    $$('.choice', s).forEach(b => b.onclick = () => { kind = b.dataset.k; $$('.choice', s).forEach(x => x.setAttribute('aria-pressed', x === b)); $('#joinRow').hidden = kind !== 'text'; });
    const refreshCv = async () => { await delBlob('cv:' + book.id); $('#cvPrev').src = await coverUrl(book); };
    $$('[data-cv]', s).forEach(b => b.onclick = async () => { book.cover = b.dataset.cv; $$('[data-cv]', s).forEach(x => x.setAttribute('aria-pressed', x === b)); $('#shuf').hidden = book.cover === 'page'; await saveBook(book); refreshCv(); });
    $('#shuf').onclick = async () => { book.palette = ((book.palette ?? 0) + 1) % PALS.length; await saveBook(book); refreshCv(); };
    s.querySelector('[data-x]').onclick = () => done();
    $$('[data-sc]', s).forEach(b => b.onclick = () => { scope = b.dataset.sc || null; $$('[data-sc]', s).forEach(x => x.setAttribute('aria-pressed', x === b)); $('#scNote').textContent = scope ? 'ได้ไฟล์เล็กแยกของตอนนี้ ชื่อไฟล์ลงท้ายด้วยเลขตอน' : 'ทุกตอนอยู่ในไฟล์เดียว มีสารบัญแยกตอนและป้ายบอกหน้าที่ข้าม ส่งซ้ำแล้วเลือกแทนที่ไฟล์เดิมใน Books'; });
    $('#mk').onclick = async () => {
      lsSet('join', $('#join').checked);
      $('#sheet').innerHTML = `<div class="done">${mascot('work', 'bob')}<h3>กำลังปลดมวล…</h3><p class="mute">หนังสือหนาอาจใช้เวลาสักครู่</p></div>`;
      try {
        const cover = await makeCover(book, 1200);
        const blob = kind === 'text' ? await buildTextEpub(book, { join: lsGet('join', true) }, cover, scope) : kind === 'image' ? await buildImageEpub(book, cover, scope) : await buildPdf(book, cover, scope);
        const se = scope && eps.find(e => e.ep.id === scope), nm = fname(book, kind === 'pdf' ? 'pdf' : 'epub').replace(/(\.\w+)$/, se ? ` - ตอน ${se.ep.n}$1` : '$1');
        const file = new File([blob], nm, { type: kind === 'pdf' ? 'application/pdf' : 'application/epub+zip' });
        $('#sheet').innerHTML = `<div class="done">${mascot('happy', 'bob')}<h3>ไร้น้ำหนักแล้ว!</h3><p class="mute">${esc(file.name)} · ${(file.size / 1048576).toFixed(1)} MB</p>
          <div class="end" style="justify-content:center"><button class="btn" id="dl">${ic('dl')} บันทึกลงไฟล์</button><button class="btn pri" id="sh">${ic('share')} ส่งไปแอปหนังสือ</button></div>
          <p class="small mute">กด “ส่งไปแอปหนังสือ” แล้วเลือกแอป Books (หนังสือ) จากเมนูแชร์</p><button class="btn ghost" id="cl">ปิด</button></div>`;
        $('#sh').onclick = () => shareFile(file); $('#dl').onclick = () => saveFile(file); $('#cl').onclick = () => done();
        if (!(navigator.canShare && navigator.canShare({ files: [file] }))) $('#sh').hidden = true;
      } catch (e) {
        console.error(e);
        $('#sheet').innerHTML = `<div class="done">${mascot('read')}<h3>รวมเล่มไม่สำเร็จ</h3><p class="mute">${esc(e.message || 'ลองอีกครั้งนะ')}</p><button class="btn pri" id="cl">ปิด</button></div>`; $('#cl').onclick = () => done();
      }
    };
  });
}
async function shareFile(file) {
  try { await navigator.share({ files: [file], title: file.name }); }
  catch (e) { if (e.name !== 'AbortError') saveFile(file); }
}
async function saveFile(file) {
  const dl = window.claude && window.claude.use ? await window.claude.use('downloads').catch(() => null) : null;
  if (dl) { try { await dl.save({ filename: file.name, data: file }); } catch (e) {} return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/* ---------- continuous camera ---------- */
let CAM = null;
async function openCamera(book) {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false }); }
  catch (e) { return toast('เปิดกล้องไม่ได้ ลองอนุญาตกล้องใน Safari หรือใช้ปุ่ม “ถ่ายรูป” แทน'); }
  if (!window.UnmassProc) { try { await loadScript('proc.js'); } catch (e) {} }
  const o = book.opts, el = $('#cam'); el.hidden = false;
  let auto = lsGet('camAuto', true);
  el.innerHTML = `<div class="ctop"><button class="iconbtn" id="cX" aria-label="ปิดกล้อง">${ic('back')}</button><span class="ctitle"><span class="mission">${esc(missionNo(book))}</span>${esc(book.title)}</span>
    <button class="cpill" id="cAuto" aria-pressed="${auto}"><i></i>ถ่ายอัตโนมัติ</button></div>
  <div class="stage"><video playsinline muted autoplay></video><canvas id="cOv"></canvas>
    <div class="cmsg" id="cMsg">กำลังเปิดกล้อง…</div><button class="cpill cpause" id="cPause">พักไว้ก่อน</button></div>
  <div class="cbot"><div class="seg cseg" role="group" aria-label="จำนวนหน้าต่อภาพ"><button data-sp="0" aria-pressed="${!o.spread}">1 หน้า</button><button data-sp="1" aria-pressed="${!!o.spread}">2 หน้า</button></div>
    <div class="crow"><span class="cside"><span class="small" id="cHint"></span></span><button class="shutter" id="cSnap" aria-label="ถ่ายเลย"><i></i></button>
    <span class="cside" style="justify-content:flex-end"><button class="cdone" id="cDone"><span class="cth"><img id="cLast" alt="" hidden><b id="cN" hidden>0</b></span>เสร็จ</button></span></div></div>`;
  const v = $('video', el), ov = $('#cOv'), oc = ov.getContext('2d');
  v.srcObject = stream; try { await v.play(); } catch (e) {}
  let wake = null; try { wake = await navigator.wakeLock?.request('screen'); } catch (e) {}
  CAM = { stream, n: 0, t: null };
  const mc = mk(96, 72), mx = mc.getContext('2d', { willReadFrequently: true }), fc = mk(320, 240), fx = fc.getContext('2d');
  let prev = null, still = 0, armed = true, lastShot = 0, paused = false, sm = null, state = '', savedAt = 0, ready = 0;
  const msg = m => { const e = $('#cMsg'); if (e && e.textContent !== m) e.textContent = m; };
  const hint = () => { $('#cHint').textContent = auto ? (o.spread ? 'กางหนังสือ ถือนิ่งๆ แล้วแอปจะถ่ายเอง' : 'ถือนิ่งๆ แล้วแอปจะถ่ายเอง') : 'แตะปุ่มกลมเพื่อถ่าย'; };
  hint();
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  function draw() {
    const dpr = devicePixelRatio || 1, cw = ov.clientWidth, ch = ov.clientHeight;
    if (ov.width !== Math.round(cw * dpr) || ov.height !== Math.round(ch * dpr)) { ov.width = Math.round(cw * dpr); ov.height = Math.round(ch * dpr); }
    oc.setTransform(dpr, 0, 0, dpr, 0, 0); oc.clearRect(0, 0, cw, ch);
    if (!sm || !v.videoWidth) return;
    const s = Math.min(cw / v.videoWidth, ch / v.videoHeight), ox = (cw - v.videoWidth * s) / 2, oy = (ch - v.videoHeight * s) / 2;
    const P = p => [ox + p.x * v.videoWidth * s, oy + p.y * v.videoHeight * s];
    const good = state === 'hold' || state === 'saved', gold = state === 'hold' && ready > 0;
    oc.lineWidth = 3; oc.lineJoin = 'round';
    sm.forEach((q, i) => {
      const [ax, ay] = P(q.tl), [mx2, my] = P(q.tm), [bx, by] = P(q.tr), [cx, cy] = P(q.br), [nx, ny] = P(q.bm), [dx, dy] = P(q.bl);
      oc.beginPath(); oc.moveTo(ax, ay); oc.quadraticCurveTo(2 * mx2 - (ax + bx) / 2, 2 * my - (ay + by) / 2, bx, by); oc.lineTo(cx, cy);
      oc.quadraticCurveTo(2 * nx - (cx + dx) / 2, 2 * ny - (cy + dy) / 2, dx, dy); oc.closePath();
      oc.fillStyle = state === 'saved' ? 'rgba(255,197,77,.16)' : good ? 'rgba(122,162,255,.22)' : 'rgba(122,162,255,.08)'; oc.fill();
      oc.strokeStyle = gold ? '#ffc54d' : good ? '#7aa2ff' : 'rgba(170,190,255,.55)'; oc.setLineDash(good ? [] : [8, 6]); oc.stroke(); oc.setLineDash([]);
      if (sm.length > 1) { const cxm = (ax + bx + cx + dx) / 4, cym = ay + (dy - ay) * .72; oc.fillStyle = 'rgba(255,255,255,.85)'; oc.font = `600 ${Math.round(Math.min(cw, ch) * .09)}px "Chakra Petch",sans-serif`; oc.textAlign = 'center'; oc.textBaseline = 'middle'; oc.fillText(String(i + 1), cxm, cym); }
    });
    if (sm.length > 1) { const [ax, ay] = P(sm[0].tr), [bx, by] = P(sm[0].br); oc.strokeStyle = 'rgba(255,255,255,.75)'; oc.lineWidth = 2; oc.setLineDash([10, 8]); oc.beginPath(); oc.moveTo(ax, ay); oc.lineTo(bx, by); oc.stroke(); oc.setLineDash([]); }
    if (gold) { // countdown ring
      const [ax, ay] = P(sm[0].tl), [cx, cy] = P(sm[sm.length - 1].br), r = 22, x = (ax + cx) / 2, y = (ay + cy) / 2 + (sm.length > 1 ? Math.min(cw, ch) * .12 : 0);
      oc.strokeStyle = '#ffc54d'; oc.lineWidth = 5; oc.beginPath(); oc.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ready); oc.stroke();
    }
  }
  async function snap(why) {
    if (!v.videoWidth || Date.now() - lastShot < 700) return; lastShot = Date.now(); armed = false; still = 0; ready = 0;
    const s = mk(v.videoWidth, v.videoHeight); s.getContext('2d').drawImage(v, 0, 0);
    const b = await toBlob(s, .92); const f = $('#flash'); f.style.opacity = .85; setTimeout(() => f.style.opacity = 0, 110);
    if (navigator.vibrate) navigator.vibrate(30);
    CAM.n++; const n = $('#cN'); n.hidden = false; n.textContent = CAM.n; const l = $('#cLast'); l.hidden = false; l.src = URL.createObjectURL(b);
    state = 'saved'; savedAt = Date.now(); msg(o.spread ? 'บันทึกแล้ว · พลิกหน้าต่อ' : 'บันทึกแล้ว · หน้าถัดไปได้เลย');
    addPhotos(book, [b]);
  }
  function tick() {
    if (!v.videoWidth || !CAM) return;
    mx.drawImage(v, 0, 0, 96, 72); const d = mx.getImageData(0, 0, 96, 72).data, g = new Uint8Array(96 * 72);
    for (let i = 0; i < g.length; i++) g[i] = d[i * 4 + 1];
    let m = 0; if (prev) { for (let i = 0; i < g.length; i++) m += Math.abs(g[i] - prev[i]); m /= g.length; } prev = g;
    const fh = Math.round(320 * v.videoHeight / v.videoWidth); if (fc.height !== fh) fc.height = fh;
    fx.drawImage(v, 0, 0, 320, fh);
    let r = null; try { r = window.UnmassProc && window.UnmassProc.live({ src: fc, spread: o.spread }); } catch (e) {}
    const found = r && r.found && r.contrast > 35;
    if (found) {
      if (!sm || sm.length !== r.sets.length) sm = r.sets; else sm = sm.map((q, i) => Object.fromEntries(Object.keys(q).map(k => [k, lerp(q[k], r.sets[i][k], .45)])));
    } else if (sm && !found) sm = null;
    if (m > 7) armed = true;
    if (state === 'saved' && Date.now() - savedAt < 1300) { draw(); return; }
    if (paused) { state = 'pause'; msg('พักไว้ก่อน · แตะ “ถ่ายต่อ” เมื่อพร้อม'); still = 0; ready = 0; draw(); return; }
    if (!found) { armed = true; state = 'none'; still = 0; ready = 0; msg(o.spread ? 'ส่องให้เห็นหนังสือทั้งสองหน้า' : 'ส่องให้เห็นหน้ากระดาษทั้งหน้า'); draw(); return; }
    const [b0, b1, b2, b3] = r.box, area = (b2 - b0) * (b3 - b1), e = .012;
    if (b0 < e || b1 < e || b2 > 1 - e || b3 > 1 - e) { state = 'edge'; still = 0; ready = 0; msg(o.spread ? 'ถอยออกอีกนิด ให้เห็นทั้งเล่ม' : 'ถอยออกอีกนิด ให้เห็นทั้งหน้า'); draw(); return; }
    if (area < .22) { state = 'far'; still = 0; ready = 0; msg('เข้าใกล้อีกนิด'); draw(); return; }
    state = 'hold';
    if (!armed) { msg(o.spread ? 'พลิกหน้าต่อได้เลย' : 'เปลี่ยนหน้าต่อได้เลย'); ready = 0; draw(); return; }
    if (m > 3) { still = 0; ready = 0; msg('ถือนิ่งๆ…'); }
    else { still += 160; ready = auto ? Math.min(1, still / 800) : 0; msg(auto ? 'ถือนิ่งๆ…' : 'เจอหน้าแล้ว แตะปุ่มกลมเพื่อถ่าย'); if (auto && still >= 800) snap('auto'); }
    draw();
  }
  CAM.t = setInterval(tick, 160);
  const ro = new ResizeObserver(draw); ro.observe(ov);
  $('#cSnap').onclick = () => snap('tap');
  $('#cAuto').onclick = e => { auto = !auto; lsSet('camAuto', auto); e.currentTarget.setAttribute('aria-pressed', auto); hint(); };
  $('#cPause').onclick = e => { paused = !paused; e.currentTarget.textContent = paused ? 'ถ่ายต่อ' : 'พักไว้ก่อน'; e.currentTarget.classList.toggle('on', paused); };
  $$('[data-sp]', el).forEach(b => b.onclick = () => { o.spread = b.dataset.sp === '1'; $$('[data-sp]', el).forEach(x => x.setAttribute('aria-pressed', x === b)); sm = null; saveBook(book); hint(); const t = $('#oSpread'); if (t) t.checked = o.spread; });
  const close = () => { clearInterval(CAM.t); ro.disconnect(); try { wake && wake.release(); } catch (e) {} stream.getTracks().forEach(t => t.stop()); el.hidden = true; el.innerHTML = ''; CAM = null; };
  $('#cDone').onclick = close; $('#cX').onclick = close;
}

/* ---------- keyboard (iPad with keyboard) ---------- */
document.addEventListener('keydown', e => {
  if (sheetDone || e.target.closest('input,textarea,select') || e.altKey || e.ctrlKey) return;
  if (cur.name === 'page') {
    if (e.key === 'ArrowLeft' && !e.metaKey) { $('#prev')?.click(); e.preventDefault(); }
    else if (e.key === 'ArrowRight' && !e.metaKey) { $('#next')?.click(); e.preventDefault(); }
    else if (['1', '2', '3'].includes(e.key) && !e.metaKey) $$('[data-tab]')[+e.key - 1]?.click();
    else if (e.key === 'z' && e.metaKey) { $('#undo')?.click(); e.preventDefault(); }
    else if (e.key === 'Escape') $('#back')?.click();
  } else if (cur.name === 'book' && e.key === 'Escape') $('#back')?.click();
});

/* ---------- start ---------- */
(async () => {
  top(`<div class="brand"><b>Un<i>mass</i></b></div>`);
  const ok = await DB.open();
  if (ok) {
    for (const b of await DB.all('books') || []) S.books.set(b.id, b);
    for (const p of await DB.all('pages') || []) S.pages.set(p.id, p);
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  }
  await PW.init();
  route();
  if (!ok) toast('เบราว์เซอร์นี้เก็บงานไว้ไม่ได้ ส่งออกไฟล์ก่อนปิดแอปนะ');
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const had = !!navigator.serviceWorker.controller; let done = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !done) { done = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { r.update().catch(() => {}); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); }); }).catch(() => {});
  }
})();
}
