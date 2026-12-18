function investigateOctoberAmmanExtraUsage() {
  return ddRunOctoberAmmanExtraUsage_(false);
}

function generateOctoberAmmanInvestigationReport() {
  return ddRunOctoberAmmanExtraUsage_(true);
}

function regenerateNovember2026AmmanReport() {
  const started = Date.now();
  const { book, config, month, model } = ddAmmanInvestigationInputs_('2026-11');
  const customers = ddBatchCustomers_(book).customers
    .filter(item => !item.error && item.overrides.DD_ACCOUNT_PUBLIC_ID === config.accountId);
  if (customers.length !== 1) throw new Error('AMMAN must resolve to one valid Customers row.');
  const reportConfig = ddReportConfig_(customers[0].overrides);
  const evidence = ddInvestigateExtraUsage_(config, month, model, started + 125000);
  const report = ddAddUsageInvestigation_(model, ddUsageInvestigationSummary_(evidence));
  return ddWithLock_(() => {
    if (reportConfig.props.getProperty('DD_CUSTOMER_BATCH_JOB')) {
      throw new Error('Wait for the current monthly batch to finish before regenerating AMMAN.');
    }
    const previous = JSON.parse(reportConfig.props.getProperty(ddReportStateKey_(reportConfig, month)) || '{}');
    if (!previous.deckId || (!previous.draftPdfId && !previous.reviewQuality)) {
      throw new Error('The existing AMMAN November report could not be verified.');
    }
    if (previous.reviewQuality && previous.draftPdfId) {
      throw new Error('The current AMMAN November report already has billing review metadata. Open Report Center.');
    }
    return ddGenerateReportLocked_(month, true, reportConfig, () => report);
  });
}

function ddRunOctoberAmmanExtraUsage_(generateDraft) {
  const started = Date.now();
  const { book, config, month, model } = ddAmmanInvestigationInputs_('2026-10');
  const evidence = ddInvestigateExtraUsage_(config, month, model, started + (generateDraft ? 155000 : 210000));
  const withEvidence = ddAddUsageInvestigation_(model, ddUsageInvestigationSummary_(evidence));
  const result = ddWithLock_(() => {
    const customer = book.getSheetByName('Customers') && ddBatchCustomers_(book).customers
      .find(item => !item.error && item.overrides.DD_ACCOUNT_PUBLIC_ID === config.accountId);
    const displayName = 'PT AMMAN MINERAL NUSA TENGGARA';
    const overrides = customer ? customer.overrides : {
      DD_CUSTOMER_NAME: displayName, DD_CUSTOMER_SHORT: displayName,
      DD_ACCOUNT_PUBLIC_ID: config.accountId, DD_INCLUDE_CONNECTED_ACCOUNTS: 'true',
    };
    const scope = ddCustomerScopeKey_(config);
    const sheet = ddCustomerHistorySheet_(book, { ...config, customer: overrides.DD_CUSTOMER_NAME });
    ddMigrateUsageSheet_(sheet, ddCentralReportHistory_(book), overrides.DD_CUSTOMER_NAME, scope);
    ddRecordUsageHistory_(sheet, month, null, () => withEvidence, true);
    SpreadsheetApp.flush();
    ddHideLegacyUsageInvestigation_(book, scope);
    const worksheet = book.getUrl() + '#gid=' + sheet.getSheetId();
    const links = { worksheet };
    if (generateDraft && evidence.products.length) {
      const reportConfig = ddReportConfig_(overrides);
      Object.assign(links, ddGenerateReportLocked_(month, true, reportConfig, () => withEvidence));
    }
    return { month, title: 'Where to investigate', products: evidence.products.length,
      likelyContributors: evidence.products.filter(product => product.operationalMatch?.mapped).length,
      completedDays: evidence.completedDays, requestedDays: evidence.requestedDays, ...links };
  });
  console.log(JSON.stringify(result));
  return result;
}

