/* User interface: views, editing, saving */
"use strict";
const $ = s => document.querySelector(s);
const esc = x => String(x ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const formatter = options => new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", day: "2-digit", month: "2-digit", ...options });
const LONG = formatter({ year: "numeric" }), SHORT = formatter({ year: "2-digit" }), WEEKDAY = formatter({ weekday: "short", year: "numeric" });
const written = format => iso => iso ? format.format(new Date(iso + "T00:00:00Z")) : "";
const longDate = written(LONG), shortDate = written(SHORT), weekdayDate = written(WEEKDAY);
const timeText = z => z ? new Date(z).toLocaleString(LOCALE, { dateStyle: "short", timeStyle: "short" }) : "";
const COLOUR = { open: "s-yellow", in_progress: "s-light", done: "s-green", cancelled: "s-grey", not_started: "s-orange", overdue: "s-red", no_date: "s-violet", no_key_date: "s-blue" };
const STATES = Object.keys(COLOUR);
const STATE_GROUPS = [["schedule.groupStatus", STATES.slice(0, 4)], ["schedule.groupTime", STATES.slice(4, 6)], ["schedule.groupMissing", STATES.slice(6)]];
const stateName = s => t(`state.${s}`);
const soon = x => x.state === "open" && x.dates.start <= Core.plus(Core.today(), 14);       // starts within the next 2 weeks
const urgent = x => ["overdue", "not_started", "in_progress"].includes(x.state);
const VIEWS = ["dashboard", "tasks", "schedule", "meeting", "meetings", "projects", "people", "changes"];
const ICONS = {           // lines in a field of 24 x 24
  dashboard: "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z",
  tasks: "M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M11 6h9M11 12h9M11 18h9",
  schedule: "M4 4v16h16M8 7h6M10 11.5h7M13 16h6",
  meeting: "M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5",
  meetings: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h3M13 14h3",
  projects: "M3 6h6l2 2h10v11H3z",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M15.5 4.5a3.5 3.5 0 0 1 0 6M17.5 14.5c2.4.8 4 2.8 4 5.5",
  changes: "M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5M12 8v4.5l3 2",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.2 1-1.2 1.8M12 16.5v.3",
  restart: "M20 12a8 8 0 1 1-2.5-5.8L20 8.5M20 4v4.5h-4.5",
  save: "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6", upload: "M12 15V4M7.5 8.5L12 4l4.5 4.5M4 19.5h16",
  up: "M12 19V5M6 11l6-6 6 6", down: "M12 5v14M6 13l6 6 6-6",
  bold: "M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z", strike: "M4 12h16M16.5 8c0-2-1.8-3.5-4.5-3.5S7.5 6 7.5 8c0 1.6 1 2.6 2.5 3.2M7.5 16c0 2 1.8 3.5 4.5 3.5s4.5-1.5 4.5-3.5c0-1.5-.7-2.5-1.8-3.2",
  bullets: "M9.5 6H20M9.5 12H20M9.5 18H20M4.5 6v.01M4.5 12v.01M4.5 18v.01", numbers: "M10.5 6H20M10.5 12H20M10.5 18H20M4 4.5l1.5-1V8.5M4 14.5c0-2.5 3-2 3 0 0 1.5-3 3.5-3 5h3",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  reference: "M10 13.5a4 4 0 0 0 5.7.3l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2M14 10.5a4 4 0 0 0-5.7-.3l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2",
  menu: "M4 6h16M4 12h16M4 18h16", fetch: "M12 4v11M7.5 10.5L12 15l4.5-4.5M4 19.5h16", search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20",
};
const FORMATS = [["bold", "bold"], ["strikeThrough", "strike"], ["insertUnorderedList", "bullets"], ["insertOrderedList", "numbers"], ["reference", "reference"]];      // command of the browser, name
const icon = n => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
/** Shows the number of an entry. A click copies it. */
const idButton = o => `<button type="button" class="id" data-do="copyId" data-id="${esc(o.id)}" data-number="${numberOf(o)}" title="${t("id.copy")}" aria-label="${numberOf(o)}: ${t("id.copy")}">${numberOf(o)}${icon("copy")}</button>`;
const LOGO = `<img class="logo" alt="" src="${$("link[rel=icon]").href}">`;
const PROGRAM = document.body.dataset.version, ORGANISATION = document.body.dataset.organisation, TITLE = document.title;
const fallback = {};       // in case the browser forbids a local file to store anything, or there is not enough space
/** Remembers a text (null deletes it) and returns the remembered one. */
const remember = (k, v) => {
  if (v !== undefined) {
    fallback[k] = v;
    try { localStorage.removeItem("organiser-" + k); if (v !== null) localStorage.setItem("organiser-" + k, v); } catch { /* stays in memory until the page is closed */ }
  }
  if (k in fallback) return fallback[k];
  try { return localStorage.getItem("organiser-" + k); } catch { return null; }
};
const recall = k => { try { return JSON.parse(remember(k)); } catch { return null; } };

let versions = [];        // all known versions, newest first
let loaded = null;        // version as in the file, basis for the comparison
let data = null;          // version with the user's own changes
let busy = false;
const NONE = " ";         // filter value for tasks without a work package
const NO_FILTER = { search: "", project: "", person: "", state: "unfinished", kind: "", package: "" };
const NO_SCHEDULE_FILTER = { person: "", project: "", state: "" };
const ui = {
  view: "dashboard", me: remember("me") || "", open: null, keep: new Set(),
  filter: { ...NO_FILTER },
  meeting: "", next: "", packages: new Set(), packageTasks: new Set(), drafts: new Map(), edits: new Map(), pageEdits: new Map(), choices: new Map(), week: 24, closed: null, closedPackages: new Set(), asked: false,
  scheduleFilter: { ...NO_SCHEDULE_FILTER },
  fresh: new Set(), fold: {},      // page "Changes": versions new since the last fetch, opened and closed ones
};

// ------------------------------------------------------------ Access to the data
const taskOf = id => data.tasks.find(a => a.id === id);
/** The task with the changes that are not confirmed yet. */
const edited = a => ui.edits.has(a.id) ? { ...a, ...ui.edits.get(a.id) } : a;
const projectOf = id => data.projects.find(p => p.id === id);
const personOf = id => data.people.find(p => p.id === id);
// A finished project { closed: date } is only shown on the page "Projects", and only to look things up.
const activeProjects = () => data.projects.filter(p => !p.closed);
const activeTasks = () => data.tasks.filter(a => !projectOf(a.project)?.closed);
const isClosed = (list, o) => !!(list === "projects" ? o : projectOf(o.project))?.closed;
const packageName = a => data.packages.find(p => p.id === a.package)?.name || "";
const packagesOf = id => data.packages.filter(p => p.project === id);
const milestonesOf = (id, all = data.milestones) => all.filter(m => m.project === id).sort((a, b) => (a.date || "9") < (b.date || "9") ? -1 : 1);
const initials = id => personOf(id)?.initials || "?";
const myInitials = () => personOf(ui.me)?.initials || "";
const fullName = p => `${p?.firstName ?? ""} ${p?.lastName ?? ""}`.trim();
const numberOf = o => Core.numberText(o.number);
const finished = a => a.status === "done" || a.status === "cancelled";
const modified = () => !!data && [...Core.LISTS, "conflicts"].some(k => !Core.same(data[k], loaded[k]));
function withState(a) { const dates = Core.schedule(a, projectOf(a.project)); return { a, dates, state: Core.state(a, dates, Core.today()) }; }
const byDate = (x, y) => (x.dates.start || "9") < (y.dates.start || "9") ? -1 : (x.dates.start || "9") > (y.dates.start || "9") ? 1 : 0;
const everyoneId = () => data.people.find(p => p.everyone)?.id;
const concerns = (a, person) => a.assignees.includes(person) || a.assignees.includes(everyoneId());

const meetings = (all = data.meetings) => [...all].sort((a, b) => (a.date || "9") + a.time < (b.date || "9") + b.time ? -1 : 1);
/** Sets the view "Meeting" to a date, by default to the next planned one. */
function setMeeting(date) {
  const planned = meetings().map(m => m.date).filter(Boolean);
  ui.keep.clear();
  ui.meeting = date || planned.find(d => d >= Core.today()) || Core.today();
  ui.next = planned.find(d => d > ui.meeting) || Core.plus(ui.meeting, 56);
}

/** After every change: keep a draft, refresh the page. */
function changed(redraw = true) {
  closeConflicts();
  if (modified()) remember("draft", JSON.stringify({ loaded, data })); else remember("draft", null);
  saveButton();
  if (redraw) scheduleDraw();
}
// The page is only redrawn once a mouse click or a jump with the Tab key is complete. Otherwise the button under
// the mouse or the next field would disappear and the click would be lost.
let pressed = false, waiting = false;
function scheduleDraw() {
  if (waiting) return;
  waiting = true;
  setTimeout(function go() { if (pressed) return setTimeout(go, 30); waiting = false; draw(); });
}
addEventListener("pointerdown", () => { pressed = true; }, true);
for (const end of ["pointerup", "pointercancel", "dragend"]) addEventListener(end, () => setTimeout(() => { pressed = false; }), true);
addEventListener("blur", () => { pressed = false; });       // only the window, not single fields

// ------------------------------------------------------------ Building blocks
const stateHtml = s => `<span class="state ${COLOUR[s] || ""}">${stateName(s)}</span>`;
const option = (value, text, chosen) => `<option value="${esc(value)}"${value === chosen ? " selected" : ""}>${esc(text)}</option>`;
const statusSelect = a => `<select data-do="status" data-id="${a.id}" aria-label="${t("field.status")}">${Core.STATUS.map(s => option(s, stateName(s), a.status)).join("")}</select>`;
const chips = a => a.assignees.map(p => `<span class="chip" title="${esc(fullName(personOf(p)))}">${esc(initials(p))}</span>`).join("") || `<span class="chip nobody">${t("task.assign")}</span>`;
const period = d => d.start ? `${shortDate(d.start)} – ${shortDate(d.end)}` : "–";
const clockTime = time => t("timeOfDay", { time: esc(time) });
const projectOptions = chosen => data.projects.filter(p => !p.closed || p.id === chosen).map(p => option(p.id, p.name, chosen)).join("");
const personOptions = (chosen, people = data.people) => people.map(p => option(p.id, fullName(p), chosen)).join("");

function taskHtml({ a, dates, state }, inMeeting = false, inPackage = false) {
  const last = a.notes.at(-1);
  return `<div class="task${inMeeting ? " in-meeting" : ""}${finished(a) ? " finished" : ""}${ui.open === a.id ? " active" : ""}" data-do="open" data-id="${a.id}">
    ${stateHtml(state)}
    <div><button class="title" data-do="open" data-id="${a.id}">${esc(a.title)}</button><div class="sub">${[idButton(a), !inMeeting && !inPackage && esc(projectOf(a.project)?.name), !inPackage && esc(packageName(a)), a.kind === "one_off" && t("kind.one_off")].filter(Boolean).join(" · ")}${conflictsOf("tasks", a.id).length ? ` <span class="chip conflict-chip">${t("conflict.title")}</span>` : ""}</div></div>
    <details class="who" data-id="${a.id}"><summary title="${t("task.changeAssignees")}">${chips(edited(a))}</summary><div class="picker"></div></details>
    <span class="dates small">${period(dates)}</span>${statusSelect(edited(a))}
    ${inMeeting ? richHtml("tasks", a, "note", t("note.placeholder"), { label: t("note.for", { title: esc(a.title) }), more: "new small-field" }) : ""}
    ${last ? `<div class="note"><div class="text">${RichText.toHtml(last.text, describe)}</div> <span class="muted">${esc(last.by)} ${timeText(last.time)}</span></div>` : ""}
    ${pendingBox(a.id)}
  </div>`;
}
const block = (title, rows, empty, inMeeting, info = "", first = "") => `<section class="card list"><div class="group"><h2>${esc(title)}</h2><span class="muted">${rows.length}</span>${info}</div>${first}${rows.map(z => taskHtml(z, inMeeting)).join("") || `<div class="empty">${empty}</div>`}</section>`;

// ------------------------------------------------------------ Views
const view = {
  dashboard() {
    const all = activeTasks().map(withState), today = Core.today();
    const count = (...states) => all.filter(x => states.includes(x.state)).length;
    const mine = all.filter(x => x.dates.start && x.dates.start <= Core.plus(today, 42) && (ui.keep.has(x.a.id) || ui.edits.has(x.a.id) || !finished(x.a)) && concerns(x.a, ui.me)).sort(byDate);
    const projects = activeProjects().sort((a, b) => (a.keyDate || "9") < (b.keyDate || "9") ? -1 : 1);
    const tile = (colour, n, text, filter) => `<button class="card tile ${colour}" data-do="filterTasks" data-state="${filter}"><b>${n}</b>${text}</button>`;
    const next = meetings().find(m => m.date && m.date >= today), target = projects.find(p => p.keyDate && p.keyDate >= today);
    const when = iso => { const n = Core.daysBetween(today, iso); return n === 0 ? t("when.today") : n === 1 ? t("when.tomorrow") : n > 0 ? t("when.inDays", { n }) : t("when.past"); };
    const highlight = (picture, attributes, title, big, small) => `<button class="card highlight" ${attributes}><span class="picture">${icon(picture)}</span><span><span class="sub">${title}</span><b>${big}</b><span class="sub">${small}</span></span></button>`;
    return `<div class="page"><div class="row"><h1>${t("view.dashboard")}</h1></div>
      ${conflictsHtml(Core.openConflicts(data).filter(mayDecide))}
      <div class="infos">${next ? highlight("meetings", `data-do="prepare" data-id="${next.id}" title="${t("dashboard.prepare")}"`, t("dashboard.nextMeeting"), `${weekdayDate(next.date)}${next.time ? `, ${clockTime(next.time)}` : ""}`, [when(next.date), esc(next.place), esc(next.topic)].filter(Boolean).join(" · "))
        : highlight("meetings", `data-do="view" data-view="meetings"`, t("dashboard.nextMeeting"), t("dashboard.noMeeting"), t("dashboard.addMeeting"))}
      ${target ? highlight("projects", `data-do="filterTasks" data-project="${target.id}" title="${t("showTasks")}"`, t("dashboard.nextKeyDate"), esc(target.name), [weekdayDate(target.keyDate), when(target.keyDate)].join(" · "))
        : highlight("projects", `data-do="view" data-view="projects"`, t("dashboard.nextKeyDate"), t("dashboard.noKeyDate"), t("dashboard.setKeyDates"))}</div>
      <div class="tiles">
      ${tile("t-red", count("overdue"), t("dashboard.overdue"), "overdue")}${tile("t-orange", count("not_started"), t("dashboard.notStarted"), "not_started")}
      ${tile("t-yellow", all.filter(soon).length, t("dashboard.soon"), "soon")}${tile("t-violet", count("no_date", "no_key_date"), t("dashboard.undated"), "undated")}</div>
      ${ui.me ? block(t("dashboard.myTasksPeriod"), mine, t("dashboard.nothingToDo")) : `<section class="card list"><div class="group"><h2>${t("dashboard.myTasks")}</h2></div><div class="empty">${t("dashboard.chooseName")}</div></section>`}
      ${ownProjectsHtml()}
      <section class="card list"><div class="group"><h2>${t("dashboard.allProjects")}</h2><span class="muted">${projects.length}</span></div>${projects.map(p => {
        const tasks = all.filter(x => x.a.project === p.id && x.a.status !== "cancelled"), done = tasks.filter(x => x.a.status === "done").length;
        const late = tasks.filter(x => x.state === "overdue").length, waits = tasks.some(x => x.state === "no_key_date");
        const target = milestonesOf(p.id).find(m => m.date >= today);
        return `<button class="project" data-do="filterTasks" data-project="${p.id}"><span><b>${esc(p.name)}</b> <span class="sub">${numberOf(p)}</span>${target ? `<br><span class="sub" title="${t("dashboard.nextMilestone")}">◆ ${esc(target.name)} · ${longDate(target.date)}</span>` : ""}</span>
          <span>${p.keyDate ? `${longDate(p.keyDate)} <span class="sub">${when(p.keyDate)}</span>` : `<span class="sub">${waits ? stateName("no_key_date") : t("dashboard.withoutKeyDate")}</span>`}</span>
          <span class="progress"><i style="width:${tasks.length ? 100 * done / tasks.length : 0}%"></i></span><span class="sub">${t("dashboard.doneOf", { done, total: tasks.length })}</span><span class="red">${late ? t("dashboard.late", { n: late }) : ""}</span></button>`;
      }).join("")}</section></div>`;
  },

  meeting() {
    const dated = meetings().filter(m => m.date);
    return `<div class="page"><div class="row"><h1>${t("view.meeting")}</h1>
      ${dated.length ? `<select data-do="chooseMeeting" aria-label="${t("meeting.date")}">${option("", t("meeting.freeDate"), dated.some(m => m.date === ui.meeting) ? null : "")}${dated.map(m => option(m.date, `${longDate(m.date)}${m.topic ? " · " + m.topic : ""}`, ui.meeting)).join("")}</select>` : ""}
      <label>${t("meeting.on")} <input type="date" data-do="meetingDate" value="${ui.meeting}"></label><label>${t("meeting.nextOn")} <input type="date" data-do="nextDate" value="${ui.next}"></label>
      <span class="push"></span><button data-do="print">${t("print")}</button><button data-do="newTask">${t("task.new")}</button></div><div id="meeting-list">${meetingHtml()}</div></div>`;
  },

  meetings() {
    const input = (m, f, type = "text", extra = "") => baseField("meetings", m, f, type, extra);
    const today = Core.today(), row = m => `<tr class="${m.date && m.date < today ? "past" : ""}"><td>${input(m, "date", "date")}<td>${input(m, "time", "time")}<td>${input(m, "place")}<td>${input(m, "topic", "text", `placeholder="${t("meetings.topicExample")}"`)}
      <td>${richHtml("meetings", m, "agenda", "", { more: "small-field" })}
      <td><button data-do="prepare" data-id="${m.id}">${t("open")}</button> <button class="link danger" data-do="deleteBase" data-list="meetings" data-id="${m.id}">${t("delete")}</button></tr>`;
    const all = meetings(shownEntries("meetings")), coming = all.filter(m => !m.date || m.date >= today), past = all.filter(m => m.date && m.date < today).reverse();
    const table = l => `<div class="card table"><table><tr><th style="width:150px">${t("field.date")}<th style="width:110px">${t("field.time")}<th style="width:17%">${t("field.place")}<th style="width:20%">${t("field.topic")}<th>${t("meetings.agendaAndNotes")}<th style="width:170px"></tr>${l.map(row).join("")}</table></div>`;
    return `<div class="page"><div class="row"><h1>${t("view.meetings")}</h1><span class="muted">${t("meetings.intro")}</span><span class="push"></span><button data-do="newMeeting">${t("meetings.new")}</button></div>${conflictsHtml(conflictsOf("meetings"))}
      ${coming.length ? table(coming) : `<div class="card empty">${t("meetings.none")}</div>`}${past.length ? `<div class="row" style="margin-top:22px"><h2>${t("meetings.past")}</h2></div>${table(past)}` : ""}${PAGE_BOX}</div>`;
  },

  tasks() {
    const f = ui.filter, select = (field, label, options) => `<select data-do="filter" data-field="${field}" aria-label="${label}">${options}</select>`;
    return `<div class="page"><div class="row"><h1>${t("view.tasks")}</h1>
      ${select("project", t("field.project"), option("", t("filter.allProjects"), f.project) + projectOptions(f.project))}
      ${select("package", t("field.package"), option("", t("filter.allPackages"), f.package) + packageNames(f.project).map(n => option(n, n, f.package)).join("") + option(NONE, t("filter.noPackage"), f.package))}
      ${select("person", t("filter.person"), option("", t("filter.allPeople"), f.person) + option("nobody", t("filter.nobody"), f.person) + personOptions(f.person))}
      ${select("state", t("filter.state"), option("", t("filter.allStates"), f.state) + option("unfinished", t("filter.unfinished"), f.state) + option("undated", t("filter.undated"), f.state) + option("soon", t("filter.soon"), f.state) + STATES.map(s => option(s, stateName(s), f.state)).join(""))}
      ${select("kind", t("field.kind"), option("", t("filter.allKinds"), f.kind) + option("recurring", t("filter.recurring"), f.kind) + option("one_off", t("filter.oneOff"), f.kind))}
      <button class="link" data-do="resetFilter">${t("reset")}</button><span class="push"></span><button data-do="newTask">${t("task.new")}</button></div>
      <div id="results">${resultsHtml()}</div></div>`;
  },

  schedule() {
    const f = ui.scheduleFilter, filtered = !!(f.person || f.project || f.state);
    const fits = x => (!f.project || x.a.project === f.project)
      && (!f.person || (f.person === "nobody" ? !x.a.assignees.length : concerns(x.a, f.person)))
      && (!f.state || (f.state === "unfinished" ? !finished(x.a) : urgent(x) || soon(x)));
    const all = activeTasks().map(withState).filter(fits).sort(byDate), dated = all.filter(x => x.dates.start);      // all tasks, also without a date
    const select = (field, label, options) => `<select data-do="scheduleFilter" data-field="${field}" aria-label="${label}">${options}</select>`;
    const filters = `${select("person", t("filter.assignee"), option("", t("filter.allAssignees"), f.person) + (ui.me ? option(ui.me, t("filter.me", { initials: myInitials() }), f.person) : "") + option("nobody", t("filter.nobody"), f.person) + personOptions(f.person, data.people.filter(p => p.id !== ui.me)))}
      ${select("project", t("field.project"), option("", t("filter.allProjects"), f.project) + projectOptions(f.project))}
      ${select("state", t("filter.state"), option("", t("filter.allStates"), f.state) + option("unfinished", t("filter.onlyUnfinished"), f.state) + option("urgent", t("filter.onlyUrgent"), f.state))}
      ${filtered ? `<button class="link" data-do="resetScheduleFilter">${t("reset")}</button>` : ""}`;
    if (!all.length) return `<div class="page"><div class="row"><h1>${t("view.schedule")}</h1>${filters}</div><p class="card empty">${filtered ? t("filter.noMatch") : t("schedule.noTasks")}</p></div>`;
    ui.closed ??= new Set(activeProjects().map(p => p.id));
    const targets = p => milestonesOf(p.id).filter(m => m.date);
    const visible = activeProjects().filter(p => (!f.project || p.id === f.project) && (all.some(y => y.a.project === p.id) || (!f.person && !f.state && (p.keyDate || targets(p).length))));
    const limits = [...dated.flatMap(x => [x.dates.start, x.dates.end]), ...visible.flatMap(p => [p.keyDate, ...targets(p).map(m => m.date)]).filter(Boolean), Core.today()].sort();
    const from = Core.monday(Core.plus(limits[0], -7)), weeks = Math.ceil(Core.daysBetween(from, limits.at(-1)) / 7) + 2;
    const x = iso => Core.daysBetween(from, iso) * ui.week / 7, width = weeks * ui.week, nameWidth = innerWidth < 1400 ? 270 : 360, column = 96;
    let months = "", numbers = "", previous = "";
    for (let i = 0; i < weeks; i++) {
      const day = Core.plus(from, 7 * i), m = day.slice(0, 7);
      const room = i || Core.plus(from, 7 * Math.ceil(50 / ui.week) - 7).slice(0, 7) === m;       // first month cut off, no room for its name
      if (m !== previous && room) months += `<span class="mon" style="left:${i * ui.week + 4}px${ui.week > 15 ? "" : ";font-size:10.5px"}">${new Date(day + "T12:00").toLocaleDateString(LOCALE, { month: "short", year: ui.week > 15 || m.endsWith("-01") || !i ? "2-digit" : undefined })}</span>`;
      previous = m;
      if (ui.week > 15) numbers += `<span class="wk" style="left:${i * ui.week}px">${Core.week(day)}</span>`;
    }
    const position = (d, colour) => `style="left:${x(d.start)}px;width:${x(Core.plus(d.end, 1)) - x(d.start)}px" class="bar ${colour}"`;
    const bar = y => !y.dates.start ? "" : `<button data-do="open" data-id="${y.a.id}" title="${numberOf(y.a)} - ${esc(y.a.title)}: ${period(y.dates)}, ${stateName(y.state)}" aria-label="${esc(y.a.title)}" ${position(y.dates, COLOUR[y.state])}></button>`;
    const span = l => (l = l.filter(y => y.dates.start)).length && { start: l[0].dates.start, end: l.map(y => y.dates.end).sort().at(-1) };
    const urgentBars = l => l.filter(urgent).map(bar).join("");
    const track = content => `<div class="track" style="width:${width}px">${content}</div>`;
    const list = ids => `<span>${ids.map(id => `<span class="${id === ui.me ? "me" : ""}">${esc(initials(id))}</span>`).join(", ")}</span>`;
    const who = a => `<span class="who-col${a.assignees.length ? "" : " nobody"}">${a.assignees.length ? list(a.assignees) : t("nobody")}</span>`;
    const undated = y => !y.dates.start && !finished(y.a);        // without a date: coloured background
    const taskRow = (y, deep) => `<div class="pr${deep ? " deep" : ""}${undated(y) ? " " + COLOUR[y.state] + "-row" : ""}"><button class="name" data-do="open" data-id="${y.a.id}" title="${numberOf(y.a)} - ${esc(y.a.title)}">${esc(y.a.title)}</button>${who(y.a)}${track(undated(y) ? `<span class="no-date" style="left:${x(Core.today()) + 8}px">${stateName(y.state)}</span>` : bar(y))}</div>`;
    const diamond = m => `<span class="diamond" style="left:${x(m.date) + ui.week / 14}px" title="${numberOf(m)} - ${esc(m.name)}: ${longDate(m.date)}">◆</span>`;
    const rows = visible.map(p => {
      const tasks = all.filter(y => y.a.project === p.id), closed = ui.closed.has(p.id), whole = span(tasks);
      let html = `<div class="pr large"><button class="name" data-do="fold" data-id="${p.id}" aria-expanded="${!closed}">${closed ? "▸" : "▾"} ${esc(p.name)} <span class="amount">${tasks.length}</span></button><span class="who-col" title="${t("schedule.responsible")}">${list(p.owners || [])}</span>${track(
        `${whole ? `<span ${position(whole, "p")}></span>` : ""}${closed ? urgentBars(tasks) : ""}${p.keyDate ? `<span class="star" style="left:${x(p.keyDate) + ui.week / 14}px" title="${t("field.keyDate")} ${longDate(p.keyDate)}">★</span>` : ""}${targets(p).map(diamond).join("")}`)}</div>`;
      if (closed) return html;
      if (!f.person && !f.state) html += targets(p).map(m => `<div class="pr"><span class="name">◆ ${esc(m.name)}</span><span class="who-col"></span>${track(`${diamond(m)}<span class="target-date" style="left:${x(m.date) + ui.week / 14 + 12}px">${longDate(m.date)}</span>`)}</div>`).join("");
      const own = packagesOf(p.id), groups = [...own.map(k => [k.id, k.name, tasks.filter(y => y.a.package === k.id)]),
        [p.id + "|none", t("filter.noPackage"), tasks.filter(y => !own.some(k => k.id === y.a.package))]].filter(g => g[2].length);
      if (groups.length === 1 && groups[0][0].endsWith("|none")) return html + tasks.map(y => taskRow(y, false)).join("");
      for (const [id, title, l] of groups) {
        const shut = ui.closedPackages.has(id);
        html += `<div class="pr package"><button class="name" data-do="foldPackage" data-id="${esc(id)}" aria-expanded="${!shut}">${shut ? "▸" : "▾"} ${esc(title)} <span class="amount">${l.length}</span></button><span class="who-col"></span>${track(`${span(l) ? `<span ${position(span(l), "p2")}></span>` : ""}${shut ? urgentBars(l) : ""}`)}</div>`;
        if (!shut) html += l.map(y => taskRow(y, true)).join("");
      }
      return html;
    }).join("");
    const allOpen = !ui.closed.size && !ui.closedPackages.size;
    return `<div class="page" style="max-width:none"><div class="row"><h1>${t("view.schedule")}</h1>${filters}
      <label>${t("schedule.zoom")} <select data-do="zoom">${[[11, "year"], [24, "halfYear"], [52, "quarter"]].map(([n, k]) => option(String(n), t(`schedule.${k}`), String(ui.week))).join("")}</select></label>
      <button data-do="foldAll">${allOpen ? t("schedule.closeAll") : t("schedule.openAll")}</button><button data-do="toToday">${t("schedule.today")}</button></div>
      <p class="muted small legend">${t("schedule.legend")}</p><p class="legend">${STATE_GROUPS.map(([k, l]) => `<span class="lgroup"><span class="small muted">${t(k)}:</span> ${l.map(stateHtml).join(" ")}</span>`).join("")}</p>
      <div class="card plan" style="--week:${ui.week}px;--name:${nameWidth}px;--column:${column}px"><div class="plan-content" style="width:${nameWidth + column + width}px">
      <div class="pr head"><span class="name">${t("schedule.heading")}</span><span class="who-col">${t("field.assignees")}</span><div class="track" style="width:${width}px">${months}${numbers}</div></div>${rows}
      <div class="today" style="left:${nameWidth + column + x(Core.today())}px" data-x="${x(Core.today())}"></div></div></div></div>`;
  },

  projects() {
    const everything = shownEntries("projects"), projects = everything.filter(p => !p.closed), past = everything.filter(p => p.closed).sort((a, b) => a.closed < b.closed ? 1 : -1), packages = shownEntries("packages"), milestones = shownEntries("milestones");
    const owner = (p, i) => `<select data-do="owner" data-id="${p.id}" data-no="${i}" aria-label="${t("field.owners")} ${i + 1}">${option("", "–", p.owners[i] || "")}${data.people.map(x => option(x.id, x.initials, p.owners[i])).join("")}</select>`;
    const progress = p => { const l = data.tasks.filter(a => a.project === p.id); return l.length ? t("projects.of", { done: l.filter(finished).length, total: l.length }) : ""; };
    const arrows = (list, o, i, n) => `<span class="arrows">${[[-1, "up", i === 0], [1, "down", i === n - 1]].map(([step, k, end]) =>
      `<button data-do="move" data-list="${list}" data-id="${esc(o.id)}" data-no="${step}" aria-disabled="${end}" title="${t(`move.${k}`)}" aria-label="${t(`move.${k}`)}: ${esc(o.name)}">${icon(k)}</button>`).join("")}</span>`;
    const deleteButton = (list, o) => `<button class="link small danger" data-do="deleteBase" data-list="${list}" data-id="${esc(o.id)}">${t("delete")}</button>`;
    const packHtml = (id, tasks, name, after) => {
      const shown = ui.packageTasks.has(id);
      return `<div class="pack">${name}<button class="link small" data-do="packageTasks" data-id="${esc(id)}" aria-expanded="${shown}">${shown ? "▾" : "▸"} ${t("count.tasks", { n: tasks.length })}</button>${after}</div>`
        + (shown ? `<div class="pack-tasks">${tasks.map(x => taskHtml(x, false, true)).join("") || `<div class="empty">${t("projects.noTasks")}</div>`}</div>` : "");
    };
    const packageRow = p => {
      const own = packages.filter(k => k.project === p.id), tasks = data.tasks.filter(a => a.project === p.id).map(withState).sort(byDate), rest = tasks.filter(x => !own.some(k => k.id === x.a.package));
      return `<tr class="package-row"><td colspan="7"><div class="remark"><b>${t("field.remark")}</b>${richHtml("projects", p, "remark")}</div><b>${t("projects.packagesOf", { name: esc(p.name) })}</b><div class="packages">${own.map((k, i) =>
        packHtml(k.id, tasks.filter(x => x.a.package === k.id), idButton(k) + baseField("packages", k, "name"),
          `<button class="small" data-do="newTask" data-package="${esc(k.id)}">${t("task.new")}</button>${deleteButton("packages", k)}${arrows("packages", k, i, own.length)}`)).join("")}${
        rest.length ? packHtml(p.id + "|none", rest, `<span class="rest">${t("filter.noPackage")}</span>`, "") : ""}</div><button data-do="newPackage" data-id="${p.id}">${t("projects.newPackage")}</button>
        <div class="milestones"><b>${t("projects.milestonesOf", { name: esc(p.name) })}</b><div class="packages">${milestonesOf(p.id, milestones).map(m => `<div class="pack">${idButton(m)}${baseField("milestones", m, "date", "date")}${baseField("milestones", m, "name")}${deleteButton("milestones", m)}</div>`).join("")}</div>
        <button data-do="newMilestone" data-id="${p.id}">${t("projects.newMilestone")}</button></div>
        <div class="bottom-actions">${p.closed ? `<button data-do="reopen" data-id="${p.id}">${t("closed.reopen")}</button>` : `<button data-do="closeProject" data-id="${p.id}" title="${t("closed.hint")}">${t("closed.close")}</button>`}<button class="with-icon" data-do="restart" data-id="${p.id}" title="${t("restart.hint")}">${icon("restart")}${t("restart.project")}</button><button class="danger" data-do="deleteBase" data-list="projects" data-id="${p.id}">${t("projects.delete")}</button></div></td></tr>`;
    };
    const waits = p => !p.keyDate && data.tasks.some(a => a.project === p.id && a.kind === "recurring" && a.startWeeks != null && !a.ownKeyDate);
    const table = l => `<div class="card table"><table style="table-layout:fixed;min-width:880px"><tr><th style="width:25%">${t("field.project")}<th style="width:146px">${t("field.keyDate")}<th>${t("field.keyDateMeaning")}<th style="width:88px;white-space:nowrap">${t("field.owners")}<th style="width:88px"><th style="width:76px">${t("projects.done")}<th style="width:80px" aria-label="${t("projects.order")}"></tr>
      ${l.map((p, i) => { const shown = ui.packages.has(p.id); return `<tr><td>${baseField("projects", p, "name")}${idButton(p)}<button class="link small" data-do="packages" data-id="${p.id}" aria-expanded="${shown}" aria-label="${t("projects.details")}: ${esc(p.name)}">${shown ? "▾" : "▸"} ${t("projects.details")}</button> <span class="sub counts">${t("count.packages", { n: packagesOf(p.id).length })}${milestonesOf(p.id).length ? ` · ${t("count.milestones", { n: milestonesOf(p.id).length })}` : ""}</span>${p.closed ? `<div class="sub">${t("closed.since", { date: longDate(p.closed) })}</div>` : ""}<td class="${!p.closed && waits(p) ? "missing" : ""}">${baseField("projects", p, "keyDate", "date")}<td>${baseField("projects", p, "keyDateMeaning")}<td>${owner(p, 0)}<td>${owner(p, 1)}<td class="small">${progress(p)}<td>${p.closed ? "" : arrows("projects", p, i, l.length)}</tr>${shown ? packageRow(p) : ""}`; }).join("")}</table></div>`;
    return `<div class="page"><div class="row"><h1>${t("view.projects")}</h1><span class="muted">${t("projects.intro")}</span><span class="push"></span><button data-do="newProject">${t("projects.new")}</button></div>${conflictsHtml(["projects", "packages", "milestones"].flatMap(list => conflictsOf(list)))}
      ${table(projects)}${past.length ? `<div class="past"><button class="link" data-do="pastProjects" aria-expanded="${!!ui.pastShown}">${ui.pastShown ? "▾" : "▸"} ${t("closed.projects", { n: past.length })}</button>${ui.pastShown ? `<div class="read-only">${table(past)}</div>` : ""}</div>` : ""}${PAGE_BOX}</div>`;
  },

  people: () => `<div class="page"><div class="row"><h1>${t("view.people")}</h1><span class="muted">${everyoneId() ? t("people.intro", { initials: esc(initials(everyoneId())) }) : ""}</span><span class="push"></span><button data-do="newPerson">${t("people.new")}</button></div>${conflictsHtml(conflictsOf("people"))}
      <div class="card table"><table><tr><th style="width:90px">${t("field.initials")}<th>${t("field.firstName")}<th>${t("field.lastName")}<th style="width:34%">${t("field.role")}<th>${t("field.email")}<th style="width:70px">${t("people.open")}<th></tr>
      ${shownEntries("people").map(p => `<tr><td>${baseField("people", p, "initials")}<td>${baseField("people", p, "firstName")}<td>${baseField("people", p, "lastName")}<td>${baseField("people", p, "role")}<td>${baseField("people", p, "email", "email")}<td>${activeTasks().filter(a => !finished(a) && a.assignees.includes(p.id)).length}<td><button class="link danger" data-do="deleteBase" data-list="people" data-id="${p.id}">${t("delete")}</button></tr>`).join("")}</table></div>${PAGE_BOX}</div>`,

  changes() {
    const own = modified() && Core.changes(data, versions.filter(v => Core.contains(data, v.version.id)));
    return `<div class="page narrow"><div class="row"><h1>${t("view.changes")}</h1><span class="muted">${t("changes.opened", { stamp: Core.stamp(loaded.version.time), by: esc(loaded.version.by) })}</span></div>
      ${own ? `<section class="card version-card"><div class="vhead"><h2>${t("changes.unsaved")}</h2></div>${own.parallel ? `<p class="vtext">${t("changes.mergedPleaseSave")}</p>` : ""}${own.parallel && !own.rows.length ? "" : changeList(own.rows, data)}</section>` : ""}
      ${versions.slice(0, 40).map((v, i) => {
        const ancestors = versions.filter(x => v.version.ancestors.includes(x.version.id)), c = Core.changes(v, ancestors), id = v.version.id, current = id === loaded.version.id;
        const n = c && new Set(c.rows.map(z => z.list + z.id)).size;
        return `<details class="card version-card" data-version="${esc(id)}"${ui.fold[id] ?? (i === 0 || ui.fresh.has(id)) ? " open" : ""}><summary class="vhead"><h2>${Core.stamp(v.version.time)}</h2><span>${esc(v.version.by)}</span>
          ${current ? `<span class="chip">${t("changes.current")}</span>` : ""}${ui.fresh.has(id) ? `<span class="chip new-chip">${t("changes.new")}</span>` : ""}<span class="muted push">${c ? t("changes.count", { n }) : t("changes.oldest")}</span></summary>
          ${!c ? `<p class="vtext muted">${v.version.ancestors.length ? t("changes.noAncestor") : t("changes.start", { n: v.tasks.length })}</p>`
            : (c.parallel ? `<p class="vtext muted">${t("changes.merged")}</p>` : "") + changeList(c.rows, v)}
          ${current ? "" : `<p class="vtext"><button data-do="restore" data-id="${esc(id)}">${t("changes.restore")}</button></p>`}</details>`;
      }).join("")}${tidyHtml()}</div>`;
  },

  help: () => `<div class="page narrow help"><div class="row"><h1>${t("view.help")}</h1><span class="muted">${t("help.intro")}</span></div>
    <div class="flow">${[["fetch", "fetch"], ["tasks", "edit"], ["save", "save"], ["upload", "upload"]]
      .map(([picture, k], i) => `<section class="card"><div class="picture">${icon(picture)}</div><h2>${i + 1}. ${t(`help.${k}.title`)}</h2><p>${t(`help.${k}.text`)}</p></section>`).join("")}</div>
    <section class="card"><h2>${t("help.colours")}</h2><div class="colours">${STATES.map(s => `${stateHtml(s)}<span>${t(`help.state.${s}`)}</span>`).join("")}</div></section>
    <div class="topics">${[["people", "parallel"], ["restart", "restart"], ["projects", "packages"], ["schedule", "dates"], ["changes", "changes"], ["meeting", "meeting"], ["save", "closing"]]
      .map(([picture, k]) => `<section class="card"><h2>${icon(picture)}${t(`help.${k}.title`)}</h2>${t(`help.${k}.text`)}</section>`).join("")}</div></div>`,
};
/** Says which old files in the shared folder may be deleted. */
function tidyHtml() {
  const a = Core.tidy(versions, Date.now()), upload = recall("upload");
  const text = a.parallel || modified() || (upload && !upload.finished) ? t("tidy.saveFirst")
    : a.count ? t("tidy.delete", { n: a.count, name: Core.fileName(a.oldest.version.time) }) : t("tidy.nothing");
  return `<section class="card tidy"><h2>${t("tidy.title")}</h2><p>${text}</p><p class="small muted">${t("tidy.rule")}</p></section>`;
}
const labelOf = (list, o) => list === "people" ? fullName(o) || o.initials : list === "meetings" ? [longDate(o.date), o.topic].filter(Boolean).join(" · ") || t("meetings.noDate") : o.title || o.name;
const fieldName = f => TEXT[`field.${f}`] ?? f;
/** Value of a field in words. Initials and project names come from the given version. */
function inWords(field, w, version = data) {
  const find = (list, id) => version[list].find(x => x.id === id) || data[list].find(x => x.id === id);
  if (field === "assignees" || field === "owners") return (w || []).map(id => find("people", id)?.initials || "?").join(", ") || t("nobody");
  if (["description", "remark", "agenda"].includes(field) && w) return RichText.plain(w, describe);
  if (field === "number") return Core.numberText(w);
  if (field === "package") return find("packages", w)?.name ?? t("blank");
  if (field === "project") return find("projects", w)?.name ?? t("blank");
  if (field === "status") return stateName(w);
  if (field === "kind") return t(`kind.${w}`);
  return /^\d{4}-\d\d-\d\d$/.test(w) ? longDate(w) : w == null || w === "" ? t("blank") : String(w);
}
/** Rows of a comparison, collected by entry. */
function byEntry(rows) {
  const groups = new Map();
  for (const z of rows) { const k = z.list + z.id; groups.set(k, [...(groups.get(k) || []), z]); }
  return [...groups.values()];
}
function changeList(rows, version) {
  const groups = byEntry(rows);
  return groups.length ? `<div class="changes">${groups.map(g => changeHtml(g, version)).join("")}</div>` : `<p class="vtext muted">${t("changes.none")}</p>`;
}
/** The dashboard shows people responsible for a project what was changed there last. */
function ownProjectsHtml(most = 5) {
  const own = activeProjects().filter(p => p.owners.includes(ui.me)), found = new Map(own.map(p => [p.id, []]));
  for (const v of own.length ? versions.slice(0, 40) : []) {
    if ([...found.values()].every(l => l.length >= most)) break;
    const c = Core.changes(v, versions.filter(x => v.version.ancestors.includes(x.version.id)));
    for (const g of byEntry(c ? c.rows : [])) found.get(g[0].list === "projects" ? g[0].id : g[0].object.project)?.push([g, v]);
  }
  return own.map(p => `<section class="card list"><div class="group"><h2>${t("dashboard.lastChanges", { name: esc(p.name) })}</h2><span class="push"></span><button class="link small" data-do="view" data-view="changes">${t("dashboard.allChanges")}</button></div>${
    found.get(p.id).length ? `<div class="changes">${found.get(p.id).slice(0, most).map(([g, v]) => changeHtml(g, v, `${g[0].list === "tasks" ? "" : `${t(`entry.${g[0].list}`)} · `}${v.version.by} · ${timeText(v.version.time)}`)).join("")}</div>` : `<div class="empty">${t("dashboard.noChanges")}</div>`}</section>`).join("");
}
/** All changes of one entry. The line below its name can be replaced. */
function changeHtml(g, version, below) {
  const row = z => z.field === "+" ? `<span class="added">${t("changes.added")}</span>` : z.field === "-" ? `<span class="removed">${t("changes.deleted")}</span>`
    : z.field === "order" ? z.after.map(id => esc(version[z.list].find(x => x.id === id)?.name ?? "?")).join(" · ")
    : z.field === "conflict" ? `<span class="${z.after.decided ? "added" : "removed"}">${t(z.after.decided ? "conflict.solved" : "conflict.title")}</span> ${esc(fieldName(z.after.field))}: ${z.after.values.map(v => `${esc(inWords(z.after.field, v.value, version))} <span class="sub">(${signature(v)})</span>`).join(` ${t("conflict.or")} `)}${z.after.decided ? ` → <b>${esc(inWords(z.after.field, object[z.after.field], version))}</b>` : ""}`
    : z.field === "note" ? (z.after === null ? `${t("changes.noteDeleted")}: <s>${esc(RichText.plain(z.before, describe))}</s>` : `${t("changes.note")} <span class="added">${esc(RichText.plain(z.after, describe))}</span>`)
    : `${esc(fieldName(z.field))}: <s>${esc(inWords(z.field, z.before, version))}</s> → <b>${esc(inWords(z.field, z.after, version))}</b>`;
  const { list, id, object, field } = g[0], present = list === "tasks" && taskOf(id), number = object.number ?? data[list].find(x => x.id === id)?.number;
  const sub = below ? below : list === "tasks" ? inWords("project", object.project, version) : ["packages", "milestones"].includes(list) ? `${t(`entry.${list}`)} · ${inWords("project", object.project, version)}` : t(`entry.${list}`);
  return `<div><div>${present ? `<button class="title" data-do="open" data-id="${esc(id)}">${esc(labelOf(list, object))}</button>` : `<span class="title">${field === "order" ? t(`changes.order.${list}`) : esc(labelOf(list, object))}</span>`}<div class="sub">${field === "order" && list === "projects" ? "" : esc([number && Core.numberText(number), sub].filter(Boolean).join(" · "))}</div></div><div>${g.map(z => `<div>${row(z)}</div>`).join("")}</div></div>`;
}

/** Names for the filter. Without a project all of them, equal names from several projects only once. */
const packageNames = id => id ? packagesOf(id).map(p => p.name) : [...new Set(data.packages.filter(p => !isClosed("packages", p)).map(p => p.name))].sort((a, b) => a.localeCompare(b, LOCALE));
const baseField = (list, o, f, type = "text", extra = "") => `<input type="${type}" data-do="base" data-list="${list}" data-id="${esc(o.id)}" data-field="${f}" value="${esc(o[f])}" aria-label="${fieldName(f)}" ${extra}>`;
/** The meeting goes through the plan project by project, each with its backlog first and the tasks
    that still need a date last. */
function meetingHtml() {
  const all = activeTasks().map(withState).filter(x => ui.keep.has(x.a.id) || ui.edits.has(x.a.id) || (!finished(x.a) && (!x.dates.start || x.dates.start <= ui.next))).sort(byDate);
  const groups = activeProjects().map(p => [p, all.filter(x => x.a.project === p.id), milestonesOf(p.id).filter(m => m.date >= ui.meeting && m.date <= ui.next)]);
  const quiet = groups.filter(g => !g[1].length && !g[2].length).map(g => esc(g[0].name));
  const info = (p, rows) => {
    const late = rows.filter(x => x.dates.end && x.dates.end < ui.meeting && !finished(x.a)).length, undated = rows.filter(x => !x.dates.start && !finished(x.a)).length;
    return `${idButton(p)}${late ? `<span class="red">${t("meeting.backlog", { n: late })}</span>` : ""}${undated ? `<span class="sub">${t("meeting.undated", { n: undated })}</span>` : ""}<span class="push"></span>${p.keyDate ? `<span class="sub">${t("field.keyDate")} ${weekdayDate(p.keyDate)}</span>` : ""}`;
  };
  return data.meetings.filter(m => m.date === ui.meeting).map(m => `<section class="card appointment"><b>${esc(m.topic || t("view.meeting"))}</b> <span class="muted">${[m.time && clockTime(m.time), esc(m.place)].filter(Boolean).join(" · ")}</span>${m.agenda ? `<div class="agenda">${RichText.toHtml(m.agenda, describe)}</div>` : ""}</section>`).join("")
    + groups.filter(g => g[1].length || g[2].length).map(([p, rows, targets]) => block(p.name, rows, `${t("meeting.quiet")}.`, true, info(p, rows),
      targets.map(m => `<div class="target"><i>◆</i> <b>${esc(m.name)}</b> ${idButton(m)} <span class="sub">${weekdayDate(m.date)}</span></div>`).join(""))).join("")
    + (quiet.length ? `<p class="muted">${t("meeting.quiet")}: ${quiet.join(" · ")}</p>` : "");
}

function resultsHtml() {
  const f = ui.filter, words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
  const inState = x => f.state === "unfinished" ? !finished(x.a) : f.state === "undated" ? ["no_date", "no_key_date"].includes(x.state) : f.state === "soon" ? soon(x) : x.state === f.state;
  const searchText = a => [numberOf(a), a.title, packageName(a), RichText.plain(a.description, describe), projectOf(a.project)?.name, ...a.assignees.map(id => `${initials(id)} ${fullName(personOf(id))}`), ...a.notes.map(n => RichText.plain(n.text, describe))].join(" ").toLowerCase();
  const fits = x => (!f.project || x.a.project === f.project) && (!f.kind || x.a.kind === f.kind)
    && (!f.package || (f.package === NONE ? !packageName(x.a) : packageName(x.a) === f.package))
    && (!f.person || (f.person === "nobody" ? !x.a.assignees.length : x.a.assignees.includes(f.person)))
    && (!f.state || ui.keep.has(x.a.id) || inState(x))
    && words.every(w => searchText(x.a).includes(w));
  const results = activeTasks().map(withState).filter(x => ui.edits.has(x.a.id) || fits(x)).sort(byDate);
  const groups = activeProjects().map(p => [p, results.filter(x => x.a.project === p.id)]).filter(g => g[1].length);
  return groups.map(([p, rows]) => block(p.name, rows, "", false, idButton(p))).join("") || `<div class="card empty">${t("filter.noMatch")}</div>`;
}

function saveButton() {
  const open = unsaved(), b = $("#save");
  document.title = (open ? "• " : "") + TITLE;
  const text = open ? t("save") : t("saved");
  if (b.textContent !== text) b.textContent = text;      // replacing it while it is being clicked loses the click in Safari
  b.setAttribute("aria-disabled", !open || busy);
}
function header() {
  $("#header").hidden = false;
  $("#header").innerHTML = `<button class="brand" data-do="view" data-view="dashboard" title="${t("header.toDashboard")}">${LOGO}<span>${esc(ORGANISATION)}<br>Organiser</span></button>
    <div class="info"><div><span id="date"></span><b id="clock"></b><span class="week-no" id="week"></span></div>
      <button data-do="view" data-view="changes" title="${t("header.versionHint", { by: esc(loaded.version.by) })}">${t("header.version")} <b>${Core.stamp(loaded.version.time)}</b></button></div>
    <label class="search">${icon("search")}<input type="search" data-do="search" value="${esc(ui.filter.search)}" placeholder="${t("header.search")}" aria-label="${t("header.search")}"></label>
    <div class="actions"><select data-do="me" aria-label="${t("header.iAm")}">${option("", `${t("header.iAm")} …`, ui.me)}${personOptions(ui.me, data.people.filter(p => !p.everyone))}</select>
    <button class="with-icon" data-do="fetch">${icon("fetch")}${t("fetch.title")}</button>
    <button class="primary" id="save" data-do="save"></button></div>`;
  saveButton();
  clock();
  menu();
}
function menu() {
  const wide = (remember("menu") ?? (innerWidth >= 1500 ? "wide" : "slim")) === "wide", m = $("#menu");
  const item = (attributes, n, text, count) => `<button ${attributes} title="${wide ? "" : text}" aria-label="${text}">${icon(n)}<span>${text}</span>${count ? `<i class="count" title="${t(n === "dashboard" ? "conflict.title" : "menu.newVersions")}">${count}</i>` : ""}</button>`;
  const page = (k, count) => item(`data-do="view" data-view="${k}"${ui.view === k ? ' aria-current="page"' : ""}`, k, t(`view.${k}`), count);
  m.hidden = false;
  m.setAttribute("aria-label", t("menu.pages"));
  m.classList.toggle("wide", wide);
  m.innerHTML = item(`data-do="menu" aria-expanded="${wide}"`, "menu", wide ? t("menu.close") : t("menu.open"))
    + VIEWS.map(k => page(k, k === "changes" ? ui.fresh.size : k === "dashboard" && Core.openConflicts(data).filter(mayDecide).length)).join("")
    + `<span class="spacer"></span>${page("help")}<div class="program" title="${t("menu.version")}"><span>Organiser </span>${esc(PROGRAM)}</div>`;
}

/** Describes a control so that it can be found again after redrawing. */
function address(el) {
  if (!el?.dataset?.do) return null;
  const d = ["do", "id", "field", "list", "no"].filter(k => el.dataset[k] !== undefined).map(k => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join("");
  return `#${el.closest("#detail") ? "detail" : "content"} ${el.localName}${d}${el.type === "checkbox" ? `[value="${CSS.escape(el.value)}"]` : ""}`;
}
function draw() {
  const active = document.activeElement, place = active?.closest("#content, #detail") && address(active), text = active?.matches("input:not([type=checkbox]), textarea") ? active.value : null;
  keepTexts();
  const editor = active?.matches(".editor") ? active : null, s = editor && getSelection(), caret = s?.anchorNode && [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset];
  const choosing = !$("#choices").hidden;         // some browsers report a lost focus below, which closes the choices
  const inDate = active?.matches("#detail input[type=date]");      // otherwise typing a date would be interrupted
  const plan = $(".plan"), left = plan?.scrollLeft, top = plan?.scrollTop, height = $("#content").scrollTop;
  $("#content").innerHTML = view[ui.view]();
  document.querySelectorAll("#content .read-only").forEach(readOnly);
  $("#content").scrollTop = height;
  if ($(".plan")) { if (plan) { $(".plan").scrollLeft = left; $(".plan").scrollTop = top; } else toToday(); }
  const search = $("#header [data-do=search]");
  if (search.value !== ui.filter.search) search.value = ui.filter.search;
  if (inDate) return showPending();
  detail();
  const again = place && $(place);
  if (!again) return;
  if (editor) {                                   // somebody is writing: keep the text and the cursor
    again.replaceWith(editor);
    editor.focus({ preventScroll: true });
    showTools();
    if (caret && editor.contains(caret[0]) && editor.contains(caret[2])) {
      const within = (node, at) => Math.min(at, node.nodeType === 3 ? node.length : node.childNodes.length);      // the browser may have tidied up the text meanwhile
      getSelection().setBaseAndExtent(caret[0], within(caret[0], caret[1]), caret[2], within(caret[2], caret[3]));
    }
    if (choosing) showChoices();
    return;
  }
  again.focus({ preventScroll: true });
  if (text !== null && again.value !== text) { again.value = text; if (again.matches("textarea")) fit(again); }
}
/** Empties the content first, so that scroll positions are not kept. */
function drawAfresh() { keepTexts(); $("#content").innerHTML = ""; draw(); }
function clock() {
  if (!$("#clock")) return;
  const d = new Date(), set = (where, text) => { if ($(where).textContent !== text) $(where).textContent = text; };
  set("#date", d.toLocaleDateString(LOCALE, { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }));
  set("#clock", d.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" }));
  set("#week", t("header.week", { week: Core.week(Core.today()) }));
}
function toToday() { const p = $(".plan"); if (p) p.scrollLeft = $(".today").dataset.x - (p.clientWidth - 460) / 4; }

// ------------------------------------------------------------ Editing a task
/** Dates of a recurring task in words, or what is missing to calculate them. */
function calculated(a) {
  const d = Core.schedule(a, projectOf(a.project));
  if (!d.start) return stateName(a.startWeeks == null ? "no_date" : "no_key_date");
  const first = Core.week(d.start), last = Core.week(d.end);
  return `${weekdayDate(d.start)} – ${weekdayDate(d.end)}<br>${t("header.week", { week: first === last ? first : `${first}–${last}` })}`;
}
/** Recalculates the dates while the user is still typing. The task itself changes when the field is left. */
function previewDates() {
  const target = $("#calculated"), value = f => $(`#detail [data-field=${f}]`).value, weeks = f => value(f) === "" ? null : Number(value(f)), day = value("ownKeyDate");
  if (day && day < "2000") return;          // year not typed completely yet
  target.innerHTML = calculated({ ...edited(taskOf(ui.open)), startWeeks: weeks("startWeeks"), durationWeeks: weeks("durationWeeks"), ownKeyDate: day || null });
}
function detail() {
  keepTexts();
  const task = ui.open && taskOf(ui.open), panel = $("#detail");
  panel.hidden = !task;
  if (!task) { ui.open = null; return showPending(); }
  const a = edited(task);
  const { dates, state } = withState(a), project = projectOf(a.project), packages = packagesOf(a.project);
  const input = (f, type = "text", extra = "", label = fieldName(f)) => `<label class="field"><span>${label}</span><input type="${type}" data-do="field" data-field="${f}" value="${esc(a[f])}" ${extra}></label>`;
  const large = f => `<label class="field"><span>${fieldName(f)}</span><textarea data-do="field" data-field="${f}" rows="2">${esc(a[f])}</textarea></label>`;
  const top = panel.dataset.id === a.id ? panel.scrollTop : 0;
  panel.dataset.id = a.id;
  panel.setAttribute("aria-label", t("task.edit"));
  panel.innerHTML = `<div class="row">${stateHtml(state)}${idButton(a)}<span class="small muted">${period(dates)}</span><span class="push"></span><button data-do="close">${t("close")}</button></div>
    ${project?.closed ? `<p class="closed-note">${t("closed.task", { name: esc(project.name), date: longDate(project.closed) })}</p>` : ""}
    ${conflictsHtml(conflictsOf("tasks", a.id), true)}
    ${large("title")}
    <div class="field"><span>${t("field.description")}</span>${richHtml("tasks", a, "description")}</div>
    <label class="field"><span>${t("field.status")}</span>${statusSelect(a)}</label>
    <label class="field"><span>${t("field.project")}</span><select data-do="field" data-field="project">${projectOptions(a.project)}</select></label>
    <label class="field"><span>${t("field.package")}</span><select data-do="field" data-field="package">${option("", packages.length ? t("task.noPackage") : t("task.noPackageYet"), packageName(a) ? a.package : "")}${packages.map(p => option(p.id, p.name, a.package)).join("")}</select></label>
    <div class="field"><span>${t("field.assignees")}</span><div class="people">${data.people.map(p => `<label title="${esc(fullName(p))}"><input type="checkbox" data-do="assignee" data-id="${a.id}" value="${p.id}"${a.assignees.includes(p.id) ? " checked" : ""}>${esc(p.initials)}</label>`).join("")}</div></div>
    <label class="field"><span>${t("field.kind")}</span><select data-do="field" data-field="kind">${option("recurring", t("task.recurring"), a.kind)}${option("one_off", t("task.oneOff"), a.kind)}</select></label>
    ${a.kind === "one_off" ? `<div class="pair">${input("start", "date")}${input("end", "date")}</div>`
      : `<div class="pair">${input("startWeeks", "number", `step="1" placeholder="${t("task.startWeeksExample")}"`)}${input("durationWeeks", "number", 'step="1" min="1"')}</div>${input("ownKeyDate", "date", "", t("task.ownKeyDate"))}
      <div class="pair result"><div><span>${t("task.projectKeyDate")}</span><b>${weekdayDate(project?.keyDate) || t("task.missing")}</b></div><div><span>${t("task.calculated")}</span><b id="calculated" aria-live="polite">${calculated(a)}</b></div></div>`}
    ${a.dateSource ? `<p class="small muted" style="margin-top:12px">${t("field.dateSource")}: ${esc(a.dateSource)}</p>` : ""}
    <div class="field"><span>${t("note.title")}</span>${a.notes.map(n => `<div class="entry">${RichText.toHtml(n.text, describe)}<div class="small muted">${esc(n.by)} ${timeText(n.time)} <button class="link small" data-do="deleteNote" data-note="${n.id}">${t("delete")}</button></div></div>`).join("")}
      ${richHtml("tasks", a, "note", t("note.new"))}</div>
    ${mentionsHtml(task)}
    <div class="bottom-actions"><button class="danger" data-do="deleteTask">${t("task.delete")}</button></div>
    ${pendingBox(a.id)}`;
  showPending();
  panel.classList.toggle("read-only", !!project?.closed);
  if (project?.closed) readOnly(panel);
  panel.querySelectorAll("textarea").forEach(fit);
  panel.scrollTop = top;
}

// Changes only count once they are confirmed, so that nothing is changed by accident. Until then they are kept in
// ui.edits (task -> changed fields) and, for the pages with projects, people and meetings, in ui.pageEdits
// ("list:id" -> changed fields, "list:" -> order). Notes are not part of this, they have a button of their own.
const KIND_FIELDS = { one_off: ["start", "end"], recurring: ["startWeeks", "durationWeeks", "ownKeyDate", "dateSource"] };
function edit(id, values, edits = ui.edits, original = taskOf(id)) {
  const changes = { ...edits.get(id), ...values };
  for (const f in changes) if (Core.same(changes[f], original[f])) delete changes[f];      // back to what it was
  if (Object.keys(changes).length) edits.set(id, changes); else edits.delete(id);
  saveButton(); showPending();
}
const editEntry = (list, id, values) => edit(`${list}:${id}`, values, ui.pageEdits, data[list].find(x => x.id === id));
const editOrder = (list, order) => edit(`${list}:`, { order }, ui.pageEdits, { order: data[list].map(x => x.id) });
/** Entries in the order that is not confirmed yet. New ones are last. */
function arranged(list) {
  const order = ui.pageEdits.get(`${list}:`)?.order, place = o => order.includes(o.id) ? order.indexOf(o.id) : order.length;
  return order ? [...data[list]].sort((a, b) => place(a) - place(b)) : data[list];
}
/** Entries of a list with the changes that are not confirmed yet. */
const shownEntries = list => arranged(list).map(o => ({ ...o, ...ui.pageEdits.get(`${list}:${o.id}`) }));
const pendingBox = id => `<div class="pending" data-id="${esc(id)}" role="group" aria-label="${t("pending.title")}" hidden></div>`;
const PAGE_BOX = `<div class="pending" data-page="true" role="group" aria-label="${t("pending.title")}" hidden></div>`;
function pendingRows(a, changes) {
  return Object.keys(changes).map(f => {
    if (["description", "remark", "agenda"].includes(f)) return `<div>${fieldName(f)}: <b>${t("pending.rewritten")}</b></div>`;
    const [before, after] = [a[f], changes[f]].map(w => inWords(f, w));
    return before === after ? "" : `<div>${esc(fieldName(f))}: <s>${esc(before)}</s> → <b>${esc(after)}</b></div>`;
  }).join("");
}
const entryRows = (name, sub, rows) => `<div class="pending-entry"><b>${esc(name)}</b> <span class="sub">${esc(sub)}</span>${rows}</div>`;
const taskRows = id => entryRows(taskOf(id).title, numberOf(taskOf(id)), pendingRows(taskOf(id), ui.edits.get(id)));
/** Unconfirmed changes of projects, people and meetings, entry by entry. */
function pageRows() {
  return [...ui.pageEdits].map(([key, changes]) => {
    const [list, id] = splitReference(key), o = data[list].find(x => x.id === id);
    if (o) return entryRows(labelOf(list, o), [o.number && numberOf(o), t(`entry.${list}`)].filter(Boolean).join(" · "), pendingRows(o, changes));
    const names = all => all.map(x => x.name).join(" · "), now = arranged(list);
    if (list === "projects") return `<div class="pending-entry">${t("changes.order.projects")}: <b>${esc(names(now.filter(p => !p.closed)))}</b></div>`;
    return data.projects.map(p => [p, names(packagesOf(p.id)), names(now.filter(k => k.project === p.id))]).filter(([, before, after]) => before !== after)
      .map(([p, , after]) => `<div class="pending-entry">${t("changes.order.packages")} (${esc(p.name)}): <b>${esc(after)}</b></div>`).join("");
  }).join("");
}
/** Fills the boxes that ask for confirmation. An unchanged box is left alone, otherwise a click on its button would be lost. */
function showPending() {
  document.querySelectorAll(".pending").forEach(box => {
    const { id, page } = box.dataset, which = page ? `data-page="true"` : `data-id="${esc(id)}"`;
    const html = (page ? ui.pageEdits.size : ui.edits.has(id)) ? `<div class="pending-rows"><span class="sub">${t("pending.title")}</span>${page ? pageRows() : pendingRows(taskOf(id), ui.edits.get(id))}</div>
      <div class="pending-buttons"><button type="button" data-do="discardEdit" ${which}>${t("draft.discard")}</button><button type="button" class="primary" data-do="applyEdit" ${which}>${t("apply")}</button></div>` : "";
    if ((box.shownHtml || "") === html) return;
    box.shownHtml = html; box.innerHTML = html; box.hidden = !html;
    const field = document.activeElement, area = box.closest("#content, #detail");
    if (!html || box.closest(".task") || !area.contains(field)) return;
    const covered = field.getBoundingClientRect().bottom - box.getBoundingClientRect().top;
    if (covered > 0) area.scrollTop += covered + 12;      // the box must not hide what is being typed
  });
}
/** Fields of a task that depend on each other. */
function makeValid(a) {
  a.title ||= t("task.untitled");
  for (const f of KIND_FIELDS[a.kind]) a[f] ??= null;
  if (a.package && data.packages.some(k => k.id === a.package && k.project !== a.project)) a.package = "";
}
/** Takes over or discards the changes of these tasks and, if wanted, of the page. */
function finishEdits(ids, take, page = false) {
  document.activeElement?.blur();                 // what was typed last belongs to it
  if (page) {
    for (const [key, changes] of take ? ui.pageEdits : []) {
      const [list, id] = splitReference(key);
      if (id) Object.assign(data[list].find(x => x.id === id), allowed(list, id, changes)); else data[list] = arranged(list);
    }
    ui.pageEdits.clear();
  }
  for (const id of ids) {
    const changes = ui.edits.get(id), a = taskOf(id);
    ui.edits.delete(id);
    if (!take || !changes) continue;
    Object.assign(a, allowed("tasks", id, changes));
    makeValid(a);
    ui.keep.add(id);
  }
  changed(false); draw();
}
/** Asks about changes that are not confirmed yet. Returns false if the user wants to continue editing. */
async function settled(ids = [...ui.edits.keys()], page = true) {
  const open = ids.filter(id => ui.edits.has(id));
  page &&= ui.pageEdits.size > 0;
  if (!open.length && !page) return true;
  const answer = await ask(`<h2>${t("pending.question")}</h2><div class="pending-list">${open.map(taskRows).join("")}${page ? pageRows() : ""}</div>`,
    [["", t("pending.continue")], ["discard", t("draft.discard")], ["apply", t("apply"), "primary"]]);
  if (answer) finishEdits(open, answer === "apply", page);
  return !!answer;
}

/** Finished projects are only for looking things up: takes away everything that changes something. */
function readOnly(root) {
  const keep = ["open", "close", "reference", "copyId", "packages", "packageTasks", "reopen"], within = s => [...root.querySelectorAll(s)].filter(e => !e.closest(".conflicts"));
  within(".rich").forEach(r => { if (r.querySelector("[data-field=note]")) r.remove(); });
  within("input, select, textarea").forEach(e => { e.disabled = true; });
  within("button[data-do]").forEach(b => { if (!keep.includes(b.dataset.do)) b.remove(); });
  within(".editor").forEach(e => { e.contentEditable = "false"; });
  within("details.who").forEach(d => { d.inert = true; });
}

// ------------------------------------------------------------ Conflicts: two people changed the same field
const conflictsOf = (list, id) => Core.openConflicts(data).filter(c => c.list === list && (!id || c.entry === id));
/** People responsible for the project of an entry. Without any, everybody may decide. */
function deciders({ list, entry }) {
  const o = data[list].find(x => x.id === entry), project = list === "projects" ? o : projectOf(o?.project);
  return (project?.owners || []).filter(personOf);
}
function mayDecide(c) { const l = deciders(c); return !!ui.me && (!l.length || l.includes(ui.me) || l.includes(everyoneId())); }
const decidersText = c => deciders(c).map(initials).join(", ") || t("conflict.everyone");
const signature = v => [esc(v.by || t("conflict.someone")), timeText(v.time)].filter(Boolean).join(", ");
/** One card per entry. Whoever may not decide sees the values and who will. */
function conflictsHtml(conflicts, open = false) {
  const entries = new Map();
  for (const c of conflicts) { const k = `${c.list}:${c.entry}`; entries.set(k, [...(entries.get(k) || []), c]); }
  if (!entries.size) return "";
  return `<section class="card conflicts"><h2>${t("conflict.title")}</h2><p class="muted small">${t("conflict.text")}</p>${[...entries].map(([key, own]) => {
    const { list } = own[0], o = Core.entryOf(data, own[0]), may = own.every(mayDecide);
    const choice = (c, value, i, note) => may ? `<label><input type="radio" name="${esc(c.id)}" data-do="conflict" data-id="${esc(c.id)}" data-no="${i}"${ui.choices.get(c.id) === i ? " checked" : ""}><span>${esc(inWords(c.field, value))} <span class="sub">${note}</span></span></label>` : `<div>${esc(inWords(c.field, value))} <span class="sub">${note}</span></div>`;
    return `<div class="conflict">${open ? "" : `<button class="title" data-do="reference" data-reference="${esc(key)}">${esc(labelOf(list, o))}</button> <span class="sub">${[o.number && numberOf(o), t(`entry.${list}`), !["projects", "people", "meetings"].includes(list) && esc(projectOf(o.project)?.name)].filter(Boolean).join(" · ")}</span>`}
      ${own.map(c => `<div class="conflict-field" role="radiogroup" aria-label="${esc(fieldName(c.field))}"><b>${esc(fieldName(c.field))}</b>${c.values.map((v, i) => choice(c, v.value, i, signature(v))).join("")}${choice(c, c.before, -1, t("conflict.before"))}</div>`).join("")}
      ${may ? `<div class="pending-buttons"><button type="button" class="primary" data-do="decide" data-id="${esc(key)}">${t("apply")}</button></div>` : `<p class="sub">${t("conflict.waiting", { names: esc(decidersText(own[0])) })}</p>`}</div>`;
  }).join("")}</section>`;
}
/** A conflict is over once the field has another value or its entry is gone. */
function closeConflicts() {
  data.conflicts = data.conflicts.filter(c => Core.entryOf(data, c));
  for (const c of Core.openConflicts(data)) if (!Core.same(Core.entryOf(data, c)[c.field], c.before)) decided(c);
}
function decided(c) { c.decided = { by: myInitials(), time: new Date().toISOString() }; ui.choices.delete(c.id); }
/** Leaves out changes of fields that somebody else has to decide about. */
function allowed(list, id, changes) {
  const locked = conflictsOf(list, id).filter(c => c.field in changes && !mayDecide(c));
  if (locked.length) toast(t("conflict.locked", { field: fieldName(locked[0].field), names: decidersText(locked[0]) }), 7000);
  return Object.fromEntries(Object.entries(changes).filter(([f]) => !locked.some(c => c.field === f)));
}

/** Makes a text field as high as its content. */
function fit(field) {
  field.style.height = "auto";
  field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`;
}
/** Which descriptions, notes and agendas refer to this task? Shows what depends on it. */
function mentionsHtml(a) {
  const refers = (...texts) => texts.some(text => RichText.refersTo(text, "tasks", a.id));
  const row = (list, o, state, text) => `<button data-do="reference" data-reference="${esc(`${list}:${o.id}`)}">${state}<span><b>${esc(labelOf(list, o))}</b><span class="sub">${text}</span></span></button>`;
  const rows = [
    ...data.tasks.filter(x => x !== a && refers(x.description, ...x.notes.map(n => n.text))).map(withState).sort(byDate)
      .map(({ a: x, dates, state }) => row("tasks", x, stateHtml(state), [numberOf(x), esc(projectOf(x.project)?.name), dates.start && period(dates)].filter(Boolean).join(" · "))),
    ...data.projects.filter(p => refers(p.remark)).map(p => row("projects", p, "", `${numberOf(p)} · ${t("entry.projects")}`)),
    ...meetings().filter(m => refers(m.agenda)).map(m => row("meetings", m, "", t("entry.meetings")))];
  return rows.length ? `<div class="field mentions"><span>${t("task.mentionedIn")}</span>${rows.join("")}</div>` : "";
}
/** Name and explanation of an entry for references in a description. Null if it does not exist any more. */
function describe(list, id) {
  const o = data[list].find(x => x.id === id);
  if (!o) return null;
  const project = list === "projects" ? null : projectOf(o.project);
  if (list === "people") return { name: labelOf(list, o), hint: [t("entry.people"), o.initials, o.role].filter(Boolean).join(" · ") };
  return { name: `${numberOf(o)} - ${labelOf(list, o)}`, hint: [t(`entry.${list}`), project?.name, list === "tasks" && stateName(withState(o).state), list === "milestones" && longDate(o.date)].filter(Boolean).join(" · ") };
}
/** "@" and what follows it up to the cursor: { node, start, end, words }, otherwise null. */
function wanted() {
  const s = getSelection(), node = s.anchorNode, end = s.anchorOffset;
  if (!s.isCollapsed || node?.nodeType !== 3 || !editorOf(node)) return null;
  const match = node.textContent.slice(0, end).match(/(?:^|\s)@((?:[^\s@][^@]{0,40})?)$/);
  return match && { node, start: end - match[1].length - 1, end, words: match[1].toLowerCase().split(/\s+/).filter(Boolean) };
}
/** Offers the entries that fit: people whose name starts like that, then those of the same project. */
function showChoices() {
  const box = $("#choices"), w = wanted();
  if (!w || ui.noChoices) { box.hidden = true; return; }
  const field = editorOf(w.node), own = data[field.dataset.list].find(x => x.id === field.dataset.id), home = own.project || own.id;
  box.setAttribute("aria-label", t("reference.choose"));
  const all = ["tasks", "packages", "milestones", "projects", "people"].flatMap(list => data[list].filter(o => o !== own && !isClosed(list, o)).map(o => {
    const d = describe(list, o.id), name = d.name.toLowerCase(), text = `${name} ${d.hint.toLowerCase()}`;
    return w.words.every(x => text.includes(x)) && { list, id: o.id, ...d, rank: (o.project || o.id) === home ? 0 : 1, first: list === "people" && w.words.length && w.words.every(x => [o.initials, ...d.name.split(/[\s-]+/)].some(n => n.toLowerCase().startsWith(x))) ? -1 : w.words.every(x => name.includes(x)) ? 0 : 1 };
  })).filter(Boolean).sort((a, b) => a.first - b.first || a.rank - b.rank).slice(0, 8);
  box.innerHTML = all.map((x, i) => `<button type="button" tabindex="-1" role="option" aria-selected="${!i}" data-do="choose" data-reference="${esc(`${x.list}:${x.id}`)}">${esc(x.name)}<span class="sub">${esc(x.hint)}</span></button>`).join("")
    || `<div class="sub">${t("filter.noMatch")}</div>`;
  box.hidden = false;
  placeChoices();
}
/** Puts the choices next to the "@" they belong to. */
function placeChoices() {
  const box = $("#choices"), w = wanted();
  if (box.hidden || !w) return;
  const range = document.createRange();
  range.setStart(w.node, w.start); range.setEnd(w.node, w.end);
  const at = range.getBoundingClientRect(), left = Math.min(at.left, innerWidth - box.offsetWidth - 12);
  Object.assign(box.style, { left: `${left}px`, top: `${at.bottom + box.offsetHeight + 4 > innerHeight ? Math.max(0, Math.min(at.top, innerHeight) - box.offsetHeight - 4) : Math.max(0, at.bottom + 4)}px` });
}
/** Keys while the choices are shown. Returns whether the key was used. */
function choicesKey(key) {
  const buttons = [...document.querySelectorAll("#choices button")], i = buttons.findIndex(b => b.getAttribute("aria-selected") === "true");
  if (key === "Escape") { ui.noChoices = true; $("#choices").hidden = true; return true; }
  if (!buttons.length) return false;
  if (key === "Enter" || key === "Tab") { onClick.choose(buttons[i]); return true; }
  if (key !== "ArrowDown" && key !== "ArrowUp") return false;
  const next = buttons[(i + (key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length];
  buttons.forEach(b => b.setAttribute("aria-selected", b === next));
  next.scrollIntoView({ block: "nearest" });
  return true;
}
/** List and ID. An ID may contain any character, also a colon. */
const splitReference = text => { const i = text.indexOf(":"); return [text.slice(0, i), text.slice(i + 1)]; };
/** Field for formatted text. Its tools are its first line, but only while writing (class "writing"). A new note stays in ui.drafts until it is added. */
function richHtml(list, o, field, placeholder = "", { label = placeholder || fieldName(field), more = "" } = {}) {
  const text = field === "note" ? ui.drafts.get(o.id) : o[field];
  return `<div class="rich ${more}${field === "note" && text ? " unfinished" : ""}"><div class="tools" role="toolbar" aria-label="${t("task.format")}">${FORMATS.map(([command, k]) =>
      `<button type="button" tabindex="-1" data-do="format" data-command="${command}" title="${t(`format.${k}`)}" aria-label="${t(`format.${k}`)}">${icon(k)}</button>`).join("")}</div>
    <div class="editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${label}" data-placeholder="${placeholder}" data-do="rich" data-list="${list}" data-id="${esc(o.id)}" data-field="${field}">${RichText.toHtml(text, describe)}</div>
    ${field === "note" ? `<div class="confirm"><button type="button" class="primary" data-do="addNote">${t("note.add")}</button></div>` : ""}</div>`;
}
/** Shows the tools of the field that is being written in. This moves what is below, so it waits until the mouse button is
    released. Otherwise the click would end up somewhere else. */
function showTools() {
  if (pressed) return setTimeout(showTools, 30);
  const active = editorOf(document.activeElement)?.parentElement;
  document.querySelectorAll(".rich.writing").forEach(r => { if (r !== active) r.classList.remove("writing"); });
  active?.classList.add("writing");
}
const editorOf = node => (node?.nodeType === 1 ? node : node?.parentElement)?.closest(".editor") || null;
/** Takes over what was written. Called when the field is left and before it is redrawn. */
function keepText(field) {
  const { list, id, field: f } = field.dataset, o = data && field.savedText !== undefined && data[list].find(x => x.id === id);
  if (!o) return;
  const text = RichText.toText(field);
  if (text === field.savedText) return;          // only looked at, not changed
  field.savedText = text;
  if (f === "note") {
    if (text) ui.drafts.set(id, text); else ui.drafts.delete(id);
    field.parentElement.classList.toggle("unfinished", !!text);
    return saveButton();
  }
  if (list === "tasks") edit(id, { [f]: text }); else editEntry(list, id, { [f]: text });
}
const keepTexts = () => document.querySelectorAll(".editor").forEach(keepText);
/** Adds the notes that were written but not confirmed, so that saving loses nothing. */
function addDrafts() {
  for (const [id, text] of ui.drafts) taskOf(id)?.notes.push({ id: Core.newId(), time: new Date().toISOString(), by: myInitials(), text });
  ui.drafts.clear();
}
const unsaved = () => modified() || ui.edits.size + ui.pageEdits.size > 0 || [...ui.drafts.keys()].some(taskOf);
/** "- " or "1. " at the start of a line begins a list. */
function beginList() {
  const s = getSelection(), node = s.anchorNode, at = s.anchorOffset;
  if (!s.isCollapsed || node?.nodeType !== 3 || node.parentElement.closest("li") || (node.previousSibling && node.previousSibling.nodeName !== "BR")) return;
  const [mark, number] = node.textContent.slice(0, at).match(/^(?:[-*•]|(1)\.)\s$/) || [];
  if (!mark) return;
  s.setBaseAndExtent(node, 0, node, at);
  document.execCommand("delete");
  document.execCommand(number ? "insertOrderedList" : "insertUnorderedList");
}
/** The button does the same as typing "@". */
function beginReference() {
  const s = getSelection(), before = s.anchorNode?.nodeType === 3 ? s.anchorNode.textContent.slice(0, s.anchorOffset) : "";
  ui.noChoices = false;
  document.execCommand("insertText", false, !before || /\s$/.test(before) ? "@" : " @");
  showChoices();
}
function showFormats() {
  const field = editorOf(document.activeElement);
  field?.parentElement.querySelectorAll("[data-command]").forEach(b => b.setAttribute("aria-pressed", document.queryCommandState(b.dataset.command)));
}

// ------------------------------------------------------------ Dialogues and messages
function toast(text, ms = 3500) {
  $("#toast").textContent = text;
  $("#toast").classList.add("shown");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $("#toast").classList.remove("shown"), ms);
}
/** Shows a dialogue and returns the value of the pressed button ("" if cancelled). */
function ask(html, buttons) {
  const d = $("#dialog");
  d.returnValue = "";
  d.innerHTML = `<form method="dialog">${html}<div class="footer">${buttons.map(([value, text, style]) => `<button value="${esc(value)}" class="${style || ""}">${text}</button>`).join("")}</div></form>`;
  d.showModal();
  return new Promise(ok => d.addEventListener("close", () => ok(d.returnValue), { once: true }));
}
const confirmed = async (title, text, action, style = "primary") => await ask(`<h2>${title}</h2>${text ? `<p>${text}</p>` : ""}`, [["", t("cancel")], ["yes", action, style]]) === "yes";

// ------------------------------------------------------------ Loading and saving
/** A version as it is shown: every entry has a number. */
const completed = (version, known) => { Core.complete(version, known); return version; };
/** Merges another version with the user's own. */
function combine(mine, theirs, all) {
  const { data: merged, renumbered } = Core.merge(Core.commonAncestor(mine, theirs, all), mine, theirs, { versions: all, me: { by: myInitials(), time: new Date().toISOString() } });
  return { merged, renumbered: renumbered.map(({ entry, before }) => t("result.renumbered", { before: Core.numberText(before), name: entry.title || entry.name, after: numberOf(entry) })) };
}
/** Adds versions to the list, each only once and only from the same plan. */
function keepVersions(...added) {
  const all = new Map([...versions, ...added].filter(v => Core.related(v, loaded)).map(v => [v.version.id, v]));
  versions = [...all.values()].sort((a, b) => a.version.time < b.version.time ? 1 : -1);
}
/** Restores the version remembered in this browser. */
async function fromBrowser() {
  const version = recall("version"), draft = recall("draft");
  if (!version && !draft) return;
  loaded = completed(Core.check(version || draft.loaded));
  data = Core.copy(loaded);
  if (!draft) return;
  if (await ask(`<h2>${t("draft.title")}</h2><p>${t("draft.text")}</p>`, [["no", t("draft.discard")], ["yes", t("apply"), "primary"]]) === "no") remember("draft", null);
  else { loaded = completed(Core.check(draft.loaded)); data = completed(Core.check(draft.data), loaded); }
}
/** Takes in fetched versions. The user's own changes and parallel versions are merged. */
async function takeIn(fetched) {
  const tips = Core.tips(fetched).sort((a, b) => a.version.time < b.version.time ? 1 : -1);
  if (data && !Core.related(data, tips[0])) {
    if (!await confirmed(t("otherPlan.title"), t("otherPlan.text") + (modified() ? ` ${t("otherPlan.unsaved")}` : ""), t("open"))) return t("result.nothing");
    data = loaded = null;
    versions = []; ui.fresh.clear();
    remember("draft", null); remember("upload", null);
  }
  const before = data && loaded.version.id, all = loaded ? [...fetched, loaded] : fetched;
  if (!data) { loaded = completed(tips[0]); data = Core.copy(loaded); }
  const known = before && Core.copy(data);
  const renumbered = [];
  let parallel = false, foreign = 0;
  for (const v of tips) {
    if (Core.contains(data, v.version.id)) continue;
    if (!Core.related(data, v)) { foreign++; continue; }
    const follows = Core.contains(v, loaded.version.id);
    if (follows && !modified()) { loaded = completed(v); data = Core.copy(v); continue; }
    const result = combine(data, v, all);
    data = result.merged;
    renumbered.push(...result.renumbered);
    if (follows) loaded = completed(v); else parallel = true;
  }
  const earlier = new Set(versions.map(v => v.version.id));
  keepVersions(...all);
  const fresh = known ? versions.filter(v => !Core.contains(known, v.version.id) && !earlier.has(v.version.id)) : [];
  if (fresh.length) ui.fresh = new Set(fresh.map(v => v.version.id));
  const pending = recall("upload");
  if (pending) remember("upload", fetched.some(v => Core.contains(v, pending.id)) ? null : JSON.stringify({ ...pending, finished: false }));   // also if "uploaded" was not true
  if (ui.open && !taskOf(ui.open)) ui.open = null;
  if (foreign) return t("result.foreign", { n: foreign });
  const conflicts = Core.openConflicts(data).filter(c => !known?.conflicts.some(x => x.id === c.id)).length;
  if (renumbered.length || (parallel && modified())) return [t("result.merged"), conflicts && t("result.conflicts", { n: conflicts }), ...renumbered].filter(Boolean).join(" ");
  return before === loaded.version.id ? t("result.noNewer") : t("result.loaded", { stamp: Core.stamp(loaded.version.time), by: loaded.version.by }) + (fresh.length ? ` ${t("result.seeChanges")}` : "");
}
function showAll() {
  keepVersions(loaded);
  remember("version", JSON.stringify(loaded));
  if (!personOf(ui.me)) ui.me = "";
  if (!ui.meeting) setMeeting();
  header(); changed(false); draw(); uploadNotice();
}
async function filesChosen(pending) {
  if (busy) return;
  busy = true;
  const d = $("#dialog");
  if (d.open) await new Promise(ok => { d.addEventListener("close", ok, { once: true }); d.close(""); });
  if (!await settled()) { busy = false; return; }
  try {
    const { versions: fetched, skipped } = await Files.read(await pending);
    if (!data) await fromBrowser();
    const text = await takeIn(fetched);
    const alone = new Set(fetched.map(v => v.version.id)).size === 1 && fetched[0].version.ancestors.length;
    toast([text, alone && t("result.single"), skipped.length && t("error.unreadable", { names: skipped.join(", ") })].filter(Boolean).join(" "), 7000);
  } catch (e) {
    const text = e.newerProgram ? t("error.newerProgram") : e.message;
    if (data) toast(text, 9000); else startPage(text);
  }
  finally { busy = false; if (data) showAll(); }
  if (data && !ui.asked) { ui.asked = true; await askName(); }
}
/** After opening: who is working with the Organiser? The name chosen last is preselected. */
async function askName() {
  const people = data.people.filter(p => !p.everyone);
  if (!people.length) return;
  const id = await ask(`<h2>${t("name.title")}</h2><p>${t("name.text")}</p>
    <div class="names">${people.map(p => `<button value="${esc(p.id)}" class="${p.id === ui.me ? "primary" : ""}"${p.id === ui.me ? " autofocus" : ""}><b>${esc(fullName(p))}</b><span class="small muted">${esc(p.initials)}${p.role ? " · " + esc(p.role) : ""}</span></button>`).join("")}</div>`,
    [["", t("name.viewOnly"), "link"]]);
  if (id && personOf(id)) onChange.me({ value: id });
  else if (!ui.me) toast(t("name.forSaving"));
}
async function save() {
  if (busy || $("#dialog").open || !unsaved()) return;
  if (!ui.me) { toast(t("name.first")); $("#header select").focus(); return; }
  if (!await settled() || !unsaved()) return;
  addDrafts();
  const now = new Date(), result = Core.copy(data);
  result.version = { id: Core.newId(), time: now.toISOString(), by: myInitials(), ancestors: [...new Set([...data.version.ancestors, data.version.id])] };
  const name = Core.fileName(now);
  Files.download(result, name);
  loaded = result;
  data = Core.copy(result);
  remember("upload", JSON.stringify({ id: result.version.id, name }));
  ui.keep.clear();
  showAll();
  await onClick.upload();
}
function uploadNotice() {
  const pending = recall("upload"), show = pending && !pending.finished;
  $("#notice").hidden = !show;
  $("#notice").innerHTML = show ? `${t("upload.pending")}: <b>${esc(pending.name)}</b> <button class="link" data-do="upload">${t("upload.button")}</button>` : "";
}
const fetchSteps = () => `<ol class="steps">
    <li><span>${t("fetch.download")}</span></li>
    <li><div class="drop"><button type="button" class="btn primary" data-do="folder">${t("fetch.choose")}</button><span class="muted">${t("fetch.drop")}</span></div>
    <span class="small muted">${t("fetch.consent")}</span></li></ol>`;
function startPage(error) {
  $("#content").innerHTML = `<section class="card start">${LOGO}<h1>${esc(TITLE)}</h1>
    ${error ? `<p style="color:var(--red)" role="alert">${esc(error)}</p>` : ""}${fetchSteps()}
    <p class="small muted program">Organiser ${esc(PROGRAM)}</p></section>`;
}

// ------------------------------------------------------------ Actions
const remove = (list, id) => { data[list] = data[list].filter(x => x.id !== id); };
const toggle = (set, id) => { if (!set.delete(id)) set.add(id); };
/** Carries out an action. Whoever leaves a task or a page has to decide about its changes first. */
const LEAVING = ["view", "filterTasks", "prepare", "reference", "fetch", "newTask", "restart", "restore", "deleteBase", "closeProject", "reopen"];
async function act(name, e) {
  const ids = LEAVING.includes(name) ? [...ui.edits.keys()] : name === "close" || (name === "open" && e.dataset.id !== ui.open) ? [ui.open] : [];
  const page = LEAVING.includes(name) && name !== "newTask";
  if ((ids.some(id => ui.edits.has(id)) || (page && ui.pageEdits.size)) && !await settled(ids, page)) return;
  onClick[name](e);
}
const showView = name => onClick.view({ dataset: { view: name } });
const onClick = {
  folder: () => $("#folder-picker").click(),
  fetch: () => ask(`<h2>${t("fetch.title")}</h2>${modified() ? `<p>${t("fetch.keepsChanges")}</p>` : ""}${fetchSteps()}`, [["", t("close")]]),
  async upload() {
    const pending = recall("upload");
    if (!pending) return;
    const answer = await ask(`<h2>${t("upload.title")}</h2><ol class="steps">
      <li><span>${/\/downloads?\/[^/]*$/i.test(location.pathname) ? t("upload.besides") : t("upload.inDownloads")}</span><b>${esc(pending.name)}</b></li>
      <li><span>${t("upload.toFolder")}</span><span class="small muted">${t("upload.keepOld")}</span></li></ol>`,
      [["", t("upload.later")], ...(loaded.version.id === pending.id ? [["again", t("upload.again")]] : []), ["finished", t("upload.finished"), "primary"]]);
    if (answer === "again") { Files.download(loaded, pending.name); return onClick.upload(); }
    if (answer === "finished") remember("upload", JSON.stringify({ ...pending, finished: true }));
    uploadNotice();
  },
  prepare(e) { const m = data.meetings.find(x => x.id === e.dataset.id); if (!m.date) return toast(t("meetings.dateFirst")); setMeeting(m.date); showView("meeting"); },
  newMeeting() { const last = data.meetings.at(-1); data.meetings.push({ id: Core.newId(), date: null, time: last?.time || "", place: last?.place || "", topic: last?.topic || "", agenda: "" }); changed(); },
  view(e) { ui.view = e.dataset.view; if (ui.view !== "tasks") ui.filter.search = ""; ui.keep.clear(); ui.open = null; menu(); drawAfresh(); $("#content").scrollTop = 0; },
  menu() { remember("menu", $("#menu").classList.contains("wide") ? "slim" : "wide"); menu(); $("#menu [data-do=menu]").focus(); },
  filterTasks({ dataset: d }) { Object.assign(ui.filter, NO_FILTER, { project: d.project || "", state: d.state || "unfinished" }); showView("tasks"); },
  resetFilter() { Object.assign(ui.filter, NO_FILTER); ui.keep.clear(); draw(); },
  open(e) { ui.open = e.dataset.id; document.querySelectorAll(".task").forEach(z => z.classList.toggle("active", z.dataset.id === ui.open)); detail(); },
  close() { ui.open = null; draw(); },
  save, print: () => print(), toToday,
  fold(e) { toggle(ui.closed, e.dataset.id); draw(); },
  foldAll() { const allOpen = !ui.closed.size && !ui.closedPackages.size; ui.closedPackages.clear(); ui.closed = new Set(allOpen ? activeProjects().map(p => p.id) : []); draw(); },
  foldPackage(e) { toggle(ui.closedPackages, e.dataset.id); draw(); },
  resetScheduleFilter() { ui.scheduleFilter = { ...NO_SCHEDULE_FILTER }; ui.closed = null; drawAfresh(); },
  /** From a work package the task belongs to it, otherwise the filters of the task list apply. */
  newTask(e) {
    const target = data.packages.find(p => p.id === e.dataset.package);
    if (target) ui.packageTasks.add(target.id);
    const id = Core.newId(), today = Core.today(), project = target?.project || ui.filter.project || data.packages.find(p => p.name === ui.filter.package && !isClosed("packages", p))?.project || activeProjects()[0]?.id;
    if (!project) return toast(t("task.projectFirst"));
    data.tasks.push({ id, number: Core.nextNumber(data), kind: "one_off", project, package: target?.id || packagesOf(project).find(p => p.name === ui.filter.package)?.id || "", title: t("task.new"), assignees: ui.me ? [ui.me] : [], status: "open", description: "", notes: [], start: today, end: Core.plus(today, 14) });
    ui.open = id; ui.keep.add(id); changed(false); draw();
    $("#detail textarea").select();
  },
  async deleteTask() {
    const a = taskOf(ui.open);
    if (await confirmed(t("task.deleteTitle"), t("task.deleteText", { title: esc(a.title) }), t("delete"), "danger")) { remove("tasks", a.id); ui.edits.delete(a.id); ui.open = null; changed(); }
  },
  deleteNote(e) { const a = taskOf(ui.open); a.notes = a.notes.filter(n => n.id !== e.dataset.note); changed(); },
  async restart(e) {
    const p = projectOf(e.dataset.id), all = data.tasks.filter(a => a.project === p.id), today = Core.today();
    const open = all.filter(a => a.kind === "recurring" && !finished(a)).length, oneOff = all.filter(a => a.kind === "one_off").length;
    let proposal = p.keyDate || "";
    if (proposal) do proposal = Core.plus(proposal, 364); while (proposal <= today);     // 52 weeks later, same day of the week
    const answer = ask(`<h2>${t("restart.title", { name: esc(p.name) })}</h2><div id="restart" data-id="${p.id}">
      <p>${t("restart.text")}</p>
      ${open && open < all.length - oneOff ? `<p class="warning">${t("restart.unfinished", { n: open })}</p>` : ""}
      <label class="field"><span>${t("restart.newKeyDate")}${p.keyDateMeaning ? ` (${esc(p.keyDateMeaning)})` : ""}${p.keyDate ? t("restart.previously", { date: longDate(p.keyDate) }) : t("restart.mayStayEmpty")}</span><input type="date" name="keyDate" value="${proposal}" data-do="restart"></label>
      ${oneOff ? `<label class="check"><input type="checkbox" name="oneOff" data-do="restart">${t("restart.repeatOneOff", { n: oneOff })}</label>` : ""}
      ${all.some(a => a.notes.length) ? `<label class="check"><input type="checkbox" name="notes" data-do="restart">${t("restart.dropNotes")}</label>` : ""}
      <div class="preview" id="preview"></div></div>`, [["", t("cancel")], ["yes", t("restart.button"), "primary"]]);
    restartPreview();
    if (await answer !== "yes") return;
    const result = restartResult();
    if (!result) return toast(t("restart.noKeyDate"), 6000);
    data = result.data;
    const reset = new Set([p.id, ...all.map(a => a.id), ...milestonesOf(p.id).map(m => m.id)]);      // the previous round is over
    for (const c of Core.openConflicts(data)) if (reset.has(c.entry) && ["status", "start", "end", "ownKeyDate", "keyDate", "date"].includes(c.field)) decided(c);
    ui.keep.clear(); changed();
    toast(t("restart.finished", { name: p.name, n: result.count }), 7000);
  },
  newProject() { data.projects.push({ id: Core.newId(), number: Core.nextNumber(data), name: uniqueName(t("projects.new"), shownEntries("projects")), owners: [], keyDate: null, keyDateMeaning: "", remark: "" }); changed(); },
  pastProjects() { ui.pastShown = !ui.pastShown; draw(); },
  async closeProject(e) {
    const p = projectOf(e.dataset.id), n = data.tasks.filter(a => a.project === p.id && !finished(a)).length;
    if (!await confirmed(t("closed.title", { name: esc(p.name) }), `${t("closed.text")}${n ? `</p><p class="warning">${t("closed.unfinished", { n })}` : ""}`, t("closed.close"))) return;
    p.closed = Core.today();
    if (ui.open && taskOf(ui.open).project === p.id) ui.open = null;
    if (ui.filter.project === p.id) Object.assign(ui.filter, NO_FILTER);
    if (ui.scheduleFilter.project === p.id) ui.scheduleFilter = { ...NO_SCHEDULE_FILTER };
    ui.packages.delete(p.id); changed();
    toast(t("closed.finished", { name: p.name }), 6000);
  },
  reopen(e) { const p = projectOf(e.dataset.id); p.closed = null; changed(); toast(t("closed.reopened", { name: p.name })); },
  /** Replaces "@…" by a reference to the chosen entry. */
  choose(e) {
    const w = wanted();
    if (!w) return;
    const html = RichText.reference(...splitReference(e.dataset.reference), describe), field = editorOf(w.node), before = field.querySelectorAll(".reference").length;
    getSelection().setBaseAndExtent(w.node, w.start, w.node, w.end);
    document.execCommand("insertHTML", false, html + "&nbsp;");
    if (field.querySelectorAll(".reference").length === before) {        // the browser did not accept it as it is
      const range = getSelection().getRangeAt(0), space = document.createTextNode("\u00a0");
      range.deleteContents();
      range.insertNode(space);
      range.insertNode(range.createContextualFragment(html));
      getSelection().collapse(space, 1);
    }
    $("#choices").hidden = true;
  },
  /** Applies what was chosen for the conflicts of an entry. */
  decide(e) {
    const [list, id] = splitReference(e.dataset.id), own = conflictsOf(list, id), o = data[list].find(x => x.id === id);
    if (own.some(c => !ui.choices.has(c.id))) return toast(t("conflict.choose"));
    for (const c of own) {
      const i = ui.choices.get(c.id);
      o[c.field] = Core.copy((i < 0 ? c.before : c.values[i].value) ?? null);
      decided(c);
    }
    if (list === "tasks") { makeValid(o); ui.keep.add(id); }
    changed(false); menu(); draw();
    toast(t("conflict.thanks"));
  },
  applyEdit({ dataset: d }) { finishEdits(d.page ? [] : [d.id], true, !!d.page); },
  discardEdit({ dataset: d }) { finishEdits(d.page ? [] : [d.id], false, !!d.page); },
  addNote(e) {
    const field = e.closest(".rich").querySelector(".editor"), id = field.dataset.id;
    keepText(field);
    const text = ui.drafts.get(id);
    if (!text) return field.focus();
    ui.drafts.delete(id);
    field.innerHTML = ""; field.savedText = "";
    taskOf(id).notes.push({ id: Core.newId(), time: new Date().toISOString(), by: myInitials(), text });
    ui.keep.add(id); changed();
  },
  /** Opens what a reference points to. */
  reference(e) {
    const [list, id] = splitReference(e.dataset.reference), o = data[list].find(x => x.id === id);
    if (!o) return toast(t("reference.goneLong"));
    if (list === "tasks") { onClick.open({ dataset: { id } }); $("#detail").scrollTop = 0; return; }
    if (list === "meetings") { if (o.date) setMeeting(o.date); showView(o.date ? "meeting" : "meetings"); return; }
    if (list !== "people") ui.packages.add(o.project || id);
    if (list !== "people" && isClosed(list, o)) ui.pastShown = true;
    if (list === "packages") ui.packageTasks.add(id);
    showView(list === "people" ? "people" : "projects");
    setTimeout(() => {                            // text just written may cause the page to be drawn once more
      const row = $(`#content input[data-list=${list}][data-id="${CSS.escape(id)}"]`)?.closest("tr, .pack");
      row?.scrollIntoView({ block: "center" });
      row?.classList.add("moved");
    }, 60);
  },
  async copyId(e) {
    const text = e.dataset.number;
    try { await navigator.clipboard.writeText(text); } catch {                    // some browsers do not allow this for a local file
      const field = document.body.appendChild(Object.assign(document.createElement("textarea"), { value: text, className: "copy-source" }));
      field.select();
      const copied = document.execCommand("copy");
      field.remove(); e.focus();
      if (!copied) return toast(t("id.notCopied", { id: text }));
    }
    toast(t("id.copied", { id: text }));
  },
  format(e) {
    e.closest(".rich").querySelector(".editor").focus();
    if (e.dataset.command === "reference") return beginReference();
    document.execCommand(e.dataset.command); showFormats();
  },
  packages(e) { toggle(ui.packages, e.dataset.id); draw(); },
  packageTasks(e) { toggle(ui.packageTasks, e.dataset.id); draw(); },
  /** Swaps a project or work package with its neighbour above or below. */
  move(e) {
    const { list, id, no } = e.dataset, all = [...arranged(list)], o = all.find(x => x.id === id);
    const group = list === "packages" ? all.filter(x => x.project === o.project) : all.filter(x => !x.closed), other = group[group.indexOf(o) + Number(no)];
    if (!other) return;
    const from = all.indexOf(o), to = all.indexOf(other);
    [all[from], all[to]] = [other, o];
    editOrder(list, all.map(x => x.id)); draw();
    $(`[data-do=move][data-list=${list}][data-id="${CSS.escape(id)}"]`).closest("tr, .pack").classList.add("moved");      // shows where it went
  },
  newPackage(e) {
    const id = Core.newId();
    data.packages.push({ id, number: Core.nextNumber(data), project: e.dataset.id, name: uniqueName(t("projects.newPackage"), shownEntries("packages").filter(x => x.project === e.dataset.id)) }); changed(false); draw();
    $(`.packages input[data-id="${id}"]`).select();
  },
  newMilestone(e) {
    const id = Core.newId();
    data.milestones.push({ id, number: Core.nextNumber(data), project: e.dataset.id, name: uniqueName(t("projects.newMilestone"), milestonesOf(e.dataset.id, shownEntries("milestones"))), date: null }); changed(false); draw();
    $(`.milestones input[data-id="${id}"][data-field=name]`).select();
  },
  newPerson() { data.people.push({ id: Core.newId(), firstName: "", lastName: "", initials: t("people.newInitials"), role: "", email: "" }); changed(); },
  async deleteBase(e) {
    const { list, id } = e.dataset, o = data[list].find(x => x.id === id);
    const n = ["meetings", "milestones"].includes(list) ? 0 : data.tasks.filter(a => list === "projects" ? a.project === id : list === "packages" ? a.package === id : a.assignees.includes(id)).length;
    if (list === "projects" && n) return toast(t("projects.hasTasks", { name: o.name, n }), 6000);
    const label = esc(list === "meetings" ? `${t("entry.meetings")} ${longDate(o.date)}` : o.name || o.initials);
    if (!await confirmed(t("deleteTitle", { name: label }), n ? t(list === "packages" ? "projects.packageTasksStay" : "people.tasksLosePerson", { n }) : "", t("delete"), "danger")) return;
    if (list === "packages") data.tasks.forEach(a => { if (a.package === id) a.package = ""; });
    if (list === "projects") for (const k of ["packages", "milestones"]) data[k] = data[k].filter(x => x.project !== id);
    if (list === "people") {
      data.tasks.forEach(a => { a.assignees = a.assignees.filter(p => p !== id); });
      data.projects.forEach(p => { p.owners = p.owners.filter(x => x !== id); });
      if (ui.me === id) ui.me = "";
    }
    remove(list, id); changed();
  },
  async restore(e) {
    const old = versions.find(v => v.version.id === e.dataset.id);
    if (!await confirmed(t("restore.title", { stamp: Core.stamp(old.version.time) }), t("restore.text") + (modified() ? ` ${t("otherPlan.unsaved")}` : ""), t("restore.button"))) return;
    const known = Core.copy(data);
    for (const k of Core.LISTS) data[k] = Core.copy(old[k]);
    Core.complete(data, known);
    ui.open = null; changed();
    $("#content").scrollTop = 0;
  },
};
/** Appends a number if the name is already taken. */
function uniqueName(name, entries) {
  let result = name;
  for (let i = 2; entries.some(x => x.name === result); i++) result = `${name} ${i}`;
  return result;
}
/** Calculates the restart with the details from the dialogue. Null if the key date is missing. */
function restartResult() {
  const d = $("#restart"), field = n => d.querySelector(`[name=${n}]`), day = field("keyDate").value;
  if (day ? day < "2000" : projectOf(d.dataset.id).keyDate) return null;
  return Core.restart(data, d.dataset.id, day, { oneOff: field("oneOff")?.checked, dropNotes: field("notes")?.checked });
}
function restartPreview() {
  const r = restartResult();
  $("#preview").innerHTML = !r ? t("restart.enterKeyDate") : `${t("restart.count", { n: r.count })}${r.start ? `<br>${t("restart.period", { start: longDate(r.start), end: longDate(r.end) })}` : ""}
    ${r.start && r.start < Core.today() ? `<br><span class="warning">${t("restart.late")}</span>` : ""}${r.own ? `<br>${t("restart.own", { n: r.own })}` : ""}${r.milestones ? `<br>${t("restart.milestones", { n: r.milestones })}` : ""}`;
}
/** Names and initials must not be empty or used twice. */
function nameProblem(e) {
  const { list, id, field: f } = e.dataset, w = e.value.trim(), all = shownEntries(list), o = all.find(x => x.id === id);
  if (f !== "initials" && f !== "name") return "";
  return !w ? t("error.empty") : all.some(x => x !== o && x[f] === w && x.project === o.project) ? t("error.exists", { name: w }) : "";
}
/** Takes note of a field on the pages with projects, people and meetings. A name that is not possible counts as unchanged. */
function baseTyped(e) {
  const { list, id, field: f } = e.dataset, w = e.value.trim();
  editEntry(list, id, { [f]: nameProblem(e) ? data[list].find(x => x.id === id)[f] : e.type === "date" ? w || null : w });
}
/** What a field of the open task changes. */
function fieldValues(e) {
  const task = taskOf(ui.open), a = edited(task), f = e.dataset.field;
  const values = { [f]: e.type === "number" ? (e.value === "" ? null : Number(e.value)) : e.type === "date" ? e.value || null : e.value.trim() };
  if (f === "project") values.package = packagesOf(e.value).find(p => p.name === packageName(a))?.id || "";      // package of the same name in the new project, otherwise none
  if (f === "kind" && e.value === task.kind) for (const k of Object.values(KIND_FIELDS).flat()) { if (!KIND_FIELDS[task.kind].includes(k)) values[k] = task[k]; }
  else if (f === "kind") {                        // add missing fields of the other kind
    const { start, end } = Core.schedule(a, projectOf(a.project));
    const defaults = e.value === "one_off" ? { start, end } : { startWeeks: null, durationWeeks: 1, ownKeyDate: null, dateSource: "" };
    for (const k in defaults) values[k] = a[k] ?? defaults[k];
  }
  return values;
}
const typingYear = e => e.type === "date" && e.value && e.value < "2000";
const onChange = {
  conflict(e) { ui.choices.set(e.dataset.id, Number(e.dataset.no)); },
  restart: restartPreview,
  me(e) { ui.me = e.value; remember("me", ui.me); header(); draw(); },
  status(e) { edit(e.dataset.id, { status: e.value }); scheduleDraw(); },
  assignee(e) {
    const task = taskOf(e.dataset.id), inPicker = e.closest(".picker"), before = edited(task).assignees;
    const now = e.checked ? [...before, e.value] : before.filter(p => p !== e.value);
    edit(task.id, { assignees: Core.same([...now].sort(), [...task.assignees].sort()) ? task.assignees : now });      // the same people in another order are no change
    const a = edited(task);
    document.querySelectorAll(`details.who[data-id="${a.id}"] summary`).forEach(s => { s.innerHTML = chips(a); });
    if (inPicker && ui.open === a.id) detail();
  },
  field(e) { if (!typingYear(e)) { edit(ui.open, fieldValues(e)); scheduleDraw(); } },
  filter(e) {
    const f = ui.filter;
    f[e.dataset.field] = e.value;
    if (f.package !== NONE && !packageNames(f.project).includes(f.package)) f.package = "";
    ui.keep.clear(); draw();
  },
  chooseMeeting(e) { if (e.value) { setMeeting(e.value); draw(); } },
  meetingDate(e) { if (e.value >= "2000") { setMeeting(e.value); $("[data-do=nextDate]").value = ui.next; $("#meeting-list").innerHTML = meetingHtml(); showPending(); } },
  nextDate(e) { if (e.value >= "2000") { ui.keep.clear(); ui.next = e.value; $("#meeting-list").innerHTML = meetingHtml(); showPending(); } },
  scheduleFilter(e) { ui.scheduleFilter[e.dataset.field] = e.value; ui.closed = new Set(); drawAfresh(); },      // filtered: everything opened
  zoom(e) { ui.week = Number(e.value); drawAfresh(); },
  base(e) {
    const { list, id, field: f } = e.dataset, w = e.value.trim();
    if (typingYear(e)) return;
    if (nameProblem(e)) { toast(nameProblem(e)); e.value = data[list].find(x => x.id === id)[f]; }
    baseTyped(e);
    if (e.type === "date") e.closest("td").classList.remove("missing");
  },
  owner(e) {
    const p = shownEntries("projects").find(x => x.id === e.dataset.id), l = [p.owners[0], p.owners[1]];
    l[e.dataset.no] = e.value;
    editEntry("projects", p.id, { owners: [...new Set(l.filter(Boolean))] }); scheduleDraw();
  },
};

