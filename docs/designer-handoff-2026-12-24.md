# Designer handoff: one game table

Audited 2026-12-24 on PR 130, which includes PR 129. Neither was on schness.com at the time.

Schness is a chess-like game on a 4x4 board. You place your king, then move pieces or drop them from a reserve. In Double time, the default game, you take two actions a turn and keep what you capture. Six pages: home, match, bot arena, variants, puzzles, library.

**The board is good. What surrounds it was built page by page, so the same game is laid out five ways, and on common screens the pieces you need are out of sight.**

## Your task

Design one game table and use it on every page. Fix the seven P1 findings first: they get in the way of play. Design and prototype only: no rule, bot or production code changes.

Preview with the latest changes: https://deploy-preview-130--schness.netlify.app  
Code: https://github.com/KakkoiDev/schness

## Read first

- DECISIONS.md: the constraints and why each exists
- design/README.md: where mockups go, and how they load the real stylesheets
- docs/designer-handoff-refresh.md: the November brief, now partly done
- styles.css and ui.css: tokens and components
- src/board-ui.js and src/carry.js: the shared board, and the piece under the cursor

## Findings

P1 gets in the way of play. P2 confuses or slows. P3 is polish.

### 1. In an online match, your own reserve is off the screen (P1)

- **Seen:** At 1440x900 the board ends at y=882 and your reserve starts at y=915. At 390x844 the reserve starts at y=845. The same happened at every size tried: 1024x768, 768x1024, 844x390 and 360x640. The pieces you can drop start hidden.
- **Why it matters:** Dropping from the reserve is half the game. Every drop needs a scroll, and a drag from a hidden tray is impossible.
- **Direction:** Size the match board from the window height, as the arena already does. Turn line, both reserves and the board are one unit that always fits.
- **Done when:** Both reserves and the whole board are visible with no scroll at 1440x900, 1280x720, 1024x768, 768x1024, 412x839 and 390x844, during a connected match.

### 2. On a phone, other things sit between the board and your reserve (P1)

- **Seen:** In a bot match a Training box and the turn text fill the 206px between the board (ends y=538) and your reserve (y=744). Online, the turn text and a floating Chat button fill the gap, and the Chat button nearly touches the reserve.
- **Why it matters:** The thumb travels past unrelated controls on every drop. Chat is easy to hit by mistake.
- **Direction:** Reserve touches the board. Turn line goes above it. Training, chat and rules go below the player strip or behind one button.
- **Done when:** Nothing but the player's own strip sits between the board and the reserve on any phone width.

### 3. Puzzles do not fit a laptop (P1)

- **Seen:** At 1280x720 the puzzle board runs from y=288 to y=872. The bottom rank and your reserve are below the window. A 56px title and an eyebrow take the space above.
- **Why it matters:** You cannot solve a mate you cannot see.
- **Direction:** Same bounded board as finding 1. The task line ("Black to move, mate in 2") becomes the title; drop the poster headline.
- **Done when:** Board, both reserves and the task are visible at 1280x720.

### 4. In dark mode, Black's reserve almost disappears (P1)

- **Seen:** Black pieces are pure black on the tray colour #18211C: contrast 1.27 to 1. Only thin inner lines show. The knight is the worst.
- **Why it matters:** You cannot read what your opponent can drop. axe does not check images, so the audit suite passes.
- **Direction:** Give reserve tiles a board-coloured ground in both themes, or give dark-theme pieces an outer light outline. The board already solves this; the tray does not.
- **Done when:** Piece silhouette against its tile is at least 3 to 1 in both themes, and a test measures it.

### 5. The result card covers the checkmate (P1)

- **Seen:** At checkmate the card lands on the board and the board is dimmed. In the captured game, the loser's mated king is behind the card on a laptop and on a phone. The square marked "Checkmate" is the best-designed moment on the board, and it is hidden. The arena already does better: it writes the result above an undimmed board.
- **Why it matters:** The mating position is the thing people want to look at, and it is hidden at that moment.
- **Direction:** Put the result where the turn line lives, or beside the board. Keep the board undimmed. Play again stays the one primary.
- **Done when:** The full final position is visible while the result and its actions are on screen, on desktop and phone.

### 6. Two actions a turn is the main rule, and the screen barely shows it (P1)

- **Seen:** The only sign is a small line: "First of two actions" or "Last action this turn". On White's first turn it says "Last action" although nothing has been done yet.
- **Why it matters:** New players will think the game skipped or stole a turn. The site's owner already reported one Double time rule as a bug.
- **Direction:** Design a visible action counter, such as two pips by the turn line that empty as you act. Show why a turn ended early: check ends it. Show captures joining the capturer's reserve.
- **Done when:** A first-time player can say how many actions remain without reading a sentence.

