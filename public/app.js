import { bottomLineGap, letterCost, letterFlags, money } from '/flags.js';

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
const STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};
const ESTIMATED_NAMES = { tuition: 'tuition', room_and_board: 'housing and food', other_expenses: 'books, travel and other costs' };
const MAX_PAGES = 3;
const MAX_SIDE = 1600; // px
const MAX_PAGE_LEN = 1_400_000; // same limit as MAX_PAGE_LEN in src/lib.rs
const PDFJS = '/vendor/pdfjs/'; // served from our own site, so no third-party script sees the letter

const $ = (sel) => document.querySelector(sel);
const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
let letter = null;
let latest = 0; // id of the newest request; answers to older ones are ignored
let latestPlan = 0;
let collegeOverride = null; // IPEDS id picked from GradBuddy's suggestions
let sampleShown = null; // which sample letter is loaded, so its saved plan can stand in for GradBuddy
let shownPlan = null; // the plan on screen, so it can be added to the comparison
let offers = []; // letters added to the comparison; kept only while the page is open
const MAX_OFFERS = 4;
const amount = (v) => (typeof v === 'number' ? money(v) : '—');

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

function setStatus(message, isError = false, target = '#status') {
  $(target).textContent = message;
  $(target).classList.toggle('error', isError);
  $(target).classList.remove('pending');
}

function showProgress(message, target = '#status') {
  setStatus(message, false, target);
  $(target).classList.add('pending');
}

function showPreview(pages) {
  $('#preview').replaceChildren(
    ...pages.map((src, i) => Object.assign(new Image(), { src, alt: `Page ${i + 1} of the letter` })),
  );
}

async function handleUpload(files) {
  const id = ++latest;
  showProgress('Preparing pages…');
  try {
    const { pages, skipped } = await filesToPages(files);
    if (!pages.length) throw new Error('No pages found in that file.');
    if (id !== latest) return;
    showPreview(pages);
    showProgress('Reading your letter with AI. This takes about 10 seconds…');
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
  showProgress('Reading the sample letter with AI…');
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
  sampleShown = n;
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
  collegeOverride = null;
  sampleShown = null;
  latestPlan++;
  $('#review').hidden = false;
  $('#plan').hidden = false;
  $('#plan-result').hidden = true;
  $('#pick').hidden = true;
  setStatus('', false, '#plan-status');
  renderTables();
  $('#review').scrollIntoView();
}

// ---------- 4-year plan from GradBuddy ----------

async function handlePlan() {
  const id = ++latestPlan;
  $('#pick').hidden = true;
  showProgress('Making your 4-year plan…', '#plan-status');
  // kept with the plan so the comparison can tell whether two plans used the same answers
  const inputs = {
    home_state: $('#home-state').value,
    major: $('#major').value.trim(),
    family_pays: Math.max(0, Math.round(Number($('#family-pays').value) || 0)),
  };
  try {
    const res = await fetch('/api/plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ letter, ...inputs, college: collegeOverride }),
    });
    const body = await res.json().catch(() => ({}));
    if (id !== latestPlan) return;
    if (res.status === 422 && body.closest) {
      showPick(body);
      return;
    }
    if (!res.ok) throw new Error(body.error || `Server error (${res.status})`);
    setStatus('Your plan is ready below.', false, '#plan-status');
    showPlan({ ...body, inputs });
    checkNoRenewal(id, inputs, body);
  } catch (err) {
    if (id !== latestPlan) return;
    const saved = await savedPlan(inputs);
    if (id !== latestPlan) return;
    if (saved) {
      setStatus(`GradBuddy is unavailable right now, so this is the plan saved on ${saved.saved_on} for this sample letter.`, false, '#plan-status');
      showPlan({ ...saved.plan, inputs });
      return;
    }
    setStatus(err.message, true, '#plan-status');
  }
}

// if GradBuddy is down during a demo, an unedited sample letter still gets the plan saved for the same answers
async function savedPlan(inputs) {
  if (!sampleShown) return null;
  try {
    const urls = [`/samples/plan-${sampleShown}.json`, `/samples/letter-${sampleShown}.json`];
    const [saved, original] = await Promise.all(urls.map((u) => fetch(u).then((r) => r.json())));
    const shape = (l) =>
      JSON.stringify([l.college_name, l.costs.map((c) => [c.amount, c.kind]), l.aid.map((a) => [a.amount, a.kind, a.renewable])]);
    const { college, ...answers } = saved.inputs;
    // with GradBuddy down there was no campus to pick, so "not picked yet" matches the saved campus
    const sameAnswers = JSON.stringify(answers) === JSON.stringify(inputs) && (!collegeOverride || collegeOverride === college);
    return shape(letter) === shape(original) && sameAnswers ? saved : null;
  } catch {
    return null;
  }
}

