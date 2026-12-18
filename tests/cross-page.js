// Cross-page check: reads every client from the Client list, works out what the other pages should show
// (header counts, Overview, Insights, Go-lives, Products, People), compares, then edits on one page and checks the rest.
// Run against demo data: npm run build && npm start (no Supabase settings), then: node tests/cross-page.js
// Needs Playwright with a Chromium browser (npx playwright install chromium).
const { chromium } = require('playwright');
const U = process.env.LINEUP_URL || 'http://127.0.0.1:3000/';
const LIVE = ['Cycle live', 'Mid-year cycle', 'Bonus cycle'], PROGRESS = ['Onboarding', 'Integration', 'UAT', 'Prod refresh'];
const fails = []; const ok = (cond, what, detail) => { if (!cond) fails.push(`${what}: ${detail ?? ''}`); return cond; };
// A group (a client with sub-clients) counts once wherever its clients show up.
const n = (list) => new Set(list.map(c => c.group)).size;
const SHORT = { 'Workforce planning': 'Workforce', 'Performance moderation': 'Moderation', 'Appraisal': 'Appraisal', 'Sales incentive': 'Incentive', 'Offer proposal': 'Offer' };
const eqSet = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

async function readClients(p) {
  await p.goto(U + '#list'); await p.waitForTimeout(700);
  for (const t of await p.locator('.lr-tog[aria-expanded="false"]').all()) await t.click(); // open every group
  await p.waitForTimeout(200);
  let group = null;
  return p.$$eval('.ltbl .lr:not(.th)', (rows, SHORT) => rows.map(r => {
    const name = r.querySelector('.lr-name b').textContent;
    const sub = r.classList.contains('sub');
    const sel = (label) => { const s = r.querySelector(`select[aria-label^="${label} for "]`); return s ? s.options[s.selectedIndex].text : null; };
    // a date cell is a button holding its date in data-value (an input only while it's being edited)
    const val = (label) => { const e = r.querySelector(`[aria-label^="${label} for "]`); return e ? (e.dataset.value ?? e.value ?? '') : ''; };
    // the Stages cell can hold several stages; the client's own stage (counted in KPIs and Insights) is on data-headline
    return { name, sub, stage: r.querySelector('[data-headline]')?.dataset.headline ?? sel('Stage'), health: (sel('Health') ?? '').replace(/ \(set\)$/, ''), owner: sel('Implementation owner'), csm: sel('CSM'),
      cycle: val('Cycle month'), goLive: val('Go-live date'), priority: sel('Priority'),
      // the cell shows one product and "+N"; its screen-reader text lists them all
      products: (r.querySelector('.lr-prods .sr')?.textContent.split(': ')[1] ?? '').split(', ').filter(Boolean).map(l => SHORT[l]) };
  }), SHORT).then(cs => cs.map(c => ({ ...c, group: c.sub ? group : (group = c.name) })));
}

