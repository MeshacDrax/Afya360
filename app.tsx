import { ActivityLog } from "./Activity";
import {
  modules,
  defaults,
  dependencies,
  permissions,
  clinicalKinds,
} from "./access.mjs";
import React, { useState as state } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  HeartPulse,
  Stethoscope,
  FlaskConical,
  Pill,
  Package,
  CreditCard,
  BedDouble,
  ChartNoAxesCombined,
  Settings,
  ShieldCheck,
  Search,
  Bell,
  Plus,
  ArrowRight,
  Menu,
  X,
  LogOut,
  Moon,
  Sun,
  ChevronRight,
  UserRoundPlus,
  TriangleAlert,
  Activity,
  Printer,
  Download,
  Hospital,
  ClipboardList,
  ArrowUpRight,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
const icons = {
  Dashboard: LayoutDashboard,
  Patients: Users,
  Appointments: CalendarDays,
  Triage: HeartPulse,
  Consultations: Stethoscope,
  Laboratory: FlaskConical,
  Admissions: BedDouble,
  Pharmacy: Pill,
  Inventory: Package,
  Billing: CreditCard,
  Reports: ChartNoAxesCombined,
  Staff: ShieldCheck,
  Audit: ClipboardList,
  Settings: Settings,
};
const fields = {
  Patients: "name phone birth sex address? allergies conditions? insurance?",
  Appointments: "patient visit time doctor service",
  Triage: "patient appointment bp temperature pulse weight oxygen",
  Consultations: "patient appointment notes diagnosis treatment followup?",
  Laboratory: "patient appointment test",
  Admissions: "patient ward bed notes",
  Pharmacy: "patient appointment drug qty dosage instructions",
  Inventory: "name batch expiry qty minimum price",
  Billing: "patient service amount",
  Staff: "name password access",
  Profile: "name email? phone? department?",
  Facility: "name address? phone?",
};
const labels = {
  birth: "Date of birth",
  bp: "Blood pressure (mmHg)",
  pulse: "Pulse (bpm)",
  recordedAt: "Recorded at",
  qty: "Quantity",
  minimum: "Low stock threshold",
  price: "Unit price (KES)",
  amount: "Amount (KES)",
  temperature: "Temperature (°C)",
  oxygen: "SpO₂ (%)",
  weight: "Weight (kg)",
  visit: "Visit date",
  followup: "Follow-up",
  drug: "Medicine & batch",
  notes: "Clinical notes",
  reference: "Payment reference",
};
const action = {
  Patients: "Register patient",
  Appointments: "Book appointment",
  Triage: "Record vitals",
  Consultations: "New consultation",
  Laboratory: "Order test",
  Admissions: "Admit patient",
  Pharmacy: "New prescription",
  Inventory: "Add batch",
  Billing: "Create invoice",
  Staff: "Add staff",
  Profile: "Edit profile",
  Facility: "Edit facility",
};
const cap = (s) => s[0].toUpperCase() + s.slice(1),
  money = (n) => n.toLocaleString("en-KE"),
  color = ["#2864ee", "#059f80", "#8655e8", "#e88a19"];
let data,
  root = createRoot(document.querySelector("#root"));
