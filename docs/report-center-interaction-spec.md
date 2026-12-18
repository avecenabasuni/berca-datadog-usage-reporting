# Report Center interaction specification

Status: proposed for implementation approval. The visual direction is accepted. This specification adds states, timing, focus and scrolling behavior to that direction. The native document is `output/report-center-product-design/Report Center — Product Design.figcraft`.

## Control states

The FigCraft component sets cover 11 control families. Each family uses an unchanged hit box across states. Neutral fill deepens on hover and press, while the active destination retains its distinct indicator. Apply hover only to devices with hover and a fine pointer. Use a 2 px external focus-visible ring with a 2 px gap. The ring is immediate on keyboard focus. Visual emphasis must leave the underlying control understandable in high contrast and with color removed.

Use visible text or an accessible name for every action. Reserve success, warning, and error colors for semantic feedback. A table-row selection indicates the record open in the inspector. A switch hover changes the affordance only. A switch click or Space changes its draft value. Loading keeps the label area and height stable, and the affected control cannot submit twice. Preserve user input across validation and transport failures. Error copy identifies the cause and the next viable action.

| Component | Additional behavior |
| --- | --- |
| Primary and icon buttons | Use labels in place of idle text during submission. Use the same dimensions to avoid shifting nearby controls. Icon-only buttons expose a name and optional tooltip. |
| Navigation, customer rows, and table rows | Separate hover, pressed, focused, and selected. Activate at click release or keyboard activation. |
| Search and inputs | Retain the search query while showing results or a recoverable failure. Inline validation associates the message with the affected input. |
| Selector and disclosure | Show the open state visually and expose expanded state. Escape closes without committing selection and returns focus to the trigger. |
| PDF attachment | Show Not exported, Ready to open, Opened for review, or Stale preview. Exporting and failed variants retain the file row's footprint. |
| Switch | Keep its current on or off position through hover and focus. Display pending or disabled changes independently of eligibility. |

## Reports

1. Hover and focus distinguish an actionable queue row. Selection opens the correct revision and preserves queue scroll. Selecting a report moves focus to the report heading. Search and period changes keep focus on the initiating control. An empty search keeps the query and offers Clear search. An empty period offers Reset period.
2. The file actions use **Export PDF** before an artifact exists and **Re-export** for a new version of an existing preview. While exporting, block the affected actions and announce progress once. The native prototype's success timer is illustrative. The app should wait for the server result and disregard results belonging to a superseded selection or request. When preview export fails, retain report identity and show the recovery action in the file row.
3. Open the private Drive link with an accessible indication that it opens separately. **Opened for review** records link activation, not evidence of reading or verified authorization in Drive. A stale preview removes the open action and pauses approval until the replacement is exported and opened. An existing preview fingerprint remains subject to the backend checks.
4. The email can collapse after showing recipient context. Approval requires the complete draft to be open, a current preview that has been opened, and a server-eligible revision. Edit subject and message in place. Keep draft edits scoped to the customer, month, and revision. Done commits the local draft without sending. Show a discard choice only when switching away with unsaved edits. A rejected discard returns focus to the editor without losing text.
5. Use full-width **Approve & simulate** on mobile. Keep the actual recipient, intended Sales PIC, and attachment identity visible in the review flow. Record approval only after explicit activation. Disable repeat activation immediately and preserve the button footprint. The server continues to validate identity, eligibility, revision, recipient, PDF integrity, and existing attempts. An ambiguous or duplicate attempt links to Activity and offers no automatic retry.
6. After the server confirms a simulation, announce success once and advance to the next visible report, including a blocked report if it is next. Retain the previous report's name in feedback so the new selection cannot be mistaken for the successful one. Move focus to the new report heading. If there is no next report, retain the completed outcome and corresponding Activity link.

## Customers and Activity

- **Customers.** Selecting a row opens that customer's Sales PIC and eligibility. Focus styling must not change the saved value. Changing a field or switch marks the mapping dirty. Save is enabled for valid changes, becomes Saving during submission, and displays inline Saved after server confirmation. Invalid addresses stay in the editor with an associated error. Keep focus where practical and focus the first invalid control when validation blocks submission. Discard confirmation protects unsaved edits when leaving the record.
- **Activity.** Rows keep both selection and expanded state clear. Filters preserve their values during loading and offer Clear filters on an empty result. Desktop keeps the selected attempt in an inspector. Mobile opens detail and returns to the original list position. Submitted, confirmed, and unresolved outcomes have distinct labels and supporting text. Reconciliation requires operator evidence and a permitted outcome for the recorded mode. Show a pending record state until accepted and append the outcome to the existing audit history. A simulated attempt cannot be reconciled as sent.

## Motion and responsive handoff

| Token | Time | Easing and use |
| --- | ---: | --- |
| Instant | 0 ms | Reduced motion, focus ring, status that needs no transition |
| Press | 80 ms | Ease-out, local press feedback |
| Feedback | 120 ms | Ease-out, hover, selection, validation, and success tint |
| Reveal | 160 ms | Ease-out, disclosure, switch thumb, and detail reveal |
| Navigate | 200 ms | `cubic-bezier(0.2, 0.8, 0.2, 1)`, desktop content swap and mobile directional detail entry |
| Exit | 120 ms | Ease-in, dismiss local overlays |

Prefer opacity, color, or a brief transform of up to 12 px for navigation. Mobile list-to-detail in FigCraft uses its built-in directional transition as a visual proxy. Keep the same user actions and order under `prefers-reduced-motion`, with no travel, visibility delay, or animation dependency. Avoid artificial server waits and layout-choreographed loading. Progress and outcome messages should use appropriate live-region semantics.

On desktop, the app header is fixed within the workspace. The Reports queue and detail can scroll independently. The Customers and Activity list and inspector retain their scroll positions when selection changes. Sticky report context can compact when scrolling. Retain only one pinned action region and reserve its footprint. On narrow screens, use document scroll and list-to-detail navigation. Place the full-width approval action at the end of the email review and above bottom navigation. The native frame reserves a representative 34 px safe area. At implementation, use the actual environment inset with a 16 px minimum, reserve the full tab bar footprint, and use 44 px targets for primary mobile controls. When the software keyboard is open, hide the fixed tab bar or pinned approval affordance and keep the focused field scrollable. Restore the previous position when the keyboard closes.

Wrap customer names, filenames, subject lines, and email addresses. Long messages can grow or scroll as text without being obscured by fixed content. Keep browser zoom, keyboard navigation, and focus restoration available. Closing a local overlay returns focus to its trigger. In FigCraft, account and email entry, the Drive link, actual async operation results, native scrollers, and keyboard detection are represented by linked scenarios or annotated specimens.

## Verification boundary

Review the eight named FigCraft prototype starting points and the Component States and Motion pages. Local artifact checks inspect saved destinations, durations, variant state geometry, and the mobile approval width. No timing strings in the artifact represent browser or production measurements.

After explicit implementation approval, validate focus, press, hover, scrolling, layout shifts, reduced motion, and responsive behavior with Playwright and the pinned Vercel guidance. Exercise real iPhone safe areas and keyboard behavior separately. Any pilot or production action still requires its own authorization.
