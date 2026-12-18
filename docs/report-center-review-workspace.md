# Report Center review workspace

Local implementation, 12 December 2026. Supersedes the rail and drawer in the [previous registry adaptation](report-center-registry-template.md). The production release gate remains closed.

## Operator quality pass — local evidence

The current build supersedes earlier UI measurements below. Rollback for this pass is output/report-center-quality/rollback.html. The local demo uses the same compiled client plus a synthetic bridge. Production remains locked.

- High: before this pass either rendering page one or activating the Drive link unlocked the approval button. Reproduced against both builds while preventing external navigation. The new checkbox acknowledges the exact client preview object (including recipients, revision-bound token and message). Changes to content, hiding the message, returning to slides, invalidation and replacement clear the acknowledgement. The explicit submit action is still separate. This is a client guard, not server attestation, page-by-page proof or confirmation Drive loaded. The existing server validates the submitted content, identity, revision, private file, checksum and duplicate reservation.
- High: an unresolved attempt could be hidden by a different failed attempt. Reproduced with injected mixed history. The queue now examines the latest state per attempt and prioritizes unresolved attempts in the current mode. Report distribution is authoritative, never match customers by display name. The demo had an activity-only unresolved entry missing from its report and divergent message defaults. Its synthetic data has been aligned. The real server uses the same copy generator for both calls, but the client could previously replace inspected defaults. The draft now wins and changed recipients force a restart. Server-wide pilot restrictions are still checked by the backend.
- Medium: blocked rows exposed preparation. They now allow inspection and applicable Sales PIC correction only. Activity sorts returned events by timestamp, preserving existing order on ties. The server still limits activity to the most recent 100 ledger rows. Clear filters now clears search, period and pending in a single transition. The earlier independent calls were a race risk, not a reproduced loss of unsaved text. Refresh invalidates obsolete selections and changed eligibility. No backend contract changed.
- Layout: use the existing full screen dialog as a focus view and collapse the sidebar for more room. No draggable splitter or new dependency. Mobile PDF height follows screen width. Feedback is in flow. The explicit acknowledgement is required in both simulation and test mode.

Evidence in output/report-center-quality: before.png, after.png, final/demo-approval.png, final/walkthrough.webm, desktop-review.webm, iphone-review.webm, qa.log, backend.log and 22 axe JSON captures. Chromium tested 390, 768, 1024, 1280, 1366 × 768 and 1440 with a long synthetic filename. WebKit used iPhone emulation. An additional keyboard walkthrough used Enter, Space, Tab and Shift+Tab in Playwright. No physical keyboard, screen reader, virtual keyboard, live Drive or Workspace validation. No actual pilot send. For this revision set REPORT_CENTER_UI_OUTPUT to output/report-center-quality when running the browser suite.

## Decisions

The monthly internal digest leads the Technical Product Specialist to the latest billing period. The existing Apps Script doGet and RPC checks require both active and effective Workspace users to match the configured operator. No separate account store, password screen or client-side identity assertion is needed. A refusal at doGet can precede the HTML entirely. The in-app access message covers a rejected snapshot request.

