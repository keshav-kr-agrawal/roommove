import Resolver from '@forge/resolver';
import { kvs } from '@forge/kvs';
import { evaluate, REQUIRED_ARRANGEMENTS } from '../shared/evaluate';

const resolver = new Resolver();

function getIssueKey(req) {
  const issueKey = req?.context?.extension?.issue?.key;
  if (!issueKey || typeof issueKey !== 'string') {
    throw new Error('Could not determine the Jira issue key from context.');
  }
  return issueKey;
}

function storageKeyFor(issueKey) {
  return `roommove:${issueKey}`;
}

function normalizeEvidence(raw) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  return {
    room: typeof raw.room === 'string' ? raw.room.trim() : '',
    start: typeof raw.start === 'string' ? raw.start.trim() : '',
    end: typeof raw.end === 'string' ? raw.end.trim() : '',
    withdrawn: Boolean(raw.withdrawn),
    unreadable: Boolean(raw.unreadable),
    sourceChanged: Boolean(raw.sourceChanged),
  };
}

function normalizeCaseData(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Case data must be an object.');
  }

  const proposedRoom = typeof raw.proposedRoom === 'string' ? raw.proposedRoom.trim() : '';
  const proposedStart = typeof raw.proposedStart === 'string' ? raw.proposedStart.trim() : '';
  const proposedEnd = typeof raw.proposedEnd === 'string' ? raw.proposedEnd.trim() : '';

  if (!proposedRoom) {
    throw new Error('Proposed room is required.');
  }
  const startMs = Date.parse(proposedStart);
  const endMs = Date.parse(proposedEnd);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs >= endMs) {
    throw new Error('Proposed start and end must be valid ISO times with start before end.');
  }

  const incoming = Array.isArray(raw.arrangements) ? raw.arrangements : [];
  const arrangements = REQUIRED_ARRANGEMENTS.map((spec) => {
    const match = incoming.find((item) => item && (item.key === spec.key || item.kind === spec.key));
    return {
      key: spec.key,
      evidence: normalizeEvidence(match?.evidence),
    };
  });

  return {
    proposedRoom,
    proposedStart,
    proposedEnd,
    arrangements,
  };
}

function buildDemoCase() {
  return {
    proposedRoom: 'HALL-B',
    proposedStart: '2026-12-20T14:00:00Z',
    proposedEnd: '2026-12-20T15:30:00Z',
    arrangements: [
      {
        key: 'step_free_route',
        evidence: {
          room: 'HALL-B',
          start: '2026-12-20T13:45:00Z',
          end: '2026-12-20T16:00:00Z',
          withdrawn: false,
          unreadable: false,
          sourceChanged: false,
        },
      },
      {
        key: 'caption_feed',
        evidence: {
          room: 'HALL-A',
          start: '2026-12-20T14:00:00Z',
          end: '2026-12-20T15:30:00Z',
          withdrawn: false,
          unreadable: false,
          sourceChanged: false,
        },
      },
      {
        key: 'onsite_interpreter',
        evidence: null,
      },
    ],
  };
}

resolver.define('getCase', async (req) => {
  const issueKey = getIssueKey(req);
  const caseData = await kvs.get(storageKeyFor(issueKey));
  return {
    issueKey,
    caseData: caseData || null,
    evaluation: caseData ? evaluate(caseData) : null,
  };
});

resolver.define('saveCase', async (req) => {
  const issueKey = getIssueKey(req);
  const caseData = normalizeCaseData(req?.payload?.caseData);
  await kvs.set(storageKeyFor(issueKey), caseData);
  return {
    issueKey,
    caseData,
    evaluation: evaluate(caseData),
  };
});

resolver.define('loadDemo', async (req) => {
  const issueKey = getIssueKey(req);
  const caseData = buildDemoCase();
  await kvs.set(storageKeyFor(issueKey), caseData);
  return {
    issueKey,
    caseData,
    evaluation: evaluate(caseData),
  };
});

resolver.define('clearCase', async (req) => {
  const issueKey = getIssueKey(req);
  await kvs.delete(storageKeyFor(issueKey));
  return {
    issueKey,
    caseData: null,
    evaluation: null,
  };
});

export const handler = resolver.getDefinitions();
