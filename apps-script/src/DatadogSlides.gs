function ddJakartaBillingWindow_(month) {
  const jakarta = value => Utilities.formatDate(new Date(value + '-01T00:00:00Z'), 'Asia/Jakarta', 'd MMM yyyy, HH:mm');
  return `Datadog billing period in Jakarta time. ${jakarta(month)} to just before ${jakarta(ddShiftMonth_(month, 1))} WIB (GMT+7).`;
}

function ddRenderReport_(deck, config, month, model) {
  const roleAnchors = {
    cover: 'CUSTOMER_NAME', summary: 'EXECUTIVE_HEADLINE', quota: 'QUOTA_HEADLINE',
    actions: 'ACTION_HEADLINE', details: 'PAGE_OF_TOTAL', basis: 'TOPIC',
  };
  const prototypes = deck.getSlides();
  const indexed = prototypes.map(slide => ({ slide, slots: ddSlideSlots_(slide) }));
  const period = Utilities.formatDate(new Date(month + '-01T00:00:00Z'), 'UTC', 'MMMM yyyy');
  if (indexed.some(entry => entry.slots.some(slot =>
    ['SNAPSHOT_HEADLINE', 'DETAIL_HEADLINE', 'CONTACT'].includes(slot.name)))) {
    const layouts = ddHybridLayouts_(indexed);
    const analysis = ddPlanWithAi_(config.analysis, model);
    ddRenderHybridReport_(deck, indexed, config, period, ddJakartaBillingWindow_(month), model, layouts, analysis);
    return analysis.provider;
  }
  const roles = {};
  for (const [role, anchor] of Object.entries(roleAnchors)) {
    const matches = indexed.filter(entry => entry.slots.some(slot => slot.name === anchor));
    if (matches.length !== 1) throw new Error(`Expected one editable template layout for ${role}.`);
    roles[role] = matches[0].slide;
  }
  const active = model.rows.filter(row => row.billable > 0).length;
  const committed = model.rows.filter(row => row.committed > 0).length;
  const main = model.findings[0];
  const names = model.onDemand.slice(0, 4).map(row => row.name).join(', ');
  const extra = model.onDemand.length > 4 ? ` and ${model.onDemand.length - 4} more` : '';
  const multiOnDemand = model.onDemand.length > 1;
  const summaryTitle = model.onDemand.length
    ? `${model.onDemand.length} billing dimensions recorded on-demand usage`
    : 'Monthly Datadog usage review';
  ddFillSlide_(deck.appendSlide(roles.cover), {
    CUSTOMER_NAME: config.customer, MONTH_YEAR: period, PERIOD_TYPE: 'Monthly review',
  });
  ddFillSlide_(deck.appendSlide(roles.summary), {
    CUSTOMER_SHORT: config.customerShort, OBSERVATION_PERIOD: period,
    EXECUTIVE_HEADLINE: summaryTitle, ACTIVE_COUNT: active, COMMITTED_COUNT: committed,
    PRIMARY_METRIC: model.onDemand.length || model.comparable.length,
    PRIMARY_METRIC_LABEL: model.onDemand.length ? 'On-demand dimensions' : 'Comparable dimensions',
    FINDING_TITLE: multiOnDemand ? 'Review on-demand usage' : main?.title || 'No review flags recorded',
    FINDING_EVIDENCE_AND_ACTION: multiOnDemand
      ? `${names}${extra}. See the follow-up section for quantities and next steps.`
      : main ? main.evidence + ' ' + main.action
        : 'See the usage breakdown for recorded quantities and coverage.',
  });

  if (model.comparable.length) {
    ddRepeatLayout_(deck, roles.quota, model.comparable.map(row => ({
      PRODUCT: row.name, 'BAR / UTILIZATION': ddPercent_(row.ratio),
      USED: ddNumber_(row.billable), COMMIT: ddNumber_(row.committed),
      STATUS: row.onDemand > 0 ? 'On-demand' : row.ratio >= 90 ? 'Review' : '',
      ratio: row.ratio,
    })), (_index, _count, pageRows) => ({
      QUOTA_HEADLINE: 'Usage compared with recorded commitment',
      OBSERVATION_PERIOD: period, WINDOW_LABEL: 'Monthly totals',
      CHART_INTERPRETATION: pageRows.some(row => row.ratio > 100)
        ? 'Bars stop at 100%. The labels show actual utilization.'
        : 'Bars show the share of recorded commitment used.',
    }), { maxRows: 4, bottomToken: 'CHART_INTERPRETATION', utilizationBars: true });
  }

  if (model.findings.length) {
    ddRepeatLayout_(deck, roles.actions, model.findings.map(finding => ({
      FINDING: finding.title, EVIDENCE: finding.evidence, ACTION: finding.action,
    })), () => ({
      ACTION_HEADLINE: 'Items for follow-up', ACTION_SUBTITLE: period,
    }), { maxRows: 4 });
  }

  ddRepeatLayout_(deck, roles.details, model.rows.map(row => {
    const unitParts = [row.billableUnit, row.commitUnit].filter(Boolean);
    const sourceUnits = [...new Set(unitParts)].join(' / ');
    return {
      PRODUCT: row.name,
      COMMIT: row.conflict ? 'Check source' : ddNumber_(row.committed),
      BILLABLE: row.conflict ? 'Check source' : ddNumber_(row.billable),
      METERED: row.meteredAvailable
        ? row.meterStatus === 'partial' ? 'Partial' : ddNumber_(row.metered)
        : 'Unreported',
      ON_DEMAND: row.conflict ? 'Check source' : ddNumber_(row.onDemand),
      UNIT: [sourceUnits, row.meteredAvailable ? 'bytes' : ''].filter(Boolean).join(' / ')
        || 'Unverified',
    };
  }), (index, count) => ({
    OBSERVATION_PERIOD: period, PAGE_OF_TOTAL: `Page ${index + 1} of ${count}`,
  }), { maxRows: 5 });

  ddRepeatLayout_(deck, roles.basis, [
    { TOPIC: 'Billing source', INTERPRETATION: 'Datadog Billable Summary. Commitment, billable usage and on-demand are reported at account level.' },
    { TOPIC: 'Metered source', INTERPRETATION: 'Datadog Usage Summary. Metered Ingested Spans is shown in bytes. Other metered values are outside this report.' },
    { TOPIC: 'Usage comparisons', INTERPRETATION: 'Utilization compares compatible quantities. In the usage table, h means hours. Where units differ, billable appears before commitment, then metered.' },
    { TOPIC: 'Data status', INTERPRETATION: 'Zero is an API value. Unreported means no value was available. On-demand is shown as reported.' },
  ], () => ({ OBSERVATION_PERIOD: period }), { maxRows: 4 });

  const closing = indexed[indexed.length - 1];
  const hasClosing = closing && !closing.slots.length;
  if (hasClosing) deck.appendSlide(closing.slide);
  prototypes.forEach(slide => slide.remove());
  const slides = deck.getSlides();
  if (slides.some(slide => ddSlideSlots_(slide).length)) {
    throw new Error('A rendered slide still contains a template placeholder.');
  }
  slides.forEach((slide, index) => {
    if (index > 0 && !(hasClosing && index === slides.length - 1)) {
      ddUpdateSlideNumber_(slide, index + 1, deck.getPageWidth(), deck.getPageHeight());
    }
  });
  deck.saveAndClose();
}

