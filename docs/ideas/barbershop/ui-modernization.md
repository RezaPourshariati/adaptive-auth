# UI Modernization & Public Booking Timeline — Pre-Phase 5A

## Role

Act as a senior product designer, senior frontend engineer, and UI architecture specialist.

Your task is to elevate the existing Crypto Barbershop application into a polished, premium, modern, production-quality booking experience. Think beyond simply replacing native HTML elements with a component library. Make thoughtful product and design decisions, establish a consistent visual system, and deliver an interface that feels intentional, refined, responsive, and easy to use.

You have creative freedom over the visual direction and interaction design, provided that the result remains suitable for a professional barbershop, respects the existing architecture, and meets all requirements below.

This is a dedicated UI modernization phase before Phase 5A. Do not begin Phase 5A or introduce its functionality.

---

## 1. Start by inspecting the existing project

Before making changes, inspect the actual repository and current implementation.

At minimum, examine:

- `apps/barbershop/package.json` and the root workspace configuration.
- The current Nuxt 4 configuration and installed PrimeVue 4 packages.
- PrimeVue theme configuration, CSS imports, global styles, design tokens, and existing UI components.
- The public homepage and public booking flow.
- The staff dashboard, staff calendar/resource timeline, and business configuration pages.
- Existing public booking API routes, availability queries, booking validation, and confirmation flow.
- Existing responsive behavior, accessibility, loading states, error handling, and empty states.
- Existing tests and documentation relevant to these areas.

Determine which PrimeVue 4 capabilities are already installed and configured. Do not assume that a package is configured correctly merely because it appears in `package.json`.

If a design or implementation decision depends on existing code, inspect that code before deciding.

Write a concise implementation plan based on the real repository state. Then proceed with implementation; do not stop after producing an audit or a mockup unless a genuine blocker prevents safe progress.

## 2. Overall visual direction

Create a distinctive, premium, contemporary barbershop experience.

The design should feel:

- Modern and polished rather than generic.
- Premium and confident without being unnecessarily flashy.
- Visually rich but restrained and easy to navigate.
- Consistent across public pages, booking flows, and staff-facing interfaces.
- Carefully designed for both mobile and desktop.
- Accessible and functional, not just visually attractive.

Explore a cohesive visual language using:

- Thoughtful typography and hierarchy.
- A refined color palette appropriate for a premium barbershop.
- Soft, rounded cards and surfaces.
- Carefully controlled shadows, borders, and depth.
- Consistent spacing and alignment.
- Elegant hover, focus, selected, disabled, and loading states.
- Subtle transitions where they improve usability.
- Clear visual distinction between primary actions and secondary information.

A dark, premium visual direction with carefully chosen warm accent colors is a reasonable starting point, but you may choose a better cohesive direction after inspecting the existing branding.

Use a card-based, softly rounded visual language. Avoid excessive decoration, meaningless bubbles, gradients everywhere, oversized empty areas, and generic template-like layouts.

The result should look like a deliberately designed product, not a collection of unrelated component-library defaults.

Do not invent business credentials, testimonials, ratings, awards, or claims that are not supported by the existing application.

## 3. Establish a consistent design system

Create or refine a lightweight, maintainable design system appropriate for this project.

Define reusable tokens and patterns for:

- Brand and semantic colors.
- Typography.
- Spacing.
- Border radii.
- Shadows and surfaces.
- Focus indicators.
- Breakpoints and responsive behavior.
- Buttons, form fields, cards, tabs, badges, dialogs, and feedback messages.

Use PrimeVue 4 for standard interface components where it genuinely improves consistency and maintainability.

Inspect the installed PrimeVue 4 integration and configure it correctly for Nuxt 4, including the theme and CSS setup required by the installed versions.

Avoid duplicate theme systems, conflicting global styles, unnecessary dependencies, and extensive one-off overrides.

Do not convert every native HTML element into a PrimeVue component simply for the sake of using PrimeVue. Semantic HTML and custom CSS remain appropriate where they offer a better result.

Keep shared components focused and reusable. Do not introduce an unnecessarily complicated design-system abstraction.

## 4. Redesign the public homepage

