import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  ButtonGroup,
  CodeBlock,
  Heading,
  Inline,
  Label,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Textfield,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const cardStyle = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
  padding: 'space.150',
  backgroundColor: 'elevation.surface',
});

const STATUS_DISPLAY = {
  covered: { label: 'Covered', appearance: 'success' },
  not_covered: { label: 'Not covered', appearance: 'moved' },
  needs_review: { label: 'Needs review', appearance: 'removed' },
};

function createBlankCase() {
  return {
    proposedRoom: 'HALL-B',
    proposedStart: '2026-12-20T14:00:00Z',
    proposedEnd: '2026-12-20T15:30:00Z',
    arrangements: [
      { key: 'step_free_route', evidence: null },
      { key: 'caption_feed', evidence: null },
      { key: 'onsite_interpreter', evidence: null },
    ],
  };
}

const ArrangementRow = ({ row, evidence, busy, onSaveEvidence, onToggleFlag }) => {
  const [editing, setEditing] = useState(false);
  const [evRoom, setEvRoom] = useState(evidence?.room || '');
  const [evStart, setEvStart] = useState(evidence?.start || '');
  const [evEnd, setEvEnd] = useState(evidence?.end || '');

  useEffect(() => {
    setEvRoom(evidence?.room || '');
    setEvStart(evidence?.start || '');
    setEvEnd(evidence?.end || '');
  }, [evidence]);

  const badge = STATUS_DISPLAY[row.status] || STATUS_DISPLAY.needs_review;

  const handleSave = () => {
    onSaveEvidence(row.key, {
      room: evRoom,
      start: evStart,
      end: evEnd,
      withdrawn: false,
      unreadable: false,
      sourceChanged: false,
    });
    setEditing(false);
  };

  return (
    <Box xcss={cardStyle}>
      <Stack space="space.100">
        <Inline spread="space-between" alignBlock="center">
          <Text>
            {row.label} ({row.role})
          </Text>
          <Lozenge appearance={badge.appearance}>{badge.label}</Lozenge>
        </Inline>

        {evidence && (
          <Text>
            Evidence: {evidence.room || '—'} · {evidence.start || '—'} to {evidence.end || '—'}
            {evidence.withdrawn ? ' [Withdrawn]' : ''}
            {evidence.sourceChanged ? ' [Source changed]' : ''}
          </Text>
        )}

        {row.status !== 'covered' && (
          <Stack space="space.075">
            <Text>{row.reason}</Text>
            {row.recheckMessage && (
              <Stack space="space.050">
                <Text>Ready-to-copy recheck message:</Text>
                <CodeBlock language="text" text={row.recheckMessage} />
              </Stack>
            )}
          </Stack>
        )}

        <ButtonGroup>
          <Button appearance="subtle" isDisabled={busy} onClick={() => setEditing(!editing)}>
            {editing ? 'Cancel' : evidence ? 'Update evidence' : 'Add evidence'}
          </Button>
          {evidence && (
            <Button
              appearance="subtle"
              isDisabled={busy}
              onClick={() => onToggleFlag(row.key, 'withdrawn')}
            >
              {evidence.withdrawn ? 'Restore evidence' : 'Withdraw'}
            </Button>
          )}
          {evidence && (
            <Button
              appearance="subtle"
              isDisabled={busy}
              onClick={() => onToggleFlag(row.key, 'sourceChanged')}
            >
              {evidence.sourceChanged ? 'Clear source changed' : 'Toggle source changed'}
            </Button>
          )}
        </ButtonGroup>

        {editing && (
          <Box xcss={cardStyle}>
            <Stack space="space.100">
              <Label labelFor={`room-${row.key}`}>Evidence room</Label>
              <Textfield
                id={`room-${row.key}`}
                value={evRoom}
                onChange={(e) => setEvRoom(e.target.value)}
                placeholder="e.g. HALL-B"
              />
              <Label labelFor={`start-${row.key}`}>Evidence start (ISO UTC)</Label>
              <Textfield
                id={`start-${row.key}`}
                value={evStart}
                onChange={(e) => setEvStart(e.target.value)}
                placeholder="2026-12-20T14:00:00Z"
              />
              <Label labelFor={`end-${row.key}`}>Evidence end (ISO UTC)</Label>
              <Textfield
                id={`end-${row.key}`}
                value={evEnd}
                onChange={(e) => setEvEnd(e.target.value)}
                placeholder="2026-12-20T15:30:00Z"
              />
              <Button appearance="primary" isDisabled={busy} onClick={handleSave}>
                Save evidence
              </Button>
            </Stack>
          </Box>
        )}
      </Stack>
    </Box>
  );
};

