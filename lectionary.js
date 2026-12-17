// Corrections to the BCP Online tables shared by the compact daily readings
// and the separately indexed Rite II appointments. Keep their byte offsets intact.
export function lessonCitation(citation, key) {
  if (key === "one|proper-25|saturday" && citation === "Matthew 13:31-55") return "Matthew 13:31-35";
  return citation.replace(/--+/g, "-").replace(/^Heb,\s+/, "Hebrews ").replace(/^2 John -13$/, "2 John 1-13");
}

export function psalmCitation(value) {
  return value
    .replace("40:1:1-14", "40:1-14")
    .replace("21:1-7(8-13)", "21:1-7(8-14)")
    .replace("137:1-6)7-9)", "137:1-6(7-9)")
    .replace("20 21:", "20, 21:")
    .replace("42. 43", "42, 43")
    .replace(/^10-11$/, "10, 11")
    .replace(/95\*\s*[&*]\s*/g, "95, ")
    .replace(/\*+/g, "");
}

// A complete choice can span several comma-separated records, e.g. "34, 150, or 104".
export function psalmChoices(value) {
  return psalmCitation(value).replace(/[\[\]]/g, "").split(/,?\s+or\s+/i);
}

// The Christmas table's * and ** are Saturday evening substitutions.
export function christmasEveningPsalms(date) {
  const day = date.slice(5);
  if (day !== "12-29" && day !== "01-03" && day !== "01-04") return null;
  if (new Date(date).getUTCDay() !== 6) return null;
  return day === "12-29" ? "23, 27" : "136";
}
