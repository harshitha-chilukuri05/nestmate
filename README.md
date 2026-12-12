# 🏠 Nestmate

**Share a flat without the fights.** Nestmate is a full-stack MERN app for flatmates and PG residents. It handles the three things people living together argue about most:

1. **Chores**: who's supposed to take out the trash this week?
2. **Groceries**: who's buying milk, and did someone already buy it?
3. **Money**: who paid the electricity bill, and who owes whom?

On top of that: one-tap UPI payments, bill photos, a shared notes board, spending insights, vacation mode, live updates across everyone's screens, and dark mode.

**Live demo:** https://nestmate-orpin.vercel.app

> The demo's server runs on a free plan that sleeps when nobody is using it, so the first page load can take up to a minute. After that it's instant.

<!-- Screenshots: add 3–4 images (overview, chores, expenses, insights) and a GIF of live updates in two windows, e.g.
![Overview](docs/overview.png)
-->

---

## Features

| Area | What it does |
|---|---|
| **Auth** | Sign up and log in with JWT. Passwords are hashed with bcrypt. |
| **Households** | Create a home and get a 6-letter invite code. Flatmates join with the code. |
| **Rotating chores** | Every chore cycles through all members automatically. When it's marked done, it passes to the next person and the next due date is set. Overdue chores are highlighted. |
| **Fairness board** | Chores carry effort points (1–5). A 30-day leaderboard shows who's actually pulling their weight. |
| **Shared shopping list** | Anyone can add items. Tick what you bought, enter the bill, and it becomes a shared expense automatically. |
| **Expense splitting** | Split a bill among everyone or just some people. Balances update instantly. |
| **Smart settle-up** | Works out the **fewest payments** needed to clear every balance, and lets you mark a payment as done. |
| **Pay with UPI** | Save your UPI ID once. Flatmates who owe you get a **Pay with UPI** button: a QR code to scan on a laptop, or a link that opens GPay, PhonePe or Paytm on a phone with the amount already filled in. |
| **Bill photos** | Attach a photo of the bill to any expense, when adding it or later. The browser shrinks it to about 300 KB first, and it's stored in MongoDB, so there's no extra service to sign up for. |
| **Live updates** | Built with Socket.io. When a flatmate adds an item, finishes a chore or pays someone back, every open screen updates instantly and shows a short popup. |
| **Spending insights** | Every expense has a category, guessed from its description as you type ("Swiggy dinner" becomes *Eating out*). The Insights page shows six months of spending by category, this month compared with last, each person's spending versus their share, and the biggest expenses, with a table view of the chart. |
| **Dark mode** | A full dark theme with its own colours, including chart colours re-checked for colour-blind safety on the dark background. Choose Light, Dark or *Same as device*. The choice is applied before the page draws, so there's no white flash. |
| **Vacation mode** | Going home for Diwali? Pick your last day away and the chores that are your turn pass to the next flatmate. The rotation skips you until you're back, and you rejoin automatically. |
| **Leaving a flat** | Moving out is allowed only once your balance is zero. Your turns pass on fairly, and the last person to leave deletes the flat and its data. |
| **Notes board** | A shared board for the Wi-Fi password, house rules, the landlord's number and the maid's timings. Notes can be colour-coded and pinned, and pinned notes appear on the overview. |

## Tech stack

- **Frontend:** React 18, React Router, Axios, Vite, socket.io-client, qrcode.react, Lucide icons, hand-written CSS design system (sidebar app shell that becomes a bottom tab bar on phones, modals built on the native `<dialog>`, toasts, loading skeletons, keyboard focus states, reduced-motion support)
- **Backend:** Node.js, Express 5, Mongoose, Socket.io (real-time), Multer (photo uploads, stored in MongoDB)
- **Database:** MongoDB (Atlas in production)
- **Auth:** JSON Web Tokens + bcrypt
- **Testing:** Node's built-in test runner (`node --test`)

## Project structure

