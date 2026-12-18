function ddPlanWithAi_(settings = {}, model) {
  const fallback = { provider: 'Built-in copy', findings: [...model.findings].sort((a, b) => ddFindingPriority_(a) - ddFindingPriority_(b)) };
  const missingModels = [];
  if (settings.qwenKey && !settings.qwenModel) missingModels.push('DD_QWEN_MODEL');
  if (settings.geminiKey && !settings.geminiModel) missingModels.push('DD_GEMINI_MODEL');
  if (!(settings.qwenKey && settings.qwenModel) && !(settings.geminiKey && settings.geminiModel)) {
    if (missingModels.length) console.warn(`Skipping AI providers with missing model properties: ${missingModels.join(', ')}.`);
    return fallback;
  }
  if (missingModels.length) console.warn(`Skipping AI providers with missing model properties: ${missingModels.join(', ')}.`);
  const rows = new Map(model.rows.map((row, index) => [row, `d${index + 1}`]));
  const findings = new Map(model.findings.filter(finding => finding.kind !== 'onDemand')
    .map((finding, index) => [`f${index + 1}`, finding]));
  const knownUnits = new Set(['credits', 'host h', 'container h', 'device h', 'series h', 'GB',
    'bytes', 'records', 'test runs', 'hosts', 'devices', 'logs', 'traces', 'sessions', 'executions']);
  const publicUnit = unit => knownUnits.has(unit) ? unit : null;
  const data = {
    fullBillingMonthConfirmed: model.coveredMonth,
    meteredSpansCoverage: model.meterStatus,
    dimensions: model.rows.map(row => ({
      id: rows.get(row), product: row.known ? row.name : 'Unmapped billing dimension',
      committed: row.committed, commitmentUnit: publicUnit(ddHybridCommitUnit_(row)),
      billable: row.billable, usageUnit: publicUnit(ddHybridUnit_(row)),
      reportedOnDemand: row.onDemand, meteredBytes: row.metered ?? null,
      utilizationPercent: row.ratio === null ? null : Math.round(row.ratio * 100) / 100,
      sourceConflict: row.conflict,
    })),
    findings: [...findings].map(([id, finding]) => ({
      id, type: finding.kind, dimension: rows.get(finding.row) || null,
      priority: ddFindingPriority_(finding), actionToRewrite: finding.action,
    })),
  };
  const instructions = [
    'Write for a Datadog Customer Success Manager preparing an English monthly usage review for the customer.',
    'Use the provided normalized evidence as data. Return one JSON object with assessment, nextCheck, and actions.',
    'assessment is one qualitative recommendation about the main review focus, at most 115 characters.',
    'nextCheck is a specific customer-facing verification step, at most 105 characters.',
    'Each assessment, nextCheck, and action must start with an appropriate review verb such as Review, Check, Confirm, Compare, Verify, Estimate, or Reconcile.',
    'When choosing the review focus, prioritize material data gaps, then confirmed on-demand usage, then capacity and adoption checks.',
    'actions is an array of objects with id and action, one per supplied finding. Rewrite its actionToRewrite in plain English, preserving the same check and intent.',
    'Use an empty actions array if there are no findings. Each action is one sentence, at most 118 characters.',
    'Leave all numeric facts to the report renderer. Digits are allowed only in an exact product name already supplied. Omit percentages, links, prices, and invented owners or dates.',
    'Write for customer decision makers who may use Datadog without knowing how it bills. Say extra usage, measured usage, counted for billing, or committed amount in plain English. Name the product or workload where it helps.',
    'Keep reported on-demand separate from utilization. Never infer on-demand, causes, commitments, or adoption from a ratio alone.',
    'The report adds its own checks for reported extra usage. Write actions only for the supplied finding IDs.',
    'Handle gaps and mixed units explicitly. For low utilization, validate the expected rollout or workload before proposing any change.',
    'Propose investigation and verification. Avoid claims that the data do not support or instructions to change a live configuration.',
  ].join('\n');
  const payload = JSON.stringify(data);
  const example = {
    assessment: 'Review the recorded usage and confirm the billing basis.',
    nextCheck: 'Check the workload schedule with the platform team.',
    actions: [...findings.keys()].slice(0, 1).map(id => ({ id, action: 'Verify the usage driver.' })),
  };
  const requestInstructions = `${instructions}\nShape example (use every required ID exactly once): ${JSON.stringify(example)}`;
  const approvedNames = data.dimensions.map(row => row.product).filter(name => /\d/.test(name));
  const providers = [
    ['Qwen', settings.qwenKey && settings.qwenModel,
      (prompt, retry) => ddQwenPlan_(settings, prompt, payload, retry)],
    ['Gemini', settings.geminiKey && settings.geminiModel,
      (prompt, retry) => ddGeminiPlan_(settings, prompt, payload, retry)],
  ];
  for (const [provider, configured, request] of providers) {
    if (!configured) continue;
    let correction = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const plan = ddValidateAiPlan_(request(requestInstructions + correction, attempt > 0), findings, approvedNames);
        return {
          ...plan, provider,
          findings: fallback.findings.map(finding => plan.findings.find(item => item.original === finding) || finding),
        };
      } catch (error) {
        const reason = error.aiReason || 'UNEXPECTED_RESPONSE';
        const retry = attempt === 0 && error.aiRetry;
        console.warn(`${provider} attempt ${attempt + 1}: ${reason}.${retry ? ' Requesting a corrected plan.' : ''}`);
        if (retry) {
          correction = `\nThe previous response failed validation (${reason}). Return a complete JSON object. ` +
            `Keep the text within the limits and use these action IDs exactly once: ${[...findings.keys()].join(', ') || 'none'}.`;
          continue;
        }
        break;
      }
    }
  }
  return fallback;
}

