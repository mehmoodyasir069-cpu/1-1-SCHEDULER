import { useState, type FormEvent, type ReactNode } from "react";
import { useConvex, useConvexAuth, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { api } from "../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "./ui";

const errorMessages: Record<string, string> = {
  INVALID_CREDENTIALS: "Wrong password. Try again.",
  USER_NOT_FOUND: "No account for this email yet.",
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

type Step = "email" | "noAccess" | "hasPassword" | "needsPassword";

function SignInForm() {
  const convex = useConvex();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(api.auth);
  const pending = checking || signingIn || signingUp;

  const back = () => {
    setStep("email");
    setPassword("");
    setConfirm("");
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const username = email.trim().toLowerCase();
    if (step === "email" || step === "noAccess") {
      setChecking(true);
      try {
        setStep(await convex.query(api.users.emailStatus, { email: username }));
      } catch {
        setError("Couldn't check that email. Please try again.");
      } finally {
        setChecking(false);
      }
      return;
    }
    if (step === "needsPassword" && password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    const credentials = { username, password };
    const result = step === "hasPassword" ? await signIn(credentials) : await signUp(credentials);
    if (result.status === "error") setError(describeError(result.userError));
  };

  const heading = {
    email: "Welcome",
    noAccess: "No access",
    hasPassword: "Enter your password",
    needsPassword: "Set up your password",
  }[step];
  const intro = {
    email: "Type your email to get started.",
    noAccess: "This email hasn't been given access. Check the spelling, or ask Yasir to add it.",
    hasPassword: "Welcome back.",
    needsPassword: "First time here. Choose a password you'll use from now on.",
  }[step];
  const askPassword = step === "hasPassword" || step === "needsPassword";

  return (
    <Shell>
      <h1 className="mb-1 text-xl font-semibold text-slate-50">{heading}</h1>
      <p className="mb-5 text-sm text-slate-400">{intro}</p>
      <form onSubmit={(event) => void submit(event)} className="grid gap-4">
        <Field label="Email">
          <TextInput
            required
            autoFocus={!askPassword}
            readOnly={askPassword}
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (step === "noAccess") setStep("email");
            }}
          />
        </Field>
        {askPassword && (
          <Field label={step === "needsPassword" ? "New password" : "Password"}>
            <TextInput
              required
              autoFocus
              type="password"
              autoComplete={step === "needsPassword" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
        )}
        {step === "needsPassword" && (
          <Field label="Type it again">
            <TextInput
              required
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
        )}
        {error && (
          <p role="alert" className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending}>
          {pending
            ? "Please wait…"
            : step === "hasPassword"
              ? "Sign in"
              : step === "needsPassword"
                ? "Save password and sign in"
                : "Continue"}
        </Button>
      </form>
      {askPassword && (
        <button
          type="button"
          onClick={back}
          className="mt-4 w-full text-center text-sm text-slate-400 hover:text-slate-100"
        >
          Use a different email
        </button>
      )}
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
