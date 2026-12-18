# RoomMove

**Check which event accessibility arrangements still have valid evidence when a session moves to a new room or time—directly inside Jira and Rovo.**

[![Atlassian Forge](https://img.shields.io/badge/Atlassian-Forge-0052CC?logo=atlassian&logoColor=white)](https://developer.atlassian.com/platform/forge/)
[![UI Kit](https://img.shields.io/badge/UI-Forge%20UI%20Kit-0065FF)](https://developer.atlassian.com/platform/forge/ui-kit/overview/)
[![Rovo Agent](https://img.shields.io/badge/Rovo-Agent%20%26%20Action-6554C0)](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/)
[![Node.js 26](https://img.shields.io/badge/Node.js-26.x-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Privacy Policy](https://img.shields.io/badge/Privacy-Policy-lightgrey)](./PRIVACY.md)

> **Synthetic Data Notice:** All rooms (`HALL-A`, `HALL-B`), timestamps, arrangements, and evidence records in the built-in **Load demo** preset are **synthetic**. RoomMove never collects or stores personal user data (`accountId`, emails, or attendee details). See [PRIVACY.md](./PRIVACY.md).

---

## The Problem

When a live event session moves rooms or shifts times, accessibility commitments—such as **step-free routes**, **caption feeds**, and **onsite interpreters**—can silently become invalid. Teams often rely on scattered chat messages to re-verify them, leaving false-green checklists right before doors open.

RoomMove keeps the check on the Jira issue itself:
- Evaluates every required arrangement against the **proposed room** and **proposed UTC time window**
- Clearly separates **Covered**, **Not covered** (room mismatch or time gap), and **Needs review** (missing, withdrawn, unreadable, or changed source)
- **Never** declares a move "safe" or "approved"—it surfaces what still needs human confirmation
- Generates **ready-to-copy recheck messages** naming the exact operational role (`venue`, `AV`, or `access`)

---

## Architecture

Both the Jira issue panel and the Rovo agent share one pure, deterministic rules engine (`src/shared/evaluate.js`) and read from the same per-issue Forge Key-Value Store (`@forge/kvs`).

```mermaid
flowchart LR
    Jira["Jira Issue Panel<br/>(src/frontend/index.jsx)"] -->|invoke| Resolver["Forge Resolver<br/>(src/resolvers/index.js)"]
    Rovo["Rovo Agent: RoomMove Checker<br/>(rovo:agent)"] -->|calls check-room-move| Action["Rovo Action<br/>(src/actions/checkRoomMove.js)"]
    Resolver --> KVS[("@forge/kvs<br/>roommove:&lt;issueKey&gt;")]
    Action --> KVS
    Resolver --> Engine["Pure Rules Engine<br/>(src/shared/evaluate.js)"]
    Action --> Engine
```

---

## Key Features

- **One-Click Demo Preset (`Load demo`)**: Populates a realistic move to `HALL-B` (`2026-12-20T14:00:00Z` – `2026-12-20T15:30:00Z`) showing all three statuses at once:
  - **Step-free route (`venue`)** → `Covered` (`HALL-B`, `13:45Z`–`16:00Z`)
  - **Caption feed (`AV`)** → `Not covered` (recorded for `HALL-A`, room mismatch)
  - **Onsite interpreter (`access`)** → `Needs review` (no evidence attached)
- **Custom Room & Time Editor**: Enter any room code and ISO UTC start/end timestamps and save the draft.
- **Inline Evidence Controls**: Add or update evidence per row, **Withdraw / Restore** evidence, or **Toggle source changed** to test every failure rule live.
- **Ready-to-Copy Recheck Messages**: Every non-covered row renders a copy-ready message naming the responsible role (`venue`, `AV`, or `access`), target room/time, and what to confirm.
- **Rovo Agent Parity**: Ask **RoomMove Checker** in Jira's Ask Rovo chat to check any issue key and receive the exact same status, follow-up roles, and recheck messages.

---

## Forge Modules & Permissions

| Module / Scope | Key | Purpose |
| :--- | :--- | :--- |
| `jira:issuePanel` | `roommove-hello-world-issue-panel` | Native UI Kit (`@forge/react`) panel on Jira issues |
| `rovo:agent` | `roommove-agent` | **RoomMove Checker** agent wired to `check-room-move` |
| `action` | `check-room-move` | Read-only (`GET`) action returning `evaluate()` JSON |
| `function` | `resolver`, `checkRoomMoveFn` | Backend handlers in `src/index.js` (`nodejs26.x`) |
| `storage:app` | `@forge/kvs` | Per-site key-value store (`roommove:<issueKey>`) |

---

## Project Structure

```text
RoomMove/
├── manifest.yml                 # Forge modules, functions, runtime, and storage:app scope
├── package.json                 # Dependencies and lint script
├── PRIVACY.md                   # Privacy policy
├── src/
│   ├── index.js                 # Exports resolver handler and checkRoomMove action
│   ├── shared/
│   │   └── evaluate.js          # Pure deterministic rules engine (shared by UI & Rovo)
│   ├── resolvers/
│   │   └── index.js             # getCase, saveCase, loadDemo, clearCase (@forge/kvs)
│   ├── actions/
│   │   └── checkRoomMove.js     # Rovo action handler reusing evaluate() + @forge/kvs
│   └── frontend/
│       └── index.jsx            # UI Kit (@forge/react) issue panel
└── tests/
    └── evaluate.test.mjs        # Node unit tests covering all evaluation rules
```

---

## Local Setup, Testing & Deployment

### Prerequisites
- **Node.js** `22+` (Forge runtime configured as `nodejs26.x` in `manifest.yml`)
- **Atlassian Forge CLI** (`npm install -g @forge/cli`) logged in via `forge login`

### 1. Install dependencies & run checks
```bash
npm install
npm run lint
node --test tests/evaluate.test.mjs
forge lint
```

### 2. Deploy & install on your Jira site
```bash
# Deploy to development (include --approve MAJOR_VERSION_RULE on first deploy with storage:app)
forge deploy -e development --approve MAJOR_VERSION_RULE

# Install (or upgrade an existing installation) on your Jira site
forge install -e development
# or, if already installed:
forge install --upgrade -e development
```

### 3. Try it in Jira
1. Open any Jira issue (e.g., `ROOM-1`) and open the **RoomMove** panel under **Apps**.
2. Click **Load demo** to see `Covered`, `Not covered`, and `Needs review` side by side.
3. Open **Ask Rovo**, select **RoomMove Checker**, and ask: *"Check RoomMove status for ROOM-1"*.

---

## Privacy & License

- **Privacy Policy:** [PRIVACY.md](./PRIVACY.md)
- **License:** MIT
