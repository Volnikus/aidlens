import { emailLink, emailText } from '/email.js';
import { bottomLineGap, keepingAid, letterCost, letterFlags, money } from '/flags.js';
import { lookText, markAmount, openCount, openParts, plain, settle } from '/look.js';
import { receipt } from '/receipt.js';
import { rivals } from '/rivals.js';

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
const REPEATS = { true: 'every year', false: 'first year only', null: 'not clear if it repeats' };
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
let paper = null; // the printed receipt, see receipt.js
let wasReading = false;
let sampleShown = null; // which sample letter is loaded, so its saved plan can stand in for GradBuddy
let shownPlan = null; // the plan on screen, so it can be added to the comparison
let openAtFirst = 0; // places where the two readings of this letter differed
let showLines = false; // the letter's own words under each line
let offers = []; // letters added to the comparison; kept only while the page is open
let gapBar = null; // the price bar whose parts shove each other
let briefs = []; // on a phone every line of the letter is one row of text until it is tapped
const editing = new WeakSet(); // the lines that are open for editing there
const unfolded = new Map(); // cards the student opened or closed on a phone, by title
const phone = matchMedia('(max-width: 640px)');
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

// our own server functions; whatever goes wrong comes back as a sentence a student can act on
async function ask(path, payload) {
  let res;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(110_000),
    });
  } catch (err) {
    throw new Error(err.name === 'TimeoutError' ? 'That took too long. Try again in a minute.' : "Couldn't reach AidLens. Check your internet and try again.");
  }
  const body = await res.json().catch(() => ({}));
  if (res.ok || body.closest) return { ok: res.ok, body };
  const known = { 413: 'These pages are too large to send. Upload fewer pages.', 429: 'Too many tries in a minute. Wait a moment and try again.' };
  throw new Error(body.error || known[res.status] || `Something went wrong on our side (${res.status}). Try again in a minute.`);
}

const readWithAi = async (pages) => (await ask('/api/extract', { pages })).body;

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

// the reader takes the pages in while the AI reads them
function reading(on) {
  if ($('.upload').classList.toggle('reading', on) !== wasReading) paper?.[on ? 'tear' : 'print'](); // the old receipt is torn off, a new one comes out
  wasReading = on;
  if (on) $('.reader').scrollIntoView({ block: 'center' }); // the samples sit below it, and a phone shows only half of step 1
}

async function handleUpload(files) {
  const id = ++latest;
  showProgress('Preparing pages…');
  try {
    const { pages, skipped } = await filesToPages(files);
    if (!pages.length) throw new Error('No pages found in that file.');
    if (id !== latest) return;
    showPreview(pages);
    reading(true);
    showProgress('Reading your letter with AI. This takes about 10 seconds…');
    const data = await readWithAi(pages);
    if (id !== latest) return;
    load(data);
    setStatus(skipped ? `Done. Only the first ${MAX_PAGES} pages were read, so check that nothing is missing.` : 'Done. Check the numbers below.');
  } catch (err) {
    if (id === latest) setStatus(err.message, true);
  } finally {
    if (id === latest) reading(false);
  }
}

async function handleSample(n) {
  const id = ++latest;
  const src = `/samples/letter-${n}.png`;
  showPreview([src]);
  reading(true);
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
      if (id !== latest) return;
      reading(false);
      setStatus("Couldn't load the sample. Check your connection and try again.", true);
      return;
    }
  }
  if (id !== latest) return;
  reading(false);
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
  unfolded.clear();
  openAtFirst = openCount(letter);
  collegeOverride = null;
  sampleShown = null;
  latestPlan++;
  $('#review').hidden = false;
  $('#plan').hidden = false;
  $('#plan-result').hidden = true;
  $('#pick').hidden = true;
  setStatus('', false, '#plan-status');
  renderTables();
  // the catches land one by one, only for a new letter and not on every edit
  const list = $('#flags');
  [...list.children].forEach((li, i) => li.style.setProperty('--i', i));
  list.classList.add('play');
  setTimeout(() => list.classList.remove('play'), 1800);
  $('#review').scrollIntoView();
  $('#step2').focus({ preventScroll: true });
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
    const { body } = await ask('/api/plan', { letter: plain(letter), ...inputs, college: collegeOverride });
    if (id !== latestPlan) return;
    if (body.closest) {
      showPick(body);
      return;
    }
    const own = body.source === 'aidlens'; // GradBuddy didn't answer, so our server estimated the plan
    const saved = own ? await savedPlan(inputs) : null;
    if (id !== latestPlan) return;
    if (saved) {
      showSavedPlan(saved, inputs);
      return;
    }
    setStatus(own ? "GradBuddy isn't answering right now, so AidLens estimated this plan itself." : 'Your plan is ready below.', false, '#plan-status');
    showPlan({ ...body, inputs });
    if (body.years) showNoRenewal(body, body.if_aid_stops);
    else checkNoRenewal(id, inputs, body);
  } catch (err) {
    if (id !== latestPlan) return;
    const saved = await savedPlan(inputs);
    if (id !== latestPlan) return;
    if (saved) showSavedPlan(saved, inputs);
    else setStatus(err.message, true, '#plan-status');
  }
}

