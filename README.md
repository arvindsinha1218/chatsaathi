# ChatSaathi — AI WhatsApp Business Assistant

A multi-tenant SaaS that lets Indian SMEs connect their WhatsApp Business number, upload their business information, and have an AI assistant answer routine enquiries, capture leads and hand difficult conversations to a human.

> "ChatSaathi" is a working name. Check trademark, MCA name and domain availability before using it publicly.

## What is in this MVP (Release 1)

| Feature | Where |
|---|---|
| Business registration and login (JWT access token plus rotating HttpOnly refresh cookie) | `auth/`, `pages/Login`, `pages/Register` |
| Business onboarding: profile, hours, address, AI settings | `tenant/BusinessController`, `pages/Settings` |
| WhatsApp connection (pilot / manual onboarding, Option A) with encrypted token storage | `whatsapp/WhatsAppController`, `pages/WhatsApp` |
| Webhook receiver: signature check, idempotent storage, async processing, retries, dead-lettering | `whatsapp/webhook/*` |
| AI auto-reply grounded in the business's own knowledge (RAG on pgvector) | `ai/*`, `knowledge/*` |
| Knowledge base: FAQs, pasted text, PDF/TXT/MD/CSV upload, preview, reindex | `knowledge/*`, `pages/Knowledge` |
| Test console to try the assistant before going live | `POST /ai/test`, `pages/Knowledge` |
| Conversation inbox with history, delivery status, take over, hand back to AI, close | `conversation/*`, `pages/Inbox` |
| Human handover on low confidence, a request for a human, complaints, AI errors or used-up allowance | `conversation/InboundMessageService`, `ai/AiResult` |
| Lead capture (AI-extracted plus manual), status pipeline, CSV export | `leads/*`, `pages/Leads` |
| AI Bot insights: detected language and intent per conversation, hot/warm/cold lead temperature (push on hot leads), and a rolling AI memory of each conversation fed back into later replies | `ai/PromptBuilder`, `conversation/InboundMessageService`, `components/aiInsights` |
| Dashboard: today's messages, new leads, % handled by AI, pending human replies, usage | `analytics/*`, `pages/Dashboard` |
| One ₹99/month plan (Standard), 14-day trial, monthly AI-reply limits, number limits | `billing/*`, `pages/Billing` |
| Refer & earn: each business shares a sign-up link; when a referred business connects WhatsApp, the referrer gets 15 extra days (up to 5 rewards) | `referral/*`, `pages/Referrals`, `pages/Register` |
| Self-service account deletion (owner deletes the whole business), public privacy policy and account-deletion pages | `account/*`, `pages/Privacy`, `pages/DeleteAccount`, `pages/Account` |
| Reporting AI replies from the mobile app, reviewed in the admin panel | `ai/AiReportController`, `admin/AdminAiReportController`, admin `pages/AiReports` |
| STOP / START opt-out handling, 24-hour service window enforcement | `InboundMessageService`, `ConversationController` |
| DPDP basics: per-contact export and erasure, message retention job, audit log | `ContactController`, `RetentionJob`, `AuditService` |

