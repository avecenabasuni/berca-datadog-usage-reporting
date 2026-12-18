# Monthly Datadog review copy

Write as the Berca Customer Success Manager presenting to customer decision makers and Datadog users. Assume they know what they monitor and may be new to Datadog billing. Use plain English, sentence case, and specific verbs. A reader should understand the first two content slides without needing the presenter or the appendix.

[DESIGN.md](DESIGN.md) defines billing interpretation and visual standards. [FRAMEWORK.md](FRAMEWORK.md) defines the review sequence. [LAYOUT.md](LAYOUT.md) defines composition and fit.

## Write the opening for a decision maker

1. Lead with the reporting month and the extra-usage outcome. For example, “2 areas had extra usage in October 2026”. Put the name, exact quantity, and spelled-out unit on each line. Use “areas” when counting distinct billing measures across products and features. List up to four and direct readers to the appendix for any remaining items.
2. Immediately show any meaningful commitment signal. For example, “API test runs used 93% of their commitment (zero extra usage).” Use “Close to commitment” below 100% and “At or near commitment” when a selected item is at or above 100%. Use “Within commitment” for an explicitly supported example below the watch threshold. Never generalize from those examples to the whole account.
3. Give one next check that matches the result. Check the source of extra usage, verify missing billing figures, confirm expected volumes for a capacity watch, or continue routine monitoring. Treat owners and dates as proposed until the customer confirms them.

Use “Datadog reported no extra usage in October 2026” only when every reviewed Billable Summary item explicitly reports zero for the full month. A metered-only row from Usage Summary is outside that check. Use “Extra usage needs verification for October 2026” when the full month or a zero-extra-usage conclusion cannot be verified. Label any positive partial-month figures as amounts in the available data.

Datadog is modular. A customer may know Synthetic Monitoring, Infrastructure Monitoring, or Log Management by name. Name the feature and thing being counted together on first mention, such as “Synthetic Monitoring API test runs” or “logs kept for 15 days”. Keep product names recognizable and use the exact billing dimension for lookup when necessary. Introduce unfamiliar abbreviations when they matter to the decision. For example, write “Application Performance Monitoring (APM)” on first use.

## Labels readers can use

| Customer label | Plain explanation at first use | Internal meaning |
| --- | --- | --- |
| Product or feature | Datadog tracks each capability in its own unit, such as test runs, gigabytes, or host-hours. | One product may map to several billing dimensions. Use one row per reported measure when detail matters. |
| Counted for billing | Usage Datadog counts when working out the bill. | Source-reported billable usage. The column contains quantities. |
| Measured usage | Usage Datadog observed, such as the amount of trace data received. | Metered usage from the applicable usage source. The same usage may already be represented on another basis. |
| Committed amount | The amount Datadog lists as committed under your plan. Some plans include additional allowances. | Recorded commitment. Use the term “included usage” for an amount only when the applicable allowances are verified. |
| Extra usage | Usage Datadog reported beyond what your plan included. Datadog calls this on-demand usage. | Independent, source-reported on-demand value. A positive reported figure can be highlighted. |
| Of committed amount | Amount counted for billing divided by the committed amount for the same measure. | Use only when unit, aggregation, period, product, and scope are compatible and the committed amount is positive. |

Use the relevant labels at the point of use. In a mixed snapshot, “How Datadog counted it” distinguishes “Counted for billing” and “Measured usage”. In the appendix, write a short reading cue above the table. For example, “Start with Extra usage. The shaded cells show where Datadog reported extra usage.” If the page has no shaded cells, include a comparison or missing-data cue only if it helps that page.

On “Reported extra usage,” use “Product or feature,” “Unit,” and “Extra usage” as the column labels. Use the exact reported quantity and spell out units such as host-hours and device-hours. Write “Unit not reported” when the source omits it. If coverage is partial, write “These figures cover the available data.” Cite Datadog Billable Summary beneath the table.

| State | Display | Explanation when the reader needs it |
| --- | --- | --- |
| Source returned zero | `0` | Datadog reported zero for this value. A zero by itself does not describe the contract or the coverage of other rows. |
| Source omitted a value | `Not reported` | Datadog did not return a value for this field. |
| Coverage is incomplete | `Incomplete data` | The source covers only part of the account or month. Say which part when known. |
| Source cannot be accessed | `Unavailable` | The required source could not be retrieved. Name the specific source if it affects the decision. |
| Value or comparison is unverified | `Needs check` | Confirm the conflicting data, billing basis, or units before drawing a conclusion. |
| No commitment was recorded and the source establishes it | `No commitment recorded` | Datadog has no recorded commitment for this measure. |

