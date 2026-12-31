# Afya360

An evaluation MVP for fictional data only. Requires Node.js 24 and npm. Run `npm ci`, then `npm start`. Open http://localhost:3000. Run `npm test` separately for the isolated integration test.

## Demo and staff access

Locally, without DATABASE_URL or ADMIN_PASSWORD the first visit signs into a seeded administrator demo. Anyone who can reach that demo can access all records. Keep it private. Select the avatar to sign out. Use Explore demo or Grace Mwangi and AfyaDemo360! to return. Data persists in afya.db and sample dates reflect the initial startup day in Nairobi.

For an empty evaluation database copy .env.example to .env, choose a new DB filename and replace the password before running `npm run build && node --env-file=.env server.mjs`. Sign in as Grace Mwangi. The password initializes only a new database. Never switch modes against the same database. Sessions persist through server restarts and expire after eight hours or logout.

## Walkthrough

1. Register a patient, then open Patients and select the row. Use patient history actions to add appointments, vitals, consultation notes, tests or an admission. Use the department tables to advance appointment status, enter test results or discharge.
2. Add a batch in Inventory with a future expiry, whole unit count and KES unit price. Create a prescription from the patient record. Review the batch, instructions and allergy record before confirming dispensing in Pharmacy. This reduces inventory and posts an unpaid invoice. No automated clinical checks are provided.
3. Create service charges manually in Billing. Record verified payment once and open the paid record to print. M-Pesa, insurance and SHA are manual labels only. Reports shows pending balances. Refresh to see changes from other staff.
4. Administrators can edit facility contact details in Settings, review write events in Audit and add role-specific accounts in Staff.

## HTTP API

GET /api returns demo mode and, for a signed-in session, user, today, allowed modules and accessible rows. POST /api accepts application/json. Login with `{"action":"login","name":"…","password":"…"}` and retain the HttpOnly sid cookie. Logout with `{"action":"logout"}`.

Create with `{"kind":"Billing","data":{"patient":"3","service":"Consultation","amount":"500"}}`. Form field names are defined in app.tsx fields. Send string values. To perform a transition include a numeric id at the top level. Pharmacy and Appointments take empty data, Inventory takes qty, Billing method and optional reference, Admissions summary, Laboratory result and Facility name and optional contact fields. Success returns the refreshed snapshot. Validation failures return HTTP 400 with error. Unauthenticated requests return demo mode only.

## Boundaries

Express and the selected database store JSON records in a single table initialized on startup. This design loads the dataset per request and is intended for a small single-process demo. No MySQL migrations, enterprise deployment, patient portal, external integrations, drug interaction engine, module switches, procurement, specialty departments or full finance and HR suite. Reports and audit coverage are partial. Before any real use require clinical validation, security and privacy review, robust schema constraints, authorization review, session hardening, rate limiting, encryption, backups, comprehensive audit and Kenyan regulatory assessment.

## Vercel and Neon

Connect the dedicated Neon project to Vercel production with its pooled DATABASE_URL (TLS required). Set ADMIN_PASSWORD as a sensitive production variable with a unique random value at least 8 characters long before first sign-in. Only the initial administrator (Grace Mwangi) and facility are initialized. Changing the variable later does not reset an existing password. Never reuse public demo credentials. Preview builds should have neither secret. Production refuses requests without DATABASE_URL.

PostgreSQL persists records and hashed session identifiers. Writes and current reads use a table lock per transaction to serialize inventory and billing changes across function instances. This intentionally limits throughput. No temporary demo records are imported. Clinical use still requires privacy, security, backup and regulatory review.

For integration testing only, point AFYA_TEST_URL at a fresh disposable PostgreSQL database and run npm test. This writes fixtures and tests session and record survival after a process restart. Without AFYA_TEST_URL the suite uses in-memory SQLite.

Pushes to main on MeshacDrax/Afya360 trigger a Vercel production build. Check the Vercel status on the GitHub commit and compare the deployed SHA to main. Verify GET /api returns {"demo":false} before signing in. Keep production credentials out of Git and preview environments.

## Password changes and visit records

In a private installation, all signed-in staff can open Account from their initials, choose Change password and enter their current password and a different one of 8–128 characters twice. Other sessions for that account end immediately. The original credentials file and bootstrap variable do not update. Save your new password in a password manager.

For a booked visit, open the appointment and choose New consultation. Check the date, time, clinician and appointment number before saving. From the patient or consultation screen select the specific visit, or choose No appointment / walk-in. To associate older notes, open the consultation and choose Link appointment. Change appointment corrects an existing link.

Open Patients, select a patient and choose Print record. Staff with consultation access see diagnoses grouped under each appointment and a separate list of unlinked consultations by recording date. No diagnosis is inferred from matching dates.

The appointment detail view also starts prescriptions and lab orders with the visit preselected. New prescriptions have a separate dosage field. Existing prescriptions and laboratory orders can be associated from their detail view by a doctor or administrator. The patient printout includes linked treatments, medicines, dosage, instructions and test results for authorized viewers. A pending test is shown as pending. Legacy instructions are retained without inferring dosage from stock quantity.

## Staff access, profiles and triage

In Staff, choose Add staff or select an existing staff row and choose Manage role and permissions. Select a role to load its defaults, then check the allowed views and actions. The settings apply to this individual. Required views are added automatically, and removing a view clears dependent actions. The administrator role is protected. Existing staff keep their role defaults until edited. Saving an access change revokes that employee's sessions. The API enforces permissions on each request. Previously viewed or printed information cannot be recalled.

Select your initials and Edit profile to change your name, email, phone and department. Your name is your sign-in identifier. Changing it requires using the new name on subsequent sign-ins. Editing a profile cannot change a role.

Open an appointment and choose Record vitals to preselect that visit. Alternatively choose the patient and appointment in Triage. Use Link appointment to associate an older reading. Staff with Triage and Appointments access can print the recorded blood pressure, temperature, pulse, weight and oxygen saturation alongside each visit. New readings include the recording time in East Africa Time. Unlinked readings remain separate.

## Account management

Administrators can select a non-administrator in Staff and confirm Reset password, Deactivate account or Reactivate account. Share the temporary password privately. Resetting a password signs out all sessions and restricts access to password replacement and sign-out until a new password is set. Resetting a disabled account leaves it disabled. Reactivation retains its role and permissions. The Staff table shows current status. Administrative actions are recorded in Audit without password values.

All staff can use Account → Change password with their current password. Use a unique password of 8–128 characters. Changing it keeps the current browser signed in with a new session and ends all other sessions.

## Staff activity

Administrators can open Staff activity or select Staff → a staff member → View activity log. Filter by staff ID, action, inclusive local dates or text. Refresh fetches current entries. Print includes all filtered pages. Times use East Africa Time (UTC+3). Historical entries without an account ID remain searchable across all staff.

Successful sign-ins, manual sign-outs, session replacements, expiry and forced sign-outs are distinct events. Closing a browser does not report a sign-out. The next successful database transaction records an expired session at its scheduled expiry time. Forced sign-outs show how many sessions ended. Account changes, clinical and financial writes are logged server-side. Record opens and print requests are reported by the app. A print request does not prove a document was printed. The log does not track every page view or failed sign-in. It is not a tamper-proof compliance archive.
