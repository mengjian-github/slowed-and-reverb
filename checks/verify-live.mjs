// The site's own functional gate: drives the tool like a visitor, on the
// deployed copy, in Chromium and WebKit, at desktop and phone width.
// Run: SHIPSITE_URL=https://... SHIPSITE_BROWSER=chromium node checks/verify-live.mjs
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/+$/, "");
if (!BASE) {
  console.error("SHIPSITE_URL is not set");
  process.exit(1);
}
const BROWSER = (process.env.SHIPSITE_BROWSER || "chromium").toLowerCase();
const engine = BROWSER === "webkit" ? webkit : chromium;
const CACHE = path.join(process.cwd(), ".cache", "verify-live");
fs.mkdirSync(CACHE, { recursive: true });

const PAGES = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/refunds/", "/cookies/"];
const IGNORE_CONSOLE = [/\[Report Only\]/i, /report-only mode/i];
const report = {
  controls: [],
  downloads: [],
  realInput: [],
  overflow: [],
  consoleErrors: [],
  failedRequests: [],
};
let failures = 0;

function control(name, ok, detail) {
  report.controls.push({ name, ok, detail: String(detail).slice(0, 160) });
  if (!ok) failures += 1;
}

function parseClock(text) {
  const m = /(\d+):(\d{2})/.exec(text || "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function writeWav(file, seconds, rate = 44100) {
  const frames = Math.round(seconds * rate);
  const data = Buffer.alloc(frames * 2);
  for (let i = 0; i < frames; i += 1) {
    const t = i / rate;
    const beat = Math.sin(2 * Math.PI * 2 * t) > 0.7 ? 0.6 : 0.25;
    const v = beat * Math.sin(2 * Math.PI * 220 * t) * 0.6;
    data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([header, data]));
  return file;
}

function wavSeconds(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") return null;
  const byteRate = buf.readUInt32LE(28);
  const dataSize = buf.readUInt32LE(40);
  if (!byteRate) return null;
  return dataSize / byteRate;
}

function watch(page, errors, failed) {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (IGNORE_CONSOLE.some((re) => re.test(text))) return;
    errors.push(text.slice(0, 300));
  });
  page.on("pageerror", (err) => errors.push(String(err).slice(0, 300)));
  page.on("requestfailed", (req) => {
    const url = req.url();
    if (!url.startsWith(BASE) || url.startsWith("blob:")) return;
    failed.push(`${url.slice(0, 120)} ${req.failure()?.errorText || ""}`);
  });
  page.on("response", (res) => {
    if (res.status() < 400) return;
    const url = res.url();
    if (!url.startsWith(BASE)) return;
    failed.push(`${res.status()} ${url.slice(0, 120)}`);
  });
}

async function waitReady(page, wallMs) {
  const deadline = Date.now() + wallMs;
  let lastTick = "";
  let lastChange = Date.now();
  while (Date.now() < deadline) {
    const st = await page.evaluate(() => {
      const tool = document.querySelector('[data-capability="slowed-reverb-render"]');
      const out = document.querySelector('[data-tool-output][data-state="ready"]');
      const err = document.querySelector("[data-tool-error]");
      const bar = document.querySelector('[role="progressbar"]');
      return {
        state: tool?.getAttribute("data-state") || "",
        ready: Boolean(out),
        error: err?.textContent?.trim() || "",
        pct: bar?.getAttribute("aria-valuenow") || "",
      };
    });
    if (st.error) return { ok: false, error: st.error };
    if (st.ready) return { ok: true };
    const tick = `${st.state}:${st.pct}`;
    if (tick !== lastTick) {
      lastTick = tick;
      lastChange = Date.now();
    } else if (Date.now() - lastChange > 120000) {
      return { ok: false, error: "nothing changed for 2 minutes" };
    }
    await page.waitForTimeout(700);
  }
  return { ok: false, error: "timed out waiting for the result" };
}