function ddUsageInvestigationSummary_(evidence) {
  const products = ddExtraInvestigationForSlides_(evidence);
  const partial = evidence.completedDays < evidence.requestedDays;
  return {
    notes: evidence.products.map((product, index) => {
      const status = product.operationalMatch?.mapped ? 'Likely contributor' : 'Where to investigate';
      const related = product.basis === 'Related hourly signal' ? ' Related hourly signal.' : '';
      const coverage = partial ? ' Hourly coverage is incomplete.' : '';
      return [product.key, `${status}. ${products[index].details}${related}${coverage}`];
    }),
    report: { products, partial,
      hasHourly: evidence.products.some(product => product.basis !== 'Monthly billing only'),
      hasEvents: evidence.products.some(product => product.operationalMatch) },
  };
}

function ddAddUsageInvestigation_(model, summary) {
  return { ...model, usageInvestigationNotes: new Map(summary.notes), usageInvestigation: summary.report };
}

function ddAmmanInvestigationInputs_(month) {
  const props = PropertiesService.getScriptProperties();
  const book = ddBatchWorkbook_();
  const site = ddDatadogSite_(props.getProperty('DD_SITE'));
  const apiKey = props.getProperty('DD_API_KEY')?.trim();
  const appKey = props.getProperty('DD_APP_KEY')?.trim();
  if (!apiKey || !appKey) throw new Error('Set DD_API_KEY and DD_APP_KEY for the Berca Admin Org.');
  const config = { site, apiKey, appKey, includeConnected: true,
    bearer: props.getProperty('DD_USAGE_ACCESS_TOKEN')?.trim() };
  const sources = ddFetchUsageSources_(config, month);
  config.accountId = ddAmmanInvestigationAccount_(book, sources, month);
  return { book, config, month, model: ddBuildReport_(ddScopeReportData_(sources, config.accountId, month)) };
}

function ddAmmanInvestigationAccount_(book, sources, month) {
  const matchesName = name => /^(?:pt\s+)?amman(?:\s+mineral\s+nusa\s+tenggara)?$/i
    .test(String(name || '').replace(/[.]/g, '').replace(/\s+/g, ' ').trim());
  const rows = sources.billable.filter(row => row && (!row.start_date || ddMonthOf_(row.start_date) === month));
  const visible = new Set(rows.map(row => row.account_public_id).filter(Boolean));
  const candidates = new Set(rows.filter(row => matchesName(row.account_name)).map(row => row.account_public_id).filter(Boolean));
  for (const period of sources.summary.filter(row => ddMonthOf_(row?.date ?? row?.month) === month)) {
    for (const org of period.orgs || []) {
      if (visible.has(org.account_public_id) && matchesName(org.account_name)) candidates.add(org.account_public_id);
    }
  }
  const roster = book.getSheetByName('Customers');
  if (roster && roster.getLastRow() > 1) {
    for (const [name, id] of roster.getRange(2, 2, roster.getLastRow() - 1, 2).getValues()) {
      if (visible.has(id) && matchesName(name)) candidates.add(id);
    }
  }
  if (candidates.size !== 1) throw new Error('Could not identify exactly one AMMAN billing account for the requested period.');
  return [...candidates][0];
}

