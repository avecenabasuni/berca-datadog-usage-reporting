# Report Center slide-first review

Status on 2026-12-13: native-only React candidate. A private Google session and a physical iPhone remain unverified.

## Workflow

The viewer requests authorized metadata with includeFirst=false. Google Slides renders the deck and controls navigation. The toolbar shows the total slide count. Refresh Slides reloads the frame and checks the source. A changed source stamp replaces the frame and invalidates the review. For a blank frame, sign-in prompt or thumbnail filmstrip, open the Google Slides editor using Edit in Google Slides. No publication or sharing change is needed.

The embedded viewer has no documented current-page callback for synchronizing a separate next-slide thumbnail. The React client does not generate, prefetch or display PNGs. Older server endpoints remain compatible with prior deployments. Keep DD_CENTER_WARM_SLIDES unset or false to avoid optional server-side generation during draft creation.

Prepare email creates the draft without exporting. Review final PDF prepares the exact attachment. Approval requires human review of that PDF. The server verifies the source before and after export, at read time and before reserving distribution.

The opaque stamp binds the report scope, month, deck, report revision, Drive modification time, page IDs, and Google Slides revision ID when provided. Google only returns its revision ID when the requester can edit the deck. The server still checks Drive time and page IDs when this field is absent. Google Slides and MailApp do not share an atomic transaction. The final PDF's existing SHA-256, Sales PIC, mode, eligibility, and approval fingerprint checks continue independently.

