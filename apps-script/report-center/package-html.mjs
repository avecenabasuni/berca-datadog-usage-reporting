import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

const built = new URL('./dist/index.html', import.meta.url);
const html = fs.readFileSync(built,'utf8').replace(/<script type="module" crossorigin>/g,'<script type="module">');
if (/<(?:script|link)\b[^>]+(?:src|href)=/i.test(html) || !/<script type="module">/.test(html)) {
  throw new Error('Apps Script requires a complete inline client bundle.');
}
// HTML Service can discard markup-level viewport tags. The existing doGet sets it.
const editorcnLicense = fs.readFileSync(new URL('./src/components/editorcn/LICENSE',import.meta.url),'utf8').trim();
const result = html.trimEnd()+'\n<!-- editorcn Email Composer\n'+editorcnLicense+'\n-->\n';
const artifact = new URL('../ReportCenterReact.html', import.meta.url);
fs.writeFileSync(artifact,result);
console.log(JSON.stringify({ artifact:'apps-script/ReportCenterReact.html', bytes:Buffer.byteLength(result),
  gzipBytes:gzipSync(result).length, sha256:createHash('sha256').update(result).digest('hex') }));