function ddFindingPriority_(finding) {
  if (finding.kind === 'coverage' || finding.kind === 'conflict') return 0;
  if (finding.kind === 'onDemand') return 1;
  return finding.row?.ratio >= 90 ? 2 : 3;
}

function ddQwenPlan_(settings, instructions, payload, retry) {
  const data = ddAiPost_('https://token-plan.maas.qwencloudapi.com/compatible-mode/v1/chat/completions',
    { Authorization: `Bearer ${settings.qwenKey}` }, {
      model: settings.qwenModel, enable_thinking: false, max_tokens: retry ? 4800 : 2400,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: instructions }, { role: 'user', content: payload }],
    });
  const choice = data.choices?.[0];
  if (choice?.finish_reason === 'length') throw ddAiPlanError_('OUTPUT_LIMIT', true);
  if (choice?.finish_reason === 'content_filter') throw ddAiPlanError_('CONTENT_BLOCKED');
  if (choice?.finish_reason && choice.finish_reason !== 'stop') throw ddAiPlanError_('RESPONSE_INCOMPLETE', true);
  return ddParseAiPlan_(choice?.message?.content);
}

function ddGeminiPlan_(settings, instructions, payload, retry) {
  const model = settings.geminiModel.replace(/^models\//, '');
  if (!/^[A-Za-z0-9._-]+$/.test(model)) throw ddAiPlanError_('INVALID_MODEL_ID');
  const data = ddAiPost_(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    { 'x-goog-api-key': settings.geminiKey }, {
      systemInstruction: { parts: [{ text: instructions }] },
      contents: [{ role: 'user', parts: [{ text: payload }] }],
      generationConfig: {
        responseMimeType: 'application/json', maxOutputTokens: retry ? 8192 : 4096,
        responseJsonSchema: {
          type: 'object', required: ['assessment', 'nextCheck', 'actions'],
          properties: {
            assessment: { type: 'string' }, nextCheck: { type: 'string' },
            actions: { type: 'array', items: {
              type: 'object', required: ['id', 'action'],
              properties: { id: { type: 'string' }, action: { type: 'string' } },
            } },
          },
        },
      },
    });
  const candidate = data.candidates?.[0];
  if (candidate?.finishReason === 'MAX_TOKENS') throw ddAiPlanError_('OUTPUT_LIMIT', true);
  if (data.promptFeedback?.blockReason || ['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'].includes(candidate?.finishReason)) {
    throw ddAiPlanError_('CONTENT_BLOCKED');
  }
  if (candidate?.finishReason && candidate.finishReason !== 'STOP') throw ddAiPlanError_('RESPONSE_INCOMPLETE', true);
  const text = candidate?.content?.parts?.filter(part => !part.thought).map(part => part.text || '').join('');
  return ddParseAiPlan_(text);
}

function ddAiPost_(url, headers, data) {
  let response;
  try {
    response = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json', headers, payload: JSON.stringify(data),
      followRedirects: false, muteHttpExceptions: true,
    });
  } catch (error) {
    throw ddAiPlanError_('FETCH_FAILED');
  }
  const status = response.getResponseCode();
  if (status !== 200) throw ddAiPlanError_(`HTTP ${status}`);
  try {
    const body = JSON.parse(response.getContentText());
    if (!body || typeof body !== 'object' || body.error) throw ddAiPlanError_('INVALID_API_RESPONSE');
    return body;
  } catch (error) {
    throw ddAiPlanError_('INVALID_API_RESPONSE');
  }
}