The homepage should become a polished, functional entry point to the business and its booking experience.

It should include the following elements where supported by the current data and product requirements:

### A. Premium hero section

Create a compelling first impression with:

- Clear brand identity.
- Strong headline and concise supporting copy.
- A prominent booking call to action.
- Appropriate visual composition and responsive layout.
- Secondary information or navigation only where useful.

Use existing assets when available. If additional visual assets are necessary, first determine whether they can be obtained from existing project resources. Do not add unrelated assets or introduce large dependencies without justification.

### B. Public appointment timeline

The booking timeline must be a prominent, meaningful part of the homepage, not merely a link to a separate booking page.

The timeline should allow visitors to understand barber availability and discover a suitable appointment without navigating through an unnecessarily complicated process.

Design the homepage and booking flow as one coherent experience. Reuse existing booking functionality and share UI components where appropriate, but do not duplicate or fork scheduling business logic.

### C. Supporting homepage sections

Improve the presentation of existing business information, services, staff, and booking guidance where the current data supports them.

Do not create empty sections just to make the page longer. Do not fabricate business information.

Keep the primary booking action visually prominent.

## 5. Public booking timeline: horizontal time axis, vertical barber rows

This is a core requirement.

Implement a modern, custom public resource timeline with:

- **Horizontal axis:** time of day.
- **Vertical axis:** barbers, one row per barber.
- **Timeline blocks:** appointments or availability intervals represented in their correct time positions and durations.
- **A stable time header:** aligned with the corresponding timeline grid.
- **A stable barber-label column:** barber names remain readable while the timeline scrolls horizontally.
- **Vertical scrolling:** visitors can explore additional barbers without squeezing all barbers into increasingly narrow columns.
- **Controlled horizontal scrolling:** visitors can explore the day's hours without compressing the entire working day into an unreadable width.

Use the existing staff calendar/resource-timeline implementation as a reference for the established scheduling model and any reusable layout techniques. However, do not blindly copy the staff calendar or compromise the public booking experience to reuse its UI.

The reference image supplied during this conversation illustrates the general concept of a horizontal timeline with items arranged along it. It is inspiration for the orientation and information layout only. It is not a visual specification. Do not reproduce its appearance literally.

### Timeline behavior

The public timeline must:

1. Display the selected business-local date.
2. Show the working-day timeline using the configured business hours.
3. Display all relevant barbers as vertically stacked rows.
4. Position intervals according to their actual start and end times.
5. Represent available, booked, blocked, and out-of-hours periods distinctly where applicable.
6. Make available appointment choices clearly identifiable and interactive.
7. Allow customers to select a valid available time and continue through the existing booking flow.
8. Make the selected date, barber, service, and time easy to understand.
9. Include a clear legend or other accessible explanation of availability states.
10. Provide sensible loading, error, empty, and unavailable states.
11. Avoid showing the names, phone numbers, or other personal details of existing customers.
12. Prevent the UI from implying that a time is guaranteed until the server successfully confirms the reservation.

Use the current scheduling and availability APIs as the source of truth.

Do not fabricate available intervals in the frontend or derive booking availability using a separate set of business rules.

### Important: service duration

Availability must account for the selected service's duration.

For example, a time that can accommodate a 30-minute service may not accommodate a 60-minute service. The public timeline must not present an appointment as bookable if the existing scheduling rules would reject it for the selected service.

If the existing API does not expose sufficient information for a correct and privacy-safe timeline, inspect the application architecture and implement the smallest appropriate API adjustment. Keep the public response limited to information necessary for booking and displaying availability.

### Time-grid implementation

Prefer a custom CSS Grid or similarly maintainable layout for the resource timeline.

Ensure that:

- The time header and barber rows remain aligned.
- Barber labels do not drift away from their corresponding rows.
- Scrolling works predictably.
- Appointment blocks accurately reflect their durations.
- Overlapping or adjacent intervals are handled consistently with the existing scheduling model.
- Long working days remain usable on ordinary desktop screens.
- The implementation does not rely on a large scheduling library unless the existing project already has a justified dependency.

Do not replace the existing scheduling engine with frontend calculations.

## 6. Two-week date navigator