function ddSlideElements_(slide) {
  const result = [];
  function visit(elements) {
    for (const element of elements) {
      if (element.getPageElementType() === SlidesApp.PageElementType.GROUP) {
        visit(element.asGroup().getChildren());
      } else {
        result.push(element);
      }
    }
  }
  visit(slide.getPageElements());
  return result;
}

function ddSlideSlots_(slide) {
  const slots = [];
  for (const element of ddSlideElements_(slide)) {
    if (element.getPageElementType() !== SlidesApp.PageElementType.SHAPE) continue;
    const shape = element.asShape();
    for (const match of shape.getText().asString().matchAll(/\{\{\s*([A-Z_ /]+?)\s*\}\}/g)) {
      slots.push({ literal: match[0], name: match[1], shape });
    }
  }
  return slots;
}

function ddUpdateSlideNumber_(slide, page, width, height) {
  for (const element of ddSlideElements_(slide)) {
    if (element.getPageElementType() !== SlidesApp.PageElementType.SHAPE ||
        element.getLeft() < width * 0.85 || element.getTop() < height * 0.9) continue;
    const range = element.asShape().getText();
    const current = range.asString().trim();
    if (/^\d{1,2}$/.test(current)) {
      range.replaceAllText(current, String(page).padStart(2, '0'));
      return;
    }
  }
}

function ddFillSlide_(slide, values) {
  for (const slot of ddSlideSlots_(slide)) {
    if (Object.prototype.hasOwnProperty.call(values, slot.name)) {
      slot.shape.getText().replaceAllText(slot.literal, String(values[slot.name]));
    }
  }
}

function ddRepeatLayout_(deck, master, rows, header, options) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]).filter(key => key !== 'ratio');
  const slots = ddSlideSlots_(master);
  const rowSlots = slots.filter(slot => keys.includes(slot.name));
  if (keys.some(key => rowSlots.filter(slot => slot.name === key).length !== 1)) {
    throw new Error('Each repeated template row field needs exactly one editable placeholder.');
  }
  const top = Math.min(...rowSlots.map(slot => slot.shape.getTop()));
  const bottom = Math.max(...rowSlots.map(slot => slot.shape.getTop() + slot.shape.getHeight()));
  const step = bottom - top + 4;
  const lowerSlot = slots.find(slot => slot.name === options.bottomToken);
  const noteTop = lowerSlot ? lowerSlot.shape.getTop() : null;
  const limit = Math.min(deck.getPageHeight() - 49,
    noteTop !== null && noteTop > top ? noteTop - 8 : Infinity);
  const size = Math.min(options.maxRows, 1 + Math.floor((limit - bottom) / step));
  if (size < 1) throw new Error('Template row extends into another section or the slide footer.');
  const count = Math.ceil(rows.length / size);
  const pageSize = Math.floor(rows.length / count);
  const largerPages = rows.length % count;
  let offset = 0;

  for (let page = 0; page < count; page++) {
    const slide = deck.appendSlide(master);
    const rowCount = pageSize + (page < largerPages ? 1 : 0);
    const pageRows = rows.slice(offset, offset + rowCount);
    offset += rowCount;
    const grouped = new Map();
    for (const slot of ddSlideSlots_(slide).filter(slot => keys.includes(slot.name))) {
      const shapeId = slot.shape.getObjectId();
      if (!grouped.has(shapeId)) grouped.set(shapeId, []);
      grouped.get(shapeId).push(slot);
    }

    for (const group of grouped.values()) {
      const original = group[0].shape;
      const originalTop = original.getTop();
      const renderBar = options.utilizationBars && group.some(slot => slot.name === 'BAR / UTILIZATION');
      if (renderBar) ddRemoveChartGuides_(slide, original);
      const copies = pageRows.map((_, index) => {
        if (index === 0) return original;
        const copy = slide.insertShape(original);
        copy.setLeft(original.getLeft()).setTop(originalTop + index * step);
        return copy;
      });
      copies.forEach((shape, index) => {
        for (const slot of group) {
          shape.getText().replaceAllText(slot.literal, String(pageRows[index][slot.name]));
        }
        if (renderBar) {
          ddUtilizationBar_(slide, shape, Math.min(1, pageRows[index].ratio / 100));
        }
      });
    }
    ddFillSlide_(slide, header(page, count, pageRows));
  }
}

function ddRemoveChartGuides_(slide, slot) {
  const plotLeft = slot.getLeft();
  const plotTop = slot.getTop();
  const plotWidth = slot.getWidth();
  // The V4 exemplar has two short vertical guides on its first row.
  for (const element of ddSlideElements_(slide)) {
    const type = element.getPageElementType();
    if (type !== SlidesApp.PageElementType.LINE && type !== SlidesApp.PageElementType.SHAPE) continue;
    const guideX = element.getLeft();
    const guideY = element.getTop();
    if (element.getWidth() > 2.5 || element.getHeight() < 30 || element.getHeight() > 75 ||
        Math.abs(guideY - plotTop) > 12 ||
        ![0.8, 1].some(mark => Math.abs(guideX - (plotLeft + plotWidth * mark)) <= 2)) continue;
    if (type === SlidesApp.PageElementType.SHAPE && element.asShape().getText().asString().trim()) continue;
    element.remove();
  }
}

function ddUtilizationBar_(slide, slot, fraction) {
  const left = slot.getLeft();
  const top = slot.getTop() + slot.getHeight() - 8;
  const width = slot.getWidth();
  const draw = (barWidth, color) => {
    const bar = slide.insertShape(SlidesApp.ShapeType.RECTANGLE, left, top, barWidth, 4);
    bar.getFill().setSolidFill(color);
    bar.getBorder().setTransparent();
  };
  draw(width, '#E5ECF5');
  if (fraction > 0) draw(width * fraction, '#1F497D');
}

