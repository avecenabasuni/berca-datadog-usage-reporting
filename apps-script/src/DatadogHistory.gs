function ddLegacyReportHistoryHeaders_() {
  return ['Billing month', 'Version', 'Created (WIB)', 'Status', 'Slides', 'Draft PDF', 'Reviewed PDF'];
}

function ddUsageHistoryHeaders_() {
  return ['Billing month', 'Version', 'Product or feature', 'Committed', 'Billed', 'Measured', 'Extra usage', 'Data state'];
}

function ddHistoryVersion_(revision) {
  return `v${parseInt(String(revision || 1).replace(/^v/, ''), 10) || 1}.0`;
}

function ddRecordReportHistory_(config, month, state, deck, loadModel) {
  if (!config.historySpreadsheetId) return;
  try {
    const book = SpreadsheetApp.openById(config.historySpreadsheetId);
    const scope = ddCustomerScopeKey_(config);
    const history = ddCentralReportHistory_(book);
    const sheet = ddCustomerHistorySheet_(book, config);
    ddMigrateUsageSheet_(sheet, history, config.customer, scope);
    const version = ddHistoryVersion_(state.revision);
    if (loadModel) ddRecordUsageHistory_(sheet, month, version, loadModel, config.refreshUsageInvestigation);
    const pdfLink = id => id ? `https://drive.google.com/open?id=${encodeURIComponent(id)}` : '';
    ddUpsertCentralHistory_(history, [[
      config.customer, month, version,
      Utilities.formatDate(deck.getDateCreated(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss'),
      state.reviewedPdfId ? 'Reviewed PDF exported' : 'Draft ready',
      deck.getUrl(), pdfLink(state.draftPdfId), pdfLink(state.reviewedPdfId), scope,
    ]]);
    SpreadsheetApp.flush();
    return true;
  } catch (error) {
    console.warn('Report history could not be updated. Check spreadsheet access and headers. Use the regular generate function or retry the reviewed export.');
    return false;
  }
}

function ddRecordUsageHistory_(sheet, month, version, loadModel, refreshInvestigation = false) {
  const records = ddHistoryTable_(sheet, 1, ddUsageHistoryHeaders_());
  const monthRows = records.map((row, index) => ({ row, index })).filter(item => item.row[0] === month);
  const usageOnly = 'Usage only';
  if (!version) {
    const latest = Math.max(0, ...monthRows.map(item => Number(/^v(\d+)\.0$/.exec(item.row[1])?.[1]) || 0));
    version = latest ? ddHistoryVersion_(latest) : usageOnly;
  }
  let sameVersion = monthRows.filter(item => item.row[1] === version);
  if (sameVersion.length && !refreshInvestigation) return;
  const model = loadModel();
  const investigations = model.usageInvestigationNotes;
  const hasInvestigation = ddUsageInvestigationColumn_(sheet, Boolean(investigations?.size));
  const rows = model.rows.map(row => [
    month, version, row.name,
    row.committed ?? '', ddCustomerUnit_(ddHybridCommitUnit_(row)) || '',
    row.billable ?? '', ddCustomerUnit_(ddHybridUnit_(row)) || '',
    row.metered ?? '', row.meteredAvailable ? 'bytes' : '', row.onDemand ?? '',
    [
      !model.coveredMonth ? 'Partial billing month' : '',
      row.conflict ? 'Conflicting billing values' : '',
      row.meteredAvailable && row.meterStatus !== 'complete' ? `Measured usage: ${row.meterStatus}` : '',
      !row.known ? 'Mapping needs check' : '',
    ].filter(Boolean).join(' / '),
    investigations?.get(row.key) || '',
  ]);
  if (sameVersion.length && !hasInvestigation) return;
  if (hasInvestigation && monthRows.length) {
    const descriptions = sheet.getRange(2, 9, records.length, 1).getValues();
    const extraFormats = sheet.getRange(2, 7, records.length, 1).getNumberFormats();
    const sameEvidence = (old, current) => {
      const [value, format] = ddUsageHistoryQuantity_(current[9], current[6]);
      return old.row[2] === current[2] && old.row[6] === value && extraFormats[old.index][0] === format && old.row[7] === current[10];
    };
    if (refreshInvestigation && version !== usageOnly && rows.some(current => current[11] &&
      sameVersion.filter(old => sameEvidence(old, current)).length !== 1)) {
      version = usageOnly;
      for (const row of rows) row[1] = version;
      sameVersion = monthRows.filter(item => item.row[1] === version);
    }
    if (sameVersion.length) {
      if (version === usageOnly && sameVersion.length === rows.length &&
          sameVersion.every((item, index) => item.index === sameVersion[0].index + index && item.row[2] === rows[index][2])) {
        ddWriteUsageRows_(sheet, sameVersion[0].index + 2, rows, true);
        return;
      }
      if (version === usageOnly) {
        const existing = new Set(sameVersion.map(item => item.row[2]));
        ddWriteUsageRows_(sheet, records.length + 2, rows.filter(row => !existing.has(row[2])), true);
      }
      for (const old of sameVersion) {
        const matches = rows.filter(current => version === usageOnly ? old.row[2] === current[2] : sameEvidence(old, current));
        if (matches.length !== 1) continue;
        if (version === usageOnly) ddWriteUsageRows_(sheet, old.index + 2, matches, true);
        else if (descriptions[old.index][0] !== matches[0][11]) {
          sheet.getRange(old.index + 2, 9, 1, 1).setValue(matches[0][11]).setWrap(true);
        }
      }
      return;
    }
    if (!investigations) {
      const newestFirst = [...monthRows].reverse();
      for (const row of rows) {
        const prior = newestFirst.find(old => sameEvidence(old, row));
        if (prior) row[11] = descriptions[prior.index][0];
      }
    }
  }
  const preview = monthRows.filter(item => item.row[1] === usageOnly);
  const canPromote = version !== usageOnly && preview.length === rows.length && preview.length &&
    preview.every((item, index) => item.index === preview[0].index + index && item.row[2] === rows[index][2]);
  ddWriteUsageRows_(sheet, canPromote ? preview[0].index + 2 : records.length + 2, rows, hasInvestigation);
}

function ddUsageInvestigationColumn_(sheet, create) {
  const header = 'Finding or next check';
  const column = sheet.getRange(1, 9, 1, 1);
  const current = column.getValues()[0][0];
  if (current === header) return true;
  if (!create) return false;
  if (current || (sheet.getLastRow() > 1 && sheet.getRange(2, 9, sheet.getLastRow() - 1, 1).getValues()
    .some(row => row[0] !== ''))) throw new Error('The next usage column already contains data.');
  column.setValue(header).setFontWeight('bold');
  sheet.setColumnWidth(9, 345);
  return true;
}

function ddUsageHistoryQuantity_(value, unit) {
  if (typeof value === 'number' && Math.abs(value) < 1e15) {
    return [value, unit ? `#,##0" ${String(unit).replace(/["\r\n]/g, ' ').trim()}"` : '#,##0'];
  }
  const number = String(value ?? '').replace(/^'/, '');
  const text = number ? [number, unit].filter(Boolean).join(' ') : '';
  return [text.startsWith('=') ? "'" + text : text, '@'];
}

function ddWriteUsageRows_(sheet, start, rows, hasInvestigation = false) {
  if (!rows.length) return;
  const values = [];
  const formats = [];
  const literal = value => typeof value === 'string' && value.startsWith('=') ? "'" + value : value;
  for (const [month, version, product, commit, commitUnit, billed, billUnit, metered, meterUnit, extra, status, investigation] of rows) {
    const row = [month, version === 'Usage only' ? version : ddHistoryVersion_(version), literal(product)];
    const format = ['@', '@', '@'];
    for (const [value, unit] of [[commit, commitUnit], [billed, billUnit], [metered, meterUnit], [extra, billUnit]]) {
      const [quantity, numberFormat] = ddUsageHistoryQuantity_(value, unit);
      row.push(quantity);
      format.push(numberFormat);
    }
    row.push(status);
    format.push('@');
    if (hasInvestigation) {
      row.push(literal(investigation || ''));
      format.push('@');
    }
    values.push(row);
    formats.push(format);
  }
  ddEnsureHistoryRows_(sheet, start + rows.length - 1);
  sheet.getRange(start, 1, rows.length, hasInvestigation ? 9 : 8).setNumberFormats(formats).setValues(values);
  sheet.getRange(start, 3, rows.length, 1).setWrap(true);
  sheet.getRange(start, 8, rows.length, hasInvestigation ? 2 : 1).setWrap(true);
}

function reorganizeDatadogSheets() {
  return ddWithLock_(() => {
    const book = ddBatchWorkbook_();
    const history = ddCentralReportHistory_(book);
    const props = PropertiesService.getScriptProperties();
    const site = ddDatadogSite_(props.getProperty('DD_SITE'));
    const roster = book.getSheetByName('Customers');
    const names = new Map();
    if (roster && roster.getLastRow() > 1) {
      for (const [customer, accountId] of roster.getRange(2, 2, roster.getLastRow() - 1, 2).getValues()) {
        if (customer && accountId) names.set(ddCustomerScopeKey_({ site, accountId }), customer);
      }
    }
    let migrated = 0;
    let skipped = 0;
    for (const sheet of book.getSheets()) {
      const scopes = ddHistoryScopes_(sheet);
      if (!scopes.length) continue;
      try {
        if (new Set(scopes).size !== 1) throw new Error('Conflicting usage sheet ownership.');
        if (ddMigrateUsageSheet_(sheet, history, names.get(scopes[0]) || sheet.getName(), scopes[0])) migrated++;
      } catch (error) {
        skipped++;
        console.warn('One customer sheet could not be reorganized. Its original data remains available.');
      }
    }
    SpreadsheetApp.flush();
    console.log(`Reorganized ${migrated} customer sheet(s). Skipped ${skipped}.`);
    return { migrated, skipped };
  });
}

function ddCentralHistoryHeaders_() {
  return ['Customer', ...ddLegacyReportHistoryHeaders_(), 'Scope'];
}

function ddCentralReportHistory_(book) {
  const headers = ddCentralHistoryHeaders_();
  const reserved = book.getSheetByName('Report History');
  const available = !reserved || (!ddHistoryScopes_(reserved).length &&
    (!reserved.getLastRow() || reserved.getRange(1, 1, 1, headers.length).getValues()[0]
      .every((value, index) => value === headers[index])));
  const name = available ? 'Report History' : 'Datadog Report History';
  const sheet = book.getSheetByName(name) || book.insertSheet(name);
  if (ddHistoryScopes_(sheet).length) throw new Error('The shared report history name is in use.');
  ddHistoryTable_(sheet, 1, headers);
  if (!sheet.getFilter()) {
    sheet.getRange(1, 1, sheet.getMaxRows(), headers.length).createFilter();
    sheet.setColumnWidth(1, 220);
    sheet.setColumnWidths(6, 3, 125);
    sheet.hideColumns(9);
  }
  return sheet;
}

function ddUpsertCentralHistory_(sheet, entries) {
  if (!entries.length) return;
  const records = ddHistoryTable_(sheet, 1, ddCentralHistoryHeaders_());
  const positions = new Map();
  const key = row => row[5] ? `${row[8]}|${row[5]}` : `${row[8]}|${row[1]}|Attempt`;
  records.forEach((row, index) => positions.set(key(row), index + 2));
  let next = records.length + 2;
  const append = [];
  for (const entry of entries) {
    if (typeof entry[0] === 'string' && entry[0].startsWith('=')) entry[0] = "'" + entry[0];
    const id = key(entry);
    const existing = positions.get(id);
    if (existing && existing < records.length + 2) {
      ddWriteCentralHistoryRows_(sheet, existing, [entry]);
    } else if (existing) {
      append[existing - records.length - 2] = entry;
    } else {
      positions.set(id, next++);
      append.push(entry);
    }
  }
  if (!append.length) return;
  const capacity = sheet.getMaxRows();
  const end = next - 1;
  if (end >= capacity && records.length + 1 < capacity) {
    sheet.insertRowsBefore(capacity, end - capacity + 100);
  }
  ddWriteCentralHistoryRows_(sheet, records.length + 2, append);
}

function ddWriteCentralHistoryRows_(sheet, start, rows) {
  ddEnsureHistoryRows_(sheet, start + rows.length - 1);
  sheet.getRange(start, 1, rows.length, 4).setNumberFormat('@');
  sheet.getRange(start, 1, rows.length, 9).setValues(rows);
  sheet.getRange(start, 6, rows.length, 3).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
}

function ddMigrateUsageSheet_(sheet, history, customer, scope) {
  const legacyReports = ddLegacyReportHistoryHeaders_();
  const legacyUsage = ['Billing month', 'Version', 'Slides', 'Product or feature', 'Committed amount', 'Commitment unit',
    'Counted for billing', 'Billing unit', 'Measured usage', 'Measured unit', 'Extra usage', 'Data state'];
  const matches = (column, headers) => sheet.getRange(1, column, 1, headers.length).getValues()[0]
    .every((value, index) => value === headers[index]);
  if (matches(1, legacyReports)) {
    if (!matches(9, legacyUsage)) {
      const tail = sheet.getRange(1, 9, sheet.getLastRow(), legacyUsage.length).getValues();
      if (tail.some(row => row.some(value => value !== ''))) throw new Error('Unexpected old usage columns.');
    }
    sheet.insertColumnsBefore(1, 8);
  }
  if (!matches(9, legacyReports)) {
    ddPrepareUsageSheet_(sheet);
    return false;
  }
  const reports = ddHistoryTable_(sheet, 9, legacyReports);
  const usage = matches(17, legacyUsage) ? ddHistoryTable_(sheet, 17, legacyUsage) : [];
  ddUpsertCentralHistory_(history, reports.filter(row => row[0]).map(row => [
    customer, row[0], row[1] === 'Attempt' ? row[1] : ddHistoryVersion_(row[1]), ...row.slice(2), scope,
  ]));
  ddPrepareUsageSheet_(sheet);
  ddWriteUsageRows_(sheet, 2, usage.filter(row => row[0]).map(row => [row[0], row[1], ...row.slice(3)]));
  // Flush the destination tables before removing their old copies.
  SpreadsheetApp.flush();
  if (usage.length || matches(17, legacyUsage)) sheet.getRange(1, 17, usage.length + 1, legacyUsage.length).clearContent();
  sheet.getRange(1, 9, reports.length + 1, legacyReports.length).clearContent();
  return true;
}

function ddPrepareUsageSheet_(sheet) {
  const isBlank = sheet.getRange(1, 1, 1, 8).getValues()[0].every(value => value === '');
  ddHistoryTable_(sheet, 1, ddUsageHistoryHeaders_());
  if (isBlank) {
    [105, 72, 218, 120, 142, 142, 125, 172].forEach((width, index) => sheet.setColumnWidth(index + 1, width));
  }
}

function ddHistoryTable_(sheet, column, headers) {
  const actual = sheet.getRange(1, column, 1, headers.length).getValues()[0];
  if (actual.every(cell => cell === '')) {
    const body = sheet.getLastRow();
    if (body > 1 && sheet.getRange(2, column, body - 1, headers.length).getValues()
      .some(row => row.some(cell => cell !== ''))) throw new Error('History table already contains data.');
    sheet.getRange(1, column, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else if (headers.some((label, index) => actual[index] !== label)) {
    throw new Error('Unexpected history headers.');
  }
  const last = sheet.getLastRow();
  const records = last > 1 ? sheet.getRange(2, column, last - 1, headers.length).getValues() : [];
  while (records.length && records[records.length - 1].every(cell => cell === '')) records.pop();
  return records;
}

function ddEnsureHistoryRows_(sheet, lastRow) {
  const capacity = sheet.getMaxRows();
  if (lastRow > capacity) sheet.insertRowsAfter(capacity, lastRow - capacity);
}

function ddRecordFailedRun_(book, config, month, reason) {
  ddUpsertCentralHistory_(ddCentralReportHistory_(book), [[
    config.customer, month, 'Attempt', Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss'),
    reason, '', '', '', ddCustomerScopeKey_(config),
  ]]);
}

function ddCustomerHistorySheet_(book, config) {
  const scope = ddCustomerScopeKey_(config);
  const matches = book.getSheets().filter(sheet => ddHistoryScopes_(sheet).includes(scope));
  if (matches.length > 1 || (matches.length && ddHistoryScopes_(matches[0]).some(owner => owner !== scope))) {
    throw new Error('Conflicting history tab ownership.');
  }
  if (matches.length) return matches[0];

  const name = config.customer.replace(/[\[\]*?/:\\]/g, ' ').replace(/\s+/g, ' ').trim() || 'Customer';
  const plainName = name.slice(0, 100).trim();
  let tabName = plainName;
  let sheet = book.getSheetByName(tabName);
  if (sheet) {
    tabName = `${name.slice(0, 88).trim()} (${scope.slice(0, 8)})`;
    sheet = book.getSheetByName(tabName);
  }
  if (sheet) throw new Error('History tab name already in use.');
  sheet = book.insertSheet(tabName);
  sheet.addDeveloperMetadata('DATADOG_REPORT_HISTORY_SCOPE', scope, SpreadsheetApp.DeveloperMetadataVisibility.DOCUMENT);
  return sheet;
}

function ddHistoryScopes_(sheet) {
  return sheet.getDeveloperMetadata().filter(item => item.getKey() === 'DATADOG_REPORT_HISTORY_SCOPE')
    .map(item => item.getValue());
}