**Intentionally not built yet:** automatic recurring billing (Razorpay payments are pay-per-month), Meta Embedded Signup (Option B), team member invitations, template sending, S3 storage (local volume for now), Hindi-specific tuning (the model already replies in the customer's language). These are Release 2 items.

## Architecture

A modular monolith: one Spring Boot app, one Postgres database, one React SPA.

```
Customer WhatsApp → Meta Cloud API → https://api.<domain>/api/v1/webhooks/whatsapp
   → host Nginx (TLS) → Spring Boot
        1. verify X-Hub-Signature-256 (HMAC with the app secret)
        2. store raw event once (SHA-256 of body = idempotency key), reply 200 immediately
        3. @Async: resolve tenant from phone_number_id → TenantContext
        4. upsert contact / conversation, store message (unique per wamid)
        5. skip AI if a human owns the conversation, the contact opted out, or the plan has no allowance left
        6. embed question → top-k chunks from pgvector (tenant-filtered) → OpenAI JSON reply
        7. rules: low confidence / handover / complaint → handover message, else send reply
        8. record usage, capture lead, track delivery status from status webhooks
```

### Tenant isolation (two layers)
1. **Application:** every query is scoped by `tenant_id` taken from the JWT (never from the request body).
2. **Database:** Postgres row-level security (`V2__row_level_security.sql`). `TenantAwareDataSource` sets `app.tenant_id` on every pooled connection. An empty value is "system context", used only for login, webhook routing and scheduled jobs. The app connects as a **non-superuser** role (`deploy/postgres/init-app-role.sh`) because superusers bypass RLS.

### Reliability
- Webhook events: `RECEIVED → PROCESSED`, or `FAILED` with exponential backoff (2, 4, 8, 16 minutes), then `DEAD` after 5 attempts. Events stuck in `RECEIVED` (for example after a crash) are picked up after 5 minutes.
- Outbound messages: transient Cloud API errors (network, 429, 5xx) go to `RETRY_PENDING` with backoff, up to 5 attempts and only while the 24-hour window is open. Permanent errors become `FAILED`, and the error is shown in the inbox.

## Local development

**Quickest way (Windows, needs only Docker Desktop):** runs Postgres, the backend and the dashboard in Docker and opens http://localhost:18081.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\dev-up.ps1
```

Add `-Rebuild` after code changes. Stop everything with `scripts\dev-down.ps1` (add `-DeleteData` to wipe the local database). AI keys are read from `.env.dev`.

**Manual setup.** Prerequisites: Java 17+, Maven (or run it in Docker, see below), Node 20+, Docker.

```powershell
docker compose -f docker-compose.dev.yml up -d
```

```powershell
cd backend; mvn spring-boot:run
```

```powershell
cd frontend; npm install; npm run dev
```

If port 5432 is already taken, start Postgres with `$env:DEV_DB_PORT=15432` and run the backend with `$env:DB_PORT=15432`.

Open http://localhost:5173 and register a business. The dev defaults in `application.yml` work without any secrets. Set `OPENAI_API_KEY` to try the AI, and `WHATSAPP_APP_SECRET` / `WHATSAPP_VERIFY_TOKEN` to receive webhooks.

To fill a local business with example conversations, leads and knowledge entries (dev only, safe to re-run):

```powershell
Get-Content scripts/sample-data.sql | docker compose -f docker-compose.dev.yml -p chatsaathi-dev exec -T postgres psql -U postgres -d assistantdb -v email=you@example.com
```

No local Maven? Build and test in Docker:

```powershell
docker run --rm -v "${PWD}/backend:/src" -v chatsaathi-m2:/root/.m2 -w /src maven:3.9-eclipse-temurin-17 mvn -B verify
```

To receive real webhooks locally, expose port 8080 with a tunnel (for example `cloudflared tunnel --url http://localhost:8080`). Then set `https://<tunnel>/api/v1/webhooks/whatsapp` as the callback URL in your Meta app.

## Pilot WhatsApp onboarding (Option A)

1. In **developers.facebook.com**, create a Business app, add the **WhatsApp** product, and configure the webhook:
   - Callback URL: `https://api.<domain>/api/v1/webhooks/whatsapp`
   - Verify token: the value of `WHATSAPP_VERIFY_TOKEN`
   - Subscribe to the `messages` field.
2. Copy the app secret into `WHATSAPP_APP_SECRET`.
3. For each pilot business, in their Meta Business Manager: create a **System User**, assign the WhatsApp account, and generate a permanent token with `whatsapp_business_messaging` and `whatsapp_business_management`.
4. In ChatSaathi → **WhatsApp**, paste the WABA ID, phone number ID and token. The token is verified against the Graph API, encrypted with AES-256-GCM and never returned to the browser.
5. Subscribe your app to the business's WABA (`POST /{waba-id}/subscribed_apps` with their token) so their messages reach your webhook.

## Self-service WhatsApp onboarding (Embedded Signup, Option B)

Businesses click **Connect with Facebook** on the WhatsApp page, log in to Meta in a popup, choose or create their business and WhatsApp account, and verify their number with an OTP. They never use the developer console. ChatSaathi then, server-side:

1. exchanges the popup's one-time code for the business's access token (`GET /oauth/access_token` with the app secret),
2. checks it can read the phone number,
3. subscribes your app to their WhatsApp account (`POST /{waba-id}/subscribed_apps`) so messages reach the webhook,
4. registers the number for the Cloud API (`POST /{phone-number-id}/register`) with a random two-step verification PIN, shown to the owner once and stored encrypted. Skipped when the owner ticks "I already use the WhatsApp Business app" (coexistence),
5. stores the token encrypted and marks the number Active.

The button appears automatically once these are set (otherwise only the manual form shows):

| Variable | Where it comes from |
|---|---|
| `META_APP_ID` | Your Meta app → App settings → Basic |
| `META_CONFIG_ID` | Facebook Login for Business → Configurations → create one using the **WhatsApp Embedded Signup** variation |
| `WHATSAPP_APP_SECRET` | Same app's secret (it also signs webhooks) |

**One-time Meta setup for ChatSaathi (not for each customer):**

1. Verify your company in Meta Business Settings (business verification).
2. In your Meta app: add **WhatsApp** and **Facebook Login for Business**, create the Embedded Signup configuration, and add your dashboard domain (e.g. `app.yourbrand.in`) to **App domains** and the JavaScript SDK's **Allowed domains**. Meta's login popup requires HTTPS on a real domain.
3. Complete Meta's **Tech Provider** onboarding.
4. Request advanced access for `whatsapp_business_management` and `whatsapp_business_messaging` through **App Review**. You need a privacy policy URL and a screen recording of the signup flow.

Until App Review is approved, the popup only works for people with a role on your Meta app. Onboard early pilots with the manual form (step list above), which stays available under **Advanced** on the WhatsApp page. Meta changes these requirements from time to time; check the Tech Provider and Embedded Signup guides on developers.facebook.com.

## Quick connect with OTP (no Facebook login)

An extra option for businesses that don't want to log in with Facebook. On the WhatsApp page (web and app) the owner enters the business name and number, gets a 6-digit code from WhatsApp by SMS or voice call, and types it in. ChatSaathi, server-side, with **its own** system-user token:

1. adds the number to ChatSaathi's WhatsApp Business account (`POST /{platform-waba-id}/phone_numbers`, or reuses it if it is already there),
2. asks WhatsApp to send the code (`POST /{phone-number-id}/request_code`, SMS or VOICE) and checks it (`POST /{phone-number-id}/verify_code`),
3. registers the number for the Cloud API with a random two-step verification PIN and subscribes the app to the account,
4. marks the number Active with method `QUICK_CONNECT`. Messages to it use the current platform token.

Limits built in: 5 attempts per business per hour, a new code at most once a minute and 5 times per attempt, 5 wrong codes per attempt, attempts expire after 30 minutes. Disconnecting a number, or deleting the business, deregisters it so the business can use it elsewhere.

The card appears once both are set:

| Variable | Where it comes from |
|---|---|
| `WHATSAPP_PLATFORM_WABA_ID` | Your own WhatsApp Business account ID (WhatsApp Manager → Account tools) |
| `WHATSAPP_PLATFORM_TOKEN` | Meta Business Settings → System users → a permanent token with `whatsapp_business_management` and `whatsapp_business_messaging`, with your WhatsApp account assigned |

Trade-offs to keep in mind: the numbers belong to ChatSaathi's WhatsApp account, Meta's message charges are billed to you, Meta reviews each display name, the number can't stay on the WhatsApp app at the same time (no coexistence), and without business verification Meta allows only about 2 numbers. Meta expects businesses to own their WhatsApp accounts, so use Connect with Facebook as the main path at scale.

## Production deployment (single droplet)

```powershell
cp .env.example .env
```

On the droplet (Ubuntu): install Docker and Nginx, fill in `.env`, then run:

```
docker compose up -d --build
sudo cp deploy/nginx/chatsaathi.conf /etc/nginx/sites-enabled/
sudo certbot --nginx -d app.yourbrand.in -d api.yourbrand.in
```

DNS: `A @`, `A app`, `A api` → droplet IP. Firewall: allow only 22, 80 and 443. Use key-only SSH. Postgres has no published port.

**Before taking paying customers:** schedule an encrypted off-site `pg_dump` (and test a restore), add uptime monitoring on `/api/v1/actuator/health`, and set up log rotation. A single droplet is not highly available.

## Mobile app (Android + iOS)

`mobile/` is a plain React Native app (React Native CLI 0.88, no Expo; Android and iOS projects included) for business owners and their team: home dashboard, inbox with replies and take-over, leads with call and WhatsApp buttons, the assistant test console, and account settings. It signs in through `/api/v1/auth/mobile/*`, which returns the refresh token in the body so the app can keep it in the phone's secure storage. Push notifications (new leads, handovers, and customer messages the AI won't answer) go through Firebase Cloud Messaging; phones register at `/api/v1/devices/push`. See `mobile/README.md` for running it on an Android phone over USB, building an APK, and Firebase setup.

