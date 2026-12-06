/* Probe the Daily Brief popup against the running local app.
   Seeds a realistic day, opens the brief, screenshots it, saves the check-in
   and verifies the once-a-day gate.
   Run with: NODE_PATH="C:/Users/ASUS/node_modules" node scripts/probe-brief.js [dark|light] */
const puppeteer = require("puppeteer");
const path = require("path");

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PAGE = process.argv[3] || "index";
const BASE = "http://127.0.0.1:8321/" + PAGE + ".html?dev=true";
const SHOTS = "C:/Users/ASUS/AppData/Local/Temp";
const THEME = (process.argv[2] || "dark").toLowerCase();

function iso(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function shift(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return iso(d);
}

const TODAY = shift(0);
const YESTERDAY = shift(-1);
const THREE_AGO = shift(-3);

const TASKS = [
  { id: "t1", title: "Chemistry revision", date: TODAY, startTime: "09:00", endTime: "10:30", tag: "study", subcategory: "", notes: "", completed: false, createdAt: new Date().toISOString(), repeat: null, reminder: 0, priority: 2 },
  { id: "t2", title: "Deep work — portfolio", date: TODAY, startTime: "13:00", endTime: "14:30", tag: "deep-work", subcategory: "", notes: "", completed: false, createdAt: new Date().toISOString(), repeat: null, reminder: 0, priority: 1 },
  { id: "t3", title: "Gym — push day", date: TODAY, startTime: "13:15", endTime: "14:00", tag: "exercise", subcategory: "", notes: "", completed: false, createdAt: new Date().toISOString(), repeat: null, reminder: 0, priority: 3 },
  { id: "t4", title: "Gym — pull day", date: TODAY, startTime: "18:30", endTime: "19:30", tag: "exercise", subcategory: "", notes: "", completed: false, createdAt: new Date().toISOString(), repeat: null, reminder: 0, priority: 3 },
  { id: "t5", title: "Essay outline", date: YESTERDAY, startTime: "20:00", endTime: "21:00", tag: "deep-work", subcategory: "", notes: "", completed: false, createdAt: new Date().toISOString(), repeat: null, reminder: 0, priority: 1 },
  { id: "t6", title: "Call the lab about results", date: THREE_AGO, startTime: "11:00", endTime: "11:30", tag: "study", subcategory: "", notes: "", completed: false, createdAt: new Date().toISOString(), repeat: null, reminder: 0, priority: 2 },
  { id: "t7", title: "Read 20 pages", date: TODAY, startTime: "21:00", endTime: "21:30", tag: "hobby", subcategory: "", notes: "", completed: true, createdAt: new Date().toISOString(), repeat: null, reminder: 0, priority: 3 }
];

const GOALS = {
  goals: [
    { id: "g1", title: "Ship portfolio site", description: "", icon: "star", status: "active", color: "#c9a227", targetDate: shift(13), journal: [], tasks: [{ text: "Write case study", done: false }, { text: "Ship landing page", done: true }, { text: "Add contact form", done: false }] },
    { id: "g2", title: "Run a half marathon", description: "", icon: "target", status: "active", color: "#4a7", targetDate: shift(60), journal: [], tasks: [{ text: "Long run 16k", done: false }] }
  ],
  resolutions: []
};

const FINANCE = [
  { type: "expense", amount: 18, category: "Food", date: TODAY, merchant: "Cafe" },
  { type: "expense", amount: 322, category: "Rent", date: shift(-5), merchant: "Landlord" },
  { type: "expense", amount: 140, category: "Transport", date: shift(-3), merchant: "Metro" },
  { type: "income", amount: 900, category: "Part-time", date: shift(-6), merchant: "" }
];

const HUB = {
  greeting: "",
  goals: [],
  priorities: ["Ship the brief"],
  todos: [{ text: "Buy coffee", done: false }],
  todayTodos: { date: TODAY, items: [{ text: "Call the dentist", done: false }, { text: "Book a gym slot", done: false }] },
  habits: ["Water", "Read 20 pages", "Walk 5k"],
  habitData: { [YESTERDAY]: { 0: true, 1: false, 2: false } },
  budget: { monthly: 1000 },
  savings: { name: "Savings Goal", target: 5000, saved: 0 },
  focusLog: {},
  focusCfg: { sessionMinutes: 25 },
  currency: { from: "USD", to: "EUR", amount: 1 },
  calcStates: {},
  breathing: { pattern: "box", cycles: 0, date: "" },
  reading: [],
  doodles: {},
  github: { username: "" },
  notes: "",
  notesList: [],
  links: [],
  countdown: [],
  homework: [],
  study: [],
  gallery: [],
  bentoLayout: [],
  worldClock: ["Europe/London"]
};

const COMPLETIONS = [];
for (let i = 0; i < 11; i++) {
  const d = new Date();
  d.setDate(d.getDate() - i);
  COMPLETIONS.push({ taskId: "c" + i, tag: "study", title: "Task " + i, completedAt: d.toISOString() });
}

const SLEEP_TARGETS = { targetBedtime: "23:00", targetWakeTime: "07:00", targetDuration: 480, windDownReminder: false, windDownReminderMins: 30 };

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: "new",
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--window-size=1280,900"]
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });

  await page.evaluateOnNewDocument(
    (seed, theme) => {
      try { sessionStorage.setItem("haven-guest", "1"); } catch (e) {}
      try {
        localStorage.setItem("haven-device-theme", theme);
        localStorage.setItem("haven-schedule-settings", JSON.stringify({ darkMode: theme === "dark" }));
        if (sessionStorage.getItem("__briefSeeded")) return;
        sessionStorage.setItem("__briefSeeded", "1");
        localStorage.setItem("haven-schedule-tasks", JSON.stringify(seed.tasks));
        localStorage.setItem("haven-schedule-goals", JSON.stringify(seed.goals));
        localStorage.setItem("haven-schedule-finance", JSON.stringify(seed.finance));
        localStorage.setItem("haven-hub-content", JSON.stringify(seed.hub));
        localStorage.setItem("haven-activities-completions", JSON.stringify(seed.completions));
        localStorage.setItem("haven-schedule-sleep-targets", JSON.stringify(seed.sleepTargets));
        localStorage.setItem("haven-chickbot-profile", JSON.stringify({ name: "Hans" }));
        localStorage.setItem("haven-schedule-sleep", "[]");
        localStorage.setItem("haven-brief-seen", "");
      } catch (e) {}
    },
    { tasks: TASKS, goals: GOALS, finance: FINANCE, hub: HUB, completions: COMPLETIONS, sleepTargets: SLEEP_TARGETS },
    THEME
  );

  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });

  await page.goto(BASE, { waitUntil: "networkidle2", timeout: 45000 });
  await page.waitForFunction(() => !!document.getElementById("briefOverlay"), { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => new Promise((r) => setTimeout(r, 900)));

  const out = {};

  out.prefix = await page.evaluate(() => (typeof state !== "undefined" && state ? state.currentUserId : "no-state"));
  out.overlay = await page.evaluate(() => !!document.getElementById("briefOverlay"));
  out.sections = await page.evaluate(() => {
    const p = document.getElementById("briefOverlay");
    if (!p) return null;
    const labels = Array.from(p.querySelectorAll(".brief-sec-label")).map((n) => n.textContent.trim());
    const rows = Array.from(p.querySelectorAll(".brief-row")).map((n) => n.textContent.replace(/\s+/g, " ").trim());
    return {
      labels,
      rows,
      duration: (p.querySelector("#briefDur") || {}).textContent || "",
      bedtime: (p.querySelector("#briefBed") || {}).value || "",
      wake: (p.querySelector("#briefWake") || {}).value || "",
      qualityOn: p.querySelectorAll(".brief-q.is-on").length,
      goals: Array.from(p.querySelectorAll(".brief-goal-title")).map((n) => n.textContent.trim()),
      money: (p.querySelector(".brief-money-val") || {}).textContent || "",
      title: (p.querySelector("#briefTitle") || {}).textContent || ""
    };
  });

  const shot1 = path.join(SHOTS, "brief-" + THEME + ".png");
  await page.screenshot({ path: shot1 });
  out.shot = shot1;

  // save the check-in
  await page.click("#briefStart");
  await page.evaluate(() => new Promise((r) => setTimeout(r, 700)));
  out.afterSave = await page.evaluate(() => ({
    overlayGone: !document.getElementById("briefOverlay"),
    seen: localStorage.getItem("haven-brief-seen") || "",
    sleep: JSON.parse(localStorage.getItem("haven-schedule-sleep") || "[]"),
    strip: !!document.querySelector(".brief-strip")
  }));

  // second open same day: no full brief, no strip (sleep logged)
  await page.goto(BASE, { waitUntil: "networkidle2", timeout: 45000 });
  await page.evaluate(() => new Promise((r) => setTimeout(r, 1200)));
  out.secondOpen = await page.evaluate(() => ({
    overlay: !!document.getElementById("briefOverlay"),
    strip: !!document.querySelector(".brief-strip")
  }));

  // strip appears when sleep is missing but the day was seen
  await page.evaluate(() => { localStorage.setItem("haven-schedule-sleep", "[]"); });
  await page.goto(BASE, { waitUntil: "networkidle2", timeout: 45000 });
  await page.evaluate(() => new Promise((r) => setTimeout(r, 1200)));
  out.stripCase = await page.evaluate(() => ({
    overlay: !!document.getElementById("briefOverlay"),
    strip: !!document.querySelector(".brief-strip")
  }));
  const shot2 = path.join(SHOTS, "brief-strip-" + THEME + ".png");
  await page.screenshot({ path: shot2 });
  out.stripShot = shot2;

  out.errors = errors.slice(0, 12);
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})();
