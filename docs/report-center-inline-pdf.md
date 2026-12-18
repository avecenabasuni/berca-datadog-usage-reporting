# Report Center private inline PDF preview

Status on 2026-12-11: implemented and verified locally. Workspace deployment and physical iPhone acceptance remain pending. Use SIMULATION for all acceptance checks.

## Decision and limits

| Approach | Compatibility and security | Performance and usability |
| --- | --- | --- |
| Authenticated Google Drive iframe | Drive owns the nested authentication and rendered contents. A local cross-site cookie surrogate showed a private viewer working top-level and requiring sign-in when embedded. This tests the browser mechanism, not Google Drive authentication. Report Center cannot inspect rendered bytes or read the viewer's failure state across origins. | Low app-side memory but viewer controls and embedded sign-in vary outside the app. Use the existing top-level private link as the fallback. |
| PDF.js through authorization-checked Apps Script RPC | Selected. Reuses the existing preview token, Drive file, sharing policy, and Apps Script identity. The browser verifies SHA-256 against the export response before passing the bytes to the bundled renderer. Approval independently reads and validates the attachment again. | Known page, zoom, fit-width, expanded-view, and failure states. The initial read transfers the whole file once per opening. Base64 adds about one third to payload size. |

The export metadata hides inline preview above 6 MiB. The server rechecks size before reading the blob, so changing the client metadata cannot bypass the limit. Six MiB represents 8 MiB of base64. The limit is a local design choice pending Workspace RPC measurements. The older benchmark's 18.47 MB/60-page PDF remains a Drive fallback in the app. Approval retains its separate attachment limit. Full screen fills the app frame, which avoids relying on iframe permission for browser fullscreen. Mobile uses the same review flow and a wrapping, touch-sized toolbar. The inline preview is a canvas renderer with no text selection, attachment navigation, or document form interaction. Open in Drive remains available for those cases and unsupported browsers.

The read RPC verifies the authorized operator and uses only the server-side token to resolve the file. It checks revision, report scope, mapping, mode, Slides modification time, private owner and ACL, media type, filename, size, and SHA-256. No new public endpoint, OAuth token exposure, sharing changes, persistent PDF storage in the browser, or CDN is required. Close clears the canvas and tears down the PDF worker. External asset URLs, document XFA, and annotation interactions are not used. The standard Drive fallback and approval have their existing separate authorization controls.

The runtime is Mozilla `pdfjs-dist@6.5.438` legacy main and worker, pinned together and locally bundled with its Apache 2.0 license. `apps-script/build-pdf-runtime.cjs` verifies the original package files by SHA-256 before compressing them into one Apps Script HTML resource. Keep the two upstream modules version-matched and re-run the browser tests whenever updating them. The approximately 748 KB runtime HTML is loaded lazily through an operator-authorized call. The app keeps a single active canvas with a backing-store budget of about 12 MB. That budget does not include other browser or worker allocations.

References. [Workspace guidance on Drive embedding and cookies](https://workspaceupdates.googleblog.com/2023/10/upcoming-changes-to-third-party-cookies-in-google-drive.html), [HTML Service sandbox](https://developers.google.com/apps-script/guides/html/restrictions), [Apps Script client-to-server calls](https://developers.google.com/apps-script/guides/html/reference/run), [HTML template source](https://developers.google.com/apps-script/reference/html/html-template#getRawContent()), and [PDF.js examples](https://mozilla.github.io/pdf.js/examples/).

## Local verification

The prior feasibility harness was rerun with PDF.js 5.4.624. Six loopback samples covered 8, 24, and 60 pages at 0.62, 5.46, and 18.47 MB. On desktop and mobile Chromium, first paint ranged from 186 to 1,557 ms. The same isolated harness was rerun with 6.5.438 and its loading-task cleanup API before integration. Those first paints ranged from 320 to 1,905 ms. Neither experiment measures actual `google.script.run` transfer or Drive latency.

The integrated Playwright suite exercises the app in an iframe surrogate with the packaged runtime. It checks first paint and rendered pixels from 8, 24, and 60 synthetic image-heavy pages (0.62, 5.46, and 3.31 MB), next page, zoom, fit, expanded view, 390 px iPhone sizing, restored focus, cancellation during loading, hash mismatch, worker and RPC failures, and Drive fallback. The Playwright regression suite and Apps Script backend mocks passed, including authorization, billing and approval gates, duplicate detection, digest and batch checks. The transport and Drive sessions are mocked. Physical iOS Safari, Apps Script CSP, and the deployment editor's acceptance of the runtime file are unverified. Browser and backend results should not be interpreted as live Google Workspace validation.

```powershell
& ./apps-script/build-report.ps1
node --test apps-script/tests/report-center.test.cjs
node apps-script/tests/report-center-pdf-browser.cjs
node apps-script/tests/report-center-browser.cjs
git diff --check
```

Use the existing `REPORT_CENTER_PLAYWRIGHT` and optional `REPORT_CENTER_CHROME` overrides if Playwright is outside the repository. Install matching WebKit with the Playwright CLI for the iPhone profile. Use `PLAYWRIGHT_BROWSERS_PATH` when the browser is installed in a non-default location. Local screenshot files are in `output/report-center-inline-pdf`.

## Manual deployment and verification

1. Record the current version and save copies of the existing `ReportCenter` HTML and `DatadogReportCenter.gs`. Keep `DD_CENTER_MODE=SIMULATION` and existing access, execution identity, triggers, and sharing. Use the same Workspace project and deployment.
2. Replace the editor's `ReportCenter` HTML with `apps-script/src/ReportCenter.html`. Add an HTML file named `ReportCenterPdfRuntime` and paste the full `apps-script/src/ReportCenterPdfRuntime.html`. In a modular project, replace `DatadogReportCenter.gs` with `apps-script/src/DatadogReportCenter.gs`. In a bundled project, replace the existing server bundle with `apps-script/datadog-report.gs` instead of adding the separate server module. The build helper stays local.
3. Save and use **Deploy → Manage deployments → existing private web app → Edit → New version → Deploy**. Preserve the current `/exec` URL, scopes and operator access. No new properties or separate Google Cloud project are required.
4. Sign in as the operator and export one authorized test revision. On desktop and physical iPhone Safari, open **Preview PDF**. Verify the filename, page changes, zoom, rotation or resize, full-screen mode, closure, and **Open in Drive**. Compare several pages with Drive on the same exported artifact. Start with a small export and also test an image-heavy export near 6 MiB when available. Use browser timing to record cold and warm first paint. Leave the default tracking protections enabled.
5. On an authorized disposable test deck, open an export, make a test Slides edit, then try to reopen the old preview and verify re-export is requested. Verify an unauthorized account cannot open the app or private artifact. Use one eligible SIMULATION revision if testing approval. Verify its attempt is `Simulated`. Do not send real email. Check the existing `/exec` link and record the new numbered version.
6. If the editor or runtime fails, roll back the same deployment to the prior version and restore the editor files as necessary. The prior version uses the private Drive preview. Retain audit and report history.