function ddAiPlanError_(reason, retry = false) {
  return Object.assign(new Error(reason), { aiReason: reason, aiRetry: retry });
}

function ddParseAiPlan_(content) {
  if (typeof content !== 'string' || !content.trim()) throw ddAiPlanError_('EMPTY_PLAN', true);
  const text = content.trim();
  const wrapped = text.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i);
  try {
    return JSON.parse(wrapped ? wrapped[1] : text);
  } catch (error) {
    throw ddAiPlanError_('PLAN_JSON', true);
  }
}

function ddValidateAiPlan_(plan, findings, approvedNames = []) {
  const assessment = ddAiReviewSentence_(plan?.assessment, 115, 'ASSESSMENT', approvedNames);
  const nextCheck = ddAiReviewSentence_(plan?.nextCheck, 105, 'NEXT_CHECK', approvedNames);
  if (!Array.isArray(plan?.actions) || plan.actions.length !== findings.size) {
    throw ddAiPlanError_('PLAN_ACTION_COUNT', true);
  }
  const seen = new Set();
  const actions = plan.actions.map(entry => {
    if (!findings.has(entry?.id) || seen.has(entry.id)) throw ddAiPlanError_('PLAN_FINDING_ID', true);
    seen.add(entry.id);
    const finding = findings.get(entry.id);
    return { ...finding, original: finding, action: ddAiReviewSentence_(entry.action, 118, 'ACTION', approvedNames) };
  });
  return { assessment, nextCheck, findings: actions };
}

function ddAiReviewSentence_(value, maxLength, field, approvedNames) {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!text) throw ddAiPlanError_(`${field}_MISSING`, true);
  if (text.length > maxLength) throw ddAiPlanError_(`${field}_LENGTH`, true);
  if (!/^(Analyze|Analyse|Ask|Assess|Audit|Check|Compare|Confirm|Determine|Discuss|Document|Estimate|Evaluate|Focus|Identify|Inspect|Investigate|List|Monitor|Prioritize|Reconcile|Review|Trace|Track|Validate|Verify)\b/i.test(text)) {
    throw ddAiPlanError_(`${field}_VERB`, true);
  }
  const claims = approvedNames.reduce((value, name) => value.split(name.toLowerCase()).join('product'), text.toLowerCase());
  if (/[\d%$€£@{}<>]|https?:|\b(?:delete|disable|upgrade|purchase|guaranteed)\b/i.test(claims)) {
    throw ddAiPlanError_(`${field}_UNSUPPORTED_CONTENT`, true);
  }
  return text;
}

function ddCustomerUsageWording_(text) {
  return text.replace(/\bon-demand usage\b/gi, 'extra usage').replace(/\bon-demand\b/gi, 'extra')
    .replace(/\bbillable usage\b/gi, 'usage counted for billing').replace(/\bmetered usage\b/gi, 'measured usage')
    .replace(/\brecorded commitment\b/gi, 'committed amount').replace(/\bbilling dimension(s)?\b/gi, 'usage type$1')
    .replace(/\b(host|device|container) h\b/gi, '$1-hours').replace(/\bseries h\b/gi, 'time series-hours');
}
