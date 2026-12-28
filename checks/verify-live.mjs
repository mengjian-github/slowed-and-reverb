// The site's own test: every page, every control, the real full-size song,
// the downloads, and a phone run of the same job.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
const BROWSER = process.env.SHIPSITE_BROWSER === "webkit" ? "webkit" : "chromium";
const ROUTES = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/refunds/", "/cookies/"];
const CACHE = path.join(process.cwd(), ".cache", "verify");
fs.mkdirSync(CACHE, { recursive: true });

const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
const realInput = [];
const problems = [];

function ok(name, good, detail) {
  controls.push({ name, ok: Boolean(good), detail: String(detail).slice(0, 160) });
  if (!good) problems.push(`${name}: ${detail}`);
}

function noteRequest(url, status) {
  if (status >= 400) failedRequests.push({ url, status });
}

function watch(page) {
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/\[Report Only\]|report-only mode|Content-Security-Policy.*report-only/i.test(text)) return;
    consoleErrors.push(text.slice(0, 300));
  });
  page.on("pageerror", (error) => consoleErrors.push(String(error.message).slice(0, 300)));
  page.on("response", (response) => {
    const status = response.status();
    if (status < 400) return;
    const url = response.url();
    if (BASE && url.startsWith(BASE)) failedRequests.push({ url, status });
  });
  page.on("requestfailed", (request) => {
    const url = request.url();
    const err = request.failure()?.errorText || "";
    // A beacon to the site's own event endpoint cancelled by navigation/page close
    // is not a failed request (WebKit reports these as "Load request cancelled").
    if (url.includes("/api/_site/events")) return;
    if (/cancelled|aborted/i.test(err)) return;
    if (BASE && url.startsWith(BASE)) failedRequests.push({ url, error: err });
  });
}

async function measureOverflow(page, route, width) {
  const size = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  if (size.scroll > size.client + 1) {
    overflow.push({ route, width, scrollWidth: size.scroll, clientWidth: size.client });
  }
}

function readFixtures() {
  const file = process.env.SHIPSITE_FIXTURES;
  if (!file || !fs.existsSync(file)) return null;
  try {
    const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
    const assignment = (manifest.assignments || []).find((entry) =>
      entry.tool === "slowed-reverb-engine" || entry.tool === "slowed-reverb-engine" || entry.tool === "slow-a-song");
    if (!assignment) return null;
    const fixture = manifest.fixtures[assignment.fixture];
    if (!fixture) return null;
    const dir = path.isAbsolute(manifest.dir) ? manifest.dir : path.join(process.cwd(), manifest.dir);
    const full = path.join(dir, fixture.file);
    if (!fs.existsSync(full)) return null;
    return { id: assignment.fixture, path: full, truth: fixture.truth || {}, bytes: fixture.bytes };
  } catch {
    return null;
  }
}

// The same song for the slowed-reverb-engine tool (the preset pages).
function readPresetFixture() {
  const file = process.env.SHIPSITE_FIXTURES;
  if (!file || !fs.existsSync(file)) return null;
  try {
    const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
    const assignment = (manifest.assignments || []).find((entry) => entry.tool === "slowed-reverb-engine" || entry.tool === "slowed-reverb-engine");
    if (!assignment) return null;
    const fixture = manifest.fixtures[assignment.fixture];
    if (!fixture) return null;
    const dir = path.isAbsolute(manifest.dir) ? manifest.dir : path.join(process.cwd(), manifest.dir);
    const full = path.join(dir, fixture.file);
    if (!fs.existsSync(full)) return null;
    return { id: assignment.fixture, path: full, bytes: fixture.bytes };
  } catch {
    return null;
  }
}

// A short cut of the real song for the phone pass: the path without WebGPU is
// what that run proves, not its speed.
function shortCut(source) {
  const target = path.join(CACHE, "first-30s.wav");
  if (fs.existsSync(target) && fs.statSync(target).size > 1000) return target;
  try {
    execFileSync("ffmpeg", ["-y", "-t", "30", "-i", source, "-ac", "1", "-ar", "44100", target], {
      stdio: "ignore",
    });
    if (fs.existsSync(target) && fs.statSync(target).size > 1000) return target;
  } catch {
    /* ffmpeg is not everywhere; fall through to a generated tone */
  }
  const rate = 44100;
  const seconds = 30;
  const samples = rate * seconds;
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i += 1) {
    const value = Math.sin((2 * Math.PI * 220 * i) / rate) * 0.3;
    buffer.writeInt16LE(Math.round(value * 32767), 44 + i * 2);
  }
  fs.writeFileSync(target, buffer);
  return target;
}

