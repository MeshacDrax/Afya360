# Afya360

A local evaluation MVP for fictional data only. Requires Node.js 24 and npm. Run `npm ci`, then `npm start`. Open http://localhost:3000. Run `npm test` separately for the isolated integration test.

## Demo and staff access

Without ADMIN_PASSWORD the first visit signs into a seeded administrator demo. Anyone who can reach that demo can access all records. Keep it private. Select the avatar to sign out. Use Explore demo or Grace Mwangi and AfyaDemo360! to return. Data persists in afya.db and sample dates reflect the initial startup day in Nairobi.

For an empty evaluation database copy .env.example to .env, choose a new DB filename and replace the password before running `node --env-file=.env server.mjs`. Sign in as Grace Mwangi. The password initializes only a new database. Never switch modes against the same database. Sessions expire after eight hours or server restart.

## Walkthrough

1. Register a patient, then open Patients and select the row. Use patient history actions to add appointments, vitals, consultation notes, tests or an admission. Use the department tables to advance appointment status, enter test results or discharge.
2. Add a batch in Inventory with a future expiry, whole unit count and KES unit price. Create a prescription from the patient record. Review the batch, instructions and allergy record before confirming dispensing in Pharmacy. This reduces inventory and posts an unpaid invoice. No automated clinical checks are provided.
3. Create service charges manually in Billing. Record verified payment once and open the paid record to print. M-Pesa, insurance and SHA are manual labels only. Reports shows pending balances. Refresh to see changes from other staff.
4. Administrators can edit facility contact details in Settings, review write events in Audit and add role-specific accounts in Staff.

## HTTP API

GET /api returns demo mode and, for a signed-in session, user, today, allowed modules and accessible rows. POST /api accepts application/json. Login with `{"action":"login","name":"…","password":"…"}` and retain the HttpOnly sid cookie. Logout with `{"action":"logout"}`.

Create with `{"kind":"Billing","data":{"patient":"3","service":"Consultation","amount":"500"}}`. Form field names are defined in app.tsx fields. Send string values. To perform a transition include a numeric id at the top level. Pharmacy and Appointments take empty data, Inventory takes qty, Billing method and optional reference, Admissions summary, Laboratory result and Facility name and optional contact fields. Success returns the refreshed snapshot. Validation failures return HTTP 400 with error. Unauthenticated requests return demo mode only.

## Boundaries

Express and SQLite store JSON records in a single table initialized on startup. This design loads the dataset per request and is intended for a small single-process demo. No MySQL migrations, enterprise deployment, patient portal, external integrations, drug interaction engine, configurable permissions, module switches, procurement, specialty departments or full finance and HR suite. Reports and audit coverage are partial. Before any real use require clinical validation, security and privacy review, robust schema constraints, authorization review, session hardening, rate limiting, encryption, backups, comprehensive audit and Kenyan regulatory assessment.

## Vercel evaluation deployment

Vercel builds public assets with npm run build and routes /api to api/index.mjs on Node 24. Leave ADMIN_PASSWORD and DB unset. This public sandbox uses fictional fixtures and in-memory SQLite per function instance. Visitors sharing an instance see each other's changes. Records and logins can reset on instance changes. Staff and facility changes are disabled on Vercel. Never enter real data. A private production deployment needs external durable storage and authentication hardening.
