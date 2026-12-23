import { Activity } from '../models/Activity.js';

export async function recordActivity({
  actor = null,
  actorLabel = 'System',
  action,
  category = 'application',
  entityType,
  entityId = null,
  summary,
  metadata = {},
}) {
  try {
    await Activity.create({
      actor: actor?._id || actor || null,
      actorLabel: actor?.name || actorLabel,
      action,
      category,
      entityType,
      entityId,
      summary: String(summary).slice(0, 400),
      metadata,
    });
  } catch (err) {
    // Non-blocking audit log write
    console.warn('[activity] Failed to record activity:', err?.message);
  }
}
