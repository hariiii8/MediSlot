# MediSlot — Preliminary Database Design (`DATABASE_DESIGN.md`)

> **Milestone 0 Status:** Conceptual and relational design specification only. No database tables or Drizzle migrations are provisioned in M0; schema implementation begins in Milestone 1.

---

## 1. Core Database Principles

1. **Engine:** PostgreSQL with Drizzle ORM and explicit, version-controlled SQL migrations.
2. **Multi-Hospital Tenancy:** Every hospital-owned operational record carries a non-null `hospital_id` foreign key (and `branch_id` where branch-scoped) to guarantee strict tenant isolation at the query and index layers.
3. **Explicit Fee Separation:** Monetary values are stored as non-negative integer minor units (`*_paise`, e.g., `3000` for ₹30). The generic column name `fee` is **never** used.
4. **Auditability:** Sensitive administrative, role, and financial state transitions emit immutable records to `audit_logs`.

---

## 2. Preliminary Entities & Relationships

```text
PlatformUser (1) ───< (N) StaffMembership (N) >─── (1) Hospital
     │                                               │
     │ (1:1 optional)                                │ (1:N)
     ▼                                               ▼
PatientProfile                                 HospitalBranch
     │                                               │ (1:N)
     │                                               ▼
     │                                           Department
     │                                               │ (1:N)
     │                                               ▼
     └──────────> (N) AppointmentToken (N) <─── (1) DoctorProfile
                          │
                          ├──> (0..1) TokenFeePayment      [tokenBookingFee ONLY]
                          └──> (N)    QueueStateEvent
```

### Entity Summary

| Entity               | Scope                            | Key Attributes                                                                                                                                                                                         |
| :------------------- | :------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`              | Platform                         | `id`, `firebase_uid` (unique), `phone`, `email`, `full_name`, `is_platform_super_admin`, `status`                                                                                                      |
| `hospitals`          | Platform / Tenant Root           | `id`, `name`, `slug`, `registration_number`, `onboarding_status` (`PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED`), `approved_by_user_id`, `approved_at`                                                |
| `hospital_branches`  | Tenant (`hospital_id`)           | `id`, `hospital_id`, `name`, `address`, `city`, `timezone`, `is_active`                                                                                                                                |
| `departments`        | Tenant (`hospital_id`)           | `id`, `hospital_id`, `branch_id`, `name`, `code`, `is_active`                                                                                                                                          |
| `doctor_profiles`    | Tenant (`hospital_id`)           | `id`, `hospital_id`, `branch_id`, `department_id`, `user_id`, `specialization`, `consultation_fee_paise` (hospital charge metadata), `consultation_fee_currency`                                       |
| `staff_memberships`  | Tenant (`hospital_id`)           | `id`, `hospital_id`, `branch_id` (nullable for hospital-wide admin), `user_id`, `role` (`DOCTOR`, `RECEPTIONIST`, `QUEUE_MANAGER`, `BILLING_STAFF`, `HOSPITAL_MANAGER`, `HOSPITAL_ADMIN`), `is_active` |
| `patient_profiles`   | Global Patient                   | `id`, `user_id`, `date_of_birth`, `gender`, `emergency_contact` (cross-hospital patient identity; hospital visits link via appointments)                                                               |
| `token_fee_policies` | Platform                         | `id`, `name`, `token_booking_fee_paise`, `currency`, `is_active`, `effective_from`                                                                                                                     |
| `appointment_tokens` | Tenant (`hospital_id`) + Patient | `id`, `hospital_id`, `branch_id`, `department_id`, `doctor_id`, `patient_id`, `token_number`, `slot_date`, `status`, `token_booking_fee_paise`, `consultation_fee_paise_snapshot`, `fee_policy_id`     |
| `token_fee_payments` | Platform Payment                 | `id`, `appointment_token_id`, `hospital_id`, `patient_id`, `gateway` (`RAZORPAY`), `gateway_order_id`, `gateway_payment_id`, `token_booking_fee_paise`, `payment_status`                               |
| `audit_logs`         | Platform & Tenant                | `id`, `actor_user_id`, `hospital_id` (nullable), `action`, `resource_type`, `resource_id`, `metadata_json`, `created_at`                                                                               |

---

## 3. Token Booking Fee vs. Consultation Fee in Schema Design

- **`appointment_tokens.token_booking_fee_paise`:** Captures the MediSlot platform token booking fee locked at reservation time (e.g., `3000` = ₹30).
- **`appointment_tokens.consultation_fee_paise_snapshot`:** Captures an informational snapshot of the doctor's hospital consultation fee at booking time (e.g., `50000` = ₹500) so the patient sees accurate expectations, without ever routing that amount through `token_fee_payments`.
- **`token_fee_payments`:** Stores **only** `token_booking_fee_paise`. Razorpay orders, payment captures, refunds, and MediSlot revenue reports query exclusively from `token_fee_payments`.
- **Hospital Consultation Billing:** Any optional tracking of hospital-side consultation collection in future billing modules will live in a separate hospital-scoped record clearly marked `collected_by = 'HOSPITAL_AT_VISIT'`, completely isolated from MediSlot platform revenue.

---

## 4. Concurrency & Integrity Constraints (Planned for M1/M3)

- Unique constraint on `(doctor_id, branch_id, slot_date, token_number)` to prevent duplicate token numbers under concurrent booking load.
- Transactional row locking / atomic sequence generation when issuing sequential daily tokens per doctor session.
- Composite foreign keys or service-layer assertions ensuring `branch.hospital_id === department.hospital_id === doctor.hospital_id`.
