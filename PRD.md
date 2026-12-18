# Datadog Customer Usage Reporting

## Problem and outcome

PT Berca Hardayaperkasa's Technical Product Specialists manually collect Datadog usage, investigate capacity and on-demand usage, and prepare a monthly presentation. Automating that workflow should reduce preparation time while preserving data accuracy, the quality of the analysis, and the review step.

The primary operator is a Berca Technical Product Specialist. The audience includes customer decision makers and Datadog users across IT management, infrastructure, application, and observability teams. They may use individual Datadog capabilities without knowing the billing model. The pilot customer is PT AMMAN MINERAL NUSA TENGGARA (AMMAN).

## Requirements from the project brief

- Explain which products the customer used, how comparable usage relates to commitments or included capacity, where on-demand usage is confirmed, and what the customer or Berca should do next.
- Open with the month's reported extra usage, including affected products or features and their quantities, a verified commitment signal when available, and the next check. Explain usage bases and units at first use. Make it clear where to start in each table and use a pale red cell fill with a plain-text cue for verified positive extra usage.
- When Datadog reports positive extra usage, list each affected product or feature with the exact amount and source unit after the commitment charts, or after the snapshot when no chart is available.
- Show relevant trends when comparable history is available. Anchor every finding to evidence. Distinguish observed usage, a capacity concern, and confirmed billable on-demand usage. Avoid inferring root cause or purchase needs from usage alone.
- In each monthly batch and manual investigation, cover every positive reported extra-usage dimension. Use product-specific next checks and look for corroborating changes where scoped operational evidence is available. Reserve “Likely contributor” for a change that corroborates an increase in mapped hourly usage. Keep the narrative fallback available when AI is disabled or unavailable.
- Prefer supported public Datadog APIs. Account for connected customers, multiple organizations, product-specific billing dimensions and units, aggregation, reporting periods and data latency, access permissions, and pagination.
- Preserve the source billing month and show its time boundaries in Jakarta time, WIB (GMT+7). Use Jakarta time for report scheduling and customer-facing appointments.
- Keep metered, billable, committed, and on-demand usage distinct. Preserve explicit zero, missing data, unavailable data, incomplete data, no explicit commitment, and no recorded billable usage as separate facts where the source supports them.
- Produce a native, editable Google Slides presentation and export the reviewed version as a customer-ready PDF. Berca reviews the report before any customer delivery.
- Exclude prices, costs, margins, internal contract economics, and other customers' data from both deliverables.
- Adapt the report to product count, number and priority of findings, long labels, missing data, and extreme values. Add pages when needed to preserve readability. Use selective emphasis and text labels to convey status.
- Use the Berca and Datadog identities and a native Google Slides master approved by the owner. Generate each customer report from a copy of that master and keep presentation design independent of billing logic. See [FRAMEWORK.md](FRAMEWORK.md) for the proposed slide sequence and [LAYOUT.md](LAYOUT.md) for page composition.

## Proposed MVP

Generate one monthly report for one customer at a time. Start with AMMAN and a completed period with historical source data. Automate data collection, analysis, editable Slides generation, and draft PDF export. The TPS reviews the outputs before distribution and can export an updated PDF after editing the deck.

Include a summary of findings and actions, a usage breakdown by billing dimension, and commitment and on-demand analysis for dimensions with verified evidence. Add comparison charts or trend slides when data warrants them. Surface unverified dimensions for review while showing reliably sourced usage where possible.

The same generation path supports a selected month and unattended monthly execution. A batch discovers all connected partner accounts returned by Datadog for the chosen month using the shared Berca credentials. The workbook roster reflects discovery. API credentials, template, and destination folder are controlled by Script Properties. Each discovered customer with sufficient reporting data has its own account-scoped run and history. A failed customer is recorded independently and does not stop the batch. The completed scheduled batch emails the configured internal recipients its draft links and follow-up items. Automatic customer distribution, advanced forecasting, customer health scoring, and support-case analysis remain outside the scope.

When an internal spreadsheet is configured, keep one filterable report-history table for all customers and one usage table per customer. Add a concise finding or next check to the relevant extra-usage row. Record links once per deck revision in the history. Preserve exact quantities, units, explicit zeros, and missing or incomplete states in the usage tables. Update the report row when the reviewed PDF is exported. Keep the workbook internal because access is granted at the spreadsheet level.

Store each new deck and draft PDF in `Usage Reports/Customers/[Customer]/[Year]/[MM - Month]/Working`. Keep existing report links and stored folder IDs valid. The optional customer registry **Short name** determines the folder label and the Report Center PDF name, with the registered name as the fallback. The approved PDF uses `[Customer] - Datadog Usage - [Short Month Year].pdf`. The review copy is restricted to the operator or, for the approved Limited access folder under **Usage Reports**, the operator and Shared Drive Managers. After verification in the operator's Gmail Sent, the month folder contains the latest verified production PDF and preserves prior archived revisions in `Working`. The operator reviews the final PDF, edits the email and its internal To, Cc, and Bcc recipients, then confirms sending from Report Center. Each confirmation offers an unchecked option to save the recipient configuration for future reports for that customer. The audit ledger distinguishes Gmail Sent evidence from recipient delivery.

## Pilot acceptance criteria

- The reporting scope, period, units, and aggregation match authoritative AMMAN evidence for every published commitment comparison and on-demand finding. An operator can trace each claim to its source or documented rule.
- Reconciliation covers a capacity measure, a consumption measure, and edge cases present in the pilot. Missing, explicit zero, and unverified mappings remain distinguishable. A high utilization ratio alone cannot produce a confirmed on-demand finding.
- The report handles no findings, one finding, and multiple findings. A large inventory paginates, long text remains readable, and extreme values preserve the ability to compare the other products. Missing history results in no trend claim.
- A customer can explain the opening finding, identify extra usage in the appendix, understand the units and reporting window, and tell what to check next without specialist billing knowledge. Dividers and cell fills stay aligned in both the editable Slides deck and the PDF when text wraps or tables continue across pages.
- The reviewed PDF reflects a manual edit to the native Google Slides deck. Both outputs contain only the chosen customer's report data and exclude commercial values.
- The TPS compares the time needed to prepare and review the pilot report with the existing manual workflow. Set a numerical savings target after establishing that baseline.

## Open decisions

- The Report Center implementation direction is approved. See [Report approval and sales distribution](docs/sales-distribution-proposal.md) for eligibility and pilot constraints. Sales remains responsible for forwarding reports to customers. Production deployment and live mail are separate approval decisions.

Confirm product-specific contract rules and reporting close requirements. Inspect the converted Google Slides master to verify placeholder editability, dimensions, and fonts, then verify the generated deck and PDF in the intended execution environment. See [the discovery notes](docs/discovery.md).
