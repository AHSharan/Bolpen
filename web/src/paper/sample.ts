import { parsePaper } from './parse';

// The demo paper: short, board-style questions (Class X Science and Mathematics level).
// It is a sample written for this demo, not a real board paper.
export const SAMPLE_PAPER_TEXT = `title: Sample Paper · Class X Science and Mathematics (demo)
Q1 [3 marks] [lang: en] [mode: text]: State Rayleigh's law of scattering. Use it to explain why the clear sky appears blue.
vocab: Rayleigh, scattering, wavelength, intensity, atmosphere, nanometres, lambda
Q2 [2 marks] [lang: hi] [mode: text]: प्रकाश संश्लेषण क्या है? समझाइए।
vocab: प्रकाश संश्लेषण, क्लोरोफिल, कार्बन डाइऑक्साइड, ऑक्सीजन
Q3 [3 marks] [lang: en] [mode: maths]: In △ABC, right-angled at B, AB = 6 cm and BC = 8 cm. Name the theorem you use and find AC.
vocab: Pythagoras, theorem, hypotenuse
Q4 [3 marks] [lang: en] [mode: maths]: Solve x² + 2x − 15 = 0 using the quadratic formula. Show your steps.
vocab: quadratic, discriminant, under root, whole square
Q5 [4 marks] [lang: en] [mode: diagram]: Draw a circuit diagram with a cell, a resistor, a bulb and an ammeter in series. Label all the parts.
vocab: ammeter, resistor, cell, bulb
Q6 [3 marks] [lang: en] [mode: diagram]: Plot y = x² − 4 for x from −3 to 3 and mark the points where the graph cuts the x-axis.
vocab: axes, plot, parabola
Q7 [2 marks] [lang: en] [mode: diagram]: Construct △ABC with AB = 5 cm, BC = 6 cm and ∠ABC = 60°.
vocab: construct, angle, centimetres, degrees`;

export const SAMPLE_PAPER = parsePaper(SAMPLE_PAPER_TEXT).paper;

/** The demo exam is short enough to try in one sitting: 15 minutes plus the 5 minutes of compensatory time. */
export const SAMPLE_DURATION_MIN = 15;
