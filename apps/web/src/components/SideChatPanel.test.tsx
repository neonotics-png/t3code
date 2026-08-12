import type { Dispatch, ReactElement, ReactNode, SetStateAction } from "react";
import { isValidElement } from "react";
import { AsyncResult } from "effect/unstable/reactivity";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { EnvironmentId, ThreadId, TurnId } from "@t3tools/contracts";

const commands = vi.hoisted(() => ({
  startTurn: Symbol("startTurn"),
  interruptTurn: Symbol("interruptTurn"),
  respondToApproval: Symbol("respondToApproval"),
  respondToUserInput: Symbol("respondToUserInput"),
}));

const testState = vi.hoisted(() => ({
  thread: null as unknown,
  startTurn: vi.fn(),
  interruptTurn: vi.fn(),
  respondToApproval: vi.fn(),
  respondToUserInput: vi.fn(),
}));

const hooks = vi.hoisted(() => {
  let cursor = 0;
  let slots: unknown[] = [];
  const nextIndex = () => cursor++;

  return {
    beginRender() {
      cursor = 0;
    },
    reset() {
      cursor = 0;
      slots = [];
    },
    useCallback<T>(callback: T): T {
      nextIndex();
      return callback;
    },
    useEffect() {
      nextIndex();
    },
    useMemo<T>(factory: () => T): T {
      nextIndex();
      return factory();
    },
    useMemoCache(size: number): unknown[] {
      const index = nextIndex();
      if (!slots[index]) {
        slots[index] = Array.from({ length: size }, () => Symbol.for("react.memo_cache_sentinel"));
      }
      return slots[index] as unknown[];
    },
    useRef<T>(initialValue: T): { current: T } {
      const index = nextIndex();
      if (!slots[index]) slots[index] = { current: initialValue };
      return slots[index] as { current: T };
    },
    useState<T>(initialValue: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
      const index = nextIndex();
      if (index >= slots.length) {
        slots[index] =
          typeof initialValue === "function" ? (initialValue as () => T)() : initialValue;
      }
      const setValue: Dispatch<SetStateAction<T>> = (nextValue) => {
        const previous = slots[index] as T;
        slots[index] =
          typeof nextValue === "function" ? (nextValue as (value: T) => T)(previous) : nextValue;
      };
      return [slots[index] as T, setValue];
    },
  };
});

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useCallback: hooks.useCallback,
    useEffect: hooks.useEffect,
    useMemo: hooks.useMemo,
    useRef: hooks.useRef,
    useState: hooks.useState,
  };
});

vi.mock("react/compiler-runtime", () => ({ c: hooks.useMemoCache }));

vi.mock("~/state/entities", () => ({ useThread: () => testState.thread }));

vi.mock("~/state/threads", () => ({ threadEnvironment: commands }));

vi.mock("~/state/use-atom-command", () => ({
  useAtomCommand: (command: symbol) => {
    if (command === commands.respondToApproval) return testState.respondToApproval;
    if (command === commands.respondToUserInput) return testState.respondToUserInput;
    if (command === commands.interruptTurn) return testState.interruptTurn;
    return testState.startTurn;
  },
}));

vi.mock("./ChatMarkdown", () => ({ default: () => null }));

import { ComposerPendingApprovalActions } from "./chat/ComposerPendingApprovalActions";
import { ComposerPendingApprovalPanel } from "./chat/ComposerPendingApprovalPanel";
import { ComposerPendingUserInputPanel } from "./chat/ComposerPendingUserInputPanel";
import { SideChatPanel } from "./SideChatPanel";
import { Button } from "./ui/button";

type ElementWithChildren = ReactElement<{ children?: ReactNode }>;

function findElement<P>(node: ReactNode, type: ReactElement<P>["type"]): ReactElement<P> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const match = findElement<P>(child, type);
      if (match) return match;
    }
    return null;
  }
  if (!isValidElement(node)) return null;
  if (node.type === type) return node as ReactElement<P>;
  return findElement<P>((node as ElementWithChildren).props.children, type);
}

function findElementWhere<P>(
  node: ReactNode,
  type: ReactElement<P>["type"],
  predicate: (props: P) => boolean,
): ReactElement<P> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const match = findElementWhere(child, type, predicate);
      if (match) return match;
    }
    return null;
  }
  if (!isValidElement(node)) return null;
  if (node.type === type && predicate((node as ReactElement<P>).props)) {
    return node as ReactElement<P>;
  }
  return findElementWhere((node as ElementWithChildren).props.children, type, predicate);
}

