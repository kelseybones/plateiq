# PlateIQ — clickable prototype

A high-fidelity, phone-sized prototype of a calorie and macro tracking app, now a Vite + React 18 project. There's no backend and no persistence yet.

## Running it

```
npm install
npm run dev        # http://localhost:5173
npm run build      # production build into dist/
```

- `/` (`index.html` → `src/main.jsx`) is the interactive app (onboarding, sign in, all tabs)
- `/canvas.html` (`src/canvas-main.jsx`) is the design canvas, with every screen laid out as artboards

## Where things stand (Dec 2026)

- The owner is non-technical: explain things in plain, everyday language, give click-by-click steps, and do the technical parts for them.
- Roadmap to the App Store: (1) real app: accounts, saved data, real food database, no sample data. **Done.** (2) Wrap as an iPhone app with Capacitor. **In progress:** the `ios/` project exists; next is running it on the owner's iPhone from their Mac (install Xcode and Node.js, `npm install`, `npm run ios`, `npx cap open ios`, sign in with their Apple ID under Signing & Capabilities, turn on Developer Mode on the iPhone, Run), then test the barcode camera on the phone. (3) Store requirements: Apple Developer account, privacy policy (in-app links built, URL still empty in `src/links.js`), in-app account deletion (done), Sign in with Apple if other sign-in options are added, password reset link that opens the app (done, `plateiq://` link; needs the Supabase Redirect URLs entry below and real email sending, see next lines). (4) Build, TestFlight, submit.
- Supabase project and the USDA key live in `.env.local` (not in git); the owner has already run everything in `supabase/schema.sql`.

## iPhone app (Capacitor)

- Capacitor 9 wraps the built web app (`dist/`) as a native iOS app. App ID `app.plateiq` (permanent once published), config in `capacitor.config.json`, Xcode project in `ios/`.
- `npm run ios` builds and copies the web app into `ios/` (`cap sync ios`). Building/running the iOS app needs a Mac with Xcode or a cloud macOS build service; this machine is Windows.
- Native plugins: `@capacitor/app`, `haptics`, `text-zoom`, `status-bar` (config in `capacitor.config.json`: dark style, overlays the web view), `action-sheet`. `cap sync ios` lists them in `ios/App/CapApp-SPM/Package.swift` (the CLI needs Node 24+).
- `ios/App/App/Info.plist` has the camera permission text (barcode scanning), dark status bar, and the `plateiq` URL scheme (`CFBundleURLTypes`) so email links open the app.
- `main.jsx` adds `html.fullscreen` (inside the app, or a browser ≤ 500px wide) and `html.native` (inside the app). In full-screen mode the phone preview frame, backdrop and "All screens" link are hidden, and the fake status bar becomes safe-area space (`styles.css`).
- `.env.local` values are baked into the build, so the app talks to the same Supabase project.
- Email links (password reset, sign-up confirmation) use `plateiq://auth` inside the app and the site's own address on the web (`authRedirect` in `data.js`). In the app, `@capacitor/app`'s `appUrlOpen` hands the link to `api.openAuthLink`, which signs in from the tokens in it; on the web supabase-js reads the link itself. A reset link then shows `NewPasswordForm` (onboarding.jsx) via `api.onPasswordRecovery`. **One-off Supabase setup:** Authentication → URL Configuration → Redirect URLs must list `plateiq://**` and the web address (e.g. `http://localhost:5173/**`), or Supabase falls back to its Site URL. A code-by-email reset was tried first but dropped (Dec 2026): free Supabase projects made after June 2026 can't edit email templates without custom SMTP.
- **Before launch:** Supabase's built-in email only sends to members of the Supabase project's team, so real users get no sign-up or reset emails until custom SMTP (e.g. Resend, Brevo) is set up under Authentication → Emails → SMTP Settings.
- App Store prep (Dec 2026): iPhone only (`TARGETED_DEVICE_FAMILY = 1`), portrait only, `arm64`, `ITSAppUsesNonExemptEncryption = false`. Signing team still to be set in Xcode by the owner.
- `src/links.js` holds `PRIVACY_POLICY_URL`. Empty = the privacy links (Settings → Account, and the create-account screen) are hidden; it must be filled before App Store submission.
- `package.json` overrides `tar` to ^8 (security fix for a Capacitor CLI dependency).

## How it's built

