function inspectDatadogReportTemplate() {
  const reference = (PropertiesService.getScriptProperties()
    .getProperty('DD_SLIDES_TEMPLATE_ID') || '').trim();
  const templateId = reference.match(/^https:\/\/docs\.google\.com\/presentation\/d\/([\w-]+)/)?.[1]
    ?? reference;
  if (!/^[\w-]+$/.test(templateId)) {
    throw new Error('Set DD_SLIDES_TEMPLATE_ID to the master Google Slides URL or ID.');
  }
  const deck = SlidesApp.openById(templateId);
  const legacyRoles = {
    CUSTOMER_NAME: 'cover',
    EXECUTIVE_HEADLINE: 'summary',
    CAPACITY_HEADLINE: 'capacity',
    QUOTA_HEADLINE: 'quota',
    COMPACT_HEADLINE: 'compact',
    TREND_HEADLINE: 'trend',
    ACTION_HEADLINE: 'actions',
    PAGE_OF_TOTAL: 'details',
    TOPIC: 'reporting_basis',
  };
  const legacyRowSlots = new Set([
    'PRODUCT', 'USED', 'COMMIT', 'BAR / UTILIZATION', 'STATUS', 'FINDING',
    'EVIDENCE', 'ACTION', 'UNIT', 'METERED', 'BILLABLE', 'ON_DEMAND', 'TOPIC',
    'INTERPRETATION',
  ]);
  const hybridLayouts = {
    CUSTOMER_NAME: ['cover', 'MONTH_YEAR'],
    EXECUTIVE_HEADLINE: ['summary', 'METRIC', 'METRIC_LABEL', 'SUMMARY_CONTEXT',
      'FINDING_TITLE', 'FINDING_EVIDENCE', 'NEXT_CHECK_LABEL', 'NEXT_CHECK'],
    SNAPSHOT_HEADLINE: ['snapshot', 'SNAPSHOT_CONTEXT', 'MONTH_YEAR', 'PRODUCT',
      'USAGE_BASIS', 'USAGE_VALUE', 'SOURCE_NOTE'],
    QUOTA_HEADLINE: ['evidence', 'COMPARISON_CONTEXT', 'COMMITMENT_LABEL', 'PRODUCT',
      'COMPARED_VALUES', 'ON_DEMAND_DETAIL', 'PLOT', 'AXIS', 'SOURCE_NOTE'],
    ACTION_HEADLINE: ['actions', 'FINDING', 'EVIDENCE', 'ACTION', 'OWNER', 'TIMING'],
    DETAIL_HEADLINE: ['details', 'MONTH_YEAR', 'PRODUCT', 'COMMIT', 'BILLABLE',
      'METERED', 'OD', 'UNIT', 'REPORTING_BASIS', 'SOURCE_NOTE', 'PAGE_OF_TOTAL'],
    CONTACT: ['closing'],
  };
  const hybridRowSlots = new Set([
    'PRODUCT', 'USAGE_BASIS', 'USAGE_VALUE', 'COMPARED_VALUES', 'ON_DEMAND_DETAIL',
    'PLOT', 'AXIS', 'FINDING', 'EVIDENCE', 'ACTION', 'OWNER', 'TIMING', 'COMMIT',
    'BILLABLE', 'METERED', 'OD', 'UNIT', 'REPORTING_BASIS',
  ]);
  const round = value => Math.round(value * 10) / 10;

  function findTokens(elements, matches) {
    for (const element of elements) {
      const type = element.getPageElementType();
      if (type === SlidesApp.PageElementType.GROUP) {
        findTokens(element.asGroup().getChildren(), matches);
        continue;
      }
      if (type !== SlidesApp.PageElementType.SHAPE) continue;

      const shape = element.asShape();
      const range = shape.getText();
      for (const match of range.asString().matchAll(/\{\{\s*([A-Z_ /]+?)\s*\}\}/g)) {
        matches.push({ token: match[1].trim(), element, range });
      }
    }
  }

  const layoutMatches = deck.getSlides().map(slide => {
    const matches = [];
    findTokens(slide.getPageElements(), matches);
    return matches;
  });
  const hybrid = layoutMatches.some(matches => matches.some(({ token }) =>
    token === 'SNAPSHOT_HEADLINE' || token === 'DETAIL_HEADLINE' || token === 'CONTACT'));
  const roleByAnchor = hybrid
    ? Object.fromEntries(Object.entries(hybridLayouts).map(([anchor, [role]]) => [anchor, role]))
    : legacyRoles;
  const rowSlots = hybrid ? hybridRowSlots : legacyRowSlots;
  const required = hybrid
    ? Object.values(roleByAnchor)
    : ['cover', 'summary', 'actions', 'details', 'reporting_basis'];

  const slides = layoutMatches.map((matches, index) => {
    const tokens = matches.map(match => match.token);
    const anchors = tokens.filter(token => Object.prototype.hasOwnProperty.call(roleByAnchor, token));
    const result = {
      slide: index + 1,
      roles: anchors.map(token => roleByAnchor[token]),
      tokens: [...new Set(tokens)].sort(),
      row_slots: matches.filter(({ token }) => rowSlots.has(token))
        .map(({ token, element, range }) => ({
          token,
          left: round(element.getLeft()),
          top: round(element.getTop()),
          width: round(element.getWidth()),
          height: round(element.getHeight()),
          font: range.getTextStyle().getFontSize(),
        })),
    };
    if (hybrid) {
      result.missing_required_tokens = [...new Set(anchors.flatMap(anchor =>
        hybridLayouts[anchor].slice(1).filter(token => !tokens.includes(token))))];
      result.duplicate_tokens = [...new Set(tokens.filter((token, i) => tokens.indexOf(token) !== i))];
    }
    return result;
  });
  const roles = slides.flatMap(slide => slide.roles);
  const result = {
    page_width_pt: deck.getPageWidth(),
    page_height_pt: deck.getPageHeight(),
    missing_required_layouts: required.filter(role => !roles.includes(role)),
    duplicate_layouts: [...new Set(roles.filter((role, i) => roles.indexOf(role) !== i))],
    slides,
  };
  if (hybrid) result.template_version = 'hybrid';

  console.log(JSON.stringify(result));
  return result;
}
