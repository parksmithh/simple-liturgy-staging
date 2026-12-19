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
  assert.equal(start().draft.step, 1, key);
}
const marker = "simple-liturgy.first-open";
for (const prior of [null, "legacy", "active-abandoned", "unknown"]) {
  const { start, storage } = fixture();
  if (prior) storage.setItem(marker, prior);
  storage.setItem("simple-liturgy.prayer-format", "full");
  storage.setItem("simple-liturgy.scripture", "kjv");
  storage.setItem("simple-liturgy.psalm-display", "by-time-of-day");
  storage.setItem("simple-liturgy.noonday-enabled", "true");
  storage.setItem("simple-liturgy.compline-enabled", "false");
  const visit = start({ controlled: true });
  assert.deepEqual(visit.draft, { step: 1, format: "full", scripture: "kjv", psalms: "by-time-of-day", noondayEnabled: true, complineEnabled: false });
  visit.draft.scripture = "web";
  visit.draft.step = 6;
  visit.save(true);
  const resumed = start({ controlled: true });
  assert.deepEqual(resumed.draft, visit.draft);
  assert(resumed.finish(false));
  assert.equal(storage.getItem("simple-liturgy.scripture"), "kjv");
  assert.equal(storage.getItem(marker), "skipped");
  assert(!start().draft);
}
for (const prior of ["completed", "skipped"]) {
  const { start, storage } = fixture();
  storage.setItem(marker, prior);
  assert(!start().draft);
  assert(!start({ controlled: true }).draft);
  storage.removeItem(marker);
  assert(start({ controlled: true }).draft, "clearing the decision offers setup again");
}
{
  const { start } = fixture();
  const fail = () => { throw Error("unavailable"); };
  assert(!start({ storage: { getItem: fail } }).draft);
  assert(!start({ storage: { getItem: () => null, setItem: fail } }).draft);
  assert(!start({ show: fail }).draft);
  assert.deepEqual(start().draft, { step: 1, format: "simple", scripture: "off", psalms: "together", noondayEnabled: false, complineEnabled: false });
  assert.equal(start().draft.step, 1, "leaving without a decision restarts setup");
  assert(!start().legacy);
}
for (const handoff of ["controller", "stamp", "bad step", "bad choice", "different attempt", "ordinary"]) {
  const { start, session, storage } = fixture();
  const first = start();
  first.draft.step = handoff === "bad step" ? 7 : 4;
  first.draft.scripture = handoff === "bad choice" ? "other" : "kjv";
  first.save(handoff !== "ordinary" && handoff !== "stamp");
  if (handoff === "different attempt") storage.setItem("simple-liturgy.first-open", "active-other");
  const next = start({ controlled: true, stamp: handoff === "stamp" ? "234" : null });
  if (["controller", "stamp"].includes(handoff)) {
    assert.deepEqual(next.draft, first.draft);
    assert.equal(next.finish(true), true);
    assert(!start({ stamp: "567" }).draft);
    assert(!start().legacy);
  } else {
    assert.equal(next.draft.step, 1, handoff);
    assert.equal(next.draft.scripture, "off");
    next.finish(false);
  }
  assert.equal(session.getItem("simple-liturgy.first-open"), null);
}
{
  const { start, session } = fixture();
  const first = start();
  first.draft.step = 4;
  first.save(true);
  const old = JSON.parse(session.getItem(marker));
  delete old.initial;
  session.setItem(marker, JSON.stringify(old));
  assert.equal(start().draft.step, 5, "an upgrade keeps the Scripture screen open");
}
{
  const { start, storage } = fixture();
  const first = start();
  const second = start({ session: store() });
  assert(second.finish(false));
  assert(!first.finish(true), "another tab's decision wins");
  assert.equal(storage.getItem(marker), "skipped");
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
