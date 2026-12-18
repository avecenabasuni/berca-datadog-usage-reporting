# Report Center React candidate

Status: local implementation candidate, 2026-12-11. The operator selected shadcn/ui after the [component evaluation](report-center-component-library-evaluation.md). The existing Apps Script backend and vanilla UI remain in the repository. No Workspace changes or deployment were made.

For the latest artifact, follow the [slide-first deployment guide](report-center-slide-first.md). It adds the Advanced Slides service and replaces PDF-first review.

## Sources and build

- React, TypeScript, Vite and Tailwind sources and pinned dependency lock are in `apps-script/report-center`. `npm ci --ignore-scripts` installs from the lock. `npm run build` type-checks and emits a complete `apps-script/ReportCenterReact.html` with inlined JS, CSS, Inter Latin, and the approved Berca wordmark. Its build report contains exact bytes, reproducible gzip bytes and SHA-256.
- The official shadcn CLI 4.24.1 added New York Radix components. The component files use the local Tailwind class utility. The implementation uses official components for tabs, buttons, inputs, textareas, table, switch, dialog, loading and toast. Native selects are retained for period and simple filters. No community registry code or external hosts were needed. Vite emits a single HTML file and does not require a Next.js runtime or an external asset server. Vite reports nonfatal React client directive warnings in this standalone build.
- `src/rpc.ts` maps the asynchronous Report Center calls to TypeScript request and result contracts. A client timeout releases the UI. An ambiguous approval is blocked from resubmission and opens Activity for verification. The timeout does not cancel an Apps Script execution.
- `src/use-center.ts` contains the selection and review state. Only one mutation or application refresh can run at a time. Reads use a sequence guard. Report keys combine customer, period, deck and revision. Drafts are held in memory and reused only for the same report, operating mode and recipients. The review reopens when a preview becomes stale, and a report or mapping change clears incompatible state. Unsaved changes are guarded on context changes and browser unload.
- `src/pdf-viewer.tsx` reuses the authenticated PDF bytes and pinned worker from `ReportCenterPdfRuntime.html`. The viewer hashes the exact bytes before rendering a single canvas and terminates the worker on close. It preserves the existing inline size limit and the private Drive fallback. The fullscreen control fills the app viewport. An inline preview must render successfully or be explicitly opened through the private Drive link before the client enables approval.
- A successful **Export PDF** or **Re-export** opens the viewer automatically once when the server marks the new PDF available for inline viewing. The viewer stays closed after dismissal until the operator reopens it or creates another preview. Selecting a report alone does not export any file. For previews without inline support, **Open in Drive** remains the manual action.
- The Apps Script backend keeps authorization, billing eligibility, mapping validation, PDF hash, revision, approval fingerprint, transport locks and the distribution log as authoritative controls. The scheduled report and digest paths are unchanged.

## Verification

From the repository root, run the following. Set `REPORT_CENTER_PLAYWRIGHT`, `REPORT_CENTER_CHROME`, and `PLAYWRIGHT_BROWSERS_PATH` for non-default local installations as needed. The React browser test uses Chromium desktop and the 390 px iPhone WebKit profile in sandboxed iframes. Set `REPORT_CENTER_RECORD_VIDEO=1` with matching Playwright FFmpeg installed for the desktop recording.

```powershell
Push-Location apps-script/report-center
npm ci --ignore-scripts
npm run build
Pop-Location
node --test apps-script/tests/report-center.test.cjs
node apps-script/tests/report-center-browser.cjs
node apps-script/tests/report-center-pdf-browser.cjs
node apps-script/tests/report-center-react-browser.cjs
git diff --check
```

The React browser test uses an image-heavy synthetic 24-page PDF with the actual embedded PDF.js runtime, a callback-compatible bridge, and blocked external requests. It checks rendered pixels, navigation, zoom, expanded preview, hash mismatch, delayed requests, cancellation, rejection of stale PDFs, email and mapping validation, duplicate clicks, ambiguous approval, approval outcome, Activity and reconciliation. Mode tests use synthetic fixtures. They do not enable PILOT or PRODUCTION in Workspace. The existing vanilla PDF size suite also covers 8 through 60 pages. Screenshots and the desktop interaction recording are in `output/report-center-react`.

