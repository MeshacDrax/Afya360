import {
  defaults,
  valid,
  permissions,
  modules,
  clinicalKinds,
} from "./access.mjs";
import express from "express";
import { cloud, transact } from "./storage.mjs";
import { randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
const day = (offset = 0) =>
  new Date(Date.now() + 10800000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
const demo = !cloud && !process.env.ADMIN_PASSWORD;
function handle(req, store, token) {
  const { all, update } = store;
  const add = (kind, d) => store.add(kind, { date: day(), ...d });
  const hash = (p, s) => scryptSync(p, s, 32).toString("hex");
  const staff = (name, role, password, permissions) => {
    let salt = randomUUID();
    return add("Staff", {
      name,
      role,
      permissions,
      salt,
      hash: hash(password, salt),
    });
  };

  if (!all().length) {
    if (
      cloud &&
      (!process.env.ADMIN_PASSWORD ||
        process.env.ADMIN_PASSWORD.trim().length < 8)
    )
      throw Error("Bootstrap secret required");
    staff(
      "Grace Mwangi",
      "Administrator",
      process.env.ADMIN_PASSWORD || "AfyaDemo360!",
    );
    add("Facility", { name: "Afya Medical Centre" });
    if (demo) {
      let ids =
        "Faith Wanjiku,David Otieno,Amina Hassan,James Kamau,Lucy Njeri,Brian Kiptoo,Mary Achieng,Peter Maina"
          .split(",")
          .map((name, i) =>
            add("Patients", {
              name,
              phone: "070000000" + i,
              birth: "199" + i + "-01-15",
              sex: i % 2 ? "Male" : "Female",
              allergies: "Unknown",
            }),
          );
      for (let i = 0; i < 120; i++)
        ids.push(
          add("Patients", {
            name:
              ["Janet", "Victor", "Sarah", "Paul", "Esther"][i % 5] +
              " " +
              ["Mutua", "Kariuki", "Ali", "Ouma", "Kibet", "Wambui", "Mugo"][
                i % 7
              ] +
              " " +
              (i + 1),
            date: day(-60 + (i % 28)),
          }),
        );
      for (let i = 0; i < 30; i++)
        for (
          let j = 0;
          j < [12, 18, 16, 24, 21, 31, 26, 22, 29, 20][i % 10];
          j++
        ) {
          let patient = ids[i === 29 ? j : (i * 5 + j) % 128],
            date = day(i - 29);
          add("Appointments", {
            patient,
            date,
            time:
              String(8 + Math.floor(j / 3)).padStart(2, "0") +
              ":" +
              ["00", "20", "40"][j % 3],
            doctor: ["Dr. J. Kimani", "Dr. S. Patel", "Dr. L. Njoroge"][j % 3],
            service: [
              "General consultation",
              "Pediatrics",
              "Follow-up",
              "Cardiology",
            ][j % 4],
            status:
              i < 29 || j > 7
                ? "Completed"
                : ["Waiting", "In consultation", "Scheduled"][j % 3],
          });
          add("Billing", {
            patient,
            date,
            service: "Consultation",
            amount: 1000 + j * 150,
            status: j === 2 ? "Unpaid" : "Paid",
            method: j === 2 ? "" : "Cash",
            paid: j === 2 ? "" : date,
          });
        }
      [
        "Paracetamol 500 mg",
        "Amoxicillin 250 mg",
        "Ibuprofen 400 mg",
        "Metformin 500 mg",
        "Cetirizine 10 mg",
        "Omeprazole 20 mg",
      ].forEach((name, i) => {
        let drug = add("Inventory", {
          name,
          batch: "BT-240" + i,
          expiry: day(i === 3 ? 18 : 320),
          qty: [12, 8, 16, 98, 150, 85][i],
          minimum: 20,
          price: 25,
        });
        add("Pharmacy", {
          patient: ids[i],
          drug,
          qty: 2,
          instructions: "Demo only",
          status: "Pending",
        });
      });
    }
  }
  const roles = defaults;
  let rows = all(),
    b = req.body || {},
    user = rows.find(
      (r) =>
        r.kind === "Staff" && r.active !== false && r.id === store.session?.id,
    );
  function log(actor, event, service, instant = Date.now()) {
    if (!actor) return;
    const time = new Date(instant).toISOString();
    add("Audit", {
      staffId: actor.id,
      name: actor.name,
      role: actor.role,
      event,
      service,
      time,
      date: new Date(instant + 10800000).toISOString().slice(0, 10),
    });
  }
  for (const ended of store.expired) {
    log(
      rows.find((r) => r.kind === "Staff" && r.id === ended.staff_id),
      "Session expired",
      "Eight-hour session limit",
      Number(ended.expires),
    );
  }
  const fail = (message) => ({ error: message });
  if (req.method === "POST") {
    if (!req.is("application/json")) return fail("JSON required");
    if (b.action === "logout") {
      log(user, "Signed out", "Manual sign-out");
      store.logout = true;
      return { demo };
    }
    if (b.action === "login") {
      const previous = user;
      user = rows.find((r) => r.kind === "Staff" && r.name === b.name);
      if (
        !user ||
        user.active === false ||
        typeof b.password !== "string" ||
        !timingSafeEqual(
          Buffer.from(hash(b.password, user.salt)),
          Buffer.from(user.hash),
        )
      )
        return fail("Invalid credentials");
      log(previous, "Session replaced", "New sign-in in the same browser");
      log(
        user,
        "Signed in",
        user.mustChange
          ? "Temporary password · restricted access"
          : "Staff sign-in",
      );
      token = randomUUID();
      store.login = { token, id: user.id };
    }
  }
  if (!user) return { demo };
  if (
    user.mustChange &&
    (req.method !== "POST" || b.action === "login" || b.kind !== "Password")
  ) {
    if (req.method === "POST" && b.action !== "login")
      return fail("Change your temporary password first.");
    return { demo, user: { name: user.name, mustChange: true } };
  }
  if (
    demo &&
    process.env.VERCEL &&
    ["Staff", "Facility", "Profile"].includes(b.kind)
  )
    return fail(
      "Account and facility changes are disabled on the public demo.",
    );
  const admin = user.role === "Administrator",
    grants = permissions(user),
    allowed = (k) => admin || grants.includes(k) || k === "Facility";
  if (req.method === "GET" && req.query.activity === "1") {
    if (!admin) return fail("Administrator access required");
    return {
      activity: rows.filter((r) => r.kind === "Audit"),
      staff: rows
        .filter((r) => r.kind === "Staff")
        .map(({ name, id }) => ({ name, id })),
    };
  }
  if (req.method === "POST" && ["view", "print"].includes(b.action)) {
    const record = rows.find((r) => r.id === b.id && r.kind === b.kind);
    if (
      !allowed(b.kind) ||
      (!Object.hasOwn(modules, b.kind) &&
        !["Staff", "Facility", "Audit"].includes(b.kind)) ||
      (!record && (b.action === "view" || b.id !== undefined))
    )
      return fail("Access denied");
    log(
      user,
      b.action === "view" ? "Opened record" : "Requested print",
      b.kind + (record ? " #" + record.id : " list"),
    );
    return { logged: true };
  }
  if (req.method === "POST" && b.action !== "login") {
    let { kind, id, data: d = {} } = b,
      r = rows.find((x) => x.id === id),
      get = (i, k) => rows.find((x) => x.id === Number(i) && x.kind === k);
    const check = (v) => {
      if (!v)
        throw Error("Check required fields, permissions and record status");
    };
    const pos = (n) => Number.isSafeInteger(+n) && +n > 0 && +n < 1e8;

    try {
      check(typeof kind === "string" && (!id || r?.kind === kind));
      const linking =
        clinicalKinds.includes(kind) && id && Object.hasOwn(d, "appointment");
      if (kind !== "Profile" && kind !== "Password" && !admin) {
        check(
          Object.hasOwn(modules, kind) &&
            grants.includes(kind) &&
            grants.includes(kind + (id && !linking ? ".update" : ".create")),
        );
        if (id && kind === "Patients")
          throw Error("Patient details are read-only");
      }
      for (let key in d)
        check(
          typeof d[key] === "string" &&
            ![
              "kind",
              "id",
              "status",
              "date",
              "paid",
              "hash",
              "salt",
              "__proto__",
            ].includes(key),
        );
      const visitFor = (patient) => {
        if (d.appointment === "walk-in") return null;
        const visit = get(d.appointment, "Appointments");
        if (!visit || visit.patient !== patient)
          throw Error("Select an appointment for this patient.");
        return visit.id;
      };
      if (kind === "Profile") {
        check(
          !id &&
            Object.keys(d).every((k) =>
              ["name", "phone", "email", "department"].includes(k),
            ),
        );
        const name = d.name?.trim();
        if (
          !name ||
          name.length > 100 ||
          rows.some(
            (x) =>
              x.kind === "Staff" &&
              x.id !== user.id &&
              x.name.toLowerCase() === name.toLowerCase(),
          )
        )
          throw Error("Enter a unique staff name.");
        check(!d.email || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email));
        check(Object.values(d).every((v) => v.length <= 150));
        update(user, { ...d, name });
        id = user.id;
      } else if (kind === "Staff" && b.operation) {
        check(admin && r && id !== user.id && r.role !== "Administrator");
        if (b.operation === "Reset password") {
          if (
            !d.replacement ||
            d.replacement.trim().length < 8 ||
            d.replacement.length > 128
          )
            throw Error("Use 8–128 characters.");
          if (d.confirmation !== d.replacement)
            throw Error("Passwords do not match.");
          if (hash(d.replacement, r.salt) === r.hash)
            throw Error("Choose a different temporary password.");
          const salt = randomUUID();
          update(r, {
            salt,
            hash: hash(d.replacement, salt),
            mustChange: true,
          });
        } else {
          check(
            ["Deactivate account", "Reactivate account"].includes(b.operation),
          );
          const active = b.operation === "Reactivate account";
          if (active === (r.active !== false))
            throw Error("Account status changed. Reload and try again.");
          update(r, { active });
        }
        store.revoke = id;
      } else if (kind === "Staff") {
        check(admin && Object.hasOwn(defaults, d.role));
        const keys =
          d.permissions === undefined
            ? defaults[d.role].split(" ")
            : JSON.parse(d.permissions);
        check(valid(keys));
        if (id) {
          check(r.role !== "Administrator" && id !== user.id);
          update(r, { role: d.role, permissions: keys });
          store.revoke = id;
        } else {
          const name = d.name?.trim();
          check(
            name &&
              name.length <= 100 &&
              d.password?.trim().length >= 8 &&
              d.password.length <= 128,
          );
          if (
            rows.some(
              (x) =>
                x.kind === "Staff" &&
                x.name.toLowerCase() === name.toLowerCase(),
            )
          )
            throw Error("This sign-in name is already used.");
          id = staff(name, d.role, d.password, keys);
        }
      } else if (kind === "Password") {
        check(!id && !(admin && demo));
        if (
          !d.current ||
          !timingSafeEqual(
            Buffer.from(hash(d.current, user.salt)),
            Buffer.from(user.hash),
          )
        )
          throw Error("Current password is incorrect.");
        if (
          !d.replacement ||
          d.replacement.trim().length < 8 ||
          d.replacement.length > 128 ||
          d.current === d.replacement
        )
          throw Error("Use a different password with 8–128 characters.");
        if (d.replacement !== d.confirmation)
          throw Error("New passwords do not match.");
        const salt = randomUUID();
        update(user, {
          salt,
          hash: hash(d.replacement, salt),
          mustChange: false,
        });
        store.revoke = user.id;
        store.login = { id: user.id, token: randomUUID() };
        id = user.id;
      } else if (id) {
        if (linking) {
          const appointment = visitFor(r.patient);
          if ((r.appointment || null) !== (Number(d.previous) || null))
            throw Error("Appointment link changed. Reload and try again.");
          update(r, { appointment });
        } else if (kind === "Pharmacy") {
          check(r.status === "Pending");
          let med = get(r.drug, "Inventory");
          if (med.qty < r.qty || med.expiry <= day())
            throw Error("Insufficient stock or expired batch");
          update(med, { qty: med.qty - r.qty });
          update(r, { status: "Dispensed" });
          add("Billing", {
            patient: r.patient,
            service: med.name + " × " + r.qty,
            amount: r.qty * med.price,
            status: "Unpaid",
          });
        } else if (kind === "Inventory") {
          check(pos(d.qty));
          update(r, { qty: +r.qty + +d.qty });
        } else if (kind === "Billing") {
          check(
            r.status === "Unpaid" &&
              ["Cash", "M-Pesa", "Card", "SHA", "Insurance"].includes(d.method),
          );
          update(r, {
            status: "Paid",
            method: d.method,
            reference: d.reference,
            paid: day(),
          });
        } else if (kind === "Laboratory") {
          check(d.result && r.status === "Pending");
          update(r, { status: "Completed", result: d.result });
        } else if (kind === "Admissions") {
          check(r.status === "Admitted" && d.summary);
          update(r, { status: "Discharged", summary: d.summary });
        } else if (kind === "Appointments") {
          let next = {
            Scheduled: "Waiting",
            Waiting: "In consultation",
            "In consultation": "Completed",
          }[r.status];
          check(next);
          update(r, { status: next });
        } else if (kind === "Facility") {
          check(d.name);
          update(r, d);
        } else throw Error();
      } else {
        if (!["Patients", "Inventory"].includes(kind)) {
          d.patient = +d.patient;
          check(get(d.patient, "Patients"));
        }
        switch (kind) {
          case "Patients":
            check(d.name?.trim() && d.phone && d.birth <= day());
            break;
          case "Inventory":
            check(
              d.name &&
                d.batch &&
                d.expiry > day() &&
                pos(d.qty) &&
                pos(d.price) &&
                pos(d.minimum),
            );
            d.qty = +d.qty;
            break;
          case "Pharmacy":
            d.appointment = d.appointment ? visitFor(d.patient) : null;
            if (d.dosage !== undefined) check(d.dosage.trim());
            check(get(d.drug, "Inventory") && pos(d.qty) && d.instructions);
            d.qty = +d.qty;
            d.status = "Pending";
            break;
          case "Billing":
            check(pos(d.amount) && d.service);
            d.status = "Unpaid";
            break;
          case "Appointments":
            check(
              d.visit &&
                d.time &&
                d.doctor &&
                d.service &&
                !rows.some(
                  (x) =>
                    x.kind === kind &&
                    x.date === d.visit &&
                    x.time === d.time &&
                    x.doctor === d.doctor,
                ),
            );
            d.date = d.visit;
            d.status = "Scheduled";
            break;
          case "Consultations":
            check(d.diagnosis?.trim() && d.notes);
            d.appointment = d.appointment ? visitFor(d.patient) : null;
            break;
          case "Triage":
            d.appointment = d.appointment ? visitFor(d.patient) : null;
            d.recordedAt = new Date().toISOString();
            check(d.bp);
            break;
          case "Laboratory":
            check(!Object.hasOwn(d, "result"));
            d.appointment = d.appointment ? visitFor(d.patient) : null;
            check(d.test);
            d.status = "Pending";
            break;
          case "Admissions":
            check(
              d.bed &&
                d.ward &&
                !rows.some(
                  (x) =>
                    x.status === "Admitted" &&
                    x.ward === d.ward &&
                    x.bed === d.bed,
                ),
            );
            d.status = "Admitted";
            break;
          default:
            throw Error();
        }
        id = add(kind, d);
      }
      const created = {
        Patients: "Registered patient",
        Appointments: "Booked appointment",
        Triage: "Recorded vitals",
        Consultations: "Recorded consultation",
        Laboratory: "Ordered laboratory test",
        Pharmacy: "Prescribed medicine",
        Inventory: "Added stock batch",
        Admissions: "Admitted patient",
        Billing: "Created invoice",
        Staff: "Created staff account",
      };
      const changed = {
        Appointments: "Updated appointment",
        Laboratory: "Entered laboratory result",
        Pharmacy: "Dispensed medicine and billed patient",
        Inventory: "Restocked batch",
        Admissions: "Discharged patient",
        Billing: "Recorded payment",
        Facility: "Updated facility",
        Staff: "Changed role or permissions",
      };
      const event =
        kind === "Password"
          ? "Changed own password"
          : kind === "Profile"
            ? "Edited own profile"
            : linking
              ? "Updated appointment link"
              : kind === "Staff" && b.operation
                ? b.operation
                : r
                  ? changed[kind]
                  : created[kind];
      const target = all().find((x) => x.id === id);
      let service =
        (kind === "Profile" || kind === "Password" ? "Staff" : kind) +
        " #" +
        id;
      if (kind === "Staff" && !b.operation)
        service += " · " + target.role + " · " + permissions(target).join(", ");
      if (kind === "Staff" && b.operation)
        service = b.operation + " · Staff #" + id;
      if (kind === "Appointments") service += " · " + target.status;
      if (clinicalKinds.includes(kind))
        service += target.appointment
          ? " · Appointment #" + target.appointment
          : " · Unlinked";
      log(user, event, service);
      store.onRevoke = (count) =>
        log(
          target,
          "Forced sign-out",
          event + " · " + count + " session(s) · by staff #" + user.id,
        );
      rows = all();
    } catch (e) {
      return fail(e.message || "Invalid operation");
    }
  }
  return {
    demo,
    user: {
      name: user.name,
      role: user.role,
      email: user.email,
      phone: user.phone,
      department: user.department,
    },
    grants,
    today: day(),
    roles: Object.keys(roles),
    allowed: admin
      ? null
      : Object.keys(modules).filter((k) => grants.includes(k)),
    rows: rows
      .filter((r) => allowed(r.kind))
      .map(({ hash, salt, ...r }) =>
        r.kind === "Staff"
          ? { ...r, status: r.active === false ? "Inactive" : "Active" }
          : !admin &&
              r.kind === "Patients" &&
              !grants.includes("Patients.update")
            ? {
                id: r.id,
                kind: r.kind,
                name: r.name,
                date: r.date,
                allergies: grants.includes("Pharmacy")
                  ? r.allergies
                  : undefined,
              }
            : r,
      ),
  };
}
const app = express();
app.use(express.static("public"), express.json({ limit: "20kb" }));
app.use("/api", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!["GET", "POST"].includes(req.method)) return res.sendStatus(405);
  if (process.env.VERCEL_ENV === "production" && !cloud)
    return res.status(503).json({ error: "Database configuration required" });
  const token = req.headers.cookie?.match(/(?:^|; )sid=([^;]+)/)?.[1];
  const options = {
    httpOnly: true,
    sameSite: "strict",
    secure: !!process.env.VERCEL,
    path: "/",
  };
  if (!token && req.method === "GET" && cloud) return res.json({ demo: false });
  try {
    let login, logout;
    const result = await transact(token, true, (store) => {
      const response = handle(req, store, token);
      login = store.login;
      logout = store.logout;
      return response;
    });
    if (login) res.cookie("sid", login.token, options);
    if (logout) res.clearCookie("sid", options);
    res.status(result.error ? 400 : 200).json(result);
  } catch {
    res
      .status(503)
      .json({ error: "Database unavailable. Check configuration or retry." });
  }
});
export default app;
if (!process.env.VERCEL) app.listen(process.env.PORT || 3000, "0.0.0.0");
