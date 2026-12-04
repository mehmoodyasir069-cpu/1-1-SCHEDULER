import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { localDateKey } from "@/lib/crm-data";

export type Student = Doc<"students">;
export type Session = Doc<"sessions">;
export type Note = Doc<"studentNotes">;
export type Fee = Doc<"fees">;
export type SessionStatus = Session["status"];

export type StudentStats = {
  student: Student;
  fee?: Fee;
  sessions: Session[]; // newest first
  notes: Note[]; // newest first
  done: number;
  remaining: number;
  progress: number; // 0-100
  canceled: number;
  upcoming: Session[]; // soonest first
  toLog: Session[]; // scheduled but already started, so the outcome still needs recording
  nextSession?: Session;
  lastSession?: Session;
  enrolledOn: string;
};

export type Route =
  | { view: "dashboard" }
  | { view: "students" }
  | { view: "student"; studentId: Id<"students"> }
  | { view: "calendar" }
  | { view: "sessions" }
  | { view: "fees" }
  | { view: "backup" };

export type DialogState =
  | { kind: "student"; studentId?: Id<"students"> }
  | { kind: "schedule"; studentId?: Id<"students">; date?: string }
  | { kind: "log"; studentId?: Id<"students"> }
  | { kind: "session"; sessionId: Id<"sessions"> }
  | { kind: "complete"; sessionId: Id<"sessions"> }
  | { kind: "reschedule"; sessionId: Id<"sessions"> }
  | { kind: "editSession"; sessionId: Id<"sessions"> }
  | { kind: "cancel"; sessionId: Id<"sessions"> }
  | {
      kind: "note";
      studentId: Id<"students">;
      noteId?: Id<"studentNotes">;
      sessionId?: Id<"sessions">;
    }
  | { kind: "fee"; studentId: Id<"students"> };

export const leadSourceOptions = [
  "Facebook Ad",
  "Facebook Group",
  "YouTube",
  "TikTok",
  "Instagram",
  "WhatsApp Referral",
  "Personal Referral",
  "Existing Student Referral",
  "Website",
  "Organic / Direct",
  "Other",
];

export const profileFields = [
  ["promisedResult", "Result we promised", "What outcome did we agree to deliver?"],
  ["goals", "Their goals", "What do they want to achieve?"],
  ["currentState", "Where they are now", "Current situation, business stage, income…"],
  ["experienceLevel", "Experience level", "Beginner, has a store, already selling…"],
  ["investmentBudget", "Investment budget", "How much can they invest?"],
  ["problemsWeaknesses", "Problems & weak spots", "What's holding them back?"],
  ["futurePlans", "Future plans", "Where do they want to be in 6–12 months?"],
  ["importantReminders", "Important reminders", "Things to remember before every call"],
] as const;

export function studentEnrolledOn(student: Student) {
  return student.enrolledOn || localDateKey(student.createdAt);
}

export function errorText(error: unknown, fallback = "Something went wrong.") {
  if (!(error instanceof Error)) return fallback;
  // Convex wraps server errors as "[CONVEX M(...)] ... Uncaught Error: <message>"
  const match = /Uncaught Error: (.*?)(\n|$)/.exec(error.message);
  return match ? match[1] : error.message;
}

export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function useCrmData() {
  const students = useQuery(api.crm.listStudents);
  const sessions = useQuery(api.crm.listSessions);
  const notes = useQuery(api.crm.listStudentNotes);
  const fees = useQuery(api.crm.listFees);
  const now = useNow();

  return useMemo(() => {
    if (!students || !sessions || !notes || !fees) return null;

    const studentById = new Map(students.map((s) => [s._id, s]));
    const sessionById = new Map(sessions.map((s) => [s._id, s]));
    const notesBySession = new Map<Id<"sessions">, Note[]>();
    for (const note of notes) {
      if (!note.sessionId) continue;
      notesBySession.set(note.sessionId, [
        ...(notesBySession.get(note.sessionId) ?? []),
        note,
      ]);
    }

    const statsById = new Map<Id<"students">, StudentStats>();
    for (const student of students) {
      const own = sessions
        .filter((s) => s.studentId === student._id)
        .sort((a, b) => b.startAt - a.startAt);
      const done = own.filter((s) => s.status === "done").length;
      const scheduled = own.filter((s) => s.status === "scheduled");
      const upcoming = scheduled
        .filter((s) => s.startAt >= now)
        .sort((a, b) => a.startAt - b.startAt);
      statsById.set(student._id, {
        student,
        fee: fees.find((f) => f.studentId === student._id),
        sessions: own,
        notes: notes.filter((n) => n.studentId === student._id),
        done,
        remaining: Math.max(student.sessionGoal - done, 0),
        progress:
          student.sessionGoal > 0
            ? Math.min(100, Math.round((done / student.sessionGoal) * 100))
            : 0,
        canceled: own.filter((s) => s.status === "canceled").length,
        upcoming,
        toLog: scheduled.filter((s) => s.startAt < now),
        nextSession: upcoming[0],
        lastSession: own.find((s) => s.status === "done"),
        enrolledOn: studentEnrolledOn(student),
      });
    }

    return {
      now,
      students,
      sessions,
      notes,
      fees,
      studentById,
      sessionById,
      notesBySession,
      statsById,
      stats: students.map((s) => statsById.get(s._id)!),
    };
  }, [students, sessions, notes, fees, now]);
}

export type CrmData = NonNullable<ReturnType<typeof useCrmData>>;

type CrmContextValue = {
  data: CrmData;
  navigate: (route: Route) => void;
  openDialog: (dialog: DialogState) => void;
  notify: (message: string, tone?: "success" | "error") => void;
};

export const CrmContext = createContext<CrmContextValue | null>(null);

export function useCrm() {
  const value = useContext(CrmContext);
  if (!value) throw new Error("useCrm must be used inside CrmContext.");
  return value;
}

export function routeToHash(route: Route) {
  return route.view === "student" ? `#/students/${route.studentId}` : `#/${route.view}`;
}

export function hashToRoute(hash: string): Route {
  const [, view, id] = hash.replace(/^#/, "").split("/");
  if (view === "students" && id) return { view: "student", studentId: id as Id<"students"> };
  if (["students", "calendar", "sessions", "fees", "backup"].includes(view)) {
    return { view } as Route;
  }
  return { view: "dashboard" };
}
