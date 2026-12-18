const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const root = path.join(__dirname, '..');
const operator = 'operator@example.test';
const sales = 'sales@example.test';
const properties = new Map([
  ['DD_CENTER_OPERATOR_EMAIL', operator], ['DD_CENTER_ALLOWED_DOMAINS', 'example.test'],
  ['DD_CENTER_TEST_MODE', 'true'], ['DD_SITE', 'datadoghq.com'],
]);
let active = operator;
let effective = operator;
const book = {};
const c = vm.createContext({
  console,
  PropertiesService: { getScriptProperties: () => ({
    getProperty: key => properties.get(key) || null,
    setProperty: (key, value) => properties.set(key, value),
  }) },
  Session: { getActiveUser: () => ({ getEmail: () => active }), getEffectiveUser: () => ({ getEmail: () => effective }) },
  Utilities: {
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    base64EncodeWebSafe: value => value.toString('base64url'),
    base64Encode: value => Buffer.from(value).toString('base64'),
    computeDigest: (_, value) => crypto.createHash('sha256').update(Buffer.from(value)).digest(),
    getUuid: () => crypto.randomUUID(),
    base64Decode: value => Buffer.from(value, 'base64'),
    base64DecodeWebSafe: value => Buffer.from(value, 'base64url'),
    newBlob: (data, mimeType, name) => ({ data, mimeType, name,
      getBytes: () => [...Buffer.from(data)], getDataAsString: () => Buffer.from(data).toString('utf8'),
      setName(value) { this.name = value; return this; },
    }),
  },
  SpreadsheetApp: { flush() {} },
});
const bundle = fs.readFileSync(path.join(root, 'datadog-report.gs'), 'utf8').replace(/\r\n/g, '\n');
const sources = [...fs.readFileSync(path.join(root, 'build-report.ps1'), 'utf8').matchAll(/'(Datadog\w+\.gs)'/g)]
  .map(([, name]) => '// ' + name + '\n' + fs.readFileSync(path.join(root, 'src', name), 'utf8').replace(/\r\n/g, '\n').trimEnd());
assert.equal(bundle.slice(bundle.indexOf('\n\n') + 2), sources.join('\n\n') + '\n');
vm.runInContext(bundle, c);
const html = fs.readFileSync(path.join(root, 'src/ReportCenter.html'), 'utf8');
new vm.Script(/<script>([\s\S]+)<\/script>/.exec(html)[1]);
c.ddBatchWorkbook_ = () => book;
const clean = value => JSON.parse(JSON.stringify(value));
const billing = { fromBillableSummary: true, billable: 10, committed: null, onDemand: 0 };
const quality = overrides => clean(c.ddReportCenterQuality_({
  coveredMonth: true, rows: [billing], meterStatus: 'complete', ...overrides,
}));
assert.deepEqual(quality({}), { blocks: [], warnings: [] });
assert.equal(quality({ coveredMonth: false }).blocks.length, 1);
assert.equal(quality({ rows: [{ ...billing, conflict: true }] }).blocks.length, 1);
assert.equal(quality({ rows: [{ ...billing, onDemand: null }] }).blocks.length, 1);
assert.equal(quality({ rows: [{ ...billing, billable: null, committed: 5 }] }).blocks.length, 1);
assert.equal(quality({ meterStatus: 'missing', usageInvestigation: { partial: true } }).blocks.length, 0);
assert.equal(quality({ meterStatus: 'missing', usageInvestigation: { partial: true } }).warnings.length, 2);
active = '';
assert.throws(() => c.loadReportCenter(), /access denied/);
active = operator;
effective = 'other@example.test';
assert.throws(() => c.loadReportCenter(), /access denied/);
effective = operator;
assert.throws(() => c.ddCenterEmail_('x@sub.example.test', ['example.test']), /allowed internal/);
assert.throws(() => c.ddCenterEmail_('x@example.test,y@example.test', ['example.test']), /allowed internal/);

const original = { scope: 'scope-a', month: '2026-10', deckId: 'deck', pdfId: 'pdf', revision: 1,
  modified: 123, name: 'review.pdf', mapping: ['Sales PIC', sales, true], mode: 'SIMULATION' };
const customer = { pic: 'Sales PIC', email: sales, enabled: true, name: 'Synthetic customer' };
const log = { rows: [] };
let deckStamp = 123;
let bytes = [1, 2, 3];
let fileSize;
const blob = {
  getBytes: () => bytes, getContentType: () => 'application/pdf',
  getName() { return this.name; },
  setName(name) { this.name = name; return this; },
};
original.hash = c.ddCenterHash_(bytes);
const token = crypto.randomUUID();
const fakeCache = new Map([['report-preview:' + token, JSON.stringify(original)]]);
c.CacheService = { getScriptCache: () => fakeCache };
c.DriveApp = { getFileById: id => id === 'pdf'
  ? { isTrashed: () => false, getBlob: () => blob, getName: () => original.name,
      getMimeType: () => 'application/pdf', getSize: () => fileSize ?? bytes.length }
  : { isTrashed: () => false, getLastUpdated: () => new Date(deckStamp) } };
