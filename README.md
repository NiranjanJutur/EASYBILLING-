# EasyBilling

> An offline-first retail POS for Indian shops—fast billing, GST-ready invoices, stock, purchases, suppliers, and udhaar in one place.

[![License: MIT](https://img.shields.io/badge/license-MIT-1E6B3C.svg)](LICENSE)
[![React Native](https://img.shields.io/badge/React%20Native-0.84-20232A.svg)](https://reactnative.dev/)
[![Web demo](https://img.shields.io/badge/web-demo-1E6B3C.svg)](https://easybilling-green.vercel.app/)

## Watch the launch video



https://github.com/user-attachments/assets/ac47d6a2-99ca-402a-8cb9-393b8eb588ce



**[Watch the 22-second EasyBilling launch video](docs/media/easybilling-launch.mp4)** · A guided look at secure shop access, fast POS billing, and purchase tracking.

## Why EasyBilling

Retail counters cannot pause for a weak network. EasyBilling keeps the daily shop workflow together on-device, with optional Supabase synchronization when a business needs multi-counter or multi-device access.

| At the counter | Behind the counter |
| --- | --- |
| Product search and barcode scanning | Products, suppliers, purchases, and stock-in |
| Cash, UPI, card, udhaar, and split payment | Low-stock visibility and purchase payment status |
| GST-aware bills, PDF invoices, and sharing | Customer credit ledger and repayment history |

## Key features

- **Fast POS billing** — product catalogue, quantities, discounts, GST totals, order types, and bill history.
- **Flexible payments** — cash, UPI, card, udhaar, and split settlement.
- **GST-ready invoices** — regular Tax Invoice and Composition Scheme Bill of Supply, PDF export, and sharing.
- **Inventory and purchasing** — products, stock alerts, suppliers, purchase entries, and stock updates.
- **Udhaar ledger** — customer credit limits, balances, repayments, transaction history, and payment reminders.
- **Offline-first by default** — local data continues to work without a cloud account or network.
- **Secure staff access** — four-digit PIN roles for Owner, Cashier, Stock Manager, and Accountant.
- **Built for India** — five-language UI support: English, Kannada, Hindi, Telugu, and Marathi.

## Product flow

1. Set up the shop on first launch: language, shop details, GST state, owner PIN, and UPI ID.
2. Sign in with a four-digit PIN. The store selector is shown only when more than one store is configured.
3. Add products by search or barcode scan, choose payment, and complete a GST-ready bill.
4. Record purchases and suppliers to keep inventory current; manage customer credit in the udhaar ledger.

## Quick start

### Prerequisites

- Node.js 22 or newer
- npm 9 or newer
- Android Studio and an Android device/emulator for the native app

### Install

```bash
git clone https://github.com/NiranjanJutur/EASYBILLING-.git
cd EASYBILLING-
npm install --legacy-peer-deps
```

Create your local configuration:

```bash
# Windows
copy .env.example .env

# macOS / Linux
cp .env.example .env
```

The default configuration is `DATA_MODE=LOCAL`. New installations begin with empty products, customers, suppliers, purchases, and sales so the app is ready for the business’s own data.

### Run on the web

```bash
npm run web:dev
```

Open `http://localhost:5173`.

### Run on Android

```bash
npm run android
```

## Local data and Supabase

EasyBilling is usable without Supabase. Local mode stores app data on the device.

For multi-device synchronization:

1. Set `DATA_MODE=SUPABASE` in `.env`.
2. Set `VITE_DATA_MODE=SUPABASE` too when using the web app.
3. Add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and their `VITE_` equivalents.
4. Run the migrations in `supabase/migrations/` in order.

Review the SQL files in [`supabase/migrations/`](supabase/migrations/) for the complete schema and setup sequence. Do not commit `.env` or credentials.

## Staff PIN security

New local registrations use the owner's chosen PIN. The owner must set a separate PIN for each staff role in Staff PINs before that role can sign in.

**Existing installations may still contain the old, publicly known default staff PINs.** Change each role's PIN before using the app with real business data; this update does not automatically change existing credentials. PIN access and optional cloud synchronization have not been independently security audited. In sync mode, offline sign-in requires a successful online sign-in on that device first.

## Project structure

```text
src/
  components/     reusable POS, scanner, and form components
  config/         theme, environment, and constants
  context/        store and session state
  navigation/     role-aware application navigation
  screens/        billing, inventory, purchases, customers, and reports
  services/       local storage, Supabase sync, invoices, and GST helpers
android/          native Android project
promo-video/      Remotion marketing video project
docs/media/       launch video and poster image
```

## Verify changes

```bash
npm test -- --runInBand
npm run web:build
```

For an Android release APK:

```bash
cd android
./gradlew assembleRelease
```

## Video source

The launch video in `docs/media/` was planned and rendered using the [Brag](https://github.com/latent-spaces/brag) workflow with Hyperframes. Its editable plan, composition brief, share copy, and source composition are available in [`brag-output-2026-12-01-easybilling/`](brag-output-2026-12-01-easybilling/).

## License

Released under the [MIT License](LICENSE).
