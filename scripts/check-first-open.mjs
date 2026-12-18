import assert from "node:assert/strict";
import { startFirstOpen } from "../first-open.js";

function store() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  };
}

function fixture() {
  const storage = store();
  const session = store();
  const start = options => startFirstOpen({ storage, session, show() {}, ...options });
  return { storage, session, start };
}

for (const key of ["daily-office-theme", "simple-liturgy.reading-font", "simple-liturgy.prayer-format", "simple-liturgy.scripture",
  "simple-liturgy.psalm-display", "simple-liturgy.compline-enabled", "simple-liturgy.noonday-enabled",
  "simple-liturgy.feast-links-enabled", "simple-liturgy.prayer-reminders.morning"]) {
  const { start, storage } = fixture();
  storage.setItem(key, key.endsWith("enabled") ? "false" : "off");
  assert.equal(start().legacy, true, key);
}
{
  const { start } = fixture();
  assert.equal(start({ controlled: true }).legacy, true);
  assert.equal(start().legacy, true);
}
{
  const { start } = fixture();
  const fail = () => { throw Error("unavailable"); };
  assert(!start({ storage: { getItem: fail } }).draft);
  assert(!start({ storage: { getItem: () => null, setItem: fail } }).draft);
  assert(!start({ show: fail }).draft);
  assert.deepEqual(start().draft, { step: 1, format: "simple", scripture: "off", psalms: "together", noondayEnabled: false, complineEnabled: false });
  assert(!start().draft, "leaving without a worker update ends setup");
  assert(!start().legacy);
}
for (const handoff of ["controller", "stamp", "bad step", "bad choice", "different attempt", "ordinary"]) {
  const { start, session, storage } = fixture();
  const first = start();
  first.draft.step = handoff === "bad step" ? 6 : 4;
  first.draft.scripture = handoff === "bad choice" ? "other" : "kjv";
  first.save(handoff !== "ordinary" && handoff !== "stamp");
  if (handoff === "different attempt") storage.setItem("simple-liturgy.first-open", "active-other");
  const next = start({ controlled: true, stamp: handoff === "stamp" ? "234" : null });
  if (["controller", "stamp"].includes(handoff)) {
    assert.deepEqual(next.draft, first.draft);
    assert.equal(next.finish(true), true);
    assert(!start({ stamp: "567" }).draft);
    assert(!start().legacy);
  } else assert(!next.draft, handoff);
  assert.equal(session.getItem("simple-liturgy.first-open"), null);
}
{
  const { start, storage } = fixture();
  const first = start();
  storage.setItem("simple-liturgy.scripture", "web");
  assert.equal(first.finish(true), false, "a newer preference wins");
}

const { prayerSummary } = await import("../first-open.js");
const choices = { format: "full", scripture: "web", noondayEnabled: false, complineEnabled: true };
const at = hour => new Date(2026, 11, 18, hour);
assert.match(prayerSummary(choices, at(20)), /Evening Prayer.*WEB/);
assert.match(prayerSummary(choices, at(21)), /Compline.*Traditional.*WEB/);
assert.match(prayerSummary(choices, at(4)), /Morning Prayer.*WEB/);
assert.match(prayerSummary({ ...choices, format: "simple", scripture: "kjv" }, at(8)), /Simple Prayer.*KJV/);
assert.match(prayerSummary({ ...choices, scripture: "off", noondayEnabled: true }, at(10)), /Noonday Prayer.*references/);

for (const controlled of [true, false]) {
  const { storage, start } = fixture();
  if (!controlled) storage.setItem("simple-liturgy.scripture", "off");
  storage.setItem = () => { throw Error("quota"); };
  assert.equal(start({ controlled }).legacy, true, "returning readers retain timed offers with read-only storage");
}
{
  const { start, session } = fixture();
  session.setItem = () => { throw Error("quota"); };
  assert(!start().draft, "unavailable tab storage bypasses setup");
}
{
  const { start, session } = fixture();
  const visit = start();
  visit.save(true);
  visit.draft.step = 4;
  visit.save();
  const resumed = start();
  assert.equal(resumed.draft.step, 4, "edits while navigation starts retain the handoff");
  session.setItem = () => { throw Error("quota"); };
  assert.equal(resumed.save(), false);
  assert.equal(session.getItem("simple-liturgy.first-open"), null, "a failed save cannot leave a stale draft");
}
