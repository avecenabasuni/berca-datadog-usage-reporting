function ddReportCenterQuality_(model) {
  const blocks = [];
  const warnings = [];
  if (!model.coveredMonth) blocks.push('The billing month is incomplete.');
  const billing = model.rows.filter(row => row.fromBillableSummary === true);
  if (!billing.length || billing.some(row => row.conflict)) blocks.push('Billing dimensions are missing or conflicting.');
  if (billing.some(row => (row.billable > 0 && row.onDemand == null) ||
      ((row.committed > 0 || row.onDemand > 0) && row.billable == null))) {
    blocks.push('Required usage values are missing for active billing dimensions.');
  }
  if (model.meterStatus !== 'complete') warnings.push('Supplementary metered usage is incomplete or unavailable.');
  if (model.usageInvestigation?.partial) warnings.push('Supplementary investigation coverage is incomplete.');
  return { blocks, warnings };
}

function ddCenterAccess_() {
  const props = PropertiesService.getScriptProperties();
  const operator = (props.getProperty('DD_CENTER_OPERATOR_EMAIL') || '').trim().toLowerCase();
  const active = Session.getActiveUser().getEmail().trim().toLowerCase();
  const effective = Session.getEffectiveUser().getEmail().trim().toLowerCase();
  if (!operator || active !== operator || effective !== operator) throw new Error('Report Center access denied.');
  return ddCenterContext_(props, operator);
}

function ddCenterContext_(props, operator) {
  const domains = (props.getProperty('DD_CENTER_ALLOWED_DOMAINS') || '').toLowerCase().split(',')
    .map(domain => domain.trim()).filter(Boolean);
  return { props, operator, domains, mode: ddCenterMode_(props),
    site: ddDatadogSite_(props.getProperty('DD_SITE')), book: ddBatchWorkbook_() };
}

function ddCenterMode_(props) {
  const configured = (props.getProperty('DD_CENTER_MODE') || '').trim().toUpperCase();
  if (['SIMULATION', 'PILOT', 'PRODUCTION'].includes(configured)) return configured;
  if (!configured && props.getProperty('DD_CENTER_TEST_MODE') === 'true') return 'SIMULATION';
  return 'DISABLED';
}

function ddCenterRecipient_(context, customer) {
  if (context.mode === 'PRODUCTION') {
    if (!customer.enabled || !customer.pic) return '';
    try {
      return ddCenterEmail_(customer.email, context.domains);
    } catch (error) {
      return '';
    }
  }
  return ['SIMULATION', 'PILOT'].includes(context.mode) ? context.operator : '';
}

function ddCenterPeriodLabel_(month) {
  const date = new Date(month + '-01T00:00:00Z');
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
}

function ddCenterEmailCopy_(customer, month) {
  const period = ddCenterPeriodLabel_(month);
  return {
    subject: 'Datadog Monthly Usage Report – ' + customer.name + ' | ' + period,
    body: 'Hi ' + (customer.pic || 'Sales team') + ',\n\nAku share monthly usage report Datadog untuk ' +
      customer.name + ' periode ' + period + ' ya. Boleh dibantu forward ke customernya?\n\n' +
      'Kalau ada yang mau didiskusikan dari hasil report-nya, nanti kita bisa arrange sesi bareng customer.\n\nThanks ya!',
  };
}

function ddCenterEmail_(value, domains) {
  const email = String(value || '').trim().toLowerCase();
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) ||
      !domains.includes(email.split('@')[1])) throw new Error('Use one email from an allowed internal domain.');
  return email;
}