Use the specific states in the table instead of a generic “Available” label. Put an explanation of any ambiguous or material state near the affected value. Keep pricing and potential charges outside this review.

## Write units and times in full where they matter

- Write “host-hours”, “device-hours”, “container-hours”, and “time series-hours” in customer copy. A host-hour is one hour of one host being monitored. For example, two hosts monitored for one hour count as two host-hours. Keep “hosts” and “host-hours” as separate units in the same row. Use the full unit in the displayed value and keep it together when the text wraps.
- Use familiar abbreviations such as GB and %. Define scale factors when they affect an interpretation. If an exported source label contains `h`, explain visibly that “h means hours” or spell out the label in the deck.
- Write “October 2026” on the cover. Use Jakarta time on customer-facing time windows and appointments. At first timed use, write “WIB (GMT+7)”. Example for the reporting basis “Datadog billing period, shown in Jakarta time. 1 Oct 2026, 07:00 to just before 1 Nov 2026, 07:00 WIB (GMT+7).” Where the source clock needs explaining, write “Datadog uses UTC (GMT+0). Jakarta is seven hours ahead.” [Billable Summary API](https://docs.datadoghq.com/api/latest/usage-metering/get-billable-usage-across-your-account/) · [IANA time zone data](https://data.iana.org/time-zones/tzdb/asia)

## Examples for review

Figures below are synthetic.

| Situation | Customer-facing wording |
| --- | --- |
| Extra usage confirmed | “Datadog reported 140 extra API test runs in October.” Follow with “Check which tests ran most often and confirm next month's schedule.” |
| Close to the committed amount | “API tests used 93% of the committed amount. Datadog counted 9,300 of 10,000 runs for billing.” Include the separate extra-usage state if verified. |
| Different units in the same row | “APM Enterprise had a commitment of 4 hosts. Datadog counted 3,400 host-hours for billing.” Explain the unit and ask Berca to confirm the basis before showing a percentage. |
| Measured usage only | “Datadog measured 2.1 GB of trace data received.” Keep the reading in the measured usage column. |
| Complete period with zero reported across the reviewed scope | “Datadog recorded no extra usage for the features reviewed.” Use this only when all included values explicitly report zero. |
| Missing data | “Datadog returned trace usage for some monitored organizations. Berca will verify the rest before confirming an account total.” |

## AI-assisted CSM wording

The generator writes the opening from verified billing values and supplies the associated next check. Qwen can rephrase the follow-up actions for coverage, utilization, and other findings. Use Gemini or built-in wording if Qwen is unavailable. The generator keeps the finding, its priority, the investigation label, and all measurements fixed. For reported extra usage, use a product-specific investigation. Write “Where to investigate” when billing or operational evidence is insufficient. For a likely contributor, describe the recorded change and its timing, then state that the billing impact is unverified. Human review approves the resulting wording.

In the investigation table, lead with the observation in one sentence and put the verification step on its own line. Include the WIB time and the before-and-after values when available. Use “Hourly detail unavailable” when only monthly billing evidence is available, then say what to check for that product.

- Link each investigation to a verified symptom. Where a source breakdown is missing, ask for the breakdown. [Datadog Usage Attribution](https://docs.datadoghq.com/account_management/billing/usage_attribution/)
- Discuss adoption when usage is paired with evidence about an activity, rollout, or use case. A low ratio can prompt a check of expected demand. [Dynatrace Lens](https://docs.dynatrace.com/docs/manage/account-management/lens)
- Close with accountable follow-up and an agreed checkpoint where available. [GitLab Cadence Calls](https://handbook.gitlab.com/handbook/customer-experience/csm/cadence-calls/)

## Copy ready for review

Check whether a customer can explain the opening headline, interpret a highlighted table cell, distinguish measured usage from usage counted for billing, and name the next check without asking what a term or unit means. Confirm exact figures against their sources and show the reporting basis in the body. Read the final PDF as well as the editable deck.
