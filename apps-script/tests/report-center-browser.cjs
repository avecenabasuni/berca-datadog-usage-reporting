const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.REPORT_CENTER_PLAYWRIGHT || 'playwright');

const html = fs.readFileSync(path.join(__dirname, '../src/ReportCenter.html'), 'utf8');
const output = path.resolve(process.env.REPORT_CENTER_SCREENSHOTS || 'output/report-center-implementation');
fs.mkdirSync(output, { recursive: true });

function installFixture() {
  const names = [
    'PT Arunika Mineral Resources', 'PT Meranti Energy and Infrastructure Services',
    'PT Seraya Digital Networks', 'PT Lintang Retail Group', 'PT Sagara Port and Logistics Indonesia',
    'PT Tanjung Cipta Manufacturing', 'PT Senja Data Services',
  ];
  const contacts = ['Rina Sales', '', 'Tio Pratama', 'Nadine Putri', 'Rina Sales', 'Tio Pratama', 'Nadine Putri'];
  const customers = names.map((name, i) => ({
    name, scope: 'scope-' + i, pic: contacts[i],
    email: contacts[i] ? contacts[i].toLowerCase().replace(' ', '.') + '@example.test' : '',
    enabled: Boolean(contacts[i]),
  }));
  function attempt(index, revision, mode, event, time) {
    return { name:names[index], attempt:'attempt-' + index, month:'2026-11', revision, mode, event,
      time:'2026-12-09T02:' + time + ':00Z', recipient:'operator@example.test' };
  }
  const activity = [
    attempt(0,2,'SIMULATION','Simulated','17'), attempt(0,2,'SIMULATION','Sending','16'),
    attempt(3,3,'PILOT','Submitted','12'), attempt(2,1,'PILOT','Unconfirmed','55'),
    attempt(5,1,'PRODUCTION','Confirmed sent','32'), attempt(4,2,'SIMULATION','Unconfirmed','29'),
  ];
  const reports = names.map((name, i) => ({
    scope:'scope-' + i, name, month:'2026-11', revision:[2,1,1,3,2,1,1][i], deckId:'deck-' + i,
    slides:'https://docs.google.com/presentation/d/deck-' + i + '/edit', mappingReady:i !== 1,
    distribution:i === 3 ? [attempt(3,3,'SIMULATION','Simulated','17')] : [],
    quality:{ blocks:i === 1 ? ['Billing totals are incomplete. Verify them before approving.'] : [],
      warnings:i === 0 ? ['Billing totals are complete. Supplementary usage is unavailable.'] : [] },
  }));
  reports.push({ ...reports[0], month:'2026-10', deckId:'october', revision:1, quality:{ blocks:[], warnings:[] } });
  window.fixture = {
    reports, customers, activity, mode:'SIMULATION', empty:false, hold:'', error:{},
    submissions:[], gmailSends:[], reconciliations:[], exports:[], saves:[], pending:null,
    manifestCalls:[], slideCalls:[], emailCalls:[], slideVersions:{},
    release() { const next = this.pending; this.pending = null; this.hold = ''; next(); },
  };
  let success, failure;
  window.google = { script:{ run:new Proxy({}, { get(_,method) {
    if (method === window.fixture.missingRpc) return undefined;
    if (method === 'withSuccessHandler') return callback => { success = callback; return google.script.run; };
    if (method === 'withFailureHandler') return callback => { failure = callback; return google.script.run; };
    return (...args) => {
      const ok = success;
      const fail = failure;
      const respond = () => {
        const f = window.fixture;
        if (f.error[method]) return fail({message:f.error[method]});
        if (method === 'readReportCenterPreview' && f.pdf) return ok(f.pdf.bytes);
        if (method === 'loadReportCenterPdfRuntime' && f.pdf) return ok(f.pdf.runtime);
        if (method === 'getReportCenterSlideManifest') {
          f.manifestCalls.push(args[2]);
          if(args[3]) f.coverRequests=(f.coverRequests || 0)+1;
          const report=reports.find(item=>item.deckId===args[2]);
          if(!report)return fail({message:'Select the current report revision.'});
          return ok({ key:report.deckId+':'+(f.slideVersions[report.deckId] || 1),count:14,revision:report.revision,firstImage:args[3] && !f.legacyManifest ? f.slideImage : undefined });
        }
        if (method === 'readReportCenterSlide') {
          f.slideCalls.push(args);
          if(args[5]==='LARGE' && f.transientIndex===args[4]){
            delete f.transientIndex;
            f.failedAt=performance.now();
            return fail({message:'Slide temporarily unavailable.'});
          }
          if(args[3]!==args[2]+':'+(f.slideVersions[args[2]] || 1))return fail({message:'Slides changed. Refresh Slides.'});
          return ok(f.slideImage);
        }
        if (method === 'prepareReportCenterEmail') {
          f.emailCalls.push(args);
          const item=reports.find(report=>report.deckId===args[2]);
          if(args[3]!==args[2]+':'+(f.slideVersions[args[2]] || 1))return fail({message:'Slides changed. Refresh Slides.'});
          const mappedRecipient=customers.find(customer=>customer.scope===item.scope).email;
          return ok({recipient:f.mode==='PRODUCTION'?mappedRecipient:'operator@example.test',mappedRecipient,
            subject:'Datadog Monthly Usage Report – '+item.name,body:'Hi Rina,\n\nPlease review the synthetic monthly report.\n\nThanks!'});
        }
        if (method === 'loadReportCenter') return ok(structuredClone({
          reports:f.empty ? [] : reports, customers:f.empty ? [] : customers, activity:f.empty ? [] : activity, mode:f.mode,
          gmailUrl:f.gmailUnavailable?'':'https://mail.google.com/mail/?authuser=operator%40example.test#drafts',
        }));
        if (method === 'createReportCenterPreview') {
          f.exports.push(args);
          if(args[3] && args[3]!==args[2]+':'+(f.slideVersions[args[2]] || 1))return fail({message:'Slides changed. Refresh Slides.'});
          const report = reports.find(item => item.deckId === args[2]);
          const customer = customers.find(item => item.scope === report.scope);
          const month = report.month === '2026-11' ? 'November 2026' : 'October 2026';
          return ok({
            token:'fixture-' + report.deckId + (args[4]?':repeat':''),
            ...(args[4]?{simulationAfter:args[4]}:{}),
            filename:(customer.shortName || report.name) + ' - Datadog Usage - ' +
              month.replace('November','Nov').replace('October','Oct') + '.pdf',
            pdfUrl:'https://drive.google.com/file/d/mock-' + report.deckId + '/view',
            inlineAvailable:f.pdf?.inlineAvailable, sha256:f.pdf?.sha256,
            recipient:f.mode === 'PRODUCTION' ? customer.email : 'operator@example.test', mappedRecipient:customer.email,
            sender:'operator@example.test', savedRouting:f.savedRouting,
            reference:f.mode === 'PILOT' ? 'Pilot reference: fixture' : '',
            subject:'Datadog Monthly Usage Report – ' + report.name + ' | ' + month,
            body:'Hi Rina,\n\nAku share monthly usage report Datadog untuk ' + report.name + ' periode ' + month +
              ' ya. Boleh dibantu forward ke customernya?\n\nKalau ada yang mau didiskusikan dari hasil report-nya, nanti kita bisa arrange sesi bareng customer.\n\nThanks ya!',
          });
        }
        if (method === 'saveReportCenterCustomer') {
          if (args[1].email && !args[1].email.endsWith('@example.test')) return fail({message:'Use one email from an allowed internal domain.'});
          f.saves.push(args);
          Object.assign(customers.find(customer => customer.scope === args[0]),args[1]);
          return ok(true);
        }
        if (method === 'approveReportCenterPreview') {
          f.submissions.push(args);
          const [previewToken,repeat] = args[0].split(':');
          const report = reports.find(item => 'fixture-' + item.deckId === previewToken);
          const index = names.indexOf(report.name);
          const recipient = customers.find(customer=>customer.scope===report.scope).email;
          if(f.mode==='PRODUCTION' && args[3]!==recipient)return fail({message:'The reviewed recipient does not match the Sales PIC. Export again.'});
          const event = f.mode === 'SIMULATION' ? 'Simulated' : 'Submitted';
          const row = { ...attempt(index,report.revision,f.mode,event,repeat?'20':'19'), attempt:'recorded-' + report.deckId + (repeat?'-repeat':''),
            recipient:f.mode==='PRODUCTION'?recipient:'operator@example.test',
            ...(f.mode==='PRODUCTION'?{archive:{status:'failed'}}:{}) };
          activity.unshift(row);
          report.distribution.push(row);
          return ok({ event, attempt:row.attempt, archive:row.archive });
        }
        if (method === 'retryReportCenterArchive') {
          const row = activity.find(item=>item.attempt===args[0] && item.mode==='PRODUCTION');
          if (!row) return fail({message:'Only a submitted production report can be archived.'});
          row.archive={status:'saved',fileId:'fixture-final-pdf'};
          return ok(row.archive);
        }
        if (method === 'sendReportCenterEmail') {
          if (f.mode !== 'PRODUCTION') return fail({message:'Gmail drafts are disabled in this mode.'});
          const report = reports.find(item => 'fixture-' + item.deckId === args[0]);
          const row = { ...attempt(names.indexOf(report.name),report.revision,f.mode,'Gmail submitted','22'),
            attempt:'gmail-'+report.deckId, recipient:args[3], direct:true, gmailReference:'RCsynthetic', attachment:'Final report.pdf' };
          f.gmailSends.push(args);
          if(args[5]) f.savedRouting=args[4];
          report.distribution.push(row);
          activity.unshift(row);
          return ok({attempt:row.attempt,event:row.event});
        }
        if (method === 'verifyReportCenterGmailDelivery' || method === 'reconcileReportCenterGmail') {
          const manual=method === 'verifyReportCenterGmailDelivery';
          if (!manual) f.gmailReconciliations=(f.gmailReconciliations || 0)+1;
          const row = activity.find(item=>item.gmailReference && (!manual || item.attempt===args[0]));
          if (!row || !f.gmailSent || row.event==='Confirmed sent') return ok(manual?{verified:false}:{checked:0});
          const archive = {status:'saved',fileId:'gmail-final-pdf'};
          const sent={...row,event:'Confirmed sent',time:'2026-12-09T02:23:00Z',cc:['colleague@example.test'],archive};
          activity.unshift(sent);
          reports.find(report=>row.attempt==='gmail-'+report.deckId)?.distribution.push(sent);
          return ok(manual?{verified:true,archive}:{checked:1});
        }
        if (method === 'reconcileReportCenterAttempt') {
          const previous = activity.find(row => row.attempt === args[0]);
          if (!previous || (previous.mode === 'SIMULATION' && args[1])) return fail({message:'Invalid reconciliation.'});
          f.reconciliations.push(args);
          activity.unshift({...previous,event:args[1] ? 'Confirmed sent' : 'Confirmed not sent'});
          return ok(true);
        }
        return fail({message:'Unexpected fixture operation: ' + method});
      };
      if (window.fixture.hold === method && (!window.fixture.holdDeck || window.fixture.holdDeck===args[2])) window.fixture.pending = respond;
      else setTimeout(respond,50);
    };
  }}) }};
}

