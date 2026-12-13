# Decisions

Choices made while building Bolpen, with the reason for each.

## Repository and build

- **One `package.json` at the root, no workspaces.** `shared/`, `server/` and `web/` are folders in one TypeScript project. One lockfile, one `npm ci` in Docker, one test runner.
- **The server is bundled with esbuild** into `dist/server/index.mjs`, with npm packages kept external. The runtime image only keeps `express` and `@noble/ed25519` (`npm prune --omit=dev`); every browser library is a dev dependency because Vite bundles it.
- **The web app is built by Vite into `dist/web`** and served by Express on the same port (3000). Every non-API path falls back to `index.html`.
- **The maths parser is generated at build time** (`npm run gen`, Peggy) and not committed. `build`, `test` and `typecheck` generate it first.
- **Latest stable library versions** (Vite 8, Vitest 5, Preact 11, TypeScript 6, Express 5). The lockfile includes the Linux glibc and musl native binaries, so `npm ci` works in `node:22-alpine`.
- **Heavy libraries load on demand.** JSXGraph, math.js and Mermaid are only fetched when a diagram appears, so the exam screen starts fast.
- **JSXGraph's stylesheet is not exported by the package**, so the few rules Bolpen needs are in `styles.css`.

## Speech

- **The on-device check never runs by itself.** In some Chromium builds, `SpeechRecognition.available({ processLocally: true })` crashes the tab (found by CI on Linux and reproduced on Windows). Bolpen only calls it when someone clicks "Check for on-device speech" on the start screen, before the exam, and remembers the answer.
- **Each Chrome final result is one utterance**, logged before it is interpreted.
- **Bolpen stops listening while it speaks** (abort, then restart after a 300 ms tail) and also ignores any result that arrives in that window. Belt and braces against transcribing itself.
- **One microphone stream**: recognition gets the track through `start(track)` where supported. Older Chrome ignores the argument and opens the mic itself, which desktop Chrome allows alongside our capture.
- **Audio per utterance** is cut from an AudioWorklet ring buffer, 350 ms after the final result arrives, so the 300 ms tail is already captured.
- **Typed lines** are exact, so they never carry uncertain words. They are logged as `typed_input` (not `utterance`) and counted on the cover sheet.
- **No text merge window any more** (see Editing and speed). Calibration still measures the speaking pace and records it in the profile.
- **Variables are lower case.** Chrome capitalises the first word of a result, which would turn the same `x` into `X` at random, so maths keeps every letter lower case. Proper nouns from the paper's `vocab:` (for example "Pythagoras") keep their capitals in text.

## Editing and speed

- **Editing follows Dragon, macOS Voice Control and Windows Voice Access**: a cursor moved with `move after/before X`, `go to sentence N`, `go to the end`; one-shot `insert X after Y`; `select X` then `delete that` / `replace that with Y` / `correct that`; and numbered labels when a phrase appears more than once. Editing commands only exist in text mode, so diagram commands such as `delete line AB` keep their meaning.
- **`delete that` with nothing selected means `scratch that`**, as in Dragon.
- **`correct X` offers only the speech engine's own alternative transcripts** (from the signed log), never guesses of ours.
- **If a target phrase is not found, nothing changes** and the chip says so. To write a sentence that looks like a command, start with `literally`.
- **Text appears immediately.** The 1-second merge window is gone: punctuation said on its own (`full stop`) attaches to the sentence instead, which was the main reason for merging. The calibrated pause value is still measured and recorded.
- **The audio clip is cut as soon as Chrome confirms the words.** Chrome only confirms after a short silence, so the speech is already captured; the old 350 ms wait added delay to every command.
- **Hesitation sounds (um, uh, hmm) are never written.** A human scribe would not write them; it is a fixed word list, and the original transcript stays in the log.
- **Text spoken inside a command keeps its capitals** (`replace that with Earth`), while the capital Chrome adds to the first word of a new result is still undone.

## Interpreter