c.ddCenterRequirePrivate_ = () => {};
c.ddWithLock_ = fn => fn();
const resolveReport = c.ddCenterResolve_;
c.ddCenterResolve_ = () => ({ customer, config: { customer: customer.name }, state: { revision: 1, reviewQuality: quality({}) } });
const readPreview = () => c.readReportCenterPreview(token);
assert.equal(readPreview(), 'AQID');
// Local Advanced Slides feasibility probe. The mocked capability URL is never a client value.
let slideRevision = 'internal-revision-a';
let thumbnailCalls = 0, thumbnailStatus = 200;
let sourceCalls = 0;
let lastSize;
let thumbnailUrl = 'https://slides.googleusercontent.com/private-thumbnail?signature=secret';
let changeWhileFetching = false;
const thumbnailCache = new Map();
const png = [137,80,78,71,13,10,26,10,...Array(16).fill(0)];
c.Slides = { Presentations: {
  get: (id, options) => {
    sourceCalls++;
    assert.equal(id, 'deck'); assert.equal(options.fields, 'revisionId,slides(objectId)');
    return { revisionId: slideRevision, slides: [{ objectId: 'page-one' }, { objectId: 'page-two' }] };
  }, Pages: { getThumbnail: (deck, page, options) => {
    assert.equal(deck, 'deck'); assert(['page-one','page-two'].includes(page));
    assert.equal(options['thumbnailProperties.mimeType'], 'PNG');
    thumbnailCalls++;
    lastSize = options['thumbnailProperties.thumbnailSize'];
    return { contentUrl: thumbnailUrl };
  } },
} };
c.CacheService.getUserCache = () => ({
  get: key => thumbnailCache.get(key),
  getAll: keys => Object.fromEntries(keys.map(key => [key, thumbnailCache.get(key)])),
  putAll: entries => Object.entries(entries).forEach(([key, value]) => thumbnailCache.set(key, value)),
});
c.UrlFetchApp = { fetch: (url, options) => {
  assert.equal(url, thumbnailUrl); assert.equal(options.followRedirects, false); assert.equal(options.headers, undefined);
  if (changeWhileFetching) slideRevision = 'internal-revision-c';
  return { getResponseCode: () => thumbnailStatus, getContent: () => png };
} };
const slideScope = ['scope-a', '2026-10', 'deck'];
const manifest = c.getReportCenterSlideManifest(...slideScope);
assert.equal(manifest.count, 2);
assert(!JSON.stringify(manifest).includes('internal-revision'));
assert.equal(c.readReportCenterSlide(...slideScope, manifest.key, 0, 'SMALL'), Buffer.from(png).toString('base64'));
c.readReportCenterSlide(...slideScope, manifest.key, 0, 'SMALL');
assert.equal(thumbnailCalls, 1);
assert(!('firstImage' in manifest));
assert(!('firstImage' in c.getReportCenterSlideManifest(...slideScope, 'true')));
assert.equal(thumbnailCalls, 1);
const withFirst = () => c.getReportCenterSlideManifest(...slideScope, true);
const originalLength = png.length;
png.push(...Array(80000).fill(42));
const largeImage = Buffer.from(png).toString('base64');
sourceCalls = 0;
assert.deepEqual(clean(withFirst()), { ...manifest, firstImage: largeImage });
assert.equal(sourceCalls, 2);
assert.equal(lastSize, 'LARGE');
assert.equal(c.readReportCenterSlide(...slideScope, manifest.key, 0, 'LARGE'), largeImage);
assert.equal(thumbnailCalls, 2);
assert([...thumbnailCache.values()].every(value => Buffer.byteLength(value) < 100000));
const part = [...thumbnailCache.keys()].find(key => key.endsWith(':LARGE:1'));
assert(part);
thumbnailCache.delete(part);
assert.equal(withFirst().firstImage, largeImage);
assert.equal(thumbnailCalls, 3);
thumbnailCache.set(part, 'corrupted');
assert.equal(withFirst().firstImage, largeImage);
assert.equal(thumbnailCalls, 4);
const userCache = c.CacheService.getUserCache;
c.CacheService.getUserCache = () => { throw new Error('Cache unavailable'); };
assert.equal(withFirst().firstImage, largeImage);
assert.equal(thumbnailCalls, 5);
c.CacheService.getUserCache = userCache;
const originalScope = c.ddCustomerScopeKey_;
c.ddCustomerScopeKey_ = () => slideScope[0];
c.ddCenterWarmSlides_({}, slideScope[1], {deckId:slideScope[2]});
c.ddCustomerScopeKey_ = originalScope;
const afterWarm = thumbnailCalls;
assert.equal(withFirst().neighbors[1].size, 'LARGE');
assert.equal(withFirst().neighbors[1].image, c.readReportCenterSlide(...slideScope, manifest.key, 1, 'LARGE'));
assert.equal(thumbnailCalls, afterWarm);
png.length = originalLength;
assert.throws(() => c.readReportCenterSlide(...slideScope, manifest.key, 5, 'SMALL'), /unavailable/);
assert.equal(c.prepareReportCenterEmail(...slideScope, manifest.key).recipient, operator);
original.slideSourceKey = manifest.key;
fakeCache.set('report-preview:' + token, JSON.stringify(original));
assert.equal(readPreview(), 'AQID');
slideRevision = 'internal-revision-b';
assert.throws(readPreview, /Slides changed/);
assert.throws(() => c.readReportCenterSlide(...slideScope, manifest.key, 0, 'SMALL'), /Slides changed/);
assert.throws(() => c.createReportCenterPreview(...slideScope, manifest.key), /Slides changed/);
const freshManifest = c.getReportCenterSlideManifest(...slideScope);
for (thumbnailStatus of [429, 503, 403, 404]) {
  const transient = [429, 503].includes(thumbnailStatus);
  assert.equal(withFirst().retryCover, transient ? true : undefined);
  assert.throws(() => c.readReportCenterSlide(...slideScope, freshManifest.key, 0, 'LARGE'),
    transient ? /Slide temporarily unavailable/ : /image is unavailable/);
}
thumbnailStatus = 200;
thumbnailUrl = 'https://slides.googleusercontent.com.evil.test/signature-secret';
assert.deepEqual(clean(withFirst()), { ...freshManifest, firstImage: null });
assert.throws(() => c.readReportCenterSlide(...slideScope, freshManifest.key, 0, 'LARGE'),
  error => /image is unavailable/.test(error.message) && !error.message.includes('signature'));
thumbnailUrl = 'https://slides.googleusercontent.com/private-thumbnail?signature=secret';
changeWhileFetching = true;
assert.throws(withFirst, /Slides changed/);
slideRevision = 'internal-revision-b';
assert.throws(() => c.readReportCenterSlide(...slideScope, freshManifest.key, 0, 'LARGE'), /Slides changed/);
active = sales;
assert.throws(withFirst, /access denied/);
assert.throws(() => c.getReportCenterSlideManifest(...slideScope), /access denied/);
assert.throws(() => c.readReportCenterSlide(...slideScope, manifest.key, 0, 'SMALL'), /access denied/);
active = operator;
delete original.slideSourceKey;
fakeCache.set('report-preview:' + token, JSON.stringify(original));
assert.throws(() => c.readReportCenterPreview('pdf'), /invalid preview/i);
assert.throws(() => c.readReportCenterPreview(crypto.randomUUID()), /expired/);
active = 'other@example.test';
assert.throws(readPreview, /access denied/);
assert.throws(() => c.loadReportCenterPdfRuntime(), /access denied/);
active = operator;
const runtime = fs.readFileSync(path.join(root,'src/ReportCenterPdfRuntime.html'), 'utf8');
c.HtmlService = { createTemplateFromFile: name => {
  assert.equal(name, 'ReportCenterPdfRuntime');
  return { getRawContent: () => runtime };
} };
assert.equal(c.loadReportCenterPdfRuntime().version, '6.5.438');
c.ddCenterRequirePrivate_ = () => { throw new Error('Use a private preview folder owned by the operator.'); };
assert.throws(readPreview, /private preview folder/);
c.ddCenterRequirePrivate_ = () => {};
fileSize = 6 * 1024 * 1024 + 1;
const getBytes = blob.getBytes;
blob.getBytes = () => assert.fail('Oversized PDF must not be read');
assert.throws(readPreview, /inline size limit/);
blob.getBytes = getBytes;
fileSize = undefined;
c.ddCenterResolve_ = () => ({ customer, state: { revision: 2 } });
assert.throws(readPreview, /revision.*changed/);
c.ddCenterResolve_ = () => ({ customer, config: { customer: customer.name }, state: { revision: 1, reviewQuality: quality({}) } });
c.ddCenterEvents_ = () => log;
c.ddCenterAppend_ = (_, context, attempt, preview, name, event, detail) =>
  log.rows.push([new Date().toISOString(), attempt, preview.scope, preview.month, preview.revision,
    event, context.operator, name, JSON.stringify({ ...detail, mode: preview.mode || context.mode })]);
let transportCalls = 0;
c.ddCenterMockTransport_ = message => {
  transportCalls++;
  assert.equal(message.to, operator);
  assert.equal(message.attachments[0], blob);
  assert.equal(message.subject, 'Reviewed report');
  assert.equal(message.body, 'Edited text');
  assert.equal(log.rows.at(-1)[5], 'Sending');
  throw new Error('Simulated uncertain result');
};
const approve = () => c.approveReportCenterPreview(token, 'Reviewed report', 'Edited text');
const approvedSource=c.getReportCenterSlideManifest(...slideScope);
fakeCache.set('report-preview:' + token, JSON.stringify({...original,slideSourceKey:approvedSource.key}));
slideRevision='slides-edited-after-pdf-export';
assert.throws(approve, /Slides changed/);
assert.equal(log.rows.length,0);
fakeCache.set('report-preview:' + token, JSON.stringify(original));
customer.email = 'another@example.test';
assert.throws(readPreview, /mapping changed/);
assert.throws(approve, /mapping changed/);
customer.email = sales;
bytes = [4, 5, 6];
assert.throws(readPreview, /PDF changed/);
assert.throws(approve, /PDF changed/);
bytes = [1, 2, 3];
deckStamp++;
assert.throws(readPreview, /Slides changed/);
assert.throws(approve, /Slides changed/);
deckStamp--;
properties.set('DD_CENTER_TEST_MODE', 'false');
assert.throws(readPreview, /operating mode/);
assert.throws(approve, /Distribution is disabled/);
properties.set('DD_CENTER_TEST_MODE', 'true');
assert.equal(transportCalls, 0);
const result = approve();
assert.equal(result.event, 'Unconfirmed');
assert.throws(approve, /completed or unresolved/);
assert.equal(transportCalls, 1);
const unresolvedRows = log.rows.length;
properties.set('DD_CENTER_MODE', 'PILOT');
assert.throws(() => c.reconcileReportCenterAttempt(result.attempt, true, 'Mock operator claims real submission.'), /cannot be confirmed as sent/);
assert.equal(log.rows.length, unresolvedRows);
properties.delete('DD_CENTER_MODE');
assert.throws(approve, /completed or unresolved/);
c.reconcileReportCenterAttempt(result.attempt, false, 'Mock transport confirmed no submission.');
const rehearsalRouting = { to: [sales], cc: ['simulated@example.test'], bcc: ['archive@example.test'] };
const rehearsalHtml = '<p><strong>Edited</strong> text</p>';
const rehearse = routing => c.approveReportCenterPreview(token, 'Reviewed report', 'Edited text', '', routing, rehearsalHtml);
assert.throws(() => rehearse({ ...rehearsalRouting, bcc: ['outside@external.test'] }), /allowed internal domain/);
c.ddCenterMockTransport_ = message => {
  transportCalls++;
  assert.equal(message.to, sales);
  assert.equal(message.cc, 'simulated@example.test');
  assert.equal(message.bcc, 'archive@example.test');
  assert.equal(message.htmlBody, rehearsalHtml);
};
assert.equal(rehearse(rehearsalRouting).event, 'Simulated');
const rehearsed = log.rows.find(row => row[1] === log.rows.at(-1)[1] && row[5] === 'Sending');
assert.deepEqual(JSON.parse(rehearsed[8]).approved.routing, rehearsalRouting);
assert.throws(approve, /completed or unresolved/);
assert.equal(transportCalls, 2);
c.ddCenterMockTransport_ = () => { transportCalls++; };
assert.equal(JSON.parse(log.rows[0][8]).approved.recipient, operator);

