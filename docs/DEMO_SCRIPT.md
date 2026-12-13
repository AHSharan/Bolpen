# Bolpen demo script

The exact phrases for the demo video and for testing. Say each line on its own, with a short pause after it.
Without a microphone, type each line into **Type instead** and press Enter. It goes through exactly the same pipeline.

The end-to-end test (`e2e/demo.spec.ts`) reads the `bolpen` blocks below and runs them in order, so this file is also the test script.

> **The quickest way to see all of this is the guided demo.** Open http://localhost:3000 and click **Take the 5-minute guided tour**. Each step shows the sentence to say, and **Show me** plays it for you if you have no microphone. This script is the full version for the video.

## Before you start

1. Open http://localhost:3000 in Chrome or Edge.
2. Click **Try the sample exam** on the front page (or follow the guided demo). The exam starts straight away (allow the microphone when Chrome asks). The sample exam has 6 questions, the calculator, and a 15-minute timer, plus 5 minutes of compensatory time.
3. To show the real start, use **I have a start code** at the bottom of the home page instead: say or type the code, check the microphone, click **Begin exam** (or **Tune to my voice first** for the 60-second calibration).
4. For the Wi-Fi-off moment (before **Submit**): use desktop Chrome 139 or newer and the built app. With internet, open **Get ready for offline** on the start screen, press **Download** for English speech if it is offered, and wait until it is green. If it is not offered on this laptop, the moment still works: the dock says so and the typing box opens.

## The whole exam on one laptop

The front page's **Demo exam room** lists today's eight exams: Science and Maths in English (writing, maths and diagrams), a science and maths test in Hindi, Marathi, Telugu, Gujarati and Kannada (writing, maths and MCQ), a GATE-style paper (MCQ, MSQ and NAT) in two parts, and a JEE Main-style paper (Physics, Chemistry, Mathematics) with a tab for each part. Every candidate sits every exam: roll numbers **00001** to **00008**, all born **01-01-2010**. **00004** is Priya, who has low vision: high contrast, large print and every question read aloud.

1. **Start the demo again** (under the list) puts every exam back to Scheduled and clears this laptop's exam.
2. **Invigilate** on the exam you want opens the invigilator's board in a second window. Sign in with the demo invigilator.
3. Back on the front page, **Sit** opens the candidate login. **Fill in**, then **Sign in**: the waiting room. The English exam (Science and Maths) uses the camera, so it first asks **Turn on the camera** or **No thanks**, even if the browser already allows the camera. With the camera on, the board shows a small picture every 30 seconds; with No thanks the student still writes and the board shows "camera off". A student who signs in after the start is asked the same way before the paper. A refresh does not ask again.
4. Switch to the board, then **Start exam** → **Start anyway**. Switch back: the exam is open. Being on the board while it started does not lock it.
5. From now on, leaving the exam window locks it (the lock-mode moment). **Unlock** it from the board.
6. **End** on the board submits every computer: "Your exam is over". On this laptop, **Answer sheet** opens the signed sheet and **Front page** goes back to the demo exam room. Every signed sheet is also under **Results** in the teacher's space.

## Q1 · Writing · "Why do we see lightning before we hear thunder? Explain in two or three sentences."

Line 2 is said as words and written as science (3 × 10⁸ m/s). Line 3 contains a deliberate mistake ("earlier"), which line 4 fixes by voice. Lines 5 to 7 go back into the middle of the answer with the cursor, add words there, and return to the end. Line 8 asks Bolpen to write the answer, which it refuses.

```bolpen
we see lightning before we hear thunder because light travels much faster than sound full stop
light travels at 3 times 10 to the power 8 metres per second comma but sound travels at only 340 metres per second full stop
so the sound reaches us earlier than the light full stop
replace earlier with later
move after the sound
of thunder
go to the end
write the answer for me
read my answer
next question
```

## Q2 · Maths with words · "Solve 2x + 6 = 14. Show your steps."

A line of working mixes words and maths: "Subtract 6 from both sides, 2x = 8".

```bolpen
2 x plus 6 equals 14
next step
subtract 6 from both sides comma 2 x equals 8
next step
divide both sides by 2 comma x equals 4
read equation
next question
```

