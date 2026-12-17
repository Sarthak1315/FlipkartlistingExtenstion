# FlipList Studio

List products on Flipkart faster, and manage them across your own seller accounts.

- **Chrome extension** fills in Seller Hub forms from a saved template, to create new products.
- **Web app** uses the official Flipkart Seller API to sync listings, change price, stock and status, and publish approved products to another account.

Both are needed because Flipkart's API cannot create a new product page. Every API listing needs a Flipkart product ID (FSN), which exists only after a product has been added in Seller Hub.

## Project structure

- `web/`: Next.js web app and REST API
- `extension/`: Chrome extension (Manifest V3) for `seller.flipkart.com`
- `supabase/schema.sql`: database schema, safe to run again
- `tests/`: automated tests

## 1. Set up the web app

1. Copy `web/.env.example` to `web/.env` and fill it in. `AUTH_SECRET` also encrypts your Flipkart secrets, so keep it safe and don't change it casually.
2. Install, apply the schema and start:
   ```bash
   cd web
   npm install
   npx prisma db execute --file "../supabase/schema.sql" --schema "prisma/schema.prisma"
   npx prisma generate
   npm run dev
   ```
3. Sign in at `/login`. On a new database, the first Super Admin has the User ID `SARTHAK` and the password from `DEFAULT_SUPER_ADMIN_PASSWORD`. Add other users from `/admin`.

To deploy, host `web/` on Vercel and set the same environment variables there.

## 2. Connect a Flipkart account

1. In Seller Hub, open **Manage Profile > Developer Access > Create New Access** to get an Application ID and Application Secret.
2. In the web app, open **Accounts & API Settings > Add Flipkart Account & Secret** and paste both.
3. Click **Save & test connection**.
4. Fill in the **listing defaults**: location, manufacturer, packer and country of origin. Flipkart requires these on every API listing.

Use Self Access credentials only for your own stores. Flipkart can deactivate a seller account whose Self Access details are shared with a third party. To manage other sellers you need an approved Partner app and `NEXT_PUBLIC_ENABLE_PARTNER_OAUTH="true"`.

## 3. Load the extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension/` folder.
3. Open the extension, enter your web app URL, sign in and choose your seller account.

## 4. Daily workflow

1. **Create:** in Seller Hub, pick a saved template and click **Auto-Fill**. Check the form.
2. **Log:** while on the price tab, click **Log as Listed**, then submit the product to Flipkart. On any other tab, the extension asks for the SKU.
3. **Sync:** once Flipkart approves it, click **Sync from Flipkart API** in Listed Items. The FSN, price, stock and status are filled in by matching the account and SKU.
4. **Manage:** change price, stock and status from Listed Items. Changes go to Flipkart first and are saved here only if Flipkart accepts them.
5. **Reuse:** click **Publish to another account** to list the same product in your other store, with no form filling.

## Tests

```bash
node --test "tests/*.test.*"
```