properties.set('DD_CENTER_MODE', 'invalid');
assert.throws(approve, /Distribution is disabled/);
properties.set('DD_CENTER_MODE', 'PILOT');
const mail = [];
let quota = 0;
c.MailApp = { getRemainingDailyQuota: () => quota, sendEmail: message => mail.push(message) };
assert.throws(approve, /mapping changed/);
fakeCache.set('report-preview:' + token, JSON.stringify({ ...original, mode: 'PILOT' }));
assert.throws(() => rehearse(rehearsalRouting), /Simulated recipients are disabled/);
assert.throws(approve, /no email quota/);
assert.equal(mail.length, 0);
quota = 1;
const drive = c.DriveApp.getFileById;
c.DriveApp.getFileById = () => { throw new Error('Missing artifact'); };
assert.throws(approve, /Missing artifact/);
c.DriveApp.getFileById = drive;
assert.throws(() => c.approveReportCenterPreview(token, 'Reviewed report', 'https://docs.google.com/spreadsheets/id'), /without links/);
assert.equal(c.approveReportCenterPreview(token, 'Reviewed report', 'Edited text', sales).event, 'Submitted');
assert.deepEqual(mail.map(message => message.to), [operator]);
assert.equal(mail[0].attachments[0], blob);
assert.equal(mail[0].body, 'Edited text\n\nPilot reference: ' + token);
assert.throws(approve, /completed or unresolved/);
assert.deepEqual(clean(c.ddCenterReportStatus_(log.rows, original.scope, original.month, original.revision)).map(row => row.mode),
  ['SIMULATION', 'SIMULATION', 'PILOT']);
const publicActivity = clean(c.ddCenterActivity_(log.rows));
const pilotSubmission = publicActivity.find(row => row.event === 'Submitted' && row.mode === 'PILOT');
assert.equal(pilotSubmission.recipient, operator);
assert.equal(Object.hasOwn(pilotSubmission, 'approved'), false);
assert.equal(Object.hasOwn(pilotSubmission, 'fingerprint'), false);
const legacy = ['2026-12-01T00:00:00Z', 'legacy-attempt', 'scope', '2026-11', '1',
  'Submitted', operator, 'Synthetic account', JSON.stringify({ mode: 'PILOT' })];
assert.equal(c.ddCenterActivity_([legacy])[0].recipient, '');
const tail = Array.from({ length: 100 }, (_, index) => [
  '2026-12-09T00:00:00Z', index === 99 ? 'long-attempt' : 'unrelated-' + index,
  'scope', '2026-11', '1', 'Submitted', operator, 'Synthetic account', '{"mode":"PILOT"}',
]);
const earlierReservation = [...tail.at(-1)];
earlierReservation[5] = 'Sending';
earlierReservation[8] = JSON.stringify({ mode: 'PILOT', approved: { recipient: operator } });
assert.equal(c.ddCenterActivity_([earlierReservation, ...tail])[0].recipient, operator);
const simulationRows = log.rows.filter(row => JSON.parse(row[8]).mode === 'SIMULATION');
log.rows = simulationRows.slice();
c.MailApp.sendEmail = () => {
  assert.throws(approve, /completed or unresolved/);
  throw new Error('Unknown result after mocked MailApp call');
};
assert.equal(approve().event, 'Unconfirmed');
assert.throws(approve, /completed or unresolved/);
const pilotAttempt = log.rows.at(-1)[1];
properties.set('DD_CENTER_MODE', 'SIMULATION');
c.reconcileReportCenterAttempt(pilotAttempt, true, 'Operator confirmed delivery in the mock inbox.');
assert.equal(log.rows.at(-1)[5], 'Confirmed sent');
assert.equal(JSON.parse(log.rows.at(-1)[8]).mode, 'PILOT');
properties.set('DD_CENTER_MODE', 'PILOT');
log.rows = simulationRows.slice();
const realAppend = c.ddCenterAppend_;
c.ddCenterAppend_ = (...args) => {
  if (args[5] === 'Submitted') throw new Error('Interrupted after mock transport');
  return realAppend(...args);
};
c.MailApp.sendEmail = message => mail.push(message);
assert.throws(approve, /Interrupted/);
assert.equal(log.rows.at(-1)[5], 'Sending');
assert.throws(approve, /completed or unresolved/);
c.ddCenterAppend_ = realAppend;

properties.set('DD_CENTER_MODE', 'PRODUCTION');
const readRoster = c.ddCenterRoster_;
Object.assign(customer, { scope: original.scope, accountId: 'account-a' });
const otherCustomer = { ...customer, scope: 'scope-b', accountId: 'account-b', email: 'other-sales@example.test' };
c.ddCenterRoster_ = () => ({ customers: [customer, otherCustomer] });
c.ddCenterResolve_ = resolveReport;
for (const entry of [customer, otherCustomer]) {
  const config = { site: 'datadoghq.com', accountId: entry.accountId };
  properties.set(c.ddReportStateKey_(config, original.month), JSON.stringify({
    deckId: entry === customer ? original.deckId : 'other-deck', draftPdfId: 'draft',
    revision: original.revision, reviewScope: entry.scope, reviewQuality: quality({}),
  }));
}
assert.throws(approve, /Use a Gmail draft/);
assert.throws(() => c.createReportCenterPreview(...slideScope), /Review Slides/);
const productionSource = c.getReportCenterSlideManifest(...slideScope).key;
assert.throws(() => c.prepareReportCenterEmail(otherCustomer.scope, original.month, original.deckId, productionSource),
  /current report revision/);
assert.throws(() => c.createReportCenterPreview(otherCustomer.scope, original.month, original.deckId, productionSource),
  /current report revision/);
assert.equal(c.prepareReportCenterEmail(...slideScope, productionSource).recipient, sales);
customer.email = 'external@example.invalid';
assert.equal(c.prepareReportCenterEmail(...slideScope, productionSource).recipient, '');
customer.email = sales;

const savePdf = c.ddSavePdf_;
const previewFolder = {};
properties.set('DD_CENTER_PREVIEW_FOLDER_ID', 'private-test-folder');
c.DriveApp.getFolderById = id => {
  assert.equal(id, 'private-test-folder');
  return previewFolder;
};
const freshFiles = new Map();
c.DriveApp.getFileById = id => freshFiles.get(id) || drive(id);
c.ddSavePdf_ = (_, folder, filename) => {
  assert.equal(folder, previewFolder);
  const id = crypto.randomUUID();
  const file = { ...drive('pdf'), getId: () => id, getName: () => filename + '.pdf' };
  freshFiles.set(id, file);
  return file;
};
fakeCache.put = fakeCache.set.bind(fakeCache);
customer.name = 'Synthetic / Customer';
const productionPreview = c.createReportCenterPreview(...slideScope, productionSource);
customer.name = 'Synthetic customer';
assert.equal(productionPreview.recipient, sales);
assert.equal(productionPreview.sha256, original.hash);
assert.equal(productionPreview.filename, 'Synthetic Customer - Datadog Usage - Oct 2026.pdf');
customer.shortName = 'SYN';
assert.equal(c.createReportCenterPreview(...slideScope, productionSource).filename, 'SYN - Datadog Usage - Oct 2026.pdf');
customer.shortName = '';
const approveProduction = (recipient = sales) =>
  c.createReportCenterGmailDraft(productionPreview.token, 'Review report', 'Approved PDF', recipient);
