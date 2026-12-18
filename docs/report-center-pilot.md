# Report Center controlled pilot

**Status: candidate for a controlled pilot.** No deployment or live mail was performed during local verification. The active monthly batch continues on day 5 around 09:00 WIB and sends its existing single internal digest. Usage alerts are outside scope.

## Configuration

| Script Property | Value or purpose |
| --- | --- |
| `DD_CENTER_MODE` | Start with `SIMULATION`. `PILOT` sends to the authorized operator. In the production candidate, `PRODUCTION` lets the operator create a Gmail draft for the report's eligible Sales PIC after the slide-first React review. Unknown values fail closed. The previous `DD_CENTER_TEST_MODE=true` activates simulation only when no explicit mode is configured. |
| `DD_CENTER_OPERATOR_EMAIL` | The agreed authorized Berca operator and pilot recipient. Enter the address directly in Script Properties. |
| `DD_CENTER_ALLOWED_DOMAINS` | `berca.co.id`. Exact domains, separated by commas. Subdomains must be listed explicitly if approved. |
| `DD_CENTER_PREVIEW_FOLDER_ID` | Folder ID for an operator-owned private folder in My Drive or the verified Limited access **_Report Center Review** folder immediately under **Usage Reports**. Use `setupReportCenterSharedPreview()` for the shared folder. |
| `DD_CENTER_URL` | Optional, exact `https://script.google.com/macros/s/.../exec` deployment URL. Add only after access and simulation checks pass. The internal digest adds a link; it does not send reports. |

Keep the existing `DD_SITE`, `DD_REPORT_HISTORY_SPREADSHEET_ID`, batch credentials, template, output folder, and internal digest settings. Report Center checks both active and effective user identities against the configured operator. The operator must also have access to the existing workbook, decks, and private preview folder. Script editors and workbook owners remain trusted administrators. A protected Sheets ledger is operational audit history and is not tamper-proof against owners.

## Deploy after authorization

