# Workout feedback contract — 2026-11-29

Implemented locally; not deployed. This extends the existing athlete-owned workout JSON in Netlify Blobs (SQLite in preview). No new database, account mapping, credential, OAuth scope, data backfill, or Sites migration. GPT/Claude decide programming; the app supplies reported data and does not calculate automatic progression.

## Fields

All new properties are optional; feedback leaves also accept null to mean unreported/cleared. Existing records gain no invented feedback.

| Level | Fields |
|---|---|
| Planned set | `targetRepsInReserve`: integer 0–5 or null |
| Completed set | `repsInReserve`: integer 0–5 or null; `notes`: text up to 3000 characters |
| Completed set prescription snapshot | `prescription`: original reps, seconds, load, unit, loadMeaning, side, targetRepsInReserve. UI saves the starting target separately from actual results. Snapshots cannot be changed by replacement updates. |
| Completed exercise | `feedback`: `{difficulty, discomfort, discomfortLocation, feedback, bandResistance}`. The nested `feedback` field is free text. Existing exercise `notes` remains coaching/prescription text. |
| Completed workout | `feedback`: `{overallDifficulty, energyBefore, fatigueAfter, enjoyment}`. Existing workout `notes` is the overall session note. |
| Later recovery | `recoveryFeedback`: `{muscleSoreness, location, notes, date}`. Optional date is the user-reported observation date. It is never inferred. |

RIR 0 means muscular failure; 1–4 mean that many additional reps; **5 means five or more**, not exactly five. Use the same bucket for targets. Leave actual RIR absent for unknown/unsuitable movements. Timers never populate RIR or actual reps automatically. Band resistance is descriptive text (brand/color/tension), not an assumed weight conversion.

Exercise difficulty: 1 very easy, 2 easy, 3 appropriately challenging, 4 very challenging, 5 unable to complete as prescribed. Discomfort and soreness: integers 0 (none) to 10 (most). Workout overall difficulty: 1–10, easiest to hardest. Energy before, fatigue after, enjoyment: 1–5, lowest to highest. Location/band strings: max 160; feedback/notes: max 3000.

## Shared browser/API/MCP operations

Existing `create_workout`, `get_workout`, `list_workouts`, and `update_workout` accept/return the extended workout model. Planned records reject actual feedback. Status cannot be changed on an existing record: create a separate completed session or future plan. Editing a future plan never updates the completed session. UI “Use as a new plan” uses original prescriptions where known and strips actual feedback, recovery, and overall session notes.

New eleventh tool, **`update_workout_feedback`**, uses the same operation endpoint and MCP adapter, authorization, per-athlete storage, conditional writes and receipts:

```json
{
  "id": "owned-completed-workout-uuid",
  "expectedRevision": 2,
  "operationId": "one-uuid-per-intent-reuse-on-retry",
  "patch": {
    "feedback": {"energyBefore": 4},
    "exercises": [{
      "exerciseIndex": 0,
      "feedback": {"difficulty": 3, "bandResistance": "Reported brand/color"},
      "sets": [{"setIndex": 0, "repsInReserve": 2, "notes": "User-reported note"}]
    }],
    "recoveryFeedback": {"muscleSoreness": 2, "location": "Reported location"}
  }
}
```

Indices are zero-based in the latest `get_workout` response, protected by `expectedRevision`. Omitted leaves remain unchanged, null clears only the specified leaf. Objects merge; arrays address individual exercises/sets rather than replacing them. Duplicate/unknown indices, invalid scales/dates, ownership injection, and performance fields in feedback patches fail without a write. The operation cannot change actual reps/load/duration, prescriptions, title, date, or status. Intent replay returns the original receipt; altered intent with reused ID conflicts. Revision conflicts require a fresh read and reconciliation, never an automatic overwrite.

`list_workouts` adds optional `offset` and `limit` (1–100, default 100), plus `nextOffset` in responses. Old `{}` calls still work. Follow pages until null; ordering is updatedAt, not training date. Avoid simultaneous writes during offset pagination. The UI loads all pages and matches previous exercises by library ID, falling back to name only for unlinked movements; previous actual sets and feedback are shown for both timed and rep exercises.

## Compatibility and storage

No schema migration or historical feedback backfill is needed for the existing JSON objects. Old replacement clients omitting feedback/snapshots retain those fields when exercise/set ordering is unchanged. Explicit null remains a deliberate clear. Structural changes to feedback-bearing records are rejected with `feedback_conflict` instead of silently attaching feedback to a different exercise/set; use the patch operation or create a separate plan. Existing base performance corrections remain supported at the expected revision.

No new permissions: reads require `read:training`; writes also require `write:training`. Browser and assistants use the same validation/service. No athlete selection arguments. Feedback and operation receipts remain in the same atomic account object. Existing 1 MB account and 150 KB request limits remain; this is still a bounded pilot. Recovery is a current report per session, not a separate multi-day recovery timeline. Operation receipts retain prior mutations, but are not a user-facing audit/restore UI.

## UI and verification

Native accessible radio groups provide 44px touch targets and an unreported option. RIR has explanatory disclosure text. Session feedback is optional and does not stop timers. A quick feedback panel covers the most recently logged exercise; review exposes all logged sets/exercises. History offers Feedback & recovery with a patch-only editor. Per-athlete local drafts and uncertain-save operation IDs survive reload. Conflicts keep drafts and require explicit discard/reload; no blind rebase. Skipped sets are not saved as completed work.

Browser sample verification at 390px: entered RIR and set note, reloaded and retained draft, logged set, added exercise difficulty/text and workout energy, saved, added later soreness/location/notes, reloaded and observed revision 2 with original performance/RIR intact. No real workout data used. Automated tests cover signed browser/MCP round trips, scale/date/index validation, privacy/scopes/revocation, optimistic concurrency/retries, backward compatibility, prescription separation, timer/skip behavior, history pagination and disk restart.

Release requires preview approval, then publishing source + generated JS/CSS/function together. Refresh GPT/Claude tool discovery and verify the new fields/tool on the actual phone clients after deployment. Local MCP tests do not establish live assistant acceptance. Existing Sites app stays available; full live isolation/revocation and migration backup/restore gates are still pending.

Release update 2026-11-29: User approved publication. Commit e3031d3 is live; JS exact hash/CSS normalized content/page 200 verified. Authenticated MCP list_workouts returns new nextOffset. Refresh assistant discovery and verify real phone feedback writes next. No migration or real performance mutation performed.