// when the letter doesn't say whether grants repeat, plan once more as if they stop after year 1
async function checkNoRenewal(id, inputs, base) {
  $('#plan-renewal').textContent = '';
  const unclear = letter.aid.filter((a) => (a.kind === 'grant' || a.kind === 'scholarship') && a.renewable === null && a.amount > 0);
  if (!unclear.length || typeof base.borrowed !== 'number') return;
  const oneYear = { ...letter, aid: letter.aid.map((a) => (unclear.includes(a) ? { ...a, renewable: false } : a)) };
  try {
    const res = await fetch('/api/plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ letter: oneYear, ...inputs, college: collegeOverride }),
    });
    const body = await res.json();
    if (id !== latestPlan) return;
    if (!res.ok || typeof body.borrowed !== 'number') throw new Error();
    const more = body.borrowed - base.borrowed;
    const which = unclear.map((a) => a.label || 'that grant').join(' and ');
    const stop = unclear.length > 1 ? 'stop' : 'stops';
    $('#plan-renewal').textContent = more > 0
      ? `If ${which} ${stop} after the first year, you'd borrow ${money(body.borrowed)} over 4 years instead: ${money(more)} more.`
      : '';
  } catch {
    if (id === latestPlan) $('#plan-renewal').textContent = "Couldn't check what happens if the grants stop after year 1. Ask the college.";
  }
}

// the plan on screen no longer matches the inputs: hide it and drop any answer still on its way
function stalePlan() {
  latestPlan++;
  $('#pick').hidden = true;
  if (!$('#plan-result').hidden || $('#plan-status').textContent) {
    $('#plan-result').hidden = true;
    setStatus('The numbers changed. Press "Show my plan" again.', false, '#plan-status');
  }
}

function showPick({ field, closest }) {
  setStatus('', false, '#plan-status');
  $('#pick-label').textContent = !closest.length
    ? `GradBuddy couldn't find that ${field}. Check the spelling and try again.`
    : field === 'college'
      ? "GradBuddy doesn't know this exact college name. Which one is it?"
      : 'Which of these majors is closest?';
  $('#pick-options').replaceChildren(
    ...closest.map(({ value, label }) => {
      const button = Object.assign(el('button', label), { type: 'button' });
      button.addEventListener('click', () => {
        if (field === 'college') collegeOverride = value;
        else $('#major').value = value;
        handlePlan();
      });
      return button;
    }),
  );
  $('#pick').hidden = false;
  $('#pick-options button')?.focus();
}

// GradBuddy's sentences round monthly payments up to the next $10 ("~$1,760" for 1,754.62),
// so the card shows them the same way instead of rewriting GradBuddy's text
const perMonth = (n) => (typeof n !== 'number' ? '—' : n ? `~${money(Math.ceil(n / 10) * 10)}` : money(0));

// our own sentence from the plan's numbers, so it always matches the card
function planLead(view) {
  const { borrowed, monthly_payment: monthly, feasible } = view;
  if (typeof borrowed !== 'number' || typeof monthly !== 'number') return view.lead ?? '';
  if (!borrowed) return "You wouldn't need to borrow anything.";
  return feasible
    ? `Plan on paying ${perMonth(monthly)} a month after you graduate.`
    : `The lowest monthly payment that would work is ${perMonth(monthly)}.`;
}

