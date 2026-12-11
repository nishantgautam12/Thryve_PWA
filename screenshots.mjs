import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

const BASE_URL = 'http://localhost:5173';
const OUTPUT_DIR = 'ui-review/premium-redesign/screenshots';

mkdirSync(OUTPUT_DIR, { recursive: true });

async function captureScreenshots() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, // iPhone 12/13/14 Pro
    deviceScaleFactor: 3,
  });
  const page = await context.newPage();

  // Set up console logging
  page.on('console', msg => console.log(`[${msg.type()}] ${msg.text()}`));
  page.on('pageerror', err => console.error(`[pageerror] ${err.message}`));

  const routes = [
    { path: '/s/demo-salon', name: '01-salon-landing' },
    { path: '/s/demo-salon/services', name: '02-services-selection' },
    { path: '/s/demo-salon/details', name: '03-customer-details' },
    { path: '/s/demo-salon/confirmation', name: '04-queue-confirmation' },
    { path: '/s/demo-salon/queue', name: '05-live-queue-tracking' },
    { path: '/q/demo-token', name: '06-my-queue' },
    { path: '/', name: '07-root-page' },
  ];

  for (const route of routes) {
    try {
      console.log(`\nNavigating to ${BASE_URL}${route.path}...`);
      await page.goto(`${BASE_URL}${route.path}`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(1000); // Allow animations to settle

      // Take full page screenshot
      await page.screenshot({
        path: `${OUTPUT_DIR}/${route.name}.png`,
        fullPage: true
      });

      // Take viewport screenshot for mobile view
      await page.screenshot({
        path: `${OUTPUT_DIR}/${route.name}-viewport.png`,
        fullPage: false
      });

      console.log(`Saved ${route.name}.png`);
    } catch (error) {
      console.error(`Failed to capture ${route.name}:`, error.message);
    }
  }

  // Also capture desktop view
  await page.setViewportSize({ width: 1024, height: 768 });
  for (const route of routes) {
    try {
      console.log(`\nNavigating to ${BASE_URL}${route.path} (desktop)...`);
      await page.goto(`${BASE_URL}${route.path}`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(1000);

      await page.screenshot({
        path: `${OUTPUT_DIR}/${route.name}-desktop.png`,
        fullPage: true
      });

      console.log(`Saved ${route.name}-desktop.png`);
    } catch (error) {
      console.error(`Failed to capture ${route.name} (desktop):`, error.message);
    }
  }

  await browser.close();
  console.log('\nAll screenshots captured!');
}

captureScreenshots().catch(console.error);