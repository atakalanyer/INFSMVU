# İNFSMVÜ Mobile (Expo / React Native)

Native iOS + Android client for the existing İNFSMVÜ web app. It talks to the **same** Supabase project (DB, auth, storage, realtime, RLS) and the **same** Netlify functions (`/api/auth/*`) as the web app. No second backend or database; **no backend/web files were changed**.

## Configure
```powershell
cd mobile
copy .env.example .env     # then fill in the 3 values (same as the web app's Netlify env: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY, and the site origin)
npm install
```
## Run
```powershell
npx expo start             # scan the QR with Expo Go, or press a (Android emulator) / i (iOS simulator)
npm run typecheck
npm test
npx expo export --platform android   # production bundle check
```
## Physical Android device
1. Install **Expo Go** from Google Play, phone and PC on the same Wi-Fi (or use `npx expo start --tunnel`).
2. `npx expo start`, scan the QR code with Expo Go.
3. Installable APK: `npx eas-cli build -p android --profile preview` (needs a free Expo account). Or with Android Studio + USB debugging: `npx expo run:android`.

## Architecture
`app/` expo-router screens · `src/lib/` Supabase queries mirroring the web contexts · `src/context/` Auth/Club/Badge providers · `src/components/` UI kit.
Session tokens are stored in the OS keystore (expo-secure-store, chunked). Authorization is enforced by the existing RLS/triggers/RPCs; the app only hides UI.

## Not included
Story stickers/overlays/filters/highlights/polls (stories themselves — photo/video, 24 h, viewers — are included), Öğrenci Alanım and library (feature-flagged off on web), the full admin console (mobile has stats, representative approvals, reports), the offline local-FAQ fallback of the web assistant.

See [docs/INTEGRATION.md](docs/INTEGRATION.md) for production values, the push-notification setup and the verification matrix.
