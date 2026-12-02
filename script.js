"use strict";

// [activity, minimum days, how it is counted, maximum days]. All days are calendar days; a
// date that falls on a day off moves to the next working day (IRR 67.3).
const activities = [
  ["Pre-Procurement Conference", 0, "anchor", 2],
  ["Advertisement / Posting of Invitation to Bid", 3, "after-preproc", 5],
  ["Pre-Bid Conference", 7, "after-advertisement", 9],
  // RA 12009 IRR 51.5.1: clarifications at least 10 CD, bid bulletins at least 7 CD, before the deadline.
  // They are counted back from the deadline on the latest legal day and take no additional
  // days, so they always fall after the pre-bid conference and in this order.
  ["Last Day of Clarification from Bidders", 10, "before-deadline", 10],
  ["Posting of Supplemental Bid Bulletin", 7, "before-deadline", 7],
  [
    "Deadline of Submission and Receipt of Bids / Bid Opening",
    12,
    "after-prebid",
    14,
  ],
  // From the bid opening on, each activity is at least 1 CD after the one before, and
  // additional days take it up to its RA 12009 maximum (MAX_PERIODS).
  ["Bid Evaluation", 1, "after-previous", 7],
  ["Post-Qualification", 1, "after-previous", 45],
  ["Approval of Resolution / Issuance of Notice of Award", 1, "after-previous", 10],
  ["Contract Preparation and Signing", 1, "after-previous", 10],
  ["Approval of Contract by Higher Authority", 1, "after-previous", 15],
  ["Issuance of Notice to Proceed", 1, "after-previous", 3],
];
// RA 12009 maximum periods between activities, by index: [from, to, calendar days, basis,
// days after "from" the period starts]. Calendar days include weekends and holidays; a last
// day that is a day off moves to the next working day (IRR 67.3). The schedule is held to
// them, and additional days stop at them. IRR 63.8: 12 CD, which the HoPE may extend to 45.
const MAX_PERIODS = [
  [1, 5, 45, "IRR 54.5", 6],
  [5, 6, 7, "IRR 61.2.5"],
  [6, 7, 45, "IRR 63.8"],
  [7, 8, 10, "IRR 66.2"],
  [5, 8, 60, "IRR 67.1"],
  [8, 9, 10, "IRR 66.5"],
  [9, 10, 15, "RA 12009 Sec. 66"],
  [10, 11, 3, "RA 12009 Sec. 66"],
];
const POST_QUALIFICATION_DAYS = 12;
const lastAllowed = (from, [, , days, , offset = 0]) => nextWorking(shift(from, offset + days));
// The date held to the last day of every maximum ending at activity `index`.
function held(index, date, d) {
  return MAX_PERIODS.filter(([from, to]) => to === index && d[from])
    .map((rule) => lastAllowed(d[rule[0]], rule))
    .reduce((out, last) => (last < out ? last : out), date);
}
const $ = (id) => document.getElementById(id);
const els = Object.fromEntries(
  [
    "preprocDate",
    "holidayList",
    "projectForm",
    "projectTitle",
    "abcInput",
    "startTime",
    "endTime",
    "projectCount",
    "schedulesContainer",
    "resetBtn",
    "exportCsvBtn",
    "exportJsonBtn",
    "downloadPdfBtn",
    "printBtn",
    "loadHolidaysFile",
    "appStatus",
    "addProjectBtn",
    "cancelEditBtn",
    "paperSize",
    "holidayCalendarMonth",
    "holidayCalendarDays",
  ].map((id) => [id, $(id)]),
);
// A schedule starts at the pre-procurement conference (0) or, when the conference is
// already done, at the posting (1); its anchor date (preprocDate) is then the posting date.
const POSTING = 1;
const startOf = (project) => (project.startActivity === POSTING ? POSTING : 0);
let holidays = [],
  projects = [],
  lastSchedules = [],
  editingProjectId = null,
  calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12);

function localDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}
function isoDate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
function shift(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}
function isWorking(date) {
  return ![0, 6].includes(date.getDay()) && !holidays.includes(isoDate(date));
}
function nextWorking(date) {
  let d = new Date(date);
  while (!isWorking(d)) d = shift(d, 1);
  return d;
}
function previousWorking(date) {
  let d = new Date(date);
  while (!isWorking(d)) d = shift(d, -1);
  return d;
}
function readable(date) {
  return new Intl.DateTimeFormat("en-PH", {
    weekday: "short",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}
function timestamp(date = new Date()) {
  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}
function time12(time) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
function money(value) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
  }).format(value);
}
function escapeHtml(value) {
  const d = document.createElement("div");
  d.textContent = value;
  return d.innerHTML;
}
function notify(message, error = false) {
  els.appStatus.textContent = message;
  els.appStatus.hidden = false;
  els.appStatus.classList.toggle("error", error);
  window.clearTimeout(notify.timer);
  notify.timer = window.setTimeout(() => {
    els.appStatus.hidden = true;
  }, 6000);
}
function storage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    notify("Your browser could not save this change locally.", true);
  }
}
function safeLoad(key) {
  try {
    const val = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(val) ? val : [];
  } catch {
    return [];
  }
}
function setError(id, message) {
  const error = $(id);
  const field = error.closest(".field");
  error.textContent = message;
  field?.classList.toggle("invalid", Boolean(message));
}
function clearFormErrors() {
  ["titleError", "abcError", "startError", "endError", "preprocError"].forEach(
    (id) => setError(id, ""),
  );
}