function ddRenderHybridReport_(deck, indexed, config, period, billingWindow, model, layouts, analysis) {
  const findings = analysis.findings;
  const snapshot = ddHybridSnapshot_(model);
  const spansInSnapshot = snapshot.some(row => row.PRODUCT === 'Ingested Spans' && row.USAGE_BASIS === 'Measured usage');
  const billableSource = 'Datadog Billable Summary';
  const bothSources = billableSource + ' and Usage Summary';

  const cover = ddHybridFill_(deck, layouts.cover, {
    CUSTOMER_NAME: config.customer, MONTH_YEAR: period,
  }, [['CUSTOMER_NAME', 'MONTH_YEAR']]);
  if (cover.bottom > deck.getPageHeight() - 24) {
    throw new Error('The customer name and period do not fit the cover placeholders.');
  }
  ddHybridRenderSummary_(deck, layouts.summary, ddHybridSummary_(model, period));

  if (snapshot.length) {
    const metered = snapshot.some(row => row.USAGE_BASIS === 'Measured usage');
    const billable = snapshot.some(row => row.USAGE_BASIS === 'Counted for billing');
    const context = [
      billingWindow,
      [
        billable ? 'Counted for billing is usage Datadog uses to calculate the bill.' : '',
        metered ? 'Measured usage is the volume Datadog observed.' : '',
        !model.coveredMonth ? 'Full-month coverage needs checking.' : '',
      ].filter(Boolean).join(' '),
    ].filter(Boolean).join('\n');
    const snapshotSlots = layouts.snapshot.slots;
    const note = ddHybridMeasure_(snapshotSlots.SNAPSHOT_CONTEXT, context);
    if (note.top + note.height > snapshotSlots.MONTH_YEAR.top) {
      throw new Error('The billing period and usage definitions do not fit above the snapshot table.');
    }
    ddHybridRepeat_(deck, layouts.snapshot, snapshot, {
      fields: ['PRODUCT', 'USAGE_BASIS', 'USAGE_VALUE'], minHeight: 48,
      limit: layouts.snapshot.slots.SOURCE_NOTE.top - 14, dividers: true,
      header: () => ({
        SNAPSHOT_HEADLINE: 'Usage at a glance', MONTH_YEAR: period,
        SNAPSHOT_CONTEXT: context,
        SOURCE_NOTE: billable && metered ? bothSources : billable ? billableSource : 'Datadog Usage Summary',
      }),
    });
  }

  const capacity = model.comparable.filter(row => row.ratio >= 90 || row.onDemand > 0);
  const relevant = capacity.length ? capacity : model.comparable.filter(row => row.ratio > 0 && row.ratio < 50);
  const plotted = relevant.filter(row => row.ratio <= 200);
  const outliers = relevant.filter(row => row.ratio > 200);
  for (const [rows, exact] of [[plotted, false], [outliers, true]]) {
    if (!rows.length) continue;
    const axis = layouts.evidence.slots.AXIS;
    const plot = layouts.evidence.slots.PLOT;
    const maximum = Math.max(100, Math.ceil(rows[0].ratio / 20) * 20);
    ddHybridRepeat_(deck, layouts.evidence, rows.map(row => ({
      PRODUCT: row.name,
      COMPARED_VALUES: `${ddHybridChartQuantity_(row.billable)} of ${ddHybridChartQuantity_(row.committed)} ${ddCustomerUnit_(ddHybridUnit_(row))}`,
      ON_DEMAND_DETAIL: row.onDemand == null ? 'Extra usage not reported'
        : `${ddNumber_(row.onDemand)} ${ddHybridOnDemandLabel_(row)}`,
      ratio: row.ratio, onDemand: row.onDemand,
    })), {
      fields: ['PRODUCT', 'COMPARED_VALUES', 'ON_DEMAND_DETAIL'],
      stacks: [['PRODUCT', 'COMPARED_VALUES', 'ON_DEMAND_DETAIL']], minHeight: 88,
      limit: axis.top - 4, omit: ['PLOT', 'AXIS'],
      header: () => ({
        QUOTA_HEADLINE: exact ? 'Usage above 200% of the committed amount' : 'How much of the committed amount was used?',
        COMPARISON_CONTEXT: `${period}. The percentage and reported extra usage are shown separately.`,
        COMMITMENT_LABEL: exact ? '' : 'Committed amount', SOURCE_NOTE: billableSource,
      }),
      decorate: (slide, slots, page) => ddHybridChart_(slide, slots, page, plot, axis, maximum, exact),
    });
  }

  const extraUsage = model.onDemand.map(row => ({
    PRODUCT: row.name,
    USAGE_BASIS: ddCustomerUnit_(ddHybridUnit_(row)) || 'Unit not reported',
    USAGE_VALUE: ddNumber_(row.onDemand),
  }));
  ddHybridRepeat_(deck, layouts.snapshot, extraUsage, {
    fields: ['PRODUCT', 'USAGE_BASIS', 'USAGE_VALUE'], minHeight: 48,
    limit: layouts.snapshot.slots.SOURCE_NOTE.top - 14, dividers: true,
    emphasizeExtraUsage: model.coveredMonth,
    header: () => ({
      SNAPSHOT_HEADLINE: 'Reported extra usage', MONTH_YEAR: 'Extra usage',
      SNAPSHOT_CONTEXT: model.coveredMonth ? `${period}. Datadog reports each amount in its own billing unit.`
        : `${period}. These figures cover the available data.`,
      SOURCE_NOTE: billableSource,
    }),
    decorate: (slide, slots) => {
      slots.MONTH_YEAR.displayTemplate = slots.MONTH_YEAR.literal;
      slots.MONTH_YEAR.bold = true;
      if (model.coveredMonth) slots.MONTH_YEAR.shape.setWidth(slots.MONTH_YEAR.width - 12);
      for (const element of ddSlideElements_(slide)) {
        if (element.getPageElementType() !== SlidesApp.PageElementType.SHAPE) continue;
        const text = element.asShape().getText();
        if (text.asString().trim().replace(/\s+/g, ' ') === 'How it was counted') {
          text.replaceAllText(text.asString().trim(), 'Unit', true);
        }
      }
    },
  });

  const investigation = model.usageInvestigation;
  if (investigation?.products.length) {
    ddRenderUsageInvestigation_(deck, layouts.snapshot, period, investigation);
  }

  if (findings.length > 1 || findings.some(finding => finding.kind !== 'onDemand')) {
    ddHybridRepeat_(deck, layouts.actions, findings.map(finding => ({
      FINDING: finding.title, EVIDENCE: ddHybridFindingEvidence_(finding, model.coveredMonth),
      ACTION: ddHybridFindingAction_(finding), OWNER: 'To confirm', TIMING: '',
      highlight: model.coveredMonth && finding.kind === 'onDemand',
    })), {
      fields: ['FINDING', 'EVIDENCE', 'ACTION', 'OWNER', 'TIMING'],
      stacks: [['FINDING', 'EVIDENCE'], ['OWNER', 'TIMING']], minHeight: findings.length > 2 ? 88 : 110,
      limit: deck.getPageHeight() - 54, dividers: true,
      header: () => ({ ACTION_HEADLINE: 'Checks before the next review' }),
    });
  }

  const detail = layouts.details;
  ddHybridRepeat_(deck, detail, model.rows.map(row => ddHybridDetailRow_(row, model.coveredMonth)), {
    fields: ['PRODUCT', 'COMMIT', 'BILLABLE', 'METERED', 'OD', 'UNIT'], minHeight: 34, highlightExtra: true,
    limit: detail.slots.REPORTING_BASIS.top - 10, dividers: true,
    footerAfter: 'REPORTING_BASIS',
    header: (index, total, page) => ({
      DETAIL_HEADLINE: 'Usage by product and feature',
      MONTH_YEAR: page.some(row => row.values.highlight)
        ? `${period}. Start with Extra usage. Shaded cells show amounts Datadog reported beyond the plan.`
        : `${period}. Compare usage and committed amounts only when their units match.`,
      REPORTING_BASIS: [
        billingWindow,
        model.coveredMonth ? '0 means Datadog reported zero. Not reported means Datadog returned no value.'
          : 'Full-month coverage needs checking. Incomplete data covers only part of the usage.',
        page.some(row => [row.values.BILLABLE, row.values.OD, row.values.UNIT].join(' ').replace(/\u2011/g, '-').includes('host-hour'))
          ? 'One host-hour means one host was monitored for one hour.' : '',
        page.some(row => row.values.PRODUCT === 'Ingested Spans') && spansInSnapshot
          ? 'Measured Ingested Spans are in bytes here and in decimal GB in the snapshot.' : '',
      ].filter(Boolean).join('\n'),
      SOURCE_NOTE: page.some(row => row.values.PRODUCT === 'Ingested Spans') ? bothSources : billableSource,
      PAGE_OF_TOTAL: total > 1 ? `Page ${index + 1} of ${total}` : '',
    }),
  });

  const closing = ddHybridFill_(deck, layouts.closing, { CONTACT: config.contact || '' });
  if (closing.bottom > deck.getPageHeight() - 24) {
    throw new Error('The report contact does not fit the closing slide.');
  }
  indexed.forEach(({ slide }) => slide.remove());
  if (deck.getSlides().some(slide => ddSlideSlots_(slide).length)) {
    throw new Error('A rendered slide still contains a hybrid template placeholder.');
  }
  deck.saveAndClose();
}

