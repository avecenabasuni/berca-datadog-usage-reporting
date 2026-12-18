const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {chromium,webkit}=require(process.env.REPORT_CENTER_PLAYWRIGHT||'playwright');
const ctx={ddCenterAccess_:()=>({mode:'PILOT'})};
vm.runInNewContext(fs.readFileSync('SlidesProbe.gs','utf8'),ctx);
for(const name of ['openSlidesProbe','setupSlidesProbe','forgetSlidesProbe','slidesProbePage_']){
  assert.throws(ctx[name],/SIMULATION/);
}
ctx.ddCenterAccess_=()=>{throw Error('denied')};
assert.throws(ctx.slidesProbePage_,/denied/);
ctx.DriveApp={Access:{PRIVATE:'private'},getFileById:()=>({isTrashed:()=>false,getSharingAccess:()=> 'domain'})};
assert.throws(()=>ctx.slideProbePrivate_('fake','operator'),/owner-only/);
const html=fs.readFileSync('SlidesProbeView.html','utf8').replace('<?= deckA ?>','fakeA').replace('<?= deckB ?>','fakeB');
(async()=>{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.REPORT_CENTER_CHROME}:{});
  try{
   const page=await browser.newPage({viewport:{width:engine===webkit?390:990,height:760}});
   await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'Synthetic login screen'}));
   await page.setContent(html);
   for(const mode of ['embed','preview','drive']){
    await page.selectOption('#route',mode);
    for(const label of ['B','A']){
     await page.click('#'+label.toLowerCase());
     const src=await page.locator('iframe').getAttribute('src');
     assert.equal(src,mode==='drive'?'https://drive.google.com/file/d/fake'+label+'/preview':
      'https://docs.google.com/presentation/d/fake'+label+'/'+mode+(mode==='embed'?'?start=false&loop=false':''));
    }
   }
   assert.equal(await page.locator('li').count(),0);
   await page.click('#failed');await page.click('#reload');await page.click('#seen');
   assert.equal(await page.locator('li').count(),2);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   console.log(engine.name(),'PASS - synthetic routing and manual results only');
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
