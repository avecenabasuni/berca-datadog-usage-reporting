function checkDatadogBatchEmailSetup() {
  const props = PropertiesService.getScriptProperties();
  const recipients = ddBatchEmailRecipients_(props);
  if (!recipients.to.length) throw new Error('Set DD_REPORT_EMAIL_TO in Script Properties.');
  const quota = MailApp.getRemainingDailyQuota();
  if (quota < recipients.to.length + recipients.cc.length) throw new Error('The email recipient quota is insufficient.');
  console.log(`Email setup ready. To: ${recipients.to.length} recipient(s). CC: ${recipients.cc.length} recipient(s).`);
}

function sendLastCompletedDatadogBatchEmail() {
  return ddWithLock_(() => {
    const props = PropertiesService.getScriptProperties();
    const book = ddBatchWorkbook_();
    const completed = JSON.parse(props.getProperty('DD_LAST_COMPLETED_CUSTOMER_BATCH') || 'null');
    if (!completed || completed.workbookId !== book.getId()) {
      throw new Error('Run a report batch for this workbook first.');
    }
    if (!ddBatchEmailRecipients_(props).to.length) throw new Error('Set DD_REPORT_EMAIL_TO in Script Properties.');
    return ddSendDatadogBatchEmail_(book, completed.month, props);
  });
}

function ddBatchEmailRecipients_(props) {
  const parse = property => {
    const addresses = (props.getProperty(property) || '').split(/[,;\n]/).map(value => value.trim().toLowerCase()).filter(Boolean);
    if (addresses.some(address => !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(address))) {
      throw new Error(`Use email addresses separated by commas in ${property}.`);
    }
    return [...new Set(addresses)];
  };
  const to = parse('DD_REPORT_EMAIL_TO');
  return { to, cc: parse('DD_REPORT_EMAIL_CC').filter(address => !to.includes(address)) };
}

function ddSendDatadogBatchEmail_(book, month, props) {
  const recipients = ddBatchEmailRecipients_(props);
  if (!recipients.to.length) return { sent: false, reason: 'No recipients configured' };
  const key = `DD_BATCH_EMAIL_${book.getId()}_${month}`;
  const previous = props.getProperty(key);
  if (previous === 'Sent') return { sent: false, reason: 'Already sent' };
  if (previous === 'Sending') throw new Error('Delivery is unconfirmed. Check Sent before retrying this batch email.');
  if (MailApp.getRemainingDailyQuota() < recipients.to.length + recipients.cc.length) {
    throw new Error('The email recipient quota is insufficient. Retry with sendLastCompletedDatadogBatchEmail.');
  }

  const digest = ddDatadogBatchDigest_(book, month, ddDatadogSite_(props.getProperty('DD_SITE')), props);
  const message = {
    to: recipients.to.join(','),
    ...(recipients.cc.length ? { cc: recipients.cc.join(',') } : {}),
    subject: digest.subject,
    body: ddBatchDigestText_(digest),
    htmlBody: ddBatchDigestHtml_(digest),
    inlineImages: ddBatchDigestImages_(),
  };
  // Persist before sending so an interrupted execution cannot send a duplicate.
  props.setProperty(key, 'Sending');
  try {
    MailApp.sendEmail(message);
  } catch (error) {
    throw new Error('Batch email delivery is unconfirmed. Check Sent before retrying.');
  }
  props.setProperty(key, 'Sent');
  console.log('Datadog batch email sent.');
  return { sent: true };
}

