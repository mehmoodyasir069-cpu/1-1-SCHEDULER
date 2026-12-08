import { useState, type FormEvent, type ReactNode } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { api } from "../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "./ui";

const errorMessages: Record<string, string> = {
  INVALID_CREDENTIALS: "Wrong email or password.",
  USER_NOT_FOUND: "Wrong email or password.",
  USERNAME_TAKEN: "That email already has an account. Try signing in instead.",
  USERNAME_TOO_SHORT: "That email is too short.",
  USERNAME_TOO_LONG: "That email is too long.",
  USERNAME_HAS_INVALID_CHARACTERS: "That email has characters we can't use.",
  USERNAME_HAS_SURROUNDING_WHITESPACE: "Remove spaces from the start or end of the email.",
  PASSWORD_TOO_SHORT: "That password is too short.",
  PASSWORD_TOO_LONG: "That password is too long.",
  PASSWORD_TOO_COMMON: "That password is too common. Choose a stronger one.",
  PASSWORD_HAS_SURROUNDING_WHITESPACE: "Remove spaces from the start or end of the password.",
  RATE_LIMITED: "Too many attempts. Wait a minute and try again.",
};

function describeError(userError: { error: string; minimumLength?: number }) {
  const base = errorMessages[userError.error] ?? "Something went wrong. Please try again.";
  return userError.minimumLength ? `${base} Use at least ${userError.minimumLength} characters.` : base;
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-slate-900/70 p-6 shadow-2xl backdrop-blur">
        <div className="mb-6">
          <div className="text-xs font-medium tracking-wide text-orange-300">Elevate Commerce</div>
          <div className="text-lg font-semibold text-slate-50">1-1 Mentorships</div>
        </div>
        {children}
      </div>
    </div>
  );
}

function SignInForm() {
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(api.auth);
  const pending = signingIn || signingUp;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const credentials = { username: username.trim(), password };
    const result = mode === "signIn" ? await signIn(credentials) : await signUp(credentials);
    if (result.status === "error") setError(describeError(result.userError));
  };

  return (
    <Shell>
      <h1 className="mb-1 text-xl font-semibold text-slate-50">
        {mode === "signIn" ? "Sign in" : "Create your account"}
      </h1>
      <p className="mb-5 text-sm text-slate-400">
        {mode === "signIn"
          ? "Use your email and the password you chose."
          : "Use the email Yasir gave access to, then choose your own password."}
      </p>
      <form onSubmit={(event) => void submit(event)} className="grid gap-4">
        <Field label="Email">
          <TextInput
            required
            autoFocus
            type="email"
            autoComplete="email"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </Field>
        <Field label="Password">
          <TextInput
            required
            type="password"
            autoComplete={mode === "signIn" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {error && (
          <p role="alert" className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? "Please wait…" : mode === "signIn" ? "Sign in" : "Create account"}
        </Button>
      </form>
      <button
        type="button"
        onClick={() => {
          setMode(mode === "signIn" ? "signUp" : "signIn");
          setError(null);
        }}
        className="mt-4 w-full text-center text-sm text-slate-400 hover:text-slate-100"
      >
        {mode === "signIn" ? "First time here? Create your account" : "Already have an account? Sign in"}
      </button>
    </Shell>
  );
}

function NoAccess({ username }: { username: string }) {
  const { signOut } = useAuthActions();
  return (
    <Shell>
      <h1 className="mb-2 text-xl font-semibold text-slate-50">No access yet</h1>
      <p className="mb-5 text-sm text-slate-400">
        You're signed in as <span className="font-medium text-slate-200">{username}</span>, but this
        email hasn't been given access to the CRM. Ask Yasir to add it.
      </p>
      <Button variant="secondary" className="w-full" onClick={() => void signOut()}>
        Sign out
      </Button>
    </Shell>
  );
}

/** Renders the CRM only for signed-in, approved users. */
export function AuthGate({ children }: { children: (username: string) => ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");

  if (isLoading || (isAuthenticated && me === undefined)) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;
  }
  if (!isAuthenticated || !me) return <SignInForm />;
  if (!me.approved) return <NoAccess username={me.username} />;
  return <>{children(me.username)}</>;
}

export function SignOutButton({ username }: { username: string }) {
  const { signOut } = useAuthActions();
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm">
      <span className="truncate text-slate-400">{username}</span>
      <button onClick={() => void signOut()} className="shrink-0 text-slate-400 hover:text-slate-100">
        Sign out
      </button>
    </div>
  );
}
