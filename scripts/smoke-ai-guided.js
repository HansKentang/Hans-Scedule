/* Smoke test: boot key pages and collect console/page errors. */
const puppeteer = require("puppeteer");
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const BASE = "http://127.0.0.1:8123/";
const PAGES = ["index.html?dev=true", "schedule.html?dev=true", "progress.html?dev=true", "goals.html?dev=true", "finance.html?dev=true", "gallery.html?dev=true", "premium.html?dev=true", "friends.html?dev=true"];
(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE, headless: "new",
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--window-size=1280,900"],
  });
  const results = {};
  for (const p of PAGES) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.evaluateOnNewDocument(() => {
      try { sessionStorage.setItem("haven-guest", "1"); } catch (e) {}
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    try {
      await page.goto(BASE + p, { waitUntil: "networkidle2", timeout: 45000 });
      await page.evaluate(() => new Promise((r) => setTimeout(r, 1500)));
    } catch (e) {
      errors.push("goto: " + e.message);
    }
    results[p] = errors;
    await page.close();
  }
  console.log(JSON.stringify(results, null, 2));
  await browser.close();
  const bad = Object.values(results).some((e) => e.length);
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error("SMOKE FAILED:", e); process.exit(1); });
