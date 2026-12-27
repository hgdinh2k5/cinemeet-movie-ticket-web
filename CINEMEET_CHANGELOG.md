# CineMeet implementation notes

Branch: `fix/improve_cinemeet`
Date: 2026-12-27

## Profile location and Discover

- Discover now reads `Customer.currentLocation`, the address saved in Profile. The CineMeet page does not request browser geolocation or a location session. If both Profiles have valid coordinates, it compares within 10 km and shows a coarse distance band. If either lacks coordinates, it considers only the same city and district and labels this "Cùng quận/huyện" without claiming a numeric distance. The same-district case uses 90 for the distance component of the compatibility score; it is an area match rather than a measured distance.
- Editing an address clears its old coordinates so a changed Profile cannot keep a stale distance. If the old Location is shared with another Customer or Cinema, the edit creates a separate Location record. Missing Profile location pauses Discover and shows a link to edit Profile; Match and Chat remain available.
- Candidate filters retain active account, enabled/visible ProfileCard, age 18+, reports in either direction, existing matches, RIGHT swipe, and LEFT cooldown. Exact coordinates and street addresses are never returned by Discover. The previously added temporary device-location API remains for compatibility but does not affect Discover.
- Compatibility still uses the existing 40/30/20/10 distance/genre/cinema/history weights and score threshold 40. With no other shared data, distance alone yields 40 within 5 km and 36 from 5–10 km; this needs product data and a comparison report before changing weights or thresholds. No `MovieHistory` write path was found under `backend-express/src`, so that signal may be empty.
- Local tests cover Profile distance, same-district fallback, address edits, Cinema separation, eligibility, batch query counts and the browser flow without geolocation permission.

## Demo data

- `npm run seed:cinemeet` in `backend-express` creates 55 demo customers with Profile locations, including 50 additional customers. Discover from demo account 01 returns up to five nearby accounts per request; account 05 remains outside the 10 km radius. The script is safe to rerun for its own fixture records and does not run the destructive legacy seed. See `CINEMEET_DEMO.md` for login instructions.

## Changes

| Area | Main files | Reason |
| --- | --- | --- |
| Payment and seats | `backend-express/src/services/groupBooking.service.js`, `vnpay.service.js`, `models/CineMeetPaymentAttempt.js`, `models/CineMeetSeatLock.js`, `models/Ticket.js`, `controllers/groupBooking.controller.js`, `routes/cineMeet.routes.js` | Removed client-writable PAID endpoints. Signed, amount-matched VNPay IPN is the only fulfillment path. Attempts are persisted and replay-safe; active seat locks and a unique active Ticket index prevent double issuance. A paid callback after an unusable hold enters `RECONCILE` for support. |
| Socket and chat | `backend-express/src/config/socket.js`, `services/cineMeetRealtime.service.js`, `services/matchChat.service.js`, `services/groupChat.service.js`, `frontend/src/services/cineMeetRealtime.js`, `frontend/src/pages/CineMeetPage/components/ChatPanel.jsx` | Socket.IO now requires a valid customer token and current room membership. Client and server use the same transport. Read receipts use the stored `isRead` field while the response keeps `read`. Group chat checks `participants`. |
| Matching and invitations | `backend-express/src/services/cineMeet.service.js`, `services/movieDate.service.js`, `services/movieInvitation.service.js`, `models/Match.js`, `models/MovieDate.js`, `frontend/src/pages/CineMeetPage/CineMeetPage.jsx`, `frontend/src/services/cinemeetService.js` | Kept `/movie-dates` as the main flow. Added validation, sender cancellation, atomic acceptance/group creation, string ObjectId comparisons, and LEFT swipe cooldown compatible with the existing unique swipe index. |
| Query cost | `backend-express/src/services/cineMeet.service.js`, `cineMeetReport.service.js`, `groupBooking.service.js`, `matchChat.service.js`, `groupChat.service.js`, `showtime.service.js` | Batched customer/profile/message/group lookups and replaced per-showtime checks with set queries. |
| UI and tests | `frontend/src/pages/CineMeetPage/**`, `frontend/src/pages/PaymentResultPage/**`, `frontend/src/services/cineMeetIds.js`, `cineMeetSeats.js`, `frontend/e2e/cinemeet.playwright.js`, `backend-express/tests/**`, `frontend/src/**/*.test.*` | Added feedback, keyboard support, mobile seat scrolling, and regression coverage. The CineMeet result page verifies payment status through the authenticated API before showing success. |
| Rollout | `backend-express/scripts/cinemeet-index-preflight.js`, `cinemeet-index-migrate.js`, `backend-express/.env.example` | Added a read-only duplicate audit and explicit index migration. |

## API contract snapshot

