export const REQUIRED_ARRANGEMENTS = [
  { key: 'step_free_route', label: 'Step-free route', role: 'venue' },
  { key: 'caption_feed', label: 'Caption feed', role: 'AV' },
  { key: 'onsite_interpreter', label: 'Onsite interpreter', role: 'access' },
];

function normalizeRoom(room) {
  return typeof room === 'string' ? room.trim().toUpperCase() : '';
}

function parseTimestamp(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

function formatWindow(room, start, end) {
  const roomText = room ? room.trim() : 'unspecified room';
  const timeText = start && end ? `${start} to ${end}` : 'unspecified time';
  return `${roomText} (${timeText})`;
}

function buildRecheckMessage(role, label, proposedRoom, proposedStart, proposedEnd, actionText) {
  const target = formatWindow(proposedRoom, proposedStart, proposedEnd);
  return `Hi ${role} team, please recheck ${label.toLowerCase()} for ${target}: ${actionText}`;
}

function evaluateRow(spec, matches, proposed) {
  const { key, label, role } = spec;
  const { room: propRoom, startMs: propStartMs, endMs: propEndMs, startRaw, endRaw } = proposed;

  const fail = (status, reason, actionText) => ({
    key,
    label,
    role,
    status,
    reason,
    recheckMessage: buildRecheckMessage(role, label, propRoom, startRaw, endRaw, actionText),
  });

  if (!propRoom || propStartMs === null || propEndMs === null || propStartMs >= propEndMs) {
    return fail(
      'needs_review',
      'Proposed room or time window is missing or invalid.',
      'confirm the valid room and start/end time before checking coverage.'
    );
  }

  if (matches.length > 1) {
    return fail(
      'needs_review',
      'Multiple evidence records exist for this requirement.',
      'confirm which single evidence record applies to this room and time.'
    );
  }

  const evidence = matches[0]?.evidence ?? null;
  if (!evidence) {
    return fail(
      'needs_review',
      'No linked evidence is attached.',
      'confirm and attach valid evidence for this room and time.'
    );
  }

  if (evidence.unreadable === true) {
    return fail(
      'needs_review',
      'Linked evidence is unreadable or you do not have permission to view it.',
      'verify source ticket access and confirm coverage for this room and time.'
    );
  }

  if (evidence.withdrawn === true) {
    return fail(
      'needs_review',
      'Linked evidence was withdrawn.',
      'provide replacement confirmation for this room and time.'
    );
  }

  if (evidence.sourceChanged === true) {
    return fail(
      'needs_review',
      'Source ticket changed after this evidence was captured.',
      'review the updated source ticket and recapture confirmation for this room and time.'
    );
  }

  const evRoom = normalizeRoom(evidence.room);
  const evStartMs = parseTimestamp(evidence.start);
  const evEndMs = parseTimestamp(evidence.end);

  if (!evRoom || evStartMs === null || evEndMs === null || evStartMs >= evEndMs) {
    return fail(
      'needs_review',
      'Linked evidence is missing a valid room or time window.',
      'confirm the exact room and start/end time on the evidence record.'
    );
  }

  const roomMatches = evRoom === normalizeRoom(propRoom);
  const timeCovers = evStartMs <= propStartMs && evEndMs >= propEndMs;

  if (!roomMatches || !timeCovers) {
    const issues = [];
    if (!roomMatches) {
      issues.push(`evidence is for ${evidence.room.trim()} instead of ${propRoom.trim()}`);
    }
    if (!timeCovers) {
      issues.push(`evidence window (${evidence.start} to ${evidence.end}) does not cover ${startRaw} to ${endRaw}`);
    }
    const reason = `${issues.join('; ')}.`;
    return fail(
      'not_covered',
      reason.charAt(0).toUpperCase() + reason.slice(1),
      `confirm ${label.toLowerCase()} covers ${formatWindow(propRoom, startRaw, endRaw)}.`
    );
  }

  return {
    key,
    label,
    role,
    status: 'covered',
    reason: 'Evidence covers this room and time window.',
    recheckMessage: null,
  };
}

/**
 * Pure, deterministic evaluator for a RoomMove session check.
 * Never returns a "safe to move" status.
 */
export function evaluate(caseData) {
  const safeData = caseData && typeof caseData === 'object' ? caseData : {};
  const proposedRoom = typeof safeData.proposedRoom === 'string' ? safeData.proposedRoom.trim() : '';
  const proposedStart = safeData.proposedStart ?? null;
  const proposedEnd = safeData.proposedEnd ?? null;

  const proposed = {
    room: proposedRoom,
    startRaw: proposedStart,
    endRaw: proposedEnd,
    startMs: parseTimestamp(proposedStart),
    endMs: parseTimestamp(proposedEnd),
  };

  const rawArrangements = Array.isArray(safeData.arrangements) ? safeData.arrangements : [];
  const rows = REQUIRED_ARRANGEMENTS.map((spec) => {
    const matches = rawArrangements.filter(
      (item) => item && (item.key === spec.key || item.kind === spec.key || item.id === spec.key)
    );
    return evaluateRow(spec, matches, proposed);
  });

  const summary = {
    total: rows.length,
    covered: 0,
    not_covered: 0,
    needs_review: 0,
  };

  const followUpRoles = [];
  for (const row of rows) {
    summary[row.status] += 1;
    if (row.status !== 'covered' && !followUpRoles.includes(row.role)) {
      followUpRoles.push(row.role);
    }
  }

  return {
    overallStatus: summary.covered === rows.length ? 'evidence_covers_draft' : 'review_required',
    summary,
    followUpRoles,
    proposedRoom,
    proposedStart,
    proposedEnd,
    rows,
  };
}