function showSavedPlan(saved, inputs) {
  setStatus(`GradBuddy is unavailable right now, so this is the plan saved on ${saved.saved_on} for this sample letter.`, false, '#plan-status');
  showPlan({ ...saved.plan, inputs });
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

// free money the letter doesn't promise every year: it says nothing, or "only if"
const mayStop = () => letter.aid.filter((a) => (a.kind === 'grant' || a.kind === 'scholarship') && a.amount > 0 && (a.renewable === null || (a.renewable && a.condition)));

// what the letter leaves open: the debt if the aid that doesn't say it renews stops after year 1
function showNoRenewal(base, borrowed) {
  const unsure = mayStop();
  const more = borrowed - base.borrowed;
  const which = unsure.map((a) => a.label || 'that grant').join(' and ');
  $('#plan-renewal').textContent = unsure.length && more > 0
    ? `If ${which} ${unsure.length > 1 ? 'stop' : 'stops'} after the first year, you'd borrow ${money(borrowed)} over 4 years instead: ${money(more)} more.`
    : '';
}

// without the four years in the answer, ask GradBuddy for a second plan where that aid stops
async function checkNoRenewal(id, inputs, base) {
  const unsure = mayStop();
  if (!unsure.length || typeof base.borrowed !== 'number') return;
  const oneYear = { ...letter, aid: letter.aid.map((a) => (unsure.includes(a) ? { ...a, renewable: false } : a)) };
  try {
    const { ok, body } = await ask('/api/plan', { letter: plain(oneYear), ...inputs, college: collegeOverride });
    if (id !== latestPlan) return;
    if (!ok || typeof body.borrowed !== 'number') throw new Error();
    showNoRenewal(base, body.borrowed);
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
  // our own estimate has no opinion on the budget: feasible is null
  return feasible === false
    ? `The lowest monthly payment that would work is ${perMonth(monthly)}.`
    : `Plan on paying ${perMonth(monthly)} a month after you graduate.`;
}

function showPlan(view) {
  shownPlan = view;
  $('#plan-renewal').textContent = ''; // belongs to the previous plan
  Object.assign($('#save-offer'), { disabled: false, textContent: 'Add to comparison' });
  $('#plan-title').textContent = view.title ?? '';
  $('#plan-lead').textContent = planLead(view);
  const numbers = [
    ['Borrowed over 4 years', view.borrowed, 'net'],
    [view.feasible === false ? 'Lowest monthly payment that works' : 'Monthly payment after graduation', view.monthly_payment, 'listed', perMonth],
    ['Total you would pay back', view.total_repaid],
    [`Expected starting salary${view.salary_year ? ` (${view.salary_year} data)` : ''}`, view.starting_salary],
  ].filter(([, value]) => typeof value === 'number');
  $('#plan-numbers').replaceChildren(
    ...numbers.map(([term, value, className, format = money]) => metric(term, format(value), className)),
  );
  renderYears(view.years ?? []);
  renderLenders(view.years ?? []);
  const loans = view.years ? [] : (view.loans ?? []); // the years already say where the money comes from
  $('#plan-loans').replaceChildren(...loans.map((l) => el('li', `${l.name}: ${money(l.borrowed)}`)));
  $('#plan-loans-box').hidden = !loans.length;
  $('#plan-details').replaceChildren(...(view.details ?? []).map((d) => el('li', d)));
  const fixes = view.fixes ?? [];
  $('#plan-fixes').replaceChildren(
    ...fixes.map((f) => {
      const card = Object.assign(document.createElement('div'), { className: 'fix' });
      const title = el('strong', f.title ?? '');
      card.append(title, el('p', [f.body, f.amount].filter(Boolean).join(' ')));
      return fold(card, title);
    }),
  );
  $('#plan-fixes-box').hidden = !fixes.length;
  $('#plan-notes').replaceChildren(...planNotes(view).map((n) => el('li', n)));
  $('#plan-link').hidden = !view.link;
  if (view.link) $('#plan-link').href = view.link;
  $('#plan-result').hidden = false;
  $('#plan-result').scrollIntoView();
}

// each year adds a slab to the pile of debt; the receipt under it shows the sum
function renderYears(years) {
  const add = (list) => list.reduce((t, n) => t + n, 0);
  const total = add(years.map((y) => y.borrow));
  $('#plan-years-box').hidden = !total;
  let before = 0;
  $('#plan-years').replaceChildren(...years.map((y, i) => {
    const owed = before + y.borrow;
    const pile = Object.assign(document.createElement('div'), { className: 'pile' });
    const slab = document.createElement('span');
    slab.style.setProperty('--new', owed ? y.borrow / owed : 0);
    pile.append(slab);
    const sofar = Object.assign(el('p', money(owed)), { className: 'so-far' });
    sofar.append(el('small', i === years.length - 1 ? ' in total' : ' so far'));
    const less = i > 0 && y.free < years[i - 1].free;
    const slip = document.createElement('dl');
    slip.append(...[
      ['Costs', money(y.cost)],
      ['Free money', money(-y.free), less ? 'less' : ''],
      ['Campus job', money(-y.work)],
      ['Family', money(-y.family)],
      ['To borrow', money(y.borrow), 'sum'],
    ].filter(([, value, name]) => name === 'sum' || value !== '$0')
      .map(([term, value, name]) => metric(term, value, name, name === 'less' ? `was ${money(years[i - 1].free)}` : '')));
    before = owed;
    const li = document.createElement('li');
    li.style.setProperty('--i', i);
    li.style.setProperty('--owed', total ? owed / total : 0);
    li.append(sofar, pile, el('h5', `Year ${i + 1}`), slip);
    return li;
  }));
  $('#plan-years').classList.remove('play');
  if (total) whenSeen($('#plan-years .pile'), () => $('#plan-years').classList.add('play'));
}

// who would lend it: federal limits decide how much, and what they leave takes private loans
function renderLenders(years) {
  const sum = (key) => years.reduce((t, y) => t + y[key], 0);
  const [total, own, parent] = [sum('borrow'), sum('federal'), sum('parent')];
  const rest = total - own - parent;
  const shares = [['own', 'Federal student loans', own], ['parent', 'Parent PLUS loans', parent], ['rest', 'Private loans', rest]]
    .filter(([, , value]) => value > 0);
  $('#lenders').hidden = shares.length < 2;
  const bar = $('#lender-bar');
  bar.replaceChildren(...shares.map(([part, , value], i) => {
    const span = Object.assign(document.createElement('span'), { className: part });
    span.style.flexGrow = value / total;
    span.style.setProperty('--i', i);
    return span;
  }));
  bar.classList.remove('play');
  if (shares.length > 1) whenSeen(bar, () => bar.classList.add('play'));
  $('#lender-list').replaceChildren(...shares.map(([part, name, value]) => metric(name, money(value), part)));
  $('#plan-federal').textContent = !total ? ''
    : rest > 0
      ? "That's as far as federal loans go for a dependent student. Since July 2026, parents can borrow at most $20,000 a year and $65,000 in total for one student. Private loans usually need a co-signer."
      : parent > 0
        ? "You can't borrow more than that yourself as a dependent student. Your parents can borrow at most $20,000 a year and $65,000 in total for one student."
        : 'Federal loans in your own name can cover all of this.';
}

function planNotes(view) {
  const notes = [];
  const own = view.source === 'aidlens';
  const estimated = (view.estimated ?? []).map((f) => ESTIMATED_NAMES[f]).filter(Boolean);
  const cost = letterCost(letter);
  if (own) {
    // our estimate uses the letter's own numbers, a lone total too
  } else if (cost.total && !cost.itemized) {
    // a total can't be split into tuition and housing, so it isn't sent to GradBuddy
    notes.push(`Your letter gives only a total cost of ${money(cost.total)}. GradBuddy needs tuition, housing and other costs separately, so this plan uses its own estimate for ${view.college_name ?? 'this college'} instead.`);
  } else if (estimated.length) {
    notes.push(`Your letter didn't list ${estimated.join(', ')}, so GradBuddy estimated them from ${view.college_name ?? 'this college'}'s data.`);
  }
  if (letter.aid.some((a) => (a.kind === 'grant' || a.kind === 'scholarship') && a.renewable === null)) {
    notes.push("Some grants don't say whether they repeat, so we assumed they do every year. Ask the college to confirm.");
  }
  if (!view.years && letter.aid.some((a) => (a.kind === 'grant' || a.kind === 'scholarship') && a.renewable === false && a.amount > 0)) {
    notes.push('GradBuddy may spread one-time aid across four years when estimating your loans. Ask the college when it will apply the award.');
  }
  const plus = letter.aid.filter((a) => a.kind === 'parent_plus_loan').reduce((total, a) => total + a.amount, 0);
  if (plus && !view.years) {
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
    own: shownPlan.source === 'aidlens',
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
  $('.see-offers').focus();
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
    : offers.some((o) => o.own) && !offers.every((o) => o.own)
      ? 'GradBuddy planned some of these and AidLens estimated the rest, so a small difference in debt may not be real.'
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
    ['Monthly payment after college', (o) => `${perMonth(o.monthly)}${o.feasible === false ? ' (over budget)' : ''}`],
    ['Total you would pay back', (o) => amount(o.repaid)],
    ['Red flags in the letter', (o) => String(o.redFlags)],
    ['Planned for', (o) => `${STATES[o.inputs.home_state] ?? o.inputs.home_state}, ${o.inputs.major}, ${money(o.inputs.family_pays)} a year from family`],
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

// The fields of one line need three rows on a phone, so there the line is plain text and opens when it is tapped.
function editable(cells, item, kinds) {
  const fields = Object.assign(row(cells), { className: 'fields' });
  const brief = Object.assign(document.createElement('tr'), { className: 'brief' });
  const button = Object.assign(document.createElement('button'), { type: 'button' });
  const what = document.createElement('span');
  const sum = document.createElement('b');
  const show = (on) => {
    (on ? editing.add(item) : editing.delete(item));
    fields.classList.toggle('editing', on);
    button.setAttribute('aria-expanded', String(on));
  };
  button.append(what, sum);
  button.addEventListener('click', () => show(!editing.has(item)));
  const td = brief.insertCell();
  td.colSpan = cells.length;
  td.append(button);
  briefs.push(() => {
    const free = item.kind === 'grant' || item.kind === 'scholarship';
    what.replaceChildren(item.label || 'New line');
    if (kinds === AID_KINDS) {
      button.className = free ? 'free' : item.kind === 'work_study' ? 'work' : item.kind === 'other' ? '' : 'loan';
      what.append(el('small', free ? `${kinds[item.kind]}, ${REPEATS[item.renewable]}` : kinds[item.kind]));
    }
    sum.textContent = money(item.amount);
  });
  show(editing.has(item) || !item.label || !item.amount);
  return [brief, fields];
}

// ---------- the second reading ----------

function question(text, answers) {
  const box = Object.assign(document.createElement('div'), { className: 'doubt' });
  const buttons = Object.assign(document.createElement('div'), { className: 'doubt-answers' });
  buttons.append(...answers.map(([label, act]) => {
    const button = Object.assign(el('button', label), { type: 'button' });
    button.addEventListener('click', () => {
      act();
      renderTables();
      nextLook();
    });
    return button;
  }));
  box.append(el('p', text), buttons);
  return box;
}

// one row across the whole table, right under the line it belongs to
function under(table, content, className) {
  const tr = Object.assign(document.createElement('tr'), { className: `under-row ${className}` });
  const td = tr.insertCell();
  td.colSpan = $(`#${table} thead tr`).cells.length;
  td.append(content);
  return tr;
}

function lineQuestion(item, list, kinds) {
  const [part] = openParts(item);
  const pick = (value) => () => { if (value !== undefined) item[part] = value; settle(item, part); };
  const { other } = item;
  switch (part) {
    case 'missing':
      return question('Only one of our two readings found this line. Is it on your letter?', [
        ['Yes, keep it', pick()],
        ['No, remove it', () => list.splice(list.indexOf(item), 1)],
      ]);
    case 'amount':
      return question('Which amount does your letter show?', [item.amount, other.amount].map((v) => [money(v), pick(v)]));
    case 'kind':
      return question(kinds === COST_KINDS ? 'What is this cost for?' : 'What kind of aid is this? Look for a word like loan, grant or work-study.', [item.kind, other.kind].map((v) => [kinds[v], pick(v)]));
    default:
      return question('Does your letter say this comes back every year?', [item.renewable, other.renewable].map((v) => [RENEWS[v], pick(v)]));
  }
}

function printedLine(item) {
  const strip = Object.assign(document.createElement('div'), { className: 'strip' });
  strip.append(
    Object.assign(el('span', 'On the letter: '), { className: 'sr-only' }),
    ...markAmount(item.quote, item.amount).map(([text, isAmount]) => (isAmount ? el('mark', text) : text)),
  );
  return strip;
}

// everything that goes under one line of a table
function notesUnder(table, item, list, kinds) {
  return [
    ...(item.quote && showLines ? [under(table, printedLine(item), 'printed')] : []),
    ...(item.other ? [under(table, lineQuestion(item, list, kinds), 'open')] : []),
  ];
}

// lines only the second reading found
function extraRows(table, extra = [], list) {
  return extra.map((item) => {
    const drop = () => extra.splice(extra.indexOf(item), 1);
    return under(table, question(`One of our two readings also found "${item.label}", ${money(item.amount)}. Is it on your letter?`, [
      ['Yes, add it', () => { drop(); list.push(item); }],
      ['No', drop],
    ]), 'open');
  });
}

function renderLook() {
  const { check } = letter;
  const open = openCount(letter);
  $('#look').textContent = lookText(letter, openAtFirst);
  $('#look').classList.toggle('open', open > 0);
  $('#look-next').hidden = !open;
  const price = [];
  if (check && 'bottom_line' in check) {
    const name = (line) => {
      if (!line) return 'It has no final price';
      return line.amount < 0 ? `${money(-line.amount)} back to you` : money(line.amount);
    };
    price.push(question('Which final price does your letter show?', [letter.bottom_line, check.bottom_line].map((line) => [name(line), () => {
      letter.bottom_line = line;
      delete check.bottom_line;
    }])));
  }
  $('#look-price').replaceChildren(...price);
  const quoted = [...letter.costs, ...letter.aid].some((item) => item.quote);
  document.querySelectorAll('.show-lines').forEach((b) => {
    b.hidden = !quoted;
    b.classList.toggle('on', showLines);
    b.textContent = `${showLines ? 'Hide' : 'Show'} the letter's own lines`;
  });
}

function nextLook() {
  const next = $('.doubt button');
  if (!next) return $('#step2').focus({ preventScroll: true });
  next.focus({ preventScroll: true });
  next.closest('.doubt').scrollIntoView({ block: 'center' });
}

// typing the right value into the table answers the question too
function typed(table, item, part) {
  if (!item.other || !(part in item.other)) return;
  settle(item, part);
  const [list, kinds] = table === 'costs' ? [letter.costs, COST_KINDS] : [letter.aid, AID_KINDS];
  const line = $(`#${table} tbody`).querySelectorAll('.fields')[list.indexOf(item)];
  let row = line.nextElementSibling;
  if (row?.matches('.printed')) row = row.nextElementSibling;
  if (item.other) row.replaceWith(under(table, lineQuestion(item, list, kinds), 'open'));
  else row.remove();
  renderLook();
}

function renderTables() {
  $('#college').value = letter.college_name;
  briefs = [];
  $('#costs tbody').replaceChildren(
    ...letter.costs.flatMap((c, i) => [
      ...editable([
        field('text', c.label, `Cost ${i + 1} name`, (v) => { c.label = v; renderSummary(); }),
        field('number', c.amount, `Cost ${i + 1} amount`, (v) => { c.amount = v; typed('costs', c, 'amount'); renderSummary(); }),
        choice(COST_KINDS, c.kind, `Cost ${i + 1} type`, (v) => { c.kind = v; typed('costs', c, 'kind'); renderSummary(); }),
        removeButton(`Remove cost ${i + 1}`, () => { letter.costs.splice(i, 1); renderTables(); $('#add-cost').focus(); }),
      ], c, COST_KINDS),
      ...notesUnder('costs', c, letter.costs, COST_KINDS),
    ]),
    ...extraRows('costs', letter.check?.extra_costs, letter.costs),
  );
  $('#aid tbody').replaceChildren(
    ...letter.aid.flatMap((a, i) => [
      ...editable([
        field('text', a.label, `Aid ${i + 1} name`, (v) => { a.label = v; renderSummary(); }),
        field('number', a.amount, `Aid ${i + 1} amount`, (v) => { a.amount = v; typed('aid', a, 'amount'); renderSummary(); }),
        choice(AID_KINDS, a.kind, `Aid ${i + 1} type`, (v) => { a.kind = v; typed('aid', a, 'kind'); renderSummary(); }),
        choice(RENEWS, a.renewable, `Aid ${i + 1} renews every year`, (v) => { a.renewable = JSON.parse(v); typed('aid', a, 'renewable'); renderSummary(); }),
        removeButton(`Remove aid ${i + 1}`, () => { letter.aid.splice(i, 1); renderTables(); $('#add-aid').focus(); }),
      ], a, AID_KINDS),
      ...notesUnder('aid', a, letter.aid, AID_KINDS),
    ]),
    ...extraRows('aid', letter.check?.extra_aid, letter.aid),
  );
  renderLook();
  renderSummary();
}

function metric(label, value, className = '', note = '') {
  const group = Object.assign(document.createElement('div'), { className });
  const figure = el('dd', value);
  if (value === '—') figure.className = 'empty';
  if (note) figure.append(el('small', note));
  group.append(el('dt', label), figure);
  return group;
}

// On a phone a long card shows its title and opens when it is tapped.
function fold(card, title, open = false) {
  if (!phone.matches) return card;
  const button = Object.assign(el('button', title.textContent), { type: 'button' });
  const show = (on) => {
    card.classList.toggle('folded', !on);
    button.setAttribute('aria-expanded', String(on));
  };
  button.addEventListener('click', () => {
    const on = card.classList.contains('folded');
    unfolded.set(button.textContent, on);
    show(on);
  });
  title.replaceChildren(button);
  show(unfolded.get(button.textContent) ?? open);
  return card;
}

function renderSummary() {
  briefs.forEach((write) => write());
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
  renderSlip(printed, loans, earn, cost ? cost - free : null, !itemized || hasLiving);
  renderGap();
  renderFlags();
  stalePlan();
}

// the receipt the reader prints: an example until a letter is in, then that letter's own numbers
function renderSlip(printed, loans, earn, real, whole) {
  const adds = bottomLineGap(letter)?.explained && printed >= 0 ? '+' : ''; // only then do the lines add up
  const rows = [
    [printed < 0 ? 'Letter refund' : 'Letter says', typeof printed === 'number' ? money(Math.abs(printed)) : 'No price'],
    ['Loans in it', adds + money(loans)],
    ['Campus job', adds + money(earn)],
    [whole || real === null ? 'Real price' : 'Before housing', typeof real === 'number' ? money(real) : '?'],
  ];
  $('#slip-from').textContent = letter.college_name || 'Your letter';
  $('#slip').replaceChildren(...rows.map(([label, value]) => metric(label, value)));
  paper?.update();
}

// the letter's price plus the loans and work-study it counted as aid adds up to the real price
function renderGap() {
  const g = bottomLineGap(letter);
  const show = Boolean(g?.explained && g.bottom >= 0);
  $('#gap').hidden = !show;
  if (!show) return;
  for (const [part, value] of [['letter', g.bottom], ['loans', g.loans], ['work', g.work]]) {
    $(`#gap .gap-${part}`).style.flex = `0 0 ${(100 * value) / g.real}%`;
  }
  const key = (part, text) => Object.assign(el('span', text), { className: `key ${part}` });
  $('#gap-text').replaceChildren(
    key('letter', `price on the letter ${money(g.bottom)}`),
    ' + ',
    key('loans', `loans ${money(g.loans)}`),
    ...(g.work ? [' + ', key('work', `work-study ${money(g.work)}`)] : []),
    ` = real price ${money(g.real)} this year`,
  );
  const shares = [['letter', g.bottom], ['loans', g.loans], ['work', g.work]].map(([part, value]) => [part, value / g.real]);
  if (gapBar) gapBar.set(shares);
  else gapBar = rivals($('#gap .gap-bar'), shares);
}

function whenSeen(target, then) {
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    then();
  }, { threshold: 0.6 });
  io.observe(target);
}

const catches = () => [...letterFlags(letter), ...keepingAid(letter)];

function renderFlags() {
  const flags = catches();
  const n = flags.length;
  $('#flags-title').textContent = n ? `${n} ${n === 1 ? 'catch' : 'catches'} in this letter` : 'Catches in this letter';
  $('#flags').replaceChildren(
    ...flags.map((f, i) => {
      const item = Object.assign(document.createElement('li'), { className: `flag ${f.level}` });
      const title = el('strong', f.title);
      // the level is in the words too, not only in the color
      item.append(
        el('span', f.level === 'danger' ? 'Red flag' : 'Watch out'),
        title,
        el('p', f.detail),
      );
      return fold(item, title, i === 0);
    }),
  );
  const blank = !letter.costs.some((c) => c.amount > 0) && !letter.aid.some((a) => a.amount > 0);
  $('#flags-none').hidden = flags.length > 0 || blank;
  const asked = flags.map((f) => f.question).join('\n');
  if ($('#questions').dataset.asked !== asked) {
    $('#questions').replaceChildren(...flags.map((f) => el('li', f.question)));
    $('#questions').dataset.asked = asked;
  }
  $('#questions-box').hidden = !flags.length;
  $('#copy-status').textContent = '';
}

const letterQuestions = () => catches().map((f) => f.question);

async function copyEmail() {
  try {
    await navigator.clipboard.writeText(emailText(letter, letterQuestions()));
    $('#copy-status').textContent = 'Copied. Add your name before you send it.';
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
  const card = $('.upload');
  paper = receipt($('.reader .slip'));
  for (const type of ['dragenter', 'dragover', 'dragleave', 'drop']) {
    card.addEventListener(type, (e) => {
      e.preventDefault();
      card.classList.toggle('over', type === 'dragenter' || type === 'dragover');
      const files = type === 'drop' ? [...e.dataTransfer.files].filter((f) => /^(image\/(png|jpeg|webp)|application\/pdf)$/.test(f.type)) : [];
      if (files.length) handleUpload(files);
      else if (type === 'drop') setStatus('Drop a PDF, JPG, PNG or WebP file.', true);
    });
  }
  $('.sheet').addEventListener('click', () => $('#file').click()); // a bigger target for the mouse; the button does the same for keys
  card.addEventListener('pointermove', (e) => { // the sheet turns to the pointer a little
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = $('.reader').getBoundingClientRect(), at = (v, from, size) => Math.max(-1, Math.min(1, ((v - from) / size) * 2 - 1));
    card.style.setProperty('--turn', `${at(e.clientX, r.left, r.width) * 9}deg`);
    card.style.setProperty('--tip', `${at(e.clientY, r.top, r.height) * -6}deg`);
  });
  if (location.hash === '#sample') handleSample('1'); // "Try a sample letter" on the front page
  document.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', () => handleSample(b.dataset.sample)));
  $('#manual').addEventListener('click', () => {
    latest++; // drop any answer still on its way
    reading(false);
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
  $('#copy-email').addEventListener('click', copyEmail);
  // written when it's needed, so it always has the numbers on screen
  $('#open-email').addEventListener('click', (e) => { e.currentTarget.href = emailLink(letter, letterQuestions()); });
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
  $('#look-next').addEventListener('click', nextLook);
  document.querySelectorAll('.show-lines').forEach((b) => b.addEventListener('click', () => {
    showLines = !showLines;
    renderTables();
  }));
  $('#add-aid').addEventListener('click', () => {
    letter.aid.push({ label: '', amount: 0, kind: 'grant', renewable: null });
    renderTables();
  });
}

// The step list links to the steps that are ready and says which one is on screen (the colours come from CSS).
const steps = [...document.querySelectorAll('.steps a')];
if (steps.length) {
  const parts = [$('.start'), $('#review'), $('#plan'), $('#compare')];
  const seen = new Set();
  const mark = () => {
    const at = parts.findLastIndex((part) => seen.has(part) && !part.hidden);
    steps.forEach((a, i) => {
      if (parts[i].hidden) a.removeAttribute('href');
      else a.href = `#${parts[i].id}`;
      if (i === Math.max(0, at)) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    });
  };
  const eye = new IntersectionObserver((list) => {
    for (const e of list) seen[e.isIntersecting ? 'add' : 'delete'](e.target);
    if (seen.size) mark();
  }, { rootMargin: '-50% 0px -49% 0px' });
  parts.forEach((part) => eye.observe(part));
  mark();
  new MutationObserver(mark).observe(document.querySelector('main'), { attributes: true, attributeFilter: ['hidden'], subtree: true });
}
