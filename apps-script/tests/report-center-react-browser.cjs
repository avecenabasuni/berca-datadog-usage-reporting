const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium,webkit,devices}=require(process.env.REPORT_CENTER_PLAYWRIGHT || 'playwright');
const {installFixture}=require('./report-center-browser.cjs');
const {createFixture}=require('./pdf-fixture.cjs');
const artifact=fs.readFileSync(path.join(__dirname,'../ReportCenterReact.html'),'utf8');
const runtimeHtml=fs.readFileSync(path.join(__dirname,'../src/ReportCenterPdfRuntime.html'),'utf8');
const pack=JSON.parse(/<script type="application\/json">([\s\S]*?)<\/script>/.exec(runtimeHtml)[1]);
const runtime={version:pack.version,main:pack.main.join(''),worker:pack.worker.join('')};
const bytes=createFixture(24,275,true);
const pdf={ bytes:bytes.toString('base64'),sha256:createHash('sha256').update(bytes).digest('base64url'),runtime,inlineAvailable:true };
const slideImage=fs.readFileSync(path.join(__dirname,'fixtures/report-center-synthetic-slide.png')).toString('base64');
const output=path.resolve(process.env.REPORT_CENTER_UI_OUTPUT || 'output/report-center-slide-first');
fs.mkdirSync(output,{recursive:true});
const body='Hi Rina,\n\nAku share laporan penggunaan Datadog untuk November 2026. Boleh dibantu forward ke customernya?\n\nThanks ya!'+('\n\nPlease check the host counts against the attached monthly review before forwarding.').repeat(18);