[Thumbnail API](https://developers.google.com/workspace/slides/api/reference/rest/v1/presentations.pages/getThumbnail) · [Presentation revision ID](https://developers.google.com/workspace/slides/api/reference/rest/v1/presentations#Presentation) · [Advanced Slides service](https://developers.google.com/apps-script/advanced/slides) · [Slides quotas](https://developers.google.com/workspace/slides/api/limits)

## Manual deployment

For this native preview update alone, an existing slide-first installation only needs the rebuilt React HTML in **ReportCenter**. Keep the existing modular server files. Never install the combined server alongside the modules. Remove any experimental probe route before deployment.

1. Record the current private deployment version and save copies of the existing HTML **ReportCenter** and server file. Keep DD_CENTER_MODE=SIMULATION.
2. In the existing Apps Script project open **Services → + → Google Slides API → Add**. Use identifier Slides and version v1. Apps Script enables the API automatically on its default Cloud project. If this project already uses a standard Cloud project, enable Google Slides API in that same project when required. A manifest with explicitly listed scopes needs an accepted Slides or Drive scope and the existing script.external_request scope for the server's fetch.
3. Replace **ReportCenter** with [ReportCenterReact.html](../apps-script/ReportCenterReact.html). Replace the modular [DatadogReportCenter.gs](../apps-script/src/DatadogReportCenter.gs) or the existing [single server bundle](../apps-script/datadog-report.gs). Keep **ReportCenterPdfRuntime**, or add it from [ReportCenterPdfRuntime.html](../apps-script/src/ReportCenterPdfRuntime.html) if it was never installed.
4. Save, then choose **Deploy → Manage deployments → existing private Web App → Edit → New version → Deploy**. Preserve the existing URL, trigger, access settings, and execution identity. Complete authorization if prompted.
5. On desktop and physical iPhone Safari, open one authorized test report. Verify the actual native deck opens without a login prompt. Switch customers and check the displayed deck. Check the slide count and editor link. Leave DD_CENTER_WARM_SLIDES unset or false to avoid generation-time thumbnails. Edit one slide in a disposable presentation and return or select **Refresh Slides**. Check that the old PDF and approval are invalidated. Review the new PDF and its private Drive copy, then check **Review email**. If testing approval, use one eligible revision in SIMULATION and verify Activity. No live mail is needed.
6. For rollback, select the recorded version in the same deployment and restore the saved editor files if needed. Preserve the schedules, Drive permissions, and audit history.

[Enable advanced services](https://developers.google.com/apps-script/guides/services/advanced) · [Versioned deployments](https://developers.google.com/apps-script/concepts/deployments#edit_a_versioned_deployment)

If the page reports a missing server function, or an older frontend shows `Cannot read properties of undefined (reading 'apply')`, verify that the three slide-first functions are top-level in the active server version: `getReportCenterSlideManifest`, `readReportCenterSlide`, and `prepareReportCenterEmail`. Update the HTML and the server together, then select **New version** on the existing deployment. Changing editor files alone does not replace an older version served at the `/exec` URL. If the page instead says `Enable the Advanced Slides service to preview this report`, the server function is present and the Slides service must be enabled.

## Local verification

2026-12-13: TypeScript and production build passed. Desktop Chromium and iPhone-profile WebKit passed with intercepted Google frames, no cover or image reads on initial review, responsive toolbar, refresh, PDF review and approval checks. These results do not establish live iframe rendering.

### Windows browser QA (Git Bash, repository root)

Use the existing local Playwright cache, installed Chrome, iPhone-profile WebKit and axe. This is the environment from `output/slide-speed/run.sh`; no install or live account is required. The npm cache key and temporary paths are machine-specific. If a check fails, stop and point that variable at the existing installation. Do not silently skip axe. The build regenerates `apps-script/ReportCenterReact.html`; check for local edits first.

```bash
(
  set -e
  export REPORT_CENTER_PLAYWRIGHT="$(cygpath -m "$LOCALAPPDATA")/npm-cache/_npx/9833c18b2d85bc59/node_modules/playwright"
  export REPORT_CENTER_CHROME='C:/Program Files/Google/Chrome/Application/chrome.exe'
  export PLAYWRIGHT_BROWSERS_PATH="$(cygpath -m /tmp/report-center-playwright-media)"
  export NODE_PATH="$(cygpath -m /tmp/report-center-qa/node_modules)"
  export REPORT_CENTER_AXE="$NODE_PATH/axe-core/axe.min.js"
  export REPORT_CENTER_UI_OUTPUT="$(cygpath -m "$(mktemp -d)")"
  echo "QA artifacts: $REPORT_CENTER_UI_OUTPUT"
  node -e 'const fs=require("fs"),pw=require(process.env.REPORT_CENTER_PLAYWRIGHT); for(const p of [pw.webkit.executablePath(),process.env.REPORT_CENTER_CHROME,process.env.REPORT_CENTER_AXE]) fs.accessSync(p)'
  (cd apps-script/report-center && npm run build)
  node apps-script/tests/report-center.test.cjs
  node apps-script/tests/report-center-react-browser.cjs
)
```

Require both `desktop: PASS` and `iphone: PASS`; inspect axe results and screenshots in the printed directory. This uses synthetic fixtures, not a deployed Workspace session.

### Scope and previous results

Run the Apps Script build with `apps-script/build-report.ps1`, the React build with `npm run build` in `apps-script/report-center`, and the Node backend and vanilla/PDF/React browser tests under `apps-script/tests`. The React harness uses a sandboxed local iframe, a synthetic slide image, a real 24-page PDF rendered with PDF.js, and a callback-shaped Apps Script bridge. Captures are in `output/report-center-slide-first`. Real authentication, Google thumbnail delivery and latency, the production iframe, and hardware Safari remain deployment acceptance checks.

Historical PNG viewer results before the native-only change follow. The backend and both legacy browser suites passed. The slide-first suite passed in desktop Chromium and iPhone-profile WebKit. It verified automatic preview, ignored stale responses during customer switching, thumbnail and keyboard navigation, zoom and full-window controls, refresh invalidation, binding the new PDF to the refreshed source, preserving email edits, duplicate-click protection, Activity, and the Production lock. The backend suite also rejected approval after a Slides revision changed with unchanged Drive modification time and no audit reservation. After the loading changes, backend mocks and both React browser profiles passed, including a desktop fallback without a bundled cover and 24 automated accessibility checks across both profiles. With a synthetic 160 ms bridge delay, median first-slide latency fell from 371 to 171 ms. This measures local round trips, not Google rendering or deployed latency. Update DatadogReportCenter.gs and the React HTML together for the bundled cover.

## Loading and motion verification, 2026-12-13

The React client uses the supplied circular Berca logo at 80 px during startup and 40 px in the expanded sidebar. Both surfaces use a 288 px derivative of the original PNG. An animated mask traces the outer ring, reveals the red panels and then uncovers the original BERCA lettering. The assembled logo gently lifts during longer initialization. Reduced motion displays the complete mark immediately. Startup and the expanded sidebar credit Avecena Basuni in the operator UI only. Typography remains Geist. Startup ends when the initial snapshot resolves or fails. Only the secondary startup indicator has a visual delay. The queue placeholders are for the initial read. Subsequent local filtering is synchronous. Activity refresh retains rows. Email preparation uses a separate busy state from snapshot reads. Approval and settings feedback continue to depend on server results. No distribution rules changed.

Slide selection clears the previous frame and shows a document placeholder during metadata and iframe loading. The iframe load event cannot confirm authenticated content. A 30-second wait offers a frame retry. The RPC deadline remains 90 seconds. PDF generation is indeterminate and local rendering uses the existing canvas completion signal. Reduced motion removes shimmer, rotation and entry effects.

The production build, backend mock suite and React browser suite passed using synthetic documents in Chromium and WebKit with an iPhone profile. All 35 axe scans returned no violations for the configured WCAG A/AA tags. Tests covered held startup, reduced motion during startup, switching, email preparation, PDF export, simulation, settings save, Activity refresh and failed requests. Browser recordings include held responses and test interactions. No authenticated Workspace session, physical phone, real delivery or deployment was used.