function ddExtraInvestigationSpecs_() {
  return {
    ai_credits_sum: { families: ['ai', 'bits_ai'], check: 'Check which AI features or workloads used credits in the billing period.' },
    apm_host_enterprise_sum: {
      families: ['application_performance_monitoring', 'infra_hosts'],
      lead: ['infra_hosts:apm_host_count', 'application_performance_monitoring:apm_host_count'],
      check: 'Compare APM host activity with deployment, scaling, and profiling changes.',
    },
    infra_host_sum: {
      families: ['infra_hosts'], lead: ['infra_hosts:host_count'],
      check: 'Compare hourly host counts with inventory and autoscaling changes.',
    },
    network_device_sum: {
      families: ['snmp', 'network_monitoring'], lead: ['snmp:snmp_devices'],
      check: 'Check device onboarding and monitoring changes against the hourly activity.',
    },
    apm_trace_search_sum: { families: ['indexed_spans'], check: 'Compare indexed spans by service and check changes to retention filters.' },
    dbm_host_sum: { families: ['dbm'], check: 'Check which database hosts started reporting during the billing period.' },
    infra_container_excl_agent_sum: { families: ['infrastructure_monitoring', 'infra_hosts'], check: 'Check changes in monitored workloads and container replica counts.' },
    ingested_spans_sum: { families: ['ingested_spans'], check: 'Compare span volume by service and check instrumentation and sampling changes.' },
    logs_indexed_15day_sum: { families: ['indexed_logs'], check: 'Check log volume and routing for indexes with fifteen-day retention.' },
    logs_ingested_sum: { families: ['log_management', 'logs'], check: 'Check which services or sources sent additional log volume.' },
    netflow_monitoring_sum: { families: ['network_flows'], check: 'Compare flow volume by exporter and check recent onboarding or traffic changes.' },
    network_device_wireless_sum: { families: ['network_monitoring', 'snmp'], check: 'Check wireless device inventory and discovery changes.' },
    network_path_sum: { families: ['network_monitoring'], check: 'Check changes to monitored paths and test configuration.' },
    npm_host_sum: { families: ['network_hosts'], check: 'Check which hosts started reporting network telemetry.' },
    prof_container_sum: { families: ['profiling'], check: 'Check which container workloads began sending profiles.' },
    prof_host_sum: { families: ['profiling'], check: 'Check which hosts began sending profiles.' },
    rum_ingested_sum: { families: ['rum', 'rum_browser_sessions', 'rum_mobile_sessions'], check: 'Compare user sessions by application and check SDK rollout or sampling changes.' },
    rum_investigate_sum: { families: ['rum', 'rum_browser_sessions', 'rum_mobile_sessions'], check: 'Check Investigate usage by application and recent feature rollout.' },
    rum_session_replay_add_on_sum: { families: ['rum', 'rum_browser_sessions'], check: 'Check recorded sessions by application and changes to Session Replay sampling.' },
    synthetics_api_tests_sum: { families: ['synthetics_api'], check: 'Check test schedules, locations, and CI runs for extra API test executions.' },
    timeseries_sum: { families: ['timeseries'], check: 'Check which custom metrics or tag combinations added time series.' },
    workflow_execution_sum: { families: ['workflow_executions'], check: 'Check which workflows ran more often and whether their triggers changed.' },
  };
}

function ddInvestigateExtraUsage_(config, month, model, deadline) {
  const props = PropertiesService.getScriptProperties();
  const hasEventTokens = props.getKeys().some(key => key.startsWith('DD_INVESTIGATION_EVENT_TOKEN_'));
  const shared = ddCollectExtraUsageEvidence_(config, month, new Map([[config.accountId, model]]),
    hasEventTokens ? deadline - 20000 : deadline);
  return ddReviewExtraUsageEvidence_(config, model, shared, props, hasEventTokens ? deadline : 0);
}

function ddCollectExtraUsageEvidence_(config, month, models, deadline) {
  const specs = ddExtraInvestigationSpecs_();
  const keys = new Set([...models.values()].flatMap(model => model.onDemand.filter(row => !row.conflict).map(row => row.key)));
  const positives = [...keys].map(key => ({ key }));
  let families = [...new Set(positives.flatMap(row => specs[row.key]?.families || []))];
  const mapping = positives.length && Date.now() < deadline ? ddExtraHourlyMappings_(config, month, [...keys], deadline)
    : { byProduct: new Map(), owners: new Map(), note: '' };
  const wanted = new Set();
  for (const row of positives) {
    for (const key of mapping.byProduct.get(row.key) || []) {
      wanted.add(key);
    }
    for (const lead of specs[row.key]?.lead || []) wanted.add(lead.split(':')[1]);
  }
  if (positives.some(row => !specs[row.key] && mapping.byProduct.get(row.key)?.size)) families = ['all'];
  const hourly = families.length && wanted.size ? ddFetchExtraHourlyEvidence_(config, month, families, wanted, deadline, models.keys())
    : { observations: new Map(), completedDays: 0, requestedDays: 0, invalidRows: 0, errors: [] };
  return { mapping, hourly };
}

