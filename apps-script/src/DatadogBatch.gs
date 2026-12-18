function setupDatadogCustomers() {
  return ddWithLock_(() => {
    const book = ddBatchWorkbook_();
    const sheet = ddCustomersSheet_(book);
    ddCustomerShortNames_(sheet, Math.max(0, sheet.getLastRow() - 1), true);
    return book.getUrl() + '#gid=' + sheet.getSheetId();
  });
}

function syncDatadogCustomers() {
  return ddWithLock_(() => {
    const props = PropertiesService.getScriptProperties();
    const month = ddPreviousCustomerMonth_();
    const { accounts } = ddDiscoverDatadogCustomers_(props, month);
    ddSyncCustomerRows_(ddBatchWorkbook_(), accounts, month);
    return { month, customers: accounts.size };
  });
}

function installMonthlyDatadogCustomerBatch() {
  ddWithLock_(() => {
    ddCustomersSheet_(ddBatchWorkbook_());
    const handler = 'generatePreviousMonthDatadogReports';
    const triggers = ScriptApp.getProjectTriggers();
    ScriptApp.newTrigger(handler).timeBased()
      .onMonthDay(5).atHour(9).inTimezone('Asia/Jakarta').create();
    for (const trigger of triggers) {
      if (['generatePreviousMonthDatadogReport', handler].includes(trigger.getHandlerFunction())) ScriptApp.deleteTrigger(trigger);
    }
  });
  console.log('Monthly customer batch enabled for the 5th, between 09:00 and 10:00 WIB.');
}

function generateOctoberDatadogReports() {
  return ddRunCustomerBatch_('2026-10');
}

function regenerateOctoberDatadogReports() {
  return ddRunCustomerBatch_('2026-10', null, false, true);
}

function generatePreviousMonthDatadogReports(event) {
  return ddRunCustomerBatch_(ddPreviousCustomerMonth_(), null, Boolean(event?.triggerUid));
}

function ddPreviousCustomerMonth_() {
  const current = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM');
  return ddShiftMonth_(current, -1);
}

function resumeDatadogCustomerBatch(event) {
  return ddRunCustomerBatch_(null, event?.triggerUid);
}

