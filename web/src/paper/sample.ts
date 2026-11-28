import { parsePaper } from './parse';

export const SAMPLE_PAPER_TEXT = `title: Bolpen Demo Paper: Science and Mathematics
Q1 [3 marks] [lang: en] [mode: text]: Explain why the sky appears blue.
vocab: scattering, Rayleigh, wavelength, atmosphere
Q2 [3 marks] [lang: hi] [mode: text]: प्रकाश संश्लेषण क्या है? समझाइए।
vocab: प्रकाश संश्लेषण, क्लोरोफिल, कार्बन डाइऑक्साइड, ऑक्सीजन
Q3 [4 marks] [lang: en] [mode: maths]: Solve x² + 2x − 15 = 0 using the quadratic formula. Show your steps.
vocab: quadratic, discriminant, under root, whole square
Q4 [4 marks] [lang: en] [mode: diagram]: Draw a circuit with a cell, a resistor, a bulb and an ammeter in series. Label all parts.
vocab: ammeter, resistor, cell, bulb
Q5 [3 marks] [lang: en] [mode: diagram]: Plot y = x² − 4 for x from −3 to 3 and mark the points where it cuts the x-axis.
vocab: axes, plot, parabola
Q6 [3 marks] [lang: en] [mode: diagram]: Construct triangle ABC with AB = 5 cm, BC = 6 cm and angle ABC = 60°.
vocab: construct, angle, centimetres, degrees`;

export const SAMPLE_PAPER = parsePaper(SAMPLE_PAPER_TEXT).paper;
