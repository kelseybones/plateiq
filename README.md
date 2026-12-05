# PlateIQ

Calorie and macro tracking app prototype, built with Vite + React 18.

## Run

```
npm install
npm run dev
```

Open http://localhost:5173 (app) or http://localhost:5173/canvas.html (all screens).

Tap **Get started** to run onboarding and create an account, or **I have an account** to sign in.

## Accounts and data (Supabase)

Without setup, the app runs in **local mode**: accounts and food logs are saved in this browser only. To store them in Supabase:

1. Create a free project at supabase.com.
2. In the project, open **SQL Editor → New query**, paste in `supabase/schema.sql` and click **Run**.
3. Copy `.env.example` to `.env.local` and fill in the Project URL and the anon/publishable key from **Project Settings → API**.
4. Restart `npm run dev`.

By default Supabase asks new users to confirm their email before signing in. You can turn that off while developing under **Authentication → Sign In / Providers → Email**.

## Food databases

Food search uses USDA FoodData Central (everyday foods) and Open Food Facts (packaged products and barcodes). Both work without setup. For more than a few USDA searches an hour, get a free key at https://api.data.gov/signup and add it to `.env.local` as `VITE_USDA_API_KEY=...`, then restart `npm run dev`.

`npm run build` makes a production build in `dist/`.

## iPhone app

`npm run ios` builds the app and copies it into the `ios/` Xcode project (made with Capacitor). Opening, running and publishing that project needs a Mac with Xcode, or a cloud build service.

## Layout

- `src/` holds the app source (see `CLAUDE.md` for what each file does).
- `ios/` is the Xcode project for the iPhone app, and `supabase/schema.sql` sets up the database.
