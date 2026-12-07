import { asciiDigits } from '@shared/langs';

// Shared by maths and diagrams said in Hindi or Marathi. Chrome writes Hindi and Marathi speech in
// Devanagari, English words included ("एक्स स्क्वेयर", "सेल C7 पर"). These helpers cut such a line
// into words and even out spelling, so a word table can read it back.

/** One spelling for each word: no nukta, chandrabindu as anusvara, no zero-width joiners. */
export const devKey = (w: string) =>
  w
    .normalize('NFC')
    .replace(/़/g, '')
    .replace(/ँ/g, 'ं')
    .replace(/[‌‍]/g, '');

const DEV = 'ऀ-ॿ';

/** Words of a line: ASCII digits, and Devanagari split from digits and Latin letters ("C7पर" is "C7 पर"). */
export function indicTokens(text: string): string[] {
  return asciiDigits(text.normalize('NFC'))
    .replace(/[।॥?!;:"“”]/g, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/,/g, ' , ')
    .replace(new RegExp(`([0-9A-Za-z])(?=[${DEV}])`, 'g'), '$1 ')
    .replace(new RegExp(`([${DEV}])(?=[0-9A-Za-z])`, 'g'), '$1 ')
    .split(/\s+/)
    .filter(Boolean);
}

/** A table keyed by devKey spelling, so every spelling variant listed (or not) finds its entry. */
export function wordTable<T>(entries: Record<string, T>): Map<string, T> {
  return new Map(Object.entries(entries).map(([k, v]) => [devKey(k), v]));
}

/** Number words in Hindi and Marathi, and English number words as Chrome writes them in Devanagari. */
export const NUMBER_WORDS = wordTable<number>({
  शून्य: 0, ज़ीरो: 0, जीरो: 0, वन: 1, दो: 2, दोन: 2, तीन: 3, थ्री: 3, चार: 4, फोर: 4, पांच: 5, पाच: 5, फाइव: 5, फाईव: 5,
  छह: 6, छः: 6, छे: 6, सहा: 6, सिक्स: 6, सात: 7, सेवन: 7, आठ: 8, नौ: 9, नऊ: 9, नाइन: 9, दस: 10, दहा: 10, टेन: 10,
  ग्यारह: 11, अकरा: 11, बारह: 12, बारा: 12, तेरह: 13, तेरा: 13, चौदह: 14, चौदा: 14, पंद्रह: 15, पंधरा: 15, सोलह: 16, सोळा: 16,
  सत्रह: 17, सतरा: 17, अठारह: 18, अठरा: 18, उन्नीस: 19, एकोणीस: 19, बीस: 20, वीस: 20, तीस: 30, चालीस: 40, चाळीस: 40,
  पचास: 50, पन्नास: 50, साठ: 60, सत्तर: 70, अस्सी: 80, ऐंशी: 80, नब्बे: 90, नव्वद: 90, सौ: 100, शंभर: 100,
});

/** Letter names as Chrome writes them in Devanagari ("सी" is C). Not "के": that is the Hindi word "of". */
export const LETTER_NAMES = wordTable<string>({
  ए: 'A', बी: 'B', सी: 'C', डी: 'D', ई: 'E', एफ: 'F', एफ़: 'F', जी: 'G', एच: 'H', आई: 'I', जे: 'J', एल: 'L', एम: 'M', एन: 'N',
  ओ: 'O', पी: 'P', क्यू: 'Q', आर: 'R', एस: 'S', टी: 'T', यू: 'U', वी: 'V', डब्ल्यू: 'W', वाई: 'Y', वाय: 'Y', ज़ेड: 'Z', जेड: 'Z', झेड: 'Z',
});

// Marathi joins postpositions to the word: "सेलच्या" (of the cell), "सिरीजमध्ये" (in series), "रेषेला".
const SUFFIXES = ['मध्ये', 'पासून', 'पर्यंत', 'पेक्षा', 'च्या', 'चा', 'ची', 'चे', 'ला', 'ना', 'ने', 'वर'].map(devKey);

/** Splits a known word from a Marathi postposition joined to it. `known` decides what a word is. */
export function splitSuffixes(tokens: string[], known: (key: string) => boolean): string[] {
  return tokens.flatMap((t) => {
    const k = devKey(t);
    if (known(k)) return [t];
    for (const s of SUFFIXES) {
      if (k.length > s.length + 1 && k.endsWith(s) && known(k.slice(0, -s.length))) return [k.slice(0, -s.length), s];
    }
    return [t];
  });
}