function doGet() {
  ddCenterAccess_();
  return HtmlService.createHtmlOutputFromFile('ReportCenter').setTitle('Report Center')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

function ddCenterRoster_(context, write) {
  const sheet = context.book.getSheetByName('Customers');
  if (!sheet) throw new Error('The Customers registry is missing.');
  const records = ddHistoryTable_(sheet, 1, ddCustomerColumns_());
  const headers = ['Sales PIC', 'Sales PIC email', 'Distribution eligible'];
  const range = sheet.getRange(1, 9, 1, 3);
  const header = range.getValues()[0];
  const blank = header.every(value => value === '');
  if (!blank && headers.some((value, i) => value !== header[i])) throw new Error('Unexpected Sales mapping columns.');
  const mappings = records.length ? sheet.getRange(2, 9, records.length, 3).getValues() : [];
  if (blank && mappings.some(row => row.some(value => value !== ''))) throw new Error('Sales mapping columns already contain data.');
  if (write) {
    ddCenterProtect_(sheet.getRange('I:K'), context.operator, 'Report Center Sales mapping');
    ddCenterProtect_(sheet.getRange('L:L'), context.operator, 'Report Center short names');
    if (blank) range.setValues([headers]).setFontWeight('bold');
  }
  const shortNames = ddCustomerShortNames_(sheet, records.length, write);
  return { sheet, customers: records.map((row, i) => {
    const accountId = String(row[2] || '').trim();
    const [pic, email, enabled] = mappings[i] || [];
    return { row: i + 2, accountId, scope: ddCustomerScopeKey_({ site: context.site, accountId }),
      name: String(row[1] || ''), shortName: shortNames[i], pic: String(pic || ''), email: String(email || ''), enabled: enabled === true };
  }).filter(customer => customer.accountId) };
}

function ddCenterProtect_(target, operator, description) {
  const isRange = typeof target.getA1Notation === 'function';
  const sheet = isRange ? target.getSheet() : target;
  const type = isRange ? SpreadsheetApp.ProtectionType.RANGE : SpreadsheetApp.ProtectionType.SHEET;
  const prior = sheet.getProtections(type).filter(protection => protection.getDescription() === description);
  if (prior.length > 1) throw new Error('Conflicting protections.');
  const protection = prior[0] || target.protect().setDescription(description);
  if (isRange && protection.getRange().getA1Notation() !== target.getA1Notation()) throw new Error('Unexpected protection range.');
  protection.setWarningOnly(false);
  protection.addEditor(operator);
  const others = protection.getEditors().filter(editor => editor.getEmail().toLowerCase() !== operator);
  if (others.length) protection.removeEditors(others);
  if (protection.canDomainEdit()) protection.setDomainEdit(false);
}

function saveReportCenterCustomer(scope, mapping) {
  const context = ddCenterAccess_();
  return ddWithLock_(() => {
    const { sheet, customers } = ddCenterRoster_(context, true);
    const customer = ddCenterUnique_(customers, scope);
    const name = String(mapping.pic || '').trim();
    if (name.length > 100 || /^[=+@-]/.test(name)) throw new Error('Enter a plain Sales PIC name.');
    const email = mapping.email ? ddCenterEmail_(mapping.email, context.domains) : '';
    const shortName = mapping.shortName === undefined ? customer.shortName || '' : String(mapping.shortName || '').trim();
    if (shortName.length > 40 || /^[=+@-]/.test(shortName) || (shortName && ddReportCustomerLabel_(shortName) !== shortName)) {
      throw new Error('Enter a plain short name of up to 40 characters.');
    }
    if (mapping.enabled === true && (!name || !email)) throw new Error('Enter a Sales PIC name and email before enabling distribution.');
    sheet.getRange(customer.row, 9, 1, 4).setValues([[name, email, mapping.enabled === true, shortName]]);
    SpreadsheetApp.flush();
    return true;
  });
}

function ddCenterUnique_(customers, scope) {
  const matches = customers.filter(customer => customer.scope === scope);
  if (matches.length !== 1) throw new Error('The customer no longer resolves to one account.');
  return matches[0];
}

function ddCenterResolve_(context, scope, month, deckId) {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Invalid billing month.');
  const customer = ddCenterUnique_(ddCenterRoster_(context, false).customers, scope);
  const config = { props: context.props, site: context.site, accountId: customer.accountId, customer: customer.name,
    archiveName: customer.shortName };
  const state = JSON.parse(context.props.getProperty(ddReportStateKey_(config, month)) || '{}');
  if (!state.deckId || state.deckId !== deckId || !state.draftPdfId || !Number.isSafeInteger(state.revision) ||
      (state.reviewScope && state.reviewScope !== customer.scope)) throw new Error('Select the current report revision.');
  return { customer, config, state };
}

function ddCenterHistory_(book) {
  for (const name of ['Report History', 'Datadog Report History']) {
    const sheet = book.getSheetByName(name);
    if (!sheet) continue;
    const headers = ddCentralHistoryHeaders_();
    if (sheet.getRange(1, 1, 1, headers.length).getValues()[0].every((value, i) => value === headers[i])) {
      return ddHistoryTable_(sheet, 1, headers);
    }
  }
  return [];
}

function loadReportCenter() {
  const context = ddCenterAccess_();
  const ledger = ddCenterEvents_(context, false).rows;
  const { customers } = ddCenterRoster_(context, false);
  const publicCustomers = customers.map(({ scope, name, shortName, pic, email, enabled }) => ({ scope, name, shortName, pic, email, enabled }));
  const lookup = new Map(customers.map(customer => [customer.scope, customer]));
  const reports = ddCenterHistory_(context.book).flatMap(row => {
    const customer = lookup.get(row[8]);
    const match = /^https:\/\/docs\.google\.com\/presentation\/d\/([\w-]+)(?:\/edit)?\/?(?:[?#].*)?$/.exec(row[5]);
    if (!customer || !match) return [];
    const state = JSON.parse(context.props.getProperty(ddReportStateKey_(customer, row[1])) || '{}');
    if (state.deckId !== match[1] || !state.draftPdfId) return [];
    const quality = state.reviewQuality || { blocks: ['This revision has no verified billing review metadata.'], warnings: [] };
    return [{ scope: row[8], name: customer.name, month: row[1], revision: state.revision, deckId: match[1],
      slides: 'https://docs.google.com/presentation/d/' + match[1] + '/edit', quality,
      distribution: ddCenterReportStatus_(ledger, row[8], row[1], state.revision),
      mappingReady: context.mode === 'PRODUCTION' ? Boolean(ddCenterRecipient_(context, customer)) :
        customer.enabled && Boolean(customer.pic && customer.email) }];
  }).sort((a, b) => b.month.localeCompare(a.month) || a.name.localeCompare(b.name));
  const gmailUrl = typeof Gmail !== 'undefined' ? ddCenterGmailUrl_(context.operator) : '';
  return { reports, customers: publicCustomers, mode: context.mode, activity: ddCenterActivity_(ledger), gmailUrl };
}

function ddCenterHash_(value) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value));
}

function ddCenterSlideSource_(scope, month, deckId, state) {
  if (typeof Slides === 'undefined') throw new Error('Enable the Advanced Slides service to preview this report.');
  const deck = DriveApp.getFileById(deckId);
  if (deck.isTrashed()) throw new Error('The report deck is unavailable.');
  const modified = deck.getLastUpdated().getTime();
  let document;
  try {
    document = Slides.Presentations.get(deckId, { fields: 'revisionId,slides(objectId)' });
  } catch (_) {
    throw new Error('The presentation is unavailable. Check access or refresh Slides.');
  }
  const ids = (document.slides || []).map(page => page.objectId);
  if (!ids.length || ids.some(id => typeof id !== 'string' || !id)) throw new Error('The presentation has no previewable slides.');
  if (deck.getLastUpdated().getTime() !== modified) throw new Error('Slides changed. Refresh Slides and review the new version.');
  const key = ddCenterHash_(JSON.stringify([scope, month, deckId, state.revision, modified, document.revisionId || '', ids]));
  return { key, ids };
}

function ddCenterCheckSlideSource_(scope, month, deckId, state, expected) {
  const source = ddCenterSlideSource_(scope, month, deckId, state);
  if (source.key !== expected) throw new Error('Slides changed. Refresh Slides and review the new version.');
  return source;
}

function getReportCenterSlideManifest(scope, month, deckId, includeFirst) {
  const context = ddCenterAccess_();
  const { state } = ddCenterResolve_(context, scope, month, deckId);
  const source = ddCenterSlideSource_(scope, month, deckId, state);
  const manifest = { key: source.key, count: source.ids.length, revision: state.revision };
  if (includeFirst === true) {
    manifest.firstImage = ddCenterSlideImage_(context, scope, month, deckId, source, 0, 'LARGE', manifest);
  }
  if (manifest.firstImage && source.ids.length > 1) {
    // Never wait for another render on the critical path. Batch cached neighbors only.
    const prefix = 'report-slide:v2:' + source.key + ':';
    const keys = source.ids.slice(1, 6).flatMap((_, i) => ['LARGE', 'SMALL'].map(size => prefix + (i + 1) + ':' + size));
    try {
      const entries = CacheService.getUserCache().getAll(keys);
      let budget = 512 * 1024;
      for (const key of keys) {
        if (!entries[key]) continue;
        const [index, size] = key.slice(prefix.length).split(':');
        if (manifest.neighbors && manifest.neighbors[index]) continue;
        const image = ddCenterCachedSlide_(key, entries[key]);
        if (!image || image.length > budget) continue;
        if (!manifest.neighbors) manifest.neighbors = {};
        manifest.neighbors[index] = { size, image };
        budget -= image.length;
      }
    } catch (_) { /* Cache failure must not block the cover. */ }
  }
  return manifest;
}

