# BariBondhu: Apartment Building Management System

BariBondhu is a web app for running one apartment building in Dhaka. Residents see and pay their monthly bills,
report faults and pre-approve guests. The building manager runs billing, tickets and staff. Security guards check
guest passes at the gate, maintenance staff work through repair tickets, and the building committee sets charge
rates and approves spending.

Course project for CSE 451 Software Engineering, Autumn 2026, Independent University, Bangladesh (IUB).

## Team

| Member | ID | User class owned |
|---|---|---|
| Mahir Al Kamal | 2632711 | Resident |
| Jannatul Ferdus Nishi | 2231385 | Building Manager |
| Tawhid Bin Moslim | 2311428 | Security Guard |
| Ayesha Siddiqa | 2211155 | Committee Member |
| Adika Rahman | 2221975 | Maintenance Staff |

## Features

Each member took three features in their own user class (agreed 20 Nov 2026). This is what Release 1 delivered on
28 Nov 2026:

| Member | Built | Left out of Release 1 |
|---|---|---|
| Mahir Al Kamal | 16 Guest passes (RES-03) · 12 Report a fault (RES-02) · 6 View bill, pay online, receipt (RES-01) · and, taken over for the demo, 18 Record exit, visitors inside (SG-04, SG-07) | |
| Tawhid Bin Moslim | 17 Check a pass, record entry (SG-02, SG-03) · 19 Guard shifts (BM-09, SG-05) | 18 handed over to Mahir on 28 Nov |
| Jannatul Ferdus Nishi | 5 Monthly bills (BM-03) · 13 Assign, close and reopen tickets (BM-06, BM-07) | 21 Announcements (BM-11, RES-08): table and demo data only |
| Ayesha Siddiqa | 4 Charge rates (CM-01) · 9 Expenses and approval (BM-08, CM-02) · 10 Monthly fund summary (BM-12, RES-05) | |
| Adika Rahman | 14 Assigned tickets (MNT-01 to MNT-04) · 20 Emergency numbers (BM-10, SG-06), with Mahir · 23 In-app notifications (shared) | 15 Report an extra problem (MNT-05): test cases only |

Shared by everyone and built first: 1 Log in (RES-06, SG-01, BM-01, CM-05, MNT-06), with seed data standing in
for 2 Building setup and 3 Accounts. Also not in Release 1: 7 Cash and bank claims, 8 Unpaid dues, 11 Committee
dashboard, 22 Service feedback, and Bangla (moved to a later release in SRS v1.7). Online payment (feature 6) uses a
simulated gateway with the same flow as a real gateway sandbox (SRS v1.6); no real money moves.

## Project links

- Task board: [Trello](https://trello.com/b/eChz8VrJ)
- Wiki: see the **Wiki** tab of this repository
- Code quality: [SonarQube Cloud](https://sonarcloud.io/project/overview?id=iammahir2020_BariBondhu-Apartment-Building-Management-System)

## Project setup

The app is a Next.js project in [`code/`](code/). This is the short version; the full developer guide is in
[`code/README.md`](code/README.md): every environment variable, all the commands, the demo accounts, the folder
layout, how a request moves through the code, how to add a feature, and troubleshooting.

**Try it without installing anything:** the demo runs at <https://baribondhu.vercel.app>.

### What you need

- **Node.js 24 LTS** (`code/.nvmrc` pins it; with nvm, run `nvm use` in `code/`) and npm
- **Git**
- **The values for `code/.env.local`**: the shared Supabase database, the email account and the demo password. They
  are shared privately inside the team, never in the repository, because the repository is public.

### Run it locally

```bash
git clone https://github.com/iammahir2020/BariBondhu-Apartment-Building-Management-System.git
cd BariBondhu-Apartment-Building-Management-System/code
npm install                  # also turns on the pre-commit hook
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

Open <http://localhost:3000> and log in with one of the demo accounts, for example `bb-resident1`, `bb-guard` or
`bb-manager` (the password is `SEED_DEMO_PASSWORD` in `.env.local`). The shared database already has its tables and
demo data, so there is no migration or seed step to start.

### Check your changes

Run these in `code/` before you push. The pull request check runs the same ones:

```bash
npm run lint        # ESLint
npm run typecheck   # TypeScript
npm test            # Jest unit tests
npm run docs        # TypeDoc; fails if an export has no documentation comment
```

## Repository layout

| Path | What it holds |
|---|---|
| `docs/srs/SRS.md` | Software Requirements Specification, v1.7. This is the copy we edit |
| `archive/` folders under `docs/srs/` and `docs/sds/<class>/` | Archived Word versions, not maintained. The `.md` files are the current copies |
| `docs/srs/figures/` | Figures used in the SRS |
| `docs/srs/latex/` | LaTeX source of the SRS for the PDF (`main.tex` and `figures/`), made from `SRS.md`. Compile with XeLaTeX |
| `docs/sds/` | Software Design Specification: `SDS.md` (index and notation), one part per user class with its use case narratives and state diagrams, `system/` for the data flow diagrams, and `design-inputs-from-srs.md` (states, use case links, data flows and entities shared by all parts) |
| `docs/decisions.md` | Technology and design decisions with their reasons |
| `docs/sprint-plan/` | Sprint plan for Release 1: `feature-tickets.md` (every ticket with its owner, dates and dependencies) and `sprint-timeline.html` (the same tickets as a timeline; open it in a browser) |
| `diagrams/` | Diagram sources (`.drawio.svg`), one folder per user class, plus `system/` (data flow diagrams) and `system-administrator/` |
| `docs/ui-prototype/` | Clickable HTML prototype of every screen, in a phone and a web view (`index.html` lists them); the theme in `bb.css` is the one the app uses |
| `code/` | The Next.js app: source in `code/src/`, tests next to the code, migrations in `code/drizzle/`. See [code/README.md](code/README.md) |
| `.github/` | Pull request template and the GitHub Actions check (lint, typecheck, tests, TypeDoc, SonarCloud) |
| `sonar-project.properties` | SonarQube Cloud settings, including which files count toward test coverage |

TypeDoc writes the code's API documentation to `docs/api/` (`npm run docs` in `code/`). It is not committed; anyone
can rebuild it.

## Deliverables

| Due | Deliverable | Status |
|---|---|---|
| 2026-10-15 | SRS with user stories | Done |
| 2026-10-28 | Use case diagrams, use case narratives, state diagrams (4+ objects), DFD Level 0 | Done |
| 2026-11-10 | Language, frameworks, coding standards, documentation tool, architectural pattern | Done |
| 2026-11-28 | Two features per member built (story, UI, code, review, test) | Done: 14 features, more than 100 pull requests, 2,037 tests |
| 2026-11-28 | Final report (12 sections) and GitHub Wiki, one page per section. Hard deadline, no extension | Done: every section on the wiki |
| 2026-11-29 | Project demonstration and viva | Ready: demo at https://baribondhu.vercel.app |

## Diagrams

Each diagram is a single `.drawio.svg` file. It shows as a normal image on GitHub and in a browser, and it opens
for editing in [draw.io](https://www.drawio.com/) or the VS Code extension *Draw.io Integration*
(`hediet.vscode-drawio`). Edit the file in place and commit it; git keeps the history, so file names carry no
version numbers.

## How we work

See [CONTRIBUTING.md](CONTRIBUTING.md) for branches, commit messages and pull request reviews.