- **Order:** exact commands, then the cheating-request detector, then fuzzy commands, then content. Without this order, "write the answer" could be fuzzily read as "read the answer".
- **Fuzzy matching:** one-word commands must match exactly ("cause" never pauses); two-word commands allow a one-letter slip in words of four letters or more ("next questions"); phrases of three or more words allow one word of difference. Destructive commands (submit, clear) are exact only and always confirmed.
- **"literally …"** writes the rest as text, so a student can dictate the words "next question" or "full stop".
- **"change X to Y"** is a replace command, as the brief lists it. If X is not in the answer, nothing changes and the chip says so.
- **"new line"** in text mode starts a new paragraph without a gap; in maths mode it means "next step".
- **"submit exam"** opens the review screen first, then asks for "yes submit".
- **Hindi numbers in Latin script** ("ek", "do", "teen") are accepted where a number is expected.

## Maths

- **The lexer translates words to canonical tokens; the Peggy grammar only sees tokens.** Synonyms, Hindi words and Chrome's symbols live in one table; the grammar stays small.
- **"whole square" and "all over"** apply to everything since the start of the current side (or the last "equals"). This gives `(a+b)^2` and the quadratic formula as spoken.
- **"fraction A by B end fraction"** is rewritten by the lexer into invisible groups, so the grammar stays a simple PEG.
- **"a by b" binds neighbouring atoms** ("2 a by b" is 2·a/b); use "all over" or "fraction … end fraction" for bigger fractions.
- **Each utterance continues the current line until "next step".** Partial lines are kept, shown in amber with a hint, so "… under root b square minus 4 a c" can be finished by "end root all over 2 a". The "next step" flag lives in the answer, so undo restores it.
- **Chemistry is detected** by an arrow word (gives, yields, forms, produces, arrow, reversible arrow) and parsed with element symbols, subscripts and states.

## Diagrams

- **Grid references are intersections:** column A–J is x = 1–10, row 1–10 is y = 1–10, 1 unit = 1 cm.
- **With axes drawn, positions are coordinates** ("mark point 2 comma 0"); grid references are refused with a hint.
- **Constructions create helper points** (hidden) and name new visible points with the next free letter (M for a foot or midpoint, T and U for tangent points). The chip says which letter was used.
- **"angle ABC 60 degrees"** draws a dashed construction ray from B and places C on it; "line BC 6 centimetres along that ray" moves C to exactly 6 cm. The ray opens upward when possible.
- **Bolpen does not add length labels by itself.** The student says "label line AB 5 cm" if they want one, following the scribe rule "I can only draw exactly what you tell me". Angle arcs show their value because the student said it.
- **Symbols sit on wires** and turn vertical automatically on a vertical wire.
- **"arrow A to B"** is a flowchart arrow when A and B are flowchart boxes, otherwise a geometric arrow.
- **The answer sheet re-renders diagrams from the scene graph** with JSXGraph, instead of storing SVG snapshots. The scene is the signed source of truth.

## Trust layer

- **SHA-256 uses WebCrypto** in both the browser and Node 22, so the same `shared/` code hashes on both sides.
- **The server signs with Node `crypto` (Ed25519); verification uses `@noble/ed25519`** in both places, because browser support for Ed25519 in WebCrypto varies.
- **`chainHead` in the signed payload is the genesis hash.** The signature binds the session header, final hash, submission id and time.
- **The answers are bound through the `submit` event**, which records `answersHash`. The paper is bound through `header.paperHash`.
- **Plain files, no database.** Re-uploading the same session (same final hash) returns the existing submission.
- **The tamper test changes one character** in both the logged event and the visible answer, the way a forger would, so the chain breaks at that event.
- **If the upload fails**, the answers are still locked locally and the sheet offers "Try again".

## Calibration

- **Prompts are tested once in their natural language**; replaying through other English recognisers (en-US, en-GB) only happens when the browser takes an audio track. If a replay comes back empty where live speech had words, the browser ignored the track and replay is skipped.
- **The pause window comes from the speaking rate**: about 2.6 words a second gives 900 ms, slower speech gives up to 2500 ms.
- **Corrections are only learned** for words the maths grammar does not already understand, and only apply in maths mode and to commands.

## Testing and environment

- **Docker** was installed later on the build machine; `docker compose up` is checked locally and in CI (build, start, health check, main screen).
- **The end-to-end test reads its phrases from `docs/DEMO_SCRIPT.md`**, so the demo script and the test cannot drift apart. It can run in an installed Edge or Chrome (`PW_CHANNEL`) to avoid downloading a browser.

## Guided demo, science, labels and editing (after the first review)

