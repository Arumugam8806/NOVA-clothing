# NOVA Clothings

NOVA Clothings is a full-stack clothing shop assessment project. It has a React storefront, a separate customer dashboard, and an independently authenticated admin dashboard. Customers can browse products, select colour and size variants, save a wishlist, manage a side-cart, and place orders using simulated payment outcomes.

## Technology

- **Frontend:** React 19, React Router, Vite, CSS, GSAP/ScrollTrigger
- **Backend:** Node.js, Express 5
- **Database:** MongoDB through Mongoose; persistent JSON storage is available for local development when `MONGO_URI` is not set
- **Authentication:** customer email OTP and a separate admin email/password session
- **Email:** Nodemailer with SMTP; local preview mode is available for development
- **Invoices:** PDFKit-generated PDF invoices
- **Icons:** Lucide React

## Interfaces

| Interface | Route | Access |
| --- | --- | --- |
| Storefront | `/` | Public browsing; account actions require customer OTP sign-in |
| Customer dashboard | `/user` | Customer OTP session |
| Admin dashboard | `/admin` | Separate admin session; unauthenticated visits redirect to `/admin/login` |

The admin interface remains available at its own route for assessment and management. There is no Admin link in the public storefront footer.

## Installation

Requirements: Node.js 20 or newer and npm. MongoDB is optional for local development; use MongoDB Atlas or another reachable MongoDB deployment for a hosted environment.

```bash
npm install
Copy-Item .env.example .env
```

Edit `.env` before starting the app. Set `MONGO_URI` to use MongoDB. Set `ADMIN_LOGIN_EMAIL` and a unique `ADMIN_LOGIN_PASSWORD`; production startup requires both when creating the first admin account. Configure SMTP variables to deliver real OTPs and notifications. Do not commit `.env` or share its values.

The app initializes its product catalogue and collections at server startup. If MongoDB is empty, it can import the included local demo store when that file exists; otherwise it initializes the built-in catalogue.

## Development command

```bash
npm run dev
```

This starts the Express API on port `4000` and Vite on `127.0.0.1:5173`. The app reads environment values from `.env`.

Other useful commands:

```bash
npm run server   # API with Node watch mode
npm run client   # Vite only
npm test         # Existing domain and API tests
```

## Build command

```bash
npm run build
```

This creates the production frontend in `dist/`. The build currently completes with a Vite warning that two JavaScript chunks are larger than 500 kB; see Known limitations.

## Dependencies

Runtime and build dependencies are declared in `package.json` and pinned by `package-lock.json`: `@fontsource/playfair-display`, `@fontsource/poppins`, `@fontsource/source-code-pro`, `@vitejs/plugin-react`, `dotenv`, `express`, `gsap`, `lucide-react`, `mongoose`, `nodemailer`, `pdfkit`, `react`, `react-dom`, `react-router-dom`, `three`, and `vite`. `playwright-core` is listed as a development dependency.

## Configuration

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port (default `4000`) |
| `HOST` | Bind address (default `0.0.0.0`) |
| `MONGO_URI` | MongoDB connection string; omitted means local JSON storage |
| `DATA_FILE` | Optional path for local JSON persistence |
| `ADMIN_LOGIN_EMAIL` | Initial admin email; required in production when bootstrapping an empty admin collection |
| `ADMIN_LOGIN_PASSWORD` | Initial admin password; required in production when bootstrapping an empty admin collection |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | SMTP connection settings |
| `SMTP_FROM` | Sender address/name |
| `ADMIN_EMAIL` | Admin recipient for order email notifications |
| `ALLOW_DEV_OTP_PREVIEW` | Allows OTP preview responses when SMTP is unavailable; set to `false` in production |
| `FRONTEND_URL` | Exact comma-separated frontend origins allowed by API CORS |
| `VITE_API_BASE_URL` | Render API HTTPS origin, supplied when Vercel builds the frontend |
| `COOKIE_SECURE` | Set to `false` only for local HTTP; HTTPS production cookies are Secure by default |

For Gmail SMTP, `SMTP_PASS` must be a Google App Password, not the normal Gmail password.

## Deployment instructions (Vercel + Render)

