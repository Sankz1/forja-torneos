---
name: Liga Commander
description: Commander league on one device, dressed as a football broadcast standings table.
colors:
  ground: "#0c1b3a"
  ground-deep: "#08142b"
  panel: "#13264d"
  panel-2: "#1a3263"
  panel-3: "#22407a"
  line: "rgba(255, 255, 255, 0.08)"
  line-strong: "rgba(255, 255, 255, 0.16)"
  ink: "#ffffff"
  ink-2: "#c9d4ea"
  muted: "#9fb0d0"
  disabled-ink: "#8394b6"
  pitch-green: "#2bd67b"
  pitch-green-hover: "#4ae290"
  green-ink: "#062a17"
  trophy-gold: "#f5c542"
  alert-red: "#ff6b70"
  red-ink: "#2a0608"
  backdrop: "rgba(4, 10, 24, 0.72)"
  podium-silver: "#cfd6df"
  podium-bronze: "#d38c4f"
typography:
  export-display:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "84px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0"
  display:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "clamp(30px, 8.4vw, 44px)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1
  title:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.03em"
  body:
    fontFamily: "Barlow, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.4
    fontFeature: "\"tnum\" 1"
  body-compact:
    fontFamily: "Barlow, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.4
  body-small:
    fontFamily: "Barlow, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.1em"
  label-section:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.1em"
  label-state:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.08em"
  numeral:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    fontFeature: "\"tnum\" 1"
  numeral-points:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 700
    fontFeature: "\"tnum\" 1"
  button:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.05em"
rounded:
  focus: "4px"
  check: "6px"
  r: "8px"
  sheet: "14px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  gutter: "16px"
  lg: "22px"
  desktop-gutter: "32px"
components:
  button-primary:
    backgroundColor: "{colors.pitch-green}"
    textColor: "{colors.green-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.r}"
    padding: "0 18px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.pitch-green-hover}"
  button-gold:
    backgroundColor: "{colors.trophy-gold}"
    textColor: "{colors.ground}"
    typography: "{typography.button}"
    rounded: "{rounded.r}"
    padding: "0 18px"
    height: "48px"
  button-quiet:
    backgroundColor: "{colors.panel-2}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.r}"
    padding: "0 18px"
    height: "48px"
  button-quiet-hover:
    backgroundColor: "{colors.panel-3}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.r}"
    padding: "0 18px"
    height: "48px"
  button-disabled:
    backgroundColor: "{colors.panel-2}"
    textColor: "{colors.disabled-ink}"
  field:
    backgroundColor: "{colors.ground-deep}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.r}"
    padding: "0 14px"
    height: "48px"
  fixture-panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.r}"
  fixture-header:
    backgroundColor: "{colors.panel-2}"
    typography: "{typography.title}"
    padding: "10px 14px"
  standings-row:
    textColor: "{colors.ink-2}"
    typography: "{typography.numeral}"
    height: "44px"
    padding: "0 10px"
  leader-chip:
    backgroundColor: "{colors.trophy-gold}"
    textColor: "{colors.ground}"
    typography: "{typography.numeral}"
    rounded: "{rounded.check}"
  tab-bar:
    backgroundColor: "{colors.ground-deep}"
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    height: "64px"
  sheet:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
  segment-option:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.r}"
    padding: "12px 14px"
    height: "64px"
  segment-option-checked:
    backgroundColor: "{colors.panel-2}"
    textColor: "{colors.pitch-green}"
  segment-option-disabled:
    textColor: "{colors.disabled-ink}"
  segment-option-compact:
    padding: "10px 14px"
    height: "48px"
  stepper-button:
    backgroundColor: "{colors.panel-2}"
    textColor: "{colors.ink}"
    rounded: "{rounded.r}"
    width: "56px"
    height: "52px"
  stepper-value:
    backgroundColor: "{colors.ground-deep}"
    textColor: "{colors.ink}"
    rounded: "{rounded.r}"
    height: "52px"
  champion-banner:
    backgroundColor: "{colors.trophy-gold}"
    textColor: "{colors.ground}"
    typography: "{typography.headline}"
    rounded: "{rounded.r}"
    padding: "16px"
  toast-error:
    backgroundColor: "{colors.alert-red}"
    textColor: "{colors.red-ink}"
    rounded: "{rounded.r}"
    padding: "12px 16px"
---

# Design System: Liga Commander

## Overview

**Creative North Star: "Tabla de la jornada"**