function ddCenterWarmSlides_(config, month, state) {
  try {
    const scope = ddCustomerScopeKey_(config);
    const manifest = getReportCenterSlideManifest(scope, month, state.deckId, true);
    if (manifest.firstImage && manifest.count > 1 && manifest.neighbors?.[1]?.size !== 'LARGE') {
      readReportCenterSlide(scope, month, state.deckId, manifest.key, 1, 'LARGE');
    }
  } catch (_) { /* Optional, operator-scoped warming must not fail report generation. */ }
}

function readReportCenterSlide(scope, month, deckId, sourceKey, index, size) {
  const context = ddCenterAccess_();
  const { state } = ddCenterResolve_(context, scope, month, deckId);
  if (!Number.isSafeInteger(index) || index < 0 || !['SMALL', 'LARGE'].includes(size)) throw new Error('Invalid slide request.');
  const source = ddCenterCheckSlideSource_(scope, month, deckId, state, sourceKey);
  if (!source.ids[index]) throw new Error('The requested slide is unavailable.');
  return ddCenterSlideImage_(context, scope, month, deckId, source, index, size);
}

// Base64 is ASCII. Leave room for metadata under the 100 KB per-entry limit.
const DD_CENTER_CHUNK_SIZE = 94000;
const DD_CENTER_MAX_CHUNKS = 12;

function ddCenterCachedSlide_(key, header) {
  try {
    const cache = CacheService.getUserCache();
    const raw = header || cache.get(key);
    if (!raw) return null;
    const { first, count, digest } = JSON.parse(raw);
    if (typeof first !== 'string' || !Number.isInteger(count) || count < 1 || count > DD_CENTER_MAX_CHUNKS) return null;
    let encoded = first;
    if (count > 1) {
      const keys = Array.from({ length: count - 1 }, (_, i) => key + ':' + (i + 1));
      const parts = cache.getAll(keys);
      if (keys.some(k => !parts[k])) return null;
      encoded += keys.map(k => parts[k]).join('');
    }
    return ddCenterHash_(encoded) === digest ? encoded : null;
  } catch (_) {
    return null;
  }
}

function ddCenterCacheSlide_(key, encoded) {
  const count = Math.ceil(encoded.length / DD_CENTER_CHUNK_SIZE);
  if (count > DD_CENTER_MAX_CHUNKS) return;
  try {
    const entries = { [key]: JSON.stringify({
      first: encoded.slice(0, DD_CENTER_CHUNK_SIZE), count, digest: ddCenterHash_(encoded),
    }) };
    for (let i = 1; i < count; i++) {
      entries[key + ':' + i] = encoded.slice(i * DD_CENTER_CHUNK_SIZE, (i + 1) * DD_CENTER_CHUNK_SIZE);
    }
    CacheService.getUserCache().putAll(entries, 21600);
  } catch (_) {
    // Cache eviction or quota errors must not block a verified preview.
  }
}

function ddCenterSlideImage_(context, scope, month, deckId, source, index, size, optionalImage) {
  const cacheKey = 'report-slide:v2:' + source.key + ':' + index + ':' + size;
  const cached = ddCenterCachedSlide_(cacheKey);
  if (cached) return cached;

  let bytes;
  try {
    const image = Slides.Presentations.Pages.getThumbnail(deckId, source.ids[index], {
      'thumbnailProperties.mimeType': 'PNG', 'thumbnailProperties.thumbnailSize': size,
    });
    // The capability URL stays server-side. No auth headers or unchecked redirects are sent.
    if (!/^https:\/\/(?:[a-z0-9-]+\.)*googleusercontent\.com\/[^\s\\]+$/i.test(image.contentUrl || '')) {
      throw new Error('Unexpected thumbnail origin.');
    }
    const response = UrlFetchApp.fetch(image.contentUrl, { followRedirects: false, muteHttpExceptions: true });
    const status = response.getResponseCode();
    if (status !== 200) throw new Error('Thumbnail HTTP ' + status);
    bytes = response.getContent();
    const png = [137, 80, 78, 71, 13, 10, 26, 10];
    if (bytes.length < 24 || bytes.length > 3 * 1024 * 1024 || png.some((value, i) => (bytes[i] & 255) !== value)) {
      throw new Error('Unsupported thumbnail payload.');
    }
  } catch (error) {
    const transient = /\b(?:429|500|502|503|504)\b|rate limit exceeded|too many times in a short time|service unavailable|timed out|backend error/i.test(String(error.message || ''));
    if (transient) {
      if (!optionalImage) throw new Error('Slide temporarily unavailable.');
      optionalImage.retryCover = true;
    }
    // Keep the authorized manifest usable if only cover rendering failed.
    // Never return the signed URL or suppress authorization/revision errors.
    if (optionalImage) return null;
    throw new Error('The slide image is unavailable. Retry or open the presentation in Google Slides.');
  }
  const current = ddCenterResolve_(context, scope, month, deckId);
  ddCenterCheckSlideSource_(scope, month, deckId, current.state, source.key);
  const encoded = Utilities.base64Encode(bytes);
  ddCenterCacheSlide_(cacheKey, encoded);
  return encoded;
}

function prepareReportCenterEmail(scope, month, deckId, sourceKey) {
  const context = ddCenterAccess_();
  const { customer, state } = ddCenterResolve_(context, scope, month, deckId);
  ddCenterCheckSlideSource_(scope, month, deckId, state, sourceKey);
  return { recipient: ddCenterRecipient_(context, customer),
    mappedRecipient: customer.email, ...ddCenterEmailCopy_(customer, month) };
}