function showPlan(view) {
  shownPlan = view;
  $('#plan-renewal').textContent = ''; // belongs to the previous plan
  Object.assign($('#save-offer'), { disabled: false, textContent: 'Add to comparison' });
  $('#plan-title').textContent = view.title ?? '';
  $('#plan-lead').textContent = planLead(view);
  const numbers = [
    ['Borrowed over 4 years', view.borrowed, 'net'],
    [view.feasible ? 'Monthly payment after graduation' : 'Lowest monthly payment that works', view.monthly_payment, 'listed', perMonth],
    ['Total you would pay back', view.total_repaid],
    [`Expected starting salary${view.salary_year ? ` (${view.salary_year} data)` : ''}`, view.starting_salary],
  ].filter(([, value]) => typeof value === 'number');
  $('#plan-numbers').replaceChildren(
    ...numbers.map(([term, value, className, format = money]) => metric(term, format(value), className)),
  );
  const loans = view.loans ?? [];
  $('#plan-loans').replaceChildren(...loans.map((l) => el('li', `${l.name}: ${money(l.borrowed)}`)));
  $('#plan-loans-box').hidden = !loans.length;
  $('#plan-details').replaceChildren(...(view.details ?? []).map((d) => el('li', d)));
  const fixes = view.fixes ?? [];
  $('#plan-fixes').replaceChildren(
    ...fixes.map((f) => {
      const card = Object.assign(document.createElement('div'), { className: 'fix' });
      card.append(el('strong', f.title ?? ''), el('p', [f.body, f.amount].filter(Boolean).join(' ')));
      return card;
    }),
  );
  $('#plan-fixes-box').hidden = !fixes.length;
  $('#plan-notes').replaceChildren(...planNotes(view).map((n) => el('li', n)));
  $('#plan-link').hidden = !view.link;
  if (view.link) $('#plan-link').href = view.link;
  $('#plan-result').hidden = false;
  $('#plan-result').scrollIntoView();
}

function planNotes(view) {
  const notes = [];
  const estimated = (view.estimated ?? []).map((f) => ESTIMATED_NAMES[f]).filter(Boolean);
  const cost = letterCost(letter);
  if (cost.total && !cost.itemized) {
    // a total can't be split into tuition and housing, so it isn't sent to GradBuddy
    notes.push(`Your letter gives only a total cost of ${money(cost.total)}. GradBuddy needs tuition, housing and other costs separately, so this plan uses its own estimate for ${view.college_name ?? 'this college'} instead.`);
  } else if (estimated.length) {
    notes.push(`Your letter didn't list ${estimated.join(', ')}, so GradBuddy estimated them from ${view.college_name ?? 'this college'}'s data.`);
  }
  if (letter.aid.some((a) => (a.kind === 'grant' || a.kind === 'scholarship') && a.renewable === null)) {
    notes.push("Some grants don't say whether they repeat, so we assumed they do every year. Ask the college to confirm.");
  }
  if (letter.aid.some((a) => (a.kind === 'grant' || a.kind === 'scholarship') && a.renewable === false && a.amount > 0)) {
    notes.push('GradBuddy may spread one-time aid across four years when estimating your loans. Ask the college when it will apply the award.');
  }
  const plus = letter.aid.filter((a) => a.kind === 'parent_plus_loan').reduce((total, a) => total + a.amount, 0);
  if (plus) {
    notes.push(`Your letter offers a ${money(plus)} Parent PLUS loan each year. This plan covers that part with your own loans instead. Either way, it is borrowed money.`);
  }
  return notes;
}

// ---------- comparing offers ----------

const shownCollege = () => shownPlan.college_name || letter.college_name || 'Unnamed college';
const sameCollege = (a, b) => a.toLowerCase() === b.toLowerCase();

function saveOffer() {
  const college = shownCollege();
  const replacing = offers.some((o) => sameCollege(o.college, college));
  if (!replacing && offers.length >= MAX_OFFERS) {
    setStatus(`You can compare up to ${MAX_OFFERS} letters. Remove one in step 4 first.`, true, '#plan-status');
    return;
  }
  const offer = {
    college,
    inputs: shownPlan.inputs,
    feasible: shownPlan.feasible,
    borrowed: shownPlan.borrowed,
    monthly: shownPlan.monthly_payment,
    repaid: shownPlan.total_repaid,
    // same assumption as the plan: aid repeats for 4 years unless the letter says it doesn't
    free: letter.aid
      .filter((a) => a.kind === 'grant' || a.kind === 'scholarship')
      .reduce((t, a) => t + a.amount * (a.renewable === false ? 1 : 4), 0),
    redFlags: letterFlags(letter).filter((f) => f.level === 'danger').length,
  };
  // the same college again replaces its older plan
  offers = [...offers.filter((o) => !sameCollege(o.college, college)), offer];
  Object.assign($('#save-offer'), { disabled: true, textContent: 'Added to comparison ✓' });
  setStatus(`${college} is in your comparison (step 4).`, false, '#plan-status');
  renderCompare();
}

