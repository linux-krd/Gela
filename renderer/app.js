import * as pdfjsLib from '../node_modules/pdfjs-dist/build/pdf.mjs';
import { tr, num as fa, fmtDate, initI18n } from './i18n.js';
const Chart = window.Chart;
pdfjsLib.GlobalWorkerOptions.workerSrc = '../node_modules/pdfjs-dist/build/pdf.worker.mjs';
const ASSETS = new URL('../node_modules/pdfjs-dist/', import.meta.url).href;
const loadPdf = data => pdfjsLib.getDocument({ data, cMapUrl: ASSETS + 'cmaps/', cMapPacked: true, standardFontDataUrl: ASSETS + 'standard_fonts/' }).promise;
const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const dur = s => { const m = Math.floor(s / 60); return fa(m < 60 ? `${m} دقیقه` : `${Math.floor(m / 60)} ساعت و ${m % 60} دقیقه`); };
const dayKey = d => new Date(d).toLocaleDateString('en-CA');
const daysAgo = i => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i); return d; };

// پس‌زمینه‌های طراحی‌شده (SVG)
const svg = (bg, ink, body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice"><rect width="160" height="90" fill="${bg}"/><g fill="${ink}" stroke="${ink}">${body}</g></svg>`)}`;
const hills = '<path stroke="none" opacity=".18" d="M0 90V70L30 48l22 20 30-30 34 36 20-14 24 22v8z"/><path stroke="none" opacity=".3" d="M0 90V80l40-16 36 20 44-18 40 18v6z"/>';
const blossoms = '<path fill="none" stroke-width=".8" opacity=".5" d="M160 4C130 14 118 30 92 34M128 20c-4 12-14 18-24 22M145 11c-8-2-16 0-22 6"/>' + [[92,34],[104,42],[123,17],[118,29],[137,13],[99,32]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2" stroke="none" opacity=".35"/>`).join('');
const BGS = [svg('#d8d0c2', '#5d5a50', blossoms), svg('#e9efe9', '#3f6f5c', hills), svg('#f4f3f0', '#555', hills), svg('#efe6d2', '#7a5c38', hills + blossoms), svg('#fbf5f4', '#b0586a', blossoms), svg('#e6eef5', '#365a7c', hills)];
const COLORS = ['#444444', '#0077c8', '#008f91', '#e5484d', '#6366d1', '#f76b15', '#e93d82', '#d9a406', '#8b5cf6', '#0ea5e9'];
const dark = matchMedia('(prefers-color-scheme: dark)');
const selected = new Set();
let selecting = false;

function applyPrefs() {
  const s = data.settings, root = document.documentElement.style;
  document.body.dataset.theme = s.theme === 'system' ? (dark.matches ? 'dark' : 'light') : s.theme || 'light';
  root.setProperty('--accent', s.accent || '#444444');
  root.setProperty('--font', s.font || 'Vazirmatn');
  $('usercss').textContent = s.css || '';
  const img = typeof s.bg === 'number' ? BGS[s.bg] : s.bg;
  const shade = document.body.dataset.theme === 'dark' ? 'linear-gradient(#000c,#000c),' : '';
  document.querySelector('main').style.backgroundImage = img ? `${shade}url("${img}")` : '';
  $('reader').classList.toggle('night', s.night === true);
  $('night').querySelector('img').src = `icons/${s.night === true ? 'moon' : 'sun'}.png`;
}

let data, view = 'books', chart, chartType = 'line', statBook = '';
let doc, book, page = 1, seconds = 0, startPage = 1, tick, gen = 0, observer, ratio = 1.4, baseW = 600, opening = false;
const save = () => window.api.saveData(data);
const byId = id => data.books.find(b => b.id === id);

function askName(value, label = 'نام کتاب') {
  const d = $('namedlg');
  $('label').textContent = label;
  $('name').value = value;
  d.returnValue = '';
  d.showModal();
  $('name').select();
  return new Promise(res => d.addEventListener('close', () => res(d.returnValue === 'ok' && $('name').value.trim()), { once: true }));
}

async function makeCover(pdf) {
  const p = await pdf.getPage(1);
  const vp = p.getViewport({ scale: 240 / p.getViewport({ scale: 1 }).width });
  const c = Object.assign(document.createElement('canvas'), { width: vp.width, height: vp.height });
  await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  return c.toDataURL('image/jpeg', 0.7);
}

async function importPaths(paths, ask = true) {
  const failed = [];
  for (const path of paths) {
    if (data.books.some(b => b.path === path)) continue;
    const file = path.split('/').pop();
    try {
      const pdf = await loadPdf(await window.api.readPdfBuffer(path));
      const meta = await pdf.getMetadata().catch(() => null);
      const name = file.replace(/\.pdf$/i, '');
      const title = ask ? await askName(name) : name;
      if (title) {
        data.books.push({ id: crypto.randomUUID(), title, path, author: meta?.info?.Author || '', cover: await makeCover(pdf), added: Date.now(), size: await window.api.size(path),
          totalPages: pdf.numPages, currentPage: 1, maxPageRead: 0, totalSeconds: 0, rtl: data.settings.defaultRtl, sessions: [], notes: [], bookmarks: [], shelves: [] });
        await save();
      }
      await pdf.destroy();
    } catch (e) { console.error(e); failed.push(file); }
  }
  render();
  if (failed.length) alert(tr('این فایل‌ها باز نشدند:') + '\n' + failed.join('\n'));
}
const addBooks = async () => importPaths(await window.api.selectPdfFiles());

const SORTS = { lastRead: 'اخیراً خوانده‌شده', title: 'نام کتاب', added: 'تاریخ افزودن', totalSeconds: 'مدت خواندن', author: 'نام نویسنده', progress: 'پیشرفت خواندن', size: 'حجم فایل' };
const progress = b => (b.maxPageRead || 0) / b.totalPages;
function sorted(list) {
  const k = data.settings.sort || 'lastRead', dir = data.settings.asc ? 1 : -1;
  const val = b => k === 'progress' ? progress(b) : b[k] ?? (k === 'title' || k === 'author' ? '' : 0);
  return [...list].sort((a, b) => (!!b.pinned - !!a.pinned) || dir * (typeof val(a) === 'string' ? val(a).localeCompare(val(b), 'fa') : val(a) - val(b)));
}

// منو: هر مورد [عنوان، تابع] یا [عنوان، زیرمنو]
const ICONS = {
  'اضافه به قفسه': 'notebook-bookmark', 'انتخاب چندگانه': 'code-scan', 'حذف': 'paper-bin', 'ویرایش': 'pen-new-square',
  'علامت‌گذاری به‌عنوان': 'star-shine', 'مطالعه‌شده': 'eye-scan', 'مطالعه‌نشده': 'eye-closed', 'جزئیات': 'subtitles',
  'اقدامات بیشتر': 'bookmark-opened', 'آمار این کتاب': 'graph-new-up', 'نمایش در پوشه': 'folder-open', 'کپی یادداشت‌ها': 'file-text'
};
function menu(anchor, items) {
  const ltr = document.documentElement.dir === 'ltr';
  const m = $('menu');
  m.replaceChildren();
  const fill = (parent, list) => list.forEach(([label, act, icon]) => {
    const wrap = document.createElement('div'), btn = document.createElement('button');
    btn.textContent = label;
    wrap.append(btn);
    if (Array.isArray(act)) {
      const sub = Object.assign(document.createElement('div'), { className: 'sub' });
      wrap.className = 'has';
      btn.append(Object.assign(document.createElement('img'), { src: `icons/double-alt-arrow-${ltr ? 'right' : 'left'}.png`, className: 'arr', alt: '' }));
      fill(sub, act);
      wrap.append(sub);
    } else btn.onclick = async () => { m.hidden = true; await act(); };
    icon ||= ICONS[label];
    if (icon) btn.prepend(Object.assign(document.createElement('img'), { src: `icons/${icon}.png`, className: 'mi', alt: '' }));
    parent.append(wrap);
  });
  fill(m, items);
  m.hidden = false;
  const r = anchor.getBoundingClientRect();
  const left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8));
  m.style.left = left + 'px';
  m.style.top = Math.max(8, Math.min(r.bottom + 4, innerHeight - m.offsetHeight - 8)) + 'px';
  m.classList.toggle('flip', ltr ? left + m.offsetWidth + 230 < innerWidth : left < 240);
}
const commit = async () => { await save(); render(); };