All routes below have the `/api` prefix. Except the signed VNPay Return and IPN endpoints, CineMeet routes require authentication.

| Flow | Routes used | Contract |
| --- | --- | --- |
| Discover/swipe | `GET /cinemeet/discover`; `POST /cinemeet/swipe/left`, `/right` | Uses Profile location, with no session header. Customer IDs remain strings. A LEFT swipe temporarily hides the profile for three days. |
| Match/chat | `GET /cinemeet/matches`, `/matches/:id`; `GET/POST /cinemeet/matches/:matchId/messages` | Existing match/message response shape retained; message response uses `read`. |
| Invitation | `GET/POST /cinemeet/matches/:matchId/movie-dates`; `PUT /:dateId/respond`; `POST /:dateId/cancel` | Proposer cancels a `PROPOSED` invitation; recipient responds. `/invitations` compatibility routes remain available. |
| Group | `GET /cinemeet/groups`; `GET /cinemeet/matches/:matchId/group`; `GET /cinemeet/group-bookings/:groupId/seats`; `POST /cinemeet/group-bookings/:groupId/seats/:seatId`; `GET/POST /cinemeet/groups/:groupId/messages` | Group/seat/message response shapes retained. Seat selection creates a live hold and excludes concurrent selections; payment requires that hold to remain valid. |
| Payment | `POST /cinemeet/group-bookings/:groupId/payment/vnpay-url`; `GET /cinemeet/group-bookings/vnpay-ipn`; `GET /cinemeet/group-bookings/vnpay-return`; `GET /cinemeet/group-bookings/payment-attempts/:txnRef` | Only verified IPN changes `PENDING` to `PAID`, `FAILED` or `RECONCILE`. The status route is scoped to the authenticated owner. The two old direct `/payment` POST aliases return 404. |
| Reports | `POST/GET /cinemeet/reports`; admin `GET /admin/cinemeet/reports`, `PUT /admin/cinemeet/reports/:id/review`, `/resolve` | Existing report status/reason semantics retained. |

Socket.IO uses `auth.token` and `join_match`/`leave_match` or `join_group`/`leave_group` with string ObjectIds. The server emits `cinemeet_event` after membership checks.

## Verification on this branch

- Backend: `npm test` in `backend-express` — 5 tests passed. Covers Profile distance and address-only fallback, Profile/Cinema separation, demo seed, payment replay and tampering, Return versus IPN, concurrent seat choice, room authorization, invitations, read receipts, and batch queries.
- Frontend: `npm test` in `frontend` — 5 files, 9 tests passed. `npm run build` passed. Targeted ESLint for changed CineMeet files passed.
- Playwright: `npm run test:e2e` in `frontend` — 11 tests passed, including Discover without browser geolocation, missing Profile location, a mocked two-customer flow, mobile seat scrolling, and viewport widths 1440/1024/768/430/375/320 px. This uses mocked APIs and payment redirect.
- Query counts in the in-memory replica fixture: Discover 6 batch queries and 2 Profile location queries for both 2 and 20 candidates; group list 3 queries for both 2 and 11 groups; sender profiles 1 query for 50 chat messages; report profiles 1 query for 20 reports; showtime related-data lookups 3 queries for 20 showtimes.
- `git diff --check` passed. Full frontend `npm run lint` still reports 37 errors and 3 warnings in files outside the changed CineMeet area.

## Rollout and known issues

1. Use a MongoDB replica set for transaction-backed payment and invitation acceptance. Configure a public merchant IPN URL at `/api/cinemeet/group-bookings/vnpay-ipn`, and set the CineMeet Return and frontend result URLs in the environment. The IPN URL is configured with VNPay, not sent in the payment URL.
2. On a staging clone, run `npm run cinemeet:index:check` in `backend-express` with `MONGODB_URI` set. Resolve any duplicate `PROPOSED` invitations or active tickets before `npm run cinemeet:index:apply`. Inspect representative queries with `explain("executionStats")` and review existing indexes and write cost before applying. Deploy the indexes before serving traffic with this branch. The migration is additive and does not delete historical data or the existing unique Swipe index.
3. Staging-clone migration, real VNPay sandbox IPN/Return, p50/p95 latency and load testing, and a full accessibility audit were not possible in the local fixture. These remain release gates. A `RECONCILE` attempt needs an operational support/refund process; it deliberately issues no ticket automatically.
4. The regular booking flow does not consume CineMeet's seat-lock collection. The unique active Ticket index is the final cross-flow guard; a collision can reject one finalization and requires payment reconciliation. Test this coexistence with real booking traffic in staging.
5. The full frontend lint baseline has unrelated existing failures. The production build warns about an existing large `ProfilePage` bundle.
