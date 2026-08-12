import {
  CommandId,
  DEFAULT_PROVIDER_INTERACTION_MODE,
  EventId,
  MessageId,
  ProjectId,
  ThreadId,
  type OrchestrationCommand,
  type OrchestrationEvent,
  ProviderInstanceId,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";

import { decideOrchestrationCommand } from "./decider.ts";
import { createEmptyReadModel, projectEvent } from "./projector.ts";

const asCommandId = (value: string): CommandId => CommandId.make(value);
const asEventId = (value: string): EventId => EventId.make(value);
const asProjectId = (value: string): ProjectId => ProjectId.make(value);
const asThreadId = (value: string): ThreadId => ThreadId.make(value);

const seedReadModel = Effect.gen(function* () {
  const now = "2026-01-01T00:00:00.000Z";
  const initial = createEmptyReadModel(now);
  const withProject = yield* projectEvent(initial, {
    sequence: 1,
    eventId: asEventId("evt-project-create"),
    aggregateKind: "project",
    aggregateId: asProjectId("project-delete"),
    type: "project.created",
    occurredAt: now,
    commandId: asCommandId("cmd-project-create"),
    causationEventId: null,
    correlationId: asCommandId("cmd-project-create"),
    metadata: {},
    payload: {
      projectId: asProjectId("project-delete"),
      title: "Project Delete",
      workspaceRoot: "/tmp/project-delete",
      defaultModelSelection: null,
      scripts: [],
      createdAt: now,
      updatedAt: now,
    },
  });

  const withFirstThread = yield* projectEvent(withProject, {
    sequence: 2,
    eventId: asEventId("evt-thread-create-1"),
    aggregateKind: "thread",
    aggregateId: asThreadId("thread-delete-1"),
    type: "thread.created",
    occurredAt: now,
    commandId: asCommandId("cmd-thread-create-1"),
    causationEventId: null,
    correlationId: asCommandId("cmd-thread-create-1"),
    metadata: {},
    payload: {
      threadId: asThreadId("thread-delete-1"),
      projectId: asProjectId("project-delete"),
      title: "Thread Delete 1",
      modelSelection: {
        instanceId: ProviderInstanceId.make("codex"),
        model: "gpt-5-codex",
      },
      interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
      runtimeMode: "approval-required",
      branch: null,
      worktreePath: null,
      createdAt: now,
      updatedAt: now,
    },
  });

  return yield* projectEvent(withFirstThread, {
    sequence: 3,
    eventId: asEventId("evt-thread-create-2"),
    aggregateKind: "thread",
    aggregateId: asThreadId("thread-delete-2"),
    type: "thread.created",
    occurredAt: now,
    commandId: asCommandId("cmd-thread-create-2"),
    causationEventId: null,
    correlationId: asCommandId("cmd-thread-create-2"),
    metadata: {},
    payload: {
      threadId: asThreadId("thread-delete-2"),
      projectId: asProjectId("project-delete"),
      title: "Thread Delete 2",
      modelSelection: {
        instanceId: ProviderInstanceId.make("codex"),
        model: "gpt-5-codex",
      },
      interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
      runtimeMode: "approval-required",
      branch: null,
      worktreePath: null,
      createdAt: now,
      updatedAt: now,
    },
  });
});

type PlannedEvent = Omit<OrchestrationEvent, "sequence">;

function normalizeDeleteEvent(event: PlannedEvent | ReadonlyArray<PlannedEvent>) {
  const events = Array.isArray(event) ? event : [event];
  return events.map((entry) => {
    switch (entry.type) {
      case "thread.deleted":
        return {
          type: entry.type,
          aggregateKind: entry.aggregateKind,
          aggregateId: entry.aggregateId,
          commandId: entry.commandId,
          correlationId: entry.correlationId,
          payload: {
            threadId: entry.payload.threadId,
          },
        };
      case "project.deleted":
        return {
          type: entry.type,
          aggregateKind: entry.aggregateKind,
          aggregateId: entry.aggregateId,
          commandId: entry.commandId,
          correlationId: entry.correlationId,
          payload: {
            projectId: entry.payload.projectId,
          },
        };
      default:
        return entry;
    }
  });
}

it.layer(NodeServices.layer)("decider deletion flows", (it) => {
  it.effect("rejects deleting a non-empty project without force", () =>
    Effect.gen(function* () {
      const readModel = yield* seedReadModel;
      const error = yield* Effect.flip(
        decideOrchestrationCommand({
          command: {
            type: "project.delete",
            commandId: asCommandId("cmd-project-delete-no-force"),
            projectId: asProjectId("project-delete"),
          },
          readModel,
        }),
      );
      expect(error.message).toContain("cannot be deleted without force=true");
    }),
  );

  it.effect("reuses thread.delete semantics when force-deleting a non-empty project", () =>
    Effect.gen(function* () {
      const readModel = yield* seedReadModel;
      const projectDeleteCommand: Extract<OrchestrationCommand, { type: "project.delete" }> = {
        type: "project.delete",
        commandId: asCommandId("cmd-project-delete-force"),
        projectId: asProjectId("project-delete"),
        force: true,
      };

      const forcedResult = yield* decideOrchestrationCommand({
        command: projectDeleteCommand,
        readModel,
      });
      const forcedEvents = Array.isArray(forcedResult) ? forcedResult : [forcedResult];

      expect(forcedEvents.map((event) => event.type)).toEqual([
        "thread.deleted",
        "thread.deleted",
        "project.deleted",
      ]);

      let sequentialReadModel = readModel;
      let nextSequence = readModel.snapshotSequence;
      const sequentialEvents: PlannedEvent[] = [];
      for (const nextCommand of [
        {
          type: "thread.delete",
          commandId: projectDeleteCommand.commandId,
          threadId: asThreadId("thread-delete-1"),
        },
        {
          type: "thread.delete",
          commandId: projectDeleteCommand.commandId,
          threadId: asThreadId("thread-delete-2"),
        },
        {
          type: "project.delete",
          commandId: projectDeleteCommand.commandId,
          projectId: asProjectId("project-delete"),
        },
      ] satisfies ReadonlyArray<OrchestrationCommand>) {
        const decided = yield* decideOrchestrationCommand({
          command: nextCommand,
          readModel: sequentialReadModel,
        });
        const nextEvents = Array.isArray(decided) ? decided : [decided];
        sequentialEvents.push(...nextEvents);
        for (const nextEvent of nextEvents) {
          nextSequence += 1;
          sequentialReadModel = yield* projectEvent(sequentialReadModel, {
            ...nextEvent,
            sequence: nextSequence,
          });
        }
      }

      expect(normalizeDeleteEvent(forcedResult)).toEqual(normalizeDeleteEvent(sequentialEvents));
    }),
  );

  it.effect("validates side chat parents and their initial fork source", () =>
    Effect.gen(function* () {
      const baseReadModel = yield* seedReadModel;
      const parent = baseReadModel.threads[0]!;
      const sibling = baseReadModel.threads[1]!;
      const createSideChat = (
        parentThreadId: ThreadId,
      ): Extract<OrchestrationCommand, { type: "thread.create" }> => ({
        type: "thread.create",
        commandId: asCommandId(`cmd-create-${parentThreadId}`),
        threadId: asThreadId(`side-${parentThreadId}`),
        projectId: parent.projectId,
        sideChatParentThreadId: parentThreadId,
        title: "Side chat",
        modelSelection: parent.modelSelection,
        interactionMode: parent.interactionMode,
        runtimeMode: parent.runtimeMode,
        branch: null,
        worktreePath: null,
        createdAt: parent.createdAt,
      });

      const missingParentError = yield* Effect.flip(
        decideOrchestrationCommand({
          command: createSideChat(asThreadId("missing-parent")),
          readModel: baseReadModel,
        }),
      );
      expect(missingParentError.message).toContain("does not exist");

      const invalidParents = [
        { ...sibling, projectId: asProjectId("other-project") },
        { ...sibling, sideChatParentThreadId: parent.id },
        { ...sibling, deletedAt: parent.createdAt },
      ];
      for (const invalidParent of invalidParents) {
        const error = yield* Effect.flip(
          decideOrchestrationCommand({
            command: createSideChat(invalidParent.id),
            readModel: {
              ...baseReadModel,
              threads: [parent, invalidParent],
            },
          }),
        );
        expect(error.message).toContain("is not an active parent thread");
      }

      const sideChat = { ...sibling, sideChatParentThreadId: parent.id };
      const sideChatReadModel = { ...baseReadModel, threads: [parent, sideChat] };
      const turnCommand: Extract<OrchestrationCommand, { type: "thread.turn.start" }> = {
        type: "thread.turn.start",
        commandId: asCommandId("cmd-side-turn"),
        threadId: sideChat.id,
        message: {
          messageId: MessageId.make("message-side-turn"),
          role: "user",
          text: "Side question",
          attachments: [],
        },
        interactionMode: sideChat.interactionMode,
        runtimeMode: sideChat.runtimeMode,
        createdAt: sideChat.createdAt,
      };
      const wrongForkError = yield* Effect.flip(
        decideOrchestrationCommand({ command: turnCommand, readModel: sideChatReadModel }),
      );
      expect(wrongForkError.message).toContain("must initially fork from its parent");

      const firstTurn = yield* decideOrchestrationCommand({
        command: { ...turnCommand, forkFromThreadId: parent.id },
        readModel: sideChatReadModel,
      });
      expect(Array.isArray(firstTurn) ? firstTurn.map((event) => event.type) : []).toContain(
        "thread.turn-start-requested",
      );
    }),
  );

  it.effect("cascades parent deletion to side chats idempotently", () =>
    Effect.gen(function* () {
      const baseReadModel = yield* seedReadModel;
      const parent = baseReadModel.threads[0]!;
      const sideChat = { ...baseReadModel.threads[1]!, sideChatParentThreadId: parent.id };
      const readModel = { ...baseReadModel, threads: [parent, sideChat] };
      const command: Extract<OrchestrationCommand, { type: "thread.delete" }> = {
        type: "thread.delete",
        commandId: asCommandId("cmd-delete-parent"),
        threadId: parent.id,
      };

      const result = yield* decideOrchestrationCommand({ command, readModel });
      const events = Array.isArray(result) ? result : [result];
      expect(events.map((event) => [event.type, event.aggregateId])).toEqual([
        ["thread.deleted", sideChat.id],
        ["thread.deleted", parent.id],
      ]);

      const repeated = yield* decideOrchestrationCommand({
        command,
        readModel: {
          ...readModel,
          threads: [{ ...parent, deletedAt: parent.createdAt }, sideChat],
        },
      });
      expect(repeated).toEqual([]);
    }),
  );

  it.effect("rejects session binding after thread deletion", () =>
    Effect.gen(function* () {
      const baseReadModel = yield* seedReadModel;
      const thread = baseReadModel.threads[0]!;
      const error = yield* Effect.flip(
        decideOrchestrationCommand({
          command: {
            type: "thread.session.set",
            commandId: asCommandId("cmd-bind-deleted-thread"),
            threadId: thread.id,
            session: {
              threadId: thread.id,
              status: "starting",
              providerName: "codex",
              providerInstanceId: ProviderInstanceId.make("codex"),
              runtimeMode: "approval-required",
              activeTurnId: null,
              lastError: null,
              updatedAt: thread.createdAt,
            },
            createdAt: thread.createdAt,
          },
          readModel: {
            ...baseReadModel,
            threads: [{ ...thread, deletedAt: thread.createdAt }, baseReadModel.threads[1]!],
          },
        }),
      );

      expect(error.message).toContain("cannot bind a provider session");
    }),
  );
});
