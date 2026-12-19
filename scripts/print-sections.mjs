import { simpleSections, PSALM_OFFICE_LABELS } from "../reader-sections.js";
import { psalmTokensToCitation } from "../scripture-reading.js";

// Static editions expose both Psalm appointments in reading order.
export function printSections(view) {
  return simpleSections(view).flatMap(part => {
    if (part.key !== "PS") return [part];
    return Object.entries(part.psalms).filter(([, text]) => text && text !== "-").map(([id, text]) => ({
      id, label: PSALM_OFFICE_LABELS[id] + " Psalms", citation: text, reference: psalmTokensToCitation(text),
    }));
  });
}