### 7. On a phone, a draw or take-back offer is invisible (P1)

- **Seen:** The offer is only written inside the chat panel, which starts closed on a phone. The Chat button keeps saying "Chat", with no count, and no message appears. Checked by sending a real draw offer between two tabs. On a 1440x900 laptop the Accept button is at y=1159, also below the window.
- **Why it matters:** The sender waits for an answer and the receiver does not know there is a question.
- **Direction:** Show offers where the turn line lives, with Accept and Decline beside the text. Keep a record in chat. Count offers on the Chat button.
- **Done when:** An offer and both answers are visible without opening or scrolling anything, on every size.

### 8. Five boards, five layouts (P2)

- **Seen:** Home, arena, match, puzzles and replay each place names, reserves, turn text and controls differently. Reserve labels vary: "Your reserve", "White reserve", "Your reserve · tap to deploy", "Their reserve · 1". The arena shows the variant's rules in the rail; the match shows them in a card.
- **Why it matters:** Skills learned on one screen do not carry to the next. This is why findings 1 to 5 were fixed on one page and not on others.
- **Direction:** Design one game table: opponent strip, board, own strip, turn line, one slot for actions. Every page uses it.
- **Done when:** One spec for the table, with a list of what each page adds to it.

### 9. Two different bot games (P2)

- **Seen:** Bots live in the arena and also in the match page (game.html, bot mode). They have different layouts and different default levels: Level 3 in the arena, Deep in the match page. Waiting for a friend in Classic opens the second one.
- **Why it matters:** Same action, different place, very different difficulty.
- **Direction:** Pick one screen for playing a bot. Recommendation: one match screen for bot and online, and make the arena the analysis bench: watch bots, edit, branch.
- **Done when:** Every "Play the bot" on the site opens the same screen at the same default level.

### 10. Home offers the same places twice (P2)

- **Seen:** The board is already a game against the level 3 bot. The strongest card beside it says "Play the bot: carry this board into the Bot arena". Six cards then repeat all five nav items, and Rules can be opened from three places.
- **Why it matters:** A new player cannot tell whether they are already playing, or what the black card would change.
- **Direction:** Make the board the clear start, and say who you play and at what level beside it. Then two choices: play a friend, choose a variant. Study links become quieter.
- **Done when:** A newcomer names the difference between the board and each card on first look.

### 11. The same rules paragraph appears on five screens (P2)

- **Seen:** The full Double time text, about 60 words, is in the arena, variants, online setup, waiting and the match. In the arena it also ends with "Experimental rules.", on the site's default game.
- **Why it matters:** Repeated walls of text get skipped, so the one rule that matters is missed. "Experimental" undercuts the main game.
- **Direction:** Three facts with small board pictures: two actions, check ends your turn, you keep captures. Full text behind Rules.
- **Done when:** No paragraph over 25 words beside a board. The default game is not called experimental.

### 12. Variants explains statistics before games (P2)

- **Seen:** The page opens with how the bots were measured. Then come cards with the same shape, each with a black primary button. Nothing marks Double time as the default. There are no pictures.
- **Why it matters:** Every card has equal weight, so nothing helps you choose. Rules like Turncoat are hard to picture from words.
- **Direction:** Lead with one featured game. Give each variant a 4x4 before-and-after picture. Move the measuring note to the foot, and show results in words, such as "even" or "favours White".
- **Done when:** Someone can pick a variant from pictures and names alone.

### 13. The library reads like a dataset (P2)

- **Seen:** On a phone the first game card starts at about y=776 of 844, after four statistics and five filters. The page is 7,609px long. Labels include "Original records" and "Average plies". Many cards differ only by number.
- **Why it matters:** A player wants an interesting game, not an archive count.
- **Direction:** Lead with a few picked games: shortest, longest, best comeback. Fold filters into one row. Move the statistics to the foot.
- **Done when:** A game can be opened from the first phone screen without scrolling.

### 14. Replay opens on an empty board and has its own controls (P2)

- **Seen:** Opening a finished game shows no pieces. Controls are five word buttons, while the arena uses icons. Moves are one centred column, one per line; the arena pairs them. On a phone the move list is below the fold.
- **Why it matters:** The first impression of a recorded game is nothing. Two control sets for one job.
- **Direction:** Open on the final position or start playing at once. One transport and one move list shared by arena, match and replay.
- **Done when:** Replay, arena and match use the same transport and move list components.

### 15. The rules lesson says everything twice (P2)