function ddRenderUsageInvestigation_(deck, snapshot, period, investigation) {
  const original = snapshot.slots;
  const left = original.PRODUCT.left;
  const right = original.USAGE_VALUE.left + original.USAGE_VALUE.width;
  const width = right - left;
  const evidenceLeft = left + width * 0.25;
  const detailLeft = left + width * 0.46;
  const inset = 10;
  const detailWidth = right - detailLeft - inset * 2;
  const align = SlidesApp.ParagraphAlignment.START;
  const detail = { ...original.USAGE_VALUE, left: detailLeft + inset, width: detailWidth, align };
  const layout = { ...snapshot, slots: {
    ...original,
    PRODUCT: { ...original.PRODUCT, width: evidenceLeft - left - 16, align },
    USAGE_BASIS: { ...original.USAGE_BASIS, left: evidenceLeft, width: detailLeft - evidenceLeft - 16, font: 15, align },
    USAGE_VALUE: { ...detail, bold: true, color: '#18253A' },
    INVESTIGATION_NEXT: { ...detail, name: 'INVESTIGATION_NEXT', sourceName: 'USAGE_VALUE', color: '#49566B' },
  } };
  const rank = row => row.basis === 'Likely contributor' ? 0 : row.hasObservation ? 1 : 2;
  const rows = [...investigation.products].sort((a, b) => rank(a) - rank(b)).map(row => ({
    PRODUCT: row.product, USAGE_BASIS: row.basis, USAGE_VALUE: row.finding || row.details,
    INVESTIGATION_NEXT: row.nextCheck, observed: row.hasObservation,
  }));
  ddHybridRepeat_(deck, layout, rows, {
    fields: ['PRODUCT', 'USAGE_BASIS', 'USAGE_VALUE', 'INVESTIGATION_NEXT'],
    stacks: [['USAGE_VALUE', 'INVESTIGATION_NEXT']], minHeight: 58,
    limit: original.SOURCE_NOTE.top - 14, dividers: true, rowRight: right,
    rowBackground: row => row.observed ? { left: detailLeft, width: right - detailLeft, color: '#EAF2F8' } : null,
    header: () => ({
      SNAPSHOT_HEADLINE: 'Where to investigate',
      MONTH_YEAR: 'Finding and next check',
      SNAPSHOT_CONTEXT: investigation.partial ? `${period}. Hourly coverage is incomplete.` : period,
      SOURCE_NOTE: ['Datadog Billable Summary', investigation.hasHourly ? 'Hourly Usage' : '',
        investigation.hasEvents ? 'Events' : ''].filter(Boolean).join(' · '),
    }),
    decorate: (slide, slots) => {
      const header = slots.MONTH_YEAR;
      header.displayTemplate = header.literal;
      header.shape.setLeft(detailLeft + inset).setWidth(detailWidth);
      header.width = detailWidth;
      header.align = align;
      header.bold = true;
      header.color = '#18253A';
      const element = ddSlideElements_(slide).find(item =>
        item.getPageElementType() === SlidesApp.PageElementType.SHAPE &&
        item.asShape().getText().asString().trim().replace(/\s+/g, ' ') === 'How it was counted');
      if (element) {
        const shape = element.asShape().setLeft(evidenceLeft).setWidth(detailLeft - evidenceLeft - 16);
        const text = shape.getText();
        text.replaceAllText(text.asString().trim(), 'Evidence', true);
      }
    },
  });
}

function ddHybridLayouts_(indexed) {
  const fields = {
    cover: ['CUSTOMER_NAME', 'MONTH_YEAR'],
    summary: ['EXECUTIVE_HEADLINE', 'METRIC', 'METRIC_LABEL', 'SUMMARY_CONTEXT', 'FINDING_TITLE',
      'FINDING_EVIDENCE', 'NEXT_CHECK_LABEL', 'NEXT_CHECK'],
    snapshot: ['SNAPSHOT_HEADLINE', 'SNAPSHOT_CONTEXT', 'MONTH_YEAR', 'PRODUCT',
      'USAGE_BASIS', 'USAGE_VALUE', 'SOURCE_NOTE'],
    evidence: ['QUOTA_HEADLINE', 'COMPARISON_CONTEXT', 'COMMITMENT_LABEL', 'PRODUCT',
      'COMPARED_VALUES', 'ON_DEMAND_DETAIL', 'PLOT', 'AXIS', 'SOURCE_NOTE'],
    actions: ['ACTION_HEADLINE', 'FINDING', 'EVIDENCE', 'ACTION', 'OWNER', 'TIMING'],
    details: ['DETAIL_HEADLINE', 'MONTH_YEAR', 'PRODUCT', 'COMMIT', 'BILLABLE',
      'METERED', 'OD', 'UNIT', 'REPORTING_BASIS', 'SOURCE_NOTE', 'PAGE_OF_TOTAL'],
    closing: ['CONTACT'],
  };
  return Object.fromEntries(Object.entries(fields).map(([role, names]) => {
    const matches = indexed.filter(entry => entry.slots.some(slot => slot.name === names[0]));
    if (matches.length !== 1) throw new Error(`Expected one hybrid layout marked {{${names[0]}}}.`);
    const { slide, slots } = matches[0];
    for (const name of names) {
      if (slots.filter(slot => slot.name === name).length !== 1) {
        throw new Error(`Expected one editable {{${name}}} field on the hybrid ${role} slide.`);
      }
    }
    if (slots.length !== names.length || new Set(slots.map(slot => slot.shape.getObjectId())).size !== names.length) {
      throw new Error(`The hybrid ${role} slide needs a separate textbox for each listed placeholder.`);
    }
    return [role, { slide, slots: ddHybridSlots_(slots) }];
  }));
}

