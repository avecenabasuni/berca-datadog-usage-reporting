# Datadog Customer Usage Reporting

Read [PRD.md](PRD.md) for product requirements, [DESIGN.md](DESIGN.md) for reporting scope and billing rules, and [docs/discovery.md](docs/discovery.md) for evidence and implementation status. Use [COPYWRITING.md](COPYWRITING.md) for report copy and [LAYOUT.md](LAYOUT.md) for the next deck design. Record major decisions with their evidence and trade-offs as they are made. Update the relevant document when a requirement, assumption, or verification result changes.

- Use Bahasa Indonesia when discussing the project with its owner. Use English in code, technical documentation, and customer-facing reports.
- Write customer reports in plain English for people who may use Datadog without knowing how it bills. Explain units and usage labels at first use, and express source time windows in Jakarta time without changing the billing period.
- Start with the customer problem and verified Datadog billing behavior. Use the native master approved for the report being generated. Identify proposals and rollout status in the relevant project documents.
- Preserve customer isolation. Keep credentials, raw exports, organization identifiers, and internal commercial data out of source control, logs, sample fixtures, and customer-facing output.
- Compare usage and commitment only when the billing dimension, unit, aggregation, period, and customer scope are compatible. Preserve explicit zero, missing, incomplete, unavailable, and unverified states.
- Use synthetic fixtures for automated tests. Cover scope isolation, data quality, and the product-specific mappings changed by the work. Verify layout and reviewed-deck PDF export when changing report generation.
- Report what was verified and any remaining limitations. Customer distribution requires human review.
