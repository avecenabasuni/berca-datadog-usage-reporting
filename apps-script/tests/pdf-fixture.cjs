// Synthetic image-heavy PDFs from the isolated Report Center feasibility benchmark.
const { deflateSync } = require('node:zlib');

function reviewPage(index) {
  const rows = [['Infrastructure',52],['APM Enterprise',68],['Log indexing',40]];
  const commands = [
    '0.5 0.15 0.25 rg 0 445 720 5 re f',
    '0.1 0.15 0.23 rg BT /F1 29 Tf 44 374 Td (Monthly usage summary) Tj ET',
    '0.35 0.4 0.48 rg BT /F1 12 Tf 44 348 Td (PT Arunika Mineral Resources   /   November 2026   /   Revision 2) Tj ET',
    '0.1 0.15 0.23 rg BT /F1 16 Tf 44 281 Td (Usage against commitment) Tj ET',
  ];
  rows.forEach(([label,value],row)=>{
    const y=234-row*44;
    commands.push(
      `0.1 0.15 0.23 rg BT /F1 12 Tf 44 ${y} Td (${label}) Tj ET`,
      `0.92 0.93 0.95 rg 224 ${y} 399 8 re f`,
      `0.27 0.4 0.57 rg 224 ${y} ${399*value/100} 8 re f`,
      `0.25 0.3 0.4 rg BT /F1 12 Tf 638 ${y} Td (${value}%) Tj ET`
    );
  });
  commands.push(`0.35 0.4 0.48 rg BT /F1 11 Tf 44 38 Td (Synthetic review fixture    /    Page ${index+1}) Tj ET`);
  return commands.join('\n');
}

function createFixture(pages, side, review=false) {
  const objects = [null, null, null, Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')];
  const pageRefs = [];
  let random = 19377;
  const stream = (keys, bytes) => Buffer.concat([Buffer.from(`<< ${keys} /Length ${bytes.length} >>\nstream\n`), bytes, Buffer.from('\nendstream')]);
  for (let i = 0; i < pages; i++) {
    const pixels = Buffer.alloc(side * side * 3);
    for (let p = 0; p < pixels.length; p++) {
      random ^= random << 13; random ^= random >>> 17; random ^= random << 5;
      pixels[p] = random & 255;
    }
    const image = objects.push(stream(`/Type /XObject /Subtype /Image /Width ${side} /Height ${side} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode`, deflateSync(pixels))) - 1;
    const content = objects.push(stream('', Buffer.from(review && i<2 ? reviewPage(i) : `BT /F1 26 Tf 52 360 Td (Synthetic usage report - page ${i + 1}) Tj ET q 185 0 0 185 52 121 cm /Im Do Q`))) - 1;
    pageRefs.push(objects.push(Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 720 450] /Resources << /Font << /F1 3 0 R >> /XObject << /Im ${image} 0 R >> >> /Contents ${content} 0 R >>`)) - 1);
  }
  objects[1] = Buffer.from('<< /Type /Catalog /Pages 2 0 R >>');
  objects[2] = Buffer.from(`<< /Type /Pages /Count ${pages} /Kids [${pageRefs.map(id => id + ' 0 R').join(' ')}] >>`);
  const parts = [Buffer.from('%PDF-1.4\n')];
  const offsets = [0];
  let offset = parts[0].length;
  for (let id = 1; id < objects.length; id++) {
    offsets.push(offset);
    const part = Buffer.concat([Buffer.from(id + ' 0 obj\n'), objects[id], Buffer.from('\nendobj\n')]);
    parts.push(part);
    offset += part.length;
  }
  parts.push(Buffer.from(`xref\n0 ${objects.length}\n0000000000 65535 f \n${offsets.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n ').join('\n')}\ntrailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`));
  return Buffer.concat(parts);
}

module.exports = { createFixture };
