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
                                                 Tirion Coding Agent (tirion.exe)
                                                        |
                                                 Automated Validation
                                                        |
                                            Persistent Checkpoints & Logs (runs/)
```

## Working Features

1. **SonarQube Cloud Scanner (`src/sonar.js`):** Queries real unresolved issues via SonarQube Cloud REST API with pagination, HTTP Basic authentication (`SONAR_TOKEN`), and strict error handling.
2. **Omega Multi-Agent System (`src/orchestration/workflow.js`):** Orchestrates Scanner, Prioritization, Planning, and Verification agents using `@future-agi/omega-core` and OmniRoute (`gatewayModel` + `runAgent`).
3. **Real Tirion Integration (`src/integrations/tirion.js`):** Safely invokes the actual Windows Tirion executable (`C:\Users\CHANDU\AppData\Local\Programs\tirion\tirion.exe`) via `spawn` with `shell: false` and strict argument passing (`--prompt`).
4. **Crash-Safe Checkpoints & Resumption (`src/orchestration/checkpoint.js`, `src/index.js`):** Atomic checkpoint persistence (temp file + rename) and workflow resumption via `--resume RUN_ID` to prevent duplicate processing.
5. **Timestamped JSONL Logging (`src/orchestration/checkpoint.js`):** Structured run logs stored in `runs/`.
6. **Autonomous Watch Mode (`src/index.js`):** Long-running execution loops with configurable duration and intervals, elapsed time tracking, and graceful shutdown (Ctrl+C / SIGTERM).
7. **Automated Validation & Morning Reports (`runs/`):** Runs validation checks after fixes and generates structured morning reports (`runs/<runId>-report.json`) with accurate statuses (`NO_ISSUES`, `VERIFIED`, `FAILED`).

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
- **Resume Workflow:** `node --env-file=.env src/index.js --resume RUN_ID`
- **Autonomous Watch Mode:** `node --env-file=.env src/index.js --watch --duration-hours 6 --interval-minutes 15`

## Demo Instructions

1. Configure `.env` with valid credentials.
2. Run `node --env-file=.env src/index.js --watch --duration-hours 0.02 --interval-minutes 0.005` to test watch mode.
3. Inspect generated atomic checkpoints, run logs, and morning reports inside the `runs/` directory.
