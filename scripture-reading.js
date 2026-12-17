import { editionForMode } from "./scripture-preference.js?v=staging-2f1bcf5902c44f7791b25b3503ed765e6e258236";
import { resolveCitation, unavailableNote } from "./scripture-resolve.js?v=staging-2f1bcf5902c44f7791b25b3503ed765e6e258236";
import { psalmChoices } from "./lectionary.js?v=staging-2f1bcf5902c44f7791b25b3503ed765e6e258236";

/** Unicode ellipsis used when a verse is split across pages. */
export const VERSE_ELLIPSIS = "\u2026";

/**
 * Verse number for a page fragment. The ellipsis sits on the number, at the
 * side where the verse crosses the page:
 * - starts && ends → "7"
 * - starts && !ends → "7…" (continues onto the next page)
 * - !starts && ends → "…7" (continued from the previous page)
 * - !starts && !ends → "…7…" (a middle fragment)
 */
export function formatVerseMarker(verse, { starts = true, ends = true } = {}) {
  const n = String(verse);
  if (starts && ends) return n;
  if (starts && !ends) return `${n}${VERSE_ELLIPSIS}`;
  if (!starts && ends) return `${VERSE_ELLIPSIS}${n}`;
  return `${VERSE_ELLIPSIS}${n}${VERSE_ELLIPSIS}`;
}