function renderCompare() {
  $('#compare').hidden = !offers.length;
  // plans that fit the budget first, then the lowest debt
  const sorted = [...offers].sort((a, b) => Number(b.feasible) - Number(a.feasible) || (a.borrowed ?? Infinity) - (b.borrowed ?? Infinity));
  // debts only compare fairly when every plan used the same state, major and family money
  const answers = (o) => `${o.inputs.home_state}|${o.inputs.major.toLowerCase()}|${o.inputs.family_pays}`;
  const mixed = new Set(offers.map(answers)).size > 1;
  // the status region stays in the page so screen readers announce new text
  $('#compare-warning').textContent = mixed
    ? 'These plans use different answers in step 3 (home state, major or family money), so their debts don\'t compare fairly. Plan each letter again with the same answers.'
    : '';
  const header = (text, scope) => Object.assign(el('th', text), { scope });
  const head = document.createElement('tr');
  head.append(
    el('td', ''),
    ...sorted.map((o, i) => {
      const th = header(o.college, 'col');
      const best = i === 0 && sorted.length > 1 && !mixed && o.feasible && typeof o.borrowed === 'number';
      if (best) th.append(Object.assign(el('span', 'Lowest debt'), { className: 'tag' }));
      return th;
    }),
  );
  const rows = [
    ['Free money over 4 years', (o) => amount(o.free)],
    ['Borrowed over 4 years', (o) => amount(o.borrowed)],
    ['Monthly payment after college', (o) => `${perMonth(o.monthly)}${o.feasible ? '' : ' (over budget)'}`],
    ['Total you would pay back', (o) => amount(o.repaid)],
    ['Red flags in the letter', (o) => String(o.redFlags)],
    ['Planned for', (o) => `${STATES[o.inputs.home_state] ?? o.inputs.home_state} · ${o.inputs.major} · ${money(o.inputs.family_pays)} a year from family`],
  ].map(([label, value]) => {
    const tr = document.createElement('tr');
    tr.append(header(label, 'row'), ...sorted.map((o) => el('td', value(o))));
    return tr;
  });
  const removeRow = document.createElement('tr');
  removeRow.append(
    el('td', ''),
    ...sorted.map((o) => {
      const td = document.createElement('td');
      td.append(removeButton(`Remove ${o.college} from the comparison`, () => {
        offers = offers.filter((x) => x !== o);
        const save = $('#save-offer');
        if (shownPlan && sameCollege(o.college, shownCollege())) {
          Object.assign(save, { disabled: false, textContent: 'Add to comparison' });
        }
        renderCompare();
        // step 4 disappears with its last offer, so move focus somewhere still on screen
        const canSave = !$('#plan-result').hidden && !save.disabled;
        (offers.length ? $('#add-letter') : canSave ? save : $('#file')).focus();
      }));
      return td;
    }),
  );
  const caption = Object.assign(el('caption', 'Your offers: plans that fit your budget first, then lowest debt'), { className: 'sr-only' });
  const thead = document.createElement('thead');
  thead.append(head);
  const tbody = document.createElement('tbody');
  tbody.append(...rows);
  const tfoot = document.createElement('tfoot');
  tfoot.append(removeRow);
  $('#compare-table').replaceChildren(caption, thead, tbody, tfoot);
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
        field('text', c.label, `Cost ${i + 1} name`, (v) => { c.label = v; renderSummary(); }),
        field('number', c.amount, `Cost ${i + 1} amount`, (v) => { c.amount = v; renderSummary(); }),
        choice(COST_KINDS, c.kind, `Cost ${i + 1} type`, (v) => { c.kind = v; renderSummary(); }),
        removeButton(`Remove cost ${i + 1}`, () => { letter.costs.splice(i, 1); renderTables(); $('#add-cost').focus(); }),
      ]),
    ),
  );
  $('#aid tbody').replaceChildren(
    ...letter.aid.map((a, i) =>
      row([
        field('text', a.label, `Aid ${i + 1} name`, (v) => { a.label = v; renderSummary(); }),
        field('number', a.amount, `Aid ${i + 1} amount`, (v) => { a.amount = v; renderSummary(); }),
        choice(AID_KINDS, a.kind, `Aid ${i + 1} type`, (v) => { a.kind = v; renderSummary(); }),
        choice(RENEWS, a.renewable, `Aid ${i + 1} renews every year`, (v) => { a.renewable = JSON.parse(v); renderSummary(); }),
        removeButton(`Remove aid ${i + 1}`, () => { letter.aid.splice(i, 1); renderTables(); $('#add-aid').focus(); }),
      ]),
    ),
  );
  renderSummary();
}

