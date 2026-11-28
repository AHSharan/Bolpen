# Design

Bolpen should feel like an exam paper: calm, minimal and predictable. Someone under exam stress who cannot use their hands needs to know at every moment what the system heard and did, and how to undo it.

## Look

- Paper off-white `#FBFAF7`, ink `#1B1B1F`, one accent (deep indigo `#3B3BD1`). Amber only for uncertainty (dotted underline, maths hints). Red only for errors, blocked requests and tampering.
- Light, dark and high-contrast themes (the theme button on the home, setup and verify screens). `prefers-color-scheme` and `prefers-reduced-motion` are respected.
- Noto Sans and Noto Sans Devanagari, bundled for offline use. KaTeX fonts are bundled too.
- Base size 20px; answer text 23px by default ("bigger text" / "smaller text" changes it). No emojis.
- Laid out for a 1366×768 laptop first; it scales to 1920 and to tablets.

## Exam screen

- **Top bar:** wordmark, candidate, question dots (current, answered, empty), timer, mode pill, language pill, engine pill (Cloud speech or On-device).
- **Centre:** question card with a read-aloud button; the answer with final text in ink and interim text in grey italic at the caret; maths rendered live; the diagram canvas in diagram mode (a thumbnail otherwise).
- **Dock:** the mic orb with a live level ring and six states (listening, hearing, processing, paused, speaking, error); the last-action chip with Undo for 4 seconds; 3–5 rotating "You can say…" hints for the current mode; the "Type instead (testing)" link.
- **Focus mode** dims everything except the question and the answer. The **help overlay** ("help") lists every command by group, in English and Hindi.

## HCI principles we follow

1. **Show what the system is doing at all times.** The mic orb shows its state; interim words appear in grey before they are final; the engine pill says where speech is processed; the status line shows pause, spelling and errors.
2. **Explain every automatic action.** Each utterance produces a chip: `Heard "delete last sentence" → deleted the last sentence: "…"`. Uncertain words say why they are underlined on hover.
3. **Show options instead of making people remember them.** Contextual hints change with the mode (text, maths, diagram, paused, spelling, confirming, checking words). The full list is one word away ("help").
4. **Undo everywhere; confirm anything that can't be undone.** Undo and redo for every change, "scratch that" for the last thing said, an Undo button on the chip. Submit and clear need a spoken confirmation ("yes submit").
5. **Consistent wording between voice and screen.** Buttons use the same words as the voice commands ("Read aloud", "Submit exam", "Yes, submit").
6. **Minimal layout.** One question at a time; nothing on screen that the student cannot use by voice.
7. **Never surprising.** Commands only match whole utterances, so words inside an answer never trigger them. Destructive commands never match fuzzily. "literally …" writes a command word as text.
8. **Accessible.** An ARIA live region announces each action; full keyboard navigation; visible focus rings; targets of at least 48px; the diagram has a text description for screen readers; Hindi text is tagged `lang="hi"`.

## Sound

Short WebAudio tones, no audio files: listening on, paused, command recognised, error, blocked request, warning and submit each have their own shape. Bolpen speaks with the best available voice (hi-IN for Hindi, then en-IN, en-GB, en-US). When a Hindi voice is missing it shows the text prominently and says so once in calibration.

## Motion

150–250 ms easing. New sentences ink in; equations fade in when they parse; diagram strokes draw in. With reduced motion on, everything appears instantly.
