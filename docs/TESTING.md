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
| Commands | `tests/commands.test.ts` | English, Hinglish and Devanagari commands, numbers, fuzzy matches, near misses that must not trigger, paused/confirm/spelling context |
| Text, cheat detector | `tests/text.test.ts` | spoken punctuation, capitals, no double punctuation, "literally", Hindi punctuation; blocked and allowed requests; numbers; uncertainty |
| Maths | `tests/math.test.ts` | the required cases, powers, roots, fractions, functions, Hindi words, Chrome symbols, chemistry, failures with hints, read-back, plotting |
| Diagrams | `tests/diagram.test.ts` | parser cases, scene operations, exact geometry (5/6/7 triangle, 60° within 0.5°, perpendiculars, tangents) |
| Editor | `tests/editor.test.ts` | sentences, delete, replace, paragraphs, maths steps |
| Trust | `tests/trust.test.ts` | canonical JSON, SHA-256, tampering any field of any event, Ed25519 sign/verify |
| Server | `tests/server.test.ts` | health, signing, storage, audio hashes, duplicate uploads, rejected chains, tamper diff |
| Calibration | `tests/calibration.test.ts` | word error rate, maths token comparison, alignment, corrections, pause window |
| Voice path | `e2e/voice.spec.ts` | a simulated recogniser and speech synthesis drive the real engine: merging finals in the pause window, unsure words from disagreeing alternatives, auto-restart when Chrome stops, network-error backoff, the echo guard while Bolpen speaks, check words, submit by voice, per-utterance audio recorded with Chrome's fake microphone, uploaded and served; the calm switch to typing when the microphone is blocked |
| Voice editing | `e2e/voice.spec.ts` | cursor (move after, go to the end), dictating at the cursor, numbered choices when a word appears twice, select then replace, correcting a word from the engine's other guesses, deleting a phrase, inserting punctuation, fillers ignored, undo |
| Editing commands | `tests/edit-commands.test.ts`, `tests/textedit.test.ts` | the editing grammar (English, Hinglish, Hindi), natural phrasing, fillers, choice numbers; find, insert, delete, replace and punctuation inside sentences |
| End to end | `e2e/demo.spec.ts` | `docs/DEMO_SCRIPT.md` across all 6 questions, blocked request, KaTeX, diagrams, submit, cover summary, fingerprint, QR, print CSS, verify green, tamper red, bundle upload |

## Manual checklist (a real microphone)

Use Chrome or Edge on a laptop, at http://localhost:3000.

- [ ] Home loads with the demo banner and start code. "Reset demo" clears everything.
- [ ] Student start: say "code four seven one nine" (your code). The code fills in.
- [ ] "Allow microphone" shows the browser prompt; the level meter moves when you speak.
- [ ] Deny the microphone once: the help text explains how to allow it.
- [ ] "Test speech recognition" shows what was heard.
- [ ] Calibration: all five prompts, then the result card (scores, language, pause, corrections, engine). Retry and Continue both work.
- [ ] On a computer without a Hindi voice, calibration says so, and Hindi read-back appears on screen.
- [ ] If the browser offers on-device speech, the toggle appears on the start screen, and the engine pill switches.
- [ ] Say every line of `docs/DEMO_SCRIPT.md`. Watch the chips: each line explains what happened.
- [ ] Interim words appear in grey italic while you speak.
- [ ] Bolpen does not write its own voice when it reads your answer aloud.
- [ ] Stay silent for 20 seconds: listening resumes by itself (Chrome stops after silence).
- [ ] "stop listening" ignores speech until "start listening".
- [ ] "help" opens the overlay; "close help" closes it.
- [ ] Refresh mid-answer: "Continue exam" brings everything back.
- [ ] Switch tabs: the cover sheet's "left the exam window" count goes up. Paste is blocked.
- [ ] After submitting, click a sentence on the sheet: you hear your own voice.
- [ ] Print preview: one question per page, no buttons, page numbers.
- [ ] Verify page: green; Tamper test: red with the event number.

## Docker

```bash
docker compose build
docker compose up -d
wget -qO- http://localhost:3000/api/health     # {"ok":true}
wget -qO- http://localhost:3000 | grep '<div id="app">'
```
