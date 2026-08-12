import * as Effect from "effect/Effect";
import * as SqlClient from "effect/unstable/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const columns = yield* sql<{ readonly name: string }>`
    PRAGMA table_info(projection_threads)
  `;

  if (!columns.some((column) => column.name === "side_chat_parent_thread_id")) {
    yield* sql`
      ALTER TABLE projection_threads
      ADD COLUMN side_chat_parent_thread_id TEXT
    `;
  }

  // Builds before side chats had an explicit domain marker already persisted
  // the native fork source on their first turn-start event. Preserve those
  // side chats across this migration instead of exposing them as top-level
  // threads after upgrade.
  yield* sql`
    UPDATE projection_threads
    SET side_chat_parent_thread_id = (
      SELECT json_extract(events.payload_json, '$.forkFromThreadId')
      FROM orchestration_events AS events
      WHERE events.stream_id = projection_threads.thread_id
        AND events.event_type = 'thread.turn-start-requested'
        AND json_extract(events.payload_json, '$.forkFromThreadId') IS NOT NULL
      ORDER BY events.sequence ASC
      LIMIT 1
    )
    WHERE side_chat_parent_thread_id IS NULL
      AND EXISTS (
        SELECT 1
        FROM orchestration_events AS events
        WHERE events.stream_id = projection_threads.thread_id
          AND events.event_type = 'thread.turn-start-requested'
          AND json_extract(events.payload_json, '$.forkFromThreadId') IS NOT NULL
      )
  `;

  yield* sql`
    CREATE INDEX IF NOT EXISTS idx_projection_threads_side_chat_parent
    ON projection_threads(side_chat_parent_thread_id, thread_id)
  `;
});
