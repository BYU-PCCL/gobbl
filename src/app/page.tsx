"use client";

import { Suspense, useEffect, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Icon } from "@/components/ui/Icon";
import { FlatTurkey, FlatTurkeyGlyph, TURKEY_STAGE_LABELS, type TurkeyStage } from "@/components/gamification/FlatTurkey";
import { ACCOUNT_MISSING_REASON, SIGN_OUT_REASON_PARAM } from "@/lib/signOutReasons";
import { INTRO_POINTS } from "@/lib/onboarding/intro";
import { isTestMode, TESTER_ID_HELP } from "@/lib/testMode";

const STAGES: TurkeyStage[] = [1, 2, 3, 4, 5, 6, 7, 8];

/** Tester deployment: the username is the tester ID from the participant's sheet. */
const TEST_MODE = isTestMode();

/** Mirrors the server rule in src/app/api/register/route.ts. */
const MIN_PASSWORD_LENGTH = 6;

/** Each stage stands a little taller than the last, so the row reads as growth. */
function stageSize(stage: number) {
  return 44 + (stage - 1) * 14;
}

function LoadingTurkey() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg">
      <FlatTurkey stage={1} size="md" animate />
    </div>
  );
}

/** useSearchParams needs a Suspense boundary, so the page body lives in LandingPage below. */
export default function LandingPageRoute() {
  return (
    <Suspense fallback={<LoadingTurkey />}>
      <LandingPage />
    </Suspense>
  );
}

function LandingPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  // Set when the app signed the user out itself because their account no longer exists.
  const accountMissing =
    useSearchParams().get(SIGN_OUT_REASON_PARAM) === ACCOUNT_MISSING_REASON;
  const [mode, setMode] = useState<"landing" | "login" | "register">(
    accountMissing ? "login" : "landing",
  );
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [loginFailed, setLoginFailed] = useState(false);

  useEffect(() => {
    if (session) router.push("/dashboard");
  }, [session, router]);

  if (status === "loading" || session) {
    return <LoadingTurkey />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoginFailed(false);
    setLoading(true);
    const res = await signIn("credentials", { username, password, redirect: false });
    setLoading(false);
    if (res?.error) {
      setLoginFailed(true);
      setError("That username and password don't match. Check them and try again.");
    } else {
      router.push("/dashboard");
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    // Same rule as /api/register; checking here saves a round trip and shows the message instantly.
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Your account couldn't be created. Try again in a moment.");
        setLoading(false);
        return;
      }
      await signIn("credentials", { username, password, redirect: false });
      router.push("/dashboard");
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    }
    setLoading(false);
  };

  const switchMode = (next: "landing" | "login" | "register") => {
    setMode(next);
    setError("");
    setLoginFailed(false);
  };

  if (mode !== "landing") {
    const isLogin = mode === "login";
    return (
      <div className="flex min-h-dvh flex-col bg-bg">
        <header className="mx-auto flex w-full max-w-6xl items-center px-5 py-5 sm:px-8">
          <button
            type="button"
            onClick={() => switchMode("landing")}
            className="flex items-center gap-2 rounded-xl"
          >
            <FlatTurkeyGlyph size={28} />
            <span className="font-display text-2xl font-bold tracking-[-0.04em]">Gobbl</span>
          </button>
        </header>

        <main className="flex flex-1 items-center justify-center px-5 pb-16 sm:px-8">
          <div className="w-full max-w-sm animate-fade-in">
            <div className="mb-8">
              <FlatTurkey stage={isLogin ? 5 : 1} size={isLogin ? 96 : 72} />
              <h1 className="mt-4 font-display text-[32px] font-bold leading-none tracking-[-0.03em]">
                {isLogin
                  ? "Welcome back."
                  : TEST_MODE
                    ? "Create your tester account."
                    : "Hatch your turkey."}
              </h1>
              <p className="mt-2 font-body text-sm text-ink-soft">
                {isLogin
                  ? TEST_MODE
                    ? "Sign in only if you already created an account with your ID."
                    : "Sign in to pick up where you left off."
                  : TEST_MODE
                    ? "First time? Enter the ID on your sheet and choose a password."
                    : "Every Thunderbird starts as an egg. Pick a username to begin."}
              </p>
            </div>

            {accountMissing && (
              <p
                role="status"
                className="mb-6 rounded-xl border border-line bg-surface px-4 py-3 font-body text-sm text-ink-soft"
              >
                We couldn&apos;t find your account, so you&apos;ve been signed out. Sign in again,
                or create a new account if yours was never moved over.
              </p>
            )}

            <form onSubmit={isLogin ? handleLogin : handleRegister} className="space-y-4">
              <Input
                label="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={TEST_MODE ? "P014" : isLogin ? "Your username" : "Pick a name for your turkey"}
                hint={TEST_MODE ? TESTER_ID_HELP : undefined}
                autoComplete="username"
                required
              />
              <Input
                label="Password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isLogin ? "Your password" : `At least ${MIN_PASSWORD_LENGTH} characters`}
                hint={isLogin ? undefined : `At least ${MIN_PASSWORD_LENGTH} characters. Letters, numbers, anything goes.`}
                autoComplete={isLogin ? "current-password" : "new-password"}
                required
                trailingAction={
                  <button
                    type="button"
                    onClick={() => setShowPassword((on) => !on)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink"
                  >
                    {/* The icon shows the current state: open eye = password visible. */}
                    <Icon name={showPassword ? "eye" : "eye-off"} size={18} />
                  </button>
                }
              />
              {error && (
                <p role="alert" className="font-body text-sm text-plume-500">
                  {error}
                </p>
              )}
              {isLogin && loginFailed && (
                <p className="font-body text-sm text-ink-soft">
                  First time here?{" "}
                  <button
                    type="button"
                    data-track="login-failed-create"
                    onClick={() => switchMode("register")}
                    className="font-semibold text-primary underline-offset-2 hover:underline"
                  >
                    Create your account
                  </button>
                </p>
              )}
              <Button type="submit" className="w-full" disabled={loading} loading={loading}>
                {isLogin ? "Sign in" : "Create account"}
              </Button>
            </form>

            <p className="mt-6 font-body text-sm text-ink-soft">
              {isLogin ? "New here? " : "Already have an account? "}
              <button
                type="button"
                onClick={() => switchMode(isLogin ? "register" : "login")}
                className="font-semibold text-primary underline-offset-2 hover:underline"
              >
                {isLogin ? "Create an account" : "Sign in"}
              </button>
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2">
          <FlatTurkeyGlyph size={28} />
          <span className="font-display text-2xl font-bold tracking-[-0.04em]">Gobbl</span>
        </div>
        <Button variant="secondary" size="md" onClick={() => switchMode("login")}>
          Sign in
        </Button>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto w-full max-w-6xl px-5 pb-10 pt-10 sm:px-8 lg:pb-14 lg:pt-20">
          <h1 className="font-display text-[56px] font-bold leading-[0.9] tracking-[-0.045em] text-ink sm:text-[84px] lg:text-[120px]">
            Talk turkey.
            <br />
            Build bridges.
          </h1>
          <p className="mt-6 max-w-xl font-body text-base leading-relaxed text-ink-soft lg:text-lg">
            Practice political conversations with an AI partner who sees things differently.
            You&apos;re scored on how civil you are, not on whether you win.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button size="lg" onClick={() => switchMode("register")} className="shadow-lift">
              Get started
            </Button>
            <Button size="lg" variant="secondary" onClick={() => switchMode("login")}>
              I have an account
            </Button>
          </div>
        </section>

        {/* Growth line: the eight stages standing on one ground line */}
        <section aria-label="The eight turkey stages" className="border-b border-line">
          <div className="mx-auto w-full max-w-6xl overflow-x-auto px-5 sm:px-8">
            <ol className="flex min-w-max items-end gap-5 pt-6 sm:gap-8 lg:min-w-0 lg:justify-between lg:gap-0">
              {STAGES.map((stage) => (
                <li key={stage} className="flex flex-col items-center">
                  <FlatTurkey stage={stage} size={stageSize(stage)} animate={stage === 8} />
                  <span className="mt-2 pb-3 font-body text-xs font-semibold text-ink-muted">
                    {TURKEY_STAGE_LABELS[stage]}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* What you do here */}
        <section className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-12 sm:px-8 md:grid-cols-3 lg:py-16">
          {INTRO_POINTS.map((p) => (
            <div key={p.title}>
              <h2 className="font-display text-xl font-bold tracking-[-0.02em]">{p.title}</h2>
              <p className="mt-2 max-w-sm font-body text-sm leading-relaxed text-ink-soft">{p.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span className="font-body text-sm text-ink-muted">Gobbl. Civil discourse practice.</span>
          <button
            type="button"
            onClick={() => switchMode("register")}
            className="inline-flex items-center gap-1.5 self-start font-body text-sm font-semibold text-primary"
          >
            Start your first conversation
            <Icon name="chevron-right" size={14} strokeWidth={2} />
          </button>
        </div>
      </footer>
    </div>
  );
}