- **Seen:** On desktop, rule 1 is printed on the left, then again beside the practice board. On a phone the two paragraphs stack. Lesson 1 is square names, which no one needs to start. Skip, Start playing and the close button all just close the dialog.
- **Why it matters:** The lesson spends its first minute on the least useful fact.
- **Direction:** One board, one sentence, one action per step. Order: place kings, drop, move, two actions, capture and keep. Coordinates go last or go away.
- **Done when:** Each step has one instruction, and the player acts within five seconds.

### 16. The arena shows every tool at once (P2)

- **Seen:** 36 visible controls while playing. "Pause the bots" is offered while a person plays. Copy, Download, Edit and Branch have the same weight. Hints sit last, folded.
- **Why it matters:** Playing and analysing are different jobs sharing one rail.
- **Direction:** Show play controls while playing. Reveal analysis tools on review or when the game ends. Keep Hint within reach during play.
- **Done when:** At most eight visible controls during a live arena game, not counting nav, board and reserves.

### 17. The waiting screen puts the rules before the link (P2)

- **Seen:** The invitation link starts at y=428 of 900, under a rules paragraph. The dots and "Listening for a second player" are on different lines. On a 390x844 phone, Cancel is at the bottom edge.
- **Why it matters:** The one job here is sending the link.
- **Direction:** Link, Copy, then QR code. Rules below or folded. One status line.
- **Done when:** The link and Copy are the first things under the title at every width.

### 18. Puzzle controls look like answers (P2)

- **Seen:** On a phone, a fixed bar covers the feedback line and the settings. Next is the strongest button before you have tried. The filters Mate 1, 2 and 3 are solid black, like Next. The prompt says "mate in 2 actions", the filter says "Mate 2". On a 360x640 phone the bar covers the bottom rank of the board.
- **Why it matters:** Skipping looks like the main action, and filters look like buttons to press.
- **Direction:** Before solving: Hint is primary, Skip is quiet. After solving: Next is primary. Filters use a selected state that is not the primary style.
- **Done when:** The primary button changes with the state, and feedback is never covered.

### 19. A lost connection pushes the game away (P2)

- **Seen:** When the opponent drops, a large card opens above the board and moves it down: on a 1440x900 laptop the board then runs from y=573 to y=1165. The same words also appear in the turn box. After a reload, "Rejoining your match" shows the invitation link, a QR code, the full rules and "Listening for a second player", as if nothing had started.
- **Why it matters:** The position, which is the reason to wait, leaves the screen. The rejoin page looks like a new invitation.
- **Direction:** Keep the board still. Put the countdown, Keep waiting and Claim the win in the turn line. On rejoin, show the saved board, greyed, with one status line.
- **Done when:** The board does not move when the connection drops, and the rejoin screen shows the saved position.

### 20. Small, sideways and tablet screens are left over (P2)

- **Seen:** At 360x640 the arena's reserve starts at y=724, and "Library" is cut in the nav. On a phone held sideways only the match page adapts; home, arena and puzzles show part of a board. Between about 780 and 880px wide the header breaks into two rows on home and match. On a 768x1024 tablet, your reserve in a bot match is at y=1078.
- **Why it matters:** These are ordinary devices: a small phone, a phone on its side, an upright tablet.
- **Direction:** Design the table for three shapes: tall, wide and short, and nearly square. Sideways, both reserves go beside the board.
- **Done when:** Board and both reserves fit at 360x640, 844x390, 768x1024 and 1024x768. The header is one row from 700px up.

### 21. The chat and video panel is an afterthought (P2)

- **Seen:** On a laptop it sits under the move list, below the window. Turning the camera on breaks its heading into one word per line and pushes a button past the panel edge. Its grey time separators fail the contrast check, the only automatic failure found. New messages scroll an unanswered offer out of view.
- **Why it matters:** Talking to a friend is half of why people play a friend. Here it takes a scroll away from the board.
- **Direction:** Give talk a fixed place beside the board on wide screens and a sheet on phones, with the last line always visible.
- **Done when:** The latest message is visible beside the board on a laptop. The panel holds together with camera, microphone and offers all on.

### 22. When a bot fails, the way out is unclear (P2)

- **Seen:** In the arena the status reads "AI error: the bot could not start" with no button. At home it reads "The bot hit an error. Start again to retry." in small text, while the squares still show markers that do nothing.
- **Why it matters:** The player sees a board that looks ready and does not respond.
- **Direction:** One failure pattern everywhere: what happened, one Try again button, no live markers.
- **Done when:** Each failure has a visible Try again next to its message, and the board looks inactive.

### 23. The page frame jumps between pages (P3)

- **Seen:** At 1440px the logo's left edge is at 160, 208, 224, 240 or 248 depending on the page. The main title is 24, 48, 56 or 64px.
- **Why it matters:** Moving through the nav shifts the whole site sideways. It reads as separate sites.
- **Direction:** One header width on every page. One page-title size, one compact size for screens with a board.
- **Done when:** The logo and nav keep the same x position on all six pages.