const bridge = '<script>(' + installFixture.toString() + ')();</script>';
const mockPage = html.replace('<script>',bridge + '<script>');
const selectReport = (page,name) => page.locator('.queue-row').filter({hasText:name}).click();
const nav = (page,name) => page.getByRole('navigation').getByRole('button',{name,exact:true});
const approve = page => page.getByRole('button',{name:'Approve & simulate'});
const exportPdf = page => page.locator('#export');
const active = async page => page.evaluate(() => document.activeElement.id);

async function capture(page,name) {
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0,0);
  await page.screenshot({path:path.join(output,name + '.png'),animations:'disabled'});
}
async function checkBounds(page, targets) {
  for (const [selector, expected] of Object.entries(targets)) {
    const box = await page.locator(selector).boundingBox();
    assert(box,selector + ' is visible');
    for (const [dimension, [value,tolerance]] of Object.entries(expected)) {
      assert(Math.abs(box[dimension] - value) <= tolerance,
        selector + ' ' + dimension + ' ' + box[dimension] + ' differs from FigCraft ' + value);
    }
  }
}
async function openPdf(page) {
  const link = page.locator('#pdf');
  await link.waitFor();
  assert.equal(await link.getAttribute('target'),'_blank');
  assert.match(await link.getAttribute('href'),/^https:\/\/drive\.google\.com\/file\/d\/mock-/);
  await link.evaluate(el => el.addEventListener('click',event => event.preventDefault(),{once:true}));
  await link.click();
}
async function noOverflow(page) {
  const overflow = await page.evaluate(() => {
    if (document.documentElement.scrollWidth <= innerWidth + 1) return null;
    const outside = [...document.querySelectorAll('body *')].filter(node => node.getBoundingClientRect().right > innerWidth + 1);
    return { width:innerWidth, scrollWidth:document.documentElement.scrollWidth,
      elements:outside.slice(0,8).map(node => [node.id || node.className, Math.round(node.getBoundingClientRect().right)]) };
  });
  assert.equal(overflow,null,JSON.stringify(overflow));
}
async function load(page,settings) {
  await page.setContent(mockPage);
  await page.locator('.queue-row').first().waitFor();
  if (settings) await page.evaluate(settings);
  assert(await page.evaluate(() => [...document.fonts].some(font => font.family === 'Inter' && font.status === 'loaded')));
}

