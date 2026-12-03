# House Rental — Mobile Application & Backend API

House Rental is a mobile property rental marketplace connecting people looking for houses with landlords and property agents.

The application enables:
- **Tenants:** Search rental properties, apply filters, view details, save favourites, and request viewings.
- **Landlords & Agents:** List properties, manage availability, review viewing requests, and manage listings.

---

## 1. Technology Stack

### Mobile Application (`mobile/`)
- **Framework:** React Native with Expo (SDK 50, Managed Workflow)
- **Language:** TypeScript (strict mode enabled)
- **Navigation:** Expo Router (`mobile/app/` file-based routing)
- **Styling:** React Native `StyleSheet` with centralized design tokens
- **Typography:** Plus Jakarta Sans with native platform fallbacks
- **Design System:** Calm, trustworthy palette (Forest Green `#315C4A`, Warm Sand `#E8DCC8`, Cream `#FAF9F6`)

### Backend API (`backend/`)
- **Runtime:** Node.js & Express.js
- **Language:** TypeScript
- **Database:** SQLite for local development (`backend/prisma/dev.db`)
- **ORM:** Prisma ORM
- **Validation:** Zod for runtime request and environment variable validation
- **Architecture:** Clean modular architecture with centralized error handling

---

## 2. Project Structure

```text
house-rental/
│
├── mobile/
│   ├── app/                      # Expo Router screens and layouts
│   │   ├── _layout.tsx           # Root layout (fonts, SafeArea, StatusBar)
│   │   └── index.tsx             # Scaffolding home placeholder
│   ├── assets/                   # App icon, splash, and static assets
│   ├── src/
│   │   ├── components/           # Reusable UI primitives (Button, Input, etc.)
│   │   ├── config/               # Environment & app config
│   │   ├── services/             # Typed API client
│   │   ├── theme/                # Design tokens (colors, typography, spacing, radius)
│   │   ├── types/                # Shared TypeScript types
│   │   └── utils/                # Formatting & utility functions
│   ├── app.json                  # Expo app manifest with scheme & plugins
│   ├── package.json              # Mobile dependencies & scripts
│   └── tsconfig.json             # TypeScript configuration
│
├── backend/
│   ├── src/
│   │   ├── config/               # Zod-validated environment configuration
│   │   ├── middleware/           # Error handling & not-found middlewares
│   │   ├── types/                # Standard API response & error types
│   │   ├── app.ts                # Express app configuration & routes
│   │   └── server.ts             # Server entry point
│   ├── prisma/
│   │   └── schema.prisma         # Prisma schema configured for SQLite
│   ├── .env                      # Local environment configuration
│   ├── .env.example              # Backend environment template
│   ├── package.json              # Backend dependencies & scripts
│   └── tsconfig.json             # Strict backend TypeScript configuration
│
├── .agents/
│   ├── rules/                    # Architectural & engineering standards
│   └── skills/                   # Reusable development workflows
│
├── .gitignore                    # Git ignore rules for Node, Expo, and SQLite
├── .env.example                  # Root environment variable template
├── package.json                  # Root workspace scripts
├── PRD.md                        # Product Requirements Document (source of truth)
├── AGENTS.md                     # Engineering guidelines & instructions
└── README.md                     # Project documentation & setup guide
```

---

## 3. Getting Started

### Prerequisites
- Node.js (v18.x or v20.x LTS)
- npm (v9.x or v10.x)
- Expo Go app on mobile device or iOS Simulator / Android Emulator

### Environment Setup
1. Copy the environment template:
   ```bash
   cp .env.example .env
   cp backend/.env.example backend/.env
   ```
2. Verify the backend `.env`:
   ```env
   PORT=5000
   NODE_ENV=development
   DATABASE_URL="file:./dev.db"
   ```

### Dependency Installation
From the project root:
```bash
# Install backend dependencies
cd backend && npm install && cd ..

# Install mobile dependencies
cd mobile && npm install && cd ..
```

---

## 4. Running the Applications

### Start the Backend
From the root directory:
```bash
npm run dev:backend
```
Or directly from `backend/`:
```bash
cd backend
npm run dev
```
The server will start at `http://localhost:5000`.
Test health endpoint:
```bash
curl http://localhost:5000/api/health
```

### Start the Mobile Application
From the root directory:
```bash
npm run dev:mobile
```
Or directly from `mobile/`:
```bash
cd mobile
npm run start
```
Press:
- `i` to run on iOS Simulator
- `a` to run on Android Emulator
- `w` to open in Web Browser
- Scan the QR code using Expo Go on your mobile device

---

## 5. Type Checking & Verification

Run strict TypeScript checks across the entire repository:
```bash
# Check both projects
npm run typecheck

# Check backend only
npm run typecheck:backend

# Check mobile only
npm run typecheck:mobile
```

### Prisma & SQLite Database
Prisma manages the SQLite database located at `backend/prisma/dev.db`.
```bash
# Generate Prisma Client
npm run prisma:generate

# Explore database using Prisma Studio (when models are added)
npx prisma studio --schema backend/prisma/schema.prisma
```

---

## 6. Architecture & Development Guidelines

- **Source of Truth:** Refer to `PRD.md` and `AGENTS.md`.
- **Engineering Standards:** Follow `.agents/rules/` for API conventions, security guidelines, design tokens, and database standards.
- **Workflow:** Slices are developed sequentially: Scaffolding → Database Modeling → Authentication → Property Listings → Search & Filtering → Viewing Requests → Notifications.