- Source lives in `src/`. Each `.jsx` file is an ES module: it imports `React` and whatever it needs from sibling files, and lists its exports in an `export { ... }` at the bottom.
- The original Claude Design export (root-level `.jsx`/`.html`) was removed in Dec 2026; it survives in the GitHub repo's history under `project/`.
- Hooks are called as `React.useState` etc. (kept from the prototype).
- The Tweaks panel (`tweaks-panel.jsx`) only opens when hosted inside Claude Design's editor; standalone it stays hidden. Its defaults live in `useTweaks({...})` in `app.jsx`.
- Styling is mostly inline styles, plus a small set of utility classes and CSS variables in `styles.css` (`--accent`, `--card`, `--text-2`, `--m-protein`, …). Dark theme by default, with a light theme via `[data-theme="light"]`.
- Fonts: Space Grotesk (display) and JetBrains Mono (numbers and labels), bundled from `@fontsource` packages (`src/fonts.js`), not Google Fonts, so they work offline and nothing is fetched from Google.

## Files

| File | What it holds |
|---|---|
| `data.js` | Data layer (`api`): auth, profile and meals. Supabase when configured, else local mode (localStorage). Date helpers (`dayFromOffset`, …) |
| `app.jsx` | App shell: auth gate, loads/saves profile and meals via `api`, routing, tabs, error banner, Tweaks panel wiring |
| `onboarding.jsx` | Welcome → About you (kg·cm / lb·ft toggle) → Goal → (Goal weight, fat loss only) → Your plan → create account. `AuthForm` (sign up / sign in), `calcTargets`, `fatLossTimeline` |
| `dashboard.jsx` | Home screen (Stacked is the chosen layout; Ring and Split still exist behind Tweaks), day swiping (`DayContext`, `DaySwipe`, `DayNav`), log by meal / list, meal detail |
| `food-log.jsx` | Food search (debounced, "Everyday foods" + "Packaged products"), recents from the user's own logs (`recentFoods`), barcode scanner (camera via `@zxing/browser`, lazy-loaded, plus typed-number fallback), food detail with manual amount entry (g or ml inferred from the item), update/delete, custom food, quick add |
| `foods.js` | Food database lookups: `searchFoods` (USDA FoodData Central + Open Food Facts in parallel) and `lookupBarcode` (Open Food Facts). Returns foods with per-serving values |
| `macros.jsx` | Macro breakdown (Radial is the chosen variant) |
| `progress.jsx` | Progress, all computed from `mealsByDay` and `profile.weightLog` (`buildStats`): highlights, average calories/macros chart, weight line chart with "Log weight" (`WeighIn`), achievements (streaks, protein, on-target, first weigh-in), this week (Mon–Sun). "Edit sections" reorders/hides sections, saved as `profile.progressLayout` |
| `units.js` | kg/lb and cm/ft-in conversion and formatting (`fmtWeight`, `toLb`, `lbTo`, `ftInToCm`, …) |
| `settings.jsx` | Profile and settings. Each row opens an editor sub-screen (`EditScreen`): name, goal type, calories & macros (calories = 4P + 4C + 9F), goal weight, weight, height, activity, body fat, email (`api.changeEmail`: Supabase emails a confirmation link and the address changes only once it's opened; `user.pendingEmail` shows it's waiting), delete account. Body-stat and goal changes offer to recalculate targets with `calcTargets`. Unit helpers `fmtWeight`, `fmtHeight` |
| `primitives.jsx` | Shared bits: StatusBar, Ring, ProgressBar, TabBar, Ticker, Chip |
| `native.js` | iPhone touches: `haptic.tap/select/success/warning/error`, `confirmAction` (native action sheet; `window.confirm` in a browser), Dynamic Type (`@capacitor/text-zoom` → `--ts`, `--ts-lg`, `data-text`), tap-the-status-bar-to-scroll-up (`statusTap` from `@capacitor/status-bar`) |
| `type.js` | `fs(px)`: font size that follows the iPhone text size |
| `fonts.js` | Bundled font imports |
| `icons.jsx` | Stroke icon set (`<Icon name="..."/>`) |
| `tweaks-panel.jsx` | Floating design-tweaks panel (accent colour, theme, layout variants, skip onboarding) |
| `design-canvas.jsx` | Pan/zoom artboard canvas used by `PlateIQ Canvas.html` |

## Data and accounts

