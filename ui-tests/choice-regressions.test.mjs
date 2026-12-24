import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<main></main><div id='toasts'></div>", { url: "https://pace.test/" });
const { window } = dom;
for (const key of ["window", "document", "Node", "location", "history", "localStorage", "sessionStorage", "CustomEvent"]) {
  globalThis[key] = key === "window" ? window : window[key];
}
window.scrollTo = () => {};
window.HTMLElement.prototype.scrollIntoView = () => {};
const { recurringEditor } = await import("../frontend/screens/parts.js");
const { timePicker, minutesSelect } = await import("../frontend/ui.js");
const { render: onboarding } = await import("../frontend/screens/onboarding.js");
const { render: addScreen } = await import("../frontend/screens/add.js");
const { render: decide } = await import("../frontend/screens/decision.js");
const { api } = await import("../frontend/api.js");
const main = document.querySelector("main");
const originalApi = { ...api };
const flush = () => new Promise((resolve) => setImmediate(resolve));
function reset() {
  main.replaceChildren();
  Object.assign(api, originalApi);
  api.authConfig = async () => ({ google_client_id: null });
  window.location.hash = "";
}
function click(root, name) {
  const b = [...root.querySelectorAll("button")].find((b) => b.textContent.trim() === name);
  assert.ok(b, "missing button: " + name);
  b.click();
}
function set(root, selector, value, event = "change") {
  const el = root.querySelector(selector);
  assert.ok(el, selector);
  el.value = value;
  el.dispatchEvent(new window.Event(event, { bubbles: true }));
}
const btn = (root, name) => [...root.querySelectorAll("button")].find((b) => b.textContent.trim() === name);
const work = (root) => root.querySelector("input[type=checkbox]").checked;
const pickedDays = (root) => [...root.querySelectorAll('[aria-label="Repeats on"] button[aria-pressed="true"]')].map((e) => e.textContent);
const time = (root, label) => root.querySelector('[aria-label="' + label + '"]').getValue();
const noopApp = { go() {}, async refreshSettings() {} };
const settings = {now: "2026-12-24T14:00:00", sleep_goal_min: 510};

