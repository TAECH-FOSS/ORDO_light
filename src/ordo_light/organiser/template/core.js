/* Domain logic without user interface: dates, states, versions, merging. Also loaded by the tests. */
"use strict";
const Core = (() => {
  const FORMAT = 7;
  const LISTS = ["people", "projects", "packages", "milestones", "tasks", "meetings"];
  const NUMBERED = ["projects", "packages", "milestones", "tasks"];      // these entries have a short number that people can read
  const STATUS = ["open", "in_progress", "done", "cancelled"];
  const DAY = 86400000;

  // ---------- Dates: always text YYYY-MM-DD, calculated in UTC (no daylight saving errors)
  const number = iso => Date.parse(iso + "T00:00:00Z");
  const plus = (iso, days) => new Date(number(iso) + days * DAY).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((number(b) - number(a)) / DAY);
  const monday = iso => plus(iso, -((new Date(number(iso)).getUTCDay() + 6) % 7));
  function today() {
    const d = new Date(), z = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  }
  /** ISO 8601 calendar week. */
  function week(iso) {
    const thursday = plus(monday(iso), 3);
    return 1 + Math.floor(daysBetween(thursday.slice(0, 4) + "-01-01", thursday) / 7);
  }

  // ---------- Dates and state of a task
  function schedule(task, project) {
    if (task.kind === "one_off") {
      const start = task.start || task.end || null;
      return { start, end: task.end || start, keyDate: null };
    }
    const keyDate = task.ownKeyDate || (project && project.keyDate) || null;
    if (!keyDate || task.startWeeks == null) return { start: null, end: null, keyDate };
    const start = plus(monday(keyDate), 7 * task.startWeeks);
    return { start, end: plus(start, 7 * Math.max(1, task.durationWeeks || 1) - 1), keyDate };
  }
  function state(task, dates, day) {
    if (task.status === "done" || task.status === "cancelled") return task.status;
    if (!dates.start) return task.kind === "recurring" && task.startWeeks != null ? "no_key_date" : "no_date";
    if (dates.end < day) return "overdue";                                             // time is up, whether open or in progress
    if (task.status === "in_progress") return "in_progress";
    return dates.start <= day ? "not_started" : "open";                                // period is running, but nobody is on it yet
  }

  // ---------- Versions
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  /** Version stamp in local time, e.g. 2026-12-08_19-05-30. */
  function stamp(time) {
    const d = new Date(time), z = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}-${z(d.getMinutes())}-${z(d.getSeconds())}`;
  }
  /** Every save gets a name of its own, so nothing is ever overwritten in the shared folder. */
  const fileName = time => `Organiser-Data_${stamp(time)}.json`;
  /** Checks a data file and brings an older format up to date. */
  function check(data) {
    if (data && data.format === 4) { data.milestones = []; data.format = 5; }            // format 5 added the milestones
    if (data && data.format === 5) { data.lastNumber = 0; data.format = 6; }             // format 6 added the numbers, see "complete"
    if (data && data.format === 6) { data.conflicts = []; data.format = 7; }            // format 7 added the conflicts, see "merge"
    if (!data || !data.version || !Array.isArray(data.version.ancestors) || ![...LISTS, "conflicts"].every(k => Array.isArray(data[k]))) throw new Error("not an Organiser data file");
    if (data.format > FORMAT) throw Object.assign(new Error("newer data format"), { newerProgram: true });
    if (data.format !== FORMAT) throw new Error("unknown data format");
    return data;
  }

  // ---------- Numbers: short, the same for everyone, never used twice
  const numberText = n => "ID" + String(n).padStart(4, "0");
  const nextNumber = data => ++data.lastNumber;
  /** Sorts entries by their creation. IDs made by newId start with the time, all others are older. */
  function byCreation([a, i], [b, j]) {
    const timed = x => /^[a-z0-9]{12,}$/.test(x.id), first = x => Number(x.id.match(/\d+/)?.[0] ?? 0), plain = (x, y) => x < y ? -1 : x > y ? 1 : 0;
    return timed(a) - timed(b) || (timed(a) ? 0 : i - j || first(a) - first(b)) || plain(a.id, b.id);
  }
  /** Numbers all entries that have none yet, or the ones known from another version. Everybody gets the same result for the
      same file. If two people gave the same number at the same time, the older entry keeps it. Returns the renumbered entries. */
  function complete(data, known) {
    const entries = d => NUMBERED.flatMap((list, i) => d[list].map(x => [x, i])).sort(byCreation), all = entries(data), used = new Set(), renumbered = [];
    const old = new Map(known ? entries(known).map(([x, i]) => [i + x.id, x.number]) : []);
    data.lastNumber = Math.max(data.lastNumber || 0, known?.lastNumber || 0);
    for (const [x, i] of all) {
      x.number ??= old.get(i + x.id);
      if (used.has(x.number)) { renumbered.push({ entry: x, before: x.number }); delete x.number; }
      if (x.number) { used.add(x.number); data.lastNumber = Math.max(data.lastNumber, x.number); } else delete x.number;
    }
    for (const [x] of all) x.number ??= nextNumber(data);
    return renumbered;
  }

  const contains = (data, id) => data.version.id === id || data.version.ancestors.includes(id);
  /** Do two versions belong to the same plan? */
  const related = (a, b) => [a.version.id, ...a.version.ancestors].some(id => contains(b, id));
  /** Versions not contained in any other version. More than one means: people worked in parallel. */
  const tips = versions => versions.filter((v, i) =>
    !versions.some((x, j) => j !== i && (x.version.id === v.version.id ? j < i : x.version.ancestors.includes(v.version.id))));
  /** Latest common ancestor of two versions. */
  function commonAncestor(a, b, versions) {
    return versions.filter(v => contains(a, v.version.id) && contains(b, v.version.id))
      .sort((x, y) => y.version.ancestors.length - x.version.ancestors.length)[0] || null;
  }

  // ---------- Merging: field by field, compared with the common ancestor
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const copy = x => JSON.parse(JSON.stringify(x));
  function mergeLists(base, mine, theirs, onConflict) {
    const map = l => new Map((l || []).map(x => [x.id, x]));
    const B = map(base), M = map(mine), T = map(theirs), result = [];
    for (const id of new Set([...M.keys(), ...T.keys()])) {
      const b = B.get(id), m = M.get(id), h = T.get(id);
      if (!m || !h) {                           // one side does not know the entry: added or deleted
        const present = m || h;
        if (!b || !same(b, present)) result.push(copy(present));   // changed wins over deleted
        continue;
      }
      const merged = {};
      for (const field of new Set([...Object.keys(m), ...Object.keys(h)])) {
        if (field === "notes") merged.notes = mergeLists(b && b.notes, m.notes, h.notes, () => {}).sort((x, y) => x.time < y.time ? -1 : 1);
        else if (field === "number") merged.number = Math.min(m.number ?? Infinity, h.number ?? Infinity);
        else if (same(m[field], h[field]) || (b && same(b[field], h[field]))) merged[field] = m[field];
        else if (b && same(b[field], m[field])) merged[field] = h[field];
        else { merged[field] = m[field]; onConflict({ target: merged, field, base: b }); }
      }
      result.push(merged);
    }
    return result;
  }
  /** IDs of a list in their order, only those that every other list contains as well. */
  const order = (list, ...others) => list.map(x => x.id).filter(id => others.every(l => l.some(x => x.id === id)));
  /** Sorts merged entries. A new order made only by the other side is adopted, otherwise "mine" applies. */
  function mergeOrder(result, base, mine, theirs) {
    if (!base || !same(order(base, mine, theirs), order(mine, base, theirs))) return result;
    const ids = [...theirs, ...mine].map(x => x.id);
    return result.sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id));
  }
  // If both sides changed the same field, nobody has to decide right away. The previous value stays, and the data gets a
  // conflict { id, list, entry, field, before, values: [{ value, by, time }] }. It is kept with "decided: { by, time }" once
  // somebody has chosen, so that a decision is not asked for again when merging with a version that does not know it yet.
  const conflictKey = c => JSON.stringify([c.list, c.entry, c.field]);
  const openConflicts = data => data.conflicts.filter(c => !c.decided);
  const entryOf = (data, c) => data[c.list].find(x => x.id === c.entry);
  const withValues = (c, ...more) => {
    const values = [...c.values];
    for (const w of more) if (!values.some(x => same(x.value, w.value))) values.push(w);
    return { ...c, values: values.sort((x, y) => x.time < y.time ? -1 : x.time > y.time ? 1 : JSON.stringify(x) < JSON.stringify(y) ? -1 : 1) };
  };
  /** Works out the conflicts of merged data. "found" are the fields changed by both sides, "signed" says who gave a value. */
  function mergeConflicts(data, base, mine, theirs, found, signed) {
    const known = d => new Map((d?.conflicts || []).map(c => [c.id, c])), B = known(base), M = known(mine), T = known(theirs);
    const result = new Map(), handled = new Set(), open = [];
    const start = (c, was) => {
      let id = JSON.stringify([c.list, c.entry, c.field, base?.version.id ?? ""]);
      while (result.has(id)) id += "+";                    // the same field again
      const values = withValues({ values: [] }, signed(mine, c), signed(theirs, c)).values;
      open.push({ id, ...c, before: was ? was[c.field] ?? null : values[0].value, values });
    };
    const again = [];
    for (const id of new Set([...M.keys(), ...T.keys()])) {
      const m = M.get(id), h = T.get(id), c = copy(m && h ? withValues(m, ...h.values) : m || h), target = entryOf(data, c);
      if (!target) continue;                               // the entry was deleted
      const [a, b] = [mine, theirs].map(d => entryOf(d, c)?.[c.field]);
      if (!m?.decided && !h?.decided) {
        const unaware = [[mine, m, a], [theirs, h, b]].filter(([d, own, value]) => !own && entryOf(d, c) && !same(value, c.before));
        open.push(withValues(c, ...unaware.map(([d]) => signed(d, c))));
        continue;
      }
      c.decided = [m, h].map(x => x?.decided).filter(Boolean).sort((x, y) => x.time < y.time ? 1 : -1)[0];
      result.set(id, c);
      if (B.get(id)?.decided || !m || !h) continue;        // merged like any other field
      if (m.decided && h.decided) { if (!same(a, b)) again.push([c, { [c.field]: c.before }]); }
      else target[c.field] = m.decided ? a : b;
      handled.add(conflictKey(c));
    }
    for (const [c, was] of again) start({ list: c.list, entry: c.entry, field: c.field }, was);
    const waiting = new Set(open.map(conflictKey));
    for (const { list, target, field, base: was } of found) {
      const c = { list, entry: target.id, field };
      if (!handled.has(conflictKey(c)) && !waiting.has(conflictKey(c))) start(c, was);
    }
    const byField = new Map();                             // at most one open conflict for a field
    for (const c of open.sort((x, y) => x.id < y.id ? -1 : 1)) {
      const first = byField.get(conflictKey(c));
      byField.set(conflictKey(c), first ? withValues(first, ...c.values) : c);
    }
    for (const c of byField.values()) { entryOf(data, c)[c.field] = copy(c.before ?? null); result.set(c.id, c); }
    data.conflicts = [...result.values()].sort((x, y) => x.id < y.id ? -1 : 1);
  }
  /** Returns the merged version. "versions" and "me" (for changes not saved yet) tell who changed what. "renumbered" lists
      entries whose number had been given twice. */
  function merge(base, mine, theirs, { versions = [], me } = {}) {
    const found = [], data = { format: FORMAT };
    const signed = (tip, c) => {
      const value = entryOf(tip, c)?.[c.field] ?? null;
      const first = [...versions, ...(me && tip === mine ? [] : [tip])].filter(v => contains(tip, v.version.id) && !(base && contains(base, v.version.id)))
        .sort((x, y) => x.version.time < y.version.time ? -1 : 1).find(v => same(entryOf(v, c)?.[c.field], value));
      const { by = "", time = "" } = first ? first.version : me || tip.version;
      return { value: copy(value), by, time };
    };
    for (const list of LISTS)
      data[list] = mergeLists(base && base[list], mine[list], theirs[list], c => found.push({ list, ...c }));
    data.projects = mergeOrder(data.projects, base && base.projects, mine.projects, theirs.projects);
    data.packages = [...new Set(data.packages.map(k => k.project))].flatMap(id => {       // every project on its own
      const own = l => l.filter(k => k.project === id);
      return mergeOrder(own(data.packages), base && own(base.packages), own(mine.packages), own(theirs.packages));
    });
    data.version = { ...copy(mine.version),
      ancestors: [...new Set([...mine.version.ancestors, ...theirs.version.ancestors, theirs.version.id])] };
    data.lastNumber = Math.max(mine.lastNumber || 0, theirs.lastNumber || 0);
    mergeConflicts(data, base, mine, theirs, found, signed);
    return { data, renumbered: complete(data) };
  }

  // ---------- Restarting a project
  /** Resets the tasks of a project for the next round. Dates of their own move by the same distance as the key date,
      without a previous key date by 52 weeks. Returns a copy of the data and a summary. */
  function restart(data, id, keyDate, { oneOff = false, dropNotes = false } = {}) {
    const result = copy(data), p = result.projects.find(x => x.id === id), days = p.keyDate && keyDate ? daysBetween(p.keyDate, keyDate) : 364;
    const moved = iso => iso ? plus(iso, days) : iso, round = result.tasks.filter(a => a.project === id && (oneOff || a.kind === "recurring"));
    p.keyDate = keyDate || null;
    for (const a of round) {
      a.status = "open";
      if (dropNotes) a.notes = [];
      if (a.kind === "one_off") { a.start = moved(a.start); a.end = moved(a.end); } else if (a.ownKeyDate) a.ownKeyDate = moved(a.ownKeyDate);
    }
    const milestones = result.milestones.filter(m => m.project === id && m.date);
    for (const m of milestones) m.date = moved(m.date);
    const dates = round.map(a => schedule(a, p)).filter(x => x.start);
    return { data: result, count: round.length, milestones: milestones.length, own: round.filter(a => a.kind === "recurring" && a.ownKeyDate).length,
      start: dates.map(x => x.start).sort()[0] || null, end: dates.map(x => x.end).sort().at(-1) || null };
  }

  // ---------- Tidying up the data folder
  /** Which files may go? All older than "days", but never the newest "atLeast" and never while parallel versions are unmerged. */
  function tidy(versions, now, days = 30, atLeast = 5) {
    if (tips(versions).length > 1) return { parallel: true, count: 0 };
    const sorted = [...versions].sort((a, b) => a.version.time < b.version.time ? 1 : -1), limit = new Date(now - days * DAY).toISOString();
    const tip = tips(versions)[0], last = sorted.findLastIndex((v, i) => i < atLeast || v.version.time >= limit || v === tip);
    return { parallel: false, count: sorted.length - last - 1, oldest: sorted[last] };
  }

  // ---------- Comparing
  /** Rows { list, id, object, field, before, after }. Field "+" means added, "-" deleted, "note" a single note,
      "conflict" a conflict that is new or was decided, "order" the order of the projects or of the packages of a project (IDs). */
  function differences(before, after) {
    const conflictsOf = d => new Map((d.conflicts || []).map(c => [c.id, c])), was = conflictsOf(before), is = [...conflictsOf(after).values()].filter(c => !was.has(c.id) || !was.get(c.id).decided !== !c.decided);
    const waiting = new Set(is.filter(c => !c.decided).map(conflictKey));      // going back to the previous value is part of the conflict
    const rows = [], text = w => Array.isArray(w) ? w.join() : String(w ?? "");
    for (const list of LISTS) {
      const A = new Map(before[list].map(x => [x.id, x])), N = new Map(after[list].map(x => [x.id, x]));
      for (const [id, n] of N) {
        const a = A.get(id), add = (field, was, is) => rows.push({ list, id, object: n, field, before: was, after: is });
        if (!a) { add("+"); continue; }
        for (const field of new Set([...Object.keys(a), ...Object.keys(n)]))
          if (field !== "notes" && !(field === "number" && a.number == null) && text(a[field]) !== text(n[field]) && !waiting.has(conflictKey({ list, entry: id, field }))) add(field, a[field], n[field]);
        const old = a.notes || [], current = n.notes || [];
        for (const z of current) if (!old.some(x => x.id === z.id)) add("note", null, z.text);
        for (const z of old) if (!current.some(x => x.id === z.id)) add("note", z.text, null);
      }
      for (const [id, a] of A) if (!N.has(id)) rows.push({ list, id, object: a, field: "-" });
      for (const c of is) if (c.list === list && N.has(c.entry)) rows.push({ list, id: c.entry, object: N.get(c.entry), field: "conflict", before: null, after: c });
    }
    const compareOrder = (list, id, object, old, current) => {
      const was = order(old, current), is = order(current, old);
      if (!same(was, is)) rows.push({ list, id, object, field: "order", before: was, after: is });
    };
    compareOrder("projects", "order", {}, before.projects, after.projects);
    for (const p of after.projects) {
      const own = l => l.filter(k => k.project === p.id);
      compareOrder("packages", "order-" + p.id, { project: p.id }, own(before.packages), own(after.packages));
    }
    return rows;
  }
  /** What a version changes compared with its direct ancestors. For merged versions only that counts which was not
      already so in any ancestor. Returns null if no ancestor is available. */
  function changes(version, ancestors) {
    const direct = tips(ancestors);
    if (!direct.length) return null;
    const [first, ...rest] = direct.map(v => differences(v, version)), key = z => JSON.stringify([z.list, z.id, z.field, z.field === "note" ? [z.before, z.after] : z.field === "conflict" ? [z.after.id, !!z.after.decided] : 0]);
    const others = rest.map(l => new Set(l.map(key)));
    return { parallel: direct.length > 1, rows: first.filter(z => others.every(s => s.has(key(z)))) };
  }
  return { FORMAT, LISTS, STATUS, plus, monday, today, week, daysBetween, schedule, state, newId, numberText, nextNumber, complete, stamp, fileName, check, contains, related,
    tips, commonAncestor, merge, openConflicts, entryOf, restart, tidy, differences, changes, same, copy };
})();