async function verify(){
 const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','text/html; charset=utf-8');
  const url=new URL(req.url,'http://127.0.0.1');
  const mode=url.searchParams.get('mode') || 'SIMULATION';
  if(url.pathname==='/app'){
   const injected='<script>('+installFixture.toString()+')();fixture.mode='+JSON.stringify(mode)+';fixture.slideImage='+JSON.stringify(slideImage)+';'+
    (url.searchParams.has('slow')?'fixture.hold="loadReportCenter";':'')+
    (url.searchParams.has('cleanPilot')?'fixture.activity.splice(0);':'')+
    (url.searchParams.has('denied')?'fixture.error.loadReportCenter="Report Center access denied.";':'')+
    (url.searchParams.has('gmailUnavailable')?'fixture.gmailUnavailable=true;':'')+
    (url.searchParams.has('legacy')?'fixture.missingRpc="getReportCenterSlideManifest";':'')+'</script>';
   return res.end(artifact.replace('<head>','<head>'+injected));
  }
  res.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}iframe{display:block;width:100%;height:100dvh;border:0}</style>'+
   '<iframe title="Apps Script surrogate" sandbox="allow-same-origin allow-scripts allow-forms allow-modals allow-popups" src="/app?mode='+encodeURIComponent(mode)+(url.searchParams.has('slow')?'&amp;slow=1':'')+(url.searchParams.has('cleanPilot')?'&amp;cleanPilot=1':'')+(url.searchParams.has('denied')?'&amp;denied=1':'')+(url.searchParams.has('gmailUnavailable')?'&amp;gmailUnavailable=1':'')+(url.searchParams.has('legacy')?'&amp;legacy=1':'')+'"></iframe>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try {
  const matrix=[['desktop',chromium,{viewport:{width:1440,height:960}},process.env.REPORT_CENTER_CHROME],['iphone',webkit,devices['iPhone 13']]];
  for(const [name,engine,options,executablePath] of matrix) {
   const browser=await engine.launch({executablePath});
   const recording=process.env.REPORT_CENTER_RECORD_VIDEO==='1';
   const context=await browser.newContext({...options,...(recording?{recordVideo:{dir:output,size:options.viewport}}:{})});
   const external=[];
   await context.route(/^https?:/,route=>{
    if(route.request().url().startsWith(origin+'/'))return route.continue();
    if(/^https:\/\/docs\.google\.com\/presentation\/d\/[\w-]+\/preview$/.test(route.request().url()))
      return route.fulfill({contentType:'text/html',body:'<title>Private viewer fixture</title>Slides'});
    external.push(route.request().url());return route.abort();
   });
   const page=await context.newPage();
   page.setDefaultTimeout(8500);
   const errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   try {
    await page.goto(origin+'/?slow=1');
    const app=page.frameLocator('iframe');
    const compact=name==='iphone';
    const btn=label=>app.getByRole('button',{name:label,exact:true});
    assert.equal(await app.getByRole('tab').count(),0);
    const sidebar=btn('Toggle Sidebar');
    const menu=label=>app.getByRole('navigation',{name:'Workspace'}).getByRole('button',{name:label,exact:true});
    const navigate=async label=>{
      if(compact)await sidebar.click();
      await menu(label).click();
      if(compact)await app.getByRole('dialog',{name:'Workspace navigation'}).waitFor({state:'hidden'});
    };
    const row=label=>app.locator('.queue-row').filter({hasText:label}).first();
    const control=id=>app.locator('#'+id);
    const inject=(fn,arg)=>app.locator('body').evaluate(fn,arg);
    const shot=async label=>{
      await page.screenshot({path:path.join(output,name+'-'+label+'.png'),scale:'css',animations:'disabled'});
      if(!process.env.REPORT_CENTER_AXE)return;
      const frame=page.frames().find(candidate=>candidate.url().startsWith(origin+'/app'));
      if(!await frame.evaluate(()=>Boolean(window.axe)))await frame.addScriptTag({path:process.env.REPORT_CENTER_AXE});
      const issues=await frame.evaluate(async()=>{
        const audit=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
        return audit.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>[n.target,n.failureSummary])}));
      });
      fs.writeFileSync(path.join(output,name+'-'+label+'-axe.json'),JSON.stringify(issues,null,2));
      console.log(name,label,issues.map(item=>item.id).join(',') || 'axe clean');
    };
    await app.locator('.rc-start').waitFor();
    await app.locator('.rc-credit').getByText('Avecena Basuni').waitFor();
    await page.waitForTimeout(recording ? 3400 : 1050);
    assert(await inject(()=>document.querySelector('.rc-mark').getAnimations().some(a=>a.animationName==='rc-breathe' && a.playState==='running')));
    await shot('startup');
    await page.emulateMedia({reducedMotion:'reduce'});
    // WebKit applies the emulated media change on a subsequent rendering update.
    await app.locator('.rc-start').evaluate(async root=>{
      for(let i=0;i<30;i++){
        await new Promise(resolve=>requestAnimationFrame(resolve));
        if(matchMedia('(prefers-reduced-motion: reduce)').matches && !root.getAnimations({subtree:true}).length)return;
      }
      throw new Error('Reduced motion still active: '+root.getAnimations({subtree:true}).map(a=>a.animationName));
    });
    await page.emulateMedia({reducedMotion:'no-preference'});
    await inject(()=>fixture.release());
    await app.locator('.rc-start').waitFor({state:'detached'});
    const native=app.locator('iframe[title="Native Google Slides presentation"]');
    const canvas=index=>app.getByRole('img',{name:'PDF page '+index+' of 24',exact:true});
    const pick=async(label)=>{
      if(compact && await btn('Review queue').isVisible())await btn('Review queue').click();
      await row(label).click();
    };

    await row('PT Arunika').waitFor();
    await btn('To review (5)').click();
    assert(await row('PT Meranti').isHidden());
    assert(await row('PT Lintang').isHidden());
    await btn('All reports').click();
    await control('report-search').fill('no match here');
    await btn('Clear filters').waitFor();
    await shot('empty');
    await btn('Clear filters').click();
    assert.equal(await control('period').inputValue(),'');
    assert.equal(await control('report-search').inputValue(),'');
    await control('period').selectOption('2026-11');
    await control('report-search').blur();
    if(compact) {
      await shot('queue');
      await sidebar.click();
      await menu('Activity').waitFor();
      await app.getByText('Built by Avecena Basuni').waitFor();
      await shot('navigation');
      await btn('Close').click();
      await app.getByRole('dialog').waitFor({state:'hidden'});
      assert.equal(await inject(()=>fixture.manifestCalls.length),0);
      await inject(()=>{fixture.hold='getReportCenterSlideManifest';});
      await pick('PT Arunika');
      await app.getByRole('status',{name:'Loading presentation'}).waitFor();
      await shot('loading');
      await inject(()=>fixture.release());
    }
    await native.waitFor();
    assert.equal(await native.getAttribute('src'),'https://docs.google.com/presentation/d/deck-0/preview');
    if(!compact)await app.getByText('Built by Avecena Basuni').waitFor();
    await shot('native');
    assert.equal(await inject(()=>fixture.slideCalls.length),0);
    assert.equal(await inject(()=>fixture.coverRequests || 0),0);
    assert.equal(await btn('Use PNG preview').count(),0);
    await app.getByText('14 slides',{exact:true}).waitFor();
    assert(await app.getByRole('link',{name:'Edit in Google Slides'}).isVisible());
    const originalFrame=await native.elementHandle();
    await btn('Refresh Slides').click();
    await originalFrame.waitForElementState('hidden');
    await native.waitFor();
    for(const width of compact?[390]:[320,375,390,430,768,1024,1050,1280,1440]){
      if(!compact)await page.setViewportSize({width,height:960});
      if(!compact && width<768 && !(await native.isVisible()))await pick('PT Arunika');
      await native.waitFor();
      assert(await native.evaluate(frame=>{
        const bar=frame.closest('.slide-workspace').querySelector('.slide-top');
        return bar.scrollWidth<=bar.clientWidth+1 && frame.clientHeight>100 && frame.clientWidth>200;
      }),'Native viewer at '+width);
    }
    if(!compact) {
      const target=row('PT Meranti');
      await page.mouse.move(700,40);
      await page.waitForTimeout(200);
      const initialColor=await target.evaluate(node=>getComputedStyle(node).backgroundColor);
      await target.hover();
      await page.waitForTimeout(200);
      assert.notEqual(await target.evaluate(node=>getComputedStyle(node).backgroundColor),initialColor);
      await target.focus();
      assert.equal(await target.evaluate(node=>node.matches(':focus')),true);
      await inject(()=>{fixture.hold='getReportCenterSlideManifest';fixture.holdDeck='deck-1';});
      await pick('PT Meranti');
      await app.getByRole('status',{name:'Loading presentation'}).waitFor();
      assert.equal(await native.count(),0);
      await shot('switch');
      await pick('PT Seraya');
      await native.waitFor();
      assert.match(await native.getAttribute('src'),/deck-2\/preview$/);
      await inject(()=>{fixture.release();fixture.holdDeck='';});
      await app.getByRole('heading',{name:/PT Seraya/}).waitFor();
      await pick('PT Arunika');
      await native.waitFor();
      assert.match(await native.getAttribute('src'),/deck-0\/preview$/);
    }
    assert.equal(await inject(()=>fixture.slideCalls.length),0);
    await inject((_,document)=>{fixture.pdf=document;fixture.hold='createReportCenterPreview';},pdf);
    await btn('Compose email').click();
    await app.getByText('Preparing final PDF…',{exact:true}).waitFor();
    assert.equal(await inject(()=>fixture.emailCalls.length),0);
    assert(await btn('Approve & simulate').isHidden());
    await shot('generating');
    if(compact)await sidebar.click();
    assert(await menu('Customers').isDisabled());
    if(compact){
      await btn('Close').click();
      await app.getByRole('dialog').waitFor({state:'hidden'});
    }
    await inject(()=>fixture.release());
    await canvas(1).waitFor({timeout:20000});
    assert.equal(await canvas(1).evaluate(node=>node.width>100),true);
    assert.equal(await inject(()=>fixture.exports.length),1);
    assert.deepEqual(await inject(()=>fixture.exports[0]),['scope-0','2026-11','deck-0','deck-0:1']);
    assert(await btn('Edit').isHidden());
    assert(await btn('Hide').isHidden());
    await control('subject').fill('Updated review subject');
    if(!compact){
      await inject(()=>{
        fixture.error.getReportCenterSlideManifest='Network unavailable';
        const now=Date.now;
        Date.now=()=>now()+6000;
        window.dispatchEvent(new Event('focus'));
        Date.now=now;
      });
      await btn('Retry verification').waitFor();
      assert.equal(await control('subject').inputValue(),'Updated review subject');
      await inject(()=>{delete fixture.error.getReportCenterSlideManifest;});
      await btn('Retry verification').click();
      await btn('Retry verification').waitFor({state:'hidden'});
    }
    await navigate('Activity');
    const discard=app.getByRole('dialog',{name:'Discard unsaved email changes?'});
    await discard.waitFor();
    await btn('Keep editing').click();
    await discard.waitFor({state:'hidden'});
    assert.equal(await control('subject').inputValue(),'Updated review subject');
    await app.getByLabel('Bcc',{exact:true}).fill('archive@example.test');
    await control('body').evaluate((node,text)=>{
      const editor=node.editor;
      editor.commands.setContent({type:'doc',content:text.split('\n').map(line=>({
        type:'paragraph',...(line?{content:[{type:'text',text:line}]}:{}),
      }))});
      editor.commands.setTextSelection({from:1,to:8});
    },body);
    await btn('Bold').click();
    await control('body').locator('strong').first().waitFor();
    await shot('template-editor');
    await btn('Next page').click();
    await canvas(2).waitFor();
    await canvas(2).evaluate(node=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    await shot('final-pdf');
    const pdfRegion=app.getByRole('region',{name:'Final PDF viewer'});
    await canvas(2).evaluate(node=>{
      const trace=window.zoomTrace={frames:0,blank:0,active:true,start:node.width};
      function sample(){
        if(!trace.active)return;
        trace.frames++;
        if(!node.isConnected || !node.width || !node.height || getComputedStyle(node).visibility!=='visible' ||
          !node.getContext('2d').getImageData(2,2,1,1).data[3]) trace.blank++;
        requestAnimationFrame(sample);
      }
      sample();
    });
    const zoomIn=pdfRegion.getByRole('button',{name:'Zoom in'});
    await zoomIn.click();
    await zoomIn.click();
    await pdfRegion.getByRole('button',{name:'Zoom out'}).click();
    await canvas(2).evaluate(node=>new Promise((resolve,reject)=>{
      const deadline=performance.now()+4000;
      function check(){
        if(node.width>window.zoomTrace.start && window.zoomTrace.frames>6)resolve();
        else if(performance.now()>deadline)reject(Error('Zoom did not settle'));
        else requestAnimationFrame(check);
      }
      check();
    }));
    const trace=await inject(()=>{window.zoomTrace.active=false;return window.zoomTrace;});
    console.log(name,'PDF zoom frames',trace.frames,'blank',trace.blank);
    assert.equal(trace.blank,0);
    await shot('zoom');
    await btn('Full screen').click();
    const pdfDialog=app.getByRole('dialog',{name:'Final PDF full screen'});
    await pdfDialog.getByRole('img',{name:'PDF page 2 of 24'}).waitFor();
    await pdfDialog.getByRole('button',{name:'Exit full screen'}).click();
    await pdfDialog.waitFor({state:'hidden'});
    await canvas(2).waitFor();
    assert(await btn('Review email').isHidden());
    await btn('Approve & simulate').waitFor();
    assert(await control('approve').isDisabled());
    await app.getByRole('checkbox',{name:/I checked/}).check();
    assert(await control('approve').isEnabled());
    assert.equal(await control('subject').inputValue(),'Updated review subject');
    assert.equal(await app.getByLabel('Bcc',{exact:true}).inputValue(),'archive@example.test');
    assert(await app.locator('.composer').getByText('PT Arunika Mineral Resources - Datadog Usage - Nov 2026.pdf').isVisible());

    await btn('Close email').click();
    await inject(()=>{fixture.slideVersions['deck-0']=2;});
    await btn('Refresh Slides').click();
    await app.getByRole('status').filter({hasText:'Slides changed. Review the updated presentation'}).waitFor();
    await native.waitFor();
    assert(await btn('Approve & simulate').isHidden());
    await btn('Compose email').click();
    await control('subject').waitFor();
    assert.equal(await control('subject').inputValue(),'Updated review subject');
    await canvas(1).waitFor({timeout:20000});
    assert.deepEqual(await inject(()=>fixture.exports.at(-1)),['scope-0','2026-11','deck-0','deck-0:2']);
    assert(await btn('Review email').isHidden());
    await btn('Approve & simulate').waitFor();
    if(compact)await control('approve').scrollIntoViewIfNeeded();
    if(!compact){
      await canvas(1).waitFor();
      assert(await app.getByRole('region',{name:'Final PDF viewer'}).isVisible());
    }
    if(!compact)await page.setViewportSize({width:1366,height:768});
    await shot('email');
    if(!compact){
      const scroll=app.locator('.mail-scroll:visible');
      const anchor=async()=>control('approve').evaluate(n=>[n.getBoundingClientRect().bottom,document.querySelector('.composer-context').getBoundingClientRect().top,window.scrollY]);
      const before=await anchor();
      assert(before[0]<=768 && before[2]===0,JSON.stringify(before));
      await scroll.hover();
      await page.mouse.wheel(0,2400);
      await page.waitForFunction(()=>document.querySelector('iframe').contentDocument.querySelector('.mail-scroll').scrollTop>0);
      assert.deepEqual(await anchor(),before);
      await shot('long-email');
      assert(await control('subject').isVisible());
      await btn('Approve & simulate').waitFor();
    }

    assert(await control('approve').isDisabled());
    const check=app.getByRole('checkbox',{name:/I checked/});
    await check.focus();
    await page.keyboard.press('Space');
    assert(await check.isChecked());
    assert(await control('approve').isEnabled());
    await control('subject').fill('Updated after acknowledgement');
    assert(await control('approve').isDisabled());
    await control('subject').fill('Updated review subject');
    assert(await control('approve').isDisabled());
    await check.check();
    await inject(()=>{fixture.hold='approveReportCenterPreview';});
    await shot('acknowledged');
    await app.getByLabel('Cc',{exact:true}).fill('simulated@example.test');
    assert(await control('approve').isDisabled());
    await check.check();
    await btn('Approve & simulate').click();
    const simulation=app.getByRole('dialog',{name:'Simulate email'});
    await simulation.getByText('simulated@example.test',{exact:true}).waitFor();
    await simulation.getByRole('checkbox',{name:/Save To/}).check();
    await shot('simulation-confirmation');
    await simulation.getByRole('button',{name:'Simulate email'}).click();
    await btn('Simulating…').waitFor();
    assert(await btn('Simulating…').isDisabled());
    await control('approve').evaluate(element=>element.click());
    await inject(()=>fixture.release());
    await app.getByRole('heading',{name:/PT Seraya/}).waitFor();
    assert.deepEqual(await inject(()=>fixture.submissions.at(-1)[4].cc),['simulated@example.test']);
    assert.match(await inject(()=>fixture.submissions.at(-1)[5]),/<strong>/);
    assert.equal(await inject(()=>fixture.savedRouting ?? null),null);
    await pick('PT Meranti');
    await btn('Edit Sales PIC').waitFor();
    assert(await btn('Compose email').isHidden());
    await native.waitFor();
    await shot('blocked');
    await btn('Edit Sales PIC').click();
    await control('pic').waitFor();
    assert.equal(await control('pic').inputValue(),'');
    await navigate('Reports');
    assert.equal(await inject(()=>fixture.submissions.length),1);
    const [submittedSubject,submittedBody,reviewedRecipient]=await inject(()=>fixture.submissions[0].slice(1,4));
    assert.equal(submittedSubject,'Updated review subject');
    assert(submittedBody.includes('Please check the host counts against the attached monthly review before forwarding.'));
    assert.equal(reviewedRecipient,'');
    assert(await app.getByText('Billing totals are incomplete.',{exact:false}).isVisible());
    await pick('PT Arunika');
    await btn('View attempt').click();
    await app.getByText('Attempt recorded-deck-0',{exact:true}).waitFor();
    const timestamps=await app.locator('tbody time').evaluateAll(nodes=>nodes.map(n=>Date.parse(n.dateTime)));
    assert.deepEqual(timestamps,[...timestamps].sort((a,b)=>b-a));
    assert.equal(await app.locator('#mode-filter').count(),0);
    assert.equal(await app.getByRole('columnheader',{name:'Mode'}).count(),0);
    assert(await app.locator('.inspector .activity-identity').getByText('Simulation',{exact:true}).isVisible());
    await shot('activity');

    await navigate('Customers');
    if(compact && await btn('Customers').isVisible())await btn('Customers').click();
    await control('customer-search').fill('Rina Sales');
    assert(await app.locator('.row-link:visible').count()>0);
    await control('customer-search').fill('');
    await app.getByLabel('Customer filter').selectOption('missing');
    assert.equal(await app.locator('.row-link:visible').count(),1);
    await app.getByLabel('Customer filter').selectOption('off');
    assert.equal(await app.locator('.row-link:visible').count(),1);
    await app.getByLabel('Customer filter').selectOption('');
    if(!compact && await btn('Close editor').isVisible()){
      await btn('Close editor').click();
      assert(await control('pic').isHidden());
    }
    await app.getByRole('button',{name:'PT Arunika Mineral Resources',exact:true}).click();
    await shot('customers');
    await control('pic').fill('Changed name');
    await navigate('Activity');
    await btn('Keep editing').click();
    assert.equal(await control('pic').inputValue(),'Changed name');
    await control('pic').fill('Rina Sales');
    await control('email-address').fill('wrong@external.test');
    await btn('Save changes').click();
    await app.getByText('Use one email from an allowed internal domain.').waitFor();
    await control('email-address').fill('replacement@example.test');
    await control('short-name').fill('MERANTI');
    await inject(()=>{fixture.hold='saveReportCenterCustomer';});
    await btn('Save changes').click();
    await app.locator('button .rc-spinner').waitFor();
    await shot('saving');
    await inject(()=>fixture.release());
    await app.getByText('Saved',{exact:true}).waitFor();
    assert.equal(await inject(()=>fixture.saves.length),1);
    assert.equal(await inject(()=>fixture.saves[0][1].shortName),'MERANTI');

    await navigate('Activity');
    if(compact && await btn('Activity').isVisible())await btn('Activity').click();
    await control('activity-search').fill('November 2026');
    assert(await app.locator('.row-link:visible').count()>0);
    await inject(()=>{fixture.hold='loadReportCenter';});
    await btn('Refresh activity').click();
    await app.getByRole('progressbar',{name:'Refreshing workspace'}).waitFor();
    assert(await app.locator('.row-link:visible').count()>0);
    await shot('refresh');
    await inject(()=>fixture.release());
    await control('activity-search').fill('Sagara');
    if(!compact){
      await navigate('Customers');
      await navigate('Activity');
      assert.equal(await control('activity-search').inputValue(),'Sagara');
    }
    assert.equal(await app.locator('.row-link:visible').count(),1);
    await app.getByRole('button',{name:/PT Sagara Port/}).click();
    assert.equal(await control('outcome').locator('option[value="sent"]').count(),0);
    await control('outcome').selectOption('not-sent');
    await control('evidence').fill('Synthetic operator found no delivered email.');
    if (!compact) {
      await control('activity-search').fill('Seraya');
      assert(await control('evidence').isHidden());
      await control('activity-search').press('Enter');
      assert.equal(await control('evidence').inputValue(),'');
      await btn('Close attempt').click();
      assert(await app.locator('#attempt-title').isHidden());
      await control('activity-search').fill('attempt-4');
      await control('activity-search').press('Enter');
      assert.equal(await control('evidence').inputValue(),'Synthetic operator found no delivered email.');
      assert.equal(await control('outcome').inputValue(),'not-sent');
      await control('activity-search').fill('Sagara');
    }
    await btn('Record outcome').click();
    await app.getByText('Reconciliation recorded.',{exact:true}).first().waitFor();
    assert.deepEqual(await inject(()=>fixture.reconciliations[0].slice(0,2)),['attempt-4',false]);

    await navigate('Reports');
    if(compact && await btn('Review queue').isVisible())await btn('Review queue').click();
    await control('period').selectOption('2026-10');
    assert.equal(await app.locator('.queue-row:visible').count(),1);
    await pick('PT Arunika');
    await app.locator('.record-meta').getByText('October 2026',{exact:true}).waitFor();
    await page.goto(origin+'/?denied=1');
    await btn('Retry loading').waitFor();
    assert.equal(await app.locator('.queue-row').count(),0);
    await shot('denied');
    await inject(()=>{delete fixture.error.loadReportCenter;});
    await btn('Retry loading').click();
    await row('PT Arunika').waitFor();
    if(!compact){
      await page.goto(origin);
      await native.waitFor();
      await inject(()=>{fixture.error.createReportCenterPreview='Export temporarily unavailable.';});
      await btn('Compose email').click();
      await app.getByText('Export temporarily unavailable.',{exact:true}).waitFor();
      assert(await control('approve').isHidden());
      await inject(()=>{delete fixture.error.createReportCenterPreview;});
      await btn('Retry final PDF').click();
      await app.locator('#pdf').waitFor();
      await inject(()=>document.querySelector('#pdf').addEventListener('click',e=>e.preventDefault()));
      await app.locator('#pdf').click();
        await app.getByRole('checkbox',{name:/I checked/}).check();
      await inject(()=>{fixture.error.approveReportCenterPreview='Network timeout';});
      await btn('Approve & simulate').click();
    await app.getByRole('dialog',{name:'Simulate email'}).getByRole('button',{name:'Simulate email'}).click();
      await btn('Check Activity').click();
      await app.getByText(/No matching attempt is visible/).waitFor();
      assert.equal(await app.locator('#attempt-title').count(),0);
      await inject(()=>{
        const event={...fixture.activity[0],attempt:'readback-1',event:'Simulated'};
        fixture.activity.unshift(event);fixture.reports[0].distribution=[event];
      });
      await btn('Refresh activity').click();
      await app.getByText('Attempt readback-1',{exact:true}).waitFor();
      assert.equal(await inject(()=>fixture.submissions.length),0);
      await page.goto(origin+'/?mode=PILOT');
      await app.getByText(/A pilot attempt is already/).first().waitFor();
      assert.equal(await inject(()=>fixture.submissions.length),0);
      await page.goto(origin+'/?mode=PILOT&cleanPilot=1');
      await native.waitFor();
      await btn('Compose email').click();
      await app.locator('#pdf').waitFor();
      assert(await control('body').isVisible());
      await inject(()=>document.querySelector('#pdf').addEventListener('click',e=>e.preventDefault()));
      await app.locator('#pdf').click();
      assert(await btn('Approve & send test').isDisabled());
      await app.getByRole('checkbox',{name:/I checked/}).check();
      assert(await btn('Approve & send test').isEnabled());
      assert(await app.getByLabel('To',{exact:true}).isDisabled());
      await btn('Approve & send test').click();
      const pilot=app.getByRole('dialog',{name:'Send test email'});
      assert(await pilot.getByRole('checkbox',{name:/Save To/}).isDisabled());
      await pilot.getByRole('button',{name:'Back'}).click();
      await control('subject').fill('Changed after acknowledgement');
      assert(await btn('Approve & send test').isDisabled());
      assert.equal(await inject(()=>fixture.submissions.length),0);
    }
    await page.goto(origin+'/?mode=PRODUCTION&gmailUnavailable=1');
    await pick('PT Arunika');
    await native.waitFor();
    assert(await btn('Run simulation again').isHidden());
    await btn('Compose email').click();
    await app.locator('#pdf').waitFor();
    await inject(()=>document.querySelector('#pdf').addEventListener('click',event=>event.preventDefault()));
    await app.locator('#pdf').click();
    await app.getByText('Gmail sending is unavailable.',{exact:true}).waitFor();
    assert(await btn('Approve & send').isDisabled());
    assert(await btn('Review final PDF').isHidden());
    assert.equal(await inject(()=>fixture.submissions.length),0);
    await navigate('Reports');
    const widths=compact?[390]:[1920,1280,1024,768,430,390,320];
    for(const width of widths){
      if(!compact)await page.setViewportSize({width,height:844});
      const geometry=await app.locator('html').evaluate(node=>[innerWidth,node.scrollWidth]);
      assert(geometry[1]<=geometry[0]+1,'Horizontal overflow at '+width+': '+geometry.join('/'));
    }
    if(!compact)await page.setViewportSize(options.viewport);
    await page.goto(origin+'/?mode=PRODUCTION');
    await pick('PT Arunika');
    await native.waitFor();
    await btn('Compose email').click();
    await app.locator('#pdf').waitFor();
    await inject(()=>document.querySelector('#pdf').addEventListener('click',event=>event.preventDefault()));
    await app.locator('#pdf').click();
    await app.getByLabel('Cc',{exact:true}).fill('colleague@example.test');
    await app.getByLabel('Bcc',{exact:true}).fill('archive@example.test');
    assert(await btn('Approve & send').isDisabled());
    await app.getByRole('checkbox',{name:/I checked the final PDF, recipients/}).check();
    await btn('Approve & send').click();
    const confirmation=app.getByRole('dialog',{name:'Send email'});
    await confirmation.getByText('archive@example.test',{exact:true}).waitFor();
    const save=confirmation.getByRole('checkbox',{name:/Save To/});
    assert.equal(await save.isChecked(),false);
    await save.check();
    await confirmation.getByRole('button',{name:'Send email',exact:true}).click();
    await app.getByText('Attachment · Final report.pdf',{exact:true}).waitFor();
    await app.locator('.timeline').getByText('Submitted',{exact:true}).waitFor();
    assert(await app.getByRole('link',{name:'Open in Gmail'}).isHidden());
    assert.deepEqual(await inject(()=>fixture.savedRouting.bcc),['archive@example.test']);
    assert((await inject(()=>fixture.gmailReconciliations))>=1);
    await btn('Verify in Gmail Sent').click();
    await app.getByText('No matching message in Gmail Sent yet.',{exact:true}).first().waitFor();
    const checksBeforeReturn=await inject(()=>{
      const checks=fixture.gmailReconciliations;
      fixture.gmailSent=true;
      const now=Date.now();
      Date.now=()=>now+61000;
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
      return checks;
    });
    await app.getByText('Cc · colleague@example.test',{exact:true}).waitFor();
    assert.equal(await app.getByRole('link',{name:'Open final PDF'}).getAttribute('href'),
      'https://drive.google.com/file/d/gmail-final-pdf/view');
    assert.equal(await inject(()=>fixture.gmailReconciliations),checksBeforeReturn+1);
    await app.getByText('Verified in Gmail Sent. Recipient delivery is unverified.',{exact:true}).waitFor();
    assert.equal(await inject(()=>fixture.gmailSends.length),1);
    assert.equal(await inject(()=>fixture.submissions.length),0);
    await page.goto(origin+'/?mode=SIMULATION');
    await pick('PT Lintang');
    await btn('Run simulation again').click();
    await app.locator('#pdf').waitFor();
    assert.equal(await inject(()=>fixture.exports[0][4]),'attempt-3');
    assert.equal(await inject(()=>fixture.submissions.length),0);
    await inject(()=>document.querySelector('#pdf').addEventListener('click',event=>event.preventDefault()));
    await app.locator('#pdf').click();
    assert(await btn('Approve & simulate').isDisabled());
    await app.getByRole('checkbox',{name:/I checked/}).check();
    await btn('Approve & simulate').click();
    await app.getByRole('dialog',{name:'Simulate email'}).getByRole('button',{name:'Simulate email'}).click();
    await btn('Run simulation again').waitFor();
    assert.deepEqual(await inject(()=>fixture.submissions.map(args=>args[0])),['fixture-deck-3:repeat']);
    assert.deepEqual(await inject(()=>fixture.reports[3].distribution.map(row=>row.attempt)),
      ['attempt-3','recorded-deck-3-repeat']);
    await page.goto(origin+'/?legacy=1');
    await pick('PT Arunika');
    await app.getByRole('alert').filter({hasText:'Server function getReportCenterSlideManifest is unavailable.'}).waitFor();
    assert(await btn('Compose email').isDisabled());
    assert(await btn('Review final PDF').isHidden());
    assert.equal(await inject(()=>fixture.exports.length),0);
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log(name+': PASS — native Slides, Final PDF, approval, direct Gmail send, manual and return-to-app verification, and audit.');
   } catch(error) {await page.screenshot({path:path.join(output,name+'-failure.png')});throw new Error(name+' '+errors.join(' '),{cause:error});}
   finally {
    const video=recording?page.video():null;
    await context.close();
    if(video){const recorded=await video.path();const destination=path.join(output,name+'-review.webm');if(recorded!==destination)fs.renameSync(recorded,destination);}
    await browser.close();
   }
  }
 } finally {server.closeAllConnections();server.close();}
}
verify().catch(error=>{console.error(error.message,error.cause?.stack?.slice(0,1500));process.exitCode=1;});