function ddHybridSlots_(slots) {
  const names = new Set(slots.map(slot => slot.name));
  const sizes = {
    CUSTOMER_NAME: 24, MONTH_YEAR: names.has('CUSTOMER_NAME') ? 18 : names.has('DETAIL_HEADLINE') ? 14 : 16,
    EXECUTIVE_HEADLINE: 32, SNAPSHOT_HEADLINE: 32, QUOTA_HEADLINE: 32, ACTION_HEADLINE: 32, DETAIL_HEADLINE: 32,
    METRIC: 44, METRIC_LABEL: 17, SUMMARY_CONTEXT: 18, FINDING_TITLE: 18, FINDING_EVIDENCE: 18,
    NEXT_CHECK_LABEL: 18, NEXT_CHECK: 18, SNAPSHOT_CONTEXT: 14, COMPARISON_CONTEXT: 16,
    COMMITMENT_LABEL: 14, PRODUCT: names.has('DETAIL_HEADLINE') ? 15 : 16,
    USAGE_BASIS: 16, USAGE_VALUE: 16, SOURCE_NOTE: 12, COMPARED_VALUES: 15, ON_DEMAND_DETAIL: 15,
    AXIS: 14, PLOT: 16, FINDING: 18, EVIDENCE: 16, ACTION: 18, OWNER: 17, TIMING: 14,
    COMMIT: 15, BILLABLE: 15, METERED: 15, OD: 15, UNIT: 15, REPORTING_BASIS: 14, PAGE_OF_TOTAL: 12, CONTACT: 18,
  };
  const emphasize = new Set(['CUSTOMER_NAME', 'METRIC', 'METRIC_LABEL', 'FINDING_TITLE',
    'NEXT_CHECK_LABEL', 'PRODUCT', 'COMMITMENT_LABEL', 'FINDING', 'OWNER']);
  return Object.fromEntries(slots.map(slot => {
    const { shape } = slot;
    const range = shape.getText();
    const text = range.asString().trimEnd();
    const font = sizes[slot.name];
    if (!font) throw new Error(`Unknown hybrid placeholder {{${slot.name}}}.`);
    const headline = slot.name.endsWith('_HEADLINE');
    return [slot.name, {
      ...slot, text, font, family: headline ? 'Merriweather' : 'Plus Jakarta Sans',
      displayTemplate: names.has('DETAIL_HEADLINE') && slot.name === 'MONTH_YEAR' ? slot.literal : text,
      bold: headline || emphasize.has(slot.name), left: shape.getLeft(), top: shape.getTop(),
      width: shape.getWidth(), height: shape.getHeight(),
    }];
  }));
}

function ddCustomerUnit_(unit) {
  return ({ 'host h': 'host-hours', 'container h': 'container-hours', 'device h': 'device-hours',
    'series h': 'time series-hours', 'logs': 'log events' })[unit] || unit;
}

function ddHybridChartQuantity_(value) {
  return value < 1e6 ? ddNumber_(value)
    : value.toLocaleString('en-US', { notation: 'compact', maximumSignificantDigits: 4 });
}

function ddHybridFindingEvidence_(finding, coveredMonth) {
  if (finding.kind !== 'onDemand') return ddCustomerUsageWording_(finding.evidence);
  const row = finding.row;
  const reported = `${ddNumber_(row.onDemand)} ${ddHybridOnDemandLabel_(row)}`;
  return coveredMonth ? `${reported}.` : `${reported} in the available data.`;
}

function ddHybridFindingAction_(finding) {
  if (finding.kind !== 'onDemand') return ddCustomerUsageWording_(finding.action);
  const source = ({
    ai_credits_sum: 'which AI workloads used the extra credits',
    apm_host_enterprise_sum: 'which APM hosts contributed to the reported extra usage',
    infra_host_sum: 'which monitored hosts contributed to the reported extra usage',
    network_device_sum: 'which monitored devices contributed to the reported extra usage',
    synthetics_api_tests_sum: 'which scheduled API tests contributed to the reported extra runs',
  })[finding.row.key] || 'which activity contributed to the reported extra usage';
  return `Check ${source}.`;
}

function ddHybridOnDemandLabel_(row) {
  const unit = ddHybridQuantityUnit_(ddCustomerUnit_(ddHybridUnit_(row)), row.onDemand);
  return unit ? `extra ${unit}` : 'extra usage (unit needs checking)';
}

function ddHybridQuantityUnit_(unit, quantity) {
  return quantity === 1 && /(?:credits|tests|runs|records|events|sessions|traces|executions|hours|hosts|devices|bytes)$/.test(unit)
    ? unit.slice(0, -1) : unit;
}

function ddHybridSummary_(model, period) {
  const extra = model.onDemand;
  const shown = extra.filter(row => row.known).slice(0, 4);
  const remaining = extra.length - shown.length;
  const billing = model.rows.filter(row => row.fromBillableSummary);
  const missing = !billing.length || billing.some(row => row.conflict || row.onDemand == null);
  const extraRows = shown.map(row => ({
    product: row.name, amount: `${ddNumber_(row.onDemand)} ${ddHybridOnDemandLabel_(row)}`,
  }));
  const more = remaining ? `See the usage details for ${remaining} more ${remaining === 1 ? 'item' : 'items'}.` : '';
  const caveat = !model.coveredMonth ? (extra.length
    ? 'These amounts cover the available data.' : 'The available data cover only part of the billing month.')
    : missing ? 'Some extra-usage figures are missing or need checking.' : '';
  const comparisons = model.comparable.filter(row => row.known && row.ratio > 0 && !(row.onDemand > 0));
  const watch = comparisons.filter(row => row.ratio >= 90).slice(0, 2);
  const within = comparisons.find(row => row.ratio < 90 && row.onDemand === 0);
  const selected = watch.length ? watch : within ? [within] : [];
  const capacity = selected.map(row => {
    const percent = ddPercent_(row.ratio);
    const used = percent === '100%' && row.ratio !== 100
      ? (row.ratio < 100 ? 'just under 100%' : 'just over 100%') : percent;
    const reported = row.onDemand === 0 ? 'zero extra usage' : 'extra usage not reported';
    return `${row.name} used ${used} of its commitment (${reported}).`;
  });
  let title;
  let nextCheck;
  if (!model.coveredMonth || (!extra.length && missing)) {
    title = `Extra usage needs verification for ${period}`;
    nextCheck = model.coveredMonth ? 'Verify the missing or conflicting extra-usage figures in Datadog.'
      : 'Verify full-month billing coverage in Datadog Plan & Usage.';
  } else if (extra.length) {
    title = `${extra.length} ${extra.length === 1 ? 'area had' : 'areas had'} extra usage in ${period}`;
    nextCheck = extra.length === 1 && shown.length
      ? ddHybridFindingAction_({ kind: 'onDemand', row: extra[0] })
      : 'Check which workloads or monitored resources contributed to each extra amount.';
  } else {
    title = `Datadog reported no extra usage in ${period}`;
    nextCheck = watch.length ? 'Check expected volumes for the items above before the next review.'
      : 'Continue monitoring usage in the next billing period.';
  }
  const traceCaveat = model.meterStatus !== 'complete' ? 'Trace usage coverage still needs checking.' : '';
  const capacityTitle = watch.some(row => row.ratio >= 100) ? 'At or near commitment'
    : watch.length ? 'Close to commitment' : within ? 'Within commitment' : '';
  return {
    EXECUTIVE_HEADLINE: title, METRIC: '', METRIC_LABEL: '',
    SUMMARY_CONTEXT: [more, caveat, traceCaveat].filter(Boolean).join('\n'),
    FINDING_TITLE: capacityTitle,
    FINDING_EVIDENCE: capacity.join('\n'),
    NEXT_CHECK_LABEL: 'Next check', NEXT_CHECK: nextCheck,
    extraRows, highlightExtra: model.coveredMonth && extraRows.length > 0,
  };
}

