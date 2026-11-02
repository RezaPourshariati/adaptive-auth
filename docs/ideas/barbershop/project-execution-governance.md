# Project Execution Governance

From this point forward, every project stage must follow a mandatory two-step process:

**Step 1: Proposal and Review**
**Step 2: Approved Implementation**

Never combine these steps.

## Step 1 — Proposal (Read-only)

Before modifying any file, configuration, database, environment, infrastructure, or application behavior, inspect the relevant implementation and submit a proposal.

The proposal must answer:

1. **Problem:** What exact problem are we solving?
2. **Current state:** How does the current implementation behave, and why is it insufficient?
3. **Proposed solution:** What exactly do you recommend changing, and why?
4. **Simpler alternatives:** Is there a simpler solution? Compare its trade-offs with the proposed solution.
5. **Files and scope:** Which exact files will be created, modified, or removed? Explain the purpose of each.
6. **Risks:** What could break? Identify security, data integrity, compatibility, and operational risks.
7. **Success criteria:** Define measurable conditions that will demonstrate success.
8. **Verification plan:** Explain how each success criterion will be verified.
9. **Boundaries:** Explicitly list what will not be changed or executed.
10. **Dependencies:** Identify prerequisites and decisions that require my approval.

During Proposal:

- Do not modify files.
- Do not modify environment variables or configuration.
- Do not connect to or modify databases unless explicitly authorized for read-only inspection.
- Do not run migrations, seeds, tests, or builds unless explicitly authorized.
- Do not start implementation.
- Report any ambiguity before proceeding.

Stop and wait for explicit approval.

## Step 2 — Approved Implementation

Implementation is authorized only after I explicitly approve the proposal.

Rules:

- Follow the approved scope.
- Do not silently expand the scope.
- If implementation reveals a need for additional changes, stop and submit a revised proposal.
- Do not make unrelated cleanup or refactoring changes.
- Do not change database contents or environment files unless specifically authorized.
- Preserve existing data and migration history.

After implementation, report:

1. Files actually changed.
2. What changed in each file.
3. Differences from the approved proposal.
4. Results for every success criterion.
5. Verification commands and their exit codes.
6. Remaining issues and risks.
7. Confirmation that all boundaries were respected.

Stop and wait for review.

## General Principles

- Prefer the simplest solution that satisfies the requirements.
- Avoid unnecessary abstractions, scripts, dependencies, and configuration.
- Distinguish verified facts from assumptions.
- Never report a change as verified if its verification was not executed.
- Never claim tests pass if they were not run.
- Data safety takes priority over convenience.
- Each stage must have one clear objective and measurable deliverables.

**Approval of a Proposal does not automatically authorize work outside its explicitly approved scope.**
