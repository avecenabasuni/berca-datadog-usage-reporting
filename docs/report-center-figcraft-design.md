# Report Center native design review

Status: Proposed for visual approval. The draft is a local FigCraft document, built from synthetic data and the Report Center's existing review and distribution requirements.

The desktop Reports layout places the queue, report identity and file actions, and email approval side by side. On mobile, the queue leads to a detail view with the same reading order. The PDF occupies a file row with its exact filename. The document remains an external, private preview in the implemented workflow. The prototype uses a native screen transition to demonstrate returning from the PDF check. It performs no email, PDF, or Workspace operation.

The document includes Reports, Customers, Activity, and System pages. Desktop and mobile are represented for all three product sections. Reports includes ready, blocked, stale, and simulated outcomes. Customers shows eligibility separately from Sales PIC details. Activity distinguishes a simulated outcome from a pilot submission with inbox delivery unconfirmed. Navigation and approval are linked for design review. Search, filtering, and editable fields are design representations.

## Verification

FigCraft CLI 0.20.0 was used through its native MCP server. The attached session batch-created editable screen layers and real components, linked navigation, exported PNGs, and saved the native document. The file was reopened with the installed CLI to inspect pages, frame sizes, node counts, and variables. Render review caught an overflowing Open PDF label, a crowded mobile footer, and a missing PDF action in the blocked state. The native layouts were corrected and rerendered.

The editable document and exports are available under `output/report-center-figcraft/`. The Windows FigCraft work copy is in `Documents/ArtCraft/Agents/FigCraft/report-center-design/`. Implementation and testing in Workspace require separate approval.

## Product design study

The product design study in `output/report-center-product-design/Report Center — Product Design.figcraft` supersedes the earlier visual proposal for review. It contains seven named pages, including annotated images of production software on Visual Research, native typography and color studies, and a presentation page. Reference screenshots are isolated from the proposed interface.

The proposal uses a desktop navigation rail, a compact report list, and an ordered reading surface for report identity, private file access, email review, and explicit approval. The mobile queue opens a single detail page. Customers uses a list and mapping editor. Activity separates attempt identity, outcome, and mode from the evidence timeline. An unconfirmed attempt has a reconciliation form and requires verification before recording an outcome.

Inter was selected after rendering the same metadata and heading specimens in Inter, Open Sans, and Lato. The selected palette uses cool porcelain surfaces and a restrained burgundy action color. Screen renders and shared components are native to FigCraft. Editorial review tightened spacing between wrapped customer names and status, separated mobile addresses from their labels, and corrected file action proportions.

The FigCraft prototype models state transitions with synthetic records, including historical mode examples. Form edits, filtering, external file access, and delivery reconciliation are visual specifications. Live service behavior and responsive browser implementation remain outside this review.

## Senior visual refinement

Status: proposed for visual approval. The refined design is saved at the same project path. The previous native document is retained in the before-evidence directory. The Visual Research page renders to the same PNG hash in both versions.

The original 24 desktop and mobile frames were exported at scale 1 and inspected individually. The review compared Apple Mail's separation of addresses, message, and actions, Preview's compact file tools, Things and Linear's hierarchy and spacing, Craft's text measure, and Stripe's row alignment with the native renders. The desktop sidebar consumed 168 px for three destinations. It duplicated navigation beside the Reports queue and left the adjacent top strip largely empty on Customers and Activity. The success state also had a clipped action and inconsistent queue status. The mobile review and ready states resembled each other because file state was communicated mainly by the disabled approval button.

One horizontal desktop header now holds brand, three destinations, and operating mode. Reports uses the recovered width for the queue and a focused reading surface. Customers and Activity share table edges and inspector placement. Inter uses lighter UI weights, a 14 px readable message body, and tighter screen-title leading. Neutral selections preserve semantic colors. A single set of locally authored outline vectors replaces the independently stretched glyphs.

The file row identifies the exact attachment and shows Not exported, Ready to open, Opened for review, or Stale preview. Opened means the open action was initiated as part of the review flow. It does not attest that the operator read the document. The email uses a grouped addressing surface, one subject divider, and an open reading surface. The submitted Activity detail explicitly distinguishes transport submission from confirmed delivery.

The first refinement exposed a mobile filename overlapping the action row and clipped email sign-off at the revised body size. The final pass increased attachment and composer allowances, shortened control labels, corrected row status after simulation, and added a 390 px long-content review frame. The tab bar reserves 34 px beneath its controls. The final document was reopened and exported as 31 screen frames. Six sampled text/surface pairs measured 6.43:1 or higher. The file reported zero missing fonts.

Full-scale screens are under `output/report-center-product-design/after/`. The `compare-*.png` images pair equivalent before and refined views. Native prototype transitions illustrate the UI flow. Keyboard focus order, actual iPhone insets, responsive breakpoints, Drive authorization, and delivery behavior require implementation-stage verification.

## Final interaction proposal

The accepted direction was extended in the same native document. See [Report Center interaction specification](report-center-interaction-spec.md) for the component states, motion tokens, responsive behavior, and implementation acceptance boundary. The accepted visual baseline is retained in `output/report-center-product-design/approved/`. The document includes eight named prototype entry points and the separate Component States, Motion & Responsive, and Interaction Flows pages.