export function versesToPageText(verses) {
  return (verses || [])
    .map(verse => {
      if (verse?.kind === "heading") return String(verse.text || "").trim();
      const text = String(verse.text || "").trim();
      return `${formatVerseMarker(verse.verse)} ${text}`.trim();
    })
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Whether a Simple Prayer scripture page shows the citation above the body.
 * Multi-chapter lessons still show it on page 1. Multi-chapter Psalms name
 * each Psalm in the body instead, and continuation pages use the label only.
 * Height measurement has to reserve this same citation. Hiding it while
 * measuring lets the last lines of the page paint under the screen edge,
 * and those lines are not repeated on the next page.
 */
export function scripturePageShowsCitation({ focus, chapterHeadings = false, page = 0 } = {}) {
  if (page > 0) return false;
  if (chapterHeadings && focus === "PS") return false;
  return true;
}

/** Display titles for USFX / OSIS book ids used in scripture packs. */
const BOOK_LABELS = Object.freeze({
  GEN: "Genesis", EXO: "Exodus", LEV: "Leviticus", NUM: "Numbers", DEU: "Deuteronomy",
  JOS: "Joshua", JDG: "Judges", RUT: "Ruth", "1SA": "1 Samuel", "2SA": "2 Samuel",
  "1KI": "1 Kings", "2KI": "2 Kings", "1CH": "1 Chronicles", "2CH": "2 Chronicles",
  EZR: "Ezra", NEH: "Nehemiah", EST: "Esther", JOB: "Job", PSA: "Psalm", PRO: "Proverbs",
  ECC: "Ecclesiastes", SNG: "Song of Solomon", ISA: "Isaiah", JER: "Jeremiah", LAM: "Lamentations",
  EZK: "Ezekiel", DAN: "Daniel", HOS: "Hosea", JOL: "Joel", AMO: "Amos", OBA: "Obadiah",
  JON: "Jonah", MIC: "Micah", NAM: "Nahum", HAB: "Habakkuk", ZEP: "Zephaniah", HAG: "Haggai",
  ZEC: "Zechariah", MAL: "Malachi", MAT: "Matthew", MRK: "Mark", LUK: "Luke", JHN: "John",
  ACT: "Acts", ROM: "Romans", "1CO": "1 Corinthians", "2CO": "2 Corinthians", GAL: "Galatians",
  EPH: "Ephesians", PHP: "Philippians", COL: "Colossians", "1TH": "1 Thessalonians",
  "2TH": "2 Thessalonians", "1TI": "1 Timothy", "2TI": "2 Timothy", TIT: "Titus", PHM: "Philemon",
  HEB: "Hebrews", JAS: "James", "1PE": "1 Peter", "2PE": "2 Peter", "1JN": "1 John",
  "2JN": "2 John", "3JN": "3 John", JUD: "Jude", REV: "Revelation",
  WIS: "Wisdom", SIR: "Ecclesiasticus", BAR: "Baruch", TOB: "Tobit", JDT: "Judith",
  "1MA": "1 Maccabees", "2MA": "2 Maccabees", "1ES": "1 Esdras", "2ES": "2 Esdras",
  ESG: "Esther (Greek)", MAN: "Prayer of Manasses", PS2: "Psalm 151",
  "3MA": "3 Maccabees", "4MA": "4 Maccabees", DAG: "Daniel (Greek)",
});

export function chapterHeadingLabel(bookId, chapter) {
  const label = BOOK_LABELS[bookId] || String(bookId || "").trim() || "Chapter";
  return `${label} ${chapter}`;
}

function distinctChapterKeys(verses) {
  const keys = new Set();
  for (const verse of verses || []) {
    if (verse?.kind === "heading") continue;
    const chapter = Number(verse?.chapter);
    if (!verse?.bookId || !Number.isFinite(chapter)) continue;
    keys.add(`${verse.bookId}:${chapter}`);
  }
  return keys;
}

/**
 * Insert a book+chapter heading before each discrete chapter in a verse list.
 * e.g. Psalm 19, Hebrews 11, Hebrews 12.
 */
export function withChapterHeadings(verses) {
  const out = [];
  let lastKey = null;
  for (const verse of verses || []) {
    if (verse?.kind === "heading") {
      out.push(verse);
      lastKey = null;
      continue;
    }
    const chapter = Number(verse?.chapter);
    const bookId = verse?.bookId;
    if (bookId && Number.isFinite(chapter)) {
      const key = `${bookId}:${chapter}`;
      if (key !== lastKey) {
        out.push({ kind: "heading", text: chapterHeadingLabel(bookId, chapter) });
        lastKey = key;
      }
    }
    out.push(verse);
  }
  return out;
}

/** @deprecated Use withChapterHeadings */
export const withPsalmChapterHeadings = withChapterHeadings;

/**
 * Insert per-chapter body headings when a reading spans more than one chapter.
 * Single-chapter Psalms keep the full citation in focus chrome (e.g. Psalm 89:19–52)
 * instead of a bare "Psalm 89" body heading.
 */
export function decorateScriptureVerses(verses) {
  if (!verses?.length) return { verses: verses || [], chapterHeadings: false };
  const keys = distinctChapterKeys(verses);
  if (keys.size <= 1) return { verses: verses || [], chapterHeadings: false };
  return { verses: withChapterHeadings(verses), chapterHeadings: true };
}

// BCP Psalter boundaries that fall on different verse numbers in both
// bundled Bibles. Keep the printed appointment in the overview and in Rite II.
const BIBLE_PSALM_RANGES = {
  "18:1-20": "18:1-19",
  "18:21-50": "18:20-50",
  "21:1-7(8-14)": "21:1-13",
  "37:1-18": "37:1-17",
  "37:19-42": "37:18-40",
  "40:1-14(15-19)": "40:1-17",
  "51:1-18(19-20)": "51:1-19",
  "68:1-20(21-23)24-36": "68:1-35",
  "69:1-23": "69:1-21",
  "69:1-23(24-30)31-38": "69:1-36",
  "109:1-4(5-19)20-30": "109:1-31",
  "139:1-17(18-23)": "139:1-24",
};

/** Pick the first complete Psalm alternative for each office before splitting the list. */
export function psalmTokensToCitation(tokens) {
  const raw = Array.isArray(tokens) ? tokens.join(", ") : String(tokens || "");
  return raw.split(/\n+/)
    .flatMap(line => psalmChoices(line)[0].split(/[,;]/))
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => "Psalm " + (BIBLE_PSALM_RANGES[part] || part))
    .join("; ");
}

