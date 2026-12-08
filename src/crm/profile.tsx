import type { ReactNode } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDateOnly, formatDateTime } from "@/lib/crm-data";
import { cn } from "@/lib/utils";
import { errorText, profileFields, useCrm, type Session } from "./data";
import { Avatar, Badge, EmptyState, NoteText, Panel, ProgressBar, StatusBadge } from "./ui";
import { FeeBadge } from "./views";

function displayLeadSource(source?: string, other?: string) {
  if (!source) return null;
  return source === "Other" && other ? `Other: ${other}` : source;
}

export function StudentProfile({ studentId }: { studentId: Id<"students"> }) {
  const { data, navigate, openDialog, notify } = useCrm();
  const deleteStudent = useMutation(api.crm.deleteStudent);
  const stats = data.statsById.get(studentId);

  if (!stats) {
    return (
      <EmptyState>
        Student not found.{" "}
        <button className="text-orange-300 underline" onClick={() => navigate({ view: "students" })}>
          Back to students
        </button>
      </EmptyState>
    );
  }

  const { student, fee } = stats;
  const generalNotes = stats.notes.filter((note) => !note.sessionId);
  const history = stats.sessions.filter(
    (session) => !(session.status === "scheduled" && session.startAt >= data.now),
  );
  const leadSource = displayLeadSource(student.leadSource, student.leadSourceOther);

  return (
    <>
      <button
        onClick={() => navigate({ view: "students" })}
        className="mb-4 text-sm text-slate-400 transition hover:text-slate-100"
      >
        ← All students
      </button>

      {/* Header */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar initials={student.initials} className="h-14 w-14 text-lg" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
              {student.name} <span className="text-base font-normal text-slate-500">#{student.order}</span>
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-slate-400">
              <span>Enrolled {formatDateOnly(stats.enrolledOn)}</span>
              {student.active ? <Badge tone="green">Active</Badge> : <Badge>Finished</Badge>}
              {leadSource && <Badge tone="purple">{leadSource}</Badge>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => openDialog({ kind: "student", studentId })}>
            Edit profile
          </Button>
          <Button variant="secondary" onClick={() => openDialog({ kind: "log", studentId })}>
            Log past session
          </Button>
          <Button onClick={() => openDialog({ kind: "schedule", studentId })}>Schedule session</Button>
          <Button
            variant="destructive"
            onClick={() => {
              const ok = window.confirm(
                `Delete ${student.name}? This removes their profile, sessions, notes and fees for good. It can't be undone.`,
              );
              if (!ok) return;
              deleteStudent({ studentId })
                .then(() => {
                  notify(`${student.name} deleted.`);
                  navigate({ view: "students" });
                })
                .catch((error: unknown) => notify(errorText(error), "error"));
            }}
          >
            Delete student
          </Button>
        </div>
      </div>

      {/* Progress */}
      <Panel className="mb-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <Stat label="In package" value={student.sessionGoal} />
          <Stat label="Done" value={stats.done} highlight />
          <Stat label="Left" value={stats.remaining} />
          <Stat label="Booked" value={stats.upcoming.length} />
          <Stat label="Canceled" value={stats.canceled} />
        </div>
        <div className="mt-4 flex items-center gap-3">
          <ProgressBar value={stats.progress} />
          <span className="shrink-0 text-xs text-slate-400">{stats.progress}% complete</span>
        </div>
      </Panel>

      {stats.toLog.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-400/30 bg-orange-500/10 p-4 text-sm text-orange-100">
          <span>
            {stats.toLog.length} past session{stats.toLog.length > 1 ? "s" : ""} still marked as scheduled.
            Mark {stats.toLog.length > 1 ? "them" : "it"} done and add what you discussed.
          </span>
          <Button size="sm" onClick={() => openDialog({ kind: "complete", sessionId: stats.toLog[0]._id })}>
            Update now
          </Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        {/* Left: sessions & notes */}
        <div className="grid content-start gap-6">
          <Panel
            title="Upcoming"
            action={
              <Button size="sm" variant="ghost" onClick={() => openDialog({ kind: "schedule", studentId })}>
                + Schedule
              </Button>
            }
          >
            {stats.upcoming.length === 0 ? (
              <EmptyState>No session booked.</EmptyState>
            ) : (
              <div className="grid gap-2">
                {stats.upcoming.map((session) => (
                  <SessionCard key={session._id} session={session} />
                ))}
              </div>
            )}
          </Panel>

          <Panel
            title="Session history & notes"
            description="Every session with what you discussed, newest first."
          >
            {history.length === 0 ? (
              <EmptyState>No sessions yet.</EmptyState>
            ) : (
              <ol className="relative grid gap-4 border-l border-white/10 pl-5">
                {history.map((session) => (
                  <li key={session._id} className="relative">
                    <span
                      className={cn(
                        "absolute -left-[26px] top-4 h-2.5 w-2.5 rounded-full ring-4 ring-slate-950",
                        session.status === "done" && "bg-emerald-400",
                        session.status === "scheduled" && "bg-orange-400",
                        (session.status === "canceled" || session.status === "postponed") && "bg-slate-500",
                      )}
                    />
                    <SessionCard session={session} showNotes />
                  </li>
                ))}
              </ol>
            )}
          </Panel>

          <Panel
            title="General notes"
            description="Notes about the student not tied to one session."
            action={
              <Button size="sm" variant="ghost" onClick={() => openDialog({ kind: "note", studentId })}>
                + Add note
              </Button>
            }
          >
            {generalNotes.length === 0 ? (
              <EmptyState>No general notes.</EmptyState>
            ) : (
              <div className="grid gap-3">
                {generalNotes.map((note) => (
                  <button
                    key={note._id}
                    onClick={() => openDialog({ kind: "note", studentId, noteId: note._id })}
                    className="rounded-xl border border-white/5 bg-white/[0.02] p-3 text-left transition hover:border-white/20"
                  >
                    <div className="mb-1 flex justify-between gap-2 text-xs text-slate-400">
                      <span className="font-medium text-slate-200">{note.title || "Note"}</span>
                      <span>{formatDateOnly(note.createdAt)}</span>
                    </div>
                    <NoteText>{note.content}</NoteText>
                  </button>
                ))}
              </div>
            )}
          </Panel>
        </div>

        {/* Right: profile & fees */}
        <div className="grid content-start gap-6">
          <Panel
            title="Profile"
            action={
              <Button size="sm" variant="ghost" onClick={() => openDialog({ kind: "student", studentId })}>
                Edit
              </Button>
            }
          >
            <dl className="grid gap-4">
              {profileFields.map(([key, label]) => {
                const value = student[key]?.trim();
                return (
                  <div
                    key={key}
                    className={cn(
                      key === "promisedResult" &&
                        "rounded-xl border border-orange-400/30 bg-orange-500/10 p-3",
                    )}
                  >
                    <dt className="mb-0.5 text-xs font-medium text-slate-400">{label}</dt>
                    <dd>
                      {value ? (
                        <NoteText>{value}</NoteText>
                      ) : (
                        <span className="text-sm text-slate-600">Not filled in</span>
                      )}
                    </dd>
                  </div>
                );
              })}
              {student.note?.trim() && (
                <div>
                  <dt className="mb-0.5 text-xs font-medium text-slate-400">Background notes</dt>
                  <dd>
                    <NoteText>{student.note}</NoteText>
                  </dd>
                </div>
              )}
            </dl>
          </Panel>

          <Panel
            title="Fees"
            action={
              <Button size="sm" variant="ghost" onClick={() => openDialog({ kind: "fee", studentId })}>
                Update
              </Button>
            }
          >
            {fee ? (
              <div className="grid gap-2 text-sm">
                <Row label="Course fee" value={formatCurrency(fee.totalFee)} />
                <Row label="Paid" value={formatCurrency(fee.amountPaid)} />
                {!!fee.amountRefunded && <Row label="Refunded" value={formatCurrency(fee.amountRefunded)} />}
                <Row label="Outstanding" value={<FeeBadge stats={stats} />} />
                {fee.lastPaymentOn && <Row label="Last payment" value={formatDateOnly(fee.lastPaymentOn)} />}
                {fee.amountDue > 0 && fee.nextDueOn && (
                  <Row label="Next payment due" value={formatDateOnly(fee.nextDueOn)} />
                )}
                {fee.note && <p className="pt-1 text-xs text-slate-400">{fee.note}</p>}
              </div>
            ) : (
              <EmptyState>No fee record yet.</EmptyState>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div>
      <div className="text-xs text-slate-400">{label}</div>
      <div className={cn("text-2xl font-semibold", highlight ? "text-orange-300" : "text-slate-50")}>
        {value}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-slate-400">{label}</span>
      <span className="text-slate-100">{value}</span>
    </div>
  );
}

function SessionCard({ session, showNotes }: { session: Session; showNotes?: boolean }) {
  const { data, openDialog } = useCrm();
  const notes = data.notesBySession.get(session._id) ?? [];
  const overdue = session.status === "scheduled" && session.startAt < data.now;

  return (
    <div
      className={cn(
        "rounded-xl border border-white/10 bg-white/[0.02] p-3",
        overdue && "border-orange-400/40",
        (session.status === "canceled" || session.status === "postponed") && "opacity-60",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          className="text-left text-sm font-medium text-slate-100 hover:text-orange-200"
          onClick={() => openDialog({ kind: "session", sessionId: session._id })}
        >
          {formatDateTime(session.startAt)}
          <span className="ml-2 font-normal text-slate-500">{session.durationMinutes} min</span>
        </button>
        <div className="flex items-center gap-2">
          <StatusBadge status={session.status} overdue={overdue} />
          {session.status === "scheduled" ? (
            <Button
              size="sm"
              variant={overdue ? "default" : "secondary"}
              onClick={() => openDialog({ kind: "complete", sessionId: session._id })}
            >
              Mark done
            </Button>
          ) : session.status === "done" ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                openDialog({ kind: "note", studentId: session.studentId, sessionId: session._id })
              }
            >
              + Note
            </Button>
          ) : null}
        </div>
      </div>
      {showNotes && notes.length > 0 && (
        <div className="mt-3 grid gap-3">
          {notes.map((note) => (
            <button
              key={note._id}
              onClick={() => openDialog({ kind: "note", studentId: note.studentId, noteId: note._id })}
              className="rounded-lg bg-white/[0.03] p-3 text-left transition hover:bg-white/[0.06]"
            >
              {note.title && <div className="mb-1 text-sm font-medium text-slate-100">{note.title}</div>}
              <NoteText>{note.content}</NoteText>
            </button>
          ))}
        </div>
      )}
      {showNotes && session.status === "done" && notes.length === 0 && (
        <p className="mt-2 text-xs text-slate-500">No notes written for this session.</p>
      )}
    </div>
  );
}