function renderHolidays() {
  els.holidayList.innerHTML = holidays.length
    ? `<p class="holiday-summary">${holidays.length} non-working date${holidays.length === 1 ? "" : "s"} selected</p><ul>${holidays
        .map(
          (date) =>
            `<li>${readable(localDate(date))}<button class="remove-holiday" type="button" data-date="${date}" aria-label="Remove ${readable(localDate(date))}">×</button></li>`,
        )
        .join("")}</ul>`
    : '<p class="holiday-empty">No dates selected. Weekends are always excluded.</p>';
  $("clearHolidaysBtn").disabled = holidays.length === 0;
  els.holidayList.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      holidays = holidays.filter((d) => d !== b.dataset.date);
      storage("tup_gs_holidays", holidays);
      renderHolidays();
      renderSchedules();
      notify("Non-working date removed.");
    }),
  );
  renderHolidayCalendar();
}
function renderHolidayCalendar() {
  els.holidayCalendarMonth.textContent = new Intl.DateTimeFormat("en-PH", {
    month: "long",
    year: "numeric",
  }).format(calendarMonth);
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const firstWeekday = new Date(year, month, 1, 12).getDay();
  const daysInMonth = new Date(year, month + 1, 0, 12).getDate();
  const cells = Array.from({ length: firstWeekday }, () => '<span class="calendar-empty" aria-hidden="true"></span>');
  for (let day = 1; day <= daysInMonth; day++) {
    const value = isoDate(new Date(year, month, day, 12));
    const selected = holidays.includes(value);
    const label = `${readable(localDate(value))}${selected ? ", selected" : ""}`;
    cells.push(`<button class="calendar-day${selected ? " is-selected" : ""}" type="button" data-date="${value}" aria-pressed="${selected}" aria-label="${label}">${day}</button>`);
  }
  els.holidayCalendarDays.innerHTML = cells.join("");
}
function renderSchedules() {
  lastSchedules = projects
    .filter((project) => validDate(project.preprocDate))
    .map((project) => ({
      project,
      rows: computeSchedule(project.preprocDate, project.adjustments || {}, startOf(project)),
      createdAt: project.createdAt || timestamp(),
    }));
  els.schedulesContainer.innerHTML = projects.length
    ? projects
        .map((project) => {
          const schedule = lastSchedules.find((item) => item.project.id === project.id);
          return schedule
            ? renderScheduleCard(schedule)
            : `<article class="project-schedule legacy-project" data-id="${project.id}"><div class="schedule-title-row"><h3>${escapeHtml(project.title)}</h3><div class="project-actions"><button class="button button-outline edit-project" type="button" data-id="${project.id}">Complete setup</button><button class="button button-danger remove-project" type="button" data-id="${project.id}">Remove project</button></div></div><p>This saved project needs a pre-procurement conference date. Edit its setup to generate a schedule.</p></article>`;
        })
        .join("")
    : '<div class="empty-state"><h3>No schedules yet</h3><p>Complete Steps 1 and 2, then generate a project schedule.</p></div>';
  $("results").hidden = projects.length === 0;
  els.projectCount.textContent = `${projects.length} project${projects.length === 1 ? "" : "s"}${lastSchedules.length === projects.length ? " ready to print or save as PDF" : " · some need setup"}`;
  setExportState(lastSchedules.length > 0);

  els.schedulesContainer.querySelectorAll(".remove-project").forEach((button) =>
    button.addEventListener("click", () => {
      if (editingProjectId === button.dataset.id) resetProjectForm();
      projects = projects.filter((project) => project.id !== button.dataset.id);
      storage("tup_gs_projects", projects);
      renderSchedules();
      notify("Project schedule removed.");
    }),
  );
  els.schedulesContainer.querySelectorAll(".edit-project").forEach((button) =>
    button.addEventListener("click", () => beginProjectEdit(button.dataset.id)),
  );
  els.schedulesContainer.querySelectorAll(".adjust-input").forEach((input) =>
    input.addEventListener("change", () => {
      const value = Number(input.value);
      const error = input.nextElementSibling;
      const max = Number(input.dataset.max);
      if (!Number.isInteger(value) || value < 0 || value > max) {
        input.setAttribute("aria-invalid", "true");
        error.textContent = value > max && input.dataset.limit ? `${input.dataset.limit}, so at most ${max} additional day${max === 1 ? "" : "s"}.` : `Use a whole number from 0 to ${max.toLocaleString("en-PH")}.`;
        return;
      }
      const project = projects.find((item) => item.id === input.dataset.id);
      if (!project) return;
      project.adjustments ||= {};
      project.adjustments[input.dataset.index] = value;
      storage("tup_gs_projects", projects);
      notify("Additional days updated; the schedule dates have been recalculated.");
      window.setTimeout(renderSchedules, 0);
    }),
  );
}
function renderScheduleCard({ project, rows, createdAt }) {
  const start = localDate(project.preprocDate);
  const total = totals(rows);
  const last = rows.at(-1);
  return `<article class="project-schedule" data-id="${project.id}">
    <header class="schedule-brand"><img src="tup_logo.png" alt=""><div><p class="university-name">Technological University of the Philippines – Manila</p><p class="document-name">Goods &amp; Services Procurement Schedule · RA 12009 and its IRR</p></div></header>
    <div class="schedule-head">
      <div class="schedule-title-row"><h3>${escapeHtml(project.title)}</h3><div class="project-actions"><button type="button" class="button button-outline edit-project" data-id="${project.id}">Edit project</button><button type="button" class="button button-danger remove-project" data-id="${project.id}">Remove project</button></div></div>
      <div class="metadata"><span><strong>ABC:</strong> ${money(project.abc)}</span><span><strong>Schedule time:</strong> ${time12(project.startTime)}–${time12(project.endTime)}</span><span><strong>Anchor date:</strong> ${readable(start)}</span>${startOf(project) ? `<span><strong>Starting activity:</strong> ${escapeHtml(rows[0].activity)}</span>` : ""}</div>
    </div>
    <div class="table-container table-wrap" role="region" tabindex="0" aria-label="Schedule details. Scroll horizontally to view all columns.">
      <table class="schedule-table"><thead><tr><th scope="col">Procurement activity</th><th scope="col">Minimum days</th><th scope="col">Maximum days</th><th scope="col">Additional days</th><th scope="col">Scheduled date</th><th scope="col">Elapsed calendar days</th></tr></thead>
      <tbody>${rows.map((row) => adjustRow(project, row, rows[0].index, start)).join("")}</tbody>
      <tfoot><tr class="total-days-row"><th scope="row">TOTAL COUNTED DAYS</th><td>${total.min.toLocaleString("en-PH")}</td><td>${total.max.toLocaleString("en-PH")}</td><td>${total.extra.toLocaleString("en-PH")}</td><td></td><td>${between(start, last.dateValue).toLocaleString("en-PH")}</td></tr></tfoot></table>
    </div>
    ${ra12009Notes(rows, project.abc)}
    <footer class="schedule-footer"><div class="signatory"><p>Prepared by:</p><div class="signature-line"></div><strong>Signature over printed name</strong><span>Procurement Office</span></div><div class="document-timestamps"><p><strong>Created:</strong> ${createdAt}</p><p><strong>Printed:</strong> <time class="output-printed-at">Not printed yet</time></p></div></footer>
  </article>`;
}
// Totals over the activities that take days; the rows counted back from the deadline are left out.
function totals(rows) {
  const counted = rows.filter((row) => !row.countedBack);
  const sum = (key) => counted.reduce((s, row) => s + row[key], 0);
  return { min: sum("minDays"), max: sum("maxDays"), extra: sum("extra") };
}
// One schedule row. Additional days stop at the legal maximum, and the row says so.
function adjustRow(project, row, firstIndex, start) {
  if (row.countedBack)
    return `<tr><td>${escapeHtml(row.activity)}</td><td>${row.minDays}</td><td>${row.maxDays}</td><td title="Counted back from the bid deadline (RA 12009 IRR 51.5.1).">—</td><td>${row.date}</td><td>${between(start, row.dateValue)}</td></tr>`;
  const anchor = row.index === firstIndex;
  const limit = anchor ? null : extraLimit(project, row.index);
  const max = limit ? limit.max : 3650;
  const note = limit ? `At the legal maximum: ${limit.rule[2]} CD (${limit.rule[3]})` : "";
  const atMax = limit && row.extra >= max ? note : "";
  return `<tr><td>${escapeHtml(row.activity)}</td><td>${row.minDays}</td><td>${row.maxDays}</td><td><input class="adjust-input" type="number" min="0" max="${max}" step="1" value="${row.extra}" data-id="${project.id}" data-index="${row.index}" data-max="${max}" data-limit="${escapeHtml(note)}" aria-label="Additional days for ${escapeHtml(row.activity)}" ${anchor ? 'disabled title="The anchor date starts the schedule."' : ""}><span class="row-error row-limit">${atMax}</span></td><td>${row.date}</td><td>${between(start, row.dateValue)}</td></tr>`;
}
function between(start, end) {
  return Math.round((end - start) / 86400000);
}
// RA 12009 IRR periods, checked on the computed dates (the same checks as the Bidding
// Document Generator). A maximum period ending on a non-working day runs to the next
// working day (IRR 67.3).
function lateBy(from, to, days) {
  return to > nextWorking(shift(from, days));
}
function ra12009Notes(rows, abc) {
  // Dates by activity index, so the checks read the same rows when the conference is left out.
  const d = [];
  rows.forEach((row) => (d[row.index] = row.dateValue));
  const notes = [];
  if (between(d[1], d[2]) < 7)
    notes.push(["IRR 51.2", "The pre-bid conference must be at least 7 calendar days after posting."]);
  if (between(d[2], d[5]) < 12)
    notes.push(["IRR 51.2", "The pre-bid conference must be at least 12 calendar days before the bid deadline."]);
  if (between(d[3], d[5]) < 10)
    notes.push(["IRR 51.5.1", "Requests for clarification must be in at least 10 calendar days before the bid deadline."]);
  if (between(d[4], d[5]) < 7)
    notes.push(["IRR 51.5.1", "Bid bulletins must be issued at least 7 calendar days before the bid deadline."]);
  // Posting runs 7 CD from the advertisement date (IRR 50.3.1); 54.5 counts from its last day.
  if (lateBy(shift(d[1], 6), d[5], 45))
    notes.push(["IRR 54.5", "The bid deadline is more than 45 calendar days after the last day of posting (Goods; Infrastructure allows 50, or 65 above PhP 50 million)."]);
  if (lateBy(d[5], d[6], 7))
    notes.push(["IRR 61.2.5", "The evaluation must be done within 7 calendar days from the bid deadline (14 for MEARB)."]);
  if (lateBy(d[6], d[7], 45))
    notes.push(["IRR 63.8", "Post-qualification may not exceed 45 calendar days in all from the determination of the lowest bid, even when the HoPE extends it."]);
  if (lateBy(d[7], d[8], 10))
    notes.push(["IRR 66.2", "The HoPE approves the award within 10 calendar days from the BAC resolution."]);
  if (lateBy(d[5], d[8], 60))
    notes.push(["IRR 67.1", "From the opening of bids to the award must not exceed 60 calendar days."]);
  if (lateBy(d[8], d[9], 10))
    notes.push(["IRR 66.5", "The contract is signed within 10 calendar days from receipt of the Notice of Award."]);
  if (lateBy(d[9], d[10], 15))
    notes.push(["RA 12009 Sec. 66", "When higher approval is needed, the approving authority acts within 15 calendar days from receipt of the contract."]);
  if (lateBy(d[10], d[11], 3))
    notes.push(["RA 12009 Sec. 66", "The Notice to Proceed is issued within 3 calendar days from the approval of the contract."]);
  const extended = !lateBy(d[6], d[7], 45) && between(d[6], d[7]) > POST_QUALIFICATION_DAYS;
  const info =
    (Number(abc) > 0 && Number(abc) < 3000000
      ? '<p class="ra-info">IRR 51.1: the ABC is below PhP 3,000,000.00, so the pre-bid conference is at the BAC’s discretion.</p>'
      : "") +
    (extended ? "<p class=\"ra-info\">IRR 63.8: past 12 CD of post-qualification, so it needs the HoPE's extension (up to 45 CD).</p>" : "");
  return notes.length
    ? `<div class="ra-notes"><strong>RA 12009 checks</strong><ul>${notes.map(([basis, text]) => `<li><b>${basis}:</b> ${text}</li>`).join("")}</ul>${info}</div>`
    : `<div class="ra-notes ok">Every activity is within the RA 12009 IRR periods.${info}</div>`;
}
function setExportState(enabled) {
  [els.exportCsvBtn, els.exportJsonBtn, els.downloadPdfBtn, els.printBtn].forEach(
    (button) => (button.disabled = !enabled),
  );
}
function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && isoDate(localDate(value)) === value;
}
function validProject() {
  clearFormErrors();
  let ok = true;
  const title = els.projectTitle.value.trim(),
    raw = els.abcInput.value.trim().replace(/,/g, "");
  const abc = Number(raw),
    start = els.startTime.value,
    end = els.endTime.value,
    preprocDate = els.preprocDate.value;
  if (!title) {
    setError("titleError", "Enter a project title.");
    ok = false;
  } else if (title.length < 3) {
    setError(
      "titleError",
      "Use at least 3 characters so the project is identifiable.",
    );
    ok = false;
  } else if (
    projects.some(
      (p) => p.id !== editingProjectId && p.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase(),
    )
  ) {
    setError("titleError", "A project with this title already exists.");
    ok = false;
  }
  const startActivity = chosenStart();
  if (!validDate(preprocDate)) {
    setError("preprocError", startActivity ? "Choose a valid posting date." : "Choose a valid pre-procurement conference date.");
    ok = false;
  } else if (!isWorking(localDate(preprocDate))) {
    setError("preprocError", "Choose a working day that is not listed as a non-working date.");
    ok = false;
  }
  if (!raw) {
    setError("abcError", "Enter the approved budget.");
    ok = false;
  } else if (
    !/^\d+(\.\d{1,2})?$/.test(raw) ||
    !Number.isFinite(abc) ||
    abc <= 0
  ) {
    setError(
      "abcError",
      "Enter a positive amount with no more than 2 decimal places.",
    );
    ok = false;
  }
  if (!start) {
    setError("startError", "Enter a start time.");
    ok = false;
  }
  if (!end) {
    setError("endError", "Enter an end time.");
    ok = false;
  } else if (start && end <= start) {
    setError("endError", "End time must be after the start time.");
    ok = false;
  }
  return ok ? { title, abc, start, end, preprocDate, startActivity } : null;
}
function chosenStart() {
  return document.querySelector('input[name="startActivity"]:checked')?.value === String(POSTING) ? POSTING : 0;
}
function showStart(start) {
  document.querySelector(`input[name="startActivity"][value="${start}"]`).checked = true;
  $("preprocLabel").firstChild.textContent = start ? "Posting of the Invitation to Bid " : "Pre-procurement conference date ";
  $("preprocHelp").textContent = start
    ? "The anchor date; the conference row is left out."
    : "The anchor date for the procurement schedule.";
}
function resetProjectForm() {
  editingProjectId = null;
  els.projectForm.reset();
  showStart(0);
  els.addProjectBtn.textContent = "Generate project schedule";
  els.cancelEditBtn.hidden = true;
  clearFormErrors();
}
function beginProjectEdit(id) {
  const project = projects.find((item) => item.id === id);
  if (!project) return;
  editingProjectId = id;
  els.projectTitle.value = project.title;
  els.abcInput.value = Number(project.abc).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  els.preprocDate.value = project.preprocDate || "";
  showStart(startOf(project));
  els.startTime.value = project.startTime;
  els.endTime.value = project.endTime;
  els.addProjectBtn.textContent = "Save changes";
  els.cancelEditBtn.hidden = false;
  clearFormErrors();
  els.projectTitle.focus();
  els.projectForm.scrollIntoView({ behavior: "smooth", block: "start" });
}
function computeSchedule(anchorISO, adjustments = {}, start = 0, hold = true) {
  // The anchor row and any row before it take no additional days.
  const extraDays = (index) => (index <= start ? 0 : Math.max(0, Number(adjustments[index] || 0)));
  const keep = (index, date, d) => (hold ? held(index, date, d) : date);
  const preproc = localDate(anchorISO),
    advertisement = start === POSTING ? preproc : nextWorking(shift(preproc, 3 + extraDays(1))),
    prebid = nextWorking(shift(advertisement, 7 + extraDays(2))),
    d = [preproc, advertisement, prebid],
    deadline = keep(5, nextWorking(shift(prebid, 12 + extraDays(5))), d);
  d[5] = deadline;
  // The bulletin answers the clarifications, so they close at least a working day before it,
  // even when a holiday cluster pulls both back to the same day.
  const back = (from, days) => previousWorking(shift(from, -days));
  const bulletin = back(deadline, activities[4][1]);
  let clarification = back(deadline, activities[3][1]);
  if (clarification >= bulletin) clarification = back(bulletin, 1);
  const countedBack = { 3: clarification, 4: bulletin };
  let current = preproc;
  return activities.map(([activity, days, type, maxDays], index) => {
    let date;
    const extra = type === "before-deadline" ? 0 : extraDays(index);
    if (type === "anchor") date = preproc;
    else if (type === "after-preproc") date = advertisement;
    else if (type === "after-advertisement") date = prebid;
    else if (type === "after-prebid") date = deadline;
    else if (type === "before-deadline") date = countedBack[index];
    else date = keep(index, nextWorking(shift(current, days + extra)), d);
    d[index] = date;
    current = date;
    return {
      activity,
      date: readable(date),
      dateValue: date,
      minDays: days,
      maxDays,
      extra,
      index,
      countedBack: type === "before-deadline",
    };
  }).slice(start);
}
// The most additional days an activity can take before a maximum running through it is
// passed (counted on dates not held to the maximums), and that maximum; null when none
// limits it.
function extraLimit(project, index) {
  const through = MAX_PERIODS.some(([from, to]) => from < index && index <= to);
  if (!through) return null;
  const start = startOf(project);
  const passed = (extra) => {
    const rows = computeSchedule(project.preprocDate, { ...project.adjustments, [index]: extra }, start, false);
    const d = [];
    rows.forEach((row) => (d[row.index] = row.dateValue));
    return MAX_PERIODS.find((rule) => rule[0] < index && index <= rule[1] && d[rule[0]] && d[rule[1]] > lastAllowed(d[rule[0]], rule));
  };
  for (let extra = 0; extra <= 3650; extra++) {
    const rule = passed(extra + 1);
    if (rule) return { max: extra, rule };
  }
  return null;
}
function download(filename, type, contents) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([contents], { type }));
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}
function exportCsv() {
  if (!lastSchedules.length) return;
  const rows = [
    [
      "Project Title",
      "ABC",
      "Anchor Date",
      "Starting Activity",
      "Start Time",
      "End Time",
      "Activity",
      "Scheduled Date",
      "Minimum Days",
      "Maximum Days",
      "Additional Days",
    ],
  ];
  lastSchedules.forEach(({ project, rows: scheduleRows }) => {
    scheduleRows.forEach((r) =>
      rows.push([
        project.title,
        project.abc,
        project.preprocDate,
        scheduleRows[0].activity,
        project.startTime,
        project.endTime,
        r.activity,
        r.date,
        r.minDays,
        r.maxDays,
        r.extra,
      ]),
    );
    rows.push([
      project.title,
      project.abc,
      project.preprocDate,
      scheduleRows[0].activity,
      project.startTime,
      project.endTime,
      "Total counted days",
      "",
      ...Object.values(totals(scheduleRows)),
    ]);
  });
  download(
    "tup-procurement-schedules.csv",
    "text/csv;charset=utf-8",
    rows
      .map((row) =>
        row.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(","),
      )
      .join("\n"),
  );
}
function exportJson() {
  if (lastSchedules.length)
    download(
      "tup-procurement-schedules.json",
      "application/json",
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          conferenceDates: projects.map((p) => ({ title: p.title, preprocDate: p.preprocDate, startActivity: startOf(p) })),
          holidays,
          schedules: lastSchedules,
        },
        null,
        2,
      ),
    );
}
function stampOutputTime() {
  const printedAt = timestamp();
  document
    .querySelectorAll(".output-printed-at")
    .forEach((item) => (item.textContent = printedAt));
}
// Paper sizes in mm; each schedule must fit inside one sheet minus margins.
const PAPER = {
  a4: { width: 210, height: 297, format: "a4" },
  folio: { width: 215.9, height: 330.2, format: [215.9, 330.2] },
};
const PRINT_MARGIN_MM = 5;
const PDF_MARGIN_MM = 4;
const MM_TO_PX = 96 / 25.4;
function selectedPaper() {
  return PAPER[els.paperSize.value] || PAPER.a4;
}
// Fit each schedule to one printable page while using extra Folio height too.
function fitScheduleToPage(schedule, paper, margin) {
  const width = (paper.width - margin * 2) * MM_TO_PX;
  const height = (paper.height - margin * 2 - 2) * MM_TO_PX;
  const maxScale = 1.8;
  schedule.style.zoom = "";
  schedule.style.width = `${width}px`;

  const naturalHeight = schedule.scrollHeight;
  let low = naturalHeight > height ? 0.5 : 1;
  let high = naturalHeight > height ? 1 : maxScale;
  for (let i = 0; i < 12; i++) {
    const scale = (low + high) / 2;
    schedule.style.zoom = String(scale);
    schedule.style.width = `${width / scale}px`;
    const fittedHeight = schedule.scrollHeight * scale;
    if (fittedHeight <= height) low = scale;
    else high = scale;
  }

  if (Math.abs(low - 1) < 0.005) {
    schedule.style.zoom = "";
    schedule.style.width = `${width}px`;
    return;
  }
  schedule.style.zoom = String(low);
  schedule.style.width = `${width / low}px`;
}
// Size PDF typography and row spacing before rasterizing. CSS zoom looks fine
// in the print dialog but can distort word spacing in html2canvas output.
function fitPdfScheduleToPage(schedule, paper, margin) {
  const width = (paper.width - margin * 2) * MM_TO_PX;
  const height = (paper.height - margin * 2 - 2) * MM_TO_PX;
  schedule.style.zoom = "";
  schedule.style.width = `${width}px`;
  schedule.classList.add("pdf-document");

  const naturalHeight = schedule.scrollHeight;
  let low = naturalHeight > height ? 0.45 : 1;
  let high = naturalHeight > height ? 1 : 1.55;
  for (let i = 0; i < 14; i++) {
    const scale = (low + high) / 2;
    schedule.style.setProperty("--pdf-layout-scale", String(scale));
    if (schedule.scrollHeight <= height) low = scale;
    else high = scale;
  }
  schedule.style.setProperty("--pdf-layout-scale", String(low));
}
function fitSchedulesToPage(paper, margin) {
  els.schedulesContainer
    .querySelectorAll(".project-schedule:not(.legacy-project)")
    .forEach((schedule) => fitScheduleToPage(schedule, paper, margin));
}
function resetScheduleFit() {
  els.schedulesContainer
    .querySelectorAll(".project-schedule:not(.legacy-project)")
    .forEach((schedule) => {
      schedule.style.zoom = "";
      schedule.style.width = "";
    });
}
function printSchedules() {
  if (!lastSchedules.length) return;
  const paper = selectedPaper();
  stampOutputTime();
  els.schedulesContainer.classList.add("compact-output");
  const pageStyle = document.createElement("style");
  pageStyle.textContent = `@page { size: ${paper.width}mm ${paper.height}mm; margin: ${PRINT_MARGIN_MM}mm; }`;
  document.head.appendChild(pageStyle);
  fitSchedulesToPage(paper, PRINT_MARGIN_MM);
  window.addEventListener(
    "afterprint",
    () => {
      els.schedulesContainer.classList.remove("compact-output");
      resetScheduleFit();
      pageStyle.remove();
    },
    { once: true },
  );
  window.print();
}
// Pads a canvas sideways so its aspect ratio fits one page; html2pdf then
// never slices it across a second sheet.
function fitCanvasToPage(canvas, ratio) {
  const width = Math.max(canvas.width, Math.ceil(canvas.height / ratio) + 1);
  if (width === canvas.width) return canvas;
  const fitted = document.createElement("canvas");
  fitted.width = width;
  fitted.height = canvas.height;
  const context = fitted.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, canvas.height);
  context.drawImage(canvas, Math.floor((width - canvas.width) / 2), 0);
  return fitted;
}
async function pdfSchedules() {
  if (!lastSchedules.length) return;
  if (typeof window.html2pdf !== "function") {
    notify(
      "PDF export is unavailable. Check your internet connection and try again.",
      true,
    );
    return;
  }
  const paper = selectedPaper();
  const options = {
    margin: PDF_MARGIN_MM,
    filename: "tup-procurement-schedules.pdf",
    image: { type: "jpeg", quality: 0.98 },
    html2canvas: {
      scale: 2,
      onclone: (clonedDocument) => {
        clonedDocument
          .querySelectorAll(".html2pdf__overlay")
          .forEach((overlay) => (overlay.style.opacity = "1"));
      },
    },
    jsPDF: { unit: "mm", format: paper.format, orientation: "portrait" },
  };
  const ratio =
    (paper.height - PDF_MARGIN_MM * 2) / (paper.width - PDF_MARGIN_MM * 2);
  try {
    stampOutputTime();
    // Render each schedule to its own canvas so every project is one page.
    const canvases = [];
    for (const schedule of els.schedulesContainer.querySelectorAll(
      ".project-schedule:not(.legacy-project)",
    )) {
      const page = document.createElement("div");
      page.className = "schedule-container schedule-list compact-output pdf-export-source";
      const scheduleCopy = schedule.cloneNode(true);
      page.appendChild(scheduleCopy);
      document.body.appendChild(page);
      page.style.width = `${(paper.width - PDF_MARGIN_MM * 2) * MM_TO_PX}px`;
      page.style.margin = "0";
      page.style.padding = "0";
      page.style.overflow = "visible";
      fitPdfScheduleToPage(scheduleCopy, paper, PDF_MARGIN_MM);
      try {
        const canvas = await window
          .html2pdf()
          .set(options)
          .from(page)
          .toCanvas()
          .get("canvas");
        canvases.push(fitCanvasToPage(canvas, ratio));
      } finally {
        page.remove();
      }
    }
    let worker = window
      .html2pdf()
      .set(options)
      .from(canvases[0], "canvas")
      .toPdf();
    canvases.slice(1).forEach((canvas) => {
      worker = worker
        .get("pdf")
        .then((pdf) => pdf.addPage())
        .from(canvas, "canvas")
        .toPdf();
    });
    await worker.save();
  } catch {
    notify("PDF export could not be completed. Please try again.", true);
  }
}