function ddReviewExtraUsageEvidence_(config, model, shared, props, eventDeadline) {
  const specs = ddExtraInvestigationSpecs_();
  const positives = model.onDemand.filter(row => row.onDemand > 0 && !row.conflict);
  const { mapping, hourly } = shared;
  const observations = hourly.observations.get(config.accountId) || new Map();
  const products = positives.map(row => {
    const spec = specs[row.key] || {};
    const mapped = [...(mapping.byProduct.get(row.key) || [])];
    const candidates = [...observations.keys()].filter(series => {
      const [family, type] = series.split(':');
      return (!spec.families || spec.families.includes(family)) && mapped.includes(type) &&
        mapping.owners.get(type)?.size === 1 && !(row.key === 'apm_host_enterprise_sum' && type === 'apm_host_count');
    });
    const exact = candidates.length === 1;
    const series = exact ? candidates[0] : (spec.lead || []).find(item => observations.has(item));
    const ranked = ddRankUsageIncreases_(observations.get(series) || new Map());
    const basis = ranked.observedOrgHours ? exact ? 'Mapped hourly usage' : 'Related hourly signal' : 'Monthly billing only';
    const coverage = ranked.comparableOrgHours ? `${ranked.increases.length} increase(s) across ${ranked.comparableOrgHours} comparable org-hours.`
      : 'No comparable consecutive org-hours.';
    const next = spec.check || ddHybridFindingAction_({ kind: 'onDemand', row });
    const notes = [
      !series && candidates.length > 1 ? 'Multiple mapped hourly series were returned.' : '',
      !series && !mapped.length ? 'No verified hourly mapping was available.' : '',
      !series && mapped.length && candidates.length <= 1 ? 'No verified hourly observations were available for this measure.' : '',
      basis === 'Related hourly signal' ? 'Treat the signal as a lead. Product-level billing attribution remains unverified.' : '',
      ranked.conflicts ? 'Conflicting measurements were excluded.' : '',
    ].filter(Boolean).join(' ');
    return { key: row.key, product: row.name, amount: row.onDemand, unit: ddCustomerUnit_(ddHybridUnit_(row)) || 'Unit not reported',
      basis, series: series || '', coverage, next, notes, increases: ranked.increases };
  });
  for (const product of products.filter(item => item.basis === 'Mapped hourly usage')) {
    const related = products.filter(other => other !== product && other.basis === 'Mapped hourly usage' && other.series !== product.series &&
      product.increases.slice(0, 5).some(peak => other.increases.some(row => row.orgId === peak.orgId && row.timestamp === peak.timestamp)));
    if (related.length) product.notes = [product.notes, `Increases overlapped with ${related.map(item => item.product).join(', ')} in the same organization.`].filter(Boolean).join(' ');
  }
  const operational = Date.now() < eventDeadline ? ddMatchExtraUsageEvents_(config, products, props, eventDeadline)
    : 'Operational event lookup is not configured.';
  const notes = [
    !model.coveredMonth ? 'The billable source covers part of the month. Listed amounts are provisional.' : '',
    mapping.note,
    hourly.invalidRows ? 'Invalid hourly observations were excluded.' : '',
    ...hourly.errors,
    operational,
    'Rankings compare adjacent measured hours within the same organization and series. Operational causes require corroborating evidence.',
  ].filter(Boolean).join(' ');
  return { products, notes, completedDays: hourly.completedDays, requestedDays: hourly.requestedDays };
}

function ddInvestigationV2Request_(config, path, params) {
  const query = Object.entries(params).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&');
  const auth = config.bearer ? { Authorization: `Bearer ${config.bearer}` }
    : { 'DD-API-KEY': config.apiKey, 'DD-APPLICATION-KEY': config.appKey };
  return { url: `https://api.${config.site}/api/v2/usage/${path}?${query}`, method: 'get',
    headers: { ...auth, Accept: 'application/json' }, followRedirects: false, muteHttpExceptions: true };
}