### 24. 33 text sizes (P3)

- **Seen:** 33 different computed sizes across the captured screens, from 8.8px to 64px. 8.8px is the coordinate label on a phone, 10px is used in match labels. Capital-letter spacing leaks into the values of the arena and library menus ("D o u b l e  t i m e"), but not in the online setup.
- **Why it matters:** No steady hierarchy, and labels too small to read.
- **Direction:** A scale of six or seven sizes, minimum 12px. Fewer spaced capitals: sentence case labels.
- **Done when:** Computed sizes on all pages come from the scale, and a test checks it.

### 25. Boxes inside boxes, and pale controls (P3)

- **Seen:** Cards, tiles, inputs and buttons all have the same thin line. 164 bordered elements on Variants, 127 in the Library. The line is only 1.3 to 1 against the page and 1.44 to 1 against a card.
- **Why it matters:** Everything is outlined, so nothing stands out. The controls that need an edge have a weak one.
- **Direction:** Drop borders where spacing or a ground colour already groups things. Give inputs and tiles that act a stronger edge.
- **Done when:** Every remaining border has a stated job. Form controls reach 3 to 1.

### 26. Small breaks (P3)

- **Seen:** Position editor: "Erase" wraps as "Eras / e". Online match: the connection strip sits 12px left of the board. On a phone the connection is stated twice, in a card and a strip. In a bot match the last move is told three times: a bubble, the list and "Last:". The "x2" count on a reserve piece hangs off the corner of its tile. The sound dialog explains itself with "Reduced motion is about motion, so it does not decide this", and has five switches but no single on or off.
- **Why it matters:** Each is minor. Together they look unfinished.
- **Direction:** Fix in the shared table and shared button specs.
- **Done when:** None of these remains.

## Keep

- Landing on a playable board, with no sign-up.
- The board itself: colours, piece drawings, square states, the crimson checkmate square.
- Refused drops are striped and explained in Classic and Double time.
- Pressing a piece shows its moves at once, and the piece follows the mouse.
- Accessibility: one automatic failure (chat separators) across the 88 page states checked with axe.
- No sideways page scroll at 390px, in English or Japanese.
- English and Japanese are treated as one product.
- One accent colour, ember, also used for focus.

## Limits

- Static HTML, CSS and native modules. No framework, build step, web font or outside asset: the security policy blocks them.
- Double time is the game a newcomer meets. Classic is one variant among the others and is not named on the front page. This is decided.
- Rules and bots are fixed. Do not design unshipped mechanics.
- Existing tokens: three corner radii, two elevations, two weights (400 and 640), four button roles. A new token needs a name and a reason.
- Text contrast 4.5 to 1 in both themes. Touch targets 44px on phones. Colour never the only signal.
- Destinations are links. The board is one keyboard tab stop. Motion stops under reduced motion.
- The rules dialog never opens by itself. A live match never opens with a microphone on.
- Five nav items is the most that fits a phone.
- Design with the longer of the two languages.

## Deliver

1. Your verdict on each finding: agree, change priority or reject, with a reason. Add what is missing.
2. One spec for the shared game table, at 1440x900, 1280x720, 768x1024, 390x844, 844x390 and 360x640.
3. Screens built on it: home, bot match, online match, puzzle, replay, result. Light and dark.
4. Screens for variants, library, rules and waiting.
5. The Double time turn: 2 actions left, 1 left, ended by check, capture joining a reserve.
6. States: selected piece under the cursor, king placement, refused drop, thinking, check, checkmate for winner and loser, resigned, draw offered, take-back asked, clocks running low, disconnected, rejoining, link expired, offline, bot failed, empty.
7. A type scale, spacing rules and a border policy, written as token changes to styles.css.
8. New copy in English and Japanese.
9. An order of work in small steps, each one shippable alone.

## Questions for the owner

1. Should there be one screen for playing a bot, with the arena kept for analysis? This brief recommends yes.
2. Is the library for players or for research? This brief assumes players.
3. Which bot level should a newcomer meet first? Today it is Level 3, or Deep on the match page.

## Not known

- No person outside the project has been watched using the site. Every "why" above is a judgement, not a measured result.
- No real phone. Phone sizes are Chromium at a phone window size.
- Online play was captured between two tabs of one browser, not over the internet.
- Clocks were seen, but low-time and flag screens were not captured with real times.
- A blocked camera or microphone and the install prompt were not captured.
- Screens in dark mode and Japanese were sampled, not captured in every state.

Mockups go in `design/screens/`. They load the real `styles.css` and `ui.css`; mark anything new `PROPOSED`.
