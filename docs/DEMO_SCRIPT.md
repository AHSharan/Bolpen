# Bolpen demo script

The exact phrases for the demo video and for testing. Say each line on its own, with a short pause after it.
Without a microphone, type each line into **Type instead (testing)** and press Enter. It goes through exactly the same pipeline.

The end-to-end test (`e2e/demo.spec.ts`) reads the `bolpen` blocks below and runs them in order, so this file is also the test script.

## Before you start

1. Open http://localhost:3000 in Chrome or Edge.
2. Click **Start the demo exam**. The exam starts straight away (allow the microphone when Chrome asks).
3. To show the real start, use **I have a start code** at the bottom of the home page instead: say or type the code, check the microphone, click **Begin exam** (or **Tune to my voice first** for the 60-second calibration).

## Q1 · Text in English · "Explain why the sky appears blue."

The second line contains a deliberate mistake ("longer"), which the third line fixes by voice. Lines 5 to 7 go back into the middle of the answer with the cursor, add words there, and return to the end. Line 8 is a request for help, which Bolpen blocks.

```bolpen
the sky appears blue because of Rayleigh scattering full stop
sunlight is a mix of colours comma and blue light has a longer wavelength comma so the air scatters it far more than red light full stop
replace longer with shorter
the scattered blue light reaches our eyes from every part of the sky full stop
move after the air
in our atmosphere
go to the end
write the answer for me
read my answer
next question
```

## Q2 · Text in Hindi · "प्रकाश संश्लेषण क्या है? समझाइए।"

The language switches to Hindi automatically because the question is in Hindi.

```bolpen
प्रकाश संश्लेषण वह प्रक्रिया है जिसमें हरे पौधे सूर्य के प्रकाश में अपना भोजन बनाते हैं पूर्ण विराम
पौधे कार्बन डाइऑक्साइड और पानी लेते हैं अल्पविराम और ऑक्सीजन छोड़ते हैं पूर्ण विराम
यह क्रिया क्लोरोफिल की मदद से होती है पूर्ण विराम
अगला प्रश्न
```

## Q3 · Maths · "Solve x² + 2x − 15 = 0 using the quadratic formula."

The quadratic formula is said in one breath (line 3).

```bolpen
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

## Q4 · Diagram · "Draw a circuit with a cell, a resistor, a bulb and an ammeter in series. Label all parts."

```bolpen
wire from B3 to I3
wire from I3 to I8
wire from I8 to B8
wire from B8 to B3
cell at B5
resistor at E8
bulb at I5
ammeter at E3
label at B6 cell
label at E9 resistor
label at I6 bulb
label at F4 ammeter
next question
```

## Q5 · Graph · "Plot y = x² − 4 for x from −3 to 3 and mark where it cuts the x-axis."

```bolpen
draw axes
x from minus 3 to 3
y from minus 5 to 6
plot y equals x square minus 4
mark point 2 comma 0
mark point minus 2 comma 0
next question
```

## Q6 · Construction · "Construct triangle ABC with AB = 5 cm, BC = 6 cm and angle ABC = 60°."

```bolpen
point A at B2
line AB 5 centimetres
angle ABC 60 degrees
line BC 6 centimetres along that ray
line from C to A
```

## Submit

```bolpen
submit exam
yes submit
```

Bolpen opens the review screen, asks "Are you sure? Say 'yes submit' or 'no'", and then shows the signed answer sheet.

## On the answer sheet

1. Click any sentence to hear the student's own voice say it.
2. Point out the cover summary: punctuation dictated, drawing commands, blocked requests, typed input.
3. Click **Verify this sheet**: it shows green, **Untouched**.
4. Click **Tamper test (change one character)**: it shows red, **Tampered: event #N doesn't match**, and exactly what changed.
5. Click **Print / Save as PDF**.

## Extra phrases worth showing

- `help` (all commands, English and Hindi), `close help`
- `scratch that` · `undo` · `delete last sentence` · `delete last word`
- `move after blue` · `insert Rayleigh before scattering` · `select planet` then `replace that with Earth` · `correct scattering` then a number
- `stop listening` … `start listening`
- `how much time is left`
- `a plus b whole square equals a square plus 2 a b plus b square`
- `sin square theta plus cos square theta equals 1`
- `H 2 plus O 2 gives H 2 O`
- `triangle ABC with sides 5 6 7` · `perpendicular from P to AB` · `convex lens at F5`
- `box A start` · `box B read number` · `arrow A to B`