```
nestmate/
├── server/
│   ├── src/
│   │   ├── index.js            # Express app + HTTP server setup
│   │   ├── realtime.js         # Socket.io: login check, household rooms, notify()
│   │   ├── config/db.js        # MongoDB connection
│   │   ├── middleware/         # auth checks + central error handler
│   │   ├── models/             # User, Household, Chore, GroceryItem, Expense, Note, ReceiptImage
│   │   ├── routes/             # REST endpoints, one file per feature
│   │   └── utils/              # balances, chore rotation, photo storage
│   └── tests/                  # money, rotation, sockets, uploads, validation
└── client/
    └── src/
        ├── api.js              # Axios instance that adds the JWT to every request
        ├── context/            # Auth, Household, Realtime (Socket.io), Toast
        ├── components/         # Sidebar, Modal, ProfileModal, Avatar, RotationChain…
        ├── pages/              # Auth, HouseholdSetup, Dashboard, Chores, Groceries, Expenses, Notes
        └── utils/              # formatting, UPI link builder
```

## The interesting logic 

### 1. Money is stored and calculated in paise, not rupees
JavaScript decimals are imprecise (`0.1 + 0.2 !== 0.3`). All balance maths converts rupees to **integer paise** first. When ₹10 is split 3 ways, the shares are `[334, 333, 333]` paise, so the leftover paisa goes to someone and the total always adds up exactly. See `server/src/utils/balances.js`.

### 2. Settle-up with the fewest payments (greedy algorithm)
After computing each person's net balance (positive means they're owed, negative means they owe):
1. Sort the people who owe from largest to smallest, and do the same for the people who are owed.
2. The biggest debtor pays the biggest creditor as much as possible.
3. Whoever reaches zero drops out. Repeat.

With *n* people this needs **at most n − 1 payments**, instead of everyone paying everyone. A repayment is saved as a special expense (paid by the debtor, split only to the creditor), so it cancels the debt and nothing extra has to be stored.

### 3. Fair chore rotation
Each chore stores a `rotation` array of member ids and a `currentIndex`. Marking it done:
- moves `currentIndex` forward and wraps around: `(i + 1) % rotation.length`
- sets the next due date from **whichever is later: the old due date or today**. A chore done early keeps its schedule, and a chore done late doesn't stay overdue forever.
- gives points to **whoever actually did it**, so covering for a flatmate is rewarded.

New flatmates are added to the end of every existing rotation when they join.

### 4. Real-time updates with Socket.io rooms
- When the browser connects, it sends its JWT in the handshake. The server checks it and puts the socket in a room named after the user's household, so one flat never sees another flat's events.
- After every change, the route calls `notify(req, ['groceries', 'expenses'], 'Ravi bought 3 items')`. Each browser in the room re-fetches only the parts of the page that changed (the *topics*) and shows the message as a popup, except to the person who made the change.
- The server only sends "something changed" plus a message, never the data itself. Every screen re-fetches through the normal REST API, so permissions and data shapes stay in one place.

### 5. Bill photos stored in MongoDB
- **Compressed in the browser first.** Before uploading, the photo is drawn onto a canvas at most 1600 px on its longest side and saved as JPEG, stepping the quality down until it's about 300 KB. A 10 MB phone photo becomes roughly 280 KB, which keeps uploads fast on mobile data. Rotation from the phone is respected, and transparent PNGs get a white background.
- **Stored in its own collection.** Multer checks the upload (JPG, PNG or WEBP, at most 2 MB), and the bytes go into a `ReceiptImage` document, separate from the expense, so listing expenses never loads image data. At about 300 KB a photo, the free 512 MB database holds well over a thousand bills, far below MongoDB's 16 MB document limit.
- **Served at an unguessable address.** An `<img>` tag can't send a login token, so each photo is served at `/api/receipts/<32 random hex characters>`. Only people shown the expense ever get the link, the same model photo-hosting services use. The token format is validated before any database query, and a photo is cached by the browser permanently, because replacing a photo creates a new address.
- **Cleaned up.** Replacing a photo, deleting an expense, or the last flatmate leaving removes the stored image too.
- **Why not a photo service like Cloudinary or S3?** For an app this size, the database is simpler: one fewer account and no extra keys to configure or leak. At larger scale, object storage would be the next step, because it serves images without involving the API server.

### 6. UPI deep links
A UPI payment is just a link: `upi://pay?pa=ravi@okicici&pn=Ravi%20Kumar&am=620.00&cu=INR&tn=Nestmate%20settle-up`. On a phone it opens any installed UPI app with the amount filled in. On a laptop the same link is shown as a QR code. Payments happen entirely in the user's UPI app, so Nestmate never touches money or bank details. The person paying then taps **I've paid, record it** to update the balances.

