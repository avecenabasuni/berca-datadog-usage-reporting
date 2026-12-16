# Datadog Report Center — Next Cycle Backlog

Updated: 2026-12-16  
Status: Planned; implementation and validation pending.

## Objective

Make Report Center the single web application for day-to-day reporting operations, from configuration and scheduling through report generation, troubleshooting, revision, review, delivery, and overusage export. Operators should not need to open the Apps Script editor except for development, deployment, initial authorization, or advanced platform troubleshooting.

## Product decisions and guardrails

- Retain the existing Google Apps Script backend, hosting, and Google Workspace integrations. Defer Cloudflare migration, major architectural refactoring, and new infrastructure.
- Separate functions into clear application menus while keeping the end-to-end lifecycle integrated.
- Use existing shadcn/ui components, blocks, and suitable templates; preserve the current design system. Favor compact, ergonomic, consistent layouts over custom components or decorative UI.
- Preserve the existing PDF reviewer and Gmail Compose-inspired in-app email panel, direct delivery without Gmail draft creation or redirects, Approve & Send, delivery receipt, and production safeguards. Verify the current implementation before making changes.
- Sales owns pricing and quotation preparation. Do not add pricing, rates, margins, tax, amount estimates, or official quotation generation.
- Never expose credentials, customer data, or private artifacts through public links or logs.

## 1. Application structure (P1)

- [ ] **RC-01 — Navigation:** organize the application into these six menus:

| Menu | Responsibility |
| --- | --- |
| Overview | Monthly reporting progress, outstanding reviews, failures, next schedule |
| Reports | Customer/period report workspace, generation history, revisions, PDF review, Excel export, delivery |
| Automation | Scheduled trigger management, manual generation, execution status and retry |
| Customers | Datadog account discovery/mapping, reporting eligibility, Sales PIC and recipients |
| Activity | Global execution history, errors, revisions, approvals and delivery audit |
| Settings | Integrations, templates, storage, environment and access configuration |

- [ ] **RC-02 — Ergonomic workspace:** retain the PDF-centered review layout and in-app email composer; expose generation status and contextual execution history without permanently reducing PDF viewing space. Use shadcn/ui patterns for navigation, tables, dialogs, resizable panels and collapsible details where appropriate.

Acceptance: operators can navigate between generation, troubleshooting, and review without losing the selected customer/report context or needing to open the Apps Script editor.

## 2. Automation and generation (P1)

- [ ] **RC-03 — Manual generation:** launch generation for all eligible customers or selected customers and the intended reporting period directly from the web.
- [ ] **RC-04 — Scheduling:** configure monthly schedule, timezone, enable/pause/resume, last execution, next expected run and trigger health. Preserve the existing schedule unless explicitly changed. Reflect Apps Script scheduling precision limitations.
- [ ] **RC-05 — Execution monitoring:** show scheduled/manual source, execution ID, status, timestamps, duration, per-customer outcomes and actionable errors. Persist execution history and sanitized logs.
- [ ] **RC-06 — Retry:** retry failed customer generation without rerunning the entire batch or deleting prior successful artifacts.

Acceptance: a schedule change updates the actual backend trigger safely; no duplicate triggers or concurrent duplicate jobs. Manual and scheduled runs appear in the same history and generated reports become available in Reports.

## 3. Report lifecycle and revision (P1)

- [ ] **RC-07 — Regenerate Report:** rebuild the actual Google Slides report for one customer, then generate its PDF. Keep separate from PDF-only export. Confirm before replacing a report containing manual corrections.
- [ ] **RC-08 — Edit Slides / Regenerate PDF:** open the existing Slides for manual correction; regenerate only the PDF without re-fetching Datadog data or running full generation.
- [ ] **RC-09 — Version management:** preserve previous successful report revisions and execution history; separate execution IDs from report versions. Failed runs must not invalidate or overwrite the last successful artifact. Reset approval when the reviewed artifact changes and prevent sending stale attachments.
- [ ] **RC-10 — Contextual generation history:** show generated time, trigger source, run status, prior runs and detailed logs within the selected report, with a direct regeneration/retry action.
- [ ] **RC-11 — Review and delivery integration:** preserve the existing Gmail Compose-inspired panel with configured sender, editable recipients, optional CC/BCC, subject/body and final PDF attachment. Approve & Send directly through the existing authenticated backend; display the actual delivery receipt and maintain the audit trail.

