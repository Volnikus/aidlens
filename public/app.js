const COST_KINDS = {
  tuition_fees: 'Tuition & fees',
  housing_food: 'Housing & food',
  books_supplies: 'Books & supplies',
  transportation: 'Transportation',
  personal: 'Personal',
  other: 'Other',
};
const AID_KINDS = {
  grant: 'Grant (free)',
  scholarship: 'Scholarship (free)',
  work_study: 'Work-study (you earn it)',
  subsidized_loan: 'Federal subsidized loan',
  unsubsidized_loan: 'Federal unsubsidized loan',
  parent_plus_loan: 'Parent PLUS loan',
  private_loan: 'Private loan',
  other: 'Other',
};
const RENEWS = { true: 'Yes', false: 'No', null: 'Not stated' };
const MAX_PAGES = 3;
const MAX_SIDE = 1600; // px
const MAX_PAGE_LEN = 1_400_000; // same limit as MAX_PAGE_LEN in src/lib.rs
const PDFJS = '/vendor/pdfjs/'; // served from our own site, so no third-party script sees the letter

const $ = (sel) => document.querySelector(sel);
const money = (n) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
let letter = null;
let latest = 0; // id of the newest request; answers to older ones are ignored

// ---------- turning files into page images ----------

function shrink(source) {
  const scale = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  // noisy photos can come out too big for the server, so lower the quality until it fits
  for (const quality of [0.85, 0.7, 0.5]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.length <= MAX_PAGE_LEN) return url;
  }
  throw new Error('That photo is too large to send. Try a screenshot or a smaller photo.');
}

async function pdfPages(file) {
  let pdfjs;
  try {
    pdfjs = await import(`${PDFJS}pdf.min.mjs`);
  } catch {
    throw new Error("Couldn't load the PDF reader. Upload a photo or screenshot instead.");
  }
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(pdf.numPages, MAX_PAGES); i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
    pages.push(shrink(canvas));
  }
  return { pages, total: pdf.numPages };
}

async function filesToPages(files) {
  const pages = [];
  let total = 0;
  for (const file of files) {
    if (file.type === 'application/pdf') {
      const pdf = await pdfPages(file);
      pages.push(...pdf.pages);
      total += pdf.total;
    } else {
      pages.push(shrink(await createImageBitmap(file)));
      total += 1;
    }
  }
  return { pages: pages.slice(0, MAX_PAGES), skipped: Math.max(0, total - MAX_PAGES) };
}