> Some UPI apps limit payments started from links between individuals. Scanning the QR code, or entering the UPI ID by hand, still works.

### 7. Vacation mode and leaving, without breaking fairness
- `pickTurn(rotation, start, isAvailable)` walks forward from a position and returns the first person who is home. Marking a chore done uses it to skip anyone away, and turning on vacation mode uses it to pass on any chore that's currently your turn. If the whole flat is away, the chore stays where it is instead of looping forever.
- Being away is just a date (`awayUntil`) compared with *now*, so people come back automatically and no scheduled job is needed.
- `removeFromRotation` keeps turns fair when someone leaves. If someone *before* the current person leaves, the index shifts down so the same person keeps their turn. If the current person leaves, the turn passes to whoever was next.
- Leaving reuses the same balance maths as settle-up, so you can't walk away from a debt or leave money owed to you behind.

### 8. Spending insights with a MongoDB aggregation pipeline
- One `$facet` query does all the work inside the database: totals per month per category, who paid what, each person's share (`$divide` by the size of the split, then `$unwind`), the biggest expenses and a count. Only the totals travel to the server.
- Months are worked out with `$dateToString` in the **viewer's time zone**, so a bill added at 1:30 am on 1 December in India counts as December, not November.
- Repayments between flatmates are excluded, since they move money around rather than spend it.
- The pipeline is unit-tested without a database using [mingo](https://github.com/kofrasa/mingo), which runs MongoDB pipelines in JavaScript.
- Charts are plain HTML and CSS: stacked columns with a 2px gap between segments, hover and keyboard tooltips, and a table view. The eight category colours come in a fixed order that passes colour-blindness checks in both themes.

### 9. Data isolation between households
Every query filters by `household: req.household._id`, which comes from the logged-in user, never from the request body. A user can't read or edit another flat's data even if they guess an id.

## API

All routes except register and login need the header `Authorization: Bearer <token>`.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Create an account |
| POST | `/api/auth/login` | Log in, returns a JWT |
| GET | `/api/auth/me` | Current user |
| GET | `/api/household` | My household and its members |
| POST | `/api/household` | Create a household |
| POST | `/api/household/join` | Join with an invite code |
| GET | `/api/chores` | List chores, with whose turn it is |
| POST | `/api/chores` | Add a chore |
| POST | `/api/chores/:id/done` | Mark done and rotate to the next person |
| DELETE | `/api/chores/:id` | Delete a chore |
| GET | `/api/chores/leaderboard` | Points per member, last 30 days |
| GET | `/api/groceries` | Shopping list plus items bought this week |
| POST | `/api/groceries` | Add an item |
| POST | `/api/groceries/buy` | Mark items bought, optionally creating an expense |
| DELETE | `/api/groceries/:id` | Remove an item |
| GET | `/api/expenses` | Latest 50 expenses |
| GET | `/api/expenses/balances` | Net balances and suggested settlements |
| GET | `/api/expenses/insights?month=2026-12&months=6&tz=Asia/Kolkata` | Spending by month and category, paid vs share, biggest expenses |
| PATCH | `/api/expenses/:id` | Change an expense's category |
| POST | `/api/expenses` | Add an expense |
| POST | `/api/expenses/settle` | Record a repayment |
| DELETE | `/api/expenses/:id` | Delete (creator only) |
| POST | `/api/expenses/:id/receipt` | Attach or replace the bill photo (multipart field `receipt`) |
| DELETE | `/api/expenses/:id/receipt` | Remove the bill photo |
| PATCH | `/api/auth/me` | Update your name or UPI ID |
| PUT | `/api/household/away` | Turn on vacation mode `{ until }` (up to 90 days) |
| DELETE | `/api/household/away` | Back home, rejoin chore rotations |
| POST | `/api/household/leave` | Leave the flat (balance must be zero) |
| GET | `/api/notes` | Notes, pinned first |
| POST | `/api/notes` | Add a note |
| PATCH | `/api/notes/:id` | Edit, recolour or pin a note |
| DELETE | `/api/notes/:id` | Delete a note |
| GET | `/api/receipts/:token` | A bill photo (public, unguessable address, used by `<img>` tags) |

**Socket.io:** connect to the server's address with `auth: { token }`. The server sends `update` events shaped like `{ topics: ['groceries'], by: '<userId>', message: 'Ravi added Milk to the shopping list' }`.

## Run it locally

You need **Node.js 18+** and MongoDB, either installed locally or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster.

```bash
# 1. Backend
cd server
cp .env.example .env        # then edit MONGO_URI and JWT_SECRET
npm install
npm run dev                 # http://localhost:5000

# 2. Frontend (in a second terminal)
cd client
cp .env.example .env
npm install
npm run dev                 # http://localhost:5173

# 3. Tests
cd server && npm test
```

**Try it with flatmates:** sign up in a normal window and create a household. Then open an incognito window, sign up as a second person and join with the invite code. Add chores and expenses from both accounts to see the rotation and balances update.

## Deploy for free

The app runs on three free services: **MongoDB Atlas** (the database, including bill photos), **Render** (the Node.js API and live updates) and **Vercel** (the React app). Once set up, every `git push` to `main` redeploys both Render and Vercel automatically.

### 1. Put the code on GitHub

Create an empty public repository called `nestmate` (no README or .gitignore), then from the project folder:

```bash
git init
git add .
git status          # check: no .env files and no node_modules in the list
git commit -m "Nestmate: shared household manager"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/nestmate.git
git push -u origin main
```

### 2. Database: MongoDB Atlas

- Create a free **M0** cluster and a database user. Use a password with only letters and numbers, because symbols need escaping in the connection string.
- Under **Network Access**, allow `0.0.0.0/0`. Render's address changes, so it can't be listed individually.
- Copy the connection string and use a separate database name for production, for example `.../nestmate-prod`, so the live app doesn't share data with your local testing.

### 3. Backend: Render

Sign up with GitHub, then **New + → Web Service** and choose the repository.

| Setting | Value |
|---|---|
| Root Directory | `server` |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Region | Singapore (closest to India) |
| Instance Type | Free |
| Health Check Path (under Advanced) | `/api/health` |

Add the environment variables from the table below. For now, set `CLIENT_URL` to `http://localhost:5173`. When the deploy finishes, the logs should say *"bill photos stored in MongoDB"*, and `https://<your-app>.onrender.com/api/health` should return `{"status":"ok"}`. Render supports WebSockets, so live updates need no extra setup.

### 4. Frontend: Vercel

Sign up with GitHub, then **Add New → Project** and import the repository.

- **Root Directory:** `client`. Vercel detects Vite and fills in the build settings.
- **Environment variable:** `VITE_API_URL` = `https://<your-app>.onrender.com/api`

`client/vercel.json` already makes page refreshes on routes like `/chores` work.

### 5. Connect them

In Render, set `CLIENT_URL` to your Vercel address (for example `https://nestmate.vercel.app`) and save. Render redeploys by itself.

### Environment variables

**Server** (Render, or `server/.env` locally)

| Variable | Required | What it is |
|---|---|---|
| `MONGO_URI` | Yes | MongoDB connection string, including the database name |
| `JWT_SECRET` | Yes | Long random string used to sign login tokens. Use a different one in production. |
| `CLIENT_URL` | Yes | Address of the React app. Separate several with commas, e.g. `https://nestmate.vercel.app,http://localhost:5173`. A trailing `/` is ignored. |
| `PORT` | No | Render sets this itself. Defaults to 5000 locally. |

**Client** (Vercel, or `client/.env` locally)

| Variable | What it is |
|---|---|
| `VITE_API_URL` | The API address ending in `/api`. It's built into the app, so **redeploy on Vercel after changing it**. |

### Troubleshooting

| Problem | Likely cause |
|---|---|
| The app says "Could not reach the server" | `VITE_API_URL` is wrong or doesn't end in `/api`, or Vercel wasn't redeployed after changing it. |
| Requests blocked with a CORS error in the browser console | `CLIENT_URL` on Render doesn't match the Vercel address. |
| First load takes up to a minute | Render's free plan sleeps after 15 minutes without visitors. This is expected. |
| The sidebar shows "Reconnecting" | The server is waking up. It reconnects by itself. |
| "MongoDB connection failed" in Render's logs | Atlas Network Access doesn't allow `0.0.0.0/0`, or the password in `MONGO_URI` is wrong. |
| Render build fails straight away | Root Directory isn't set to `server`. |
| A bill photo won't attach | Very unusual formats (like HEIC from some iPhones) may not open in every browser. Take a screenshot of the photo, or set the camera to save as JPG. |

---