Every Commander date is a football matchday. The tables are fixtures, the standings are the broadcast table, and the exported image is the graphic that goes out after the final whistle. The whole interface lives on a night-navy broadcast ground, with lifted navy panels and a single green rule under every header, like a lower-third on a sports channel.

The system is dense and legible at arm's length: heavy condensed uppercase for numbers, headings and controls; a plain humanist sans for player names and sentences. Figures are always tabular so columns of points line up. Colour is signal, not decoration: green means live or go, gold means first place or a sealed record, red means a drop or a destructive warning.

It refuses the category default of white cards, a blue button and a plain ranked list. It is dark by nature (`color-scheme: dark`), mobile-first for the organizer standing at the table, and holds on a laptop with a top bar instead of bottom tabs.

**Key Characteristics:**
- Night-navy ground with three stepped navy panels for depth; no light theme.
- Barlow Condensed 700 uppercase for every number, heading, tab and button; Barlow for names and body.
- A 3px pitch-green rule under the header band and under every sheet header.
- Square-ruled table rows separated by 1px hairlines, tabular figures throughout.
- One primary action always one step away: pinned above the tabs on mobile, inside the panel on desktop.
- One authored motion: standings rows slide to their new rank.

## Colors

A broadcast palette: deep navy for everything that recedes, and three saturated signal colours that each carry one meaning.

### Primary
- **Pitch Green** (`pitch-green`): the live and go signal. Primary buttons, the header rule, the active-tab indicator, "En juego" state dots, points gained, upward movement arrows, focused field borders, checked boxes, text selection. Its hover step is `pitch-green-hover`. Text on green is always `green-ink`, never white.

### Secondary
- **Trophy Gold** (`trophy-gold`): first place and the sealed record. The leader's position chip and points, the champion banner when a league closes, finishing-position numbers in sealed tables and the history log, the "Registrada" lock state, the seal warning outline, adjustment values, the export button, the demo banner, and the focus ring. Text on gold is `ground`.

### Tertiary
- **Alert Red** (`alert-red`): only for a drop in position, negative adjustments, validation errors, an invalid table plan outline, and the error toast. Never a button fill. Text on the red toast is **Red Ink** (`red-ink`).

### Neutral
- **Broadcast Night** (`ground`): page background, the theme colour, text on gold.
- **Deep Night** (`ground-deep`): tab bar, desktop top bar, input wells, order-pick slots, the seal box.
- **Panel** (`panel`): fixtures, standings, lists, the sheet body.
- **Panel Lift** (`panel-2`): panel headers, table headers, quiet buttons, the plan summary, sheet header; also the fill for every disabled filled button.
- **Panel Peak** (`panel-3`): quiet-button hover and the scrollbar thumb.
- **Hairline** (`line`) and **Strong Hairline** (`line-strong`): row dividers, and the outline of secondary buttons, fields and unchecked boxes.
- **Ink** (`ink`), **Soft Ink** (`ink-2`), **Muted** (`muted`): primary text, secondary figures and body copy, labels and metadata. **Disabled Ink** (`disabled-ink`) for disabled button and day-type option text, and placeholders.
- **Backdrop** (`backdrop`): deep navy at 72% behind the modal sheet; the only scrim in the system.

### Named Rules
**The One Meaning Rule.** Green is live or go, gold is first or sealed, red is a drop or a danger. A colour never borrows another's meaning, and none of them is used as plain decoration.

**The Ink-On-Signal Rule.** Text on green is `green-ink`; text on gold is `ground`; text on red is `red-ink`. White never sits on a signal fill.

## Typography

**Display Font:** Barlow Condensed 700 (with Barlow, system-ui)
**Body Font:** Barlow 400 / 700 (with system-ui, -apple-system, Segoe UI)
**Export Display Font:** Cinzel 600-900 (variable, with Georgia), only inside the exported standings image.

**Character:** A sports-graphics pairing. The condensed face does the shouting (scores, positions, controls) in uppercase; the regular face carries names so a player can find themselves quickly. Both are self-hosted woff2, Latin and Latin Extended subsets.

