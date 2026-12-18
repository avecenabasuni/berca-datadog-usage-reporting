function ddShiftMonth_(month, offset) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7);
}

function ddFetchReportData_(config, month) {
  return ddScopeReportData_(ddFetchUsageSources_(config, month), config.accountId, month);
}

function ddFetchUsageSources_(config, month) {
  const flag = `include_connected_accounts=${config.includeConnected}`;
  const billable = ddFetchUsage_(config, 'billable-summary', `month=${month}&${flag}`);
  const summary = ddFetchUsage_(config, 'summary',
    `start_month=${month}&end_month=${ddShiftMonth_(month, 1)}&include_org_details=true&${flag}`);
  return { billable, summary };
}

function ddScopeReportData_(sources, accountId, month) {
  const billable = sources.billable.filter(row => row?.account_public_id === accountId);
  if (!billable.length) throw new Error('Billable Summary returned no matching account rows.');
  if (billable.some(row => row.start_date && ddMonthOf_(row.start_date) !== month)) {
    throw new Error('Billable Summary returned a row outside the reporting month.');
  }

  const summary = sources.summary.filter(row => ddMonthOf_(row?.date ?? row?.month) === month);
  if (summary.length !== 1 || !Array.isArray(summary[0].orgs)) {
    throw new Error('Usage Summary did not return one reporting month with org details.');
  }

  const orgs = summary[0].orgs.filter(org => org?.account_public_id === accountId);
  if (!orgs.length) throw new Error('Usage Summary returned no matching account orgs.');
  return { billable, orgs };
}

function ddFetchUsage_(config, path, query) {
  const url = `https://api.${config.site}/api/v1/usage/${path}?${query}`;
  const request = {
    method: 'get',
    headers: {
      'DD-API-KEY': config.apiKey,
      'DD-APPLICATION-KEY': config.appKey,
      'Accept': 'application/json',
    },
    followRedirects: false,
    muteHttpExceptions: true,
  };
  const response = ddDatadogGet_(url, request, ddDatadogRateState_(config), config.usageDeadline || Date.now() + 30000);
  if (response.getResponseCode() !== 200) throw new Error(`Datadog ${path} returned HTTP ${response.getResponseCode()}.`);

  let data;
  try {
    data = JSON.parse(response.getContentText());
  } catch (error) {
    throw new Error(`Datadog ${path} returned invalid JSON.`);
  }
  if (!Array.isArray(data?.usage)) throw new Error(`Datadog ${path} returned no usage array.`);
  return data.usage;
}

function ddDatadogRateState_(config) {
  if (!config.rateLimits) config.rateLimits = { paths: {}, blocked: {} };
  return config.rateLimits;
}

function ddDatadogGet_(url, options, limits, deadline) {
  const path = url.split('?')[0];
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    const now = Date.now();
    const bucket = limits.paths[path] || path;
    const reset = Math.max(limits.blocked[path] || 0, limits.blocked[bucket] || 0);
    if (reset >= deadline) throw Object.assign(new Error('Datadog rate limit exceeds the request budget.'), { datadogRetryAt: reset });
    if (now >= deadline) throw new Error('Datadog request time budget reached.');
    if (reset > now) Utilities.sleep(reset - now);
    if (Date.now() >= deadline) throw new Error('Datadog request time budget reached.');
    response = UrlFetchApp.fetch(url, options);
    const status = response.getResponseCode();
    const headers = Object.fromEntries(Object.entries(response.getHeaders?.() || {}).map(([key, value]) => [key.toLowerCase(), value]));
    const name = headers['x-ratelimit-name'];
    const reported = name ? `bucket:${name}` : bucket;
    if (name) limits.paths[path] = reported;
    const retry = headers['retry-after'];
    const seconds = value => /^\d+(?:\.\d+)?$/.test(String(value ?? '').trim()) ? Number(value) * 1000 : NaN;
    const retryAfter = seconds(retry);
    const resetAfter = seconds(headers['x-ratelimit-reset']);
    const retryDate = retry && !Number.isFinite(retryAfter) ? Date.parse(retry) : NaN;
    const hints = [resetAfter, retryAfter, retryDate - Date.now()].filter(Number.isFinite);
    const serverWait = Math.max(0, ...hints);
    if (status === 429 || String(headers['x-ratelimit-remaining']).trim() === '0') {
      const fallback = seconds(headers['x-ratelimit-period']);
      const wait = hints.length ? serverWait : (Number.isFinite(fallback) ? fallback : 1000 * 2 ** attempt);
      limits.blocked[reported] = Date.now() + Math.max(1000, wait) + 250 + Math.floor(Math.random() * 250);
      if (status !== 429) return response;
      if (attempt === 2 || limits.blocked[reported] >= deadline) {
        throw Object.assign(new Error('Datadog rate limit reached.'), { datadogRetryAt: limits.blocked[reported] });
      }
      continue;
    }
    if (status < 500 || attempt === 2) return response;
    const wait = Math.max(serverWait, 1000 * 2 ** attempt) + Math.floor(Math.random() * 250);
    if (Date.now() + wait >= deadline) return response;
    Utilities.sleep(wait);
  }
  return response;
}