function ddHybridSnapshot_(model) {
  const byPriority = row => row.onDemand > 0 ? 0 : row.ratio >= 90 ? 1 : row.metered != null ? 2 : 3;
  const ranked = model.rows.filter(row => row.billable != null || row.metered != null)
    .sort((a, b) => byPriority(a) - byPriority(b) || a.name.localeCompare(b.name));
  const metered = ranked.find(row => row.key === 'ingested_spans_sum' && row.metered != null);
  const selected = metered ? ranked.filter(row => row !== metered).slice(0, 3).concat(metered) : ranked.slice(0, 4);
  return selected.map(row => {
      if (row.metered != null) return {
        PRODUCT: row.name, USAGE_BASIS: 'Measured usage',
        USAGE_VALUE: `${(row.metered / 1e9).toLocaleString('en-US', { maximumSignificantDigits: 4 })} GB`,
      };
      const unit = ddCustomerUnit_(ddHybridUnit_(row)) || '(unit needs checking)';
      return { PRODUCT: row.name, USAGE_BASIS: 'Counted for billing', USAGE_VALUE: `${ddNumber_(row.billable)} ${unit}` };
    });
}

function ddHybridDetailRow_(row, coveredMonth) {
  const unit = ddCustomerUnit_(ddHybridUnit_(row));
  const commitUnit = ddCustomerUnit_(ddHybridCommitUnit_(row));
  const units = [...new Set([unit, commitUnit, row.meteredAvailable ? 'bytes' : null].filter(Boolean))];
  const mixed = units.length > 1 || (!commitUnit && unit && row.committed != null) ||
    (commitUnit && !unit && (row.billable != null || row.onDemand != null));
  const amount = (value, fieldUnit) => value == null ? 'Not reported'
    : ddNumber_(value) + (mixed && value !== 0
      ? ` ${ddHybridQuantityUnit_(fieldUnit, value) || '(unit needs checking)'}` : '');
  return {
    PRODUCT: row.name, COMMIT: row.conflict ? 'Needs check' : amount(row.committed, commitUnit),
    BILLABLE: row.conflict ? 'Needs check' : amount(row.billable, unit),
    METERED: row.meterStatus === 'partial' ? 'Incomplete data' : amount(row.metered, 'bytes'),
    OD: row.conflict ? 'Needs check' : row.onDemand === 0 ? '0' : amount(row.onDemand, unit),
    UNIT: mixed ? 'Mixed units' : units[0] || 'Needs check',
    highlight: coveredMonth && !row.conflict && row.onDemand > 0,
  };
}

function ddHybridFill_(deck, layout, values, stacks = []) {
  const slide = deck.appendSlide(layout.slide);
  const slots = ddHybridSlots_(ddSlideSlots_(slide));
  return { slide, bottom: ddHybridWriteFields_(slots, values, stacks) };
}

function ddHybridRenderSummary_(deck, layout, values) {
  const slide = deck.appendSlide(layout.slide);
  const slots = ddHybridSlots_(ddSlideSlots_(slide));
  const title = slots.EXECUTIVE_HEADLINE;
  const full = title.width;
  const left = title.left;
  const plan = {};
  function place(name, top) {
    const slot = { ...slots[name], left, width: full, top };
    const entry = ddHybridMeasure_(slot, values[name]);
    plan[name] = { slot, entry };
    return entry.text ? top + entry.height : top;
  }
  const headEnd = place('EXECUTIVE_HEADLINE', title.top);
  const contentTop = headEnd + 24;
  const limit = deck.getPageHeight() - 44;
  const panelWidth = Math.min(full, 700);
  const padding = values.highlightExtra ? 14 : 0;
  const rowWidth = panelWidth - padding * 2;
  const productWidth = Math.floor(rowWidth / 2);
  const source = slots.SUMMARY_CONTEXT;
  let rowTop = contentTop + padding;
  const extraFields = values.extraRows.flatMap(({ product, amount }) => {
    const productSlot = { ...source, left: left + padding, width: productWidth, top: rowTop };
    const amountSlot = {
      ...source, left: left + padding + productWidth + 16, width: rowWidth - productWidth - 16,
      top: rowTop, bold: values.highlightExtra, font: values.highlightExtra ? 20 : source.font,
    };
    const productEntry = ddHybridMeasure_(productSlot, product);
    const amountEntry = ddHybridMeasure_(amountSlot, amount);
    rowTop += Math.max(productEntry.height, amountEntry.height) + 3;
    return [
      { slot: productSlot, entry: productEntry, color: '#18253A' },
      { slot: amountSlot, entry: amountEntry, color: values.highlightExtra ? '#A82940' : '#18253A' },
    ];
  });
  const panelBottom = extraFields.length ? rowTop - 3 + padding : contentTop;
  place('METRIC', contentTop);
  place('METRIC_LABEL', contentTop);
  const contextEnd = place('SUMMARY_CONTEXT', panelBottom + (extraFields.length && values.SUMMARY_CONTEXT ? 10 : 0));
  const focusEnd = place('FINDING_TITLE', contextEnd + (extraFields.length || values.SUMMARY_CONTEXT ? 18 : 0));
  const evidenceEnd = place('FINDING_EVIDENCE', focusEnd + (values.FINDING_TITLE ? 4 : 0));
  const actionLabelEnd = place('NEXT_CHECK_LABEL', evidenceEnd + (values.FINDING_EVIDENCE ? 18 : 0));
  if (place('NEXT_CHECK', actionLabelEnd + 4) > limit) {
    throw new Error('The executive summary does not fit its full-width layout.');
  }

  for (const element of ddSlideElements_(slide)) {
    const type = element.getPageElementType();
    if (type !== SlidesApp.PageElementType.LINE && type !== SlidesApp.PageElementType.SHAPE) continue;
    if (element.getLeft() < left - 2 || Math.min(element.getWidth(), element.getHeight()) >= 2 ||
        Math.max(element.getWidth(), element.getHeight()) < 50) continue;
    if (type === SlidesApp.PageElementType.SHAPE && element.asShape().getText().asString().trim()) continue;
    element.remove();
  }
  if (values.highlightExtra) {
    const panel = slide.insertShape(SlidesApp.ShapeType.RECTANGLE, left, contentTop, panelWidth, panelBottom - contentTop);
    panel.getFill().setSolidFill('#FCE8EC');
    panel.getBorder().setTransparent();
  }
  for (const { slot, entry, color } of extraFields) {
    const shape = slide.insertShape(source.shape).setLeft(slot.left).setWidth(slot.width);
    ddHybridWrite_(shape, slot, entry);
    shape.getText().getTextStyle().setForegroundColor(color);
  }
  for (const { slot, entry } of Object.values(plan)) {
    if (entry.text) slot.shape.setLeft(slot.left).setWidth(slot.width);
    ddHybridWrite_(slot.shape, slot, entry);
  }
}

