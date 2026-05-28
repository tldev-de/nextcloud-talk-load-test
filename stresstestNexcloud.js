'use strict';

require('dotenv').config({ quiet: true });
const { chromium } = require('playwright');

const CHROMIUM_FLAGS = [
  '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream',
  '--mute-audio',
];

const SEL = {
  nameField: 'input[placeholder="Guest"]',
  joinButton: '.media-settings button.join-call',
};

function parseBool(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  switch (raw.toLowerCase()) {
    case '1': case 'true': case 'yes': case 'on':  return true;
    case '0': case 'false': case 'no': case 'off': return false;
    default:
      console.error(`Env ${name}: expected boolean, got "${raw}"`);
      process.exit(2);
  }
}

function parsePositiveInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) {
    console.error(`Env ${name}: expected non-negative integer, got "${raw}"`);
    process.exit(2);
  }
  return n;
}

function readConfig() {
  const url = process.env.CALL_URL;
  if (!url) {
    console.error('CALL_URL is required (e.g. https://nc.example.com/call/abc123)');
    process.exit(2);
  }
  return {
    url,
    guestCount: parsePositiveInt('NUMBER_OF_USERS', 10),
    rampDelayMs: parsePositiveInt('DELAY_BETWEEN_USERS_MS', 2000),
    holdSec: parsePositiveInt('CALL_DURATION_SECONDS', 600),
    joinTimeoutMs: parsePositiveInt('JOIN_TIMEOUT_MS', 120_000),
    headless: parseBool('HEADLESS', true),
  };
}

const sleep = ms => new Promise(res => setTimeout(res, ms));

async function joinAsGuest(cfg, label) {
  const log = msg => console.log(`[${label}] ${msg}`);
  let browser;
  try {
    browser = await chromium.launch({ headless: cfg.headless, args: CHROMIUM_FLAGS });
    const context = await browser.newContext({
      permissions: ['microphone', 'camera'],
      locale: 'en-US',
      extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
    });
    const page = await context.newPage();

    log('opening call URL');
    await page.goto(cfg.url, { waitUntil: 'domcontentloaded' });

    const nameField = page.locator(SEL.nameField);
    await nameField.waitFor({ state: 'visible', timeout: cfg.joinTimeoutMs });
    log('filling guest name');
    await nameField.fill(label);

    const joinBtn = page.locator(SEL.joinButton);
    await joinBtn.waitFor({ state: 'visible', timeout: cfg.joinTimeoutMs });
    log('clicking Join call');
    await joinBtn.click();

    log(`joined, holding ${cfg.holdSec}s`);
    await page.waitForTimeout(cfg.holdSec * 1000);
    return { label, ok: true };
  } catch (err) {
    log(`error: ${err.message}`);
    return { label, ok: false, error: err.message };
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

function printHeader(cfg) {
  console.log('--- Nextcloud Talk load test ---');
  console.log(`URL:           ${cfg.url}`);
  console.log(`Guests:        ${cfg.guestCount}`);
  console.log(`Ramp delay:    ${cfg.rampDelayMs}ms`);
  console.log(`Hold duration: ${cfg.holdSec}s`);
  console.log(`Headless:      ${cfg.headless}`);
  console.log('--------------------------------');
}

function printSummary(results) {
  const passed = results.filter(r => r.ok).length;
  const failed = results.length - passed;
  console.log('\n--- Results ---');
  for (const r of results) {
    console.log(r.ok ? `PASS ${r.label}` : `FAIL ${r.label}: ${r.error}`);
  }
  console.log(`\nTotal: ${results.length}, passed: ${passed}, failed: ${failed}`);
  return failed;
}

async function main() {
  const cfg = readConfig();
  printHeader(cfg);

  const pending = [];
  for (let i = 1; i <= cfg.guestCount; i++) {
    const label = `Guest ${i}`;
    console.log(`Launching ${label}...`);
    pending.push(joinAsGuest(cfg, label));
    if (i < cfg.guestCount) await sleep(cfg.rampDelayMs);
  }

  const results = await Promise.all(pending);
  const failed = printSummary(results);
  if (failed > 0) process.exitCode = 1;
}

process.once('SIGINT', () => {
  console.log('\nInterrupted, exiting.');
  process.exit(130);
});

main().catch(err => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
