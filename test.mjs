import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
test("Patient journey, stock integrity and staff boundaries", async (t) => {
  const launch = () =>
    spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        DB: ":memory:",
        DATABASE_URL: process.env.AFYA_TEST_URL || "",
        VERCEL: "",
        VERCEL_ENV: "",
        PORT: "3901",
        ADMIN_PASSWORD: "TestAdminPass-12345",
      },
      stdio: "inherit",
    });
  let server = launch();
  t.after(() => server.kill());
  let cookie = "";
  async function call(body, status = 200) {
    let response = await fetch("http://localhost:3901/api", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    cookie = response.headers.get("set-cookie")?.split(";")[0] || cookie;
    let v = await response.json();
    assert.equal(response.status, status, v.error);
    return v.rows;
  }
  for (let i = 0; i < 60; i++) {
    try {
      await fetch("http://localhost:3901/api");
      break;
    } catch {
      await wait(100);
    }
  }
  assert.equal(await call({}), undefined);
  await call({
    action: "login",
    name: "Grace Mwangi",
    password: "TestAdminPass-12345",
  });
  const save = async (kind, data, id, status) =>
    call({ kind, data, id }, status);
  const login = {
    action: "login",
    name: "Grace Mwangi",
    password: "TestAdminPass-12345",
  };
  const other = (
    await fetch("http://localhost:3901/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(login),
    })
  ).headers
    .get("set-cookie")
    .split(";")[0];
  const change = {
    current: login.password,
    replacement: "Pass1234",
    confirmation: "Pass1234",
  };
  await save("Password", { ...change, current: "wrong" }, null, 400);
  await save("Password", { ...change, confirmation: "typo" }, null, 400);
  await save(
    "Password",
    { ...change, replacement: "Abc1234", confirmation: "Abc1234" },
    null,
    400,
  );
  const prior = cookie;
  const changed = await save("Password", change);
  assert.notEqual(cookie, prior);
  assert(!JSON.stringify(changed).includes(change.replacement));
  for (const sid of [prior, other, cookie]) {
    const result = await (
      await fetch("http://localhost:3901/api", { headers: { cookie: sid } })
    ).json();
    assert.equal(!!result.user, sid === cookie);
  }
  await call({ action: "logout" });
  await call(login, 400);
  await call({ ...login, password: change.replacement });
  let patient = (
    await save("Patients", { name: "Test", phone: "123", birth: "2001-01-01" })
  )[1].id;
  const second = (
    await save("Patients", {
      name: "Second",
      phone: "321",
      birth: "1999-01-01",
    })
  )[1].id;
  const book = async (time) =>
    (
      await save("Appointments", {
        patient: String(patient),
        visit: "2025-02-10",
        time,
        doctor: "Dr Demo",
        service: "Review",
      })
    )[1].id;
  const firstVisit = await book("08:00"),
    laterVisit = await book("14:00");
  const notes = {
    patient: String(patient),
    diagnosis: "Example",
    notes: "Test",
    appointment: String(firstVisit),
  };
  await save("Consultations", { ...notes, patient: String(second) }, null, 400);
  const record = (await save("Consultations", notes))[1];
  assert.equal(record.appointment, firstVisit);
  const corrected = await save(
    "Consultations",
    { appointment: String(laterVisit), previous: String(firstVisit) },
    record.id,
  );
  assert.equal(
    corrected.find((r) => r.id === record.id).appointment,
    laterVisit,
  );
  await save(
    "Consultations",
    { appointment: String(firstVisit), previous: String(firstVisit) },
    record.id,
    400,
  );
  await save("Consultations", {
    patient: String(patient),
    diagnosis: "Demo",
    notes: "Restricted",
  });
  let drug = (
    await save("Inventory", {
      name: "Demo",
      batch: "X",
      qty: "5",
      price: "20",
      minimum: "3",
      expiry: "2099-01-01",
    })
  )[1].id;
  const order = {
    patient: String(patient),
    appointment: String(firstVisit),
    test: "Example test",
  };
  await save("Laboratory", { ...order, patient: String(second) }, null, 400);
  const lab = (await save("Laboratory", order))[1];
  const labResult = (
    await save("Laboratory", { result: "Negative" }, lab.id)
  ).find((r) => r.id === lab.id);
  assert.equal(labResult.appointment, firstVisit);
  const relinked = (
    await save(
      "Laboratory",
      { appointment: String(laterVisit), previous: String(firstVisit) },
      lab.id,
    )
  ).find((r) => r.id === lab.id);
  assert.equal(relinked.result, "Negative");
  assert.equal(relinked.appointment, laterVisit);
  await save(
    "Pharmacy",
    {
      patient: String(second),
      appointment: String(firstVisit),
      drug: String(drug),
      dosage: "example dose",
      qty: "1",
      instructions: "demo",
    },
    null,
    400,
  );
  let rx = (
    await save("Pharmacy", {
      patient: String(patient),
      drug: String(drug),
      qty: "6",
      instructions: "demo",
    })
  )[1].id;
  const linkedRx = (
    await save("Pharmacy", { appointment: String(firstVisit) }, rx)
  ).find((r) => r.id === rx);
  assert.equal(linkedRx.appointment, firstVisit);
  assert.equal(linkedRx.instructions, "demo");
  await save("Pharmacy", {}, rx, 400);
  let rows = await save("Inventory", { qty: "2" }, drug);
  assert.equal(rows.find((x) => x.id === drug).qty, 7);
  const replies = await Promise.all(
    [1, 2].map(() =>
      fetch("http://localhost:3901/api", {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "Pharmacy", id: rx, data: {} }),
      }),
    ),
  );
  assert.deepEqual(replies.map((r) => r.status).sort(), [200, 400]);
  rows = (await replies.find((r) => r.ok).json()).rows;
  assert.equal(rows.filter((r) => r.kind === "Billing").length, 1);
  if (process.env.AFYA_TEST_URL) {
    await new Promise((resolve) => {
      server.once("exit", resolve);
      server.kill();
    });
    server = launch();
    for (let i = 0; i < 60; i++) {
      try {
        rows = (
          await (
            await fetch("http://localhost:3901/api", { headers: { cookie } })
          ).json()
        ).rows;
        break;
      } catch {
        await wait(100);
      }
    }
    assert.equal(rows.find((r) => r.id === rx).status, "Dispensed");
  }
  assert.equal(rows.find((x) => x.id === drug).qty, 1);
  await save("Pharmacy", {}, rx, 400);
  let invoice = rows.find((x) => x.kind === "Billing");
  assert.equal(invoice.amount, 120);
  let credentials = { name: "Test cashier", password: "Test1234" };
  await save(
    "Staff",
    { name: "Short", password: "Test123", role: "Cashier" },
    null,
    400,
  );
  const staffRows = await save("Staff", { ...credentials, role: "Cashier" });
  const cashier = staffRows.find((r) => r.name === credentials.name);
  const adminCookie = cookie;
  const triage = {
    patient: String(patient),
    bp: "110/70",
    temperature: "37",
    pulse: "80",
    weight: "62",
    oxygen: "98",
    appointment: String(firstVisit),
  };
  await save("Triage", { ...triage, patient: String(second) }, null, 400);
  const reading = (await save("Triage", triage))[1];
  assert.equal(reading.appointment, firstVisit);
  assert(reading.recordedAt);
  const moved = await save(
    "Triage",
    { appointment: String(laterVisit), previous: String(firstVisit) },
    reading.id,
  );
  assert.equal(moved.find((r) => r.id === reading.id).appointment, laterVisit);
  cookie = ""; // Sign in from a separate browser session.
  rows = await call({ action: "login", ...credentials });
  assert(
    !rows.some((x) => x.kind === "Consultations" || x.kind === "Inventory"),
  );
  await save("Password", { ...change, current: "wrong" }, null, 400);
  await save("Consultations", {}, null, 400);
  rows = await save("Billing", { method: "Cash" }, invoice.id);
  assert.equal(rows.find((x) => x.id === invoice.id).status, "Paid");
  await save("Billing", { method: "Cash" }, invoice.id, 400);

  await save("Profile", { name: "Bad", role: "Administrator" }, null, 400);
  await save("Profile", { name: "Bad" }, cashier.id, 400);
  await save("Profile", { name: "Grace Mwangi" }, null, 400);
  await save("Staff", { role: "Doctor" }, cashier.id, 400);
  await save(
    "Facility",
    { name: "Bad" },
    staffRows.find((r) => r.kind === "Facility").id,
    400,
  );
  await save("Triage", triage, null, 400);
  await save("Profile", {
    name: "Renamed",
    phone: "555",
    email: "test@example.org",
    department: "Desk",
  });
  const current = async () =>
    (await fetch("http://localhost:3901/api", { headers: { cookie } })).json();
  assert.equal((await current()).user.department, "Desk");
  const old = cookie;
  cookie = adminCookie;
  await save("Staff", { role: "Administrator" }, cashier.id, 400);
  await save(
    "Staff",
    { role: "Nurse", permissions: '["Staff"]' },
    cashier.id,
    400,
  );
  await save(
    "Staff",
    { role: "Nurse", permissions: '["Triage.create"]' },
    cashier.id,
    400,
  );
  const keys = ["Patients", "Appointments", "Triage", "Billing"];
  await save(
    "Staff",
    { role: "Nurse", permissions: JSON.stringify(keys) },
    cashier.id,
  );
  cookie = old;
  assert.equal((await current()).user, undefined);
  rows = await call({
    action: "login",
    name: "Renamed",
    password: credentials.password,
  });
  assert.equal((await current()).user.role, "Nurse");
  assert(rows.some((x) => x.id === reading.id));
  assert(!rows.some((x) => x.kind === "Consultations" || x.kind === "Staff"));
  assert(!rows.find((x) => x.id === patient).phone);
  await save("Triage", triage, null, 400);
  await save(
    "Billing",
    { patient: String(patient), amount: "5", service: "Example" },
    null,
    400,
  );
  cookie = adminCookie;
  await save(
    "Staff",
    { role: "Nurse", permissions: JSON.stringify([...keys, "Triage.create"]) },
    cashier.id,
  );
  cookie = "";
  await call({
    action: "login",
    name: "Renamed",
    password: credentials.password,
  });
  await save("Triage", triage);
  await save("Appointments", {}, firstVisit, 400);

  const manage = (operation, data = {}, status = 200, id = cashier.id) =>
    call({ kind: "Staff", id, operation, data }, status);
  const temp = { replacement: "Temporary-999", confirmation: "Temporary-999" };
  await manage("Reset password", temp, 400);
  await manage("Deactivate account", {}, 400);
  await save(
    "Password",
    { ...change, current: credentials.password },
    cashier.id,
    400,
  );
  const self = {
    current: credentials.password,
    replacement: "Personal-111",
    confirmation: "Personal-111",
  };
  await save("Password", self);
  const activeSid = cookie;
  const signin = (password, status = 200) =>
    call({ action: "login", name: "Renamed", password }, status);
  cookie = "";
  await signin(credentials.password, 400);
  await signin(self.replacement);
  const otherSid = cookie;
  cookie = adminCookie;
  const owner = (await current()).rows.find((r) => r.role === "Administrator");
  await manage("Reset password", temp, 400, owner.id);
  await manage("Deactivate account", {}, 400, owner.id);
  await manage("Reset password", { ...temp, confirmation: "wrong" }, 400);
  const reset = await manage("Reset password", temp);
  assert(!JSON.stringify(reset).includes(temp.replacement));
  for (const sid of [activeSid, otherSid]) {
    cookie = sid;
    assert.equal((await current()).user, undefined);
  }
  await signin(self.replacement, 400);
  assert.equal(await signin(temp.replacement), undefined);
  assert.equal((await current()).user.mustChange, true);
  assert.equal((await current()).rows, undefined);
  await save("Profile", { name: "Invalid" }, null, 400);
  await save("Triage", triage, null, 400);
  await save("Password", { ...self, current: temp.replacement });
  assert.equal((await current()).user.role, "Nurse");
  const replaced = cookie;
  cookie = adminCookie;
  const inactive = await manage("Deactivate account");
  assert.equal(inactive.find((r) => r.id === cashier.id).status, "Inactive");
  await manage("Deactivate account", {}, 400);
  cookie = replaced;
  assert.equal((await current()).user, undefined);
  await signin(self.replacement, 400);
  cookie = adminCookie;
  await manage("Reset password", temp);
  cookie = "";
  await signin(temp.replacement, 400);
  cookie = adminCookie;
  const restored = await manage("Reactivate account");
  assert.equal(restored.find((r) => r.id === cashier.id).status, "Active");
  assert(
    restored.some(
      (r) => r.kind === "Audit" && r.service.includes("Reactivate account"),
    ),
  );
  cookie = replaced;
  assert.equal((await current()).user, undefined);
  await signin(temp.replacement);
  await save("Password", { ...self, current: temp.replacement });
  assert((await current()).grants.includes("Triage.create"));

  const activity = () =>
    fetch("http://localhost:3901/api?activity=1", { headers: { cookie } });
  assert.equal((await activity()).status, 400);
  assert(!(await current()).rows.some((x) => x.kind === "Audit"));
  await call({ action: "view", kind: "Patients", id: patient });
  await call({ action: "print", kind: "Patients", id: patient });
  await call({ action: "view", kind: "Staff", id: owner.id }, 400);
  await call({ action: "logout" });
  cookie = adminCookie;
  const report = await (await activity()).json();
  const history = report.activity.filter((a) => a.staffId === cashier.id);
  for (const event of [
    "Signed in",
    "Signed out",
    "Forced sign-out",
    "Changed own password",
    "Opened record",
    "Requested print",
    "Recorded payment",
    "Edited own profile",
  ]) {
    assert(
      history.some((x) => x.event === event),
      event,
    );
  }
  assert(history.every((x) => new Date(x.time).toISOString() === x.time));
  assert(
    history.some((x) => x.name === "Renamed") &&
      history.some((x) => x.name === credentials.name),
  );
  assert(
    !history.some(
      (x) => x.event === "Opened record" && x.service.startsWith("Staff"),
    ),
  );
  for (const secret of [
    credentials.password,
    self.replacement,
    temp.replacement,
    activeSid.slice(4),
    "Restricted",
    "test@example.org",
  ])
    assert(!JSON.stringify(report).includes(secret));
});
