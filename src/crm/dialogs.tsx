import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import {
  formatCurrency,
  formatDateTime,
  localDateKey,
  parseLocalDateTime,
  parseSessionDuration,
  totalCourseFee,
} from "@/lib/crm-data";
import {
  errorText,
  leadSourceOptions,
  profileFields,
  studentEnrolledOn,
  useCrm,
  type DialogState,
  type Session,
} from "./data";
import {
  Badge,
  Field,
  Modal,
  NoteText,
  Select,
  StatusBadge,
  TextArea,
  TextInput,
} from "./ui";

type ProfileKey = (typeof profileFields)[number][0];

/** Runs a mutation with a busy flag, shows success/error toasts, closes on success. */
function useSubmit(onClose: () => void) {
  const { notify } = useCrm();
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>, success: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      notify(success);
      onClose();
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function Footer({
  busy,
  submitLabel,
  onClose,
  extra,
}: {
  busy: boolean;
  submitLabel: string;
  onClose: () => void;
  extra?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
      {extra && <div className="mr-auto">{extra}</div>}
      <Button type="button" variant="ghost" onClick={onClose}>
        Close
      </Button>
      <Button type="submit" disabled={busy}>
        {busy ? "Saving…" : submitLabel}
      </Button>
    </div>
  );
}

export function Dialogs({
  dialog,
  onClose,
}: {
  dialog: DialogState | null;
  onClose: () => void;
}) {
  if (!dialog) return null;
  const key = JSON.stringify(dialog);
  switch (dialog.kind) {
    case "student":
      return <StudentDialog key={key} studentId={dialog.studentId} onClose={onClose} />;
    case "schedule":
    case "log":
    case "reschedule":
    case "editSession":
      return <SessionFormDialog key={key} dialog={dialog} onClose={onClose} />;
    case "session":
      return <SessionDetailsDialog key={key} sessionId={dialog.sessionId} onClose={onClose} />;
    case "complete":
      return <CompleteDialog key={key} sessionId={dialog.sessionId} onClose={onClose} />;
    case "cancel":
      return <CancelDialog key={key} sessionId={dialog.sessionId} onClose={onClose} />;
    case "note":
      return <NoteDialog key={key} dialog={dialog} onClose={onClose} />;
    case "fee":
      return <FeeDialog key={key} studentId={dialog.studentId} onClose={onClose} />;
  }
}

/* ---------------------------------- Student --------------------------------- */

function StudentDialog({
  studentId,
  onClose,
}: {
  studentId?: Id<"students">;
  onClose: () => void;
}) {
  const { data, navigate } = useCrm();
  const addStudent = useMutation(api.crm.addStudent);
  const saveProfile = useMutation(api.crm.saveStudentProfile);
  const { busy, run } = useSubmit(onClose);
  const existing = studentId ? data.studentById.get(studentId) : undefined;

  const [form, setForm] = useState(() => ({
    name: existing?.name ?? "",
    enrolledOn: existing ? studentEnrolledOn(existing) : localDateKey(Date.now()),
    leadSource: existing?.leadSource || "Organic / Direct",
    leadSourceOther: existing?.leadSourceOther ?? "",
    sessionGoal: String(existing?.sessionGoal ?? 12),
    active: existing?.active ?? true,
    note: existing?.note ?? "",
    totalFee: String(totalCourseFee),
    amountPaid: "0",
    nextDueOn: "",
    ...(Object.fromEntries(
      profileFields.map(([key]) => [key, existing?.[key] ?? ""]),
    ) as Record<ProfileKey, string>),
  }));
  const set = (key: keyof typeof form) => (value: string | boolean) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const sessionGoal = Number(form.sessionGoal);
    const profile = Object.fromEntries(
      profileFields.map(([key]) => [key, form[key]]),
    ) as Record<ProfileKey, string>;

    if (existing) {
      void run(
        () =>
          saveProfile({
            studentId: existing._id,
            name: form.name,
            enrolledOn: form.enrolledOn,
            leadSource: form.leadSource,
            leadSourceOther: form.leadSource === "Other" ? form.leadSourceOther : "",
            sessionGoal,
            active: form.active,
            note: form.note,
            ...profile,
          }),
        "Profile saved.",
      );
      return;
    }

    const totalFee = Number(form.totalFee) || 0;
    const amountPaid = Number(form.amountPaid) || 0;
    void run(async () => {
      const id = await addStudent({
        name: form.name,
        enrolledOn: form.enrolledOn,
        sessionGoal,
        leadSource: form.leadSource,
        leadSourceOther: form.leadSource === "Other" ? form.leadSourceOther : "",
        totalFee,
        amountPaid,
        amountDue: Math.max(totalFee - amountPaid, 0),
        lastPaymentOn: amountPaid > 0 ? form.enrolledOn : null,
        nextDueOn: form.nextDueOn || null,
        note: form.note.trim(),
        ...profile,
      });
      navigate({ view: "student", studentId: id });
    }, `${form.name.trim()} enrolled.`);
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={existing ? `Edit ${existing.name}` : "Enroll a new student"}
      description={
        existing
          ? "Update their details and profile."
          : "Add who they are, when they joined and what they want to achieve."
      }
    >
      <form onSubmit={submit} className="grid gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" className="sm:col-span-2">
            <TextInput
              required
              autoFocus
              value={form.name}
              onChange={(e) => set("name")(e.target.value)}
              placeholder="e.g. Ali Khan"
            />
          </Field>
          <Field label="Enrolled on">
            <TextInput
              type="date"
              required
              value={form.enrolledOn}
              onChange={(e) => set("enrolledOn")(e.target.value)}
            />
          </Field>
          <Field label="Sessions in their package">
            <TextInput
              type="number"
              min={0}
              max={500}
              required
              value={form.sessionGoal}
              onChange={(e) => set("sessionGoal")(e.target.value)}
            />
          </Field>
          <Field label="How they found us">
            <Select value={form.leadSource} onChange={(e) => set("leadSource")(e.target.value)}>
              {leadSourceOptions.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </Select>
          </Field>
          {form.leadSource === "Other" ? (
            <Field label="Other source">
              <TextInput
                value={form.leadSourceOther}
                onChange={(e) => set("leadSourceOther")(e.target.value)}
              />
            </Field>
          ) : existing ? (
            <Field label="Status">
              <Select
                value={form.active ? "active" : "inactive"}
                onChange={(e) => set("active")(e.target.value === "active")}
              >
                <option value="active">Active</option>
                <option value="inactive">Finished / inactive</option>
              </Select>
            </Field>
          ) : (
            <div />
          )}
        </div>

        {!existing && (
          <div className="grid gap-4 rounded-xl border border-white/10 bg-white/[0.02] p-4 sm:grid-cols-3">
            <Field label="Course fee (£)">
              <TextInput
                type="number"
                min={0}
                value={form.totalFee}
                onChange={(e) => set("totalFee")(e.target.value)}
              />
            </Field>
            <Field label="Paid so far (£)">
              <TextInput
                type="number"
                min={0}
                value={form.amountPaid}
                onChange={(e) => set("amountPaid")(e.target.value)}
              />
            </Field>
            <Field label="Next payment due">
              <TextInput
                type="date"
                value={form.nextDueOn}
                onChange={(e) => set("nextDueOn")(e.target.value)}
              />
            </Field>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {profileFields.map(([key, label, placeholder]) => (
            <Field
              key={key}
              label={label}
              className={key === "promisedResult" ? "sm:col-span-2" : undefined}
            >
              <TextArea
                rows={key === "promisedResult" ? 3 : 2}
                value={form[key]}
                placeholder={placeholder}
                onChange={(e) => set(key)(e.target.value)}
              />
            </Field>
          ))}
          <Field label="Background notes" className="sm:col-span-2">
            <TextArea
              rows={3}
              value={form.note}
              placeholder="Anything else worth knowing about them"
              onChange={(e) => set("note")(e.target.value)}
            />
          </Field>
        </div>

        <Footer
          busy={busy}
          onClose={onClose}
          submitLabel={existing ? "Save profile" : "Enroll student"}
        />
      </form>
    </Modal>
  );
}

/* ------------------------------ Session forms ------------------------------ */

function timeValue(timestamp: number) {
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function SessionFormDialog({
  dialog,
  onClose,
}: {
  dialog: Extract<DialogState, { kind: "schedule" | "log" | "reschedule" | "editSession" }>;
  onClose: () => void;
}) {
  const { data } = useCrm();
  const schedule = useMutation(api.crm.scheduleSession);
  const logCompleted = useMutation(api.crm.logCompletedSession);
  const reschedule = useMutation(api.crm.postponeSession);
  const update = useMutation(api.crm.updateSession);
  const { busy, run } = useSubmit(onClose);

  const session = "sessionId" in dialog ? data.sessionById.get(dialog.sessionId) : undefined;
  const isLog = dialog.kind === "log";
  const activeStudents = data.students.filter((s) => s.active || s._id === session?.studentId);

  const [form, setForm] = useState(() => ({
    studentId: String(
      session?.studentId ||
        ("studentId" in dialog && dialog.studentId) ||
        activeStudents[0]?._id ||
        "",
    ),
    date:
      ("date" in dialog && dialog.date) ||
      (session && dialog.kind === "editSession" ? localDateKey(session.startAt) : localDateKey(Date.now())),
    time: session && dialog.kind === "editSession" ? timeValue(session.startAt) : isLog ? "12:00" : "19:00",
    duration: String(session?.durationMinutes ?? 60),
    note: dialog.kind === "editSession" ? session?.note ?? "" : "",
    title: "",
    discussion: "",
  }));
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const copy = {
    schedule: { title: "Schedule a session", submit: "Schedule", done: "Session scheduled." },
    log: { title: "Log a past session", submit: "Save session", done: "Session logged." },
    reschedule: { title: "Reschedule session", submit: "Reschedule", done: "Session rescheduled." },
    editSession: { title: "Edit session", submit: "Save changes", done: "Session updated." },
  }[dialog.kind];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const startAt = parseLocalDateTime(form.date, form.time);
      const durationMinutes = parseSessionDuration(form.duration);
      const studentId = form.studentId as Id<"students">;
      if (!studentId) throw new Error("Choose a student.");
      const note = form.note.trim() || null;
      if (dialog.kind === "schedule") {
        await schedule({ studentId, startAt, durationMinutes, note });
      } else if (dialog.kind === "log") {
        if (startAt > Date.now()) throw new Error("A logged session must be in the past.");
        await logCompleted({
          studentId,
          startAt,
          durationMinutes,
          noteTitle: form.title.trim() || null,
          noteContent: form.discussion.trim() || null,
        });
      } else if (dialog.kind === "reschedule") {
        await reschedule({ sessionId: dialog.sessionId, startAt, durationMinutes, note });
      } else {
        await update({ sessionId: dialog.sessionId, studentId, startAt, durationMinutes, note });
      }
    }, copy.done);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={copy.title}
      description={
        session && dialog.kind === "reschedule"
          ? `Currently ${formatDateTime(session.startAt)} with ${session.studentName}.`
          : isLog
            ? "Record a call that already happened, with what you discussed."
            : undefined
      }
    >
      <form onSubmit={submit} className="grid gap-4">
        {dialog.kind !== "reschedule" && (
          <Field label="Student">
            <Select
              required
              value={form.studentId}
              onChange={(e) => set("studentId")(e.target.value)}
            >
              {activeStudents.map((student) => (
                <option key={student._id} value={student._id}>
                  {student.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="grid grid-cols-3 gap-3">
          <Field label="Date">
            <TextInput type="date" required value={form.date} onChange={(e) => set("date")(e.target.value)} />
          </Field>
          <Field label="Time">
            <TextInput type="time" required value={form.time} onChange={(e) => set("time")(e.target.value)} />
          </Field>
          <Field label="Minutes">
            <TextInput
              type="number"
              min={15}
              max={480}
              step={15}
              required
              value={form.duration}
              onChange={(e) => set("duration")(e.target.value)}
            />
          </Field>
        </div>
        {isLog ? (
          <>
            <Field label="Topic (optional)">
              <TextInput
                value={form.title}
                placeholder="e.g. Product research walkthrough"
                onChange={(e) => set("title")(e.target.value)}
              />
            </Field>
            <Field label="What did you discuss?">
              <TextArea
                rows={6}
                value={form.discussion}
                placeholder="Key points, decisions, homework, next steps…"
                onChange={(e) => set("discussion")(e.target.value)}
              />
            </Field>
          </>
        ) : (
          <Field label={dialog.kind === "reschedule" ? "Reason (optional)" : "Agenda (optional)"}>
            <TextArea
              rows={3}
              value={form.note}
              placeholder={
                dialog.kind === "reschedule"
                  ? "Why is it moving?"
                  : "What do you plan to cover?"
              }
              onChange={(e) => set("note")(e.target.value)}
            />
          </Field>
        )}
        <Footer busy={busy} onClose={onClose} submitLabel={copy.submit} />
      </form>
    </Modal>
  );
}

/* ---------------------------- Session details ----------------------------- */

function SessionDetailsDialog({
  sessionId,
  onClose,
}: {
  sessionId: Id<"sessions">;
  onClose: () => void;
}) {
  const { data, navigate, openDialog, notify } = useCrm();
  const deleteSession = useMutation(api.crm.deleteSession);
  const session = data.sessionById.get(sessionId);
  if (!session) return null;
  const notes = data.notesBySession.get(sessionId) ?? [];
  const isScheduled = session.status === "scheduled";
  const overdue = isScheduled && session.startAt < data.now;

  const remove = async () => {
    if (!window.confirm("Delete this session permanently? Use Cancel instead to keep a record.")) return;
    try {
      await deleteSession({ sessionId });
      notify("Session deleted.");
      onClose();
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={
        <span className="flex flex-wrap items-center gap-2">
          {session.studentName} <StatusBadge status={session.status} overdue={overdue} />
        </span>
      }
      description={`${formatDateTime(session.startAt)} · ${session.durationMinutes} min`}
    >
      {overdue && (
        <div className="rounded-xl border border-orange-400/30 bg-orange-500/10 p-3 text-sm text-orange-100">
          This session time has passed. Mark it done and add what you discussed, or cancel it.
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {isScheduled && (
          <>
            <Button onClick={() => openDialog({ kind: "complete", sessionId })}>
              Mark done & add notes
            </Button>
            <Button variant="secondary" onClick={() => openDialog({ kind: "reschedule", sessionId })}>
              Reschedule
            </Button>
            <Button variant="secondary" onClick={() => openDialog({ kind: "editSession", sessionId })}>
              Edit
            </Button>
            <Button variant="ghost" onClick={() => openDialog({ kind: "cancel", sessionId })}>
              Cancel session
            </Button>
          </>
        )}
        {!isScheduled && (
          <Button
            variant="secondary"
            onClick={() =>
              openDialog({ kind: "note", studentId: session.studentId, sessionId })
            }
          >
            Add session note
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={() => {
            onClose();
            navigate({ view: "student", studentId: session.studentId });
          }}
        >
          Open student profile →
        </Button>
      </div>

      <div className="grid gap-3">
        <h3 className="text-sm font-semibold text-slate-200">Session notes</h3>
        {notes.length === 0 ? (
          <p className="text-sm text-slate-400">No notes yet.</p>
        ) : (
          notes.map((note) => (
            <div key={note._id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-100">{note.title || "Notes"}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    openDialog({
                      kind: "note",
                      studentId: note.studentId,
                      noteId: note._id,
                    })
                  }
                >
                  Edit
                </Button>
              </div>
              <NoteText>{note.content}</NoteText>
            </div>
          ))
        )}
      </div>

      {session.note && (
        <details className="text-xs text-slate-400">
          <summary className="cursor-pointer select-none">Agenda & history</summary>
          <p className="mt-2 whitespace-pre-wrap">{session.note}</p>
        </details>
      )}

      {isScheduled && notes.length === 0 && (
        <button onClick={() => void remove()} className="justify-self-start text-xs text-rose-300 hover:underline">
          Delete this session permanently
        </button>
      )}
    </Modal>
  );
}

function SessionSummary({ session }: { session: Session }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm">
      <div className="font-medium text-slate-100">{session.studentName}</div>
      <div className="text-slate-400">
        {formatDateTime(session.startAt)} · {session.durationMinutes} min
      </div>
    </div>
  );
}

function CompleteDialog({ sessionId, onClose }: { sessionId: Id<"sessions">; onClose: () => void }) {
  const { data } = useCrm();
  const complete = useMutation(api.crm.completeSession);
  const { busy, run } = useSubmit(onClose);
  const [title, setTitle] = useState("");
  const [discussion, setDiscussion] = useState("");
  const [nextSteps, setNextSteps] = useState("");
  const session = data.sessionById.get(sessionId);
  if (!session) return null;
  const stats = data.statsById.get(session.studentId);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const content = [
      discussion.trim(),
      nextSteps.trim() && `Next steps:\n${nextSteps.trim()}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    void run(
      () =>
        complete({
          sessionId,
          noteTitle: title.trim() || null,
          noteContent: content || null,
        }),
      "Session marked done.",
    );
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Mark session done"
      description={
        stats
          ? `This will be session ${stats.done + 1} of ${stats.student.sessionGoal} for ${stats.student.name}.`
          : undefined
      }
    >
      <SessionSummary session={session} />
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Topic (optional)">
          <TextInput
            value={title}
            autoFocus
            placeholder="e.g. Supplier negotiation"
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
        <Field label="What did you discuss?">
          <TextArea
            rows={6}
            value={discussion}
            placeholder="Key points, progress, questions they had…"
            onChange={(e) => setDiscussion(e.target.value)}
          />
        </Field>
        <Field label="Next steps / homework (optional)">
          <TextArea
            rows={3}
            value={nextSteps}
            placeholder="What they should do before the next call"
            onChange={(e) => setNextSteps(e.target.value)}
          />
        </Field>
        <Footer busy={busy} onClose={onClose} submitLabel="Mark done" />
      </form>
    </Modal>
  );
}

function CancelDialog({ sessionId, onClose }: { sessionId: Id<"sessions">; onClose: () => void }) {
  const { data } = useCrm();
  const cancel = useMutation(api.crm.cancelSession);
  const { busy, run } = useSubmit(onClose);
  const [reason, setReason] = useState("");
  const session = data.sessionById.get(sessionId);
  if (!session) return null;

  return (
    <Modal
      open
      onClose={onClose}
      title="Cancel session"
      description="It stays in the history as canceled and doesn't count towards their package."
    >
      <SessionSummary session={session} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => cancel({ sessionId, reason: reason.trim() || null }), "Session canceled.");
        }}
        className="grid gap-4"
      >
        <Field label="Reason (optional)">
          <TextArea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <Footer busy={busy} onClose={onClose} submitLabel="Cancel session" />
      </form>
    </Modal>
  );
}

/* ---------------------------------- Notes ---------------------------------- */

function NoteDialog({
  dialog,
  onClose,
}: {
  dialog: Extract<DialogState, { kind: "note" }>;
  onClose: () => void;
}) {
  const { data, notify } = useCrm();
  const addNote = useMutation(api.crm.addStudentNote);
  const updateNote = useMutation(api.crm.updateStudentNote);
  const deleteNote = useMutation(api.crm.deleteStudentNote);
  const { busy, run } = useSubmit(onClose);
  const existing = dialog.noteId ? data.notes.find((n) => n._id === dialog.noteId) : undefined;
  const studentSessions = (data.statsById.get(dialog.studentId)?.sessions ?? []).filter(
    (s) => s.status !== "canceled",
  );

  const [form, setForm] = useState(() => ({
    sessionId: String(existing?.sessionId ?? dialog.sessionId ?? ""),
    title: existing?.title ?? "",
    content: existing?.content ?? "",
  }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const sessionId = (form.sessionId || null) as Id<"sessions"> | null;
    const payload = {
      studentId: dialog.studentId,
      sessionId,
      type: sessionId ? ("session" as const) : ("general" as const),
      title: form.title.trim() || null,
      content: form.content,
    };
    void run(
      () =>
        existing ? updateNote({ noteId: existing._id, ...payload }) : addNote(payload),
      "Note saved.",
    );
  };

  const remove = async () => {
    if (!existing || !window.confirm("Delete this note?")) return;
    try {
      await deleteNote({ noteId: existing._id });
      notify("Note deleted.");
      onClose();
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  return (
    <Modal open wide onClose={onClose} title={existing ? "Edit note" : "Add note"}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Linked to" hint="Link it to a session, or keep it as a general profile note.">
          <Select
            value={form.sessionId}
            onChange={(e) => setForm({ ...form, sessionId: e.target.value })}
          >
            <option value="">General note (not tied to a session)</option>
            {studentSessions.map((session) => (
              <option key={session._id} value={session._id}>
                {formatDateTime(session.startAt)} · {session.status}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Title (optional)">
          <TextInput value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label="Note">
          <TextArea
            rows={8}
            required
            autoFocus
            value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
          />
        </Field>
        <Footer
          busy={busy}
          onClose={onClose}
          submitLabel="Save note"
          extra={
            existing && (
              <button type="button" onClick={() => void remove()} className="text-xs text-rose-300 hover:underline">
                Delete note
              </button>
            )
          }
        />
      </form>
    </Modal>
  );
}

/* ----------------------------------- Fees ---------------------------------- */

function FeeDialog({ studentId, onClose }: { studentId: Id<"students">; onClose: () => void }) {
  const { data } = useCrm();
  const saveFee = useMutation(api.crm.saveFeeAccount);
  const { busy, run } = useSubmit(onClose);
  const stats = data.statsById.get(studentId);
  const fee = stats?.fee;
  const [form, setForm] = useState(() => ({
    totalFee: String(fee?.totalFee ?? totalCourseFee),
    amountPaid: String(fee?.amountPaid ?? 0),
    amountRefunded: String(fee?.amountRefunded ?? 0),
    lastPaymentOn: fee?.lastPaymentOn ?? "",
    nextDueOn: fee?.nextDueOn ?? "",
    note: fee?.note ?? "",
  }));
  const set = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value });
  const total = Number(form.totalFee) || 0;
  const paid = Number(form.amountPaid) || 0;
  const due = Math.max(total - paid, 0);
  const refunded = Number(form.amountRefunded) || 0;

  return (
    <Modal open onClose={onClose} title={`Fees · ${stats?.student.name ?? ""}`}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(
            () =>
              saveFee({
                studentId,
                totalFee: total,
                amountPaid: paid,
                amountDue: due,
                amountRefunded: refunded > 0 ? refunded : undefined,
                lastPaymentOn: form.lastPaymentOn || null,
                nextDueOn: due > 0 ? form.nextDueOn || null : null,
                note: form.note.trim() || null,
              }),
            "Fees updated.",
          );
        }}
        className="grid gap-4"
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Course fee (£)">
            <TextInput type="number" min={0} value={form.totalFee} onChange={(e) => set("totalFee")(e.target.value)} />
          </Field>
          <Field label="Paid so far (£)">
            <TextInput type="number" min={0} value={form.amountPaid} onChange={(e) => set("amountPaid")(e.target.value)} />
          </Field>
          <Field label="Refunded (£)">
            <TextInput
              type="number"
              min={0}
              max={paid}
              value={form.amountRefunded}
              onChange={(e) => set("amountRefunded")(e.target.value)}
            />
          </Field>
          <div />
          <Field label="Last payment">
            <TextInput type="date" value={form.lastPaymentOn} onChange={(e) => set("lastPaymentOn")(e.target.value)} />
          </Field>
          <Field label="Next payment due">
            <TextInput
              type="date"
              disabled={due === 0}
              value={due === 0 ? "" : form.nextDueOn}
              onChange={(e) => set("nextDueOn")(e.target.value)}
            />
          </Field>
        </div>
        <div className="text-sm">
          Outstanding:{" "}
          {due > 0 ? <Badge tone="amber">{formatCurrency(due)}</Badge> : <Badge tone="green">Fully paid</Badge>}
          {refunded > 0 && <Badge tone="red">{formatCurrency(refunded)} refunded</Badge>}
        </div>
        <Field label="Note (optional)">
          <TextArea rows={2} value={form.note} onChange={(e) => set("note")(e.target.value)} />
        </Field>
        <Footer busy={busy} onClose={onClose} submitLabel="Save fees" />
      </form>
    </Modal>
  );
}
