"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../ui/Button";
import { MessageBubble } from "./MessageBubble";
import { Icon } from "../ui/Icon";
import { FlatTurkey } from "../gamification/FlatTurkey";
import { AutoGrowTextarea } from "../ui/AutoGrowTextarea";
import { MAX_MESSAGE_CHARS } from "@/lib/chatLimits";
import type { EquippedCosmetics } from "@/lib/shop";

export interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  civilityScore?: number | null;
  /** The scorer's one-sentence reason for the civility score. */
  feedback?: string | null;
}

export interface FinishResult {
  overallScore: number;
  dimensions: Record<string, number> | null;
  /** The holistic scorer's summary; null when scoring fell back to per-message averages. */
  feedback?: string | null;
  xp: { base: number; difficultyBonus: number; dailyBonus: number; streakMultiplier: number; total: number };
  feathers: { base: number; difficultyBonus: number; dailyBonus: number; total: number };
  previousLevel: number;
  newLevel: number;
  newBadges: string[];
  streak: number;
  equippedCosmetics?: EquippedCosmetics;
}

interface ChatInterfaceProps {
  debateId: string;
  initialMessages: ChatMsg[];
  maxTurns: number;
  onFinish: (result: FinishResult) => void;
  /** Called whenever the message list changes (e.g. so a module addon can see the conversation). */
  onMessagesChange?: (messages: ChatMsg[]) => void;
}


/**
 * Debate arena interface — Harvest direction.
 *
 * Top region (provided by parent page): app-bar-style header with the partner's
 * politics + difficulty + live civility meter.
 *
 * This component owns:
 *  - Scroll region of MessageBubbles
 *  - Typing indicator (3 dots, no emoji), shown only while the partner is replying
 *  - "Wrapping up" overlay while the conversation is being scored
 *  - Rounded-pill text input with an ink "send" button
 */