/** Citation for Simple PS focus given morning/evening token strings and display prefs. */
export function simplePsalmCitation(psalms, {
  psalmDisplayMode = "together",
  psalmOffice = "morning",
} = {}) {
  if (!psalms) return "";
  if (psalmDisplayMode === "by-time-of-day") {
    const office = psalmOffice === "evening" ? "evening" : "morning";
    return psalmTokensToCitation(psalms[office] || "");
  }
  return [psalms.morning, psalms.evening].map(psalmTokensToCitation).filter(Boolean).join("; ");
}

/** Non-whitespace runs in `text`, as [start, end) indexes into that string. */
function whitespaceWordSpans(text) {
  const spans = [];
  const pattern = /\S+/g;
  let match = pattern.exec(text);
  while (match) {
    spans.push([match.index, match.index + match[0].length]);
    match = pattern.exec(text);
  }
  return spans;
}

/** Exact slice of source words [start, end), including the spaces between them. */
function sliceWords(text, spans, start, end) {
  if (end <= start) return "";
  return text.slice(spans[start][0], spans[end - 1][1]);
}

/**
 * Pack verse fragments into pages that fill available height.
 * `fits(pageText, pageIndex)` returns true when the candidate fits.
 * Mid-verse splits keep the original characters in order and put the
 * ellipsis on the verse number.
 * @returns {{ pages: string[], pageHeadings: (string|null)[] }}
 *   pageHeadings[i] is the chapter title in force at the start of page i
 *   (leading heading on that page, else the chapter continued from prior pages).
 */
export function paginateScriptureVersesByFit(verses, fits) {
  if (!verses?.length) return { pages: [], pageHeadings: [] };
  const pages = [];
  const pageHeadings = [];
  let blocks = [];
  let currentHeading = null;

  const pageText = list => list.map(block => `${block.marker} ${block.text}`.trim()).join("\n\n");
  const tryFit = list => fits(pageText(list), pages.length);
  const commit = () => {
    if (!blocks.length) return;
    const leading = blocks[0]?.heading ? blocks[0].marker : null;
    pageHeadings.push(leading || currentHeading);
    for (const block of blocks) {
      if (block.heading) currentHeading = block.marker;
    }
    pages.push(pageText(blocks));
    blocks = [];
  };

  for (const verse of verses) {
    if (verse?.kind === "heading") {
      const marker = String(verse.text || "").trim();
      if (!marker) continue;
      const next = [...blocks, { marker, text: "", heading: true }];
      if (blocks.length && !tryFit(next)) commit();
      blocks.push({ marker, text: "", heading: true });
      continue;
    }

    const source = String(verse.text || "").trim();
    const spans = whitespaceWordSpans(source);
    if (spans.length === 0) {
      const marker = formatVerseMarker(verse.verse);
      const next = [...blocks, { marker, text: "" }];
      if (blocks.length && !tryFit(next)) commit();
      blocks.push({ marker, text: "" });
      continue;
    }

    let start = 0;
    let isStart = true;
    while (start < spans.length) {
      let bestEnd = start;
      for (let end = start + 1; end <= spans.length; end += 1) {
        const marker = formatVerseMarker(verse.verse, {
          starts: isStart,
          ends: end === spans.length,
        });
        const text = sliceWords(source, spans, start, end);
        if (tryFit([...blocks, { marker, text }])) bestEnd = end;
        else break;
      }

      if (bestEnd === start) {
        if (blocks.length) {
          commit();
          continue;
        }
        // Empty page still cannot fit the next word — emit it to guarantee progress.
        bestEnd = start + 1;
      } else if (bestEnd < spans.length) {
        // Dropping the trailing ellipsis can make the finished verse shorter
        // than the candidate that just failed. Take the whole remainder when
        // that shorter marker actually fits.
        const marker = formatVerseMarker(verse.verse, { starts: isStart, ends: true });
        const text = sliceWords(source, spans, start, spans.length);
        if (tryFit([...blocks, { marker, text }])) bestEnd = spans.length;
      }

      const ends = bestEnd === spans.length;
      blocks.push({
        marker: formatVerseMarker(verse.verse, { starts: isStart, ends }),
        text: sliceWords(source, spans, start, bestEnd),
      });
      start = bestEnd;
      isStart = false;
      if (!ends) commit();
    }
  }
  commit();
  return { pages, pageHeadings };
}