const priorMail = mail.length;
const priorRows = log.rows.length;
c.Gmail = { Users: { getProfile: () => ({ emailAddress: operator }) } };
assert.throws(() => c.approveReportCenterPreview(productionPreview.token, 'Subject', 'Body', sales), /Use a Gmail draft/);
assert.throws(() => approveProduction(operator), /reviewed recipient/);
assert.throws(() => approveProduction(otherCustomer.email), /reviewed recipient/);
assert.throws(() => approveProduction(''), /reviewed recipient/);
active = sales;
assert.throws(approveProduction, /access denied/);
active = operator;
const reviewedRevision = slideRevision;
slideRevision = 'production-deck-changed';
assert.throws(approveProduction, /Slides changed/);
slideRevision = reviewedRevision;
bytes = [4, 5, 6];
assert.throws(approveProduction, /PDF changed/);
bytes = [1, 2, 3];
properties.set('DD_CENTER_ALLOWED_DOMAINS', 'another.example.test');
assert.throws(approveProduction, /allowed internal domain/);
properties.set('DD_CENTER_ALLOWED_DOMAINS', 'example.test');
customer.email = 'another@example.test';
assert.throws(approveProduction, /mapping changed/);
customer.email = sales;
customer.enabled = false;
assert.throws(approveProduction, /Enable distribution/);
customer.enabled = true;
assert.equal(mail.length, priorMail);
assert.equal(log.rows.length, priorRows);
delete c.Gmail;
assert.throws(() => c.approveReportCenterPreview(productionPreview.token, 'Subject', 'Body', sales), /Use a Gmail draft/);

// Existing production ledger entries still support the historical archive retry.
const productionReservation = { approved: JSON.parse(fakeCache.get('report-preview:' + productionPreview.token)) };
const pendingArchive = { attempt: crypto.randomUUID() };
c.ddCenterAppend_(log, c.ddCenterAccess_(), pendingArchive.attempt, productionReservation.approved,
  customer.name, 'Sending', productionReservation);
c.ddCenterAppend_(log, c.ddCenterAccess_(), pendingArchive.attempt, productionReservation.approved,
  customer.name, 'Submitted', { archive: { status: 'failed' } });

const iterator = list => {
  const values = [...list];
  return { hasNext: () => values.length > 0, next: () => values.shift() };
};
function fakeFolder(name, access = 'private') {
  const folders = [], files = [];
  let description = '';
  const id = crypto.randomUUID();
  return {
    folders, files, getId: () => id, getName: () => name, isTrashed: () => false, getSharingAccess: () => access,
    getDescription: () => description, setDescription(value) { description = value; return this; },
    setName(value) { name = value; return this; },
    getFolders: () => iterator(folders), getFoldersByName: label => iterator(folders.filter(f => f.getName() === label)),
    createFolder(label) { const folder = fakeFolder(label); folders.push(folder); return folder; },
    getFiles: () => iterator(files), getFilesByName: label => iterator(files.filter(f => f.getName() === label)),
    createFile(source) {
      let parent = this, name = source.name, detail = '';
      const content = [...source.getBytes()];
      const fileId = crypto.randomUUID();
      const file = {
        getId: () => fileId, getName: () => name, isTrashed: () => false, getDescription: () => detail,
        getBlob: () => ({ getBytes: () => content }),
        setName(value) { name = value; return this; },
        setDescription(value) { detail = value; return this; },
        moveTo(destination) {
          parent.files.splice(parent.files.indexOf(file), 1); destination.files.push(file);
          parent = destination; return file;
        },
      };
      files.push(file);
      return file;
    },
  };
}
const rootFolder = c.ddReportRootFolder_;
const fakeRoot = fakeFolder('Usage Reports');
c.DriveApp.Access = { PRIVATE: 'private' };
c.ddReportRootFolder_ = () => fakeFolder('Public root', 'anyone');
const archiveConfig = { site: 'datadoghq.com', accountId: customer.accountId, customer: customer.name, archiveName: 'SYN' };
assert.throws(() => c.ddOutputFolder_(archiveConfig, original.month), /Restricted/);
c.ddReportRootFolder_ = () => fakeRoot;
const workingFolder = c.ddOutputFolder_(archiveConfig, original.month);
const customersFolder = fakeRoot.folders[0];
const customerFolder = customersFolder.folders[0];
const monthFolder = customerFolder.folders[0].folders[0];
assert.equal(customersFolder.getName(), 'Customers');
assert.equal(customerFolder.getName(), 'SYN');
assert.equal(monthFolder.getName(), '10 - October');
assert.equal(workingFolder.getName(), 'Working');
assert.equal(c.ddOutputFolder_({ ...archiveConfig, archiveName: 'RENAMED' }, original.month), workingFolder);
assert.equal(customerFolder.getName(), 'RENAMED');
const otherWorking = c.ddOutputFolder_({ ...archiveConfig, accountId: otherCustomer.accountId, archiveName: 'RENAMED' }, original.month);
assert.notEqual(otherWorking.getId(), workingFolder.getId());

properties.set('DD_REPORT_FOLDER_ID', 'synthetic-output-root');
const archived = c.retryReportCenterArchive(pendingArchive.attempt);
assert.equal(archived.status, 'saved');
assert.equal(c.retryReportCenterArchive(pendingArchive.attempt).fileId, archived.fileId);
assert.equal(monthFolder.files.length, 1);
assert.equal(monthFolder.files[0].getName(), productionPreview.filename);
assert.deepEqual(monthFolder.files[0].getBlob().getBytes(), bytes);
const nextApproved = { ...productionReservation.approved, revision: 2, name: 'SYN - Datadog Usage - Oct 2026.pdf' };
c.ddCenterArchive_(c.ddCenterAccess_(), crypto.randomUUID(), nextApproved, blob);
assert.equal(monthFolder.files.length, 1);
assert.equal(monthFolder.files[0].getName(), nextApproved.name);
assert.equal(workingFolder.files[0].getId(), archived.fileId);
assert.match(workingFolder.files[0].getName(), /Rev 1\.pdf$/);