$("holidayPrevMonth").addEventListener("click", () => {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1, 12);
  renderHolidayCalendar();
});
$("holidayNextMonth").addEventListener("click", () => {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1, 12);
  renderHolidayCalendar();
});
els.holidayCalendarDays.addEventListener("click", (event) => {
  const dayButton = event.target.closest("button[data-date]");
  if (!dayButton) return;
  const date = dayButton.dataset.date;
  holidays = holidays.includes(date)
    ? holidays.filter((item) => item !== date)
    : [...holidays, date].sort();
  storage("tup_gs_holidays", holidays);
  renderHolidays();
  renderSchedules();
  notify(holidays.includes(date) ? "Non-working date added." : "Non-working date removed.");
});
$("clearHolidaysBtn").addEventListener("click", () => {
  if (!holidays.length) return;
  holidays = [];
  storage("tup_gs_holidays", holidays);
  renderHolidays();
  renderSchedules();
  notify("Non-working dates cleared.");
});
$("saveHolidaysBtn").addEventListener("click", () =>
  download(
    "tup-non-working-dates.json",
    "application/json",
    JSON.stringify({ holidays }, null, 2),
  ),
);
$("loadHolidaysBtn").addEventListener("click", () =>
  els.loadHolidaysFile.click(),
);
els.loadHolidaysFile.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  if (file.size > 1024 * 1024)
    return notify(
      "The selected file is too large. Use a JSON file under 1 MB.",
      true,
    );
  const reader = new FileReader();
  reader.onerror = () => notify("The selected file could not be read.", true);
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const importedHolidays = Array.isArray(data) ? data : data.holidays;
      if (
        !Array.isArray(importedHolidays) ||
        importedHolidays.some(
          (d) =>
            typeof d !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(d) ||
            isoDate(localDate(d)) !== d,
        )
      )
        throw new Error();
      holidays = [...new Set(importedHolidays)].sort();
      storage("tup_gs_holidays", holidays);
      renderHolidays();
      renderSchedules();
      notify("Non-working dates imported.");
    } catch {
      notify(
        "Invalid file. Expected a JSON object with a holidays date list.",
        true,
      );
    }
  };
  reader.readAsText(file);
});
els.projectForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const p = validProject();
  if (!p) return;
  const updatedProject = {
    id: editingProjectId || crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`,
    title: p.title,
    abc: p.abc,
    preprocDate: p.preprocDate,
    startActivity: p.startActivity,
    startTime: p.start,
    endTime: p.end,
    adjustments: projects.find((project) => project.id === editingProjectId)?.adjustments || {},
    createdAt: projects.find((project) => project.id === editingProjectId)?.createdAt || timestamp(),
  };
  if (editingProjectId) {
    projects = projects.map((project) => project.id === editingProjectId ? updatedProject : project);
  } else projects.push(updatedProject);
  const wasEditing = Boolean(editingProjectId);
  storage("tup_gs_projects", projects);
  resetProjectForm();
  renderSchedules();
  notify(wasEditing ? "Project schedule updated." : "Project schedule generated and added.");
  els.projectTitle.focus();
});
els.cancelEditBtn.addEventListener("click", resetProjectForm);
function formatBudgetInput(value, keepTrailingDecimal = false) {
  const raw = value.replace(/,/g, "").replace(/[^0-9.]/g, "");
  const [whole = "", ...decimalParts] = raw.split(".");
  const decimals = decimalParts.join("").slice(0, 2);
  const grouped = whole
    ? Number(whole).toLocaleString("en-PH", { maximumFractionDigits: 0 })
    : "";
  if (raw.includes(".")) return `${grouped || "0"}.${decimals}`;
  return keepTrailingDecimal ? `${grouped}.` : grouped;
}
els.abcInput.addEventListener("input", () => {
  const caretAtEnd = els.abcInput.selectionStart === els.abcInput.value.length;
  const hadDecimal = els.abcInput.value.endsWith(".");
  els.abcInput.value = formatBudgetInput(els.abcInput.value, hadDecimal);
  if (caretAtEnd)
    els.abcInput.setSelectionRange(
      els.abcInput.value.length,
      els.abcInput.value.length,
    );
});
els.abcInput.addEventListener("blur", () => {
  const raw = els.abcInput.value.trim().replace(/,/g, "");
  if (/^\d+(\.\d{1,2})?$/.test(raw) && Number(raw) > 0)
    els.abcInput.value = Number(raw).toLocaleString("en-PH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
});
els.preprocDate.addEventListener("change", () => setError("preprocError", ""));
// Switching keeps the posting date in place: to Posting, the field takes the posting date the
// conference gave; back to Conference, the conference goes 3 CD before the posting (working day).
document.querySelectorAll('input[name="startActivity"]').forEach((radio) =>
  radio.addEventListener("change", () => {
    const start = chosenStart();
    showStart(start);
    const value = els.preprocDate.value;
    if (!validDate(value)) return;
    const extra = Math.max(0, Number(projects.find((p) => p.id === editingProjectId)?.adjustments?.[1] || 0));
    const date = localDate(value);
    els.preprocDate.value = isoDate(start ? nextWorking(shift(date, 3 + extra)) : previousWorking(shift(date, -3)));
  }),
);
$("resetBtn").addEventListener("click", () => {
  if (
    !window.confirm(
      "Reset all projects, dates, and generated schedules? Your saved non-working dates will be kept.",
    )
  )
    return;
  projects = [];
  resetProjectForm();
  storage("tup_gs_projects", projects);
  renderSchedules();
  notify("Workspace reset. Non-working dates were kept.");
});
els.exportCsvBtn.addEventListener("click", exportCsv);
els.exportJsonBtn.addEventListener("click", exportJson);
els.printBtn.addEventListener("click", printSchedules);
els.downloadPdfBtn.addEventListener("click", pdfSchedules);
holidays = safeLoad("tup_gs_holidays").filter(
  (d) =>
    typeof d === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    isoDate(localDate(d)) === d,
);
projects = safeLoad("tup_gs_projects").filter(
  (p) =>
    p &&
    typeof p.title === "string" &&
    Number.isFinite(Number(p.abc)) &&
    /^\d\d:\d\d$/.test(p.startTime) &&
    /^\d\d:\d\d$/.test(p.endTime),
).map((p) => ({ ...p, startActivity: startOf(p), adjustments: p.adjustments || {}, createdAt: p.createdAt || timestamp() }));
renderHolidays();
renderSchedules();

// Hide the logo if it can't load. Done here rather than with an inline onerror, which the
// Content-Security-Policy blocks; the image may already have failed before this script ran.
const screenLogo = document.querySelector(".screen-logo");
if (screenLogo.complete && !screenLogo.naturalWidth) screenLogo.hidden = true;
else screenLogo.addEventListener("error", () => (screenLogo.hidden = true));