function setupReportCenterSharedPreview() {
  const context = ddCenterAccess_();
  return ddWithLock_(() => {
    const rootId = ddReportFolderId_(context.props.getProperty('DD_REPORT_FOLDER_ID'));
    if (!rootId || typeof Drive === 'undefined') {
      throw new Error('Configure the report root and enable the Advanced Drive service.');
    }
    const root = Drive.Files.get(rootId, { supportsAllDrives: true, fields: 'driveId,mimeType,trashed' });
    if (!root.driveId || root.trashed || root.mimeType !== 'application/vnd.google-apps.folder') {
      throw new Error('Use the Usage Reports folder in the approved shared drive.');
    }
    const query = {
      corpora: 'drive', driveId: root.driveId, includeItemsFromAllDrives: true, supportsAllDrives: true,
      fields: 'nextPageToken,incompleteSearch,files(id,name,driveId,parents,mimeType,trashed,inheritedPermissionsDisabled,capabilities(canDisableInheritedPermissions,canListChildren,canShare))',
    };
    const listed = Drive.Files.list({ ...query,
      q: "'" + rootId + "' in parents and name = '_Report Center Review' and mimeType = 'application/vnd.google-apps.folder' and trashed = false",
    });
    const folders = listed.files || [];
    if (listed.incompleteSearch || listed.nextPageToken || folders.length !== 1) {
      throw new Error('Use one _Report Center Review folder directly inside Usage Reports.');
    }
    const folder = folders[0];
    if (!folder.inheritedPermissionsDisabled) {
      if (!folder.capabilities?.canDisableInheritedPermissions) {
        throw new Error('A Shared Drive Manager must enable Limited access on _Report Center Review.');
      }
      const contents = Drive.Files.list({ ...query, fields: 'nextPageToken,incompleteSearch,files(id)',
        q: "'" + folder.id + "' in parents and trashed = false", pageSize: 1,
      });
      if (contents.incompleteSearch || contents.nextPageToken || contents.files?.length) {
        throw new Error('Use an empty folder when enabling Limited access.');
      }
      Drive.Files.update({ inheritedPermissionsDisabled: true }, folder.id, null, { supportsAllDrives: true, fields: 'id' });
    }
    ddCenterSharedPreviewFolder_(context, ddCenterPreviewMetadata_(folder.id));
    context.props.setProperty('DD_CENTER_PREVIEW_FOLDER_ID', folder.id);
    return 'https://drive.google.com/drive/folders/' + folder.id;
  });
}

function ddCenterPreviewMetadata_(id) {
  if (typeof id !== 'string' || !/^[\w-]+$/.test(id)) throw new Error('Configure an authorized preview folder.');
  if (typeof Drive === 'undefined') return null;
  return Drive.Files.get(id, { supportsAllDrives: true,
    fields: 'id,name,mimeType,size,trashed,driveId,parents,inheritedPermissionsDisabled,capabilities(canListChildren,canShare)',
  });
}

function ddCenterCheckSharedPreviewPermissions_(item, operator) {
  if (item.capabilities?.canShare !== true) throw new Error('The preview permissions cannot be verified by the operator.');
  let pageToken;
  let confirmedAccess = false;
  do {
    const page = Drive.Permissions.list(item.id, {
      supportsAllDrives: true, includePermissionsForView: 'published', pageSize: 100,
      fields: 'nextPageToken,permissions(type,role,emailAddress,view,deleted)', ...(pageToken ? { pageToken } : {}),
    });
    for (const permission of page.permissions || []) {
      if (permission.deleted || (item.mimeType === 'application/vnd.google-apps.folder' &&
          permission.view === 'metadata' && permission.role === 'reader')) continue;
      const manager = permission.role === 'organizer' && ['user', 'group'].includes(permission.type);
      const operatorAccess = permission.type === 'user' &&
        String(permission.emailAddress || '').toLowerCase() === operator;
      if (permission.view || (!manager && !operatorAccess)) {
        throw new Error('Limit preview access to the operator and Shared Drive Managers.');
      }
      confirmedAccess = true;
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
  if (!confirmedAccess) throw new Error('The preview permissions cannot be verified by the operator.');
}

function ddCenterSharedPreviewFolder_(context, folder) {
  const rootId = ddReportFolderId_(context.props.getProperty('DD_REPORT_FOLDER_ID'));
  if (!rootId || !folder?.driveId || folder.trashed ||
      folder.name !== '_Report Center Review' || folder.mimeType !== 'application/vnd.google-apps.folder' ||
      folder.parents?.length !== 1 || folder.parents[0] !== rootId ||
      folder.inheritedPermissionsDisabled !== true || folder.capabilities?.canListChildren !== true) {
    throw new Error('Configure the Limited access _Report Center Review folder directly inside Usage Reports.');
  }
  ddCenterCheckSharedPreviewPermissions_(folder, context.operator);
}

function ddCenterReviewPdf_(context, id) {
  const metadata = ddCenterPreviewMetadata_(id);
  if (!metadata?.driveId) {
    const file = DriveApp.getFileById(id);
    ddCenterRequirePrivate_(file, context.operator);
    return { name: file.getName(), size: file.getSize(), mimeType: file.getMimeType(), getBlob: () => file.getBlob() };
  }
  const folderId = (context.props.getProperty('DD_CENTER_PREVIEW_FOLDER_ID') || '').trim();
  if (metadata.trashed || metadata.mimeType !== 'application/pdf' || metadata.parents?.length !== 1 ||
      metadata.parents[0] !== folderId) throw new Error('The preview PDF changed. Export again.');
  const folder = ddCenterPreviewMetadata_(folderId);
  if (folder?.driveId !== metadata.driveId) throw new Error('The preview PDF changed. Export again.');
  ddCenterSharedPreviewFolder_(context, folder);
  ddCenterCheckSharedPreviewPermissions_(metadata, context.operator);
  const size = Number(metadata.size);
  if (!Number.isSafeInteger(size) || size < 1 || size > 25 * 1024 * 1024) {
    throw new Error('The preview PDF changed or exceeds the attachment limit.');
  }
  return { name: metadata.name, size, mimeType: metadata.mimeType, getBlob() {
    const response = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '?alt=media&supportsAllDrives=true', {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, followRedirects: false, muteHttpExceptions: true,
    });
    if (response.getResponseCode() !== 200) throw new Error('The authorized preview PDF could not be read.');
    return response.getBlob().setName(metadata.name);
  } };
}

function createReportCenterPreview(scope, month, deckId, sourceKey, simulationAfter) {
  const context = ddCenterAccess_();
  if (context.mode === 'PRODUCTION' && !sourceKey) throw new Error('Review Slides in Report Center before exporting.');
  if (simulationAfter !== undefined &&
      (context.mode !== 'SIMULATION' || typeof simulationAfter !== 'string' || !/^[\w-]{36}$/.test(simulationAfter) || !sourceKey)) {
    throw new Error('Repeat simulation requires SIMULATION mode, a completed attempt and a fresh Slides review.');
  }
  return ddWithLock_(() => {
    const { customer, state } = ddCenterResolve_(context, scope, month, deckId);
    if (simulationAfter) ddCenterCheckAttempt_(ddCenterEvents_(context, false).rows, context.mode,
      { scope, month, revision: state.revision, simulationAfter });
    const deck = DriveApp.getFileById(deckId);
    if (deck.isTrashed()) throw new Error('The report deck is unavailable.');
    const modified = deck.getLastUpdated().getTime();
    if (sourceKey !== undefined) ddCenterCheckSlideSource_(scope, month, deckId, state, sourceKey);
    const folderId = (context.props.getProperty('DD_CENTER_PREVIEW_FOLDER_ID') || '').trim();
    if (!/^[\w-]+$/.test(folderId)) throw new Error('Configure an operator-only preview folder.');
    const metadata = ddCenterPreviewMetadata_(folderId);
    const shared = Boolean(metadata?.driveId);
    const folder = shared ? null : DriveApp.getFolderById(folderId);
    if (shared) ddCenterSharedPreviewFolder_(context, metadata);
    else ddCenterRequirePrivate_(folder, context.operator);
    const token = Utilities.getUuid();
    const customerName = ddReportCustomerLabel_(customer.shortName || customer.name);
    const period = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(month + '-01T00:00:00Z'));
    const basename = `${customerName} - Datadog Usage - ${period}`;
    let file;
    let fileId;
    let pdf;
    let hash;
    try {
      if (shared) {
        const blob = ddExportPdfBlob_(deck).setName(basename + '.pdf');
        fileId = Drive.Files.create({ name: basename + '.pdf', mimeType: 'application/pdf', parents: [folderId] },
          blob, { supportsAllDrives: true, fields: 'id' }).id;
        pdf = ddCenterReviewPdf_(context, fileId);
        hash = ddCenterHash_(blob.getBytes());
      } else {
        file = ddSavePdf_(deck, folder, basename);
        fileId = file.getId();
        ddCenterRequirePrivate_(file, context.operator);
        pdf = { name: file.getName(), size: file.getSize() };
        hash = ddCenterHash_(file.getBlob().getBytes());
      }
      if (sourceKey !== undefined) ddCenterCheckSlideSource_(scope, month, deckId, state, sourceKey);
      if (deck.getLastUpdated().getTime() !== modified) throw new Error('Slides changed during export. Export a fresh preview.');
    } catch (error) {
      if (file) ddTrashNewFile_(file);
      if (shared && fileId) {
        try { Drive.Files.update({ trashed: true }, fileId, null, { supportsAllDrives: true, fields: 'id' }); }
        catch (cleanupError) { console.warn('The rejected preview could not be moved to Trash.'); }
      }
      throw error;
    }
    const preview = { scope, month, deckId, revision: state.revision, modified, pdfId: fileId, hash, name: pdf.name,
      mapping: [customer.pic, customer.email, customer.enabled], shortName: customer.shortName || '', mode: context.mode };
    const recipient = ddCenterRecipient_(context, customer);
    if (context.mode === 'PRODUCTION') preview.recipient = recipient;
    if (sourceKey !== undefined) preview.slideSourceKey = sourceKey;
    if (simulationAfter) preview.simulationAfter = simulationAfter;
    CacheService.getScriptCache().put('report-preview:' + token, JSON.stringify(preview), 3600);
    return { token, pdfUrl: 'https://drive.google.com/file/d/' + fileId + '/view', filename: preview.name,
      sha256: preview.hash, inlineAvailable: pdf.size <= 6 * 1024 * 1024,
      recipient, mappedRecipient: customer.email, reference: context.mode === 'PILOT' ? 'Pilot reference: ' + token : '',
      ...(context.mode === 'PRODUCTION' && recipient ? {
        sender: context.operator, savedRouting: ddCenterSavedRouting_(context, scope, recipient),
      } : {}),
      ...(simulationAfter ? { simulationAfter } : {}),
      ...ddCenterEmailCopy_(customer, month) };
  });
}

