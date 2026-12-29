# NOVA Clothings requirements and workflow audit

Reviewed against the pasted MERN assessment and the actual 14 local workflow diagrams in `data/architecture-review/workflow-01.png` through `workflow-14.png`.

## Assessment status

| Area | Status | Evidence / notes |
| --- | --- | --- |
| React, Express REST API, MongoDB | Implemented | Local API health reports MongoDB and 1,008 active products. Mongo collections are persisted through server/store.js. |
| Independent customer, user, and admin interfaces | Implemented | `/`, `/user/*`, and `/admin/*`; separate dashboard layouts and independent user/admin tokens and cookies. The interfaces share one React app and Express service, as the diagram allows. |
| Product catalog and category/search/sort | Implemented | 1,008 Mongo-backed product records; item search, active-product gating, price sorting, color/size variants, discounts and stock. |
| Assessment catalog facets | Implemented | Collection has a collapsible filter panel for category, product type, price range, colour, size, discounted offers and in-stock items. Filters work with the existing catalog query state; the home navbar remains search-focused. |
| OTP sign-in and lockout | Implemented in backend | Email validation, expiry, resend cooldown/rate limits, one-time verification, sessions, default 3 failed attempts and 10-minute lockout; admin can configure values. |
| Live OTP and order email delivery | Verified | Gmail SMTP authentication succeeded. A real OTP request to the configured customer email was recorded as `sent` in the MongoDB outbox; the OTP itself was not logged or returned by the API. |
| Wishlist and side-cart | Implemented | OTP is required to save wishlist items, add items to the cart, and proceed to checkout. Cart is a side drawer with variant/quantity handling and stock validation; no standalone cart page is routed. |
| Checkout and GST/totals | Implemented | Required customer/address fields, optional GSTIN validation, server-side quote/stock validation and simulated success/failure. |
| Successful/failed orders | Implemented | Mongo-backed order records, success-only stock deduction and invoices, hidden failed orders until admin decision, approval rechecks stock, cancel does not deduct stock, admin action history. |
| Invoice PDF | Implemented | PDFKit stream route checks authenticated owner/admin and successful invoice eligibility. |
| Admin product/inventory/users/reports/settings | Implemented | CRUD and activation, image upload, color-size stock matrix, account management, orders, reports and persisted configuration. |
| Shipment and automatic delivery | Implemented | Tracking ID/link validation, shipped timestamp and configured due time; persistent order timestamp plus backend polling updates status and dashboards. |
| Automated tests | Passed | npm test: 11 passing tests, including API end-to-end, auth separation, stock, failed-order review, invoice eligibility, and auto-delivery. |

## Workflow diagram audit

| # | Workflow | Status |
| --- | --- | --- |
| 1 | Overall application architecture | Matches at the app/service/data level: React storefront and separate dashboards call Express APIs, MongoDB stores state, and backend services handle auth, invoices, email and scheduled delivery. |
| 2 | Email OTP login | OTP issue, expiry, lockout, verify and sessions are implemented. Live OTP email delivery was verified against the configured mailbox. |
| 3 | Customer shopping | Implemented: public browse, product variants and stock; OTP login is required before add-to-cart/wishlist and checkout, matching the diagram's login decision. |
| 4 | Cart and stock validation | Implemented at add-to-cart, side-cart open, checkout quote and final order creation; API rechecks current stock and stock changes are reflected by polling. |
| 5 | Checkout/payment simulation | Implemented with server-side totals and success/failure paths. |
| 6 | Admin failed-order processing | Implemented with stock revalidation on approval and cancellation. |
| 7 | Successful order processing | Implemented: order, stock deduction, invoice, notifications/outbox, dashboard visibility. |
| 8 | Order shipment | Implemented with required tracking fields, timestamp and notification trigger. |
| 9 | Automatic delivery | Implemented with persisted deliverAt and a backend polling job; changes surface in both dashboards. |
| 10 | Product and inventory management | Implemented in admin UI/API with color-size stock variants. |
| 11 | Email notification workflow | Backend event/outbox and retry handling are implemented. Gmail SMTP authentication and a real OTP transmission were verified. |
| 12 | User dashboard | Implemented: overview, eligible order history/details, invoice, wishlist, profile, address/GST and logout. |
| 13 | Admin dashboard | Implemented: overview, order/product/user management, reports, email outbox and configuration. |
| 14 | End-to-end order lifecycle | Implemented and covered by API tests for success, failure, admin review, shipment and delivery. |

## Preview and verification

- Local preview is running at `http://127.0.0.1:5173/`; the API is at `http://127.0.0.1:4000/`. Health check reports MongoDB storage and 1,008 active products.
- Replaced the hero MP4 with a GSAP staged, interactive 3D product orbit using the project's garment images. The homepage uses GSAP ScrollTrigger snap points and reveals across editorial chapters. No video is referenced by the hero.
- npm run build succeeds. Vite reports a chunk-size advisory for the lazy 3D garment viewer.
- npm test passes all 11 tests.

## Exact-match status and remaining dependency

- The shopping flow now matches diagram 3's authentication branch: anonymous customers can browse, but add-to-cart, wishlist and checkout require the independent customer OTP session. The order API enforces the same rule server-side.
- The complete order, inventory, failed-order review, invoice, shipment, scheduled delivery and separate dashboard flows from diagrams 1 and 4–10, 12–14 are implemented in the app and backend.
- Diagram 11's email service and event routing are implemented, including preview/outbox behavior and retries. Gmail SMTP authentication succeeded and a real OTP notification was marked `sent` in MongoDB.
- `npm test` passes all 11 tests, including independent sessions, stock-to-zero rejection, invoice ownership and automatic delivery; `npm run build` succeeds (with the existing lazy 3D viewer chunk-size advisory).

## Remaining setup

1. MongoDB and one real OTP delivery were verified. The local preview is currently running with `npm run dev`.
