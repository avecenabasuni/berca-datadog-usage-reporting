# Monthly Datadog usage review presentation framework

This framework guides the next customer-facing revision after review of the generated October draft. Keep the branded cover and Thank you slides and arrange the main review around customer decisions.

The deck tells the customer what they used, what needs attention, and what to check before the next review. Start with language a decision maker or Datadog user can understand without learning the billing system. Give platform and operations teams enough evidence to validate the finding and take action. Use plain English and design the deck for a live discussion and standalone PDF reading.

Use one customer billing account and one closed Datadog billing month. Show customer-facing times and the source window in Jakarta time. Scope includes observed usage, comparable committed amounts, reported extra usage, and follow-up. The [PRD](PRD.md) defines product scope. [DESIGN.md](DESIGN.md) defines billing interpretation, time basis, and visual standards. [COPYWRITING.md](COPYWRITING.md) governs wording. [LAYOUT.md](LAYOUT.md) governs composition and fit.

## Research and decisions

| Source | What the source supports | How it applies to this review |
| --- | --- | --- |
| Datadog | Partner Plan & Usage provides customer and product views and separate billable usage and usage summaries. Datadog factors in applicable allotments and billing windows when determining on-demand usage. | Set account scope before selecting findings. Present metered, billable, committed, and on-demand quantities under their own labels. Confirm on-demand from its verified source field. [Partner Plan & Usage](https://docs.datadoghq.com/account_management/plan_and_usage/partner_experience/) · [Product Allotments](https://docs.datadoghq.com/account_management/billing/product_allotments/) |
| Dynatrace | The subscription overview offers a usage breakdown and filtered drill-down. Lens uses feature activity and monitored environments as adoption evidence. | Give the reader a usage snapshot and drill into a dimension where it helps a decision. Discuss adoption when use-case or activity evidence supports it. [Subscription Overview](https://docs.dynatrace.com/docs/manage/account-management/license-subscription/subscription-overview-dps) · [Lens](https://docs.dynatrace.com/docs/manage/account-management/lens) |
| New Relic | Usage Summary starts with a period overview and supports breakdowns by capability, account, or source. New Relic qualifies its monitoring quantities as approximate. | Lead with a period snapshot, then add a verified breakdown where it explains a finding. State the Datadog source and usage basis beside each quantity. Use Datadog's own quality rules for its figures. [Usage UI](https://docs.newrelic.com/docs/accounts/accounts-billing/new-relic-one-pricing-billing/usage-ui/) |
| GitLab Customer Success | Cadence calls center on customer priorities and concerns and close by reviewing actions, responsible people, and the next check-in. | Review any open action that affects the current month. End the discussion by confirming what the customer and Berca will check and when. [Cadence Calls](https://handbook.gitlab.com/handbook/customer-experience/csm/cadence-calls/) |
| Gainsight | Its QBR guidance leads with a summary, selects relevant metrics, reviews progress, and closes with owners and deadlines. | Borrow the summary and shared follow-up. Keep pricing, ROI estimates, customer health scores, peer comparisons, and renewal topics outside the monthly report. [Quarterly Business Reviews](https://www.gainsight.com/essential-guide/quarterly-business-reviews-qbrs/) |
| FinOps Foundation | Reporting guidance calls for a defined scope, common terminology, source awareness, and relevant detail for different audiences. | Put leadership takeaways in the main review and retain exact values and reporting basis in the appendix. Exclude internal commercial data and identifiers from both. [Reporting & Analytics](https://www.finops.org/framework/capabilities/reporting-analytics/) |

## Slide sequence

| Order | Slide | Include | Content and purpose |
| --- | --- | --- | --- |
| 1 | Cover | Every deck | Use `Datadog usage review` as the title. Put the customer display name and reporting month on their own lines. Place the approved Berca and Datadog marks here. The cover identifies the report when someone opens or forwards it. |
| 2 | Executive summary | Every deck | Answer what had extra usage this month, which products or features are close to or within their verified commitments, and what to check next. Show the source-reported quantity and unit with each visible extra-usage item. State a data gap where it limits the conclusion. |
| 3 | Usage snapshot | Every deck with usable data | Show a short selection of recognizable products or features and their units. Explain that each feature has a different way of counting usage. Use “Counted for billing” or “Measured usage” beside the corresponding figures and explain the difference where it first matters. The full inventory goes in the appendix. |
| 4 | Evidence for a finding | When additional evidence can change a decision or action | Give each page one question. Use a verified commitment comparison, comparable history, or an adoption signal tied to a use case. Follow the commitment charts with “Reported extra usage” whenever Datadog reports a positive amount. List every affected item and its exact source quantity and unit, including items without a valid commitment comparison. When no chart is available, put this page after the snapshot. |
| 5 | Decisions and next steps | A dedicated slide when follow-up needs its own evidence or discussion | Carry a single short extra-usage check on the summary when practical. Use a follow-up page for multiple checks or a coverage, utilization, or adoption issue that needs a specific action. Use one row per action. Include confirmed owners, completion criteria, and timing when available. |
| 6 | Appendix | Usage details whenever usable data exists. Record reporting basis in every deck. | Title the section “Usage by product and feature”. Keep one row per reported measure and preserve exact figures and states. Give readers a short cue on what to read first. Use the same plain labels as the earlier pages and shade cells with verified positive extra usage. Show the Datadog billing window in WIB and note units, material limits, and sources. |
| 7 | Thank you | Last slide in every deck | Use `Thank you` as the main text. Add an approved contact or the next confirmed review date only when useful. Keep open questions, decisions, and actions on their content slides. In a live meeting, present the appendix as needed and jump to this slide to close. |

These are roles and order, with room for extra evidence and appendix pages. A short month can use the cover, summary, snapshot, appendix, and Thank you. A typical deck with a dedicated action slide can use six pages before any evidence or appendix continuations. Add an agenda only if a longer session has distinct discussion blocks that participants need to plan around. Put the relevant update from the last review where it affects the current evidence or action.

## How to select the evidence

| Situation | What to show | What it helps the customer decide |
| --- | --- | --- |
| Complete coverage and no material issue | Describe the reviewed scope and the actual on-demand state. Use the snapshot for context and the appendix for figures. Carry an existing follow-up if it still matters. | Whether the current usage warrants a change ahead of the next review. |
| One material issue | Put it in the summary. Add an evidence page only when a comparison or breakdown would change the investigation. Keep any short action with the finding. | Who should take the first check and what would resolve it. |
| Several findings | Lead with a material evidence gap when it blocks a decision. Then prioritize confirmed on-demand, compatible capacity concerns, and supported adoption questions by impact or urgency. Group related evidence only when it answers the same question. | Which issues need attention now and which can wait. |
| Near or above recorded commitment | Show exact billable usage and recorded commitment before or beside the utilization ratio. Compare only a compatible dimension, unit, aggregation, period, and scope with a positive denominator. Show confirmed on-demand separately. | Whether to review expected workloads, available capacity, or the product's billing basis. |
| Confirmed on-demand | Use the customer label “Extra usage” and explain that Datadog reported usage beyond what the plan included. Show the verified quantity and unit. Include a contributor only if a verified breakdown supports it. | Which configuration, workload, or usage driver to investigate with the responsible team. |
| History or adoption could add context | With two comparable closed periods, show the difference. With three or more, use a time series when it clarifies a pattern and leave gaps for missing periods. Use activity, use-case evidence, or a verified milestone for adoption. | What changed and which customer plan or workload to check. |
| Partial, missing, or incompatible evidence | Put the material limitation beside the affected claim. Show safely verified values in their own units. Distinguish explicit zero, unreported, partial, unavailable, and unverified states using DESIGN.md. | What can be concluded today and what evidence Berca or the customer needs to obtain. |

Use the current review cues in [DESIGN.md](DESIGN.md) to decide what merits a look. A percentage alone cannot establish recorded on-demand. A consumption metric alone cannot establish adoption or business impact. A plausible driver can become a question to investigate. Keep the account, period, source field, unit, aggregation, and coverage traceable for review. Put interpretation-critical information in the main reading area and use the lower margin for a relevant source or a useful page reference.

## Synthetic October storyboard

This sequence uses illustrative values from the v2 design. They are examples for authoring the next deck.

| Page | Customer-facing title or cover copy | What belongs on the slide |
| --- | --- | --- |
| 1 | Datadog usage review | Example Operations and October 2026 on separate lines, with the approved marks. |
| 2 | 1 area had extra usage in October 2026 | Show 180 extra API test runs. Under “Close to commitment,” show that NetFlow Records used 95% of its commitment and had zero extra usage. Check which API tests contributed to the extra runs. |
| 3 | October usage at a glance | Show selected quantities such as 10,180 API test runs and 28.5 million NetFlow records counted for billing, and 2.3 GB of measured trace data. Explain the usage basis and unit for each. |
| 4 | API tests passed the committed amount. NetFlow was close. | Show 101.8% and 95% of the respective commitments. Label the 100% reference and show the 180 extra test runs independently from the ratios. Name Datadog Billable Summary beneath the comparison. |
| 5 | Reported extra usage | List Synthetics API Test Runs with 180 and the unit “test runs”. Cite Datadog Billable Summary. |
| 6 | Checks before the November review | Customer Platform, proposed, checks the API test schedule and brings an estimate of November runs. Customer Network Ops, proposed, confirms expected record volume against the 30 million commitment. Verify the owners and timing with the customer. |
| 7 | Usage by product and feature | Say “Start with Extra usage. Shaded cells show reported extra usage.” Shade the reported positive value for API tests. Keep 2,300,000,000 bytes in “Measured usage”. Spell out hosts and host-hours. Give the Datadog billing window as 1 Oct 2026, 07:00 to just before 1 Nov 2026, 07:00 WIB (GMT+7). |
| 8 | Thank you | Simple close. Use an approved contact or confirmed next date when available. |

## How the review runs each month

1. **Before the review.** Reconcile the closed month's sources and account coverage. Check commitments and units for each comparison, then use any previous action record to see what needs revisiting. Confirm who should discuss the key issue. Build the summary after choosing its evidence.
2. **During the review.** Start with the issue or coverage statement from the summary. Ask whether the customer's planned workloads explain or change its significance. Capture what was agreed, who owns each check, and when to revisit it. Keep proposed owners and dates labeled until the customer confirms them.
3. **After the review.** Update the action record, carry unresolved items into the next review, and have Berca review the final native deck before customer distribution. Export the PDF from the reviewed deck so it includes the latest corrections.

Before publishing, have a reader who understands the customer's work and is unfamiliar with Datadog billing check the opening and one appendix page. They should be able to explain what needs attention, what the highlighted cell means, and what they would check next. Confirm the period, units, caveats, amounts, and actions at presentation size. Check the PDF for readability, customer isolation, and agreement with the reviewed Slides deck. Exercise a quiet month, a month with several findings, and a month with limited data before adopting the new structure in the generator.