async function newShelf(books = []) {
  const name = await askName('', 'نام قفسه');
  if (!name) return;
  const id = crypto.randomUUID();
  data.shelves.push({ id, name });
  books.forEach(b => (b.shelves ||= []).push(id));
  await commit();
}
const shelfItems = books => [...data.shelves.map(s => {
  const all = books.every(b => b.shelves?.includes(s.id));
  return [(all ? '✓ ' : '') + s.name, () => {
    books.forEach(b => { b.shelves = (b.shelves || []).filter(x => x !== s.id); if (!all) b.shelves.push(s.id); });
    return commit();
  }];
}), ['＋ قفسه جدید', () => newShelf(books)]];

async function remove(books) {
  if (!confirm(tr('از کتابخانه حذف شود؟ (فایل PDF پاک نمی‌شود)'))) return;
  data.books = data.books.filter(b => !books.includes(b));
  selected.clear();
  await commit();
}

async function details(b) {
  b.size ||= await window.api.size(b.path);
  const rows = [['نویسنده', b.author], ['ناشر', b.publisher], ['قالب', 'PDF'], ['حجم فایل', b.size ? fa((b.size / 1048576).toFixed(2)) + ' مگابایت' : ''], ['اضافه شده', b.added ? fmtDate(b.added) : ''], ['صفحات', fa(b.totalPages)], ['توضیحات', b.desc]];
  $('info').innerHTML = `${b.cover ? `<img src="${b.cover}">` : ''}<h3 data-raw>${esc(b.title)}</h3><dl>${rows.map(([k, v]) => `<dt class="muted">${k}</dt><dd data-raw>${esc(v || '—')}</dd>`).join('')}</dl><form method="dialog"><button class="dark">بستن</button></form>`;
  $('info').showModal();
}

