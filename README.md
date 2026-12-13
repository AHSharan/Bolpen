# Bolpen

[![CI](https://github.com/AHSharan/Bolpen/actions/workflows/ci.yml/badge.svg)](https://github.com/AHSharan/Bolpen/actions/workflows/ci.yml)

**Bolpen writes and draws exactly what you say. Nothing more.**

A voice-first exam scribe for students who cannot hold a pen: a scribe that never adds a word, never forgets one, treats every student the same, and proves it.

**Try it live: https://bolpen.onrender.com** (in Chrome or Edge on a computer; press Take the 5-minute guided tour, then say each line or press Show me). It is a free server, so the first visit after a quiet spell takes about a minute to wake up.

Demo video: https://youtu.be/dGN1C73D59Y

Built for **India Runs on Voice** (Scaler × Wispr Flow), Round 2, theme: inclusive education.

![Bolpen exam screen with the guided demo](docs/img/11-guided.png)

---

## Try the demo (5 minutes)

> **This repository runs in demo mode by default.** Demo mode means a sample paper, a demo exam centre with its own signing key, no start code needed, and a tamper-test button for reviewers. A real exam uses the same app with `DEMO_MODE=false` (see [Demo mode and exam mode](#demo-mode-and-exam-mode)).

```bash
docker compose up
```

Open **http://localhost:3000** in **Chrome or Edge**. The front page asks one thing, who you are: **Student**, **Teacher** or **Invigilator** (see [Three spaces](#three-spaces-student-teacher-invigilator)). Beside them, the **Demo exam room** lists today's eight exams (Science and Maths in English; science and maths in Hindi, Marathi, Telugu, Gujarati and Kannada; a GATE-style paper; a JEE Main-style paper in three parts), each with **Invigilate** (the board, in a second tab) and **Sit** (this laptop as the exam computer), so a whole centre exam runs on one laptop: candidates 00001 to 00008, all born 01-01-2010. Under them, one line of demos:

1. **Take the 5-minute guided tour** (recommended; also under Student → Try a sample exam). A small coach beside the exam paper walks through 9 steps: speak an answer, science written as science, fix a word by voice, a refused "write the answer for me", maths with words, drawing a triangle by voice and hearing it read aloud, multiple choice, a number with the calculator, numbered points, submitting, the signed sheet, and the tamper test. Each step shows the exact sentence to say. **No microphone? Press Show me** and the step plays itself through the same pipeline as speech.
2. **Or try the sample exam on your own.** 6 easy Class X questions, the calculator, a 15-minute timer plus 5 minutes of compensatory time. Say "help" at any time for everything you can say.
3. **Or see a finished answer sheet.** The whole demo paper fills itself in (about 20 seconds), is submitted and signed, and opens the answer sheet, so you can see the end product straight away.

Lines played by **Show me** or the finished-sheet demo are recorded as typed input and the answer sheet says so ("N played by the guided demo"). Nothing is hidden.

### The demo paper

A sample written for this demo in the style of a Class X board paper (not a real board paper):

| | Question | Shows |
|---|---|---|
| Q1 · 3 marks | Why do we see lightning before we hear thunder? Explain in two or three sentences. | Dictation, science notation (3 × 10⁸ m/s), editing in the middle, a refused request |
| Q2 · 3 marks | Solve 2x + 6 = 14. Show your steps. | Words and maths on one line: "Subtract 6 from both sides, 2x = 8" |
| Q3 · 3 marks | Draw a right-angled triangle ABC with the right angle at B, and label its three corners. | Points on a grid, "triangle ABC" joins them, the right angle marked, "label line 1 as 5 cm", read-aloud |
| Q4 · 1 mark | Which gas do plants take in to make their food? | Multiple choice by voice, and a change of mind |
| Q5 · 1 mark | A car travels 120 km in 2 hours. What is its average speed in km per hour? | A number answer, with the calculator open beside it ("calculate 120 divided by 2") |
| Q6 · 2 marks | Name two ways to save water at home. | Numbered points ("first point …", "next point …") and words added in the middle |

The exact phrases for every question are in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) (that file is also the end-to-end test). For a Hindi answer, a proof, the quadratic formula, a circuit, a graph and an exact construction, load **Science and Maths, Class X · longer sample** in **Set up one laptop**; the same file has its phrases.

## Three spaces: student, teacher, invigilator

Each person signs in to their own space, with its own navigation and colour. The demo has no passwords: a student chooses their name from the class list, and teachers and invigilators sign in with a demo account. Nothing about the sign-in leaves the computer. **Sign out** goes back to the front page.

| Space | Places | What it is for |
|---|---|---|
| **Student** | Coming up · Practice · My sheets | Exams set for you (when, how long, with your compensatory time). **Enter the exam room** opens the candidate login: roll number and date of birth. A sample exam with the guide. Notebooks for practice. Your signed answer sheets. |
| **Teacher** | Papers · Students · Exams · Results | Make papers (speak, type, or from photos), keep the class list (with dates of birth) and each student's allowances and accessibility profile, set an exam (paper, students, date and time, duration, compensatory time, lock mode, camera), and open submitted sheets on the verify page. |
| **Invigilator** | Today's exams | Open an exam: the board shows who has logged in ("6 of 8 ready"). **Start exam** starts every computer at once; **Lock all**, **Unlock all**, **Pause all**, **+10 min all** and **End exam for all** control them. Before the start, **Settings** on a candidate's card checks and changes that computer's settings. **Set up one laptop** is the single-laptop exam (no class list needed). |

The centre's data is plain JSON in `DATA_DIR/centre/` (students, papers, exams); what each computer is doing during an exam is kept in memory. A new centre starts with a sample class of eight in 10 A, the sample papers and an exam today; in demo mode `POST /api/centre/reset` restores it. The API is listed in [shared/centre.ts](shared/centre.ts).

## Main features

- **Writes exactly what is said**, in English or Hindi, the moment the browser confirms it. Punctuation is dictated. "um" and "uh" are never written.
- **Full stops after pauses**: pause for about 1.4 seconds after a sentence and Bolpen ends it with a full stop (। in Hindi), as dictation apps do, so the student need not say "full stop" every time. It is not a setting anyone has to find: the full stop is simply there, "undo" removes it like any other change, and the answer sheet lists every full stop added this way. A fixed rule, not AI; "stop adding full stops" (or "turn off auto punctuation") turns it off by voice.
- **Three spaces**: student, teacher and invigilator, each with its own sign-in, navigation and colour; teachers set exams for chosen students, students log in at the exam computer with roll number and date of birth, and the invigilator starts every computer at once, as in a computer-based test centre.
- **Speak the paper (works with Wispr Flow)**: in the teacher's New paper (or Set up one laptop), a teacher dictates the whole question paper the way they would read it out ("Question 1, 3 marks. … Question 2, 1 mark, multiple choice. … Option A, … Option B, …"; also "multiple select" and "numerical answer"), with Wispr Flow or Bolpen's microphone, and sees the questions, marks, type and language appear; "Use this paper" loads it. Hindi ("प्रश्न 1, 2 अंक"), Marathi and Gujarati questions are recognised by their script. Fixed rules: the teacher's words are kept exactly.
- **Numbered points and breaks, said mid-sentence**: "first point …", "point 2 …" or "next point …" starts a numbered point (1., 2., 3.); "new para", "new line" and "line break" work in the middle of a sentence, with no pause. Also in Hindi ("पहला पॉइंट", "नया पैरा", "अगली लाइन"), Marathi ("दुसरा मुद्दा", "नवीन परिच्छेद"), Gujarati ("બીજો મુદ્દો", "નવો ફકરો") and Telugu ("కొత్త పేరా"). Words like "firstly" or "the first point is" stay as words.
- **Science written as science**: "I is proportional to 1 over lambda to the power 4" → I ∝ 1/λ⁴; "c equals 3 times 10 to the power 8 metres per second" → c = 3 × 10⁸ m/s; CO2 → CO₂. Ordinary sentences are left alone.
- **Maths by voice**, with words and maths on the same line for proofs ("In △ABC, ∠B = 90°").
- **Exact diagrams by voice**: points, lines, circles, ovals, squares, polygons, arcs, angles, constructions, graphs, circuits, optics and flowcharts. Every shape is numbered, so "label line 2 as mirror" works; labels sit right next to what they name; the grid can be resized; "describe the diagram" reads the drawing aloud.
- **Editing anywhere by voice**, like Dragon or Voice Control: move the cursor, insert, select, replace, correct from the engine's other guesses. Deleting only ever touches the words next to the cursor, or asks which one.
- **Multiple choice**: "option B" or "the answer is C" ticks an option; anything else said is rough work, in words, maths or a diagram.
- **Multiple select and numerical answer**: "options A and C", "add B", "remove A" for questions where more than one option can be right; a number said ("two point five", "minus 3.75", "दो दशमलव पांच") or entered on a GATE-style keypad for numerical answers. In all six languages, and every change is in the signed record.
- **A GATE/JEE-style exam screen**: a question palette where each status (not visited, not answered, answered, marked for review, answered and marked for review) has its own shape, colour and name; Back, Clear response, Mark for review and next, Save and next and Submit, by tap or by voice; "how many are left?" says the counts; Submit shows a summary first. A paper in parts (Physics, Chemistry, Mathematics) has a tab for each, with the palette grouped by part; "go to part B", "next section", "go to chemistry" and "भाग ब" move there. GATE-style and JEE Main-style sample papers are one click away.
- **Question papers from photos**: the invigilator draws a box around each printed question, and the student sees it exactly as printed. No OCR and no AI.
- **No AI writes anything.** No LLM APIs at all. Requests for answers are refused, said aloud, and recorded.
- **Lock mode, a live board and an optional camera**: leaving the exam (Esc, another tab, Alt+Tab) covers it at once until the invigilator unlocks it (from the live board in a centre exam; with the start code on a single laptop); every lock is on the answer sheet. The board shows each candidate's state, question, words and time left, with Unlock, Pause and +5 min, and Lock all and Unlock all. See [Lock mode and proctoring](#lock-mode-and-proctoring) for what a web page can and cannot stop.
- **A signed, tamper-evident record**: every utterance, command and edit in a hash chain, the student's own voice for each sentence, an Ed25519 signature, a cover summary like the UK scribe form, and a verify page that names the exact event that changed.
- **Accessible by design**: one main action per screen, everything by voice (no mouse needed), one **Settings** panel on every screen (the gear, or say "settings") with light, dark and high-contrast themes, a choice of paper colour (cream by default, or peach, yellow, blue or white: warm tints read fastest in a study of 341 readers, 89 with dyslexia, and the British Dyslexia Association advises against pure white), large print (18 pt, and 24 pt bold, the sizes of JCQ modified enlarged papers), line spacing, the Atkinson Hyperlegible font, colour-blind-safe status colours and reduce motion; also by voice ("peach paper", "dark mode", "bigger text", "speak slower"). A teacher sets each student's **accessibility profile** once, and it is in place at the exam computer from the candidate login. A screen-reader live region, compensatory time, and calm recovery when there is no microphone. See [Settings and accessibility profiles](#settings-and-accessibility-profiles).
- **Picture descriptions, written by people**: a teacher describes each question picture in words (short and detailed), and a blind or low-vision student hears it with the question, or on asking ("describe the picture", "more detail"). Nothing is generated. See [Picture descriptions](#picture-descriptions).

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

## How Bolpen compares

Voice typing and maths dictation are good everyday tools. They were not made to prove, to an examiner, that nobody added a word.

| | **Bolpen** | A human scribe | Voice typing (Google Docs, Windows Voice Access) | Maths dictation ([EquatIO](https://support.texthelp.com/help/speech-input-commands-for-equatio)) | AI chatbots |
|---|---|---|---|---|---|
| Writes only the student's words | **Yes** | Depends on the scribe | Yes | Yes | No, it writes its own |
| Maths as Indian students say it ("x square", "under root", "whole square") | **Yes** | Yes | No maths | Not in its command list | Not for exams |
| Diagrams by voice: circuits, graphs, constructions | **Yes** | The scribe draws | No | No | Not for exams |
| Fix any word by voice | **Yes** | By asking the scribe | Yes | No edit commands listed | Not for exams |
| Refuses "write the answer for me" | **Yes, and records it** | Should refuse | Types it as words | No | Writes the answer |
| A signed, tamper-evident record of every word | **Yes** | No | No | No | No |
| Each sentence playable in the student's own voice | **Yes** | No | No | No | No |
| Cost | **Free for students** | A trained person per student | Free | Commercial | Free or paid |

From each product's public documentation, November 2026. EquatIO's speech commands list "open bracket" and "fraction" but not "under root" or "whole square".

## What it does

One journey, one main button per screen:

| | |
|---|---|
| **1. Start.** Who you are (student, teacher, invigilator) and, in the demo, today's exams with **Invigilate** and **Sit**. In a centre exam the student logs in with roll number and date of birth and waits for the invigilator's Start; on one laptop, the invigilator's 4-digit code (by voice or keyboard). | ![home](docs/img/01-home.png) |
| **2. Answer by voice.** Text in English or Hindi, maths, graphs, circuits and constructions, on one paper sheet. Every action appears in the dock with Undo; "move after …", "insert … after …", "select …" edit anywhere. | ![text](docs/img/02-text.png) |
| **3. Finish and review.** Bolpen lists questions with no answer and words it was unsure about, then asks: "Are you sure? Say 'yes submit' or 'no'." | ![review](docs/img/07-review.png) |
| **4. A signed answer sheet.** A print-ready A4 sheet with a cover summary, a fingerprint, the centre's Ed25519 signature and a QR code. Click any sentence to hear the student say it. | ![sheet](docs/img/08-sheet.png) |
| **5. Verify.** Green if untouched. Red if even one character was changed, naming the exact event. | ![verify](docs/img/10-verify-tampered.png) |

Everything secondary (type instead, keyboard edit, focus mode, text size, theme, paper colour, on-device speech, calibration) is one quiet menu away, and most of it can also be said ("bigger text", "dark mode", "peach paper"). See [docs/DESIGN.md](docs/DESIGN.md) for the audit and the HCI principles behind it.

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
| `delete the word before` · `delete the next word` · `delete that` | Removes only the word next to the cursor (never a whole sentence) |
| `change planet to Earth` · `after blue insert light` · `select sentence 2` | Other natural ways to say the same edits |
| a word appears more than once | The one next to the cursor is used, then the nearest one in the same sentence; only if it is still unclear do numbers appear (say `number 2`) |

Commands are a small word-by-word grammar (a verb, a target, its words), not one large regular expression, so phrasing can vary: `can you move the cursor after blue please`, `get rid of planet`, `take me to the end of sentence 1`. Ordinary sentences that happen to start with "add", "put" or "remove" stay dictation: a long utterance or one with spoken punctuation is never treated as a command.

Hesitations such as `um` and `uh` are never written (a fixed rule; the signed log keeps what was actually heard), and polite or natural phrasing works: `please go to the next question`, `can you read my answer`, `go back to the previous question`. Text appears the moment the browser confirms it.

## Maths mode

Bolpen understands maths the way Indians say it, in English, Hinglish and basic Hindi. It uses a [Peggy grammar](web/src/interpreter/math/grammar.peggy): the same words always give the same maths, and anything that does not fit is shown in amber with a hint, never guessed.

| You say | Bolpen writes |
|---|---|
| x **square** plus 2 x minus 15 equals 0 | $x^{2}+2x-15=0$ |
| x equals minus b **plus minus under root** b square minus 4 a c **end root all over** 2 a | $x=\frac{-b\pm\sqrt{b^{2}-4ac}}{2a}$ |
| a plus b **whole square** equals a square plus 2 a b plus b square | $(a+b)^{2}=a^{2}+2ab+b^{2}$ |
| **bracket** x plus 5 **close bracket bracket** x minus 3 **bracket** equals 0 | $(x+5)(x-3)=0$ |
| sin **square** theta plus cos square theta equals 1 | $\sin^{2}\theta+\cos^{2}\theta=1$ |
| a **by** b · 1 **upon** 2 · **fraction** a plus b **by** 2 **end fraction** | $\frac{a}{b}$ · $\frac{1}{2}$ · $\frac{a+b}{2}$ |
| x **raise to** n · sin **inverse** x · x **sub** 1 | $x^{n}$ · $\sin^{-1}x$ · $x_{1}$ |
| x वर्ग प्लस 2 x बराबर 0 | $x^{2}+2x=0$ |
| H 2 plus O 2 **gives** H 2 O | $\mathrm{H_2}+\mathrm{O_2}\rightarrow\mathrm{H_2O}$ |
| by Pythagoras theorem comma AC square equals AB square plus BC square | By Pythagoras theorem, $AC^{2}=AB^{2}+BC^{2}$ |
| in **triangle** ABC comma **angle** B equals 90 degrees | In $\triangle ABC$, $\angle B=90^{\circ}$ |
| y **is proportional to** x · x **is approximately** 3.14 | $y\propto x$ · $x\approx 3.14$ |

**Words and maths together.** A line of working can mix words and maths, as in a proof. Bolpen cuts the line into the longest pieces its maths grammar accepts completely; everything else stays as words, exactly as said. Plain words are a line of their own ("Hence proved"). A line that was clearly meant as maths but does not parse is still shown in amber with a hint, never hidden as words.

**Science inside written answers.** In text mode the same grammar finds clear science inside a sentence (a relation such as =, ∝ or ≈, an explicit power, a root, or "1 over λ") and writes it in scientific notation: "I is proportional to 1 over lambda to the power 4" → I ∝ 1/λ⁴, "10 to the power minus 9 metres" → 10⁻⁹ m. Chemical formulas get subscripts (CO₂, C₆H₁₂O₆), and between formulas "plus" and "gives" become + and →. "Speed equals distance over time" stays words: only symbols become symbols.

Each utterance continues the current line until "next step". Steps line up on "=". "read equation" reads the line back in a canonical form ("x squared plus two x minus fifteen equals zero"). The same parse feeds math.js for plotting graphs.

**Fixing working by voice.** `replace 2x with 4x` or `change 3 to 4` changes the newest line that has those words, even an earlier step. `delete last term`, `scratch that` and `delete last line` remove the end. A line that starts like an instruction Bolpen does not know ("go to the first equation") is not written into the working; Bolpen says which commands it knows, and `literally …` writes the words anyway.

![maths](docs/img/03-maths.png)

## Diagram mode

A visible chessboard grid (columns A–J, rows 1–10, 1 square = 1 cm), which the student can resize up to 20 × 20. Every command is explained, animated, undoable, and logged with the student's audio.

| Kind | Say |
|---|---|
| Points and lines | `point P at C3` · `point at C3` · `line from A to B` · `draw a line between B2 and F6` · `dashed line from A to B` · `arrow from A to B` |
| Shapes | `circle centre E5 radius 3` · `oval from B3 to H7` · `oval centre E5 width 6 height 4` · `rectangle from B2 to F6` · `rectangle at B2 width 5 height 3` · `square at B2 side 4` · `semicircle centre E5 radius 3` · `arc centre O radius 2 from 0 to 90 degrees` · `hexagon centre E5 side 2` · `quadrilateral ABCD` |
| Numbered shapes | Every shape gets a small number on the board (`line 1`, `circle 2`, `oval 1`, `wire 3`), so it can be named: `label line 1 as mirror` · `delete circle 2` · `label the second line as normal`. `hide numbers` / `show numbers`. The numbers never appear on the answer sheet. |
| Labels | `label A nucleus` (next to point A) · `label line 1 as 5 cm` (beside the middle of the line) · `label the resistor R` (beside the symbol) · `label it heart` (the last shape drawn) · `write aorta at D4` (exactly at D4) · `label all parts` · `move label nucleus to D4`. Labels go on the side with the most free space. |
| The board | `grid 15 by 15` · `bigger grid` · `smaller grid` · `hide the grid` · `describe the diagram` (reads the whole drawing aloud; also a button) |
| Graphs | `draw axes` · `x from minus 3 to 3` · `plot y equals x square minus 4` · `mark point 2 comma 0` |
| Exact constructions | `line AB 5 centimetres` · `angle ABC 60 degrees` · `line BC 6 centimetres along that ray` · `triangle ABC with sides 5 6 7` · `perpendicular from P to AB` · `parallel to AB through C` · `bisect AB` · `tangent from P to circle O` |
| Circuit parts | `cell at C7` · `battery` · `resistor` · `bulb` · `ammeter` · `voltmeter` · `galvanometer` · `switch` · `key` · `rheostat` · `diode` · `LED` · `fuse` · `capacitor` · `earth` · `resistor at E8 vertical` |
| Placing beside | `resistor to the right of the cell` (3 squares unless a distance is said) · `ammeter 2 squares below the resistor` · `bulb to the right` (of the last part) · `switch between B5 and H5` · `point Q 2 squares above P` |
| Wiring | `connect them in series` (one loop, in the order the parts were drawn) · `connect the cell to the resistor` · `complete the circuit` · `voltmeter across the resistor` (placed outside the loop and wired in parallel) · `wire from B2 to F2` (a wire by hand). The student chooses every part and where it goes; Bolpen only draws the wires, at right angles and never through a part, and re-routes them when a part moves or turns. |
| Optics | `convex lens at F5` · `concave mirror` · `prism` · `principal axis` · `focus F at H5` · `ray from A to B` (with a direction arrow). Rays are always drawn one by one, as the student says them. |
| Flowcharts | `box A start` · `diamond C is it even` · `arrow A to B` · `arrow C to D label yes` |
| Editing | `move P to D5` · `move it 2 squares right` · `move the bulb below the cell` · `make circle 1 bigger` · `turn the resistor` · `make the bulb upright` · `delete line AB` · `delete line 2` · `delete point P` · `delete it` · `mark angle ABC` · `undo` · `clear diagram` (asks first) |

| Circuit | Graph | Construction |
|---|---|---|
| ![circuit](docs/img/04-circuit.png) | ![graph](docs/img/05-graph.png) | ![construction](docs/img/06-construction.png) |

A question can provide a blank outline for labelling (`outline: heart` in the paper). Bolpen never provides ready-made answer diagrams.

## Maths and diagrams in Hindi and Marathi

On a Hindi or Marathi question, Chrome writes what the student says in Devanagari, English maths words included ("एक्स स्क्वेयर"). In maths and diagram mode Bolpen reads such a line back word by word, with a fixed table, as the English its grammars already know. Hindi and Marathi put the place word after its noun and the verb last, so those words move to where English has them: "सेल के दाईं ओर" is "to the right of the cell", and Marathi's joined endings are split off first ("सेलच्या उजवीकडे"). Words not in the table, such as a label's text, stay exactly as said. English lines are not touched.

| You say | Bolpen writes |
|---|---|
| एक्स स्क्वेयर प्लस 2 एक्स माइनस 15 बराबर 0 | $x^{2}+2x-15=0$ |
| एक्स स्क्वेअर अधिक 5 एक्स वजा 6 बरोबर 0 (Marathi) | $x^{2}+5x-6=0$ |
| x का वर्ग धन y का वर्ग बराबर z का वर्ग | $x^{2}+y^{2}=z^{2}$ |
| अंडर रूट बी स्क्वेयर माइनस 4 ए सी एंड रूट · 16 का वर्गमूल | $\sqrt{b^{2}-4ac}$ · $\sqrt{16}$ |
| एक्स की घात 3 · ए बटा बी · x को 2 से भाग दो | $x^{3}$ · $\frac{a}{b}$ · $x\div 2$ |
| साइन थीटा बराबर 1 बटा 2 · x 5 से बड़ा है | $\sin\theta=\frac{1}{2}$ · $x>5$ |
| तीन एक्स प्लस पांच बराबर बीस · दोन क्ष अधिक तीन बरोबर नऊ | $3x+5=20$ · $2x+3=9$ |

| You say | Bolpen draws, as if you said |
|---|---|
| बिंदु A C3 पर · बिंदू A C3 वर · बिंदु ए सी 3 पर | `point A at C3` |
| रेखा A से B तक · रेषा A पासून B पर्यंत | `line from A to B` |
| वृत्त केंद्र E5 त्रिज्या 3 · वर्तुळ केंद्र E5 त्रिज्या 3 | `circle centre E5 radius 3` |
| सेल C7 पर | `cell at C7` |
| रेज़िस्टर सेल के दाईं ओर · रेझिस्टर सेलच्या उजवीकडे | `resistor to the right of the cell` |
| सबको सीरीज़ में जोड़ो · सर्व सिरीजमध्ये जोडा | `connect them in series` |
| वोल्टमीटर रेज़िस्टर के पार | `voltmeter across the resistor` |
| सभी भागों को लेबल करो · A को नाभिक लेबल करो | `label all parts` · `label A as नाभिक` |
| इसे 2 खाने दाएं ले जाओ · याला 2 घरे उजवीकडे हलवा | `move it 2 squares right` |

**x or one?** Hindi recognition often writes "एक" (one) where the student said "एक्स" (x). Where a letter is far likelier ("एक स्क्वेयर", "2 एक", "एक बराबर 4"), or when Chrome's other guesses differ only by एक and एक्स (or 1 and x), Bolpen writes the likelier reading and asks, aloud and on screen, "x or one?". Saying "x" (or "एक्स") or "one" (or "एक") fixes the line; saying anything else carries on.

## Trust and integrity

- **No AI writing, anywhere.** No LLM APIs at all. Every conversion is a fixed rule, the same for every student. Short requests such as "write the answer for me" or "उत्तर लिख दो" are blocked and logged; normal content such as "The answer is 5 because…" is not.
- **Hash chain.** Every utterance, command and edit is an event. Each event's SHA-256 covers its canonical JSON and the previous event's hash, starting from a hash of the session header (paper, candidate, centre, start time, app version, calibration profile).
- **Centre signature.** On submit, the server recomputes the whole chain, rejects any mismatch, and signs the final hash with the centre's Ed25519 key.
- **Cover summary** like the UK scribe form: punctuation dictated, full stops added automatically after pauses (each one listed under its answer), letter-by-letter spellings, drawing commands, keyboard use, typed input, blocked requests, paste attempts, focus changes, corrections active, compensatory time used.
- **The student's own voice.** Each utterance is saved as a 16 kHz WAV with its SHA-256 in the log. On the sheet, clicking a sentence plays it.
- **Verify page.** `/verify/<id>` or upload a `.bolpen.json`. Green when untouched; red naming the first broken event and what changed. The demo's **Tamper test** button changes one character to show it.
- **Exam hygiene.** Spellcheck and autocorrect off, paste blocked and logged, fullscreen requested, leaving the window logged, timer with spoken warnings at 10 and 5 minutes, auto-submit at time-up. Every input is saved to IndexedDB, so a refresh never loses work. With lock mode on, leaving the exam locks it (below).

## Lock mode and proctoring

- **A centre exam runs like a computer-based test centre** (JEE Main, for example). There is no start code. At each computer the candidate opens **Enter the exam room** and logs in with roll number and date of birth; a wrong one is refused. The computer goes full screen and locked into a waiting room: name, roll number, exam, paper language, duration (with compensatory time), the scheduled start, a short "Before you begin" list and a microphone check. The board shows each candidate as **Not logged in** or **Ready**, and "6 of 8 ready". **Start exam** (it asks first if someone is not ready) records the start time on the server, and every waiting computer starts within about 2 seconds, its clock counting from that time, so everyone ends together (plus each candidate's compensatory time and any time added). A candidate who logs in after the start goes straight into the exam with the time left. **End exam for all**, or the clock running out, submits every computer's answers, and each shows "Your exam is over. Your answers are saved and sent."
- **Lock mode** (on by default in Invigilator setup; off in the guided demo). The exam runs in full screen. Leaving it (Esc out of full screen, another tab, Alt+Tab, the window losing focus) covers the exam at once with "Exam paused" and stops listening. In a centre exam only the invigilator unlocks it, from the board (**Unlock**, or **Unlock all**); the screen says "Your invigilator has been told." and has no code box. **Lock all** covers every computer at once. An exam on one laptop has no board, so there the invigilator types the exam's start code on the laptop, and can add time while unlocking. After three wrong codes the lock screen waits 30 seconds; every wrong code is recorded.
- Copy, cut, paste, the right-click menu, dragging and dropping, and selecting text outside the answer are blocked. Back is caught, and the browser asks before the tab is closed or reloaded. A reload opens the exam locked.
- The exam clock keeps running while the exam is locked, as in a real hall; the invigilator can add time. A pause from the invigilator stops the clock, and it starts again on resume.
- Every lock and unlock (why, how it was unlocked, for how long), wrong codes, blocked copying, Back and closing, and the invigilator's start, locks, pauses, added time and end go into the hash-chained record. The cover summary says it plainly: "Left the exam window 2 times, locked for 1 min 10 s".
- **Live board.** In an exam set by the exam centre, each computer checks with the centre every second (every 5 seconds while the centre cannot be reached), and at once on a lock, an unlock, another question or a submit: state, question, words written, time left, times it left the window (leaving the waiting room before the start is recorded but not counted). The invigilator's board (in the exam room, or `/board/<examId>`, refreshed every second) shows a card for each candidate in a clear colour, an alert at the top for anyone who locks, and **Unlock**, **Pause** / **Resume** and **+5 min** for each candidate, with **Lock all**, **Unlock all**, **Pause all**, **+10 min all** and **End exam for all** (it asks first). With no connection the exam carries on as before; the board shows "Not connected" after 15 seconds.
- **Camera** (optional, off by default). The student is asked first: "This exam uses your camera. Your invigilator sees a small picture every 30 seconds." A small self-view shows in a corner. In an exam set by the exam centre, a JPEG about 240 px wide goes with the live status every 30 seconds. Only its SHA-256 goes into the record; the picture is never stored in the answer sheet, and goes only to the centre's own server. The camera being turned off or not allowed is recorded and shown on the board. There is no face detection and nothing automatic: a person looks.
- **Honest limits.** A web page cannot lock the whole computer: it cannot block Alt+Tab, the Windows key, other apps, a second screen or a phone. In a real centre each computer runs Bolpen in Chrome kiosk mode (or a managed exam browser), so there is no address bar, no tabs and no Esc out of full screen; Bolpen detects, locks and records every escape, and the invigilator controls every computer from the board. For example `chrome --kiosk https://your-centre.example/exam-room/<examId>` (on Windows: `"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk https://your-centre.example/exam-room/<examId>`). For a full lockdown of the operating system as well, use a locked-down device (Windows Assigned Access, or a managed Chromebook in kiosk mode). Lock mode does not replace the invigilator in the room.

## Settings and accessibility profiles

- **One Settings panel.** The gear in the header of every screen (the three spaces, the waiting room and the exam) opens it at the side of the screen; so does saying "settings" or "open settings" ("close settings" or "close" shuts it). It is a modal dialog: the keyboard stays inside it, Esc closes it and the focus goes back to the gear (in a locked exam Esc also leaves full screen, so close it with × or by voice there), and every choice is a labelled radio button, checkbox or list. Everything applies at once and is kept in this browser.
  - **Display**: theme (automatic, light, dark, high contrast); paper colour (white, cream, peach, yellow, blue; in high contrast the tint stays, with black ink and black lines); text size (standard, large print 18 pt, large print 24 pt bold: the question paper is set at those sizes, as JCQ modified enlarged papers are, and the rest of the screen grows a little); the answer's own size (bigger and smaller, also by voice); line spacing 1, 1.5 or 2; the standard font or Atkinson Hyperlegible (Braille Institute, SIL Open Font License, bundled); colour-blind-safe status colours (blue for good and vermilion for a problem, after Okabe and Ito, instead of green and red); reduce motion; focus mode in the exam.
  - **Reading**: the reading voice (the language's Piper voices and the browser's voices), reading speed, reading questions aloud automatically, picture descriptions off, short or detailed, the voices saved on this laptop with their size and **Remove**, and **Compare voices** (see [Reading voices](#reading-voices)).
  - **Voice**: a microphone test with a level meter, the speech engine (Chrome or ElevenLabs, when the server offers it), the answer language and on-device speech in the exam, and "What can I say?".
  - **Language** (in the exam): the answer language, from those the exam allows, and with it the reading voice.
  - **Every setting by voice, on any screen**: "increase the font", "large print", "dark mode", "high contrast", "yellow paper", "more line spacing", "easier to read font", "colour blind mode", "reduce motion", "focus mode on", "read aloud on", "slower", and the same in simple Hindi ("फॉन्ट बढ़ाओ", "डार्क मोड"). Only these exact phrases said on their own count, so a sentence of an answer never changes the screen. While Settings or Help is open, everything said goes to that panel and nothing is written into the answer behind it.
  - The menus keep only places (Home, the three spaces, checking an answer sheet), Sign out and, in the demo, Reset the demo.
- **A student's profile.** In **Students**, next to compensatory time, the teacher sets any of these for a student (anything left "Not set" stays at the everyday value). A paper can carry display defaults too (for example large print for everyone sitting it), set in **New paper**; a student's own profile wins over the paper's. At the exam computer the profile is put in place at the candidate login, so the waiting room is already in the student's settings, and it is written into the hash-chained record (`settings_applied`).
- **The invigilator, before the start.** Each waiting candidate's card on the live board shows the settings that computer is using, and a **Settings** button opens them; **Apply now** changes them on that computer within about two seconds, and the record says the invigilator did it. Once the exam has started the settings stay as they are: the server refuses a late change, the computer ignores one, and in the exam the student can still change the text size and the reading speed (and nothing that weakens lock mode).
- **One laptop.** **Set up one laptop** has the same profile for its one candidate, in place from the moment the laptop is handed over.
- The themes, paper colours and colour-blind-safe colours are chosen to keep WCAG 2.2 AA colour contrast in every combination; the axe-core tests check high contrast in large print on every paper colour, each paper colour in the light theme and the colour-blind-safe colours, and the layout at 1366 × 768 and 390 px.

## Picture descriptions

A student who cannot see a question's picture hears it described, in the teacher's words. Bolpen never writes a description itself: there is no image recognition and no AI.

- **In the paper**, after the question, a short and a detailed description:
  ```
  Q2 [3 marks]: The graph shows the distance a trolley travels. Find its speed.
  describe: A straight-line graph of distance against time.
  describe-more: Title: Distance and time. The x-axis shows time from 0 to 10 seconds. The y-axis shows distance from 0 to 50 metres. Key points: the line rises steadily from 0 to 50 metres.
  ```
  Both are part of the paper, so they are in the paper's fingerprint and the signed record.
- **Saying them, in seconds.** Under each question picture, in the photo builder and in **New paper**'s check, one microphone button: tap **Say what the picture shows**, say it, and the words become the short description; listening ends by itself when the teacher stops. Tap again (**Say the detail**) and the words are added to the detailed description. Bolpen's own speech recognition, in the question's language, the same way as **Speak the paper**; Wispr Flow can still type into either field, and both can be typed or corrected by hand. **Hear it** beside each field plays it exactly as the student will hear it: "Picture: …", through the reading layer, in the chosen reading voice.
- **Writing them.** The same two fields take typing. Fixed templates for a graph (title, axes and ranges, key points), a circuit (parts and how they connect), a table (rows, columns, values) and anything else (what it shows and why it is there) follow the NCAM/WGBH *Guidelines for Describing Images for Assessments*. As those guidelines say, the writer should know the subject and must not give away the answer; one short line beside the fields says so. A spoken paper can carry them too: "Picture description, …. Detailed description, …." at the end of the question.
- **In the exam**, for a student whose profile (or the one-laptop setup) has picture descriptions on, reading a question aloud also reads its picture's description, short or detailed. "describe the picture" says it again, "more detail" gives the detailed one; in Hindi "चित्र का वर्णन करो" and "और विस्तार से". The picture's alt text, for screen readers, is the short description. A picture with no description says plainly "This picture has no description." to that student; the invigilator's board shows nothing special.
- **Papers** lists the questions whose pictures have no description yet ("No picture description: Q2").

## Run it

```bash
docker compose up
```

Open **http://localhost:3000** in **Chrome or Edge** on a computer. The microphone works on `http://localhost` because browsers treat it as a secure context.

A phone works too (Chrome on Android), but it needs an `https://` address. A phone gives the microphone to one listener at a time, so there the microphone goes only to speech recognition: there is no level bar, and the sheet keeps the words but not the voice clips.

No keys, no `.env` and no internet are needed to run it, except Chrome's cloud speech. ElevenLabs can be offered as a second speech engine: put `ELEVENLABS_API_KEY=…` in `.env` (read by `npm start`) or in the host's environment, and **Settings → Voice → Speech engine** appears. Chrome stays the default and takes over if ElevenLabs stops. The key stays on the server. To try it without a microphone, use the guided demo's **Show me**, or **Type instead** with [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

### Demo mode and exam mode

| | Demo mode (default) | Exam mode (`DEMO_MODE=false docker compose up`) |
|---|---|---|
| Front page | Student, Teacher, Invigilator; guided tour, sample exam, finished sheet | Student, Teacher, Invigilator; **I have a start code** |
| Start | Straight into the sample paper | The invigilator's 4-digit start code, said or typed |
| Paper | The 7-question sample paper | The paper the invigilator enters in **Invigilator setup** |
| Calibration | Sensible defaults (optional 60-second calibration) | The student's saved calibration, or the 60-second calibration |
| Tamper test button | Shown on the verify page | Hidden |
| Signing key | The demo centre's own key, made on first start | The centre's key (also made on first start, kept in the data volume) |

### Making a question paper

In the teacher's space (**Papers → New paper**), or in **Set up one laptop**, speak the paper, type it (one line per question: `Q1 [3 marks] [lang: en|hi|mr|te|gu|kn] [mode: text|maths|diagram|mcq|msq|nat]: question`; complete Class X science and maths sample papers in Hindi, Marathi, Telugu, Gujarati and Kannada, each with written answers, maths working and multiple choice, and GATE-style and JEE Main-style papers, are one click away), or make it from photos:

> **Parts and sections** (optional). `part: Physics`, then `section: Section A, Multiple choice [4 marks] [mode: mcq] [negative: 1]`, before the questions in it. The section's marks, type and marks lost for a wrong answer go to all its questions, and a question's own tags win (`[negative: 1/3]`). `instructions: …` after either is printed before its first question and read aloud to students who have questions read to them. On **Type it**, **Add part**, **Add section** and **Add question** do this without the text, every heading and question has a form, and **Start from a pattern** lays out JEE Main, GATE, CBSE (Sections A to E) or CUET with the questions left to write. Exam bodies revise their patterns: check the notice for the year. A paper without parts works as before.

1. **Add pages**: photos or scans of the printed paper (JPG or PNG; save PDF pages as pictures first).
2. **Draw a box** around each question. That piece of the page becomes the question's picture, shown to the student exactly as printed, and printed on the answer sheet.
3. **Type or paste the question's words**, so Bolpen can read it aloud, and choose the marks, language and how it is answered (writing, maths working or drawing). Describe the picture, short and detailed, for students who cannot see it (see [Picture descriptions](#picture-descriptions)).
4. **Use these questions**, then start the session.

Bolpen does not read the pictures itself: there is no OCR and no AI, so the paper is exactly what the invigilator checked. The pictures are part of the paper, so the paper's fingerprint in the signed record covers them too.

### Multiple choice

A question with `[mode: mcq]` and an `options: A) volt | B) ohm | C) ampere | D) watt` line (or **Multiple choice** in the photo builder) shows its options as large buttons. The student says `option B`, `the answer is C`, `C is the answer`, `tick A`, just `B`, `option 2` or `the third option`, and `clear my choice` to untick; clicking works too and is recorded as typed. Anything else they say is **rough work**, written below and marked "not marked" on the sheet. Its three switches, **Writing**, **Maths** and **Diagram** (or `back to writing`, `maths`, `add a diagram`), are there on every type of question; in maths or on a diagram only words that name the option or the answer (`option B`, `the answer is 15`) change it, so working never does. A number on its own ("the answer is 4") is never read as an option, and an option that does not exist ticks nothing. The options are read aloud with the question, and the sheet shows the ticked one.

### Multiple select

`[mode: msq]` with an `options:` line (or **Multiple select** in the photo builder): one or more options can be right, and the boxes are square. The student says `options A and C` (exactly those), `add B` or just `B` (that one as well), `remove A`, or `clear`; tapping an option ticks or unticks it. In Hindi `विकल्प ए और सी`, `बी जोड़ो`, `ए हटाओ`; Marathi `पर्याय ए आणि सी`, `बी जोडा`, `ए काढा`; Telugu `ఎంపిక ఏ మరియు సీ`, `బీ జోడించు`, `ఏ తీసివేయి`; Gujarati `વિકલ્પ એ અને સી`, `બી ઉમેરો`, `એ કાઢો`. Every change is logged with what was ticked before and after, and the sheet shows every ticked option.

### Numerical answer

`[mode: nat]`: the answer is one number. The student says it (`2.5`, `two point five`, `minus 3.75`, `point zero five`, `the answer is 12`, `two lakh fifty thousand`; in Hindi `दो दशमलव पांच` or `ढाई`, Marathi `दोन दशांश पाच` or `अडीच`, Telugu `రెండు పాయింట్ ఐదు` or `రెండున్నర`, Gujarati `બે પોઇન્ટ પાંચ` or `અઢી`), or uses the on-screen keypad (digits, point, minus, Backspace, Clear) with a mouse, touch or the keyboard, or types into the box. Only a whole utterance that is one number is the answer: working said aloud ("6 over 2.4") is rough work. Bolpen reads a spoken number back, logs every change (by voice, keypad or keyboard) and shows the number on the sheet.

### The GATE/JEE exam screen

Under the answer: **Back**, **Clear response**, **Mark for review and next** and **Save and next**; at the end of the question palette, **Submit**. Each works by voice too: `previous question`, and the button's own words for the others (and in Hindi, Marathi, Telugu, Gujarati and Kannada, for example `सेव करो और आगे`, `पुनरावलोकनासाठी चिन्हांकित करा`, `సమాధానం తుడిచివేయి`, `કેટલા બાકી છે`, `ಉತ್ತರ ಅಳಿಸು`; in Hinglish `agla question`, `kitne question bache hain`). On a multiple-choice, multiple-select or numerical-answer question, `next` and `previous` on their own move too. The question palette shows each question's status by shape, colour and name, never colour alone: not visited (square), not answered (pentagon pointing down), answered (pentagon pointing up), marked for review (circle) and answered and marked for review (circle with a tick), with a legend and counts. Bolpen saves every word as it is said, so **Save and next** means "this answer is final" and takes off any review mark. `how many are left?` says the counts. **Submit** first shows a summary of the counts, reads it aloud, then asks "yes submit".

The **GATE-style sample paper** (in **Load a sample paper**, and in the teacher's papers) has two parts, General Aptitude (a sentence to complete, a word's meaning, numbers, a seating puzzle) and Engineering Mathematics (eigenvalues, a matrix whose determinant is 0, a limit, a quadratic, probability) with multiple choice (1 and 2 marks), multiple select and numerical answer questions, a blank to fill in read aloud as "blank", and states GATE's marking rule before its first question: a wrong multiple-choice answer loses 1/3 or 2/3 of a mark; multiple select and numerical answer have no negative marks. The **JEE Main-style sample paper** has Physics, Chemistry and Mathematics, each with Section A (multiple choice) and Section B (numerical), +4 and −1; it has 18 questions where the real paper has 75. Both are samples written for this demo, not real papers. The teacher's marks for choice and number questions follow the paper's own rule.

### A public demo on Render

The public demo runs at **https://bolpen.onrender.com**.

With `DATABASE_URL` set (a Postgres database), Bolpen copies its data folder into the database as it changes and restores it on start, so exams, sheets and the signing key survive the free plan's restarts; without it, files stay on the disk as before. It is deployed from the [render.yaml](render.yaml) Blueprint: one free web service built from the Dockerfile, in Singapore, with a health check. The free plan sleeps after 15 minutes without visitors (the next visit takes about a minute to wake it) and keeps no files across restarts, so demo sheets and the demo signing key are temporary. A real exam runs on the exam centre's own computer.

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
server/    Express: health, centre key, submissions, audio, verify; the exam centre (students,
           papers, exams, candidate logins, live statuses); serves the app
web/src/
  speech/       recognition engine, mic capture to WAV, text-to-speech (browser voices, and Piper
                voices in a worker), the reading layer (what a voice says), earcons
  interpreter/  commands, text formatter, cheat detector, math/ (Peggy grammar), diagram/
  state/        exam controller, answer editor, calibration, setup
  trust/        IndexedDB, submit, playback, tamper test
  ui/           screens and components
tests/     Vitest unit tests      e2e/  Playwright end-to-end test
docs/      demo script, design, architecture, testing, pitch notes
```

More: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/DESIGN.md](docs/DESIGN.md) · [DECISIONS.md](DECISIONS.md)

## Reading voices

Bolpen reads questions, options, picture descriptions and the student's own answer aloud. Reading aloud never writes or changes an answer.

- **Piper voices on this laptop.** Natural-sounding open-source voices ([Piper](https://github.com/rhasspy/piper)), run inside the browser: Cori (English), Rohan (Hindi), a Marathi voice, Padmavathi and Venkatesh (Telugu), a Gujarati voice and a Kannada voice. Each is 63 to 77 MB; the first one also brings Bolpen's voice engine (34 MB: ONNX Runtime and the espeak-ng phonemizer, served by Bolpen itself, never from a CDN). The text never leaves the laptop.
- **The browser's own voice** (Chrome's and Edge's, as before), when no Piper voice is saved for the language, or when the student picks it.

**When a voice downloads.** Only when it is needed, never when a page opens: when the student picks it under **Settings > Reading > Reading voice**, when the invigilator presses **Download the … voice (… MB)** under **Get ready for offline**, or the first time a Telugu, Gujarati or Kannada question is read aloud (Chrome has no voice for them; the words are shown until the voice is here). The dock shows the progress: "Downloading the Hindi voice, 41 of 97 MB". The voice comes from [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) on Hugging Face, is kept in the browser (Cache Storage) and then works with no internet. Hugging Face is the only other site Bolpen ever contacts, and only for this. Bolpen's server sets no Content-Security-Policy; behind a proxy that adds one, allow `connect-src 'self' https://huggingface.co https://*.hf.co` (downloads are redirected to Hugging Face's CDN), `worker-src 'self'` and `script-src 'self' 'wasm-unsafe-eval'`.

**Choosing.** **Settings > Reading > Reading voice** lists the language's Piper voices ("Cori (natural)", or "Rohan (natural, 97 MB to download)") next to the browser's voices, and remembers the choice. **Best available** shows who reads when nothing is chosen. **Reading speed** applies to both. If a Piper voice cannot run (no WebAssembly, no space, a failed download, sound blocked), Bolpen says so once and uses the browser's voice, or shows the words in the **Bolpen says** panel.

**Voices that stay.** A voice and the engine are downloaded once, with progress, and kept in the browser's Cache Storage, in caches of their own that a new version of Bolpen does not clear; the service worker serves the engine's files from there, so a voice reads with no internet after a reload. With the first voice saved, Bolpen asks the browser once (`navigator.storage.persist()`) to keep this storage when the disk fills up. **Settings > Reading** lists the voices on this laptop with their size, and **Remove** deletes one (the engine goes with the last voice).

**The reading layer.** Before any voice, Piper's or the browser's, reads exam text, Bolpen turns it into what should be said, the way students in India hear it in class ([web/src/speech/reading.ts](web/src/speech/reading.ts)). The words on screen never change.

| Written | Said (English) | Said (Hindi) |
|---|---|---|
| H₂O, CO₂, Ca(OH)₂, SO₄²⁻ | H 2 O, C O 2, C A (O H) 2, S O 4 2 minus | एच 2 ओ, सी ओ 2, … |
| x², y³, 10⁸, 10⁻³, (a + b)² | x squared, y cubed, 10 to the power 8, 10 to the power minus 3, A plus b, whole squared | एक्स का वर्ग, … 10 की घात 8 |
| 3 × 10⁸ m/s | 3 times 10 to the power 8 metres per second | 3 गुणा 10 की घात 8 मीटर प्रति सेकंड |
| 6 cm, 9.8 m/s², 37 °C, 500 nm, 10 Ω, 2 kΩ, 5 kg, 2 mol | 6 centimetres, 9.8 metres per second squared, 37 degrees Celsius, … | 6 सेंटीमीटर, 9 दशमलव 8 …, 37 डिग्री सेल्सियस |
| λ, θ, π, Δx, △ABC, ∠ABC | lambda, theta, pi, delta x, triangle A B C, angle A B C | लैम्ब्डा, थीटा, पाई, … त्रिभुज ए बी सी |
| ∝, ≈, ≤, ≥, ≠, √2, ± | is proportional to, is approximately, is less than or equal to, …, square root of 2, plus or minus | समानुपाती, लगभग बराबर, …, 2 का वर्गमूल |
| 1/2, ½, (x + 1)/2, 2:3 | 1 by 2, 1 by 2, x plus 1, all by 2, 2 is to 3 | 1 बटा 2, …, 2 अनुपात 3 |
| (a), (ii), ₹1,50,000 | part A, part 2, 1 lakh 50 thousand rupees | भाग ए, …, 1 लाख 50 हज़ार रुपये |

LaTeX from a maths line (`\frac{1}{2}mv^2`) is read the same way; a maths answer is read from its own spoken form. In Hindi, Marathi, Telugu, Gujarati and Kannada the same symbols are said in that language, Latin letters by their names in its script (x is "एक्स", "ఎక్స్", "એક્સ", "ಎಕ್ಸ್") and decimals with the language's word for the point. A question is read with its number and marks in its own language ("Question 3, 3 marks.", "प्रश्न 2, 1 अंक।"). Each language also has a short fix list of words a voice says wrongly, and how to say them ([web/src/speech/reading-fixes.ts](web/src/speech/reading-fixes.ts)). `tests/reading.test.ts` holds over 150 cases across the six languages.

**Compare voices.** **Settings > Reading > Compare voices** (or `/voices`) lists real exam sentences in each language (science words, formulas, units, numbers, maths), each shown as written and as it will be said, with a play button for every voice that can read it, Piper's and the browser's. **This was read wrongly** notes the sentence and the voice on this laptop; **Copy the list** gives them to whoever fixes the reading layer or the fix list.

Honest limits: the Piper voices are "medium" quality and native speakers have not yet checked them, or the reading layer's words, for each language; how natural each voice sounds is for a listener to judge on **Compare voices**. Who made each voice and its licence: [Credits: reading voices](#credits-reading-voices).

## Offline

Exam centres lose Wi-Fi. When the internet drops in the middle of an exam:

- **Answers are already on the laptop.** Every change is saved in the browser (IndexedDB) as it is made. Nothing waits for the network.
- **Speech moves to the laptop.** On the speech service's network error, or when the browser goes offline, Bolpen switches to Chrome's on-device speech recognition for the language being spoken, if this laptop has it. What is written stays as it is, and the status reads **Offline · speech on this laptop**. If the laptop has no offline speech for that language, the dock says so plainly ("No internet, and this laptop has no offline speech for Hindi. Type instead, or reconnect.") and the typing box opens. Speech stays on the laptop when the internet is back, so the student is never cut off mid-sentence; the menu switches back to cloud speech.
- **Reading aloud** uses a Piper voice saved on the laptop (see [Reading voices](#reading-voices)), or a voice installed on the laptop. With neither for the language, the words are shown on screen instead.
- **Submitting** needs the centre server to sign the sheet. If it cannot be reached, the sheet is kept on the laptop ("Saved on this laptop. It will be sent when the internet is back.") and sent by itself when the connection returns, or the next time Bolpen opens. It is then signed and shown as usual. A sheet stays on the laptop until its signature is stored (even through **Reset the demo**), and sending twice is safe: the server signs each record once.
- **The app opens with no internet after one visit.** A small hand-written service worker ([web/sw.js](web/sw.js)) saves every built file the first time Bolpen is opened from the built app (`npm run build` then `npm start`, or Docker). Screens come from the server when it answers and from the saved copy when it does not. `/api` is never cached. The dev server (`npm run dev`) has no service worker.

**Get ready for offline.** On the invigilator's *Session ready* card and at the bottom of the student's start screen, a check lists, for each language in the paper: whether on-device speech is on this laptop (with a **Download** button when Chrome offers it), which voice reads it aloud with no internet (with **Download the … voice** and its size for the language's Piper voice), and whether the app is saved for offline use.

Honest limits:

- On-device speech needs **desktop Chrome 139 or newer** and that language's speech pack downloaded on the laptop, while it is online. Which languages Chrome offers on-device changes with the Chrome version and the computer, so Bolpen promises nothing: it checks live on each laptop. Edge, Android, other browsers and missing packs fall back to typing while offline.
- On-device recognition can be less accurate than cloud speech for some voices and accents.
- The first visit must be online. A new version of Bolpen is picked up on the next visit with internet.
- If the centre server runs on the same laptop or network, the sheet is signed straight away, Wi-Fi or not.

## Dependencies, and what happens if they fail

| Depends on | Cost | If it fails or becomes costly |
|---|---|---|
| Chrome/Edge speech recognition | Free, built into the browser | Switches by itself to on-device speech where the laptop has it (see [Offline](#offline)), then typed input. Round 3: a self-hosted open-source speech model. |
| Piper reading voices (Hugging Face) | Free, open-source voices | Downloaded once per laptop, ahead of the exam with **Get ready for offline**. If Hugging Face cannot be reached, the browser's voice reads, or the words are shown. |
| Browser text-to-speech | Free | Bolpen shows the text on screen and plays a tone instead. |
| Open-source libraries | Free (MIT, Apache-2.0, ISC, OFL, LGPL/MIT, GPL-3.0 for the espeak-ng phonemizer) | Bundled at build time; nothing loads from a CDN at runtime. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). |
| Hosting | None needed | One Docker container on the exam centre's own computer. A public demo can run on Render's free plan ([render.yaml](render.yaml)). |

No paid APIs, no keys and no external hosting.

## Honest limitations

- Voice works in Chrome and Edge on a computer, and Chrome on Android over `https://`. Other browsers (Firefox, and Safari on many versions) have no speech recognition, so Bolpen offers Type instead.
- On phones the answer sheet keeps the words but not the voice clips, because a phone gives the microphone to one listener at a time.
- Languages: English and Hindi (with Hinglish commands). Marathi, Telugu, Gujarati and Kannada are built and pass the automated tests, but have not yet been tried by native speakers. Maths and diagrams said in Hindi and Marathi are read with a word table that native speakers have not yet checked; maths and diagrams said in Telugu, Gujarati and Kannada are not yet read this way. Chrome has no Telugu, Gujarati or Kannada reading-aloud voice on most computers, so those questions are read by a Piper voice downloaded the first time (63 to 77 MB, plus 34 MB once for the engine), and shown on screen until it is on the laptop.
- Audio goes to the browser's cloud speech service by default.
- Accuracy depends on the speech engine and the student's voice and room. The Accuracy page (`/accuracy`) shows both numbers: Bolpen's score on 150 phrases as Chrome writes speech (each with the right result worked out by hand; the tests fail below 95%), and an end-to-end score anyone can run with their own voice. Saved real-voice sessions in `tests/accuracy/recordings` are replayed on every change.
- Freehand biology drawing is limited to labelling outlines.
- A single capital letter at the very start of a maths line is written in lower case, because Chrome capitalises the first word of every result. Point and side names (AB, AC, ABC, "angle B") keep their capitals.
- Science inside written answers is converted only when it is clearly maths (a relation, a power, a root, "1 over λ"); other phrasing stays as words.
- Lock mode detects and records leaving the exam; a web page cannot prevent it (see [Lock mode and proctoring](#lock-mode-and-proctoring)).
- **Not yet approved by any board.**

## Roadmap (Round 3)

More Indian languages · a self-hosted speech model · full calculus · a locked exam-hall device · voice coding mode for programming exams · college pilots.

## Credits: reading voices

Bolpen reads questions aloud with [Piper](https://github.com/rhasspy/piper) voices from [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices). Each voice was trained on a recorded dataset, and only voices whose dataset licence allows free use, commercial use included, are offered. Bolpen does not ship the voices: a laptop downloads one from Hugging Face when it is first needed.

| Language | Voice | Dataset | Licence |
|---|---|---|---|
| English | Cori (`en_GB-cori-medium`) | Hi-Fi Multi-Speaker English TTS, NVIDIA ([OpenSLR 109](https://www.openslr.org/109/)): reader 92, Cori Samuel, from her public-domain LibriVox recordings | CC BY 4.0 |
| Hindi | Rohan (`hi_IN-rohan-medium`) | [Indic TTS](https://www.iitm.ac.in/donlab/indictts), IIT Madras: Hindi male | Indic TTS licence: royalty-free, derived works may be freely distributed, the copyright notice below is kept |
| Marathi | Marathi voice (`mr_IN-google-medium`, speaker 0) | Crowdsourced Marathi speech, Google ([OpenSLR 64](https://openslr.org/64/)) | CC BY-SA 4.0 |
| Telugu | Padmavathi (`te_IN-padmavathi-medium`) | [IndicVoices-R](https://huggingface.co/datasets/ai4bharat/indicvoices_r), AI4Bharat | CC BY 4.0 |
| Telugu | Venkatesh (`te_IN-venkatesh-medium`) | [IndicVoices-R](https://huggingface.co/datasets/ai4bharat/indicvoices_r), AI4Bharat | CC BY 4.0 |
| Gujarati | Gujarati voice (`gu_IN-google-medium`, speaker 0) | Crowdsourced Gujarati speech, Google ([OpenSLR 78](https://openslr.org/78/)) | CC BY-SA 4.0 |
| Kannada | Kannada voice (`kn_IN-google-medium`, speaker 0) | Crowdsourced Kannada speech, Google ([OpenSLR 79](https://openslr.org/79/)) | CC BY-SA 4.0 |

The Hindi voice's dataset asks for this notice: "COPYRIGHT 2016 TTS Consortium, TDIL, Meity represented by Hema A Murthy & S Umesh, DEPARTMENT OF Computer Science and Engineering and Electrical Engineering, IIT Madras. ALL RIGHTS RESERVED".

**The phonemizer.** The Piper voices are driven by espeak-ng, which turns text into sounds. espeak-ng is licensed GPL-3.0-or-later; Bolpen serves it unchanged as separate files run in a background worker (see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)). Its source: [github.com/rhasspy/espeak-ng](https://github.com/rhasspy/espeak-ng) and [github.com/rhasspy/piper-phonemize](https://github.com/rhasspy/piper-phonemize).

Left out on purpose: `hi_IN-pratham` and `hi_IN-priyamvada` (CC BY-NC-SA 4.0, non-commercial), `en_GB-semaine` (CC BY-NC-SA 4.0), `en_GB-alan` (all rights reserved, not for commercial use) and `en_GB-jenny_dioco` (no licence on its model card). The licence of each voice is on its model card (`MODEL_CARD` next to the voice on Hugging Face).

## Licence

Copyright (c) 2026 AHSharan. All rights reserved. The code is public so it can be viewed and evaluated; it may not be copied, modified, deployed or reused without written permission. See [LICENSE](LICENSE). Third-party licences: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Team

[Team member names and roles: to be filled in by the owner]