function ddHybridWriteFields_(slots, values, stacks = []) {
  const entries = Object.fromEntries(Object.entries(values).map(([name, value]) =>
    [name, ddHybridMeasure_(slots[name], value)]));
  ddHybridStack_(entries, stacks);
  let bottom = 0;
  for (const [name, entry] of Object.entries(entries)) {
    ddHybridWrite_(slots[name].shape, slots[name], entry);
    bottom = Math.max(bottom, entry.top + entry.height);
  }
  return bottom;
}

function ddHybridMeasure_(slot, value) {
  let raw = value == null ? '' : String(value).trim();
  let font = slot.font;
  let width = slot.width - 5;
  const hourUnit = ['COMMIT', 'BILLABLE', 'OD', 'UNIT'].includes(slot.name)
    ? raw.match(/\b(host|container|device|series)-hours?$/) : null;
  const hourWidths = { host: 5.4, container: 8.0, device: 6.6, series: 6.2 };
  const unitWidth = hourUnit ? hourWidths[hourUnit[1]] - (hourUnit[0].endsWith('s') ? 0 : 0.5) : 0;
  let protectedUnit = '';
  if (hourUnit) {
    // Allow for the native Slides text insets as well as the compound unit.
    width = slot.width - 13;
    if (unitWidth * font > width) font = Math.min(font, 14);
    if (unitWidth * font <= width) protectedUnit = hourUnit[0].replace('-', '\u2011');
    raw = raw.slice(0, hourUnit.index) + (protectedUnit || hourUnit[0].replace('-', ' '));
  }
  const text = raw ? (slot.displayTemplate || slot.text).replace(slot.literal, () => raw) : '';
  const lines = [];
  const measure = value => [...value].reduce((sum, char) => {
    if (/[ilI1.,:;!|’' \u00a0]/.test(char)) return sum + 0.33;
    if (/[MW@%mw]/.test(char)) return sum + 0.87;
    if (/[A-Z0-9]/.test(char)) return sum + 0.67;
    return sum + (char.codePointAt(0) > 255 ? 0.88 : 0.57);
  }, 0) * font;
  const lineWidth = value => {
    if (!protectedUnit || !value.endsWith(protectedUnit)) return measure(value);
    const prefix = value.slice(0, -protectedUnit.length);
    return measure(prefix) + unitWidth * font;
  };
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/[ \t]+/).filter(Boolean)) {
      if (lineWidth(word) > width && !/^[\d,.]+$/.test(word)) {
        if (line) lines.push(line);
        line = '';
        for (const char of word) {
          if (line && measure(line + char) > width) {
            lines.push(line);
            line = '';
          }
          line += char;
        }
        continue;
      }
      const candidate = line ? `${line} ${word}` : word;
      if (line && lineWidth(candidate) > width) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }
  return { text: lines.join('\n'), top: slot.top, height: lines.length * font * 1.27 + 3, font };
}

function ddHybridStack_(entries, stacks) {
  for (const stack of stacks) {
    let bottom = 0;
    for (const name of stack) {
      const entry = entries[name];
      if (!entry.text) continue;
      entry.top = Math.max(entry.top, bottom);
      bottom = entry.top + entry.height + 2;
    }
  }
}

function ddHybridWrite_(shape, slot, entry) {
  if (!entry.text) {
    shape.remove();
    return;
  }
  shape.setTop(entry.top).setHeight(entry.height);
  const range = shape.getText();
  range.replaceAllText(slot.text, entry.text, true);
  range.getTextStyle().setFontFamily(slot.family).setFontSize(entry.font).setBold(slot.bold);
  if (slot.color) range.getTextStyle().setForegroundColor(slot.color);
  range.getParagraphStyle().setLineSpacing(110).setSpaceAbove(0).setSpaceBelow(0);
  if (slot.align) range.getParagraphStyle().setParagraphAlignment(slot.align);
}