Provide a polished, compact navigator for the next 14 business-local calendar dates.

This navigator should work together with the daily timeline, rather than being a separate, disconnected calendar.

Requirements:

- Display 14 consecutive business-local dates within the existing public booking horizon.
- Clearly distinguish today, the selected date, available dates, dates with limited availability, and dates with no bookable times where this information can be reliably determined.
- Provide accessible previous/next navigation or another clear way to move through date ranges.
- Make each date easy to select on touch screens.
- Update the daily timeline when the selected date changes.
- Preserve consistent date and timezone handling with the existing scheduling implementation.
- Handle closed days and dates without availability honestly.
- Clearly indicate when a date is outside the bookable horizon.

The existing public booking horizon is 21 business-local calendar dates, including today. Preserve that policy unless the current code demonstrates a documented, intentional change. The initial navigator can show 14 dates and allow the customer to explore the remaining dates within the existing horizon.

Do not label a two-week strip as a full monthly calendar. If a conventional month view is already present and useful, it may remain available as an alternative, but do not add a redundant full-month view without a clear UX benefit.

Date-level availability indicators must be based on actual availability data or a reliable existing endpoint. Do not estimate availability from whether the business is open alone.

## 7. Responsive behavior: desktop and mobile are different experiences

Do not merely shrink the desktop layout to fit a phone.

### Desktop and laptop

Use the full resource timeline:

- Multiple barber rows visible together.
- Horizontal time axis.
- Readable, persistent barber labels.
- A synchronized time header.
- Vertical scrolling through barbers when needed.
- Horizontal scrolling through time when needed.
- Adequate space for appointment blocks and readable labels.

The number of barbers must not force every barber into a narrower column. Adding barbers should primarily increase vertical content.

### Mobile

Design a deliberate mobile-first booking experience:

- A compact, horizontally navigable date strip.
- A clear barber selector using tabs, cards, or another appropriate touch-friendly pattern.
- A focused timeline for the selected barber, rather than squeezing every barber into a tiny multi-row grid.
- Readable horizontal time navigation.
- Large enough interactive targets.
- Clearly visible selected date, barber, service, and time.
- A straightforward route to the next booking step.
- No accidental page-wide horizontal overflow.
- No dependence on hover to reveal important information.

The desktop resource timeline may be replaced by a focused, single-barber timeline on mobile. Preserve the same underlying availability rules and booking behavior.

Test the actual layout at narrow mobile widths, including approximately 320–375 px and 390 px, as well as tablet and desktop sizes.

## 8. Booking interaction and customer experience

Preserve the existing public booking contract and guest-first product model.

The public booking flow currently supports guest bookings without requiring account creation. Do not introduce mandatory login, OTP verification, customer accounts, payment, or deposits as part of this phase.

Keep the flow straightforward:

1. Choose a service.
2. Choose a barber or Any Barber, where supported.
3. Choose a date.
4. Select a valid available time.
5. Enter the required customer information.
6. Review and confirm the appointment.
7. Show a clear confirmation state based on the actual server response.

Adapt the visual order if usability testing or the existing architecture supports a better sequence, but do not introduce unnecessary steps.

If the user changes the service, barber, or date, ensure that any previously selected time is revalidated or cleared as appropriate.

Handle conflicts and unavailable times gracefully. If another visitor books a selected time first, explain the situation and allow the customer to choose another time.

Do not claim that a booking succeeded until the server confirms it.

Preserve the existing confirmation behavior and avoid exposing guest personal information in URLs or public availability responses.

## 9. Modernize existing pages consistently

Review and improve the current UI across the following areas where they exist:

- Public homepage.
- Public booking flow and confirmation state.
- Staff dashboard and staff resource timeline.
- Business configuration pages.
- Service management forms.
- Barber/staff management forms.
- Business hours and relevant settings.
- Shared navigation, menus, dialogs, and feedback messages.

Do not redesign every page from scratch if a focused improvement is enough.

Use consistent tokens, typography, form styling, responsive rules, and interaction patterns.

For the staff calendar, preserve its existing custom resource-timeline architecture unless the repository audit reveals a concrete reason to change it. Do not replace the staff calendar with a generic PrimeVue table or unrelated calendar widget.

