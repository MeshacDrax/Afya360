import express from "express";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { buildSync } from "esbuild";
import { copyFileSync } from "node:fs";
buildSync({
  entryPoints: ["app.tsx"],
  bundle: true,
  outfile: "public/app.js",
  minify: true,
  loader: { ".woff2": "file" },
});
copyFileSync("index.html", "public/index.html");
const db = new DatabaseSync(process.env.DB || "afya.db");
db.exec(
  "CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY,kind TEXT,data TEXT)",
);
const all = () =>
  db
    .prepare("SELECT * FROM records ORDER BY id DESC")
    .all()
    .map((r) => ({ ...JSON.parse(r.data), kind: r.kind, id: r.id }));
const day = (offset = 0) =>
  new Date(Date.now() + 10800000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
const add = (kind, d) =>
  Number(
    db
      .prepare("INSERT INTO records(kind,data) VALUES(?,?)")
      .run(kind, JSON.stringify({ date: day(), ...d })).lastInsertRowid,
  );
const update = (r, d) =>
  db
    .prepare("UPDATE records SET data=? WHERE id=?")
    .run(JSON.stringify({ ...r, ...d }), r.id);
const hash = (p, s) => scryptSync(p, s, 32).toString("hex");
const staff = (name, role, password) => {
  let salt = randomUUID();
  add("Staff", { name, role, salt, hash: hash(password, salt) });
};
const demo = !process.env.ADMIN_PASSWORD;
if (!all().length) {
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
const roles = {
  Doctor: [
    "Patients",
    "Appointments",
    "Triage",
    "Consultations",
    "Laboratory",
    "Pharmacy",
    "Inventory",
    "Admissions",
  ],
  Nurse: ["Patients", "Appointments", "Triage", "Admissions"],
  Receptionist: ["Patients", "Appointments"],
  Pharmacist: ["Patients", "Pharmacy", "Inventory"],
  Cashier: ["Patients", "Billing"],
  Technician: ["Patients", "Laboratory"],
};
const app = express(),
  sessions = new Map();
app.use(express.static("public"), express.json({ limit: "20kb" }));
app.use("/api", (req, res) => {
  res.set("Cache-Control", "no-store");
  let rows = all(),
    b = req.body || {},
    token = req.headers.cookie?.match(/(?:^|; )sid=([^;]+)/)?.[1],
    session = sessions.get(token),
    user = rows.find((r) => r.id === session?.id && session.until > Date.now());
  const fail = (message, status = 400) =>
    res.status(status).json({ error: message });
  if (req.method === "POST") {
    if (!req.is("application/json")) return fail("JSON required");
    if (b.action === "logout") {
      sessions.delete(token);
      return res.json({ demo });
    }
    if (b.action === "login") {
      user = rows.find((r) => r.kind === "Staff" && r.name === b.name);
      if (
        !user ||
        typeof b.password !== "string" ||
        !timingSafeEqual(
          Buffer.from(hash(b.password, user.salt)),
          Buffer.from(user.hash),
        )
      )
        return fail("Invalid credentials");
      token = randomUUID();
      sessions.set(token, { id: user.id, until: Date.now() + 28800000 });
      res.cookie("sid", token, { httpOnly: true, sameSite: "strict" });
    }
  }
  if (!user) return res.json({ demo });
  const admin = user.role === "Administrator",
    allowed = (k) => admin || roles[user.role].includes(k) || k === "Facility";
  if (req.method === "POST" && b.action !== "login") {
    let { kind, id, data: d = {} } = b,
      r = rows.find((x) => x.id === id),
      get = (i, k) => rows.find((x) => x.id === Number(i) && x.kind === k);
    const check = (v) => {
      if (!v)
        throw Error("Check required fields, permissions and record status");
    };
    const pos = (n) => Number.isSafeInteger(+n) && +n > 0 && +n < 1e8;
    db.exec("BEGIN IMMEDIATE");
    try {
      check(allowed(kind) && (!id || r?.kind === kind));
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
      if (id) {
        if (kind === "Pharmacy") {
          check(
            (admin || user.role === "Pharmacist") && r.status === "Pending",
          );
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
          check(pos(d.qty) && user.role !== "Doctor");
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
          check(
            (admin || user.role === "Technician") &&
              d.result &&
              r.status === "Pending",
          );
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
      } else if (kind === "Staff") {
        check(
          d.name &&
            roles[d.role] &&
            Object.hasOwn(roles, d.role) &&
            d.password?.length >= 10 &&
            !rows.some((x) => x.name === d.name),
        );
        staff(d.name, d.role, d.password);
      } else {
        if (!["Patients", "Inventory"].includes(kind)) {
          d.patient = +d.patient;
          check(get(d.patient, "Patients"));
        }
        switch (kind) {
          case "Patients":
            check(
              d.name?.trim() &&
                d.phone &&
                d.birth <= day() &&
                ["Receptionist", "Administrator", "Nurse"].includes(user.role),
            );
            break;
          case "Inventory":
            check(
              user.role !== "Doctor" &&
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
            check(
              (admin || user.role === "Doctor") &&
                get(d.drug, "Inventory") &&
                pos(d.qty) &&
                d.instructions,
            );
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
            check(d.diagnosis && d.notes);
            break;
          case "Triage":
            check(user.role !== "Doctor" && d.bp);
            break;
          case "Laboratory":
            check(user.role !== "Technician" && d.test);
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
      add("Audit", {
        name: user.name,
        service: kind + " #" + (id || all()[0].id),
        time: new Date().toISOString(),
      });
      db.exec("COMMIT");
      rows = all();
    } catch (e) {
      db.exec("ROLLBACK");
      return fail(e.message || "Invalid operation");
    }
  }
  res.json({
    demo,
    user: { name: user.name, role: user.role },
    today: day(),
    roles: Object.keys(roles),
    allowed: admin ? null : roles[user.role],
    rows: rows
      .filter((r) => allowed(r.kind))
      .map(({ hash, salt, ...r }) =>
        !admin &&
        r.kind === "Patients" &&
        !["Doctor", "Nurse"].includes(user.role)
          ? {
              id: r.id,
              kind: r.kind,
              name: r.name,
              date: r.date,
              allergies: user.role === "Pharmacist" ? r.allergies : undefined,
            }
          : r,
      ),
  });
});
app.listen(process.env.PORT || 3000, "0.0.0.0");
