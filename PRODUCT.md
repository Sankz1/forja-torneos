# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static web app built with Vite, published to GitHub Pages, tests with `node --test`. Data in Firebase (Firestore + email/password auth behind nicks) when `src/firebase-config.js` is filled in; otherwise local to the browser (IndexedDB).

## Users

- **Organizer:** runs a Commander league across several Commander days. Registers competitors, seats tables each round, records results, applies adjustments, and exports the standings. Uses the app throughout each date on one device (phone or laptop).
- **Players at the table:** look at their table assignment, results and standings on the organizer's device, or when the device is passed around. They do not need their own device or account.
- **Group of friends:** a casual Commander league with no store or formal organizer; one of them runs the app the same way an organizer would.

## Product Purpose

Run a multi-date Commander league from one device: register competitors, seat them at tables each round, record each table's finishing order, keep the league standings, and publish the standings as an image the players can see. Success means the organizer runs a whole Commander day without paper or spreadsheets, the standings are trustworthy, and players get a clean standings image after each date.

## Positioning

A companion to Forja, built for Commander's multiplayer pods of 3 to 4 (not 1v1 pairings), in Spanish, working on one device with no account or server, with a results record that cannot be silently edited.

## Operating Context

- A league runs over several dates (Commander days). Points accumulate across dates into one league table.
- Attendance is always at least 6 people per date.
- Used live during each date, often while standing or moving between tables. One device holds all data; players see information on that device or through the exported image.
- After a date, the organizer exports the standings image and shares it with the players (e.g. in a group chat).

## Capabilities and Constraints

- **League setup:** before registering players, the organizer names the league (optional, up to 40 characters; default "Liga N") and sets how many league dates it has (1-99). The name shows in the table and as the exported image title. It can be extended later, never reduced. The league ends when that many league dates are closed; the leader is crowned champion.
- **Day types:** each day is opened as a **league day** (counts toward the league and uses one date) or a **casual day** (points count only for that day's own table and image; does not use a league date). The organizer toggles per day. Other modes (unlimited league, one-day tournament, seasons): not wanted for now.
- **Leaving a day:** from an open day the organizer can **pause** it (it stays open with its tables; a league date and a casual day can be open at the same time) or **close it now** (sealed tables count; unsealed tables of the round in progress are discarded and noted in the history).
- **Cancelling or deleting a league:** an active league can be **archived** (cancelled with a reason, no champion, table and history stay visible; a new league can then start from 0 points) or **deleted**. A finished or cancelled league can also be deleted. Deleting needs typing BORRAR and removes the league's documents from the cloud (players are kept). Replaced casual days are also removed from storage automatically.
- **Mode switch:** a Liga | Casual | 2vs2 selector, always visible at the top, switches the whole app (Ronda, Tabla, Historial) between league, casual and 2vs2 data.
- **2vs2 league:** a separate league format with its own dates, table, history and adjustments; it can run alongside the regular league. Tables are two pairs; with 2 players left over they play a 1vs1; with 3 left over they play a free-for-all table of 3 (finishing order, regular league points 4, 3, 2); with 1 left over that player gets a BYE: no table, scored as a won match worth 4. With only 3 players, that table of 3 is the whole round. The BYE rotates (whoever has had the fewest BYEs that day). Pairs are drawn at random within each table, every round. Rounds 1 and 2 of every 2vs2 date are random; from round 3 on, rounds seat all winners of the previous round first (in the order their tables finished), then whoever had the BYE, then the rest. Points are individual: each winner scores 4, each loser 1; a draw gives 2 to everyone; the 1vs1 scores the same.
- **Competitors:** register competitors by name, also mid-league; each day marks who attends. A player can be renamed (names stay unique; the new name shows everywhere) or removed. A removed player who never played is deleted completely; one who played leaves the list and cannot be seated again, but their results stay in tables and history. A player seated at a table in play cannot be removed.
- **Tables:** minimum 3, maximum 4 players. Never 5. Tables of 4 are preferred; tables of 3 fill the remainder (6 = 3+3, 7 = 4+3, 9 = 3+3+3, 10 = 4+3+3...).
- **Rounds:** round 1 of the first league date is random; round 1 of every later league date is seated by the league table. Casual days start with a random round 1. Each later round starts when every table of the previous round has finished. On league days it is seated by the previous round: all 1st places, then all 2nd, 3rd and 4th places; within each place, in the order their tables finished (first sealed, first). The list is cut into tables in cascade (e.g. with 5 tables, the last 1st place heads table 2). Players who leave are skipped; players who join go last, by the league table. On casual days later rounds are seated by the day table. Sealed tables show their finishing order, and the previous round's results are visible during the round.
- **Ties at a cut:** players tied on points are ordered by tables won, then by a draw. The one who loses the tie heads the next table (e.g. 4th and 5th tied: the loser is seat 1 of table 2). Players with no tables played yet (newcomers) always go to the last tables.
- **Scoring by finishing position:** 1st = 4, 2nd = 3, 3rd = 2, 4th = 1. Tables of 3 award 4 / 3 / 2.
- **Immutable results:** once a table's result is recorded it cannot be edited or deleted. Every result stays visible in a history log.
- **Adjustments:** the organizer can apply an individual point adjustment (+ or -) to one competitor, with a reason. Adjustments are logged entries of their own, never edits of past results.
- **Export:** export the standings as an image designed as a table, to share with players.
- **Data:** in the cloud (Firebase Firestore), synced live across devices, with an offline cache. Anyone with the link can view (read-only, no login). Only organizers sign in, with a nick and password; the owner adds or removes them. The record stays append-only (enforced by Firestore rules). Without Firebase configured, the app falls back to one browser.
- **Not in scope for now:** life counter; linking players to Forja decks.
- **Standings display:** points, then tables won; a full tie shares the rank. The league table lists only players who took part in that league; the casual table lists only that day's players.
- **Casual day:** has no number. Starting a new casual day replaces the previous casual table and history.
- **Open decisions:** product name; draws within a table.

## Brand Commitments

- Interface in Spanish only, like Forja.
- Relationship to the Forja brand (shared name or own name): undecided.

## Evidence on Hand

None yet. No real league, players, results, or screenshots exist. Do not invent players, stores, testimonials, or results; demo data must be labeled as demo.

## Product Principles

1. The event comes first. During a round, the next action (seat, record result, see standings) is always one step away.
2. One device is enough. Everything works offline on the organizer's device, with no account or setup.
3. Built for pods. Every flow assumes tables of 3 to 4, never 1v1 (the only exception is the leftover 1vs1 table in 2vs2).
4. The record is the truth. Results are append-only; corrections are visible adjustments, never rewrites. The one exception is deleting a whole league, which needs a typed confirmation.
5. The standings are for the players. The exported image is a finished artifact people want to look at.
