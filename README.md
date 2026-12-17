# FlipList Studio — Flipkart Listing Chrome Extension & Online Dashboard

Save a Flipkart Seller Hub listing template once into your online Supabase PostgreSQL database, get a unique **Template ID** (`TPL-XXXXXX`), and reuse that same listing data anytime by Template ID via the Chrome extension. Includes multi-account Seller Store management and an online **Saved Templates** + **Listed Items** dashboard.

## Project Structure

- `web/` — Online Next.js (App Router, TypeScript, Tailwind CSS) web application & REST APIs
- `extension/` — Chrome Extension (Manifest V3) for `seller.flipkart.com`
- `supabase/schema.sql` — PostgreSQL tables (`seller_accounts`, `listing_templates`, `listings`) & Row-Level Security (RLS) policies
- `tests/` — Automated verification tests for form capture, ID-based autofill, and template helpers

---

## 1. Setup Supabase Database

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase Dashboard, paste the contents of `supabase/schema.sql`, and click **Run**.
3. Go to **Project Settings → API** and copy your **Project URL** and **anon public key**.

---

## 2. Configure & Run Online Web App (`web/`)

1. Copy `web/.env.example` to `web/.env.local` (for Next.js) and `web/.env` (for Prisma CLI `DATABASE_URL` / `DIRECT_URL`), and fill in your Supabase credentials (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and your Postgres `[YOUR-PASSWORD]`).
2. Install dependencies & generate the Prisma client:
   ```bash
   cd web
   npm install
   npx prisma generate
   npm run dev
   ```
   *(If you haven't run `supabase/schema.sql` yet, you can still run `supabase/schema.sql` for RLS policies + `TPL-XXXXXX` generator, and manage schema changes with `npx prisma db push`.)*
3. Open `http://localhost:3000`, create an account at `/signup`, and add your Flipkart Seller stores in **Account Management** (`/accounts`).
4. **Deploy Online (Vercel)**: Deploy `web/` to Vercel, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel Environment Variables, and copy your live `https://your-app.vercel.app` URL.

---

## 3. Load the Chrome Extension (`extension/`)

1. Open Google Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the `extension/` folder.
4. Click the **FlipList Studio** extension icon, enter your **Online App URL** (`http://localhost:3000` or your deployed Vercel URL), and sign in with your account email and password.

---

## 4. Workflow: Save Once, Reuse by Template ID

1. **First Time (Capture & Save)**:
   - Open a Flipkart Seller Hub listing form (`seller.flipkart.com`) and fill out your product details, pricing, and category attributes.
   - Click **Scan Active Page Form** in the FlipList popup (or **Capture Form** in the floating bottom-right widget).
   - Give the template a name and click **Save Template to Online DB**.
   - FlipList returns a unique **Template ID** (e.g. `TPL-7K9M2X`).
2. **Second Time (Reuse by ID)**:
   - Open a new listing page on Flipkart Seller Hub.
   - Enter `TPL-7K9M2X` into the **Template ID** box (in the popup or floating widget) and click **Autofill**.
   - All matching inputs, dropdowns, textareas, checkboxes, radios, and dynamic attributes are filled automatically.
3. **Track Listed Items & Accounts**:
   - Click **Log Listing** (or **Log Listed**) to record the SKU, FSN / Flipkart Listing ID, Price, Stock, and Status (`listed`, `qc_pending`, `draft`) linked to the Template ID and active Seller Account.
   - View, search, filter, edit, or export all templates, seller accounts, and listed items in the online web dashboard.