async function run() {
  const browser = await chromium.launch({executablePath:process.env.REPORT_CENTER_CHROME || undefined});
  try {
    for (const [name,width,height] of [['desktop',1440,944],['laptop',1280,800],['tablet',768,1024],
      ['mobile',390,844],['compact',320,760]]) {
      const mobile = width <= 900;
      const recording = process.env.REPORT_CENTER_RECORD_VIDEO && name === 'mobile';
      const context = await browser.newContext({
        viewport:{width,height}, ...(recording ? {recordVideo:{dir:output,size:{width,height}}} : {}),
      });
      await context.route(/^https?:/,route => route.abort());
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror',error => errors.push(error.message));
      await load(page);
      await noOverflow(page);
      await page.keyboard.press('Tab');
      assert.equal(await page.locator('.skip').evaluate(node => document.activeElement === node),true);
      assert.equal(await page.locator('.skip').evaluate(node => node.matches(':focus-visible')),true);
      await page.keyboard.press('Enter');
      assert.equal(await active(page),'main');
      assert.match(await page.locator('#mode-label').textContent(),/Simulation/);
      if (name === 'desktop' || name === 'mobile') {
        await nav(page,'Customers').click();
        if (mobile) await page.locator('#customer-rows button').first().click();
        await capture(page,'customers-' + name);
        await nav(page,'Activity').click();
        await capture(page,'activity-' + name);
        await nav(page,'Reports').click();
      }
      assert.equal(await page.locator('.queue-row').count(),7);
      const search = page.getByRole('searchbox',{name:'Search reports by customer'});
      await search.fill('missing customer');
      await page.getByText('No matches',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Clear search',exact:true}).click();
      assert.equal(await active(page),'report-search');
      await page.locator('#period').selectOption('2026-10');
      assert.equal(await page.locator('.queue-row').count(),1);
      await page.locator('#period').selectOption('2026-11');
      const first = page.locator('.queue-row').first();
      if (!mobile) {
        const second = page.locator('.queue-row').nth(1);
        await second.hover();
        await page.waitForFunction(() => getComputedStyle(document.querySelectorAll('.queue-row')[1]).backgroundColor === 'rgb(239, 239, 236)');
        await page.mouse.down();
        assert.equal(await second.evaluate(node => node.matches(':active')),true);
        await page.mouse.move(0,0);
        await page.mouse.up();
        assert.equal(await page.locator('.queue-row[aria-pressed=true]').count(),1);
      }
      await first.click();
      await page.getByRole('heading',{name:'PT Arunika Mineral Resources',exact:true}).waitFor();
      assert.match(await page.locator('#slides').getAttribute('href'),/^https:\/\/docs\.google\.com\/presentation/);
      await page.evaluate(() => { fixture.hold = 'createReportCenterPreview'; });
      await exportPdf(page).click();
      await page.getByRole('button',{name:'Exporting…',exact:true}).waitFor();
      assert(await exportPdf(page).isDisabled());
      if (name === 'mobile') await capture(page,'mobile-exporting');
      await page.waitForFunction(() => Boolean(fixture.pending));
      await page.evaluate(() => fixture.release());
      await page.getByText('Ready to open',{exact:true}).waitFor();
      assert(await approve(page).isDisabled());
      await openPdf(page);
      await page.getByText('Opened for review',{exact:true}).waitFor();
      assert.equal(await approve(page).isDisabled(),false);
      assert.equal(await page.locator('#recipient').textContent(),'operator@example.test');
      assert.equal(await page.locator('#mapped-recipient').textContent(),'rina.sales@example.test');
      assert.match(await page.locator('#attachment').textContent(),/Datadog Usage - Nov 2026\.pdf$/);
      assert.equal(await exportPdf(page).textContent(),'Re-export');
      await noOverflow(page);
      if (name === 'desktop') {
        await checkBounds(page, {
          '.app-header':{height:[62,1]}, '.queue':{width:[318,2]}, '#record-title':{x:[401,3],y:[105,6]},
          '#file':{x:[401,3],y:[272,7],width:[944,2]}, '.composer':{y:[380,8]},
          '#approve':{x:[1154,4],y:[748,14],width:[191,1],height:[44,1]},
        });
        await capture(page,'reports-desktop');
      }
      if (mobile) {
        assert.equal(await approve(page).evaluate(node => Math.round(node.getBoundingClientRect().width)),Math.min(width,650) - 36);
        await approve(page).scrollIntoViewIfNeeded();
        assert(await page.evaluate(() => scrollY > 0));
        const fixed = page.getByRole('navigation');
        assert.equal(Math.round((await fixed.boundingBox()).y + (await fixed.boundingBox()).height),height);
      }
      await page.getByRole('button',{name:'Hide email draft'}).click();
      assert(await approve(page).isDisabled());
      await page.getByRole('button',{name:'Show email draft'}).click();
      await page.getByRole('button',{name:'Edit',exact:true}).click();
      assert.equal(await active(page),'subject');
      await page.getByRole('textbox',{name:'Message',exact:true}).fill('A saved draft for the customer.');
      await nav(page,'Customers').click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('button',{name:'Keep editing'}).click();
      assert.equal(await page.getByRole('textbox',{name:'Message',exact:true}).inputValue(),'A saved draft for the customer.');
      assert(await approve(page).isDisabled());
      await page.getByRole('button',{name:'Done',exact:true}).click();
      await page.getByText('A saved draft for the customer.',{exact:true}).waitFor();
      await page.evaluate(() => { fixture.error.approveReportCenterPreview = 'Slides changed. Export again.'; });
      await approve(page).click();
      await page.getByText('Stale preview',{exact:true}).waitFor();
      assert.equal(await page.locator('#pdf').count(),1);
      assert(await page.locator('#pdf').isHidden());
      await page.evaluate(() => { fixture.error.approveReportCenterPreview = ''; });
      await exportPdf(page).click();
      await openPdf(page);
      await page.getByText('A saved draft for the customer.',{exact:true}).waitFor();
      await page.evaluate(() => { fixture.hold = 'approveReportCenterPreview'; });
      await approve(page).click();
      await page.getByRole('button',{name:'Approving…',exact:true}).waitFor();
      assert(await page.locator('#approve').isDisabled());
      await page.waitForFunction(() => Boolean(fixture.pending));
      await page.evaluate(() => fixture.release());
      await page.getByRole('heading',{name:'PT Meranti Energy and Infrastructure Services',exact:true}).waitFor();
      await page.waitForFunction(() => !document.querySelector('#reports').hasAttribute('aria-busy'));
      assert.equal(await page.locator('#report-state').textContent(),'Blocked');
      assert.equal(await page.evaluate(() => fixture.submissions.length),1);
      assert.equal(await page.evaluate(() => fixture.submissions[0][2]),'A saved draft for the customer.');
      if (name === 'mobile') await capture(page,'mobile-next-blocked');
      if (mobile) await page.getByRole('button',{name:'Review queue',exact:true}).click();
      await selectReport(page,'PT Arunika Mineral Resources');
      await exportPdf(page).click();
      await openPdf(page);
      assert(await page.locator('#approve').isHidden());
      assert(await page.locator('#view-attempt').isVisible());
      await page.locator('#view-attempt').click();
      await page.getByRole('heading',{name:'Attempt details'}).waitFor();
      assert.match(await page.locator('#attempt-content').textContent(),/operator@example.test/);
      if (mobile) await page.locator('#activity-back').click();
      await page.getByLabel('Filter by mode').selectOption('PILOT');
      assert.equal(await page.locator('#events tr').count(),2);
      await page.locator('#events button').filter({hasText:'PT Lintang Retail Group'}).click();
      await page.getByText(/Inbox delivery is unverified/).waitFor();
      if (mobile) await page.locator('#activity-back').click();
      await page.locator('#events button').filter({hasText:'PT Seraya Digital Networks'}).click();
      assert.deepEqual(await page.getByLabel('Reconciliation outcome').locator('option').allTextContents(),
        ['Select confirmed outcome','Confirmed not sent','Confirmed sent']);
      await page.getByLabel('Reconciliation outcome').selectOption('false');
      await page.getByLabel('Evidence for reconciliation').fill('Mock audit confirmed no transmission.');
      await page.getByRole('button',{name:'Record outcome',exact:true}).click();
      await page.getByText('Reconciliation recorded.',{exact:true}).waitFor();
      assert.equal(await page.evaluate(() => fixture.reconciliations.length),1);
      if (mobile) await page.locator('#activity-back').click();
      await page.getByLabel('Filter by mode').selectOption('SIMULATION');
      await page.locator('#events button').filter({hasText:'PT Sagara Port'}).click();
      assert.deepEqual(await page.getByLabel('Reconciliation outcome').locator('option').allTextContents(),
        ['Select confirmed outcome','Confirmed not sent']);
      if (mobile) await page.locator('#activity-back').click();
      await page.getByLabel('Filter by mode').selectOption('');
      if (name === 'desktop' || name === 'mobile') await capture(page,'activity-' + name + '-reconciled');
      await nav(page,'Customers').click();
      if (mobile && await page.locator('#customer-rows button').first().isVisible()) {
        await page.locator('#customer-rows button').first().click();
      }
      const email = page.getByRole('textbox',{name:'Email',exact:true});
      assert.equal(await email.inputValue(),'rina.sales@example.test');
      await email.fill('rina@external.test');
      await page.getByRole('button',{name:'Save mapping',exact:true}).click();
      await page.getByText('Use one email from an allowed internal domain.').waitFor();
      assert.equal(await active(page),'email-address');
      await email.fill('rina.updated@example.test');
      await page.evaluate(() => { fixture.hold = 'saveReportCenterCustomer'; });
      await page.getByRole('button',{name:'Save mapping',exact:true}).click();
      assert(await page.getByRole('button',{name:'Saving…',exact:true}).isDisabled());
      await page.waitForFunction(() => Boolean(fixture.pending));
      await page.evaluate(() => fixture.release());
      await page.getByText('Saved',{exact:true}).waitFor();
      assert.equal(await page.evaluate(() => fixture.saves.length),1);
      if (name === 'desktop' || name === 'mobile') await capture(page,'customers-' + name + '-saved');
      if (name === 'mobile') {
        await email.focus();
        const keyboard = await page.evaluate(() => {
          if (!window.visualViewport) return null;
          Object.defineProperty(window.visualViewport,'height',{value:420,configurable:true});
          window.visualViewport.dispatchEvent(new Event('resize'));
          return document.documentElement.classList.contains('keyboard-open');
        });
        assert.equal(keyboard,true);
        assert(await page.getByRole('navigation').isHidden());
        await page.evaluate(() => { delete window.visualViewport.height; window.visualViewport.dispatchEvent(new Event('resize')); });
        assert(await page.getByRole('navigation').isVisible());
      }
      await noOverflow(page);
      assert.deepEqual(errors,[]);
      await context.close();
      if (recording) fs.renameSync(await page.video().path(),path.join(output,'mobile-review.webm'));
      console.log(name + ': UI, workflow, and overflow checks passed.');
    }

    const context = await browser.newContext({viewport:{width:390,height:1162},reducedMotion:'reduce'});
    await context.route(/^https?:/,route => route.abort());
    const page = await context.newPage();
    await load(page);
    await selectReport(page,'PT Arunika Mineral Resources');
    assert.equal(await page.locator('#record').evaluate(el => getComputedStyle(el).animationName),'none');
    await page.evaluate(() => { fixture.error.createReportCenterPreview = 'The PDF service is unavailable.'; });
    await exportPdf(page).click();
    await page.getByText('The PDF service is unavailable.').waitFor();
    await page.evaluate(() => { fixture.error.createReportCenterPreview = ''; });
    await exportPdf(page).click();
    await openPdf(page);
    await page.evaluate(() => window.scrollTo(0,0));
    await checkBounds(page, {
      '.app-header':{height:[56,1]}, '#record-title':{x:[18,1],y:[119,8]},
      '#file':{x:[18,1],y:[345,9],width:[354,1]}, '.composer':{y:[514,10]},
      '#approve':{x:[18,1],width:[354,1],height:[44,1]},
    });
    await capture(page,'reports-mobile');
    await page.evaluate(() => { fixture.error.approveReportCenterPreview = 'This report already has a completed or unresolved distribution attempt.'; });
    await approve(page).click();
    await page.getByText('An attempt already exists. Check Activity before continuing.').waitFor();
    assert(await page.locator('#approve').isHidden());
    await page.evaluate(async () => { fixture.empty = true; await load(); });
    await page.getByText('No reports available',{exact:true}).waitFor();
    assert(await exportPdf(page).isHidden());
    await page.evaluate(async () => { fixture.empty = false; fixture.mode = 'PILOT'; await load(); });
    await page.locator('#period').selectOption('2026-11');
    await selectReport(page,'PT Arunika Mineral Resources');
    await exportPdf(page).click();
    await openPdf(page);
    await page.getByText('Pilot reference: fixture',{exact:true}).waitFor();
    assert(await page.getByRole('button',{name:'Approve & send test',exact:true}).isEnabled());
    await page.evaluate(() => {
      fixture.error.createReportCenterPreview = 'Select the current report revision.';
      Object.assign(fixture.reports[0],{deckId:'replacement',revision:3,
        slides:'https://docs.google.com/presentation/d/replacement/edit'});
    });
    await exportPdf(page).click();
    await page.getByText('Review the current revision, then export a fresh PDF.').waitFor();
    assert.equal(await page.locator('#report-revision').textContent(),'Revision 3');
    assert(await page.locator('#pdf').isHidden());
    await page.evaluate(() => { fixture.error.createReportCenterPreview = ''; });
    await page.evaluate(async () => { fixture.mode = 'PRODUCTION'; await load(); });
    await exportPdf(page).click();
    await openPdf(page);
    assert(await page.getByRole('button',{name:'Production locked',exact:true}).isDisabled());
    await noOverflow(page);
    await context.close();
    console.log('Reduced motion, export failure, server duplicate rejection, empty data, PILOT, and PRODUCTION lock passed.');

    const geometry = await browser.newContext({viewport:{width:1920,height:850}});
    await geometry.route(/^https?:/,route => route.abort());
    const stress = await geometry.newPage();
    await load(stress,async () => {
      const long = fixture.reports[0];
      long.name = 'PT Meranti Energy and Infrastructure Services Indonesia ' +
        'Division of Enterprise Observability and Regional Account Operations';
      fixture.customers[0].name = long.name;
      fixture.customers[0].email = 'sales-distribution-operations-berca-regional-account@example.test';
      for (let index=0; index<70; index++) {
        fixture.reports.push({ ...fixture.reports[2], deckId:'stress-' + index, name:'Synthetic report ' + index });
      }
      await window.load();
    });
    const longReport = stress.locator('.queue-row').first();
    await longReport.press('Enter');
    assert.equal(await active(stress),'record-title');
    await stress.waitForFunction(() => document.getElementById('record').classList.contains('entering'));
    assert.equal(await stress.locator('#record').evaluate(node => getComputedStyle(node).animationDuration),'0.2s');
    await stress.locator('.queue').evaluate(node => { node.scrollTop = 240; });
    assert(await stress.locator('.queue').evaluate(node => node.scrollTop > 0));
    assert.equal(await stress.locator('main').evaluate(node => node.getBoundingClientRect().top),62);
    await exportPdf(stress).click();
    await openPdf(stress);
    for (const width of [1920,1024,430,390,375,320]) {
      await stress.setViewportSize({width,height:844});
      if (width <= 900 && await stress.locator('#record').isHidden()) await longReport.click();
      await noOverflow(stress);
      assert(await stress.locator('#filename').isVisible());
      if (width === 390) {
        await stress.evaluate(() => window.scrollTo(0,0));
        await capture(stress,'mobile-long-content');
      }
    }
    await geometry.close();
    console.log('Geometry: nine widths, keyboard selection, motion, independently scrolling queue, long content, and FigCraft anchors passed.');
  } finally {
    await browser.close();
  }
}

if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { mockPage, installFixture };
