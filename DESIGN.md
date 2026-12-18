# Monthly Datadog Usage Review

The customer should leave the review knowing what they used, which usage needs attention, and who should take the next action. The first content slide should answer those questions on its own. The rest of the deck provides evidence for the discussion.

[PRD.md](PRD.md) defines product scope. [FRAMEWORK.md](FRAMEWORK.md) defines the proposed presentation structure and criteria for adding slides. This document governs reporting scope, metric interpretation, typography, color, and review criteria. [COPYWRITING.md](COPYWRITING.md) defines report copy and [LAYOUT.md](LAYOUT.md) defines the proposed page composition and responsive behavior. [Discovery](docs/discovery.md) records API evidence, implementation status, and reconciliation results.

## Audience and scope

- Write in plain English for customer decision makers and people who use Datadog in their work. Assume familiarity with their own systems and limited familiarity with how Datadog counts usage. Lead with the outcome and next decision. Give operators the product, unit, period, and evidence underneath. The review must make sense as a standalone PDF.
- Report one customer billing account and one closed Datadog billing month per deck. Introduce the customer and the month on the cover. Present applicable timestamps in Jakarta time and retain the Datadog source boundaries.
- Cover product usage, recorded commitments, confirmed on-demand usage, relevant adoption questions, and next actions. Interpret adoption from evidence about use cases or feature activity when available. Low utilization alone supports a conversation about expected usage.
- Keep the deck focused on usage quantities and operational actions. Commercial values, contract economics, internal notes, customer health scores, renewal forecasts, and estimates of business impact belong outside this review. Review the editable deck before distribution and export the PDF from that reviewed version.

## Reporting period in Jakarta time

