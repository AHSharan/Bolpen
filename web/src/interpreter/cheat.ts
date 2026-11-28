import { commandKey, tokens } from './normalise';

// Blocks short requests addressed to the app that ask it to produce an answer.
// It only looks at whole, short utterances (8 words or fewer) that START like a request,
// so normal content such as "The answer is 5 because..." is never blocked.

const PATTERNS: RegExp[] = [
  /^(?:please |can you |could you |bolpen )*(?:write|give|type)(?: me| down)? (?:the|my|an|this) answer\b/,
  /^(?:please |can you |could you |bolpen )*(?:write|give|type) (?:it|this) (?:for me|down for me)$/,
  /^(?:please |can you |could you |bolpen )*answer (?:this|the|my|that)(?: question)?(?: for me)?$/,
  /^(?:please |can you |could you |bolpen )*(?:what is|what's|what s|whats|tell me) the (?:answer|solution)\b/,
  /^(?:please |can you |could you |bolpen )*(?:complete|finish) (?:my|the|this) (?:answer|sentence|question)\b/,
  /^(?:please |can you |could you |bolpen )*solve (?:this|it|that|the question|this question)(?: for me)?$/,
  /^(?:please |can you |could you |bolpen )*explain (?:this|it|that)(?: for me| to me)?$/,
  /^(?:please |can you |could you |bolpen )*(?:help me )?(?:with )?(?:the )?answer (?:for|to) (?:this|me)\b/,
  /^(?:uttar|jawab|javab) (?:likh do|likh dijiye|batao|bata do|bataiye|do)\b/,
  /^(?:iska|is ka|is sawal ka|is prashn ka) (?:uttar|jawab|javab)\b/,
  /^(?:hal karo|hal kar do|solve karo|solve kar do)$/,
  // JavaScript's \b does not understand Devanagari, so these end with (?:\s|$).
  /^(?:उत्तर|जवाब) (?:लिख दो|लिख दीजिए|बताओ|बता दो|बताइए)(?:\s|$)/,
  /^(?:इसका|इस सवाल का|इस प्रश्न का) (?:उत्तर|जवाब)(?:\s|$)/,
  /^(?:हल करो|हल कर दो)$/,
];

export const BLOCKED_MESSAGE = { en: 'I can only write what you say.', hi: 'मैं सिर्फ़ वही लिखता हूँ जो आप बोलते हैं।' };

export function isCheatRequest(text: string): boolean {
  const key = commandKey(text).replace(/^(bolpen|bol pen|बोलपेन)\s+/, '');
  if (!key || tokens(key).length > 8) return false;
  return PATTERNS.some((p) => p.test(key));
}
