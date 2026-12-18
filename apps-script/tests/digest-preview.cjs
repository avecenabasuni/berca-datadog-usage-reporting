const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { chromium, webkit } = require(process.env.REPORT_CENTER_PLAYWRIGHT || 'playwright');

const root = path.join(__dirname, '..');
const output = path.resolve(process.env.DIGEST_PREVIEW_DIR || 'output/monthly-review-digest');
const month = '2026-11';
const site = 'datadoghq.com';
const centerUrl = 'https://script.google.com/a/macros/example.test/s/synthetic-review/exec';
const workbookUrl = 'https://docs.google.com/spreadsheets/d/synthetic-recap/edit';
const book = { getSheetByName: () => ({}), getUrl: () => workbookUrl };
const app = vm.createContext({
  Utilities: {
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    computeDigest: (_, input) => createHash('sha256').update(input).digest(),
    base64EncodeWebSafe: bytes => Buffer.from(bytes).toString('base64url'),
    base64Decode: text => Buffer.from(text, 'base64'),
    newBlob: bytes => bytes,
  },
});
vm.runInContext(fs.readFileSync(path.join(root, 'datadog-report.gs'), 'utf8'), app);

const ready = customer => ({ customer });
const billing = customer => ({ customer, blocks: ['The billing month is incomplete.'] });
const missingSales = customer => ({ customer, email: '' });
const failed = (customer, status = 'Failed: report generation') => ({ customer, status });
const scenarios = [
  ['all-ready', 'Semua siap ditinjau', [ready('Pelanggan Aruna'), ready('Pelanggan Bima'), ready('Pelanggan Cakra')], [3, 3, 0]],
  ['mixed', 'Siap ditinjau dan perlu tindakan', [
    ready('Pelanggan Aruna & Rekan <Timur>'), billing('Pelanggan Bima'), missingSales('Pelanggan Cakra'),
  ], [3, 1, 2]],
  ['all-blocked', 'Semua perlu tindakan', [billing('Pelanggan Aruna'), missingSales('Pelanggan Bima')], [2, 0, 2]],
  ['failure', 'Pembuatan laporan gagal', [
    failed('Pelanggan Aruna'), failed('Pelanggan Bima', 'Failed: usage unavailable or incomplete for this account'),
  ], [2, 0, 2]],
  ['empty', 'Periode kosong', [], [0, 0, 0]],
  ['long-list', 'Nama dan daftar panjang', Array.from({ length: 40 }, (_, i) => {
    const name = `Pelanggan ${String(i + 1).padStart(2, '0')} – Divisi Infrastruktur Digital dan Operasional Wilayah Indonesia Timur`;
    return i % 5 === 0 ? billing(name) : ready(name);
  }), [40, 32, 8]],
];

function model(items) {
  const settings = new Map([['DD_CENTER_URL', centerUrl], ['DD_CENTER_ALLOWED_DOMAINS', 'example.test']]);
  const customers = [], roster = [], history = [], ledger = [];
  for (const [i, item] of items.entries()) {
    const accountId = 'synthetic-account-' + i;
    const scope = app.ddCustomerScopeKey_({ site, accountId });
    const deckId = 'synthetic-deck-' + i;
    roster.push([true, item.customer, accountId, '', '', month, item.status || 'Recorded']);
    customers.push({ scope, enabled: item.enabled ?? true, pic: 'Sales PIC', email: item.email ?? 'sales@example.test' });
    history.push(['', month, 'v2.0', '', '', 'https://docs.google.com/presentation/d/' + deckId + '/edit', '', '', scope]);
    settings.set(app.ddReportStateKey_({ accountId }, month), JSON.stringify({
      deckId: item.stale ? 'another-deck' : deckId, draftPdfId: 'synthetic-draft-' + i, revision: 2, reviewScope: scope,
      ...(item.noQuality ? {} : { reviewQuality: { blocks: item.blocks || [] } }),
    }));
    if (item.event) ledger.push(['', 'attempt-' + i, scope, month, String(item.revision || 2), item.event, '', item.customer,
      JSON.stringify({ mode: item.mode || 'PRODUCTION' })]);
  }
  app.ddHistoryTable_ = () => roster;
  app.ddCenterRoster_ = () => ({ customers });
  app.ddCenterHistory_ = () => history;
  app.ddCenterEvents_ = () => ({ rows: ledger });
  return app.ddDatadogBatchDigest_(book, month, site, { getProperty: key => settings.get(key) });
}

function htmlFor(digest) {
  let html = app.ddBatchDigestHtml_(digest);
  const assets = app.ddBatchDigestImages_();
  for (const [key, bytes] of Object.entries(assets)) {
    html = html.replace('cid:' + key, 'data:image/png;base64,' + bytes.toString('base64'));
  }
  return html;
}