function ddRunCustomerBatch_(month, firedTriggerId, sendEmail = false, regenerate = false) {
  return ddWithLock_(() => {
    const started = Date.now();
    const props = PropertiesService.getScriptProperties();
    const jobKey = 'DD_CUSTOMER_BATCH_JOB';
    const saved = JSON.parse(props.getProperty(jobKey) || 'null');
    if (saved && month && saved.month !== month) throw new Error('A customer batch for another month is still pending.');
    if (saved && month && Boolean(saved.regenerate) !== regenerate) {
      throw new Error('A different batch for this month is still pending. Run resumeDatadogCustomerBatch or wait for its continuation.');
    }
    const job = saved || (month ? { month, after: '', inFlight: '', attempts: 0 } : null);
    if (!job) {
      ddBatchResumeTrigger_(false);
      return { processed: 0, remaining: 0 };
    }
    if (!job.startedAt) job.startedAt = started;
    if (regenerate) job.regenerate = true;
    const limits = job.rateLimits || { paths: {}, blocked: {} };
    for (const [bucket, until] of Object.entries(limits.blocked)) {
      if (until <= started) delete limits.blocked[bucket];
    }
    job.rateLimits = limits;
    if (sendEmail) job.sendEmail = true;
    const book = ddBatchWorkbook_();
    let discovery;
    try {
      discovery = ddDiscoverDatadogCustomers_(props, job.month, limits, started + 45000);
    } catch (error) {
      if (saved || error.datadogRetryAt) {
        job.discoveryFailures = (job.discoveryFailures || 0) + 1;
        if (job.discoveryFailures < 3) {
          props.setProperty(jobKey, JSON.stringify(job));
          ddBatchResumeTrigger_(true, firedTriggerId, error.datadogRetryAt);
          if (error.datadogRetryAt) {
            const retryAt = new Date(Math.max(Date.now() + 390000, error.datadogRetryAt)).toISOString();
            console.warn(`Datadog limited batch discovery. Continuation scheduled no earlier than ${retryAt}.`);
            return { processed: 0, remaining: null, retryAt };
          }
        } else {
          props.deleteProperty(jobKey);
          ddBatchResumeTrigger_(false);
        }
      }
      throw error;
    }
    job.discoveryFailures = 0;
    ddSyncCustomerRows_(book, discovery.accounts, job.month);
    const { sheet, customers } = ddBatchCustomers_(book, discovery.accounts);
    const pending = customers.filter(item => !item.error && item.key > job.after);
    for (const item of customers) {
      if (!item.error) continue;
      ddWriteBatchStatus_(sheet, item.row, job.month, item.error);
      if (item.overrides.DD_CUSTOMER_NAME && item.overrides.DD_ACCOUNT_PUBLIC_ID &&
          item.error !== 'Failed: duplicate enabled account') {
        ddRecordBatchFailure_(book, props, item, job.month, item.error);
      }
    }
    if (pending.length) {
      props.setProperty(jobKey, JSON.stringify(job));
      ddBatchResumeTrigger_(true, firedTriggerId);
    }
    const models = ddBatchInvestigationModels_(pending, discovery, job, props, started);
    if (pending.length) props.setProperty(jobKey, JSON.stringify(job));

    let processed = 0;
    for (const customer of pending) {
      if (processed && Date.now() - started >= 3.5 * 60 * 1000) break;
      job.attempts = job.inFlight === customer.key ? job.attempts + 1 : 1;
      job.inFlight = customer.key;
      props.setProperty(jobKey, JSON.stringify(job));
      let config;
      let status = 'Failed: customer configuration';
      try {
        config = ddReportConfig_(customer.overrides);
        config.refreshUsageInvestigation = true;
        if (job.regenerate) config.batchRegenerationId = job.startedAt;
        if (job.attempts > 2) {
          status = 'Failed: execution interrupted twice';
        } else {
          status = 'Failed: report generation';
          const result = ddGenerateReportLocked_(job.month, false, config, () => {
            status = 'Failed: usage unavailable or incomplete for this account';
            const model = models.get(config.accountId);
            if (!model) throw new Error('No scoped usage model for this account.');
            status = 'Failed: report generation';
            return model;
          });
          status = result.historyRecorded ? 'Recorded' : 'Draft saved: history needs retry';
        }
      } catch (error) {
        // The stage label stays in scope even when a service error includes customer data.
      }
      if (status.startsWith('Failed:')) {
        ddRecordBatchFailure_(book, props, customer, job.month, status);
      }
      ddWriteBatchStatus_(sheet, customer.row, job.month, status);
      job.after = customer.key;
      job.inFlight = '';
      job.attempts = 0;
      props.setProperty(jobKey, JSON.stringify(job));
      processed++;
    }
    const remaining = pending.length - processed;
    if (!remaining) {
      props.deleteProperty(jobKey);
      ddBatchResumeTrigger_(false);
    }
    SpreadsheetApp.flush();
    if (!remaining) {
      props.setProperty('DD_LAST_COMPLETED_CUSTOMER_BATCH', JSON.stringify({ month: job.month, workbookId: book.getId() }));
      if (job.sendEmail) ddSendDatadogBatchEmail_(book, job.month, props);
    }
    return { processed, remaining };
  });
}

function ddBatchInvestigationModels_(pending, discovery, job, props, started) {
  const models = new Map();
  const uncached = new Map();
  const cacheKeys = new Map();
  let cache;
  try {
    cache = CacheService.getScriptCache();
  } catch (error) {
    // Evidence collection still runs when the best-effort cache is unavailable.
  }
  for (const customer of pending) {
    const id = customer.overrides.DD_ACCOUNT_PUBLIC_ID;
    let model;
    try {
      model = ddBuildReport_(ddScopeReportData_(discovery.sources, id, job.month));
    } catch (error) {
      continue;
    }
    models.set(id, model);
    if (!model.onDemand.length) continue;
    if (cache) {
      const fingerprint = [job.startedAt, job.month, discovery.config.site, customer.key, model.coveredMonth,
        model.onDemand.map(row => [row.key, row.onDemand, row.billableUnit])];
      const key = 'dd-investigation-' + Utilities.base64EncodeWebSafe(
        Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(fingerprint)));
      cacheKeys.set(id, key);
      try {
        const cached = cache.get(key);
        if (cached) {
          models.set(id, ddAddUsageInvestigation_(model, JSON.parse(cached)));
          continue;
        }
      } catch (error) {
        // A miss or eviction only affects API work, never the report's billing data.
      }
    }
    uncached.set(id, model);
  }
  if (!uncached.size) return models;
  const config = { ...discovery.config, bearer: props.getProperty('DD_USAGE_ACCESS_TOKEN')?.trim() };
  let shared;
  try {
    shared = ddCollectExtraUsageEvidence_(config, job.month, uncached, started + 105000);
  } catch (error) {
    console.warn('Batch hourly evidence could not be collected. Continuing with billing-based next checks.');
    shared = ddCollectExtraUsageEvidence_(config, job.month, new Map(), 0);
  }
  const hasEventTokens = props.getKeys().some(key => key.startsWith('DD_INVESTIGATION_EVENT_TOKEN_'));
  const eventDeadline = hasEventTokens ? Math.min(Date.now() + 15000, started + 120000) : 0;
  for (const [id, model] of uncached) {
    const evidence = ddReviewExtraUsageEvidence_({ ...config, accountId: id }, model, shared, props,
      Math.min(eventDeadline, Date.now() + 5000));
    const summary = ddUsageInvestigationSummary_(evidence);
    models.set(id, ddAddUsageInvestigation_(model, summary));
    if (cache && cacheKeys.has(id)) {
      try {
        cache.put(cacheKeys.get(id), JSON.stringify(summary), 21600);
      } catch (error) {
        // The report can use the current summary without caching it.
      }
    }
  }
  return models;
}

