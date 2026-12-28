// Runs in JavaScriptCore (macOS) or Node, started by test_core.py
let count = 0;
function is(a, b, text) { count++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${text}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`); }
const version = (id, ancestors, tasks, more = {}) => ({ format: 7, version: { id, ancestors, by: "P" + id, time: id }, people: [], projects: [], packages: [], milestones: [], meetings: [], tasks, conflicts: [], ...more });
const task = (id, more = {}) => ({ id, title: "T" + id, status: "open", notes: [], ...more });

// Dates
is(Core.monday("2027-01-23"), "2027-01-18", "Monday");
is(Core.monday("2027-01-24"), "2027-01-18", "Sunday belongs to the week before");
is(Core.plus("2027-03-27", 2), "2027-03-29", "daylight saving time");
is([Core.week("2027-01-01"), Core.week("2027-01-04"), Core.week("2026-12-28")], [53, 1, 53], "calendar week");
is(Core.fileName(new Date(2027, 0, 5, 9, 7, 3)), "Organiser-Data_2027-01-05_09-07-03.json", "file name");

// Schedule and state
const project = { keyDate: "2027-01-23" }, recurring = { kind: "recurring", status: "open", startWeeks: -2, durationWeeks: 2 };
is(Core.schedule(recurring, project), { start: "2027-01-04", end: "2027-01-17", keyDate: "2027-01-23" }, "relative to the key date");
is(Core.schedule({ ...recurring, ownKeyDate: "2027-02-01" }, project).start, "2027-01-18", "own key date wins");
is(Core.schedule({ kind: "one_off", start: null, end: "2027-01-05" }), { start: "2027-01-05", end: "2027-01-05", keyDate: null }, "one-off with end only");
const stateOf = (more, day, p = project) => { const a = { ...recurring, ...more }; return Core.state(a, Core.schedule(a, p), day); };
is([stateOf({}, "2027-01-03"), stateOf({}, "2027-01-04"), stateOf({}, "2027-01-18")], ["open", "not_started", "overdue"], "state over time");
is([stateOf({ status: "in_progress" }, "2027-01-04"), stateOf({ status: "in_progress" }, "2027-01-18")], ["in_progress", "overdue"], "in progress, then overdue");
is([stateOf({ status: "done" }, "2027-01-18"), stateOf({ status: "cancelled" }, "2027-01-18")], ["done", "cancelled"], "finished tasks are never overdue");
is([stateOf({}, "2027-01-04", {}), stateOf({ startWeeks: null }, "2027-01-04")], ["no_key_date", "no_date"], "missing dates");

// Versions and merging
const base = version("1", [], [task("a"), task("b"), task("c"), task("d")]);
const mine = version("2", ["1"], [task("a", { status: "done", notes: [{ id: "n1", time: "2", text: "x" }] }), task("b", { title: "M" }), task("d"), task("new1")]);
const theirs = version("3", ["1"], [task("a", { title: "New", notes: [{ id: "n2", time: "1", text: "y" }] }), task("b", { title: "T" }), task("c", { status: "in_progress" }), task("new2")]);
is(Core.tips([base, mine, theirs]).map(v => v.version.id), ["2", "3"], "parallel versions");
is([Core.related(mine, theirs), Core.related(mine, version("x", []))], [true, false], "related");
is(Core.tips([mine, mine]).length, 1, "a copy of the same version counts once");
is(Core.commonAncestor(mine, theirs, [mine, theirs, base]).version.id, "1", "common ancestor");
const { data } = Core.merge(base, mine, theirs);
const after = Object.fromEntries(data.tasks.map(a => [a.id, a]));
is([after.a.status, after.a.title, after.a.notes.map(n => n.id)], ["done", "New", ["n2", "n1"]], "both changes and notes");
is(data.conflicts.map(c => [c.list, c.entry, c.field, c.before, c.values, !!c.decided]), [["tasks", "b", "title", "Tb", [{ value: "M", by: "P2", time: "2" }, { value: "T", by: "P3", time: "3" }], false]], "conflict: both values are kept");
is(after.b.title, "Tb", "conflict: the previous value applies until somebody decides");
is(Core.merge(base, theirs, mine).data.conflicts, data.conflicts, "conflict: everybody gets the same one");
is([!!after.c, !!after.d, !!after.new1, !!after.new2], [true, false, true, true], "deleted, changed, new");
is(Core.tips([base, mine, theirs, { ...data, version: { ...data.version, id: "4", ancestors: [...data.version.ancestors, "2"] } }]).length, 1, "one version afterwards");

// Conflicts: kept in the data until somebody decides
{
  const titled = (id, ancestors, title, conflicts = []) => version(id, ancestors, [task("b", { title })], { conflicts });
  const start = titled("1", [], "Old"), a = titled("2", ["1"], "A"), b = titled("3", ["1"], "B"), c = titled("4", ["1"], "C"), same2 = titled("5", ["1"], "A"), all = [start, a, b, c];
  const join = (x, y, id, versions = all, more) => { const r = Core.merge(Core.commonAncestor(x, y, versions), x, y, { versions, ...more }).data; r.version = { id, by: "P" + id, time: id, ancestors: [...r.version.ancestors, x.version.id] }; versions.push(r); return r; };
  const show = d => [d.tasks[0].title, Core.openConflicts(d).map(k => [k.before, k.values.map(v => v.value).join("")])];
  const decide = (d, id, title, versions = all) => { const r = Core.copy(d); r.tasks[0].title = title; for (const k of Core.openConflicts(r)) k.decided = { by: "P" + id, time: id }; r.version = { id, by: "P" + id, time: id, ancestors: [...d.version.ancestors, d.version.id] }; versions.push(r); return r; };
  const ab = join(a, b, "6"), ba = join(b, a, "7");
  is([show(ab), ab.conflicts], [["Old", [["Old", "AB"]]], ba.conflicts], "the same conflict, whoever merges");
  is([show(join(ab, c, "8")), show(join(c, ab, "9"))], [["Old", [["Old", "ABC"]]], ["Old", [["Old", "ABC"]]]], "a third value is added");
  is(show(join(ab, ba, "a")), ["Old", [["Old", "AB"]]], "merged twice at the same time");
  const solved = decide(ab, "b", "A"), other = decide(ba, "c", "B"), kept = decide(ba, "d", "Old");
  is([show(join(solved, ba, "e")), show(join(ba, solved, "f"))], [["A", []], ["A", []]], "a decision is not asked for again");
  is([show(join(kept, ab, "g")), show(join(ab, kept, "h"))], [["Old", []], ["Old", []]], "also if the previous value was chosen");
  is([show(join(solved, other, "i")), show(join(other, solved, "j"))], [["Old", [["Old", "BA"]]], ["Old", [["Old", "BA"]]]], "two different decisions are a new conflict");
  is([show(join(solved, c, "k")), show(join(c, solved, "l"))], [["Old", [["Old", "AC"]]], ["Old", [["Old", "AC"]]]], "decided, but another change was not known");
  const later = decide(solved, "m", "Later"), untouched = titled("n", ["1", "3"], "B"); all.push(untouched);
  is([show(join(later, untouched, "o")), show(join(untouched, later, "p"))], [["Later", []], ["Later", []]], "changed after the decision");
  is(show(join(a, same2, "q", [start, a, same2])), ["A", []], "the same value is no conflict");
  const unsaved = Core.copy(a); unsaved.tasks[0].title = "Mine";
  is(Core.merge(start, unsaved, b, { versions: all, me: { by: "Me", time: "z" } }).data.conflicts[0].values.map(v => v.value + v.by), ["BP3", "MineMe"], "who changed it, also if not saved yet");
  const rows = (x, y) => Core.differences(x, y).map(z => [z.field, z.field === "conflict" ? !!z.after.decided : z.after]);
  is([rows(a, ab), rows(ab, solved), rows(ab, kept)], [[["conflict", false]], [["title", "A"], ["conflict", true]], [["conflict", true]]], "conflicts in the history");
  is(Core.changes(ab, [start, a, b]).rows.map(z => z.field), ["conflict"], "conflict as a change of the merged version");
  const gone = titled("r", ["1", "2", "3", "6"], "x"); gone.tasks = [];
  is(join(ab, { ...gone, version: { ...gone.version, ancestors: ["1", "2", "3"] } }, "s", [start, a, b, ab]).conflicts.every(k => k.entry === "b"), true, "deleted entry");
}

// Order of the projects
const ordered = (id, ancestors, ids) => version(id, ancestors, [], { projects: [...ids].map(x => ({ id: x })) });
const mergedOrder = (b, m, h) => Core.merge(b && ordered("1", [], b), ordered("2", ["1"], m), ordered("3", ["1"], h)).data.projects.map(p => p.id).join("");
const orderRows = (a, b) => Core.differences(ordered("1", [], a), ordered("2", ["1"], b)).map(z => [z.field, z.after ?? null]);
is([mergedOrder("abc", "abc", "cab"), mergedOrder("abc", "bac", "abc"), mergedOrder("abc", "bac", "cab")], ["cab", "bac", "bac"], "order: theirs, mine, both");
is([mergedOrder("abc", "abcx", "cayb"), mergedOrder("abc", "ab", "cab"), mergedOrder(null, "ab", "ba")], ["caybx", "ab", "ab"], "order with new and deleted projects, without ancestor");
is([orderRows("abc", "cab"), orderRows("abc", "xac").map(z => z[0])], [[["order", ["c", "a", "b"]]], ["+", "-"]], "a new order is a change, adding and deleting is not");

// Order of the work packages, every project on its own
const packed = (id, ancestors, ids) => version(id, ancestors, [], { projects: [{ id: "A" }, { id: "B" }], packages: ids.map(x => ({ id: x, project: x[0] })) });
const packs = [packed("1", [], ["A1", "A2", "B1", "B2"]), packed("2", ["1"], ["A2", "A1", "B1", "B2"]), packed("3", ["1"], ["A1", "A2", "B2", "B1", "B3"])];
is(Core.merge(...packs).data.packages.map(k => k.id), ["A2", "A1", "B2", "B1", "B3"], "packages: both orders are kept");
is(Core.differences(packs[0], packs[1]).map(z => [z.list, z.object.project, z.after]), [["packages", "A", ["A2", "A1"]]], "packages: a new order is a change");

// Checking files
const error = x => { try { Core.check(x); return null; } catch (e) { return !!e.newerProgram; } };
is([error(base), error({ ...base, format: 8 }), error({ ...base, format: 3 }), error({}), error({ ...base, meetings: undefined })], [null, true, false, false, false], "file check");

const { milestones, ...older } = base;
is([Core.check({ ...older, format: 4 }).milestones, Core.check({ ...older, format: 4 }).format, error(older)], [[], 7, false], "format 4 is brought up to date");

// Numbers
const numbers = d => ["projects", "packages", "milestones", "tasks"].flatMap(l => d[l]).map(x => [x.id, x.number]);
const early = "mx000000aaaaaa", late = "mx000001aaaaaa";
const plain = () => Core.check({ ...Core.copy(version("n1", [], [task(late), task("w10"), task("w9"), task(early)], { projects: [{ id: "j2" }, { id: "j1" }], packages: [{ id: "j1-A", project: "j1" }] })), format: 5 });
const numbered = plain();
is([Core.complete(numbered), numbered.lastNumber, Object.fromEntries(numbers(numbered))], [[], 7, { j2: 2, j1: 1, "j1-A": 3, [late]: 7, w10: 5, w9: 4, [early]: 6 }], "old files: the oldest entries first");
is([Core.numberText(7), Core.numberText(12345)], ["ID0007", "ID12345"], "number in words");
const next = (id, ...tasks) => { const d = Core.copy(numbered); d.version = { id, ancestors: ["n1"] }; for (const x of tasks) d.tasks.push({ ...x, number: Core.nextNumber(d) }); return d; };
const twice = [next("n2", task("mx000003aaaaaa")), next("n3", task("mx000002aaaaaa"), task("mx000004aaaaaa"))];
for (const [a, b] of [twice, [...twice].reverse()]) {
  const m = Core.merge(numbered, a, b), of = id => m.data.tasks.find(x => x.id === id).number;
  is([of("mx000002aaaaaa"), of("mx000003aaaaaa"), of("mx000004aaaaaa"), m.data.lastNumber, m.data.conflicts.length, m.renumbered.map(r => [r.entry.id, r.before])], [8, 10, 9, 10, 0, [["mx000003aaaaaa", 8]]], "given twice: the older entry keeps its number");
}
const shorter = next("n4", task("gone")); shorter.tasks.pop();
is([Core.nextNumber(shorter), Core.merge(numbered, shorter, twice[0]).data.lastNumber], [9, 9], "a deleted number is not used again");
const restored = plain(); restored.tasks.push(task("gone"));
Core.complete(restored, next("n5", task("gone")));
is([restored.tasks.at(-1).number, restored.lastNumber, Core.differences(plain(), numbered).length], [8, 8, 0], "numbers known from another version, no change by numbering");

// Comparing
const rows = l => l.map(z => [z.id, z.field, z.after ?? null]);
is(rows(Core.differences(base, mine)), [["a", "status", "done"], ["a", "note", "x"], ["b", "title", "M"], ["new1", "+", null], ["c", "-", null]], "differences");
const united = { ...data, version: { id: "4", ancestors: ["1", "2", "3"] }, tasks: [...data.tasks, task("extra")] };
is([Core.changes(united, [base, mine, theirs]).parallel, rows(Core.changes(united, [base, mine, theirs]).rows)], [true, [["extra", "+", null], ["b", "conflict", data.conflicts[0]]]], "merged: only its own changes");
is(Core.changes(base, []), null, "without ancestor");

// Restarting a project
const round = version("r", [], [task("w", { kind: "recurring", project: "j", status: "done", startWeeks: -2, durationWeeks: 1, notes: [{ id: "n" }] }), task("x", { kind: "recurring", project: "j", status: "cancelled", startWeeks: 0, ownKeyDate: "2027-02-01" }),
  task("e", { kind: "one_off", project: "j", status: "done", start: "2027-01-01", end: "2027-01-02" }), task("f", { kind: "recurring", project: "k", status: "done" })], { projects: [{ id: "j", keyDate: "2027-01-23" }, { id: "k", keyDate: null }] });
const r1 = Core.restart(round, "j", "2028-01-22"), r2 = Core.restart(round, "j", "2028-01-22", { oneOff: true, dropNotes: true });
is([r1.count, r1.own, r1.start, r1.data.projects[0].keyDate, r1.data.tasks.map(a => a.status)], [2, 1, "2028-01-03", "2028-01-22", ["open", "open", "done", "done"]], "restart");
is([r1.data.tasks[0].notes.length, r1.data.tasks[1].ownKeyDate, round.tasks[0].status], [1, "2028-01-31", "done"], "own key date moves along, original stays");
is([r2.data.tasks[0].notes.length, r2.data.tasks[2].status, r2.data.tasks[2].end], [0, "open", "2028-01-01"], "restart with one-off tasks");
is([Core.restart(round, "k", "").count, Core.restart(round, "k", "").start], [1, null], "restart without key date");

const goals = { ...round, milestones: [{ id: "m1", project: "j", date: "2027-01-10" }, { id: "m2", project: "j", date: null }, { id: "m3", project: "k", date: "2027-01-10" }] };
const r3 = Core.restart(goals, "j", "2028-01-22");
is([r3.milestones, r3.data.milestones.map(m => m.date)], [1, ["2028-01-09", null, "2027-01-10"]], "milestones move along with their project");

// Tidying up
const chain = Array.from({ length: 8 }, (_, i) => ({ version: { id: "v" + i, time: `2027-0${i + 1}-01T00:00:00.000Z`, ancestors: Array.from({ length: i }, (_, j) => "v" + j) } }));
is([Core.tidy(chain, Date.parse("2028-01-01")).count, Core.tidy(chain, Date.parse("2028-01-01")).oldest.version.id], [3, "v3"], "the latest 5 stay");
is(Core.tidy(chain, Date.parse("2027-03-15")).count, 2, "only older than 30 days");
is(Core.tidy([...chain, { version: { id: "q", time: "2027-01-05", ancestors: ["v0"] } }], Date.parse("2028-01-01")).parallel, true, "not with parallel versions");
output("OK " + count);