async function check(p, label) {
  const C = await readClients(p);
  const today = new Date(); const iso = (d) => d.toISOString().slice(0, 10);
  const todayS = await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; });
  const live = C.filter(c => LIVE.includes(c.stage)), prog = C.filter(c => PROGRESS.includes(c.stage));
  const days = (d) => Math.round((Date.parse(d) - Date.parse(todayS)) / 86400000);
  const soon = prog.filter(c => c.goLive && days(c.goLive) >= 0 && days(c.goLive) <= 30);
  const risk = C.filter(c => c.health === 'At risk').map(c => c.name);
  const tag = (s) => `[${label}] ${s}`;

  // nav counts
  await p.goto(U + '#overview'); await p.waitForTimeout(800);
  const nav = Object.fromEntries(await p.$$eval('.nav a', as => as.map(a => [a.getAttribute('href').slice(1), (a.querySelector('i')?.textContent ?? '').trim()])));
  ok(Object.values(nav).every((v) => v === ''), tag('menu shows no counts'), JSON.stringify(nav));

  // Overview hero + KPIs + summary + needs attention + go-lives
  const h = await p.locator('.hero h1, .hero h2').first().innerText();
  ok(h.includes(`${n(live)} client`), tag('hero live count'), `"${h.replace(/\n/g,' ')}" vs ${n(live)} live`);
  ok(h.includes(`${n(soon)} going live`), tag('hero going-live-30d'), `"${h.replace(/\n/g,' ')}" vs ${n(soon)}`);
  const kpis = await p.$$eval('.kpi', ks => ks.map(k => [k.querySelector('span').textContent.replace(/[\[\]]/g,'').trim(), k.querySelector('strong .sr').textContent.trim()])); // final value (the visible one counts up)
  const kv = Object.fromEntries(kpis);
  ok(kv['Live clients'] == n(live), tag('KPI Live clients'), `${kv['Live clients']} vs ${n(live)}`);
  ok(kv['In progress'] == n(prog), tag('KPI In progress'), `${kv['In progress']} vs ${n(prog)}`);
  const summary = await p.textContent('.hero .side p');
  ok(risk.length ? risk.every(n => summary.includes(n)) : summary.includes('No client is at risk'), tag('hero at-risk line'), `"${summary}" vs ${risk}`);
  const att = await p.locator('section.sec:has(h2:text-is("Needs attention"))').locator('.tr.att:not(.th) .nm b').allInnerTexts();
  ok(eqSet(att, risk), tag('Needs attention = At risk clients'), `${att} vs ${risk}`);
  // Insights
  const card = (t) => p.locator('.icard').filter({ has: p.locator(`h3:text-is("${t}")`) });
  const meters = async (t) => Object.fromEntries(await card(t).locator('.mrow').evaluateAll(rs => rs.map(r => [r.querySelector('.mname').innerText.replace(/^[✓!✕]\s*/, '').trim(), Number(r.querySelector('.mnum').textContent)])));
  const st = await meters('Clients by stage');
  for (const [s, got] of Object.entries(st)) { const exp = n(C.filter(c => (c.stage === s) || (s === 'Not placed yet' && c.stage === 'Clients'))); ok(got === exp, tag(`Insights stage ${s}`), `${got} vs ${exp}`); }
  const hl = await meters('Health');
  for (const [s, got] of Object.entries(hl)) ok(got === n(C.filter(c => c.health === s)), tag(`Insights health ${s}`), `${got} vs ${n(C.filter(c => c.health === s))}`);
  const pri = await meters('Priority');
  for (const [s, got] of Object.entries(pri)) { const exp = n(C.filter(c => (c.priority ?? '—') === (s === 'Not set' ? '—' : s))); ok(got === exp, tag(`Insights priority ${s}`), `${got} vs ${exp}`); }
  const pr = await meters('Product adoption');
  for (const [s, got] of Object.entries(pr)) ok(got === n(C.filter(c => c.products.includes(SHORT[s]))), tag(`Insights product ${s}`), `${got} vs ${n(C.filter(c => c.products.includes(SHORT[s])))}`);
  const active = C; // owner and CSM cards count every client, closed cycles included
  const own = await meters('Implementation owners');
  for (const [s, got] of Object.entries(own)) { if (/other|No owner/.test(s)) continue; ok(got === n(active.filter(c => c.owner === s)), tag(`Insights owner ${s}`), `${got} vs ${n(active.filter(c => c.owner === s))}`); }
  if (own['No owner yet'] !== undefined) ok(own['No owner yet'] === n(active.filter(c => c.owner === 'No one yet')), tag('Insights no owner'), '');
  const cs = await meters('CSMs');
  for (const [s, got] of Object.entries(cs)) { if (/other|No CSM/.test(s)) continue; ok(got === n(active.filter(c => c.csm === s)), tag(`Insights CSM ${s}`), `${got} vs ${n(active.filter(c => c.csm === s))}`); }
  // Go-lives: live + going-live clients, each in its go-live month (go-live date month, else cycle month)
  const gl = p.locator('section.sec:has(h2:text-is("Go-lives"))');
  const yearRows = await gl.locator('.gl2-who > span:not(.logo):not(.bd)').allInnerTexts();
  const inScope = C.filter(c => LIVE.includes(c.stage) || PROGRESS.includes(c.stage)); // Go-lives: live + going live
  const MON = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  const goMonths = (c) => c.goLive ? [Number(c.goLive.slice(5, 7)) - 1] : [...new Set((c.cycle.toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/g) || []).map(x => MON.indexOf(x)))];
  const expYear = inScope.filter(c => goMonths(c).length).map(c => c.name);
  ok(eqSet(yearRows, expYear), tag('Go-lives annual rows (date month, else cycle month)'), `${yearRows} vs ${expYear}`);
  const undated = await gl.locator('.gl2-chip').allInnerTexts();
  ok(eqSet(undated.map(t => t.replace(/^[A-Z]{1,3}\n/, '').trim()), inScope.filter(c => !goMonths(c).length).map(c => c.name)), tag('Go-lives no date or cycle month'), `${undated}`);
  await gl.locator('button', { hasText: 'Monthly' }).click(); await p.waitForTimeout(200);
  const monthRows = await gl.locator('.gl2-item .gl2-it-main b').allInnerTexts();
  const nowM = Number(todayS.slice(5, 7)) - 1;
  const expMonth = inScope.filter(c => goMonths(c).includes(nowM)).map(c => c.name);
  ok(eqSet(monthRows, expMonth), tag('Go-lives monthly (this month)'), `${monthRows} vs ${expMonth}`);
  // Products page tabs
  await p.goto(U + '#products'); await p.waitForTimeout(600);
  const tabs = Object.fromEntries(await p.$$eval('[aria-label="Product"] button', bs => bs.map(b => [b.childNodes[0].textContent.trim(), Number(b.querySelector('em').textContent)])));
  for (const [s, got] of Object.entries(tabs)) ok(got === n(C.filter(c => c.products.includes(SHORT[s]))), tag(`Products tab ${s}`), `${got} vs ${n(C.filter(c => c.products.includes(SHORT[s])))}`);
  await p.locator('[aria-label="Product"] button').first().click(); await p.waitForTimeout(200);
  const wf = await p.locator('.ltbl .lr:not(.th) .lr-name b').allInnerTexts();
  ok(eqSet(wf, C.filter(c => c.products.includes('Workforce')).map(c => c.name)), tag('Products Workforce rows'), `${wf}`);
  // People: each person's client logos include every client where they're owner or CSM (team members can add more)
  await p.goto(U + '#people'); await p.waitForTimeout(600);
  const ppl = await p.$$eval('.ptbl .pr:not(.th)', rs => rs.map(r => ({ name: r.querySelector('.nm .pname, .nm b')?.textContent.trim(), clients: [...r.querySelectorAll('.cmark')].map(m => m.getAttribute('aria-label').replace('Client: ', '')), more: r.querySelector('.cmore')?.getAttribute('aria-label') ?? '' })));
  for (const person of ppl) {
    const must = C.filter(c => c.owner === person.name || c.csm === person.name).map(c => c.name);
    const shown = person.clients.join('|') + '|' + person.more;
    const missing = must.filter(n => !shown.includes(n));
    if (person.clients.length || must.length) ok(missing.length === 0, tag(`People ${person.name} shows their owned/CSM clients`), `missing ${missing}`);
  }
  return C;
}