function readReportCenterPreview(token) {
  const context = ddCenterAccess_();
  if (typeof token !== 'string' || !/^[\w-]{36}$/.test(token)) throw new Error('Invalid preview.');
  const cached = CacheService.getScriptCache().get('report-preview:' + token);
  if (!cached) throw new Error('The preview has expired. Export again.');
  const preview = JSON.parse(cached);
  const { customer, state } = ddCenterResolve_(context, preview.scope, preview.month, preview.deckId);
  if (preview.mode !== context.mode || state.revision !== preview.revision || (preview.shortName || '') !== (customer.shortName || '') ||
      JSON.stringify(preview.mapping) !== JSON.stringify([customer.pic, customer.email, customer.enabled])) {
    throw new Error('The revision, operating mode or sales mapping changed. Export again.');
  }
  const deck = DriveApp.getFileById(preview.deckId);
  if (deck.isTrashed() || deck.getLastUpdated().getTime() !== preview.modified) throw new Error('Slides changed. Export again.');
  if (preview.slideSourceKey) ddCenterCheckSlideSource_(preview.scope, preview.month, preview.deckId, state, preview.slideSourceKey);
  const pdf = ddCenterReviewPdf_(context, preview.pdfId);
  if (pdf.name !== preview.name || pdf.mimeType !== 'application/pdf') throw new Error('The preview PDF changed. Export again.');
  const limit = 6 * 1024 * 1024;
  if (pdf.size > limit) throw new Error('This PDF exceeds the inline size limit. Open it in Drive.');
  const blob = pdf.getBlob();
  const bytes = blob.getBytes();
  if (!bytes.length || bytes.length > limit || blob.getContentType() !== 'application/pdf' ||
      ddCenterHash_(bytes) !== preview.hash) throw new Error('The preview PDF changed. Export again.');
  return Utilities.base64Encode(bytes);
}

function loadReportCenterPdfRuntime() {
  ddCenterAccess_();
  const html = HtmlService.createTemplateFromFile('ReportCenterPdfRuntime').getRawContent();
  const assets = /<script type="application\/json">([\s\S]*?)<\/script>/.exec(html);
  if (!assets) throw new Error('The PDF viewer runtime is unavailable.');
  const { version, main, worker } = JSON.parse(assets[1]);
  return { version, main: main.join(''), worker: worker.join('') };
}

function ddCenterRequirePrivate_(item, operator) {
  if (item.isTrashed() || item.getOwner()?.getEmail().toLowerCase() !== operator ||
      item.getSharingAccess() !== DriveApp.Access.PRIVATE ||
      [...item.getEditors(), ...item.getViewers()].some(user => user.getEmail().toLowerCase() !== operator)) {
    throw new Error('Use a private preview folder owned by the operator.');
  }
}

function ddCenterEvents_(context, write) {
  const name = 'Distribution Log';
  let sheet = context.book.getSheetByName(name);
  if (!sheet && !write) return { rows: [] };
  if (!sheet) sheet = context.book.insertSheet(name);
  if (write) ddCenterProtect_(sheet, context.operator, 'Report Center distribution events');
  return { sheet, rows: ddHistoryTable_(sheet, 1, ['Recorded UTC', 'Attempt', 'Scope', 'Month', 'Revision',
    'Event', 'Actor', 'Customer', 'Snapshot JSON']) };
}

