# Integration guide

## 1. Values you must provide (mobile/.env)
| Variable | Where it comes from | Secret? |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Same value as `VITE_SUPABASE_URL` on the Netlify site | No (public) |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Same value as `VITE_SUPABASE_ANON_KEY` | No (public by design; RLS protects data) |
| `EXPO_PUBLIC_API_URL` | Origin of the deployed Netlify site, no trailing slash | No |

Never put `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `OTP_SECRET`, `GEMINI_API_KEY`, `VAPID_PRIVATE_KEY`, `PUSH_SECRET`, SMTP/Resend keys in the app: they stay in Netlify only.

## 2. Server-side setup for remote push (one time)
1. Run `supabase/ek-35-mobil-push.sql` in the Supabase SQL editor (adds `device_push_tokens`, `register_push_token()`, and extends the existing `push_after_notification()` trigger function; the web push path is unchanged).
2. Deploy the updated `frontend/netlify/functions/push-gonder.mjs` (now also delivers through the Expo Push Service; VAPID keys are no longer required for it to run, but are still needed for browser push). Optional: set `EXPO_ACCESS_TOKEN` in Netlify if you enable Expo "enhanced push security".
3. `app_settings` must already contain `push_url` (…/api/push/gonder) and `push_secret` (= Netlify `PUSH_SECRET`) — this is the existing web-push setup.
4. In `mobile/`: `npx eas-cli login`, `npx eas-cli init` (writes `extra.eas.projectId` into app.json). iOS additionally needs an Apple developer account/APNs key, Android needs FCM credentials uploaded to EAS (`eas credentials`).
5. Remote push does not work in Expo Go on Android; use a development build (`eas build --profile development`) or a preview/production build.

## 3. Language, theme
Settings → Görünüm: theme (system/light/dark) and language (tr/en/ar), stored on the device. UI strings are Turkish source text translated by lookup from the web app's own dictionaries (`npm run gen:i18n` regenerates `src/i18n/web-dict.json` from `frontend/src/i18n`). Switching to/from Arabic changes layout direction only after an app restart (React Native limitation without expo-updates).
