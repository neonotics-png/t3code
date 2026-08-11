import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { ArrowUpIcon, ExternalLinkIcon, LoaderCircleIcon, MessagesSquareIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { newMessageId } from "~/lib/utils";
import { useThread } from "~/state/entities";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";

import ChatMarkdown from "./ChatMarkdown";
import { Button } from "./ui/button";
import { ScrollArea } from "./ui/scroll-area";
import { Textarea } from "./ui/textarea";

export function SideChatPanel(props: {
  environmentId: EnvironmentId;
  threadId: ThreadId;
  cwd: string | undefined;
  onOpenThread: () => void;
}) {
  const threadRef = useMemo(
    () => scopeThreadRef(props.environmentId, props.threadId),
    [props.environmentId, props.threadId],
  );
  const thread = useThread(threadRef);
  const startTurn = useAtomCommand(threadEnvironment.startTurn, { reportFailure: false });
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const scrollHostRef = useRef<HTMLDivElement | null>(null);
  const sessionBusy =
    thread?.session?.status === "starting" || thread?.session?.status === "running";
  const messages = thread?.messages ?? [];

  useEffect(() => {
    const viewport = scrollHostRef.current?.querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]',
    );
    if (!viewport) return;
    viewport.scrollTop = viewport.scrollHeight;
  }, [messages.length, sessionBusy]);

  const send = useCallback(async () => {
    const text = draft.trim();
    if (!thread || !text || sending || sessionBusy) return;
    setSending(true);
    setSendError(null);
    const createdAt = new Date().toISOString();
    const result = await startTurn({
      environmentId: props.environmentId,
      input: {
        threadId: props.threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text,
          attachments: [],
        },
        modelSelection: thread.modelSelection,
        runtimeMode: thread.runtimeMode,
        interactionMode: "default",
        createdAt,
      },
    });
    if (result._tag === "Success") {
      setDraft("");
    } else if (!isAtomCommandInterrupted(result)) {
      const error = squashAtomCommandFailure(result);
      setSendError(
        error instanceof Error ? error.message : "Could not send the side-chat message.",
      );
    }
    setSending(false);
  }, [draft, props.environmentId, props.threadId, sending, sessionBusy, startTurn, thread]);

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-background" data-side-chat-panel="true">
      <div className="flex items-start justify-between gap-3 border-b border-border/65 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-medium">
            <MessagesSquareIcon className="size-4 text-muted-foreground" />
            Side chat
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            This fork has the current context and won&apos;t steer the main thread.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 gap-1.5"
          onClick={props.onOpenThread}
        >
          <ExternalLinkIcon className="size-3.5" />
          Open thread
        </Button>
      </div>

      <ScrollArea ref={scrollHostRef} className="min-h-0 flex-1" scrollFade>
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-5">
          {!thread ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <LoaderCircleIcon className="size-4 animate-spin" />
              Forking conversation…
            </div>
          ) : null}
          {messages.map((message) =>
            message.role === "user" ? (
              <div key={message.id} className="flex justify-end">
                <div className="max-w-[88%] rounded-2xl bg-message px-3.5 py-2.5 text-message-foreground text-sm">
                  <ChatMarkdown
                    text={message.text}
                    cwd={props.cwd}
                    threadRef={threadRef}
                    lineBreaks
                    className="text-message-foreground"
                  />
                </div>
              </div>
            ) : (
              <div key={message.id} className="min-w-0 text-sm">
                <ChatMarkdown
                  text={message.text || (message.streaming ? "" : "(empty response)")}
                  cwd={props.cwd}
                  threadRef={threadRef}
                  isStreaming={message.streaming}
                />
              </div>
            ),
          )}
          {sessionBusy ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <LoaderCircleIcon className="size-3.5 animate-spin" />
              Thinking in side chat…
            </div>
          ) : null}
          {thread?.session?.lastError ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive text-xs">
              {thread.session.lastError}
            </p>
          ) : null}
        </div>
      </ScrollArea>

      <div className="border-t border-border/65 p-3">
        {sendError ? <p className="mb-2 text-destructive text-xs">{sendError}</p> : null}
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <Textarea
            size="sm"
            rows={1}
            value={draft}
            disabled={!thread || sending}
            placeholder={sessionBusy ? "Wait for this reply…" : "Ask a follow-up…"}
            onChange={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              void send();
            }}
          />
          <Button
            type="submit"
            size="icon"
            className="shrink-0 rounded-full"
            disabled={!thread || sending || sessionBusy || draft.trim().length === 0}
            aria-label="Send side-chat message"
          >
            {sending ? (
              <LoaderCircleIcon className="size-4 animate-spin" />
            ) : (
              <ArrowUpIcon className="size-4" />
            )}
          </Button>
        </form>
      </div>
    </section>
  );
}