function editBook(b) {
  const d = $('edit'), f = d.querySelector('form');
  for (const k of ['title', 'author', 'publisher', 'desc']) f.elements.namedItem(k).value = b[k] || '';
  d.returnValue = '';
  d.addEventListener('close', () => {
    if (d.returnValue !== 'ok') return;
    for (const k of ['title', 'author', 'publisher', 'desc']) b[k] = f.elements.namedItem(k).value.trim();
    commit();
  }, { once: true });
  d.showModal();
}

const bookMenu = (anchor, b) => menu(anchor, [
  [b.fav ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها', () => { b.fav = !b.fav; return commit(); }, 'hearts'],
  ['اضافه به قفسه', shelfItems([b])],
  ['انتخاب چندگانه', () => { selecting = true; selected.add(b.id); render(); }],
  [b.pinned ? 'برداشتن سنجاق' : 'سنجاق به بالا', () => { b.pinned = !b.pinned; return commit(); }, 'pin'],
  ['حذف', () => remove([b])],
  ['ویرایش', () => editBook(b)],
  ['علامت‌گذاری به‌عنوان', [
    ['مطالعه‌شده', () => { b.maxPageRead = b.totalPages; return commit(); }],
    ['مطالعه‌نشده', () => { b.maxPageRead = 0; b.currentPage = 1; return commit(); }]]],
  ['جزئیات', () => details(b)],
  ['اقدامات بیشتر', [
    ['آمار این کتاب', () => { view = 'stats'; statBook = b.id; render(); }],
    ['نمایش در پوشه', () => window.api.show(b.path)],
    ['کپی یادداشت‌ها', () => navigator.clipboard.writeText((b.notes || []).map(n => `صفحه ${n.page}: ${n.text}`).join('\n'))]]]
]);

function render() {
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  $('shelves').innerHTML = data.shelves.map(s => `<button data-shelf="${s.id}" class="${view === s.id ? 'active' : ''}"><span data-raw>${esc(s.name)}</span> <small>(${fa(data.books.filter(b => b.shelves?.includes(s.id)).length)} <em>کتاب</em>)</small></button>`).join('');
  const sum = f => data.books.reduce((a, b) => a + f(b), 0);
  const days = new Set(data.books.flatMap(b => (b.sessions || []).map(s => dayKey(s.date))));
  $('summary').innerHTML = [['تعداد کتاب‌ها:', data.books.length], ['کتاب‌های خوانده‌شده:', data.books.filter(b => b.maxPageRead >= b.totalPages).length],
    ['تعداد صفحات:', sum(b => b.totalPages)], ['صفحات خوانده‌شده:', sum(b => b.maxPageRead || 0)],
    ['روزهای مطالعه:', days.size], ['ساعت‌های مطالعه:', (sum(b => b.totalSeconds || 0) / 3600).toFixed(1)]].map(([k, v]) => `<div><span>${k}</span> <b>${fa(v)}</b></div>`).join('');
  chart?.destroy();
  chart = null;
  if (view === 'stats') return renderStats();
  const q = $('search').value.trim().toLowerCase();
  const books = sorted(data.books.filter(b => `${b.title} ${b.author}`.toLowerCase().includes(q)));
  let html = '';
  if (view === 'notes' || view === 'marks') {
    const key = view === 'notes' ? 'notes' : 'bookmarks';
    const marks = key === 'bookmarks';
    const cards = books.flatMap(b => (b[key] || []).map(n => `<div class="col"><div class="card h-100 nitem" data-id="${b.id}" data-act="goto" data-page="${n.page}">
      <div class="card-body d-flex flex-column gap-2 ${marks ? 'pt-4' : ''}">
      ${marks ? `<button type="button" class="btn-close" aria-label="X" data-act="rm" data-key="${key}" data-item="${n.id}"></button>` : ''}
      <b data-raw>${esc(b.title)}</b><span class="pchip">صفحه ${fa(n.page)}</span>
      ${n.text ? `<p data-raw>${esc(n.text)}</p>` : ''}
      ${marks ? '' : `<button class="align-self-end" data-act="rm" data-key="${key}" data-item="${n.id}">حذف</button>`}
      </div></div></div>`)).join('');
    html = cards ? `<div class="row ${marks ? 'row-cols-4' : 'row-cols-2'} g-3">${cards}</div>` : '';
  } else {
    const shown = books.filter(b => view === 'books' || (view === 'fav' ? b.fav : b.shelves?.includes(view)));
    const fit = data.settings.noCrop ? ' fit' : '';
    const cards = shown.map(b => `<div class="book ${selected.has(b.id) ? 'sel' : ''} ${progress(b) >= 1 ? 'done' : ''}" data-id="${b.id}">
      <div class="coverbox">${b.cover && (b.custom || !data.settings.noCover) ? `<img class="cover${fit}" data-act="open" src="${b.cover}" alt="">` : `<div class="cover text" data-act="open" data-raw>${esc(b.title)}</div>`}
        <button class="hov cam" data-act="cover" title="آپلود جلد"><img src="icons/camera.png" alt="آپلود جلد"></button></div>
      <div class="meta"><h3 data-raw>${b.pinned ? '<img class="mi" src="icons/pin.png" alt=""> ' : ''}${b.fav ? '<img class="mi" src="icons/hearts.png" alt=""> ' : ''}${esc(b.title)}</h3>
        <p>صفحات: ${fa(b.totalPages)} صفحه</p><p>خوانده‌شده: ${fa(b.maxPageRead || 0)} صفحه</p>
        <p>پیشرفت: ${fa(Math.round(progress(b) * 100))}٪</p><p>مدت: ${fa(Math.floor((b.totalSeconds || 0) / 60))} دقیقه</p><p>ثبت کتاب: ${b.added ? fmtDate(b.added) : '—'}</p></div>
      <button class="hov pen" data-act="edit" title="ویرایش کتاب"></button></div>`).join('');
    const bar = selecting ? `<div class="box">${fa(selected.size)} انتخاب‌شده <button data-bulk="fav">علاقه‌مندی</button> <button data-bulk="shelf">قفسه</button> <button data-bulk="del">حذف</button> <button data-bulk="end">پایان</button></div>` : '';
    html = shown.length ? `${bar}<div class="books">${cards}</div>` : bar;
  }
  $('content').innerHTML = html || '<p class="muted">موردی وجود ندارد.</p>';
}

function renderStats() {
  const books = statBook ? data.books.filter(b => b.id === statBook) : data.books;
  const days = {};
  books.forEach(b => (b.sessions || []).forEach(s => { const k = dayKey(s.date); days[k] = (days[k] || 0) + s.seconds; }));
  const total = books.reduce((a, b) => a + (b.totalSeconds || 0), 0);
  let streak = 0;
  for (let i = days[dayKey(daysAgo(0))] ? 0 : 1; days[dayKey(daysAgo(i))]; i++) streak++;
  const n = Object.keys(days).length;
  const avg = n ? Object.values(days).reduce((a, b) => a + b, 0) / n : 0;
  const one = statBook && books[0];
  const first = one
    ? [one.maxPageRead > 1 ? dur((one.totalPages - one.maxPageRead) * one.totalSeconds / one.maxPageRead) : '—', 'زمان باقی‌مانده (تخمینی)']
    : [fa(books.filter(b => b.totalSeconds > 0).length), 'کتاب‌های خوانده‌شده'];
  const kpi = [first, [dur(total), 'کل زمان مطالعه'], [fa(streak), 'روزهای متوالی'], [dur(avg), 'میانگین روزانه']];
  const start = 364 + daysAgo(364).getDay();
  let heat = '';
  for (let i = start; i >= 0; i--) {
    const d = daysAgo(i), s = days[dayKey(d)] || 0;
    heat += `<i title="${fmtDate(d)} — ${dur(s)}" ${s ? `style="background:rgba(34,190,90,${Math.min(1, 0.35 + s / 3600)})"` : ''}></i>`;
  }
  const sessions = one ? (one.sessions || []).slice(-10).reverse().map(s => `<div class="lrow">${fmtDate(s.date)} · صفحه ${fa(s.startPage)} تا ${fa(s.endPage)} · ${dur(s.seconds)}</div>`).join('') : '';
  $('content').innerHTML = `<p><select id="statbook"><option value="">همه کتاب‌ها</option>${data.books.map(b => `<option data-raw value="${b.id}" ${b.id === statBook ? 'selected' : ''}>${esc(b.title)}</option>`).join('')}</select></p><br>
    <div class="kpis">${kpi.map(k => `<div class="box"><b>${k[0]}</b>${k[1]}</div>`).join('')}</div>
    <div class="box">۳۰ روز گذشته <button data-chart="line" class="${chartType === 'line' ? 'active' : ''}">نمودار خطی</button> <button data-chart="bar" class="${chartType === 'bar' ? 'active' : ''}">نمودار میله‌ای</button><div class="chart"><canvas id="chart"></canvas></div></div>
    <div class="box">فعالیت مطالعه<div class="heat">${heat}</div></div>${sessions ? `<div class="box">جلسات اخیر${sessions}</div>` : ''}`;
  const last = Array.from({ length: 30 }, (_, i) => daysAgo(29 - i));
  chart = new Chart($('chart'), { type: chartType,
    data: { labels: last.map(d => fmtDate(d, true)),
      datasets: [{ label: tr('دقیقه'), data: last.map(d => +((days[dayKey(d)] || 0) / 60).toFixed(1)), borderColor: '#ff6b1a', backgroundColor: chartType === 'bar' ? '#ff6b1a' : '#ff6b1a22', fill: true, cubicInterpolationMode: 'monotone' }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } } });
}

async function openBook(id, at) {
  const b = byId(id);
  if (!b || doc || opening) return;
  opening = true;
  try {
    doc = await loadPdf(await window.api.readPdfBuffer(b.path));
    const vp = (await doc.getPage(1)).getViewport({ scale: 1.25 });
    baseW = vp.width; ratio = vp.height / vp.width;
  } catch (e) { console.error(e); doc = null; return alert(tr('باز کردن فایل ممکن نشد.')); }
  finally { opening = false; }
  book = b; book.notes ||= []; book.bookmarks ||= [];
  page = Math.min(at || b.currentPage || 1, doc.numPages);
  startPage = page; seconds = 0;
  book.lastRead = Date.now();
  $('menu').hidden = true;
  $('rtitle').textContent = b.title;
  $('ptotal').textContent = fa(doc.numPages);
  $('timer').textContent = '00 : 00 : 00';
  $('mode').value = data.settings.mode || 'scroll';
  $('spread').value = data.settings.spread || '1';
  $('reader').hidden = false;
  build();
  tick = setInterval(() => {
    if (!document.hasFocus()) return;
    seconds++;
    $('timer').textContent = [seconds / 3600, seconds / 60 % 60, seconds % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(' : ');
  }, 1000);
}

// در حالت دو صفحه، جلد تنها می‌ماند: [1], [2,3], [4,5] ...
function spreadOf(p) {
  if ($('spread').value === '1') return [p];
  if (p === 1) return [1];
  const a = p - (p % 2);
  return a < doc.numPages ? [a, a + 1] : [a];
}

async function draw(el) {
  if (el.dataset.on) return;
  el.dataset.on = 1;
  const g = gen;
  try {
    const p = await doc.getPage(+el.dataset.page);
    if (g !== gen) return;
    const scale = 1.25 * $('zoom').value / 100, vp = p.getViewport({ scale }), r = devicePixelRatio;
    const c = Object.assign(document.createElement('canvas'), { width: vp.width * r, height: vp.height * r });
    el.style.width = vp.width + 'px'; el.style.height = vp.height + 'px';
    await p.render({ canvasContext: c.getContext('2d'), viewport: vp, transform: [r, 0, 0, r, 0, 0] }).promise;
    if (g === gen && el.dataset.on) el.replaceChildren(c);
  } catch (e) { if (g === gen) console.error(e); }
}

function makeSpread(pages) {
  const z = $('zoom').value / 100, row = document.createElement('div');
  row.className = 'spread';
  row.dataset.first = pages[0];
  row.style.direction = book.rtl ? 'rtl' : 'ltr';
  for (const n of pages) {
    const el = document.createElement('div');
    el.className = 'page';
    el.dataset.page = n;
    el.style.cssText = `width:${baseW * z}px;height:${baseW * z * ratio}px`;
    row.append(el);
  }
  return row;
}

function build(anim) {
  gen++;
  observer?.disconnect();
  const box = $('pages');
  box.classList.toggle('slide', $('mode').value === 'slide');
  $('left').hidden = $('right').hidden = $('mode').value === 'scroll';
  $('zval').textContent = fa($('zoom').value) + '٪';
  const mode = $('mode').value, sp = $('spread').value;
  [['m-scroll', mode === 'scroll'], ['m-slide', mode === 'slide'], ['d-rtl', book.rtl], ['d-ltr', !book.rtl], ['s-1', sp === '1'], ['s-2', sp === '2']]
    .forEach(([id, on]) => $(id).classList.toggle('on', on));
  if ($('mode').value === 'slide') {
    const row = makeSpread(spreadOf(page));
    if (anim) row.classList.add(anim > 0 !== book.rtl ? 'slide-next' : 'slide-prev');
    box.replaceChildren(row);
    box.scrollTop = 0;
    row.querySelectorAll('.page').forEach(draw);
  } else {
    const rows = [];
    for (let p = 1; p <= doc.numPages; p += rows.at(-1).children.length) rows.push(makeSpread(spreadOf(p)));
    box.replaceChildren(...rows);
    observer = new IntersectionObserver(list => list.forEach(e => e.target.querySelectorAll('.page').forEach(el => {
      if (e.isIntersecting) draw(el);
      else { delete el.dataset.on; el.replaceChildren(); }
    })), { root: box, rootMargin: '800px' });
    rows.forEach(r => observer.observe(r));
    scrollToPage();
  }
  update();
}

const scrollToPage = () => { const row = $('pages').querySelector(`[data-first="${spreadOf(page)[0]}"]`); if (row) $('pages').scrollTop = row.offsetTop - 16; };

function update() {
  $('pnum').value = fa(page);
  book.currentPage = page;
  book.maxPageRead = Math.max(book.maxPageRead || 0, spreadOf(page).at(-1));
  $('mark').classList.toggle('on', book.bookmarks.some(m => m.page === page));
  $('fav').classList.toggle('on', !!book.fav);
  $('fav').querySelector('img').src = book.fav ? 'icons/hearts.png' : 'icons/heart.png';
  $('plist').innerHTML = [...book.notes.map(n => ['notes', n]), ...book.bookmarks.map(n => ['bookmarks', n])]
    .map(([k, n]) => `<div class="lrow"><span data-page="${n.page}">${k === 'notes' ? '✎' : '🔖'} صفحه ${fa(n.page)}\n<i data-raw>${esc(n.text || '')}</i></span><button data-key="${k}" data-item="${n.id}">✕</button></div>`).join('');
}

function go(n, anim) {
  if (!doc || !(n >= 1 && n <= doc.numPages)) return;
  page = n;
  if ($('mode').value === 'slide') build(anim);
  else { scrollToPage(); update(); }
}
function step(d) {
  const s = spreadOf(page);
  const n = d > 0 ? s.at(-1) + 1 : s[0] - 1;
  if (n >= 1 && n <= doc.numPages) go(spreadOf(n)[0], d);
}

async function closeReader() {
  if (!doc) return;
  clearInterval(tick);
  gen++;
  observer?.disconnect();
  book.totalSeconds = (book.totalSeconds || 0) + seconds;
  if (seconds >= 10) (book.sessions ||= []).push({ date: new Date().toISOString(), startPage, endPage: page, seconds });
  const old = doc;
  doc = null;
  $('reader').hidden = true;
  $('pages').replaceChildren();
  await save();
  await old.destroy();
  render();
}

document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { view = b.dataset.view; if (view === 'stats') statBook = ''; render(); });
$('search').oninput = () => render();
$('add').onclick = e => { e.stopPropagation(); menu($('add'), [
  ['وارد کردن فایل‌ها', addBooks],
  ['وارد کردن پوشه', async () => { const r = await window.api.pickFolder(); if (r) await importPaths(r.files, false); }],
  ['از طریق URL', async () => {
    const url = await askName('', 'نشانی مستقیم فایل PDF');
    if (!url) return;
    const path = await window.api.download(url).catch(() => null);
    if (path) await importPaths([path]); else alert(tr('دانلود PDF ممکن نشد.'));
  }],
  ['پوشهٔ واردات خودکار', async () => { const r = await window.api.pickFolder(); if (r) { data.settings.autoDir = r.dir; await save(); await importPaths(r.files, false); } }],
  ...(data.settings.autoDir ? [['خاموش کردن واردات خودکار', () => { delete data.settings.autoDir; return save(); }]] : [])
]); };
$('sort').onclick = e => { e.stopPropagation(); const s = data.settings, k = s.sort || 'lastRead'; menu($('sort'), [
  ...Object.entries(SORTS).map(([id, name]) => [(id === k ? '✓ ' : '') + name, () => { s.sort = id; return commit(); }]),
  [(s.asc ? '✓ ' : '') + 'صعودی', () => { s.asc = true; return commit(); }],
  [(!s.asc ? '✓ ' : '') + 'نزولی', () => { s.asc = false; return commit(); }]
]); };
const drawer = open => { document.querySelector('aside').classList.toggle('open', open); $('shade').hidden = !open; };
$('drawerbtn').onclick = () => drawer(true);
$('xdrawer').onclick = () => drawer(false);
$('shade').onclick = () => drawer(false);
document.querySelector('aside').addEventListener('click', e => { if (e.target.closest('button')) drawer(false); });
$('content').oncontextmenu = e => {
  const card = e.target.closest('.book');
  if (card) { e.preventDefault(); bookMenu(e.target, byId(card.dataset.id)); }
};
$('newshelf').onclick = () => newShelf();
$('shelves').onclick = e => { const id = e.target.closest('[data-shelf]')?.dataset.shelf; if (id) { view = id; render(); } };
const shelfActions = s => [
  ['تغییر نام', async () => { s.name = await askName(s.name, 'نام قفسه') || s.name; await commit(); }],
  ['حذف قفسه', () => {
    data.shelves = data.shelves.filter(x => x !== s);
    data.books.forEach(b => { b.shelves = (b.shelves || []).filter(x => x !== s.id); });
    if (view === s.id) view = 'books';
    return commit();
  }]];
$('shelves').oncontextmenu = e => {
  const s = data.shelves.find(x => x.id === e.target.closest('[data-shelf]')?.dataset.shelf);
  if (s) { e.preventDefault(); menu(e.target, shelfActions(s)); }
};
$('editshelves').onclick = e => {
  e.stopPropagation();
  menu($('editshelves'), data.shelves.length ? data.shelves.map(s => [s.name, shelfActions(s)]) : [['موردی وجود ندارد.', () => {}]]);
};
document.addEventListener('click', e => { if (!e.target.closest('#menu')) $('menu').hidden = true; });
$('prefsbtn').onclick = () => {
  document.querySelectorAll('[data-set]').forEach(i => {
    const v = data.settings[i.dataset.set];
    if (i.type === 'checkbox') i.checked = !!v;
    else i.value = v || { theme: 'light', lang: 'fa', calendar: 'jalali', font: 'Vazirmatn', accent: '#444444' }[i.dataset.set] || '';
  });
  $('prefs').showModal();
};
const setPref = async (k, v) => {
  data.settings[k] = v;
  if (k === 'lang') data.settings.calendar = v === 'fa' ? 'jalali' : 'gregory';
  if (k === 'lang' || k === 'calendar') { await save(); return window.api.reload(); }
  applyPrefs(); render(); save();
};
$('prefs').onchange = e => { const i = e.target; if (i.dataset.set) setPref(i.dataset.set, i.type === 'checkbox' ? i.checked : i.value); };
$('colors').innerHTML = COLORS.map(c => `<button data-color="${c}" style="background:${c}"></button>`).join('') + '<input type="color" data-set="accent" title="رنگ سفارشی">';
$('colors').onclick = e => { if (e.target.dataset.color) setPref('accent', e.target.dataset.color); };
$('bgs').innerHTML = '<button data-bg="-1">بدون</button>' + BGS.map((u, i) => `<button data-bg="${i}"></button>`).join('');
BGS.forEach((u, i) => { $('bgs').querySelector(`[data-bg="${i}"]`).style.backgroundImage = `url("${u}")`; });
$('bgs').onclick = e => { const i = e.target.dataset.bg; if (i !== undefined) setPref('bg', +i < 0 ? '' : +i); };
$('localbg').onclick = async () => { const u = await window.api.pickImage(); if (u) setPref('bg', u); };
$('night').onclick = () => setPref('night', data.settings.night !== true);
dark.onchange = () => { applyPrefs(); render(); };
$('content').onchange = e => { if (e.target.id === 'statbook') { statBook = e.target.value; render(); } };
$('content').onclick = async e => {
  const t = e.target.closest('[data-act],[data-chart],[data-bulk]');
  if (!t) return;
  e.stopPropagation();
  $('menu').hidden = true;
  if (t.dataset.chart) { chartType = t.dataset.chart; return render(); }
  if (t.dataset.bulk) {
    const books = data.books.filter(b => selected.has(b.id)), a = t.dataset.bulk;
    if (a === 'end') { selecting = false; selected.clear(); return render(); }
    if (!books.length) return;
    if (a === 'fav') { books.forEach(b => { b.fav = true; }); return commit(); }
    if (a === 'shelf') return menu(t, shelfItems(books));
    return remove(books);
  }
  const b = byId(t.closest('[data-id]').dataset.id), act = t.dataset.act;
  if (act === 'open' && selecting) { if (!selected.delete(b.id)) selected.add(b.id); return render(); }
  if (act === 'open') return openBook(b.id);
  if (act === 'goto') return openBook(b.id, +t.dataset.page);
  if (act === 'edit') return editBook(b);
  if (act === 'cover') {
    const url = await window.api.pickImage(480);
    if (url) { b.cover = url; b.custom = true; await commit(); }
    return;
  }
  if (act === 'rm') { b[t.dataset.key] = b[t.dataset.key].filter(x => x.id !== t.dataset.item); await commit(); }
};

$('close').onclick = closeReader;
const rtlUI = () => document.documentElement.dir === 'rtl';
$('left').onclick = () => step(-1);
$('right').onclick = () => step(1);
$('pnum').onchange = e => { go(+e.target.value.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))); $('pnum').value = fa(page); };
$('zoom').oninput = () => { $('zval').textContent = fa($('zoom').value) + '٪'; };
$('zoom').onchange = () => build();
const setView = (k, v) => { $(k).value = v; data.settings[k] = v; build(); save(); };
$('m-scroll').onclick = () => setView('mode', 'scroll');
$('m-slide').onclick = () => setView('mode', 'slide');
$('s-1').onclick = () => setView('spread', '1');
$('s-2').onclick = () => setView('spread', '2');
$('d-rtl').onclick = () => { book.rtl = true; build(); save(); };
$('d-ltr').onclick = () => { book.rtl = false; build(); save(); };
const zoomBy = d => { $('zoom').value = Math.min(300, Math.max(50, +$('zoom').value + d)); build(); };
$('zin').onclick = () => zoomBy(10);
$('zout').onclick = () => zoomBy(-10);
$('mark').onclick = () => {
  const i = book.bookmarks.findIndex(m => m.page === page);
  if (i < 0) book.bookmarks.push({ id: crypto.randomUUID(), page }); else book.bookmarks.splice(i, 1);
  update(); save();
};
$('fav').onclick = () => { book.fav = !book.fav; update(); save(); };
$('panelbtn').onclick = () => { $('panel').hidden = !$('panel').hidden; };
$('savenote').onclick = () => {
  const text = $('note').value.trim();
  if (!text) return;
  book.notes.push({ id: crypto.randomUUID(), page, text });
  $('note').value = '';
  update(); save();
};
$('plist').onclick = e => {
  const t = e.target;
  if (t.dataset.page) return go(+t.dataset.page);
  if (t.dataset.item) { book[t.dataset.key] = book[t.dataset.key].filter(x => x.id !== t.dataset.item); update(); save(); }
};
$('pages').onscroll = () => {
  if (!doc || $('mode').value !== 'scroll') return;
  const box = $('pages'), mid = box.scrollTop + box.clientHeight / 2;
  let found = 1;
  for (const row of box.children) { if (row.offsetTop > mid) break; found = +row.dataset.first; }
  if (found !== page) { page = found; update(); }
};
document.addEventListener('keydown', e => {
  if (!doc || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
  if (e.key === 'Escape') closeReader();
});

data = await window.api.getData();
data.shelves ||= [];
delete data.settings.css;
applyPrefs();
// کوردی و انگلیسی به‌طور پیش‌فرض تاریخ میلادی دارند (یک بار اعمال می‌شود)
if (!data.settings.calendarV2) {
  if (data.settings.lang && data.settings.lang !== 'fa') data.settings.calendar = 'gregory';
  data.settings.calendarV2 = true;
  await save();
}
initI18n(data.settings);
window.api.onClosing(async () => { if (doc) await closeReader(); else await save(); });
render();
// ساخت جلد برای کتاب‌های نسخهٔ قبلی
for (const b of data.books.filter(b => !b.cover)) {
  try { const pdf = await loadPdf(await window.api.readPdfBuffer(b.path)); b.cover = await makeCover(pdf); await pdf.destroy(); await save(); render(); }
  catch (e) { console.error(e); }
}
if (data.settings.autoDir) await importPaths(await window.api.scan(data.settings.autoDir), false);

// در حالت اسلاید اسکرول‌بار نیست؛ صفحهٔ بزرگ‌شده با کشیدن یا چرخ ماوس جابه‌جا می‌شود
{
  const box = $('pages');
  let pan = null;
  box.addEventListener('pointerdown', e => {
    if (!box.classList.contains('slide')) return;
    pan = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop };
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', e => {
    if (!pan) return;
    box.scrollLeft = pan.l - (e.clientX - pan.x);
    box.scrollTop = pan.t - (e.clientY - pan.y);
  });
  box.addEventListener('pointerup', () => { pan = null; });
  box.addEventListener('wheel', e => {
    if (!box.classList.contains('slide')) return;
    e.preventDefault();
    box.scrollLeft += e.deltaX;
    box.scrollTop += e.deltaY;
  }, { passive: false });
}
