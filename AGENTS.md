# Architecture

- Load payroll settings inside the authenticated boundary before mounting payroll views; use the shared settings context for saves and remount period-dependent views on its revision so cached calculations cannot retain an old closing day.
- Reuse MedicalCertificates for personal and administrative views; pass the records reload callback to the administrative view so approved certificates appear in time records immediately.
- Use payrollHours for the same hour categories in mirrors and exports; keep holiday premium hours separate from actual worked time and DSR as a schedule estimate, not a payroll entitlement calculation.
- Enforce progressive punch sequencing, per-punch server timestamps, correction deadlines and hour totals in the database trigger; the client only reflects these rules, so direct API writes cannot bypass them.