The [official Mail example](https://v3.shadcn.com/examples/mail) supplies the search, selectable message list and filtered inbox pattern. [MailList source](https://github.com/shadcn-ui/ui/blob/79c054ac7a7b2a13acc09d72106fd40663cc9bee/apps/www/app/%28app%29/examples/mail/components/mail-list.tsx) was imported into output/report-center-workspace/mail-list.tsx. ReportQueue adapts its button composition, selected state, metadata and hover feedback. The earlier [sidebar-09](https://ui.shadcn.com/view/new-york-v4/sidebar-09) provides the queue primitives. The [inset sidebar](https://ui.shadcn.com/view/new-york-v4/sidebar-08) and [community mail client](https://www.shadcn.io/blocks/sidebar-email-client) both dedicate a navigation column to frequent folder switching. The new [sidebar-07](https://ui.shadcn.com/view/new-york-v4/sidebar-07) adaptation replaces the horizontal header navigation. Reports shares the collapsible menu with the review queue. Mobile uses the sidebar Sheet and list-to-detail navigation. The [dashboard-01](https://ui.shadcn.com/view/new-york-v4/dashboard-01) table pattern is used for Customers and Activity. Private document viewers and approval controls remain application-specific. Only the official MIT source is used. The community Pro preview was inspected visually.

- Reports opens the first actionable report in the latest period when possible. All reports includes blocked and previous attempts. To review excludes billing or mapping blockers and completed or unresolved attempts for the current mode. A successful simulation advances to the next actionable report within the current search. Pilot results stay visible.
- Slides open directly. Prepare email opens the draft alongside the document from 1280 px, or on a dedicated reading surface at smaller widths. Review final PDF prepares the private snapshot. For inline review on wide screens it replaces the slides alongside the email. Smaller screens or Drive fallback require opening the PDF and choosing Review email. Back to slides preserves the current slide within the report. Resume review reuses an existing snapshot subject to the original server validation. An automatic preview or slide selection never authorizes distribution.
- Customers maintains internal routing. Edit mapping opens the matching record by scope. Customers and Activity switch between list and detail at widths up to 1050 px. The desktop customer editor opens on selection and can be closed. Activity supports customer search, an outcome filter, chronological attempt details and explicit reconciliation. Submitted records are not delivery receipts.
- This change only touches local client code, test fixtures, evidence and documentation. The monthly schedule, digest, billing methodology, storage, PDF verification and backend distribution controls remain server-owned.

## Evidence

Run from the repository root. Use the Playwright paths from the [previous setup](report-center-registry-template.md). Set REPORT_CENTER_AXE to the local axe-core 4.10.3 axe.min.js for the optional accessibility scan. The QA dependency is outside the deployed bundle.

~~~powershell
npm run build --prefix apps-script/report-center
node --test apps-script/tests/report-center.test.cjs
$env:REPORT_CENTER_UI_OUTPUT = 'output/report-center-workspace'
$env:REPORT_CENTER_RECORD_VIDEO = '1'
node apps-script/tests/report-center-react-browser.cjs
node apps-script/tests/report-center-browser.cjs
node apps-script/tests/report-center-pdf-browser.cjs
git diff --check
~~~

The TypeScript build, backend mock suite, React Chromium and iPhone 13 WebKit flows and separate PDF.js suite passed. The final React suite exercised filter and period switching, keyboard focus, sidebar collapse, stale loads and edits, duplicate approval, mapping navigation, unsaved changes, reconciliation, RPC access denial and recovery, and Production lock. The PDF suite checked 8, 24 and 60 pages and integrity rejection. The React viewer geometry checks cover 320, 375, 390, 430, 768, 1024, 1050, 1280 and 1440 px. The email overflow check also includes 1920 px. Axe reported zero violations for the selected WCAG 2.0/2.1 A and AA tags across 20 local states after fixes to tab IDs, denied-state navigation and inactive tab contrast. Manual assistive technology and physical iPhone testing remain outstanding.

The local demo is served by node output/report-center-flow/serve-demo.cjs at http://127.0.0.1:4180/ and uses a synthetic in-memory Google bridge, five-page example documents and disabled external links. Reload resets it. Serve over loopback because the PDF worker failed under file URLs. Never publish the demo to Apps Script. The walkthrough recording covers a real local browser interaction. The full regression recording includes separate stress fixtures.

## Unified document workflow

The three review tabs have been removed. The mobile queue return action shares the app header. The wide primary action sits in the slide toolbar. The last pre-unification build is output/report-center-flow/pre-unified.html. Current two-customer demo evidence is under output/report-center-flow/unified. The geometry measurements below describe the earlier sidebar iteration.

## Operator review evidence

Local only. The previous generated frontend and source snapshot are under output/report-center-flow/ReportCenter.rollback.html and src-before. No server, permissions, or deployment changes.

At 1366 � 768 the initial review was 979 px tall. The slide ended at y=852 and thumbnails at y=954. The final approval button ended at y=876. The same synthetic workflow now fits a 768 px page. The slide ends at y=736, thumbnails at y=751 and approval at y=752. The wide layout removes one intermediate Review email click per inline review. A five-page demonstration simulated two consecutive approvals and opened Activity and Customers. Compare before/walkthrough.webm and final/walkthrough.webm under output/report-center-flow. session.log records final geometry.

The expanded sidebar reserves 288 px above 1050 px and 240 px from 768 through 1050 px. The collapsed rail is 48 px. Chromium checks verified the sidebar width and content boundary at 768, 1024, 1280, 1366, 1440 and 1920 px. The desktop toggle sits beside the product mark. Mobile keeps its drawer trigger in the page header. The report heading replaces a redundant breadcrumb. Wide landscape screens use a vertical filmstrip. At default zoom both dimensions constrain the document. Zoomed pages may scroll. Email content scrolls independently with the recipient and action outside the scroll region. Narrow screens retain normal reading order and explicit submission after the message. Very short windows, long blocking explanations or unusually tall recipient metadata may still require scrolling. Tables scroll below their search controls. A resize during paired editing returns to the email tab on narrow screens.

Run npm run build --prefix apps-script/report-center, node --test apps-script/tests/report-center.test.cjs, node apps-script/tests/report-center-react-browser.cjs and node apps-script/tests/report-center-pdf-browser.cjs. For the React suite set REPORT_CENTER_UI_OUTPUT to output/report-center-flow, REPORT_CENTER_RECORD_VIDEO to 1 and REPORT_CENTER_AXE to a local axe.min.js. Use the local Playwright module and browser paths described in the test scripts. See qa.log, pdf.log, desktop-review.webm and iphone-review.webm. The React suite uses a 14-slide source and 24-page synthetic PDF. It checks independently scrolling a long email while recipient and approval stay in position, slide selection across draft transitions, filtered Activity after returning, and blocked and unresolved cases. The separate PDF suite is supplemental viewer coverage. Physical device, live Apps Script and assistive technology validation are outstanding.

## Manual release and rollback

1. Save the current Apps Script editor files and record the existing private deployment version. Keep DD_CENTER_MODE set to SIMULATION.
2. If the slide-first server and PDF runtime are already deployed, replace only the contents of ReportCenter.html with [ReportCenterReact.html](../apps-script/ReportCenterReact.html). Otherwise complete the [coordinated server and Slides service setup](report-center-slide-first.md#manual-deployment). The frontend SHA-256 is b83b3529c989c3e73bb0d82b9c1f721bd68b805f8ce8c7ae6d258f32d427fe06.
3. Save, then choose Deploy, Manage deployments, the existing private deployment, Edit, New version and Deploy. Preserve execution as the accessing user, the operator-only access setting, deployment URL, trigger and sharing permissions.
4. Check operator and denied access, a private slide refresh, PDF export and fallback, email editing and one eligible SIMULATION attempt on desktop and physical iPhone. Confirm the attempt ID in Activity and Distribution Log.
5. Roll back by selecting the recorded deployment version. Restore saved editor contents as needed. The previous local React build is output/report-center-flow/ReportCenter.rollback.html (SHA-256 c26fe5d12c088408c1d2fbbf8e5e94a0050a580b8783620ed5e368c731f895c1). Live deployment parity with that local build has not been verified.

## Operator workflow audit (local only)

Filtering Activity previously unmounted the reconciliation form and lost evidence. Reproduced with synthetic attempts before editing. Keep notes and errors in memory by attempt ID until cleared or recorded. Warn on unload while drafts exist. No local storage, server draft or change to distribution authority. Activity search matches customer, month, recipient or attempt ID. Enter opens the first result in all three lists. Customers can reset unsaved edits to the loaded mapping. Mobile detail views share one header back action.

Local evidence in output/report-center-ux: rollback.html (previous local build), qa.log, backend.log, matrix.cjs and final/walkthrough.webm. Build with npm run build --prefix apps-script/report-center. Run node --test apps-script/tests/report-center.test.cjs and node apps-script/tests/report-center-react-browser.cjs with the existing local browser variables. Chromium and WebKit passed, including 22 clean automated axe scans. The separate Chromium matrix passed at 390, 768, 1024, 1280, 1366 and 1440 px. The 320 px locked-mode header initially overflowed by 11 px and passed after compact spacing. Two simulated approvals completed in the offline walkthrough. Physical iOS keyboard, screen readers and live Workspace behavior remain unverified.

## shadcn component consistency

Use the existing New York components for standard controls. Badge, Label, Checkbox and Native Select come from https://ui.shadcn.com/r/styles/new-york-v4/ with the registry cn alias resolved to @/lib/utils. Native Select retains the platform picker. Queue and table actions compose Button, and operation feedback uses Alert. Document rendering, domain-specific interaction state, responsive layout and the skip link stay application-owned. No new runtime dependencies. Local synthetic QA and previous React build are in output/shadcn-pass (rollback.html). No deployment.

## Audit remediation - local SIMULATION candidate

The current frontend supersedes the previous visual evidence. Restore output/ux-fixes/rollback.html for the previous local candidate (SHA-256 aa38537f5620bc9a143d1c7608bc335e20a3237c71ca972358de2982a28e5f8f). Keep the existing deployment version for live rollback.

- On mobile, keep report context above the long message and the effective recipient and filename next to acknowledgement. On wide screens show the filename in the composer beside the PDF. On tablet give the list and detail independent full-height views.
- Search customers by name, PIC or email and filter missing contacts separately from disabled distribution. Activity accepts display months and ISO months, uses chronological order and offers a Needs verification filter.
- Recognized transient manifest errors preserve the editor, suspend approval and require renewed acknowledgement. Revision changes and other failures still invalidate the preview. Recheck the scoped ledger after an ambiguous response. No automatic retry or reconciliation without a matching ID. Activity checks pending Sending events at most once per minute plus a check at the ten-minute deadline while mounted. This is a read, never a send. Browser timer throttling may delay it.
- The global pilot precheck uses available report events and up to 100 Activity rows. The server remains authoritative over the full ledger. If a matching record is absent, verify the distribution log manually before further action. The local uncertainty hold is session-only.

Verification: npm run build --prefix apps-script/report-center, node --test apps-script/tests/report-center.test.cjs, node apps-script/tests/report-center-react-browser.cjs. Chromium and iPhone 13 WebKit passed, including 22 clean axe scans. Desktop failure injection covered manifest interruption, missing response, delayed ledger match and existing pilot reservation. Additional synthetic scripts under output/ux-fixes: matrix.cjs (390/768/1024/1280/1366/1440), pending.cjs (near-deadline refresh with no submission and unresolved filtering), session.cjs final (two simulated approvals). No live account, physical iPhone, screen reader or mail delivery validation.

## Docked review and PDF zoom (local candidate)

At 1280 px and above, Prepare email opens a 380-436 px right inspector next to the document. The close button returns to Slides through the existing draft guard and resets acknowledgement. Activity, like Customers, starts as a list and shows details only on selection or explicit attempt lookup. Closing details leaves the list and filters intact. The mobile detail flow is retained. The revision uses a shadcn secondary badge between the billing period and the stage icon and label.

PDF.js paints the next scale into a temporary canvas (up to three million pixels) while the last complete page remains visible. Only a completed, current render replaces the bitmap. Page, preview and integrity changes do not reuse the previous page. This trades temporary memory and momentary scaled softness for continuous zoom. No RPC, Drive permissions, digest or distribution changes.

Evidence in output/review-panel: qa.log, wide.cjs, wide.png and final/walkthrough.webm. The synthetic 24-page browser test sampled canvas visibility, dimensions and pixel alpha across consecutive zoom operations (Chromium 29 frames, WebKit 26, zero blank samples). Local dock geometry checked at 1280, 1630 and 1920 px. The previous local HTML is output/review-panel/rollback.html. Physical device and deployed Workspace behavior remain unverified.

## Activity metadata

Activity lists report, outcome and time. The table and inspector share one period and revision component. The mode column and filter are retired. Non-production history retains the mode in the inspector to distinguish operator testing from real submissions. No server data or delivery controls changed. Use shadcn Item and Badge for grouping, without timeline rules. Item source: https://ui.shadcn.com/r/styles/new-york-v4/item.json with local import aliases. Local evidence and prior build: output/activity-meta.

## Motion
Use the existing shadcn tw-animate-css utilities for 200 ms panel entry, 150 ms list, editor and feedback transitions, and 100 ms button response. Do not delay closing, focus transfer or approval callbacks. Skip spatial effects with reduced motion. Keep document zoom and pagination independent of panel animation. Clip horizontal entry overflow at the workspace boundary, preserving document scrolling. Local Chromium trace and recordings at 1366 and 390 px are in output/motion (verify.cjs, workflow-1366.webm and workflow-390.webm). The previous local build is output/motion/rollback.html.

### Composer visual refinement

Use the review workspace background for the composer and a single divider between the document and email panes on desktop. Align sender or Sales PIC, recipient, and subject values to the same column. Let long subjects wrap in the editable field. Place formatting above the message and group the attachment, acknowledgement, delivery status, and primary action below it. Short drafts keep the primary action close to the content. Long drafts scroll independently of the approval controls.