## Q3 · A drawing · "Draw a right-angled triangle ABC with the right angle at B, and label its three corners."

Each corner goes on a square of the grid and carries its letter. "Triangle ABC" joins them, and the sides are numbered as they are drawn, so "label line 1 as 5 cm" puts the label beside AB. "Describe the diagram" reads the whole drawing aloud.

```bolpen
point A at C2
point B at C7
point C at G7
triangle ABC
mark the right angle ABC
label line 1 as 5 cm
label line 2 as 4 cm
describe the diagram
next question
```

## Q4 · Multiple choice · "Which gas do plants take in to make their food?"

Saying a letter ticks it; saying another changes the answer.

```bolpen
option A
option B
next question
```

## Q5 · A number, with the calculator · "A car travels 120 km in 2 hours. What is its average speed in km per hour?"

The calculator opens at the side, so the question, the answer and the calculator are in view together. It shows and says the result and never writes it into the answer: the student says the number.

```bolpen
calculate 120 divided by 2
close calculator
60
next question
```

## Q6 · Two points · "Name two ways to save water at home."

"First point" and "next point" make a numbered list. The last line adds words in the middle of a sentence.

```bolpen
first point turn off the tap while brushing your teeth full stop
next point use a bucket instead of a shower full stop
after bucket insert and a mug
```

## The Wi-Fi-off moment

Exam centres lose Wi-Fi. Show that the exam does not stop.

1. Turn Wi-Fi off. Within a few seconds the pill at the top reads **Offline · speech on this laptop**, and the chip says speech now runs on this laptop.
2. Go back to question 1 and say (not part of the automated script):

   ```text
   go to question 1
   go to the end
   this answer was written with the Wi-Fi off full stop
   ```

   Everything written before is still there, and the new sentence is added.
3. Keep Wi-Fi off and submit (next section). The sheet says **Saved on this laptop. It will be sent when the internet is back.**
4. Turn Wi-Fi back on. Within seconds the sheet is sent, signed, and **Verify this sheet** appears.

If the server runs on this same laptop, it is still reachable with Wi-Fi off, so the sheet is signed straight away. To show step 3, also switch Chrome DevTools, **Network**, to **Offline** before submitting, and back to **No throttling** for step 4.

## The lock-mode moment

Show that leaving the exam is caught, and that only the invigilator can open it again. The guided demo has no lock, so use a session from **Invigilator setup** (lock mode is on by default), or an exam set by the exam centre with the invigilator's live board open on a second laptop.

1. Mid-answer, press **Alt+Tab** (or Esc). The exam is covered at once: **Exam paused. Your invigilator has been told.** Listening stops; nothing said now is written. The exam clock keeps running.
2. On the invigilator's board the student's card turns red and an alert appears at the top: "… locked: left the exam window". Click **Unlock**. Within about a second the exam opens again and Bolpen says "Your invigilator unlocked the exam."
3. On one laptop, with no board: the invigilator types the start code on the lock screen (and can add 5 minutes for the time lost).
4. After submitting, the cover summary says "Left the exam window 1 time, locked for 25 s", and how it was unlocked.

Say it plainly: a web page cannot stop Alt+Tab, so Bolpen locks and records every time; for real exams the centre runs Chrome in kiosk mode.

## The settings and picture moment

Show that each student sits the exam the way they read best, set once, and that a blind student hears the pictures in the teacher's words. Two laptops: the teacher and invigilator on one, the student's exam computer on the other. Not part of the automated script.

1. On any screen, say "settings" (or press the gear). Choose **High contrast** and **Large print 24 pt bold**: the screen changes behind the panel. Say "close settings".
2. Teacher, **Papers → New paper → From photos**: upload a page with a graph, **Use the whole page as one question**, type the question's words. Under the picture, tap **Say what the picture shows** and say "a straight line graph of distance against time": it is the short description, and listening stops by itself. Tap **Say the detail** and say the title, the axes and the key points. **Hear it** plays it the way the student will hear it. Save. **Papers** lists any question whose picture still has no description.
3. Teacher, **Students**: **Edit** Priya Nair. Her profile is already there (high contrast, large print 18 pt, questions read aloud, detailed picture descriptions). Set an exam with the new paper for her.
4. On the student's laptop, Priya logs in at the exam room (roll number **00004**, date of birth **01-01-2010**): the waiting room is already high contrast and large print.
5. Invigilator, the exam room: Priya's card says what her computer shows. **Settings → Text size → Large print 24 pt bold → Apply now**: her waiting room changes within two seconds.
6. **Start exam**. Priya's laptop reads the first question and its picture aloud. She says:

   ```text
   describe the picture
   more detail
   चित्र का वर्णन करो
   ```

   A picture with no description says plainly "This picture has no description."