async function verify(browser, cases, profile, width, scheme) {
  const page = await browser.newPage({ viewport: { width, height: 850 }, colorScheme: scheme });
  await page.route(/^https?:/, route => route.abort());
  try {
    for (const { slug, digest, html } of cases) {
      await page.setContent(html);
      const state = await page.evaluate(() => {
        const luminance = color => color.match(/[0-9.]+/g).slice(0, 3).map(value => Number(value) / 255)
          .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
          .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
        const contrast = (fore, back) => {
          const a = luminance(fore), b = luminance(back);
          return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        };
        const background = getComputedStyle(document.body).backgroundColor;
        return {
          contentWidth: document.documentElement.scrollWidth,
          imageWidths: Array.from(document.images, image => image.naturalWidth),
          links: Array.from(document.links, link => link.getAttribute('href')),
          sections: Array.from(document.querySelectorAll('h2'), heading => heading.textContent),
          contrast: Array.from(document.querySelectorAll('.ink,.muted,.ready,.warning,.error,.recap,.action a'), element =>
            contrast(getComputedStyle(element).color, element.closest('.action') ?
              getComputedStyle(element.closest('.action')).backgroundColor : background)),
        };
      });
      assert(state.contentWidth <= width, slug + ' overflows ' + profile);
      assert(state.imageWidths.length === 2 && state.imageWidths.every(size => size > 0));
      assert(state.contrast.every(ratio => ratio >= 4.5), slug + ' has text below 4.5:1 in ' + scheme);
      assert.deepEqual(state.links, [centerUrl, workbookUrl]);
      assert.deepEqual(state.sections, [
        ...(digest.followUp.length ? [`Perlu tindakan (${digest.followUp.length})`] : []),
        ...(digest.ready.length ? [`Siap ditinjau (${digest.ready.length})`] : []),
      ]);
      assert(await page.getByRole('link', { name: 'Buka Report Center →', exact: true }).isVisible());
      await page.screenshot({ path: path.join(output, `${slug}-${profile}-${scheme}.png`), fullPage: true });
    }
    console.log(`${profile} ${scheme}: ${cases.length} layouts passed`);
  } finally {
    await page.close();
  }
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const cases = scenarios.map(([slug, label, items, counts]) => {
    const digest = model(items);
    assert.deepEqual([digest.total, digest.ready.length, digest.followUp.length], counts, slug);
    const html = htmlFor(digest);
    assert(!html.includes('drive.google.com/open'));
    fs.writeFileSync(path.join(output, slug + '.html'), html);
    return { slug, label, digest, html };
  });
  assert.match(cases[3].digest.subject, /Batch gagal$/);
  assert.match(cases[4].digest.preheader, /Tidak ada pelanggan/);
  assert.match(cases[1].html, /Aruna &amp; Rekan &lt;Timur&gt;/);
  const distribution = model([
    { customer: 'Already submitted', event: 'Submitted' },
    { customer: 'Waiting for confirmation', event: 'Unconfirmed', revision: 1 },
    { customer: 'Simulated only', event: 'Simulated', mode: 'SIMULATION' },
    { customer: 'Legacy PDF', noQuality: true },
    { customer: 'Stale history', stale: true },
    { customer: 'Invalid Sales email', email: 'sales@outside.test' },
  ]);
  assert.deepEqual([distribution.total, distribution.submitted, distribution.ready.length, distribution.followUp.length], [6, 1, 1, 4]);
  assert.equal(distribution.ready[0].customer, 'Simulated only');
  assert.match(distribution.followUp.find(item => item.customer === 'Waiting for confirmation').reasons[0], /belum terkonfirmasi/);
  const chrome = await chromium.launch({ executablePath: process.env.REPORT_CENTER_CHROME });
  const safari = await webkit.launch();
  try {
    await verify(chrome, cases, 'desktop', 760, 'light');
    await verify(chrome, cases, 'desktop', 760, 'dark');
    await verify(safari, cases, 'mobile', 375, 'light');
    await verify(safari, cases, 'mobile', 375, 'dark');
    // Email clients can ignore head CSS. Exercise the narrow inline-styled fallback.
    const fallback = await chrome.newPage({ viewport: { width: 320, height: 850 } });
    await fallback.setContent(cases.at(-1).html.replace(/<style>[\s\S]*?<\/style>/g, ''));
    assert(await fallback.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await fallback.close();
  } finally {
    await Promise.all([chrome.close(), safari.close()]);
  }
  const items = cases.map(({ slug, label }) => `<section><h2>${label}</h2><p>
    <a href="${slug}.html">HTML</a> · <a href="${slug}-desktop-light.png">Desktop terang</a> ·
    <a href="${slug}-desktop-dark.png">Desktop gelap</a> · <a href="${slug}-mobile-light.png">Mobile terang</a> ·
    <a href="${slug}-mobile-dark.png">Mobile gelap</a></p></section>`).join('');
  fs.writeFileSync(path.join(output, 'index.html'), `<!DOCTYPE html><html lang="id"><meta charset="utf-8"><title>Preview digest</title>
    <meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px/1.5 system-ui;max-width:760px;margin:32px auto;padding:0 16px}h2{font-size:18px;margin-bottom:4px}p{margin-top:4px}</style>
    <h1>Preview email Report Center</h1><p>Data dan tautan sintetis untuk pengujian.</p>${items}</html>`);
  console.log(output);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
