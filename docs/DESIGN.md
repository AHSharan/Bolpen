# Design

Bolpen should feel like a calm exam paper. A student under exam stress, who cannot use their hands, needs one obvious way forward, needs to see what was heard and done, and needs a way to undo it.

## The audit (before the redesign)

| Screen | Choices before | Problem |
|---|---|---|
| Home | 6 buttons + a code notice | Four entry points competed (Hick's law) |
| Start | up to 9 buttons over 2 steps | A four-way calibration choice, a mic test, a recognition test, an on-device check |
| "Ready" screen | 1 extra click | A screen that added nothing |
| Exam | about 17 controls | Three technology pills, three text links, two different typing modes, hints, chip and status line all competing |
| Sheet / Verify | 4 + 3 actions | No clear next step |

Technology was on show everywhere: cloud vs on-device, calibration options, "typed testing" vs "keyboard edit", focus mode, four themes.

## The redesign: one journey

**Home → Start the guided demo → (exam starts at once, with a coach beside it) → Finish → signed sheet → Verify → tamper test.**

- **One central call to action** on the home page: **Start the guided demo**. Two quiet links under it ("try the demo exam on your own", "see a finished answer sheet") and footer links (start code, invigilator setup, verify a sheet). In a real exam (`DEMO_MODE=false`) the one button is **Start your exam** and leads to the start-code card.
- **The guided demo coach** is one small card beside the paper (below it on narrow screens): step N of 10, a one-line purpose, the exact words to say, and **Show me**. It never covers the answer, can be hidden, and moves with the student from the exam to the sheet and the verify page.
- **One start card**: the code (say it or type it), a microphone check, and **Begin exam**. Calibration is optional, one link away ("Tune to my voice first"). The saved calibration, or sensible demo defaults, are used without asking.
- **No "ready" screen**: the click that starts the exam also enters fullscreen and opens the microphone.
- **The exam is one paper sheet**: the question and the answer on the same surface, separated by a hairline. Mode and language are quiet labels in the question header, not pills.
- **One menu (⋯)** holds every secondary option: type instead, edit with the keyboard, focus mode, text size, theme, on-device speech, help. The top bar shows only questions, a one-line speech status, the timer, help and **Finish**.
- **One feedback place**: the floating dock with the mic, the last action (with Undo), and one line of suggestions.
- **The sheet has one main action**, **Verify this sheet**; printing and the download are secondary.

## HCI principles, and where they show

1. **Hick's law (fewer choices, faster decisions).** One main button per screen; secondary options live in the ⋯ menu.
2. **Progressive disclosure.** Calibration, on-device speech, keyboard editing and themes appear only when asked for.
3. **Fitts's law.** The main action is large and close to the reading path; the mic orb is 56px; every target is at least 44px.
4. **Visibility of system status.** The orb shows listening, hearing, speaking, paused or no microphone; a one-line status says where speech is processed ("Listening · cloud speech"); grey interim words appear while you speak.
5. **Recognition over recall.** One rotating line of suggestions for the current mode, the help overlay one word away ("help"), numbered shapes on the board ("label line 1 as mirror"), numbered labels only when a word appears twice and the nearest one is unclear, and the guided demo's exact sentences.
6. **Feedback and undo.** Every action produces a chip (`Heard "…" → …`) with Undo for 4 seconds; "undo", "scratch that" and "delete that" work by voice.
7. **Error prevention.** Submit and clear need a spoken confirmation; commands only match whole utterances; a target phrase that is not found changes nothing.
8. **Consistency.** Buttons use the same words as voice commands ("Finish", "Yes, submit"); one header and one menu pattern on every screen.
9. **Aesthetic and minimalist design.** One accent colour, serif headings, a hairline-and-paper palette; amber only for uncertainty and red only for errors and tampering.
10. **Accessibility.** An ARIA live region announces each action; full keyboard navigation (the menu supports arrows and Escape); visible focus rings; the diagram has a text description; Hindi is tagged `lang="hi"`; light, dark and high-contrast themes; reduced motion respected.

## Look

- Paper `#F5F4EF`, white surfaces, ink `#16181C`, one accent (deep teal `#0E6E6B`, 6:1 on white), amber for uncertainty, red only for errors and tampering, a warm coral only in the home illustration and the self-playing demo's progress.
- No faded grey content: words still being heard are teal on a light teal tint; maths sits on the paper with a thin teal rule, not in a grey box; sentence numbers are small and teal.
- The drawing board shows its grid size, a **Numbers on/off** toggle and **Read aloud** above the board. Shape numbers ("line 1") are small teal tags with a white halo, shown only while drawing.
- Noto Serif for headings and questions (an exam-paper voice), Noto Sans and Noto Sans Devanagari for everything else. All fonts are bundled for offline use, as are the KaTeX fonts.
- Base size 20px; answer text 23px by default ("bigger text" / "smaller text" or the menu changes it). No emojis.
- Designed for a 1366×768 laptop first; it scales to 1920 and to tablets.

## The home illustration

A small SVG, drawn by hand: a student speaks (the mouth moves while a line is said and rests in a smile between lines), a word leaves the speech bubble and lands on the paper, and a pencil writes exactly what was said: a sentence, an equation, then an exact 60° construction, with the pencil tip following each stroke. It is pure SVG + CSS on one 10-second loop, with no SVG filters (the pencil animates every frame), and with reduced motion it shows the finished page, a smiling student and the first thing they said.

## Sound

Short WebAudio tones, no audio files: listening on, paused, command recognised, error, blocked request, warning and submit each have their own shape. Bolpen speaks with the best available voice (hi-IN for Hindi, then en-IN, en-GB, en-US); without a Hindi voice it shows the text instead.

## Motion

150–250 ms easing. New sentences ink in; equations fade in when they parse; diagram strokes draw in; menus pop in. With reduced motion everything appears at once.
