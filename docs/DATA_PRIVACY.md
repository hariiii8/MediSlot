# Data Privacy & DPDP Considerations

- **Data Minimization:** QR passes contain only opaque HMAC-signed tokens (`MSQR_...`) with zero PII.
- **Patient Ownership:** Patient and dependent profiles are strictly scoped to `patient_profiles.user_id`.
- **Auditability:** Privileged actions are recorded in `audit_logs` without storing passwords, OTPs, or payment secrets.
