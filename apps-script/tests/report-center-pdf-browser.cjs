const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, devices, webkit } = require(process.env.REPORT_CENTER_PLAYWRIGHT || 'playwright');
const { createFixture } = require('./pdf-fixture.cjs');
const { mockPage } = require('./report-center-browser.cjs');

const assets = fs.readFileSync(path.join(__dirname,'../src/ReportCenterPdfRuntime.html'),'utf8');
const packed = JSON.parse(/<script type="application\/json">([\s\S]*?)<\/script>/.exec(assets)[1]);
const runtime = { version:packed.version, main:packed.main.join(''), worker:packed.worker.join('') };
const fixtures = new Map([[8,160],[24,275],[60,135]].map(([pages,size]) => [pages, createFixture(pages,size)]));
const output = path.resolve('output/report-center-inline-pdf');
const payload = bytes => ({ inlineAvailable:true, bytes:bytes.toString('base64'),
  sha256:createHash('sha256').update(bytes).digest('base64url'), runtime });

async function run() {
  const server = http.createServer((request,response) => {
    response.setHeader('Cache-Control','no-store');
    response.setHeader('Content-Type','text/html; charset=utf-8');
    if (request.url === '/app') return response.end(mockPage);
    if (request.url === '/private-preview') {
      return response.end(request.headers.cookie?.includes('private-preview-session=mock') ? 'Private preview' : 'Sign in required');
    }
    if (request.url === '/drive-host') {
      return response.end(`<iframe title="Cross-site preview surrogate" src="${origin}/private-preview"></iframe>`);
    }
    response.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<style>body{margin:0}iframe{display:block;width:100vw;height:100dvh;border:0}</style>' +
      '<iframe title="Apps Script surrogate" sandbox="allow-same-origin allow-scripts allow-forms allow-popups" src="/app"></iframe>');
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  fs.mkdirSync(output,{recursive:true});
  const profiles = [
    ['desktop Chromium',chromium,{viewport:{width:1440,height:944}},process.env.REPORT_CENTER_CHROME],
    ['iPhone WebKit emulation',webkit,devices['iPhone 13']],
  ];
  try {
    for (const [name,engine,profile,executablePath] of profiles) {
      const browser = await engine.launch({executablePath});
      const page = await browser.newPage(profile);
      const external = [];
      const errors = [];
      const crossSite = `http://localhost:${server.address().port}`;
      page.on('pageerror',error => errors.push(error.message));
      await page.context().route(/^https?:/,route => {
        if ([origin,crossSite].some(base => route.request().url().startsWith(base + '/'))) return route.continue();
        external.push(route.request().url());
        return route.abort();
      });
      try {
        await page.context().addCookies([{ name:'private-preview-session',value:'mock',url:origin,sameSite:'Lax' }]);
        await page.goto(origin + '/private-preview');
        await page.getByText('Private preview').waitFor();
        await page.goto(crossSite + '/drive-host');
        await page.frameLocator('iframe').getByText('Sign in required').waitFor();
        await page.goto(origin);
        const app = page.frameLocator('iframe');
        assert.equal(await app.locator('html').evaluate(() => innerWidth),profile.viewport.width);
        await app.locator('.queue-row').first().click();
        const canvas = app.locator('#viewer-canvas');
        const exportPdf = app.locator('#export');
        const open = app.getByRole('button',{name:'Preview PDF',exact:true});
        const close = app.getByRole('button',{name:'Close',exact:true});
        const selectPdf = data => app.locator('body').evaluate((_,pdf) => { fixture.pdf = pdf; },data);
        for (const [count,bytes] of fixtures) {
          await selectPdf(payload(bytes));
          await exportPdf.click();
          const started = Date.now();
          await open.click();
          try { await canvas.waitFor({ timeout:15000 }); }
          catch (error) { throw new Error((await app.locator('#viewer-message').textContent()) + ' ' + errors.join(' '),{cause:error}); }
          const firstPaint = Date.now() - started;
          const dimensions = await canvas.evaluate(node => {
            const pixels = node.getContext('2d').getImageData(0,0,node.width,node.height).data;
            return { width:node.width, memory:pixels.length, nonwhite:pixels.some((value,index) => index % 4 !== 3 && value < 64) };
          });
          assert(dimensions.nonwhite, 'The actual canvas must contain report content');
          assert(dimensions.memory <= 12_000_000);
          assert.equal(await app.locator('#page-count').textContent(),`1 / ${count}`);
          await app.getByRole('button',{name:'Next page'}).click();
          await app.getByRole('img',{name:`PDF page 2 of ${count}`}).waitFor();
          await app.getByRole('button',{name:'Zoom in'}).click();
          await canvas.waitFor();
          assert(await canvas.evaluate(node => node.width) > dimensions.width);
          await app.getByRole('button',{name:'Full screen',exact:true}).click();
          assert.equal(await app.locator('#pdf-viewer').getAttribute('data-expanded'),'true');
          await canvas.waitFor();
          if (count === 24) {
            await app.getByRole('button',{name:'Fit page width'}).click();
            await canvas.waitFor();
            await page.screenshot({scale:'css',path:path.join(output,engine === webkit ? 'pdf-iphone-webkit.png' : 'pdf-desktop.png')});
          }
          assert(await canvas.evaluate(node => document.documentElement.scrollWidth <= innerWidth + 1));
          await close.click();
          assert.equal(await canvas.evaluate(node => node.width),0);
          assert.equal(await open.evaluate(node => document.activeElement === node),true);
          assert.equal(await app.locator('#document-state').textContent(),'Opened for review');
          console.log(`${name}: ${count} pages, ${bytes.length} B, ${firstPaint} ms to first paint`);
        }

        await selectPdf({...payload(fixtures.get(8)),bytes:Buffer.from('tampered').toString('base64')});
        await exportPdf.click();
        await open.click();
        await app.getByText('Preview is stale or unavailable. Re-export the current PDF.').waitFor();
        assert(await open.isHidden());
        assert(await canvas.isHidden());

        await selectPdf(payload(fixtures.get(8)));
        await exportPdf.click();
        await app.locator('body').evaluate(() => { fixture.hold = 'readReportCenterPreview'; });
        await open.click();
        await app.getByText('Loading PDF…',{exact:true}).waitFor();
        await close.click();
        await app.locator('body').evaluate(() => fixture.release());
        assert(await canvas.isHidden());
        await open.click();
        await canvas.waitFor();
        await page.keyboard.press('Escape');
        await app.locator('#pdf-viewer').waitFor({state:'hidden'});

        await app.locator('body').evaluate(() => { fixture.error.readReportCenterPreview = 'Injected network failure'; });
        await open.click();
        await app.getByText('Preview unavailable. Open the PDF in Drive.').waitFor();
        assert.match(await app.locator('#viewer-drive').getAttribute('href'),/^https:\/\/drive\.google\.com\//);
        await close.click();
        await app.locator('body').evaluate(() => {
          delete fixture.error.readReportCenterPreview;
          const NativeWorker = window.Worker;
          window.Worker = class extends NativeWorker {
            constructor(...args) {
              super(...args);
              setTimeout(() => this.dispatchEvent(new Event('error')),0);
            }
          };
        });
        await open.click();
        await app.getByText('Preview unavailable. Open the PDF in Drive.').waitFor();
        await close.click();
        await selectPdf({ inlineAvailable:false });
        await exportPdf.click();
        await app.locator('#pdf').waitFor();
        assert(await open.isHidden());
        assert.deepEqual(errors,[]);
        assert.deepEqual(external,[]);
        console.log(`${name}: cross-site sign-in surrogate, integrity, close during load, focus, error, and oversized fallback passed`);
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