function ddRecordBatchFailure_(book, props, customer, month, status) {
  const scope = {
    site: props.getProperty('DD_SITE')?.trim().toLowerCase(),
    accountId: customer.overrides.DD_ACCOUNT_PUBLIC_ID,
    customer: customer.overrides.DD_CUSTOMER_NAME,
  };
  try {
    ddRecordFailedRun_(book, scope, month, status);
  } catch (error) {
    console.warn('A customer failure could not be written to its history tab.');
  }
}

function ddBatchResumeTrigger_(keep, firedTriggerId, retryAt) {
  const handler = 'resumeDatadogCustomerBatch';
  let pending = false;
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() !== handler) continue;
    if (!keep || trigger.getUniqueId() === firedTriggerId || pending || retryAt) ScriptApp.deleteTrigger(trigger);
    else pending = true;
  }
  // A one-off continuation survives an Apps Script execution timeout.
  if (keep && !pending) ScriptApp.newTrigger(handler).timeBased().after(Math.max(390000, (retryAt || 0) - Date.now())).create();
}

function ddBatchWorkbook_() {
  const id = PropertiesService.getScriptProperties().getProperty('DD_REPORT_HISTORY_SPREADSHEET_ID')?.trim();
  if (!id || !/^[\w-]+$/.test(id)) throw new Error('Set DD_REPORT_HISTORY_SPREADSHEET_ID to the workbook ID.');
  return SpreadsheetApp.openById(id);
}

function ddCustomersSheet_(book) {
  const sheet = book.getSheetByName('Customers') || book.insertSheet('Customers');
  const headers = ddCustomerColumns_();
  const actual = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  if (headers.slice(0, 5).every((label, index) => actual[index] === label) &&
      actual.slice(5).every(cell => cell === '')) {
    ddHistoryTable_(sheet, 6, headers.slice(5));
  } else {
    ddHistoryTable_(sheet, 1, headers);
  }
  return sheet;
}

function ddDiscoverDatadogCustomers_(props, month, rateLimits, usageDeadline) {
  const site = ddDatadogSite_(props.getProperty('DD_SITE'));
  const apiKey = props.getProperty('DD_API_KEY')?.trim();
  const appKey = props.getProperty('DD_APP_KEY')?.trim();
  if (!apiKey || !appKey) throw new Error('Set DD_API_KEY and DD_APP_KEY for the Berca Admin Org.');
  const config = { site, apiKey, appKey, includeConnected: true, rateLimits, usageDeadline };
  ddDatadogRateState_(config);
  const sources = ddFetchUsageSources_(config, month);
  const admin = ddFetchUsageSources_({ ...config, includeConnected: false }, month);
  const orgRows = data => data.summary.filter(row => ddMonthOf_(row?.date ?? row?.month) === month)
    .flatMap(row => Array.isArray(row.orgs) ? row.orgs : []);
  const adminIds = new Set([...admin.billable, ...orgRows(admin)].map(row => row?.account_public_id).filter(Boolean));
  const accounts = new Map();
  const billableRows = sources.billable.filter(row => !row?.start_date || ddMonthOf_(row.start_date) === month);
  // Billable Summary supplies the preferred account label when both endpoints name the account.
  for (const row of [...billableRows, ...orgRows(sources)]) {
    const id = row?.account_public_id;
    if (typeof id !== 'string' || !id.trim() || adminIds.has(id)) continue;
    const name = typeof row.account_name === 'string' ? row.account_name.trim() : '';
    if (!accounts.get(id)) accounts.set(id, name);
  }
  return { accounts, sources, config };
}