| App | Folder | Users |
|---|---|---|
| Customer web app | `frontend/` | Business owners and teams (desktop, tablet and phone browsers) |
| Mobile app | `mobile/` | Business owners and teams (Android and iOS) |
| Admin panel | `admin-web/` | The ChatSaathi team |
| API | `backend/` | Shared by all three |

## Referral programme

Every business gets a referral code (created the first time it opens **Refer & earn**) and a link to the sign-up page with the code filled in: `https://<web app>/register?ref=CODE`. The sign-up page shows who invited the visitor and rejects a mistyped code. A referral counts once the referred business connects its first WhatsApp number (manually, through Embedded Signup, or by a platform admin). The referrer then gets 15 more days on its current subscription: a running trial or plan is extended, and an ended one restarts from that day. Only 5 referrals per business are rewarded; later ones still appear in the list as "limit reached". A business can be referred only once, a WhatsApp number can belong to only one business, and the referrer gets a push notification when a reward lands. The numbers are `REWARD_DAYS` and `MAX_REWARDS` in `referral/ReferralService`.

## Privacy policy and account deletion

The customer web app serves a privacy policy at `/privacy` and account-deletion instructions at `/delete-account`; both are public, which is what Google Play asks for. **Fill in the company details in `frontend/src/legal.ts` before going live** (legal name, address, support and privacy emails, Grievance Officer, server location) and have the policy reviewed by a lawyer.