async function readWithAi(pages) {
  const res = await fetch('/api/extract', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pages }),
  });
  if (res.status === 429) throw new Error('Too many tries in a minute. Wait a moment and try again.');
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Server error (${res.status})`);
  return body;
}

// ---------- page actions ----------

function setStatus(message, isError = false) {
  $('#status').textContent = message;
  $('#status').classList.toggle('error', isError);
}

function showPreview(pages) {
  $('#preview').replaceChildren(
    ...pages.map((src, i) => Object.assign(new Image(), { src, alt: `Page ${i + 1} of the letter` })),
  );
}

async function handleUpload(files) {
  const id = ++latest;
  setStatus('Preparing pages…');
  try {
    const { pages, skipped } = await filesToPages(files);
    if (!pages.length) throw new Error('No pages found in that file.');
    if (id !== latest) return;
    showPreview(pages);
    setStatus('Reading your letter with AI. This takes about 10 seconds…');
    const data = await readWithAi(pages);
    if (id !== latest) return;
    load(data);
    setStatus(skipped ? `Done. Only the first ${MAX_PAGES} pages were read, so check that nothing is missing.` : 'Done. Check the numbers below.');
  } catch (err) {
    if (id === latest) setStatus(err.message, true);
  }
}

async function handleSample(n) {
  const id = ++latest;
  const src = `/samples/letter-${n}.png`;
  showPreview([src]);
  setStatus('Reading the sample letter with AI…');
  let data;
  let note = 'Done. Check the numbers below.';
  try {
    data = await readWithAi([shrink(await createImageBitmap(await (await fetch(src)).blob()))]);
  } catch {
    // AI unavailable: use the saved reading so the demo still works
    try {
      data = await (await fetch(`/samples/letter-${n}.json`)).json();
      note = 'AI is unavailable right now, so this is a saved reading of the sample.';
    } catch {
      if (id === latest) setStatus("Couldn't load the sample. Check your connection and try again.", true);
      return;
    }
  }
  if (id !== latest) return;
  load(data);
  setStatus(note);
}

function emptyLetter() {
  return {
    college_name: '',
    academic_year: null,
    costs: [{ label: 'Tuition & fees', amount: 0, kind: 'tuition_fees' }],
    cost_total_stated: null,
    aid: [{ label: '', amount: 0, kind: 'grant', renewable: null }],
    aid_total_stated: null,
    bottom_line: null,
  };
}

function load(data) {
  letter = data;
  $('#review').hidden = false;
  renderTables();
  $('#review').scrollIntoView({ behavior: 'smooth' });
}

// ---------- editable tables ----------

function field(type, value, label, onInput) {
  const el = Object.assign(document.createElement('input'), { type, value: value ?? '' });
  el.setAttribute('aria-label', label);
  if (type === 'number') Object.assign(el, { min: '0', step: '1', inputMode: 'numeric' });
  el.addEventListener('input', () => onInput(type === 'number' ? Math.max(0, Math.round(Number(el.value) || 0)) : el.value));
  return el;
}

function choice(options, value, label, onChange) {
  const el = document.createElement('select');
  el.setAttribute('aria-label', label);
  for (const [v, text] of Object.entries(options)) el.add(new Option(text, v, false, v === String(value)));
  el.addEventListener('change', () => onChange(el.value));
  return el;
}

function removeButton(label, onClick) {
  const el = Object.assign(document.createElement('button'), { type: 'button', textContent: '✕', className: 'remove' });
  el.setAttribute('aria-label', label);
  el.addEventListener('click', onClick);
  return el;
}

function row(cells) {
  const tr = document.createElement('tr');
  for (const cell of cells) tr.insertCell().append(cell);
  return tr;
}

function renderTables() {
  $('#college').value = letter.college_name;
  $('#costs tbody').replaceChildren(
    ...letter.costs.map((c, i) =>
      row([
        field('text', c.label, `Cost ${i + 1} name`, (v) => { c.label = v; }),
        field('number', c.amount, `Cost ${i + 1} amount`, (v) => { c.amount = v; renderSummary(); }),
        choice(COST_KINDS, c.kind, `Cost ${i + 1} type`, (v) => { c.kind = v; renderSummary(); }),
        removeButton(`Remove cost ${i + 1}`, () => { letter.costs.splice(i, 1); renderTables(); $('#add-cost').focus(); }),
      ]),
    ),
  );
  $('#aid tbody').replaceChildren(
    ...letter.aid.map((a, i) =>
      row([
        field('text', a.label, `Aid ${i + 1} name`, (v) => { a.label = v; }),
        field('number', a.amount, `Aid ${i + 1} amount`, (v) => { a.amount = v; renderSummary(); }),
        choice(AID_KINDS, a.kind, `Aid ${i + 1} type`, (v) => { a.kind = v; renderSummary(); }),
        choice(RENEWS, a.renewable, `Aid ${i + 1} renews every year`, (v) => { a.renewable = JSON.parse(v); }),
        removeButton(`Remove aid ${i + 1}`, () => { letter.aid.splice(i, 1); renderTables(); $('#add-aid').focus(); }),
      ]),
    ),
  );
  renderSummary();
}

function renderSummary() {
  const sum = (items, keep) => items.filter(keep).reduce((total, x) => total + x.amount, 0);
  const free = sum(letter.aid, (a) => a.kind === 'grant' || a.kind === 'scholarship');
  const earn = sum(letter.aid, (a) => a.kind === 'work_study');
  const loans = sum(letter.aid, (a) => a.kind.endsWith('_loan'));
  const parent = sum(letter.aid, (a) => a.kind === 'parent_plus_loan');
  const cost = sum(letter.costs, () => true);
  const lines = [
    ['Free money (grants and scholarships)', money(free)],
    ['Money you must earn (work-study)', money(earn)],
    ['Loans you must pay back', parent ? `${money(loans)} (${money(parent)} is your parents' loan)` : money(loans)],
    ['Cost of attendance on the letter', cost ? money(cost) : 'Not listed on the letter'],
  ];
  if (cost) lines.push(['What you really pay this year (cost minus free money)', money(cost - free)]);
  $('#summary').replaceChildren(
    ...lines.flatMap(([term, value]) => [
      Object.assign(document.createElement('dt'), { textContent: term }),
      Object.assign(document.createElement('dd'), { textContent: value }),
    ]),
  );
}

// ---------- wiring ----------

$('#file').addEventListener('change', (e) => {
  const files = [...e.target.files];
  e.target.value = ''; // lets the same file be picked again
  if (files.length) handleUpload(files);
});
document.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', () => handleSample(b.dataset.sample)));
$('#manual').addEventListener('click', () => {
  latest++; // drop any answer still on its way
  showPreview([]);
  setStatus('');
  load(emptyLetter());
});
$('#college').addEventListener('input', (e) => { letter.college_name = e.target.value; });
$('#add-cost').addEventListener('click', () => {
  letter.costs.push({ label: '', amount: 0, kind: 'other' });
  renderTables();
});
$('#add-aid').addEventListener('click', () => {
  letter.aid.push({ label: '', amount: 0, kind: 'grant', renewable: null });
  renderTables();
});
