/**
 * Resolve BCP-shaped lesson citations against scripture packs.
 * Pack shape: data/scripture/{edition}.json (scripture-pack-v1).
 */

import { lessonCitation } from "./lectionary.js?v=staging-d40e82cbd16d567207c6242c377a7e08caf65659";

const MISS = Object.freeze({
  UNKNOWN_BOOK: "unknown_book",
  MISSING_VERSES: "missing_verses",
  PACK_UNAVAILABLE: "pack_unavailable",
  EMPTY: "empty",
});

/** Map common lectionary names / abbreviations → USFX OSIS ids. */
const BOOK_ALIASES = Object.freeze({
  genesis: "GEN", gen: "GEN",
  exodus: "EXO", exo: "EXO", ex: "EXO",
  leviticus: "LEV", lev: "LEV",
  numbers: "NUM", num: "NUM", nu: "NUM",
  deuteronomy: "DEU", deut: "DEU", deu: "DEU", dt: "DEU",
  joshua: "JOS", josh: "JOS", jos: "JOS",
  judges: "JDG", judg: "JDG", jdg: "JDG",
  ruth: "RUT", rut: "RUT",
  "1 samuel": "1SA", "1 sam": "1SA", "1sa": "1SA", "i samuel": "1SA", "i sam": "1SA",
  "2 samuel": "2SA", "2 sam": "2SA", "2sa": "2SA", "ii samuel": "2SA", "ii sam": "2SA",
  "1 kings": "1KI", "1 kgs": "1KI", "1ki": "1KI", "i kings": "1KI",
  "2 kings": "2KI", "2 kgs": "2KI", "2ki": "2KI", "ii kings": "2KI",
  "1 chronicles": "1CH", "1 chron": "1CH", "1chr": "1CH", "1ch": "1CH", "i chronicles": "1CH",
  "2 chronicles": "2CH", "2 chron": "2CH", "2chr": "2CH", "2ch": "2CH", "ii chronicles": "2CH",
  ezra: "EZR", ezr: "EZR",
  nehemiah: "NEH", neh: "NEH",
  esther: "EST", est: "EST",
  job: "JOB",
  psalm: "PSA", psalms: "PSA", psa: "PSA", ps: "PSA",
  proverb: "PRO", proverbs: "PRO", prov: "PRO", pro: "PRO",
  ecclesiastes: "ECC", eccles: "ECC", ecc: "ECC", qoheleth: "ECC",
  "song of solomon": "SNG", "song of songs": "SNG", canticles: "SNG", cant: "SNG", sng: "SNG", ss: "SNG",
  isaiah: "ISA", isa: "ISA", is: "ISA",
  jeremiah: "JER", jer: "JER",
  lamentations: "LAM", lam: "LAM",
  ezekiel: "EZK", ezek: "EZK", eze: "EZK", ezk: "EZK",
  daniel: "DAN", dan: "DAN",
  hosea: "HOS", hos: "HOS",
  joel: "JOL", jol: "JOL",
  amos: "AMO", amo: "AMO",
  obadiah: "OBA", obad: "OBA", oba: "OBA",
  jonah: "JON", jon: "JON",
  micah: "MIC", mic: "MIC",
  nahum: "NAM", nah: "NAM", nam: "NAM",
  habakkuk: "HAB", hab: "HAB",
  zephaniah: "ZEP", zeph: "ZEP", zep: "ZEP",
  haggai: "HAG", hag: "HAG",
  zechariah: "ZEC", zech: "ZEC", zec: "ZEC",
  malachi: "MAL", mal: "MAL",
  matthew: "MAT", matt: "MAT", mat: "MAT", mt: "MAT",
  mark: "MRK", mk: "MRK", mrk: "MRK",
  luke: "LUK", luk: "LUK", lk: "LUK",
  john: "JHN", jn: "JHN", jhn: "JHN",
  acts: "ACT", act: "ACT",
  romans: "ROM", rom: "ROM",
  "1 corinthians": "1CO", "1 cor": "1CO", "1cor": "1CO", "1co": "1CO", "i corinthians": "1CO",
  "2 corinthians": "2CO", "2 cor": "2CO", "2cor": "2CO", "2co": "2CO", "ii corinthians": "2CO",
  galatians: "GAL", gal: "GAL",
  ephesians: "EPH", eph: "EPH",
  philippians: "PHP", phil: "PHP", php: "PHP",
  colossians: "COL", col: "COL",
  "1 thessalonians": "1TH", "1 thess": "1TH", "1th": "1TH", "i thessalonians": "1TH",
  "2 thessalonians": "2TH", "2 thess": "2TH", "2th": "2TH", "ii thessalonians": "2TH",
  "1 timothy": "1TI", "1 tim": "1TI", "1ti": "1TI", "i timothy": "1TI",
  "2 timothy": "2TI", "2 tim": "2TI", "2ti": "2TI", "ii timothy": "2TI",
  titus: "TIT", tit: "TIT",
  philemon: "PHM", phlm: "PHM", phm: "PHM",
  hebrews: "HEB", heb: "HEB",
  james: "JAS", jas: "JAS", jm: "JAS",
  "1 peter": "1PE", "1 pet": "1PE", "1pe": "1PE", "i peter": "1PE",
  "2 peter": "2PE", "2 pet": "2PE", "2pe": "2PE", "ii peter": "2PE",
  "1 john": "1JN", "1 jn": "1JN", "1jn": "1JN", "i john": "1JN",
  "2 john": "2JN", "2 jn": "2JN", "2jn": "2JN", "ii john": "2JN",
  "3 john": "3JN", "3 jn": "3JN", "3jn": "3JN", "iii john": "3JN",
  jude: "JUD", jud: "JUD",
  revelation: "REV", rev: "REV", apocalypse: "REV",
  // Deuterocanon / Apocrypha (WEB engwebu, KJV, BCP)
  wisdom: "WIS", wis: "WIS", "wisdom of solomon": "WIS",
  ecclus: "SIR", "ecclus.": "SIR", sirach: "SIR", sir: "SIR", ecclesiasticus: "SIR",
  baruch: "BAR", bar: "BAR",
  tobit: "TOB", tob: "TOB",
  judith: "JDT", jdt: "JDT",
  "1 maccabees": "1MA", "1 macc": "1MA", "1ma": "1MA", "i maccabees": "1MA",
  "2 maccabees": "2MA", "2 macc": "2MA", "2ma": "2MA", "ii maccabees": "2MA",
  "1 esdras": "1ES", "1 esd": "1ES", "i esdras": "1ES",
  "2 esdras": "2ES", "2 esd": "2ES", "ii esdras": "2ES",
  "song of the three": "DAG", susanna: "DAG", "bel and the dragon": "DAG",
});

