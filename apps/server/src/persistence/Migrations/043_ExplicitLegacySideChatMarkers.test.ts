import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as SqlClient from "effect/unstable/sql/SqlClient";

import { runMigrations } from "../Migrations.ts";
import * as NodeSqliteClient from "../NodeSqliteClient.ts";

const layer = it.layer(Layer.mergeAll(NodeSqliteClient.layerMemory()));

layer("043_ExplicitLegacySideChatMarkers", (it) => {
  it.effect("retains explicit markers while restoring ambiguous first-turn forks", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      yield* runMigrations({ toMigrationInclusive: 41 });
      yield* sql`
        INSERT INTO projection_threads (
          thread_id,
          project_id,
          title,
          model_selection_json,
          runtime_mode,
          interaction_mode,
          branch,
          worktree_path,
          latest_turn_id,
          created_at,
          updated_at,
          latest_user_message_at,
          pending_approval_count,
          pending_user_input_count,
          has_actionable_proposed_plan,
          deleted_at
        ) VALUES
          (
            'explicit-side-chat',
            'project-1',
            'BTW: explain this',
            '{"instanceId":"codex","model":"gpt-5.4"}',
            'full-access',
            'default',
            NULL,
            NULL,
            NULL,
            '2026-08-11T00:00:00.000Z',
            '2026-08-11T00:00:00.000Z',
            NULL,
            0,
            0,
            0,
            NULL
          ),
          (
            'ordinary-first-fork',
            'project-1',
            'BTW: ordinary fork',
            '{"instanceId":"codex","model":"gpt-5.4"}',
            'full-access',
            'default',
            NULL,
            NULL,
            NULL,
            '2026-08-11T00:00:00.000Z',
            '2026-08-11T00:00:00.000Z',
            NULL,
            0,
            0,
            0,
            NULL
          )
      `;
      yield* sql`
        INSERT INTO orchestration_events (
          event_id,
          aggregate_kind,
          stream_id,
          stream_version,
          event_type,
          occurred_at,
          actor_kind,
          payload_json,
          metadata_json
        ) VALUES
          (
            'event-explicit-created',
            'thread',
            'explicit-side-chat',
            1,
            'thread.created',
            '2026-08-11T00:00:00.000Z',
            'user',
            '{"threadId":"explicit-side-chat","projectId":"project-1","title":"BTW: explain this","sideChatParentThreadId":"parent-thread"}',
            '{}'
          ),
          (
            'event-explicit-turn',
            'thread',
            'explicit-side-chat',
            2,
            'thread.turn-start-requested',
            '2026-08-11T00:00:01.000Z',
            'user',
            '{"threadId":"explicit-side-chat","forkFromThreadId":"parent-thread"}',
            '{}'
          ),
          (
            'event-ordinary-created',
            'thread',
            'ordinary-first-fork',
            1,
            'thread.created',
            '2026-08-11T00:00:00.000Z',
            'user',
            '{"threadId":"ordinary-first-fork","projectId":"project-1","title":"BTW: ordinary fork"}',
            '{}'
          ),
          (
            'event-ordinary-turn',
            'thread',
            'ordinary-first-fork',
            2,
            'thread.turn-start-requested',
            '2026-08-11T00:00:01.000Z',
            'user',
            '{"threadId":"ordinary-first-fork","forkFromThreadId":"source-thread"}',
            '{}'
          )
      `;

      yield* runMigrations({ toMigrationInclusive: 42 });
      yield* runMigrations({ toMigrationInclusive: 43 });

      const rows = yield* sql<{
        readonly threadId: string;
        readonly sideChatParentThreadId: string | null;
      }>`
        SELECT
          thread_id AS "threadId",
          side_chat_parent_thread_id AS "sideChatParentThreadId"
        FROM projection_threads
        ORDER BY thread_id
      `;
      assert.deepStrictEqual(rows, [
        { threadId: "explicit-side-chat", sideChatParentThreadId: "parent-thread" },
        { threadId: "ordinary-first-fork", sideChatParentThreadId: null },
      ]);

      const createdEvents = yield* sql<{
        readonly threadId: string;
        readonly sideChatParentThreadId: string | null;
      }>`
        SELECT
          stream_id AS "threadId",
          json_extract(payload_json, '$.sideChatParentThreadId') AS "sideChatParentThreadId"
        FROM orchestration_events
        WHERE event_type = 'thread.created'
        ORDER BY stream_id
      `;
      assert.deepStrictEqual(createdEvents, [
        { threadId: "explicit-side-chat", sideChatParentThreadId: "parent-thread" },
        { threadId: "ordinary-first-fork", sideChatParentThreadId: null },
      ]);
    }),
  );
});
