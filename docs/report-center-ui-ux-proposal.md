# Report Center UI/UX refinement proposal

Status: proposed for design approval. Stage D passed. This audit used synthetic data in local Chromium with outbound browser requests blocked. Application files and Workspace configuration were untouched.

## Audit evidence

`node apps-script/tests/report-center-browser.cjs` passed at 1440×900, 1280×720, 768×1024 and 390×844 using local Playwright and Chrome. A supplemental run reused the same app and mock bridge at 320×780. The selected synthetic customer label measured approximately 623 px in a 278 px control. The page did not scroll horizontally, but the customer name, period and revision were clipped. Screenshots are in `output/report-center-design-audit/`. Native mobile browsers, screen readers and the Apps Script iframe were outside this audit.

## Proposed changes

| Priority | Finding | Design proposal |
| --- | --- | --- |
| P0 | The mobile selector clips report identity. | Keep a native selector. Show the full wrapping customer name and separate period and revision below it. Add a period filter for the existing records. |
| P0 | The approval prerequisite is implicit and the PDF, recipient and email fields are visually disconnected. | Keep Slides, preview and approval on one page in that order. Explain that the PDF must be opened first. Separate the actual destination from the mapped Sales PIC. Place stale preview recovery beside the preview action. |
| P1 | Warnings, blocking issues and outcomes share presentation. Generic loading, empty and error feedback reduces context. | Distinguish neutral information, warnings and blockers in words and color. Use operation-specific loading, relevant empty states and inline recovery. Preserve live feedback and keyboard focus. |
| P1 | Activity combines all audit metadata in one line. Customers has limited context about eligibility. | Structure Activity rows by customer, outcome and time, with attempt details available where needed. Keep the Customers form simple, add a customer filter, and explain the effect of the eligibility setting. |
| P2 | The header takes significant mobile space and the desktop editor spans the entire content area. | Use a compact header, three horizontal sections, a bounded desktop form and one-column mobile layout. |

## Design tokens

Inter with system fallback. Page title 24/32 px, section heading 18/26, body 15/22, metadata 13/18 and mobile form input 16 px. Weights 400, 500 and 600. Use 4, 8, 12, 16, 24 and 32 px spacing, 6 px control radii and 44 px interactive targets. Use the project palette as a starting point for Berca identity: white on `#F6F8FB`, ink `#18253A`, secondary `#49566B`, rule `#D8DEE8`, primary blue `#28577A`, blocking burgundy `#A82940` on pale `#FCE8EC`. Add the approved Berca asset only when confirmed. Keep focus visible, status wording explicit and normal text contrast at least 4.5:1.

## References and acceptance

- [Linear](https://linear.app/now/how-we-redesigned-the-linear-ui) informs predictable navigation and visual alignment. [Stripe](https://docs.stripe.com/dashboard/search) informs simple filters. [Vercel Geist](https://vercel.com/geist/introduction) informs common control and state patterns. [Datadog](https://docs.datadoghq.com/dashboards/template_variables/) informs visible scope. [WCAG Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) informs the 320 px check.
- After approval, fix report identity and workflow first. Then apply the shared styling and refine Customers and Activity. Run the server regression and browser suites, with keyboard and zoom checks, long names, loading, errors and stale/blocked approvals. Verify the native Workspace UI later in SIMULATION. Preserve approval, recipient enforcement, distribution logging and the production lock.

## Visual studies

The operator accepted the audit and usability direction and rejected the visual direction of studies A, B and C. The comparison gallery in `output/report-center-design-studies/compare.html` remains historical evidence. The document-centric prototype below is the current proposal and awaits owner approval.

## Document-centric workspace proposal

The operator subsequently approved this information architecture. See [Report Center product refinement](report-center-product-refinement.md) for the current visual prototype, verification and remaining approval gate.

The standalone prototype is `output/report-center-document-workspace/index.html`. It uses bundled Inter and the Berca mark from the provided report template. It opens with a report queue and a document-led review view. Delivery is a dedicated region with the actual recipient, mapped Sales PIC, attachment, expandable email editing and a single approval action. The desktop delivery editor scrolls within its pane and the approval action stays at its foot. Mobile uses a queue-to-detail transition, keeps the full customer and revision above the document, and provides a direct jump to delivery. Customers and Activity use structured rows with inline detail, rather than reusing the report layout.

### Reference observations

- [Ramp draft-bill demo](https://support.ramp.com/creating-draft-bills-on-bill-pay/) shows the invoice occupying a substantial pane alongside the editing surface. The [approval queue screenshot](https://support.ramp.com/bill-lifecycle/) shows statuses beside the vendor row. Those observations informed the preview, delivery panel and compact review queue.
- The [Stripe Dashboard invoice screenshot](https://docs.stripe.com/invoicing/dashboard) shows established type hierarchy and row-local actions, including PDF download. The [Stripe detail page description](https://support.stripe.com/questions/updates-to-the-customer-detail-page) places static metadata to the right of primary content. Apply that hierarchy to the report canvas and its delivery facts.
- The [GitHub diff screenshot and review flow](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/reviewing-proposed-changes-in-a-pull-request) keep file review in context and submit a review explicitly. Preview opening and approval are distinct actions in the prototype.
- The [Carbon expandable-row screenshot](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) shows supplementary detail below the selected row. Apply this to attempt history and customer mapping. The [SAP Fiori layout examples](https://assets.dm.ux.sap.com/webinars/2021-12-31-sap-btp-customer-value-network-global/pdfs/230504_the_universe_of_sap_btp_in_a_nutshell_procode_based_development_w_sap_btp_may_2023.pdf#page=12) and [responsive guidance](https://developers.sap.com/concepts/flexible-column-layout-app/) inform the queue-to-detail transition. The [Shopify editor screenshot](https://shopify.dev/docs/apps/design/layout) reinforces allocating more space to the preview than to its controls.

### Private PDF feasibility and release boundary

Keep the verified private Drive preview link as the default for a first UI implementation. Apps Script [HTML Service uses a sandboxed iframe](https://developers.google.com/apps-script/guides/html/restrictions). A private Drive embed would depend on authenticated browser behavior inside nested frames and should be tested with the real authorized operator and a signed-in unauthorized account before approval as a delivery surface. The prototype's local document rendering does not verify that path.

An optional first-party viewer is technically plausible. An authenticated server RPC could resolve the current preview token, revalidate operator, customer, revision, mode and private file permissions, then check the stored hash before returning a size-bounded base64 payload. [The HTML Service bridge accepts supported serializable values](https://developers.google.com/apps-script/guides/html/reference/run). Do not return the Apps Script OAuth token, change file ACLs, use a public link, store PDF bytes in application telemetry or persistent browser storage, or send them to a third-party viewer. Clear the viewer on selection change and keep the exact server-side approval and attachment checks. Consider payload limits, decode memory, frame behavior and mobile rendering before deciding whether to implement. Keep the private Drive action as a fallback.

### Verification

`node output/report-center-document-workspace/render.cjs` generates standalone synthetic PDFs and Playwright screenshots. Local Chromium checks passed at 1440×900, 390×844 and 320×760 for document paging, stale-preview reset, local approval gating, blocked and completed simulations, customer mapping and Activity filters. Browser requests to HTTP(S) were blocked. The HTML preview and standalone PDFs are synthetic. The test intercepts the PDF link navigation after validating the local PDF target. No existing application file, account, deployment or distribution mode was changed.
