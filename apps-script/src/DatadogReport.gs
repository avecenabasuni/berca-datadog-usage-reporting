function generateOctoberDatadogReport() {
  if (ddUsesCustomerBatch_()) return generateOctoberDatadogReports();
  return ddGenerateReport_('2026-10');
}

function regenerateOctoberDatadogReport() {
  return ddGenerateReport_('2026-10', true);
}

function generatePreviousMonthDatadogReport(event) {
  if (ddUsesCustomerBatch_()) return generatePreviousMonthDatadogReports(event);
  return ddGenerateReport_(ddShiftMonth_(new Date().toISOString().slice(0, 7), -1));
}

function installMonthlyDatadogReport() {
  if (ddUsesCustomerBatch_()) return installMonthlyDatadogCustomerBatch();
  ddReportConfig_();
  const handler = 'generatePreviousMonthDatadogReport';
  ddWithLock_(() => {
    const handlers = ScriptApp.getProjectTriggers().map(trigger => trigger.getHandlerFunction());
    if (handlers.includes('generatePreviousMonthDatadogReports')) {
      console.log('The monthly customer batch trigger is already enabled.');
      return;
    }
    if (!handlers.includes(handler)) {
      ScriptApp.newTrigger(handler).timeBased()
        .onMonthDay(18).atHour(9).inTimezone('Asia/Jakarta').create();
    }
    console.log('Monthly trigger enabled for the 18th, between 09:00 and 10:00 WIB (GMT+7).');
  });
}

function ddUsesCustomerBatch_() {
  const props = PropertiesService.getScriptProperties();
  return Boolean(props.getProperty('DD_REPORT_HISTORY_SPREADSHEET_ID')?.trim()) &&
    !props.getProperty('DD_ACCOUNT_PUBLIC_ID')?.trim() &&
    !props.getProperty('DD_CUSTOMER_NAME')?.trim();
}

function exportReviewedDatadogPdf() {
  return ddExportReviewedReport_(ddReportConfig_());
}

function ddExportReviewedReport_(config) {
  const month = config.props.getProperty('DD_REVIEW_MONTH')?.trim()
    || ddShiftMonth_(new Date().toISOString().slice(0, 7), -1);
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) {
    throw new Error('Set DD_REVIEW_MONTH to YYYY-MM.');
  }

  return ddWithLock_(() => {
    const stateKey = ddReportStateKey_(config, month);
    const state = JSON.parse(config.props.getProperty(stateKey) || '{}');
    if (!state.deckId || state.reportContext !== config.reportContext) {
      throw new Error('Generate the report for the selected month with the current configuration first.');
    }

    const deck = DriveApp.getFileById(state.deckId);
    const revision = deck.getLastUpdated().getTime();
    const existing = state.reviewedPdfId && state.reviewedRevision === revision
      ? DriveApp.getFileById(state.reviewedPdfId)
      : null;
    if (existing && !existing.isTrashed()) {
      ddRecordReportHistory_(config, month, state, deck);
      console.log('Reviewed PDF: ' + existing.getUrl());
      return existing.getUrl();
    }

    const reviewVersion = state.reviewedPdfId ? (state.reviewVersion || 0) + 1 : 0;
    const name = ddReportFileName_(config, month, 'Datadog Usage Review Reviewed', state.revision, reviewVersion);
    const pdf = ddSavePdf_(deck, ddSavedReportFolder_(config, state), name);
    const reviewedState = {
      ...state, reviewedPdfId: pdf.getId(), reviewedRevision: revision, reviewVersion,
    };
    ddSaveState_(config, stateKey, reviewedState, pdf);
    ddRecordReportHistory_(config, month, reviewedState, deck);
    console.log('Reviewed PDF: ' + pdf.getUrl());
    return pdf.getUrl();
  });
}

function ddGenerateReport_(month, regenerate = false) {
  const config = ddReportConfig_();
  return ddWithLock_(() => ddGenerateReportLocked_(month, regenerate, config,
    () => ddBuildReport_(ddFetchReportData_(config, month))));
}

