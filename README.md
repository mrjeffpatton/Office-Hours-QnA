# Office Hours Q&A

A board for office hours after a class: attendees post and upvote questions (named or anonymous), and hosts seed the board, steer the live session, and check questions off.

- `index.html` — the whole app (static page, served by GitHub Pages)
- `config.js` — Firebase web settings (public by design)
- `firestore.rules` — Firestore security rules; paste into Firebase console → Firestore → Rules

Open the site with no `?b=` in the address and **sign in with Google** (jeff@ or janice@jpattonassociates.com) to get the hosts' list of scheduled Q&As across clients, on any device. Those two accounts are hosts of every Q&A; the list is in `source/src/config.ts` and `firestore.rules`. (Older host links and host home links still work.) From the list you schedule a Q&A (client, date, time, length — 90 minutes unless you change it, Zoom link), edit one, open it, or copy its attendee link. Each Q&A still has its own attendee link and private host link.

**After changing `firestore.rules`, publish them:** Firebase console → project office-hours-qa → Firestore Database → Rules → paste the file → Publish.