function ddCenterPublicEvent_(row) {
  const { archive, gmailReference, to, cc, bcc, gmailIssue, attachment, direct } = JSON.parse(row[8] || '{}');
  return { time: row[0], attempt: row[1], month: row[3], revision: row[4], event: row[5], name: row[7],
    mode: ddCenterEventMode_(row), ...(archive ? { archive } : {}),
    ...(gmailReference ? { gmailReference } : {}), ...(direct ? { direct } : {}), ...(to ? { actualTo: to } : {}),
    ...(cc ? { cc } : {}), ...(bcc ? { bcc } : {}),
    ...(gmailIssue ? { gmailIssue } : {}), ...(attachment ? { attachment } : {}) };
}

function ddCenterActivity_(rows) {
  // The reservation records the actual recipient. A later mapping is not historical evidence.
  const latest = new Map();
  for (const row of rows) latest.set(row[1], row);
  const recent = rows.filter((row, index) => index >= rows.length - 100 ||
    (row === latest.get(row[1]) && ddCenterPendingGmail_(row[5])));
  const attempts = new Set(recent.map(row => row[1]));
  const recipients = new Map();
  for (const row of rows) {
    if (!['Sending', 'Gmail draft pending', 'Gmail send pending'].includes(row[5]) || !attempts.has(row[1])) continue;
    const approved = JSON.parse(row[8] || '{}').approved;
    const recipient = approved?.routing ? approved.routing.to.join(', ') : approved?.recipient;
    if (typeof recipient === 'string' && recipient) recipients.set(row[1], recipient);
  }
  return recent.reverse().map(row => ({ ...ddCenterPublicEvent_(row), recipient: recipients.get(row[1]) || '' }));
}

function ddCenterEventMode_(row) {
  const detail = JSON.parse(row[8] || '{}');
  return detail.mode || detail.approved?.mode || 'SIMULATION';
}

function ddCenterReportStatus_(rows, scope, month, revision) {
  const latest = new Map();
  for (const row of rows) if (row[2] === scope && row[3] === month) latest.set(row[1], row);
  return [...latest.values()].filter(row =>
    Number(row[4]) === revision || ddCenterPendingAttempt_(row[5])).map(ddCenterPublicEvent_);
}

function ddCenterPendingAttempt_(event) {
  return ['Sending', 'Unconfirmed'].includes(event) || ddCenterPendingGmail_(event);
}

function ddCenterPendingGmail_(event) {
  return ['Gmail send pending', 'Gmail submitted', 'Gmail send unconfirmed', 'Gmail draft pending', 'Gmail draft', 'Gmail draft unconfirmed', 'Gmail verification required'].includes(event);
}

function ddCenterAppend_(log, context, attempt, preview, customerName, event, detail) {
  const row = log.sheet.getLastRow() + 1;
  ddEnsureHistoryRows_(log.sheet, row);
  const name = /^[=+@-]/.test(customerName) ? "'" + customerName : customerName;
  log.sheet.getRange(row, 1, 1, 9).setNumberFormat('@').setValues([[
    new Date().toISOString(), attempt, preview.scope, preview.month, String(preview.revision),
    event, context.operator, name, JSON.stringify({ ...detail, mode: preview.mode || context.mode }),
  ]]);
  SpreadsheetApp.flush();
}

function ddCenterCheckAttempt_(rows, mode, preview) {
  const scoped = rows.filter(row => (mode === 'PILOT' || (row[2] === preview.scope && row[3] === preview.month)) &&
    ddCenterEventMode_(row) === mode);
  const latest = new Map(scoped.map(row => [row[1], row]));
  const attempts = [...latest.values()];
  const completed = attempts.filter(row => (mode === 'PILOT' || Number(row[4]) === preview.revision) &&
    ['Simulated', 'Submitted', 'Confirmed sent'].includes(row[5]));
  const unresolved = attempts.some(row => ddCenterPendingAttempt_(row[5]));
  if (preview.simulationAfter) {
    const prior = completed[completed.length - 1];
    const reused = preview.pdfId && scoped.some(row => row[5] === 'Sending' &&
      JSON.parse(row[8] || '{}').approved?.pdfId === preview.pdfId);
    if (mode === 'SIMULATION' && !unresolved && prior?.[5] === 'Simulated' &&
        prior[1] === preview.simulationAfter && !reused) return;
  } else if (!unresolved && !completed.length) {
    return;
  }
  throw new Error('This report already has a completed or unresolved distribution attempt.');
}

function ddCenterArchive_(context, attempt, approved, blob) {
  const customer = ddCenterUnique_(ddCenterRoster_(context, false).customers, approved.scope);
  const folderId = ddReportFolderId_(context.props.getProperty('DD_REPORT_FOLDER_ID'));
  if (!folderId) throw new Error('Set DD_REPORT_FOLDER_ID before archiving a production PDF.');
  const config = { site: context.site, accountId: customer.accountId, customer: customer.name,
    archiveName: customer.shortName, folderId };
  const folder = ddReportMonthFolder_(config, approved.month);
  const working = ddReportRestrictedFolder_(ddReportChildFolder_(folder, 'Working'));
  const prefix = 'Report Center final PDF: ';
  const marker = prefix + attempt + ' (revision ' + approved.revision + ')';
  let current;
  const previous = [];
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (file.isTrashed()) continue;
    const description = file.getDescription() || '';
    if (description === marker) current = file;
    else if (description.startsWith(prefix)) previous.push(file);
    else if (file.getName() === approved.name) throw new Error('An unmanaged file already has the final PDF name.');
  }
  if (current && ddCenterHash_(current.getBlob().getBytes()) !== approved.hash) {
    throw new Error('The archived PDF does not match the approved attachment.');
  }
  if (!current) {
    const stagedName = 'Archive ' + attempt + '.pdf';
    const staged = working.getFilesByName(stagedName);
    while (staged.hasNext()) {
      const file = staged.next();
      if (file.isTrashed()) continue;
      if (current || ddCenterHash_(file.getBlob().getBytes()) !== approved.hash) {
        throw new Error('The staged archive PDF cannot be verified.');
      }
      current = file;
    }
    if (!current) current = working.createFile((blob || ddCenterArchiveSource_(context, approved)).setName(stagedName));
    current.setDescription(marker);
    current.moveTo(folder);
  }
  for (const file of previous) {
    const revision = /\(revision (\d+)\)$/.exec(file.getDescription())?.[1];
    file.moveTo(working);
    if (revision) file.setName(file.getName().replace(/\.pdf$/i, '') + ' - Rev ' + revision + '.pdf');
  }
  current.setName(approved.name);
  return { status: 'saved', fileId: current.getId() };
}

function ddCenterArchiveSource_(context, approved) {
  const file = ddCenterReviewPdf_(context, approved.pdfId);
  const blob = file.getBlob();
  if (blob.getContentType() !== 'application/pdf' || ddCenterHash_(blob.getBytes()) !== approved.hash) {
    throw new Error('The approved PDF is unavailable or has changed.');
  }
  return blob;
}

