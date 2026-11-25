# Phase 5B — Product Scope Proposal (Read-Only)

We are preparing to move forward with Phase 5B of the Barbershop application.

Your task is to inspect the current implementation, understand the existing product capabilities, identify meaningful gaps, and prepare a concrete Phase 5B Product Scope Proposal.

**This is a proposal-only stage. Do not implement anything.**

## 1. Project Context

The Barbershop application currently lives inside the AdaptiveAuth monorepo:

`apps/barbershop`

Technology stack:

- Nuxt 4
- Vue 3
- TypeScript
- PostgreSQL
- Drizzle ORM
- PrimeVue 4
- Tailwind CSS v4

The application is intended to become a practical barbershop management and online booking product, with the possibility of evolving into a multi-business SaaS product in the future.

The current product direction:

- Mobile-first customer booking experience.
- Guest booking without mandatory account creation.
- Staff dashboard for daily shop operations.
- Configurable business settings.
- A single scheduling engine as the source of truth.
- Clear separation between public customer-facing APIs and authenticated staff operations.
- Avoid unnecessary complexity and speculative infrastructure.

## 2. Completed Work — Establish the Actual Baseline

Review the existing codebase and documentation. Do not rely only on this summary; verify the actual implementation.

The following areas have already been implemented:

### Foundation

- Nuxt application foundation.
- PostgreSQL and Drizzle integration.
- Development and test database separation.
- Dedicated test database (`barbershop_test`).
- Explicit test database target validation and safeguards.
- Migration setup and database isolation protections.

### Scheduling and Business Operations

- Services and service configuration.
- Staff and barber management foundations.
- Business hours and availability.
- Centralized scheduling engine.
- Appointment creation and conflict prevention.
- Walk-in appointments.
- Calendar blocks.
- Staff calendar and appointment management.
- Appointment status transitions.
- Time-off management with owner-only mutations.

### Public Booking

- Guest booking without login.
- Service and barber selection.
- Any Barber assignment.
- Public availability and timeline.
- 21-day booking horizon.
- Responsive booking experience.
- Server-side price and duration snapshots.
- Conflict handling when a selected slot is no longer available.

### Phase 5A

- Owner-only authorization for time-off mutations.
- Guest booking management tokens.
- Hashed token storage.
- Customer booking management page.
- Guest cancellation according to configurable cancellation notice rules.
- Concurrent cancellation protection.
- Separate in-process rate limiting for booking management operations.

### UI Modernization

- Warm paper / ink / copper visual identity.
- Responsive public booking experience.
- Modernized staff pages.
- Custom public barber timeline.
- Mobile and desktop layout refinements.

### Database Isolation Stages 1–11

- Development and test database separation.
- Explicit test database configuration.
- Database target validation.
- Migration safeguards.
- Dedicated test database.
- Isolation tests and documentation.

The database isolation work is complete. Do not propose another infrastructure-hardening phase unless you discover a concrete, demonstrable issue.

## 3. Your Main Task

Inspect the project and produce a proposal answering these questions:

### A. Current Product Assessment

1. What can the application currently do?
2. Which capabilities are fully implemented?
3. Which capabilities are partially implemented?
4. Which expected capabilities are missing?
5. Are there any usability or workflow gaps that materially affect real-world barbershop operations?

Distinguish between:

- Implemented and verified.
- Implemented but not fully verified.
- Partially implemented.
- Not implemented.
- Unknown or requiring further investigation.

Do not label something missing before checking whether it already exists.

### B. Identify Valuable Product Improvements

Evaluate the following areas. These are investigation topics, not mandatory implementation requirements.

#### 1. Customer Booking Management

- Booking confirmation experience.
- Viewing booking details.
- Managing and cancelling bookings.
- Customer access to booking management links.
- Error handling and usability.
- Potential limitations of the current management-token approach.

#### 2. Notifications

- SMS booking confirmation.
- SMS booking management links.
- Appointment reminders.
- Cancellation notifications.
- Notification preferences and configuration.
- Potential SMS provider integration.

Do not assume a provider or implementation approach without evaluating the current architecture and practical requirements.

#### 3. Customer Management

- Identifying returning customers.
- Customer records based on phone numbers.
- Appointment history.
- Internal customer notes.
- Customer search.
- Privacy and access-control considerations.

Keep guest booking friction low. Do not assume mandatory customer registration is desirable.

#### 4. Dashboard and Daily Operations

- Daily appointment overview.
- Appointment filtering and search.
- Staff-specific views.
- Walk-in workflows.
- Customer lookup.
- Operational statistics.
- Improvements to common staff workflows.

#### 5. Business Configuration

- Cancellation rules.
- Booking horizon.
- Working hours.
- Service duration and pricing.
- Staff availability.
- Other settings that should reasonably be configurable by the owner.

Do not duplicate existing configuration capabilities.

#### 6. Reporting and Business Insights

Evaluate whether useful basic reports should be included, such as:

- Appointment counts.
- Completed and cancelled appointments.
- Staff activity.
- Service popularity.
- Basic revenue estimates based on recorded appointments.

