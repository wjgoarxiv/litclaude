// "현재 상황은?", "내가 뭐하면 돼?", "What's next?": is the whole prompt a question about where this session stands or
// what the user has to do? The prompt is cut into sentences and each one must be made of the parts below and nothing
// else, at least one of them a question. One word left over ("현재 상황 표를 README에 넣어줘") means it is a task and
// stays silent. It reads the raw prompt on purpose: a quote mark, a backtick or a host tag is something left over too.
const MAX_LENGTH = 160;

// Longest ending first: a sticky match takes the first alternative that fits.
const DO = "(?:하면\\s*(?:돼|되|될|됩|됨)|해야\\s*(?:돼|되|될|됩|됨|해|하|할|함|합))";
const ENDING = "(?:요|니까|니|나요?|냐|닝|지|죠|까요?|는\\s*지|는\\s*(?:거야|거니|건가요?)|는가|려나)?";
const TIME = "(?:지금|현재|이제)(?:은|는)?";
const NEXT = "(?:그\\s*)?다음(?:은|에|엔|에는)?";
const ME = "(?:내가|나는|난|제가|저는|전)";
const LEAD = `(?:(?:${TIME}|${NEXT}|${ME}|그럼|그러면)\\s*)*`;
const IS_WHAT = "(?:\\s*(?:뭐야|뭐지|뭐니|뭐예요|뭔가요|무엇인가요|있어|있나요?|있지|없어|없나요?|없지))?";
const STATE = "(?:진행\\s*중인\\s*)?(?:(?:진행|작업|진척)\\s*)?(?:상황|현황|상태)|진행\\s*(?:률|율|도)|진척도";

// `asks`: the words alone are also a statement or a command ("기다려", "지금은"), so the sentence needs a question
// mark, or a request to tell or show.
const QUESTIONS = [
  { pattern: `(?:${TIME}\\s*|현\\s*)?(?:전체(?:적인)?\\s*)?(?:${STATE})(?:은|는|이|을|를)?(?:\\s*(?:어때|어떤가요?|어떻게\\s*(?:돼|되나요?|됐어)|뭐야))?` },
  { pattern: `(?:${TIME}\\s*)?(?:어떤|무슨)\\s*(?:상황|상태)(?:이야|이지|이에요|인가요?|이니)?` },
  { pattern: "(?:지금은|현재는)", asks: true },
  { pattern: `(?:${TIME}\\s*)?어디까지\\s*(?:진행\\s*)?(?:됐|되었|왔)(?:어요?|나요?|니|지|습니까)`, asks: true },
  { pattern: "아직(?:도)?\\s*(?:작업|진행|실행)\\s*중(?:이야|인가요?|이에요|이니)?", asks: true },
  { pattern: "(?:앞으로\\s*)?얼마나\\s*(?:더\\s*)?(?:남았|걸려|걸릴까|걸리)(?:어요?|나요?|니|지|요|죠)?", asks: true },
  { pattern: "언제\\s*(?:쯤\\s*)?(?:다\\s*)?끝(?:나|날까)(?:요|나요|니)?", asks: true },
  { pattern: `${LEAD}(?:뭐를?|머|뭘|무엇을|무얼)\\s*${DO}${ENDING}(?:\\s*${LEAD})?` },
  { pattern: `${LEAD}(?:해야\\s*(?:할|하는|될|되는)|할)\\s*(?:것|거|게|일)(?:은|이|는)?${IS_WHAT}`, asks: true },
  { pattern: `${LEAD}(?:그냥\\s*)?(?:기다리면\\s*(?:돼|되|될|됩)${ENDING}|기다려(?:야\\s*(?:해|돼|하나|되나)요?)?|기다릴까요?)`, asks: true },
  { pattern: `${LEAD}남은\\s*(?:작업|일|할\\s*일|것|거|건|게|단계)(?:은|이|는)?${IS_WHAT}`, asks: true },

  { pattern: "(?:(?:how|what)(?:'s|\\s+is)\\s+|(?:show|give|tell|check)\\s+(?:me\\s+)?)?(?:the\\s+|our\\s+)?(?:(?:current|overall|latest)\\s+)?(?:progress\\s+status|status|progress)(?:\\s+(?:update|now|so\\s+far))?" },
  { pattern: "how(?:'s|\\s+is)\\s+it\\s+(?:going|now|looking)(?:\\s+now)?" },
  { pattern: "where\\s+(?:are\\s+we|do\\s+we\\s+stand)(?:\\s+now)?" },
  { pattern: "eta" },
  { pattern: "how\\s+(?:much|long)\\s+(?:more|longer|(?:more\\s+)?time\\s+(?:is\\s+)?left|is\\s+left)", asks: true },
  { pattern: "when\\s+(?:will|does)\\s+(?:it|this)\\s+(?:be\\s+(?:done|finished)|finish|end)", asks: true },
  { pattern: "what\\s+(?:should|can|must)\\s+i\\s+do(?:\\s+(?:now|next))?" },
  { pattern: "what\\s+do\\s+i\\s+(?:need|have)\\s+to\\s+do(?:\\s+(?:now|next))?" },
  { pattern: "what(?:'s|\\s+is)\\s+(?:next|left|remaining)(?:\\s+(?:now|to\\s+do))?" },
  { pattern: "(?:should|do)\\s+i\\s+(?:just\\s+)?(?:(?:need|have)\\s+to\\s+)?wait", asks: true },
];

