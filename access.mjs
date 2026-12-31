// View, create and workflow permissions are independent of job titles.
export const modules = {
  Patients: ["Register patients", "View full patient details"],
  Appointments: ["Book appointments", "Advance appointment status"],
  Triage: ["Record and link vitals"],
  Consultations: ["Record and link consultations"],
  Laboratory: ["Order and link tests", "Enter results"],
  Pharmacy: ["Prescribe and link medicines", "Dispense medicines"],
  Inventory: ["Add batches", "Restock"],
  Admissions: ["Admit patients", "Discharge patients"],
  Billing: ["Create invoices", "Record payments"],
};
export const defaults = {
  Doctor:
    "Patients Patients.update Appointments Appointments.create Appointments.update Triage Consultations Consultations.create Laboratory Laboratory.create Pharmacy Pharmacy.create Inventory Admissions Admissions.create Admissions.update",
  Nurse:
    "Patients Patients.update Patients.create Appointments Appointments.create Appointments.update Triage Triage.create Admissions Admissions.create Admissions.update",
  Receptionist:
    "Patients Patients.create Appointments Appointments.create Appointments.update",
  Pharmacist:
    "Patients Pharmacy Pharmacy.update Inventory Inventory.create Inventory.update",
  Cashier: "Patients Billing Billing.create Billing.update",
  Technician: "Patients Laboratory Laboratory.update",
};
export const clinicalKinds = [
  "Triage",
  "Consultations",
  "Pharmacy",
  "Laboratory",
];
export const options = Object.entries(modules).flatMap(([k, actions]) => [
  k,
  ...actions.map((_, i) => k + (i ? ".update" : ".create")),
]);
export function dependencies(key) {
  const [module, action] = key.split(".");
  if (action)
    return [
      module,
      ...(action === "create" && clinicalKinds.includes(module)
        ? ["Appointments"]
        : []),
    ];
  if (module === "Inventory" || module === "Patients") return [];
  return module === "Pharmacy" ? ["Patients", "Inventory"] : ["Patients"];
}
export function valid(keys) {
  return (
    Array.isArray(keys) &&
    keys.every(
      (k) =>
        options.includes(k) && dependencies(k).every((d) => keys.includes(d)),
    )
  );
}
export function permissions(staff) {
  return staff.permissions ?? defaults[staff.role]?.split(" ") ?? [];
}