(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  // Start signed in as a demo editor (skips the landing page) once per tab; signing out later still sticks.
  await p.addInitScript(() => { if (!sessionStorage.getItem('test-init')) { sessionStorage.setItem('test-init', '1'); sessionStorage.setItem('lineup-demo-editor', 'editor@compup.io'); } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(U + '#list'); await p.waitForTimeout(1200);
  await check(p, 'start');

  // Edits on one page, checked everywhere.
  const row = (n) => p.locator('.ltbl .lr:not(.th)', { hasText: n });
  // The Client list's stage picker: tick and untick stages for one client, then Save.
  const pick = async (client, tick = [], untick = [], after) => {
    await row(client).locator('button.sc-btn').click(); await p.waitForSelector('.stage-pick');
    for (const s of [...untick, ...tick]) await p.locator('.stage-pick .sp-tick', { hasText: new RegExp(`^${s}`) }).locator('input').click();
    if (after) await after();
    await p.click('.stage-pick button:has-text("Save")'); await p.waitForTimeout(500);
  };
  // A client's name opens its page; Details there opens the side panel with its form and timeline.
  const details = async () => { await p.waitForTimeout(400); await p.click('.cp-acts button:has-text("Details")'); await p.waitForTimeout(400); };
  await p.goto(U + '#list'); await p.waitForTimeout(600);
  await p.locator('select[aria-label="Health for Cobalt Foods"]').selectOption('risk');
  await pick('Kestrel Bank', ['Cycle live'], ['UAT', 'Integration']);
  await p.locator('button[aria-label^="Go-live date for Kestrel Bank"]').click();
  const gl = p.locator('input[aria-label="Go-live date for Kestrel Bank"]'); await gl.fill(await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; })); await gl.press('Enter');
  const anaya = await p.locator('select[aria-label="CSM for Brightline Retail"] option', { hasText: 'Anaya Sen' }).getAttribute('value');
  await p.locator('select[aria-label="CSM for Brightline Retail"]').selectOption(anaya);
  await row('Helio Pharma').locator('.lr-prods').click(); await p.locator('.pmenu-i', { hasText: 'Sales incentive' }).click(); await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  await check(p, 'after row edits');

  // Client form: owner change + team member; the CSM must appear in the client's Team.
  await p.goto(U + '#list'); await p.waitForTimeout(600); await row('Brightline Retail').locator('.lr-name').click(); await details();
  const teamText = await p.locator('.drawer.on .kv').innerText();
  ok(/team/i.test(teamText), 'client panel has Team', teamText.slice(0,120));
  const avs = await p.locator('.drawer.on .kv .avs').getAttribute('aria-label');
  ok(/Anaya Sen/.test(avs), 'client panel Team includes the CSM', avs);
  await p.selectOption('#f-owner', { label: 'Meera Iyer' }); await p.click('.drawer.on button:has-text("Save changes")'); await p.waitForTimeout(600); await p.keyboard.press('Escape');
  await check(p, 'after form owner change');

  // Add a person: shows on People and in owner/CSM dropdowns.
  await p.goto(U + '#people'); await p.waitForTimeout(500); await p.click('button:has-text("Add person")'); await p.waitForTimeout(300);
  await p.fill('#f-name', 'Test Person'); await p.selectOption('#f-role', 'cs'); await p.click('.drawer.on button:has-text("Add person")'); await p.waitForTimeout(600); await p.keyboard.press('Escape');
  ok(await p.locator('.ptbl .pr', { hasText: 'Test Person' }).count() === 1, 'new person on People', '');
  await p.goto(U + '#list'); await p.waitForTimeout(500);
  ok(await p.locator('select[aria-label="CSM for Vista Motors"] option', { hasText: 'Test Person' }).count() === 1, 'new person in CSM dropdown', '');
  ok(await p.locator('select[aria-label="Implementation owner for Vista Motors"] option', { hasText: 'Test Person' }).count() === 1, 'new person in owner dropdown', '');

  // Move a feature on the board: Overview delivery counts and People building tag follow.
  await p.goto(U + '#features'); await p.waitForTimeout(600);
  // Merged to prod = shipped: the card leaves the board and joins the Shipped tab.
  const shippedTab = p.locator('[aria-label="Features view"] button', { hasText: 'Shipped' }).locator('em');
  const before = await shippedTab.innerText();
  ok(await p.locator('.colh', { hasText: 'On prod' }).count() === 0, 'board has no On prod column', '');
  await p.locator('.tile', { hasText: 'SAML SSO' }).locator('select').selectOption('merged_prod'); await p.waitForTimeout(500);
  const after = await shippedTab.innerText();
  ok(Number(after) === Number(before) + 1, 'shipped feature counted in Shipped', `${before} -> ${after}`);
  ok(await p.locator('.tile', { hasText: 'SAML SSO' }).count() === 0, 'shipped feature leaves the board', '');
  await p.locator('[aria-label="Features view"] button', { hasText: 'Shipped' }).click(); await p.waitForTimeout(200);
  ok(await p.locator('.ship-row', { hasText: 'SAML SSO' }).count() === 1, 'shipped feature listed in Shipped', '');
  await p.goto(U + '#people'); await p.waitForTimeout(500);
  ok(!(await p.locator('.ptbl .pr', { hasText: 'Dev Menon' }).innerText()).includes('SAML SSO'), 'People: shipped feature leaves Building', '');
  await p.goto(U + '#overview'); await p.waitForTimeout(500);
  ok((await p.locator('.card:has(h3:text-is("Features"))').innerText()).includes(`${after}\n`), 'Overview Features card shows new On prod count', '');

  // View only: signed out, nothing on any page can change data; signing in brings the controls back.
  await p.goto(U + '#list'); await p.waitForTimeout(500);
  await p.click('.gnav button:has-text("Sign out")'); await p.waitForTimeout(400);
  ok(await p.locator('.landing').count() === 1, 'sign out shows the landing page', '');
  await p.click('.door-view'); await p.waitForTimeout(500);
  ok(await p.locator('.landing').count() === 0, 'Just looking opens Lineup', '');
  ok(await p.evaluate(() => location.hash) === '#overview', 'Just looking lands on the Overview', await p.evaluate(() => location.hash));
  await p.goto(U + '#list'); await p.waitForTimeout(500);
  ok(await p.locator('button:has-text("Add client")').count() === 0, 'viewer: no Add client', '');
  ok(await p.locator('.ltbl select:not([disabled])').count() === 0, 'viewer: every row control locked', String(await p.locator('.ltbl select:not([disabled])').count()));
  await row('Northwind Logistics').locator('.lr-name').click(); await p.waitForTimeout(400);
  ok(await p.locator('.cp-acts button:has-text("Edit stages")').count() === 0, 'viewer: no Edit stages', '');
  ok(await p.locator('.rc button:has-text("Yes"), .add-item').count() === 0, 'viewer: cannot answer asks or add risks', '');
  await p.locator('.ln-name').first().click(); await p.waitForTimeout(300);
  ok(await p.locator('.drawer.on form, .drawer.on input:not([disabled])').count() === 0, 'viewer: thread panel has no form or inputs', '');
  await p.keyboard.press('Escape'); await details();
  ok(await p.locator('.drawer.on form').count() === 0, 'viewer: client panel has no edit form', '');
  await p.keyboard.press('Escape');
  for (const v of ['features', 'people', 'overview']) { await p.goto(U + '#' + v); await p.waitForTimeout(400);
    ok(await p.locator('main .addbtn, .tile select').count() === 0, `viewer: no edit buttons on ${v}`, ''); }
  await p.goto(U + '#list'); await p.waitForTimeout(500);
  ok(await p.locator('.landing').count() === 0, 'view choice remembered on reload', '');
  await p.click('.gnav button:has-text("Sign in")'); await p.waitForTimeout(300);
  await p.fill('#s-email', 'editor@compup.io'); await p.fill('#s-pass', 'demo');
  await p.click('.land-form button[type=submit]'); await p.waitForTimeout(500);
  ok(await p.locator('.gnav button:has-text("Update")').count() === 1, 'signed back in as editor', '');
  ok(await p.evaluate(() => location.hash) === '#overview', 'signing in lands on the Overview', await p.evaluate(() => location.hash));

  // Products page: each product has its own stage; changing it leaves the client's own stage alone.
  await p.goto(U + '#products'); await p.waitForTimeout(500);
  ok(await p.locator('.ltbl .lr.th', { hasText: 'Products' }).count() === 0, 'Products page has no Products column', '');
  await p.locator('select[aria-label="Stage for Orbit Insurance (Workforce planning)"]').selectOption('uat'); await p.waitForTimeout(400);
  ok(await p.locator('select[aria-label="Stage for Orbit Insurance (Workforce planning)"]').inputValue() === 'uat', 'product stage saved', '');
  await p.goto(U + '#list'); await p.waitForTimeout(500);
  ok(await row('Orbit Insurance').locator('[data-headline]').getAttribute('data-headline') === 'Integration', 'client stage unchanged by product edit', '');

  // Parallel stages: the Client list picks several at once; the client page and Delivery read them.
  await p.goto(U + '#list'); await p.waitForTimeout(500);
  const cellText = async (name) => (await row(name).locator('.sc').innerText()).replace(/\n/g, ' ');
  { const t = await cellText('Northwind Logistics'); ok(/Integration · HRMS/.test(t) && !/\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)|late/.test(t), 'Stages cell lists running stages, without dates', t); }
  await p.locator('.seg button', { hasText: /^Integration/ }).click(); await p.waitForTimeout(200);
  ok(await row('Northwind Logistics').count() === 1, 'stage filter counts a client under every stage it runs', '');
  await p.locator('.seg button', { hasText: /^All/ }).click();
  await pick('Northwind Logistics', ['UAT'], [], async () => { await p.fill('.stage-pick input[aria-label="UAT end"]', '2027-01-20'); });
  ok(/UAT/.test(await cellText('Northwind Logistics')), 'ticked stage shows in the cell', await cellText('Northwind Logistics'));
  await pick('Northwind Logistics', [], [], async () => { await p.fill('.sp-add input', 'Payroll letters'); await p.click('.sp-add button'); });
  await row('Northwind Logistics').locator('.lr-name').click(); await p.waitForTimeout(500);
  ok(/^#client\//.test(await p.evaluate(() => location.hash)), 'client name opens its page', await p.evaluate(() => location.hash));
  const lanes = () => p.locator('.lanes .ln:not(.ln-h):not(.done)');
  const names = async () => (await p.locator('.lanes .ln:not(.ln-h):not(.done) .ln-name').allInnerTexts()).join(' | ');
  ok(await lanes().count() === 6, 'client page shows every running and planned stage', await names());
  ok(/UAT/.test(await names()) && /Payroll letters/.test(await names()), 'stages picked in the list show on the page', await names());
  ok(/Integration · HRMS is 3 days late/.test(await p.locator('.verdict').innerText()), 'verdict names the late stage', await p.locator('.verdict').innerText());
  ok(/^At risk/.test(await p.locator('.verdict .vd-pill').innerText()) || /AT RISK/.test(await p.locator('.verdict .vd-pill').innerText()), 'verdict pill matches the health from stages', '');
  ok(await p.locator('.ln-was-l', { hasText: 'was' }).count() >= 1, 'a moved end date shows its first date', '');
  ok(/Waits for Integration · HRMS/.test(await lanes().filter({ hasText: 'Prod refresh' }).innerText()), 'a stage shows what it waits for', '');
  // weekly note on a stage
  await p.locator('.ln-name', { hasText: 'Integration · HRMS' }).click(); await p.waitForTimeout(300);
  await p.locator('.drawer.on .seg button', { hasText: 'Watch' }).click();
  await p.fill('.drawer.on .up-add textarea', 'Darwinbox shared two of the four fields'); await p.click('.drawer.on .up-add button:has-text("Post")'); await p.waitForTimeout(400);
  ok(await p.locator('.drawer.on .ups li', { hasText: 'Darwinbox shared two' }).count() === 1, 'weekly note posted on the stage', '');
  await p.fill('.drawer.on .ck-add input', 'API fields mapped'); await p.click('.drawer.on .ck-add button'); await p.waitForTimeout(300);
  await p.locator('.drawer.on .ck input').first().check(); await p.waitForTimeout(300);
  ok(/1 of 1 done/i.test(await p.locator('.drawer.on').innerText()), 'checklist item ticks', '');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok(/Darwinbox shared two/.test(await p.locator('.verdict').innerText()), 'latest note shows at the top', '');
  // finish one from its panel: it moves under Done
  await p.locator('.ln-name', { hasText: 'Payroll letters' }).click(); await p.waitForTimeout(300);
  await p.click('.drawer.on button:has-text("Mark done")'); await p.waitForTimeout(500);
  ok(await p.locator('.ln.done', { hasText: 'Payroll letters' }).count() === 1, 'a finished stage moves under Done', '');
  // asks, risks and decisions
  const asks = p.locator('.rc', { hasText: 'Needs your call' });
  await asks.locator('.ask', { hasText: 'Escalate to Darwinbox' }).locator('button:has-text("Yes")').click(); await p.waitForTimeout(400);
  ok(await asks.locator('.ask', { hasText: 'Escalate to Darwinbox' }).count() === 0, 'answered ask leaves Needs your call', '');
  const raid = p.locator('.rc', { hasText: 'Risks and decisions' });
  ok(await raid.locator('li', { hasText: 'Yes: Escalate to Darwinbox' }).count() === 1, 'answered ask shows as a decision', '');
  await raid.locator('.add-item input').fill('Payroll vendor change in January'); await raid.locator('.add-item button:has-text("Add")').click(); await p.waitForTimeout(300);
  ok(await raid.locator('li', { hasText: 'Payroll vendor change' }).count() === 1, 'risk added', '');
  ok(/days? waiting on client/.test(await p.locator('.rc', { hasText: 'Who held it up' }).innerText()), 'who held it up is filled in', '');
  // Delivery: every running stage, worst first
  await p.goto(U + '#delivery'); await p.waitForTimeout(500);
  const atRisk = p.locator('.dv-g', { hasText: 'At risk' });
  ok(await atRisk.locator('tr', { hasText: 'Orbit Insurance' }).filter({ hasText: 'days late' }).count() === 1, 'Delivery: late stage is at risk', '');
  await p.locator('.dv-tile.stale').click(); await p.waitForTimeout(200);
  ok(await p.locator('.dv-tbl tbody tr', { hasText: 'Orbit Insurance' }).count() === 1 && await p.locator('.dv-tbl tbody tr', { hasText: 'Cobalt Foods' }).count() === 0, 'Delivery: stale-note filter', '');
  await p.locator('.dv-bar .seg button', { hasText: 'Owner' }).click(); await p.waitForTimeout(200);
  ok(await p.locator('.dv-g h3', { hasText: 'Vikram Rao' }).count() === 1, 'Delivery: group by owner', '');
  // Products page reads a product's stage
  await p.goto(U + '#products'); await p.waitForTimeout(500);
  ok(await p.locator('select[aria-label="Stage for Northwind Logistics (Workforce planning)"]').inputValue() === 'prod_refresh', 'Products page reads the product thread', '');

  // Stages per product: picked in the stage picker, one chip per stage listing its products, never the same stage twice.
  await p.goto(U + '#list'); await p.waitForTimeout(500);
  await row('Lumen Telecom').locator('button.sc-btn').click(); await p.waitForSelector('.stage-pick');
  const liveRow = p.locator('.stage-pick .sp-row', { hasText: 'Cycle live' }).first();
  ok(await liveRow.locator('select').first().inputValue() === 'compensation', 'picker reads a typed "Appraisal" label as the product', await liveRow.locator('select').first().inputValue());
  await liveRow.locator('.sp-more').click(); await liveRow.locator('select').nth(1).selectOption('performance_moderation');
  await p.click('.stage-pick button:has-text("Save")'); await p.waitForTimeout(600);
  ok(/Cycle live · Appraisal, Moderation/.test(await cellText('Lumen Telecom')), 'one chip per stage lists its products', await cellText('Lumen Telecom'));
  await row('Lumen Telecom').locator('button.sc-btn').click(); await p.waitForSelector('.stage-pick');
  await liveRow.locator('.sp-more').click(); await p.waitForTimeout(100);
  ok(await p.locator('.stage-pick .sp-clash').count() === 1 && await p.locator('.stage-pick button:has-text("Save")').isDisabled(), 'whole client + a product on the same stage is refused', '');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.goto(U + '#products'); await p.waitForTimeout(500);
  await p.locator('[aria-label="Product"] button', { hasText: 'Sales incentive' }).click(); await p.waitForTimeout(200);
  await p.locator('select[aria-label="Health for Brightline Retail (Sales incentive)"]').selectOption('risk'); await p.waitForTimeout(600);
  await p.goto(U + '#list'); await p.waitForTimeout(500);
  { const t = await cellText('Brightline Retail'); ok(/^Integration · Incentive/.test(t) && !/Integration Integration/.test(t), "a product's first edit takes over the whole-client stage", t); }
  await check(p, 'after product stages');

  // Delete a client: gone from every page.
  await p.goto(U + '#list'); await p.waitForTimeout(500); await row('Vista Motors').locator('.lr-name').click(); await details();
  await p.click('.drawer.on button:has-text("Delete")'); await p.waitForTimeout(300);
  const confirm = p.locator('.drawer.on .confirm button', { hasText: /yes, delete/i }); if (await confirm.count()) await confirm.first().click(); await p.waitForTimeout(600);
  await p.keyboard.press('Escape');
  
  await p.waitForTimeout(3500); // let the "deleted" toast go
  for (const v of ['list', 'products', 'overview', 'people']) { await p.goto(U + '#' + v); await p.waitForTimeout(400); const t = await p.evaluate(() => document.querySelector('main')?.innerText ?? document.body.innerText); const i = t.indexOf('Vista Motors'); ok(i < 0, `deleted client gone from ${v}`, i >= 0 ? t.slice(Math.max(0, i - 80), i + 40).replace(/\n/g, ' | ') : ''); }
  await check(p, 'after delete');

  console.log(fails.length ? 'FAILS:\n' + fails.join('\n') : 'ALL CROSS-PAGE CHECKS PASS');
  console.log('errors', errs); await b.close();
})();
