// Repackage the pinned Mozilla distribution for manual import into Apps Script.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');

const root = process.argv[2];
assert(root, 'Pass the extracted pdfjs-dist@6.5.438 package directory.');
const read = (filename, sha256) => {
  const bytes = fs.readFileSync(path.join(root, filename));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, filename);
  return bytes;
};
const main = read('legacy/build/pdf.min.mjs', '522ad2c83bc8a0010e7f0cc60d0892b77c8d2bf2c9702dc12288311d94270f42');
const worker = read('legacy/build/pdf.worker.min.mjs', 'b4c8353ded0d88d2e2009574a29eb4e0c3ff7e942ecdf51ef5f71566a9667f31');
const license = read('LICENSE', '0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594');
const compress = bytes => gzipSync(bytes, { level: 9 }).toString('base64').match(/.{1,4096}/g);
const assets = { version: '6.5.438', main: compress(main), worker: compress(worker) };
fs.writeFileSync(path.join(__dirname, 'src', 'ReportCenterPdfRuntime.html'),
  '<!-- Generated from pdfjs-dist@6.5.438.\n' + license.toString().trimEnd() + '\n-->\n' +
  '<script type="application/json">\n' + JSON.stringify(assets,null,2) + '\n</script>\n');