function metric(label, value, className = '', note = '') {
  const group = Object.assign(document.createElement('div'), { className });
  const figure = el('dd', value);
  if (note) figure.append(el('small', note));
  group.append(el('dt', label), figure);
  return group;
}

function renderSummary() {
  const sum = (items, keep) => items.filter(keep).reduce((total, x) => total + x.amount, 0);
  const free = sum(letter.aid, (a) => a.kind === 'grant' || a.kind === 'scholarship');
  const earn = sum(letter.aid, (a) => a.kind === 'work_study');
  const loans = sum(letter.aid, (a) => a.kind.endsWith('_loan'));
  const parent = sum(letter.aid, (a) => a.kind === 'parent_plus_loan');
  const { total: cost, itemized, hasLiving } = letterCost(letter);
  const printed = letter.bottom_line?.amount;
  const realNote = !cost
    ? 'Add costs below to see your price'
    : !itemized
      ? "The letter's total cost minus grants and scholarships"
      : hasLiving
        ? 'Listed costs minus grants and scholarships'
        : 'Housing and food not included. Step 3 adds an estimate.';
  $('#summary').replaceChildren(
    metric('Real price this year', cost ? money(cost - free) : '—', 'net', realNote),
    metric(printed < 0 ? 'Letter refund' : 'Price on the letter', amount(printed), 'listed',
      letter.bottom_line?.label || 'No final price listed'),
    metric('Loans offered', money(loans), 'loans',
      parent ? `Includes ${money(parent)} in parent loans` : 'Must be paid back'),
    metric('Cost of attendance', cost ? money(cost) : 'Not listed', '', cost && !itemized ? 'Total only, no breakdown' : ''),
    metric('Grants and scholarships', money(free)),
    metric('Work-study', money(earn)),
  );
  renderGap();
  renderFlags();
  stalePlan();
}

// the letter's price plus the loans and work-study it counted as aid adds up to the real price
function renderGap() {
  const g = bottomLineGap(letter);
  const show = Boolean(g?.explained && g.bottom >= 0);
  $('#gap').hidden = !show;
  if (!show) return;
  for (const [part, value] of [['letter', g.bottom], ['loans', g.loans], ['work', g.work]]) {
    $(`#gap .gap-${part}`).style.width = `${(100 * value) / g.real}%`;
  }
  const key = (part, text) => Object.assign(el('span', text), { className: `key ${part}` });
  $('#gap-text').replaceChildren(
    key('letter', `price on the letter ${money(g.bottom)}`),
    ' + ',
    key('loans', `loans ${money(g.loans)}`),
    ...(g.work ? [' + ', key('work', `work-study ${money(g.work)}`)] : []),
    ` = real price ${money(g.real)} this year`,
  );
}

function renderFlags() {
  const flags = letterFlags(letter);
  $('#flags').replaceChildren(
    ...flags.map((f) => {
      const item = Object.assign(document.createElement('li'), { className: `flag ${f.level}` });
      // the level is in the words too, not only in the color
      item.append(
        el('span', f.level === 'danger' ? 'Red flag' : 'Watch out'),
        el('strong', f.title),
        el('p', f.detail),
      );
      return item;
    }),
  );
  const blank = !letter.costs.some((c) => c.amount > 0) && !letter.aid.some((a) => a.amount > 0);
  $('#flags-none').hidden = flags.length > 0 || blank;
  $('#questions').replaceChildren(...flags.map((f) => el('li', f.question)));
  $('#questions-box').hidden = !flags.length;
  $('#copy-status').textContent = '';
}

async function copyQuestions() {
  const lines = letterFlags(letter).map((f, i) => `${i + 1}. ${f.question}`);
  const from = letter.college_name ? ` from ${letter.college_name}` : '';
  try {
    await navigator.clipboard.writeText(`Questions about my financial aid offer${from}:\n${lines.join('\n')}`);
    $('#copy-status').textContent = 'Copied. Paste them into an email to the financial aid office.';
  } catch {
    $('#copy-status').textContent = "Couldn't copy here. Select the questions above and copy them.";
  }
}

// ---------- wiring ----------