function ddMatchExtraUsageEvents_(config, products, props, deadline) {
  const hour = 3600000;
  const verified = new Map();
  const rateLimitsByOrg = new Map();
  const notes = new Set();
  let checks = 0;
  for (let rank = 0; rank < 5; rank++) {
    for (const product of products) {
      const peak = product.increases[rank];
      if (product.operationalMatch || !peak || !/^[a-z0-9_]+$/.test(product.key)) continue;
      if (Date.now() >= deadline || checks >= 12) {
        notes.add('Operational event checks reached the run budget.');
        return [...notes].join(' ');
      }
      const token = props.getProperty(`DD_INVESTIGATION_EVENT_TOKEN_${peak.orgId}`)?.trim();
      if (!token) {
        notes.add('Some measured organizations have no event access configured.');
        continue;
      }
      const read = (path, query = '') => {
        if (!rateLimitsByOrg.has(peak.orgId)) rateLimitsByOrg.set(peak.orgId, ddDatadogRateState_({}));
        const response = ddDatadogGet_(`https://api.${config.site}/api/v2/${path}${query}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          followRedirects: false, muteHttpExceptions: true,
        }, rateLimitsByOrg.get(peak.orgId), deadline);
        if (response.getResponseCode() !== 200) throw new Error('Operational source unavailable.');
        return JSON.parse(response.getContentText());
      };
      try {
        if (!verified.has(peak.orgId)) {
          verified.set(peak.orgId, false);
          const orgs = read('org');
          const current = orgs.data?.relationships?.current_org?.data;
          const scope = orgs.included?.find(org => org.type === 'orgs' && org.id === current?.id);
          verified.set(peak.orgId, scope?.attributes?.public_id === peak.orgId);
        }
        if (!verified.get(peak.orgId)) {
          notes.add('Operational event credentials could not be verified for a measured organization.');
          continue;
        }
        if (Date.now() >= deadline) {
          notes.add('Operational event checks reached the run budget.');
          return [...notes].join(' ');
        }
        checks++;
        const params = {
          'filter[from]': peak.timestamp, 'filter[to]': peak.timestamp + hour - 1,
          'filter[query]': `billing_dimension:${product.key} change_status:applied`, 'page[limit]': 100,
        };
        const query = Object.entries(params).map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`).join('&');
        const events = read('events', '?' + query);
        if (!Array.isArray(events.data)) throw new Error('Invalid event data.');
        if (events.links?.next) notes.add('Some operational event results were limited to the first page.');
        const match = ddRelevantUsageEvent_(events.data, product.key, peak.timestamp);
        if (match) {
          product.operationalMatch = { ...match, mapped: product.basis === 'Mapped hourly usage' };
        }
      } catch (error) {
        notes.add('Some operational event checks were unavailable.');
      }
    }
  }
  if (checks) notes.add('Operational event checks look for applied, product-tagged changes in measured hours.');
  return [...notes].join(' ');
}

function ddRelevantUsageEvent_(events, key, hour) {
  const changes = new Map(Object.entries({
    deployment: 'A deployment', scaling: 'A scaling change', instrumentation: 'An instrumentation change',
    onboarding: 'A resource onboarding change', configuration: 'A configuration change',
    schedule: 'A schedule change', workload: 'A workload change', rollout: 'A feature rollout',
  }));
  for (const event of events) {
    const attrs = event?.attributes;
    const tags = attrs?.tags;
    const timestamp = typeof attrs?.timestamp === 'string' ? Date.parse(attrs.timestamp) : attrs?.timestamp ?? attrs?.attributes?.timestamp;
    if (!Number.isFinite(timestamp) || timestamp < hour || timestamp >= hour + 3600000 || !Array.isArray(tags)) continue;
    const dimensions = tags.filter(tag => typeof tag === 'string' && tag.startsWith('billing_dimension:'));
    const status = tags.filter(tag => typeof tag === 'string' && tag.startsWith('change_status:'));
    const kinds = tags.filter(tag => typeof tag === 'string' && tag.startsWith('usage_change:'));
    if (!dimensions.includes(`billing_dimension:${key}`) || status.length !== 1 || status[0] !== 'change_status:applied' || kinds.length !== 1) continue;
    const change = changes.get(kinds[0].slice('usage_change:'.length));
    if (change) return { change, timestamp };
  }
  return null;
}