- **Supabase** (`src/data.js`): set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` (see `.env.example`) and run `supabase/schema.sql` once in the Supabase SQL editor. Tables: `profiles` (one row per user, plan in a `data` jsonb) and `meals` (one row per logged item, keyed by `user_id` + `day`). Row Level Security limits every row to its owner.
- **Local mode**: with no env vars, `api` stores everything in localStorage under `plateiq.local.*`. No real password check; for development only.
- All UI code goes through `api`; never call Supabase directly from components.
- `profile` (stored): `name, goal ("muscle" | "fat" | "maint"), calorieGoal, pGoal, cGoal, fGoal, weight, startWeight, targetWeight, heightCm, level, bodyFat, units ("metric" | "imperial"; missing = imperial, new sign-ups choose in onboarding, default metric), weightLog ([{ day, lb }], oldest first, one per day; add entries with `withWeight` from data.js), progressLayout` (`PROFILE_FIELDS` in `data.js`). Weights are always stored in lb and height in cm; `units` only changes display and input. `firstName`, `initials`, `email`, `since` and `streak` are derived in `app.jsx`.
- `mealsByDay`: `{ "YYYY-MM-DD": [...meals] }`, the user's local calendar day. The last 90 days load at sign-in (`HISTORY_DAYS`; Progress stats and achievements only see these); older days load when navigated to. The dashboard's day offset (0 = today, -1 = yesterday) maps to a day key with `dayFromOffset`.
- Meal entry: `{ id, day, name, slot, time, grams, unit ("g" | "ml"), kcal, p, c, f, _food }`. Ids are UUIDs assigned on save.
- Saves are server-first: the screen updates after `api` succeeds; failures show in the error banner.
- `supabase/schema.sql` grants table access to `authenticated` explicitly: newer Supabase projects don't do it automatically.
- Food object (`_food` on a meal): `{ id ("usda:…" | "off:…" | "custom:…"), name, brand, servingG, servingLabel, unit, kcal, p, c, f, fiber, sugar, satFat, sodium, source }`, values per serving; `fiber`/`sugar`/`satFat`/`sodium` may be null (hidden or skipped in the UI).
- Food databases need no setup. USDA uses `VITE_USDA_API_KEY` if set (free from api.data.gov/signup), else `DEMO_KEY`, which allows only a few searches an hour.
- Account deletion: `api.deleteAccount()` calls the `delete_account()` SQL function (security definer, in `schema.sql`), which deletes the `auth.users` row; profile and meals cascade.
- No sample data is left in the app itself. Macros' fiber/sugar/saturated/sodium come from each meal's `_food` scaled by grams (foods without those values are skipped). New entries get the current time; logging to a past day uses the slot's typical time (`TIME_FOR_SLOT`). Progress has no data until the user logs; the design canvas uses made-up history (`SAMPLE_PROGRESS` in canvas-main.jsx).
- Testing without touching the real database: Vite allows one dev server per project, and `.env.local` beats empty env vars. Build a copy with `envDir` pointed at an empty folder (a small config that spreads `vite.config.js`), then `vite preview` it.

## Conventions

- Accessible markup even in mockups: real `<button>`s, `aria-label` on icon-only buttons, labels on inputs.
- Keep numbers in the mono font with uppercase, letter-spaced micro-labels (one or two words). Longer phrases and sentences use the normal display font in sentence case. Use the accent green for the primary action and key figures.
- Readability (design review, Dec 2026): smallest text is 12px; `--text-3` is #8a8d94 dark / #60636a light so small grey text passes WCAG AA (4.5:1) on cards. Don't go below either.
- Apple guidelines review (Dec 2026):
  - Text size: always write font sizes as `fontSize: fs(14)` (never a bare number), and CSS as `calc(14px * var(--ts, 1))`. Text scales from 1× up to 1.8× with the iPhone's Text Size; 24px+ display numbers scale half as much. Preview in a browser with `?ts=1.4`. Boxes holding text use `minHeight`, not `height`.
  - Layouts adapt at bigger sizes (`data-text="large"` ≥1.2×, `"xlarge"` ≥1.5×) through classes in `styles.css`: `adapt-wrap`, `adapt-grid` / `adapt-grid-2`, `adapt-stack` (xlarge), `adapt-stack-l` (large+), `adapt-row` + `adapt-value` + `adapt-chevron` (value drops under its label), `adapt-clip` (truncated text wraps). Use them on new side-by-side layouts.
  - Every `<button>` gets a 44×44pt touch area via `button::before` in styles.css, so small-looking buttons are fine. Switches are iOS-size (51×31).
  - Haptics on choices (select), the + button (tap), saves (success, in `save()` in app.jsx) and failures (error). Destructive actions (delete a food, sign out) go through `confirmAction`.
  - Swipe left on a food row (dashboard List view, meal detail) reveals Delete (`SwipeToDelete` in dashboard.jsx); rightward swipes still change day.
  - No zooming: viewport has `maximum-scale=1, user-scalable=no`; the search box is 16px with `type="search"` (keyboard shows Search).
  - Kelsey declined: Log food as a slide-up sheet, and following the iPhone's light mode (app stays dark-only).
- Motion: `styles.css` turns animations and transitions off under `prefers-reduced-motion` (iPhone Reduce Motion), and `Ticker` jumps straight to its value. New animations get this for free; JS-driven motion must check it too.
- Streak badge hides at 0; the greeting falls back to "Hey there." with no name. Weekly fat-loss pace follows the user's units (`shortPace`/`healthyPace` in units.js).
