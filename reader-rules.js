// Also bundled into the classic Kindle script. The first option is the default.
export var preferences = {
  theme: { key: "daily-office-theme", choices: ["system", "light", "dark"] },
  "reading-font": { key: "simple-liturgy.reading-font", choices: ["serif", "sans-serif", "monospace"] },
  "prayer-format": { key: "simple-liturgy.prayer-format", choices: ["simple", "full"] },
  "scripture-mode": { key: "simple-liturgy.scripture", choices: ["off", "web", "kjv"] },
  "psalm-display": { key: "simple-liturgy.psalm-display", choices: ["together", "by-time-of-day"] }
};

export function preference(name, value) {
  var choices = preferences[name].choices;
  return choices.indexOf(value) < 0 ? choices[0] : value;
}

export function cutoffHour(traditional) {
  return traditional ? 14 : 12;
}

export function commonOffice(date, traditional) {
  return date.getHours() < cutoffHour(traditional) ? "morning" : "evening";
}

export var timedOffices = {
  noonday: { key: "simple-liturgy.noonday-enabled", title: "Noonday Prayer", start: 10, end: 14 },
  compline: { key: "simple-liturgy.compline-enabled", title: "Compline", start: 21, end: 4 }
};

export function inOfficeHours(date, office) {
  var hour = date.getHours();
  return office.start < office.end ? hour >= office.start && hour < office.end
    : hour >= office.start || hour < office.end;
}

export function scriptureStatus(failed) {
  return failed ? "Couldn’t load Scripture." : "Loading Scripture…";
}

export function unavailableNote() {
  return "This passage is not in this translation.";
}

// Each renderer measures its own pages. A reverse entry is resolved after
// the destination has been laid out, including when its verses arrive late.
export function pageTurn(section, sections, page, pages, direction) {
  var next = page + direction;
  if (next >= 0 && next < pages) return { section: section, page: next };
  var target = section + direction;
  if (target < 0 || target >= sections) return { section: -1, page: 0 };
  return { section: target, page: 0, last: direction < 0 };
}

export var holdDelay = 450;

export function swipeDirection(dx, dy, minimum) {
  if (Math.abs(dx) < (minimum == null ? 48 : minimum) || Math.abs(dx) <= Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

export function moved(dx, dy) {
  return Math.abs(dx) >= 12 || Math.abs(dy) >= 12;
}