Deleting the account from My account (web) or More → My account (mobile) asks for the password. For the owner it removes the business from every table, deletes its uploaded files and leaves only a platform audit entry with the tenant ID. For any other team member it removes only their login. A deleted business keeps no link from referrals: the referrer's reward and its 5-reward cap stay intact.

## Platform admin panel

The ChatSaathi team manages all businesses from the admin panel, a **separate web app** in `admin-web/`. It shares the backend API with the customer app (`frontend/`) but nothing else:

| App | Folder | Local | Production | Signs in through |
|---|---|---|---|---|
| Customer app | `frontend/` | http://localhost:18081 | `app.yourbrand.in` | `/api/v1/auth/login` (business users only, cookie `cs_refresh`) |
| Admin panel | `admin-web/` | http://localhost:18082 | `admin.yourbrand.in` | `/api/v1/auth/admin/login` (platform admins only, cookie `cs_admin_refresh`) |

Admin accounts are refused by the customer app and business accounts by the admin panel. The two use different refresh cookies, so being signed in to one never affects the other. In production, `deploy/nginx/chatsaathi.conf` serves the admin API only on the admin host and has a commented IP allow-list for it.

Run the admin panel on its own with `cd admin-web; npm install; npm run dev` (http://localhost:5174, API proxied to `localhost:8080`), or with everything else via `scripts\dev-up.ps1`.

| Area | What you can do |
|---|---|
| **Overview** | Businesses, new sign-ups, active / trial / paid subscriptions, suspended businesses, users, WhatsApp numbers, today's messages, AI replies this month |
| **Businesses** | Search by business, owner name or email; filter by trial, paid, expired or suspended; see plan, users, numbers, usage and last activity |
| **Business detail** | Suspend or reactivate the business (signs its users out, stops AI replies, keeps data); suspend or reactivate users; reset a password (one-time password shown once); change plan, extend a trial or record a paid period by hand, with history; connect or disconnect a WhatsApp number for the business; view usage, profile and recent activity |
| **Activity log** | Sign-ups, sign-ins, connections, exports and every admin action, searchable |

**Create the first admin** by setting `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12+ characters) and restarting. The account is created once, in an internal "ChatSaathi Platform" tenant that never appears in the business list. Change the password under **My account** after the first login, then remove `ADMIN_PASSWORD` from the env.

**How access works:** admin users have the role `SUPER_ADMIN`. Only they can call `/api/v1/admin/**`, and those requests run without a tenant bound, so row-level security lets them see every business. Admins cannot change other admins or their own account from the panel. Business owners and admins can each change their password under **My account** in their own app.

## Configuration

| Variable | Purpose |
|---|---|
| `JWT_SECRET` | HMAC key for access tokens (32+ chars) |
| `APP_ENCRYPTION_KEY` | base64 of 32 random bytes; encrypts WhatsApp tokens |
| `WHATSAPP_APP_SECRET` | verifies webhook signatures (webhooks are rejected if unset) |
| `WHATSAPP_VERIFY_TOKEN` | webhook subscription handshake |
| `AI_PROVIDER` | `gemini`, `openai` or `auto` (default: Gemini when only a Gemini key is set, otherwise OpenAI) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay API keys (Dashboard > Account & Settings > API Keys). Online payments are off until both are set; use `rzp_test_` keys while testing |
| `RAZORPAY_WEBHOOK_SECRET` | Secret of the Razorpay webhook pointing at `{PUBLIC_BASE_URL}/api/v1/billing/webhook` (events `payment.captured`, `order.paid`, `payment.failed`) |
| `GEMINI_API_KEY`, `GEMINI_CHAT_MODEL`, `GEMINI_EMBEDDING_MODEL` | Google Gemini key and models (defaults `gemini-3.5-flash-lite`, `gemini-embedding-001`) |
| `GEMINI_THINKING_BUDGET` | Gemini 2.x models only: `0` (default) turns off thinking on 2.5 Flash. Ignored for Gemini 3 and newer |
| `OPENAI_API_KEY`, `OPENAI_CHAT_MODEL`, `OPENAI_EMBEDDING_MODEL` | OpenAI key and models |
| `EMBEDDING_DIMENSIONS` | must match the embedding model; also sizes the `vector(n)` column at first migration |
| `PUBLIC_BASE_URL`, `CORS_ALLOWED_ORIGINS`, `COOKIE_SECURE` | public URLs and cookie security |
| `PUSH_ENABLED` | mobile push notifications (default `true`) |
| `FCM_CREDENTIALS` | Firebase service-account key (JSON, base64 of it, or a file path); push is off when empty |

**Switching AI provider:** embeddings from Gemini and OpenAI are not comparable. After changing `AI_PROVIDER` or the embedding model, click **Reindex all** on the Knowledge Base page. Reindex rebuilds embeddings from the sections already saved, so files do not need to be uploaded again.

If you change `OPENAI_CHAT_MODEL` to a reasoning model that rejects `temperature`, remove that parameter in `OpenAiClient.chatJson`.

## API

Base path `/api/v1`. Responses use the shape `{ "success": true, "data": … }` or `{ "success": false, "error": "…" }`.

- **Auth:** `POST /auth/register` (optional `referralCode`), `GET /auth/referral/{code}` (public), `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /users/me`, `GET /users`
- **Business:** `GET|PUT /business/profile`, `GET|PUT /business/settings`
- **WhatsApp:** `GET /whatsapp/connect`, `POST /whatsapp/accounts`, `GET /whatsapp/accounts`, `GET /whatsapp/numbers`, `POST /whatsapp/disconnect`, `GET /whatsapp/templates`, `GET|POST /webhooks/whatsapp`
- **Conversations:** `GET /conversations`, `GET /conversations/{id}`, `GET /conversations/{id}/messages`, `POST /conversations/{id}/reply`, `PUT /conversations/{id}/assign`, `PUT /conversations/{id}/ai`, `PUT /conversations/{id}/status`
- **Contacts (DPDP):** `GET /contacts/{id}/export`, `DELETE /contacts/{id}`
- **Knowledge:** `POST /knowledge/documents` (multipart), `POST /knowledge/text`, `POST /knowledge/faq`, `GET /knowledge/documents`, `DELETE /knowledge/documents/{id}`, `POST /knowledge/reindex`, `GET /knowledge/preview?documentId=`
- **AI:** `POST /ai/test`, `POST /ai/reports`
- **Leads:** `GET /leads` (optional `status`, `temperature=HOT|WARM|COLD`), `POST /leads`, `PUT /leads/{id}` (incl. `temperature`), `GET /leads/export`
- **Billing:** `GET /billing/plans`, `GET /billing/subscription`, `POST /billing/checkout` (creates a Razorpay order; 501 when Razorpay keys are not set), `POST /billing/verify` (checks the Checkout signature and adds a month), `POST /billing/webhook` (Razorpay `payment.captured` / `order.paid` / `payment.failed`, signature-checked), `GET /billing/payments`, `GET /usage/summary`
- **Analytics:** `GET /analytics/summary`
- **Account:** `POST /account/delete` (password required; the owner deletes the whole business)
- **Referrals:** `GET /referrals` (the business's code, rewards earned and the businesses it referred)
- **Mobile:** `POST /auth/mobile/register`, `POST /auth/mobile/login`, `POST /auth/mobile/refresh`, `POST /auth/mobile/logout`, `POST /devices/push`, `POST /devices/push/remove`

## MVP acceptance checklist

- [ ] Two separate businesses can register.
- [ ] One tenant cannot access another tenant's data (try another tenant's conversation ID: expect 404).
- [ ] Meta webhook verification succeeds.
- [ ] A duplicate webhook delivery stores the message only once.
- [ ] AI answers from the correct business knowledge, and hands over when the information is missing.
- [ ] A human can take over a conversation, and the AI then stays silent.
- [ ] Failed deliveries are recorded and transient failures are retried.
- [ ] Usage is counted per tenant, and AI stops when the plan allowance is used up.
- [ ] WhatsApp tokens never appear in API responses or logs.
- [ ] Contact export and erasure work; old messages are purged by the retention job.

## Compliance reminders

- Use only the official WhatsApp Business Platform. Respect opt-outs (STOP is handled automatically), the 24-hour window, and template rules for anything outbound.
- Tell end customers they are talking to an AI assistant, for example in the business's greeting or profile.
- Put a privacy policy and a data processing agreement in place with each business customer. The DPDP Act 2023 and DPDP Rules 2025 apply in phases, so check which obligations are in force at launch.
