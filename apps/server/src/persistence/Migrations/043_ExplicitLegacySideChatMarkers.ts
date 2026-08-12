import * as Effect from "effect/Effect";
import * as SqlClient from "effect/unstable/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;

  // Migration 042 conservatively backfilled every first-turn native fork.
  // Normalize the materialized projection to the explicit creation marker;
  // this both retains explicitly marked sidechats and restores ordinary forks.
  yield* sql`
    UPDATE projection_threads
    SET side_chat_parent_thread_id = (
      SELECT json_extract(created.payload_json, '$.sideChatParentThreadId')
      FROM orchestration_events AS created
      WHERE created.stream_id = projection_threads.thread_id
        AND created.event_type = 'thread.created'
      ORDER BY created.sequence ASC
      LIMIT 1
    )
  `;
});
