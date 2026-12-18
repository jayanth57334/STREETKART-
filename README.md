# STREETKART

A mobile-friendly neighbourhood shop directory for Bagalagunte, Bengaluru.

## Stack

- Vite + vanilla JavaScript
- Supabase Auth, Postgres, Storage and Realtime
- Responsive CSS for mobile and desktop

## Current features

- Customer/vendor sign-up and sign-in
- Shop search and category filters
- Shop detail pages with contact and Google Maps links
- Favourites and customer reviews
- Vendor shop submission with shop and owner photos
- Admin review of pending shop submissions
- Supabase Row Level Security controls which shops each visitor can see
- Realtime refresh when shop records change

## Run locally

1. Install Node.js 20.19+ or 22.12+.
2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`.
4. Install packages and start the development server:

   ```bash
   npm install
   npm run dev
   ```

5. Open the local address printed by Vite.

The `.env.local` file is ignored by Git. Never put a Supabase secret or service-role key in browser code.

## Supabase project

The frontend expects these existing tables: `profiles`, `shops`, `favourites`, and `reviews`, plus the public `shop-photos` storage bucket. The SQL migrations are preserved in `supabase/migrations/` and the schema reference is in `supabase/schema.sql`.

The hosted database was already set up separately. Do not re-run the schema or migrations against the hosted project unless the changes have been reviewed and approved.

### Admin account

Public sign-up must not grant admin access. To promote a trusted account, first verify its auth user ID, then update its profile role from the Supabase SQL editor:

```sql
update public.profiles
set role = 'admin'
where id = 'AUTH_USER_UUID_HERE';
```

## Deploy

Run `npm run build` and deploy the generated `dist/` folder to a static host such as Cloudflare Pages, Netlify or Vercel.

## Notes / known next steps

- No sample shops or accounts are inserted. The public directory stays empty until vendors submit listings and an admin approves them.
- Shop photos are currently stored as a single main shop image and an optional owner photo. The older app screenshots also show a separate banner and small shop icon; adding separate fields for those would require a reviewed database migration.
- The source syntax was checked with Node.js. A production build has not yet been verified because package installation could not reach the npm registry in this environment.