function activity(kind: string, payload: Record<string, unknown>) {
  return {
    id: `${kind}-1`,
    createdAt: "2026-08-11T12:00:00.000Z",
    kind,
    summary: kind,
    tone: kind === "approval.requested" ? "approval" : "info",
    payload,
  };
}

function renderPanel(onOpenThread = vi.fn()): ReactElement {
  hooks.beginRender();
  return SideChatPanel({
    environmentId: EnvironmentId.make("environment-1"),
    threadId: ThreadId.make("side-child-1"),
    cwd: undefined,
    onOpenThread,
  });
}

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe("SideChatPanel provider requests", () => {
  beforeEach(() => {
    hooks.reset();
    testState.startTurn.mockReset();
    testState.interruptTurn.mockReset();
    testState.respondToApproval.mockReset();
    testState.respondToUserInput.mockReset();
    testState.respondToApproval.mockResolvedValue(AsyncResult.success({}));
    testState.respondToUserInput.mockResolvedValue(AsyncResult.success({}));
    testState.interruptTurn.mockResolvedValue(AsyncResult.success({}));
  });

  it("opens the child as a normal thread from the persistent panel", () => {
    testState.thread = {
      messages: [],
      activities: [],
      session: { status: "ready" },
    };
    const onOpenThread = vi.fn();

    const openThread = findElementWhere<React.ComponentProps<typeof Button>>(
      renderPanel(onOpenThread),
      Button,
      (props) =>
        props.children === "Open thread" ||
        (Array.isArray(props.children) && props.children.includes("Open thread")),
    );
    expect(openThread).not.toBeNull();
    openThread?.props.onClick?.({} as never);

    expect(onOpenThread).toHaveBeenCalledOnce();
  });

  it("interrupts the running child turn without leaving the panel", async () => {
    testState.thread = {
      messages: [],
      activities: [],
      session: {
        status: "running",
        activeTurnId: TurnId.make("side-turn-1"),
      },
    };

    const stop = findElementWhere<React.ComponentProps<typeof Button>>(
      renderPanel(),
      Button,
      (props) => props["aria-label"] === "Stop generation",
    );
    expect(stop).not.toBeNull();
    stop?.props.onClick?.({} as never);
    await flushPromises();

    expect(testState.interruptTurn).toHaveBeenCalledWith({
      environmentId: "environment-1",
      input: {
        threadId: "side-child-1",
        turnId: "side-turn-1",
      },
    });
  });

  it("renders and answers child-thread approvals in the panel", async () => {
    testState.thread = {
      messages: [],
      activities: [
        activity("approval.requested", {
          requestId: "approval-1",
          requestKind: "command",
          detail: "vp test run focused.test.ts",
        }),
      ],
      session: { status: "running" },
    };

    const panel = renderPanel();
    const details = findElement<React.ComponentProps<typeof ComposerPendingApprovalPanel>>(
      panel,
      ComposerPendingApprovalPanel,
    );
    const actions = findElement<React.ComponentProps<typeof ComposerPendingApprovalActions>>(
      panel,
      ComposerPendingApprovalActions,
    );

    expect(details?.props.approval.detail).toBe("vp test run focused.test.ts");
    await actions?.props.onRespondToApproval(actions.props.requestId, "accept");

    expect(testState.respondToApproval).toHaveBeenCalledWith({
      environmentId: "environment-1",
      input: {
        threadId: "side-child-1",
        requestId: "approval-1",
        decision: "accept",
      },
    });
  });

  it("renders and submits child-thread user input in the panel", async () => {
    testState.thread = {
      messages: [],
      activities: [
        activity("user-input.requested", {
          requestId: "input-1",
          questions: [
            {
              id: "approach",
              header: "Approach",
              question: "Which approach should be used?",
              options: [{ label: "Focused", description: "Keep the change narrow" }],
              multiSelect: false,
            },
          ],
        }),
      ],
      session: { status: "running" },
    };

    const initialControls = findElement<React.ComponentProps<typeof ComposerPendingUserInputPanel>>(
      renderPanel(),
      ComposerPendingUserInputPanel,
    );
    initialControls?.props.onToggleOption("approach", "Focused");

    const selectedControls = findElement<
      React.ComponentProps<typeof ComposerPendingUserInputPanel>
    >(renderPanel(), ComposerPendingUserInputPanel);
    selectedControls?.props.onAdvance();
    await flushPromises();

    expect(testState.respondToUserInput).toHaveBeenCalledWith({
      environmentId: "environment-1",
      input: {
        threadId: "side-child-1",
        requestId: "input-1",
        answers: { approach: "Focused" },
      },
    });
  });
});