// The landing page has no step form, so wire the app only where it exists.
if ($('#file')) {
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
  $('#college').addEventListener('input', (e) => {
    letter.college_name = e.target.value;
    collegeOverride = null;
    stalePlan();
  });
  for (const [code, name] of Object.entries(STATES)) $('#home-state').add(new Option(name, code));
  $('#plan-form').addEventListener('input', stalePlan);
  $('#save-offer').addEventListener('click', saveOffer);
  $('#copy-questions').addEventListener('click', copyQuestions);
  $('#add-letter').addEventListener('click', () => {
    $('#step1').scrollIntoView();
    $('#file').focus({ preventScroll: true });
  });
  $('#plan-form').addEventListener('submit', (e) => {
    e.preventDefault();
    handlePlan();
  });
  $('#add-cost').addEventListener('click', () => {
    letter.costs.push({ label: '', amount: 0, kind: 'other' });
    renderTables();
  });
  $('#add-aid').addEventListener('click', () => {
    letter.aid.push({ label: '', amount: 0, kind: 'grant', renewable: null });
    renderTables();
  });
}

// Headings scramble into place letter by letter, after the Imogen page. Screen readers get the real text.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$#%&';
const originals = new WeakMap();
const runs = new WeakMap();
const scramble = (el) => {
  if (calm.matches) return;
  if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const parts = [];
  let at = 0;
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (!originals.has(n)) originals.set(n, n.data);
    const text = originals.get(n);
    parts.push({ n, text, start: at });
    at += text.trim() ? text.length : 0;
  }
  const run = (runs.get(el) || 0) + 1;
  runs.set(el, run);
  const t0 = performance.now();
  const frame = (now) => {
    if (runs.get(el) !== run) return;
    const t = now - t0;
    let done = true;
    for (const { n, text, start } of parts) {
      let out = '';
      for (let k = 0; k < text.length; k++) {
        const ch = text[k];
        if (/\s/.test(ch) || t >= 120 + (start + k) * 24) out += ch;
        else { done = false; out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)]; }
      }
      n.data = out;
    }
    if (!done) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};

// Between stops a wave of blocks sweeps across the stage (where the Imogen page uses liquid).
const blockWave = (stage) => {
  const wall = document.createElement('div');
  wall.className = 'blocks';
  wall.setAttribute('aria-hidden', 'true');
  stage.append(wall);
  const build = () => {
    const cols = Math.max(4, Math.round(stage.clientWidth / 96));
    const rows = Math.max(4, Math.round(stage.clientHeight / 96));
    wall.style.setProperty('--cols', cols);
    wall.replaceChildren();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const b = document.createElement('i');
        const jitter = Math.random() * 0.12;
        b.style.setProperty('--up', `${(rows - 1 - r) * 0.055 + jitter}s`);
        b.style.setProperty('--down', `${r * 0.055 + jitter}s`);
        wall.append(b);
      }
    }
  };
  build();
  addEventListener('resize', build);
  return (down) => {
    if (calm.matches) return;
    wall.classList.remove('go-up', 'go-down');
    void wall.offsetWidth; // restart the animation
    wall.classList.add(down ? 'go-up' : 'go-down');
  };
};