1. Record the candidate Git SHA, current Apps Script version, current deployment settings if any, and existing trigger owner. Follow the [React deployment runbook](report-center-react-deployment.md#manual-deployment-and-rollback) for server files, Gmail permissions, and the generated HTML. Preserve the existing runtime, script properties, and monthly trigger.
2. Enter the Report Center properties with `SIMULATION` and leave `DD_CENTER_URL` blank. Use the authorized operator's Workspace account. Choose **Deploy → New deployment → Web app**. Use **Execute as: User accessing the web app** and **Who has access: Only myself**, if that combination is available under the domain policy. If the UI cannot enforce the approved configuration, stop and confirm deployment policy with the Workspace administrator. Do not use public or anonymous access.
3. Authorize the required access for the existing project and new entry point. Verify identity access, spreadsheets, presentations, Drive, and the MailApp send scope. If the manifest uses explicit scopes, retain previous scopes and confirm the additional required scopes under the account's policy, including `userinfo.email` for identity and `script.send_mail` for the eventual send. Reject missing consent rather than broadening deployment access.
4. Record the numbered Apps Script version, deployer, access and execution settings, and source SHA together. Use that deployment's `/exec` URL. After completing stages A–C, add it to `DD_CENTER_URL` without rescheduling or rerunning the monthly digest.

## Pilot checklist

| Stage | Procedure and expected result | Evidence |
| --- | --- | --- |
| A · Access | Open the private `/exec` URL as the operator and try a second Workspace account or signed-out session. Only the operator can enter. Verify the workbook and deck open directly and the preview PDF cannot be opened by a second account. | Requires Workspace verification. |
| B · UAT | Choose an eligible existing report, preferably AMMAN. If it lacks revision-quality metadata, select another eligible existing revision, or regenerate only the chosen customer with operator authorization. Edit one intentional item in Slides, then export and open the exact final preview from desktop and mobile. Verify the displayed Sales PIC, email wording, and that the digest's link opens the private web app. | Layout and navigation are simulated locally. Native authorization, PDF rendering, and mobile handoff remain live checks. |
| C · Simulation | In `SIMULATION`, verify the intended Sales PIC separately from the operator destination, then approve. Expect one Simulation result and no email. Repeat after editing the deck or changing the PIC, then try the stale preview. Expect rejection and a fresh export. Confirm a duplicate approval is blocked and the billing checklist flags genuinely incomplete or conflicting rows. | Automated checks below. A native simulation run is pending. |
| D · Actual pilot | Only after separate explicit approval, set `PILOT` and export a fresh preview. Approve exactly one eligible report. Check the operator inbox for actual sender, operator-only To, subject, editable body and displayed pilot reference, filename, and the single PDF. Compare SHA-256 of the downloaded preview and the received attachment. Check the protected log for the Pilot submission. If the result is unclear, preserve the attempt and reconcile manually; do not retry automatically. Return to `SIMULATION` afterward. | PASS. The operator verified one AMMAN November 2026 v2 email in the operator inbox, matching PDF hashes and ledger attempt IDs, and a return to SIMULATION. A completed or unresolved pilot submission blocks further submissions across the workbook. |
| E · Regression | Confirm the usual day-5 batch status and one digest in the next permitted normal run. Review existing mapping after discovery and preserve the old Activity entries when testing a new revision. | Local smoke tests cover existing schedule, digest timing after the mocked customer batch, mapping, and scoped state. Production confirmation is pending. |

## Rollback and production release

Immediately set `DD_CENTER_MODE=SIMULATION` or `DISABLED` and remove `DD_CENTER_URL` if the entry link needs withdrawing. Disable the Web App deployment if access needs revoking. Retain the event log and PDF fingerprints. For source rollback, restore the known reporting bundle from Git and preserve the existing trigger and workbook. If an email has an unclear outcome, use its displayed pilot reference and evidence from the sender's mailbox or Workspace administrator. A successful MailApp return is submission evidence, not delivery confirmation.

### Production release candidate

The operator accepted the slide-first UI in live SIMULATION. The current production workflow requires the React UI and the Advanced Gmail service. Follow [Draft and send from Gmail](#draft-and-send-from-gmail) and the [React deployment runbook](report-center-react-deployment.md#manual-deployment-and-rollback).

To pause new production drafts, restore `DD_CENTER_MODE=SIMULATION` or `DISABLED`. Gmail drafts and scheduled messages already in the operator's mailbox can still be sent from Gmail. Inspect Gmail Drafts and Scheduled as part of an incident response and preserve the Distribution Log.

### Repeat an approved simulation

In `SIMULATION`, open the same eligible report revision and select **Run simulation again**. Open the fresh PDF, review the email, acknowledge the review, and select **Approve & simulate**. The Distribution Log keeps the original attempt and records a new attempt linked to it. If another operator session completes a repeat first, refresh and start a new review. Reconcile any unresolved simulation in Activity before repeating it. The repeat action is available in the slide-first React UI and uses the simulated transport.

### Monthly internal digest

The monthly trigger sends an Indonesian review digest with a plain-text fallback. **Buka Report Center** is the primary action when `DD_CENTER_URL` is a valid Web App `/exec` URL. The workbook recap is the secondary link. Draft PDFs open through the protected workflow in Report Center.

The digest reads batch results for the billing month and checks the active report revision, saved billing blockers, Sales PIC, production distribution eligibility, and production attempts. It groups reports that can enter review and those that require action. It counts already submitted reports in the total and explains them separately. A batch with only customer processing failures gets a failure summary. A batch that aborts before recording completion follows the existing retry and error path.

For a modular deployment, update **DatadogMail.gs** and **DatadogDigestTemplate.gs**. For a bundled deployment, update the combined server bundle. The trigger sends one digest after the monthly batch completes. Local tests exercise the send path with mocked mail and render the six preview scenarios without delivery.

### Draft and send from Gmail

1. For a modular Apps Script install, update [DatadogReportCenter.gs](../apps-script/src/DatadogReportCenter.gs), [DatadogGmailDraft.gs](../apps-script/src/DatadogGmailDraft.gs). For a single-file install, replace [datadog-report.gs](../apps-script/datadog-report.gs). Install the rebuilt [React HTML](../apps-script/ReportCenterReact.html) as **ReportCenter** and keep **ReportCenterPdfRuntime** in the project. Use one server layout.
2. Add the Advanced Gmail service **Gmail API v1** using the identifier `Gmail`. With a standard Cloud project, enable Gmail API in that project as well. For an explicit manifest, keep existing permissions and include `https://www.googleapis.com/auth/gmail.compose` (create drafts), `https://www.googleapis.com/auth/gmail.readonly` (inspect Sent) and `https://www.googleapis.com/auth/script.scriptapp` (manage the reconciliation trigger). Use the configured Berca operator for authorization. The UI checks both Apps Script user identities. The reconciler also checks the effective trigger owner and Gmail profile against `DD_CENTER_OPERATOR_EMAIL`. [Advanced Gmail service](https://developers.google.com/apps-script/advanced/gmail) · [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes) · [ScriptApp permissions](https://developers.google.com/apps-script/reference/script/script-app).
3. After rollout authorization, run `installReportCenterGmailReconciliation` once from the Apps Script editor while signed in as the operator. Confirm one `reconcileReportCenterGmailScheduled_` time-driven trigger with a 15-minute interval in **Triggers** and check its **Executions**. The installer is safe to rerun as the same operator. Installable triggers run as their creator and can pick up saved editor code before a versioned web app deployment. Removing this new trigger stops periodic checks; the operator can still verify in Activity. Keep the monthly trigger as configured. [Installable triggers](https://developers.google.com/apps-script/guides/triggers/installable).
4. After separate production-test authorization, use an eligible test revision. In **PRODUCTION**, review Slides and the final PDF, acknowledge the Sales PIC, and select **Approve & create Gmail draft**. In Activity, select **Open in Gmail** to open the operator's Drafts folder. Find the draft by its subject and the reference shown in Activity. Keep the reference in the body and the approved PDF attached. Use the approved Sales PIC in To and add authorized internal CCs. Edit or schedule in Gmail and send manually.
5. Return to Report Center and check Activity. It reconciles automatically on load and return, with a bounded batch and cooldown, plus the 15-minute trigger. **Verify in Gmail Sent** runs an on-demand check. **Sent** means Report Center found a matching message in the operator's Gmail Sent. Delivery to the recipient requires separate confirmation. The app archives the verified approved PDF; if Drive archiving failed, use **Save final PDF** in Activity after restoring access.

The Gmail REST API provides a stable draft resource ID but replaces the underlying message on draft updates and creates a new message ID on send. The chosen Apps Script service provides no documented compose deep link. Google documents search by RFC Message-ID, but native Gmail edit/send persistence of a custom MIME header or supplied RFC Message-ID has not been verified. Use the body reference for sent correlation and the stable draft ID for draft recovery. [Gmail draft lifecycle](https://developers.google.com/workspace/gmail/api/guides/drafts) · [Gmail draft resource](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.drafts) · [Gmail search and filtering](https://developers.google.com/workspace/gmail/api/guides/filtering).

- **Verification required** covers a missing draft or Sent match, conflicting Sent matches, changed routing or PDF, stale approval, and incomplete Gmail verification. If a match is missing, check Gmail Drafts, Scheduled and Sent with the reference. If the draft still exists, restore the reference, assigned To and approved attachment before sending. An unresolved attempt retains its reservation across revisions for that customer and period. When recovery cannot establish what happened, retain the audit evidence and escalate to the operator or Workspace administrator.
- Sent evidence includes the matched message ID, actual From, To, CC and any Bcc Gmail exposes, subject, date and body. Oversized bodies are truncated in Sheets, marked as truncated and fingerprinted in full. Visible Bcc and external CC are flagged under the existing routing rules. Only the operator's Sent copy is observable. A scheduled message becomes verifiable once it is indexed in Sent with its reference. Duplicate matching messages visible at verification time are flagged. Later sends after an attempt closes are outside the pending scan.
- Native Gmail edits and sends occur outside Report Center. Local coverage uses synthetic Gmail and Apps Script responses. Validate actual Workspace scopes and mailbox identity, the Gmail handoff on desktop and physical iPhone, native edit/send/signature/scheduling, Sent indexing and visible Bcc, and successful scheduled execution with separate authorization.

### Customer folders and short names

- Set `DD_REPORT_FOLDER_ID` to the existing **Usage Reports** folder. Keep **Customers** and its output folders restricted to the intended internal audience. The generator rejects non-restricted destinations. Verify effective access with the authorized Workspace account before generating or archiving customer files.
- Update `DatadogReport.gs`, `DatadogBatch.gs`, `DatadogReportCenter.gs`, and the slide-first React HTML together, or use the combined server bundle and React HTML. Run `setupDatadogCustomers()` to initialize column L without starting a batch. In **Customers**, set a short name such as **AMMAN**. Blank values fall back to the registered name. The legal name remains on the report. Saved folder associations use the account scope.
- New generation stores working artifacts under **Customers / Customer / Year / MM - Month / Working**. The existing year folders and file IDs stay usable. A submitted production PDF is copied from the approved attachment to the month folder. A superseded final PDF moves to **Working** with its revision in the filename.
- If mail was submitted and the archive write failed, open **Activity** and select **Save final PDF** after correcting Drive access. The archive retry reads and verifies the approved private PDF and makes no mail call. For an ambiguous send, reconcile first. **SIMULATION** and **PILOT** never publish a final PDF in the shared report archive.

### Preview storage inside Usage Reports

The approved Shared Drive preview audience is the configured Berca operator and Shared Drive Managers. A folder with Limited access can still expose folder metadata to some members of its parent. The server checks the folder's location, Limited access status, and effective permissions on both the folder and the PDF. It rejects other content access, including direct grants to additional users and group, domain, link, or published viewers.

1. Record the previous `DD_CENTER_PREVIEW_FOLDER_ID` for rollback. With the existing **Usage Reports** ID in `DD_REPORT_FOLDER_ID`, enable **Drive API v3** as the Apps Script advanced service with identifier `Drive`. For a standard Cloud project, enable the Drive API on that project as well.
2. Update `DatadogReport.gs` and `DatadogReportCenter.gs`, or the combined server bundle. Run `setupReportCenterSharedPreview()` from the Apps Script editor as the configured operator. A Shared Drive Manager can run this as the operator or enable Limited access on **_Report Center Review** ahead of time. The setup routine verifies the folder before writing `DD_CENTER_PREVIEW_FOLDER_ID`. If it reports extra access, review the folder's direct permission grants before retrying.
3. Deploy a new version of the existing private Web App in `SIMULATION`. From the same `/exec`, create a new final PDF, confirm its parent is **_Report Center Review**, and verify inline preview, the Drive link, and simulated approval. Use an authorized Workspace test account to confirm customer content remains unavailable to regular Shared Drive members.
4. To return to private My Drive storage, restore the previous property value and generate a fresh review PDF. Existing PDFs stay in their respective folders.

## Integrated Report Center UI update

This section documents the earlier vanilla UI release. For the Gmail-native workflow, follow the [React deployment runbook](report-center-react-deployment.md#manual-deployment-and-rollback).

This update uses the existing Apps Script web app and private Drive preview. The document, delivery panel and queue use the approved neutral palette, embedded Geist and Berca wordmark. Mobile keeps a queue and report view with Document and Delivery panes. Billing and mapping blockers appear alongside the report status. An empty filtered queue offers filter recovery without discarding the selected report.

The previous reconciliation endpoint accepted `Confirmed sent` on a SIMULATION attempt. The server now reads the mode stored on the attempt and rejects a sent confirmation unless the attempt is PILOT or PRODUCTION. The interface only offers a sent confirmation for those historical modes. That action records an outcome and does not send mail. Historical records are preserved, including any contradictory SIMULATION entries, which the UI identifies as inconsistent. The production send guard remains locked.

### Update the existing deployment manually

1. Record the web app's current deployment ID, numbered version and execution/access settings. Keep `DD_CENTER_MODE=SIMULATION` during verification. Use the existing project and leave the monthly trigger, digest configuration, manifest, and preview folder permissions intact.
2. If the project uses individual server files, replace only `DatadogReportCenter.gs` with `apps-script/src/DatadogReportCenter.gs`. If it uses the single generated server file, replace that existing file with `apps-script/datadog-report.gs`. Use the same variant already in the project so the server functions are defined once.
3. Replace the full contents of the existing HTML file named `ReportCenter` with `apps-script/src/ReportCenter.html`. The assets are embedded. Save both changes before opening deployment management.
4. Choose **Deploy → Manage deployments**, select the current web app deployment, click **Edit**, create a **New version**, and click **Deploy**. Preserve its authorized execution and access settings and keep using its existing `/exec` URL. Record the new numbered version beside the source revision. If reverting, select the recorded prior version for the same deployment and treat the older reconciliation UI as affected by the old bug.
5. As the authorized operator, open the existing `/exec` on desktop and mobile. Check the SIMULATION banner, queue filter and reset, a blocked report's reason, the private PDF link and actual recipient in Delivery. If there is a legitimately unresolved SIMULATION attempt, verify that only **Confirmed not sent** is offered. Use an eligible revision without an existing simulation only if another simulated approval is authorized. The regular day-5 batch and existing operator digest should be checked at the next normal run.

### Local verification

- `node apps-script/tests/report-center.test.cjs` passed with mocked Apps Script services, including mode-bound reconciliation, the production send lock, preview integrity checks, duplicate handling, monthly schedule, and the internal digest.
- `node apps-script/tests/report-center-browser.cjs` passed at 320, 390, 768, 1280, and 1440 CSS px using local Chromium and a mocked Apps Script bridge. It checks mobile blockers, empty search recovery, keyboard activation, the preview prerequisite, distinct recipients, and mode-specific reconciliation choices. Representative images are in `output/report-center-integrated/` when `REPORT_CENTER_SCREENSHOTS` is set to that directory.
- The implementation review checked names for controls, focus styling, wrapping, touch targets, text status, and responsive reflow against the bundled Vercel Web Design Guidelines. Real Apps Script iframe behavior, iOS Safari, assistive-technology use, private Drive access, and the normal monthly run remain manual verification for this update.

## Workspace preflight

- Candidate `1a9bd39`: bundle parity and local mock tests reran successfully. The existing Apps Script project was located in the authorized Berca browser session and has a modular server layout.
- In the live deployment dialog, **Execute as: User accessing the web app** and **Who has access: Only myself** were observed together. The dialog was closed without deploying. The browser control session stopped responding during source transfer after an unsaved server-file stub appeared. Reopen the editor and check the stub before staging again. No numbered deployment or live app execution was verified.
- Before another transfer, use the Editor view directly. Avoid recording Script Properties values. The settings accessibility view may surface secrets. Confirm the private preview folder and OAuth scopes with the operator. Stage A application access checks and Stages B–E remain pending. No batch, pilot email, or production distribution was initiated.

## Live SIMULATION verification — 2026-12-10

The operator's existing authenticated Chrome session opened the deployed app and showed the SIMULATION banner. Reports listed two revisions for the same customer (November 2026 v1 and October 2026 v4); both lacked verified billing-review metadata and were blocked. Customers listed two accounts and changing the selection worked. The tested customer's Sales PIC fields were blank and distribution eligibility was unchecked. No mapping was saved.

The October revision opened in Google Slides. The source deck showed a shared-externally indicator, so it was not edited. PDF export completed in the live app, the Drive viewer opened the 17-page preview, and its sharing control indicated private to the operator. The subject and body were editable and the test text was discarded by reloading. Approval remained disabled. Activity opened and showed no distribution activity. A 440 × 956 emulated viewport and desktop captures showed the mode and blocked state; the narrow report selector can clip the revision suffix. Screenshots were captured in the live test conversation. Opening the exact temporary preview and invoking the recoverable Move to trash action was attempted; its final state was not independently confirmed.

Stale-preview rejection, approval, simulated distribution, duplicate prevention, and populated distribution history remain blocked pending one eligible revision with billing metadata and a verified enabled Sales PIC. A second-account denial and mobile Drive handoff are also pending. No batch, real email, deployment settings, or trigger actions were performed. Do not advance to the controlled email pilot yet.

## Follow-up for AMMAN November

- The original digest link validator rejected the observed Workspace URL. The local fix accepts both `/macros/s/…/exec` and `/a/macros/<domain>/s/…/exec` on the exact HTTPS `script.google.com` origin, with no query, fragment, or extra path. Automated regression checks passed. Live digest configuration and sending were not exercised.
- Update only `apps-script/src/DatadogMail.gs` and `apps-script/src/DatadogUsageInvestigation.gs` in the modular Apps Script editor. Save, then run `regenerateNovember2026AmmanReport()` once from the editor. It requires a uniquely matched AMMAN account and roster row, respects an in-flight monthly batch, and creates a new revision through the standard generator even when no extra usage is reported. The previous completed revision remains in Drive and Report History. The function does not change eligibility or send a digest. A report with recorded blocking billing issues remains blocked. A second run is rejected after the revision and draft PDF have both been saved with review metadata.
- Point the existing private Web App deployment to a numbered new version via **Deploy → Manage deployments → Edit → Version → New version → Deploy**. Preserve the operator-only access, execution identity, triggers, and `SIMULATION` setting. Record deployment version and code commit. Confirm the new revision in Report Center before continuing. If configured manually, `DD_CENTER_URL` may use the validated domain-prefixed URL.
- In **Customers**, choose AMMAN and enter the Sales PIC name and exact Berca address verified through the internal account owner or directory. Check **Eligible for distribution** only after that verification, then save. Run stale-preview rejection before the first successful simulation; follow with one simulated approval, a duplicate attempt, and Activity/log verification. Check access from a signed-out or separate unauthorized session. No follow-up live simulation has been run on the updated deployment yet.
- Live read-only check of the previously flagged October v4 source deck found **General access: Anyone with the link · Viewer**. No sharing settings were changed. The authorized audience has not been confirmed. Verify the intended policy with the report owner, and inspect the November replacement separately before using it for the pilot.
- UI/UX refinement backlog: the narrow report selector can clip the revision suffix for long customer names. Defer cosmetic changes until functional pilot completion.

## Live SIMULATION follow-up after redeployment

The authenticated operator reloaded the deployed Report Center and saw the SIMULATION banner and AMMAN November 2026 v2. The prior missing-billing-metadata warning was absent. Customers displayed populated PIC name and email fields for AMMAN. Reports still displayed `Blocked` and `Distribution blocked until a Sales PIC is assigned and enabled.` The implementation requires the stored `Distribution eligible` value to be boolean true in addition to both PIC fields being populated. The persisted value was not independently inspected. The operator should verify and save the eligibility checkbox in Customers and confirm Reports no longer shows this blocker.

Activity opened and showed `No distribution activity yet.` Stale preview rejection, approval, simulated submission, duplicate prevention, and a corresponding Distribution Log event could not be verified while the report was blocked. No mapping, deck, sharing permissions, mode, Script Properties, or deployment settings were changed. No send action was invoked. Desktop evidence was captured in the test conversation. Keep the email pilot paused until the remaining SIMULATION checks pass.

## Automated verification

- `./apps-script/build-report.ps1` rebuilds the bundle. `node apps-script/tests/report-center.test.cjs` checks source parity and exercises server authorization, billing gates, frozen inputs, quota and PDF checks, mode restrictions, mock transport, roster isolation, digest behavior, and schedule.
- `node apps-script/tests/report-center-browser.cjs` uses Playwright with an inline fake Apps Script bridge and blocks network requests. Set `REPORT_CENTER_PLAYWRIGHT` to the installed Playwright package directory if it is not resolvable normally, and `REPORT_CENTER_CHROME` to an installed Chrome executable when using system Chrome. Screenshots default to `output/report-center-pilot`.
- No local test accesses Workspace, downloads a native Google PDF, or calls a real mail service.

Local evidence: both commands passed. Browser viewports were 1440×900, 1280×720, 768×1024 and 390×844. The first browser run timed out on an exact accessible label. Explicit labels fixed the problem. Visual inspection found that the report state could be clipped on the mobile selector, so the state now appears on a separate line. Screenshots include Reports and approval at all four sizes and Customers and Activity on mobile. Server failures injected included a missing PDF, exhausted quota, a concurrent send attempt while reserved, an ambiguous MailApp result, and an interruption after the transport returned but before the outcome was saved. No automated check proves native PDF privacy, Workspace OAuth, or inbox delivery.

References: [Web App deployment](https://developers.google.com/apps-script/guides/web), [deployment access and execution settings](https://developers.google.com/apps-script/manifest/web-app-api-executable), [identity availability](https://developers.google.com/apps-script/reference/base/session), [MailApp](https://developers.google.com/apps-script/reference/mail/mail-app), [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas).

### 2026-12-10 Playwright verification

| Check | Result | Evidence |
| --- | --- | --- |
| Signed-out access | PASS | The deployed `/exec` URL redirected an isolated Playwright context to `accounts.google.com`. The Report Center did not render. |
| Signed-in unauthorized account | BLOCKED | No separate authenticated account was available. The signed-out redirect does not exercise the server-side operator allowlist. |
| AMMAN November 2026 v2 eligibility | BLOCKED at last authenticated checkpoint | Sales PIC fields were populated and the report still showed the mapping gate. Source requires the stored eligibility value to be boolean `true`. The persisted value and the cause of the live block remain unverified. No implementation defect was confirmed. |
| Stale preview, approval, simulation, duplicate prevention, Activity and Distribution Log | BLOCKED live | Both the default and isolated Playwright contexts reached Google Sign-In. No authorized browser attachment was available. `node apps-script/tests/report-center.test.cjs` passed locally. The previous authenticated Activity view contained no events. |

Manual continuation in SIMULATION: verify AMMAN's existing Sales PIC and save **Eligible for distribution** if it is off, then reload Reports and select November 2026 v2. If the same gate persists, record the reloaded checkbox state and exact message. Open an exported PDF, save a reversible edit in Slides, and try approving the old preview. Expect `Slides changed. Export again.` Restore the edit, export and open a fresh PDF, and simulate approval once. Check that the same revision cannot be submitted again and that Activity and Distribution Log show one attempt with `Sending` and `Simulated` events sharing the attempt ID. Use a separate signed-in non-operator account to verify access denial without any report data. Keep the email pilot paused pending live verification.

### Operator-reported live simulation result

On 2026-12-10 at 17:02 WIB, the operator provided Activity output for AMMAN November 2026 v2 showing `SIMULATION · Sending` and `SIMULATION · Simulated`. This confirms that an approval passed the eligibility gate, reached simulated completion, and appeared in Activity. The operator did not report what cleared the earlier eligibility block. The pasted Activity output does not show attempt IDs. Independently comparing the two events in Distribution Log, rejecting a stale preview, verifying duplicate prevention live, and testing a signed-in non-operator account remain open. Keep the email pilot paused pending those checks.

The operator subsequently confirmed that the Distribution Log entries were present. The exact attempt ID match has not been reported.

### Operator-confirmed live SIMULATION checks

| Check | Result | Evidence |
| --- | --- | --- |
| Duplicate submission | PASS | Operator screenshot shows AMMAN November 2026 v2 at `SIMULATION · Simulated`, with a rejected repeat submission: `This report already has a completed or unresolved distribution attempt.` |
| Stale PDF preview rejection | PASS | Operator confirmed the live checklist passed. No screenshot or exact error text was supplied for this test. |
| Signed-in non-operator access | PASS | Operator confirmed the live checklist passed. The denial message was not supplied. |

The earlier Playwright limitations remain part of the verification record. The operator also confirmed the presence of Distribution Log entries. The shared evidence does not include the attempt IDs, so the ID match has not been independently checked. The screenshot shows SIMULATION mode. The one-recipient email pilot requires explicit operator approval before changing modes or sending. Production distribution remains locked.

### Stage D authorization and manual execution

The operator explicitly authorized one actual pilot email for AMMAN November 2026 v2, addressed only to the configured operator. The operator executed the manual procedure below. See the verification results that follow. Production distribution remains locked.

1. In `Distribution Log`, compare the `Attempt` column for AMMAN November 2026 revision 2, filtering the `Sending` and `Simulated` events to `SIMULATION` in `Snapshot JSON`. They must share one attempt ID. Confirm no previous `PILOT` attempt requires investigation. Report the match without copying the full snapshot.
2. In Apps Script **Project Settings → Script properties**, change only `DD_CENTER_MODE` from `SIMULATION` to `PILOT`. Save and reload the existing `/exec` URL. No redeployment is required. Verify the pilot banner and operator-only destination.
3. Select AMMAN November 2026 v2, export a new PDF preview in PILOT mode, open it, and download the exact preview PDF. Record its displayed filename, subject, edited body, pilot reference, and `To` address. The separate Sales PIC display is mapping information. Verify `To` matches the operator before clicking **Approve and send to operator** once.
4. After the submission result appears, set `DD_CENTER_MODE=SIMULATION`, save, and reload to verify rollback. If the outcome is unclear, switch back to SIMULATION and inspect the existing attempt and mailbox evidence. Do not submit again.
5. In the inbox, confirm actual From and operator-only To, the approved subject and body plus the appended `Pilot reference`, and one PDF with the exact preview filename. Compare SHA-256 of the downloaded preview and downloaded attachment using `Get-FileHash -Algorithm SHA256 -LiteralPath <path>` for each file. The hex digests must match.
6. In Activity and Distribution Log, confirm one `PILOT` attempt with `Sending` and `Submitted` sharing one `Attempt` value. The approval snapshot must show revision 2, mode `PILOT`, and the operator as `approved.recipient`. The earlier `SIMULATION` attempt remains separate with its original ID. There must be no production distribution state or new production event. The inbox arrival establishes pilot delivery. Record evidence and the final mode before closing Stage D.

### Stage D live verification results

**PASS.** The operator performed the controlled Google Workspace pilot for AMMAN November 2026 v2 and reported the following results. Evidence is operator-reported. The email, full attempt IDs, and hash values are omitted from the repository.

| Check | Result | Observed evidence |
| --- | --- | --- |
| Prior SIMULATION history | PASS | The `Sending` and `Simulated` rows shared the same Attempt ID. |
| Mode and recipient enforcement | PASS | The PILOT banner appeared and the actual recipient was the configured operator only. |
| Inbox delivery and email content | PASS | One email arrived with the expected sender, recipient, subject, body, and pilot reference. |
| Attachment and PDF integrity | PASS | Exactly one attachment had the expected PDF filename. Its SHA-256 matched the approved preview. |
| PILOT distribution history | PASS | PILOT events shared the same Attempt ID and ended in `Submitted`. No PRODUCTION distribution was recorded. |
| Return to SIMULATION | PASS | The operator confirmed SIMULATION was restored after the pilot. |

Stage D is complete. Production distribution remains locked. The release criteria above still apply, including UI/UX refinement, final acceptance testing, and explicit production authorization.

## Approved FigCraft design implementation

The design-to-code candidate passed its local synthetic checks on 2026-12-11. See [UI implementation and manual deployment](report-center-ui-deployment.md) for evidence, exact copy targets, smoke tests, and rollback. Stage D evidence covers the preceding deployment. The updated UI still requires live SIMULATION acceptance in Google Workspace, including the private PDF handoff and a real mobile keyboard check.

## Send from Report Center

The React build sends production reports through Advanced Gmail `Users.Messages.send`. The Gmail service, mailbox identity checks, `gmail.compose` and Sent verification permissions above also apply here. The earlier draft procedure applies to legacy builds and open draft attempts. Simulation and Pilot show the recipient fields and the confirmation dialog. Simulation accepts editable internal To, Cc, and Bcc for rehearsal and records the simulated envelope. The save option can be selected during rehearsal, but Simulation never sends email or persists customer defaults. Pilot displays the locked operator address and leaves the save option disabled. It uses the existing operator-only test transport.

1. Review native Slides, then select **Compose email**. Report Center prepares the final PDF and opens it with the composer in the same review. Check the PDF and edit To, Cc and Bcc using allowed internal email domains. Edit the subject and message directly in the editorcn composer. Changing any recipient or message field clears the previous review acknowledgement. The composer supports bold, italic, underline and lists. Report Center sends formatted email with a plain-text fallback, and retains its existing link restriction.
2. Acknowledge the PDF and email, then select **Approve & send**. Check the period, revision, recipients, subject and attachment. The dialog flags a Sales PIC missing from To.
3. Optionally select **Save To, Cc and Bcc for future reports**. This starts unchecked at every confirmation. Preferences are saved by customer in Script Properties after Gmail returns a message ID. A changed Sales PIC or an invalid saved domain causes the next review to fall back to the current Sales PIC.
4. Select **Send email** and check Activity. **Submitted** means Gmail accepted the request. **Sent** requires Gmail Sent and PDF verification. A pending or unconfirmed attempt blocks another send for the same customer and period until reconciled. Bcc in Sent evidence depends on what Gmail exposes. The approval snapshot records the submitted Bcc separately.

Local verification uses synthetic mail and PDF fixtures. Before production rollout, verify authorized Workspace access and a controlled direct send, including recipients, Sent evidence and PDF archiving. Customer distribution still requires human review.