function ddMonthOf_(value) {
  return String(value ?? '').match(/^(\d{4}-\d{2})(?:$|-)/)?.[1] ?? null;
}

function ddUsageInteger_(value) {
  if (value == null) return null;
  const amount = typeof value === 'string' && /^-?\d+$/.test(value) ? Number(value) : value;
  if (!Number.isSafeInteger(amount)) throw new Error('Datadog returned an unsafe usage integer.');
  return amount;
}

function ddBuildReport_({ billable, orgs }) {
  const dimensionRules = {
    ai_credits_sum: ['AI Credits', 'ai_credits', 'credits'],
    apm_host_enterprise_sum: ['APM Enterprise', null, 'hosts'],
    apm_trace_search_sum: ['Indexed Spans'],
    dbm_host_sum: ['DBM Hosts', null, 'hosts'],
    infra_container_excl_agent_sum: ['Containers'],
    infra_host_sum: ['Infra Hosts', null, 'hosts'],
    ingested_spans_sum: ['Ingested Spans'],
    logs_indexed_15day_sum: ['Indexed Logs (15 Day Retention)', 'logs', 'logs'],
    logs_ingested_sum: ['Ingested Logs', 'gb', 'GB'],
    netflow_monitoring_sum: ['NetFlow Records', 'records', 'records'],
    network_device_sum: ['Network Devices', null, 'devices'],
    network_device_wireless_sum: ['NDM Wireless Access Points', null, 'devices'],
    network_path_sum: ['Network Path', 'test_runs', 'test runs'],
    npm_host_sum: ['Cloud Network Hosts', null, 'hosts'],
    prof_container_sum: ['Profiled Containers'],
    prof_host_sum: ['Profiled Hosts'],
    rum_ingested_sum: ['RUM Measure', 'sessions', 'sessions'],
    rum_investigate_sum: ['RUM Investigate', 'sessions', 'sessions'],
    rum_session_replay_add_on_sum: ['Session Replay', 'sessions', 'sessions'],
    synthetics_api_tests_sum: ['Synthetics API Test Runs', 'tests', 'tests'],
    timeseries_sum: ['Custom Metrics'],
    workflow_execution_sum: ['Workflow Executions', 'executions', 'executions'],
  };
  const units = {
    ai_credits: 'credits', host_hours: 'host h', container_hours: 'container h',
    device_hours: 'device h', timeserie_hours: 'series h', gb: 'GB',
    test_runs: 'test runs',
  };
  const grouped = new Map();
  for (const row of billable) {
    for (const [key, source] of Object.entries(row.usage || {})) {
      if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
      const metric = {
        unit: source.usage_unit ?? null,
        committed: ddUsageInteger_(source.account_committed_usage),
        billable: ddUsageInteger_(source.account_billable_usage),
        onDemand: ddUsageInteger_(source.account_on_demand_usage),
      };
      if (!grouped.has(key)) grouped.set(key, new Map());
      grouped.get(key).set(JSON.stringify(metric), metric);
    }
  }
  if (!grouped.size) throw new Error('Billable Summary returned no billing dimensions.');

  const coveredMonth = billable.every(row => row.ratio_in_month === 1);
  const rows = [...grouped].map(([key, values]) => {
    const [name = key.replaceAll('_', ' '), ratioUnit, commitUnit] = dimensionRules[key] || [];
    const conflict = values.size > 1;
    const metric = conflict ? {} : values.values().next().value;
    const canCompare = coveredMonth && !!ratioUnit && metric.unit === ratioUnit &&
      metric.committed > 0 && metric.billable != null && metric.billable >= 0;
    return {
      key, name, conflict, known: Object.prototype.hasOwnProperty.call(dimensionRules, key),
      fromBillableSummary: true,
      committed: metric.committed ?? null,
      billable: metric.billable ?? null,
      onDemand: metric.onDemand ?? null,
      metered: null,
      meteredAvailable: false,
      commitUnit: ratioUnit && metric.unit !== ratioUnit ? null : commitUnit,
      billableUnit: metric.unit ? units[metric.unit] || metric.unit.replaceAll('_', ' ') : null,
      ratio: canCompare ? (metric.billable / metric.committed) * 100 : null,
    };
  });

  const seen = new Set();
  let bytes = 0;
  let reportingOrgs = 0;
  for (const org of orgs) {
    if (!org.public_id || seen.has(org.public_id)) {
      throw new Error('Usage Summary returned a missing or duplicate org ID.');
    }
    seen.add(org.public_id);
    const value = ddUsageInteger_(org.twol_ingested_events_bytes_sum);
    if (value === null) continue;
    if (value < 0 || !Number.isSafeInteger(bytes + value)) {
      throw new Error('Metered Ingested Spans cannot be summed exactly.');
    }
    bytes += value;
    reportingOrgs++;
  }

  let spans = rows.find(row => row.key === 'ingested_spans_sum');
  if (!spans) {
    spans = {
      key: 'ingested_spans_sum', name: 'Ingested Spans', committed: null, billable: null,
      onDemand: null, billableUnit: null, commitUnit: null, ratio: null, conflict: false, known: true,
    };
    rows.push(spans);
  }
  const meterStatus = reportingOrgs === orgs.length ? 'complete' : reportingOrgs ? 'partial' : 'missing';
  spans.meteredAvailable = true;
  spans.metered = meterStatus === 'complete' ? bytes : null;
  spans.meterStatus = meterStatus;

  rows.sort((a, b) => a.name.localeCompare(b.name));
  const onDemand = rows.filter(row => row.onDemand > 0);
  const comparable = rows.filter(row => row.ratio !== null).sort((a, b) => b.ratio - a.ratio);
  const onDemandActions = {
    ai_credits_sum: 'Check which AI workloads drove on-demand credit usage.',
    apm_host_enterprise_sum: 'Check when APM host counts peaked and compare with the included capacity.',
    infra_host_sum: 'Review hourly monitored host counts against the contract allowance.',
    network_device_sum: 'Check the monitored device inventory and when devices were added.',
    synthetics_api_tests_sum: 'Estimate next month’s API test runs from the current schedule.',
  };
  const findings = onDemand.map(row => ({
    kind: 'onDemand', row,
    title: row.name,
    evidence: `On-demand recorded: ${ddNumber_(row.onDemand)}` +
      (row.key === 'ai_credits_sum' ? (row.onDemand === 1 ? ' credit.' : ' credits.') : ' (as reported).'),
    action: onDemandActions[row.key] || 'Check when usage exceeded the allowance for this dimension.',
  }));
  for (const row of comparable) {
    if (row.onDemand > 0 || row.ratio === 0 || (row.ratio < 90 && row.ratio >= 50)) continue;
    findings.push({
      kind: 'utilization', row,
      title: row.name,
      evidence: `${ddPercent_(row.ratio)} of recorded commitment used.`,
      action: row.ratio >= 90
        ? 'Check expected demand for the next period and review available capacity.'
        : 'Review adoption and expected demand before changing the allocation.',
    });
  }
  const conflicts = rows.filter(row => row.conflict);
  if (conflicts.length) {
    findings.push({
      kind: 'conflict',
      title: 'Billing data needs review',
      evidence: `${conflicts.length} dimensions returned conflicting account values.`,
      action: 'Reconcile those dimensions in Datadog Plan & Usage.',
    });
  }
  if (!coveredMonth || meterStatus !== 'complete') {
    findings.push({
      kind: 'coverage',
      title: 'Usage coverage needs review',
      evidence: !coveredMonth ? 'Datadog did not confirm a full billing ratio for all account rows.'
        : 'An Ingested Spans total is missing for one or more organizations.',
      action: 'Confirm the reporting window and organization coverage in Datadog.',
    });
  }
  return { rows, findings, onDemand, comparable, coveredMonth, meterStatus };
}

function ddNumber_(value) {
  return value == null ? 'Unreported' : value.toLocaleString('en-US');
}

function ddPercent_(value) {
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 }) + '%';
}

function ddHybridUnit_(row) {
  return row.key === 'synthetics_api_tests_sum' && row.billableUnit === 'tests'
    ? 'test runs' : row.billableUnit || '';
}

function ddHybridCommitUnit_(row) {
  return row.key === 'synthetics_api_tests_sum' && row.commitUnit === 'tests'
    ? 'test runs' : row.commitUnit;
}