### Hierarchy
- **Display** (700, clamp(30px, 8.4vw, 44px), 1, uppercase): the matchday title "Fecha N · Ronda M" in the header band. The export image scales the same role to 96px.
- **Headline** (700, 26px, 1, uppercase): sheet titles, empty-state titles, and the champion's name in the champion banner.
- **Title** (700, 18px, 1, uppercase, 0.03em): fixture headers ("Mesa 2"), day-type option names, and the backup panel title.
- **Body** (400, 16px, 1.4): player names, sentences, fields. Leader and table-winner names switch to 700. Empty-state copy caps at 46ch.
- **Body Compact** (400, 15px, 1.4): the header subline, the table-plan summary, the seal warning, the adjustment preview and history finishing orders.
- **Body Small** (400, 14px, 1.4, usually muted): hints, errors, legends, roster metadata, day-type option descriptions, the backup note.
- **Label** (700, 13px, 0.1em, uppercase, muted): column headers and mobile tab labels.
- **Label Section** (700, 15px, 0.1em, uppercase, muted): section titles and history date headers; desktop tab labels use the same 15px.
- **Label State** (700, 14px, 0.08em, uppercase): fixture state ("En juego", "Registrada"), field labels and the demo banner.
- **Numeral** (700, 18px; points 21px; tabular): every position, count and score. Order-pick slots go to 22px, stepper values to 26px.
- **Button** (700, 18px, 0.05em, uppercase): every button. Compact tool buttons drop to 15px.

### Named Rules
**The Condensed-Numbers Rule.** Every figure the players compare (position, points, tables played, wins, deltas) is set in Barlow Condensed 700 with tabular numerals. Names are never condensed.

**The Uppercase-Controls Rule.** Headings, labels, tabs and buttons are uppercase condensed; sentences and names are sentence case in Barlow.

## Layout

Mobile-first single column with a 16px side gutter. Panels stack with 10px gaps; panel interiors use 14px horizontal padding; section titles open with 22px above and 10px below. Rows hold a 42 to 52px minimum height and every tap target is at least 44px.

On mobile the chrome is fixed at the bottom: a 64px tab bar (Ronda, Tabla, Jugadores, Historial) and above it a 76px action dock that fades into the ground. The main area pads its bottom by both heights plus the safe-area inset; views without a dock drop that padding.

At 960px and up the tab bar moves into a 64px deep-night top bar with the brand mark, the active tab gets the green rule beneath it instead of above, content centres at a 1180px max width, fixtures flow into an auto-fill grid of 260px minimum columns, and two-pane views split roughly 1.05 : 1. On desktop the next pending table's in-panel button becomes the green primary and the mobile-only dock is hidden; docks that remain (open a date, next round, export) sit bottom-left at a 280px minimum width.

Standings columns abbreviate below 600px. The modal sheet is a bottom sheet up to 560px wide on mobile and a centred dialog on desktop.

## Elevation & Depth

Depth is tonal, not shadowed. Surfaces step up from `ground-deep` to `ground` to `panel` to `panel-2` to `panel-3`; a header is always one step lighter than its body. Outlines are inset box-shadows of 1 to 2px, never drop shadows. Real shadows exist only on the two surfaces that float over everything.

### Shadow Vocabulary
- **Sheet lift** (`box-shadow: 0 -12px 40px rgba(0, 0, 0, 0.45)`): the modal sheet, over a `rgba(4, 10, 24, 0.72)` backdrop.
- **Toast lift** (`box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35)`): the inverted white toast.

### Named Rules
**The Tonal-Step Rule.** To lift a surface, move it one navy step lighter. A drop shadow is reserved for something that floats above the page.

## Shapes

One gentle radius (8px) for panels, buttons, fields, day-type options, the champion banner and toasts; 6px for checkboxes, order slots and the leader chip; 14px for the top corners of the sheet; 4px only on the focus outline. Inside a panel everything is square-ruled: rows meet edge to edge with 1px hairlines and the panel clips them with `overflow: hidden`. Rules are flat bars: 3px green under headers and under the active tab, never rounded. Icons are hand-drawn 24px line icons, 2px stroke with round caps and joins (including the minus, plus and trophy); movement arrows are small solid triangles. Controls never use text glyphs as icons.

## Components

