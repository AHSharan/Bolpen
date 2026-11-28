# Pitch notes

Short blocks for the four required pitch-deck sections. Facts carry their sources; anything without a source is marked [source needed].

## 1. Problem and solution

**Problem.** Students who cannot write comfortably (arthritis, fractures, tremor, cerebral palsy, repetitive strain, partial vision) depend on human scribes. India's rules already allow other ways: "in Braille or in the computer or in large print or even by recording the answers" (DEPwD 2018), and a technology-based "Independent Mode of Writing the Examination" (2025 revised guidelines). But the computer route "is not practised much in Karnataka or other parts of India" (The News Minute). Scribes are scarce (a Chennai college publicly appealed for scribes for 94 blind students, The Statesman) and they affect marks: "The scribe's writing style, their level of comprehension—everything affects our marks" (IDR).

**Solution.** Bolpen is a voice scribe that writes and draws exactly what the student says, nothing more. Text in English and Hindi, maths the way Indians say it ("x square", "under root", "whole square", "all over 2a"), graphs, circuits and constructions. No AI writes anything. Every word is logged in a hash chain, signed by the exam centre, and playable in the student's own voice. Any change shows up on the verify page.

**Founder.** Sharan, a B.Tech student at SIT Pune, has arthritis. He got the idea while writing an exam.

## 2. Who it is for, and how many

- Candidates eligible for a scribe under the DEPwD guidelines, who get "not less than 20 minutes per hour" of compensatory time (DEPwD OM, 10 Aug 2022).
- In England, a comparable system recorded 49,080 approvals for a scribe or speech recognition in 2023/24 (UK Parliament deposited paper).
- Number of scribe-eligible candidates in Indian board and university exams each year: [source needed].
- Number of students with temporary writing disabilities (fractures, injuries) on exam day: [source needed].
- First users: students with disabilities in college internal exams, through university disability cells.

## 3. What it depends on, and what happens if that gets costly or stops

| Dependency | Today | If it fails or gets costly |
|---|---|---|
| Browser speech recognition (Chrome/Edge) | Free, built in | On-device mode where the browser has it; typed input always; Round 3 plan: a self-hosted open-source speech model on the centre's machine |
| Browser text-to-speech | Free | On-screen text plus tones |
| Open-source libraries | Free, bundled | Nothing loads at runtime from outside; versions are pinned in the lockfile |
| Hosting | None | Runs in one Docker container on the centre's own computer, works offline apart from cloud speech |

No paid APIs, no keys, no per-student cost.

## 4. Launch plan

1. **College internal exams.** Start at our own college: a disability-cell pilot with consenting students, alongside a human scribe as fallback.
2. **University disability cells.** Package the setup, the cover sheet and the verify page for invigilators and examiners. Collect feedback on accuracy and examiner trust.
3. **State boards.** Bring the evidence (pilots, verification, the scribe-style cover sheet) to boards, using the existing DEPwD technology-mode provision.
4. **Practice mode.** Students practise with Bolpen through the year, so it becomes their normal way of working before exams, as the UK rules expect for access arrangements (Devon County Council guidance on exam software).

Honest line: Bolpen is not yet approved by any board. It is built to meet these rules, so colleges and boards can approve it, starting with college internal exams.