Acceptance: a customer report can be generated, inspected, corrected, regenerated, reviewed and sent from the web (manual Slides editing may open Google Slides). The approved and sent PDF must correspond to the same revision; failures preserve prior successful versions.

## 4. Centralized operational configuration (P1)

- [ ] **RC-12 — Inventory:** identify existing operational settings, hardcoded values, script properties, customer mappings, templates, folders and trigger controls. Reuse existing data stores and configuration mechanisms where possible.
- [ ] **RC-13 — Customers:** manage Datadog organization discovery and synchronization, site/account mapping, reporting eligibility, Sales PIC and recipient mapping.
- [ ] **RC-14 — Settings:** expose operational configuration for Datadog integrations and credentials, Google Slides templates, Drive destination folders, email templates and defaults, test recipients, sandbox/production settings and authorized operators as supported by existing Google Workspace permissions.
- [ ] **RC-15 — Safe configuration changes:** validate inputs and permissions server-side, mask secrets and never return plaintext credentials to the frontend. Preserve existing defaults and audit changes. Keep initial authorization and platform-level permissions outside the app when required.

Acceptance: normal configuration changes are applied to the actual backend from the web and are visible after reload; no routine editing of script properties or source code is required.

## 5. Overusage Excel export (P2)

- [ ] **RC-16 — Generate XLSX:** produce a sales-ready quantity breakdown from the same data snapshot and revision as the monthly report.
- [ ] **RC-17 — Billing components:** include product, SKU (when available), billing unit, commitment, billable usage and overusage. Include consumed products without a commitment. Apply product-specific billing units and calculation rules; flag uncertain or unmapped components rather than inventing quantities.
- [ ] **RC-18 — Export scope:** support overusage/uncommitted components only and all billing components.
- [ ] **RC-19 — Delivery:** offer standalone Excel download from the reviewer and an optional Excel attachment alongside the approved PDF in the email composer.

Acceptance: a Sales PIC can use the exported quantities to prepare a quotation without manually copying the PDF. No pricing, rate, or monetary calculation is included. Excel data remains consistent with the selected report revision.

## 6. Reliability and validation (P1 throughout)

- [ ] **RC-20 — Audit:** record generation, configuration changes, revisions, approval, delivery, failures and reconciliation in Activity, without exposing secrets.
- [ ] **RC-21 — Safety:** retain existing authorization, recipient allowlists, environment safeguards and private artifact access. Prevent duplicate generation, triggers and sends; handle ambiguous delivery outcomes safely.
- [ ] **RC-22 — Regression and end-to-end testing:** inspect current code and existing behavior first, test scheduled/manual generation, failure/retry, revisions, exports and delivery in sandbox, and preserve production data and schedules. Do not enable production changes until validated.

## Proposed implementation order

1. Inspect the existing codebase and configuration; reconcile this backlog with existing functionality.
2. Navigation and operational configuration/automation controls.
3. Generation history, regeneration, version management and integrated review.
4. Overusage XLSX export and attachment integration.
5. UI refinement, regression and end-to-end validation (test safety-critical behavior throughout).

## Open decisions

- Regenerate Report: reuse the existing Datadog snapshot, fetch fresh data, or offer both? Confirm before implementing the data refresh policy.
- Versioning: exact revision numbering, change detection, retention period and storage strategy remain to be defined.
- Configuration: exact inventory and platform restrictions depend on the current implementation.
- Existing production functionality and current implementation status must be verified against the actual source before coding. No backlog item is marked complete without evidence.

## Definition of done

An authorized operator can configure customers, templates, integrations and schedules; generate reports manually or on schedule; inspect execution logs and retry failures; regenerate Slides or PDF independently; review and send reports directly; export overusage XLSX; and inspect audit history from the application. Existing production safeguards remain intact. No migration or pricing scope is introduced.

## Maintenance

Treat this file as the working backlog. Keep stable development instructions in AGENTS.md if present, and record completed changes in the existing changelog or documentation. Update checkboxes only after implementation and verification; record any deferred items and unresolved decisions.