// The campus pie on the landing page: hover is CSS, clicking a slice opens its panel.
const model = document.getElementById('model');
if (model) {
  const details = [...model.querySelectorAll('.model-detail')];
  const slices = [...model.querySelectorAll('.slice')];
  const closeBtn = model.querySelector('.model-close');

  const openSlice = (key) => {
    for (const s of slices) {
      const on = s.dataset.slice === key;
      s.classList.toggle('is-open', on);
      s.setAttribute('aria-expanded', String(on));
    }
    for (const d of details) d.hidden = d.id !== `detail-${key}`;
    model.classList.toggle('open', Boolean(key));
    closeBtn.hidden = !key;
  };

  for (const s of slices) {
    s.addEventListener('click', () => openSlice(s.classList.contains('is-open') ? null : s.dataset.slice));
    s.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      openSlice(s.classList.contains('is-open') ? null : s.dataset.slice);
    });
  }
  closeBtn.addEventListener('click', () => {
    openSlice(null);
    model.querySelector('.slice').focus();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && model.classList.contains('open')) openSlice(null); });

  // The tour: the hero stays pinned while you scroll and the camera visits each floor, roof first.
  const tour = document.getElementById('tour');
  const hero = tour?.querySelector('.hero');
  const art = model.querySelector('.model-art');
  const stops = [null, 'work', 'pay', 'grants', 'loans'];
  // each floor's spot in the drawing (share of its width and height), how close the camera gets, and how far it turns
  const shots = { work: [0.28, 0.3, 2.3, -7], pay: [0.28, 0.44, 1.8, 6], grants: [0.28, 0.57, 1.4, -5], loans: [0.28, 0.7, 1.15, 7] };
  const goButtons = [...document.querySelectorAll('.tour-steps [data-go]')];
  const wave = hero ? blockWave(hero) : () => {};
  let step = -1;

  const aim = () => {
    const key = stops[step];
    const set = (k, v) => art.style.setProperty(k, v);
    if (!key) {
      set('--tx', '0px'); set('--ty', '0px'); set('--zoom', '1'); set('--turn', '0deg'); set('--tilt', '0deg');
      return;
    }
    const [fx, fy, zoom, turn] = shots[key];
    const box = model.getBoundingClientRect();
    const h = box.width * 450 / 980; // the drawing's own proportions (viewBox 980 x 450)
    const stage = hero.getBoundingClientRect();
    const wide = innerWidth > 960;
    set('--fx', `${fx * 100}%`);
    set('--fy', `${fy * 100}%`);
    set('--tx', `${stage.left + stage.width * (wide ? 0.32 : 0.5) - (box.left + fx * box.width)}px`);
    set('--ty', `${stage.top + stage.height * (wide ? 0.5 : 0.34) - (box.top + fy * h)}px`);
    set('--zoom', String(zoom));
    set('--turn', `${turn}deg`);
    set('--tilt', '12deg');
  };

  const show = () => {
    const key = stops[step];
    if (model.classList.contains('open')) openSlice(null);
    hero.classList.toggle('touring', Boolean(key));
    for (const s of slices) s.classList.toggle('is-focus', s.dataset.slice === key);
    for (const d of details) d.hidden = !key || d.id !== `detail-${key}`;
    if (key) scramble(model.querySelector(`#detail-${key} h3`));
    for (const b of goButtons) {
      if (Number(b.dataset.go) === step) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    }
    aim();
  };

  const update = () => {
    const r = tour.getBoundingClientRect();
    const run = r.height - innerHeight;
    const p = run > 0 ? Math.min(0.999, Math.max(0, -r.top / run)) : 0;
    const next = Math.floor(p * stops.length);
    if (next === step) return;
    if (step >= 0) wave(next > step);
    step = next;
    show();
  };

  if (tour) {
    tour.classList.add('tour-on');
    addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
    addEventListener('resize', () => { aim(); update(); });
    update();
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-go]');
      if (!b) return;
      e.preventDefault();
      const run = tour.offsetHeight - innerHeight;
      const top = scrollY + tour.getBoundingClientRect().top + run * (Number(b.dataset.go) + 0.5) / stops.length;
      scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }
}

const headings = document.querySelectorAll('.faq h2, .cta-band h2');
if (headings.length) {
  const once = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { scramble(e.target); once.unobserve(e.target); }
  }, { rootMargin: '0px 0px -20% 0px' });
  for (const h of headings) once.observe(h);
}

// Scroll-reveal: things rise into place as they come into view, and in a grid they follow each other.
// Only JS-observed elements are ever hidden, so anything rendered later still shows without it.
const SELECTOR = [
  'section > h2', '.section-head', 'section > h2 + p', '.section-head + p',
  '.upload', '.samples', '.samples button',
  '.reveal-item', '.start-link',
  '#privacy', '#summary > div', '.gap', '.flag', '#questions-box',
  '.table-wrap', '#plan-numbers > div', '.fix', '.plan-form', '.plan-actions',
].join(',');

if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  document.documentElement.classList.add('motion');

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('in');
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });

  const watch = (root) => {
    let group = null;
    let i = 0;
    for (const el of root.querySelectorAll(SELECTOR)) {
      if (el.classList.contains('reveal')) continue;
      // restart the stagger for each new set of siblings
      i = el.parentElement === group ? i + 1 : 0;
      group = el.parentElement;
      el.style.setProperty('--delay', `${Math.min(i, 6) * 65}ms`);
      el.classList.add('reveal');
      io.observe(el);
    }
  };

  watch(document);
  // steps 2-4 start hidden: pick up their contents when they are shown
  new MutationObserver((ms) => {
    for (const m of ms) if (!m.target.hidden) watch(m.target);
  }).observe(document.querySelector('main'), { attributes: true, attributeFilter: ['hidden'], subtree: true });
}