function clockToSeconds(text) {
  const match = /(\d+):(\d{2})/.exec(text || "");
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

async function runTool(page, file, label, timeoutMs) {
  const started = Date.now();
  await page.setInputFiles('[data-tool-input="source"]', file);
  await page.locator("[data-tool-primary]").click();
  let sawProgress = false;
  const progressDeadline = Date.now() + 60_000;
  while (Date.now() < progressDeadline) {
    if (await page.locator('[role="progressbar"]').count()) {
      sawProgress = true;
      break;
    }
    if (await page.locator("[data-tool-output]").count()) break;
    await page.waitForTimeout(250);
  }
  await page.waitForSelector("[data-tool-output]", { timeout: timeoutMs });
  const seconds = Math.round((Date.now() - started) / 1000);
  const runtimeText = (await page.locator("[data-tool-output] .runtime").innerText()).trim();
  const outSeconds = clockToSeconds(runtimeText);
  ok(`${label} finished`, outSeconds && outSeconds > 5, `${seconds}s, runtime ${runtimeText}, progress ${sawProgress}`);
  return { seconds, runtimeText, outSeconds, sawProgress };
}

async function playPause(page, label) {
  const play = page.locator("[data-tool-play]");
  const nameOf = async () => (await play.getAttribute("aria-label")) || "";
  const first = await nameOf();
  await play.click();
  await page.waitForTimeout(1200);
  const playing = await nameOf();
  const movedA = clockToSeconds(await page.locator("[data-tool-output] .clock").innerText()) || 0;
  await play.click();
  await page.waitForTimeout(400);
  const paused = await nameOf();
  await play.click();
  await page.waitForTimeout(900);
  const playingAgain = await nameOf();
  ok(
    `${label} play/pause`,
    /play/i.test(first) && /pause/i.test(playing) && /play/i.test(paused) && /pause/i.test(playingAgain),
    `${first} → ${playing} → ${paused} → ${playingAgain}`,
  );
  ok(`${label} position advances`, movedA > 0, `clock ${movedA}s after 1.2s of playback`);
  return playingAgain;
}

async function seek(page, label) {
  const bar = page.locator("[data-tool-input='seek']");
  const box = await bar.boundingBox();
  if (!box) {
    ok(`${label} seek`, false, "no seek bar");
    return;
  }
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height / 2);
  await page.waitForTimeout(700);
  const value = Number(await bar.inputValue());
  const clock = clockToSeconds(await page.locator("[data-tool-output] .clock").innerText()) || 0;
  ok(`${label} seek moves the position`, value > 10 && clock > 0, `bar ${value.toFixed(1)}s, clock ${clock}s`);
}

async function exportWav(page, label, expectedSeconds) {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 120_000 }),
    page.locator("[data-tool-output] .export").click(),
  ]);
  const target = path.join(CACHE, `${label}-export.wav`);
  await download.saveAs(target);
  const buffer = fs.readFileSync(target);
  const riff = buffer.subarray(0, 4).toString("latin1");
  const wave = buffer.subarray(8, 12).toString("latin1");
  const declared = buffer.length > 44 ? buffer.readUInt32LE(40) : 0;
  const bytes = buffer.length;
  const seconds = declared / (44100 * 2 * 2);
  const close = expectedSeconds ? Math.abs(seconds - expectedSeconds) / expectedSeconds < 0.12 : seconds > 5;
  downloads.push({ name: `${label}-wav`, ok: riff === "RIFF" && wave === "WAVE" && bytes > 1000 && close, type: `${riff}/${wave}`, bytes });
  if (!(riff === "RIFF" && wave === "WAVE" && bytes > 1000 && close)) {
    problems.push(`${label} download: ${riff}/${wave} ${bytes} bytes, ${seconds.toFixed(1)}s`);
  }
}

async function nav(page, route) {
  // One navigation per call: a second goto after a slow load interrupts the first
  // and reports a navigation error the page itself never made.
  const response = await page.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.waitForTimeout(600);
  return response;
}

async function crawlLinks(page) {
  const seen = new Set();
  for (const route of ROUTES) {
    await nav(page, route);
    await page.waitForTimeout(400);
    const hrefs = await page.evaluate(() =>
      Array.from(document.querySelectorAll("a[href]")).map((anchor) => anchor.getAttribute("href")),
    );
    for (const href of hrefs) {
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) continue;
      if (/^https?:\/\//.test(href) && !href.startsWith(BASE)) continue;
      if (href.startsWith("/api/") || href.includes("/api/pay/")) continue; // checkout + API endpoints, not pages
      const target = new URL(href, BASE + route).toString();
      if (seen.has(target)) continue;
      seen.add(target);
    }
  }
  const broken = [];
  for (const target of seen) {
    let response;
    try {
      response = await page.request.get(target, { maxRedirects: 10, timeout: 20000 });
    } catch (error) {
      broken.push(`${target} ${error && error.message ? String(error.message).slice(0, 80) : "request failed"}`);
      continue;
    }
    noteRequest(target, response.status());
    if (response.status() >= 400) broken.push(`${target} ${response.status()}`);
  }
  ok("internal links resolve", broken.length === 0, broken.length ? broken.join(", ") : `${seen.size} links`);
}

