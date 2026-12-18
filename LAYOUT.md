# Monthly Datadog review layout

Build the next deck from the questions a customer needs to answer in a monthly review. Use a restrained editorial layout for IT leadership and operations, with a clear first page, focused evidence, and an appendix for exact lookup. The design uses the Berca and Datadog identities on a new page grid. Layout selection follows the evidence for the month.

[FRAMEWORK.md](FRAMEWORK.md) governs slide order and when a page is needed. [COPYWRITING.md](COPYWRITING.md) governs titles, findings, and action copy. [DESIGN.md](DESIGN.md) governs scope, billing semantics, typography, and color. This is the proposed layout for the next deck.

For the next revision, keep the 960 × 540 pt canvas, the branded cover and Thank you artwork, and the Berca edge stripe on content slides. Apply the customer-readable typography and data palette in DESIGN.md. Use the composition rules below to lay out each content slide from its current text and data.

## Research applied to layout

| Source | Layout decision |
| --- | --- |
| Datadog partner usage views separate customer, product, and detailed consumption. Dynatrace Usage Summary gives each capability its own unit. | Show the customer and month first. Use a focused chart when dimensions share a comparison basis. Put complete, mixed-unit detail in a table. [Datadog Partner Plan & Usage](https://docs.datadoghq.com/account_management/plan_and_usage/partner_experience/) · [Dynatrace Subscription Overview](https://docs.dynatrace.com/docs/manage/account-management/license-subscription/subscription-overview-dps) |
| Storytelling with Data puts the takeaway near the evidence that supports it. | Give every main page one question and one focal point. Put the conclusion above the supporting comparison or notes. [Storytelling with Data](https://www.storytellingwithdata.com/blog/dont-hide-the-crucial-findings) |
| Datawrapper starts bars at zero. Splunk’s license usage report documents coverage gaps in its daily series. | Anchor bars at zero, label the reference directly, and break a time series at missing periods. Choose a table when extreme values or mixed units make lengths unhelpful. [Datawrapper on bar chart baselines](https://www.datawrapper.de/docs/why-our-column-and-bar-charts-start-at-zero) · [Splunk License Usage](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/9.4/license-usage-report-view/about-the-splunk-enterprise-license-usage-report-view) |
| Microsoft advises readable type, contrast, and logical reading order for slides. | Give narrative text space and use labeled visual status. Check the reading order and both Slides and exported PDF. [PowerPoint accessibility guidance](https://support.microsoft.com/en-us/accessibility/powerpoint/make-your-powerpoint-presentations-accessible-to-people-with-disabilities) · [W3C text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) |

## Assemble the deck by decision

| Page | Include when | Composition |
| --- | --- | --- |
| Cover | Every report. | Give the report title, customer, and reporting month clear hierarchy. Place both approved brand marks here. |
| Executive summary | Every report. It is the first content page. | Use a single column. Put the month and extra-usage outcome in the headline. Give each affected item a line with its quantity and unit, then place the commitment status and one next check below it. |
| Usage snapshot | Usable usage data is available. | Put the Datadog billing window in WIB (GMT+7) and the usage-basis definitions above the first table. Show a few product or feature names with plain units and usage-basis labels. |
| Evidence | A chart or exact comparison explains a finding beyond what fits on the summary. | Put one horizontal comparison, a before-and-after pair, or one time series in the main area. Keep interpretation and any qualification near the evidence. Select the decision-relevant dimensions. |
| Reported extra usage | Datadog reported a positive extra-usage amount. | Follow the commitment charts, or the snapshot when there is no chart. Emphasize the right-aligned extra-usage quantities with pale red cells, bold burgundy type, and a right inset for the verified full month. Keep product names and units neutral. Repeat headers and source on continuation slides. |
| Where to investigate | The report has investigated extra usage to review. | Follow the reported amounts. Put likely contributors first, followed by rows with a concrete hourly observation and then the remaining checks. Align the finding and next check to the left in the widest column. Set the finding in bold on a separate line above the check. Use a pale blue cell for an hourly observation. Allow both lines to wrap, paginate before the source line, and repeat headers on continuation slides. |
| Follow-up | Several actions, an explicit decision, or a carryover item need discussion. | Use aligned text rows for priority, next action, ownership, and timing where applicable. Fit a single short action on the summary or its evidence page. |
| Usage detail | Every report with usable data. | A full-width “Usage by product and feature” table with the complete dimension inventory. Add a short reading cue above the table. Use a pale red cell fill behind verified positive extra usage. Repeat readable column labels and the applicable cue on continuation pages. |
| Reporting basis | Always document the basis. | Put the Datadog billing window in Jakarta time in a visible appendix block. Use `WIB (GMT+7)` at first timed use. Give material coverage limitations or conversion rules a separate page when the block and table cannot both fit. |
| Thank you | Last page of every report. | Give the closing text its own space. Include an approved contact or the next confirmed review date when useful. |

**Quiet month.** Use the cover, executive summary, usage snapshot when data is usable, appendix, and Thank you slide. The summary states what the available evidence covers.

**One issue.** Put the issue and action on the summary if the evidence is brief. Add one evidence page if operators need the comparison or breakdown.

**Several issues.** Surface up to three priorities on the summary. Group related evidence on a page only when it answers the same question. Use the follow-up page to record ownership. Carry the rest into the appendix.

**Material data gap.** Place the scope limitation beside the affected headline or quantity. Use text or a table to show observed coverage and the next check. Preserve missing periods as gaps when the remainder of a comparable series is useful.

## Canvas and hierarchy

Use a 16:9 canvas at **960 × 540 pt**. Start with **64 pt** side margins, leaving 832 pt for 12 columns and 12 pt gutters. Reserve at least 44 pt at the bottom of content slides. Start the title near y = 48–54 pt. Set its height from the wrapped text and reserve the subtitle or period only when present. Start the first content block about 20–24 pt below the last populated header element. Use roughly seven columns for evidence and five for interpretation when both blocks fit well side by side. Give text-led pages and tables the full content width.

Give the headline, comparison, or action the strongest visual weight according to the page’s question. Apply the typography and color roles in [DESIGN.md](DESIGN.md). Use flat surfaces, whitespace, and rules to group content. Place both brand marks on the cover and keep text and data elements editable in Slides. Treat the lower margin as whitespace unless a source or multi-page reference belongs there. Use a rule only where it groups meaningful content.

### Summary and line placement

1. Measure a single reading column with the headline, extra-usage amounts or an evidence caveat, relevant commitment examples, and one next check. Place each section label with its text.
2. Show up to four named extra-usage items and two commitment examples. Align names and quantities in two columns inside the summary's first evidence block. Measure from the taller cell and add padding around the block. Use a pale red background only for verified extra usage and make the quantities bold. Keep notes about coverage outside the block. Use the details section for further quantities. Keep a visible gap before the commitment examples and “Next check”.
3. Use spacing to separate the summary groups. Leave the Berca edge stripe as part of the branding. The current master retains the optional metric placeholders for compatibility and the summary renderer clears them.
4. Derive row rules, table fills, chart axes, and source placement from populated blocks. Replace imported fixed summary and row rules in the generated copy when they would sit at stale coordinates. Keep at least 8 pt between text and a divider. Keep source lines out of the text or cell area.

## Responsive behavior

The deck adapts to the amount and shape of the data on a fixed 16:9 canvas. Select a composition, fit its content, and add pages as needed.

| Input | Layout response |
| --- | --- |
| Zero, one, or several findings | Show the verified extra-usage result in each case. List the relevant amounts on the summary, then use evidence or follow-up pages for the supporting detail. |
| Long customer name, product name, or heading | Wrap at word boundaries. Reserve the title’s height before placing evidence. Use the full-width variant when the two-column layout would crowd either side. Shorten only narrative copy whose meaning fits in fewer words. |
| Long exact numeric values or mixed units | Keep each number together and place an hour compound on its own line when needed. Account for native text insets when checking fit. Use the approved 14 pt minimum if the compound needs it. If the cell still cannot fit the compound, wrap at a word boundary using the spelled-out words. Preserve exact values in the appendix. |
| Large inventory or dense action table | Plan the table header, reading cue, state notes, reporting window, and source before placing rows. Size each row from the tallest wrapped cell plus equal insets. Place the whole row on one page. Continue with the same column widths, headers, sort order, and month. Balance eligible rows across the final pages. |
| Very high utilization | Extend the axis to a readable bound and retain a marked 100% reference. If the outlier makes other bars hard to compare, use a separately labeled exact-value callout or table row. |
| Partial evidence, missing months, or one comparable period | Place material qualifications beside the affected number or headline. Use a factual snapshot for a single month, a comparison for two comparable months, and a gap in a series for missing observations. |

Fit content in this order. Start with the role's default type size and fit the text by wrapping. Give the content a wider layout or replace the two-column arrangement with a single column. Paginate a table or separate a secondary finding when the page fills. Use the documented font range only for a small remaining fit problem. Put essential definitions and numeric context in the measured layout. Size a chart tick from its longest formatted value and the native text-box insets so the `%` sign stays with the number.

## Where the layout is implemented

Use a hybrid approach. The **Google Slides master** defines the grid, fonts, color, logos, and editable archetypes. Keep semantic placeholders and identify the bounds for wide, two-column, and continuation layouts. The owner can revise the visual system in the master.

**Apps Script** reads the normalized report content, selects and copies a compatible layout, and places the editable objects at the measured anchor positions. It determines page breaks, row heights, chart scales, and page references for sections that span pages. Keep these decisions in the renderer and use the typography and palette in DESIGN.md as its style contract. [Apps Script Presentation](https://developers.google.com/apps-script/reference/slides/presentation)

Estimate text fit using the configured size and measured slot widths, with space reserved for wrapping. Validate the fit in generated Slides and PDF on representative cases. Google can reset autofit when changes affect text fitting, so the renderer owns the wrapping and overflow decisions. [Apps Script Autofit](https://developers.google.com/apps-script/reference/slides/autofit)

### Placeholders in the hybrid master

The [current editable PowerPoint master](output/Berca_Datadog_Usage_Review_Apps_Script_Template_v3.pptx) contains one slide for each role and retains all 44 editable placeholders. The first row on each repeatable slide is the row prototype. The renderer reads its coordinates before copying it and fills one set of fields per data row. The summary has no fixed dividers in the master. The detail slide uses `{{MONTH_YEAR}}` for the period and reading cue and `{{REPORTING_BASIS}}` for the Datadog window in WIB and the relevant notes.

| Role | Identifying token | Other editable fields |
| --- | --- | --- |
| Cover | `{{CUSTOMER_NAME}}` | `{{MONTH_YEAR}}` |
| Summary | `{{EXECUTIVE_HEADLINE}}` | `{{METRIC}}`, `{{METRIC_LABEL}}`, `{{SUMMARY_CONTEXT}}`, `{{FINDING_TITLE}}`, `{{FINDING_EVIDENCE}}`, `{{NEXT_CHECK_LABEL}}`, `{{NEXT_CHECK}}` |
| Usage snapshot | `{{SNAPSHOT_HEADLINE}}` | `{{SNAPSHOT_CONTEXT}}`, `{{MONTH_YEAR}}`, `{{SOURCE_NOTE}}`. Row fields are `{{PRODUCT}}`, `{{USAGE_BASIS}}`, and `{{USAGE_VALUE}}`. |
| Commitment evidence | `{{QUOTA_HEADLINE}}` | `{{COMPARISON_CONTEXT}}`, `{{COMMITMENT_LABEL}}`, `{{AXIS}}`, `{{SOURCE_NOTE}}`. Row fields are `{{PRODUCT}}`, `{{COMPARED_VALUES}}`, `{{ON_DEMAND_DETAIL}}`, and `{{PLOT}}`. |
| Follow-up | `{{ACTION_HEADLINE}}` | `{{FINDING}}`, `{{EVIDENCE}}`, `{{ACTION}}`, `{{OWNER}}`, `{{TIMING}}` |
| Usage detail | `{{DETAIL_HEADLINE}}` | `{{MONTH_YEAR}}`, `{{REPORTING_BASIS}}`, `{{SOURCE_NOTE}}`, `{{PAGE_OF_TOTAL}}`. Row fields are `{{PRODUCT}}`, `{{COMMIT}}`, `{{BILLABLE}}`, `{{METERED}}`, `{{OD}}`, and `{{UNIT}}`. |
| Thank you | `{{CONTACT}}` | Optional contact text in the final report. Set `DD_REPORT_CONTACT` in Script Properties and separate the name, title, and email with literal `\n` when entering them on one line. Keep the identifying token in the master even when a report has no approved contact. |

Use `{{PLOT}}` for the position and dimensions of a bar row. Use `{{AXIS}}` for the shared scale's baseline and width. Draw the ticks and 100% line from the chosen scale, then clear the bar and axis tokens. Use `{{OD}}` for the source-reported on-demand quantity. Apply burgundy only where a verified finding warrants emphasis. Populate `{{PAGE_OF_TOTAL}}` for a multi-page appendix. Remove empty optional text from the report copy.

After conversion to Google Slides, use [inspectDatadogReportTemplate](apps-script/template-check.gs) with the new master ID to check the roles, tokens, and row bounds. Both the inspector and the [report generator](apps-script/datadog-report.gs) recognize the hybrid and legacy masters. The hybrid renderer reapplies the design fonts, sizes, and weights to filled text boxes. It estimates line fit, copies editable rows, and paginates by the space above the footer or axis. It shares the chart scale across comparison pages and shows exact percentages without bars for dimensions above 200% of commitment. Verify a generated Slides and PDF pair in the intended Google account before report distribution.

## Charts and tables

- **Commitment comparison.** Start a horizontal bar at zero. Place the ratio in a dedicated column to the right of the plot and mark 100% of recorded commitment as a reference. Reserve enough width in the tick boxes to keep `100%` and `120%` on one line in Google Slides. When observed utilization exceeds 100%, extend the axis to a readable bound and keep the 100% reference visible. If a large outlier compresses other bars, surface the outlier as an exact-value callout or a table row and label the scale used for the remaining chart. Use a common axis when bars are meant to be compared across pages.
- **Change over time.** Use a two-period comparison for two comparable closed periods. Use a line when at least three comparable observations clarify a pattern. Mark missing periods with gaps. Show months, metric and unit, and label the endpoints or the point that supports the headline. Use one unit per scale.
- **Extra usage and other statuses.** Show the source-reported quantity separately from the commitment marker. Fill a cell pale red only when its extra-usage amount is verified and positive. Draw fill to the measured cell boundaries behind the text and keep the number in dark ink. Repeat the shading cue where a reader can see it before scanning rows. Keep explicit zero, incomplete data, and unverified data visually distinct with words.
- **Detail table.** Use “Product or feature”, “Committed amount”, “Counted for billing”, “Measured usage”, “Extra usage”, and “Unit” where a shared unit is unambiguous. Set widths from wrapped headers, the longest product names, and formatted values. Right-align quantities and left-align labels and states. For mixed units, put each unit beside its own quantity. Place the definitions and the source basis near the table instead of relying on distant footer notes.
- **Pagination.** Measure the wrapped row before placing it. Keep each row on one page, repeat headers, continue the sort order, and balance the last pages where possible. Use page breaks to retain readable text. Preserve room for a meaningful qualification beneath the table. Keep detail text searchable and editable.

## Checks for the next deck

- Render the cover, summary, and Thank you slide for a quiet month, one confirmed on-demand finding, several distinct findings, and a material coverage gap. Check that the cover identifies the review and that the summary makes the most important action apparent.
- Exercise a very long customer name, a long dimension label, a ten-digit quantity, a scope with only metered usage, a ratio beyond 100%, a partial time series, and an appendix spanning multiple pages.
- Inspect native Slides and PDF at normal viewing size. Check short and long summary layouts for line alignment, intentional gaps, readable type, and no text or rule intersecting another element. Check red cell fills, labels, axes, table headers, exact values, units, and page numbers. Verify chart and table cues in grayscale.
- Confirm the opening takeaway and recommendations against COPYWRITING.md. Export the reviewed PDF from the final editable deck.
