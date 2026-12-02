"use client";

import { useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { ACCOUNT_MISSING_CALLBACK_URL } from "@/lib/signOutReasons";
import { Button } from "@/components/ui/Button";
import {
  SURVEY_QUESTIONS,
  isAnswerValid,
  type SurveyAnswer,
  type SurveyQuestion,
} from "@/lib/survey/questions";
import { INTRO_POINTS } from "@/lib/onboarding/intro";

export default function OnboardingSurveyPage() {
  const { update } = useSession();
  const [step, setStep] = useState(0);
  const [responses, setResponses] = useState<Record<string, SurveyAnswer>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Steps run intro screens first (what Gobbl is), then the survey questions.
  const introPoint = step < INTRO_POINTS.length ? INTRO_POINTS[step] : null;
  const question = introPoint ? null : SURVEY_QUESTIONS[step - INTRO_POINTS.length];
  const totalSteps = INTRO_POINTS.length + SURVEY_QUESTIONS.length;
  const isLast = step === totalSteps - 1;
  const currentAnswer = question
    ? responses[question.key] ?? (question.type === "multi-choice" ? [] : "")
    : "";
  const canAdvance = question ? isAnswerValid(question, currentAnswer) : true;

  function setAnswer(value: SurveyAnswer) {
    if (!question) return;
    setResponses((prev) => ({ ...prev, [question.key]: value }));
  }

  async function handleNext() {
    if (!isLast) {
      setStep((s) => s + 1);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/onboarding/survey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ responses }),
      });
      if (res.status === 401 || res.status === 404) {
        // The session's user no longer exists; clear the cookie rather than show an error.
        await signOut({ callbackUrl: ACCOUNT_MISSING_CALLBACK_URL });
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not save survey");
        setSubmitting(false);
        return;
      }
      await update({ onboardingCompletedAt: data.onboardingCompletedAt });
      window.location.href = "/dashboard";
    } catch {
      setError("Network error");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg font-body">
      <div className="mx-auto w-full max-w-md flex-1 px-4 pb-8 pt-10 sm:pt-16">
        <header className="mb-6 text-center">
          <h1 className="font-display text-2xl font-bold text-ink">
            {introPoint ? "How Gobbl works" : "About you"}
          </h1>
          <p className="mt-1 text-sm text-ink-soft">
            {introPoint ? "Three things to know before you start." : "A few questions before you start."}
          </p>
        </header>

        <ProgressDots total={totalSteps} current={step} />

        {introPoint && (
          <div className="mt-8 min-h-[12rem] rounded-2xl border border-line bg-surface px-5 py-6">
            <h2 className="font-display text-xl font-bold text-ink">{introPoint.title}</h2>
            <p className="mt-2 text-base leading-relaxed text-ink-soft">{introPoint.body}</p>
          </div>
        )}

        {question && (
          <div className="mt-8">
            <h2 className="mb-4 font-display text-lg font-semibold text-ink">
              {question.prompt}
            </h2>
            <QuestionInput
              question={question}
              value={currentAnswer}
              onChange={setAnswer}
            />
          </div>
        )}

        {error && <p className="mt-4 text-sm text-plume-500">{error}</p>}
      </div>

      <div className="sticky bottom-0 border-t border-line bg-bg py-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        <div className="mx-auto flex w-full max-w-md justify-between gap-3 px-4">
          <Button
            variant="secondary"
            disabled={step === 0 || submitting}
            onClick={() => setStep((s) => s - 1)}
          >
            Back
          </Button>
          <Button disabled={!canAdvance || submitting} onClick={handleNext}>
            {submitting ? "Saving..." : isLast ? "Finish" : "Next"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ProgressDots({ total, current }: { total: number; current: number }) {
  return (
    <div className="flex justify-center gap-2">
      {Array.from({ length: total }).map((_, i) => (
        <span
          key={i}
          className={`h-2 w-2 rounded-full transition-colors ${
            i <= current ? "bg-primary" : "bg-line"
          }`}
        />
      ))}
    </div>
  );
}

const OPTION_CLASS = "rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition-colors";
const OPTION_SELECTED = "border-primary bg-primary-soft text-ink";
const OPTION_IDLE = "border-line bg-surface text-ink hover:border-ink-muted";

function QuestionInput({
  question,
  value,
  onChange,
}: {
  question: SurveyQuestion;
  value: SurveyAnswer;
  onChange: (v: SurveyAnswer) => void;
}) {
  if (question.type === "single-choice") {
    return (
      <div className="flex flex-col gap-2">
        {question.options.map((opt) => {
          const selected = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              data-track={`survey:${question.key}:${opt.value}`}
              onClick={() => onChange(opt.value)}
              className={`${OPTION_CLASS} ${selected ? OPTION_SELECTED : OPTION_IDLE}`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    );
  }
  if (question.type === "multi-choice") {
    return <MultiChoiceInput question={question} value={value} onChange={onChange} />;
  }
  const text = typeof value === "string" ? value : "";
  return (
    <div className="flex flex-col gap-1">
      <textarea
        value={text}
        onChange={(e) => onChange(e.target.value.slice(0, question.maxLength))}
        maxLength={question.maxLength}
        rows={3}
        className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink focus:border-primary focus:outline-none"
        placeholder="Type your answer…"
      />
      <span className="text-right text-xs text-ink-muted">
        {text.length}/{question.maxLength}
      </span>
    </div>
  );
}

function MultiChoiceInput({
  question,
  value,
  onChange,
}: {
  question: Extract<SurveyQuestion, { type: "multi-choice" }>;
  value: SurveyAnswer;
  onChange: (v: SurveyAnswer) => void;
}) {
  const [capHint, setCapHint] = useState(false);
  const picked = Array.isArray(value) ? value : [];
  const atCap = picked.length >= question.maxSelections;
  const capWord = question.maxSelections === 3 ? "three" : question.maxSelections;
  return (
    <div className="flex flex-col gap-2">
      {question.options.map((opt) => {
        const selected = picked.includes(opt.value);
        const blocked = !selected && atCap;
        return (
          <button
            key={opt.value}
            type="button"
            data-track={`survey:${question.key}:${opt.value}`}
            aria-pressed={selected}
            aria-disabled={blocked ? "true" : undefined}
            onClick={() => {
              if (blocked) {
                setCapHint(true);
                return;
              }
              setCapHint(false);
              onChange(selected ? picked.filter((v) => v !== opt.value) : [...picked, opt.value]);
            }}
            className={`${OPTION_CLASS} ${selected ? OPTION_SELECTED : OPTION_IDLE} ${blocked ? "opacity-40" : ""}`}
          >
            {opt.label}
          </button>
        );
      })}
      <div className="flex items-start justify-between gap-3">
        <span role="status" className="text-xs font-semibold text-primary">
          {capHint ? `You've picked ${capWord}. Unpick one to change.` : ""}
        </span>
        <span className="shrink-0 text-right text-xs text-ink-muted">
          {picked.length} of {question.maxSelections} selected
        </span>
      </div>
    </div>
  );
}
