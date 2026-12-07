# MediSlot — Business Rules (`BUSINESS_RULES.md`)

## 1. Product Purpose

MediSlot is a multi-hospital appointment token booking and hospital queue management platform. It enables patients to discover approved hospitals, branches, departments, and doctors, reserve appointment tokens, and monitor live queue progress across web and future mobile clients.

---

## 2. Application Roles

| Role                   | Scope           | Summary                                                                                                             |
| :--------------------- | :-------------- | :------------------------------------------------------------------------------------------------------------------ |
| `PATIENT`              | Global Patient  | Searches hospitals/doctors, books tokens, views token fee breakdown, tracks live queue.                             |
| `DOCTOR`               | Hospital Tenant | Views assigned patient queue, manages session availability, marks consultations complete.                           |
| `RECEPTIONIST`         | Hospital Tenant | Checks in arriving patients, assists walk-in token booking, handles front-desk queries.                             |
| `QUEUE_MANAGER`        | Hospital Tenant | Calls next token, manages active queue pauses/delays, marks no-shows.                                               |
| `BILLING_STAFF`        | Hospital Tenant | Records hospital-side consultation fee collection and reconciles token fee summaries.                               |
| `HOSPITAL_MANAGER`     | Hospital Tenant | Supervises branch operations, department rosters, and operational metrics.                                          |
| `HOSPITAL_ADMIN`       | Hospital Tenant | Administers a single hospital tenant: branches, departments, doctors, staff, and consultation fee display settings. |
| `PLATFORM_SUPER_ADMIN` | Platform        | Onboards, approves, rejects, suspends, or reactivates hospitals; sets platform token booking fee policies.          |

---

## 3. Hospital Onboarding Authority

- Only `PLATFORM_SUPER_ADMIN` can:
  - Approve a newly registered hospital (`PENDING -> APPROVED`).
  - Reject a hospital onboarding request (`PENDING -> REJECTED`).
  - Suspend an active hospital (`APPROVED -> SUSPENDED`), immediately blocking new public bookings while preserving audit history.
  - Reactivate a suspended hospital (`SUSPENDED -> APPROVED`).
- Hospitals in `PENDING`, `REJECTED`, or `SUSPENDED` states must never appear in patient booking search results.
- `HOSPITAL_ADMIN` can manage only their own approved hospital (`hospital_id`).

---

## 4. Token Booking Lifecycle

1. **Discovery:** Patient selects an approved hospital, branch, department, doctor, and consultation session date.
2. **Fee Preview:** UI displays two separate line items:
   - **Token Booking Fee (`tokenBookingFee`)**: Charged by MediSlot (e.g., ₹30), or ₹0 if waived by policy.
   - **Doctor Consultation Fee (`consultationFee`)**: Informational hospital charge payable separately at the hospital (e.g., ₹500).
3. **Reservation & Payment (if `tokenBookingFee > 0`):** Token enters `PENDING_PAYMENT` briefly with an atomic hold, transitions to `CONFIRMED` once Razorpay verifies the `tokenBookingFee` payment. If `tokenBookingFee == 0`, transitions directly to `CONFIRMED`.
4. **Check-In:** Receptionist or automated check-in marks token `CHECKED_IN` at the hospital branch.
5. **Queue Progression:** `CHECKED_IN -> IN_QUEUE -> CALLED -> IN_CONSULTATION -> COMPLETED`.
6. **Terminal Exceptions:** `NO_SHOW` (marked by Queue Manager/Doctor/Receptionist after grace window) or `CANCELLED`.

---

## 5. Payment Separation Rule (Mandatory: `TOKEN BOOKING FEE ≠ DOCTOR CONSULTATION FEE`)

- **MediSlot collects ONLY `tokenBookingFee` (`token_fee_policies.token_booking_fee_paise`).**
- **Hospital/Doctor collects `consultationFee` (`doctor_branch_assignments.consultation_fee_paise`) separately at the hospital.**
- Example: If `tokenBookingFee = ₹30` (`3000` paise) and `consultationFee = ₹500` (`50000` paise):
  - MediSlot checkout collects **₹30**.
  - MediSlot token receipt shows **₹30 paid to MediSlot** and explicitly notes **₹500 Doctor Consultation Fee is payable directly at the hospital**.
  - MediSlot platform revenue reports count **₹30**, never ₹500 or ₹530.
- Platform token booking fee policies are stored in `token_fee_policies` as integer minor units (paise) with configurable hospital/branch/department/doctor scoping without hardcoding amounts in business logic.

---

## 6. Cancellation & Rescheduling Concepts

- **Patient Cancellation:** Patients may cancel a `CONFIRMED` token prior to the hospital's configured cutoff window before the session starts. Refund eligibility applies **strictly to `tokenBookingFee`** per platform refund policy.
- **Hospital Cancellation:** If a doctor session is cancelled by the hospital, affected tokens are flagged for reschedule priority or automatic `tokenBookingFee` refund.
- **Rescheduling:** Moves a `CONFIRMED` token to an available slot with the same doctor/branch (subject to hospital policy limits) without charging a duplicate `tokenBookingFee` when permitted by policy.
