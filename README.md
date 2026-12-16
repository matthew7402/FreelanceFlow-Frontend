# FreelanceFlow Frontend

[![CI](https://github.com/matthew7402/FreelanceFlow-Frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/matthew7402/FreelanceFlow-Frontend/actions/workflows/ci.yml)

FreelanceFlow is a workspace app for freelancers and small teams. You create a workspace, invite collaborators, organise client work into projects and discuss each project in its own real-time chat. Workspaces are activated with a Stripe subscription. This repository holds the React single-page frontend. It talks to an Express, PostgreSQL and Socket.IO API that lives in [FreelanceFlow-Backend](https://github.com/matthew7402/FreelanceFlow-Backend).

**Live demo:** https://freelance-flow-frontend.vercel.app

> There is no guest account, so you need to register before you can sign in. A new workspace starts inactive, and its owner has to activate it through Stripe Checkout before its projects can be opened.

## Features

**Accounts and sessions**
- You register with a name, email and password, then sign in.
- The JWT returned at login is stored in `localStorage` and sent as a `Bearer` token on every API request and in the Socket.IO handshake. The session survives a page refresh and is cleared on logout.
- The dashboard, workspace and project routes sit behind a `ProtectedRoute` that sends signed-out visitors to the login page.

**Workspaces**
- The dashboard lists every workspace you own or belong to. Each card shows your role (owner or member), plus an **Active** badge once the workspace's subscription is active.
- You can create a new workspace from the dashboard.

**Members and invites**
- You can invite a collaborator to a workspace by email. The API only accepts invites from the workspace owner, and the invitee must already have an account. Its success or error message is shown inline, for example when the user doesn't exist or is already a member.

**Projects**
- Each workspace has a project board. You can create a project with a name and an optional description, edit it, or delete it after a confirmation prompt. The API only lets the workspace owner delete.

**Real-time project chat**
- Opening a project loads its message history over REST, then connects to Socket.IO with the user's JWT and joins that project's room. The API only lets workspace members read or join a project's chat.
- Messages are sent over the socket and the server broadcasts them to everyone in the room, so they appear for all participants without a refresh. Your own messages are right-aligned, and the view scrolls to the newest one.

**Stripe subscription checkout**
- On an inactive workspace, the owner sees an **Activate** button. Clicking it makes the API create a Stripe Checkout session, and the browser is redirected to Stripe's hosted checkout page.
- After a successful payment Stripe returns to `/success`. That page asks the API to verify the session and mark the workspace active. An abandoned checkout lands on `/cancel`.

## Tech stack

| Area | Tools |
| --- | --- |
| UI | React 19, React Router 7, Tailwind CSS 3 |
| Build tooling | Vite 8 |
| Backend communication | axios for REST, `socket.io-client` 4 for real-time chat, `jwt-decode` |
| Testing | Vitest 4, React Testing Library, user-event, jest-dom, jsdom |
| Code quality | ESLint 9 with the `react-hooks` and `react-refresh` plugins |
| CI and hosting | GitHub Actions on Node 20 and 22, deployed on Vercel |

## Project structure

```
.
├── .github/workflows/ci.yml   # Lint, test and build on every push and PR to main
├── public/                    # Static files served as-is (favicon)
├── src/
│   ├── api/api.js             # Shared axios instance: base URL and JWT interceptor
│   ├── components/            # Navbar, ProtectedRoute, WorkspaceCard, ProjectCard
│   ├── context/
│   │   ├── AuthContext.js     # The React context object
│   │   └── AuthProvider.jsx   # Session state, persisted to localStorage
│   ├── pages/                 # Route screens: Login, Register, Dashboard,
│   │                          #   workspace, project (chat), Success, Cancel
│   ├── services/Socket.js     # Shared Socket.IO client (connects on demand)
│   ├── test/setup.js          # Test setup: jest-dom matchers, cleanup
│   ├── App.jsx                # Route table
│   └── main.jsx               # Entry point
├── .env.example               # Environment variables the app reads
├── vercel.json                # SPA rewrite so deep links resolve on Vercel
├── vite.config.js
└── vitest.config.js
```

Tests sit next to the code they cover as `*.test.js` or `*.test.jsx`.

## How it talks to the backend

**REST via axios.** `src/api/api.js` creates a single axios instance whose `baseURL` is `VITE_API_BASE_URL`. A request interceptor reads the token from `localStorage` when each request is made and sets `Authorization: Bearer <token>`, so a fresh login takes effect without a reload. The backend mounts its routes under `/api`, so the base URL includes that prefix and the paths below are relative to it.

| Method | Path | Used by |
| --- | --- | --- |
| `POST` | `/auth/register` | Register page |
| `POST` | `/auth/login` | Login page |
| `GET`, `POST` | `/workspaces` | Dashboard |
| `POST` | `/workspaces/:id/create-checkout-session` | Workspace card (Activate) |
| `GET` | `/stripe-success?session_id=…` | Success page |
| `GET`, `POST` | `/workspaces/:id/projects` | Workspace page |
| `PUT`, `DELETE` | `/workspaces/:id/projects/:projectId` | Workspace page |
| `POST` | `/workspaces/:id/invite` | Workspace page |
| `GET` | `/messages/:projectId` | Project chat (history) |

**Real-time chat via Socket.IO.** `src/services/Socket.js` creates one client for `VITE_API_SOCKET_URL` with `autoConnect: false`. Its `auth` option is a callback that reads the token from `localStorage` on every connect, so the handshake always carries the current session, including after a sign-in that happened after page load. When the project page mounts, it registers its listeners and connects. On every `connect` (including reconnects) it emits `joinProject` with the project id. It listens for `newMessage` (appended to the conversation) and `errorMessage` (shown as an alert). If the server rejects the handshake, for example because of an expired token, the header shows that chat is offline. Sending emits `sendMessage` with `{ projectId, senderId, content }`. The API takes the sender from the token, and `senderId` is kept only for older API versions. On unmount the page removes its listeners and disconnects, so the next visit opens a fresh, authenticated connection.

## Getting started

### Prerequisites

- Node.js 20.19+ or 22.12+ (the minimum Vite 8 supports)
- A running [FreelanceFlow backend](https://github.com/matthew7402/FreelanceFlow-Backend). Its README covers PostgreSQL, JWT and Stripe configuration.

### Install and run

```bash
git clone https://github.com/matthew7402/FreelanceFlow-Frontend.git
cd FreelanceFlow-Frontend
npm ci
cp .env.example .env   # then fill in the values below
npm run dev            # http://localhost:5173
```

### Environment variables

| Variable | Description | Local example |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Base URL of the REST API, including the `/api` prefix | `http://localhost:5000/api` |
| `VITE_API_SOCKET_URL` | Origin of the backend's Socket.IO server | `http://localhost:5000` |

Vite inlines these values at build time, so they must never hold secrets. Stripe sends users back to the backend's `FRONTEND_URL`, so set that to `http://localhost:5173` in the backend's `.env` when you test checkout locally.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint over the project |
| `npm test` | Run the test suite once (`vitest run`) |
| `npm run test:watch` | Re-run tests on file changes |

## Testing

The tests use Vitest and React Testing Library in a jsdom environment. They never reach a real backend: the API module is mocked, or requests resolve through a local axios adapter, and the shared Socket.IO client is replaced by a stub that records event handlers. The suite covers:

- **API client:** the base URL comes from the environment, and the stored JWT is attached as a `Bearer` header.
- **Socket client:** it stays disconnected until a page connects it, and its handshake sends the token stored at connect time.
- **Auth state:** signed-out visitors are redirected, a saved session renders protected pages immediately after a refresh, corrupt saved data is treated as signed out, and logout clears the session.
- **Login form:** it posts the credentials, saves the session and navigates to the dashboard, and alerts on a failed login.
- **Workspace page:** it renders projects from the API, deletes after confirmation, and validates, sends and reports member invites.
- **Project chat:** it loads history, joins the room after connecting and again after every reconnect, shows when the server rejects the connection, shows broadcast messages, sends messages, and disconnects on unmount.

```bash
npm test
npm run lint
```

## Continuous integration and deployment

GitHub Actions ([`ci.yml`](.github/workflows/ci.yml)) runs `npm ci`, `npm run lint`, `npm test` and `npm run build` on Node 20 and 22 for every push and pull request to `main`. The build step uses placeholder `VITE_*` values.

Vercel deploys `main` automatically. The real `VITE_*` values are set in the Vercel project, and `vercel.json` rewrites every path to the app shell, so a deep link such as `/project/12` still loads after a refresh.

## What I'd do next

- Replace the browser `prompt`, `alert` and `confirm` dialogs with in-app forms, inline validation and toasts, and add loading states.
- Handle expired tokens. The JWT expires after a day, but the client never checks expiry or reacts to `401` responses. A response interceptor that signs the user out would fix that.
- Show workspace members on the workspace page and let owners remove them.
- Add Playwright end-to-end tests against a seeded backend.

## License

[MIT](LICENSE) © 2026 Matthew Sherif