### Buttons
Heavy, uppercase and certain: a broadcast control, not a web link.
- **Shape:** gently curved (8px), 48px minimum height, 18px side padding, condensed uppercase 18px.
- **Primary:** pitch green with green-ink text. Hover goes to `pitch-green-hover`. Use for the one next action on the screen.
- **Gold:** trophy gold with ground text, only for exporting the standings image.
- **Quiet:** panel-lift fill with white text; hover to panel-peak. In-panel actions and tool rows. On desktop, the next pending table's quiet button is promoted to the primary green.
- **Secondary:** transparent with a 2px strong-hairline inset; hover brightens the inset to soft ink. Cancel, back, undo, backup.
- **Disabled:** filled variants (primary, gold, quiet) become a panel-lift fill (`panel-2`) with disabled ink at full opacity; secondary keeps its outline at hairline strength with disabled ink. Never lowered opacity.
- **Press:** scale to 0.97 over 120ms with the ease-out curve. Hover styles apply only on hover-capable pointers.
- **Focus:** 3px gold outline, 2px offset, 4px radius, everywhere in the app.

### Fixture panels (mesas)
The signature unit of the Ronda view. A panel with a lifted header ("MESA 3" plus a state), then one hairline-ruled seat row per player: number, name, points. "En juego" shows a green dot; "Registrada" shows a gold lock, gold finishing numbers, a bold winner and green points. A pending fixture ends in a full-width action button.

### Standings table (Tabla de la jornada)
The broadcast table. Panel with a panel-lift header row of muted uppercase labels; 44px rows ruled by hairlines; position, movement arrow, name, figures, points. The leader's position sits in a filled trophy-gold chip (inset 8px by 6px inside the cell, 6px radius) with a navy `ground` numeral; the leader's points are gold and the name is bold. The row itself keeps the panel fill: no tint, no side bar. A full tie (same points and wins) shares the rank, so tied leaders each carry a gold chip. Absent players' rows go muted. Movement arrows compare against the same table's previous state (league or casual day): green up, red down, a faint muted marker for no change.

### Mode switch (Liga | Casual)
Always visible at the top: in the header bar on desktop, above the title on mobile. A deep-night track (8px radius, 4px padding, hairline inset) holding two 40px segments in condensed uppercase 16px. The checked segment fills pitch green with green-ink text. A segment whose mode has a day open carries an 8px trophy-gold dot (navy on the checked segment). Switching changes the whole app context: Ronda, Tabla and Historial show only league or only casual data.

### Leave and cancel
- **Leave day:** a secondary-sized quiet button with the exit icon under the fixtures. It opens a sheet with two **choice cards** (deep-night, 2px strong-hairline inset, green inset on hover): "Pausar" and "Cerrar ahora", each with a condensed 20px name and a 15px explanation.
- **Danger zone:** on the new-date screen of an active league, a hairline-outlined block with the league name, a 14px muted note and a secondary "Cancelar liga" button.
- **Cancel sheet:** archive or delete as radio cards (the day-type card style). Delete shows a **warning box** (the seal box with a red inset and a red icon), a typed "BORRAR" confirmation, and a **danger button**: red fill with #2a0608 text.
- **League ended notice:** panel block with a 2px inset, gold for finished, red for cancelled; a 20px condensed title and the champion or the cancel reason.

### Account and access
With Firebase on, visitors see the app read-only: no record, seat, close, adjust or add actions, and an empty Ronda says no day is in play with a link to the table. A secondary **Entrar** button (40px) sits right of the mode switch and opens a sheet with nick and password fields. A signed-in organizer sees a 40px round **account button** (panel-lift, strong-hairline inset, the nick initial in condensed 18px) that opens a sheet with the organizers list (the owner adds one with nick and password, or removes one) and sign-out. The first-run **gate screen** (header band without mode switch or tabs) asks for the owner's nick and password.

### Day-type selector
Two side-by-side radio cards in a two-column grid with an 8px gap: "Día de liga" and "Día casual". Each card is a panel with a 2px hairline inset, a condensed uppercase 18px name and a 14px muted description, at least 64px tall. Checked: panel-lift fill, 2px green inset ring, green name. Disabled (a finished league): disabled ink for name and description at full opacity. The **compact** variant (the Liga / Día casual toggle on Tabla) drops the description, centres the name and shrinks to 48px.

### Stepper
A three-column control: 56px quiet button with the SVG minus, a 52px value well in the field style with a 26px condensed numeral, and a 56px quiet button with the SVG plus. Used for point adjustments, the number of dates on the new-league screen (capped at 280px wide there), and the extend-league sheet, which can only raise the count.

### Champion banner
Shown on the league table once the league is finished. A trophy-gold block (8px radius, 16px padding) with navy text: a 34px trophy line icon beside the champion's name in 26px condensed uppercase. Tied champions are joined with a middle dot.

