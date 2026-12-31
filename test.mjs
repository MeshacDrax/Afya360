import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
test("Patient journey, stock integrity and staff boundaries", async (t) => {
  const server = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      DB: ":memory:",
      PORT: "3901",
      ADMIN_PASSWORD: "TestAdminPass",
    },
    stdio: "inherit",
  });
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
    password: "TestAdminPass",
  });
  const save = async (kind, data, id, status) =>
    call({ kind, data, id }, status);
  let patient = (
    await save("Patients", { name: "Test", phone: "123", birth: "2001-01-01" })
  )[1].id;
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
  let rx = (
    await save("Pharmacy", {
      patient: String(patient),
      drug: String(drug),
      qty: "6",
      instructions: "demo",
    })
  )[1].id;
  await save("Pharmacy", {}, rx, 400);
  let rows = await save("Inventory", { qty: "2" }, drug);
  assert.equal(rows.find((x) => x.id === drug).qty, 7);
  rows = await save("Pharmacy", {}, rx);
  assert.equal(rows.find((x) => x.id === drug).qty, 1);
  await save("Pharmacy", {}, rx, 400);
  let invoice = rows.find((x) => x.kind === "Billing");
  assert.equal(invoice.amount, 120);
  let credentials = { name: "Test cashier", password: "Testing1234" };
  await save("Staff", { ...credentials, role: "Cashier" });
  rows = await call({ action: "login", ...credentials });
  assert(
    !rows.some((x) => x.kind === "Consultations" || x.kind === "Inventory"),
  );
  await save("Consultations", {}, null, 400);
  rows = await save("Billing", { method: "Cash" }, invoice.id);
  assert.equal(rows.find((x) => x.id === invoice.id).status, "Paid");
  await save("Billing", { method: "Cash" }, invoice.id, 400);
});