const beforeGmailRows = log.rows;
log.rows = beforeGmailRows.slice(0, priorRows);
let gmailDraftCalls = 0;
let sentMessages = [];
let sentPdf = bytes;
let sentTo = sales;
let sentCc = 'Coworker <colleague@example.test>';
let sentBcc = '';
let referencePresent = true;
let draftVisible = true;
let gmailError = false;
let gmailCalls = 0;
let createResponseLost = false;
let mailboxOwner = operator;
let rawDraft;
let currentReference;
c.Gmail = { Users: {
  getProfile: () => ({ emailAddress: mailboxOwner }),
  Drafts: {
    create: ({ message }, mailbox) => {
      assert.equal(mailbox, 'me');
      gmailDraftCalls++;
      rawDraft = Buffer.from(message.raw, 'base64url').toString('utf8');
      currentReference = JSON.parse(log.rows.at(-1)[8]).gmailReference;
      if (createResponseLost) throw new Error('Response lost after simulated create');
      return { id: 'synthetic-gmail-draft' };
    },
    list: () => ({ drafts: draftVisible ? [{ id:'synthetic-gmail-draft', message:{ id:'edited-draft-message' } }] : [] }),
  },
  Messages: {
    list: (mailbox, options) => {
      gmailCalls++;
      if (gmailError) throw new Error('Synthetic Gmail outage');
      assert.equal(mailbox, 'me');
      assert.equal(options.q, '"' + currentReference + '"');
      const ids = options.labelIds[0] === 'DRAFT' ? (draftVisible ? ['edited-draft-message'] : []) : sentMessages;
      return { messages: ids.map(id => ({ id })) };
    },
    get: (_, id) => ({ id, labelIds: [id === 'edited-draft-message' ? 'DRAFT' : 'SENT'], payload: { headers: [
      { name: 'From', value: 'Operator <' + operator + '>' }, { name: 'To', value: 'Sales <' + sentTo + '>' },
      { name: 'Cc', value: sentCc }, ...(sentBcc ? [{ name:'Bcc', value:sentBcc }] : []),
      { name: 'Subject', value: 'Edited subject' },
    ], parts: [
      { mimeType: 'text/plain', body: { data: Buffer.from('Edited in Gmail' +
        (referencePresent ? '\n\nReport Center reference: ' + currentReference : '')).toString('base64url') } },
      { mimeType: 'text/html', body: { data: Buffer.from('<p>Edited in Gmail</p>').toString('base64url') } },
      { mimeType: 'image/png', filename: 'signature.png', headers: [{ name:'Content-ID', value:'<signature>' }] },
      { mimeType: 'application/pdf', filename: 'final.pdf', body: { attachmentId: 'fixture-attachment', size: sentPdf.length } },
    ] } }),
    Attachments: { get: () => ({ data: Buffer.from(sentPdf).toString('base64url') }) },
  },
} };
c.Utilities.base64EncodeWebSafe = value => Buffer.from(value).toString('base64url');
assert.equal(c.reconcileReportCenterGmail().checked, 0);
assert.equal(gmailCalls, 0);
properties.set('DD_CENTER_MODE', 'SIMULATION');
assert.throws(approveProduction, /disabled in this mode/);
properties.set('DD_CENTER_MODE', 'PRODUCTION');
mailboxOwner = sales;
assert.throws(approveProduction, /mailbox does not match/);
mailboxOwner = operator;
const priorMailCount = mail.length;
const gmailDraft = approveProduction();
assert.equal(gmailDraft.event, 'Gmail draft');
assert.match(rawDraft, /^From: operator@example\.test\r\nTo: sales@example\.test/);
const draftBody = /Content-Transfer-Encoding: base64\r\n\r\n([\s\S]+?)\r\n--/.exec(rawDraft)[1];
assert.match(Buffer.from(draftBody, 'base64').toString(), /Report Center reference: RC[0-9a-f]{32}/);
assert.equal(approveProduction().attempt, gmailDraft.attempt);
assert.equal(gmailDraftCalls, 1);
assert.equal(mail.length, priorMailCount);
const verify = () => c.verifyReportCenterGmailDelivery(gmailDraft.attempt);
assert.equal(verify().verified, false);
assert.equal(log.rows.at(-1)[5], 'Gmail draft');
draftVisible = false;
assert.match(verify().issue, /deleted, scheduled, or missing/);
assert.equal(log.rows.at(-1)[5], 'Gmail verification required');
const exceptionRows = log.rows.length;
assert.equal(verify().verified, false);
assert.equal(log.rows.length, exceptionRows);
sentMessages = ['one'];
referencePresent = false;
assert.equal(verify().verified, false);
referencePresent = true;
gmailError = true;
assert.match(verify().issue, /could not complete/);
gmailError = false;
sentMessages = ['one', 'two'];
assert.match(verify().issue, /Multiple Gmail Sent/);
assert.deepEqual(JSON.parse(log.rows.at(-1)[8]).sentMessageIds, ['one','two']);
sentMessages = ['one'];
sentTo = 'another@example.test';
assert.match(verify().issue, /distribution rules/);
assert.deepEqual(JSON.parse(log.rows.at(-1)[8]).to, [sentTo]);
sentTo = sales;
sentPdf = [8, 8];
assert.match(verify().issue, /does not match the approved PDF/);
sentPdf = bytes;
sentCc = 'wrong@outside.test';
assert.match(verify().issue, /distribution rules/);
sentCc = '"Coworker, A." <colleague@example.test>, second@example.test';
sentBcc = 'blind@example.test';
assert.match(verify().issue, /distribution rules/);
assert.deepEqual(JSON.parse(log.rows.at(-1)[8]).bcc, [sentBcc]);
sentBcc = '';
slideRevision = 'stale-after-send';
assert.match(verify().issue, /revision or Slides/);
slideRevision = reviewedRevision;
let triggerHandler;
const beforeTrigger = c.ScriptApp;
c.ScriptApp = {
  getProjectTriggers: () => triggerHandler ? [{ getHandlerFunction: () => triggerHandler }] : [],
  newTrigger: handler => ({ timeBased: () => ({ everyMinutes: minutes => {
    assert.equal(minutes, 15);
    return { create: () => { triggerHandler = handler; } };
  } }) }),
};
assert.equal(c.installReportCenterGmailReconciliation().installed, true);
assert.equal(c.installReportCenterGmailReconciliation().installed, true);
assert.equal(triggerHandler, 'reconcileReportCenterGmailScheduled_');
effective = sales;
assert.throws(() => c[triggerHandler](), /configured operator/);
effective = operator;
active = '';
properties.set('DD_CENTER_GMAIL_RECONCILE', JSON.stringify({until:Date.now()+10000}));
assert.equal(c[triggerHandler]().busy, true);
properties.delete('DD_CENTER_GMAIL_RECONCILE');
assert.equal(c[triggerHandler]().checked, 1);
c.ScriptApp = beforeTrigger;
active = operator;
const verifiedGmail = verify();
assert.equal(verifiedGmail.verified, true);
assert.equal(verifiedGmail.archive.status, 'saved');
assert.equal(verify().archive.fileId, verifiedGmail.archive.fileId);
assert.deepEqual(clean(c.ddCenterActivity_(log.rows)[0].cc), ['colleague@example.test', 'second@example.test']);
const audit = JSON.parse(log.rows.at(-1)[8]);
assert.equal(audit.gmailMessageId, 'one');
assert.equal(audit.sentSubject, 'Edited subject');
assert.match(audit.sentText, /^Edited in Gmail/);
assert.equal(audit.sentHtml, '<p>Edited in Gmail</p>');
assert.equal(audit.attachment, productionPreview.filename);
assert.equal(mail.length, priorMailCount);
assert.equal(c.reconcileReportCenterGmail().checked, 0);

// Recover the same draft after a timeout, including after a native save changes the Gmail message ID.
log.rows = beforeGmailRows.slice(0, priorRows);
createResponseLost = true;
draftVisible = true;
sentMessages = [];
const uncertainDraft = approveProduction();
assert.equal(uncertainDraft.event, 'Gmail draft unconfirmed');
assert.equal(approveProduction().attempt, uncertainDraft.attempt);
assert.equal(c.verifyReportCenterGmailDelivery(uncertainDraft.attempt).verified, false);
assert.equal(log.rows.at(-1)[5], 'Gmail draft');
assert.equal(JSON.parse(log.rows.at(-1)[8]).gmailDraftId, 'synthetic-gmail-draft');
assert.equal(gmailDraftCalls, 2);

// Direct production send uses the reviewed PDF, records the attempt before Gmail, and saves routing by customer.
log.rows = beforeGmailRows.slice(0, priorRows);
let directCalls = 0;
let loseSendResponse = false;
c.Gmail.Users.Messages.send = ({ raw }, mailbox) => {
  directCalls++;
  assert.equal(mailbox, 'me');
  assert.equal(log.rows.at(-1)[5], 'Gmail send pending');
  currentReference = JSON.parse(log.rows.at(-1)[8]).gmailReference;
  const mime = Buffer.from(raw, 'base64url').toString('utf8');
  assert.match(mime, /To: sales@example\.test\r\nCc: colleague@example\.test\r\nBcc: archive@example\.test/);
  assert.match(mime, /Content-Type: multipart\/alternative/);
  const htmlPart = /Content-Type: text\/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]+?)\r\n--/.exec(mime)[1];
  assert.equal(Buffer.from(htmlPart, 'base64').toString('utf8'),
    '<p><strong>Custom</strong> message</p><p>Report Center reference: ' + currentReference + '</p>');
  if (loseSendResponse) throw new Error('Synthetic response lost');
  return { id: 'one' };
};
const routing = { to: [sales], cc: ['colleague@example.test'], bcc: ['archive@example.test'] };
const sendDirect = (recipients = routing, save = true, html = '<p><strong>Custom</strong> message</p>') => c.sendReportCenterEmail(
  productionPreview.token, 'Custom subject', 'Custom message', sales, recipients, save, html);