function ddGenerateReportLocked_(month, regenerate, config, loadModel) {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month) ||
      month >= new Date().toISOString().slice(0, 7)) {
    throw new Error('Use a completed UTC calendar month in YYYY-MM format.');
  }

  const stateKey = ddReportStateKey_(config, month);
  let state = JSON.parse(config.props.getProperty(stateKey) || '{}');
  let deck = state.deckId && state.reportContext === config.reportContext
    ? DriveApp.getFileById(state.deckId) : null;
  const newBatchRevision = config.batchRegenerationId && state.batchRegenerationId !== config.batchRegenerationId;
  let model;
  if (!deck || deck.isTrashed() || newBatchRevision || (regenerate && state.draftPdfId)) {
    model = loadModel();
    const revision = state.deckId ? (state.revision || 1) + 1 : 1;
    const title = ddReportFileName_(config, month, 'Datadog Usage Review', revision);
    const folder = ddOutputFolder_(config, month);
    deck = DriveApp.getFileById(config.templateId).makeCopy(title, folder);
    state = { deckId: deck.getId(), title, revision, reportContext: config.reportContext, outputFolderId: folder.getId() };
    state.reviewQuality = ddReportCenterQuality_(model);
    state.reviewScope = ddCustomerScopeKey_(config);
    if (config.batchRegenerationId) state.batchRegenerationId = config.batchRegenerationId;
    try {
      if (state.deckId === config.templateId) throw new Error('Template copy did not return a new file.');
      const provider = ddRenderReport_(SlidesApp.openById(state.deckId), config, month, model);
      if (provider) state.analysisProvider = provider;
    } catch (error) {
      if (state.deckId !== config.templateId) ddTrashNewFile_(deck);
      throw error;
    }
    ddSaveState_(config, stateKey, state, deck);
  }

  let pdf = state.draftPdfId ? DriveApp.getFileById(state.draftPdfId) : null;
  const newDraft = !pdf || pdf.isTrashed();
  if (newDraft) {
    const name = ddReportFileName_(config, month, 'Datadog Usage Review Draft', state.revision);
    pdf = ddSavePdf_(deck, ddSavedReportFolder_(config, state), name);
    state = { ...state, draftPdfId: pdf.getId() };
    ddSaveState_(config, stateKey, state, pdf);
  }

  const historyRecorded = ddRecordReportHistory_(config, month, state, deck, () => model || loadModel());
  if (newDraft && historyRecorded && PropertiesService.getScriptProperties().getProperty('DD_CENTER_WARM_SLIDES') === 'true') {
    ddCenterWarmSlides_(config, month, state);
  }
  const links = { slides: deck.getUrl(), draftPdf: pdf.getUrl() };
  if (config.historySpreadsheetId) links.historyRecorded = historyRecorded;
  if (state.analysisProvider) links.analysisProvider = state.analysisProvider;
  console.log(JSON.stringify(links));
  return links;
}