const App = () => {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [issueKey, setIssueKey] = useState('');
  const [caseData, setCaseData] = useState(null);
  const [evaluation, setEvaluation] = useState(null);

  const [proposedRoom, setProposedRoom] = useState('HALL-B');
  const [proposedStart, setProposedStart] = useState('2026-12-20T14:00:00Z');
  const [proposedEnd, setProposedEnd] = useState('2026-12-20T15:30:00Z');

  const applyResponse = (res) => {
    setIssueKey(res.issueKey || '');
    setCaseData(res.caseData || null);
    setEvaluation(res.evaluation || null);
    if (res.caseData) {
      setProposedRoom(res.caseData.proposedRoom || '');
      setProposedStart(res.caseData.proposedStart || '');
      setProposedEnd(res.caseData.proposedEnd || '');
    }
  };

  useEffect(() => {
    let active = true;
    invoke('getCase')
      .then((res) => {
        if (active) applyResponse(res);
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Failed to load RoomMove case.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const runAction = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fn();
      applyResponse(res);
    } catch (err) {
      setError(err?.message || 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDraft = () => {
    const base = caseData || createBlankCase();
    const nextCase = {
      ...base,
      proposedRoom,
      proposedStart,
      proposedEnd,
    };
    runAction(() => invoke('saveCase', { caseData: nextCase }));
  };

  const handleSaveEvidence = (key, nextEvidence) => {
    const base = caseData || {
      ...createBlankCase(),
      proposedRoom,
      proposedStart,
      proposedEnd,
    };
    const nextArrangements = base.arrangements.map((item) =>
      item.key === key ? { ...item, evidence: nextEvidence } : item
    );
    runAction(() => invoke('saveCase', { caseData: { ...base, arrangements: nextArrangements } }));
  };

  const handleToggleFlag = (key, flagName) => {
    if (!caseData) return;
    const nextArrangements = caseData.arrangements.map((item) => {
      if (item.key !== key || !item.evidence) return item;
      return {
        ...item,
        evidence: {
          ...item.evidence,
          [flagName]: !item.evidence[flagName],
        },
      };
    });
    runAction(() => invoke('saveCase', { caseData: { ...caseData, arrangements: nextArrangements } }));
  };

  if (loading) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" />
        <Text>Loading RoomMove...</Text>
      </Inline>
    );
  }

  const allCovered = evaluation?.overallStatus === 'evidence_covers_draft';

  return (
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="center">
        <Stack space="space.025">
          <Heading as="h2">RoomMove</Heading>
          {issueKey && <Text>Issue: {issueKey}</Text>}
        </Stack>
        <ButtonGroup>
          <Button appearance="primary" isDisabled={busy} onClick={() => runAction(() => invoke('loadDemo'))}>
            Load demo
          </Button>
          <Button appearance="subtle" isDisabled={busy} onClick={() => runAction(() => invoke('clearCase'))}>
            Reset / Clear
          </Button>
        </ButtonGroup>
      </Inline>

      {error && (
        <SectionMessage title="Could not save or load" appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
      )}

      {evaluation ? (
        <SectionMessage
          title={allCovered ? 'Evidence covers draft' : 'Review required'}
          appearance={allCovered ? 'confirmation' : 'warning'}
        >
          <Text>
            Covered: {evaluation.summary.covered} · Not covered: {evaluation.summary.not_covered} · Needs review:{' '}
            {evaluation.summary.needs_review}
          </Text>
          {evaluation.followUpRoles.length > 0 && (
            <Text>Follow-up roles: {evaluation.followUpRoles.join(', ')}</Text>
          )}
        </SectionMessage>
      ) : (
        <SectionMessage title="No move check saved yet" appearance="information">
          <Text>Click Load demo to test a sample room move, or enter a proposed room and time below.</Text>
        </SectionMessage>
      )}

      <Box xcss={cardStyle}>
        <Stack space="space.100">
          <Heading as="h3">Proposed Room &amp; Time</Heading>
          <Label labelFor="proposed-room">Proposed room</Label>
          <Textfield
            id="proposed-room"
            value={proposedRoom}
            onChange={(e) => setProposedRoom(e.target.value)}
            placeholder="e.g. HALL-B"
          />
          <Label labelFor="proposed-start">Proposed start (ISO UTC)</Label>
          <Textfield
            id="proposed-start"
            value={proposedStart}
            onChange={(e) => setProposedStart(e.target.value)}
            placeholder="2026-12-20T14:00:00Z"
          />
          <Label labelFor="proposed-end">Proposed end (ISO UTC)</Label>
          <Textfield
            id="proposed-end"
            value={proposedEnd}
            onChange={(e) => setProposedEnd(e.target.value)}
            placeholder="2026-12-20T15:30:00Z"
          />
          <Button appearance="primary" isDisabled={busy} onClick={handleSaveDraft}>
            Save draft
          </Button>
        </Stack>
      </Box>

      {evaluation && (
        <Stack space="space.100">
          <Heading as="h3">Access Arrangements</Heading>
          {evaluation.rows.map((row) => {
            const match = caseData?.arrangements?.find((a) => a.key === row.key);
            return (
              <ArrangementRow
                key={row.key}
                row={row}
                evidence={match?.evidence || null}
                busy={busy}
                onSaveEvidence={handleSaveEvidence}
                onToggleFlag={handleToggleFlag}
              />
            );
          })}
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
