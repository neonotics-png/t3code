import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as SqlClient from "effect/unstable/sql/SqlClient";

import { runMigrations } from "../Migrations.ts";
import * as NodeSqliteClient from "../NodeSqliteClient.ts";

const layer = it.layer(Layer.mergeAll(NodeSqliteClient.layerMemory()));

layer("042_ProjectionThreadSideChats", (it) => {
  it.effect("adds the side-chat parent and backfills existing native forks", () =>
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
        ) VALUES (
          'side-chat-1',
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
        )
      `;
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
        ) SELECT
          'ordinary-thread-1',
          project_id,
          'Ordinary thread',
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
        FROM projection_threads
        WHERE thread_id = 'side-chat-1'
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
        ) VALUES (
          'event-side-chat-turn-start',
          'thread',
          'side-chat-1',
          1,
          'thread.turn-start-requested',
          '2026-08-11T00:00:01.000Z',
          'user',
          '{"threadId":"side-chat-1","forkFromThreadId":"thread-parent"}',
          '{}'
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
            'event-ordinary-first-turn-start',
            'thread',
            'ordinary-thread-1',
            1,
            'thread.turn-start-requested',
            '2026-08-11T00:00:01.000Z',
            'user',
            '{"threadId":"ordinary-thread-1"}',
            '{}'
          ),
          (
            'event-ordinary-later-fork',
            'thread',
            'ordinary-thread-1',
            2,
            'thread.turn-start-requested',
            '2026-08-11T00:00:02.000Z',
            'user',
            '{"threadId":"ordinary-thread-1","forkFromThreadId":"unrelated-thread"}',
            '{}'
          )
      `;

      yield* runMigrations({ toMigrationInclusive: 42 });

      const rows = yield* sql<{
        readonly threadId: string;
        readonly sideChatParentThreadId: string | null;
      }>`
        SELECT
          thread_id AS "threadId",
          side_chat_parent_thread_id AS "sideChatParentThreadId"
        FROM projection_threads
        WHERE thread_id IN ('side-chat-1', 'ordinary-thread-1')
        ORDER BY thread_id
      `;
      assert.deepStrictEqual(rows, [
        { threadId: "ordinary-thread-1", sideChatParentThreadId: null },
        { threadId: "side-chat-1", sideChatParentThreadId: "thread-parent" },
      ]);
    }),
  );
});