test("all recurring quick picks use correct type and neutral guidance", () => {
  reset();
  for (const [name, isWork] of [["Work shift", true], ["Prayer", false], ["Practice", false], ["Religious service", false], ["Family time", false], ["Tutoring", false]]) {
    const { el } = recurringEditor({});
    click(el, name);
    assert.equal(work(el), isWork, name);
    assert.equal(btn(el, name).getAttribute("aria-pressed"), "true");
    assert.match(el.textContent, /Have more than one time slot/);
    assert.doesNotMatch(el.textContent, /Pray more than once/);
  }
});
test("switching from Prayer to Work removes automatically selected days and times", () => {
  reset();
  const { el } = recurringEditor({});
  click(el, "Prayer");
  assert.equal(time(el, "Starts"), "13:00");
  assert.equal(pickedDays(el).length, 7);
  click(el, "Work shift");
  assert.equal(time(el, "Starts"), "17:00");
  assert.equal(time(el, "Ends"), "21:00");
  assert.equal(pickedDays(el).length, 0);
  assert.equal(work(el), true);
});
test("switching choices keeps explicitly chosen days and times", () => {
  reset();
  const { el } = recurringEditor({});
  click(el, "Prayer");
  click(el, "Weekdays");
  set(el, '[aria-label="Starts minute"]', "5");
  click(el, "Practice");
  assert.deepEqual(pickedDays(el), ["Mon", "Tue", "Wed", "Thu", "Fri"]);
  assert.equal(time(el, "Starts"), "13:05");
  assert.equal(work(el), false);
});
test("manual override resets with a new quick pick; adding resets field state", async () => {
  reset();
  const { el, pending } = recurringEditor({});
  click(el, "Prayer");
  el.querySelector("input[type=checkbox]").click();
  click(el, "Practice");
  assert.equal(work(el), false);
  click(el, "Mon");
  click(el, "Add it");
  await flush();
  assert.equal(pending[0].kind, "activity");
  assert.equal(el.querySelector("input[type=text]").value, "");
  assert.equal(work(el), false);
  assert.equal(pickedDays(el).length, 0);
  assert.equal(time(el, "Starts"), "17:00");
});
test("identical names and start times can be removed independently", async () => {
  reset();
  const { el, pending } = recurringEditor({});
  for (const day of ["Mon", "Tue"]) {
    click(el, "Work shift");
    click(el, day);
    click(el, "Add it");
    await flush();
  }
  el.querySelectorAll('[aria-label="Remove Work shift"]')[1].click();
  assert.equal(pending.length, 1);
  assert.deepEqual(pending[0].recurring.days, ["mon"]);
});
test("a failed recurring save does not retry already saved rows", async () => {
  reset();
  const editor = recurringEditor({});
  for (const day of ["Mon", "Tue"]) {
    click(editor.el, "Practice");
    click(editor.el, day);
    click(editor.el, "Add it"); await flush();
  }
  let call = 0;
  api.addEvent = async () => { if (++call === 2) throw new Error("offline"); return { id: call }; };
  await assert.rejects(editor.commitPending(), /offline/);
  assert.equal(editor.pending.length, 1);
  await editor.commitPending();
  assert.equal(call, 3);
  assert.equal(editor.pending.length, 0);
  assert.equal(editor.el.querySelectorAll('[aria-label="Remove Practice"]').length, 2);
});
test("existing nonstandard time and duration are displayed without rounding", () => {
  reset();
  const pick = timePicker({ value: "23:58", label: "Due" });
  assert.equal(pick.getValue(), "23:58");
  pick.setValue("08:03");
  assert.equal(pick.getValue(), "08:03");
  assert.equal(minutesSelect(47).value, "47");
});
async function toSchool() {
  await onboarding(main, { app: noopApp });
  click(main, "Get started"); await flush();
  click(main, "Continue"); await flush();
}
test("no-school sleep summary responds to the only wake time and hides irrelevant limits", async () => {
  reset();
  await toSchool();
  for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri"]) click(main, day);
  click(main, "Continue"); await flush();
  assert.match(main.querySelector(".step-summary").textContent, /12:30 AM/);
  set(main, '[aria-label="Day-off wake time hour"]', "10");
  assert.match(main.querySelector(".step-summary").textContent, /1:30 AM/);
  click(main, "Continue"); await flush();
  click(main, "Work shift");
  assert.doesNotMatch(main.textContent, /Pray more than once/);
  click(main, "Continue"); await flush();
  assert.match(main.textContent, /Most per day/);
  assert.doesNotMatch(main.textContent, /Most on a school night/);
});
test("blank username/password does not save setup prematurely", async () => {
  reset();
  let writes = 0;
  api.putSettings = async () => { ++writes; };
  await toSchool();
  for (let i = 0; i < 4; i++) { click(main, "Continue"); await flush(); }
  const account = [...main.querySelectorAll('[role=radio]')].find(b => b.textContent.includes("Create an account"));
  assert.ok(account);
  account.click();
  click(main, "Finish setup"); await flush();
  assert.equal(writes, 0);
});
test("assignment estimate cannot show a prior subject after changing it", async () => {
  reset();
  api.tasks = async () => []; api.events = async () => [];
  let resolveOld;
  api.estimates = (sub) => sub === "math" ? new Promise(resolve => {resolveOld = resolve;})
    : Promise.resolve({preview:{multiplier:2,planned_min:60,guess_min:30}});
  await addScreen(main, { app: noopApp, settings });
  set(main, 'input[list="subjects"]', "math", "change");
  set(main, 'input[list="subjects"]', "english", "input");
  set(main, 'input[list="subjects"]', "english", "change");
  await flush();
  resolveOld({preview:{multiplier:3,planned_min:90,guess_min:30}});
  await flush();
  assert.match(main.textContent, /past english work/);
  assert.doesNotMatch(main.textContent, /past math work/);
});
test("editing a decision invalidates an old preview and its Add button", async () => {
  reset();
  api.safetyCheck = async () => ({flagged:false});
  api.decision = async () => ({sleep_change:[],newly_at_risk:[],before:{work_hours:0},after:{nights:[]},work_hours_after:4,summary_facts:{over_15_hours:false}});
  await decide(main, { app: noopApp, settings });
  click(main, "Show me what changes"); await flush();
  assert.ok(btn(main, "Add it to my week"));
  set(main, "input[maxlength='80']", "Soccer practice", "input");
  assert.ok(!btn(main, "Add it to my week"));
  assert.equal(main.querySelector('input[placeholder="e.g. Take the extra shift"]').value, "");
});
test("saved weekly activity stays visible when switching tabs", async () => {
  reset();
  api.tasks = async () => []; api.events = async () => [];
  api.addEvent = async () => ({ id: 42 });
  await addScreen(main, { app: noopApp, settings });
  click(main, "Every week");
  click(main, "Work shift"); click(main, "Mon"); click(main, "Add it"); await flush();
  click(main, "Assignment"); click(main, "Every week");
  assert.ok(main.querySelector('[aria-label="Remove Work shift"]'));
});
test("settings uses newly selected school days and preserves untouched school hours", async () => {
  reset();
  const { render } = await import("../frontend/screens/setup.js");
  api.calendarStatus = async () => ({ imported: 0 });
  let written;
  api.putSettings = async (s) => { written = s; };
  const week = ["mon","tue","wed","thu","fri","sat","sun"];
  const before = {
    now: settings.now, timezone:"America/New_York", sleep_goal_min:510,
    wake_times: Object.fromEntries(week.map(d=>[d,"07:00"])),
    school_blocks: Object.fromEntries(week.map(d=>[d,d==="mon"?["07:45","14:45"]:d==="tue"?["08:00","15:00"]:null])),
    commute_min:20, max_study_school_night_min:120,max_study_weekend_day_min:240
  };
  await render(main,{app:noopApp,settings:before});
  click(main,"Wed"); // Wednesday becomes a school day before Save.
  set(main,'[aria-label="School-day wake time hour"]',"6");
  click(main,"Save changes"); await flush();
  assert.equal(written.wake_times.wed,"06:00");
  assert.equal(written.wake_times.thu,"07:00");
  assert.deepEqual(written.school_blocks.tue,["08:00","15:00"]);
  assert.deepEqual(written.school_blocks.wed,["07:45","14:45"]);
});
