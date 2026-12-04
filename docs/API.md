# Crowdfund API

The Laravel API behind the Crowdfund website. Every endpoint below exists in `crowdfund-api/routes/api.php`
or `routes/web.php` (`php artisan route:list` lists them). **All example responses are real**: they were
recorded by calling each endpoint on the separate test database `crowdfund_test`, with made-up people
(Fatou the fund owner, Lamin the donor, an admin) and a faked Modem Pay API. Long lists are cut to
two items (`"… N more"`), and tokens are shown as `<token>`.

## Basics

| | |
|---|---|
| Base URL | `http://localhost:8000/api` (or the same path on the shared address, e.g. a Cloudflare tunnel) |
| Format | JSON. Send `Accept: application/json`. Uploads (fund photo, payment screenshot) use `multipart/form-data`. |
| Login | Laravel Sanctum bearer tokens: `Authorization: Bearer <token>`, from register, login or admin login. |
| Money | Dalasi (GMD), numbers like `500` or `499.5`. |
| Times | ISO 8601 in UTC, e.g. `2026-12-02T20:24:29.000000Z`. |

**Who may call what**

| Label | Meaning |
|---|---|
| Anyone | No token needed. |
| Logged-in user | Valid token, account not suspended (`auth:sanctum` + `EnsureNotSuspended`). |
| Fund owner | Logged-in user who owns the fund (checked in the controller). |
| Admin | Logged-in user with `is_admin` (`EnsureAdmin`). |

**Errors**