The frontend is configured for Vercel with `vercel.json`; the Express API is configured as a Render web service with `render.yaml`. The Vite client reads `VITE_API_BASE_URL` when it builds, and the API accepts browser requests only from the exact comma-separated origins in `FRONTEND_URL`.

1. Create a hosted MongoDB database (MongoDB Atlas is suitable) and allow the Render service to connect. The local laptop MongoDB URI cannot be used by a hosted service.
2. Create the Render service from this repository using the Blueprint in `render.yaml`. Set `MONGO_URI`, `ADMIN_LOGIN_EMAIL`, `ADMIN_LOGIN_PASSWORD`, the exact Vercel origin in `FRONTEND_URL`, and the SMTP secrets in Render's environment settings. Set a unique admin password. Keep OTP preview disabled.
3. Create a Vercel project from the same GitHub repository. Set `VITE_API_BASE_URL` to the Render service's HTTPS origin (for example, `https://nova-clothing-api.onrender.com`) and redeploy the frontend. The SPA rewrite in `vercel.json` preserves client-side routes.
4. Put the final Vercel production URL in Render's `FRONTEND_URL` and redeploy/restart the API. This allows the storefront and both dashboards to call the API across origins.
5. Check `https://<render-service>/api/health` for MongoDB mode and product count, then exercise OTP, a successful and failed simulated order, invoice download, admin shipment, and automatic delivery.

The checked-in Render blueprint uses the free plan to avoid starting a paid service. Render free web services can sleep while idle, so email retries and automatic delivery may be delayed until the service wakes. For guaranteed always-on background processing, select an always-on Render plan in the dashboard; that may incur a charge and requires the account owner's approval. No cloud resources, domains, or hosted database are included in this repository.

## Backend workflows

- OTP generation, expiry, resend cooldown, request limits, invalid-attempt lockout, and independent user/admin sessions
- Server-validated cart quotes, stock checks at checkout/order placement, and colour/size inventory
- Simulated payment success and failure; success deducts stock and creates an invoice, while failure is held for admin review
- Admin approval rechecks stock before converting a failed order to success; cancellation does not deduct stock
- Shipment tracking, persisted delivery due times, automatic delivery updates, and email outbox processing
- User-owned wishlist and order access, admin product/inventory/order/user management, sales reports, and editable settings

## API overview

- Public: `GET /api/health`, `GET /api/products`, `GET /api/products/:id`, cart quote/validation
- Customer: `/api/auth/otp/*`, `/api/auth/user/*`, `/api/user/*`, `/api/orders`, invoices
- Admin: `/api/auth/admin/*`, `/api/admin/*`

Protected customer and admin endpoints require their own session. Admin endpoints return `401` without an admin session; customer order and wishlist APIs enforce customer ownership.

## Assumptions

- Payment is simulated; no real payment gateway is connected, as required by the assessment.
- Product records and colour/size stock are seeded catalogue data; order, user, wishlist, cart, settings, and notification state are persisted by the configured store.
- Real email delivery requires a reachable SMTP service. In local preview mode, no email is sent.
- The automatic-delivery job runs in the Node server process and uses persisted order due times so overdue shipments can be processed after a server restart.
- Product image assets are supplied by the repository and/or the seeded catalogue; image upload storage is not configured as a production media service.

## Known limitations

- Render's free web service may sleep while idle, delaying the in-process email and delivery scheduler; use an always-on service for reliable background timing.
- The local MongoDB currently reports 463 active products. The assessment does not set a required catalogue count, and the product database is not included in Git; a hosted database must be seeded or migrated separately.
- Rate limiting and the process scheduler are in-memory, so multiple API instances do not coordinate them. A production multi-instance deployment should use shared rate-limit storage and a durable job queue/scheduler.
- The admin bootstrap credentials must be supplied as deployment secrets. Existing admin records are stored in MongoDB; changing environment variables alone does not rotate an already-created admin password.
- The current frontend build has large JavaScript chunks (about 504 kB and 536 kB before gzip). Code splitting would improve initial load time.

## Verification

Run `npm test` and `npm run build` before release. The checked-in test suite covers core domain and API behavior, including auth separation, inventory, order retry protection, failed-order review, invoices, and automatic delivery.
