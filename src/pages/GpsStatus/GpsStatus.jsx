import { useCallback, useEffect, useRef, useState } from "react";
import api from "../../Utils/api";
import styles from "./GpsStatus.module.css";

const formatDate = (value) => value ? new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "—";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "on", label: "On" },
  { id: "off", label: "Off" },
  { id: "unknown", label: "Unknown" },
];
const DATE_FILTERS = [
  { id: "all", label: "Any day" },
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
];
const PAGE_SIZE = 20;

export default function GpsStatus() {
  const [view, setView] = useState("users");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [data, setData] = useState({ rows: [], counts: { on: 0, off: 0, unknown: 0, totalUsers: 0 }, total: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setAppliedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const url = view === "history" ? "/safety/gps-status/history" : "/safety/gps-status";
      const scoped = {};
      if (view === "users" && appliedSearch) scoped.search = appliedSearch;
      if (view === "users" && dateFilter !== "all") scoped.date = dateFilter;
      const params = { page, limit: PAGE_SIZE, ...scoped, ...(view === "users" && statusFilter !== "all" ? { status: statusFilter } : {}) };
      const response = await api.get(url, { params });
      if (currentRequest !== requestId.current) return;
      const result = response.data.data;
      let counts = result.counts;
      // Older API responses keep global counts. Split them from the filtered list total until the API sends countsFollowFilters.
      if (view === "users" && !result.countsFollowFilters) {
        if (scoped.search || scoped.date) {
          const [onRes, offRes, unknownRes] = await Promise.all(["on", "off", "unknown"].map((status) => api.get("/safety/gps-status", { params: { page: 1, limit: 1, ...scoped, status } })));
          if (currentRequest !== requestId.current) return;
          const on = Number(onRes.data?.data?.total || 0);
          const off = Number(offRes.data?.data?.total || 0);
          const unknown = Number(unknownRes.data?.data?.total || 0);
          counts = { on, off, unknown, totalUsers: statusFilter === "all" ? on + off + unknown : Number(result.total || 0) };
        } else if (counts) {
          counts = { ...counts, totalUsers: statusFilter === "all" ? Number(counts.totalUsers || 0) : Number(result.total || 0) };
        }
      }
      setData(previous => ({ ...result, counts: counts || previous.counts }));
    } catch (err) {
      if (currentRequest === requestId.current) setError(err.response?.data?.message || "Could not load GPS status.");
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [view, page, appliedSearch, statusFilter, dateFilter]);

  useEffect(() => { void load(); }, [load]);
  const changeView = (next) => { setView(next); setPage(1); };
  const changeStatus = (next) => { setStatusFilter(next); setPage(1); setView("users"); };
  const changeDate = (next) => { setDateFilter(next); setPage(1); setView("users"); };
  const totalPages = Math.max(1, Math.ceil((data.total || 0) / PAGE_SIZE));

  return <main className={styles.page}>
    <div className={styles.heading}>
      <div><h1>GPS status</h1><p>On and Off are the last status the app reported. Unknown means that user has never reported GPS. Last reported shows when the phone last checked in. The counts follow the day, the search, and the status you select.</p></div>
      <button type="button" onClick={load}>Refresh</button>
    </div>
    <div className={styles.counts}>
      <button type="button" aria-pressed={view === "users" && statusFilter === "on"} onClick={() => changeStatus(statusFilter === "on" ? "all" : "on")}><strong>{data.counts?.on ?? "—"}</strong><span>On</span></button>
      <button type="button" aria-pressed={view === "users" && statusFilter === "off"} onClick={() => changeStatus(statusFilter === "off" ? "all" : "off")}><strong>{data.counts?.off ?? "—"}</strong><span>Off</span></button>
      <button type="button" aria-pressed={view === "users" && statusFilter === "unknown"} onClick={() => changeStatus(statusFilter === "unknown" ? "all" : "unknown")}><strong>{data.counts?.unknown ?? "—"}</strong><span>Unknown</span></button>
      <button type="button" aria-pressed={view === "users" && statusFilter === "all"} onClick={() => changeStatus("all")}><strong>{data.counts?.totalUsers ?? "—"}</strong><span>Total users</span></button>
    </div>
    <div className={styles.toolbar}>
      <div className={styles.tabs}>
        <button type="button" aria-pressed={view === "users"} onClick={() => changeView("users")}>Current status</button>
        <button type="button" aria-pressed={view === "history"} onClick={() => changeView("history")}>On/off history</button>
      </div>
      {view === "users" && <div className={styles.filters}>
        <div className={styles.dateFilters} role="group" aria-label="Last reported date">
          <span>Last reported (IST)</span>
          {DATE_FILTERS.map((filter) => <button key={filter.id} type="button" aria-pressed={dateFilter === filter.id} onClick={() => changeDate(filter.id)}>{filter.label}</button>)}
        </div>
        {FILTERS.map((filter) => <button key={filter.id} type="button" aria-pressed={statusFilter === filter.id} onClick={() => changeStatus(filter.id)}>{filter.label}</button>)}
        <input aria-label="Search users" placeholder="Search name, phone or email" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
      </div>}
    </div>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <div className={styles.tableWrap}><table><thead><tr><th>User name</th><th>Phone</th><th>Email ID</th><th>GPS</th><th>{view === "history" ? "Changed at" : "Status since"}</th>{view === "users" && <th>Last reported</th>}</tr></thead>
      <tbody>{loading ? <tr><td colSpan={view === "users" ? 6 : 5}>Loading…</td></tr> : data.rows?.length ? data.rows.map((row) => <tr key={view === "history" ? row.id : row.clientId}>
        <td>{row.name || "—"}</td><td>{row.phone || "—"}</td><td>{row.email || "—"}</td><td><span className={`${styles.badge} ${styles[row.status?.toLowerCase()]}`}>{row.status}</span></td><td>{formatDate(row.changedAt)}</td>{view === "users" && <td>{formatDate(row.lastCheckedAt)}</td>}
      </tr>) : <tr><td colSpan={view === "users" ? 6 : 5}>{view === "history" ? "No GPS changes yet." : dateFilter !== "all" ? `No matching GPS reports for ${dateFilter}.` : statusFilter === "on" ? "No users with GPS on." : statusFilter === "off" ? "No users with GPS off." : statusFilter === "unknown" ? "No users without a GPS report." : "No users found."}</td></tr>}</tbody></table></div>
    <div className={styles.pagination}><span>{data.total || 0} records · Page {page} of {totalPages}</span><div><button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</button></div></div>
  </main>;
}
