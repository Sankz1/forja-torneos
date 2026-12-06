---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# Surface: app de la liga (index.html)

Scope: the whole single-page app (Ronda, Tabla, Jugadores, Historial) plus the exported standings image. Mode: Operate. Mobile-first (organizer's phone at the table), must hold on laptop.

Audience/job: organizer running a Commander date live; players reading table and standings over their shoulder; players receiving the exported image in a group chat.
Constraints: Spanish only; tables 3-4; results append-only; adjustments as separate logged entries; single device, offline.
Chosen sketch: .impeccable/mocks/decision/model-pick.html
Unresolved: product name (working title "Liga Commander"), tiebreakers beyond points (using wins then name), draws.

## Direction contract

THESIS: Every Commander date is a matchday of a football league: tables are fixtures, the standings are the broadcast table. Refuses the category default of white cards with a blue button and a plain list ranking.

OWN-WORLD: Night-navy broadcast ground (#0c1b3a) with lifted navy panels, pitch green (#2bd67b) as the live/primary signal, trophy gold (#f5c542) for the leader and positions, alert red only for drops and destructive confirmation. Barlow Condensed uppercase at heavy weights for numbers, headings and controls; Barlow for names and body. Square-ruled table rows, tabular figures, a green rule under the header like a broadcast lower-third.

STORY: The organizer sees which tables are in play, taps a table, enters the finishing order, and seals it; the standings re-rank with movement arrows; at the end the organizer exports the matchday table image for the players.

FIRST VIEWPORT: Header band: matchday title "Fecha N · Ronda M" with players/tables/recorded count over the green rule. Below: fixtures (mesas) as panels with seat list and live/recorded state. Primary action pinned above the bottom tab bar (Ronda, Tabla, Jugadores, Historial).

FORM: Tabla de la jornada, my top-ranked grounded candidate (list position 1, chosen as IMPECCABLE'S PICK). seed:cc7e29ceb031bdbf

Signature interaction: recording a result re-ranks the Tabla with an animated row reorder and up/down movement arrows; the export renders that same table as a 1080x1350 matchday graphic.
Motion grammar: one authored move, rows sliding to their new rank (FLIP, 320ms ease-out), reduced-motion respected.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
