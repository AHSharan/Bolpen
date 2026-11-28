import { signal } from '@preact/signals';
import { commandKey } from '../interpreter/normalise';
import { lettersFromSpeech } from '../interpreter/text';
import { route } from '../router';
import { earcon } from '../speech/earcons';
import { speak } from '../speech/speaker';
import type { Utterance } from '../speech/types';
import { markChecked, replaceLast, uncertainList } from './editor';
import { currentQuestion, log, session, setAnswer, showChip, spelling } from './exam';

// "Check words": Bolpen reads each word it was unsure about; the student keeps it,
// replaces it ("replace with Y") or spells it. Nothing changes without the student saying so.

interface Item {
  qid: string;
  word: string;
  sentence: string;
}

const items = signal<Item[]>([]);
const index = signal(0);

export const checkWords = {
  active: signal(false),
  current: signal<(Item & { n: number; total: number }) | null>(null),

  async start(_u?: Utterance) {
    const s = session.value;
    if (!s) return;
    // On the review screen check every question; otherwise just this one.
    const qids = route.value.startsWith('/review') ? s.paper.questions.map((q) => q.id) : [currentQuestion.value!.id];
    const list = qids.flatMap((qid) => uncertainList(s.answers[qid]).map((u) => ({ qid, word: u.word, sentence: u.sentence })));
    const unique = list.filter((x, i) => list.findIndex((y) => y.qid === x.qid && y.word === x.word) === i);
    if (!unique.length) return showChip('There are no unsure words to check.', 'info');
    items.value = unique;
    index.value = 0;
    checkWords.active.value = true;
    await present(true);
  },

  async handle(u: Utterance) {
    const item = items.value[index.value];
    if (!item) return finish();
    const key = commandKey(u.transcript);

    if (spelling.value !== null) {
      if (/^(end spell|end spelling|done spelling|stop spelling)$/.test(key)) {
        const word = spelling.value;
        spelling.value = null;
        return word ? checkWords.spelled(word, u) : present();
      }
      spelling.value += lettersFromSpeech(u.transcript);
      return showChip(`Spelling: ${spelling.value.toUpperCase()}. Say "end spell" when done.`, 'info');
    }

    if (/^(keep|keep it|keep that|correct|it is correct|yes|theek hai|thik hai|ठीक है|सही है)$/.test(key)) {
      const s = session.value!;
      setAnswer(item.qid, markChecked(s.answers[item.qid], item.word));
      await log({ type: 'edit', questionId: item.qid, utteranceId: u.id, data: { op: 'check_keep', word: item.word } });
      showChip(`Kept "${item.word}"`, 'ok', true);
      return next();
    }
    const rep = /^(?:replace (?:it |that )?with|change (?:it |that )?to|it should be|it is) (.+)$/.exec(key);
    if (rep) return replaceWith(item, rep[1], u, false);
    if (/^(spell|spell it|spell that)$/.test(key)) {
      spelling.value = '';
      return showChip(`Spell the word for "${item.word}". Say the letters, then "end spell".`, 'info');
    }
    if (/^(next|next word|skip|skip it)$/.test(key)) return next();
    if (/^(stop|stop checking|done|finish|that is all)$/.test(key)) return finish();
    if (/^(repeat|again|say again|read again)$/.test(key)) return present();
    earcon('error');
    showChip('Say "keep", "replace with …", "spell", "next word" or "stop checking".', 'hint');
  },

  async spelled(word: string, u: Utterance) {
    const item = items.value[index.value];
    if (item) await replaceWith(item, word, u, true);
  },
};

async function replaceWith(item: Item, to: string, u: Utterance, spelled: boolean) {
  const s = session.value!;
  const r = replaceLast(s.answers[item.qid], item.word, to);
  if (!r.found) {
    showChip(`"${item.word}" is no longer in the answer.`, 'hint');
    return next();
  }
  setAnswer(item.qid, markChecked(r.answer, item.word));
  await log({ type: 'edit', questionId: item.qid, utteranceId: u.id, data: { op: spelled ? 'check_spell' : 'check_replace', from: item.word, to } });
  if (spelled) await log({ type: 'content_append', questionId: item.qid, utteranceId: u.id, data: { text: to, spelled: true, replaces: item.word } });
  showChip(`Replaced "${item.word}" with "${to}"`, 'ok', true);
  return next();
}

async function present(first = false) {
  const item = items.value[index.value];
  if (!item) return finish();
  checkWords.current.value = { ...item, n: index.value + 1, total: items.value.length };
  const intro = first ? `Checking ${items.value.length} word${items.value.length > 1 ? 's' : ''}. ` : '';
  showChip(`Word ${index.value + 1} of ${items.value.length}: "${item.word}" in "${item.sentence}"`, 'info');
  void speak(`${intro}${item.word}. Say keep, replace with, spell, or next word.`, /[ऀ-ॿ]/.test(item.word) ? 'hi' : 'en');
}

async function next() {
  index.value += 1;
  if (index.value >= items.value.length) return finish();
  return present();
}

function finish() {
  checkWords.active.value = false;
  checkWords.current.value = null;
  spelling.value = null;
  showChip('Finished checking words.', 'info');
}
