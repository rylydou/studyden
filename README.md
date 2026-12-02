# Study Den

![An emoji of a tiger wearing nerdy sunglasses](logo.png)

**Live website here: [studyden.ryly.dev](https://studyden.ryly.dev)** (resets every day)

A web app for finding a place to study on the Mizzou campus and people to study with.

- **Study spot map:** Students add study spots to a campus map and list each spot's amenities. They also report how busy and noisy a spot is and how many seats are open.
- **Study group meetups:** Students and tutors schedule study meetups at a spot for one or more courses. Users see the meetups for the courses they take or tutor, and RSVP to them.

This is my Phase 3 project for CMP_SC 3380 (`2026FS-CMP_SC-3380-01`).

## Tech stack

- Database: MySQL 8.4, queried with handwritten SQL through the `mysql2` driver (no ORM)
- Language: TypeScript
- Frontend and backend: SvelteKit 3 with Svelte 5
- Runtime and package manager: Bun
- UI: Tailwind CSS, DaisyUI and Material Symbols
- Deployment: Docker Compose
- Hosting: Truenas on my homelab

## Grading guide

| Phase 3 requirement | Where to find it |
|---|---|
| Schema implemented in MySQL | [`db/schema.sql`](db/schema.sql) creates all 9 tables and the `STUDY_SPOT_SUMMARY` view, with every PK, FK, `NOT NULL`, `UNIQUE` and `CHECK` |
| Every relation in 3NF | [Normal forms](#normal-forms) |
| Synthetic data | [`db/seed.sql`](db/seed.sql), described in [Seed data](#seed-data) |
| App runs the Phase 2 functions | [Phase 2 functions](#phase-2-functions) maps each function to its SQL and its page |
| Setup and deployment | **Live at [studyden.ryly.dev](https://studyden.ryly.dev)** or [Run it locally](#run-it-locally) |

Changes since the Phase 2 schema are listed in [Schema changes](#schema-changes-since-phase-2).

## Run it locally

You only need [Docker](https://www.docker.com/products/docker-desktop/) with Compose. MySQL and the app both run in containers.

```sh
cp .env.example .env
```

In `.env`, set `DB_PASSWORD` and `SESSION_SECRET` to random strings. You can generate them with `openssl rand -hex 24`. Then start MySQL and the app:

```sh
docker compose up -d --build
```

Open http://localhost:3000, click **Log in**, then **Log in as guest**. Guest accounts can use every feature. Discord login only appears if you configure it ([Discord login](#discord-login-optional)).

The first start creates the `study_spots` database, then runs `db/schema.sql` and `db/seed.sql`. The data stays in a Docker volume between restarts. If port 3000 or 3306 is already in use, set `APP_PORT` or `DB_PORT` in `.env`.

### Development mode

Development mode prints every SQL statement the app runs, with its parameters, which is useful for checking the queries. It needs [Bun](https://bun.sh) 1.2 or newer. Set `DATABASE_URL` in `.env` with the same password as `DB_PASSWORD`, then run:

```sh
# Install dependencies
bun install
# Start the MSQL database
bun run db:up
# Start the development web server at http://localhost:5173
bun run dev
```

### Database commands

| Command | What it does |
|---|---|
| `bun run db:shell` | Opens a `mysql` prompt on `study_spots` inside the container |
| `bun run db:reset` | Drops the database and reruns `db/schema.sql` and `db/seed.sql` |
| `docker compose down -v` | Stops everything and deletes the data. The next start loads the seed again. |

`db:shell` and `db:reset` work without Bun too. Run `./db/mysql.sh study_spots`, or `cat db/schema.sql db/seed.sql | ./db/mysql.sh`.

All dates and times are campus time (America/Chicago). The MySQL container's clock uses that zone, and the app sets it on every connection, so `NOW()` returns the current time on campus.

### Environment variables

| Variable | Required | Meaning |
|---|---|---|
| `DB_PASSWORD` | yes | Password for the MySQL user `study_spots` |
| `SESSION_SECRET` | yes | Signs the login cookies |
| `DATABASE_URL` | dev mode only | `mysql://study_spots:<DB_PASSWORD>@localhost:3306/study_spots`. The Docker app builds its own from `DB_PASSWORD`. |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | no | Turn on Discord login |
| `ORIGIN` | public deploys | The app's public URL, such as `https://studyden.ryly.dev`. Defaults to `http://localhost:3000`. |
| `COMPOSE_PROFILES` | no | Set it to `reset` to reset the database every day ([Daily reset](#daily-reset)) |
| `RESET_AT` | no | Campus time of the daily reset. Defaults to `04:00`. |
| `DEPLOY_HOST`, `DEPLOY_DIR` | `bun run deploy` only | The SSH host and the folder on it to copy the app into |

### Discord login (optional)

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications).
2. Under **OAuth2**, copy the Client ID and Client Secret into `.env`.
3. Add a redirect URL for each way you run the app: `http://localhost:3000/auth/discord/callback` for Docker, `http://localhost:5173/auth/discord/callback` for dev mode, or `<ORIGIN>/auth/discord/callback` for a public deploy.

### Deploying publicly

Run the same `docker compose up -d --build` on the server and set `ORIGIN` to the public URL. SvelteKit uses it for its CSRF check, and Discord login uses it for the redirect. Put a reverse proxy with HTTPS in front of port 3000. MySQL only listens on the server's localhost.

`bun run deploy` does this from your machine. It copies the app to `DEPLOY_DIR` on `DEPLOY_HOST` with `rsync`, then rebuilds it there. It never copies `.env`, so the server keeps its own.

#### Daily reset

With `COMPOSE_PROFILES=reset` in the server's `.env`, the `reset` service reloads `db/schema.sql` and `db/seed.sql` every day at `RESET_AT`, like `bun run db:reset`. It's a `mysql:8.4` container running [`db/reset-daily.sh`](db/reset-daily.sh), which sleeps until the next reset. Without the profile, the service never starts, so a local database keeps its data.

A reset starts user IDs over, so an old login could point at someone else's new account. Each session cookie stores when it was signed, and the app compares that to the `CREATE_TIME` of the `USER` table (`db.ts` → `databaseCreatedAt`). Sessions from before the last reset are logged out.

## Logging in

| Account | How it's stored |
|---|---|
| Discord | The first sign-in asks for a name and, optionally, courses. It creates a `USER` row with a positive `ID` and the account's `Discord_id`. |
| Guest | Asks for an optional name and courses. It creates a `USER` row with a negative `ID` and `Discord_id = NULL`. A guest can't log back in after logging out. |

The seed data has 18 users with made-up Discord IDs. Nobody can log in as them, but their reports, RSVPs and courses fill the app.

## Phase 2 functions

The SQL is in `src/lib/server/queries/`. Comments in each function mark the numbered steps from the Phase 2 pseudocode.

| Phase 2 function | SQL | Page |
|---|---|---|
| 1. Add_or_edit_study_spot | `spots.ts` → `saveSpot` (transaction) | `/spots/new`, `/spots/[id]/edit` |
| 2. Submit_crowd_report | `spots.ts` → `submitReport` | `/spots/[id]` |
| 3. Search_study_spots | `spots.ts` → `searchSpots`, using the view `STUDY_SPOT_SUMMARY` | `/` (filters and the selected building) |
| 4. Sign_in_with_Discord | `users.ts` → `findUserByDiscordId`, `createDiscordUser` | `/login`, `/auth/discord`, `/signup` |
| 5. Update_account | `users.ts` → `updateAccount` (transaction) | `/account` (the account dialog) |
| 6. Create_meetup | `meetups.ts` → `createMeetup` (transaction that also inserts a new `STUDY_SPOT` when needed) | `/meetups/new` |
| 7. List_meetups_for_my_courses | `meetups.ts` → `meetupsForMyCourses` | `/meetups` |
| 8. RSVP_to_meetup | `meetups.ts` → `rsvp`, `cancelRsvp` | `/meetups`, `/meetups/[id]` |

Every page opens in a panel over the campus map. Clicking a building selects it as the building filter for Function 3 and lists its spots. It also opens a menu to report on a spot, add a spot at that point, or schedule a meetup there.

Other SQL worth reading:

- `src/lib/server/db.ts` has the connection pool, transactions, the time zone setup and the SQL log.
- `users.ts` → `createGuestUser` assigns the next negative guest ID with `SELECT ... FOR UPDATE`.
- `users.ts` → `searchCourses` is the fuzzy course search behind the course pickers. It ranks matches using only `LIKE` and `CASE`.

## Schema changes since Phase 2

| Change | Why |
|---|---|
| `STUDY_SPOT` gets `UNIQUE (X, Y)` | A point on the map lies in one building, so (X, Y) → Building holds. Making (X, Y) a candidate key keeps `STUDY_SPOT` in 3NF. It also stops two spots from sharing a pin. |
| `USER.ID` can be negative, and `USER.Discord_id` can be NULL but stays `UNIQUE` | Guest login. Guests get a negative ID and have no Discord account. |
| `CROWD_REPORT` gets a `CHECK` that at least one survey field is filled | Phase 2 left this to the app. MySQL 8 can enforce it, so both do. |
| Domain `CHECK`s: `Noise_level IN (1, 2, 3)`, `Num_of_seats >= 0`, the X and Y range, and the course code and Discord ID formats | Phase 2 stated these as domain constraints. The database now enforces them. |
| `STUDY_SPOT.Building` must be a building on the campus map | The app enforces this, like the other constraints in Phase 2 section 2.3. |

The app also enforces two Phase 2 constraints that MySQL can't. Every meetup has at least one course, because `MEETUP` and its `SUBJECTS` rows are inserted in one transaction. Meetups and RSVPs must be in the future.

## Normal forms

Every relation is in 3NF. They are also in BCNF, because the left side of every nontrivial FD is a superkey.

| Relation | Keys | Nontrivial FDs | Why it's in 3NF |
|---|---|---|---|
| USER | ID; Discord_id | ID → Discord_id, First_name, Last_name | Names determine nothing. A single-attribute key can't have a partial dependency. |
| COURSE | Code | Code → Name | The only FD comes from the key. |
| STUDY_SPOT | ID; (X, Y) | ID → all; (X, Y) → all | Building and Room_number determine nothing. A building has many spots, and one room can hold several. |
| MEETUP | ID | ID → Date, Time, Note, Spot_ID | No other attribute determines the spot or the time. |
| CROWD_REPORT | (Spot_ID, User_ID, Timestamp) | key → Num_of_seats, Noise_level, Is_busy, Photo_url | The answers depend on the whole key, so it's in 2NF. No non-key attribute determines another, so it's in 3NF. |
| INTERESTED_IN | (User_ID, Course_code) | key → Type | A user is a student or tutor per course, so Type depends on the whole key. |
| ATTENDING, SUBJECTS, STUDY_SPOT_AMENITY | all attributes | none | Every attribute is part of the key. |

The view `STUDY_SPOT_SUMMARY` computes each spot's derived values from the last 30 days of reports: average noise, percent busy, and the latest seat count and photo. They are never stored, so they can't go out of date.

## Seed data

`db/seed.sql` is generated by `bun run db:generate-seed` from `db/generate-seed.ts`. The output is the same on every run.

| Table | Rows | Contents |
|---|---|---|
| COURSE | 4,100 | Every course in the public myZou class search for Spring 2027, except 40 with unusual code formats |
| STUDY_SPOT | 24 | Real campus buildings such as Ellis Library, the MU Student Center, Lafferre and Cornell, placed at their location on the map |
| STUDY_SPOT_AMENITY | 49 | |
| USER | 20 | 18 synthetic Discord users and 2 guests |
| INTERESTED_IN | 73 | |
| MEETUP, SUBJECTS, ATTENDING | 26, 31, 86 | 20 upcoming meetups and 6 past ones |
| CROWD_REPORT | 220 | Spread over the 45 days before the seed loads. About 15% are older than 30 days, so the view's 30-day window changes the results. |

Meetup dates and report times are relative to when the seed loads (`CURDATE()` and `NOW()`). A fresh database always has upcoming meetups and recent reports. On an older database they drift into the past, and `bun run db:reset` brings them back.

Regenerating the seed needs a snapshot of the class search (`~/Code/Mizzou Classes/27SP/classes.json`, or pass a path as an argument). Loading the committed `seed.sql` doesn't.

## Campus map

The browser draws the map on a `<canvas>` from `static/campus-map.json`. That file comes from the University's public GIS layers behind [map.missouri.edu](https://map.missouri.edu/arcgis/apps/instant/sidebar/index.html?appid=92c9e7d5b70e43fb807feea86815f294). The Python scripts in `scripts/` simplify and project the buildings, streets, walkways, parking and green space. To rebuild the map, run `bun run map:download` and then `bun run map:build`.

The map is 3750 × 3500 units, and one unit is 2 feet. `STUDY_SPOT.X` and `STUDY_SPOT.Y` are coordinates in this space. Buildings are colored by the average busyness of their spots.