export const SCRIPTURE_MISS = MISS;

export function normalizeCitation(citation) {
  let s = String(citation || "").trim();
  s = s.replace(/\*+\s*$/g, "");
  s = s.replace(/^or\s+/i, "");
  s = lessonCitation(s);
  // Prefer the first alternative when Simple packs embed "A, or B" / "A or B".
  const orSplit = s.split(/\s*,\s*or\s+|\s+or\s+/i);
  if (orSplit.length > 1) s = orSplit[0].trim();
  s = s.replace(/[—-]/g, "–");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

const SINGLE_CHAPTER_BOOKS = new Set(["OBA", "PHM", "2JN", "3JN", "JUD"]);

function citationParts(citation) {
  // Include optional portions. An opening parenthesis after a book or colon
  // starts its first range. Within a verse list it separates two ranges.
  return citation
    .replace(/([a-z.]\s+|:)\((?=\d)/gi, "$1")
    .split(/[(),;]/)
    .map(part => part.trim())
    .filter(Boolean);
}

function resolveBookId(name) {
  const key = String(name || "").trim().toLowerCase().replace(/\./g, "");
  if (BOOK_ALIASES[key]) return BOOK_ALIASES[key];
  // Try without trailing period variants already stripped; numbered books with loose spacing.
  const compact = key.replace(/\s+/g, " ");
  if (BOOK_ALIASES[compact]) return BOOK_ALIASES[compact];
  return null;
}

// A comma or semicolon carries the previous book and ending chapter forward.
// In Job 32:1-10, 19--33:1, 19-28, the last range belongs to chapter 33.
function parseSegment(text, context) {
  const match = text.match(/^(?:(.+?)\s+)?(?:(\d+):)?(\d+)[a-z]?(?:\s*–\s*(?:(\d+):)?(\d+)[a-z]?)?$/i);
  if (!match) return { error: MISS.MISSING_VERSES };
  const [, name, chapter, first, toChapter, last] = match;
  const bookId = name ? resolveBookId(name) : context.bookId;
  if (!bookId) return { error: MISS.UNKNOWN_BOOK, book: name };

  // "Psalm 50" is a whole chapter, but "Jude 17-25" cites verses in chapter 1.
  if (name && !chapter && !SINGLE_CHAPTER_BOOKS.has(bookId)) {
    if (last) return { error: MISS.MISSING_VERSES };
    return { bookId, startChapter: Number(first), endChapter: Number(first), startVerse: 1, endVerse: null };
  }
  const startChapter = chapter ? Number(chapter) : name ? 1 : context.endChapter;
  return {
    bookId,
    startChapter,
    startVerse: Number(first),
    endChapter: toChapter ? Number(toChapter) : startChapter,
    endVerse: Number(last || first),
  };
}

function versesInChapter(pack, bookId, chapter) {
  const ch = pack?.books?.[bookId]?.[chapter] || pack?.books?.[bookId]?.[String(chapter)];
  if (!ch) return [];
  return Object.keys(ch).map(Number).sort((a, b) => a - b);
}

function expandRange(pack, bookId, range) {
  const out = [];
  let { startChapter, startVerse, endChapter, endVerse } = range;
  for (let chapter = startChapter; chapter <= endChapter; chapter += 1) {
    const nums = versesInChapter(pack, bookId, chapter);
    if (!nums.length) return [];
    const from = chapter === startChapter ? startVerse : nums[0];
    const to = chapter === endChapter
      ? (endVerse == null ? nums[nums.length - 1] : endVerse)
      : nums[nums.length - 1];
    if (from > nums.at(-1) || to < from) return [];
    for (const n of nums) {
      if (n < from || n > to) continue;
      const text = pack.books[bookId][chapter]?.[n] || pack.books[bookId][String(chapter)]?.[String(n)];
      if (text) out.push({ bookId, chapter, verse: n, text });
    }
  }
  return out;
}

/**
 * @param {string} citation
 * @param {object|null} pack scripture-pack-v1
 * @returns {{ ok: true, verses: Array, citation: string } | { ok: false, reason: string, citation: string, detail?: string }}
 */
export function resolveCitation(citation, pack) {
  const normalized = normalizeCitation(citation);
  if (!normalized) return { ok: false, reason: MISS.EMPTY, citation: String(citation || "") };
  if (!pack?.books) return { ok: false, reason: MISS.PACK_UNAVAILABLE, citation: normalized };

  // WEB places the concluding doxology at the end of chapter 14.
  const lookup = normalized === "Romans 16:17–27" && pack.edition === "engwebp" && !pack.books.ROM?.[16]?.[25]
    ? "Romans 16:17–24; 14:24–26"
    : normalized;
  const verses = [];
  let context = {};
  for (const part of citationParts(lookup)) {
    const range = parseSegment(part, context);
    if (range.error || !pack.books[range.bookId]) {
      return { ok: false, reason: range.error || MISS.UNKNOWN_BOOK, citation: normalized, detail: range.book || part };
    }
    const segment = expandRange(pack, range.bookId, range);
    if (!segment.length) return { ok: false, reason: MISS.MISSING_VERSES, citation: normalized, detail: part };
    // Packs store whole verses. The two halves in 48a(48b-56) share one verse.
    const last = verses.at(-1);
    if (last?.bookId === range.bookId && last.chapter === segment[0].chapter && last.verse === segment[0].verse) {
      segment.shift();
    }
    verses.push(...segment);
    context = range;
  }

  if (verses.length === 0) {
    return { ok: false, reason: MISS.MISSING_VERSES, citation: normalized };
  }
  return { ok: true, verses, citation: normalized };
}

export { unavailableNote } from "./reader-rules.js?v=staging-d40e82cbd16d567207c6242c377a7e08caf65659";