const TELL = "(?:좀\\s*)?(?:알려|보여|말해|설명해|요약해|정리해)\\s*(?:줘요?|주세요|줄래요?|봐)|(?:inform|tell|show)\\s+me";
const FORM = [
  `(?:${TELL})`,
  "(?:아주\\s*|더\\s*|좀\\s*)?(?:(?:알기|이해하기|보기)\\s*쉽게|쉽게|간단히|간단하게|간략히|간략하게|짧게|자세히|자세하게|한눈에)",
  "(?:한국말|한국어|한글|영어|우리말)(?:로)?",
  "(?:in\\s+)?(?:ko-kr|en-us|korean|english)(?:\\s*(?:로|으로))?",
  "eli5(?:\\s*(?:로|으로))?",
  "(?:in\\s+)?(?:an?\\s+)?ascii(?:\\s*(?:형태|형식|그림|도표|format|art|chart))?(?:\\s*(?:로|으로))?",
  "(?:표|그림|도표)로",
  "(?:with\\s+)?(?:progress|gauge)\\s*bar(?:\\s*(?:로|으로|expression))?",
  "please|plz|briefly|simply|좀|그럼|혹시|다시",
];

const sticky = (pattern) => new RegExp(`(?:${pattern})`, "uy");
const questions = QUESTIONS.map(({ pattern, asks = false }) => ({ regex: sticky(pattern), asks }));
const forms = FORM.map((pattern) => ({ regex: sticky(pattern), form: true }));
const tells = new RegExp(TELL, "u");
const latin = /[a-z0-9]/u;

// The parts a sentence is made of, longest first at each place, or null when something is left over.
const partsOf = (sentence, grammar) => {
  const parts = [];
  let at = 0;
  while (at < sentence.length) {
    if (sentence[at] === " ") {
      at += 1;
      continue;
    }
    let best = null;
    for (const part of grammar) {
      part.regex.lastIndex = at;
      const end = at + (part.regex.exec(sentence)?.[0].trimEnd().length ?? 0);
      const cutsWord = latin.test(sentence[end - 1] ?? "") && latin.test(sentence[end] ?? "");
      if (end > (best?.end ?? at) && !cutsWord) best = { end, part };
    }
    if (!best) return null;
    parts.push(best.part);
    at = best.end;
  }
  return parts;
};

const sentencesOf = (text) =>
  [...text.toLowerCase().normalize("NFC").replaceAll("’", "'").replace(/[ \t]+/gu, " ").matchAll(/([^?？!.,…~\n\r]+)([?？!.,…~\n\r ]*)/gu)]
    .map(([, words, end]) => ({ words: words.trim(), asked: /[?？]/u.test(end) }))
    .filter(({ words }) => words !== "");

/** True when the whole prompt, typed without `lit`, asks where things stand or what the user has to do. */
export const isStatusQuestion = (prompt) => {
  if (typeof prompt !== "string" || prompt.length > MAX_LENGTH) return false;
  let found = false;
  for (const { words, asked } of sentencesOf(prompt)) {
    const parts = partsOf(words, [...questions, ...forms]);
    if (!parts) return false;
    for (const { form, asks } of parts) {
      if (form) continue;
      if (asks && !asked && !tells.test(words)) return false;
      found = true;
    }
  }
  return found;
};

// The words that open the status view after `lit`. They are one word with several spellings: nothing below asks which.
const WHERE = "어디까지(?:\\s*(?:진행\\s*)?(?:했|됐|되었|왔)(?:어요?|나요?|니|냐|지|죠|더라|습니까)?)?";
const STATUS_HEAD = new RegExp(`^\\s*lit(?:work)?(?:\\s+|-)(?:now|adhd|rewind|지금|현황|${WHERE})(?:은|는)?(?![a-z0-9_-])`, "iu");
const DETAIL = "(?:in\\s+|with\\s+)?details?|per[\\s-]session|상세(?:히|하게)?|세션별(?:로)?";
const HERE = "--here|여기만|this\\s+folder\\s+only";
const options = [DETAIL, WHERE, HERE, "--since\\s+\\d{1,4}[dhm]", "--max\\s+\\d{1,2}", "--(?:lang\\s+)?(?:en|ko)"].map((pattern) => ({ regex: sticky(pattern), form: true }));

/**
 * True when the whole prompt is `lit` and a status word (`lit now`, `lit adhd`, `lit 어디까지`, ...), with only such a
 * question, words about language or form, or the card's own options after it. One word more makes it a lit task.
 */
export const isStatusRoute = (prompt) => {
  if (typeof prompt !== "string" || prompt.length > MAX_LENGTH) return false;
  const head = STATUS_HEAD.exec(prompt)?.[0];
  return head !== undefined && sentencesOf(prompt.slice(head.length)).every(({ words }) => partsOf(words, [...questions, ...forms, ...options]) !== null);
};

/** What the words after a status word ask for: the board with detail, the card's flags, and the language they show. */
export const statusOptions = (prompt) => {
  const text = String(prompt ?? "");
  const since = /--since\s+(\d{1,4}[dhm])\b/iu.exec(text)?.[1];
  const max = /--max\s+(\d{1,2})\b/iu.exec(text)?.[1];
  return {
    detail: new RegExp(`자세히|자세하게|\\b(?:${DETAIL})\\b(?!\\.\\w)|상세|세션별`, "iu").test(text),
    flags: [new RegExp(`(?:${HERE})(?![\\w-])`, "iu").test(text) ? "--here" : "", since ? `--since ${since}` : "", max ? `--max ${max}` : ""].filter(Boolean).join(" "),
    lang: /--(?:lang\s+)?en\b|\benglish\b|\ben-us\b|영어/iu.test(text) ? "en" : /\p{Script=Hangul}|--(?:lang\s+)?ko\b|ko-kr|korean/iu.test(text) ? "ko" : null,
  };
};
