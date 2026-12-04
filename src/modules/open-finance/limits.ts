/** TEMPORARY (test phase, by owner decision; not a plan rule): every account may keep up to this many active Open Finance institutions (enforced on the server; shown in the app). */
export const MAX_CONNECTIONS = 3;
/** Statuses that occupy a slot: a revoked, failed or expired connection does not count, so it can be replaced or reconnected. */
export const ACTIVE_CONNECTION_STATUSES = ['preparing', 'awaiting_authorization', 'connecting', 'syncing', 'verifying', 'completed'] as const;