Clearly distinguish actual recorded revenue from estimated revenue. Do not introduce financial reporting that cannot be supported by existing data.

### C. SaaS Product Perspective

Evaluate the proposed features from the perspective of a product that may eventually serve multiple independent barbershops.

For each proposed feature, consider:

- Does it provide value to a typical barbershop?
- Is it specific to the current shop or reusable across businesses?
- Does it introduce tenant-isolation or authorization requirements?
- Does it create unnecessary complexity at the current stage?
- Is it worth implementing now or later?

Do not implement multi-tenancy or redesign the architecture in this phase merely because SaaS is a future possibility.

### D. Prioritization

Classify potential work into:

- **P0 — Essential:** Required for a usable and reliable product.
- **P1 — High Value:** Strong practical value and appropriate for Phase 5B.
- **P2 — Later:** Useful but not necessary yet.
- **Out of Scope:** Should not be part of the current development roadmap.

For every proposed feature, explain:

- The problem it solves.
- Why it matters.
- Whether an existing implementation already covers part of it.
- Estimated implementation complexity: Low / Medium / High.
- Dependencies.
- Main risks or design considerations.

### E. Recommended Phase 5B Scope

Based on your investigation, recommend a coherent and realistically achievable Phase 5B scope.

Do not simply include every possible feature.

The recommended scope should:

- Prioritize practical value.
- Avoid duplicating existing functionality.
- Keep the application maintainable.
- Avoid unnecessary dependencies.
- Preserve the existing scheduling architecture.
- Avoid introducing premature SaaS complexity.

Provide a clear list of what should be implemented in Phase 5B and what should explicitly be postponed.

### F. Implementation Breakdown

For each recommended feature, provide:

1. Feature objective.
2. User-facing behavior.
3. Backend/domain changes.
4. API changes or new endpoints, if needed.
5. Database changes or migrations, if needed.
6. UI changes.
7. Authorization and privacy requirements.
8. Acceptance criteria.
9. Required tests.

Organize the work into logical implementation stages (for example, 5B.1, 5B.2, etc.).

Stages must have clear boundaries and should be independently reviewable.

Do not invent implementation details where the current architecture needs further inspection. Mark those decisions as open questions.

## 4. Important Existing Architectural Constraints

Preserve these principles unless you identify a concrete reason to recommend a change:

- The existing scheduling engine remains the single source of truth.
- Do not create a second scheduling or availability implementation.
- Public APIs must not expose customer PII unnecessarily.
- Business identity for authenticated staff operations must come from the authenticated session, not client-supplied business IDs.
- Owner-only operations must remain properly protected.
- Guest booking must remain possible without account creation.
- Server-side pricing and duration snapshots must remain authoritative.
- Time calculations must respect the shop's local timezone and DST.
- Database changes must use proper Drizzle migrations.
- Tests must use the dedicated test database, never silently fall back to the development database.
- Preserve the existing public and staff calendar design unless a concrete usability problem justifies a change.

## 5. Explicitly Out of Scope for This Proposal

Do not make these features mandatory for Phase 5B:

- Online payments or deposits.
- Advanced loyalty and rewards systems.
- Product inventory and e-commerce.
- Native mobile applications.
- Multi-branch management.
- Full multi-tenant SaaS implementation.
- Complex marketing automation.
- Unnecessary infrastructure or security rewrites.

You may mention them as future roadmap items if relevant.

## 6. Strict Execution Rules

**READ-ONLY MODE — NO IMPLEMENTATION**

You must not:

- Modify application source code.
- Create or modify database schemas.
- Generate or apply migrations.
- Modify environment files.
- Modify database records.
- Run destructive commands.
- Install or update dependencies.
- Change project configuration.
- Modify tests.
- Create commits or push changes.

You may inspect source code, documentation, migrations, and existing tests. You may run non-destructive inspection commands and existing read-only checks if necessary.

Do not start Phase 5B implementation.

## 7. Required Deliverable

Create a Markdown proposal document at:

`apps/barbershop/docs/PHASE_5B_PRODUCT_SCOPE_PROPOSAL.md`

The document must contain:

1. Executive Summary.
2. Verified Current Product Baseline.
3. Implemented / Partial / Missing Feature Matrix.
4. Product Gaps and Opportunities.
5. SaaS Reusability Assessment.
6. Prioritized Feature List.
7. Recommended Phase 5B Scope.
8. Explicitly Deferred Features.
9. Proposed Implementation Stages.
10. Acceptance Criteria and Testing Strategy.
11. Database, API, UI, and Domain Impact.
12. Risks, Dependencies, and Open Questions.
13. Final Recommendation.

Also provide a concise completion report in your response.

The report must explicitly confirm:

- No source code was modified.
- No database schema or data was changed.
- No migrations were created or applied.
- No dependencies were installed or updated.
- No commits or pushes were made.

If you discover that an important part of the current implementation cannot be verified, state that clearly rather than making assumptions.

**Stop after producing the proposal. Wait for our review and explicit approval before implementing anything.**