function ddCenterRecordArchive_(context, attempt, approved, blob) {
  try {
    return ddCenterArchive_(context, attempt, approved, blob);
  } catch (error) {
    return { status: 'failed' };
  }
}

function approveReportCenterPreview(token, subject, body, reviewedRecipient, simulatedRouting, html) {
  return ddCenterSubmitPreview_(token, subject, body, reviewedRecipient, false, null, simulatedRouting, html);
}

function createReportCenterGmailDraft(token, subject, body, reviewedRecipient) {
  return ddCenterSubmitPreview_(token, subject, body, reviewedRecipient, true);
}

function sendReportCenterEmail(token, subject, body, reviewedRecipient, routing, saveDefaults, html) {
  if (!routing || typeof saveDefaults !== 'boolean') throw new Error('Review the email recipients before sending.');
  return ddCenterSubmitPreview_(token, subject, body, reviewedRecipient, true, { routing, saveDefaults }, null, html);
}

function ddCenterRouting_(routing, domains) {
  const seen = new Set();
  const fields = {};
  for (const field of ['to', 'cc', 'bcc']) {
    const input = routing[field];
    if (!Array.isArray(input) || input.length > 20 || (field === 'to' && !input.length)) {
      throw new Error('Enter valid recipients: at least one To address and up to 20 addresses per field.');
    }
    fields[field] = input.map(value => {
      if (typeof value !== 'string' || value.length > 254 || /[\r\n]/.test(value)) {
        throw new Error('Enter valid recipients from allowed internal domains.');
      }
      const address = ddCenterEmail_(value, domains);
      if (seen.has(address)) throw new Error('Remove duplicate recipients before sending.');
      seen.add(address);
      return address;
    });
  }
  if (JSON.stringify(fields).length > 4000) throw new Error('Shorten the recipient list before sending.');
  return fields;
}

function ddCenterRoutingKey_(scope) {
  return 'DD_CENTER_ROUTING_' + ddCenterHash_(scope);
}

function ddCenterSavedRouting_(context, scope, recipient) {
  try {
    const value = JSON.parse(context.props.getProperty(ddCenterRoutingKey_(scope)) || 'null');
    if (value?.mappedRecipient === recipient) return ddCenterRouting_(value.routing, context.domains);
  } catch (error) {
    // Ignore stale or invalid preferences and use the current Sales PIC.
  }
  return null;
}

function ddCenterValidateEmailHtml_(html) {
  if (html === undefined || html === '') return '';
  // The editor emits this subset without links, images, styles or arbitrary attributes.
  const tags = /<\/?(?:p|strong|em|u|ul|ol|li)>|<br\s*\/?>|<ol start="[1-9][0-9]{0,5}">/gi;
  if (typeof html !== 'string' || html.length > 12000 || /[<>]/.test(html.replace(tags, '')) ||
      /https?:\/\/|(?:docs|drive)\.google\.com\b/i.test(html)) {
    throw new Error('Enter a valid formatted message without links.');
  }
  return html;
}

function ddCenterSubmitPreview_(token, subject, body, reviewedRecipient, viaGmail, direct, simulatedRouting, html) {
  const context = ddCenterAccess_();
  if (!['SIMULATION', 'PILOT', 'PRODUCTION'].includes(context.mode)) throw new Error('Distribution is disabled in this mode.');
  if (viaGmail) {
    if (context.mode !== 'PRODUCTION') throw new Error('Gmail drafts are disabled in this mode.');
    ddCenterRequireGmail_(context);
  }
  if (!viaGmail && context.mode === 'PRODUCTION') {
    throw new Error('Use a Gmail draft for production distribution.');
  }
  const live = context.mode === 'PILOT';
  if (!/^[\w-]{36}$/.test(token)) throw new Error('Invalid preview.');
  if ((!viaGmail || direct) && (typeof subject !== 'string' || !subject.trim() || subject.length > 180 || /[\r\n]/.test(subject) ||
      typeof body !== 'string' || !body.trim() || body.length > 8000 ||
      /https?:\/\/|(?:docs|drive)\.google\.com\b/i.test(subject + '\n' + body))) {
    throw new Error('Enter a valid subject and message without links.');
  }
  const approvedHtml = ddCenterValidateEmailHtml_(html);
  const reservation = ddWithLock_(() => {
    if (ddCenterMode_(context.props) !== context.mode) throw new Error('Operating mode changed. Export again.');
    const cached = CacheService.getScriptCache().get('report-preview:' + token);
    if (!cached) throw new Error('The preview has expired. Export again.');
    const preview = JSON.parse(cached);
    const { customer, state } = ddCenterResolve_(context, preview.scope, preview.month, preview.deckId);
    if (!state.reviewQuality || !Array.isArray(state.reviewQuality.blocks) || state.reviewQuality.blocks.length) {
      throw new Error('Billing eligibility has not been established for this revision.');
    }
    if (!customer.enabled || !customer.pic) throw new Error('Enable distribution and assign a Sales PIC.');
    const mappedRecipient = ddCenterEmail_(customer.email, context.domains);
    const recipient = context.mode === 'PRODUCTION' ? mappedRecipient : ddCenterEmail_(context.operator, context.domains);
    if (preview.mode !== context.mode || state.revision !== preview.revision || (preview.shortName || '') !== (customer.shortName || '') ||
        JSON.stringify(preview.mapping) !== JSON.stringify([customer.pic, customer.email, customer.enabled])) {
      throw new Error('The revision or sales mapping changed. Export again.');
    }
    if (context.mode === 'PRODUCTION' && (!preview.slideSourceKey || recipient !== preview.recipient || recipient !== reviewedRecipient)) {
      throw new Error('The reviewed recipient does not match the Sales PIC. Export again.');
    }
    const log = ddCenterEvents_(context, true);
    if (simulatedRouting != null && context.mode !== 'SIMULATION') {
      throw new Error('Simulated recipients are disabled in this mode.');
    }
    const routing = direct ? ddCenterRouting_(direct.routing, context.domains) :
      simulatedRouting != null ? ddCenterRouting_(simulatedRouting, context.domains) : null;
    if (viaGmail && !direct) {
      const existing = ddCenterExistingGmail_(log.rows, preview, recipient);
      if (existing) return { existing };
      ({ subject, body } = ddCenterEmailCopy_(customer, preview.month));
    }
    const pdf = ddCenterReviewPdf_(context, preview.pdfId);
    if (pdf.name !== preview.name || pdf.mimeType !== 'application/pdf' || pdf.size > 25 * 1024 * 1024) {
      throw new Error('The preview PDF changed or exceeds the attachment limit.');
    }
    const blob = pdf.getBlob();
    const bytes = blob.getBytes();
    if (blob.getContentType() !== 'application/pdf' ||
        !bytes.length || bytes.length > 25 * 1024 * 1024 ||
        ddCenterHash_(bytes) !== preview.hash) throw new Error('The preview PDF changed or exceeds the attachment limit.');
    const deck = DriveApp.getFileById(preview.deckId);
    if (deck.isTrashed() || deck.getLastUpdated().getTime() !== preview.modified) throw new Error('Slides changed. Export again.');
    ddCenterCheckAttempt_(log.rows, context.mode, preview);
    if (live && MailApp.getRemainingDailyQuota() < 1) throw new Error('The sender has no email quota remaining.');
    if (preview.slideSourceKey) ddCenterCheckSlideSource_(preview.scope, preview.month, preview.deckId, state, preview.slideSourceKey);
    blob.setName(preview.name);
    const attempt = Utilities.getUuid();
    const gmailReference = viaGmail ? 'RC' + attempt.replace(/-/g, '') : '';
    const messageBody = viaGmail ? body + '\n\nReport Center reference: ' + gmailReference :
      context.mode === 'PILOT' ? body + '\n\nPilot reference: ' + token : body;
    const messageHtml = approvedHtml ? approvedHtml + (viaGmail ? '<p>Report Center reference: ' + gmailReference + '</p>' :
      live ? '<p>Pilot reference: ' + token + '</p>' : '') : '';
    const snapshot = { ...preview, recipient, subject, body: messageBody,
      ...(messageHtml ? { htmlBody: messageHtml } : {}),
      ...(viaGmail ? { gmailReference } : {}), ...(routing ? { routing } : {}) };
    ddCenterAppend_(log, context, attempt, preview, customer.name, direct ? 'Gmail send pending' : viaGmail ? 'Gmail draft pending' : 'Sending',
      { approved: snapshot, fingerprint: ddCenterHash_(JSON.stringify(snapshot)),
        ...(viaGmail ? { gmailReference, attachment: preview.name } : {}), ...(direct ? { direct: true } : {}) });
    return { attempt, preview, name: customer.name, gmailReference, routing, recipient,
      message: { to: routing ? routing.to.join(', ') : recipient, subject, body: messageBody, attachments: [blob],
        ...(messageHtml ? { htmlBody: messageHtml } : {}),
        ...(routing ? { cc: routing.cc.join(', '), bcc: routing.bcc.join(', ') } : {}) } };
  });
  if (direct) return ddCenterSendGmail_(context, reservation, direct.saveDefaults);
  if (viaGmail) return reservation.existing ?
    ddCenterGmailDraftResult_(context, reservation.existing) : ddCenterCreateGmailDraft_(context, reservation);
  let event = live ? 'Submitted' : 'Simulated';
  try {
    if (ddCenterMode_(context.props) !== context.mode) throw new Error('Operating mode changed after reservation.');
    if (live) {
      if (reservation.message.to !== context.operator) throw new Error('Pilot recipient mismatch.');
      MailApp.sendEmail(reservation.message);
    } else {
      ddCenterMockTransport_(reservation.message);
    }
  } catch (error) {
    event = 'Unconfirmed';
  }
  ddWithLock_(() => ddCenterAppend_(ddCenterEvents_(context, true), context, reservation.attempt,
    reservation.preview, reservation.name, event, {}));
  return { attempt: reservation.attempt, event };
}

