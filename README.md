# FlipList Studio — Flipkart Listing Chrome Extension & Online Dashboard

Save a Flipkart Seller Hub listing template once into your online Supabase PostgreSQL database, get a unique **Template ID** (`TPL-XXXXXX`), and reuse that same listing data anytime by Template ID via the Chrome extension. Includes multi-account Seller Store management and an online **Saved Templates** + **Listed Items** dashboard.

## Project Structure

- `web/` — Online Next.js (App Router, TypeScript, Tailwind CSS) web application & REST APIs
- `extension/` — Chrome Extension (Manifest V3) for `seller.flipkart.com`
- `supabase/schema.sql` — PostgreSQL tables (`seller_accounts`, `listing_templates`, `listings`) & Row-Level Security (RLS) policies
- `tests/` — Automated verification tests for form capture, ID-based autofill, and template helpers

---

## 1. Configure Direct Prisma + PostgreSQL (`flipkart_listing_extenstion`)

1. Copy `web/.env.example` to `web/.env` and `web/.env.local`, and fill in your PostgreSQL `DATABASE_URL`, `DIRECT_URL`, and `AUTH_SECRET`.
2. Install dependencies, apply the schema, and generate the Prisma Client:
   ```bash
   cd web
   npm install
   npx prisma db execute --file "../supabase/schema.sql" --schema "prisma/schema.prisma"
   npx prisma generate
   npm run dev
   ```
3. Open `http://localhost:3000` (or your live domain like `https://autoflip.everonlab.in`), create an account at `/signup`, and add your Flipkart Seller stores in **Account Management** (`/accounts`).
   - **Default Super Admin (`/admin`)**: Sign in at `/login` with User ID `SARTHAK` and password `SARTHAK@1301` (you can change this password anytime inside `/admin` or via `DEFAULT_SUPER_ADMIN_PASSWORD`).
4. **Deploy Online (Vercel)**: Deploy `web/` to Vercel and set `DATABASE_URL`, `DIRECT_URL`, and `AUTH_SECRET` in Vercel Environment Variables.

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