function ddSyncCustomerRows_(book, accounts, month) {
  const sheet = ddCustomersSheet_(book);
  const records = ddHistoryTable_(sheet, 1, ddCustomerColumns_());
  const existing = new Set();
  const literal = value => value.startsWith('=') ? "'" + value : value;
  for (const [index, record] of records.entries()) {
    if (typeof record[2] !== 'string' || !record[2].trim()) continue;
    const id = record[2].trim();
    const row = index + 2;
    existing.add(id);
    if (!accounts.has(id)) {
      ddWriteBatchStatus_(sheet, row, month, 'Not returned for this month');
      continue;
    }
    if (String(record[0]).trim().toLowerCase() !== 'true') sheet.getRange(row, 1).setValue(true);
    if (!String(record[1]).trim() && accounts.get(id)) sheet.getRange(row, 2).setValue(literal(accounts.get(id)));
  }
  const added = [...accounts].filter(([id]) => !existing.has(id));
  if (added.length) {
    const first = records.length + 2;
    ddEnsureHistoryRows_(sheet, first + added.length - 1);
    sheet.getRange(first, 3, added.length, 1).setNumberFormat('@');
    sheet.getRange(first, 1, added.length, 3).setValues(added.map(([id, name]) => [true, literal(name), literal(id)]));
  }
  for (const [index, [, name]] of added.entries()) {
    if (!name) ddWriteBatchStatus_(sheet, records.length + index + 2, month, 'Failed: account name missing from Datadog');
  }
  SpreadsheetApp.flush();
}

function ddCustomerColumns_() {
  return ['Enabled', 'Customer Name', 'Account Public ID', 'Output Folder ID', 'Template ID',
    'Last batch month', 'Last batch status', 'Updated (WIB)'];
}

function ddCustomerShortNames_(sheet, count, initialize) {
  const values = sheet.getRange(1, 12, count + 1, 1).getValues().map(row => row[0]);
  const [header, ...names] = values;
  if (header !== 'Short name' && (header !== '' || names.some(value => value !== ''))) {
    throw new Error('Unexpected Short name column in Customers.');
  }
  if (!header && initialize) sheet.getRange(1, 12).setValue('Short name').setFontWeight('bold');
  return names.map(value => String(value || '').trim());
}

function ddBatchCustomers_(book, discovered) {
  const sheet = book.getSheetByName('Customers');
  if (!sheet) throw new Error('Run setupDatadogCustomers to create the Customers tab.');
  const records = ddHistoryTable_(sheet, 1, ddCustomerColumns_());
  const shortNames = ddCustomerShortNames_(sheet, records.length);
  const customers = [];
  for (const [index, record] of records.entries()) {
    const enabled = String(record[0]).trim().toLowerCase();
    const [name, accountId] = record.slice(1, 3).map(value =>
      typeof value === 'string' ? value.trim() : '');
    if (discovered ? !discovered.has(accountId) : !enabled || enabled === 'false') continue;
    let error = '';
    if (enabled !== 'true') error = 'Failed: Enabled must be TRUE or FALSE';
    else if (!name || !accountId) error = discovered ? 'Failed: account name missing from Datadog'
      : 'Failed: customer name and text account ID required';
    const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, accountId);
    const overrides = {
      DD_CUSTOMER_NAME: name,
      DD_CUSTOMER_SHORT: name,
      DD_CUSTOMER_FILE_NAME: shortNames[index],
      DD_ACCOUNT_PUBLIC_ID: accountId,
      DD_INCLUDE_CONNECTED_ACCOUNTS: 'true',
    };
    customers.push({ row: index + 2, key: Utilities.base64EncodeWebSafe(hash), enabled: enabled === 'true', overrides, error });
  }
  const counts = new Map();
  for (const customer of customers.filter(item => item.enabled && item.overrides.DD_ACCOUNT_PUBLIC_ID)) {
    counts.set(customer.key, (counts.get(customer.key) || 0) + 1);
  }
  for (const customer of customers) {
    if (customer.enabled && counts.get(customer.key) > 1) customer.error = 'Failed: duplicate enabled account';
  }
  customers.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  return { sheet, customers };
}

function ddWriteBatchStatus_(sheet, row, month, status) {
  try {
    sheet.getRange(row, 6, 1, 3).setNumberFormat('@').setValues([[
      month, status, Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss'),
    ]]);
  } catch (error) {
    console.warn('A customer batch status could not be written to the Customers tab.');
  }
}