document.addEventListener("click", e => {
  document.querySelectorAll("details.who[open]").forEach(d => { if (!d.contains(e.target)) d.open = false; });
  const target = e.target.closest("[data-do]");
  if (!target || !Object.hasOwn(onClick, target.dataset.do) || target.matches("input, select, textarea")) return;
  if (target.matches(".task") && e.target.closest("select, input, details, .rich")) return;   // controls in the row do not open anything
  act(target.dataset.do, target);
});
document.addEventListener("change", e => {
  if (e.target.type === "file") { const d = [...e.target.files]; e.target.value = ""; if (d.length) filesChosen(d); return; }
  onChange[e.target.dataset.do]?.(e.target);
});
document.addEventListener("input", e => { if (e.target.matches("#detail [data-field=startWeeks], #detail [data-field=durationWeeks], #detail [data-field=ownKeyDate]")) previewDates(); });
document.addEventListener("input", e => { if (e.target.matches("#detail input[data-do=field], #detail textarea") && !typingYear(e.target)) edit(ui.open, fieldValues(e.target)); });      // asks for confirmation while typing
document.addEventListener("input", e => { if (e.target.dataset.do === "base" && !typingYear(e.target)) baseTyped(e.target); });
document.addEventListener("input", async e => { if (e.target.dataset.do === "search") {
  const text = e.target.value;
  if (ui.pageEdits.size && text.trim()) {        // the search leaves the page
    const go = await settled([]);
    e.target.value = go ? text : ""; e.target.focus();
    if (!go) return;
  }
  if (ui.view === "tasks") { ui.filter.search = text; ui.keep.clear(); $("#results").innerHTML = resultsHtml(); showPending(); return; }
  if (!text.trim()) { ui.filter.search = text; return; }
  Object.assign(ui.filter, NO_FILTER, { search: text, state: "" });      // from anywhere: search all tasks, finished ones too
  showView("tasks");
} });
document.addEventListener("toggle", e => {       // fill the list of people only when it is opened
  const d = e.target;
  if (d.dataset?.version) ui.fold[d.dataset.version] = d.open;
  if (!d.matches?.("details.who") || !d.open) return;
  const a = edited(taskOf(d.dataset.id));
  d.querySelector(".picker").innerHTML = data.people.map(p => `<label><input type="checkbox" data-do="assignee" data-id="${a.id}" value="${p.id}"${a.assignees.includes(p.id) ? " checked" : ""}><b>${esc(p.initials)}</b> <span class="muted">${esc(fullName(p))}</span></label>`).join("");
  if (d.closest(".table")) {                     // a table cuts off what sticks out, so the list is placed on the window
    const box = d.getBoundingClientRect(), picker = d.querySelector(".picker"), height = picker.offsetHeight;
    Object.assign(picker.style, { position: "fixed", left: `${box.left}px`, top: `${box.bottom + height > innerHeight ? Math.max(0, box.top - height) : box.bottom}px` });
  }
}, true);
document.addEventListener("scroll", e => {       // such a list would stay behind when scrolling
  if (["detail", "content"].includes(e.target.id)) placeChoices();      // not closed: browsers also scroll while typing
  if (!e.target.closest?.(".picker")) document.querySelectorAll(".table details.who[open]").forEach(d => { d.open = false; });
}, true);
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && data && !$("#dialog").open) { const d = $("details.who[open]"); if (d) d.open = false; else if (ui.open) { e.preventDefault(); act("close"); } }      // otherwise the same key would close the question
  if (data && (e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); document.activeElement?.blur(); save(); }
});
document.addEventListener("input", e => { if (e.target.matches("#detail textarea")) fit(e.target); });
// Formatted text
document.addEventListener("mousedown", e => { if (e.target.closest(".tools, .confirm, .choices, .reference")) e.preventDefault(); });      // keeps the selection in the text
document.addEventListener("input", e => {
  const field = e.target;
  if (!field.matches(".editor")) return;
  if (!field.textContent && (ui.selected || !field.querySelector("li, div"))) field.innerHTML = "";      // shows the hint again
  if (/\s/.test(e.data || "")) beginList();
  if (/@$/.test(e.data || "")) ui.noChoices = false;
  if (field.dataset.field !== "note") keepText(field);      // asks for confirmation while typing
  showChoices();
});
document.addEventListener("keydown", e => {      // first of all, otherwise Escape would close the task
  if (!e.target.matches?.(".editor") || e.isComposing) return;
  if (!$("#choices").hidden && choicesKey(e.key)) { e.preventDefault(); e.stopPropagation(); }
  else if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b") { e.preventDefault(); document.execCommand("bold"); showFormats(); }      // not every browser does so itself
  else if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && e.target.dataset.field === "note") { e.preventDefault(); onClick.addNote(e.target); }
}, true);
document.addEventListener("keydown", e => {
  if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey) || e.defaultPrevented) return;
  if (e.target.closest?.("#detail") && ui.edits.has(ui.open)) { e.preventDefault(); finishEdits([ui.open], true); }
  else if (e.target.closest?.("#content") && ui.pageEdits.size) { e.preventDefault(); finishEdits([], true, true); }
});
document.addEventListener("beforeinput", e => {      // only what can be stored
  ui.selected = !getSelection().isCollapsed;         // everything selected and deleted: the list goes as well
  if (editorOf(e.target) && (["formatItalic", "formatUnderline"].includes(e.inputType) || (e.inputType === "insertFromDrop" && !e.dataTransfer?.types.includes("text/plain")))) e.preventDefault();
});
document.addEventListener("paste", e => {
  if (!editorOf(e.target)) return;
  e.preventDefault();
  document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n"));
});
document.addEventListener("selectionchange", () => {      // a click next to a reference may put the cursor into it, where nothing can be typed
  const s = getSelection(), inside = s.isCollapsed && s.anchorNode?.parentElement?.closest(".editor .reference");
  if (inside) {
    const after = s.anchorOffset > 0, next = after ? inside.nextSibling : inside.previousSibling;
    if (next?.nodeType === 3 && next.length) s.collapse(next, after ? 1 : next.length);      // behind the space, a position right at the reference counts as inside again
    else s.collapse(inside.parentNode, [...inside.parentNode.childNodes].indexOf(inside) + after);
  }
});
document.addEventListener("selectionchange", () => { showFormats(); if (!$("#choices").hidden && !wanted()) $("#choices").hidden = true; });
document.addEventListener("focusin", e => { if (e.target.matches(".editor")) { e.target.savedText ??= RichText.toText(e.target); showTools(); } });      // to notice changes
document.addEventListener("focusout", e => { if (e.target.matches(".editor")) { $("#choices").hidden = true; keepText(e.target); setTimeout(showTools); } });
document.addEventListener("focusout", e => { if (data && e.target.matches("#detail input[type=date]")) scheduleDraw(); });
// Files may be dropped anywhere in the window
const dragsFiles = e => e.dataTransfer?.types.includes("Files");
addEventListener("dragover", e => { if (dragsFiles(e)) { e.preventDefault(); document.body.classList.add("dragging"); } });
addEventListener("dragleave", e => { if (!e.relatedTarget) document.body.classList.remove("dragging"); });
addEventListener("drop", e => {
  document.body.classList.remove("dragging");
  if (dragsFiles(e)) { e.preventDefault(); filesChosen(Files.dropped(e.dataTransfer)); }
});
addEventListener("beforeunload", e => {
  if (document.activeElement?.matches("#content input, #detail input, #detail textarea, .editor")) document.activeElement.blur();     // count what has just been typed
  if (unsaved()) { e.preventDefault(); e.returnValue = true; }                 // the browser decides the text of the warning
});
setInterval(clock, 1000);
startPage();