export function ChatInterface({ debateId, initialMessages, maxTurns, onFinish, onMessagesChange }: ChatInterfaceProps) {
  const [messages, setMessages] = useState<ChatMsg[]>(initialMessages);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  // Wrap-up is a separate state from `loading` so the typing dots never show for it.
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const initialUserTurns = initialMessages.filter((m) => m.role === "user").length;
  const [turnNumber, setTurnNumber] = useState(initialUserTurns);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastBubbleRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef(initialMessages.length);
  const mountedRef = useRef(false);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior });
  }, []);

  useEffect(() => {
    const grew = messages.length > prevCountRef.current;
    prevCountRef.current = messages.length;
    const isInitial = !mountedRef.current;
    mountedRef.current = true;
    const el = lastBubbleRef.current;
    const region = scrollRef.current;
    // A new partner reply can be long: show its start, not just its end.
    if (grew && !isInitial && messages[messages.length - 1]?.role === "assistant" && el && region) {
      region.scrollTo({ top: Math.max(0, el.offsetTop - 12), behavior: "smooth" });
      return;
    }
    scrollToBottom();
  }, [messages, loading, scrollToBottom]);

  // When the on-screen keyboard opens the scroll region gets shorter; keep the newest
  // message in view instead of leaving the user looking at the middle of the thread.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => scrollToBottom("auto");
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, [scrollToBottom]);

  useEffect(() => {
    onMessagesChange?.(messages);
  }, [messages, onMessagesChange]);

  const sendMessage = async (finish = false) => {
    if (!input.trim() && !finish) return;
    const userMsg = input.trim();
    setInput("");
    setLoading(true);
    if (userMsg) setMessages((prev) => [...prev, { role: "user", content: userMsg }]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ debateId, message: userMsg, finish }),
      });
      const data = await res.json();
      if (data.finished) { onFinish(data); return; }
      setMessages((prev) => {
        const updated = [...prev];
        if (updated.length && updated[updated.length - 1].role === "user") {
          updated[updated.length - 1].civilityScore = data.civility?.overall;
          updated[updated.length - 1].feedback = data.civility?.feedback ?? null;
        }
        updated.push({
          role: "assistant",
          content: data.aiResponse,
          civilityScore: data.aiCivility?.overall,
        });
        return updated;
      });
      setTurnNumber(data.turnNumber);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Oops, something ruffled my feathers. Let's try that again!" },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleFinish = async () => {
    setFinishing(true);
    setFinishError(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ debateId, message: "", finish: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.finished) {
        // Stay in the "wrapping up" state: the parent swaps this view for the results.
        onFinish(data);
        return;
      }
      setFinishError(data.error || "We couldn't wrap that up. Give it another try.");
    } catch {
      setFinishError("Couldn't reach the server. Check your connection and try again.");
    }
    setFinishing(false);
  };

  const atMaxTurns = turnNumber >= maxTurns;
  const busy = loading || finishing;

  return (
    <div className="relative flex h-full flex-col">
      {(finishing || finishError) && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-bg/85 px-6 text-center backdrop-blur-sm"
        >
          {finishError ? (
            <>
              <FlatTurkey stage={1} size="md" />
              <p className="font-body text-sm text-ink-soft">{finishError}</p>
              <div className="flex gap-2">
                <Button size="sm" onClick={handleFinish}>Try again</Button>
                <Button size="sm" variant="ghost" onClick={() => setFinishError(null)}>Back to the chat</Button>
              </div>
            </>
          ) : (
            <>
              <FlatTurkey stage={3} size="md" animate />
              <p className="font-display text-lg font-bold tracking-[-0.02em]">Wrapping up…</p>
              <p className="font-body text-sm text-ink-soft">Scoring your conversation and counting feathers.</p>
            </>
          )}
        </div>
      )}

      {/* Turn progress bar */}
      <div className="border-b border-line px-4 py-2 sm:px-8">
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-muted">
          Message {Math.min(turnNumber + 1, maxTurns)} of {maxTurns}
        </span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg">
          <div
            className="h-full rounded-full bg-gradient-to-r from-primary to-ochre transition-[width] duration-500"
            style={{ width: `${(turnNumber / maxTurns) * 100}%` }}
          />
        </div>
        {turnNumber >= 2 && (
          <Button variant="outline" size="sm" onClick={handleFinish} disabled={busy}>
            Wrap up
          </Button>
        )}
      </div>
      </div>

      {/* Scroll region */}
      <div ref={scrollRef} className="relative flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-8">
        <div className="mx-auto max-w-3xl space-y-3.5">
        {messages.map((m, i) => (
          <div key={i} ref={i === messages.length - 1 ? lastBubbleRef : undefined}>
            <MessageBubble
              role={m.role}
              content={m.content}
              civilityScore={m.civilityScore}
              feedback={m.feedback}
            />
          </div>
        ))}
        {loading && (
          <div className="flex gap-2">
            <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft">
              <Icon name="feather" size={14} />
            </div>
            <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-muted" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-muted opacity-60" style={{ animationDelay: "150ms" }} />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-muted opacity-30" style={{ animationDelay: "300ms" }} />
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Input region */}
      <div className="border-t border-line bg-bg px-3.5 py-2.5 pb-[max(env(safe-area-inset-bottom),1rem)] sm:px-8">
        <div className="mx-auto max-w-3xl">
        {atMaxTurns ? (
          <div className="text-center">
            <p className="mb-3 font-body text-sm text-ink-soft">
              All rounds complete. Let&apos;s see how you did.
            </p>
            <Button onClick={handleFinish} disabled={busy}>
              See results
            </Button>
          </div>
        ) : (
          <>
          {turnNumber === 0 && (
            <p className="mb-2 font-body text-xs text-ink-soft">
              Up to {maxTurns} messages. Wrap up whenever you&apos;re done.
            </p>
          )}
          <div className="relative">
          <form
            onSubmit={(e) => { e.preventDefault(); void sendMessage(); }}
            className="flex items-end gap-2 rounded-2xl border border-line bg-surface py-1.5 pl-4 pr-1.5 focus-within:border-primary"
          >
            <div className="flex min-w-0 flex-1 flex-col">
              <AutoGrowTextarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_MESSAGE_CHARS))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (input.trim() && !busy) void sendMessage();
                  }
                }}
                // The keyboard slides in after focus; re-check the scroll once it has settled.
                onFocus={() => window.setTimeout(() => scrollToBottom("auto"), 350)}
                placeholder="Your reply…"
                aria-label="Your message"
                disabled={busy}
                // 16px on phones: anything smaller makes iOS zoom the page when the field is focused.
                className="min-h-[28px] w-full bg-transparent py-2 font-body text-base text-ink placeholder:text-ink-muted focus:outline-none sm:text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-bg transition-opacity disabled:opacity-30"
              aria-label="Send"
            >
              <Icon name="arrow-right" size={16} strokeWidth={2} />
            </button>
          </form>
          {/* Floats in the padding under the box: takes no room, so nothing moves when it appears. */}
          <p className="pointer-events-none absolute right-2 top-full mt-0.5 font-mono text-xs leading-none">
            {input.length >= MAX_MESSAGE_CHARS ? (
              <span role="status" className="text-plume-500">
                {input.length}/{MAX_MESSAGE_CHARS} · Limit reached
              </span>
            ) : input.length > 0 ? (
              <span className="text-ink-muted">{input.length}/{MAX_MESSAGE_CHARS}</span>
            ) : null}
          </p>
          </div>
          </>
        )}
        </div>
      </div>
    </div>
  );
}
