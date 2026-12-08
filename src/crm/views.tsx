import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  addMonths,
  buildMonthGrid,
  formatCurrency,
  formatDateOnly,
  formatDateTime,
  formatMonthYear,
  isSameMonth,
  localDateKey,
  startOfMonth,
} from "@/lib/crm-data";
import { cn } from "@/lib/utils";
import { leadSourceOptions, useCrm, type Session, type StudentStats } from "./data";
import {
  Avatar,
  Badge,
  EmptyState,
  PageHeader,
  Panel,
  ProgressBar,
  Select,
  StatTile,
  StatusBadge,
  TextInput,
} from "./ui";

const timeFormat = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
const dayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });

function startOfWeek(now: number) {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date.getTime();
}

export function SessionRow({ session, showStudent = true }: { session: Session; showStudent?: boolean }) {
  const { data, openDialog } = useCrm();
  const overdue = session.status === "scheduled" && session.startAt < data.now;
  const noteCount = data.notesBySession.get(session._id)?.length ?? 0;
  return (
    <button
      onClick={() => openDialog({ kind: "session", sessionId: session._id })}
      className="flex w-full items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5 text-left transition hover:border-orange-400/30 hover:bg-white/[0.05]"
    >
      <div className="w-20 shrink-0 text-sm font-medium text-slate-100">
        {timeFormat.format(session.startAt).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-slate-100">
          {showStudent ? session.studentName : formatDateOnly(session.startAt)}
        </div>
        <div className="text-xs text-slate-400">
          {showStudent ? formatDateOnly(session.startAt) : null}
          {showStudent ? " · " : ""}
          {session.durationMinutes} min{noteCount > 0 && ` · ${noteCount} note${noteCount > 1 ? "s" : ""}`}
        </div>
      </div>
      <StatusBadge status={session.status} overdue={overdue} />
    </button>
  );
}

/* -------------------------------- Dashboard -------------------------------- */

export function DashboardView() {
  const { data, openDialog, navigate } = useCrm();
  const { now } = data;
  const weekStart = startOfWeek(now);
  const weekEnd = weekStart + 7 * 86_400_000;

  const toLog = data.sessions
    .filter((s) => s.status === "scheduled" && s.startAt < now)
    .sort((a, b) => a.startAt - b.startAt);
  const upcoming = data.sessions
    .filter((s) => s.status === "scheduled" && s.startAt >= now)
    .sort((a, b) => a.startAt - b.startAt)
    .slice(0, 8);
  const thisWeek = data.sessions.filter(
    (s) => (s.status === "scheduled" || s.status === "done") && s.startAt >= weekStart && s.startAt < weekEnd,
  );
  const needsBooking = data.stats.filter(
    (s) => s.student.active && s.remaining > 0 && s.upcoming.length === 0,
  );
  const outstanding = data.fees.reduce((sum, f) => sum + f.amountDue, 0);
  const recentNotes = data.notes.slice(0, 5);

  const upcomingByDay = new Map<string, Session[]>();
  for (const session of upcoming) {
    const key = localDateKey(session.startAt);
    upcomingByDay.set(key, [...(upcomingByDay.get(key) ?? []), session]);
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={dayFormat.format(now)}
        action={
          <>
            <Button variant="secondary" onClick={() => openDialog({ kind: "student" })}>
              Enroll student
            </Button>
            <Button onClick={() => openDialog({ kind: "schedule" })}>Schedule session</Button>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Active students"
          value={data.students.filter((s) => s.active).length}
          hint={`${data.students.length} enrolled in total`}
          onClick={() => navigate({ view: "students" })}
        />
        <StatTile
          label="Sessions this week"
          value={thisWeek.length}
          hint={`${thisWeek.filter((s) => s.status === "done").length} done so far`}
          onClick={() => navigate({ view: "calendar" })}
        />
        <StatTile
          label="Need your update"
          value={toLog.length}
          hint="Past sessions not marked done"
          accent={toLog.length > 0}
          onClick={() => navigate({ view: "sessions" })}
        />
        <StatTile
          label="Fees outstanding"
          value={formatCurrency(outstanding)}
          hint={`${data.fees.filter((f) => f.amountDue > 0).length} students owe`}
          onClick={() => navigate({ view: "fees" })}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="grid content-start gap-6">
          {toLog.length > 0 && (
            <Panel
              title="Needs your update"
              description="These sessions have passed. Mark them done and write what you discussed."
              className="border-orange-400/30"
            >
              <div className="grid gap-2">
                {toLog.map((session) => (
                  <div key={session._id} className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <SessionRow session={session} />
                    </div>
                    <Button size="sm" onClick={() => openDialog({ kind: "complete", sessionId: session._id })}>
                      Mark done
                    </Button>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          <Panel
            title="Upcoming sessions"
            action={
              <Button size="sm" variant="ghost" onClick={() => navigate({ view: "calendar" })}>
                Calendar →
              </Button>
            }
          >
            {upcoming.length === 0 ? (
              <EmptyState>Nothing scheduled yet.</EmptyState>
            ) : (
              <div className="grid gap-4">
                {[...upcomingByDay.entries()].map(([day, sessions]) => (
                  <div key={day}>
                    <div className="mb-2 text-xs font-medium text-slate-400">
                      {day === localDateKey(now) ? "Today" : dayFormat.format(sessions[0].startAt)}
                    </div>
                    <div className="grid gap-2">
                      {sessions.map((session) => (
                        <SessionRow key={session._id} session={session} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div className="grid content-start gap-6">
          <Panel title="No next session booked" description="Active students with sessions left.">
            {needsBooking.length === 0 ? (
              <EmptyState>Everyone has a session booked.</EmptyState>
            ) : (
              <div className="grid gap-2">
                {needsBooking.map((stats) => (
                  <div key={stats.student._id} className="flex items-center gap-3">
                    <button
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      onClick={() => navigate({ view: "student", studentId: stats.student._id })}
                    >
                      <Avatar initials={stats.student.initials} className="h-8 w-8 text-xs" />
                      <div className="min-w-0">
                        <div className="truncate text-sm text-slate-100">{stats.student.name}</div>
                        <div className="text-xs text-slate-400">
                          {stats.done}/{stats.student.sessionGoal} done
                        </div>
                      </div>
                    </button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openDialog({ kind: "schedule", studentId: stats.student._id })}
                    >
                      Book
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Latest notes">
            {recentNotes.length === 0 ? (
              <EmptyState>No notes yet.</EmptyState>
            ) : (
              <div className="grid gap-3">
                {recentNotes.map((note) => (
                  <button
                    key={note._id}
                    onClick={() => navigate({ view: "student", studentId: note.studentId })}
                    className="rounded-xl border border-white/5 bg-white/[0.02] p-3 text-left transition hover:border-orange-400/30"
                  >
                    <div className="mb-1 flex justify-between gap-2 text-xs text-slate-400">
                      <span className="font-medium text-slate-200">
                        {data.studentById.get(note.studentId)?.name ?? "Unknown"}
                      </span>
                      <span>{formatDateOnly(note.createdAt)}</span>
                    </div>
                    <p className="line-clamp-2 text-sm text-slate-300">{note.title || note.content}</p>
                  </button>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

/* --------------------------------- Students -------------------------------- */

export function FeeBadge({ stats }: { stats: StudentStats }) {
  if (!stats.fee) return <Badge>No fee record</Badge>;
  return stats.fee.amountDue > 0 ? (
    <Badge tone="amber">{formatCurrency(stats.fee.amountDue)} due</Badge>
  ) : (
    <Badge tone="green">Paid</Badge>
  );
}

export function StudentsView() {
  const { data, navigate, openDialog } = useCrm();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"active" | "inactive" | "all">("active");
  const [source, setSource] = useState("");

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return data.stats.filter(({ student }) => {
      if (status === "active" && !student.active) return false;
      if (status === "inactive" && student.active) return false;
      if (source && student.leadSource !== source) return false;
      return (
        !query ||
        student.name.toLowerCase().includes(query) ||
        String(student.order) === query ||
        (student.promisedResult ?? "").toLowerCase().includes(query) ||
        (student.goals ?? "").toLowerCase().includes(query)
      );
    });
  }, [data.stats, search, status, source]);

  return (
    <>
      <PageHeader
        title="Students"
        description="Everyone you mentor. Click a student to see their full profile."
        action={<Button onClick={() => openDialog({ kind: "student" })}>Enroll student</Button>}
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <TextInput
          className="max-w-xs"
          placeholder="Search by name, goal or #number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select className="w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="active">Active</option>
          <option value="inactive">Finished / inactive</option>
          <option value="all">All students</option>
        </Select>
        <Select className="w-auto" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">All lead sources</option>
          {leadSourceOptions.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </Select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60">
        <div className="hidden grid-cols-[2fr_1fr_1.4fr_1.4fr_1fr] gap-4 border-b border-white/10 px-5 py-3 text-xs font-medium text-slate-400 md:grid">
          <span>Student</span>
          <span>Enrolled</span>
          <span>Progress</span>
          <span>Next session</span>
          <span>Fees</span>
        </div>
        {rows.length === 0 && <div className="p-5"><EmptyState>No students match.</EmptyState></div>}
        {rows.map((stats) => (
          <button
            key={stats.student._id}
            onClick={() => navigate({ view: "student", studentId: stats.student._id })}
            className="grid w-full items-center gap-3 border-b border-white/5 px-5 py-3.5 text-left transition last:border-0 hover:bg-white/[0.04] md:grid-cols-[2fr_1fr_1.4fr_1.4fr_1fr] md:gap-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Avatar initials={stats.student.initials} />
              <div className="min-w-0">
                <div className="truncate font-medium text-slate-100">
                  {stats.student.name}{" "}
                  <span className="text-xs font-normal text-slate-500">#{stats.student.order}</span>
                </div>
                <div className="truncate text-xs text-slate-400">
                  {stats.student.promisedResult || stats.student.goals || "No goal recorded yet"}
                </div>
              </div>
            </div>
            <div className="text-sm text-slate-300">{formatDateOnly(stats.enrolledOn)}</div>
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-400">
                <span>
                  {stats.done} of {stats.student.sessionGoal} done
                </span>
                <span>{stats.remaining} left</span>
              </div>
              <ProgressBar value={stats.progress} />
            </div>
            <div className="text-sm">
              {stats.toLog.length > 0 ? (
                <Badge tone="orange">{stats.toLog.length} need update</Badge>
              ) : stats.nextSession ? (
                <span className="text-slate-300">{formatDateTime(stats.nextSession.startAt)}</span>
              ) : (
                <span className="text-slate-500">Not booked</span>
              )}
            </div>
            <div>
              <FeeBadge stats={stats} />
            </div>
          </button>
        ))}
      </div>
    </>
  );
}

/* --------------------------------- Calendar -------------------------------- */

export function CalendarView() {
  const { data, openDialog } = useCrm();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const grid = useMemo(() => buildMonthGrid(month), [month]);
  const byDay = useMemo(() => {
    const map = new Map<string, Session[]>();
    for (const session of data.sessions) {
      if (session.status === "postponed") continue;
      const key = localDateKey(session.startAt);
      map.set(key, [...(map.get(key) ?? []), session]);
    }
    for (const list of map.values()) list.sort((a, b) => a.startAt - b.startAt);
    return map;
  }, [data.sessions]);
  const today = localDateKey(data.now);

  return (
    <>
      <PageHeader
        title="Calendar"
        description="Click an empty day to schedule, or a session to update it."
        action={
          <>
            <Button variant="secondary" onClick={() => setMonth(addMonths(month, -1))}>←</Button>
            <Button variant="secondary" onClick={() => setMonth(startOfMonth(new Date()))}>Today</Button>
            <Button variant="secondary" onClick={() => setMonth(addMonths(month, 1))}>→</Button>
          </>
        }
      />
      <Panel title={formatMonthYear(month)}>
        <div className="grid grid-cols-7 gap-1.5 text-xs">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
            <div key={day} className="px-2 pb-1 font-medium text-slate-400">{day}</div>
          ))}
          {grid.map((day) => {
            const key = localDateKey(day.getTime());
            const sessions = byDay.get(key) ?? [];
            return (
              <div
                key={key}
                onClick={() => openDialog({ kind: "schedule", date: key })}
                className={cn(
                  "min-h-[104px] cursor-pointer rounded-xl border border-white/5 p-1.5 transition hover:border-white/20",
                  !isSameMonth(day, month) && "opacity-40",
                  key === today && "border-orange-400/50 bg-orange-500/5",
                )}
              >
                <div className={cn("mb-1 px-1 text-slate-400", key === today && "font-semibold text-orange-300")}>
                  {day.getDate()}
                </div>
                <div className="grid gap-1">
                  {sessions.map((session) => (
                    <button
                      key={session._id}
                      onClick={(event) => {
                        event.stopPropagation();
                        openDialog({ kind: "session", sessionId: session._id });
                      }}
                      className={cn(
                        "truncate rounded-md px-1.5 py-1 text-left",
                        session.status === "done" && "bg-emerald-500/15 text-emerald-100",
                        session.status === "canceled" && "bg-rose-500/10 text-rose-200 line-through",
                        session.status === "scheduled" &&
                          (session.startAt < data.now
                            ? "bg-orange-500/20 text-orange-100"
                            : "bg-sky-500/15 text-sky-100"),
                      )}
                    >
                      {timeFormat.format(session.startAt).toUpperCase()} {session.studentName.split(" ")[0]}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-400">
          <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-sky-400" />Scheduled</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-orange-400" />Needs update</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400" />Done</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-rose-400" />Canceled</span>
        </div>
      </Panel>
    </>
  );
}

/* --------------------------------- Sessions -------------------------------- */

const sessionFilters = {
  upcoming: "Upcoming",
  update: "Needs update",
  done: "Done",
  canceled: "Canceled",
  all: "All",
} as const;

export function SessionsView() {
  const { data, openDialog } = useCrm();
  const [filter, setFilter] = useState<keyof typeof sessionFilters>("upcoming");
  const [studentId, setStudentId] = useState("");

  const sessions = useMemo(() => {
    const list = data.sessions.filter((s) => {
      if (studentId && s.studentId !== studentId) return false;
      if (filter === "upcoming") return s.status === "scheduled" && s.startAt >= data.now;
      if (filter === "update") return s.status === "scheduled" && s.startAt < data.now;
      if (filter === "done") return s.status === "done";
      if (filter === "canceled") return s.status === "canceled" || s.status === "postponed";
      return true;
    });
    return filter === "upcoming" || filter === "update"
      ? list.sort((a, b) => a.startAt - b.startAt)
      : list.sort((a, b) => b.startAt - a.startAt);
  }, [data, filter, studentId]);

  return (
    <>
      <PageHeader
        title="Sessions"
        description="Every session across all students."
        action={
          <>
            <Button variant="secondary" onClick={() => openDialog({ kind: "log" })}>Log past session</Button>
            <Button onClick={() => openDialog({ kind: "schedule" })}>Schedule session</Button>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {Object.entries(sessionFilters).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key as keyof typeof sessionFilters)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm transition",
              filter === key
                ? "border-orange-400/50 bg-orange-500/15 text-orange-100"
                : "border-white/10 text-slate-300 hover:border-white/20",
            )}
          >
            {label}
          </button>
        ))}
        <Select className="ml-auto w-auto" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
          <option value="">All students</option>
          {data.students.map((student) => (
            <option key={student._id} value={student._id}>{student.name}</option>
          ))}
        </Select>
      </div>
      <Panel>
        {sessions.length === 0 ? (
          <EmptyState>No sessions here.</EmptyState>
        ) : (
          <div className="grid gap-2">
            {sessions.map((session) => {
              const notes = data.notesBySession.get(session._id) ?? [];
              return (
                <div key={session._id}>
                  <SessionRow session={session} />
                  {notes[0] && (
                    <p className="ml-[92px] mt-1 line-clamp-2 text-xs text-slate-400">{notes[0].content}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </>
  );
}

/* ----------------------------------- Fees ---------------------------------- */

export function FeesView() {
  const { data, openDialog, navigate } = useCrm();
  const total = data.fees.reduce((sum, f) => sum + f.totalFee, 0);
  const paid = data.fees.reduce((sum, f) => sum + f.amountPaid, 0);
  const due = data.fees.reduce((sum, f) => sum + f.amountDue, 0);
  const rows = [...data.stats].sort((a, b) => (b.fee?.amountDue ?? 0) - (a.fee?.amountDue ?? 0));

  return (
    <>
      <PageHeader title="Fees" description="Course fees, payments and what's still owed." />
      <div className="mb-6 grid grid-cols-3 gap-3">
        <StatTile label="Total billed" value={formatCurrency(total)} />
        <StatTile label="Collected" value={formatCurrency(paid)} />
        <StatTile label="Outstanding" value={formatCurrency(due)} accent={due > 0} />
      </div>
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60">
        <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_1.2fr_auto] gap-4 border-b border-white/10 px-5 py-3 text-xs font-medium text-slate-400 md:grid">
          <span>Student</span>
          <span>Fee</span>
          <span>Paid</span>
          <span>Due</span>
          <span>Next payment</span>
          <span />
        </div>
        {rows.map((stats) => (
          <div
            key={stats.student._id}
            className="grid items-center gap-2 border-b border-white/5 px-5 py-3 text-sm last:border-0 md:grid-cols-[2fr_1fr_1fr_1fr_1.2fr_auto] md:gap-4"
          >
            <button
              className="truncate text-left font-medium text-slate-100 hover:text-orange-200"
              onClick={() => navigate({ view: "student", studentId: stats.student._id })}
            >
              {stats.student.name}
            </button>
            <span className="text-slate-300">{stats.fee ? formatCurrency(stats.fee.totalFee) : "—"}</span>
            <span className="text-slate-300">
              {stats.fee ? formatCurrency(stats.fee.amountPaid) : "—"}
              {!!stats.fee?.amountRefunded && (
                <span className="ml-1 text-xs text-rose-300">({formatCurrency(stats.fee.amountRefunded)} refunded)</span>
              )}
            </span>
            <span><FeeBadge stats={stats} /></span>
            <span className="text-slate-300">
              {stats.fee?.amountDue && stats.fee.nextDueOn ? formatDateOnly(stats.fee.nextDueOn) : "—"}
            </span>
            <Button size="sm" variant="secondary" onClick={() => openDialog({ kind: "fee", studentId: stats.student._id })}>
              Update
            </Button>
          </div>
        ))}
      </div>
    </>
  );
}

/* ---------------------------------- Backup --------------------------------- */

export function BackupView() {
  const { data } = useCrm();
  const download = () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      students: data.students,
      sessions: data.sessions,
      studentNotes: data.notes,
      fees: data.fees,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `mentorship-crm-backup-${localDateKey(Date.now())}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader title="Backup" description="Everything is saved automatically. Download a copy for your records anytime." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Students" value={data.students.length} />
        <StatTile label="Sessions" value={data.sessions.length} />
        <StatTile label="Notes" value={data.notes.length} />
        <StatTile label="Fee records" value={data.fees.length} />
      </div>
      <Panel title="Download a backup" description="A JSON file with every student, session, note and fee record.">
        <Button onClick={download}>Download backup</Button>
      </Panel>
    </>
  );
}

