import { kvs } from '@forge/kvs';
import { evaluate } from '../shared/evaluate';

function resolveIssueKey(payload, context) {
  const fromPayload = typeof payload?.issueKey === 'string' ? payload.issueKey.trim() : '';
  if (fromPayload) {
    return fromPayload.toUpperCase();
  }
  const fromContext =
    context?.extension?.issue?.key ||
    payload?.context?.extension?.issue?.key ||
    '';
  return typeof fromContext === 'string' ? fromContext.trim().toUpperCase() : '';
}

export async function checkRoomMove(payload, context) {
  const issueKey = resolveIssueKey(payload, context);
  if (!issueKey) {
    return {
      found: false,
      overallStatus: 'review_required',
      error: 'No Jira issue key was provided or found in context.',
    };
  }

  const caseData = await kvs.get(`roommove:${issueKey}`);
  if (!caseData) {
    return {
      issueKey,
      found: false,
      overallStatus: 'review_required',
      message: `No RoomMove case is saved for ${issueKey} yet. Open the RoomMove panel on ${issueKey} to load a demo or save a draft.`,
    };
  }

  const evaluation = evaluate(caseData);
  return {
    issueKey,
    found: true,
    overallStatus: evaluation.overallStatus,
    summary: evaluation.summary,
    followUpRoles: evaluation.followUpRoles,
    proposedRoom: evaluation.proposedRoom,
    proposedStart: evaluation.proposedStart,
    proposedEnd: evaluation.proposedEnd,
    arrangements: evaluation.rows.map((row) => ({
      key: row.key,
      label: row.label,
      role: row.role,
      status: row.status,
      reason: row.reason,
      recheckMessage: row.recheckMessage,
    })),
  };
}