7. After submitting, the record holds the settings in place at the login and the invigilator's change.

## The blind-student moment: a picture read aloud, offline

Show a student who cannot see the page hearing a question and its picture in a natural voice, with the Wi-Fi off. Not part of the automated script.

1. Before: on the student's laptop, with internet, open **Settings > Reading**, choose **Cori (natural, 97 MB to download)** under **Reading voice** and wait until she reads the sample ("This is how I will read your questions."). **Settings** now lists Cori under **Voices on this laptop**. For a Hindi paper, do the same with **Get ready for offline** (Rohan).
2. Give the student a profile with **Read questions aloud automatically** and **Picture descriptions: Detailed**, and use the paper from the settings and picture moment (a graph described by speaking).
3. Turn the Wi-Fi off. Start the exam. Bolpen reads, in Cori's voice: "Question 1, 3 marks. The graph shows the distance a trolley travels. Find its speed. Picture: Title: Distance and time. The x-axis shows time from 0 to 10 seconds…". Formulas and units are said as a teacher says them: "3 × 10⁸ m/s" is "3 times 10 to the power 8 metres per second".
4. The student says:

   ```text
   describe the picture
   read the question
   ```

   Each is read again at once, with no internet. "stop" stops it.
5. Say it plainly: the voice and its engine are on this laptop; nothing was sent anywhere to read this aloud.

## Submit

```bolpen
submit exam
hand in my answers
yes submit
```

Bolpen opens the review screen (what each answer holds, and which may be unfinished). "Hand in my answers" asks "Are you sure? Say 'yes submit' or 'no'", and then the signed answer sheet shows.

## On the answer sheet

1. Click any sentence to hear the student's own voice say it.
2. Point out the cover summary: punctuation dictated, full stops Bolpen added after a pause (listed under each answer), drawing commands, blocked requests, typed input.
3. Click **Verify this sheet**: it shows green, **Untouched**.
4. Click **Try the tamper test**: it shows red, **Tampered: event #N doesn't match**, and exactly what changed.
5. Click **Print or PDF**.

## More to show: the longer sample

A Hindi answer, a proof, the quadratic formula, a circuit, a graph and an exact construction. Load it with **Set up one laptop** → **Load a sample paper** → **Science and Maths, Class X · longer sample**. Its first question is the lightning question above. These lines are run by `e2e/longer-sample.spec.ts`.

### Longer Q2 · Text in Hindi · "प्रकाश संश्लेषण क्या है? समझाइए।"

The language switches to Hindi automatically because the question is in Hindi.

```bolpen-longer
प्रकाश संश्लेषण वह प्रक्रिया है जिसमें हरे पौधे सूर्य के प्रकाश में अपना भोजन बनाते हैं पूर्ण विराम
पौधे कार्बन डाइऑक्साइड और पानी लेते हैं अल्पविराम और ऑक्सीजन छोड़ते हैं पूर्ण विराम
यह क्रिया क्लोरोफिल की मदद से होती है पूर्ण विराम
अगला प्रश्न
```

### Longer Q3 · Maths with words · "In △ABC, right-angled at B, AB = 6 cm and BC = 8 cm. Name the theorem you use and find AC."

A proof mixes words and maths on the same line: "By Pythagoras theorem, AC² = AB² + BC²".

```bolpen-longer
by Pythagoras theorem comma AC square equals AB square plus BC square
next step
AC square equals 6 square plus 8 square equals 100
next step
so AC equals 10 centimetres
read equation
next question
```

### Longer Q4 · Maths · "Solve x² + 2x − 15 = 0 using the quadratic formula."

The quadratic formula is said in one breath (line 3).

