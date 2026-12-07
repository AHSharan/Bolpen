# Testing

## Automated

```bash
npm test        # Vitest: interpreter, grammars, geometry, trust layer, server API
npm run build
npm run e2e     # Playwright: the whole demo script through the typed box
```

`npm run e2e` uses Playwright's Chromium (`npx playwright install chromium` once). To use an installed browser instead, set `PW_CHANNEL=msedge` or `PW_CHANNEL=chrome`.

| Suite | File | What it covers |
|---|---|---|
| Breaks and points | `tests/breaks.test.ts` | numbered points ("first point", "point 3", "next point") and breaks ("new para", "line break") said mid-sentence in English, Hindi, Marathi, Gujarati and Telugu; ordinary words like "the first point is" or "zero point one" stay words; numbers follow on and are read aloud |
| Commands | `tests/commands.test.ts` | English, Hinglish and Devanagari commands, numbers, fuzzy matches, near misses that must not trigger, paused/confirm/spelling context |
| Text, cheat detector | `tests/text.test.ts` | spoken punctuation, capitals, no double punctuation, "literally", Hindi punctuation; blocked and allowed requests; numbers; uncertainty |
| Maths | `tests/math.test.ts` | the required cases, powers, roots, fractions, functions, Hindi words, Chrome symbols, chemistry, failures with hints, read-back, plotting |
| Diagrams | `tests/diagram.test.ts` | parser cases, scene operations, exact geometry (5/6/7 triangle, 60° within 0.5°, perpendiculars, tangents) |
| Editor | `tests/editor.test.ts` | sentences, delete, replace, paragraphs, maths steps |
| Trust | `tests/trust.test.ts` | canonical JSON, SHA-256, tampering any field of any event, Ed25519 sign/verify |
| Server | `tests/server.test.ts` | health, signing, storage, audio hashes, duplicate uploads, rejected chains, tamper diff, the list of stored sheets (all, or one student's by roll number) |
| Exam centre: store and API | `tests/centre.test.ts` | the sample centre (eight students in 10 A, two with compensatory time, every sample paper, an exam later today, even late in the evening); seeding once as JSON files and keeping changes; checks on students (name, roll, language, a roll number nobody else has), papers (must parse, pictures only for its questions), exams (paper, students, time, 5 to 360 minutes); a deleted student leaves exams that have not started; papers in use are kept; start and end in order; joining only when live, only for that exam's students, only with the right code, and a pause after too many wrong codes; students never see the code; live statuses checked and shown on the board; controls reach each laptop once; ending tells every laptop; reset only in demo mode |
| Three spaces, end to end | `e2e/centre.spec.ts` | the teacher signs in, makes a paper, adds a student with compensatory time and sets an exam for two students; sign out goes home; the invigilator starts it and the code shows; the student chooses her name, a wrong code is refused, the right one opens the exam with her name, the paper and 30 + 10 minutes, and the saved setup carries the exam's switches; the board shows her; End exam. A guest can practise. axe-core WCAG checks on both sign-ins, Papers, New paper, Students, Set an exam, Exams, Today's exams, the exam room and Coming up |
| Calibration | `tests/calibration.test.ts` | word error rate, maths token comparison, alignment, corrections, pause window |
| Voice path | `e2e/voice.spec.ts` | a simulated recogniser and speech synthesis drive the real engine: merging finals in the pause window, unsure words from disagreeing alternatives, auto-restart when Chrome stops, network-error backoff, the echo guard while Bolpen speaks, check words, submit by voice, per-utterance audio recorded with Chrome's fake microphone, uploaded and served; the calm switch to typing when the microphone is blocked; on an Android phone, no microphone stream held while recognition listens, one utterance per session, a repeated final written once; three network errors in a row open typing while listening keeps trying, and the next result clears the warning |
| Voice editing | `e2e/voice.spec.ts` | cursor (move after, go to the end), dictating at the cursor, numbered choices when a word appears twice, select then replace, correcting a word from the engine's other guesses, deleting a phrase, inserting punctuation, fillers ignored, undo |
| Full stops on pauses | `tests/pause-full-stop.test.ts`, `e2e/pause-full-stop.spec.ts` | with fake timers, through the real exam state: a pause of 1.4 s ends an open sentence of three words or more, and the next words start with a capital; half-heard words or the next words cancel it; sentences already ending with . ? ! । (or a comma, colon or open bracket) and short fragments are left alone; a spoken "full stop" or "question mark" never doubles; never in maths or diagrams, while paused, spelling or waiting for "yes", or for typed lines; । on a Hindi question; "undo", the Undo button and "scratch that" remove it and "redo" brings it back; the voice commands and the setup switch; the `auto_full_stop` events in the hash chain, the cover summary and the list under each answer |
| Editing commands | `tests/edit-commands.test.ts`, `tests/textedit.test.ts` | the editing grammar (English, Hinglish, Hindi), natural phrasing, fillers, choice numbers; find, insert, delete, replace and punctuation inside sentences |
| Circuits | `tests/circuit.test.ts` | new parts (rheostat, diode, LED, fuse, capacitor, earth, galvanometer); placing beside a part ("to the right of the cell", "2 squares below it", "between B5 and H5"); "connect them in series" lays one loop at right angles that never runs through a part and joins every part at both ends; a single row closes underneath; one pair at a time, then "complete the circuit"; "voltmeter across the resistor" placed outside the loop and wired in parallel; wires follow a part that moves or turns; deleting a part takes its wires; the read-aloud description; move, resize and turn; "turn the bulb" is not read as "turn the page" |
| Diagrams: shapes and labels | `tests/diagram-shapes.test.ts` | labels next to points, lines, symbols and "it"; label all parts without overlaps; labels follow moved points; numbered shapes and stable numbers after deletes; ovals, squares, rectangles, hexagons, arcs, semicircles, dashed lines, marked angles; grid resizing; natural phrasing; the read-aloud description |
| Editing, natural words | `tests/edit-nlp.test.ts` | delete the word before/after, nearest match to the cursor, asking only when unclear, inverted inserts, "change X to Y", ordinary sentences staying dictation, single words never commands |
| Science | `tests/science.test.ts`, `tests/readme-examples.test.ts` | I ∝ 1/λ⁴, λ ≈ 450 nm, 10⁻⁹ m, c = 3 × 10⁸ m/s, chemical formulas and equations in text; ordinary sentences untouched; words and maths on one line (Pythagoras, △ABC, ∠B), errors still reported; the README's examples |
| End to end | `e2e/demo.spec.ts` | `docs/DEMO_SCRIPT.md` across all 7 questions (science notation, Pythagoras, label all parts, numbered lines), blocked request, KaTeX, diagrams, submit, cover summary, fingerprint, QR, print CSS, verify green, tamper red, bundle upload |
| Guided demo | `e2e/demo.spec.ts` | Start the guided demo, Show me through every step, the sheet says which lines the tour played, verify, tamper test, the final card; the coach ticks each line as it is said, says when something else was heard, and Hide / Exit guide work |
| Guide line tracking | `tests/saymatch.test.ts` | a line matches whatever the punctuation, capitals and number style; misheard words allowed, other sentences not; repeated lines ("next step") counted in order; grid points must match |
| Maths as students say it | `tests/maths-voice.test.ts` | a plain "bracket" opens or closes, (x+5)(x−3) = 0, a worked quadratic, "delete last term" keeps words, unknown instructions are not written into the working, "literally" still writes them |
| Finished sheet | `e2e/demo.spec.ts` | "See a finished answer sheet" fills in all 7 questions by itself, the sheet is signed and verifies |
| Phrasing as Chrome writes it | `tests/phrasing.test.ts` | capitals, full stops, "=", "°", commas; exam wording ("triangle ABC with AB = 5 cm, BC = 6 cm and AC = 7 cm", "line segment AB of length 5 cm", "label the cell", "delete the last line"); consistent capitals in maths lines |
| Science never fires on prose | `tests/science-prose.test.ts` | 29 ordinary Class X sentences stay exactly as said; clear formulas (V = IR, 1/f = 1/v − 1/u, g ≈ 9.8 m/s²) are converted without dropping a word |
| Speed | `tests/perf.test.ts` | a long dictated sentence, a long maths line and a diagram command are each processed in a few milliseconds (the test checks the median of 25 runs against generous limits, so a busy CI machine cannot fail it) |
| Accessibility | `e2e/a11y.spec.ts` | axe-core WCAG 2.1 A/AA checks on home, the exam (text, maths, diagram, help, with the guide), review, answer sheet and verify; colour contrast in the dark and high-contrast themes and on every paper colour (cream, peach, yellow) |
| Paper builder | `e2e/builder.spec.ts` | a photo of a page is uploaded, a box is drawn around a question, its words are typed, the session starts, and the student sees the question's picture |
| Multiple choice | `tests/mcq.test.ts`, `e2e/builder.spec.ts` | options with or without letters, "option B", "the answer is C", "bee"/"see", "vikalp B"; numbers only after "option"; options that do not exist; read-aloud with options; tick by voice, change your mind, rough work, the sheet shows the tick and verifies |
| Maths in Hindi and Marathi | `tests/indic-maths.test.ts` | Devanagari maths lines (Hindi words, Marathi words, English words in Devanagari, number words, Devanagari digits) give the expected LaTeX; Hindi word order ("16 का वर्गमूल", "x को 2 से भाग दो", "x 5 से बड़ा है"); unknown words kept; "x or one?" asked only where x is far likelier or Chrome's guesses differ only by एक/एक्स; the one-word answer; English unchanged |
| Diagrams in Hindi and Marathi | `tests/indic-diagram.test.ts` | each Hindi or Marathi drawing command parses exactly as its English command (points, lines, circles, circuit parts beside each other, series, across, labels, moving, turning); Devanagari grid letters and digits; labels keep their own words; the demo circuit drawn in Hindi |
| Lock mode | `tests/lock.test.ts`, `e2e/lock.spec.ts` | the state machine (leaving locks once, unlocking says how and for how long, the invigilator's pause separate from the lock); through the real exam state: leaving locks at once and stops listening, a tab switch that also leaves the window and full screen counts once, nothing said or typed is written while locked, only the start code unlocks (three wrong codes make it wait), the clock runs while locked and stops while paused, added time; in the browser: Esc out of full screen and another tab lock the exam, a wrong code does nothing, the start code unlocks back into full screen and listening, copying and Back are caught, a reload opens it locked, the guided demo has no lock, and the cover says "2 times, locked for …" and still verifies |
| Live status and controls | `tests/live.test.ts` | the status a centre exam sends (question, words without rough work, time left, lock reason, camera only when used); the invigilator's controls applied in order, once each, only for this student or everyone; unlock, pause (clock stopped), resume, add time and end (submitted as if the student said submit) through a mocked fetch; no connection changes nothing |
| Camera | `tests/camera.test.ts` | a picture about 240 px wide, in proportion, fingerprinted by its JPEG bytes; turning on, being turned off and saying no recorded once each; only the fingerprint in the answer sheet, never the picture |
| Live board | `e2e/live-board.spec.ts` | with the centre's server stood in for by Playwright: a card per student (writing, not connected, submitted, not joined, camera picture, camera off), an alert when a student locks, Unlock, Pause, Resume, +5 min, Pause all, +10 min all, End exam for all (asks first), WCAG A/AA checks; the student's laptop with a fake camera: consent, self-view, the status at once and every 5 seconds, a picture, the lock heard at once, unlock, pause, resume, added time and end from the board, the cover summary, and pictures sent only with the live status |
| Layout | `e2e/layout.spec.ts` | no sideways scrolling at 390 px and 768 px; the main button, Finish and Show me stay on screen |
| Offline: saved app | `tests/offline-build.test.ts` | the build plugin's file list (every hashed chunk, lazy screens, index.html, fonts, icons; no source maps; older font formats dropped only beside a woff2); the version changes with any file; the worker itself in a simulated browser: install saves every file, screens open from the saved index.html with no network, built files come from the cache, `/api` and other sites are never touched |
| Offline: speech | `tests/offline-speech.test.ts` | switching to on-device speech on a network error or the offline event; the plain message when the laptop has no offline speech for the language; no change when online without on-device speech; cloud speech tried again when the internet is back |
| Offline: reading voice | `tests/offline-voice.test.ts` | with no internet only a voice on this laptop is chosen, or none (the words are shown) |
| Piper reading voices | `tests/piper.test.ts`, `tests/piper-speaker.test.ts`, `tests/reading-voice.test.ts` | the real espeak-ng phonemizer splits a Hindi question into sentences; sound ids per sentence, Piper 1.5 vowel pairs merged, long sentences split at a comma; reading speed as Piper's length scale; the sentence queue (the first sentence plays while the next is made, stop ends it at once, an engine failure reaches the reader); the voice list (one default per language, no non-commercial voices), sizes, the engine's size against its files, the engine left out of the saved app and served from its own cache. With the engine replaced by a stand-in: a saved Piper voice reads before the browser voice, the student's choice wins, a failed Piper voice falls back to the browser voice or the words on screen and says so once, Telugu and Gujarati download on first use (never offline or in an automated browser), stop and a new reading stop Piper, the menu goes through Piper and browser voices and shows sizes and progress |
| Piper, end to end | `e2e/piper.spec.ts` | with Hugging Face replaced by a stand-in (a few kilobytes, never a real model): nothing downloads on page load; **Get ready for offline** lists the Telugu voice with **Download the Telugu voice (97 MB)**, which saves it; the exam menu says "Padmavathi (on this laptop)"; the stand-in cannot start, so the question is shown in the panel and the dock says so once; **Reading voice** in a Gujarati exam downloads with progress in the dock and the menu; in English, a Piper voice that cannot start falls back to the browser voice, and the choice is kept |
| Offline: sending sheets | `tests/outbox.test.ts` | a sheet waits while offline and is sent oldest first when the internet is back; never sent twice at once; kept until its signature is stored; a refused sheet is reported and kept; connection errors told apart from a refused sheet |
| Offline, end to end | `e2e/offline.spec.ts` | with Playwright's offline switch: the app opens from the saved copy, speech moves to the laptop and the student keeps answering, the plain message and typing when there is no offline speech, a sheet submitted offline survives a reload and is signed when the internet is back |

## Manual checklist (a real microphone)

Use Chrome or Edge on a laptop, at http://localhost:3000.

- [ ] The front page shows three ways in: Student, Teacher, Invigilator. Each asks who you are first, and Sign out comes back to the front page.
- [ ] Teacher: set an exam for two students. Invigilator (another tab): Today's exams → the exam → Start exam; the code is large. Student: choose one of the two names; the exam is under Coming up, Live now; type or say the code; the exam opens with the right paper and time.
- [ ] **Take the 5-minute guided tour** (on the front page, or Student → Try a sample exam). Follow the tour by speaking each line (not Show me). Every step turns green.
- [ ] "See a finished answer sheet" fills in the paper in about 20 seconds and opens the signed sheet.
- [ ] "Reset the demo" (in the ⋯ menu) clears everything.
- [ ] Student start: say "code four seven one nine" (your code). The code fills in.
- [ ] "Allow microphone" shows the browser prompt; the level meter moves when you speak.
- [ ] Deny the microphone once: the help text explains how to allow it.
- [ ] "Test speech recognition" shows what was heard.
- [ ] Calibration: all five prompts, then the result card (scores, language, pause, corrections, engine). Retry and Continue both work.
- [ ] On a computer without a Hindi voice, calibration says so, and Hindi read-back appears on screen.
- [ ] If the browser offers on-device speech, the toggle appears on the start screen, and the engine pill switches.
- [ ] Say every line of `docs/DEMO_SCRIPT.md`. Watch the chips: each line explains what happened.
- [ ] Words still being heard appear in teal (not grey) while you speak.
- [ ] Say "the intensity I is proportional to 1 over lambda to the power 4 full stop": it writes I ∝ 1/λ⁴.
- [ ] In maths mode say "by Pythagoras theorem comma AC square equals AB square plus BC square": words and maths on one line.
- [ ] In diagram mode: "oval from B3 to H7", "label it cell", "grid 15 by 15", "describe the diagram" (spoken aloud).
- [ ] A circuit by voice: "cell at C7", "resistor to the right of the cell", "bulb to the right of the resistor", "ammeter below the resistor", "connect them in series", "voltmeter across the resistor", "label all parts", then "turn the bulb" and "move the ammeter 1 square down" (the wires follow). Watch the dashed preview while each command is being said.
- [ ] Full stops on pauses: say "blue light scatters the most", then stay silent for about 1.4 seconds. A full stop appears, the dock says 'Full stop added after a pause. Say "undo" to remove it.', and "undo" removes it. Keep talking through a short breath: no full stop in the middle. "stop adding full stops" turns it off; after submitting, the sheet lists each full stop Bolpen added.
- [ ] "move after blue" then "delete the word before": only the word next to the cursor goes.
- [ ] Bolpen does not write its own voice when it reads your answer aloud.
- [ ] Stay silent for 20 seconds: listening resumes by itself (Chrome stops after silence).
- [ ] "stop listening" ignores speech until "start listening".
- [ ] On the student space, say "go home", then "teacher", then "go back", then press the browser's Back button: every screen still answers your voice.
- [ ] "scroll down" and "go to the top" work on the home page, the answer sheet and in a long notebook page.
- [ ] With a native speaker: load the Marathi and then the Telugu sample paper in Invigilator setup and take the whole exam by voice. Answers with "पूर्णविराम" / "ఫుల్ స్టాప్", "पुढचा प्रश्न" / "తదుపరి ప్రశ్న", "ऑप्शन बी" / "ఆప్షన్ బీ". Note any word written wrongly.
- [ ] With a native Gujarati speaker: the same with the Gujarati sample paper. Answers with "પૂર્ણવિરામ" and "અલ્પવિરામ", "પછીનો પ્રશ્ન", "પ્રશ્ન ત્રણ", "ઓપ્શન બી", "મારો જવાબ વાંચો". Check that "આગળનો પ્રશ્ન" means the next question, and that the paper's Gujarati reads naturally. Note any word written wrongly.
- [ ] With a native Hindi speaker, on a Hindi maths question: "एक्स स्क्वेयर प्लस 2 एक्स माइनस 15 बराबर 0", "अंडर रूट बी स्क्वेयर माइनस 4 ए सी एंड रूट", "x का वर्ग धन y का वर्ग बराबर z का वर्ग", "एक्स की घात 3". Then say "एक्स स्क्वेयर" a few times: if Chrome writes "एक स्क्वेयर", Bolpen writes x² and asks "x or one?"; answer "एक" and the line becomes 1²; say "एक्स" and it stays x². Note any word Chrome writes that Bolpen does not know.
- [ ] With a native Marathi speaker, on a Marathi maths question: "एक्स स्क्वेअर अधिक 5 एक्स वजा 6 बरोबर 0", "दोन क्ष अधिक तीन बरोबर नऊ", "x भागिले 2 बरोबर 5".
- [ ] With native speakers, on a Hindi and then a Marathi diagram question, draw the demo circuit in the language: "सेल C7 पर" / "सेल C7 वर", "रेज़िस्टर सेल के दाईं ओर" / "रेझिस्टर सेलच्या उजवीकडे", "बल्ब रेज़िस्टर के दाईं ओर", "एमीटर रेज़िस्टर के नीचे", "सबको सीरीज़ में जोड़ो" / "सर्व सिरीजमध्ये जोडा", "वोल्टमीटर रेज़िस्टर के पार", "सभी भागों को लेबल करो" / "सर्व भागांना लेबल करा", then "इसे 2 खाने दाएं ले जाओ" / "याला 2 घरे उजवीकडे हलवा". Also "बिंदु A C3 पर", "रेखा A से B तक", "वृत्त केंद्र E5 त्रिज्या 3". Note how Chrome writes the grid letters (ए, बी, सी …) and any phrasing people use that is not read.
- [ ] "help" opens the overlay; "close help" closes it.
- [ ] Refresh mid-answer: "Continue exam" brings everything back.
- [ ] Switch tabs: the cover sheet's "left the exam window" count goes up. Paste is blocked.
- [ ] Lock mode: in Invigilator setup leave **Lock mode** ticked, start the session and hand over. Mid-answer press Esc: the exam is covered ("Exam paused"), and listening stops. Type a wrong code, then the start code: back in full screen, listening again. Alt+Tab to another window: it locks again; unlock and add 5 minutes. Right-click, Ctrl+C and dragging text do nothing; Back keeps you in the exam; closing the tab asks first. On the sheet: "Left the exam window 2 times, locked for …".
- [ ] Kiosk: start Chrome with `--kiosk http://localhost:3000/start` and take an exam with lock mode on. There is no address bar and Esc does not leave full screen; Alt+Tab still leaves Chrome (Windows allows it), and the exam locks.
- [ ] Camera: tick **Camera** in setup. On the start screen say "turn on the camera" (or click): the browser asks, the row says "Camera on", and the exam shows a small self-view. Block the camera instead: the row says the invigilator will see it is off, and the exam says "Camera off".
- [ ] Live board (an exam set by the exam centre, two laptops): open `/board/<examId>` on the invigilator's laptop. Each student's card updates within a few seconds. On a student's laptop press Alt+Tab: within 5 seconds the card turns red and an alert appears at the top. Click **Unlock**: the student's exam opens again and Bolpen says so. Try **Pause** (the student's clock stops), **Resume**, **+5 min**, and at the end **End exam for all**: every exam is submitted. Turn a student's Wi-Fi off: the card says "Not connected", and the student keeps writing.
- [ ] After submitting, click a sentence on the sheet: you hear your own voice.
- [ ] Print preview: one question per page, no buttons, page numbers.
- [ ] On an Android phone (Chrome, over an `https://` address): start the guided demo and say each line. Every sentence is written once, and listening carries on after each one.
- [ ] Verify page: green; Tamper test: red with the event number.

## Offline checklist (Wi-Fi off)

Use the built app (`npm run build`, then `npm start`, or Docker), in desktop Chrome 139 or newer. The dev server has no service worker. If the server runs on the same laptop, turning Wi-Fi off does not cut it off: use Chrome DevTools, **Network**, **Offline** to test the sheet waiting, or use the public demo.

- [ ] Open Bolpen once with internet. In Invigilator setup, start a session and open **Get ready for offline**: the app line turns green within a minute (reload once if not).
- [ ] Each language in the paper shows one of: speech works on this laptop (green), can be downloaded (red, with a **Download** button), or not offered. Press **Download** for each one offered and wait until it turns green. Write down which languages are offered on this laptop: it differs by Chrome version and computer.
- [ ] Reading voices: each language says which voice reads it with no internet. For each one that offers **Download the … voice (… MB)**, press it while online and wait until it says the voice is saved on this laptop (the dock and this list show "Downloading the Hindi voice, 41 of 97 MB").
- [ ] The same check appears at the bottom of the student's start screen.
- [ ] Start the exam and dictate a sentence. Turn Wi-Fi off. Within a few seconds the pill reads **Offline · speech on this laptop** and a chip says speech now runs on this laptop. Keep dictating: the earlier sentence is untouched and new words are written.
- [ ] Move to a question in a language without offline speech: the dock says "No internet, and this laptop has no offline speech for …. Type instead, or reconnect." and the typing box opens. Typing works the same as speaking.
- [ ] "read my answer" with Wi-Fi off: a voice on this laptop reads it, or the words appear on screen.
- [ ] Read a Hindi and a Telugu question aloud with Wi-Fi off after **Get ready for offline** saved their voices: Rohan reads the Hindi one and Padmavathi the Telugu one, naturally and at the chosen **Reading speed**, and "stop" stops at once. Nothing is shown in the **Bolpen says** panel. (On a paper without them, use the Telugu sample paper and the demo's Hindi question.)
- [ ] Reload with Wi-Fi off (and DevTools offline if the server is on this laptop): the exam comes back from the saved copy with every answer.
- [ ] Submit with no connection: the sheet shows "Saved on this laptop. It will be sent when the internet is back."
- [ ] Turn Wi-Fi back on with the sheet open: within seconds it is signed, and **Verify this sheet** shows green.
- [ ] Submit offline again and close the tab. Turn Wi-Fi back on and open Bolpen: the sheet is sent by itself. Open `/sheet`: it is signed.
- [ ] Submit offline again, then use **Reset the demo** before reconnecting: the sheet is still sent when the internet is back.
- [ ] Turn Wi-Fi back on mid-exam: the warning clears; speech stays on the laptop until the menu's **Use cloud speech** is chosen.

## Docker

```bash
docker compose build
docker compose up -d
wget -qO- http://localhost:3000/api/health     # {"ok":true}
wget -qO- http://localhost:3000 | grep '<div id="app">'
```
