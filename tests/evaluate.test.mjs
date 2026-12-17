import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../src/shared/evaluate.js';

const START = '2026-12-19T15:30:00+05:30';
const END = '2026-12-19T16:30:00+05:30';

function makeCase(overrides = {}) {
  return {
    proposedRoom: 'HALL-B',
    proposedStart: START,
    proposedEnd: END,
    arrangements: [
      {
        key: 'step_free_route',
        evidence: {
          room: 'HALL-B',
          start: '2026-12-19T14:00:00+05:30',
          end: '2026-12-19T18:00:00+05:30',
        },
      },
      {
        key: 'caption_feed',
        evidence: {
          room: ' hall-b ',
          start: '2026-12-19T10:00:00Z', // 15:30 IST (exact start boundary)
          end: '2026-12-19T11:00:00Z',   // 16:30 IST (exact end boundary)
        },
      },
      {
        key: 'onsite_interpreter',
        evidence: {
          room: 'HALL-B',
          start: '2026-12-19T15:00:00+05:30',
          end: '2026-12-19T17:00:00+05:30',
        },
      },
    ],
    ...overrides,
  };
}

test('all 3 rows covered (including case-insensitive/trimmed room and exact UTC boundary)', () => {
  const result = evaluate(makeCase());
  assert.equal(result.overallStatus, 'evidence_covers_draft');
  assert.deepEqual(result.summary, { total: 3, covered: 3, not_covered: 0, needs_review: 0 });
  assert.deepEqual(result.followUpRoles, []);
  for (const row of result.rows) {
    assert.equal(row.status, 'covered');
    assert.equal(row.recheckMessage, null);
  }
});

test('wrong room returns not_covered with role-specific recheckMessage', () => {
  const data = makeCase();
  data.arrangements[1].evidence.room = 'HALL-A';

  const result = evaluate(data);
  assert.equal(result.overallStatus, 'review_required');
  assert.deepEqual(result.summary, { total: 3, covered: 2, not_covered: 1, needs_review: 0 });
  assert.deepEqual(result.followUpRoles, ['AV']);

  const captionRow = result.rows.find((r) => r.key === 'caption_feed');
  assert.equal(captionRow.status, 'not_covered');
  assert.match(captionRow.reason, /HALL-A instead of HALL-B/);
  assert.match(captionRow.recheckMessage, /AV team/);
  assert.match(captionRow.recheckMessage, /HALL-B/);
});

test('time gap returns not_covered with role-specific recheckMessage', () => {
  const data = makeCase();
  data.arrangements[2].evidence.end = '2026-12-19T16:00:00+05:30'; // ends 30m early

  const result = evaluate(data);
  assert.equal(result.overallStatus, 'review_required');
  assert.deepEqual(result.summary, { total: 3, covered: 2, not_covered: 1, needs_review: 0 });
  assert.deepEqual(result.followUpRoles, ['access']);

  const interpRow = result.rows.find((r) => r.key === 'onsite_interpreter');
  assert.equal(interpRow.status, 'not_covered');
  assert.match(interpRow.reason, /does not cover/);
  assert.match(interpRow.recheckMessage, /access team/);
});

test('missing, withdrawn, unreadable, and sourceChanged all return needs_review', () => {
  const result = evaluate({
    proposedRoom: 'HALL-B',
    proposedStart: START,
    proposedEnd: END,
    arrangements: [
      {
        key: 'step_free_route',
        evidence: { room: 'HALL-B', start: START, end: END, withdrawn: true },
      },
      {
        key: 'caption_feed',
        evidence: { room: 'HALL-B', start: START, end: END, unreadable: true },
      },
      // onsite_interpreter intentionally omitted (missing)
    ],
  });

  assert.equal(result.overallStatus, 'review_required');
  assert.deepEqual(result.summary, { total: 3, covered: 0, not_covered: 0, needs_review: 3 });
  assert.deepEqual(result.followUpRoles, ['venue', 'AV', 'access']);

  const [venueRow, avRow, accessRow] = result.rows;
  assert.equal(venueRow.status, 'needs_review');
  assert.match(venueRow.reason, /withdrawn/i);
  assert.match(venueRow.recheckMessage, /venue team/);

  assert.equal(avRow.status, 'needs_review');
  assert.match(avRow.reason, /unreadable/i);
  assert.match(avRow.recheckMessage, /AV team/);

  assert.equal(accessRow.status, 'needs_review');
  assert.match(accessRow.reason, /No linked evidence/i);
  assert.match(accessRow.recheckMessage, /access team/);

  // Also test sourceChanged
  const changedData = makeCase();
  changedData.arrangements[0].evidence.sourceChanged = true;
  const changedResult = evaluate(changedData);
  const changedRow = changedResult.rows.find((r) => r.key === 'step_free_route');
  assert.equal(changedRow.status, 'needs_review');
  assert.match(changedRow.reason, /Source ticket changed/i);
  assert.match(changedRow.recheckMessage, /venue team/);
});