assert.throws(() => sendDirect(routing, true, '<p style="color:red">Custom message</p>'), /valid formatted message/);
assert.throws(() => sendDirect({ ...routing, cc: [sales.toUpperCase()] }), /duplicate recipients/);
assert.throws(() => sendDirect({ ...routing, bcc: ['someone@external.test'] }), /allowed internal domain/);
assert.equal(directCalls, 0);
loseSendResponse = true;
const ambiguousSend = sendDirect();
assert.equal(ambiguousSend.event, 'Gmail send unconfirmed');
assert.equal(c.ddCenterSavedRouting_(c.ddCenterAccess_(), slideScope[0], sales), null);
assert.throws(() => sendDirect(), /completed or unresolved/);
assert.equal(directCalls, 1);
log.rows = beforeGmailRows.slice(0, priorRows);
loseSendResponse = false;
const direct = sendDirect();
assert.equal(direct.event, 'Gmail submitted');
assert.equal(direct.defaultsSaved, true);
const directContext = c.ddCenterAccess_();
assert.deepEqual(clean(c.ddCenterSavedRouting_(directContext, slideScope[0], sales)), routing);
assert.equal(c.ddCenterSavedRouting_(directContext, 'different-customer', sales), null);
assert.equal(c.ddCenterSavedRouting_(directContext, slideScope[0], operator), null);
assert.deepEqual(clean(c.createReportCenterPreview(...slideScope, productionSource).savedRouting), routing);
assert.throws(() => sendDirect(), /completed or unresolved/);
assert.equal(directCalls, 2);
sentTo = sales;
sentCc = routing.cc[0];
sentBcc = routing.bcc[0];
sentMessages = ['one'];
assert.equal(c.verifyReportCenterGmailDelivery(direct.attempt).verified, true);
assert.equal(log.rows.at(-1)[5], 'Confirmed sent');
assert.equal(JSON.parse(log.rows.at(-1)[8]).direct, true);
sentBcc = '';
properties.delete(c.ddCenterRoutingKey_(slideScope[0]));

assert.equal(mail.length, priorMailCount);
delete c.Gmail;
log.rows = beforeGmailRows;

properties.delete('DD_REPORT_FOLDER_ID');
c.ddReportRootFolder_ = rootFolder;

const firstSimulation = simulationRows.find(row => row[5] === 'Simulated');
assert.throws(() => c.createReportCenterPreview(...slideScope, productionSource, firstSimulation[1]), /requires SIMULATION/);
properties.set('DD_CENTER_MODE', 'PILOT');
assert.throws(() => c.createReportCenterPreview(...slideScope, productionSource, firstSimulation[1]), /requires SIMULATION/);
properties.set('DD_CENTER_MODE', 'SIMULATION');
assert.throws(() => c.createReportCenterPreview(...slideScope, productionSource, crypto.randomUUID()), /completed or unresolved/);
fakeCache.set('report-preview:' + token, JSON.stringify(original));
assert.throws(approve, /completed or unresolved/);
const exportRepeat = prior => c.createReportCenterPreview(...slideScope, productionSource, prior);
const runRepeat = preview => c.approveReportCenterPreview(preview.token, 'Repeat subject', 'Repeat text');
const repeat = exportRepeat(firstSimulation[1]);
const competingRepeat = exportRepeat(firstSimulation[1]);
assert.equal(repeat.filename, competingRepeat.filename);
assert.notEqual(repeat.pdfUrl, competingRepeat.pdfUrl);
assert.equal(repeat.simulationAfter, firstSimulation[1]);
const noLiveEmail = mail.length;
const repeatedSimulation = runRepeat(repeat);
assert.equal(repeatedSimulation.event, 'Simulated');
assert.notEqual(repeatedSimulation.attempt, firstSimulation[1]);
assert.equal(mail.length, noLiveEmail);
assert(log.rows.includes(firstSimulation));
assert.equal(JSON.parse(log.rows.at(-2)[8]).approved.simulationAfter, firstSimulation[1]);
assert.throws(() => runRepeat(repeat), /completed or unresolved/);
assert.throws(() => runRepeat(competingRepeat), /completed or unresolved/);
assert.throws(() => exportRepeat(firstSimulation[1]), /completed or unresolved/);
const retryAfterUncertain = exportRepeat(repeatedSimulation.attempt);
c.ddCenterMockTransport_ = () => { throw new Error('Uncertain mock result'); };
const uncertainRepeat = runRepeat(retryAfterUncertain);
assert.equal(uncertainRepeat.event, 'Unconfirmed');
assert.throws(() => exportRepeat(repeatedSimulation.attempt), /completed or unresolved/);
c.reconcileReportCenterAttempt(uncertainRepeat.attempt, false, 'Mock transport confirmed no submission.');
assert.throws(() => runRepeat(retryAfterUncertain), /completed or unresolved/);
c.ddCenterMockTransport_ = () => {};
assert.equal(runRepeat(exportRepeat(repeatedSimulation.attempt)).event, 'Simulated');
assert.equal(mail.length, noLiveEmail);
c.ddSavePdf_ = savePdf;
c.DriveApp.getFileById = drive;

// Shared Drive preview creation and reads use a Limited access folder and fail closed on ACL changes.
const sharedRootId = 'synthetic-shared-root';
const sharedFolder = { id: 'synthetic-review-folder', name: '_Report Center Review', driveId: 'synthetic-drive',
  parents: [sharedRootId], mimeType: 'application/vnd.google-apps.folder', inheritedPermissionsDisabled: false,
  capabilities: { canDisableInheritedPermissions: true, canListChildren: true, canShare: true } };
const sharedFiles = new Map([[sharedRootId, { driveId: sharedFolder.driveId, mimeType: sharedFolder.mimeType }],
  [sharedFolder.id, sharedFolder]]);
