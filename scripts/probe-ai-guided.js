/* Probe the ChickBot AI-shaped flows on the real app, no network needed.
   A compliant stubbed model plays the ask-first contract; a misbehaving stub
   verifies the palette card is the safety net.
   Run: NODE_PATH="C:/Users/ASUS/node_modules" node scripts/probe-ai-guided.js */
const puppeteer = require("puppeteer");

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const URL = "http://127.0.0.1:8123/index.html?dev=true";

function makeStub(scenario) {
  return `
    window.__scenario = ${JSON.stringify(scenario)};
    window.__turn = 0;
    window.callAIAgent = async function (text) {
      window.__turn++;
      const turn = window.__turn;
      if (window.__scenario === "algorithms") {
        if (turn === 1) return { text: "Nice. Which category should it go under?", actions: [{ type: "askUser", data: { question: "Which category should Algorithms go under?", field: "choice", options: [{ label: "Math" }, { label: "Physics" }, { label: "Bio" }] } }], usage: null };
        return { text: "Got it.", actions: [{ type: "createSubcategory", data: { category: "Math", name: "Algorithms" } }], usage: null };
      }
      if (turn === 1) return { text: "What are we making?", actions: [{ type: "askUser", data: { question: "What are we making?", field: "choice", options: [{ label: "A new category" }, { label: "A subcategory inside another one" }] } }], usage: null };
      if (turn === 2) return { text: "What are we calling them?", actions: [{ type: "askUser", data: { question: "What should I call them?", field: "choice", options: [{ label: "Gym" }, { label: "Gym, Reading" }] } }], usage: null };
      return { text: "Setting them up.", actions: [{ type: "createCategory", data: { label: "Gym" } }, { type: "createCategory", data: { label: "Reading" } }], usage: null };
    };
    window.getProviderOrder = () => ["nvidia"];
    window.getProviderKey = () => "probe-key";
    window.getChickBotProfile = () => ({ name: "Kai", introDone: true });
  `;
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: "new",
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--window-size=1280,900"],
  });

  const collected = {};
  async function freshPage() {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.evaluateOnNewDocument(() => {
      try { sessionStorage.setItem("haven-guest", "1"); } catch (e) {}
      try {
        localStorage.setItem("haven-ai-permissions", JSON.stringify({ arrange: true, content: true, schedule: true, bulkDelete: false, pills: true, hubText: true }));
        localStorage.removeItem("haven-schedule-categories");
        localStorage.removeItem("haven-subcategories");
        localStorage.removeItem("haven-custom-tags");
      } catch (e) {}
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    await page.goto(URL, { waitUntil: "networkidle2", timeout: 45000 });
    await page.evaluate(() => new Promise((r) => setTimeout(r, 1500)));
    return { page, errors };
  }

  async function openSendAndWait(page, text) {
    const isOpen = await page.evaluate(() => {
      const p = document.getElementById("aiChatPanel");
      return p && p.classList.contains("open") && !p.classList.contains("hidden");
    });
    if (!isOpen) {
      await page.keyboard.down("Control");
      await page.keyboard.press("KeyI");
      await page.keyboard.up("Control");
      await page.evaluate(() => new Promise((r) => setTimeout(r, 600)));
    }
    await page.click("#aiChatInput");
    await page.type("#aiChatInput", text);
    await page.click("#aiChatSend");
    await page.evaluate(() => new Promise((r) => setTimeout(r, 700)));
  }

  async function lastBubbles(page) {
    return page.evaluate(() => {
      const msgs = document.querySelectorAll(".ai-message-assistant .ai-bubble");
      return Array.from(msgs).map((m) => m.textContent.trim().replace(/\s+/g, " "));
    });
  }
  async function clickLastAskChoice(page, match) {
    return page.evaluate((m) => {
      const msgs = document.querySelectorAll(".ai-message-assistant .ai-bubble");
      for (let i = msgs.length - 1; i >= 0; i--) {
        const btns = msgs[i].querySelectorAll(".ai-ask-choice, .ai-ask-swatch");
        const btn = Array.from(btns).find((b) => !m || (b.textContent || "").trim().includes(m));
        if (btn) { btn.click(); return btn.textContent.trim(); }
      }
      return null;
    }, match);
  }

  // A1: compliant model asks first; palette card confirms
  {
    const { page, errors } = await freshPage();
    await page.evaluate(makeStub("gym"));
    await openSendAndWait(page, "make me pills for gym and reading");
    collected.A1_firstCard = (await lastBubbles(page)).pop();
    const q1 = await clickLastAskChoice(page, "A new category");
    collected.A1_q1Tapped = q1;
    await page.evaluate(() => new Promise((r) => setTimeout(r, 700)));
    collected.A1_secondCard = (await lastBubbles(page)).pop();
    await clickLastAskChoice(page, "Gym, Reading");
    await page.evaluate(() => new Promise((r) => setTimeout(r, 800)));
    collected.A1_askChipsDisabled = await page.evaluate(() =>
      Array.from(document.querySelectorAll(".ai-ask-choice")).every((b) => b.disabled)
    );
    collected.A1_builderRows = await page.$$eval(".ai-pill-row", (els) => els.length);
    collected.A1_colorPreselected = await page.$$eval(".ai-pill-row", (rows) => rows.map((r) => !!r.querySelector(".ai-swatch.is-on")));
    await page.click(".ai-pill-auto");
    await page.click(".ai-plan-confirm");
    await page.evaluate(() => new Promise((r) => setTimeout(r, 800)));
    collected.A1_created = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("haven-schedule-categories") || "[]").map((c) => c.label)
    );
    collected.A1_summary = await page.evaluate(() =>
      Array.from(document.querySelectorAll(".ai-bubble")).filter((el) => /Created category/i.test(el.innerHTML)).length
    );
    collected.A1_errors = errors;
    await page.close();
  }

  // A2: same flow, but Cancel at the palette card -> nothing created
  {
    const { page, errors } = await freshPage();
    await page.evaluate(makeStub("gym"));
    await openSendAndWait(page, "make me pills for gym and reading");
    await clickLastAskChoice(page, "A new category");
    await page.evaluate(() => new Promise((r) => setTimeout(r, 700)));
    await clickLastAskChoice(page, "Gym, Reading");
    await page.evaluate(() => new Promise((r) => setTimeout(r, 800)));
    await page.click(".ai-plan-cancel");
    await page.evaluate(() => new Promise((r) => setTimeout(r, 500)));
    collected.A2_created = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("haven-schedule-categories") || "[]").length
    );
    collected.A2_errors = errors;
    await page.close();
  }

  // A3: subcategory flow - model asks which parent
  {
    const { page, errors } = await freshPage();
    await page.evaluate(makeStub("algorithms"));
    await openSendAndWait(page, "add a pill called Algorithms under Math");
    collected.A3_firstCard = (await lastBubbles(page)).pop();
    await clickLastAskChoice(page, "Math");
    await page.evaluate(() => new Promise((r) => setTimeout(r, 800)));
    collected.A3_hadPlanBar = await page.evaluate(() => !!document.querySelector(".ai-plan-bar"));
    collected.A3_rowKind = await page.$eval(".ai-pill-row", (el) => el.getAttribute("data-kind")).catch(() => null);
    collected.A3_swatchesHidden = await page.$eval(".ai-pill-row .ai-pill-swatches", (el) => getComputedStyle(el).display).catch(() => "missing");
    collected.A3_parent = await page.$eval(".ai-pill-parent", (el) => el.value).catch(() => null);
    await page.evaluate(() => { const b = document.querySelector(".ai-plan-confirm"); if (b) b.click(); });
    await page.evaluate(() => new Promise((r) => setTimeout(r, 800)));
    collected.A3_mathSubcategories = await page.evaluate(() => {
      try { return JSON.parse(localStorage.getItem("haven-subcategories") || "{}").math || []; } catch (e) { return "ERR"; }
    });
    collected.A3_errors = errors;
    await page.close();
  }

  // A4: misbehaving model (no asking) - palette card is the safety net
  {
    const { page, errors } = await freshPage();
    await page.evaluate(`
      window.callAIAgent = async function () {
        return { text: "Here you go.", actions: [
          { type: "createCategory", data: { label: "Gym" } },
          { type: "createCategory", data: { label: "Reading" } },
        ], usage: null };
      };
      window.getProviderOrder = () => ["nvidia"];
      window.getProviderKey = () => "probe-key";
      window.getChickBotProfile = () => ({ name: "Kai", introDone: true });
    `);
    await openSendAndWait(page, "make me pills for gym and reading");
    collected.A4_builderAppeared = await page.$$eval(".ai-pill-row", (els) => els.length);
    collected.A4_colorPreselected = await page.$$eval(".ai-pill-row", (rows) => rows.map((r) => !!r.querySelector(".ai-swatch.is-on")));
    await page.click(".ai-pill-auto");
    const picked = await page.$$eval(".ai-pill-row", (rows) => rows.map((r) => (r.querySelector(".ai-swatch.is-on") || {}).getAttribute("data-swatch")));
    await page.click(".ai-plan-confirm");
    await page.evaluate(() => new Promise((r) => setTimeout(r, 800)));
    collected.A4_picked = picked;
    collected.A4_created = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("haven-schedule-categories") || "[]").map((c) => ({ label: c.label, color: c.color }))
    );
    collected.A4_errors = errors;
    await page.close();
  }

  // B: no key at all -> honest "add a key" message
  {
    const { page, errors } = await freshPage();
    await openSendAndWait(page, "hello there, what can you do?");
    collected.B_noKey = await lastBubbles(page);
    collected.B_setupBtn = await page.evaluate(() => !!document.getElementById("aiSetupInlineBtn"));
    collected.B_errors = errors;
    await page.close();
  }

  // C: permission gates
  {
    const { page, errors } = await freshPage();
    collected.C_hubTextGate = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem("haven-ai-permissions") || "{}");
      saved.hubText = false;
      localStorage.setItem("haven-ai-permissions", JSON.stringify(saved));
      const g = guardAIAction({ type: "addWidgetItem", data: { widget: "todos", text: "x" } }, getAIPermissions());
      saved.hubText = true;
      localStorage.setItem("haven-ai-permissions", JSON.stringify(saved));
      return g.allowed === false;
    });
    collected.C_pillsGate = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem("haven-ai-permissions") || "{}");
      saved.pills = false;
      localStorage.setItem("haven-ai-permissions", JSON.stringify(saved));
      const g = guardAIAction({ type: "createCategory", data: { label: "Gated" } }, getAIPermissions());
      saved.pills = true;
      localStorage.setItem("haven-ai-permissions", JSON.stringify(saved));
      return g.allowed === false;
    });
    collected.C_errors = errors;
    await page.close();
  }

  console.log(JSON.stringify(collected, null, 2));
  await browser.close();
  const bad = Object.values(collected).flatMap((v) => (v && v.errors ? v.errors : []));
  if (bad.length) process.exitCode = 1;
})().catch((e) => { console.error("PROBE FAILED:", e); process.exit(1); });
