Approved. Proceed with the UI modernization phase before Phase 5A, incorporating the decisions below.

### Approved decisions

- Preserve and refine the existing warm-paper, ink, and copper visual identity. Do not switch to a dark marketing theme without a compelling, evidence-based reason.
- Establish a cohesive, premium, modern design system and configure/use the existing PrimeVue 4 integration appropriately.
- Integrate the public booking experience into the homepage while retaining `/book` as a consistent entry point. Share UI components and booking logic where appropriate rather than creating two independent flows.
- Require service selection before displaying bookable starts.
- Use a public resource timeline with barbers as vertical rows and time on the horizontal axis.
- Keep the staff timeline and its existing layout intact.
- On mobile, show one selected barber at a time with a touch-friendly selector.
- Display a 14-day shop-local date navigator within the existing 21-calendar-day public booking horizon.
- Keep Any Barber as a separate booking choice, preserving the existing server-side assignment behavior.
- Preserve guest booking, the current confirmation flow, the existing scheduling engine, and all established booking policies.
- Do not start Phase 5A.

### Timeline rendering rules

Distinguish between bookable start times and actual busy intervals.

- A bookable start represents the beginning of a possible appointment for the currently selected service. Do not draw every possible start as a full-duration appointment block, since these intervals overlap and would produce a misleading timeline.
- Existing appointments and blocked intervals should be represented as their actual time ranges, using distinct, accessible visual states.
- A start is bookable only when the existing scheduling engine confirms that the selected service fits the barber's effective working hours and does not conflict with appointments or blocks.
- The visual distinction between free, booked, blocked, closed, and unavailable time must be clear and must not rely on color alone.
- Do not expose guest PII, appointment identifiers, block titles, or unnecessary booking details through public responses.

### API additions

Implement the two minimal, read-only public responses proposed in the audit only if they are necessary for the UI.

1. A day-level response for the selected service and date, providing the minimum information required for the public timeline: shop hours, each barber's effective hours, valid bookable starts, and privacy-safe busy intervals classified as booked or blocked.
2. A date-range response for the date navigator, providing closed status and a clearly defined count of valid bookable starts for the selected service within the existing public horizon.

Both responses must reuse the existing scheduling engine. Do not create a second scheduler or infer availability from missing slots.

Validate public inputs, preserve tenant/business isolation, and return only the data required by the public UI. Do not modify the contracts of the existing `GET /api/availability` or `POST /api/appointments` endpoints unless a concrete compatibility issue is discovered and explained.

The count returned for a date must mean valid appointment start choices for the selected service, not existing appointments or raw business hours. Document the semantics and ensure that Any Barber availability does not accidentally double-count the same appointment opportunity across barbers.

### Implementation and verification

Proceed with the implementation, not just a design proposal.

Preserve the existing database schema unless a genuinely necessary change is identified and separately justified. Do not weaken validation, authorization, privacy protections, or tests.

Run the relevant lint, typecheck, production build, unit tests, and PostgreSQL integration tests. Verify the public timeline and date navigator at mobile widths around 320, 375, and 390 pixels, as well as tablet and desktop sizes.

Specifically verify service-duration correctness, Any Barber behavior, closed days, date-horizon boundaries, booking conflicts, timeline alignment, and horizontal scrolling containment.

Do not report tests as passing unless they actually ran. Report environmental blockers honestly. Preserve the existing seeded test visits unless there is a concrete reason to change them.

Once complete, provide the implementation summary and test results. Phase 5A must remain untouched.