/** Chapter title in force at the start of an unfitted (single) page. */
export function initialScripturePageHeading(verses) {
  for (const verse of verses || []) {
    if (verse?.kind === "heading" && verse.text) return String(verse.text);
  }
  return null;
}

/**
 * Body text for a scripture page. On continuation pages, a leading chapter
 * heading that already appears as the page title is omitted from the body.
 */
export function scripturePageBodyText(built, page) {
  let text = built?.pages?.[page] || "";
  if (!built?.chapterHeadings || page <= 0) return text;
  const title = built.pageHeadings?.[page];
  if (!title) return text;
  if (text === title) return "";
  if (text.startsWith(`${title}\n\n`)) return text.slice(title.length + 2);
  if (text.startsWith(`${title}\n`)) return text.slice(title.length + 1);
  return text;
}

/**
 * Build focus payload for a citation under the current scripture mode.
 * @returns {{ pages: string[], verses: Array|null, citation: string, unavailable: boolean } | null}
 *   null means Off (caller keeps citation-only UI).
 *   Available lessons ship all verses as one initial page; the UI measures and refits.
 */
export function scriptureLessonPages({
  citation,
  scriptureMode,
  pack,
}) {
  if (!scriptureMode || scriptureMode === "off") return null;
  const edition = editionForMode(scriptureMode);
  if (!edition) return null;
  if (!pack) {
    return {
      pages: [unavailableNote()],
      verses: null,
      citation: String(citation || ""),
      unavailable: true,
    };
  }
  const resolved = resolveCitation(citation, pack);
  if (!resolved.ok) {
    return {
      pages: [unavailableNote()],
      verses: null,
      citation: resolved.citation || String(citation || ""),
      unavailable: true,
    };
  }
  const decorated = decorateScriptureVerses(resolved.verses);
  return {
    pages: [versesToPageText(decorated.verses)],
    verses: decorated.verses,
    citation: resolved.citation,
    unavailable: false,
    chapterHeadings: decorated.chapterHeadings,
    pageHeadings: decorated.chapterHeadings
      ? [initialScripturePageHeading(decorated.verses)]
      : null,
  };
}

export function applyScriptureToSimpleView(view, {
  scriptureMode,
  pack,
  psalmDisplayMode = "together",
  psalmOffice = "morning",
}) {
  if (!view?.values) return view;
  const scripturePages = {};
  for (const key of ["OT", "NT", "GS"]) {
    const citation = view.values[key];
    if (!citation || citation === "-") continue;
    const built = scriptureLessonPages({
      citation,
      scriptureMode,
      pack,
    });
    if (built) scripturePages[key] = built;
  }
  const psalms = view.psalms
    ? simplePsalmCitation(view.psalms, { psalmDisplayMode, psalmOffice })
    : psalmTokensToCitation(view.values.PS);
  if (psalms) {
    const built = scriptureLessonPages({
      citation: psalms,
      scriptureMode,
      pack,
    });
    if (built) scripturePages.PS = built;
  }
  return { ...view, scripturePages };
}

export function applyScriptureToTimedOffice(office, {
  scriptureMode,
  pack,
}) {
  if (!office?.sections || scriptureMode === "off") return office;
  const sections = { ...office.sections };
  for (const [key, section] of Object.entries(sections)) {
    if (!/_LESSON_\d+$/.test(key) || !section.citation) continue;
    const built = scriptureLessonPages({
      citation: section.citation,
      scriptureMode,
      pack,
    });
    if (!built) continue;
    sections[key] = {
      ...section,
      pages: built.pages,
      scriptureVerses: built.verses,
      scriptureUnavailable: built.unavailable,
      numberedVerses: !built.unavailable,
      preservePages: built.unavailable,
      chapterHeadings: Boolean(built.chapterHeadings),
      pageHeadings: built.pageHeadings || null,
    };
  }
  return { ...office, sections };
}