function ddCenterMockTransport_(message) {
  if (message.attachments.length !== 1) throw new Error('The simulation requires exactly one PDF attachment.');
}

function reconcileReportCenterAttempt(attempt, sent, reason) {
  const context = ddCenterAccess_();
  if (typeof sent !== 'boolean' || typeof reason !== 'string' || reason.trim().length < 10 || reason.length > 1000) {
    throw new Error('Enter the outcome and evidence for reconciliation.');
  }
  return ddWithLock_(() => {
    const log = ddCenterEvents_(context, true);
    const row = [...log.rows].reverse().find(item => item[1] === attempt);
    // A Sending record may still belong to a live Apps Script execution.
    if (!row || (row[5] !== 'Unconfirmed' && !(row[5] === 'Sending' &&
        Date.now() - Date.parse(row[0]) > 10 * 60 * 1000))) throw new Error('This attempt cannot be reconciled yet.');
    const mode = ddCenterEventMode_(row);
    if (sent && !['PILOT', 'PRODUCTION'].includes(mode)) throw new Error('This attempt cannot be confirmed as sent.');
    ddCenterAppend_(log, context, attempt, { scope: row[2], month: row[3], revision: row[4], mode }, row[7],
      sent ? 'Confirmed sent' : 'Confirmed not sent', { evidence: reason.trim(),
        ...(sent && mode === 'PRODUCTION' ? { archive: { status: 'pending' } } : {}) });
    return true;
  });
}

function retryReportCenterArchive(attempt) {
  const context = ddCenterAccess_();
  return ddWithLock_(() => {
    const log = ddCenterEvents_(context, true);
    const rows = log.rows.filter(row => row[1] === attempt);
    const latest = rows[rows.length - 1];
    if (!latest || ddCenterEventMode_(latest) !== 'PRODUCTION' || !['Submitted', 'Confirmed sent'].includes(latest[5])) {
      throw new Error('Only a submitted production report can be archived.');
    }
    const newer = log.rows.some(row => row[2] === latest[2] && row[3] === latest[3] &&
      Number(row[4]) > Number(latest[4]) && ['Submitted', 'Confirmed sent'].includes(row[5]) &&
      ddCenterEventMode_(row) === 'PRODUCTION');
    if (newer) throw new Error('A newer submitted revision is already recorded for this month.');
    const approved = JSON.parse(rows.find(row => ['Sending', 'Gmail draft pending', 'Gmail send pending'].includes(row[5]))?.[8] || '{}').approved;
    if (!approved || approved.scope !== latest[2] || approved.month !== latest[3]) {
      throw new Error('The original approval snapshot is unavailable.');
    }
    const detail = JSON.parse(latest[8] || '{}');
    if (detail.gmailReference && detail.archive?.status !== 'saved') {
      const entry = ddCenterGmailAttempts_(rows).get(attempt);
      if (!ddCenterApprovedGmail_(entry)) throw new Error('The original Gmail approval is unavailable.');
      const issue = ddCenterGmailRevisionIssue_(context, approved);
      if (issue) throw new Error(issue);
    }
    const archive = ddCenterRecordArchive_(context, attempt, approved);
    ddCenterAppend_(log, context, attempt, approved, latest[7], latest[5], { ...detail, archive });
    return archive;
  });
}