| Status | When | Body |
|---|---|---|
| 400 | Modem Pay webhook with a bad signature | `{"message": "Invalid signature."}` |
| 401 | Missing or invalid token | `{"message": "Unauthenticated."}` |
| 403 | Suspended user, non-admin on an admin route, or not the fund's owner | `{"message": "…"}` |
| 404 | Not found, or not visible to you (pending/hidden fund, someone else's screenshot) | `{"message": "…"}` |
| 409 | Donation, tip or report already handled | `{"message": "…"}` |
| 422 | Validation failed | `{"message": "…", "errors": {"field": ["…"]}}` |
| 429 | Too many requests (limits are listed per endpoint) | `{"message": "Too Many Attempts."}` |
| 502 | Modem Pay could not create the payment | `{"message": "…"}` |

**Statuses**

- Donation and tip: `pending` → `confirmed` or `rejected`. Only a pending one can change, once; a second
  attempt gets 409. Only confirmed donations count toward totals.
- Fund: `pending` (waiting for admin approval), `active`, `completed` (confirmed donations reached the goal), `hidden`.
- History actors (`history[].actor`): `donor`, `owner`, `admin`, `system` (Modem Pay webhook).

## Endpoints

| Method | URL | Purpose | Who |
|---|---|---|---|
| `GET` | [`/api/campaigns`](#get-apicampaigns) | List all live funds (approved, not hidden), newest first, with totals from confirmed donations only | Anyone (no login) |
| `GET` | [`/api/campaigns/{campaign}`](#get-apicampaignscampaign) | One fund | Anyone |
| `GET` | [`/api/payment-methods`](#get-apipayment-methods) | The payment methods the site supports, with the platform's own number for optional tips (or `null` when tips are off for that method) | Anyone (no login) |
| `GET` | [`/api/stats`](#get-apistats) | Numbers for the home page | Anyone (no login) |
| `POST` | [`/api/auth/register`](#post-apiauthregister) | Create an account | Anyone (no login) |
| `POST` | [`/api/auth/login`](#post-apiauthlogin) | Log in | Anyone (no login) |
| `GET` | [`/api/auth/me`](#get-apiauthme) | The logged-in user | Logged-in user (Bearer token), not suspended |
| `POST` | [`/api/auth/logout`](#post-apiauthlogout) | Delete the token used for this request | Logged-in user (Bearer token), not suspended |
| `GET` | [`/api/account`](#get-apiaccount) | The user's profile and their saved Wave / AfriMoney / QMoney numbers | Logged-in user (Bearer token), not suspended |
| `PUT` | [`/api/account/profile`](#put-apiaccountprofile) | Change name and phone | Logged-in user (Bearer token), not suspended |
| `PUT` | [`/api/account/payment-numbers`](#put-apiaccountpayment-numbers) | Save the owner's payout numbers | Logged-in user (Bearer token), not suspended |
| `POST` | [`/api/campaigns`](#post-apicampaigns) | Start a fund | Logged-in user (Bearer token), not suspended |
| `GET` | [`/api/account/funds`](#get-apiaccountfunds) | My funds | Logged-in user (Bearer token), not suspended |
| `POST` | [`/api/campaigns/{campaign}/reports`](#post-apicampaignscampaignreports) | Report a live fund to the admins | Logged-in user (Bearer token), not suspended |
| `POST` | [`/api/campaigns/{campaign}/donations`](#post-apicampaignscampaigndonations) | Backup ("Other ways to pay"): record a donation the donor has already sent to the owner's own payout number, plus an optional tip sent separately to the platform's number | Anyone (guests too) |
| `GET` | [`/api/account/donations`](#get-apiaccountdonations) | My donations | Logged-in user (Bearer token), not suspended |
| `GET` | [`/api/account/incoming-donations`](#get-apiaccountincoming-donations) | "Donations waiting for you" | Logged-in user (Bearer token), not suspended |
| `POST` | [`/api/account/incoming-donations/{donation}/confirm`](#post-apiaccountincoming-donationsdonationconfirm) | Confirm a pending donation after seeing the money in your wallet | Logged-in owner of the fund the donation belongs to |
| `POST` | [`/api/account/incoming-donations/{donation}/reject`](#post-apiaccountincoming-donationsdonationreject) | Reject a pending donation that is not in your wallet | Logged-in owner of the fund the donation belongs to |
| `GET` | [`/api/donations/{donation}/screenshot`](#get-apidonationsdonationscreenshot) | The payment screenshot the donor uploaded (private file) | The fund owner, the donor (if logged in when donating) or an admin |
| `POST` | [`/api/campaigns/{campaign}/donations/online`](#post-apicampaignscampaigndonationsonline) | Start an online payment | Anyone (guests too) |
| `POST` | [`/api/webhooks/modempay`](#post-apiwebhooksmodempay) | Modem Pay calls this after a payment | Modem Pay only (checked by signature) |
| `GET` | [`/payments/modempay/{result}/{donation}`](#get-paymentsmodempayresultdonation) | Where Modem Pay sends the donor back (`result` is `done` or `cancelled`) | Anyone (no login) |
| `POST` | [`/api/admin/login`](#post-apiadminlogin) | Log in to the admin area | Anyone (no login) |
| `POST` | [`/api/admin/logout`](#post-apiadminlogout) | Delete the admin token used | Admin (Bearer token from admin login) |
| `GET` | [`/api/admin/overview`](#get-apiadminoverview) | Dashboard counts | Admin (Bearer token from admin login) |
| `GET` | [`/api/admin/users`](#get-apiadminusers) | Users, 25 per page, with funds count and amounts given and received | Admin (Bearer token from admin login) |
| `GET` | [`/api/admin/users/{user}`](#get-apiadminusersuser) | One user with their funds, donations given and donations received | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/users/{user}/suspend`](#post-apiadminusersusersuspend) | Suspend a user | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/users/{user}/unsuspend`](#post-apiadminusersuserunsuspend) | Lift a suspension | Admin (Bearer token from admin login) |
| `GET` | [`/api/admin/funds`](#get-apiadminfunds) | Funds in any status, 25 per page, with counts per status | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/funds/{campaign}/approve`](#post-apiadminfundscampaignapprove) | Approve a pending fund so it goes live | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/funds/{campaign}/hide`](#post-apiadminfundscampaignhide) | Hide a fund from the public | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/funds/{campaign}/show`](#post-apiadminfundscampaignshow) | Show a hidden fund again | Admin (Bearer token from admin login) |
| `GET` | [`/api/admin/donations`](#get-apiadmindonations) | All donations, 25 per page, with history, donor account and tip | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/donations/{donation}/confirm`](#post-apiadmindonationsdonationconfirm) | Confirm a pending donation (for example when the owner shows proof) | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/donations/{donation}/reject`](#post-apiadmindonationsdonationreject) | Reject a pending donation | Admin (Bearer token from admin login) |
| `GET` | [`/api/admin/tips`](#get-apiadmintips) | Optional tips paid to the platform's numbers (up to 200) | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/tips/{tip}/confirm`](#post-apiadmintipstipconfirm) | Confirm a tip after seeing it in the platform's wallet | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/tips/{tip}/reject`](#post-apiadmintipstipreject) | Reject a tip | Admin (Bearer token from admin login) |
| `GET` | [`/api/admin/reports`](#get-apiadminreports) | Reports about funds (up to 200) | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/reports/{report}/hide-fund`](#post-apiadminreportsreporthide-fund) | Resolve a report by hiding the fund | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/reports/{report}/dismiss`](#post-apiadminreportsreportdismiss) | Resolve a report without action | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/campaigns/{campaign}/unhide`](#post-apiadmincampaignscampaignunhide) | Show a fund that was hidden after a report | Admin (Bearer token from admin login) |
| `GET` | [`/api/admin/payouts`](#get-apiadminpayouts) | Online money per fund: collected, paid out, balance, with payouts | Admin (Bearer token from admin login) |
| `POST` | [`/api/admin/funds/{campaign}/payouts`](#post-apiadminfundscampaignpayouts) | Record a simulated payout to the fund's owner | Admin (Bearer token from admin login) |

## Funds and site data (public)

### GET /api/campaigns

List all live funds (approved, not hidden), newest first, with totals from confirmed donations only.

- **Who:** Anyone (no login)
- **Parameters:** none

*Example*

```http
GET /api/campaigns
```

Response `200 OK`:

```json
[
  {
    "id": 1,
    "title": "School fees for Awa",
    "category": "education",
    "organizer_name": "Fatou Jallow",
    "description": "Awa starts senior school in January.",
    "goal_amount": 15000,
    "raised_amount": 0,
    "donations_count": 0,
    "image_url": "/storage/funds/c9ae84e4-5a7a-4405-b202-e83918bb5f42.webp",
    "card_image_url": "/storage/funds/c9ae84e4-5a7a-4405-b202-e83918bb5f42-600.webp",
    "status": "active",
    "is_owner": false,
    "created_at": "2026-12-02T20:27:06.000000Z"
  }
]
```

### GET /api/campaigns/{campaign}

One fund: story, totals, the last 10 confirmed donations, the owner's payout numbers per method (`payment_methods`, used only by the "Other ways to pay" backup on the site), and `online_payment` (Modem Pay, test mode: the site's one main "Pay with mobile money" button) or `null`. Pending or hidden funds are visible only to their owner and admins; others get 404.

- **Who:** Anyone; the owner and admins also see their pending or hidden funds (send the token)
- **Parameters:** none

*Example*

```http
GET /api/campaigns/1
```

Response `200 OK`:

```json
{
  "id": 1,
  "title": "School fees for Awa",
  "category": "education",
  "organizer_name": "Fatou Jallow",
  "description": "Awa starts senior school in January.",
  "goal_amount": 15000,
  "raised_amount": 0,
  "donations_count": 0,
  "image_url": "/storage/funds/c9ae84e4-5a7a-4405-b202-e83918bb5f42.webp",
  "card_image_url": "/storage/funds/c9ae84e4-5a7a-4405-b202-e83918bb5f42-600.webp",
  "status": "active",
  "is_owner": false,
  "created_at": "2026-12-02T20:27:06.000000Z",
  "recent_donations": [],
  "payment_methods": [
    {
      "key": "wave",
      "label": "Wave",
      "number": "+220 871 234 567",
      "account_name": "Fatou Jallow",
      "networks": null,
      "tip_number": "+220 870 000 001",
      "tip_account_name": "Crowdfund"
    },
    {
      "key": "afrimoney",
      "label": "AfriMoney",
      "number": "+220 871 234 567",
      "account_name": "Fatou Jallow",
      "networks": [
        "africell"
      ],
      "tip_number": "+220 870 000 002",
      "tip_account_name": "Crowdfund"
    }
  ],
  "online_payment": {
    "key": "modempay",
    "label": "Modem Pay",
    "test_mode": true,
    "min_amount": 10
  }
}
```

```http
GET /api/campaigns/1
```

Response `404 Not Found`:

```json
{
  "message": ""
}
```

### GET /api/payment-methods

The payment methods the site supports, with the platform's own number for optional tips (or `null` when tips are off for that method).

- **Who:** Anyone (no login)
- **Parameters:** none

*Example*

```http
GET /api/payment-methods
```

Response `200 OK`:

```json
{
  "currency": {
    "code": "GMD",
    "symbol": "D"
  },
  "methods": [
    {
      "key": "wave",
      "label": "Wave",
      "tip_number": "+220 870 000 001",
      "tip_account_name": "Crowdfund"
    },
    {
      "key": "afrimoney",
      "label": "AfriMoney",
      "tip_number": "+220 870 000 002",
      "tip_account_name": "Crowdfund"
    },
    "… 1 more"
  ]
}
```

### GET /api/stats

Numbers for the home page: total raised and number of donations (confirmed only), live funds, funds that reached their goal.

- **Who:** Anyone (no login)
- **Parameters:** none

*Example*

```http
GET /api/stats
```

Response `200 OK`:

```json
{
  "raised_total": 750,
  "donations_count": 2,
  "active_funds": 1,
  "goals_reached": 0
}
```

## Accounts

### POST /api/auth/register

Create an account. Returns a Sanctum bearer token. Nobody can make themselves an admin here.

- **Who:** Anyone (no login); 10 per minute per IP
- **Parameters:** `name` (required), `email` (required, unique), `password` (required, min 8, needs `password_confirmation`), `phone` (optional, Gambian mobile: 9 digits starting 87/83/86, or 7-digit Gamcel starting 9; old 7-digit numbers are refused).

*Example*

```http
POST /api/auth/register
Content-Type: application/json

{
  "name": "Fatou Jallow",
  "email": "fatou@example.com",
  "password": "fatou-pass-1",
  "password_confirmation": "fatou-pass-1",
  "phone": "871 234 567"
}
```

Response `201 Created`:

```json
{
  "token": "1|<token>",
  "user": {
    "id": 1,
    "name": "Fatou Jallow",
    "email": "fatou@example.com",
    "phone": "+220 871 234 567"
  }
}
```

*Validation error*

```http
POST /api/auth/register
Content-Type: application/json

{
  "name": "",
  "email": "fatou@example.com",
  "password": "short",
  "password_confirmation": "other",
  "phone": "7123456"
}
```

Response `422 Unprocessable Content`:

```json
{
  "message": "The name field is required. (and 4 more errors)",
  "errors": {
    "name": [
      "The name field is required."
    ],
    "email": [
      "An account with this email already exists. Try logging in."
    ],
    "password": [
      "The password field confirmation does not match.",
      "The password field must be at least 8 characters."
    ],
    "phone": [
      "Use the new 9-digit number, e.g. 87 XXX XXXX"
    ]
  }
}
```

### POST /api/auth/login

Log in. Returns a new bearer token. Suspended users get 403.

- **Who:** Anyone (no login); 5 per minute per email and IP
- **Parameters:** `email`, `password` (both required).

*Example*

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "fatou@example.com",
  "password": "fatou-pass-1"
}
```

Response `200 OK`:

```json
{
  "token": "2|<token>",
  "user": {
    "id": 1,
    "name": "Fatou Jallow",
    "email": "fatou@example.com",
    "phone": "+220 871 234 567"
  }
}
```

*Wrong password*

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "fatou@example.com",
  "password": "wrong"
}
```

Response `422 Unprocessable Content`:

```json
{
  "message": "Wrong email or password.",
  "errors": {
    "email": [
      "Wrong email or password."
    ]
  }
}
```

### GET /api/auth/me

The logged-in user.

- **Who:** Logged-in user (Bearer token), not suspended
- **Parameters:** none

*Example*

```http
GET /api/auth/me
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "id": 1,
  "name": "Fatou Jallow",
  "email": "fatou@example.com",
  "phone": "+220 871 234 567"
}
```

*Any member route without a valid token*

```http
GET /api/account
```

Response `401 Unauthorized`:

```json
{
  "message": "Unauthenticated."
}
```

### POST /api/auth/logout

Delete the token used for this request.

- **Who:** Logged-in user (Bearer token), not suspended
- **Parameters:** none

*Example*

```http
POST /api/auth/logout
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "ok": true
}
```

### GET /api/account

The user's profile and their saved Wave / AfriMoney / QMoney numbers. `needs_update` / `issue` flag numbers saved before the 9-digit change or on the wrong network.

- **Who:** Logged-in user (Bearer token), not suspended
- **Parameters:** none

*Example*

```http
GET /api/account
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "user": {
    "id": 1,
    "name": "Fatou Jallow",
    "email": "fatou@example.com",
    "phone": "+220 871 234 567",
    "phone_needs_update": false,
    "phone_issue": null
  },
  "payment_numbers": [
    {
      "method": "wave",
      "label": "Wave",
      "number": "+220 871 234 567",
      "networks": null,
      "needs_update": false,
      "issue": null
    },
    {
      "method": "afrimoney",
      "label": "AfriMoney",
      "number": "+220 871 234 567",
      "networks": [
        "africell"
      ],
      "needs_update": false,
      "issue": null
    },
    "… 1 more"
  ]
}
```

### PUT /api/account/profile

Change name and phone.

- **Who:** Logged-in user (Bearer token), not suspended
- **Parameters:** `name` (required), `phone` (optional, Gambian mobile).

*Example*

```http
PUT /api/account/profile
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Fatou Jallow",
  "phone": "+220 871 234 567"
}
```

Response `200 OK`:

```json
{
  "user": {
    "id": 1,
    "name": "Fatou Jallow",
    "email": "fatou@example.com",
    "phone": "+220 871 234 567",
    "phone_needs_update": false,
    "phone_issue": null
  },
  "payment_numbers": [
    {
      "method": "wave",
      "label": "Wave",
      "number": null,
      "networks": null,
      "needs_update": false,
      "issue": null
    },
    {
      "method": "afrimoney",
      "label": "AfriMoney",
      "number": null,
      "networks": [
        "africell"
      ],
      "needs_update": false,
      "issue": null
    },
    "… 1 more"
  ]
}
```

### PUT /api/account/payment-numbers

Save the owner's payout numbers (shown on My account as "My payout numbers"): online money is paid out to them, and donors using "Other ways to pay" can send money straight to them. Only the methods sent are changed; an empty string removes one. AfriMoney needs an Africell (87) number, QMoney a QCell (83) number; Wave takes any accepted network.

- **Who:** Logged-in user (Bearer token), not suspended
- **Parameters:** `wave`, `afrimoney`, `qmoney` (each optional; Gambian mobile or empty).

*Example*

```http
PUT /api/account/payment-numbers
Authorization: Bearer <token>
Content-Type: application/json

{
  "wave": "871 234 567",
  "afrimoney": "871 234 567",
  "qmoney": ""
}
```

Response `200 OK`:

```json
{
  "user": {
    "id": 1,
    "name": "Fatou Jallow",
    "email": "fatou@example.com",
    "phone": "+220 871 234 567",
    "phone_needs_update": false,
    "phone_issue": null
  },
  "payment_numbers": [
    {
      "method": "wave",
      "label": "Wave",
      "number": "+220 871 234 567",
      "networks": null,
      "needs_update": false,
      "issue": null
    },
    {
      "method": "afrimoney",
      "label": "AfriMoney",
      "number": "+220 871 234 567",
      "networks": [
        "africell"
      ],
      "needs_update": false,
      "issue": null
    },
    "… 1 more"
  ]
}
```

*Wrong network for the method*

```http
PUT /api/account/payment-numbers
Authorization: Bearer <token>
Content-Type: application/json

{
  "qmoney": "871 234 567"
}
```

Response `422 Unprocessable Content`:

```json
{
  "message": "QMoney number: Use a QCell number starting with 83.",
  "errors": {
    "qmoney": [
      "QMoney number: Use a QCell number starting with 83."
    ]
  }
}
```

## Starting a fund

### POST /api/campaigns

Start a fund. It waits for admin approval (`status: "pending"`). The photo is resized on the server to WebP (1200 px and a 600 px card version). The owner must have saved at least one payment number first.

- **Who:** Logged-in user (Bearer token), not suspended; 10 per minute
- **Parameters:** `title` (required, max 255), `category` (required: medical, education, emergency, community, farming, funeral, business, other), `organizer_name` (required), `description` (required, max 5000), `goal_amount` (required, 1 or more), `image` (optional JPG/PNG/WebP, max 2 MB). Send as `multipart/form-data` when there is a photo.

*Example*

```http
POST /api/campaigns
Authorization: Bearer <token>
Content-Type: multipart/form-data

title: School fees for Awa
category: education
organizer_name: Fatou Jallow
description: Awa starts senior school in January.
goal_amount: 15000
image: (file: awa.jpg)
```

Response `201 Created`:

```json
{
  "id": 1,
  "title": "School fees for Awa",
  "category": "education",
  "organizer_name": "Fatou Jallow",
  "description": "Awa starts senior school in January.",
  "goal_amount": 15000,
  "raised_amount": 0,
  "donations_count": 0,
  "image_url": "/storage/funds/c9ae84e4-5a7a-4405-b202-e83918bb5f42.webp",
  "card_image_url": "/storage/funds/c9ae84e4-5a7a-4405-b202-e83918bb5f42-600.webp",
  "status": "pending",
  "is_owner": true,
  "created_at": "2026-12-02T20:27:06.000000Z"
}
```

*Validation error*

```http
POST /api/campaigns
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "",
  "category": "cars",
  "goal_amount": 0
}
```

Response `422 Unprocessable Content`:

```json
{
  "message": "The title field is required. (and 4 more errors)",
  "errors": {
    "title": [
      "The title field is required."
    ],
    "category": [
      "Please choose a category from the list."
    ],
    "organizer_name": [
      "The organizer name field is required."
    ],
    "description": [
      "The description field is required."
    ],
    "goal_amount": [
      "The goal amount field must be at least 1."
    ]
  }
}
```

### GET /api/account/funds

My funds: every fund the user started, in any status, with `pending_donations_count` (wallet donations waiting for the owner) and `online`: money collected online (confirmed Modem Pay donations), paid out to the owner and the balance.

- **Who:** Logged-in user (Bearer token), not suspended
- **Parameters:** none

*Example* (recorded on the test database, as the owner of a fund with one D500 online donation and D400 paid out)

```http
GET /api/account/funds
Authorization: Bearer <token>
```

Response `200 OK`:

```json
[
  {
    "id": 1,
    "title": "Clinic roof (online only)",
    "category": "community",
    "organizer_name": "Awa Online",
    "goal_amount": 9000,
    "raised_amount": 500,
    "donations_count": 1,
    "pending_donations_count": 0,
    "image_url": null,
    "card_image_url": null,
    "status": "active",
    "created_at": "2026-12-04T21:12:09.000000Z",
    "online": {
      "collected_online": 500,
      "paid_out": 450,
      "balance": 50
    }
  }
]
```

### POST /api/campaigns/{campaign}/reports

Report a live fund to the admins. One open report per user per fund.

- **Who:** Logged-in user (Bearer token), not suspended; 10 per minute
- **Parameters:** `reason` (required: scam, fake_story, inappropriate, other), `note` (required when the reason is `other`, max 1000).

*Example*

```http
POST /api/campaigns/1/reports
Authorization: Bearer <token>
Content-Type: application/json

{
  "reason": "fake_story",
  "note": "The same photo is on another fund."
}
```

Response `201 Created`:

```json
{
  "id": 1,
  "status": "open"
}
```

*Already reported*

```http
POST /api/campaigns/1/reports
Authorization: Bearer <token>
Content-Type: application/json

{
  "reason": "scam"
}
```

Response `422 Unprocessable Content`:

```json
{
  "message": "You have already reported this fund. Our team will review it."
}
```

## Donations

The site's main way to give is "Pay with mobile money" (Modem Pay, see below). This endpoint is the backup behind "Other ways to pay": the donor sends money straight to the fund owner's own payout number. The wallets offer no public way to check a payment, so each donation stays **pending** until the fund owner sees it in their wallet and confirms it (an admin can also act). Only **confirmed** donations count toward totals. Every status change is logged.

### POST /api/campaigns/{campaign}/donations

Backup ("Other ways to pay"): record a donation the donor has already sent to the owner's own payout number, plus an optional tip sent separately to the platform's number. Transaction IDs are stored without spaces in upper case and must be unique across all donations and tips (any fund, any method). A logged-in donor is linked to the donation (for My donations).

- **Who:** Anyone (guests too); send the token to link it to your account; 60 per minute per IP
- **Parameters:** `amount` (required, 1 or more), `payment_method` (required, one the owner has a number for), `transaction_id` (required, max 100, unique), `sender_number` (required, the wallet number paid from, right network for the method), `paid_at` (required, date-time, not in the future, within 30 days), `donor_name` (optional), `screenshot` (optional JPG/PNG/WebP, max 2 MB, stored privately as WebP), `tip_amount` (optional, 0 or at least 1), `tip_transaction_id` (required when there is a tip; must differ from `transaction_id`). Use `multipart/form-data` when sending a screenshot.

*Example*

```http
POST /api/campaigns/1/donations
Authorization: Bearer <token>
Content-Type: application/json

{
  "amount": 500,
  "payment_method": "wave",
  "transaction_id": "T 2412 05AB",
  "sender_number": "831 111 222",
  "paid_at": "2026-12-02T20:17:06+00:00",
  "donor_name": "Lamin",
  "tip_amount": 25,
  "tip_transaction_id": "T241205CD"
}
```

Response `201 Created`:

```json
{
  "id": 1,
  "campaign": {
    "id": 1,
    "title": "School fees for Awa"
  },
  "donor_name": "Lamin",
  "amount": 500,
  "payment_method": "wave",
  "payment_method_label": "Wave",
  "recipient_number": "+220 871 234 567",
  "sender_number": "+220 831 111 222",
  "transaction_id": "T241205AB",
  "paid_at": "2026-12-02T20:17:06.000000Z",
  "has_screenshot": false,
  "status": "pending",
  "created_at": "2026-12-02T20:27:06.000000Z",
  "reviewed_at": null,
  "tip": {
    "amount": 25,
    "transaction_id": "T241205CD",
    "status": "pending"
  }
}
```

*With a screenshot (multipart)*

```http
POST /api/campaigns/1/donations
Authorization: Bearer <token>
Content-Type: multipart/form-data

amount: 300
payment_method: afrimoney
transaction_id: AM88123456
sender_number: 871 999 888
paid_at: 2026-12-02T20:22:06+00:00
screenshot: (file: receipt.png)
```

Response `201 Created`:

```json
{
  "id": 2,
  "campaign": {
    "id": 1,
    "title": "School fees for Awa"
  },
  "donor_name": null,
  "amount": 300,
  "payment_method": "afrimoney",
  "payment_method_label": "AfriMoney",
  "recipient_number": "+220 871 234 567",
  "sender_number": "+220 871 999 888",
  "transaction_id": "AM88123456",
  "paid_at": "2026-12-02T20:22:06.000000Z",
  "has_screenshot": true,
  "status": "pending",
  "created_at": "2026-12-02T20:27:07.000000Z",
  "reviewed_at": null,
  "tip": null
}
```

*Transaction ID already used (spacing and case don't matter)*

```http
POST /api/campaigns/1/donations
Content-Type: application/json

{
  "amount": 200,
  "payment_method": "afrimoney",
  "transaction_id": "t241205ab",
  "sender_number": "871 999 888",
  "paid_at": "2026-12-02T20:25:06+00:00"
}
```

Response `422 Unprocessable Content`:

```json
{
  "message": "This transaction ID has already been used.",
  "errors": {
    "transaction_id": [
      "This transaction ID has already been used."
    ]
  }
}
```

*Missing fields*

```http
POST /api/campaigns/1/donations
Content-Type: application/json

{
  "amount": 200,
  "payment_method": "wave"
}
```

Response `422 Unprocessable Content`:

```json
{
  "message": "Enter the transaction ID from your payment confirmation message. (and 2 more errors)",
  "errors": {
    "transaction_id": [
      "Enter the transaction ID from your payment confirmation message."
    ],
    "sender_number": [
      "Enter the wallet number you paid from."
    ],
    "paid_at": [
      "Enter when you made the payment."
    ]
  }
}
```

### GET /api/account/donations

My donations: everything the user gave while logged in, newest first (up to 200), with status.

- **Who:** Logged-in user (Bearer token), not suspended
- **Parameters:** none

*Example*

```http
GET /api/account/donations
Authorization: Bearer <token>
```

Response `200 OK`:

```json
[
  {
    "id": 3,
    "campaign": {
      "id": 1,
      "title": "School fees for Awa"
    },
    "donor_name": "Isatou",
    "amount": 250,
    "payment_method": "modempay",
    "payment_method_label": "Modem Pay",
    "recipient_number": null,
    "sender_number": null,
    "transaction_id": null,
    "paid_at": null,
    "has_screenshot": false,
    "status": "pending",
    "created_at": "2026-12-02T20:27:07.000000Z",
    "reviewed_at": null
  },
  {
    "id": 2,
    "campaign": {
      "id": 1,
      "title": "School fees for Awa"
    },
    "donor_name": null,
    "amount": 300,
    "payment_method": "afrimoney",
    "payment_method_label": "AfriMoney",
    "recipient_number": "+220 871 234 567",
    "sender_number": "+220 871 999 888",
    "transaction_id": "AM88123456",
    "paid_at": "2026-12-02T20:22:06.000000Z",
    "has_screenshot": true,
    "status": "pending",
    "created_at": "2026-12-02T20:27:07.000000Z",
    "reviewed_at": null
  },
  "… 1 more"
]
```

### GET /api/account/incoming-donations

"Donations waiting for you": donations to the user's own funds, with the payment facts and the status history. Modem Pay donations are left out while pending, because they are confirmed by Modem Pay.

- **Who:** Logged-in user (Bearer token), not suspended
- **Parameters:** Query `status`: `pending` (default), `confirmed`, `rejected` or `all`.

*Example*

```http
GET /api/account/incoming-donations
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "donations": [
    {
      "id": 2,
      "campaign": {
        "id": 1,
        "title": "School fees for Awa"
      },
      "donor_name": null,
      "amount": 300,
      "payment_method": "afrimoney",
      "payment_method_label": "AfriMoney",
      "recipient_number": "+220 871 234 567",
      "sender_number": "+220 871 999 888",
      "transaction_id": "AM88123456",
      "paid_at": "2026-12-02T20:22:06.000000Z",
      "has_screenshot": true,
      "status": "pending",
      "created_at": "2026-12-02T20:27:07.000000Z",
      "reviewed_at": null,
      "history": [
        {
          "from": null,
          "to": "pending",
          "actor": "donor",
          "by": "Lamin Ceesay",
          "note": null,
          "at": "2026-12-02T20:27:07.000000Z"
        }
      ]
    },
    {
      "id": 1,
      "campaign": {
        "id": 1,
        "title": "School fees for Awa"
      },
      "donor_name": "Lamin",
      "amount": 500,
      "payment_method": "wave",
      "payment_method_label": "Wave",
      "recipient_number": "+220 871 234 567",
      "sender_number": "+220 831 111 222",
      "transaction_id": "T241205AB",
      "paid_at": "2026-12-02T20:17:06.000000Z",
      "has_screenshot": false,
      "status": "pending",
      "created_at": "2026-12-02T20:27:06.000000Z",
      "reviewed_at": null,
      "history": [
        {
          "from": null,
          "to": "pending",
          "actor": "donor",
          "by": "Lamin Ceesay",
          "note": null,
          "at": "2026-12-02T20:27:06.000000Z"
        }
      ]
    }
  ],
  "pending_count": 2
}
```

### POST /api/account/incoming-donations/{donation}/confirm

Confirm a pending donation after seeing the money in your wallet. It then counts toward the fund's total.

- **Who:** Logged-in owner of the fund the donation belongs to; 60 per minute
- **Parameters:** `note` (optional, max 255).
- **Note:** Online (Modem Pay) donations return 409: they are confirmed by the webhook, not by hand.

*Example*

```http
POST /api/account/incoming-donations/1/confirm
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "id": 1,
  "campaign": {
    "id": 1,
    "title": "School fees for Awa"
  },
  "donor_name": "Lamin",
  "amount": 500,
  "payment_method": "wave",
  "payment_method_label": "Wave",
  "recipient_number": "+220 871 234 567",
  "sender_number": "+220 831 111 222",
  "transaction_id": "T241205AB",
  "paid_at": "2026-12-02T20:17:06.000000Z",
  "has_screenshot": false,
  "status": "confirmed",
  "created_at": "2026-12-02T20:27:06.000000Z",
  "reviewed_at": "2026-12-02T20:27:07.000000Z",
  "history": [
    {
      "from": null,
      "to": "pending",
      "actor": "donor",
      "by": "Lamin Ceesay",
      "note": null,
      "at": "2026-12-02T20:27:06.000000Z"
    },
    {
      "from": "pending",
      "to": "confirmed",
      "actor": "owner",
      "by": "Fatou Jallow",
      "note": null,
      "at": "2026-12-02T20:27:07.000000Z"
    }
  ]
}
```

*Already confirmed or rejected*

```http
POST /api/account/incoming-donations/1/confirm
Authorization: Bearer <token>
```

Response `409 Conflict`:

```json
{
  "message": "This donation has already been confirmed or rejected."
}
```

*Not your fund*

```http
POST /api/account/incoming-donations/2/reject
Authorization: Bearer <token>
```

Response `403 Forbidden`:

```json
{
  "message": "You can only confirm or reject donations to your own funds."
}
```

### POST /api/account/incoming-donations/{donation}/reject

Reject a pending donation that is not in your wallet.

- **Who:** Logged-in owner of the fund the donation belongs to; 60 per minute
- **Parameters:** `note` (optional, max 255).

*Example*

```http
POST /api/account/incoming-donations/2/reject
Authorization: Bearer <token>
Content-Type: application/json

{
  "note": "Not in my wallet"
}
```

Response `200 OK`:

```json
{
  "id": 2,
  "campaign": {
    "id": 1,
    "title": "School fees for Awa"
  },
  "donor_name": null,
  "amount": 300,
  "payment_method": "afrimoney",
  "payment_method_label": "AfriMoney",
  "recipient_number": "+220 871 234 567",
  "sender_number": "+220 871 999 888",
  "transaction_id": "AM88123456",
  "paid_at": "2026-12-02T20:22:06.000000Z",
  "has_screenshot": true,
  "status": "rejected",
  "created_at": "2026-12-02T20:27:07.000000Z",
  "reviewed_at": "2026-12-02T20:27:07.000000Z",
  "history": [
    {
      "from": null,
      "to": "pending",
      "actor": "donor",
      "by": "Lamin Ceesay",
      "note": null,
      "at": "2026-12-02T20:27:07.000000Z"
    },
    {
      "from": "pending",
      "to": "rejected",
      "actor": "owner",
      "by": "Fatou Jallow",
      "note": "Not in my wallet",
      "at": "2026-12-02T20:27:07.000000Z"
    }
  ]
}
```

### GET /api/donations/{donation}/screenshot

The payment screenshot the donor uploaded (private file).

- **Who:** The fund owner, the donor (if logged in when donating) or an admin; anyone else gets 404
- **Parameters:** none

*Example*

```http
GET /api/donations/2/screenshot
Authorization: Bearer <token>
```

Response `200 OK`

Body: the image file (`Content-Type: image/webp`).

## Modem Pay (optional, test mode only)

Turned on only when `MODEMPAY_SECRET_KEY` is a test key (`sk_test_…`). Otherwise `online_payment` is `null` and the endpoints below return 404 (the webhook returns 503 until `MODEMPAY_WEBHOOK_SECRET` is set). The money goes to the platform's Modem Pay account, not the owner's wallet. Live mode is not built.

### POST /api/campaigns/{campaign}/donations/online

Start a payment for the site's one main "Pay with mobile money" button (it works for every live fund, also when the owner has no payout number; the donor chooses Wave, AfriMoney or QMoney on Modem Pay's page): creates a pending donation and a Modem Pay payment intent (`POST https://api.modempay.com/v1/payments`), and returns `payment_link`, Modem Pay's checkout page. The site sends the donor there.

- **Who:** Anyone (guests too); 60 per minute per IP
- **Parameters:** `amount` (required, at least D10, Modem Pay's minimum), `donor_name` (optional).
- **Note:** If Modem Pay refuses or can't be reached, the donation is deleted and the response is 502.

*Example*

```http
POST /api/campaigns/1/donations/online
Authorization: Bearer <token>
Content-Type: application/json

{
  "amount": 250,
  "donor_name": "Isatou"
}
```

Response `201 Created`:

```json
{
  "id": 3,
  "campaign": {
    "id": 1,
    "title": "School fees for Awa"
  },
  "donor_name": "Isatou",
  "amount": 250,
  "payment_method": "modempay",
  "payment_method_label": "Modem Pay",
  "recipient_number": null,
  "sender_number": null,
  "transaction_id": null,
  "paid_at": null,
  "has_screenshot": false,
  "status": "pending",
  "created_at": "2026-12-02T20:27:07.000000Z",
  "reviewed_at": null,
  "payment_link": "https://test.checkout.modempay.com/6b63ccef-0232-4be1-b53d-be6823767874"
}
```

### POST /api/webhooks/modempay

Modem Pay calls this after a payment. The `x-modem-signature` header must be the hex HMAC-SHA512 of the raw body, keyed with the webhook secret; otherwise 400 and nothing changes. Each event (event name + payment id) is handled once; repeats return `duplicate`. `charge.succeeded` confirms the donation only for a test-mode payment with the same amount and currency (GMD). `charge.failed` leaves it pending; `charge.cancelled`, `payment_intent.cancelled` and `payment_intent.expired` reject it.

- **Who:** Modem Pay only (checked by signature); 300 per minute
- **Parameters:** JSON body from Modem Pay: `event`, `payload` (with `id`, `amount`, `currency`, `transaction_reference`, `test_mode`, and the `metadata` this site sent: `donation_id` and a secret `reference`).
- **Note:** Other `status` values in a 200 response: `failed_left_pending`, `rejected`, `amount_mismatch_left_pending`, `ignored_live_mode`, `ignored_unknown_donation`, `ignored_already_reviewed`, `ignored_event`. Modem Pay retries anything that isn't 2xx.

*Example*

```http
POST /api/webhooks/modempay
x-modem-signature: <hex HMAC-SHA512 of the raw body>
Content-Type: application/json

{
  "event": "charge.succeeded",
  "payload": {
    "id": "23419194-7324-4c2b-a74b-d8fba736e692",
    "type": "payment",
    "amount": 250,
    "currency": "GMD",
    "status": "completed",
    "transaction_reference": "MP240512001",
    "payment_intent_id": "273ac751-369d-4198-8340-da480208bded",
    "metadata": {
      "donation_id": 3,
      "reference": "VnngOjtqEYXQ2fRb5v9xaWLB9V05dL5wI3dRS3Rq"
    },
    "test_mode": true
  }
}
```

Response `200 OK`:

```json
{
  "status": "confirmed"
}
```

*Same event delivered again*

```http
POST /api/webhooks/modempay
x-modem-signature: <hex HMAC-SHA512 of the raw body>
Content-Type: application/json

{
  "event": "charge.succeeded",
  "payload": {
    "id": "23419194-7324-4c2b-a74b-d8fba736e692",
    "type": "payment",
    "amount": 250,
    "currency": "GMD",
    "status": "completed",
    "transaction_reference": "MP240512001",
    "payment_intent_id": "273ac751-369d-4198-8340-da480208bded",
    "metadata": {
      "donation_id": 3,
      "reference": "VnngOjtqEYXQ2fRb5v9xaWLB9V05dL5wI3dRS3Rq"
    },
    "test_mode": true
  }
}
```

Response `200 OK`:

```json
{
  "status": "duplicate"
}
```

*Bad signature*

```http
POST /api/webhooks/modempay
x-modem-signature: <hex HMAC-SHA512 of the raw body>
Content-Type: application/json

{
  "event": "charge.succeeded",
  "payload": {
    "id": "23419194-7324-4c2b-a74b-d8fba736e692",
    "type": "payment",
    "amount": 250,
    "currency": "GMD",
    "status": "completed",
    "transaction_reference": "MP240512001",
    "payment_intent_id": "273ac751-369d-4198-8340-da480208bded",
    "metadata": {
      "donation_id": 3,
      "reference": "VnngOjtqEYXQ2fRb5v9xaWLB9V05dL5wI3dRS3Rq"
    },
    "test_mode": true
  }
}
```

Response `400 Bad Request`:

```json
{
  "message": "Invalid signature."
}
```

### GET /payments/modempay/{result}/{donation}

Where Modem Pay sends the donor back (`result` is `done` or `cancelled`). It only redirects to the fund page; it never changes a donation (only the signed webhook does).

- **Who:** Anyone (no login)
- **Parameters:** none

*Example*

```http
GET /payments/modempay/done/3
```

Response `302 Found`

```http
Location: http://localhost:8000/#/fund/1?payment=done
```

## Admin

All admin routes need a token from `POST /api/admin/login` (or any token of an admin user). Non-admins get 403.

### POST /api/admin/login

Log in to the admin area. Non-admin accounts get the same "wrong email or password" answer.

- **Who:** Anyone (no login); 5 per minute per email and IP
- **Parameters:** `email`, `password`.

*Example*

```http
POST /api/admin/login
Content-Type: application/json

{
  "email": "admin@example.com",
  "password": "admin-pass-123"
}
```

Response `200 OK`:

```json
{
  "token": "3|<token>",
  "name": "Site Admin"
}
```

*Not an admin*

```http
POST /api/admin/login
Content-Type: application/json

{
  "email": "fatou@example.com",
  "password": "fatou-pass-1"
}
```

Response `422 Unprocessable Content`:

```json
{
  "message": "Wrong email or password.",
  "errors": {
    "email": [
      "Wrong email or password."
    ]
  }
}
```

*A normal user's token on any admin route*

```http
GET /api/admin/overview
Authorization: Bearer <token>
```

Response `403 Forbidden`:

```json
{
  "message": "Admins only."
}
```

### POST /api/admin/logout

Delete the admin token used.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example*

```http
POST /api/admin/logout
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "ok": true
}
```

### GET /api/admin/overview

Dashboard counts: users, funds by status, confirmed and pending donations and tips, open reports.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example*

```http
GET /api/admin/overview
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "total_users": 3,
  "suspended_users": 0,
  "total_funds": 1,
  "active_funds": 1,
  "completed_funds": 0,
  "pending_funds": 0,
  "confirmed_donations_total": 750,
  "confirmed_donations_count": 2,
  "pending_donations_count": 0,
  "confirmed_tips_total": 0,
  "pending_tips_count": 1,
  "open_reports": 1
}
```

### GET /api/admin/users

Users, 25 per page, with funds count and amounts given and received.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** Query `search` (name or email), `page`.

*Example*

```http
GET /api/admin/users?search=lamin
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "users": [
    {
      "id": 3,
      "name": "Lamin Ceesay",
      "email": "lamin@example.com",
      "phone": null,
      "is_admin": false,
      "suspended": false,
      "suspended_at": null,
      "joined_at": "2026-12-02T20:27:06.000000Z",
      "funds_count": 0,
      "received_total": 0,
      "donated_total": 750,
      "payout_accounts": [
        {
          "method": "wave",
          "label": "Wave",
          "number": null,
          "needs_update": false,
          "issue": null
        },
        {
          "method": "afrimoney",
          "label": "AfriMoney",
          "number": null,
          "needs_update": false,
          "issue": null
        },
        "… 1 more"
      ]
    }
  ],
  "meta": {
    "page": 1,
    "last_page": 1,
    "total": 1,
    "per_page": 25
  }
}
```

### GET /api/admin/users/{user}

One user with their funds, donations given and donations received.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example*

```http
GET /api/admin/users/3
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "user": {
    "id": 3,
    "name": "Lamin Ceesay",
    "email": "lamin@example.com",
    "phone": null,
    "is_admin": false,
    "suspended": false,
    "suspended_at": null,
    "joined_at": "2026-12-02T20:27:06.000000Z",
    "funds_count": 0,
    "received_total": 0,
    "donated_total": 750,
    "payout_accounts": [
      {
        "method": "wave",
        "label": "Wave",
        "number": null,
        "needs_update": false,
        "issue": null
      },
      {
        "method": "afrimoney",
        "label": "AfriMoney",
        "number": null,
        "needs_update": false,
        "issue": null
      },
      "… 1 more"
    ]
  },
  "funds": [],
  "donations_given": [
    {
      "id": 2,
      "fund": {
        "id": 1,
        "title": "School fees for Awa"
      },
      "donor_name": null,
      "amount": 300,
      "method": "afrimoney",
      "method_label": "AfriMoney",
      "transaction_id": "AM88123456",
      "status": "rejected",
      "created_at": "2026-12-02T20:27:07.000000Z"
    },
    {
      "id": 3,
      "fund": {
        "id": 1,
        "title": "School fees for Awa"
      },
      "donor_name": "Isatou",
      "amount": 250,
      "method": "modempay",
      "method_label": "Modem Pay",
      "transaction_id": "MP240512001",
      "status": "confirmed",
      "created_at": "2026-12-02T20:27:07.000000Z"
    },
    "… 1 more"
  ],
  "donations_received": []
}
```

### POST /api/admin/users/{user}/suspend

Suspend a user: they can't log in or use member routes, and all their tokens are deleted. Admins and yourself can't be suspended.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example*

```http
POST /api/admin/users/3/suspend
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "id": 3,
  "name": "Lamin Ceesay",
  "email": "lamin@example.com",
  "phone": null,
  "is_admin": false,
  "suspended": true,
  "suspended_at": "2026-12-02T20:27:07.000000Z",
  "joined_at": "2026-12-02T20:27:06.000000Z",
  "funds_count": 0,
  "received_total": 0,
  "donated_total": 750,
  "payout_accounts": [
    {
      "method": "wave",
      "label": "Wave",
      "number": null,
      "needs_update": false,
      "issue": null
    },
    {
      "method": "afrimoney",
      "label": "AfriMoney",
      "number": null,
      "needs_update": false,
      "issue": null
    },
    "… 1 more"
  ]
}
```

*The suspended user's old token no longer works*

```http
GET /api/account
Authorization: Bearer <token>
```

Response `401 Unauthorized`:

```json
{
  "message": "Unauthenticated."
}
```

*Suspending yourself*

```http
POST /api/admin/users/2/suspend
Authorization: Bearer <token>
```

Response `422 Unprocessable Content`:

```json
{
  "message": "You can't suspend your own account."
}
```

### POST /api/admin/users/{user}/unsuspend

Lift a suspension.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example*

```http
POST /api/admin/users/3/unsuspend
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "id": 3,
  "name": "Lamin Ceesay",
  "email": "lamin@example.com",
  "phone": null,
  "is_admin": false,
  "suspended": false,
  "suspended_at": null,
  "joined_at": "2026-12-02T20:27:06.000000Z",
  "funds_count": 0,
  "received_total": 0,
  "donated_total": 750,
  "payout_accounts": [
    {
      "method": "wave",
      "label": "Wave",
      "number": null,
      "needs_update": false,
      "issue": null
    },
    {
      "method": "afrimoney",
      "label": "AfriMoney",
      "number": null,
      "needs_update": false,
      "issue": null
    },
    "… 1 more"
  ]
}
```

### GET /api/admin/funds

Funds in any status, 25 per page, with counts per status.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** Query `status` (`pending`, `active`, `completed`, `hidden`), `search` (title), `page`.

*Example*

```http
GET /api/admin/funds?status=pending
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "funds": [
    {
      "id": 1,
      "title": "School fees for Awa",
      "category": "education",
      "organizer_name": "Fatou Jallow",
      "owner": {
        "id": 1,
        "name": "Fatou Jallow",
        "email": "fatou@example.com"
      },
      "goal_amount": 15000,
      "raised_amount": 0,
      "progress": 0,
      "donations_count": 0,
      "payment_methods": [
        "afrimoney",
        "wave"
      ],
      "status": "pending",
      "approved": false,
      "hidden": false,
      "created_at": "2026-12-02T20:27:06.000000Z"
    }
  ],
  "counts": {
    "pending": 1,
    "active": 0,
    "completed": 0,
    "hidden": 0
  },
  "meta": {
    "page": 1,
    "last_page": 1,
    "total": 1
  }
}
```

### POST /api/admin/funds/{campaign}/approve

Approve a pending fund so it goes live.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example*

```http
POST /api/admin/funds/1/approve
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "id": 1,
  "title": "School fees for Awa",
  "category": "education",
  "organizer_name": "Fatou Jallow",
  "owner": {
    "id": 1,
    "name": "Fatou Jallow",
    "email": "fatou@example.com"
  },
  "goal_amount": 15000,
  "raised_amount": 0,
  "progress": 0,
  "donations_count": 0,
  "payment_methods": [
    "afrimoney",
    "wave"
  ],
  "status": "active",
  "approved": true,
  "hidden": false,
  "created_at": "2026-12-02T20:27:06.000000Z"
}
```

### POST /api/admin/funds/{campaign}/hide

Hide a fund from the public.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example*

```http
POST /api/admin/funds/1/hide
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "id": 1,
  "title": "School fees for Awa",
  "category": "education",
  "organizer_name": "Fatou Jallow",
  "owner": {
    "id": 1,
    "name": "Fatou Jallow",
    "email": "fatou@example.com"
  },
  "goal_amount": 15000,
  "raised_amount": 1750,
  "progress": 11.7,
  "donations_count": 3,
  "payment_methods": [
    "afrimoney",
    "wave"
  ],
  "status": "hidden",
  "approved": true,
  "hidden": true,
  "created_at": "2026-12-02T20:27:06.000000Z"
}
```

### POST /api/admin/funds/{campaign}/show

Show a hidden fund again.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example*

```http
POST /api/admin/funds/1/show
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "id": 1,
  "title": "School fees for Awa",
  "category": "education",
  "organizer_name": "Fatou Jallow",
  "owner": {
    "id": 1,
    "name": "Fatou Jallow",
    "email": "fatou@example.com"
  },
  "goal_amount": 15000,
  "raised_amount": 1750,
  "progress": 11.7,
  "donations_count": 3,
  "payment_methods": [
    "afrimoney",
    "wave"
  ],
  "status": "active",
  "approved": true,
  "hidden": false,
  "created_at": "2026-12-02T20:27:06.000000Z"
}
```

### GET /api/admin/donations

All donations, 25 per page, with history, donor account and tip.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** Query `status` (`pending`, `confirmed`, `rejected`, `all`), `method` (`wave`, `afrimoney`, `qmoney`), `page`.

*Example*

```http
GET /api/admin/donations?status=pending
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "donations": [
    {
      "id": 5,
      "campaign": {
        "id": 1,
        "title": "School fees for Awa",
        "owner": {
          "id": 1,
          "name": "Fatou Jallow"
        }
      },
      "donor_name": null,
      "amount": 50,
      "payment_method": "wave",
      "payment_method_label": "Wave",
      "recipient_number": "+220 871 234 567",
      "sender_number": "+220 861 222 333",
      "transaction_id": "T241206GH",
      "paid_at": "2026-12-02T20:26:07.000000Z",
      "has_screenshot": false,
      "status": "pending",
      "created_at": "2026-12-02T20:27:07.000000Z",
      "reviewed_at": null,
      "history": [
        {
          "from": null,
          "to": "pending",
          "actor": "donor",
          "by": null,
          "note": null,
          "at": "2026-12-02T20:27:07.000000Z"
        }
      ],
      "donor_user": null,
      "tip": null
    },
    {
      "id": 4,
      "campaign": {
        "id": 1,
        "title": "School fees for Awa",
        "owner": {
          "id": 1,
          "name": "Fatou Jallow"
        }
      },
      "donor_name": "Binta",
      "amount": 1000,
      "payment_method": "wave",
      "payment_method_label": "Wave",
      "recipient_number": "+220 871 234 567",
      "sender_number": "+220 861 222 333",
      "transaction_id": "T241206EF",
      "paid_at": "2026-12-02T20:26:07.000000Z",
      "has_screenshot": false,
      "status": "pending",
      "created_at": "2026-12-02T20:27:07.000000Z",
      "reviewed_at": null,
      "history": [
        {
          "from": null,
          "to": "pending",
          "actor": "donor",
          "by": null,
          "note": null,
          "at": "2026-12-02T20:27:07.000000Z"
        }
      ],
      "donor_user": null,
      "tip": null
    }
  ],
  "pending_count": 2,
  "meta": {
    "page": 1,
    "last_page": 1,
    "total": 2
  }
}
```

### POST /api/admin/donations/{donation}/confirm

Confirm a pending donation (for example when the owner shows proof). Logged with actor `admin`.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** `note` (optional, max 255).

*Example*

```http
POST /api/admin/donations/4/confirm
Authorization: Bearer <token>
Content-Type: application/json

{
  "note": "Owner showed the SMS"
}
```

Response `200 OK`:

```json
{
  "id": 4,
  "campaign": {
    "id": 1,
    "title": "School fees for Awa",
    "owner": {
      "id": 1,
      "name": "Fatou Jallow"
    }
  },
  "donor_name": "Binta",
  "amount": 1000,
  "payment_method": "wave",
  "payment_method_label": "Wave",
  "recipient_number": "+220 871 234 567",
  "sender_number": "+220 861 222 333",
  "transaction_id": "T241206EF",
  "paid_at": "2026-12-02T20:26:07.000000Z",
  "has_screenshot": false,
  "status": "confirmed",
  "created_at": "2026-12-02T20:27:07.000000Z",
  "reviewed_at": "2026-12-02T20:27:07.000000Z",
  "history": [
    {
      "from": null,
      "to": "pending",
      "actor": "donor",
      "by": null,
      "note": null,
      "at": "2026-12-02T20:27:07.000000Z"
    },
    {
      "from": "pending",
      "to": "confirmed",
      "actor": "admin",
      "by": "Site Admin",
      "note": "Owner showed the SMS",
      "at": "2026-12-02T20:27:07.000000Z"
    }
  ],
  "donor_user": null,
  "tip": null
}
```

### POST /api/admin/donations/{donation}/reject

Reject a pending donation.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** `note` (optional, max 255).

*Example*

```http
POST /api/admin/donations/5/reject
Authorization: Bearer <token>
Content-Type: application/json

{
  "note": "No such payment"
}
```

Response `200 OK`:

```json
{
  "id": 5,
  "campaign": {
    "id": 1,
    "title": "School fees for Awa",
    "owner": {
      "id": 1,
      "name": "Fatou Jallow"
    }
  },
  "donor_name": null,
  "amount": 50,
  "payment_method": "wave",
  "payment_method_label": "Wave",
  "recipient_number": "+220 871 234 567",
  "sender_number": "+220 861 222 333",
  "transaction_id": "T241206GH",
  "paid_at": "2026-12-02T20:26:07.000000Z",
  "has_screenshot": false,
  "status": "rejected",
  "created_at": "2026-12-02T20:27:07.000000Z",
  "reviewed_at": "2026-12-02T20:27:07.000000Z",
  "history": [
    {
      "from": null,
      "to": "pending",
      "actor": "donor",
      "by": null,
      "note": null,
      "at": "2026-12-02T20:27:07.000000Z"
    },
    {
      "from": "pending",
      "to": "rejected",
      "actor": "admin",
      "by": "Site Admin",
      "note": "No such payment",
      "at": "2026-12-02T20:27:07.000000Z"
    }
  ],
  "donor_user": null,
  "tip": null
}
```

### GET /api/admin/tips

Optional tips paid to the platform's numbers (up to 200).

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** Query `status` (`pending`, `confirmed`, `rejected`).

*Example*

```http
GET /api/admin/tips?status=pending
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "tips": [
    {
      "id": 1,
      "amount": 25,
      "method": "wave",
      "method_label": "Wave",
      "transaction_id": "T241205CD",
      "status": "pending",
      "donation": {
        "id": 1,
        "amount": 500,
        "donor_name": "Lamin",
        "status": "confirmed"
      },
      "campaign": {
        "id": 1,
        "title": "School fees for Awa"
      },
      "created_at": "2026-12-02T20:27:06.000000Z",
      "reviewed_at": null
    }
  ],
  "pending_count": 1,
  "confirmed_total": 0
}
```

### POST /api/admin/tips/{tip}/confirm

Confirm a tip after seeing it in the platform's wallet.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example*

```http
POST /api/admin/tips/1/confirm
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "tip": {
    "id": 1,
    "amount": 25,
    "method": "wave",
    "method_label": "Wave",
    "transaction_id": "T241205CD",
    "status": "confirmed",
    "donation": {
      "id": 1,
      "amount": 500,
      "donor_name": "Lamin",
      "status": "confirmed"
    },
    "campaign": {
      "id": 1,
      "title": "School fees for Awa"
    },
    "created_at": "2026-12-02T20:27:06.000000Z",
    "reviewed_at": "2026-12-02T20:27:07.000000Z"
  },
  "confirmed_total": 25
}
```

*Already reviewed*

```http
POST /api/admin/tips/1/reject
Authorization: Bearer <token>
```

Response `409 Conflict`:

```json
{
  "message": "This tip has already been reviewed."
}
```

### POST /api/admin/tips/{tip}/reject

Reject a tip.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

Same request and response shape as `confirm` above, with `"status": "rejected"`.

### GET /api/admin/reports

Reports about funds (up to 200).

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** Query `status`: `open` (default) or `resolved`.

*Example*

```http
GET /api/admin/reports?status=open
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "reports": [
    {
      "id": 1,
      "fund": {
        "id": 1,
        "title": "School fees for Awa",
        "hidden": false
      },
      "reason": "fake_story",
      "reason_label": "Fake story",
      "note": "The same photo is on another fund.",
      "status": "open",
      "reporter": {
        "name": "Lamin Ceesay",
        "email": "lamin@example.com"
      },
      "created_at": "2026-12-02T20:27:07.000000Z",
      "reviewed_at": null
    }
  ],
  "open_count": 1
}
```

### POST /api/admin/reports/{report}/hide-fund

Resolve a report by hiding the fund.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example*

```http
POST /api/admin/reports/1/hide-fund
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "id": 1,
  "fund": {
    "id": 1,
    "title": "School fees for Awa",
    "hidden": true
  },
  "reason": "fake_story",
  "reason_label": "Fake story",
  "note": "The same photo is on another fund.",
  "status": "fund_hidden",
  "reporter": {
    "name": "Lamin Ceesay",
    "email": "lamin@example.com"
  },
  "created_at": "2026-12-02T20:27:07.000000Z",
  "reviewed_at": "2026-12-02T20:27:07.000000Z"
}
```

### POST /api/admin/reports/{report}/dismiss

Resolve a report without action.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example*

```http
POST /api/admin/reports/2/dismiss
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "id": 2,
  "fund": {
    "id": 1,
    "title": "School fees for Awa",
    "hidden": false
  },
  "reason": "other",
  "reason_label": "Other",
  "note": "Just checking",
  "status": "dismissed",
  "reporter": {
    "name": "Fatou Jallow",
    "email": "fatou@example.com"
  },
  "created_at": "2026-12-02T20:27:07.000000Z",
  "reviewed_at": "2026-12-02T20:27:07.000000Z"
}
```

### POST /api/admin/campaigns/{campaign}/unhide

Show a fund that was hidden after a report.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example*

```http
POST /api/admin/campaigns/1/unhide
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "id": 1,
  "hidden": false
}
```

### GET /api/admin/payouts

Online money per fund: for every fund that has collected money online or had payouts, the money **collected online** (confirmed Modem Pay donations only; wallet transfers go straight to the owner and are never included), **paid out** to the owner and the **balance**, with its payouts, newest first; plus totals. `simulated` is always `true`: payouts are simulated in test mode.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** none

*Example* (recorded on the test database)

```http
GET /api/admin/payouts
Authorization: Bearer <token>
```

Response `200 OK`:

```json
{
  "funds": [
    {
      "fund": {
        "id": 1,
        "title": "Clinic roof (online only)"
      },
      "owner": {
        "id": 2,
        "name": "Awa Online"
      },
      "collected_online": 500,
      "paid_out": 400,
      "balance": 100,
      "payouts": [
        {
          "id": 2,
          "amount": 200,
          "note": "Browser check (phone)",
          "simulated": true,
          "recorded_by": "Test Admin",
          "created_at": "2026-12-04T21:12:37.000000Z"
        },
        {
          "id": 1,
          "amount": 200,
          "note": "Browser check (desktop)",
          "simulated": true,
          "recorded_by": "Test Admin",
          "created_at": "2026-12-04T21:12:25.000000Z"
        }
      ]
    }
  ],
  "totals": {
    "collected_online": 500,
    "paid_out": 400,
    "balance": 100
  },
  "simulated": true
}
```

*A normal user's token (here, the fund's own owner)*

```http
GET /api/admin/payouts
Authorization: Bearer <token>
```

Response `403 Forbidden`:

```json
{
  "message": "Admins only."
}
```

### POST /api/admin/funds/{campaign}/payouts

Record a payout of online money to the fund's owner. **Test mode: simulated, no money is moved.** The amount can't exceed the fund's balance (the fund is locked while this is checked, so two admins can't pay out the same balance). Real payouts would need a Modem Pay business account (payouts or sub-accounts) and identity checks of fund owners.

- **Who:** Admin (Bearer token from admin login)
- **Parameters:** `amount` (required, at least 1, at most the balance), `note` (optional, max 255).

*Example*

```http
POST /api/admin/funds/1/payouts
Authorization: Bearer <token>
Content-Type: application/json

{
  "amount": 50,
  "note": "Simulated transfer to the owner"
}
```

Response `201 Created`:

```json
{
  "payout": {
    "id": 3,
    "amount": 50,
    "note": "Simulated transfer to the owner",
    "simulated": true,
    "recorded_by": "Test Admin",
    "created_at": "2026-12-04T21:14:54.000000Z"
  },
  "collected_online": 500,
  "paid_out": 450,
  "balance": 50,
  "message": "Simulated payout recorded. No money was moved (test mode)."
}
```

*More than the balance*

```http
POST /api/admin/funds/1/payouts
Authorization: Bearer <token>
Content-Type: application/json

{
  "amount": 100000
}
```

Response `422 Unprocessable Content`:

```json
{
  "message": "You can pay out at most D50.00, the balance collected online.",
  "errors": {
    "amount": [
      "You can pay out at most D50.00, the balance collected online."
    ]
  }
}
```

## Not part of the API

| Route | What it is |
|---|---|
| `GET /` | The built React site (`public/app/index.html`) |
| `GET /up` | Laravel health check |
| `GET /sanctum/csrf-cookie` | Added by Sanctum; the site uses bearer tokens, not cookies |
| `GET`, `PUT /storage/{path}` | Laravel's signed URLs for the private local disk (not used by the site); unsigned requests get 404. Fund photos are served as static files from `/storage/funds/` |
