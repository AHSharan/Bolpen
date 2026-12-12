import type { Lang } from '@shared/langs';

// Words a reading voice gets wrong, and how to say them instead: names it mispronounces and
// short forms it reads letter by letter. A word reported with "This was read wrongly" on the
// Compare voices page (/voices) is fixed by adding it here. Matched as a whole word, ignoring
// case; written the way the voice should say it.

export const FIXES: Record<Lang, Record<string, string>> = {
  en: {
    'e.g.': 'for example',
    'i.e.': 'that is',
    'etc.': 'et cetera',
    'viz.': 'namely',
    'w.r.t.': 'with respect to',
    'approx.': 'approximately',
    'Fig.': 'Figure',
    'Eq.': 'Equation',
    Bolpen: 'Bol pen',
    Rayleigh: 'Ray lee',
    Kirchhoff: 'Kirk hoff',
    Huygens: 'Hoy gens',
    Euler: 'Oiler',
    Mendeleev: 'Mendeleyev',
    Bernoulli: 'Ber noo lee',
    Thomson: 'Tom son',
    ammeter: 'am meter',
    ammeters: 'am meters',
  },
  hi: {
    'उदा.': 'उदाहरण',
    'डॉ.': 'डॉक्टर',
    'कि.मी.': 'किलोमीटर',
    'से.मी.': 'सेंटीमीटर',
    'मि.ली.': 'मिलीलीटर',
    'कि.ग्रा.': 'किलोग्राम',
  },
  mr: {
    'उदा.': 'उदाहरणार्थ',
    'इ.': 'इत्यादी',
    'डॉ.': 'डॉक्टर',
    'कि.मी.': 'किलोमीटर',
    'से.मी.': 'सेंटीमीटर',
    'कि.ग्रॅ.': 'किलोग्रॅम',
  },
  te: {
    'ఉదా.': 'ఉదాహరణకు',
    'డా.': 'డాక్టర్',
    'కి.మీ.': 'కిలోమీటర్లు',
    'సెం.మీ.': 'సెంటీమీటర్లు',
  },
  gu: {
    'દા.ત.': 'દાખલા તરીકે',
    'ડૉ.': 'ડૉક્ટર',
    'કિ.મી.': 'કિલોમીટર',
    'સે.મી.': 'સેન્ટિમીટર',
  },
  kn: {
    'ಉದಾ.': 'ಉದಾಹರಣೆಗೆ',
    'ಡಾ.': 'ಡಾಕ್ಟರ್',
    'ಕಿ.ಮೀ.': 'ಕಿಲೋಮೀಟರ್',
    'ಸೆಂ.ಮೀ.': 'ಸೆಂಟಿಮೀಟರ್',
  },
};
