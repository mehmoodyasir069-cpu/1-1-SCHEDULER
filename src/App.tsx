import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import {
  CrmContext,
  hashToRoute,
  routeToHash,
  useCrmData,
  type DialogState,
  type Route,
} from "@/crm/data";
import { AuthGate, SignOutButton } from "@/crm/auth";
import { Dialogs } from "@/crm/dialogs";
import { StudentProfile } from "@/crm/profile";
import {
  BackupView,
  CalendarView,
  DashboardView,
  FeesView,
  SessionsView,
  StudentsView,
} from "@/crm/views";

const navItems: Array<{ view: Exclude<Route["view"], "student">; label: string }> = [
  { view: "dashboard", label: "Dashboard" },
  { view: "students", label: "Students" },
  { view: "calendar", label: "Calendar" },
  { view: "sessions", label: "Sessions" },
  { view: "fees", label: "Fees" },
  { view: "backup", label: "Backup" },
];

type Toast = { id: number; message: string; tone: "success" | "error" };

export default function App() {
  return <AuthGate>{(username) => <Crm username={username} />}</AuthGate>;
}

function Crm({ username }: { username: string }) {
  const data = useCrmData();
  const [route, setRoute] = useState<Route>(() => hashToRoute(window.location.hash));
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    const onHash = () => setRoute(hashToRoute(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const navigate = useCallback((next: Route) => {
    window.location.hash = routeToHash(next);
    window.scrollTo({ top: 0 });
  }, []);

  const notify = useCallback((message: string, tone: Toast["tone"] = "success") => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), 4000);
  }, []);

  const activeNav = route.view === "student" ? "students" : route.view;
  const needsUpdate = data
    ? data.sessions.filter((s) => s.status === "scheduled" && s.startAt < data.now).length
    : 0;

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-white/10 bg-slate-950/70 px-4 py-6 backdrop-blur md:flex">
        <div className="mb-8 px-2">
          <div className="text-xs font-medium tracking-wide text-orange-300">Elevate Commerce</div>
          <div className="text-lg font-semibold text-slate-50">1-1 Mentorships</div>
        </div>
        <nav className="grid gap-1">
          {navItems.map((item) => (
            <button
              key={item.view}
              onClick={() => navigate({ view: item.view })}
              className={cn(
                "flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition",
                activeNav === item.view
                  ? "bg-orange-500/15 font-medium text-orange-100"
                  : "text-slate-300 hover:bg-white/5 hover:text-slate-100",
              )}
            >
              {item.label}
              {item.view === "sessions" && needsUpdate > 0 && (
                <span className="rounded-full bg-orange-500 px-1.5 text-xs font-semibold text-orange-950">
                  {needsUpdate}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="mt-auto border-t border-white/10 pt-3">
          <SignOutButton username={username} />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Mobile nav */}
        <nav className="sticky top-0 z-20 flex gap-1 overflow-x-auto border-b border-white/10 bg-slate-950/90 px-3 py-2 backdrop-blur md:hidden">
          {navItems.map((item) => (
            <button
              key={item.view}
              onClick={() => navigate({ view: item.view })}
              className={cn(
                "shrink-0 rounded-lg px-3 py-1.5 text-sm",
                activeNav === item.view ? "bg-orange-500/15 text-orange-100" : "text-slate-300",
              )}
            >
              {item.label}
            </button>
          ))}
          <div className="ml-auto shrink-0">
            <SignOutButton username={username} />
          </div>
        </nav>

        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
          {!data ? (
            <div className="grid gap-4">
              <div className="h-8 w-48 animate-pulse rounded-lg bg-white/5" />
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-24 animate-pulse rounded-2xl bg-white/5" />
                ))}
              </div>
              <div className="h-64 animate-pulse rounded-2xl bg-white/5" />
            </div>
          ) : (
            <CrmContext.Provider value={{ data, navigate, openDialog: setDialog, notify }}>
              {route.view === "dashboard" && <DashboardView />}
              {route.view === "students" && <StudentsView />}
              {route.view === "student" && <StudentProfile studentId={route.studentId} />}
              {route.view === "calendar" && <CalendarView />}
              {route.view === "sessions" && <SessionsView />}
              {route.view === "fees" && <FeesView />}
              {route.view === "backup" && <BackupView />}
              <Dialogs dialog={dialog} onClose={() => setDialog(null)} />
            </CrmContext.Provider>
          )}
        </main>
      </div>

      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] grid gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={cn(
              "rounded-xl border px-4 py-3 text-sm shadow-xl backdrop-blur",
              toast.tone === "success"
                ? "border-emerald-400/30 bg-emerald-950/90 text-emerald-100"
                : "border-rose-400/30 bg-rose-950/90 text-rose-100",
            )}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}
