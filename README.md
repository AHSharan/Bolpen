# Bolpen

[![CI](https://github.com/AHSharan/Bolpen/actions/workflows/ci.yml/badge.svg)](https://github.com/AHSharan/Bolpen/actions/workflows/ci.yml)

**Bolpen writes and draws exactly what you say. Nothing more.**

A voice-first exam scribe for students who cannot hold a pen: a scribe that never adds a word, never forgets one, treats every student the same, and proves it.

Demo video: [YouTube link]

Built for **India Runs on Voice** (Scaler × Wispr Flow), Round 2, theme: inclusive education.

![Bolpen exam screen](docs/img/02-text.png)

---

## Why

Sharan, a B.Tech student at SIT Pune, has arthritis. He got the idea while writing an exam: what happens to students who can't hold a pen on the day?

- **India's rules already allow it.** The national guidelines for candidates with disabilities say they should get the option to write the exam "in Braille or in the computer or in large print or even by recording the answers". ([DEPwD 2018 guidelines](https://gate.iitk.ac.in/GATE2023/doc/PWD_Guidelines.pdf))
- **Compensatory time** is "not less than 20 minutes per hour of the examination" for candidates eligible for a scribe. ([DEPwD OM, 10 Aug 2022](https://app4.iitd.ac.in/jam2025/pdfs/Scribe_RPwD_Act_2016-Guidelines.pdf))
- **A technology mode exists.** The 2025 revised guidelines include an "Independent Mode of Writing the Examination" using technology provided by the exam body. ([notice](https://ssachd.nic.in/sites/default/files/Notice%20for%20pwd%20with%20all%20notifications.pdf))
- **But it is rarely used.** Candidates "can take the exam independently using computers but that system is not practised much in Karnataka or other parts of India." ([The News Minute](https://www.thenewsminute.com/news/why-exam-season-nightmare-students-visual-impairments-and-scribes-126425))
- **Scribes are scarce.** A Chennai college publicly asked for scribes for 94 blind students, and also had students with cerebral palsy and orthopedic conditions who needed scribes. ([The Statesman](https://www.thestatesman.com/india/dearth-scribes-visually-impaired-students-tn-face-difficulties-writing-exams-1503085842.html))
- **Scribes affect marks.** "The scribe's writing style, their level of comprehension—everything affects our marks." ([IDR](https://idronline.org/kn-in/?p=64519))
- **Diagrams are a known gap.** CBSE lets candidates draw diagrams themselves if they can, and gives blind candidates "alternative type questions… in lieu of questions having visual inputs". ([CBSE circular](https://www.cbse.gov.in/circulars/cir25-2012.pdf))
- **The UK already does this at scale.** Exam boards there approve "Scribe/speech recognition technology": 49,080 approvals for a scribe or speech recognition in England in 2023/24. ([UK Parliament](https://data.parliament.uk/DepositedPapers/Files/DEP2025-0471/PQ_59730_Damian_Hinds_MP.pdf)) UK rules also say voice typing tools can't be used unless restricted, and spelling and grammar checks must be off. ([Devon County Council](https://www.devon.gov.uk/support-schools-settings/?p=33984))
- **The scribe rule we copy:** "I must write/type exactly what you say. I can draw maps, graphs and diagrams, but I can only draw exactly what you tell me." ([Cambridge International](https://www.cambridgeinternational.org/Images/86459-instructions-for-scribes.pdf)) The UK scribe cover sheet asks: "Were diagrams/graphs completed by the candidate or the scribe?" ([JCQ Form 2](https://www.jcq.org.uk/wp-content/uploads/2020/09/Form-2_Scribe-Cover-Sheet.pdf))
- **Maths by voice is hard for AI.** Recent Speech-to-LaTeX research reports an equation character error rate of about 40% ([arXiv 2508.03542](https://arxiv.org/abs/2508.03542)), so Bolpen uses a deterministic grammar instead.
- **Existing tools** are English-only and paid ([Equatio](https://www.texthelp.com/en-gb/products/equatio)) or one college's in-house system ([MCC Chennai's AI scribe](https://www.dtnext.in/news/chennai/empowering-tool-mccs-ai-voice-scribe-to-write-exams-for-blind-students)).

Bolpen is **built to meet these rules, so colleges and boards can approve it, starting with college internal exams.** It is not yet approved by any board.

## What it does

One journey, one main button per screen:

| | |
|---|---|
| **1. Start.** One button: **Start the demo exam**. In a real exam, the student enters the invigilator's 4-digit code (by voice or keyboard) and checks the microphone on one card. | ![home](docs/img/01-home.png) |
| **2. Answer by voice.** Text in English or Hindi, maths, graphs, circuits and constructions, on one paper sheet. Every action appears in the dock with Undo; "move after …", "insert … after …", "select …" edit anywhere. | ![text](docs/img/02-text.png) |
| **3. Finish and review.** Bolpen lists questions with no answer and words it was unsure about, then asks: "Are you sure? Say 'yes submit' or 'no'." | ![review](docs/img/07-review.png) |
| **4. A signed answer sheet.** A print-ready A4 sheet with a cover summary, a fingerprint, the centre's Ed25519 signature and a QR code. Click any sentence to hear the student say it. | ![sheet](docs/img/08-sheet.png) |
| **5. Verify.** Green if untouched. Red if even one character was changed, naming the exact event. | ![verify](docs/img/10-verify-tampered.png) |

Everything secondary (type instead, keyboard edit, focus mode, text size, theme, on-device speech, calibration) is one quiet menu away. See [docs/DESIGN.md](docs/DESIGN.md) for the audit and the HCI principles behind it.
## How voice works

- **Engines.** Chrome and Edge's built-in speech recognition. By default this is a cloud service (your voice goes to the browser's speech provider), and the status bar says so ("Cloud speech"). Where Chrome offers **on-device recognition** (Chrome 139+, `processLocally`), Bolpen offers a private, offline toggle.
- **Word boosting.** Command phrases, maths words, each question's `vocab:` terms and calibration words are passed to the recogniser as boosted phrases where the browser supports it.
- **Calibration (about 60 seconds).** The student reads five prompts: English, Hindi, subject words, a maths line and a command. Bolpen measures the word error rate. Where the browser can take a recorded audio track, it replays the recordings through en-IN, en-US and en-GB and picks the setting that understands this voice best. It also measures the speaking pace and the noise level, and learns personal corrections ("data" means "theta") that apply **only in maths mode and to commands, never to answer text**.
- **Robust listening.** Chrome stops recognition by itself; Bolpen restarts it with a safety backoff (250 ms, up to 5 s after errors, capped per minute). It never transcribes its own voice: it stops listening while speaking, plus a 300 ms tail.
- **An honest note on accents.** Accuracy depends on the browser's speech engine. Calibration helps, words the engine is unsure about get a dotted amber underline, and "check words" lets the student keep, replace or spell each one.

**No microphone?** Click **Type instead (testing)**. Every line goes through exactly the same pipeline as speech and is marked as typed on the answer sheet.

## Editing anywhere, by voice

The same ideas as Dragon, macOS Voice Control and Windows Voice Access, so going back to fix the middle of an answer is natural:

| Say | What happens |
|---|---|
| `move after because` · `move before planet` · `go to sentence 2` · `go to the end` | A cursor appears there; whatever you say next is written at the cursor |
| `insert the atmosphere after because` · `because ke baad hawa likho` | Inserted in one go, without moving the cursor |
| `select planet` → `delete that` · `replace that with Earth` · `correct that` | Acts on the selection |
| `correct molecules` | Shows the speech engine's other guesses, numbered; say a number |
| `delete very` · `delete sentence 2` · `read sentence 2` | Edits by phrase or by sentence number |
| a word appears twice | Numbers appear on each one; say `number 2` |

Hesitations such as `um` and `uh` are never written (a fixed rule; the signed log keeps what was actually heard), and polite or natural phrasing works: `please go to the next question`, `can you read my answer`, `go back to the previous question`. Text appears the moment the browser confirms it.

## Maths mode

Bolpen understands maths the way Indians say it, in English, Hinglish and basic Hindi. It uses a [Peggy grammar](web/src/interpreter/math/grammar.peggy): the same words always give the same maths, and anything that does not fit is shown in amber with a hint, never guessed.

| You say | Bolpen writes |
|---|---|
| x **square** plus 2 x minus 15 equals 0 | $x^{2}+2x-15=0$ |
| x equals minus b **plus minus under root** b square minus 4 a c **end root all over** 2 a | $x=\frac{-b\pm\sqrt{b^{2}-4ac}}{2a}$ |
| a plus b **whole square** equals a square plus 2 a b plus b square | $(a+b)^{2}=a^{2}+2ab+b^{2}$ |
| sin **square** theta plus cos square theta equals 1 | $\sin^{2}\theta+\cos^{2}\theta=1$ |
| a **by** b · 1 **upon** 2 · **fraction** a plus b **by** 2 **end fraction** | $\frac{a}{b}$ · $\frac{1}{2}$ · $\frac{a+b}{2}$ |
| x **raise to** n · sin **inverse** x · x **sub** 1 | $x^{n}$ · $\sin^{-1}x$ · $x_{1}$ |
| x वर्ग प्लस 2 x बराबर 0 | $x^{2}+2x=0$ |
| H 2 plus O 2 **gives** H 2 O | $\mathrm{H_2}+\mathrm{O_2}\rightarrow\mathrm{H_2O}$ |

Each utterance continues the current line until "next step". Steps line up on "=". "read equation" reads the line back in a canonical form ("x squared plus two x minus fifteen equals zero"). The same parse feeds math.js for plotting graphs.

![maths](docs/img/03-maths.png)

## Diagram mode

A visible chessboard grid (columns A–J, rows 1–10, 1 square = 1 cm). Every command is explained, animated, undoable, and logged with the student's audio.

| Kind | Say |
|---|---|
| Points and lines | `point P at C3` · `line from A to B` · `arrow from A to B` · `circle centre O radius 3` · `rectangle from B2 to F6` |
| Labels | `label A nucleus` · `label at D4 aorta` (with a leader line) · `label line AB 5 cm` |
| Graphs | `draw axes` · `x from minus 3 to 3` · `plot y equals x square minus 4` · `mark point 2 comma 0` |
| Exact constructions | `line AB 5 centimetres` · `angle ABC 60 degrees` · `line BC 6 centimetres along that ray` · `triangle ABC with sides 5 6 7` · `perpendicular from P to AB` · `parallel to AB through C` · `bisect AB` · `tangent from P to circle O` |
| Circuits and optics | `cell at B5` · `resistor at E8` · `bulb` · `ammeter` · `voltmeter` · `switch` · `key` · `wire from B2 to F2` · `convex lens at F5` · `concave mirror` · `prism` · `principal axis` · `focus F at H5` · `ray from A to B` (with a direction arrow) |
| Flowcharts | `box A start` · `diamond C is it even` · `arrow A to B` · `arrow C to D label yes` |
| Editing | `move P to D5` · `delete line AB` · `delete point P` · `undo` · `clear diagram` (asks first) |

| Circuit | Graph | Construction |
|---|---|---|
| ![circuit](docs/img/04-circuit.png) | ![graph](docs/img/05-graph.png) | ![construction](docs/img/06-construction.png) |

A question can provide a blank outline for labelling (`outline: heart` in the paper). Bolpen never provides ready-made answer diagrams.

## Trust and integrity

- **No AI writing, anywhere.** No LLM APIs at all. Every conversion is a fixed rule, the same for every student. Short requests such as "write the answer for me" or "उत्तर लिख दो" are blocked and logged; normal content such as "The answer is 5 because…" is not.
- **Hash chain.** Every utterance, command and edit is an event. Each event's SHA-256 covers its canonical JSON and the previous event's hash, starting from a hash of the session header (paper, candidate, centre, start time, app version, calibration profile).
- **Centre signature.** On submit, the server recomputes the whole chain, rejects any mismatch, and signs the final hash with the centre's Ed25519 key.
- **Cover summary** like the UK scribe form: punctuation dictated, letter-by-letter spellings, drawing commands, keyboard use, typed input, blocked requests, paste attempts, focus changes, corrections active, compensatory time used.
- **The student's own voice.** Each utterance is saved as a 16 kHz WAV with its SHA-256 in the log. On the sheet, clicking a sentence plays it.
- **Verify page.** `/verify/<id>` or upload a `.bolpen.json`. Green when untouched; red naming the first broken event and what changed. The demo's **Tamper test** button changes one character to show it.
- **Exam hygiene.** Spellcheck and autocorrect off, paste blocked and logged, fullscreen requested, leaving the window logged, timer with spoken warnings at 10 and 5 minutes, auto-submit at time-up. Every input is saved to IndexedDB, so a refresh never loses work.

## Run it

```bash
docker compose up
```

Open **http://localhost:3000** in **Chrome or Edge** on a computer. The microphone works on `http://localhost` because browsers treat it as a secure context.

No keys, no `.env` and no internet are needed to run it, except Chrome's cloud speech. To try it without a microphone, use **Type instead (testing)** and follow [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

Without Docker:

```bash
npm ci
npm run build
npm start        # http://localhost:3000
```

Tests: `npm test` (unit), `npm run e2e` (Playwright: the full demo script, plus the voice path with a simulated recogniser; set `PW_CHANNEL=msedge` or `chrome` to use an installed browser). See [docs/TESTING.md](docs/TESTING.md).

## Architecture

```mermaid
flowchart LR
  Mic[Microphone] --> Engine[Speech engine\nChrome / Edge\nauto-restart, echo guard]
  Typed[Type instead] --> Pipeline
  Engine --> Pipeline[Interpreter\nnormalise · commands · cheat detector]
  Pipeline --> Text[Text formatter]
  Pipeline --> Maths[Maths grammar\nPeggy → AST → LaTeX]
  Pipeline --> Diagram[Diagram grammar\n→ scene graph]
  Text & Maths & Diagram --> Answers[Answers + undo]
  Pipeline --> Log[Hash-chained event log\nIndexedDB autosave]
  Answers --> Sheet[Answer sheet\nKaTeX · JSXGraph · Mermaid]
  Log --> Server[Express server\nverify chain · Ed25519 sign · files]
  Server --> Verify[Verify page]
```

```
shared/    canonical JSON, hashing, events, chain verification, bundles (browser + Node)
server/    Express: health, centre key, submissions, audio, verify; serves the app
web/src/
  speech/       recognition engine, mic capture to WAV, text-to-speech, earcons
  interpreter/  commands, text formatter, cheat detector, math/ (Peggy grammar), diagram/
  state/        exam controller, answer editor, calibration, setup
  trust/        IndexedDB, submit, playback, tamper test
  ui/           screens and components
tests/     Vitest unit tests      e2e/  Playwright end-to-end test
docs/      demo script, design, architecture, testing, pitch notes
```

More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/DESIGN.md](docs/DESIGN.md) · [DECISIONS.md](DECISIONS.md)

## Dependencies, and what happens if they fail

| Depends on | Cost | If it fails or becomes costly |
|---|---|---|
| Chrome/Edge speech recognition | Free, built into the browser | Switch to on-device mode where available, then typed input. Round 3: a self-hosted open-source speech model. |
| Browser text-to-speech | Free | Bolpen shows the text on screen and plays a tone instead. |
| Open-source libraries | Free (MIT, Apache-2.0, ISC, OFL, LGPL/MIT) | Bundled at build time; nothing loads from a CDN at runtime. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). |
| Hosting | None needed | One Docker container on the exam centre's own computer. |

No paid APIs, no keys and no external hosting.

## Honest limitations

- Voice works in Chrome and Edge only (other browsers can use Type instead).
- Audio goes to the browser's cloud speech service by default.
- Accuracy depends on the speech engine and the student's voice and room.
- Freehand biology drawing is limited to labelling outlines.
- Capital-letter variables (V = IR) are written in lower case, because Chrome capitalises words unpredictably.
- **Not yet approved by any board.**

## Roadmap (Round 3)

More Indian languages · a self-hosted speech model · full calculus · a locked exam-hall device · an invigilator dashboard · voice coding mode for programming exams · college pilots.

## Licence

MIT, see [LICENSE](LICENSE). Third-party licences: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Team

[Team member names and roles: to be filled in by the owner]