The public timeline and staff timeline may share low-level layout primitives where that is safe, but their data presentation and interactions should remain appropriate to their different audiences.

## 10. Accessibility and interaction quality

Treat accessibility and interaction states as part of the implementation, not as optional polish.

Ensure:

- Semantic page structure and heading hierarchy.
- Keyboard-accessible date navigation, barber selection, and appointment selection.
- Visible focus states.
- Appropriate accessible names for controls.
- Adequate text contrast.
- Statuses that are not communicated through color alone.
- Screen-reader-friendly labels for dates, times, and availability.
- Reduced-motion support where relevant.
- No important functionality that works only on hover.
- Clear feedback for loading, validation errors, booking conflicts, and success.

Use appropriate PrimeVue accessibility features when using its components, while verifying the behavior in the actual application.

## 11. Architectural constraints and scope boundaries

This is a frontend/UI modernization phase. Preserve the existing application architecture and domain logic.

Do not:

- Start Phase 5A.
- Introduce customer accounts, OTP, notifications, payments, or deposits.
- Rewrite the scheduling engine.
- Change booking confirmation or cancellation policies.
- Change the existing booking horizon without a documented reason.
- Add a new database schema or migrations merely to support visual changes.
- Weaken server-side validation or authorization.
- Expose customer PII through public endpoints.
- Move business logic into Vue components.
- Add a large calendar library without a concrete, documented justification.
- Introduce unrelated dependencies.
- Remove existing tests or weaken their assertions.
- Replace a working feature simply because another implementation looks cleaner.
- Use fabricated booking data as if it were live data.

Preserve the current Nuxt 4, TypeScript, Drizzle/PostgreSQL, API, and workspace conventions.

Reuse existing PrimeVue 4 packages where appropriate. If a new dependency or API change is genuinely necessary, explain why and keep the change minimal.

Keep the implementation maintainable and consistent with the current repository structure.

## 12. Verification requirements

After implementation, run the relevant project checks using the repository's actual scripts and documented setup.

At minimum, verify:

- Lint.
- Type checking.
- Production build.
- Existing unit and integration tests relevant to the changed areas.
- Existing PostgreSQL integration tests where the required database is available.
- Public booking behavior.
- Availability and service-duration correctness.
- Booking-conflict handling.
- Date and timezone behavior.
- Desktop timeline alignment and scrolling.
- Mobile layout and touch interactions.
- No unintended horizontal overflow outside the intended timeline viewport.
- No regressions to the staff dashboard or existing booking flow.

Do not report checks as passing unless they were actually executed.

If a required test cannot be run because an environment dependency is unavailable, state exactly what could not be verified and why. Do not conceal failures or change test assertions just to obtain a green result.

## 13. Definition of done

This phase is complete when:

- The homepage has a coherent, premium, modern visual design.
- PrimeVue 4 is correctly configured and used selectively where appropriate.
- A functional public resource timeline is integrated into the homepage.
- Barbers are represented as vertical rows and time runs horizontally.
- The 14-day date navigator and daily timeline work together.
- The interface adapts deliberately to desktop and mobile.
- Public availability comes from the existing server-side scheduling rules.
- The booking flow remains guest-first and functionally correct.
- Existing staff-facing pages have a consistent visual language without losing their specialized functionality.
- Accessibility, loading, error, and empty states have been addressed.
- Relevant tests and quality checks have been executed and their results reported.
- No Phase 5A functionality has been started.

## 14. Final report

When finished, provide a concise but substantive report containing:

1. The actual project/UI state discovered during the audit.
2. The final design direction and key UX decisions.
3. The pages and components changed.
4. The PrimeVue 4 configuration and usage decisions.
5. How the public timeline, 14-day navigator, and mobile layout work.
6. Any API or dependency changes and why they were necessary.
7. Tests and quality checks actually executed, including results.
8. Any remaining limitations, known issues, or follow-up recommendations.
9. Explicit confirmation that Phase 5A was not started.

Prioritize a high-quality, cohesive user experience and sound engineering over maximizing the number of components changed. Make informed design decisions, verify them in the actual application, and deliver a working implementation rather than a superficial visual refresh.