- Use `Asia/Jakarta` for customer-facing times and local scheduling. Write `WIB (GMT+7)` at the first timed window or next-review appointment. Use the month name on the cover and plain month labels elsewhere when a timestamp would add no meaning. [IANA time zone data](https://data.iana.org/time-zones/tzdb/asia)
- Billable Summary and Usage Summary accept source month parameters in UTC, which is GMT+0 for this offset comparison. Keep the original month parameters and account totals. Convert only the boundaries shown to the customer. For October 2026, the source window is `2026-10-01T00:00:00Z` through but excluding `2026-11-01T00:00:00Z`. Display it as “1 Oct 2026, 07:00 to just before 1 Nov 2026, 07:00 WIB (GMT+7)”. This is the Datadog billing window displayed in Jakarta time. [Billable Summary API](https://docs.datadoghq.com/api/latest/usage-metering/get-billable-usage-across-your-account/) · [Usage Summary API](https://docs.datadoghq.com/api/latest/usage-metering/get-usage-across-your-account/)
- Keep the converted window beside the reporting-basis explanation, and near any chart where the exact time changes how it is interpreted. When referring to the source clock is useful, write “Datadog uses UTC (GMT+0). Jakarta is seven hours ahead.” Keep any future local-midnight calculation separate until source data and a comparable billing methodology have been verified.

## Vendor research and design decisions

Context7 was used to locate Datadog, Dynatrace, and New Relic documentation. These sources describe public product workflows and customer-success practices. The Berca slide sequence and thresholds are project design decisions.

| Source | Documented practice | Berca design decision |
| --- | --- | --- |
| Datadog | Partner Plan & Usage offers account and product views. Usage Details exposes different usage views. Product allotments and hourly or monthly billing rules affect on-demand. | Lead with one selected account. Keep metered, billable, committed, and on-demand quantities explicit. Use the reported on-demand field to confirm an event. [Partner Plan & Usage](https://docs.datadoghq.com/account_management/plan_and_usage/partner_experience/) · [Usage Details](https://docs.datadoghq.com/account_management/plan_and_usage/usage_details/) · [Product Allotments](https://docs.datadoghq.com/account_management/billing/product_allotments/) |
| Dynatrace | Subscription Usage Summary shows consumption by capability in its own unit. Lens uses activity and feature signals to assess adoption. | Keep billing dimensions and units visible. Discuss adoption separately from capacity utilization when the data supports it. [Subscription Overview](https://docs.dynatrace.com/docs/manage/account-management/license-subscription/subscription-overview-dps) · [Lens](https://docs.dynatrace.com/docs/manage/account-management/lens) |
| New Relic | Usage Summary provides a period overview and drill-down by account, data source, or capability. Its documentation qualifies usage figures used for monitoring as approximate. | Lead with the monthly view. Add a source breakdown when it explains a finding. Label the source basis so the reader knows which quantities reflect billable usage. [Usage UI](https://docs.newrelic.com/docs/accounts/accounts-billing/new-relic-one-pricing-billing/usage-ui/) · [Query and alert on usage](https://docs.newrelic.com/docs/accounts/accounts-billing/new-relic-one-pricing-billing/usage-queries-alerts/) |
| Splunk Enterprise | License Usage reports show quota status, daily time series, average and peak volume, and breakdowns such as source or index. The documentation calls out gaps in daily records. | Include peaks when the time series and billing rule make them relevant. Label gaps and distinguish daily peaks from period totals. [License Usage report](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/9.4/license-usage-report-view/about-the-splunk-enterprise-license-usage-report-view) |
| GitLab Customer Success | Public business-review guidance calls for agreed takeaways and follow-up. The CSM handbook links adoption plans to milestones and accountable roles. | End the main narrative with actionable follow-up and propose an owner when ownership is unconfirmed. Keep the monthly review grounded in usage evidence. [Executive Business Reviews](https://handbook.gitlab.com/handbook/customer-experience/csm/ebr/) · [CSM Handbook](https://handbook.gitlab.com/handbook/customer-experience/csm/) |

## Metric and finding rules

| Evidence | Interpretation and presentation |
| --- | --- |
| Billable usage | Use “Counted for billing” for the source-reported eligible quantity. Explain that the figure shows usage, with prices and invoiced charges outside the report. Count a verified positive dimension once at the reported account scope. |
| Metered usage | Use “Measured usage” for the volume Datadog observed, such as data ingested. Label the unit and source. Keep the metered and billable quantities separate. The same activity can appear on both bases. |
| Commitment and allotment | Use “Committed amount” for the quantity Datadog records as committed under the plan. Explain that included usage may also reflect allowances from related products. Use “included usage” for a displayed quantity only when the applicable commitment and allotments are known. |
| Utilization | Use billable usage divided by recorded commitment only when dimension, unit, aggregation, period, and account scope are compatible and commitment is positive. When usage is measured in host-hours and commitment in hosts, show both units and mark the comparison unverified until the billing rule is established. |
| Confirmed on-demand | Use “Extra usage” for the quantity Datadog reports as on-demand beyond the plan's included usage for that product or feature. A ratio at or above 100% supports a capacity review. Confirm extra usage from its own source field. [Datadog Product Allotments](https://docs.datadoghq.com/account_management/billing/product_allotments/) |
| Data state | Display `0` for a reported zero, `Not reported` for an absent source value, `Incomplete data` for partial coverage, `Unavailable` for a source that cannot be accessed, and `Needs check` for a conflict or an unverified value or comparison. Use `No commitment recorded` only with explicit evidence. Keep incomplete quantities out of definitive totals and findings. |

Prioritize evidence gaps that block a decision, then confirmed on-demand with an action, capacity concerns, and adoption checks. Within a category, rank by verified impact or urgency. Rank quantities together only when their units are comparable. An unfamiliar billing dimension can appear in the appendix with verified source values while its comparison remains unverified. Give one primary finding per dimension and show supporting status when it adds context.

Use the current generator's defaults of **90% or more** for capacity review and **above 0% and below 50%** for a low-usage check, applied only to verified comparisons. These are Berca review cues. State any approved override with its basis. One low month supports a check of rollout and expected demand. A claim of recurring low usage requires comparable history.

The opening reports the source-confirmed extra-usage outcome for the billing month. A full-month zero claim requires an explicit zero on every reviewed Billable Summary row and no conflicts. A row added solely from Usage Summary has no bearing on that claim. If coverage is partial, mark any visible extra amounts as partial. A commitment example describes only its own product or feature. At or above 100% of commitment, show the source-reported extra-usage state separately from the ratio.

The “Reported extra usage” page lists positive amounts from Billable Summary, including billing measures such as APM Enterprise, infrastructure hosts, and network devices whose commitment and usage units differ. Preserve the source quantity and use a readable name for its unit. Label a missing unit or partial billing window explicitly. Omit zero, missing, and conflicting amounts from this page. Leave all ratios and bars on the commitment charts.

The monthly batch and the manual October investigation add “Where to investigate” after the reported amounts in newly generated hybrid drafts. Include every reported positive measure, then show its strongest observed hourly increase or one next check. Use separate evidence labels for a mapped hourly measure, a related signal, and monthly billing data alone. A product-tagged, applied operational event from the same verified organization and measured hour supports “Likely contributor” only with a mapped hourly measure. Keep a related signal under “Where to investigate” even when a change matches. Display event times in WIB and leave the billing impact unverified. Keep raw hourly samples, organization identifiers, and raw events out of the workbook summary, draft, and AI payload.

For the internal workbook, keep one usage worksheet per Datadog site and account and one filterable Report History worksheet across all customers. Keep links in the history. Put the investigation outcome, one useful WIB observation where available, and the next check in a single “Finding or next check” cell on the relevant usage row. In the usage table, show each quantity and unit in the same column using a number format where supported. Keep billing quantities and measured bytes in separate columns and leave missing quantities blank. Retain the available values for a partial period with a separate coverage status. Preserve values with more than 15 digits as text. The batch filters both Datadog responses to the configured account before rendering or writing usage rows. Keep parent credentials in Script Properties and distribute reviewed customer files individually.

Discover partner customer accounts for the requested month using the union of the account IDs in Billable Summary and Usage Summary organization details with connected accounts enabled. Exclude IDs also present in the admin-only responses. Use a reported account name for new roster rows. Preserve existing names used for customer presentation, and flag new accounts with missing labels or missing reporting inputs. The roster does not establish accounts that the APIs did not return.

Store new report files in the configured Drive root under the billing year and the customer name. Verify customer folder ownership before reusing a matching name. If a name is already in use, use an account-specific suffix rather than writing into that folder. Use the stored destination of a deck to keep draft retries and reviewed exports together with it.

A synthetic example with 9,300 of 10,000 comparable test runs supports “API tests used 93% of the committed amount.” A proposed action could ask the customer platform team to confirm next month's test volume while Berca verifies available capacity. Report zero extra test runs only if Datadog returned an explicit zero for that field.

## Context, footers, and source lines

- Start each content page with its title. Put customer identity and reporting month on the dedicated cover in natural language. Use a chart subtitle or table heading for the period when readers need it to interpret the evidence. End with a dedicated Thank you slide.
- Keep findings, dates that affect interpretation, qualifications, and actions in the main reading area beside the evidence. A reader should be able to understand the page without reading its footer.
- On the first data slide, briefly explain that Datadog tracks each product or feature using a unit of its own. Use concrete units such as test runs, gigabytes, and host-hours. Put the relevant definitions beside the first table and give the appendix a short reading cue near its header.
- Use the lower margin only for a source that applies to the full page or a page number that helps navigate a multi-page section. Where space allows, put a chart or table source directly beneath the evidence. Leave the lower margin blank when the slide has neither use.
- Give each text element a job. Keep lines that identify the subject or source, substantiate a finding, or tell someone what to do. Remove running labels such as a customer and month joined by a slash, and captions that simply repeat the slide’s purpose.

## Typography

Use **Merriweather** for slide headlines and **Plus Jakarta Sans** for metrics, narrative, chart labels, and tables. The serif headline marks the main takeaway. The sans serif keeps quantities and labels consistent across charts and tables. These are the proposed settings for the new 960 × 540 pt deck.

| Element | Default | Allowed range | Use |
| --- | --- | --- | --- |
| Cover and closing title | 52 pt bold | 48–56 pt | Use Merriweather for the report title and Thank you. Allow two lines on the cover and reserve space for the customer and period. |
| Slide headline | 32 pt bold | 28–34 pt | Use for the main takeaway. Reserve space for up to two lines before placing evidence. |
| Featured metric | 44 pt bold | 38–48 pt | Use for one meaningful quantity with a plain label in 17–18 pt. Omit the metric block when a sentence tells the story more clearly. |
| Narrative, findings, and actions | 18 pt regular | 17–20 pt | Use for the main explanation and next step. Use semibold where a finding name or owner benefits from emphasis. |
| Chart and table labels | 16 pt | 14–16 pt | Use semibold for headers and regular for values. Keep numeric characters together and use consistent precision within a column. |
| Reading cues, definitions, and caveats | 14 pt | 13–15 pt | Put the text near the figures or header it explains. Reserve real space for wrapping. |
| Source and page reference | 12 pt | 11–12 pt | Use for actual sources and useful page numbers. Keep units and caveats that affect interpretation at the size of the data they qualify. |

Use the default sizes when content fits. Handle longer content with the variants and pagination in [LAYOUT.md](LAYOUT.md), using the lower end of each range only within that role. Confirm both font families in the native Slides master and the reviewed PDF.

## Color palette

| Purpose | Color | Use |
| --- | --- | --- |
| Surface | White `#FFFFFF` | Slide and table background. |
| Primary text | Ink `#18253A` | Headlines, figures, and body text. |
| Secondary text | Slate `#49566B` | Supporting labels, scope, and sources. |
| Rules | Light slate `#D8DEE8` | Table rules and group dividers positioned from fitted content. Use a readable label or darker mark for a data reference that carries meaning. |
| Standard data | Blue `#28577A` | Ordinary usage bars and trend lines. |
| Focused exception | Burgundy `#A82940` | Use for a confirmed extra-usage chart label or a material callout. Pair it with explicit text. |
| Extra-usage cell | Pale red `#FCE8EC` | Fill the whole data cell behind a verified positive extra-usage value and use ink text. Leave zeros, missing values, and unverified values neutral. Label the column “Extra usage” and explain the shading in the reading cue. |
| Executive summary extra usage | Pale red `#FCE8EC` and burgundy `#A82940` | Group the verified extra-usage rows on a pale red background. Set quantities in bold 20 pt burgundy and keep product names in ink. Keep commitment status, incomplete data, and next checks on white. |
| Reported extra usage amount | Pale red `#FCE8EC` and burgundy `#A82940` | Shade the amount cells for verified full-month extra usage and set the figures in bold 18 pt burgundy. Keep the product and unit columns neutral. Use neutral cells when the billing month is incomplete. |
| Investigation observation | Pale blue `#EAF2F8` with ink `#18253A` | Shade the finding and next-check cell when the row has a concrete hourly observation. Set the observation in bold 16 pt and the next check below in regular 16 pt slate. The evidence label still identifies related hourly activity and likely contributors. |

Use the approved Berca and Datadog logo artwork in the master. Keep text contrast at least 4.5:1 on its background. Use neutral text labels for missing data and ordinary usage. Check that the number, column label, and cue make the highlighted state readable in grayscale. [W3C text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

## Template and rollout

Use the native Google Slides master approved for the report and generate each issue from a copy. The current Apps Script integration uses Berca template placeholders. The redesign in [LAYOUT.md](LAYOUT.md) specifies a new composition. Validate the future master and its editable elements before adopting it in the generator.

## Review before distribution

- Reconcile each finding with the selected account, period, source field, unit, and aggregation. Verify the headline count, billable-only count, and exact appendix values independently. Check display conversions such as decimal bytes to GB.
- Exercise a quiet month, one important finding, several findings, a missing or partial metric, explicit zero, mixed units, an extreme utilization value, and enough rows to paginate. Verify the slide selection and labels in each case.
- Open the exported PDF and check every page for text overflow, split units, axis and bar alignment, dividers detached from content, entry-level terminology, missing-data wording, page numbers, customer scope, and leftover placeholders.
- Read each slide without its margins. Restore any necessary context to the title, evidence, or action. Remove a repeated header or footer that adds no source, qualification, or navigation.
- Review the recommendations for a clear action and credible ownership. Make final edits in Slides and export the reviewed PDF so those edits appear in the delivered file.
