import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type {
  ApprovalRequestId,
  EnvironmentId,
  ProviderApprovalDecision,
  ThreadId,
} from "@t3tools/contracts";
import {
  ArrowUpIcon,
  ExternalLinkIcon,
  LoaderCircleIcon,
  MessagesSquareIcon,
  SquareIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { newMessageId } from "~/lib/utils";
import { useThread } from "~/state/entities";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import {
  buildPendingUserInputAnswers,
  derivePendingUserInputProgress,
  setPendingUserInputCustomAnswer,
  togglePendingUserInputOptionSelection,
  type PendingUserInputDraftAnswer,
} from "../pendingUserInput";
import { derivePendingApprovals, derivePendingUserInputs } from "../session-logic";

import ChatMarkdown from "./ChatMarkdown";
import { buildThreadTurnInterruptInput } from "./ChatView.logic";
import { ComposerPendingApprovalActions } from "./chat/ComposerPendingApprovalActions";
import { ComposerPendingApprovalPanel } from "./chat/ComposerPendingApprovalPanel";
import { ComposerPendingUserInputPanel } from "./chat/ComposerPendingUserInputPanel";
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
  const interruptTurn = useAtomCommand(threadEnvironment.interruptTurn, { reportFailure: false });
  const respondToApproval = useAtomCommand(threadEnvironment.respondToApproval, {
    reportFailure: false,
  });
  const respondToUserInput = useAtomCommand(threadEnvironment.respondToUserInput, {
    reportFailure: false,
  });
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [interrupting, setInterrupting] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [respondingApprovalIds, setRespondingApprovalIds] = useState<ApprovalRequestId[]>([]);
  const [respondingUserInputIds, setRespondingUserInputIds] = useState<ApprovalRequestId[]>([]);
  const [userInputAnswersByRequestId, setUserInputAnswersByRequestId] = useState<
    Record<string, Record<string, PendingUserInputDraftAnswer>>
  >({});
  const [userInputQuestionIndexByRequestId, setUserInputQuestionIndexByRequestId] = useState<
    Record<string, number>
  >({});
  const scrollHostRef = useRef<HTMLDivElement | null>(null);
  const sessionBusy =
    thread?.session?.status === "starting" || thread?.session?.status === "running";
  const sessionRunning = thread?.session?.status === "running";
  const messages = thread?.messages ?? [];
  const activities = thread?.activities ?? [];
  const pendingApprovals = useMemo(() => derivePendingApprovals(activities), [activities]);
  const pendingUserInputs = useMemo(() => derivePendingUserInputs(activities), [activities]);
  const activePendingApproval = pendingApprovals[0] ?? null;
  const activePendingUserInput = pendingUserInputs[0] ?? null;
  const activePendingDraftAnswers = activePendingUserInput
    ? (userInputAnswersByRequestId[activePendingUserInput.requestId] ?? {})
    : {};
  const activePendingQuestionIndex = activePendingUserInput
    ? (userInputQuestionIndexByRequestId[activePendingUserInput.requestId] ?? 0)
    : 0;
  const activePendingProgress = useMemo(
    () =>
      activePendingUserInput
        ? derivePendingUserInputProgress(
            activePendingUserInput.questions,
            activePendingDraftAnswers,
            activePendingQuestionIndex,
          )
        : null,
    [activePendingDraftAnswers, activePendingQuestionIndex, activePendingUserInput],
  );
  const activePendingResolvedAnswers = useMemo(
    () =>
      activePendingUserInput
        ? buildPendingUserInputAnswers(activePendingUserInput.questions, activePendingDraftAnswers)
        : null,
    [activePendingDraftAnswers, activePendingUserInput],
  );
  const activePendingIsResponding = activePendingUserInput
    ? respondingUserInputIds.includes(activePendingUserInput.requestId)
    : false;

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

  const onInterrupt = useCallback(async () => {
    if (!thread || !sessionRunning || interrupting) return;
    setInterrupting(true);
    setSendError(null);
    const result = await interruptTurn({
      environmentId: props.environmentId,
      input: buildThreadTurnInterruptInput({ id: props.threadId, session: thread.session }),
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const error = squashAtomCommandFailure(result);
      setSendError(error instanceof Error ? error.message : "Failed to interrupt the side turn.");
    }
    setInterrupting(false);
  }, [interruptTurn, interrupting, props.environmentId, props.threadId, sessionRunning, thread]);

  const onRespondToApproval = useCallback(
    async (requestId: ApprovalRequestId, decision: ProviderApprovalDecision) => {
      setRespondingApprovalIds((existing) =>
        existing.includes(requestId) ? existing : [...existing, requestId],
      );
      setSendError(null);
      const result = await respondToApproval({
        environmentId: props.environmentId,
        input: { threadId: props.threadId, requestId, decision },
      });
      if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
        const error = squashAtomCommandFailure(result);
        setSendError(
          error instanceof Error ? error.message : "Failed to submit approval decision.",
        );
      }
      setRespondingApprovalIds((existing) => existing.filter((id) => id !== requestId));
      return result;
    },
    [props.environmentId, props.threadId, respondToApproval],
  );

  const onRespondToUserInput = useCallback(
    async (requestId: ApprovalRequestId, answers: Record<string, unknown>) => {
      setRespondingUserInputIds((existing) =>
        existing.includes(requestId) ? existing : [...existing, requestId],
      );
      setSendError(null);
      const result = await respondToUserInput({
        environmentId: props.environmentId,
        input: { threadId: props.threadId, requestId, answers },
      });
      if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
        const error = squashAtomCommandFailure(result);
        setSendError(error instanceof Error ? error.message : "Failed to submit user input.");
      }
      setRespondingUserInputIds((existing) => existing.filter((id) => id !== requestId));
      return result;
    },
    [props.environmentId, props.threadId, respondToUserInput],
  );

  const onTogglePendingUserInputOption = useCallback(
    (questionId: string, optionLabel: string) => {
      if (!activePendingUserInput) return;
      const question = activePendingUserInput.questions.find((entry) => entry.id === questionId);
      if (!question) return;
      setUserInputAnswersByRequestId((existing) => ({
        ...existing,
        [activePendingUserInput.requestId]: {
          ...existing[activePendingUserInput.requestId],
          [questionId]: togglePendingUserInputOptionSelection(
            question,
            existing[activePendingUserInput.requestId]?.[questionId],
            optionLabel,
          ),
        },
      }));
    },
    [activePendingUserInput],
  );

  const onChangePendingUserInputAnswer = useCallback(
    (value: string) => {
      if (!activePendingUserInput || !activePendingProgress?.activeQuestion) return;
      const questionId = activePendingProgress.activeQuestion.id;
      setUserInputAnswersByRequestId((existing) => ({
        ...existing,
        [activePendingUserInput.requestId]: {
          ...existing[activePendingUserInput.requestId],
          [questionId]: setPendingUserInputCustomAnswer(
            existing[activePendingUserInput.requestId]?.[questionId],
            value,
          ),
        },
      }));
    },
    [activePendingProgress?.activeQuestion, activePendingUserInput],
  );

  const onAdvancePendingUserInput = useCallback(() => {
    if (!activePendingUserInput || !activePendingProgress) return;
    if (activePendingProgress.isLastQuestion) {
      if (activePendingResolvedAnswers) {
        void onRespondToUserInput(activePendingUserInput.requestId, activePendingResolvedAnswers);
      }
      return;
    }
    setUserInputQuestionIndexByRequestId((existing) => ({
      ...existing,
      [activePendingUserInput.requestId]: activePendingProgress.questionIndex + 1,
    }));
  }, [
    activePendingProgress,
    activePendingResolvedAnswers,
    activePendingUserInput,
    onRespondToUserInput,
  ]);

  const onPreviousPendingUserInput = useCallback(() => {
    if (!activePendingUserInput || !activePendingProgress) return;
    setUserInputQuestionIndexByRequestId((existing) => ({
      ...existing,
      [activePendingUserInput.requestId]: Math.max(activePendingProgress.questionIndex - 1, 0),
    }));
  }, [activePendingProgress, activePendingUserInput]);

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
              {activePendingApproval || activePendingUserInput
                ? "Waiting for your response…"
                : "Thinking in side chat…"}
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
        {sessionRunning ? (
          <div className="mb-2 flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="destructive-outline"
              className="gap-1.5"
              disabled={interrupting}
              onClick={() => void onInterrupt()}
              aria-label="Stop generation"
            >
              {interrupting ? (
                <LoaderCircleIcon className="size-3.5 animate-spin" />
              ) : (
                <SquareIcon className="size-3 fill-current" />
              )}
              Stop
            </Button>
          </div>
        ) : null}
        {activePendingApproval ? (
          <div className="overflow-hidden rounded-xl border border-border/65 bg-muted/20">
            <ComposerPendingApprovalPanel
              approval={activePendingApproval}
              pendingCount={pendingApprovals.length}
            />
            <div className="flex flex-wrap items-center justify-end gap-2 px-3 pb-3">
              <ComposerPendingApprovalActions
                requestId={activePendingApproval.requestId}
                isResponding={respondingApprovalIds.includes(activePendingApproval.requestId)}
                onRespondToApproval={onRespondToApproval}
              />
            </div>
          </div>
        ) : activePendingUserInput && activePendingProgress ? (
          <div className="overflow-hidden rounded-xl border border-border/65 bg-muted/20">
            <ComposerPendingUserInputPanel
              pendingUserInputs={pendingUserInputs}
              respondingRequestIds={respondingUserInputIds}
              answers={activePendingDraftAnswers}
              questionIndex={activePendingQuestionIndex}
              onToggleOption={onTogglePendingUserInputOption}
              onAdvance={onAdvancePendingUserInput}
            />
            <form
              className="space-y-2 border-t border-border/65 p-3"
              onSubmit={(event) => {
                event.preventDefault();
                onAdvancePendingUserInput();
              }}
            >
              <Textarea
                size="sm"
                rows={1}
                value={activePendingProgress.customAnswer}
                disabled={activePendingIsResponding}
                placeholder="Type another answer…"
                aria-label="Side-chat request answer"
                onChange={(event) => onChangePendingUserInputAnswer(event.currentTarget.value)}
              />
              <div className="flex items-center justify-end gap-2">
                {activePendingProgress.questionIndex > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={activePendingIsResponding}
                    onClick={onPreviousPendingUserInput}
                  >
                    Back
                  </Button>
                ) : null}
                <Button
                  type="submit"
                  size="sm"
                  disabled={!activePendingProgress.activeAnswer || activePendingIsResponding}
                >
                  {activePendingProgress.isLastQuestion ? "Submit answer" : "Next"}
                </Button>
              </div>
            </form>
          </div>
        ) : (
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
                if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing)
                  return;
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
        )}
      </div>
    </section>
  );
}