let sharedPermissions = [
  { type: 'group', role: 'organizer' },
  { type: 'user', role: 'writer', emailAddress: operator },
];
let folderHasContent = true;
let sharedUploads = 0;
let extraFileAccess = false;
c.Drive = {
  Files: {
    get: (id, options) => {
      assert.equal(options.supportsAllDrives, true);
      return sharedFiles.get(id);
    },
    list: query => query.q.includes("name = '_Report Center Review'") ? { files: [sharedFolder] } :
      { files: folderHasContent ? [{ id: 'existing-file' }] : [] },
    update: (change, id, media, options) => {
      assert.equal(options.supportsAllDrives, true);
      Object.assign(sharedFiles.get(id), change);
    },
    create: (metadata, attachment, options) => {
      assert.equal(options.supportsAllDrives, true);
      assert.deepEqual(clean(metadata.parents), [sharedFolder.id]);
      const id = 'shared-pdf-' + ++sharedUploads;
      sharedFiles.set(id, { ...metadata, id, driveId: sharedFolder.driveId, size: String(attachment.getBytes().length),
        capabilities: { canShare: true } });
      return { id };
    },
  },
  Permissions: { list: (id, options) => {
    assert.equal(options.supportsAllDrives, true);
    assert.equal(options.includePermissionsForView, 'published');
    if (!options.pageToken) return { permissions: id === sharedFolder.id ? [{ type: 'group', role: 'reader', view: 'metadata' }] : [],
      nextPageToken: 'next' };
    return { permissions: extraFileAccess && id.startsWith('shared-pdf-')
      ? [...sharedPermissions, { type: 'user', role: 'reader', emailAddress: sales }]
      : sharedPermissions };
  } },
};
const originalFetch = c.UrlFetchApp.fetch;
const originalScriptApp = c.ScriptApp;
const originalPdfExport = c.ddExportPdfBlob_;
let sharedDownloads = 0;
c.UrlFetchApp.fetch = (url, options) => {
  assert.match(url, /^https:\/\/www.googleapis.com\/drive\/v3\/files\/shared-pdf-\d+\?alt=media&supportsAllDrives=true$/);
  assert.equal(options.headers.Authorization, 'Bearer mock-token');
  assert.equal(options.followRedirects, false);
  sharedDownloads++;
  return { getResponseCode: () => 200, getBlob: () => blob };
};
c.ScriptApp = { getOAuthToken: () => 'mock-token' };
c.ddExportPdfBlob_ = () => blob;
properties.set('DD_REPORT_FOLDER_ID', sharedRootId);
const oldPreviewFolder = properties.get('DD_CENTER_PREVIEW_FOLDER_ID');
assert.throws(() => c.setupReportCenterSharedPreview(), /empty folder/);
assert.equal(properties.get('DD_CENTER_PREVIEW_FOLDER_ID'), oldPreviewFolder);
folderHasContent = false;
sharedPermissions.push({ type: 'group', role: 'writer' });
assert.throws(() => c.setupReportCenterSharedPreview(), /operator and Shared Drive Managers/);
assert.equal(properties.get('DD_CENTER_PREVIEW_FOLDER_ID'), oldPreviewFolder);
sharedPermissions.pop();
assert.equal(c.setupReportCenterSharedPreview(), 'https://drive.google.com/drive/folders/' + sharedFolder.id);
assert.equal(properties.get('DD_CENTER_PREVIEW_FOLDER_ID'), sharedFolder.id);
sharedFolder.inheritedPermissionsDisabled = false;
assert.throws(() => c.createReportCenterPreview(...slideScope, productionSource), /Limited access/);
assert.equal(sharedUploads, 0);
sharedFolder.inheritedPermissionsDisabled = true;
const sharedPreview = c.createReportCenterPreview(...slideScope, productionSource);
assert.equal(sharedUploads, 1);
assert.equal(c.readReportCenterPreview(sharedPreview.token), 'AQID');
const pdfId = JSON.parse(fakeCache.get('report-preview:' + sharedPreview.token)).pdfId;
sharedPermissions.push({ type: 'anyone', role: 'reader', view: 'published' });
assert.throws(() => c.readReportCenterPreview(sharedPreview.token), /operator and Shared Drive Managers/);
assert.equal(sharedDownloads, 1);
sharedPermissions.pop();
extraFileAccess = true;
assert.throws(() => c.readReportCenterPreview(sharedPreview.token), /operator and Shared Drive Managers/);
assert.equal(sharedDownloads, 1);
extraFileAccess = false;
const sharedFile = sharedFiles.get(pdfId);
sharedFile.parents = ['different-folder'];
assert.throws(() => c.readReportCenterPreview(sharedPreview.token), /PDF changed/);
sharedFile.parents = [sharedFolder.id];
assert.equal(c.ddCenterArchiveSource_(c.ddCenterAccess_(), { pdfId, hash: sharedPreview.sha256 }), blob);
assert.equal(sharedDownloads, 2);
assert.equal(mail.length, noLiveEmail);
c.UrlFetchApp.fetch = originalFetch;
c.ScriptApp = originalScriptApp;
c.ddExportPdfBlob_ = originalPdfExport;
delete c.Drive;
properties.set('DD_CENTER_PREVIEW_FOLDER_ID', oldPreviewFolder);
properties.delete('DD_REPORT_FOLDER_ID');

properties.delete('DD_CENTER_MODE');
c.ddCenterRoster_ = readRoster;

assert.equal(c.ddCenterEmailCopy_({ name: 'Fixture', pic: 'Sales PIC' }, '2026-10').subject,
  'Datadog Monthly Usage Report – Fixture | October 2026');

const order = [];
c.ddBatchWorkbook_ = () => ({});
c.ddCustomersSheet_ = () => {};
c.ScriptApp = {
  getProjectTriggers: () => [{ getHandlerFunction: () => 'generatePreviousMonthDatadogReports' }],
  newTrigger: name => {
    order.push(name);
    const chain = { timeBased: () => chain, onMonthDay: day => (order.push(day), chain),
      atHour: hour => (order.push(hour), chain), inTimezone: zone => (order.push(zone), chain),
      create: () => order.push('Created') };
    return chain;
  },
  deleteTrigger: () => order.push('Replaced'),
};
c.installMonthlyDatadogCustomerBatch();
assert.deepEqual(order, ['generatePreviousMonthDatadogReports', 5, 9, 'Asia/Jakarta', 'Created', 'Replaced']);
assert.equal(c.ddReportCenterDigestUrl_(), '');
properties.set('DD_CENTER_URL', 'https://example.test/exec');
assert.equal(c.ddReportCenterDigestUrl_(), '');
properties.set('DD_CENTER_URL', 'https://script.google.com/macros/s/synthetic-id/exec');
assert.equal(c.ddReportCenterDigestUrl_(), 'https://script.google.com/macros/s/synthetic-id/exec');
for (const url of [
  'https://script.google.com/macros/s/synthetic-id/exec',
  'https://script.google.com/a/macros/berca.co.id/s/synthetic-id/exec',
  'https://script.google.com/a/macros/ops.example.test/s/id_2/exec',
]) {
  properties.set('DD_CENTER_URL', url);
  assert.equal(c.ddReportCenterDigestUrl_(), url);
}
for (const url of [
  'http://script.google.com/macros/s/id/exec',
  'https://script.google.com.evil.test/macros/s/id/exec',
  'https://script.google.com@evil.test/macros/s/id/exec',
  'https://script.google.com:443/macros/s/id/exec',
  'https://script.google.com/a/macros/example..test/s/id/exec',
  'https://script.google.com/a/macros/-example.test/s/id/exec',
  'https://script.google.com/a/macros/example.test/s/id/dev',
  'https://script.google.com/macros/s/id/exec?next=https://evil.test',
  'https://script.google.com/macros/s/id/exec#fragment',
  'https://script.google.com/macros/s/id/exec/extra',
]) {
  properties.set('DD_CENTER_URL', url);
  assert.equal(c.ddReportCenterDigestUrl_(), '', url);
}

const digestMonth = '2026-11';
const digestCenterUrl = 'https://script.google.com/macros/s/synthetic-id/exec';
const digestWorkbookUrl = 'https://docs.google.com/spreadsheets/d/synthetic-workbook/edit';
const digestRoster = {};
const digestBook = { getId: () => 'synthetic-digest', getUrl: () => digestWorkbookUrl, getSheetByName: () => digestRoster };
const digestConfig = { site: 'datadoghq.com', accountId: 'digest-a' };
const digestScope = c.ddCustomerScopeKey_(digestConfig);
const actualHistoryTable = c.ddHistoryTable_;
const digestOriginalRoster = c.ddCenterRoster_;
const digestOriginalHistory = c.ddCenterHistory_;
const digestOriginalEvents = c.ddCenterEvents_;
c.ddCenterRoster_ = () => ({ customers: [{ scope: digestScope, enabled: true, pic: 'Sales', email: sales }] });
c.ddCenterHistory_ = () => [
  ['', digestMonth, 'v1', '', '', 'https://docs.google.com/presentation/d/retired-deck/edit', '', '', digestScope],
  ['', digestMonth, 'v2', '', '', 'https://docs.google.com/presentation/d/current-deck/edit', '', '', digestScope],
];
c.ddCenterEvents_ = () => ({ rows: [] });
c.ddHistoryTable_ = sheet => sheet === digestRoster ? [
  [true, 'Synthetic & Co. <East>', digestConfig.accountId, '', '', digestMonth, 'Recorded'],
  [true, 'Synthetic follow-up', 'digest-b', '', '', digestMonth, 'Failed: usage unavailable or incomplete for this account'],
] : [];
const digestStateKey = c.ddReportStateKey_(digestConfig, digestMonth);
const digestState = { deckId: 'current-deck', draftPdfId: 'current-draft', revision: 2,
  reviewScope: digestScope, reviewQuality: { blocks: [] } };
