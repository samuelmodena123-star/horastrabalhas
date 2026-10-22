# Architecture

- Load payroll settings inside the authenticated boundary before mounting payroll views; use the shared settings context for saves and remount period-dependent views on its revision so cached calculations cannot retain an old closing day.
- Reuse MedicalCertificates for personal and administrative views; pass the records reload callback to the administrative view so approved certificates appear in time records immediately.