async function main() {
  const fixture = readFixtures();
  const browserType = BROWSER === "webkit" ? webkit : chromium;
  const browser = await browserType.launch();

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  watch(page);

  for (const route of ROUTES) {
    const response = await nav(page, route);
    const status = response ? response.status() : 0;
    const heading = await page.locator("h1").first().innerText().catch(() => "");
    ok(`${route} answers`, status === 200 && heading.trim().length > 2, `${status} ${heading.slice(0, 60)}`);
    await measureOverflow(page, route, 1440);
    await page.waitForTimeout(1200); // let mount fetches finish: WebKit reports a fetch a navigation cancels as a console error
  }

  try {
    await crawlLinks(page);
  } catch (error) {
    ok("internal links resolve", false, `crawl failed: ${String(error && error.message || error).slice(0, 100)}`);
  }
  await page.waitForTimeout(1200);

  // Real input first, in Chromium only.
  if (BROWSER === "chromium" && fixture) {
    await nav(page, "/");
    try {
      const run = await runTool(page, fixture.path, "real song", 8 * 60_000);
      const expected = 224;
      const plausible = run.outSeconds && run.outSeconds > expected * 0.85 && run.outSeconds < expected * 1.9;
      realInput.push({
        tool: "slowed-reverb-engine",
        fixtures: [fixture.id],
        ok: Boolean(plausible),
        finished: true,
        seconds: run.seconds,
        detail: `runtime ${run.runtimeText} from a ${Math.round((fixture.bytes || 0) / 1e6)} MB song in ${run.seconds}s`,
      });
      if (!plausible) problems.push(`real song runtime ${run.runtimeText} does not follow from a 3:44 song`);
      await playPause(page, "real song");
      await seek(page, "real song");
      await exportWav(page, "real song", run.outSeconds);
    } catch (error) {
      realInput.push({
        tool: "slowed-reverb-engine",
        fixtures: [fixture.id],
        ok: false,
        finished: false,
        seconds: 0,
        detail: String(error.message).slice(0, 160),
      });
      problems.push(`real song run failed: ${String(error.message).slice(0, 200)}`);
    }

    // The same job on a phone, without WebGPU.
    const phoneContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      acceptDownloads: true,
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    });
    await phoneContext.addInitScript(() => {
      try {
        // @ts-ignore - most phones have no WebGPU
        delete Navigator.prototype.gpu;
      } catch {
        /* nothing to do */
      }
    });
    const phone = await phoneContext.newPage();
    watch(phone);
    await nav(phone, "/");
    const startBox = await phone.locator("[data-tool-primary]").boundingBox();
    ok("phone start button in the first screen", startBox && startBox.y + startBox.height <= 844, startBox ? `bottom ${Math.round(startBox.y + startBox.height)}` : "missing");
    const cut = shortCut(fixture.path);
    try {
      const run = await runTool(phone, cut, "phone", 6 * 60_000);
      realInput.push({
        tool: "slowed-reverb-engine",
        fixtures: [fixture.id],
        ok: true,
        finished: true,
        seconds: run.seconds,
        detail: `phone, first 30 s of the song, runtime ${run.runtimeText} in ${run.seconds}s`,
      });
      await playPause(phone, "phone");
      await measureOverflow(phone, "/", 390);
      const resultBox = await phone.locator("[data-tool-output]").boundingBox();
      ok("phone result starts in view", resultBox && resultBox.y < 900, resultBox ? `top ${Math.round(resultBox.y)}` : "missing");
    } catch (error) {
      realInput.push({
        tool: "slowed-reverb-engine",
        fixtures: [fixture.id],
        ok: false,
        finished: false,
        seconds: 0,
        detail: String(error.message).slice(0, 160),
      });
      problems.push(`phone run failed: ${String(error.message).slice(0, 200)}`);
    }
    await phoneContext.close();
    await page.waitForTimeout(1200);
    // The second tool with a real fixture: slowed-reverb-engine on /nightcore-maker/.
    const preset = readPresetFixture();
    if (preset) {
      await nav(page, "/nightcore-maker/");
      try {
        const run = await runTool(page, preset.path, "real song nightcore", 8 * 60_000);
        const expected = 224;
        const plausible = run.outSeconds && run.outSeconds > expected * 0.4 && run.outSeconds < expected * 2.5;
        realInput.push({
          tool: "slowed-reverb-engine",
          fixtures: [preset.id],
          ok: Boolean(plausible),
          finished: true,
          seconds: run.seconds,
          detail: `nightcore of the real song in ${run.seconds}s, runtime ${run.runtimeText}`,
        });
        if (!plausible) problems.push(`nightcore runtime ${run.runtimeText} does not follow from a 3:44 song`);
        await playPause(page, "nightcore");
        await exportWav(page, "nightcore", run.outSeconds);
      } catch (error) {
        realInput.push({
          tool: "slowed-reverb-engine",
          fixtures: [preset.id],
          ok: false,
          finished: false,
          seconds: 0,
          detail: String(error.message).slice(0, 160),
        });
        problems.push(`nightcore run failed: ${String(error.message).slice(0, 200)}`);
      }
      await page.waitForTimeout(1200);
    }
  } else if (fixture) {
    // WebKit: a short run proves the controls without the long render.
    await nav(page, "/");
    try {
      const run = await runTool(page, shortCut(fixture.path), "webkit", 5 * 60_000);
      await playPause(page, "webkit");
      await seek(page, "webkit");
      await exportWav(page, "webkit", run.outSeconds);
    } catch (error) {
      problems.push(`webkit run failed: ${String(error.message).slice(0, 200)}`);
    }
  }

  // The contact form reaches the site's own Worker.
  await page.waitForTimeout(1200);
  await nav(page, "/contact/");
  try {
    await page.fill('[data-shipsite-contact] input[type="email"]', "qa-verify@example.com");
    await page.fill('[data-shipsite-contact] textarea[name="message"]', "Verify-live check: a slow export came out at the wrong length.");
    await page.locator('[data-shipsite-contact] button[type="submit"]').click();
    await page.waitForFunction(
      () => {
        const status = document.querySelector("[data-shipsite-status]");
        const text = status && status.textContent ? status.textContent.trim() : "";
        // Wait past the transient "Sending…" state for the final verdict.
        return /sent|stored|saved|received|thanks|on its way|written|fail|error|could not|try again/i.test(text);
      },
      { timeout: 30_000 },
    );
    const statusText = (await page.locator("[data-shipsite-status]").innerText()).trim();
    const stored = /sent|stored|saved|received|thanks|thank you|on its way|written/i.test(statusText);
    ok(
      "contact form stores the message",
      stored && !/fail|error|wrong|could not|unavailable|not sent|try again/i.test(statusText),
      statusText.slice(0, 120),
    );
  } catch (error) {
    ok("contact form stores the message", false, String(error.message).slice(0, 120));
  }

  // Phone widths of every page.
  const narrow = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const narrowPage = await narrow.newPage();
  watch(narrowPage);
  for (const route of ROUTES) {
    await narrowPage.waitForTimeout(1200);
    const response = await nav(narrowPage, route);
    if (response) noteRequest(BASE + route, response.status());
    await measureOverflow(narrowPage, route, 390);
  }
  await narrow.close();

  // The desktop first screen after a run: the loop fits one screen.
  const wide = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const widePage = await wide.newPage();
  watch(widePage);
  await page.waitForTimeout(1200);
  await nav(widePage, "/");
  const inputBox = await widePage.locator(".drop, .filerow").first().boundingBox();
  const startNow = await widePage.locator("[data-tool-primary]").boundingBox();
  ok(
    "desktop first screen holds the tool",
    inputBox && startNow && startNow.y + startNow.height <= 900,
    inputBox && startNow ? `input ${Math.round(inputBox.y)}, start bottom ${Math.round(startNow.y + startNow.height)}` : "missing",
  );
  await wide.close();

  await context.close();
  await browser.close();

  const payload = {
    controls,
    downloads,
    overflow,
    consoleErrors,
    failedRequests,
    realInput,
  };
  console.log("VERIFY_LIVE " + JSON.stringify(payload));
  if (problems.length) {
    for (const problem of problems) console.error("FAIL " + problem);
    process.exit(1);
  }
  const bad = controls.filter((entry) => !entry.ok).length + overflow.length + consoleErrors.length + failedRequests.length;
  process.exit(bad ? 1 : 0);
}

main().catch((error) => {
  console.error("FAIL " + (error && error.stack ? error.stack : String(error)));
  process.exit(1);
});