function ddReportFileName_(config, month, document, revision = 1, minor = 0) {
  const customer = config.customer.replace(/[\\/:*?"<>|\r\n]/g, ' ').replace(/\s+/g, ' ').trim() || 'Customer';
  return `${month.replace('-', '')}_01_BHP_${customer}_${document}_v${revision}.${minor}`;
}

function ddReportConfig_(overrides = {}) {
  const props = PropertiesService.getScriptProperties();
  const values = { ...props.getProperties(), ...overrides };
  const get = key => (values[key] || '').trim();
  const required = [
    'DD_SITE', 'DD_API_KEY', 'DD_APP_KEY', 'DD_ACCOUNT_PUBLIC_ID',
    'DD_CUSTOMER_NAME', 'DD_SLIDES_TEMPLATE_ID',
  ];
  const missing = required.filter(key => !get(key));
  if (missing.length) {
    throw new Error('Missing Script Properties: ' + missing.join(', '));
  }

  const site = ddDatadogSite_(get('DD_SITE'));
  const apiKey = get('DD_API_KEY');
  const appKey = get('DD_APP_KEY');
  const accountId = get('DD_ACCOUNT_PUBLIC_ID');
  const customer = get('DD_CUSTOMER_NAME');
  const reference = get('DD_SLIDES_TEMPLATE_ID');
  const templateId = reference.match(
    /^https:\/\/docs\.google\.com\/presentation\/d\/([\w-]+)/
  )?.[1] ?? reference;
  const includeConnected = (get('DD_INCLUDE_CONNECTED_ACCOUNTS') || 'true').toLowerCase();
  if (!/^[\w-]+$/.test(templateId)) throw new Error('Set DD_SLIDES_TEMPLATE_ID.');
  if (!['true', 'false'].includes(includeConnected)) {
    throw new Error('DD_INCLUDE_CONNECTED_ACCOUNTS must be true or false.');
  }
  const customerShort = get('DD_CUSTOMER_SHORT') || customer;
  const folderId = ddReportFolderId_(get('DD_REPORT_FOLDER_ID'));
  const archiveName = overrides.DD_CUSTOMER_FILE_NAME || '';
  const historySpreadsheetId = get('DD_REPORT_HISTORY_SPREADSHEET_ID');
  if (historySpreadsheetId && !/^[\w-]+$/.test(historySpreadsheetId)) {
    throw new Error('Set DD_REPORT_HISTORY_SPREADSHEET_ID to the spreadsheet ID.');
  }
  const contact = get('DD_REPORT_CONTACT').replace(/\\n/g, '\n');
  const analysis = {
    qwenKey: get('DD_QWEN_API_KEY'), qwenModel: get('DD_QWEN_MODEL'),
    geminiKey: get('DD_GEMINI_API_KEY'), geminiModel: get('DD_GEMINI_MODEL'),
  };
  const identity = JSON.stringify(['csm-ai-v2', site, accountId, includeConnected, templateId,
    customer, customerShort, folderId, contact, Boolean(analysis.qwenKey), analysis.qwenModel,
    Boolean(analysis.geminiKey), analysis.geminiModel]);
  const reportContext = Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, identity));
  return {
    props, site, apiKey, appKey, accountId, customer, templateId, includeConnected,
    customerShort, archiveName, folderId, contact, reportContext, analysis, historySpreadsheetId,
  };
}

function ddDatadogSite_(value) {
  const site = String(value || '').trim().toLowerCase();
  const sites = [
    'datadoghq.com', 'us3.datadoghq.com', 'us5.datadoghq.com', 'datadoghq.eu',
    'ap1.datadoghq.com', 'ap2.datadoghq.com', 'uk1.datadoghq.com', 'ddog-gov.com', 'us2.ddog-gov.com',
  ];
  if (!sites.includes(site)) throw new Error('Check DD_SITE in Script Properties.');
  return site;
}

function ddWithLock_(operation) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return operation();
  } finally {
    lock.releaseLock();
  }
}

function ddReportStateKey_(config, month) {
  const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, config.accountId);
  return 'DD_REPORT_' + Utilities.base64EncodeWebSafe(hash) + '_' + month;
}

function ddReportRootFolder_(config) {
  return config.folderId ? DriveApp.getFolderById(config.folderId) : DriveApp.getRootFolder();
}

