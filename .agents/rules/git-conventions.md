# Git Conventions — House Rental

This document defines the Git workflows, branching models, commit message specifications, and repository safety practices for the **House Rental** project.

---

## 1. Branch Naming Strategy

All branch names must be lowercase, use kebab-case, and follow the format:
```text
<type>/<scope>-<short-description>
```

### 1.1 Types
- `feat/`: A new feature slice or capability.
- `fix/`: A bug fix.
- `refactor/`: Code refactoring without behavioral changes.
- `test/`: Adding or improving test coverage.
- `docs/`: Documentation additions or updates.
- `chore/`: Build configuration, dependencies, or toolchain changes.

### 1.2 Examples
- `feat/auth-jwt-refresh`
- `feat/property-listing-crud`
- `feat/search-filter-api`
- `feat/viewing-request-workflow`
- `fix/property-ownership-idor`
- `fix/mobile-empty-state-retry`
- `test/viewing-request-authorization`
- `docs/api-specification`

---

## 2. Commit Message Conventions

Commit messages must follow the **Conventional Commits** specification. Clear, structured commit messages maintain a readable history and simplify auditing.

### 2.1 Format
```text
<type>(<scope>): <subject>

[optional body]

[optional footer(s)]
```

### 2.2 Rules
- **Type:** `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `perf`, `style`.
- **Scope:** The affected domain module or layer: `auth`, `property`, `viewing`, `favourite`, `notification`, `search`, `mobile`, `database`, `api`.
- **Subject:** Imperative mood, lowercase, no trailing period, maximum 72 characters.
  - Good: `feat(property): add property creation endpoint`
  - Bad: `added property creation endpoint.`
  - Bad: `Feat: Property Creation`
- **Body:** Optional explanation of *what* changed and *why* (not *how*).

### 2.3 Concrete Examples
```text
feat(auth): implement refresh token rotation and logout endpoint
feat(property): add property creation with Zod validation
feat(search): add filter by price range and property type
fix(auth): prevent invalid refresh token reuse
fix(viewing): reject requests for unavailable properties
test(property): add ownership IDOR authorization tests
docs: update API setup instructions and environment variables
chore(database): add index on property status and createdAt
```

---

## 3. Atomic Commits & Commit Sizing

- **One Change per Commit:** Each commit must represent a single logical change. Do not bundle unrelated changes (e.g., fixing an auth bug while refactoring property search filters) into a single commit.
- **Separation of Layers:** Separate database migrations, backend API implementations, and mobile screen changes into distinct commits.
- **Working Tree State:** Every commit on `main` must pass type-checking and tests. Never commit knowingly broken code.

---

## 4. What Must NEVER Be Committed

The following files and patterns must never be committed to Git. Ensure they are listed in `.gitignore`:

```text
# Environment & Secrets
.env
.env.*
!.env.example
*.pem
*.key
*.cert

# Dependencies
node_modules/
.pnp
.pnp.js

# Build Outputs & Bundles
dist/
build/
.expo/
.expo-shared/
web-build/

# Testing & Coverage
coverage/
*.lcov

# Logs & Temporary Files
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*
.DS_Store
Thumbs.db
.cache/

# Local Database Files
*.sqlite
*.sqlite-journal
*.dump
```

If a secret or credential is inadvertently committed, it must be considered permanently compromised and rotated immediately.

---

## 5. Pull Request Standards

Every pull request (PR) should be focused on a single feature slice or bug fix and include:

1. **Title:** Follows Conventional Commit style (e.g., `feat(property): implement property creation and image upload`).
2. **Summary:** Concise description of the changes introduced.
3. **PRD Traceability:** Explicit list of requirements addressed (e.g., satisfies `PRD.md FR-03, FR-14`).
4. **Verification Evidence:**
   - Confirmation that `npm run typecheck`, `npm run lint`, and all tests pass.
   - For mobile UI changes: include screenshots or recordings demonstrating the 4 UI states (loading, empty, error, success).
5. **Checklist:**
   - [ ] No hardcoded secrets or environment variables.
   - [ ] Backend authorization and input validation implemented and tested.
   - [ ] Relevant documentation and `.env.example` updated.
   - [ ] No regression in existing tests.

---

## 6. History Management & Safety

- **No Force Pushes:** `git push --force` to `main`, `staging`, or shared branches is strictly prohibited. Use `--force-with-lease` only on private feature branches when rebasing.
- **Linear or Clean Merges:** Prefer rebase or squash-and-merge workflows to maintain a readable, bisectable history.
- **Documentation Sync:** When schema, endpoints, or environment variables change, update `README.md` and related docs in the same PR.