properties.set(digestStateKey, JSON.stringify(digestState));
properties.set('DD_CENTER_URL', digestCenterUrl);
const digest = c.ddDatadogBatchDigest_(digestBook, digestMonth, digestConfig.site);
assert.equal(digest.subject, '[Report Center] Review Laporan Datadog | November 2026');
const digestHtml = c.ddBatchDigestHtml_(digest);
assert.match(digestHtml, /1 laporan siap ditinjau dan 1 laporan memerlukan tindakan\./);
assert.match(digestHtml, /Synthetic &amp; Co\. &lt;East&gt;/);
assert.match(digestHtml, /src="cid:datadogLogo"[^>]+alt="Datadog"/);
assert.match(digestHtml, /cid:reportCenterMark/);
assert(digestHtml.indexOf('Perlu tindakan (1)') < digestHtml.indexOf('Siap ditinjau (1)'));
assert(digestHtml.indexOf('href="' + digestCenterUrl) < digestHtml.indexOf('Perlu tindakan (1)'));
assert(digestHtml.includes('href="' + digestCenterUrl + '"'));
assert(digestHtml.includes('href="' + digestWorkbookUrl + '"'));
assert(!/drive\.google\.com|current-draft|<East>/.test(digestHtml));
assert(!/Buka Report Center|Perlu tindakan \(0\)/.test(c.ddBatchDigestHtml_({ ...digest, centerUrl: '', followUp: [] })));
assert.match(c.ddBatchDigestText_(digest), /Buka Report Center: https:/);
assert.match(c.ddBatchDigestText_(digest), /Data penggunaan belum tersedia atau belum lengkap\./);
properties.set(digestStateKey, JSON.stringify({ ...digestState, reviewQuality: { blocks: ['The billing month is incomplete.'] } }));
const blockedDigest = c.ddDatadogBatchDigest_(digestBook, digestMonth, digestConfig.site);
assert.equal(blockedDigest.ready.length, 0);
assert(blockedDigest.followUp[0].reasons.includes('Periode penagihan belum lengkap.'));
properties.set(digestStateKey, JSON.stringify(digestState));
const sentDigests = [];
const digestProperties = new Map([['DD_REPORT_EMAIL_TO', operator], ['DD_REPORT_EMAIL_CC', operator + ',' + sales],
  ['DD_SITE', digestConfig.site], ['DD_CENTER_URL', digestCenterUrl], ['DD_CENTER_ALLOWED_DOMAINS', 'example.test'],
  [digestStateKey, JSON.stringify(digestState)]]);
const digestProps = { getProperty: key => digestProperties.get(key), setProperty: (key, value) => digestProperties.set(key, value) };
const previousMailApp = c.MailApp;
c.MailApp = { getRemainingDailyQuota: () => 2, sendEmail: message => sentDigests.push(message) };
assert.equal(c.ddSendDatadogBatchEmail_(digestBook, digestMonth, digestProps).sent, true);
assert.equal(c.ddSendDatadogBatchEmail_(digestBook, digestMonth, digestProps).sent, false);
assert.equal(sentDigests.length, 1);
assert.equal(sentDigests[0].to, operator);
assert.equal(sentDigests[0].cc, sales);
assert.equal(sentDigests[0].subject, digest.subject);
assert.equal(sentDigests[0].htmlBody, digestHtml);
assert.equal(sentDigests[0].body, c.ddBatchDigestText_(digest));
assert.deepEqual(Object.keys(sentDigests[0].inlineImages), ['datadogLogo', 'reportCenterMark']);
for (const image of Object.values(sentDigests[0].inlineImages)) {
  assert.equal(image.mimeType, 'image/png');
  assert.equal(image.data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
}
c.MailApp = previousMailApp;
c.ddHistoryTable_ = actualHistoryTable;
c.ddCenterRoster_ = digestOriginalRoster;
c.ddCenterHistory_ = digestOriginalHistory;
c.ddCenterEvents_ = digestOriginalEvents;
properties.delete(digestStateKey);
properties.delete('DD_CENTER_URL');

const customerRow = [false, 'Synthetic customer', 'account-a', '', '', '', '', '', 'Sales PIC', sales, false];
const touchedColumns = [];
const rosterSheet = {
  getRange(row, column) {
    return { setValue(value) { touchedColumns.push(column); customerRow[column - 1] = value; } };
  },
};
c.ddCustomersSheet_ = () => rosterSheet;
c.ddHistoryTable_ = () => [customerRow];
c.ddSyncCustomerRows_(book, new Map([['account-a', 'Synthetic customer']]), '2026-10');
assert.equal(customerRow[0], true);
assert.deepEqual(touchedColumns, [1]);
assert.deepEqual(customerRow.slice(8), ['Sales PIC', sales, false]);

const settings = new Map([['DD_SITE', 'datadoghq.com']]);
c.PropertiesService.getScriptProperties = () => ({
  getProperty: key => settings.get(key) || null, setProperty: (key, value) => settings.set(key, value),
  deleteProperty: key => settings.delete(key), getKeys: () => [...settings.keys()],
});
const batchBook = { getId: () => 'synthetic-workbook' };
c.ddBatchWorkbook_ = () => batchBook;
c.ddDiscoverDatadogCustomers_ = () => ({ accounts: new Map() });
c.ddSyncCustomerRows_ = () => {};
const queued = ['a', 'b'].map(key => ({ key, row: 2, overrides: { DD_ACCOUNT_PUBLIC_ID: key } }));
c.ddBatchCustomers_ = () => ({ sheet: {}, customers: queued });
c.ddBatchResumeTrigger_ = () => {};
c.ddBatchInvestigationModels_ = () => new Map(queued.map(cust => [cust.key, { rows: [] }]));
c.ddReportConfig_ = overrides => ({ accountId: overrides.DD_ACCOUNT_PUBLIC_ID });
const completed = [];
c.ddGenerateReportLocked_ = (month, regenerate, config, load) => {
  assert.deepEqual(clean(load()), { rows: [] });
  completed.push(config.accountId);
  return { historyRecorded: true };
};
c.ddWriteBatchStatus_ = (_, row, month, status) => assert.equal(status, 'Recorded');
let digests = 0;
c.ddSendDatadogBatchEmail_ = () => {
  assert.deepEqual(completed, ['a', 'b']);
  digests++;
};
assert.deepEqual(clean(c.ddRunCustomerBatch_('2026-10', null, true)), { processed: 2, remaining: 0 });
assert.equal(digests, 1);
const ammanSettings = new Map();
const ammanConfig = { accountId: 'amman-test', props: { getProperty: key => ammanSettings.get(key) } };
c.ddAmmanInvestigationInputs_ = month => {
  assert.equal(month, '2026-11');
  return { book: batchBook, config: ammanConfig, month, model: { rows: [] } };
};
c.ddBatchCustomers_ = () => ({ customers: [...queued, { overrides: { DD_ACCOUNT_PUBLIC_ID: 'amman-test' } }] });
c.ddReportConfig_ = overrides => {
  assert.equal(overrides.DD_ACCOUNT_PUBLIC_ID, 'amman-test');
  return ammanConfig;
};
c.ddInvestigateExtraUsage_ = () => ({ products: [], completedDays: 0, requestedDays: 0 });
c.ddReportStateKey_ = () => 'fixture-amman-state';
let regenerations = 0;
c.ddGenerateReportLocked_ = (month, regenerate, config, load) => {
  assert.equal(month, '2026-11');
  assert.equal(regenerate, true);
  assert.equal(config, ammanConfig);
  assert.equal(load().usageInvestigation.products.length, 0);
  regenerations++;
  return 'regenerated';
};
assert.throws(() => c.regenerateNovember2026AmmanReport(), /could not be verified/);
ammanSettings.set('fixture-amman-state', '{"deckId":"old","draftPdfId":"old-pdf"}');
ammanSettings.set('DD_CUSTOMER_BATCH_JOB', '{}');
assert.throws(() => c.regenerateNovember2026AmmanReport(), /monthly batch/);
ammanSettings.delete('DD_CUSTOMER_BATCH_JOB');
assert.equal(c.regenerateNovember2026AmmanReport(), 'regenerated');
ammanSettings.set('fixture-amman-state', '{"deckId":"new","draftPdfId":"new-pdf","reviewQuality":{}}');
assert.throws(() => c.regenerateNovember2026AmmanReport(), /already has billing review metadata/);
assert.equal(regenerations, 1);
assert.equal(digests, 1);
console.log('Report Center tests passed (local mocks only).');
