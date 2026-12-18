# Report Center product refinement

Status: final prototype for visual approval. The document-centric architecture is approved. Application implementation and release remain pending. The offline prototype, its render scripts, font specimens, and screenshots are in `output/report-center-refinement/`. The previous document-centric prototype remains in `output/report-center-document-workspace/`.

## Product references

| Reference inspected | Decision |
| --- | --- |
| [Ramp draft bill demo](https://support.ramp.com/creating-draft-bills-on-bill-pay/) and [approval queue screenshot](https://support.ramp.com/bill-lifecycle/) | Keep the artifact visible alongside its task controls. Put name and state in the same queue row. Avoid payment-specific controls. |
| [Stripe invoice screenshot and editor](https://docs.stripe.com/invoicing/dashboard) | Separate the object heading, compact metadata, and local document actions. Display the recipient in a labeled facts layout. |
| [Linear before and after interface screenshots](https://linear.app/now/behind-the-latest-design-refresh) | Use a low-emphasis shell, a quiet selection treatment, and a single active navigation underline. |
| [Geist typography and rendered table demos](https://vercel.com/geist/typography), [table](https://vercel.com/geist/table) | Keep the type scale small, distinguish numeric metadata, use semantic tables, and use descriptions for key/value facts. |
| [Adobe Acrobat page controls](https://helpx.adobe.com/reader/desktop/save-view-search-pdfs.html) and [Dropbox preview screenshot](https://blog.dropbox.com/topics/product/improved-doc-previews) | Put page/zoom controls at the document, with visible page position. Put filename and external open in the document toolbar. |
| [Carbon expandable table screenshot](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) | Use row disclosure for attempt evidence and selected-account mapping. Keep top-level filters independent of expanded rows. |
| [SAP Fiori screenshots, page 12](https://assets.dm.ux.sap.com/webinars/2021-12-31-sap-btp-customer-value-network-global/pdfs/230504_the_universe_of_sap_btp_in_a_nutshell_procode_based_development_w_sap_btp_may_2023.pdf#page=12) and [Flexible Column Layout](https://developers.sap.com/concepts/flexible-column-layout-app/) | Maintain queue and object context side by side where there is space. Use separate queue and report routes on mobile, then switch between Document and Delivery within the report. |

## Typography and system

Render the same title, timestamp, units, email, and button at the same scale in five single families and one pairing. Desktop and mobile specimens are `typography-desktop.png` and `typography-mobile.png`. Inter remains readable but its specimen is wider and its heading feels heavier at equal size. Plex has expressive numerals and fits compactly, with a slightly more editorial texture. Manrope has the lightest payload but more geometric forms and less distinction between the large and small samples. Source Sans 3 accommodates the most text in the sample width, though small metadata looks visually smaller at the same size. Geist gives clear separation between labels, headings and numbers and has a smaller payload than Inter. The Geist–Source pairing is visually plausible, but adds a second font request and loading surface for a modest difference in a single-purpose workflow.

Selected Geist variable, Latin subset, 29,400 bytes, OFL 1.1. All specimen license files are provided. Use a system fallback and font-display swap. For an Apps Script proof of concept, bundle the approved public font asset locally as a data URI (approximately 39.2 KB before HTML compression) or use an approved HTTPS static asset policy. Avoid multiple production font requests. Verify names outside Latin and fallback rendering with synthetic international fixtures before release.

| Role | Size / line height | Weight / spacing |
| --- | --- | --- |
| Workspace title and report identity | 21/28 px desktop, 19/24 px mobile report identity | 620, -0.032 em |
| Section heading | 16/22 px | 620, -0.02 em |
| Body and email | 14/21 px desktop, 16 px mobile inputs | 400, normal tracking |
| Queue and facts | 13/18 px, 14/20 px mobile queue | 580 for name, 400 for facts, 630 for actual recipient |
| Controls and status | 12/17 px | 570-650 by role, normal tracking |
| Secondary metadata and mode | 11-12/16-17 px | Regular metadata, mode 650 with 0.055 em tracking; tabular numerals for revision, timestamp, counts and pagination |

White working surfaces, cool shell `#F3F5F9`, document canvas `#E8EDF4`, ink `#202C40`, muted ink `#526074`, separators `#DBE2EB`, control outlines `#7A899E`, navigation and document accent `#922A42`, primary action navy `#223955`. The existing Berca wordmark sits in the header with an optical divider. Green is reserved for successful states. Warning uses amber and blocked/error use burgundy with explanatory text. Standard controls use a 5 px radius, 36-42 px desktop heights and 44 px mobile targets, visible focus, functional icons with labels on document controls and search, native inputs, selects, and disclosures. Measured token pairs include ink on white 14.04:1, muted text on cool neutral 5.96:1, primary button 11.77:1, warning 7.46:1, blocked 7.85:1, success 6.74:1, focus on white 6.51:1 and control outline on white 3.56:1. These are palette checks rather than an accessibility conformance statement.

## Before and after

| Criterion | Previous prototype | Refined evidence and open issue |
| --- | --- | --- |
| Information architecture | Accepted three-panel desktop and queue-to-detail mobile | Preserved. Dedicated mobile Document and Delivery views retain the same long report identity and reduce the need to scroll past the PDF to edit. |
| Approval workflow | Preview needed, destination visible | Unchanged sequence and explicit approval. Actual To and intended Sales PIC stay above editable copy; stale, blocked, duplicate and ambiguous states have specific messages. Real validation remains in Apps Script. |
| Visual hierarchy and professional appearance | Flat treatment and visual competition from olive controls | The light document area has a distinct boundary from delivery and a readable filename/action toolbar. Dense 24-account queue stays secondary to the report. Visual judgment remains with the owner. |
| Color and Berca identity | Warm greens throughout | Cool working colors and navy primary action. Berca appears through the supplied wordmark and restrained burgundy placements. |
| Typography | Uniform Inter treatment | Compared actual layouts and selected a single Geist variable face, differentiated roles and tabular numeric metadata. Native iOS font rendering remains unverified. |
| Responsive experience | Narrow-width checks on the earlier mock | Nine tested widths with long names, a long Sales PIC address, PDFs and tables. Browser zoom, VoiceOver and iOS Safari remain final acceptance checks. |
| Component consistency and feedback | Basic field and status styles | Shared button/input heights, focus, disclosure, state copy, table headers, and two audit filters. Iteration reduced mobile Customers row height and strengthened control borders after contrast review. Changes are local to the prototype. |
| Interaction design | Short queue and simple editors | Search, period/status, pending counts, preview export, read-only audit until expansion, explicit mapping draft and discard, and ambiguity reconciliation. Unsaved mapping drafts stay in tab memory and prompt on reload. |

## PDF feasibility and decision

Run `node output/report-center-refinement/pdf-benchmark.cjs` with `REPORT_CENTER_PDFJS` pointing to PDF.js 5.4.624 (the browser module and worker renamed `pdf.mjs` and `pdf.worker.mjs`). The harness serves synthetic files on loopback. It tests a sandboxed iframe surrogate, base64 transport, SHA-256 before decode-to-render, one active canvas, first paint and next page at 150% zoom. It checks a 1440 px desktop context and a 390 px DPR-3 emulation with a cap of 2× for output. Local source and results are shipped with the prototype. References: [PDF.js examples](https://mozilla.github.io/pdf.js/examples/), [Apps Script HTML sandbox](https://developers.google.com/apps-script/guides/html/restrictions), [HTML Service bridge](https://developers.google.com/apps-script/guides/html/reference/run).

The six local runs used 8, 24, and 60 pages with PDF payloads of 0.62, 5.46, and 18.47 MB. Encoded strings were 0.83, 7.28, and 24.63 million characters. First paint including transfer, base64 decode, hash, and worker startup was 245–1,562 ms across the run. One zoomed canvas took 3.78 MB in the desktop viewport and 2.79 MB in the mobile emulation. These figures exclude complete browser memory, decoded PDF structures, worker heap and original strings. Apps Script RPC latency, request size tolerance, identity, nested Drive cookies, native iOS worker behavior and quota still require live verification.

Keep private Drive preview as the implementation baseline. The intentional external-view design keeps report identity, exact filename, open action, delivery and approval state visible. A future inline spike can use a first-party PDF.js worker and a size-bounded RPC resolving the existing preview token. Reauthorize the operator and enforce customer scope, file owner and sharing ACL, current revision, mode, freshness and hash server-side before bytes are returned. Avoid persistent storage, external renderer uploads and sharing changes. Treat the server PDF as the exact attachment and preserve the existing independent approval validation. Validate authorized and unauthorized sessions, real device memory, mobile navigation and desktop worker behavior in a separately approved Workspace SIMULATION test before deciding to enable inline preview.

## Verification and implementation sequence

Run `node output/report-center-refinement/capture-fonts.cjs`, `node output/report-center-refinement/render.cjs`, and `node apps-script/tests/report-center.test.cjs` with the local Playwright and Chrome environment variables for browser runs. The renderer covers 320, 375, 390, 430, 768, 1024, 1280, 1440 and 1920 CSS px. Cases include keyboard skip, search and empty results, queue filters, document paging, edit-induced stale state, export loading, external-PDF target, explicit simulation and repeat rejection, editable copy, customer validation/discard/save, mode and outcome filtering, and empty results. Screenshots are local Chromium evidence. They do not establish accessibility, mobile Safari or Google Workspace production acceptance.

1. On approval, integrate the shell, tokens and responsive queue/detail behavior in the existing Report Center UI. Keep the verified server interfaces and external private preview.
2. Integrate and check delivery focus, exact PDF/recipient context, mapping draft/save, and Activity disclosures. Derive them from the existing authoritative data. Preserve all authorization, lifecycle, audit, retry and mail mode controls.
3. Rerun the local browser and backend regressions. Obtain separately authorized Workspace SIMULATION UAT for keyboard and assistive technology, iOS and desktop PDF link return, role denial, stale/duplicate checks, real permissions and protected logging. Keep PRODUCTION locked pending its separate release criteria. Review any optional inline prototype after that baseline is accepted.

## UX writing pass

The operator accepted the information architecture and visual direction. The copy pass is available in `output/report-center-copy-pass/index.html`. The previous prototype and screenshots remain available for comparison. Application implementation is pending approval.

- Navigation and queue use short nouns, a customer-name placeholder, and a compact pending count. The accessible search name still identifies the search scope.
- The PDF toolbar keeps the exact filename and visible action names for opening and exporting. Pagination and zoom use familiar symbols with accessible names and tooltips. The new-tab hint remains part of the PDF link's accessible name. The external-view fallback offers one Open PDF action.
- Loading uses one status message. Stale previews identify the cause and the recovery action. The report warning still states that approval may continue when supplementary usage is missing. Blocking billing data, unresolved attempts, and missing mapping have separate messages.
- Delivery shows the actual To address, Sales PIC and exact attachment. The persistent heading carries customer, month and revision. Opening the PDF expands Email so the complete editable subject and body can be read before approval. The collapsed subject teaser is removed. The approval button keeps explicit approval language and an actionable reason when disabled. The success text explicitly states that no email was sent.
- Customers and Activity omit their redundant subtitles. Sales PIC fields sit under a single heading. An explanatory billing note appears when distribution is newly enabled. Reconciliation preserves the evidence field and outcome choices. Submitted still explicitly means that inbox delivery is unconfirmed when the attempt is opened.

| Before | After |
| --- | --- |
| Delivery review | Delivery |
| To · actual | To, with actual recipient in the accessible label |
| Email subject and message | Email |
| Approve and simulate send | Approve simulation |
| Open the final PDF before approving. | Open the PDF to approve. |
| The Slides changed after the last export. Open a fresh preview before approving. | Slides changed. Export a new PDF. |
| Accepted for submission. Inbox delivery is unconfirmed. | Inbox delivery unconfirmed. |
| Sales PIC mapping and distribution eligibility | Subtitle removed |

The pass follows [Linear's compact hierarchy](https://linear.app/now/behind-the-latest-design-refresh), [Stripe's review and send language](https://docs.stripe.com/invoicing/dashboard), [Notion's short navigation and contextual labels](https://www.notion.com/help/navigate-with-the-sidebar), and [Acrobat's labeled document controls](https://helpx.adobe.com/reader/desktop/save-view-search-pdfs.html).

The standalone Playwright command is `node output/report-center-copy-pass/render.cjs`. It checks the same nine viewport widths and preserves the existing regression scenarios. Added assertions cover the email opening after the PDF link, visible recipient and filename, complete body sizing, icon titles and keyboard access, and the single external PDF action. Native browser tooltips and text announcements still require Workspace and assistive-technology validation.