- **The demo's main action is a guided tour**, because a reviewer has a few minutes and may have no microphone. Nine steps, each with the exact sentence to say and a **Show me** button that types it into the same pipeline as speech. "Try the demo exam on your own" and "See a finished answer sheet" are quiet links under it.
- **Show me is honest.** Its lines are logged as typed input with `via: "guide"`, and the answer sheet's cover summary says how many lines the guided demo played. The finished-sheet demo plays `docs/DEMO_SCRIPT.md` itself (the same lines as the end-to-end test), skipping only the read-aloud lines.
- **The sample exam is easy to say aloud, with one question of each kind**, in the style of a Class X board paper and written for this demo, not a real board paper: lightning and thunder, 2x + 6 = 14, a right-angled triangle, a multiple choice, average speed (with the calculator), saving water. Hard words and long formulas moved to a longer sample (Hindi, Pythagoras, the quadratic formula, a circuit, a graph, a construction), so a reviewer's first try works. 13 marks, 15 minutes plus 5 minutes of compensatory time (the 20-minutes-per-hour rule). An older demo paper saved in a browser is replaced automatically.
- **Science inside text is converted only when it is clearly maths**: a relation (=, ∝, ≈, <, >) with things on both sides, an explicit "to the power", a root, or "1 over λ". "a square has four sides" and "speed equals distance over time" stay words. Inside a sentence, common short English words (so, in, the…) are never read as variables.
- **Science in text is written in Unicode** (I ∝ 1/λ⁴, 10⁻⁹ m), not LaTeX, so sentences stay plain text that the voice editor can search and change. Maths mode keeps KaTeX.
- **Maths lines may mix words and maths.** A line is cut into the longest pieces the grammar accepts completely; the rest stays as said. A line with maths words (equals, plus, square…) that does not parse is still an error with a hint, so a mistake is never silently written as words.
- **Capital point names are kept** (AB, AC, ABC, "angle B"). A lone capital at the very start of a maths line is lower-cased, because Chrome capitalises the first word of every result.
- **Labels sit on what they name**, not at the end of a leader line: next to a point, beside the middle of a line, just outside a circle or oval, beside a symbol (outside the circuit when there is room), inside a polygon when the text fits. The side with the most free space wins; ties go in a fixed order, so the same drawing always gives the same layout. "write aorta at D4" puts the text exactly at D4.
- **Every shape is numbered per kind** (line 1, circle 2, oval 1, wire 3, resistor 2) at the moment it is drawn, and numbers are never reused, so "line 2" keeps meaning the same line after a delete. The numbers show only while drawing (and can be hidden); they are not part of the answer and never print.
- **"label all parts" writes each circuit or optics part's name next to it.** The names are the ones the student already chose when placing the parts, so this adds no content of Bolpen's own; it saves a student with limited speech or stamina several commands.
- **The grid can be 4 to 20 squares each way** (columns A–T). It cannot shrink under something already drawn. "A22" is still read as "A2 to" because no grid has 22 rows; "A11" is a real square on a big grid.
- **New shapes are exact**: ovals by their box or centre and size, squares and rectangles by corner and size, regular polygons by side or radius, arcs by angles, semicircles with their diameter, dashed lines, and "mark angle ABC" measures an angle that already exists.
- **Editing picks the nearest match.** "delete X" (and select, replace, correct, insert, move) uses the match right next to the cursor, then the nearest one in the cursor's sentence, then the only one anywhere. Only when it is still unclear does Bolpen ask "Which one?" with numbers. With no cursor, "here" is the end of the answer.
- **"delete that" with nothing selected removes only the word before the cursor**, never the whole last utterance ("scratch that" does that, on purpose).
- **Editing commands are a small word grammar** (verb, target, words), not one large regular expression. Verbs that also start ordinary sentences ("add", "put", "remove", "go", "change") are commands only in short utterances without spoken punctuation, so "Add dilute acid before heating the mixture, full stop" stays dictation.
- **Single common words are never commands** ("next", "back", "stop", "continue"), because a student who pauses after one word would otherwise jump away. "next question", "move on", "hold on", "carry on" are commands.
- **The colour scheme is one deep teal** (#0E6E6B, 6:1 on white) on warm paper, chosen to be calm and clearly different from the amber used for unsure words and the red used for errors. Live words being heard are shown in teal on a light teal tint, not as faded grey text; maths sits on the paper with a thin teal rule instead of a grey box.
- **A local test server's data folder was committed once by mistake** (a throwaway signing key that signs nothing real) and removed in the next commit; the folder is now ignored. The owner chose to leave the history as it is.

## Overnight polish (branch `optimize`)

- **The longest phrase wins** in the diagram grammar ("line segment" over "line", "with corners at" over "with corners"), so word order in natural phrasing matters less.
- **Fuzzy command matching must agree on the first word**, because the verb carries the meaning: "delete the last line" can no longer be heard as "read the last line".
- **"Replace X with Y" is not a command in diagram mode**, so "change the grid size to 12" reaches the drawing grammar.
- **"label the cell" (no text) labels a circuit or optics part with its own name**, the same rule as "label all parts".
- **Capitals in a maths line are made consistent**, because Chrome capitalises single letters unpredictably: if any single letter in the line was said in lower case, all single letters are lower case ("a² + b² = c²"); otherwise they keep their capitals ("V = IR"). Point and side names (AB, ABC) always keep theirs.
- **Inside a sentence, a maths piece must use every word it covers.** "the speed of light c is 3 × 10⁸ m/s" keeps "c is"; before, the filler word was dropped and c was multiplied into the number.
- **Screens other than home load when first needed**, and the exam screen is fetched in the background while the home page shows. The start-up JavaScript went from 196 KB to 90 KB (gzip).
- **Accessibility is checked automatically** with axe-core (an open-source test tool, a development dependency only). Muted text was darkened to pass 4.5:1 on the paper colour.
- **On phones the words and the one button come first**; the drawing follows. The exam's top bar compacts below 900 px (question numbers scroll, the speech status shows as a dot) so nothing scrolls sideways.


## The exam centre as a test centre

- **No start code in a centre exam.** As in a computer-based test centre (JEE Main), the candidate logs in at the computer with roll number and date of birth and waits, locked; the invigilator starts every computer at once. The single-laptop exam keeps its 4-digit code, because it has no board.
- **The session starts at login, the clock at the invigilator's start.** The hash chain begins when the candidate logs in, so leaving the waiting room is recorded and locks like the exam. The start is an `invigilator_control` event with the server's start time; the clock counts from that time (corrected for the difference between the computer's clock and the server's), so every candidate ends together.
- **Waiting computers learn of the start from their own status calls** (every 2 seconds while waiting), not from a push channel: the same plain HTTP the board already uses, and nothing new to keep open on a school network.
- **The paper reaches the computer at login, hidden until the start.** Fetching it only at the start would make the start depend on every computer downloading the paper at the same moment.
- **Full stops after pauses are not a setting.** As in dictation apps, the full stop is simply there: no switch in setup or in Set an exam, no chip, no message, no line in the help. New exams always have it on; the stored fields keep their names (`fullStopsOnPauses`, `pauseFullStops`), so an older exam saved with it off stays off. The record still logs each one, the cover summary counts them, and the voice commands still turn it off and on.
- **Show, not tell.** The exam-centre screens keep labels, buttons, status, numbers, errors and short instructions that help (what to do in the waiting room, how to ask for help, what to say); sentences that explain a feature or narrate what is already on screen are left out.

## A second speech engine

- **ElevenLabs is a choice, Chrome stays the default.** Settings offers it only when the server has a key, and any failure (no connection, no credit, a closed session) puts Chrome back at once, says so, and goes in the record. Nothing else in Bolpen changes: it is another recogniser inside the same engine, so holding while Bolpen speaks, restarting and keeping half-heard words work the same.
- **The key never reaches the browser.** The server swaps it for a single-use token, one for each speech session of at most 10 minutes, with a limit for each computer and for everyone together, because the demo site is public. The voice goes straight from the browser to ElevenLabs.
- **Its punctuation and capitals are taken off.** ElevenLabs writes prose and decides where sentences end. Bolpen writes only what was said, so the student still says "full stop", as with Chrome.

## Before handing in

- **"May be unfinished" counts, it does not judge.** The review page marks an answer that has fewer than about five words a mark (at most 30), one line of working for two marks or more, a drawing of one part, or a last sentence with no full stop. It never says whether an answer is right, and an unmarked answer is not promised to be complete.
- **"Are you sure?" comes after "Hand in my answers", not on arrival.** Looking over the answers and handing them in are two different things: the page first shows who is handing in, the time left and what each answer holds.