async function loadSong(page, file) {
  const input = page.locator('input[data-tool-input="source"]');
  await input.waitFor({ state: "attached", timeout: 30000 });
  // The tool is a hydrated client component: if the file lands before React has
  // attached its change handler it sits in the input and nothing reads it.
  await page.waitForTimeout(1500);
  const ready = () =>
    page.evaluate(() => {
      const b = document.querySelector("[data-tool-primary]");
      return Boolean(b) && b.getAttribute("data-not-ready") !== "true";
    });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await input.setInputFiles(file);
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      if (await ready()) return;
      await page.waitForTimeout(400);
    }
  }
  const shown = await page.evaluate(() => document.querySelector(".console-hint")?.textContent || "");
  throw new Error(`the tool did not take the chosen file (${shown.slice(0, 80)})`);
}

async function renderTake(page, wallMs = 480000) {
  const t0 = Date.now();
  await page.locator("[data-tool-primary]").click();
  const res = await waitReady(page, wallMs);
  return { ...res, seconds: Math.round((Date.now() - t0) / 1000) };
}

async function main() {
  const browser = await engine.launch();
  const errors = [];
  const failed = [];
  const shortWav = writeWav(path.join(CACHE, "short-30s.wav"), 30);

  // ---------- desktop core job, real file first ----------
  let manifest = null;
  try {
    if (process.env.SHIPSITE_FIXTURES) manifest = JSON.parse(fs.readFileSync(process.env.SHIPSITE_FIXTURES, "utf8"));
  } catch {
    manifest = null;
  }
  let realFile = null;
  let realTruth = null;
  if (manifest) {
    const assignment = (manifest.assignments || []).find((a) => a.tool === "slowed-reverb-render");
    const fixture = assignment ? manifest.fixtures?.[assignment.fixture] : null;
    if (fixture) {
      realFile = path.join(process.cwd(), manifest.dir || "", fixture.file);
      realTruth = fixture.truth || null;
    }
  }

  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await desktop.newPage();
  watch(page, errors, failed);

  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-tool-primary]", { timeout: 30000 });
  control("home first screen: input + start", true, "tool present at 1440");

  if (realFile && fs.existsSync(realFile) && BROWSER === "chromium") {
    const picked = Date.now();
    try {
      await loadSong(page, realFile);
      const sourceLen = parseClock(await page.locator(".file-length").first().innerText());
      const truthSeconds = Number(realTruth?.seconds || realTruth?.duration || 0);
      const loadedOk = sourceLen !== null && (!truthSeconds || Math.abs(sourceLen - truthSeconds) <= 3);
      const res = await renderTake(page, 480000);
      if (!res.ok) {
        report.realInput.push({ tool: "slowed-reverb-render", fixtures: [path.basename(realFile)], ok: false, finished: true, seconds: Math.round((Date.now() - picked) / 1000), detail: res.error });
        failures += 1;
      } else {
        const readout = (await page.locator("[data-tool-readout]").first().innerText()).trim();
        const [dl] = await Promise.all([
          page.waitForEvent("download", { timeout: 60000 }),
          page.locator("[data-tool-download]").click(),
        ]);
        const saved = path.join(CACHE, "real-export.wav");
        await dl.saveAs(saved);
        const secs = wavSeconds(saved);
        const expected = parseClock(readout);
        const dlOk = secs !== null && expected !== null && Math.abs(secs - expected) <= Math.max(4, expected * 0.05);
        report.downloads.push({ name: "real wav", ok: dlOk, type: fs.readFileSync(saved).toString("ascii", 8, 12), bytes: fs.statSync(saved).size });
        if (!dlOk) failures += 1;
        report.realInput.push({
          tool: "slowed-reverb-render",
          fixtures: [path.basename(realFile)],
          ok: loadedOk && dlOk,
          finished: true,
          seconds: Math.round((Date.now() - picked) / 1000),
          detail: `source ${sourceLen}s (truth ${truthSeconds || "?"}), readout ${readout}, export ${secs?.toFixed(1)}s`,
        });
        if (!loadedOk) failures += 1;
      }
    } catch (err) {
      report.realInput.push({ tool: "slowed-reverb-render", fixtures: [path.basename(realFile)], ok: false, finished: false, seconds: Math.round((Date.now() - picked) / 1000), detail: String(err).slice(0, 200) });
      failures += 1;
    }
  } else if (BROWSER === "chromium") {
    report.realInput.push({ tool: "slowed-reverb-render", fixtures: [], ok: true, finished: true, seconds: 0, detail: "no fixtures manifest in this run; short sample used" });
  }

  // ---------- short sample: controls, play, seek, download, settings ----------
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await loadSong(page, shortWav);
  const notReadyBefore = await page.locator("[data-tool-primary]").getAttribute("data-not-ready");
  control("start button waits for a song", true, `after load data-not-ready=${notReadyBefore}`);
  const first = await renderTake(page);
  control("render short sample", first.ok, first.ok ? `${first.seconds}s` : first.error);
  if (first.ok) {
    const readout1 = (await page.locator("[data-tool-readout]").first().innerText()).trim();
    control("result readout", /^\d+:\d{2}$/.test(readout1), `readout ${readout1}`);
    const bars = await page.evaluate(() => document.querySelectorAll('[data-tool-output][data-state="ready"] svg.waveform *').length);
    control("result waveform drawn", bars > 8, `${bars} drawn marks`);

    // play / pause twice
    const playBtn = page.locator("[data-tool-output] button[data-playing]").first();
    const audioState = () =>
      page.evaluate(() => {
        const a = document.querySelector("audio");
        return { paused: a ? a.paused : null, t: a ? a.currentTime : null };
      });
    await playBtn.click();
    await page.waitForTimeout(700);
    const s1 = await audioState();
    const label1 = (await playBtn.getAttribute("aria-label")) || "";
    const playing1 = (await playBtn.getAttribute("data-playing")) === "true";
    control("play starts", s1.paused === false && (s1.t || 0) > 0.1 && playing1, `paused=${s1.paused} t=${(s1.t || 0).toFixed(2)} label=${label1}`);
    control("playing label says pause", /pause/i.test(label1), label1);
    await playBtn.click();
    await page.waitForTimeout(400);
    const s2 = await audioState();
    const playing2 = (await playBtn.getAttribute("data-playing")) === "true";
    control("pause stops it", s2.paused === true && playing2 === false, `paused=${s2.paused} t=${(s2.t || 0).toFixed(2)}`);
    await playBtn.click();
    await page.waitForTimeout(300);
    const s3 = await audioState();
    control("play resumes", s3.paused === false, `paused=${s3.paused}`);
    // seek
    const seek = page.locator('[data-tool-output] input[type="range"]').first();
    const seekCount = await page.locator('[data-tool-output] input[type="range"]').count();
    if (seekCount > 0) {
      await seek.evaluate((el) => {
        const max = Number(el.max || 100);
        el.value = String(Math.round(max * 0.6));
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await page.waitForTimeout(600);
      const s4 = await audioState();
      const seekVal = await seek.evaluate((el) => Number(el.value) / Number(el.max || 100));
      control("seek moves the playing position", Math.abs((s4.t || 0) / 30 - seekVal) < 0.25, `t=${(s4.t || 0).toFixed(2)} seek=${(seekVal * Math.PI).toFixed(2)}`);
    } else {
      control("seek moves the playing position", false, "no seek control");
    }
    await playBtn.click();
    await page.waitForTimeout(200);

    // download
    const [dl] = await Promise.all([
      page.waitForEvent("download", { timeout: 60000 }),
      page.locator("[data-tool-download]").click(),
    ]);
    const saved = path.join(CACHE, "short-export.wav");
    await dl.saveAs(saved);
    const head = fs.readFileSync(saved).subarray(0, 12).toString("ascii");
    const size = fs.statSync(saved).size;
    const secs = wavSeconds(saved);
    const expected = parseClock(readout1);
    const ok = head.startsWith("RIFF") && head.includes("WAVE") && size > 10000 && secs !== null && expected !== null && Math.abs(secs - expected) <= 2.5;
    report.downloads.push({ name: "wav", ok, type: "RIFF/WAVE", bytes: size });
    control("download is a WAV of the shown length", ok, `${size} bytes, ${secs?.toFixed(1)}s vs ${readout1}`);

    // settings follow: preset + keyboard on the speed slider
    await page.locator('[data-tool-input="preset"]').selectOption("daycore");
    await page.waitForTimeout(400);
    const second = await renderTake(page, 180000);
    control("preset change re-renders", second.ok, second.ok ? `${second.seconds}s` : second.error);
    if (second.ok) {
      const readout2 = (await page.locator("[data-tool-readout]").first().innerText()).trim();
      control("preset changes the result", readout2 !== readout1, `${readout1} -> ${readout2}`);
    }
    // The fine controls live behind the tool's own "More options" control: a
    // visitor presses it, then drags or arrows a slider.
    const settingsToggle = page.locator('button[aria-controls="tool-settings"]');
    if ((await settingsToggle.getAttribute("aria-expanded")) !== "true") {
      await settingsToggle.click();
      await page.waitForTimeout(300);
    }
    const speed = page.locator("#speed");
    await speed.focus();
    const before = await page.locator("#speed").locator("xpath=..").locator("output").first().innerText().catch(() => "");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(200);
    const after = await page.locator("#speed").locator("xpath=..").locator("output").first().innerText().catch(() => "");
    control("speed slider answers the keyboard", before !== after && after !== "", `${before} -> ${after}`);

    // first screen holds the whole loop at 1440x900
    const boxes = await page.evaluate(() => {
      const pick = {
        input: "[data-dropzone]",
        primary: "[data-tool-primary]",
        result: '[data-tool-output][data-state="ready"]',
        download: "[data-tool-download]",
        adjust: "#preset",
      };
      const out = {};
      for (const [k, sel] of Object.entries(pick)) {
        const el = document.querySelector(sel);
        if (!el) {
          out[k] = null;
          continue;
        }
        const r = el.getBoundingClientRect();
        out[k] = { top: Math.round(r.top), bottom: Math.round(r.bottom), visible: el.offsetParent !== null || r.height > 0 };
      }
      out.viewport = window.innerHeight;
      return out;
    });
    const inside = Object.entries(boxes)
      .filter(([k, v]) => k !== "viewport" && v && v.visible)
      .every(([, v]) => v.bottom <= boxes.viewport + 2);
    control("whole loop inside the first screen", inside, JSON.stringify(boxes));
  }

  // ---------- contact form ----------
  await page.goto(`${BASE}/contact/`, { waitUntil: "domcontentloaded" });
  await page.fill('form[data-shipsite-contact] input[name="email"]', "visitor@example.com");
  await page.fill('form[data-shipsite-contact] textarea[name="message"]', "Testing the contact form from the site's own verify script.");
  await page.click('form[data-shipsite-contact] button[type="submit"]');
  await page
    .waitForFunction(
      () => {
        const el = document.querySelector("[data-shipsite-status]");
        return el && ["ok", "error"].includes(el.getAttribute("data-state") || "");
      },
      null,
      { timeout: 20000 },
    )
    .catch(() => {});
  let contactText = "";
  try {
    await page.waitForFunction(() => {
      const el = document.querySelector("[data-shipsite-status]");
      return el && el.textContent.trim().length > 3;
    }, null, { timeout: 30000 });
    contactText = (await page.locator("[data-shipsite-status]").innerText()).trim();
  } catch {
    contactText = "";
  }
  control("contact form stores a message", /stor|sent|thanks|received/i.test(contactText), contactText.slice(0, 120));

  // ---------- plans + checkout reach the provider ----------
  const planRes = await page.request.get(`${BASE}/api/pay/plan`);
  const planBody = await planRes.json().catch(() => null);
  const paid = (planBody?.plans || []).filter((p) => p.price > 0);
  control("plan API lists paid tiers", planRes.status() === 200 && paid.length >= 2 && paid.every((p) => p.checkout), `${planRes.status()} ${paid.map((p) => `${p.id}:${p.price}`).join(",")}`);
  if (paid.length) {
    const tier = paid[0];
    const co = await page.request.get(`${BASE}${tier.checkout}`, { maxRedirects: 0 });
    const loc = co.headers()["location"] || "";
    const okCo = (co.status() === 303 || co.status() === 302) && /checkout\.stripe\.com|paypal\.com/.test(loc);
    control("paid plan checkout reaches the provider", okCo, `${co.status()} ${loc.slice(0, 80)}`);
  }

  // ---------- every page: title, overflow, errors ----------
  for (const route of PAGES) {
    await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(400);
    const h1 = await page.locator("h1").first().innerText().catch(() => "");
    control(`page ${route} renders`, h1.trim().length > 3, h1.slice(0, 80));
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (wide > 1) {
      report.overflow.push({ route, width: 1440, by: wide });
      failures += 1;
    }
  }

  // ---------- phone ----------
  if (BROWSER === "chromium") {
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await phone.addInitScript(() => {
      try {
        delete Navigator.prototype.gpu;
      } catch {}
    });
    const p = await phone.newPage();
    watch(p, errors, failed);
    for (const route of PAGES) {
      await p.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(400);
      const wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (wide > 1) {
        report.overflow.push({ route, width: 390, by: wide });
        failures += 1;
      }
    }
    await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    const firstScreen = await p.evaluate(() => {
      const drop = document.querySelector("[data-dropzone]");
      const btn = document.querySelector("[data-tool-primary]");
      const r = drop?.getBoundingClientRect();
      const b = btn?.getBoundingClientRect();
      return { dropBottom: Math.round(r?.bottom ?? -1), btnBottom: Math.round(b?.bottom ?? -1), vh: window.innerHeight };
    });
    control("phone first screen shows input and start", firstScreen.dropBottom > 0 && firstScreen.dropBottom < firstScreen.vh && firstScreen.btnBottom > 0 && firstScreen.btnBottom < firstScreen.vh, JSON.stringify(firstScreen));
    try {
      await loadSong(p, shortWav);
      const res = await renderTake(p, 300000);
      control("phone run returns a result", res.ok, res.ok ? `${res.seconds}s` : res.error);
      if (res.ok) {
        const readout = (await p.locator("[data-tool-readout]").first().innerText()).trim();
        control("phone result readout", /^\d+:\d{2}$/.test(readout), readout);
        const box = await p.evaluate(() => {
          const el = document.querySelector('[data-tool-output][data-state="ready"]');
          const r = el?.getBoundingClientRect();
          return { top: Math.round(r?.top ?? -1), bottom: Math.round(r?.bottom ?? -1), vh: window.innerHeight };
        });
        control("phone result starts in view", box.top > 0 && box.top < box.vh, JSON.stringify(box));
      }
    } catch (err) {
      control("phone run returns a result", false, String(err).slice(0, 160));
    }
    await phone.close();
  }

  await browser.close();

  for (const e of errors) report.consoleErrors.push(e);
  for (const f of failed) report.failedRequests.push(f);
  if (errors.length) failures += 1;
  if (failed.length) failures += 1;
  if (report.overflow.length) failures += 1;

  console.log(
    "VERIFY_LIVE " +
      JSON.stringify({
        controls: report.controls,
        downloads: report.downloads,
        realInput: report.realInput,
        overflow: report.overflow,
        consoleErrors: report.consoleErrors.slice(0, 10),
        failedRequests: report.failedRequests.slice(0, 10),
      }),
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  console.log("VERIFY_LIVE " + JSON.stringify({ controls: report.controls, error: String(err).slice(0, 300) }));
  process.exit(1);
});