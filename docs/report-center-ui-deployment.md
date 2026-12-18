# Report Center UI implementation and manual deployment

Status: local candidate. The approved native document is `output/report-center-product-design/Report Center — Product Design.figcraft`. The web app implementation keeps the approved horizontal desktop header, list-to-detail mobile navigation, private external PDF handoff, and review-before-approval structure.

The later inline preview candidate adds an HTML resource. Follow [inline PDF deployment](report-center-inline-pdf.md#manual-deployment-and-verification) when deploying the latest source.

## Source and trust boundaries

- `apps-script/src/ReportCenter.html` contains the entire HTML service UI, including the embedded Inter font and Berca wordmark, CSS, and controller.
- `apps-script/src/DatadogReportCenter.gs` applies the viewport metadata through HTML Service and exposes the actual recipient only from the authenticated attempt's existing reservation snapshot. Old attempts with no retained reservation display **Not recorded**. The UI does not derive past recipients from the current contact mapping.
- `apps-script/datadog-report.gs` is the generated equivalent for projects using the single server bundle. The build and mock suite verify source parity.

The UI adds an early block for duplicate or unconfirmed submissions and retains the explicit server approval call. Authentication, eligibility, revision checks, fingerprinting, PDF integrity, protected logging, locks, mode guards, and the monthly batch and digest paths stay on the server. Draft email edits are kept in memory for the current browser session, scoped to the selected report and recipient identity. The private PDF link opens separately. The label **Opened for review** records link activation rather than reading or delivery verification.

The approved mockup shows a sample account identifier in the mapping inspector. The application displays the account's name and keeps the internal identifier out of the UI. Native browser selectors replace mock custom menus. The real bottom inset comes from the browser, so desktop mobile emulation reserves the minimum 16 px rather than forcing the FigCraft specimen's 34 px. Long content grows naturally.

## Local checks

```powershell
& ./apps-script/build-report.ps1
node --test apps-script/tests/report-center.test.cjs
node apps-script/tests/report-center-browser.cjs
git diff --check
```

The browser harness uses synthetic records and blocks external HTTP requests. When using an installed Playwright module or Chromium outside the default search path, set `REPORT_CENTER_PLAYWRIGHT` to that module directory and `REPORT_CENTER_CHROME` to the browser binary. The optional `REPORT_CENTER_RECORD_VIDEO=1` requires the version-matched Playwright FFmpeg binary. Screenshots and the optional recording go to `output/report-center-implementation` by default.

The browser suite checks modal focus, hover and press, transitions and reduced motion, long content, viewport overflow, scrolling, keyboard navigation, visual viewport changes, and FigCraft anchors. It also covers export, stale recovery, email edits, mapping validation, approval and duplicate rejection, outcome filters, reconciliation by mode, empty states, pilot recipients, and the production lock. Backend mocks cover authorization, PDF and revision guards, distribution and reconciliation, and reporting regressions. None of these mocks verify the Workspace iframe or privacy of a live Drive file.

### Verification evidence

On 2026-12-11, the PowerShell build, Node backend mock suite, Chromium Playwright suite, and `git diff --check` passed. Playwright exercised the workflow at 320, 390, 768, 1280, and 1440 px and extended geometry and overflow coverage across 320, 375, 390, 430, 768, 1024, 1280, 1440, and 1920 px. The mobile detail transition initially created 12 px of horizontal document overflow. Clipping the transition at the viewport boundary preserved the motion and passed the repeat run. The suite also reproduced and verified corrections for a mapping selection refresh, an empty report queue on mobile detail, and duplicate feedback leaking across a server-observed mode change.

The full-resolution browser captures for Reports, Customers, and Activity are in `output/report-center-implementation`. The `comparison-desktop.png` and `comparison-mobile.png` files pair approved Reports renders with Chromium captures. `mobile-review.webm` records the synthetic review workflow. Visual review checked typography, heading and control alignment, report identity, PDF and email composition, and mobile action placement. Browser line wrapping, native selectors, and mobile safe-area insets can differ from the design mock. The visual viewport test emulates a keyboard resize. It does not establish real iOS Safari behavior. Live operator access, the private Drive handoff and a post-release scheduled run remain unverified for this UI version.

## Manual deployment

1. In the existing Apps Script project, record the current version number and deployment ID under **Deploy → Manage deployments**. Save copies of the existing `ReportCenter.html` and `DatadogReportCenter.gs` from the editor. Verify `DD_CENTER_MODE=SIMULATION` with the authorized operator. Keep all existing property values, manifest scopes, deployment execution identity, access permissions, and triggers.
2. For the existing modular installation, replace the full contents of the editor's **ReportCenter** HTML file with `apps-script/src/ReportCenter.html`. Replace the full contents of **DatadogReportCenter.gs** with `apps-script/src/DatadogReportCenter.gs`. Use the existing two files. For a single-bundle installation, use the same HTML file and replace the existing generated server file with `apps-script/datadog-report.gs`. Use one server layout to avoid duplicate globals.
3. Save, then choose **Deploy → Manage deployments → existing private web app → Edit → Version → New version → Deploy**. Preserve the existing operator access and execution settings. Record the numbered version and the source revision. Keep using its existing `/exec` URL and digest configuration.
4. Open the private `/exec` URL with the authorized operator. Verify the Simulation header, search/period reset, a blocked report, mapping visibility, and Activity. On one authorized test revision, verify private Slides/PDF opening, actual recipient and intended Sales PIC, stale-preview rejection after editing Slides, and the current revision before approval. Only exercise a simulated approval when the chosen revision is eligible and authorized for testing. Check that duplicate attempts remain blocked and the audit shows **Simulated**. Check a real iPhone for keyboard and safe-area behavior.
5. For web app rollback, edit the same deployment and select the recorded prior version. If the editor's saved source also needs reverting, restore the two recorded files or the previous bundle and HTML. Retain the trigger, digest URL, existing Script Properties, and audit log.

Google references: [Versioned deployments](https://developers.google.com/apps-script/concepts/deployments#edit_a_versioned_deployment), [HTML Service sandbox restrictions](https://developers.google.com/apps-script/guides/html/restrictions), and [HtmlOutput meta tags](https://developers.google.com/apps-script/reference/html/html-output#addMetaTag(String,String)).
