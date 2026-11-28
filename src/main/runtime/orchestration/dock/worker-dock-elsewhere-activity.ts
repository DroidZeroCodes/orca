// Other chats' candidate workers' activity, refreshed by the chats whose Other chats rows count them
// and kept apart from those chats' own activity, so their own islands and versions are untouched.
import type { OrcaRuntimeService } from '../../orca-runtime'
import type { OrchestrationDb } from '../db/orchestration-db'
import {
  activityStore,
  collectAssigneePanes,
  deriveActivity,
  paneSignature,
  paneStatuses,
  type ActivityRuntime,
  type WorkerDockActivity
} from './worker-dock-activity'

/** Another chat's ready workers as one chat's Other chats rows see them: only the given workers, kept
 *  apart from that chat's own activity so its own island and version are untouched. */
export function readWorkerDockElsewhereActivity(
  db: OrchestrationDb,
  source: string
): ReadonlyMap<string, WorkerDockActivity> | undefined {
  return activityStore(db).elsewhere.get(source)
}

/** Refreshes the activity of `dispatchIds` (ready workers of `source`); returns the earliest time a
 *  fresh status goes stale. Never invalidates `source`: only the reader that asked re-reads. */
export function refreshWorkerDockElsewhereActivity(
  db: OrchestrationDb,
  source: string,
  dispatchIds: readonly string[],
  runtime: ActivityRuntime,
  panes?: Set<string>
): number | null {
  const candidates = dispatchIds.length
    ? db.db
        .prepare(
          `SELECT d.id, d.assignee_pane_key, d.assignee_handle, d.process_incarnation
        FROM json_each(?) selected CROSS JOIN worker_dock_facts f ON f.dispatch_id = selected.value
        JOIN dispatch_contexts d ON d.id = f.dispatch_id WHERE f.source = ? AND f.state = 'ready'`
        )
        .all(JSON.stringify(dispatchIds), source)
    : []
  collectAssigneePanes(candidates, panes)
  const store = activityStore(db)
  if (!candidates.length) {
    store.elsewhere.delete(source)
    return null
  }
  const { next, changed, expiresAt } = deriveActivity(
    db,
    runtime,
    candidates,
    store.elsewhere.get(source),
    panes,
    Date.now()
  )
  store.elsewhere.set(source, next)
  if (changed) {
    store.revision += 1
  }
  return expiresAt
}

export type WorkerDockElsewhereActivitySource = {
  /** Refreshes each owner's candidate ready workers; returns the earliest stale deadline. */
  refresh: (candidates: ReadonlyMap<string, readonly string[]>) => number | null
  subscribe: (wake: () => void) => () => void
}

/** One open stream's watch on the panes of other chats' candidate workers: a death, exit or recovery
 *  wakes that stream directly, whether or not the owning chat's own island is open. */
export function workerDockElsewhereActivitySource(
  db: OrchestrationDb,
  runtime: ActivityRuntime & Pick<OrcaRuntimeService, 'subscribeAgentStatusRowChanges'>
): WorkerDockElsewhereActivitySource {
  const panes = new Set<string>()
  const seen = new Map<string, string>()
  const signature = (pane: string) => paneSignature(paneStatuses(runtime, pane), Date.now())
  return {
    refresh: (candidates) => {
      panes.clear()
      let expiresAt: number | null = null
      for (const [source, ids] of candidates) {
        const owner = new Set<string>()
        const deadline = refreshWorkerDockElsewhereActivity(db, source, ids, runtime, owner)
        for (const pane of owner) {
          panes.add(pane)
        }
        if (deadline !== null) {
          expiresAt = Math.min(expiresAt ?? deadline, deadline)
        }
      }
      for (const pane of seen.keys()) {
        if (!panes.has(pane)) {
          seen.delete(pane)
        }
      }
      for (const pane of panes) {
        seen.set(pane, signature(pane))
      }
      return expiresAt
    },
    subscribe: (wake) =>
      runtime.subscribeAgentStatusRowChanges((pane) => {
        if (!panes.has(pane)) {
          return
        }
        const next = signature(pane)
        if (seen.get(pane) === next) {
          return
        }
        seen.set(pane, next)
        wake()
      })
  }
}