function ddHybridRepeat_(deck, layout, rows, options) {
  if (!rows.length) return;
  const rowSlots = options.fields.map(name => layout.slots[name]);
  const fields = rowSlots.map(slot => {
    if (!options.emphasizeExtraUsage) return slot;
    if (slot.name === 'USAGE_VALUE') return { ...slot, width: slot.width - 12, font: 18, bold: true };
    return slot.name === 'PRODUCT' ? { ...slot, bold: false } : slot;
  });
  const top = Math.min(...fields.map(slot => slot.top));
  const rowLeft = Math.min(...rowSlots.map(slot => slot.left));
  const rowRight = options.rowRight ?? Math.max(...rowSlots.map(slot => slot.left + slot.width));
  const pages = [];
  let page = [];
  let cursor = top;
  for (const values of rows) {
    const entries = Object.fromEntries(fields.map(slot => [slot.name, ddHybridMeasure_(slot, values[slot.name])]));
    ddHybridStack_(entries, options.stacks || []);
    const height = Math.max(options.minHeight,
      ...Object.values(entries).map(entry => entry.top - top + entry.height + 6));
    if (top + height > options.limit) throw new Error(`A {{${fields[0].name}}} row exceeds the available space.`);
    if (cursor + height > options.limit) {
      pages.push(page);
      page = [];
      cursor = top;
    }
    page.push({ values, entries, top: cursor, height });
    cursor += height;
  }
  pages.push(page);
  if (pages.length > 1) {
    const previous = pages[pages.length - 2];
    const last = pages[pages.length - 1];
    let lastHeight = last.reduce((height, row) => height + row.height, 0);
    while (previous.length > last.length + 1) {
      const candidate = previous[previous.length - 1];
      if (top + lastHeight + candidate.height > options.limit) break;
      last.unshift(previous.pop());
      lastHeight += candidate.height;
    }
    let nextTop = top;
    for (const row of last) {
      row.top = nextTop;
      nextTop += row.height;
    }
  }

  pages.forEach((pageRows, index) => {
    const slide = deck.appendSlide(layout.slide);
    const slots = ddHybridSlots_(ddSlideSlots_(slide));
    if (options.highlightExtra) {
      const headers = {
        'Billing dimension': 'Product or feature', 'Recorded commitment': 'Committed\namount',
        Billable: 'Counted for\nbilling', Metered: 'Measured\nusage', 'On-demand': 'Extra usage',
      };
      for (const element of ddSlideElements_(slide)) {
        if (element.getPageElementType() !== SlidesApp.PageElementType.SHAPE) continue;
        const shape = element.asShape();
        const range = shape.getText();
        const raw = range.asString().trimEnd();
        const text = headers[raw.replace(/\s+/g, ' ')];
        if (text) {
          range.replaceAllText(raw, text, true);
          if (text.includes('\n')) shape.setTop(slots.MONTH_YEAR.top + 28).setHeight(38);
        }
      }
    }
    const replaced = new Set([...rowSlots.map(slot => slot.sourceName || slot.name), ...(options.omit || [])]);
    for (const name of replaced) slots[name].shape.remove();
    if (options.dividers) {
      for (const line of slide.getLines()) {
        if (line.getTop() > top && line.getWidth() > deck.getPageWidth() / 2 && line.getHeight() < 2) line.remove();
      }
    }
    for (const row of pageRows) {
      const background = options.rowBackground?.(row.values);
      if (background) {
        const cell = slide.insertShape(SlidesApp.ShapeType.RECTANGLE, background.left, row.top - 3, background.width, row.height - 3);
        cell.getFill().setSolidFill(background.color);
        cell.getBorder().setTransparent();
      }
      if (options.emphasizeExtraUsage || (options.highlightExtra && row.values.highlight)) {
        const left = options.emphasizeExtraUsage ? slots.USAGE_VALUE.left
          : (slots.METERED.left + slots.METERED.width + slots.OD.left) / 2;
        const right = options.emphasizeExtraUsage ? rowRight
          : (slots.OD.left + slots.OD.width + slots.UNIT.left) / 2;
        const cell = slide.insertShape(SlidesApp.ShapeType.RECTANGLE, left, row.top - 2, right - left, row.height);
        cell.getFill().setSolidFill('#FCE8EC');
        cell.getBorder().setTransparent();
      }
      for (const slot of fields) {
        const entry = row.entries[slot.name];
        if (!entry.text) continue;
        const shape = slide.insertShape(slot.shape).setLeft(slot.left).setWidth(slot.width);
        const entryTop = options.emphasizeExtraUsage ? row.top + (row.height - entry.height) / 2 - 2
          : row.top + entry.top - top;
        ddHybridWrite_(shape, slot, { ...entry, top: entryTop });
        if (options.emphasizeExtraUsage && slot.name === 'USAGE_VALUE') {
          shape.getText().getTextStyle().setForegroundColor('#A82940');
        } else if (slot.name === 'OD') {
          shape.getText().getTextStyle().setForegroundColor('#18253A');
        } else if (['EVIDENCE', 'ON_DEMAND_DETAIL'].includes(slot.name)) {
          const highlight = row.values.onDemand > 0 || row.values.highlight;
          shape.getText().getTextStyle().setForegroundColor(highlight ? '#A82940' : '#49566B');
        }
      }
      if (options.dividers) {
        ddHybridLine_(slide, rowLeft, row.top + row.height - 2, rowRight, row.top + row.height - 2, '#D8DEE8');
      }
    }
    const header = options.header(index, pages.length, pageRows);
    if (options.footerAfter) {
      const slot = slots[options.footerAfter];
      const note = ddHybridMeasure_(slot, header[options.footerAfter]);
      const footerTop = note.top + note.height + 6;
      for (const name of ['SOURCE_NOTE', 'PAGE_OF_TOTAL']) {
        slots[name].top = Math.max(slots[name].top, footerTop);
      }
    }
    if (options.decorate) options.decorate(slide, slots, pageRows);
    ddHybridWriteFields_(slots, header);
  });
}

function ddHybridChart_(slide, slots, rows, plot, axis, maximum, exact) {
  const reference = plot.left + plot.width * 100 / maximum;
  const offset = plot.top - slots.PRODUCT.top;
  const labelLeft = plot.left + plot.width + 8;
  const labelWidth = slots.SOURCE_NOTE.left + slots.SOURCE_NOTE.width - labelLeft;
  if (!exact && labelWidth < 80) throw new Error('The chart needs 80 points to the right for percentage labels.');
  const referenceLabel = slots.COMMITMENT_LABEL.shape;
  if (!exact) referenceLabel.setLeft(reference - referenceLabel.getWidth() / 2);
  for (const row of rows) {
    const { ratio, onDemand } = row.values;
    const top = row.top + offset;
    const color = onDemand > 0 ? '#A82940' : '#28577A';
    if (exact) {
      ddHybridChartLabel_(slide, `${ddPercent_(ratio)} of the committed amount`, plot.left, top,
        plot.width, 16, color);
      continue;
    }
    const width = plot.width * ratio / maximum;
    if (width > 0.25) {
      const bar = slide.insertShape(SlidesApp.ShapeType.RECTANGLE, plot.left, top, width, plot.height);
      bar.getFill().setSolidFill(color);
      bar.getBorder().setTransparent();
    }
    ddHybridChartLabel_(slide, ddPercent_(ratio), labelLeft, top - 4, labelWidth, 16, color);
  }
  if (exact) return;
  ddHybridLine_(slide, axis.left, axis.top, axis.left + axis.width, axis.top, '#D8DEE8');
  const guide = ddHybridLine_(slide, reference, slots.COMMITMENT_LABEL.top + 24, reference, axis.top, '#49566B');
  guide.setDashStyle(SlidesApp.DashStyle.DASH);
  const ticks = [...new Set([0, 50, 100, maximum])];
  for (const tick of ticks) {
    const x = plot.left + plot.width * tick / maximum;
    ddHybridLine_(slide, x, axis.top, x, axis.top + 5, '#D8DEE8');
    ddHybridChartLabel_(slide, `${tick}%`, x - 35, axis.top + 6, 70, 14, '#49566B');
  }
}

function ddHybridChartLabel_(slide, text, left, top, width, size, color) {
  const range = slide.insertTextBox(text, left, top, width, size * 1.4).getText();
  range.getTextStyle().setFontFamily('Plus Jakarta Sans').setFontSize(size).setForegroundColor(color);
  range.getParagraphStyle().setParagraphAlignment(SlidesApp.ParagraphAlignment.CENTER);
}

function ddHybridLine_(slide, x1, y1, x2, y2, color) {
  const line = slide.insertLine(SlidesApp.LineCategory.STRAIGHT, x1, y1, x2, y2);
  line.getLineFill().setSolidFill(color);
  line.setWeight(0.8);
  return line;
}
