# Office Hours Q&A

A board for office hours after a class: attendees post and upvote questions (named or anonymous), and hosts seed the board, steer the live session, and check questions off.

- `index.html` — the whole app (static page, served by GitHub Pages)
- `config.js` — Firebase web settings (public by design)
- `firestore.rules` — Firestore security rules; paste into Firebase console → Firestore → Rules

Open the site with no `?b=` in the address to get the hosts' list of scheduled Q&As (across clients). Set it up once, then share the **host home link** with your co-host so you both see the same list. From the list you schedule a Q&A (client, date, time, length — 90 minutes unless you change it, Zoom link), edit one, open it, or copy its attendee link. Each Q&A still has its own attendee link and private host link.

**After changing `firestore.rules`, publish them:** Firebase console → project office-hours-qa → Firestore Database → Rules → paste the file → Publish.
