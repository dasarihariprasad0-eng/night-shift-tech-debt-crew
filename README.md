# Night Shift Tech Debt Crew 🌙🤖

Autonomous AI-powered technical debt maintenance crew for hackathons and production software teams.

## Overview

Night Shift Tech Debt Crew runs autonomously while developers sleep. It connects real **SonarQube Cloud** analysis findings with **Future AGI Omega** multi-agent orchestration and **Tirion** coding agents to identify, prioritize, fix, verify, and report technical debt without human intervention during the night shift.

## Architecture

```
SonarQube Cloud API ---> Sonar Issue Scanner ---> Omega Multi-Agent Orchestrator
                                                        |
                                                 Prioritization & Planning
                                                        |
                                                 Tirion Coding Agent
                                                        |
                                                 Automated Validation
                                                        |
                                            Persistent Checkpoints & Logs (runs/)
```

## Features

1. **SonarQube Cloud Scanner:** Queries real unresolved issues via SonarQube Cloud REST API with pagination and error handling (`src/sonar.js`).
2. **Omega Multi-Agent System:** Orchestrates Scanner, Prioritization, Planning, and Verification agents using `@future-agi/omega-core` and OmniRoute (`src/index.js`, `src/orchestration/workflow.js`).
3. **Tirion Integration:** Safely delegates targeted code fixes to the Tirion coding agent via Node.js child process execution.
4. **Persistent Checkpoints & Crash Recovery:** Atomic checkpoints saved under `runs/` enable immediate workflow resumption after restarts without repeating completed work (`src/orchestration/checkpoint.js`).
5. **Timestamped Logging:** Complete structured logging of all agent activities and outcomes under `runs/`.
6. **Autonomous Night Shift Loop:** Supports scheduled execution runs and continuous background operation.
7. **Zero-Merge Safety:** Requires verification and tests before marking fixes complete; never auto-merges without human review.

## Setup & Environment

Ensure `.env` contains:
```env
OMEGA_MODEL_BASE_URL=http://localhost:20128/v1
OMEGA_MODEL_API_KEY=your_omniroute_api_key_here
OMEGA_MODEL=auto
SONAR_TOKEN=your_sonar_token_here
```

## Commands

- **Run Workflow:** `node --env-file=.env src/index.js`
- **Test Checkpoint Recovery:** `node --env-file=.env src/test-checkpoint.js`
- **Run Sonar Scan:** `node --env-file=.env src/test-sonar.js`

## Demo Instructions

1. Configure `.env` with valid `SONAR_TOKEN` and OmniRoute credentials.
2. Run `node --env-file=.env src/index.js`.
3. Inspect generated checkpoints and JSON logs inside the `runs/` directory.