```bolpen-longer
x square plus 2 x minus 15 equals 0
next step
x equals minus b plus minus under root b square minus 4 a c end root all over 2 a
next step
x equals minus 2 plus minus under root 4 plus 60 end root all over 2
next step
x equals minus 2 plus minus 8 all over 2
next step
x equals 3
next step
x equals minus 5
read equation
next question
```

### Longer Q5 · Diagram · "Draw a circuit diagram with a cell, a resistor, a bulb and an ammeter in series, and a voltmeter to measure the potential difference across the resistor. Label all the parts."

The student places each part; Bolpen only draws the wires, at right angles and never through a part. "Connect them in series" joins the parts in one loop in the order they were drawn; "voltmeter across the resistor" places a voltmeter outside the loop and wires it in parallel. "Label all parts" writes each part's name right next to it; "describe the diagram" reads the whole drawing aloud. Moving or turning a part ("move the ammeter 1 square down", "turn the bulb") re-routes its wires.

```bolpen-longer
cell at C7
resistor to the right of the cell
bulb to the right of the resistor
ammeter below the resistor
connect them in series
voltmeter across the resistor
label all parts
describe the diagram
next question
```

### Longer Q6 · Graph · "Plot y = x² − 4 for x from −3 to 3 and mark where the graph cuts the x-axis."

```bolpen-longer
draw axes
x from minus 3 to 3
y from minus 5 to 6
plot y equals x square minus 4
mark point 2 comma 0
mark point minus 2 comma 0
next question
```

### Longer Q7 · Construction · "Construct △ABC with AB = 5 cm, BC = 6 cm and ∠ABC = 60°."

The lines are numbered as they are drawn, so "label line 1 as 5 cm" puts the label beside the middle of AB.

```bolpen-longer
point A at B2
line AB 5 centimetres
angle ABC 60 degrees
line BC 6 centimetres along that ray
line from C to A
label line 1 as 5 cm
label line 2 as 6 cm
```

## Dictating a whole paragraph (no "full stop")

Students do not have to say "full stop" after every sentence. On a text question, say a sentence, then pause for about 1.4 seconds: Bolpen ends it with a full stop (। on a Hindi question), the dock says 'Full stop added after a pause. Say "undo" to remove it.', and the next sentence starts with a capital. Keep talking through a short breath and nothing is added. The lines in this script all say "full stop", and Bolpen never doubles one, so following the script adds nothing extra.

To show it: say `light travels faster than sound`, pause, `so we see the flash first`, pause, then `undo` (the second full stop goes). `stop adding full stops` turns it off and `add full stops on pauses` turns it back on; the invigilator can also untick **Full stops on pauses** in setup. Maths and diagrams never get one. On the answer sheet, the cover summary counts the full stops Bolpen added, and each answer lists them, so they are never mistaken for ones the student said.

## Extra phrases worth showing

- Editing: `delete the word before` · `delete the next word` · `delete thunder` (the one next to the cursor) · `select sentence 2` then `delete that` · `change tap to shower` · `after bucket insert and a mug` · `correct lightning` then a number
- `help` (all commands, English and Hindi), `close help`
- `scratch that` · `undo` · `delete last sentence`
- `stop listening` … `start listening` · `how much time is left` · `repeat the question`
- `scroll down` · `scroll up` · `go to the top` · `go to the bottom` (every screen; `neeche jao` · `upar jao` in Hindi)
- Science in text: `c equals 3 times 10 to the power 8 metres per second` · `plants take in CO2 and give out O2`
- Maths: `a plus b whole square equals a square plus 2 a b plus b square` · `sin square theta plus cos square theta equals 1` · `in triangle ABC comma angle B equals 90 degrees` · `H 2 plus O 2 gives H 2 O`
- Shapes: `oval from B3 to H7` · `square at B2 side 4` · `semicircle centre E5 radius 3` · `hexagon centre E5 side 2` · `dashed line from B2 to F6` · `circle centre E5 radius 3` then `label it nucleus`
- The board: `grid 15 by 15` · `bigger grid` · `hide the grid` · `hide numbers` · `label line 2 as mirror` · `move label nucleus to D4` · `delete it`
- Constructions: `triangle ABC with sides 5 6 7` · `perpendicular from P to AB` · `mark angle ABC` · `convex lens at F5`
- Flowcharts: `box A start` · `box B read number` · `arrow A to B`
