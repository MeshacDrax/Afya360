import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Nairobi",
  dateStyle: "medium",
  timeStyle: "medium",
});
const localDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Nairobi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const pageSize = 40;
export function ActivityLog({ initial, printLog }) {
  const [entries, setEntries] = useState([]);
  const [staff, setStaff] = useState([]);
  const [who, select] = useState(initial);
  const [query, search] = useState("");
  const [event, category] = useState("");
  const [from, start] = useState("");
  const [to, end] = useState("");
  const [page, jump] = useState(0);
  const [busy, loading] = useState(true);
  const [error, fail] = useState("");
  const [refresh, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loading(true);
    fail("");
    fetch("/api?activity=1", { cache: "no-store", signal: controller.signal })
      .then((r) => r.json())
      .then((response) => {
        if (!response.activity)
          throw Error(
            "Unable to load activity. Check your administrator session.",
          );
        setStaff(response.staff);
        setEntries(
          response.activity
            .map((r) => ({
              ...r,
              day: localDay.format(new Date(r.time)),
              timestamp: clock.format(new Date(r.time)),
            }))
            .sort((a, b) => b.time.localeCompare(a.time) || b.id - a.id),
        );
        jump(0);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setEntries([]);
          setStaff([]);
          fail(e.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) loading(false);
      });
    return () => controller.abort();
  }, [refresh]);
  const filtered = entries.filter(
    (r) =>
      (!who || String(r.staffId || "legacy") === who) &&
      (!event || (r.event || "Historical entry") === event) &&
      (!from || r.day >= from) &&
      (!to || r.day <= to) &&
      [r.name, r.role, r.service, r.event, r.staffId]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const reset = () => {
    select("");
    category("");
    start("");
    end("");
    search("");
    jump(0);
  };
  return (
    <article className="activity">
      <header>
        <div>
          <h3>Activity log</h3>
          <sub>East Africa Time (UTC+3) · Newest first</sub>
        </div>
        <div className="actions">
          <button
            className="plain"
            disabled={busy || !filtered.length}
            onClick={printLog}
          >
            Print
          </button>
          <button
            className="plain"
            disabled={busy}
            onClick={() => reload((n) => n + 1)}
          >
            <RefreshCw />
            Refresh
          </button>
        </div>
      </header>
      <div className="logFilters" onChange={() => jump(0)}>
        <label>
          Staff member
          <select
            aria-label="Staff member"
            value={who}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">All staff</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · #{s.id}
              </option>
            ))}
            {entries.some((r) => !r.staffId) && (
              <option value="legacy">Historical names only</option>
            )}
          </select>
        </label>
        <label>
          Action
          <select
            aria-label="Action"
            value={event}
            onChange={(e) => category(e.target.value)}
          >
            <option value="">All actions</option>
            {[...new Set(entries.map((r) => r.event || "Historical entry"))]
              .sort()
              .map((a) => (
                <option key={a}>{a}</option>
              ))}
          </select>
        </label>
        <label>
          From
          <input
            type="date"
            value={from}
            onChange={(e) => start(e.target.value)}
          />
        </label>
        <label>
          Through
          <input type="date" value={to} onChange={(e) => end(e.target.value)} />
        </label>
        <label>
          Search
          <input
            type="search"
            value={query}
            placeholder="Name, action or record"
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button className="link" onClick={reset}>
          Clear filters
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : busy ? (
        <p>Loading activity…</p>
      ) : from && to && from > to ? (
        <p>Choose an end date on or after the start date.</p>
      ) : !filtered.length ? (
        <p>No matching activity</p>
      ) : (
        <>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Date and time · EAT</th>
                  <th>Staff member</th>
                  <th>Action</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, index) => (
                  <tr
                    className={
                      Math.floor(index / pageSize) === page ? "" : "printOnly"
                    }
                    key={r.id}
                  >
                    <td>
                      <time dateTime={r.time}>{r.timestamp}</time>
                    </td>
                    <td>
                      {r.name}
                      <sub>
                        {r.staffId
                          ? r.role + " · #" + r.staffId
                          : "Historical name"}
                      </sub>
                    </td>
                    <td>{r.event || "Historical entry"}</td>
                    <td>{r.service}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <header className="screenOnly">
            <sub>
              {page * pageSize + 1}–
              {Math.min((page + 1) * pageSize, filtered.length)} of{" "}
              {filtered.length}
            </sub>
            <div className="actions">
              <button
                className="plain"
                disabled={!page}
                onClick={() => jump(page - 1)}
              >
                Previous
              </button>
              <button
                className="plain"
                disabled={(page + 1) * pageSize >= filtered.length}
                onClick={() => jump(page + 1)}
              >
                Next
              </button>
            </div>
          </header>
        </>
      )}
      {entries.some((r) => !r.staffId) && (
        <p>Older entries have names only. Search all staff to include them.</p>
      )}
    </article>
  );
}