function ddDatadogBatchDigest_(book, month, site, props = PropertiesService.getScriptProperties()) {
  const roster = ddHistoryTable_(book.getSheetByName('Customers'), 1, ddCustomerColumns_())
    .filter(row => row[5] === month && row[6] && row[6] !== 'Not returned for this month');
  const context = { book, props, site, mode: 'PRODUCTION', domains: (props.getProperty('DD_CENTER_ALLOWED_DOMAINS') || '')
    .toLowerCase().split(',').map(domain => domain.trim()).filter(Boolean) };
  const recorded = roster.some(row => row[6] === 'Recorded');
  const review = recorded ? ddBatchDigestReviewData_(context, month) : null;
  const ready = [];
  const followUp = [];
  const seen = new Set();
  let submitted = 0;
  for (const row of roster) {
    const customer = String(row[1] || '').replace(/\s+/g, ' ').trim() || 'Nama pelanggan belum tersedia';
    const accountId = String(row[2] || '').trim();
    const scope = accountId ? ddCustomerScopeKey_({ site, accountId }) : '';
    if (scope && seen.has(scope)) continue;
    if (scope) seen.add(scope);
    if (row[6] !== 'Recorded') {
      followUp.push({ customer, reasons: [ddBatchDigestReason_(row[6])], tone: String(row[6]).startsWith('Failed:') ? 'error' : 'warning' });
      continue;
    }
    const outcome = ddBatchDigestReview_(context, review, month, accountId, scope);
    if (outcome.submitted) submitted++;
    else if (outcome.reasons.length) followUp.push({ customer, reasons: outcome.reasons, tone: 'warning' });
    else ready.push({ customer });
  }
  const byCustomer = (a, b) => a.customer.localeCompare(b.customer, 'id');
  const period = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(month + '-01T00:00:00Z'));
  const total = ready.length + followUp.length + submitted;
  const failed = total > 0 && roster.every(row => String(row[6]).startsWith('Failed:'));
  const suffix = !total ? ' | Tidak ada laporan' : failed ? ' | Batch gagal' : '';
  const intro = !total ? `Tidak ada pelanggan yang diproses untuk periode ${period}.` : failed ?
    `Batch periode ${period} selesai, tetapi pembuatan laporan gagal untuk semua pelanggan yang diproses.` :
    `Laporan penggunaan Datadog periode ${period} telah diproses. Berikut ringkasan status laporan untuk periode ini.`;
  const preheader = !total ? 'Tidak ada pelanggan yang diproses pada periode ini.' :
    `${ready.length} laporan siap ditinjau dan ${followUp.length} laporan memerlukan tindakan.`;
  const workbookUrl = book.getUrl();
  return {
    subject: `[Report Center] Review Laporan Datadog | ${period}${suffix}`, period, intro, preheader, total, submitted,
    workbookUrl: /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+(?:\/[^\s<>"]*)?$/.test(workbookUrl) ? workbookUrl : '',
    centerUrl: ddReportCenterDigestUrl_(props), ready: ready.sort(byCustomer), followUp: followUp.sort(byCustomer),
  };
}

function ddBatchDigestReviewData_(context, month) {
  try {
    const mappings = new Map();
    for (const customer of ddCenterRoster_(context, false).customers) {
      mappings.set(customer.scope, mappings.has(customer.scope) ? null : customer);
    }
    const history = new Map();
    for (const row of ddCenterHistory_(context.book)) {
      if (row[1] !== month) continue;
      if (!history.has(row[8])) history.set(row[8], []);
      history.get(row[8]).push(row);
    }
    const ledger = new Map();
    for (const row of ddCenterEvents_(context, false).rows) {
      if (row[3] !== month) continue;
      if (!ledger.has(row[2])) ledger.set(row[2], []);
      ledger.get(row[2]).push(row);
    }
    return { mappings, history, ledger };
  } catch (error) {
    return null;
  }
}

function ddBatchDigestReview_(context, review, month, accountId, scope) {
  const unverified = { reasons: ['Kelayakan laporan di Report Center belum dapat diverifikasi.'] };
  if (!review) return unverified;
  const customer = review.mappings.get(scope);
  if (!customer) return { reasons: ['Akun pelanggan tidak dapat dipetakan secara unik di Report Center.'] };
  let state;
  let attempts;
  try {
    state = JSON.parse(context.props.getProperty(ddReportStateKey_({ accountId }, month)) || '{}');
    if (!state?.deckId || !state.draftPdfId || !Number.isSafeInteger(state.revision) ||
        (state.reviewScope && state.reviewScope !== scope) ||
        !(review.history.get(scope) || []).some(row => {
          const deck = /^https:\/\/docs\.google\.com\/presentation\/d\/([\w-]+)(?:\/edit)?\/?(?:[?#].*)?$/.exec(row[5]);
          return deck?.[1] === state.deckId;
        })) return { reasons: ['Revisi laporan aktif tidak ditemukan di Report Center.'] };
    attempts = ddCenterReportStatus_(review.ledger.get(scope) || [], scope, month, state.revision)
      .filter(item => item.mode === 'PRODUCTION');
  } catch (error) {
    return unverified;
  }
  if (attempts.some(item => item.event === 'Unconfirmed')) {
    return { reasons: ['Hasil pengiriman ke Sales PIC belum terkonfirmasi. Periksa Activity di Report Center.'] };
  }
  if (attempts.some(item => item.event === 'Sending')) {
    return { reasons: ['Pengiriman ke Sales PIC masih menunggu konfirmasi. Periksa Activity di Report Center.'] };
  }
  if (attempts.some(item => ddCenterPendingAttempt_(item.event))) {
    return { reasons: ['Draft Gmail menunggu verifikasi pengiriman. Periksa Activity di Report Center.'] };
  }
  if (attempts.some(item => ['Submitted', 'Confirmed sent'].includes(item.event))) return { submitted: true };
  const reasons = [];
  const blocks = state.reviewQuality?.blocks;
  if (!Array.isArray(blocks)) reasons.push('Belum ada metadata validasi penagihan untuk revisi ini.');
  else for (const block of blocks) reasons.push(ddBatchDigestBillingIssue_(block));
  if (!customer.enabled) reasons.push('Distribusi belum diaktifkan untuk pelanggan ini.');
  if (!customer.pic || !customer.email) reasons.push('Sales PIC belum ditetapkan lengkap.');
  else if (customer.enabled && !ddCenterRecipient_(context, customer)) {
    reasons.push('Alamat email Sales PIC tidak valid atau berada di luar domain yang diizinkan.');
  }
  return { reasons: [...new Set(reasons)] };
}

function ddBatchDigestReason_(status) {
  switch (status) {
    case 'Failed: usage unavailable or incomplete for this account': return 'Data penggunaan belum tersedia atau belum lengkap.';
    case 'Draft saved: history needs retry': return 'Draft sudah tersimpan, tetapi riwayat laporan perlu diperbarui.';
    case 'Failed: customer configuration': return 'Konfigurasi pelanggan tidak dapat disiapkan.';
    case 'Failed: execution interrupted twice': return 'Pemrosesan laporan terhenti dua kali.';
    case 'Failed: report generation': return 'Pembuatan laporan gagal.';
    case 'Failed: account name missing from Datadog': return 'Nama akun tidak tersedia dari Datadog.';
    case 'Failed: customer name and text account ID required': return 'Nama pelanggan dan ID akun dalam format teks wajib diisi.';
    case 'Failed: Enabled must be TRUE or FALSE': return 'Nilai Enabled harus TRUE atau FALSE.';
    case 'Failed: duplicate enabled account': return 'Akun aktif tercatat lebih dari sekali di daftar pelanggan.';
    default: return 'Status batch perlu diperiksa di rekap laporan.';
  }
}

function ddBatchDigestBillingIssue_(issue) {
  switch (issue) {
    case 'The billing month is incomplete.': return 'Periode penagihan belum lengkap.';
    case 'Billing dimensions are missing or conflicting.': return 'Dimensi penagihan tidak tersedia atau saling bertentangan.';
    case 'Required usage values are missing for active billing dimensions.':
      return 'Nilai penggunaan wajib belum tersedia untuk dimensi penagihan aktif.';
    default: return 'Ada kendala validasi penagihan. Lihat detailnya di Report Center.';
  }
}

function ddBatchDigestText_(digest) {
  const { period, intro, total, ready, followUp, submitted, workbookUrl, centerUrl } = digest;
  return [
    'Report Center', '', 'Review laporan bulanan', period, '', intro, '',
    `Total pelanggan: ${total}`, `Siap ditinjau: ${ready.length}`, `Perlu tindakan: ${followUp.length}`,
    ...(submitted ? [`${submitted} laporan sudah tercatat sebagai dikirim ke Sales PIC.`] : []),
    ...(centerUrl ? ['', 'Buka Report Center: ' + centerUrl] : []),
    ...(followUp.length ? ['', `PERLU TINDAKAN (${followUp.length})`,
      ...followUp.map(item => item.customer + ' — ' + item.reasons.join(' '))] : []),
    ...(ready.length ? ['', `SIAP DITINJAU (${ready.length})`, ...ready.map(item => item.customer)] : []),
    '', 'Seluruh laporan perlu ditinjau dan disetujui melalui Report Center sebelum dikirim ke Sales PIC.',
    ...(workbookUrl ? ['Lihat rekap laporan: ' + workbookUrl] : []),
    '', 'Datadog Report Center', 'PT Berca Hardayaperkasa', '', 'Notifikasi otomatis untuk keperluan internal.',
  ].join('\n');
}

function ddReportCenterDigestUrl_(props = PropertiesService.getScriptProperties()) {
  const url = (props.getProperty('DD_CENTER_URL') || '').trim();
  const deploymentUrl = /^https:\/\/script\.google\.com\/(?:a\/macros\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?\/|macros\/)s\/[\w-]+\/exec$/;
  return deploymentUrl.test(url) ? url : '';
}
