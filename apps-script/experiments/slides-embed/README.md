# Private Slides viewer experiment

Local only. No changes to the build, existing viewer, approval or distribution. The three URL patterns are experimental. Never publish or broaden file permissions. Keep SIMULATION and existing access controls.

1. In the existing spreadsheet-bound Apps Script editor add only SlidesProbe.gs and SlidesProbeView.html. Save. Run setupSlidesProbe once as the configured operator. This creates two synthetic eight-page presentations in My Drive. Check Restricted and owner-only on both. Stop if access is broader. No deck IDs or links need to be sent to anyone.
2. Run openSlidesProbe and return to the bound Sheet. Check A (blue), B (red), then A for each viewer. Click Correct slide visible as soon as the correct first page appears. Record failures manually. A login screen or blank frame is not a pass. Times include human reaction. Results are in memory only.
3. For the actual web sandbox, optionally add this temporary first line inside the existing doGet function, replacing its empty parameter list with (e). Save only. Do not deploy or edit a versioned deployment.

    if (e && e.parameter && e.parameter.probe === 'slides') return slidesProbePage_();

Use Deploy > Test deployments > Web app. Open the editor-only /dev URL with ?probe=slides appended. Skip if unavailable. Test desktop and iPhone Safari with normal privacy settings. Restore the original doGet immediately after testing, before any future deployment. The normal /exec must stay unchanged.
4. Record first render and repeat times, next/previous responsiveness, touch, fullscreen, login prompts, A/B/A switching and whether Reload reflects a synthetic edit. Compare against Open Slides. A wrong deck after switching, unexpected access, autoplay or required privacy exceptions fails acceptance. If testing a signed-out browser, only open a synthetic deck link privately and expect no content. Do not share it.
5. Run forgetSlidesProbe to clear only the two user property references. Trash the two synthetic files manually. Remove both experiment files. No triggers or email are involved.

Local checks: from this directory run node test.cjs with Playwright available (REPORT_CENTER_PLAYWRIGHT, REPORT_CENTER_CHROME and PLAYWRIGHT_BROWSERS_PATH overrides supported). Chromium and WebKit passed with intercepted navigation, six route/deck combinations per engine, manual result handling, width checks and mocked access gates. No Google session, live frame, Apps Script runtime, real device or actual latency verified. A successful experiment still cannot verify PDF integrity or substitute for final PDF acknowledgement.
