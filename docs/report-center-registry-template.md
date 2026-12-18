# Report Center registry adaptation

Status: implemented and verified with local synthetic fixtures. Workspace deployment and live verification are pending.

## Template selection

| Rendered reference | Finding | Decision |
| --- | --- | --- |
| [shadcn sidebar-09](https://ui.shadcn.com/view/new-york-v4/sidebar-09) | 48 px workspace rail, 350 px combined sidebar, searchable inbox rows and sticky breadcrumb | Import the official source and use the inbox as the review queue |
| [shadcn sidebar-11](https://ui.shadcn.com/view/new-york-v4/sidebar-11) | A hierarchical sidebar suited to browsing files and folders | Keep the flat queue because each item is an independently reviewable report |
| [shadcn dashboard-01](https://ui.shadcn.com/view/new-york-v4/dashboard-01) | Dashboard with KPI cards, a chart and a complex data table | Keep the existing registry table and master-detail inspector for direct mapping and audit work |
| [shadcn.io Sidebar Email Client](https://www.shadcn.io/blocks/sidebar-email-client) | Community mail interface, with the preview marked Pro | Reviewed the rendered block. No community assets or source were imported |

The official CLI `shadcn@4.24.1 add sidebar-09 --yes` imported the complete block into isolated staging. The worktree adaptation uses the actual Sidebar, Sheet, Tooltip, Separator and Breadcrumb modules, with the block composition carried into [workspace-shell.tsx](../apps-script/report-center/src/components/workspace-shell.tsx). The public block draws skeletons in its detail area. Report Center uses that area for Slides, Final PDF and Email. The inbox filter and account menu give way to reporting periods, application sections and a visible operating mode. The mobile shadcn Sheet navigates sections. The report and customer lists retain list-to-detail navigation.

The global Codex MCP server uses `cmd.exe /d /c npx --yes shadcn@4.24.1 mcp`. The native stdio launch was verified by initialization, tool enumeration and a registry search for `sidebar-09`. Codex loads the new entry in a new session. The official agent skill was installed at `C:\Users\User\.codex\skills\shadcn` from `shadcn-ui/ui@c666d3cf934de461faf5ebfb24717cf06ab3bbd5`. The pre-existing guidance in `.agents/skills/shadcn-ui` remains available. [MCP setup](https://ui.shadcn.com/docs/mcp) · [Agent skill](https://ui.shadcn.com/docs/skills)

## Frontend audit and adaptation

| Area | Previous frontend | Registry adaptation |
| --- | --- | --- |
| Components | Genuine shadcn Button, Dialog, Input, Skeleton, Sonner, Switch, Table, Tabs and Textarea | Retain these components and add registry Alert, Empty, Sidebar, Sheet, Tooltip, Separator and Breadcrumb |
| Layout | Custom page header, section tabs, desktop queue grid and mobile bottom navigation. No full registry layout block | Imported inbox shell, compact rail, breadcrumb and native mobile drawer |
| Visual styling | Inter, burgundy application controls, independently styled surface and navigation rules, unused old file-row selectors | Bundled Geist under SIL OFL, neutral shadcn tokens, local Berca wordmark, and semantic warning and blocker colors. Removed the custom header, queue layout and stale file styles |
| Application code | Report queue data, custom email composer, Sales PIC editor, activity inspector, Slides and PDF.js viewers | Keep domain behavior, typed Apps Script adapter, viewer controls, form validation and review guards. Compose the domain UI within the registry shell |
| Deliberate local changes | — | Adapt registry `cn` imports to the existing utility. Enable a touch-sized drawer dismissal and place the approval action in the existing review flow |

The Apps Script entry points, PDF.js runtime, Google Drive sharing, authorization, billing checks, send guards, scheduler and digest receive no changes from this adaptation. The test fixture injects its backend inside a local sandboxed iframe and blocks external requests. No Workspace resources are used.

## Verification and evidence

Run from the repository root with local Playwright Chromium and WebKit installed. For a system Chrome installation, set `REPORT_CENTER_CHROME`. If Playwright is installed outside the project, set `REPORT_CENTER_PLAYWRIGHT` to its module path. Set `PLAYWRIGHT_BROWSERS_PATH` when using a custom browser cache.

```powershell
npm ci --ignore-scripts --prefix apps-script/report-center
npm run build --prefix apps-script/report-center
node --test apps-script/tests/report-center.test.cjs
$env:REPORT_CENTER_UI_OUTPUT = 'output/report-center-final'
node apps-script/tests/report-center-react-browser.cjs
node apps-script/tests/report-center-browser.cjs
node apps-script/tests/report-center-pdf-browser.cjs
git diff --check
```

The upstream references and first adaptation are stored under `output/report-center-registry`. Final visual evidence is under `output/report-center-final`. The upstream and adapted desktop renders both use a 1440 × 960 viewport and are paired in `comparison.png`. The mobile renders use the iPhone 13 profile in WebKit. Representative captures include the queue, Slides, final PDF, Email, Customers and Activity.

The clean build, mock backend, React interaction suite, legacy browser suite and PDF browser suite passed. The React suite covered automatic Slides loading, stale responses, PDF export, email edits, duplicate submission, mapping validation, audit reconciliation, the Production lock and widths from 320 to 1920 px. The separate PDF suite checked synthetic 8-, 24- and 60-page PDFs, including the largest inline fixture at 5.46 MB. The compiled frontend is 593,990 bytes raw and 201,133 bytes gzip. The PDF.js runtime remains separate.

The browser tests caught two composition issues during adaptation. Nested tabs inherited the rail orientation, and the mobile drawer clipped labels and stayed open on the already-selected section. The horizontal review tab row and vertical drawer layout are now explicit. The drawer closes after successful selection and has a dedicated close control.

## Final refinement

The production candidate uses a 56 px charcoal rail and a 304-364 px combined queue. The current selection has a burgundy edge. The period appears once in the filter when it applies to the whole list. All-period results include the month per row. Desktop keeps Prepare email beside the review tabs, while mobile places it below the document. The 16:9 slide stage replaces the viewport-height crop. Compact controls use accessible names and two aligned rows on narrow phones.

The final React suite passed in desktop Chrome and iPhone 13 WebKit emulation. It measured toolbar overflow and slide clipping at 320, 375, 390, 430, 768, 1024, 1050, 1280 and 1440 CSS pixels at default zoom. One synthetic slide image is reused across the fixture deck. The recording is a local simulation. The final build SHA-256 is `816466a260fb2292f44d47baa6419ea06f0fcc7c679c48c6435a978ddf68cc22`.

## Manual deployment

If the currently served deployment already has the slide-first backend, replace the Apps Script HTML file named `ReportCenter` with [ReportCenterReact.html](../apps-script/ReportCenterReact.html). Keep the existing Apps Script manifest, backend modules, Slides service and PDF runtime. Save, then use **Deploy → Manage deployments → Edit → New version** on the existing Web App deployment. Preserve the same execute-as and access settings. Keep `SIMULATION` active. Test one eligible report through automatic slide preview, final PDF and email review. Use the previous deployment version for rollback.

If the active version lacks the slide-first RPCs or previously produced the bridge error reading `apply`, follow the coordinated frontend and server procedure in [Slide-first review](report-center-slide-first.md). Keep the vanilla HTML available as a rollback fallback. Live Apps Script iframe behavior, private Slides/PDF permissions and physical iPhone Safari still require a manual smoke test.