The reproducibility check built identical HTML twice from the locked dependencies. The automatic-preview build measured 527,969 bytes raw and 194,068 bytes gzip before any Workspace transport overhead, with SHA-256 `a1ae494879028d95d2a0c811d937f27b300bda20e19305a5a3a924ad6c90c0f7`. It excludes the separately delivered PDF.js runtime. The rendering check caught a React portal timing issue that initially attached the viewer size observer before the DOM was available. The viewer now attaches the observer when the canvas container mounts. Follow-up mobile checks covered rapid month switching and moved toast feedback above bottom navigation.

Local limitations include no physical iPhone or screen reader, Apps Script iframe CSP or editor import, live authentication, Drive ACL interoperability, or email transport validation. The build uses Tailwind CSS 4 and current evergreen browsers. Test the actual Google Workspace environment in SIMULATION before considering a promotion. [HTML Service sandbox](https://developers.google.com/apps-script/guides/html/restrictions) · [Apps Script RPC](https://developers.google.com/apps-script/guides/html/reference/run) · [Tailwind browser compatibility](https://tailwindcss.com/docs/compatibility).

## Manual deployment and rollback

1. In the existing Apps Script project, record the active private Web App version and back up the current editor file **ReportCenter**. Verify that `DD_CENTER_MODE=SIMULATION`. Keep the existing URL, permissions, operator identity, trigger, manifest, and digest properties.
2. Confirm the earlier inline PDF release is installed. The server module must already expose `readReportCenterPreview` and `loadReportCenterPdfRuntime`, and the editor must contain the separate HTML **ReportCenterPdfRuntime**. If needed, use the [inline PDF manual steps](report-center-inline-pdf.md#manual-deployment-and-verification) to update the existing modular server or single bundle and add the runtime.
3. Update the Gmail-enabled server files and authorize the Advanced Gmail service as described in the [delivery runbook](report-center-pilot.md#send-from-report-center). Replace the contents of the existing HTML file **ReportCenter** with the generated `apps-script/ReportCenterReact.html`. Keep the Apps Script editor name **ReportCenter**, since `doGet` resolves that name. The source directory and npm files stay local.
4. Save, then **Deploy → Manage deployments → existing private Web App → Edit → New version → Deploy**. Preserve the current access and execution settings, the same `/exec` address, and the monthly trigger. Record the version number and artifact SHA-256 from the build.
5. Open the existing URL as the authorized operator in desktop Chrome and physical iPhone Safari. Confirm the Simulation badge, select a disposable authorized report, export the PDF, compare the inline preview and Open in Drive, then edit Slides and confirm stale rejection. Check unsaved draft navigation, a blocked report, mapping visibility, a single simulated approval and its Activity/Distribution Log. Check viewport transitions while the real keyboard is open. Use a currently eligible test revision if exercising approval. No real email is required.
6. Install the 15-minute Gmail reconciliation trigger through the Apps Script editor as the authorized operator after approval. Use the [Gmail runbook](report-center-pilot.md#draft-and-send-from-gmail) for a separately authorized native-send test.
7. Roll back the same deployment to the recorded prior version and restore the editor HTML from the backup or `apps-script/src/ReportCenter.html` if needed. Restore the recorded backend if rolling back the Gmail workflow and remove the new Gmail reconciliation trigger. Keep the PDF runtime if it was already installed. The previous working version, report artifacts, triggers, and audit history are preserved.

[Google versioned deployments](https://developers.google.com/apps-script/concepts/deployments#edit_a_versioned_deployment).

## Editorcn email composer

The Report Center adapts the MIT-licensed [editorcn Email Composer](https://www.rtecn.space/docs/templates/email-composer) around the existing shadcn controls. The template's card, envelope rows and Tiptap editor use the Report Center theme. The app owns Cc, Bcc, the reviewed attachment, and the final confirmation. The editor supports bold, italic, underline and lists. Links are excluded under the existing distribution rules.

For modular deployments, replace **DatadogReportCenter.gs**, **DatadogGmailDraft.gs**, and the **ReportCenter** HTML with this build's corresponding files. A bundled deployment uses the updated server bundle and HTML. Use Simulation to check formatted content, recipients, attachment acknowledgement and confirmation before testing live mail.
