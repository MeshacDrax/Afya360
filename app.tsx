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
  Triage: "patient bp temperature pulse weight oxygen",
  Consultations: "patient notes diagnosis treatment followup?",
  Laboratory: "patient test",
  Admissions: "patient ward bed notes",
  Pharmacy: "patient drug qty instructions",
  Inventory: "name batch expiry qty minimum price",
  Billing: "patient service amount",
  Staff: "name role password",
  Facility: "name address? phone?",
};
const labels = {
  birth: "Date of birth",
  bp: "Blood pressure",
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
  if (body?.kind && !v.user)
    throw Error("Session expired. Reload and select Explore demo.");
  data = v;
  root.render(<App />);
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
  function open(kind, r, form = fields[kind], patient) {
    modal({ kind, r, form, patient });
    error("");
    search("");
  }
  async function submit(e) {
    e.preventDefault();
    let d = Object.fromEntries(new FormData(e.target));
    lock(true);
    try {
      await api(
        !user
          ? { action: "login", ...d }
          : { kind: m.kind, id: m.r?.id, data: d },
      );
      go(p, filter);
      msg("Saved successfully");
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
  let role = user.role,
    can = (k) =>
      ok(k) &&
      !(
        {
          Doctor: ["Inventory", "Patients", "Triage"],
          Pharmacist: ["Patients", "Pharmacy"],
          Cashier: ["Patients"],
          Technician: ["Patients", "Laboratory"],
        }[role] || []
      ).includes(k);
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
  const name = (r) => r.name || find(r.patient)?.name || r.service || "",
    show = (k, v) => (["patient", "drug"].includes(k) ? find(v)?.name : v);
  const match = (r, s) =>
    [...Object.values(r), name(r), find(r.drug)?.name]
      .join(" ")
      .toLowerCase()
      .includes(s.toLowerCase());
  const details = (r) => open(r.kind, r, null);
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
      (role === "Doctor" && ["Inventory", "Laboratory", "Pharmacy"].includes(k))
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
      Appointments: ["patient", "time", "doctor", "service", "status"],
      Patients: ["name", "id", "phone", "sex", "birth"],
      Inventory: ["name", "batch", "expiry", "qty", "price"],
      Pharmacy: ["patient", "drug", "qty", "status"],
      Billing: ["patient", "service", "amount", "status"],
      Staff: ["name", "role"],
      Audit: ["name", "service", "time"],
    }[k] || [
      "patient",
      "date",
      ...fields[k].split(" ").slice(1, 3),
      ...(["Admissions", "Laboratory"].includes(k) ? ["status"] : []),
    ];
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
                  {k}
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
          <strong onClick={() => open("Account", null, null)}>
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
              <h1>{p === "Dashboard" ? "Hospital overview" : p}</h1>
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
                  {table(list(allowed.at(-1)).slice(0, 10), allowed.at(-1))}
                </article>
              )}
            </>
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
                <button className="plain" onClick={() => window.print()}>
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
                {m.form == null
                  ? m.kind
                  : m.r
                    ? m.kind + " · Confirm update"
                    : action[m.kind]}
              </h3>
              <button className="plain" onClick={() => modal(null)}>
                <X />
              </button>
            </header>
            {m.kind === "Account" ? (
              <button
                onClick={async () => {
                  go("Dashboard");
                  await api({ action: "logout" });
                }}
              >
                <LogOut />
                Sign out
              </button>
            ) : m.kind === "Notifications" ? (
              alertPanel
            ) : (
              <>
                {m.r && (
                  <div className="details">
                    {Object.entries(m.r)
                      .filter(([k]) => k !== "kind")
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
                    {m.form
                      .split(" ")
                      .filter(Boolean)
                      .map((field) => {
                        let k = field.replace("?", ""),
                          options = {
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
                                defaultValue={k === "patient" ? m.patient : ""}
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
                                  m.kind === "Facility"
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
                                    : ["time", "password"].includes(k)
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
                              />
                            )}
                          </label>
                        );
                      })}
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
                          ? "Confirm"
                          : "Save"}
                    </button>
                  </form>
                ) : (
                  <>
                    {next(m.r)}
                    {m.kind === "Patients" && (
                      <>
                        <h3>Patient history</h3>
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
                          .filter((r) => r.patient === m.r.id)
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
                    <button className="plain" onClick={() => window.print()}>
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
