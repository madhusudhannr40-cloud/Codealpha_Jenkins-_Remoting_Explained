# Jenkins Remoting System

A web-based **Jenkins Remoting** management and monitoring application built with React, TypeScript, Tailwind CSS, Express, and SQLite. It demonstrates how a Jenkins Controller registers agents, schedules jobs by label, dispatches builds over a Remoting channel, executes steps, and collects structured logs.

---

## Architecture Overview

```text
Developer ──▶ Jenkins Controller ──▶ Remoting Channel (IRemotingTransport) ──▶ Agent ──▶ Build Execution ──▶ Results & Logs ──▶ Controller
```

### Project Structure

```text
├── server.ts                          # Express + Vite entry point (port 3000)
├── server/
│   ├── config/config.ts               # Server port, SQLite path, default settings
│   ├── db/
│   │   ├── database.ts                # SQLite connection (WAL mode, foreign keys)
│   │   └── migrations.ts              # Idempotent schema creation & initial seed data
│   ├── middleware/errorHandler.ts     # AppError, asyncHandler, centralized error handling
│   ├── controllers/                   # HTTP request/response handlers
│   ├── routes/                        # REST API route definitions
│   ├── services/                      # Business logic, scheduler, remoting transport
│   └── types/models.ts                # Backend TypeScript interfaces
└── src/
    ├── App.tsx                        # Main application router & workspace shell
    ├── components/                    # Layout, StatusBadge, ConfirmDialog, Architecture Diagram
    ├── pages/                         # Dashboard, Agents, Jobs, Builds, Build Logs, Settings
    ├── services/api.ts                # Typed REST API client
    ├── types/index.ts                 # Frontend TypeScript interfaces
    └── utils/formatters.ts            # Timestamp & duration helpers
```

---

## Real vs. Simulated Capabilities

This initial version runs in **Safe Simulation Mode** so you can explore Jenkins Remoting workflows without exposing OS shell execution or requiring external JNLP/SSH worker processes:

| Capability | Status | Details |
| :--- | :--- | :--- |
| **SQLite Persistence** | **Real** | `agents`, `jobs`, `builds`, `build_logs`, and `settings` tables with foreign keys and WAL mode. |
| **Express REST API & Validation** | **Real** | Full CRUD and build endpoints with input validation, error handling, and HTTP status codes. |
| **Job Scheduling & Label Matching** | **Real** | Controller matches job `agent_label` against `ONLINE` & `AVAILABLE` agents and locks `BUSY` state. |
| **Build State Machine** | **Real** | Tracks `QUEUED` → `RUNNING` → `SUCCESS` / `FAILURE`, timestamps, duration, and failure diagnostics. |
| **Remoting Channel (`JNLP`/`SSH`/`WEBSOCKET`)** | **Simulated** | Implemented via `SimulatedRemotingTransport` behind `IRemotingTransport` in `server/services/remotingService.ts`. |
| **Agent Nodes & Command Execution** | **Simulated** | Commands are safely interpreted line-by-line in a sandbox (no raw OS shell execution). Non-zero exit codes (`exit 1`, `false`) and unknown commands under strict validation accurately fail the build (`FAILURE`). |

### Extending to Real Jenkins Remoting

`server/services/remotingService.ts` defines the `IRemotingTransport` interface. To integrate real Jenkins Remoting (`agent.jar` over JNLP/WebSocket or SSH), implement `IRemotingTransport` with a `RealRemotingTransport` class and swap the exported `remotingTransport` instance without altering Controller scheduling, build persistence, or frontend views.

---

## Setup & Run Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start in development mode (Express + Vite middleware on port 3000):**
   ```bash
   npm run dev
   ```
   The SQLite database (`data/jenkins_remoting.db`) is automatically initialized and seeded on first startup.

3. **Type-check & build for production:**
   ```bash
   npm run lint
   npm run build
   ```

4. **Run in production mode:**
   ```bash
   NODE_ENV=production npm start
   ```

---

## REST API Endpoints

- **Dashboard & Settings**
  - `GET /api/health`
  - `GET /api/dashboard`
  - `GET /api/settings`
  - `PUT /api/settings`
- **Agents**
  - `GET /api/agents`
  - `GET /api/agents/:id`
  - `POST /api/agents`
  - `PUT /api/agents/:id`
  - `DELETE /api/agents/:id`
  - `POST /api/agents/:id/ping`
- **Jobs**
  - `GET /api/jobs`
  - `GET /api/jobs/:id`
  - `POST /api/jobs`
  - `PUT /api/jobs/:id`
  - `DELETE /api/jobs/:id`
- **Builds & Logs**
  - `GET /api/builds`
  - `GET /api/builds/:id`
  - `POST /api/builds/run/:jobId`
  - `GET /api/builds/:id/logs`
