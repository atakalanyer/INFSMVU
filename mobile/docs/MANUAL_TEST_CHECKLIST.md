# Manual test checklist (your own student account, Android phone)

Tag everything you create with `[test]` so you can delete it afterwards. Use only your own content. Do not delete or edit other people's data.

## 0. Launch
1. PC and phone on the same Wi-Fi. Install **Expo Go** on the phone.
2. `cd mobile` then `npx expo start` (or `npx expo start --tunnel` if Wi-Fi blocks it). Scan the QR with Expo Go.
3. The login screen appears (not "Yapılandırma eksik").

## 1. Account and session
- [ ] Login with your e-mail, password, role "Öğrenci".
- [ ] Wrong password shows an error. Login with the wrong role is rejected.
- [ ] Force-close the app and reopen: still signed in (no login screen).
- [ ] Settings → Çıkış yap → back at login; reopen app: still signed out.
- [ ] (Optional) Forgot password: request a code, check the e-mail arrives.

## 2. Profile
- [ ] Profil tab shows your real name, faculty, photo, counts (same as the web).
- [ ] Edit profile: change headline to `[test]`, save. **Web check:** refresh the web profile, headline matches. Change it back.
- [ ] Change avatar from gallery and camera. Web shows the new photo.

## 3. Posts (mobile → web, web → mobile)
- [ ] Mobile: share a text post `[test] mobil`. **Web:** appears in the feed and on your profile.
- [ ] Mobile: post with 2 photos, then with a short video (<90 s, <25 MB). Both play/render on the web.
- [ ] Mobile: add a poll post; vote on the web; the count shows on mobile after refresh.
- [ ] Web: share `[test] web`. Mobile: pull to refresh, it appears. Scroll down: more posts load (pagination).
- [ ] Like, save, comment, reply on your test post from mobile; web shows the same counts and comment. Delete comment/post from mobile; gone on web.
- [ ] Settings/Saved: saved post list matches the web "Kaydedilenler".

## 4. Stories
- [ ] Mobile: add a story (photo), then a short video. **Web:** your ring appears in the feed; opens and plays.
- [ ] Web: add a story. Mobile: ring appears (pull to refresh / reopen Akış).
- [ ] Open your story on mobile: viewers count/list, delete it. Gone on web.

## 5. People and following
- [ ] Keşfet / search a classmate. Follow, then check the web: following count increased. Unfollow.
- [ ] Block and unblock someone (Settings → Engellenenler).

## 6. Messages (needs a second person or a classmate who agrees)
- [ ] Start a chat, send text, a photo from the gallery (including a phone camera photo) and a PDF (<5 MB).
- [ ] Reply appears instantly without refresh (realtime). Unread badge on the tab.
- [ ] Web shows the same conversation. Unsend one message: shows "geri alındı" on both.

## 7. Projects, clubs, events
- [ ] Projects list matches the web. Open one, like/comment. Create `[test]` project on mobile; visible on web; delete it.
- [ ] Apply to a project with a CV (PDF) only if you want to; the owner sees it under Başvurular.
- [ ] Clubs: open a club, join request (only if you want it). Events: register for an event, cancel it.
- [ ] Event check-in with a code, then the certificate screen (needs a real check-in).

## 8. Notifications
- [ ] Have a classmate like/follow you (or use web with another person): notification appears in the bell with the app open.
- [ ] Tapping a notification opens the right screen.
- [ ] Push while app is closed will NOT work until the server steps in docs/INTEGRATION.md are approved and done.

## 9. Assistant, language, theme
- [ ] Akış → Asistan: ask a question; the answer streams in. Ask in English: answered in English.
- [ ] Settings → Görünüm: Koyu theme, then Açık, then Sistem. Switch language to English: tabs, buttons and titles change. Arabic: text changes; restart the app to get the right-to-left layout.

## 10. Safety and edge cases
- [ ] Airplane mode: the "İnternet bağlantısı yok" banner appears; screens show an error with retry, no crash.
- [ ] Deny camera permission: a clear message, no crash.
- [ ] A student account does not see Kulüp paneli / Yönetim entries.

## Web ↔ mobile sync quick test (5 minutes)
1. Mobile: post `[test] sync 1` with a photo.  2. Web (same account): the post and photo are there.
3. Web: comment on it `[test] reply`.  4. Mobile: open the post, the comment is there.
5. Mobile: like + save it.  6. Web: counts and saved list match.
7. Delete the post on either side; confirm it disappears on the other.