function ddExtraHourlyMappings_(config, month, productKeys, deadline) {
  const request = ddInvestigationV2Request_(config, 'billing_dimension_mapping', { 'filter[month]': month, 'filter[view]': 'all' });
  const byProduct = new Map(productKeys.map(key => [key, new Set()]));
  const owners = new Map();
  try {
    const { url, ...options } = request;
    const response = ddDatadogGet_(url, options, ddDatadogRateState_(config), deadline);
    const status = response.getResponseCode();
    if (status !== 200) return { byProduct, owners, note: `Billing Dimension Mapping returned HTTP ${status}.` };
    const payload = JSON.parse(response.getContentText());
    if (!Array.isArray(payload.data)) throw new Error('Unexpected mapping response.');
    const path = entry => String(entry.id || '').replace(/^\//, '').split('?')[0];
    for (const item of payload.data) {
      const endpoints = item.attributes?.endpoints || [];
      const billing = endpoints.filter(entry => path(entry) === 'api/v1/usage/billable-summary').flatMap(entry => entry.keys || []);
      const hourly = endpoints.filter(entry => path(entry) === 'api/v2/usage/hourly_usage')
        .flatMap(entry => entry.keys || []).filter(key => typeof key === 'string' && key);
      for (const type of hourly) {
        if (!owners.has(type)) owners.set(type, new Set());
        for (const key of billing) owners.get(type).add(key);
      }
      for (const key of billing) {
        const mapped = byProduct.get(key);
        if (mapped) hourly.forEach(type => mapped.add(type));
      }
    }
    return { byProduct, owners, note: '' };
  } catch (error) {
    return { byProduct: new Map(), owners: new Map(), note: 'Billing Dimension Mapping could not be read.' };
  }
}

function ddFetchExtraHourlyEvidence_(config, month, families, wanted, deadline, accountIds) {
  const day = 86400000;
  const start = Date.parse(month + '-01T00:00:00Z');
  const end = Date.parse(ddShiftMonth_(month, 1) + '-01T00:00:00Z');
  const pending = [];
  for (let time = start; time < end; time += day) {
    pending.push({ start: time, end: time + day, cursor: '', seen: new Set() });
  }
  const requestedDays = pending.length;
  const observations = new Map([...accountIds].map(accountId => [accountId, new Map()]));
  const limits = ddDatadogRateState_(config);
  const errors = new Set();
  let completedDays = 0;
  let invalidRows = 0;
  let failedPages = 0;
  for (let page = 0; pending.length && Date.now() < deadline && page < 160; page++) {
    const window = pending.shift();
    const { url, ...options } = ddInvestigationV2Request_(config, 'hourly_usage', {
      'filter[timestamp][start]': new Date(window.start).toISOString().slice(0, 13),
      'filter[timestamp][end]': new Date(window.end).toISOString().slice(0, 13),
      'filter[product_families]': families.join(','),
      'filter[include_connected_accounts]': true,
      'filter[include_descendants]': true,
      'page[limit]': 500,
      ...(window.cursor ? { 'page[next_record_id]': window.cursor } : {}),
    });
    try {
      const response = ddDatadogGet_(url, options, limits, deadline);
      const status = response.getResponseCode();
      if (status !== 200) {
        errors.add(`Hourly Usage returned HTTP ${status}.`);
        if (status === 401 || status === 403 || ++failedPages >= 3) break;
        continue;
      }
      const payload = JSON.parse(response.getContentText());
      if (!Array.isArray(payload.data)) throw new Error('Unexpected hourly response.');
      invalidRows += ddCollectInvestigationHours_(payload.data, window, wanted, observations);
      const cursor = payload.meta?.pagination?.next_record_id;
      if (cursor) {
        if (typeof cursor !== 'string' || window.seen.has(cursor)) throw new Error('Repeated pagination cursor.');
        window.seen.add(cursor);
        window.cursor = cursor;
        pending.push(window);
      } else {
        completedDays++;
      }
      failedPages = 0;
    } catch (error) {
      errors.add(error.datadogRetryAt ? 'Hourly Usage reached a Datadog rate limit.' : 'An hourly request or response could not be completed.');
      if (error.datadogRetryAt || ++failedPages >= 3) break;
    }
  }
  if (pending.length && !errors.size) errors.add('The hourly request or time budget was reached.');
  return { observations, requestedDays, completedDays, invalidRows, errors: [...errors] };
}

function ddCollectInvestigationHours_(records, window, wanted, observationsByAccount) {
  let invalid = 0;
  for (const record of records) {
    const row = record.attributes;
    const observations = observationsByAccount.get(row?.account_public_id);
    if (!observations) continue;
    const time = Date.parse(row.timestamp);
    if (!row.public_id || !row.product_family || !Number.isFinite(time) || time < window.start || time >= window.end ||
        time % 3600000 !== 0 || !Array.isArray(row.measurements)) {
      invalid++;
      continue;
    }
    for (const metric of row.measurements.filter(item => wanted.has(item?.usage_type))) {
      let value;
      try {
        value = ddUsageInteger_(metric.value);
      } catch (error) {
        invalid++;
        continue;
      }
      if (value === null || value < 0) continue;
      const series = `${row.product_family}:${metric.usage_type}`;
      if (!observations.has(series)) observations.set(series, new Map());
      const organizations = observations.get(series);
      if (!organizations.has(row.public_id)) organizations.set(row.public_id, { name: '', hours: new Map() });
      const org = organizations.get(row.public_id);
      if (!org.name && typeof row.org_name === 'string') org.name = row.org_name.trim();
      if (!org.hours.has(time)) org.hours.set(time, value);
      else if (org.hours.get(time) !== value) org.hours.set(time, null);
    }
  }
  return invalid;
}

function ddRankUsageIncreases_(organizations) {
  let observedOrgHours = 0;
  let comparableOrgHours = 0;
  let conflicts = 0;
  const increases = [];
  let unnamed = 0;
  for (const [orgId, { name, hours }] of organizations) {
    const orgName = name || `Unnamed organization ${++unnamed}`;
    for (const [timestamp, hosts] of hours) {
      if (hosts === null) {
        conflicts++;
        continue;
      }
      observedOrgHours++;
      const previous = hours.get(timestamp - 3600000);
      if (previous == null) continue;
      comparableOrgHours++;
      if (hosts > previous) increases.push({ orgId, orgName, timestamp, previous, hosts, increase: hosts - previous });
    }
  }
  increases.sort((a, b) => b.increase - a.increase || a.timestamp - b.timestamp || a.orgName.localeCompare(b.orgName));
  return { observedOrgHours, comparableOrgHours, increases, conflicts };
}

function ddExtraInvestigationTime_(timestamp) {
  return Utilities.formatDate(new Date(timestamp), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm');
}

function ddExtraInvestigationForSlides_(evidence) {
  return evidence.products.map(product => {
    const peak = product.increases[0];
    const match = product.operationalMatch;
    const finding = match ? `${ddExtraInvestigationTime_(match.timestamp)} WIB. ${match.change} was recorded in the same hour as the increase.`
      : peak ? `${ddExtraInvestigationTime_(peak.timestamp)} WIB. Up from ${ddNumber_(peak.previous)} to ${ddNumber_(peak.hosts)}.`
        : product.basis === 'Monthly billing only' ? 'Hourly detail unavailable.' : 'No comparable hourly increase found.';
    const nextCheck = match?.mapped ? `Billing impact is unverified. ${product.next}` : product.next;
    return { product: product.product, basis: match?.mapped ? 'Likely contributor' : product.basis,
      finding, nextCheck, hasObservation: Boolean(match || peak), details: `${finding} ${nextCheck}` };
  });
}

function ddHideLegacyUsageInvestigation_(book, scope) {
  const sheet = book.getSheetByName('AMMAN Extra Usage Investigation');
  const owners = sheet?.getDeveloperMetadata().filter(item => item.getKey() === 'DATADOG_EXTRA_USAGE_INVESTIGATION_SCOPE') || [];
  if (owners.length && owners.every(item => item.getValue() === scope) && !sheet.isSheetHidden()) sheet.hideSheet();
}