### Bottom sheet
Panel body with a sticky panel-lift header closed by the 3px green rule, a 44px close button, and a sticky footer of buttons. Enters by rising 40px and fading in over 320ms.

### Finishing-order picker
Full-width 58px rows on deep night with a 2px hairline inset. Tapping assigns the next place: the row gains a green inset, its 36px slot fills gold with the place number, and the points gained show in green. The seal step adds a deep-night box outlined in gold with a lock, stating the result becomes permanent.

### Inputs / Fields
- **Style:** deep-night well, 2px strong-hairline border, 8px radius, 48px height, 16px text.
- **Focus:** border turns pitch green; no glow.
- **Error:** red helper text below; an invalid plan summary gets a 2px red inset.
- **Checkboxes:** 26px, 6px radius, hairline inset; checked fills green with a green-ink tick.

### Navigation
Mobile: fixed deep-night bar of four equal tabs, 24px icon over a 13px uppercase label, muted at rest; the active tab turns white with a green icon and a 3px green rule on its top edge. Desktop: inline tabs in the top bar, icon beside label at 15px, green rule on the bottom edge.

### Header band
The matchday title over a horizontal gradient from panel-lift into the ground, closed by the 3px green rule, with a muted line of players, tables and recorded count beneath.

### Exported standings image
The one surface that leaves the broadcast world. It follows the league's own poster style: a 1080px-wide PNG (1350px minimum, taller when rows overflow) on a near-black ground with ember-red corner glows and scattered embers, framed in grey stone with a thin glowing red inner line and red diamond studs. Everything engraved is Cinzel (warm off-white gradient, soft red glow).

- **Title plate:** chamfered stone plate with "LIGA COMMANDER" and the edition line (league name, "· final" or "· cancelada", or "Día casual"). Under it one Barlow line with the date, league progress and day.
- **Podium (top 3):** three cards, 1st in the centre and taller, 2nd left, 3rd right. Each card shows the commander's art crop (Scryfall) unshaded in its upper part, fading into a dark text band at the bottom, with a metal frame and a round medal on the top edge in the place's tier: gold (`trophy-gold`), silver (`podium-silver`), bronze (`podium-bronze`). A tie shares the tier colour. Text, bottom-up: card name and artist credit (italic Barlow), tables won, points (large Cinzel in the tier colour + "PTS"), player name. Without a commander the card shows a tier-coloured glow instead of art.
- **Table (4th onward):** stone-framed, columns PUESTO · JUGADOR · PUNTOS · PARTIDAS GANADAS, alternating near-black rows, Cinzel numerals and names.
- **Footer plate:** optional text chosen when exporting (e.g. "Premiación a Top 4").
- Demo data is labelled in gold, bottom right.

The organizer types each podium player's commander before exporting; names autocomplete from Scryfall and are remembered on that device.

### Motion
One authored move: after a result is sealed, standings rows slide from their old rank to the new one with a FLIP transform and a brief green wash that fades out (320ms, `cubic-bezier(0.16, 1, 0.3, 1)`). Everything else is short state feedback (120 to 300ms). Reduced motion turns all of it off.

## Do's and Don'ts

### Do:
- **Do** set every compared figure in Barlow Condensed 700 with tabular numerals.
- **Do** close header bands and sheet headers with the 3px pitch-green rule.
- **Do** mark the leader with a filled trophy-gold position chip carrying a navy numeral, plus gold points and a bold name.
- **Do** lift surfaces by stepping one navy tone lighter (ground, panel, panel-2, panel-3).
- **Do** keep exactly one green primary action visible per state; on mobile pin it in the dock above the tabs.
- **Do** show disabled filled buttons as panel-lift with disabled ink.
- **Do** mark a selected option with a 2px green inset ring and a green label, never with a filled green card.
- **Do** use the 3px gold focus ring with a 2px offset on every interactive element.
- **Do** credit the card name and artist on every podium card that uses commander art.

### Don't:
- **Don't** use white cards, a blue primary button or a plain unruled ranking list.
- **Don't** put white text on green or gold; use `green-ink` on green and `ground` on gold.
- **Don't** use red as a button fill or for anything other than a drop, a negative value or a danger warning.
- **Don't** mark the leader with a side bar, stripe or row tint; the chip and gold points carry first place.
- **Don't** dim disabled buttons with opacity.
- **Don't** add drop shadows to panels; shadows belong only to the sheet and the toast.
- **Don't** set player names in the condensed face or in uppercase.