async function api(body) {
  let r = await fetch(
      "/api",
      body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {},
    ),
    v = await r.json();
  if (v.error) throw Error(v.error);
  if (body?.kind && !v.user) {
    data = v;
    root.render(<App key={Date.now()} />);
    throw Error("Session expired or permissions changed. Sign in again.");
  }
  data = v;
  root.render(<App />);
}
function AccessEditor({ staff }) {
  const [role, select] = state(staff?.role || "Receptionist");
  const [keys, setKeys] = state(permissions(staff || { role }));
  function preset(name) {
    select(name);
    setKeys(defaults[name].split(" "));
  }
  function toggle(key, checked) {
    const selected = new Set(keys);
    function add(k) {
      selected.add(k);
      dependencies(k).forEach(add);
    }
    if (checked) add(key);
    else {
      selected.delete(key);
      for (let i = 0; i < keys.length; i++) {
        for (const k of selected)
          if (dependencies(k).some((d) => !selected.has(d))) selected.delete(k);
      }
    }
    setKeys([...selected]);
  }
  return (
    <>
      <label>
        Staff role
        <select
          name="role"
          value={role}
          onChange={(e) => preset(e.target.value)}
        >
          {Object.keys(defaults).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <input type="hidden" name="permissions" value={JSON.stringify(keys)} />
      <div className="accessTitle">
        <h3>Permissions</h3>
        <button type="button" className="link" onClick={() => preset(role)}>
          Reset to role defaults
        </button>
      </div>
      <sub>
        Changing the role resets permissions. Selecting an action adds required
        views. Removing a view clears dependent actions.
      </sub>
      <div>
        {Object.entries(modules).map(([k, actions]) => (
          <div className="grant" key={k}>
            {[
              "View " + (k === "Patients" ? "patient names and IDs" : k),
              ...actions,
            ].map((label, i) => {
              const code = k + ["", ".create", ".update"][i];
              return (
                <label key={code}>
                  <input
                    type="checkbox"
                    checked={keys.includes(code)}
                    onChange={(e) => toggle(code, e.target.checked)}
                  />
                  {label}
                </label>
              );
            })}
          </div>
        ))}
      </div>
      {keys.includes("Pharmacy") && (
        <sub>
          Pharmacy access includes patient allergies and inventory. Dispensing
          also posts a charge.
        </sub>
      )}
      {staff && (
        <sub>Saving will sign this staff member out on all devices.</sub>
      )}
    </>
  );
}
function App() {
  let [p, page] = state("Dashboard"),
    [q, search] = state(""),
    [m, modal] = state(null),
    [err, error] = state(""),
    [dark, theme] = state(false),
    [menu, toggle] = state(false),
    [range, period] = state(7),
    [hint, hover] = state(null),
    [toast, msg] = state(""),
    [filter, set] = state(""),
    [busy, lock] = state(false);
  let { rows = [], today, user, allowed, demo } = data;
  let list = (k) => rows.filter((x) => x.kind === k),
    find = (id) => rows.find((r) => r.id == id),
    ok = (k) => !allowed || allowed.includes(k),
    admin = !allowed,
    facility = list("Facility")[0];
  function go(k, f = "") {
    page(k);
    set(f);
    search("");
    modal(null);
    toggle(false);
    error("");
  }
  function open(kind, r, form = fields[kind], patient, appointment) {
    modal({ kind, r, form, patient, appointment });
    error("");
    search("");
  }
  async function submit(e) {
    e.preventDefault();
    let d = Object.fromEntries(new FormData(e.target));
    if (clinicalKinds.includes(m?.kind) && m.r && m.form === "appointment")
      d.previous = String(m.r.appointment || "");
    lock(true);
    try {
      await api(
        !user
          ? { action: "login", ...d }
          : user.mustChange
            ? { kind: "Password", data: d }
            : { kind: m.kind, id: m.r?.id, operation: m.operation, data: d },
      );
      go(p, filter);
      msg(
        m?.kind === "Password" || user?.mustChange
          ? "Password changed. Other sessions signed out."
          : m?.operation === "Reset password"
            ? "Temporary password set. Share it privately."
            : m?.operation === "Deactivate account"
              ? "Account deactivated"
              : m?.operation === "Reactivate account"
                ? "Account reactivated"
                : "Saved successfully",
      );
      setTimeout(() => msg(""), 2000);
    } catch (e) {
      error(e.message);
    } finally {
      lock(false);
    }
  }
  const brand = (
    <h2>
      <span className="logo">
        <Activity size={26} />
      </span>
      Afya<span>360</span>
    </h2>
  );
  function newPasswords(temp) {
    return (
      <>
        <label>
          {temp ? "Temporary password" : "New password"}
          <input
            required
            minLength={8}
            maxLength={128}
            type="password"
            name="replacement"
            autoComplete="new-password"
          />
        </label>
        <label>
          {temp ? "Confirm temporary password" : "Confirm new password"}
          <input
            required
            type="password"
            name="confirmation"
            autoComplete="new-password"
          />
        </label>
        <sub>Use 8–128 characters.</sub>
      </>
    );
  }
  function passwordForm(forced) {
    return (
      <form key="password-change" onSubmit={submit}>
        {forced && (
          <>
            {brand}
            <h3>Change your temporary password</h3>
            <sub>{user.name}, choose a new password to continue.</sub>
          </>
        )}
        <label>
          {forced ? "Temporary password" : "Current password"}
          <input
            required
            type="password"
            name="current"
            autoComplete="current-password"
          />
        </label>
        {newPasswords(false)}
        <sub>Changing your password signs you out on other devices.</sub>
        <em role="alert">{err}</em>
        <button disabled={busy}>Save new password</button>
        {forced && (
          <button
            type="button"
            className="plain"
            onClick={async () => {
              go("Dashboard");
              await api({ action: "logout" });
            }}
          >
            Sign out
          </button>
        )}
      </form>
    );
  }
  if (user?.mustChange) return <center>{passwordForm(true)}</center>;
  if (!user)
    return (
      <center>
        <form onSubmit={submit}>
          {brand}
          <h3>Staff sign in</h3>
          <input placeholder="Full name" name="name" required />
          <input
            placeholder="Password"
            type="password"
            name="password"
            required
          />
          <em>{err}</em>
          <button disabled={busy}>Sign in</button>
          {demo && (
            <button
              type="button"
              className="plain"
              onClick={() =>
                api({
                  action: "login",
                  name: "Grace Mwangi",
                  password: "AfyaDemo360!",
                })
              }
            >
              Explore demo
            </button>
          )}
        </form>
      </center>
    );
  const role = user.role,
    can = (k) => admin || data.grants.includes(k + ".create");
  const pat = list("Patients"),
    apt = list("Appointments"),
    bills = list("Billing"),
    stock = list("Inventory"),
    rx = list("Pharmacy"),
    sum = (a) => a.reduce((s, r) => s + Number(r.amount), 0),
    low = stock
      .filter((r) => r.qty <= +r.minimum)
      .sort((a, b) => a.qty - b.qty),
    soon = stock.filter(
      (r) => Date.parse(r.expiry) - Date.parse(today) <= 30 * 86400000,
    ),
    alerts = [...new Set([...low, ...soon])],
    daily = apt
      .filter((r) => r.date === today)
      .sort((a, b) => a.time.localeCompare(b.time));
  let stats = [
    ["Total patients", pat.length, "Patients"],
    ["Today's appointments", daily.length, "Appointments"],
    [
      "Pending prescriptions",
      rx.filter((r) => r.status === "Pending").length,
      "Pharmacy",
    ],
    ["Today's revenue", sum(bills.filter((r) => r.paid === today)), "Billing"],
    [
      "Pending tests",
      list("Laboratory").filter((r) => r.status === "Pending").length,
      "Laboratory",
    ],
    ["Low stock", low.length, "Inventory"],
    [
      "Admissions",
      list("Admissions").filter((r) => r.status === "Admitted").length,
      "Admissions",
    ],
  ].filter((a) => ok(a[2]));
  const visitLabel = (v) =>
    v.date +
    " · " +
    v.time +
    " · " +
    v.doctor +
    " · " +
    v.service +
    " (#" +
    v.id +
    ")";
  const patientVisits = (patient) =>
    apt
      .filter((v) => v.patient === Number(patient))
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const clinicalRecords = rows.filter((r) => clinicalKinds.includes(r.kind));
  function clinicalEntry(r) {
    return (
      <div className="clinicalEntry" key={r.id}>
        {r.kind === "Triage" ? (
          <>
            {r.recordedAt && (
              <sub>
                Recorded{" "}
                {new Date(r.recordedAt).toLocaleString("en-GB", {
                  timeZone: "Africa/Nairobi",
                  dateStyle: "medium",
                  timeStyle: "medium",
                })}{" "}
                EAT
              </sub>
            )}
            <div className="vitals">
              {[
                ["BP", r.bp, "mmHg"],
                ["Temperature", r.temperature, "°C"],
                ["Pulse", r.pulse, "bpm"],
                ["Weight", r.weight, "kg"],
                ["SpO₂", r.oxygen, "%"],
              ].map(([key, value, unit]) => (
                <span key={key}>
                  <b>{key}</b>{" "}
                  {value == null || value === ""
                    ? "Not recorded"
                    : value + (/^[0-9., /]+$/.test(value) ? " " + unit : "")}
                </span>
              ))}
            </div>
          </>
        ) : r.kind === "Consultations" ? (
          <>
            <div>
              <b>Diagnosis</b> {r.diagnosis}
            </div>
            <div>
              <b>Treatment</b> {r.treatment || "Not recorded"}
            </div>
          </>
        ) : r.kind === "Pharmacy" ? (
          <>
            <div>
              <b>Medicine</b>{" "}
              {stock.find((med) => med.id == r.drug)?.name ||
                "Medicine #" + r.drug}{" "}
              · {r.status}
            </div>
            <div>
              <b>Dosage</b> {r.dosage || "Not recorded separately"}
            </div>
            <div>
              <b>Instructions</b> {r.instructions || "Not recorded"}
            </div>
          </>
        ) : (
          <div>
            <b>{r.test}</b>{" "}
            {r.status === "Completed"
              ? r.result || "Result unavailable"
              : "Result pending"}
          </div>
        )}
      </div>
    );
  }
  function visitCare(v) {
    const linked = clinicalRecords.filter(
      (r) => r.patient === v.patient && r.appointment === v.id,
    );
    return clinicalKinds.filter(ok).map((kind) => {
      const items = linked.filter((r) => r.kind === kind);
      return (
        <div className="careGroup" key={kind}>
          {kind !== "Consultations" && (
            <h4>
              {kind === "Triage"
                ? "Triage vital signs"
                : kind === "Pharmacy"
                  ? "Prescribed medicines"
                  : "Laboratory results"}
            </h4>
          )}
          {items.length ? (
            items.map(clinicalEntry)
          ) : (
            <sub>
              {
                {
                  Triage: "No vitals linked",
                  Consultations: "No diagnosis or treatment linked",
                  Pharmacy: "No prescriptions linked",
                  Laboratory: "No tests linked",
                }[kind]
              }
            </sub>
          )}
        </div>
      );
    });
  }
  function history(patient) {
    const appointments = patientVisits(patient);
    const separate = clinicalRecords.filter(
      (r) =>
        r.patient === patient &&
        !appointments.some((v) => v.id === r.appointment),
    );
    return (
      <div className="visits">
        <h3>
          {ok("Consultations")
            ? "Appointment history and clinical findings"
            : "Appointments"}
        </h3>
        {!appointments.length && <p>No appointments recorded.</p>}
        {appointments.map((v) => (
          <div className="visit" key={v.id}>
            <strong>
              {v.date} · {v.time} · {v.status}
            </strong>
            <sub>
              {v.doctor} · {v.service} · #{v.id}
            </sub>
            {visitCare(v)}
            <button className="link" onClick={() => details(v)}>
              Open appointment
            </button>
          </div>
        ))}
        {!!separate.length && (
          <>
            <h3>Records without a linked appointment</h3>
            {separate.map((r) => (
              <div key={r.id} className="visit">
                <strong>
                  {r.date} · {r.kind} #{r.id}
                </strong>
                {clinicalEntry(r)}
                <button className="link" onClick={() => details(r)}>
                  Review record
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    );
  }
  const name = (r) => r.name || find(r.patient)?.name || r.service || "",
    show = (k, v) =>
      k === "appointment"
        ? find(v)
          ? visitLabel(find(v))
          : "No linked appointment"
        : ["patient", "drug"].includes(k)
          ? find(v)?.name
          : v;
  const match = (r, s) =>
    [...Object.values(r), name(r), find(r.drug)?.name]
      .join(" ")
      .toLowerCase()
      .includes(s.toLowerCase());
  async function track(action, kind, id?) {
    try {
      const result = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, kind, id }),
      });
      if (!(await result.json()).logged) throw Error();
      return true;
    } catch {
      msg("Could not record access. Refresh and check your session.");
      setTimeout(() => msg(""), 4500);
      return false;
    }
  }
  const details = async (r) => {
    if (await track("view", r.kind, r.id)) open(r.kind, r, null);
  };
  const requestPrint = async (kind, id?) => {
    if (await track("print", kind, id)) window.print();
  };

  function next(r) {
    let k = r.kind,
      a = {
        Inventory: ["Restock", "qty"],
        Billing: ["Record payment", "method reference?"],
        Laboratory: ["Enter result", "result"],
        Pharmacy: ["Dispense", ""],
        Admissions: ["Discharge", "summary"],
        Appointments: [
          {
            Scheduled: "Check in",
            Waiting: "Start consultation",
            "In consultation": "Complete",
          }[r.status],
          "",
        ],
      }[k];
    if (
      !a?.[0] ||
      ["Paid", "Completed", "Dispensed", "Discharged"].includes(r.status) ||
      (!admin && !data.grants.includes(k + ".update"))
    )
      return null;
    return (
      <button
        className="link"
        onClick={(e) => {
          e.stopPropagation();
          open(k, r, a[1]);
        }}
      >
        {a[0]}
      </button>
    );
  }
  function table(a, k) {
    let cols = {
      Consultations: ["patient", "date", "diagnosis", "appointment"],
      Appointments: ["patient", "time", "doctor", "service", "status"],
      Patients: ["name", "id", "phone", "sex", "birth"],
      Inventory: ["name", "batch", "expiry", "qty", "price"],
      Pharmacy: ["patient", "drug", "qty", "status"],
      Billing: ["patient", "service", "amount", "status"],
      Staff: ["name", "role", "status", "department", "email", "phone"],
      Audit: ["name", "service", "time"],
    }[k] || [
      "patient",
      "date",
      ...fields[k].split(" ").slice(1, 3),
      ...(["Admissions", "Laboratory"].includes(k) ? ["status"] : []),
    ];
    if (!ok("Appointments")) cols = cols.filter((c) => c !== "appointment");
    if (k === "Appointments" && p !== "Dashboard")
      cols = ["patient", "date", ...cols.slice(1)];
    return (
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c}>
                  {c === "service" && k === "Appointments"
                    ? "Visit type"
                    : labels[c] || cap(c)}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {a.map((r, i) => (
              <tr key={r.id} onClick={() => details(r)}>
                {cols.map((c, j) => (
                  <td key={c}>
                    {!j ? (
                      <strong>
                        {r.patient || k === "Patients" ? (
                          <i
                            style={{
                              color: color[i % 4],
                              background: color[i % 4] + "16",
                            }}
                          >
                            {name(r)
                              .split(" ")
                              .map((s) => s[0])
                              .join("")
                              .slice(0, 2)}
                          </i>
                        ) : null}
                        {name(r)}
                      </strong>
                    ) : c === "status" ? (
                      <small className={r.status.split(" ")[0]}>
                        {r.status}
                      </small>
                    ) : (
                      show(c, r[c]) || "—"
                    )}
                  </td>
                ))}
                <td>
                  {p === "Dashboard" ? (
                    <ChevronRight />
                  ) : (
                    next(r) || <ChevronRight />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!a.length && <p>No matching records</p>}
      </div>
    );
  }
  let days = Array.from({ length: range }, (_, i) =>
      new Date(Date.parse(today) - (range - i - 1) * 86400000)
        .toISOString()
        .slice(0, 10),
    ),
    visits = days.map((d) => apt.filter((r) => r.date === d).length),
    max = Math.ceil(Math.max(4, ...visits) / 4) * 4;
  function plot(values, w, h, limit) {
    let x = w / (values.length - 1),
      y = (i) => h - (values[i] / limit) * h;
    return values.reduce(
      (s, v, i) =>
        i
          ? s +
            " C" +
            (i - 0.5) * x +
            " " +
            y(i - 1) +
            " " +
            (i - 0.5) * x +
            " " +
            y(i) +
            " " +
            i * x +
            " " +
            y(i)
          : "M0 " + y(0),
      "",
    );
  }
  const line = plot(visits, 600, 160, max);
  const create = (k) =>
    can(k) &&
    action[k] && (
      <button onClick={() => open(k)}>
        <Plus />
        {action[k]}
      </button>
    );
  const alertPanel = (
    <article>
      <header>
        <h3>Stock alerts</h3>
        <button className="link" onClick={() => go("Inventory")}>
          View all <ArrowRight />
        </button>
      </header>
      {alerts.map((r) => (
        <div className="alert" key={r.id} onClick={() => details(r)}>
          <b>
            <Pill />
          </b>
          <div>
            {r.name}
            <sub>{low.includes(r) ? "Low stock" : "Expiry · " + r.expiry}</sub>
          </div>
          <small>{r.qty} left</small>
        </div>
      ))}
      {!alerts.length && <p>No active alerts</p>}
    </article>
  );
  let records = list(p).filter((r) => match(r, filter));
  return (
    <div className={dark ? "dark" : ""}>
      <aside className={menu ? "visible" : ""}>
        {brand}
        {Object.entries(icons).map(
          ([k, I]) =>
            (ok(k) || ["Dashboard", "Reports"].includes(k)) && (
              <React.Fragment key={k}>
                {{
                  Dashboard: "Overview",
                  Patients: "Patient care",
                  Pharmacy: "Operations",
                  Reports: "Management",
                }[k] && (
                  <label>
                    {
                      {
                        Dashboard: "Overview",
                        Patients: "Patient care",
                        Pharmacy: "Operations",
                        Reports: "Management",
                      }[k]
                    }
                  </label>
                )}
                <button
                  className={p === k ? "active" : ""}
                  onClick={() => go(k)}
                >
                  <I />
                  {k === "Audit" ? "Staff activity" : k}
                </button>
              </React.Fragment>
            ),
        )}
        <footer>
          <Hospital />
          {facility.name}
        </footer>
      </aside>
      <main>
        {HOSTED && demo && (
          <div
            style={{
              textAlign: "center",
              padding: 10,
              background: "#fff4df",
              color: "#844800",
            }}
          >
            Public demo · Use fictional data only. Changes are shared and may
            reset at any time.
          </div>
        )}
        <nav>
          <button className="mobile" onClick={() => toggle(!menu)}>
            <Menu />
          </button>
          <section>
            <Search />
            <input
              placeholder="Search patients, medicines, records..."
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            {q && (
              <article className="results">
                {rows
                  .filter((r) => match(r, q))
                  .slice(0, 7)
                  .map((r) => (
                    <button key={r.id} onClick={() => details(r)}>
                      {name(r)} · {r.kind} #{r.id}
                    </button>
                  ))}
                <button onClick={() => search("")}>Close search</button>
              </article>
            )}
          </section>
          <button title="Toggle theme" onClick={() => theme(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            title="Notifications"
            onClick={() => open("Notifications", null, null)}
          >
            <Bell />
            {alerts.length > 0 && <u />}
          </button>
          <strong
            role="button"
            tabIndex={0}
            aria-label="Account"
            onKeyDown={(e) => {
              if (["Enter", " "].includes(e.key)) open("Account", null, null);
            }}
            onClick={() => open("Account", null, null)}
          >
            <i>
              {user.name
                .split(" ")
                .map((x) => x[0])
                .slice(0, 2)}
            </i>
            <div>
              {user.name}
              <sub>{role}</sub>
            </div>
          </strong>
        </nav>
        <div className="content">
          <header>
            <div>
              <h1>
                {p === "Dashboard"
                  ? "Hospital overview"
                  : p === "Audit"
                    ? "Staff activity"
                    : p}
              </h1>
              <sub>
                {new Date(today).toLocaleDateString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                })}
              </sub>
            </div>
            {create(p === "Dashboard" ? "Patients" : p)}
          </header>
          {["Dashboard", "Reports"].includes(p) ? (
            <>
              <div className="cards">
                {stats
                  .slice(0, p === "Reports" ? 99 : 4)
                  .map(([label, value, k], i) => {
                    let I = icons[k],
                      c = color[i % 4],
                      a = days
                        .slice(-7)
                        .map((d) =>
                          k === "Billing"
                            ? sum(bills.filter((r) => r.paid === d))
                            : list(k).filter((r) =>
                                k === "Patients" ? r.date <= d : r.date === d,
                              ).length,
                        ),
                      l = plot(a, 94, 30, Math.max(...a, 1));
                    return (
                      <article key={k} onClick={() => go(k)}>
                        <strong>
                          <b style={{ color: c, background: c + "15" }}>
                            <I />
                          </b>
                          {label}
                        </strong>
                        <h2>
                          {k === "Billing" && <span>KES </span>}
                          {money(value)}
                        </h2>
                        <svg
                          width="30%"
                          height="36"
                          viewBox="0 0 94 36"
                          preserveAspectRatio="none"
                        >
                          <path fill={c + "15"} d={l + " L94 36 H0 Z"} />
                          <path stroke={c} strokeWidth="2" fill="none" d={l} />
                        </svg>
                      </article>
                    );
                  })}
              </div>
              <div className="grid">
                {ok("Appointments") && (
                  <article>
                    <header>
                      <h3>Patient visits</h3>
                      <select
                        value={range}
                        onChange={(e) => period(+e.target.value)}
                      >
                        {[7, 14, 30].map((n) => (
                          <option key={n} value={n}>
                            Last {n} days
                          </option>
                        ))}
                      </select>
                    </header>
                    <div className="chart">
                      {[4, 3, 2, 1, 0].map((i) => (
                        <div key={i} style={{ top: (4 - i) * 25 + "%" }}>
                          <span>{(i * max) / 4}</span>
                        </div>
                      ))}
                      <svg viewBox="0 0 600 160" preserveAspectRatio="none">
                        <defs>
                          <linearGradient id="blue" x2="0" y2="1">
                            <stop stopColor="#367cff" stopOpacity=".28" />
                            <stop
                              offset="1"
                              stopColor="#367cff"
                              stopOpacity=".02"
                            />
                          </linearGradient>
                        </defs>
                        <path d={line + " V160 H0Z"} fill="url(#blue)" />
                        <path
                          d={line}
                          stroke="#286aff"
                          strokeWidth="3"
                          fill="none"
                        />
                      </svg>
                      {days.map((d, i) => (
                        <section
                          key={d}
                          style={{
                            left: (i * 100) / (range - 1) + "%",
                            width: 95 / range + "%",
                          }}
                          onMouseEnter={() => hover(i)}
                          onMouseLeave={() => hover(null)}
                        >
                          <u
                            style={{ bottom: (visits[i] * 100) / max + "%" }}
                          />
                          {hint === i && (
                            <small>
                              {d.slice(5)} · {visits[i]}
                            </small>
                          )}
                          {i % Math.ceil(range / 7) === 0 && (
                            <span>
                              {new Date(d).toLocaleDateString("en", {
                                weekday: range === 7 ? "short" : undefined,
                                ...(range !== 7
                                  ? { day: "numeric", month: "short" }
                                  : {}),
                                timeZone: "UTC",
                              })}
                            </span>
                          )}
                        </section>
                      ))}
                    </div>
                  </article>
                )}
                {ok("Inventory") && alertPanel}
              </div>
              {ok("Appointments") && (
                <article>
                  <header>
                    <h3>Today’s appointments</h3>
                    <button
                      className="link"
                      onClick={() => go("Appointments", today)}
                    >
                      View all <ArrowRight />
                    </button>
                  </header>
                  {table(daily.slice(0, 6), "Appointments")}
                </article>
              )}
              {ok("Billing") && p === "Reports" && (
                <article>
                  <h3>
                    Outstanding balance · KES{" "}
                    {money(sum(bills.filter((r) => r.status === "Unpaid")))}
                  </h3>
                  {table(
                    bills.filter((r) => r.status === "Unpaid"),
                    "Billing",
                  )}
                </article>
              )}
              {!ok("Appointments") && (
                <article>
                  {allowed.length ? (
                    table(list(allowed.at(-1)).slice(0, 10), allowed.at(-1))
                  ) : (
                    <p>No modules assigned. Contact your administrator.</p>
                  )}
                </article>
              )}
            </>
          ) : p === "Audit" && admin ? (
            <ActivityLog
              initial={filter}
              printLog={() => requestPrint("Audit")}
            />
          ) : p === "Settings" ? (
            <article>
              <h3>{facility.name}</h3>
              <p>
                {facility.address} {facility.phone}
              </p>
              <button onClick={() => open("Facility", facility)}>
                Edit facility
              </button>
            </article>
          ) : (
            <article>
              <header>
                <input
                  placeholder={"Filter " + p.toLowerCase()}
                  value={filter}
                  onChange={(e) => set(e.target.value)}
                />
                <button className="plain" onClick={() => requestPrint(p)}>
                  <Printer />
                  Print
                </button>
              </header>
              {table(records, p)}
            </article>
          )}
        </div>
      </main>
      {m && (
        <div
          className="overlay"
          onMouseDown={(e) => e.target === e.currentTarget && modal(null)}
        >
          <article className="dialog">
            <header>
              <h3>
                {m.operation ||
                  (m.kind === "Password"
                    ? "Change password"
                    : m.kind === "Patients" && m.r
                      ? facility.name + " · Patient record"
                      : m.form == null
                        ? m.kind
                        : m.r
                          ? m.kind === "Staff"
                            ? "Manage role and permissions"
                            : m.kind + " · Confirm update"
                          : action[m.kind])}
              </h3>
              <button className="plain" onClick={() => modal(null)}>
                <X />
              </button>
            </header>
            {m.operation ? (
              <form onSubmit={submit}>
                <strong>
                  {m.r.name} · {m.r.role} · #{m.r.id}
                </strong>
                {m.operation === "Reset password" ? (
                  <>
                    <sub>
                      This ends all current sessions. Share the temporary
                      password privately. The staff member must replace it
                      before accessing records. Account status stays unchanged.
                    </sub>
                    {newPasswords(true)}
                  </>
                ) : (
                  <sub>
                    {m.operation === "Deactivate account"
                      ? "This immediately ends all sessions and blocks sign-in. Records and permissions are retained."
                      : "This restores sign-in with the saved role and permissions. Previous sessions stay signed out."}
                  </sub>
                )}
                <em role="alert">{err}</em>
                <div className="actions">
                  <button
                    type="button"
                    className="plain"
                    onClick={() => details(m.r)}
                  >
                    Cancel
                  </button>
                  <button disabled={busy}>
                    Confirm {m.operation.toLowerCase()}
                  </button>
                </div>
              </form>
            ) : m.kind === "Password" ? (
              passwordForm(false)
            ) : m.kind === "Account" ? (
              <div className="actions">
                <button onClick={() => open("Profile")}>Edit profile</button>
                {(!admin || !demo) && (
                  <button onClick={() => open("Password", null, null)}>
                    Change password
                  </button>
                )}
                <button
                  onClick={async () => {
                    go("Dashboard");
                    await api({ action: "logout" });
                  }}
                >
                  <LogOut />
                  Sign out
                </button>
              </div>
            ) : m.kind === "Notifications" ? (
              alertPanel
            ) : (
              <>
                {m.r && (
                  <div className="details">
                    {Object.entries(m.r)
                      .filter(
                        ([k]) =>
                          k !== "kind" &&
                          k !== "permissions" &&
                          k !== "active" &&
                          k !== "mustChange" &&
                          (k !== "appointment" || ok("Appointments")),
                      )
                      .map(([k, v]) => (
                        <div key={k}>
                          <sub>{labels[k] || cap(k)}</sub>
                          {show(k, v)}
                        </div>
                      ))}
                    {m.r.patient && find(m.r.patient)?.allergies && (
                      <div>Allergies · {find(m.r.patient).allergies}</div>
                    )}
                  </div>
                )}
                {m.form != null ? (
                  <form onSubmit={submit}>
                    {m.kind === "Profile" && (
                      <>
                        <strong>{role}</strong>
                        <sub>
                          Your full name is also your sign-in name. Use the
                          updated name next time you sign in.
                        </sub>
                      </>
                    )}
                    {m.form
                      .split(" ")
                      .filter(Boolean)
                      .map((field) => {
                        if (field === "access")
                          return <AccessEditor key="access" staff={m.r} />;
                        let k = field.replace("?", ""),
                          options = {
                            appointment: [
                              ...patientVisits(m.patient).map((v) => [
                                v.id,
                                visitLabel(v),
                              ]),
                              ["walk-in", "No appointment / walk-in"],
                            ],
                            patient: pat.map((r) => [
                              r.id,
                              r.name + " #" + r.id,
                            ]),
                            drug: stock.map((r) => [
                              r.id,
                              r.name +
                                " · " +
                                r.batch +
                                " · " +
                                r.qty +
                                " left",
                            ]),
                            sex: ["Female", "Male", "Other"],
                            method: [
                              "Cash",
                              "Card",
                              "M-Pesa",
                              "SHA",
                              "Insurance",
                            ],
                            role: data.roles,
                          }[k];
                        return (
                          <label key={k}>
                            {labels[k] || cap(k)}
                            {field !== k ? " (optional)" : ""}
                            {options ? (
                              <select
                                name={k}
                                key={k === "appointment" ? m.patient : k}
                                onChange={
                                  k === "patient" &&
                                  clinicalKinds.includes(m.kind)
                                    ? (e) =>
                                        modal({
                                          ...m,
                                          patient: e.target.value,
                                          appointment: null,
                                        })
                                    : undefined
                                }
                                defaultValue={
                                  k === "patient"
                                    ? m.patient || ""
                                    : k === "appointment"
                                      ? m.appointment || ""
                                      : ""
                                }
                                required
                              >
                                <option value="">Select…</option>
                                {options.map((o) => (
                                  <option
                                    key={Array.isArray(o) ? o[0] : o}
                                    value={Array.isArray(o) ? o[0] : o}
                                  >
                                    {Array.isArray(o) ? o[1] : o}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                name={k}
                                defaultValue={
                                  m.kind === "Profile"
                                    ? user[k] || ""
                                    : m.kind === "Facility"
                                      ? m.r[k]
                                      : k === "visit"
                                        ? today
                                        : ""
                                }
                                required={field === k}
                                type={
                                  [
                                    "birth",
                                    "expiry",
                                    "visit",
                                    "followup",
                                  ].includes(k)
                                    ? "date"
                                    : ["time", "password", "email"].includes(k)
                                      ? k
                                      : [
                                            "qty",
                                            "price",
                                            "minimum",
                                            "amount",
                                          ].includes(k)
                                        ? "number"
                                        : "text"
                                }
                                min="1"
                                minLength={k === "password" ? 8 : undefined}
                                maxLength={k === "password" ? 128 : undefined}
                                placeholder={
                                  k === "password"
                                    ? "8–128 characters"
                                    : undefined
                                }
                              />
                            )}
                          </label>
                        );
                      })}
                    {m.kind === "Profile" && (
                      <sub>
                        Only an administrator can change roles and permissions.
                      </sub>
                    )}
                    {m.kind === "Billing" && m.r && (
                      <p>
                        Record verified payment only. No funds or claims are
                        transmitted.
                      </p>
                    )}
                    <em>{err}</em>
                    <button disabled={busy}>
                      {m.form === ""
                        ? "Confirm dispensing"
                        : m.r
                          ? m.kind === "Staff"
                            ? "Save access"
                            : "Confirm"
                          : "Save"}
                    </button>
                  </form>
                ) : (
                  <>
                    {next(m.r)}
                    {m.kind === "Staff" && admin && (
                      <button
                        className="link"
                        onClick={() => go("Audit", String(m.r.id))}
                      >
                        View activity log
                      </button>
                    )}
                    {m.kind === "Staff" &&
                      admin &&
                      m.r.role !== "Administrator" && (
                        <div className="actions">
                          <button onClick={() => open("Staff", m.r, "access")}>
                            Manage role and permissions
                          </button>
                          {[
                            "Reset password",
                            m.r.active === false
                              ? "Reactivate account"
                              : "Deactivate account",
                          ].map((operation) => (
                            <button
                              key={operation}
                              className="plain"
                              onClick={() => {
                                error("");
                                modal({ ...m, operation });
                              }}
                            >
                              {operation}
                            </button>
                          ))}
                          {m.r.mustChange && (
                            <sub>Password change required at next sign-in.</sub>
                          )}
                        </div>
                      )}
                    {m.kind === "Appointments" && (
                      <div className="visit">
                        {visitCare(m.r)}
                        <div className="actions">
                          {clinicalKinds.filter(can).map((k) => (
                            <button
                              key={k}
                              className="link"
                              onClick={() =>
                                open(k, null, fields[k], m.r.patient, m.r.id)
                              }
                            >
                              {action[k]}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {clinicalKinds.includes(m.kind) &&
                      can(m.kind) &&
                      ok("Appointments") && (
                        <button
                          className="link"
                          onClick={() =>
                            open(
                              m.kind,
                              m.r,
                              "appointment",
                              m.r.patient,
                              m.r.appointment,
                            )
                          }
                        >
                          {m.r.appointment
                            ? "Change appointment"
                            : "Link appointment"}
                        </button>
                      )}
                    {m.kind === "Patients" && (
                      <>
                        {ok("Appointments") && history(m.r.id)}
                        <h3 className="screenOnly">Patient history</h3>
                        <div className="actions">
                          {[
                            "Appointments",
                            "Triage",
                            "Consultations",
                            "Laboratory",
                            "Pharmacy",
                            "Admissions",
                            "Billing",
                          ]
                            .filter(can)
                            .map((k) => (
                              <button
                                key={k}
                                className="plain"
                                onClick={() => open(k, null, fields[k], m.r.id)}
                              >
                                {action[k]}
                              </button>
                            ))}
                        </div>
                        {rows
                          .filter(
                            (r) =>
                              r.patient === m.r.id && r.kind !== "Appointments",
                          )
                          .sort((a, b) => b.date.localeCompare(a.date))
                          .map((r) => (
                            <button
                              key={r.id}
                              className="link"
                              onClick={() => details(r)}
                            >
                              {r.date} · {r.kind} ·{" "}
                              {r.diagnosis || r.test || r.status || r.bp}
                            </button>
                          ))}
                      </>
                    )}
                    <button
                      className="plain"
                      onClick={() => requestPrint(m.kind, m.r.id)}
                    >
                      <Printer />
                      Print record
                    </button>
                  </>
                )}
              </>
            )}
          </article>
        </div>
      )}
      {toast && <output>{toast}</output>}
    </div>
  );
}
api()
  .then(() => {
    if (data.demo && !data.user && !sessionStorage.started) {
      sessionStorage.started = 1;
      return api({
        action: "login",
        name: "Grace Mwangi",
        password: "AfyaDemo360!",
      });
    }
  })
  .catch((e) => {
    document.getElementById("root").textContent = e.message;
  });
