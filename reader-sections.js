export const DAILY_FOCUS_ORDER = ["PRAYER", "PS", "OT", "NT", "GS", "LORDS_PRAYER", "GLORIA"];
export const LORDS_PRAYER_HEADING = "The Lord’s Prayer";
export const LORDS_PRAYER_TEXT = [
  "Our Father in heaven,",
  "hallowed be your Name,",
  "your kingdom come,",
  "your will be done,",
  "on earth as in heaven.",
  "Give us today our daily bread.",
  "Forgive us our sins",
  "as we forgive those who sin against us.",
  "Save us from the time of trial,",
  "and deliver us from evil.",
  "For the kingdom, the power, and the glory are yours,",
  "now and for ever. Amen.",
].join("\n");
export const GLORIA_TEXT = "Glory to the Father, to the Son, and to the Holy Spirit. Amen.";
export const READING_LABELS = { OT: "Old Testament", PS: "Psalms", NT: "New Testament", GS: "Gospel", PRAYER: "Prayer", GLORIA: "Gloria" };
export const PSALM_OFFICE_LABELS = { morning: "Morning", evening: "Evening" };
const GOSPEL_BOOKS = ["matthew", "mark", "luke", "john"];
const NEW_TESTAMENT_BOOKS = [
  ...GOSPEL_BOOKS,
  "acts", "romans", "1 corinthians", "2 corinthians", "galatians", "ephesians",
  "philippians", "colossians", "1 thessalonians", "2 thessalonians", "1 timothy",
  "2 timothy", "titus", "philemon", "hebrews", "heb", "james", "1 peter",
  "2 peter", "1 john", "2 john", "3 john", "jude", "revelation",
];

export function normalizedCitation(citation) {
  return String(citation).trim().replace(/^or\s+/i, "").replace(/--+/g, "-");
}

function normalizedCitationStartsWithBook(citation, books) {
  const normalized = citation.toLowerCase();
  return books.some(book => normalized === book || normalized.startsWith(`${book} `) || normalized.startsWith(`${book},`));
}

export function scriptureKeyForNormalizedCitation(citation) {
  if (normalizedCitationStartsWithBook(citation, GOSPEL_BOOKS)) return "GS";
  if (normalizedCitationStartsWithBook(citation, NEW_TESTAMENT_BOOKS)) return "NT";
  return "OT";
}

export function isScriptureLesson(key, section) {
  return /_LESSON_\d+$/.test(key) && Boolean(section.citation);
}

export function prayerHeading(prayer, includeArticle = false) {
  if (prayer.saintName) return `Prayer of ${prayer.saintName}`;
  return `${includeArticle ? "A " : ""}Prayer for ${prayer.title}`;
}

// One focus step for Psalms. Static pages expose both appointments as links.
export function simpleSections(view) {
  return view.focusOrder.map(key => {
    switch (key) {
      case "PRAYER": return { key, id: "opening", label: "Opening Prayer", text: view.prayer?.text };
      case "LORDS_PRAYER": return { key, id: "closing", label: LORDS_PRAYER_HEADING, text: LORDS_PRAYER_TEXT };
      case "GLORIA": return { key, id: "gloria", label: "Gloria", text: GLORIA_TEXT };
      case "PS": return { key, label: READING_LABELS.PS, psalms: view.psalms };
      default: return {
        key, id: { OT: "first", NT: "second", GS: "gospel" }[key],
        label: READING_LABELS[key], citation: view.values[key],
      };
    }
  });
}

export function officeSections(sections) {
  return Object.entries(sections).map(([key, section]) => {
    const citation = isScriptureLesson(key, section) ? normalizedCitation(section.citation) : "";
    const label = citation ? READING_LABELS[scriptureKeyForNormalizedCitation(citation)] : section.label;
    return { key, section, label, citation };
  });
}