function ddReportFolderId_(reference) {
  const value = (reference || '').trim();
  const id = value.match(/^https:\/\/drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?)?folders\/([\w-]+)(?=[/?#]|$)/)?.[1] ?? value;
  if (id && !/^[\w-]+$/.test(id)) throw new Error('Set DD_REPORT_FOLDER_ID to a Google Drive folder URL or ID.');
  return id;
}

function ddOutputFolder_(config, month) {
  return ddReportRestrictedFolder_(ddReportChildFolder_(ddReportMonthFolder_(config, month), 'Working'));
}

function ddReportMonthFolder_(config, month) {
  const root = ddReportRootFolder_(config);
  const foldersNamedCustomers = ddActiveFoldersByName_(root, 'Customers');
  if (!foldersNamedCustomers.length) ddReportRestrictedFolder_(root);
  const customers = ddReportRestrictedFolder_(ddReportChildFolder_(root, 'Customers'));
  const scope = ddCustomerScopeKey_(config);
  const marker = 'Datadog reporting scope: ' + scope;
  const owned = [];
  const folders = customers.getFolders();
  while (folders.hasNext()) {
    const folder = folders.next();
    if (!folder.isTrashed() && folder.getDescription() === marker) owned.push(folder);
  }
  if (owned.length > 1) throw new Error('Multiple report folders belong to this customer.');
  let customer = owned[0];
  if (!customer || config.archiveName) {
    const label = ddReportCustomerLabel_(config.archiveName || config.customer);
    const taken = name => ddActiveFoldersByName_(customers, name).some(folder => folder.getId() !== customer?.getId());
    const name = taken(label) ? `${label} (${scope.slice(0, 8)})` : label;
    if (taken(name)) throw new Error('The customer report folder name is already in use.');
    if (!customer) customer = customers.createFolder(name).setDescription(marker);
    else if (customer.getName() !== name) ddReportRestrictedFolder_(customer).setName(name);
  }
  ddReportRestrictedFolder_(customer);
  const year = ddReportRestrictedFolder_(ddReportChildFolder_(customer, month.slice(0, 4)));
  const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' })
    .format(new Date(month + '-01T00:00:00Z'));
  return ddReportRestrictedFolder_(ddReportChildFolder_(year, month.slice(5) + ' - ' + monthName));
}

function ddReportCustomerLabel_(name) {
  return String(name || '').replace(/[\\/:*?"<>|\r\n]/g, ' ').replace(/\s+/g, ' ').trim() || 'Customer';
}

function ddReportChildFolder_(parent, name) {
  const folders = ddActiveFoldersByName_(parent, name);
  if (folders.length > 1) throw new Error('Multiple report folders have the same name.');
  return folders[0] || parent.createFolder(name);
}

function ddReportRestrictedFolder_(folder) {
  if (folder.getSharingAccess() !== DriveApp.Access.PRIVATE) {
    throw new Error('Set the report folder general access to Restricted before saving customer files.');
  }
  return folder;
}

function ddActiveFoldersByName_(parent, name) {
  const matches = parent.getFoldersByName(name);
  const folders = [];
  while (matches.hasNext()) {
    const folder = matches.next();
    if (!folder.isTrashed()) folders.push(folder);
  }
  return folders;
}

function ddSavedReportFolder_(config, state) {
  if (!state.outputFolderId) return ddReportRootFolder_(config);
  const folder = DriveApp.getFolderById(state.outputFolderId);
  if (folder.isTrashed()) throw new Error('The saved report folder is in Trash.');
  return folder;
}

function ddCustomerScopeKey_(config) {
  const identity = JSON.stringify([config.site, config.accountId]);
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, identity));
}

function ddSaveState_(config, key, state, newFile) {
  try {
    config.props.setProperty(key, JSON.stringify(state));
  } catch (error) {
    ddTrashNewFile_(newFile);
    throw error;
  }
}

function ddTrashNewFile_(file) {
  try {
    file.setTrashed(true);
  } catch (error) {
    console.warn('A partial report file could not be moved to Trash.');
  }
}

function ddSavePdf_(deck, folder, name) {
  return folder.createFile(ddExportPdfBlob_(deck).setName(name + '.pdf'));
}

function ddExportPdfBlob_(deck) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return deck.getAs(MimeType.PDF);
    } catch (error) {
      if (attempt === 2) throw new Error('PDF export failed. The editable deck is saved for retry.');
      Utilities.sleep(1000 * (attempt + 1));
    }
  }
}
