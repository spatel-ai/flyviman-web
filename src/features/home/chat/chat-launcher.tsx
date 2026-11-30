"use client";

import { useMutation } from "@tanstack/react-query";
import { MessageCircle, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { apiFetch } from "@/lib/api/client";
import type { Schemas } from "@/lib/api/types";
import { siteSettings } from "@/lib/site-settings";
import { cn } from "@/lib/utils";

type Reply = Schemas["ChatReplyDto"];
type Action = Reply["actions"][number];

interface Turn {
  role: "user" | "assistant";
  text: string;
  actions?: Action[];
}

const MAX_LENGTH = 500;
const MAX_HISTORY = 6;

export const CHAT_COPY = {
  launcher: "Chat with us",
  title: "Ask Flyviman",
  greeting:
    "Hello. I can answer questions about charter, empty legs, cancellation terms and how to reach our team. I do not quote prices: search your trip to see an estimate.",
  suggestions: [
    "How does private charter pricing work?",
    "What are empty legs?",
    "What is the cancellation policy?",
    "How can I contact the team?",
  ],
  emergency: "Medical emergency? Call 112 now.",
  failure:
    "Sorry, I could not answer just now. You can still search or send an enquiry.",
  failureActions: [
    { kind: "SEARCH", label: "Search flights", path: "/search" },
    { kind: "ENQUIRY", label: "Send an enquiry", path: "/contact" },
  ] satisfies Action[],
} as const;

const CHIP =
  "inline-flex min-h-9 items-center rounded-pill border border-border bg-surface px-3 text-body-sm text-accent transition-colors duration-150 ease-standard hover:bg-border/60";

function ActionChip({ action }: { action: Action }) {
  // The API sends a path on this site; WhatsApp goes to the number the site
  // settings hold, when there is one.
  if (action.kind === "WHATSAPP" && siteSettings.whatsappHref) {
    return (
      <a
        href={siteSettings.whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className={CHIP}
      >
        {action.label}
      </a>
    );
  }
  return (
    <Link href={action.path} className={CHIP}>
      {action.label}
    </Link>
  );
}

/**
 * True once the hero film has left the screen. Below md the launcher waits
 * for it, so it never sits on the film (owner, 2026-11-30). With no hero on
 * the page there is nothing to wait for.
 */
function usePastHero(): boolean {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const track = document.querySelector(".hero-track");
    if (!track) {
      const frame = requestAnimationFrame(() => setPast(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(([entry]) =>
      setPast(!entry.isIntersecting),
    );
    observer.observe(track);
    return () => observer.disconnect();
  }, []);
  return past;
}

/**
 * The home page's assistant: a launcher and a panel. Nothing is stored; the
 * conversation lives in this component and ends with the page. It never
 * shows an amount: the API refuses any reply that has one.
 */
export function ChatLauncher() {
  const pastHero = usePastHero();
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);

  const ask = useMutation({
    mutationFn: ({ message, history }: { message: string; history: Turn[] }) =>
      apiFetch<Reply>("chat/messages", {
        method: "POST",
        body: {
          message,
          history: history.slice(-MAX_HISTORY).map(({ role, text }) => ({
            role,
            text: text.slice(0, MAX_LENGTH),
          })),
        },
      }),
    onSuccess: ({ data }) =>
      setTurns((all) => [
        ...all,
        { role: "assistant", text: data.text, actions: data.actions },
      ]),
    onError: () =>
      setTurns((all) => [
        ...all,
        {
          role: "assistant",
          text: CHAT_COPY.failure,
          actions: [...CHAT_COPY.failureActions],
        },
      ]),
  });

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [turns, ask.isPending]);

  function send(text: string) {
    const message = text.trim();
    if (!message || ask.isPending) return;
    const history = turns;
    setTurns([...history, { role: "user", text: message }]);
    setDraft("");
    ask.mutate({ message, history });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    send(draft);
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          data-testid="chat-launcher"
          className={cn(
            // Above the phone tab bar (h-14 plus its border and inset).
            "fixed right-4 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom)+1rem)] z-30 md:right-6 md:bottom-6",
            "items-center gap-2 rounded-pill bg-accent-fill px-5 py-3 text-body-sm font-medium text-accent-foreground shadow-lg",
            "transition-colors duration-150 ease-standard hover:bg-accent-fill-hover",
            pastHero ? "flex" : "hidden md:flex",
          )}
        >
          <MessageCircle aria-hidden="true" className="size-5" />
          {CHAT_COPY.launcher}
        </button>
      </SheetTrigger>
      <SheetContent
        title={CHAT_COPY.title}
        className="max-md:h-dvh max-md:max-h-none max-md:rounded-none"
      >
        <div
          ref={log}
          data-testid="chat-log"
          className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto"
        >
          <p className="rounded-xl bg-surface p-3 text-body-sm">
            {CHAT_COPY.greeting}
          </p>
          {turns.length === 0 ? (
            <div className="flex flex-wrap gap-2">
              {CHAT_COPY.suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className={CHIP}
                  onClick={() => send(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          ) : null}
          {turns.map((turn, index) => (
            <div
              key={index}
              className={cn(
                "flex flex-col gap-2",
                turn.role === "user" ? "items-end" : "items-start",
              )}
            >
              <p
                className={cn(
                  "max-w-[85%] rounded-xl p-3 text-body-sm whitespace-pre-line",
                  turn.role === "user"
                    ? "bg-accent-fill text-accent-foreground"
                    : "bg-surface",
                )}
              >
                {turn.text}
              </p>
              {turn.actions?.length ? (
                <div className="flex flex-wrap gap-2">
                  {turn.actions.map((action) => (
                    <ActionChip key={action.kind} action={action} />
                  ))}
                </div>
              ) : null}
            </div>
          ))}
          {ask.isPending ? (
            <p role="status" className="text-body-sm text-muted">
              Typing...
            </p>
          ) : null}
        </div>
        <p className="text-body-sm font-medium text-danger">
          <a href="tel:112" className="underline underline-offset-2">
            {CHAT_COPY.emergency}
          </a>
        </p>
        <form onSubmit={onSubmit} className="flex items-center gap-2">
          <input
            aria-label="Your message"
            value={draft}
            maxLength={MAX_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Ask a question"
            className="h-11 min-w-0 flex-1 rounded-pill border border-border bg-surface px-4 text-body focus-visible:outline-2 focus-visible:outline-accent"
          />
          <Button
            type="submit"
            aria-label="Send"
            disabled={ask.isPending || draft.trim() === ""}
            className="size-11 shrink-0 px-0"
          >
            <SendHorizontal aria-hidden="true" className="size-5" />
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
