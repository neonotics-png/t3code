import * as Effect from "effect/Effect";
import * as SqlClient from "effect/unstable/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;

  // The first local side-chat build predated the thread.created domain marker.
  // Its UI always persisted a `BTW:` creation title and a native fork on the
  // first turn. Stamp that compatibility signature into the immutable replay
  // source once, so projectors never need to mistake a generic first-turn fork
  // for a sidechat.
  yield* sql`
    UPDATE orchestration_events
    SET payload_json = json_set(
      payload_json,
      '$.sideChatParentThreadId',
      (
        SELECT json_extract(turn_started.payload_json, '$.forkFromThreadId')
        FROM orchestration_events AS turn_started
        WHERE turn_started.stream_id = orchestration_events.stream_id
          AND turn_started.event_type = 'thread.turn-start-requested'
        ORDER BY turn_started.sequence ASC
        LIMIT 1
      )
    )
    WHERE event_type = 'thread.created'
      AND json_type(payload_json, '$.sideChatParentThreadId') IS NULL
      AND json_extract(payload_json, '$.title') LIKE 'BTW:%'
      AND json_extract(
        (
          SELECT turn_started.payload_json
          FROM orchestration_events AS turn_started
          WHERE turn_started.stream_id = orchestration_events.stream_id
            AND turn_started.event_type = 'thread.turn-start-requested'
          ORDER BY turn_started.sequence ASC
          LIMIT 1
        ),
        '$.forkFromThreadId'
      ) IS NOT NULL
  `;

  // Migration 042 conservatively backfilled every first-turn native fork.
  // Normalize the materialized projection to the explicit creation marker;
  // this both retains legacy sidechats and restores ordinary forks.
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
