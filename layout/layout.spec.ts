/**
 * The masi pages' layout, measured in Chromium with the real stylesheet — what vitest cannot see (jsdom does no
 * layout, and no unit test loads index.css: an empty stylesheet passes every one). Each page, at a phone's width and
 * a desktop's, must hold:
 * - no sideways scroll: after scrollTo(200, 0) the page is still at x 0;
 * - no text past its own box, unless a box scrolls it on purpose (a table's scroller);
 * - every control a finger or a pointer aims at is at least 20 px either way, or has that much room around it,
 *   and every select is the masi control height (36 px), not the browser's bare one;
 * and the calendar's week and day: no two bookings on top of each other, every day's hour grid at the same height.
 */
import { inflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { answer, type Answer } from './fixtures';

const WIDTHS = [390, 1366];
/** A Tuesday morning in Tallinn: the calendar's today, and the fixtures' first day. */
const NOW = new Date('2026-09-22T06:00:00Z');

/** `drawn`: selector -> [at least this many, each/any containing this text] — the fixture's stress, on the page */
type Drawn = Record<string, [number, string?]>;
const UNBROKEN_PART = 'example.com/a/very/long/unbroken';
/** `widths`: where a page's hard case is — a label that wraps to four lines at 360 px — beyond the two every page has */
const PAGES: Array<{ name: string; path: string; ready: string; drawn: Drawn; widths?: number[] }> =
  [
    {
      name: 'CV and its translations',
      path: '/masi/cv',
      ready: '[data-testid="cv-translations"]',
      drawn: { '.masi-cv-translations ul.error li': [3, UNBROKEN_PART] },
    },
    {
      name: 'job with its package and match',
      path: '/masi/jobs/7',
      ready: '[data-testid="package-panel"]',
      drawn: { '.masi-lint': [1, UNBROKEN_PART], '.masi-package .error': [1, UNBROKEN_PART] },
    },
    {
      name: 'company with its figures',
      path: '/masi/companies/3',
      ready: '.masi-figures-card',
      // the three charts drawn at a size, not three empty boxes: recharts draws nothing into a box it measured as 0
      drawn: {
        '.masi-figures .recharts-wrapper > svg': [3],
        '.masi-figures-latest dd': [3, '356 (2026 Q2)'],
        // the first 25 of a large employer's people, not all 103
        '[data-testid="company-people"] tbody tr': [25],
      },
    },
    {
      name: 'unplaced company with its visit to a guess',
      path: '/masi/companies/8',
      ready: '.masi-visit-card',
      widths: [360, 390, 768, 1366],
      drawn: {
        '.masi-visit-card .muted': [3, UNBROKEN_PART],
        '.masi-visit-card button': [2, 'Look up reg. 16267372'],
      },
    },
    {
      name: 'person with a long address',
      path: '/masi/persons/5',
      ready: '[data-testid="person-ties"]',
      drawn: { '.masi .badge-group .status-badge': [2, 'Do not contact'] },
    },
    {
      name: 'job with a reviewed package to send',
      path: '/masi/jobs/9',
      ready: '.masi-send button',
      drawn: { '.masi-send button': [1, 'Send'] },
    },
    {
      name: 'job whose postings give only where to apply',
      path: '/masi/jobs/10',
      ready: '.masi-send-apply',
      widths: [360, 390, 1366],
      drawn: { '.masi-send-apply a': [1, UNBROKEN_PART] },
    },
    {
      name: 'job whose package masi mailed, on test',
      path: '/masi/jobs/11',
      ready: '.masi-send-done',
      widths: [360, 390, 1366],
      drawn: { '.masi-send-done': [1, 'delivered to masi-sink@pmon.dev'] },
    },
    {
      name: "job with the posting's terms",
      path: '/masi/jobs/12',
      ready: '.masi-terms',
      widths: [360, 390, 1366],
      drawn: {
        '.masi-terms dd': [5, '≈ 6,667–9,167 EUR / month full-time'],
        '.masi-terms dd:first-of-type': [1, '80,000–110,000 EUR / year'],
      },
    },
    {
      name: "the user's own countries, some picked",
      path: '/masi/settings',
      ready: '.masi-settings form',
      widths: [360, 390, 1366],
      drawn: { '.masi-settings-countries label': [12, 'Netherlands'] },
    },
    {
      name: "the countries masi collects for, an admin's",
      path: '/masi/admin',
      ready: '.masi-countries',
      widths: [360, 390, 1366],
      drawn: { '.masi-countries li': [27, 'not ready'], '.masi-countries button': [25] },
    },
    { name: 'jobs', path: '/masi/jobs', ready: 'table', drawn: { 'tbody tr': [3, UNBROKEN_PART] } },
    {
      name: "the overview, production's sources counted and the ones wanting a look listed",
      path: '/masi',
      ready: '[data-testid="source-counts"]',
      widths: [360, 390, 1366],
      drawn: {
        '[data-testid="source-counts"] .masi-figure-link': [4, '8 need a look'],
        '.masi-table-scroll tbody tr': [8, 'returned 404 Not Found'],
      },
    },
    {
      name: "the sources, a page of production's 225",
      path: '/masi/sources',
      ready: '.masi-sources-table',
      widths: [360, 390, 1366],
      drawn: {
        '.masi-sources-table > tbody > tr': [50],
        '.masi .card-header .muted': [1, '200 of 225 enabled · 225 match'],
        '#source-show option': [9, 'needs a look (8)'],
        '.pagination-info': [1, 'page 1 of 5'],
      },
    },
    {
      name: 'the sources that need a look, worst first',
      path: '/masi/sources?state=ATTENTION&sort=health,desc',
      ready: '.masi-sources-table',
      drawn: { '.masi-sources-table > tbody > tr': [8, 'returned 404 Not Found'] },
    },
    {
      name: 'one source alone, running, opened',
      path: '/masi/sources/2',
      ready: '[data-testid="runs-cvee"]',
      widths: [360, 390, 1366],
      drawn: {
        '[data-testid="runs-cvee"] tbody tr': [7, 'running'],
        '[data-testid="progress-cvee"]': [1, '1,267 calls'],
      },
    },
    { name: 'packages', path: '/masi/packages', ready: 'table', drawn: { 'tbody tr': [50] } },
    {
      name: 'a weekly report, every figure a link',
      path: '/masi/reports/5',
      ready: '.masi-figure-link',
      // twenty-seven: the bolt source's zeros are text, and this fixture's salary is an old masi's (no list holds its
      // rows); seven of them the outcomes'
      drawn: { '.masi-figure-link': [27, '3 refused'] },
    },
    {
      name: "a monthly report at the registry's size, every figure a link",
      path: '/masi/reports/6',
      ready: '.masi-figure-link',
      widths: [360, 390, 768, 1366],
      drawn: { '.masi-figure-link': [33, '312 postings in other currencies'] },
    },
    {
      name: "a period's report: the assistant's part, its weeks charted, each application's timeline",
      path: '/masi/reports/7',
      ready: '.masi-report-application',
      widths: [360, 390, 768, 1366],
      drawn: {
        // both weekly charts drawn at a size, not two empty boxes
        '.masi-report .recharts-wrapper > svg': [2],
        // eight applications, three of them in both months; the longest URL wraps inside its card
        '.masi-report-application': [11, 'utm_source=masi'],
      },
    },
    {
      name: 'the reports, and the form for a period',
      path: '/masi/reports',
      ready: 'form[aria-label="A report for a period"]',
      drawn: { 'form[aria-label="A report for a period"] input[type="date"]': [2] },
    },
    {
      name: 'the jobs a report figure leads to',
      path: '/masi/jobs?event=CLOSED&from=2026-03-22T22:00:00Z&to=2026-03-29T21:00:00Z&salary=EXCLUDED&company=3',
      ready: '.masi-figure-filter',
      widths: [360, 390, 1366],
      drawn: {
        '.masi-figure-filter': [1, 'closed 23 Mar 2026 – 29 Mar 2026 · salary not counted'],
      },
    },
    {
      name: 'the packages a report figure leads to',
      path: '/masi/packages?event=APPLIED&from=2026-03-22T22:00:00Z&to=2026-03-29T21:00:00Z',
      ready: '.masi-figure-filter',
      drawn: { '.masi-figure-filter': [1, 'applied 23 Mar 2026 – 29 Mar 2026'], 'tbody tr': [2] },
    },
    {
      name: 'the interviews a report figure leads to',
      path: '/masi/bookings?event=INTERVIEW_HELD&language=et&from=2026-03-22T22:00:00Z&to=2026-03-29T21:00:00Z',
      ready: 'table',
      widths: [360, 390, 1366],
      drawn: {
        '.masi-figure-filter': [1, 'interviews held 23 Mar 2026 – 29 Mar 2026 · applied in et'],
        'tbody tr': [2, 'some-very-long-unbroken-reference'],
      },
    },
    {
      name: 'the responses a report figure leads to',
      path: '/masi/activity?response=REJECTED&from=2026-03-22T22:00:00Z&to=2026-03-29T21:00:00Z',
      ready: '.masi-figure-filter',
      widths: [360, 1366],
      drawn: { '.masi-figure-filter': [1, 'refused 23 Mar 2026 – 29 Mar 2026'] },
    },
    {
      name: 'the listings a report figure leads to',
      path: '/masi/listings?event=CLOSED&source=cvee&from=2026-03-22T22:00:00Z&to=2026-03-29T21:00:00Z',
      ready: 'table',
      widths: [360, 390, 1366],
      drawn: {
        '.masi-figure-filter': [1, 'closed 23 Mar 2026 – 29 Mar 2026 · on cvee'],
        'tbody tr': [3, UNBROKEN_PART],
      },
    },
    {
      name: 'calendar month',
      path: '/masi/calendar?view=month&day=2026-09-22',
      ready: '.masi-month',
      drawn: { '.masi-month .masi-chip': [8], '.masi-more': [1, '+'] },
    },
    {
      name: 'calendar week',
      path: '/masi/calendar?view=week&day=2026-09-22',
      ready: '.masi-week',
      drawn: { '.masi-block': [4, UNBROKEN_PART] },
    },
    {
      name: 'RSS feed with its chart period',
      path: '/rss/err.ee',
      ready: '#rss-chart-period',
      drawn: {
        '#rss-chart-period option': [6, '365 days'],
        '[data-testid="metric-chart"], .recharts-wrapper > svg': [2],
      },
    },
    {
      name: "RSS feed's settings, its count window open",
      path: '/config?editFeed=1',
      ready: '#rss-count-window',
      drawn: { '#rss-count-window option': [6, '30 days'] },
    },
    {
      name: 'calendar day',
      path: '/masi/calendar?view=day&day=2026-09-22',
      ready: '.masi-week',
      drawn: { '.masi-block': [4, UNBROKEN_PART] },
    },
  ];

/** A 200 x 120 picture: larger than a thumbnail and not square, so one drawn at its own shape fails the layout test. */
const LARGE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAMgAAAB4CAAAAACS+eI3AAAB3ElEQVR42t3PBVoUABhF0bdOGglBEJSSUAlFQemcIgcG2CX3+5dxzw5O+tCPAQxiCMMYwSg+YAzjmMAkPmIK0/iEGcziM+Ywjy/4igUsYgnLWME3rGIN69jAd/zAT2xiC9vYwS/8xi7+4C/2sI9/+I9IHgeRPIg4HgeRPCpieBxG8iDieBxG8qiI4XEUyYOI43EUyaMihsdxJA8ijsdxJI+KGB4nkTyIOB4nkTwqYnicRvIg4nicRvKoiOFxFsmDiONxFsmjIobHeSQPIo7HeSSPihgeF5E8iDgeF5E8KmJ4XEbyIOJ4XEbyqIjhcRXJg4jjcRXJoyKGx3UkDyKOx3Ukj4oYHo1IHkQcj0Ykj4oYHs1IHkQcj2Ykj4oYHq1IHkQcj1Ykj4oYHu1IHkQcj3Ykj4oYHp1IHkQcj04kj4oYHjeRPIg4HjeRPCpieNxG8iDieNxG8qiI4XEXyYOI43EXyaMihsd9JA8ijsd9JI+KGB4PkTyIOB4PkTwqYng8RvIg4ng8RvKoiOHRjeRBxPHoRvKoiOHxFMmDiOPxFMmjIobHcyQPIo7HcySPihgevUgeRByPXiSPihgeL5E8iDgeL5E8KmJ4vEbyIOJ4vEbyqIjh8RbJg4jj8fYOF2tjqnfWzlIAAAAASUVORK5CYII=',
  'base64',
);

/** Opens a page with masi answered from the fixtures; returns the API calls no fixture answered. */
async function open(
  page: Page,
  path: string,
  ready: string,
  /** One test's own answers, asked before the fixtures': a case the fixtures' registry does not hold. */
  own?: (url: URL) => Answer | undefined,
): Promise<{ unanswered: string[]; errors: string[] }> {
  const unanswered: string[] = [];
  const errors: string[] = [];
  let pending = 0;
  page.on('request', (r) => {
    if (r.url().includes('/api/')) pending++;
  });
  page.on('requestfinished', (r) => {
    if (r.url().includes('/api/')) pending--;
  });
  page.on('requestfailed', (r) => {
    if (r.url().includes('/api/')) pending--;
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(NOW);
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const a = route.request().method() === 'GET' ? (own?.(url) ?? answer(url)) : undefined;
    if (!a) {
      unanswered.push(`${route.request().method()} ${url.pathname}${url.search}`);
      await route.fulfill({ status: 599, json: { error: 'no fixture' } });
      return;
    }
    if (a.png) {
      await route.fulfill({ status: a.status, contentType: 'image/png', body: LARGE_PNG });
      return;
    }
    await route.fulfill({ status: a.status, json: a.body ?? {} });
  });
  await page.goto(`/?path=${encodeURIComponent(path)}`);
  // a page that never draws names the call it made that no fixture answers, not only the selector it waited for
  await page
    .locator(ready)
    .first()
    .waitFor({ timeout: 10_000 })
    .catch((e: unknown) => {
      throw new Error(`${ready} was never drawn; unanswered: ${unanswered.join(', ') || 'none'}`, {
        cause: e,
      });
    });
  // ready means every API call the page made has its answer, and the page has drawn it
  await expect.poll(() => pending).toBe(0);
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  return { unanswered, errors };
}

/**
 * The company's figures, read as a reader would: no focus stop inside a chart (its figures are the screen reader's
 * table), words in text colour (the orange is a bar's colour, 3.5:1 on white), the legends and the tooltips in the
 * bars' order and the tooltips to the euro, the same year ticks under every quarterly chart so a spike in one is read
 * against the same label in the next, each chart plotting its own figure, every row of charts reaching the grid's right
 * edge (600 and 768 px have two columns; 960 px is three in a grid just wider than 872 px, where two would end), bars no
 * thinner than 3 px, the annual reports' headcount a dashed line of three points on the employees chart and their
 * money a chart by year below the grid, and on a phone every point over the bar below it, the source line under the
 * title and each latest figure on one line. NORTAL AS: 403 at the most, on a 0–500 axis.
 */
for (const width of [390, 600, 768, 960, 1366]) {
  test(`company figures read the same on every chart, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const warnings: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'warning') warnings.push(m.text());
    });
    await open(page, '/masi/companies/3', '.masi-figures-card');
    const m = await page.evaluate(measureFigures);
    expect(m.focusable, 'no nameless focus stop inside a chart').toBe(0);
    const inText = (texts: string[]) => texts.map((text) => ({ text, colour: 'rgb(51, 51, 51)' }));
    expect(m.legends, 'the legends in the lines and bars order, in text colour').toEqual([
      inText(['Employees', 'Annual average (FTE)']),
      inText(['State taxes', 'Labour taxes']),
      inText(['Revenue', 'Operating profit', 'Profit']),
    ]);
    expect(
      m.annual,
      "the annual reports' headcount a dashed line in a hue of its own, dashed in the legend too",
    ).toEqual({
      stroke: 'rgb(179, 89, 0)',
      dashed: '6 4',
      iconDashed: '6 4',
    });
    expect(m.captions, 'every chart captioned alike').toEqual(Array(4).fill('600'));
    expect(m.years.xTicks, 'the chart by year names each financial year').toBe('2023|2024|2025');
    expect(m.years.yTicks, 'and plots their money').toBe('0|20M|40M|60M|80M');
    expect(m.years.zeroOnAxis, 'its zero line on the 0 tick').toBe(true);
    expect(m.years.thinnestBar, 'no year bar thinner than 3 px').toBeGreaterThanOrEqual(3);
    expect(
      m.years.thickestBar,
      'no year bar wider than a quarter would be read as',
    ).toBeLessThanOrEqual(48);
    expect(m.latest, 'the latest of each figure, the years as well').toEqual([
      '356 (2026 Q2)',
      '14.9M € (2026 Q2)',
      '3.7M € (2026 Q2)',
      '64.4M € (2025)',
      '7.1M € (2025)',
    ]);
    expect(m.xTicks, 'every chart names the same quarters: each year').toEqual(
      Array(3).fill('2022|2023|2024|2025|2026'),
    );
    expect(m.yTicks, 'each chart plots its own figure').toEqual([
      '0|100|200|300|400|500',
      '0|20M|40M|60M|80M',
      '0|1.5M|3M|4.5M|6M',
    ]);
    expect(m.stateOverLabour, "NORTAL's state taxes bar is the taller in every quarter").toBe(true);
    expect(m.rowGaps, 'every row of charts reaches the grid right edge').toEqual(
      m.rowGaps.map(() => 0),
    );
    expect(m.thinnestBar, 'no bar thinner than 3 px').toBeGreaterThanOrEqual(3);
    expect(m.zeroOnAxis, 'the zero line on the 0 tick').toEqual([true, true]);
    expect(m.sources.stacked, 'one source under the other, however wide').toBe(true);
    expect(m.source.colour, 'the source line muted, as every card aside').toBe(
      'rgb(102, 102, 102)',
    );
    if (width === 390) {
      expect(m.dotOverBar, 'every point over the bar below it').toBeLessThan(3);
      expect(m.source.under, 'the source line under the title, not squeezed beside it').toBe(true);
      expect(m.tallestLatest, 'each latest figure on one line').toBeLessThan(30);
    }
    // the taxes tooltip over the first quarter: the bars' order, to the euro (the svg takes the pointer, so the mouse)
    const bar = page
      .locator('.masi-figures .recharts-wrapper')
      .nth(2)
      .locator('.recharts-bar-rectangle path')
      .first();
    await bar.scrollIntoViewIfNeeded();
    const box = await bar.boundingBox();
    if (!box) throw new Error('the first taxes bar is not drawn');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const tooltip = page
      .locator('.masi-figures .recharts-wrapper')
      .nth(2)
      .locator('.recharts-tooltip-item');
    await expect(tooltip, 'the tooltip in the bars order, to the euro').toHaveText([
      'State taxes : 3,264,450 €',
      'Labour taxes : 2,095,885 €',
    ]);
    // the employees' tooltip over 2025 Q4, where both lines have a value: the count first, the year's average after it
    const dot = page
      .locator('.masi-figures .recharts-wrapper')
      .first()
      .locator('.recharts-line-dots')
      .first()
      .locator('circle')
      .nth(15);
    await dot.scrollIntoViewIfNeeded();
    const dotBox = await dot.boundingBox();
    if (!dotBox) throw new Error('the 2025 Q4 point is not drawn');
    await page.mouse.move(dotBox.x + dotBox.width / 2, dotBox.y + dotBox.height / 2);
    await expect(
      page.locator('.masi-figures .recharts-wrapper').first().locator('.recharts-tooltip-item'),
      "the employees' tooltip in the lines' order",
    ).toHaveText(['Employees : 357', 'Annual average (FTE) : 361']);
    // and the years' tooltip over the first year: the bars' order, to the euro
    const yearBar = page.locator('.masi-figures-years .recharts-bar-rectangle path').first();
    await yearBar.scrollIntoViewIfNeeded();
    const yearBox = await yearBar.boundingBox();
    if (!yearBox) throw new Error('the first year bar is not drawn');
    await page.mouse.move(yearBox.x + yearBox.width / 2, yearBox.y + yearBox.height / 2);
    await expect(
      page.locator('.masi-figures-years .recharts-tooltip-item'),
      "the years' tooltip in the bars order, to the euro",
    ).toHaveText([
      'Revenue : 66,191,000 €',
      'Operating profit : 5,352,000 €',
      'Profit : 11,509,000 €',
    ]);
    for (const item of await page.locator('.recharts-tooltip-item').all()) {
      await expect(item, 'tooltip words in text colour').toHaveCSS('color', 'rgb(51, 51, 51)');
    }
    await expect(
      page.locator('.masi-figures-years .recharts-default-tooltip'),
      'a tooltip small enough not to cover the years on a phone',
    ).toHaveCSS('font-size', '12px');
    expect(warnings, 'recharts draws without a warning').toEqual([]);
  });
}

/**
 * A company of three people (ANTERAS BALTIC OÜ, as published): its line fills the chart (0–4, not 0–50), breaks where
 * a quarter has no count (2025 Q2) instead of joining over it, and the negative quarter (2025 Q1) is a bar below the
 * zero line, which sits on the 0 tick above the axis.
 */
test('a small company: its own scale, a gap where a count is missing, a bar below zero', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await open(page, '/masi/companies/4', '.masi-figures-card');
  const m = await page.evaluate(measureFigures);
  expect(m.yTicks[0], 'employees on their own scale').toBe('0|1|2|3|4');
  expect(m.lineSegments, 'the line breaks at the missing count').toBe(2);
  expect(m.zeroOnAxis, 'the zero line on the 0 tick').toEqual([true, true]);
  expect(m.belowZero, "the negative quarter's bar hangs below the zero line").toBe(1);
  // its 2023 profit of 1 048 € beside a revenue of 137 630 €: a bar of a pixel reads as none
  expect(m.years.shortestBar, 'no year bar too short to see').toBeGreaterThanOrEqual(2);
});

/**
 * A company in no quarterly file of the board (10002603, dormant since 2022, as published): its six years alone, named
 * by when they end — every label that fits, none over another, the first and the last always — its losses hanging below
 * the zero line, its headcount among the latest figures from the annual reports, and only that source named.
 */
for (const width of [390, 1366]) {
  test(`a company with annual reports only, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/companies/7', '.masi-figures-card');
    const m = await page.evaluate(measureFigures);
    expect(m.quarterlyCharts, 'no quarterly charts').toBe(0);
    expect(m.sourceSpans).toEqual(['e-Business Register annual reports']);
    expect(m.latest).toEqual(['0 (2024)', '0 € (2024)', '0 € (2024)']);
    expect(m.yearTickOverlap, 'no year label over another').toBe(false);
    expect(
      m.years.xTicks.startsWith('2019') && m.years.xTicks.endsWith('2024'),
      m.years.xTicks,
    ).toBe(true);
    expect(m.years.zeroOnAxis, 'the zero line on the 0 tick').toBe(true);
    // 2020 and 2021: an operating loss and a loss each
    expect(m.yearBelowZero, 'the losses hang below the zero line').toBe(4);
  });
}

/**
 * Years that are not the calendar's, beside the quarters. HORTICOM OÜ's years end in July (the first in August): each
 * year's average is held from the quarter after the previous year's end to the quarter of its own, so the dashed step
 * takes each new level in the first quarter after a year's end (2022 Q4, 2023 Q4, 2024 Q4) and stops at the last
 * year's end (2025 Q3).
 * ARTISTON, OÜ filed no report for 2024 — it moved to calendar years, its next report covering 18 months — so its line
 * breaks there, and its years are named by when they end (Jun 2020 …), not by the register's label (2019 …).
 */
for (const width of [390, 1366]) {
  test(`company years that end in July: a step at each year end, straight across its quarters, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/companies/5', '.masi-figures-card');
    const m = await page.evaluate(measureFigures);
    // seven labels on a phone: every label that fits, none over another, the first and the last always
    expect(m.yearTickOverlap, 'no year label over another').toBe(false);
    expect(m.years.xTicks.endsWith('Jul 2025'), m.years.xTicks).toBe(true);
    const { dots, steps, first, last, moves, curves } = m.annualPath;
    const at = (i: number) => dots[i];
    expect(moves, 'one unbroken line').toBe(1);
    expect(curves, 'straight steps, no curves').toBe(false);
    expect(first, 'from the first quarter on the axis (2022 Q1)').toBeCloseTo(at(0), 0);
    expect(last, "to the last year's end (2025 Q3)").toBeCloseTo(at(14), 0);
    expect(steps.length, 'a step at each year end').toBe(3);
    // the new level from the first quarter after each year's end: 2022 Q4, 2023 Q4, 2024 Q4
    steps.forEach((x, i) => expect(x, `step ${i + 1}`).toBeCloseTo(at(3 + 4 * i), 0));
    expect(m.years.xTicks.split('|')[0], 'the first year ends in August').toBe('Aug 2019');
  });
}

for (const width of [390, 1366]) {
  test(`company without a report for a year: the line breaks, years named by when they end, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/companies/6', '.masi-figures-card');
    const m = await page.evaluate(measureFigures);
    expect(m.annualPath.moves, 'broken where 2024 has no report').toBe(2);
    if (width === 1366) {
      expect(m.years.xTicks).toBe('Jun 2020|Jun 2021|Jun 2022|Jun 2023|Jun 2024|2025');
    } else {
      // six labels thinned on a phone: the first and the last always, none over another
      const ticks = m.years.xTicks.split('|');
      expect([ticks[0], ticks[ticks.length - 1]], m.years.xTicks).toEqual(['Jun 2020', '2025']);
      expect(m.yearTickOverlap, 'no year label over another').toBe(false);
    }
  });
}

/**
 * The source line on a phone's range of widths: each source its own line, no separator to start a wrapped one, and the
 * file's date never broken (at 412–460 px it broke inside "10 Jul 2026" before).
 */
// a test per width: seven page loads in one test overran its 30 s on the loaded CI node
for (const width of [360, 390, 412, 430, 440, 460, 480]) {
  test(`company sources: one under the other, the date whole, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/companies/3', '.masi-figures-card');
    const m = await page.evaluate(measureFigures);
    expect(m.sources.stacked, `${width} px: one source under the other`).toBe(true);
    expect(m.sources.separators, `${width} px: no separator`).toEqual(['none', 'none']);
    expect(m.sources.dateLines, `${width} px: the date on one line`).toBe(1);
  });
}

/** What the figures card draws, as numbers the tests compare. */
function measureFigures() {
  const charts = [...document.querySelectorAll('.masi-figures .recharts-wrapper')];
  const yearChart = document.querySelector('.masi-figures-years .recharts-wrapper');
  const centre = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.x + r.width / 2;
  };
  const texts = (c: Element | undefined, sel: string) =>
    [...(c?.querySelectorAll(sel) ?? [])].map((t) => t.textContent).join('|');
  const bars = (c: Element | undefined) => [
    ...(c?.querySelectorAll('.recharts-bar-rectangle path') ?? []),
  ];
  const grid = document.querySelector('.masi-figures')?.getBoundingClientRect();
  const figures = [...document.querySelectorAll('.masi-figures > figure')].map((f) =>
    f.getBoundingClientRect(),
  );
  const tops = [...new Set(figures.map((f) => Math.round(f.top)))];
  const dots = [
    ...(charts[0]?.querySelectorAll('.recharts-line-dots')[0]?.querySelectorAll('circle') ?? []),
  ].map(centre);
  const turnover = bars(charts[1]).map(centre);
  const series = [...(charts[2]?.querySelectorAll('.recharts-bar') ?? [])].map((g) =>
    [...g.querySelectorAll('.recharts-bar-rectangle path')].map(
      (p) => p.getBoundingClientRect().height,
    ),
  );
  const title = document.querySelector('.masi-figures-card .card-title')?.getBoundingClientRect();
  const aside = document.querySelector('.masi-figures-card .card-header-aside');
  // the 0 tick's y in a chart, and its zero line's
  const zero = (c: Element | null | undefined) => {
    const tick = [...(c?.querySelectorAll('.recharts-yAxis-tick-labels text') ?? [])].find(
      (t) => t.textContent === '0',
    );
    const line = c?.querySelector('.recharts-reference-line line');
    const t = tick?.getBoundingClientRect();
    const l = line?.getBoundingClientRect();
    return { tick: t ? t.y + t.height / 2 : NaN, line: l ? l.y : NaN };
  };
  const zeros = charts.slice(1).map(zero);
  const zeroOf = (c: Element | null) => {
    const z = zero(c);
    return Math.abs(z.tick - z.line) < 2;
  };
  return {
    focusable: document.querySelectorAll('.masi-figures-card [tabindex]:not([tabindex="-1"])')
      .length,
    legends: [charts[0], charts[2], yearChart].map((c) =>
      [...(c?.querySelectorAll('.recharts-legend-item-text') ?? [])].map((e) => ({
        text: e.textContent,
        colour: getComputedStyle(e.querySelector('span') ?? e).color,
      })),
    ),
    annualPath: (() => {
      const d = charts[0]?.querySelectorAll('.recharts-line-curve')[1]?.getAttribute('d') ?? '';
      const moves = (d.match(/M/g) ?? []).length;
      const points = d
        .split(/[ML]/)
        .filter((p) => p.includes(','))
        .map((p) => p.split(',').map(Number));
      // a step: two points one above the other
      const steps = points
        .filter(
          (p, i) =>
            i > 0 &&
            Math.abs(p[0] - points[i - 1][0]) < 0.5 &&
            Math.abs(p[1] - points[i - 1][1]) > 0.5,
        )
        .map((p) => p[0]);
      const dots = [
        ...(charts[0]?.querySelectorAll('.recharts-line-dots')[0]?.querySelectorAll('circle') ??
          []),
      ].map((c) => Number(c.getAttribute('cx')));
      return {
        moves,
        // steps are straight: a curve between two years would slope through quarters no year held
        curves: /[CQSA]/i.test(d),
        first: points[0]?.[0],
        last: points[points.length - 1]?.[0],
        steps,
        dots,
      };
    })(),
    annual: (() => {
      const curve = charts[0]?.querySelectorAll('.recharts-line-curve')[1];
      const icon = charts[0]
        ?.querySelectorAll('.recharts-legend-item')[1]
        ?.querySelector('path, line');
      return {
        stroke: curve ? getComputedStyle(curve).stroke : '',
        dashed: curve?.getAttribute('stroke-dasharray') ?? '',
        iconDashed: icon?.getAttribute('stroke-dasharray') ?? '',
      };
    })(),
    yearTickOverlap: (() => {
      const boxes = [
        ...(yearChart?.querySelectorAll('.recharts-xAxis-tick-labels text') ?? []),
      ].map((t) => t.getBoundingClientRect());
      return boxes.some((b, i) => i > 0 && b.left < boxes[i - 1].right);
    })(),
    yearBelowZero: bars(yearChart ?? undefined).filter(
      (p) => p.getBoundingClientRect().top >= zero(yearChart).line - 1,
    ).length,
    sourceSpans: [...document.querySelectorAll('.masi-figures-card .card-header-aside > span')].map(
      (e) => e.textContent,
    ),
    sources: (() => {
      const spans = [...document.querySelectorAll('.masi-figures-card .card-header-aside > span')];
      const date = document.querySelector('.masi-figures-card .card-header-aside .nowrap');
      const range = document.createRange();
      if (date) range.selectNodeContents(date);
      return {
        separators: spans.map((e) => getComputedStyle(e, '::before').content),
        stacked: spans.every(
          (e, i) =>
            i === 0 ||
            e.getBoundingClientRect().top >= spans[i - 1].getBoundingClientRect().bottom - 1,
        ),
        dateLines: date ? range.getClientRects().length : 0,
      };
    })(),
    quarterlyCharts: charts.length,
    years: {
      xTicks: texts(yearChart ?? undefined, '.recharts-xAxis-tick-labels text'),
      yTicks: texts(yearChart ?? undefined, '.recharts-yAxis-tick-labels text'),
      zeroOnAxis: zeroOf(yearChart),
      thinnestBar: Math.min(
        ...bars(yearChart ?? undefined).map((p) => p.getBoundingClientRect().width),
      ),
      thickestBar: Math.max(
        ...bars(yearChart ?? undefined).map((p) => p.getBoundingClientRect().width),
      ),
      shortestBar: Math.min(
        ...bars(yearChart ?? undefined).map((p) => p.getBoundingClientRect().height),
      ),
    },
    latest: [...document.querySelectorAll('.masi-figures-latest dd')].map((d) => d.textContent),
    captions: [...document.querySelectorAll('.masi-figures-card figcaption')].map(
      (c) => getComputedStyle(c).fontWeight,
    ),
    xTicks: charts.map((c) => texts(c, '.recharts-xAxis-tick-labels text')),
    yTicks: charts.map((c) => texts(c, '.recharts-yAxis-tick-labels text')),
    stateOverLabour:
      series.length === 2 && series[0].length > 0 && series[0].every((h, i) => h > series[1][i]),
    rowGaps: grid
      ? tops.map((t) =>
          Math.round(
            grid.right -
              Math.max(...figures.filter((f) => Math.round(f.top) === t).map((f) => f.right)),
          ),
        )
      : [NaN],
    thinnestBar: Math.min(
      ...charts.slice(1).flatMap((c) => bars(c).map((p) => p.getBoundingClientRect().width)),
    ),
    dotOverBar:
      dots.length > 0 && dots.length === turnover.length
        ? Math.max(...dots.map((d, i) => Math.abs(d - turnover[i])))
        : NaN,
    zeroOnAxis: zeros.map((z) => Math.abs(z.tick - z.line) < 2),
    belowZero: bars(charts[1]).filter((p) => p.getBoundingClientRect().top >= zeros[0].line - 1)
      .length,
    lineSegments: (
      charts[0]?.querySelector('.recharts-line-curve')?.getAttribute('d')?.match(/M/g) ?? []
    ).length,
    tallestLatest: Math.max(
      ...[...document.querySelectorAll('.masi-figures-latest dd')].map(
        (d) => d.getBoundingClientRect().height,
      ),
    ),
    source: {
      colour: aside ? getComputedStyle(aside).color : '',
      under: !!title && !!aside && aside.getBoundingClientRect().top >= title.bottom - 1,
    },
  };
}

for (const { name, path, ready, drawn, widths } of PAGES) {
  for (const width of widths ?? WIDTHS) {
    test(`${name} at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const { unanswered, errors } = await open(page, path, ready);
      expect(unanswered, 'every API call the page makes has a fixture').toEqual([]);
      expect(errors, 'the page renders without errors').toEqual([]);
      // the premise: the page shows the fixture's hard data, not an empty or failed page that has nothing to spill
      for (const [sel, [min, text]] of Object.entries(drawn)) {
        const texts = await page.locator(sel).allTextContents();
        expect(texts.length, `${sel}: the fixture's rows are drawn`).toBeGreaterThanOrEqual(min);
        // read as words: a no-break space (the one that ties a "·" to the part before it) is a space
        if (text) {
          expect(
            texts.join(' ').replace(/\s+/g, ' '),
            `${sel} shows the fixture's hard text`,
          ).toContain(text);
        }
      }
      await expect(page.locator('main'), 'no load failure').not.toContainText(/Failed to load/);

      const scrolled = await page.evaluate(() => {
        window.scrollTo(200, 0);
        return {
          x: window.scrollX,
          page: document.documentElement.scrollWidth,
          view: document.documentElement.clientWidth,
        };
      });
      expect(scrolled, 'no sideways scroll').toEqual({
        x: 0,
        page: scrolled.view,
        view: scrolled.view,
      });

      const spilling = await page.evaluate(() => {
        // a box that clips or scrolls its content (a table scroller, a clamp) owns what is past its edge
        const owns = (el: Element) =>
          ['auto', 'scroll', 'hidden', 'clip'].includes(getComputedStyle(el).overflowX);
        return [...document.querySelectorAll('main *')]
          .filter(
            (el) =>
              el instanceof HTMLElement && !['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName),
          )
          .filter((el) => el.getClientRects().length > 0 && !owns(el))
          .filter(
            (el) =>
              (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) ||
              (el.scrollHeight > el.clientHeight + 1 && el.clientHeight > 0),
          )
          .map(
            (el) =>
              `${el.tagName.toLowerCase()}.${el.className} ${el.scrollWidth}×${el.scrollHeight} > ${el.clientWidth}×${el.clientHeight}: ${(el.textContent ?? '').slice(0, 50)}`,
          );
      });
      expect(spilling, 'no text past its own box').toEqual([]);

      // a row of actions stands level: two badges on one line of a badge group share their middle (a global margin
      // meant for another element — the error banner's on a badge with the error colour — lifts one out of line). One
      // line is told by the flow, not by overlap: the next badge starts right of the last, where a wrapped one starts
      // back at the left — a lift of more than a badge's height is still on the line it was lifted from
      const askew = await page.evaluate(() =>
        [...document.querySelectorAll('main .badge-group')].flatMap((group) => {
          const rs = [...group.children]
            .filter((el) => el.getClientRects().length > 0)
            .map((el) => ({
              badge: el.classList.contains('status-badge'),
              text: (el.textContent ?? '').trim(),
              r: el.getBoundingClientRect(),
            }));
          return rs.slice(1).flatMap((b, i) => {
            const a = rs[i];
            const oneLine = b.r.left >= a.r.right - 1;
            const middle = (r: DOMRect) => r.top + r.height / 2;
            return a.badge && b.badge && oneLine && Math.abs(middle(a.r) - middle(b.r)) > 1
              ? [`${a.text} ${Math.round(a.r.top)} / ${b.text} ${Math.round(b.r.top)}`]
              : [];
          });
        }),
      );
      expect(askew, 'badges on one line stand level').toEqual([]);

      const tiny = await page.evaluate(() => {
        const targets = [
          ...document.querySelectorAll(
            'main a[href], main button, main select, main input:not([type="hidden"]), main textarea',
          ),
        ]
          .filter((el) => (el as HTMLElement).tabIndex >= 0 && el.getClientRects().length > 0)
          // a link inside a sentence is sized by its text (WCAG 2.5.8's inline exception)
          .filter(
            (el) =>
              !(
                el.tagName === 'A' &&
                el.parentElement &&
                ['P', 'LI', 'SPAN'].includes(el.parentElement.tagName) &&
                getComputedStyle(el).fontSize === getComputedStyle(el.parentElement).fontSize &&
                (el.parentElement.textContent ?? '').trim() !== (el.textContent ?? '').trim()
              ),
          )
          .map((el) => ({ el, r: el.getBoundingClientRect() }));
        const MIN = 20;
        // an undersized target is still fine with room around it: a MIN-sized square on its centre touches no other
        // target (WCAG 2.5.8's spacing exception) — a row's link is, a chip squashed against its neighbour is not
        const small = (r: DOMRect) => r.width < MIN || r.height < MIN;
        const square = (r: DOMRect) => {
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          return {
            left: cx - MIN / 2,
            right: cx + MIN / 2,
            top: cy - MIN / 2,
            bottom: cy + MIN / 2,
          };
        };
        const meet = (
          a: { left: number; right: number; top: number; bottom: number },
          b: typeof a,
        ) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const crowded = (t: { el: Element; r: DOMRect }) =>
          targets.some(
            (o) =>
              o.el !== t.el &&
              !o.el.contains(t.el) &&
              !t.el.contains(o.el) &&
              (meet(square(t.r), o.r) || (small(o.r) && meet(square(t.r), square(o.r)))),
          );
        return targets
          .filter((t) => (t.r.width < MIN || t.r.height < MIN) && crowded(t))
          .map(
            ({ el, r }) =>
              `${el.tagName.toLowerCase()} "${(el.textContent ?? el.getAttribute('aria-label') ?? '').trim().slice(0, 30)}" ${r.width.toFixed(0)}×${r.height.toFixed(0)}`,
          );
      });
      expect(
        tiny,
        'every control is at least 20 px either way, or has that much room around it',
      ).toEqual([]);

      // every select is drawn as masi draws them (36 px, the page's font), not as the browser's bare control
      const bare = await page.evaluate(() =>
        [...document.querySelectorAll('main select')]
          .filter((el) => el.getClientRects().length > 0 && el.getBoundingClientRect().height < 36)
          .map(
            (el) =>
              `select "${el.getAttribute('aria-label') ?? el.id}" ${el.getBoundingClientRect().height.toFixed(0)} px`,
          ),
      );
      expect(bare, 'every select is the masi control height').toEqual([]);
    });
  }
}

/**
 * A posting's salary at a phone's width and a desktop's: its figures and the full-time month under them each on one
 * line and starting at the same x — on a desktop in the value column right of the terms (the second dd is pinned there,
 * not dropped into the term column), on a phone under its term — and nothing past the card's padding.
 */
for (const width of [360, 1366]) {
  test(`the posting's salary: two whole lines, one under the other, inside the card, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/jobs/12', '.masi-terms');
    const m = await page.evaluate(() => {
      const terms = document.querySelector('.masi-terms');
      const card = terms?.closest('.card');
      const term = terms?.querySelector('dt');
      if (!terms || !card || !term) throw new Error('no terms card');
      const box = (el: Element) => el.getBoundingClientRect();
      const [salary, fullTime] = [...terms.querySelectorAll('dd')].slice(0, 2);
      const lineHeight = parseFloat(getComputedStyle(salary).lineHeight);
      const inner = box(card).right - parseFloat(getComputedStyle(card).paddingRight);
      return {
        texts: [salary.textContent, fullTime.textContent],
        lefts: [box(salary).left, box(fullTime).left].map(Math.round),
        termsRight: Math.round(
          Math.max(...[...terms.querySelectorAll('dt')].map((d) => box(d).right)),
        ),
        salaryTerm: { left: Math.round(box(term).left), bottom: box(term).bottom },
        salaryTop: box(salary).top,
        lines: [salary, fullTime].map((el) => Math.round(box(el).height / lineHeight)),
        past: Math.round(
          Math.max(...[...terms.querySelectorAll('dd')].map((d) => box(d).right)) - inner,
        ),
      };
    });
    expect(m.texts).toEqual(['80,000–110,000 EUR / year', '≈ 6,667–9,167 EUR / month full-time']);
    expect(m.lefts[1], 'the full-time line under the figures').toBe(m.lefts[0]);
    if (width > 600) {
      expect(m.lefts[0], 'the figures right of the terms').toBeGreaterThan(m.termsRight);
    } else {
      expect(m.lefts[0], 'on a phone the figures under their term').toBe(m.salaryTerm.left);
      expect(m.salaryTop, 'below it').toBeGreaterThanOrEqual(m.salaryTerm.bottom - 1);
    }
    expect(m.lines, 'each salary line on one line').toEqual([1, 1]);
    expect(m.past, 'nothing past the card').toBeLessThanOrEqual(0);
  });
}

for (const view of ['week', 'day']) {
  for (const width of WIDTHS) {
    test(`calendar ${view}: bookings never overlap, and every hour grid starts level, at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, `/masi/calendar?view=${view}&day=2026-09-22`, '.masi-week');
      const grid = await page.evaluate(() => {
        const overlaps: string[] = [];
        let blocks = 0;
        for (const slots of document.querySelectorAll('.masi-slots')) {
          const rects = [...slots.querySelectorAll('.masi-block')].map((b) => ({
            t: b.textContent ?? '',
            r: b.getBoundingClientRect(),
          }));
          blocks += rects.length;
          rects.forEach((a, i) =>
            rects.slice(i + 1).forEach((b) => {
              const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
              const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
              if (w > 1 && h > 1) overlaps.push(`"${a.t.slice(0, 20)}" and "${b.t.slice(0, 20)}"`);
            }),
          );
        }
        const tops = [...document.querySelectorAll('.masi-slots')].map((s) =>
          Math.round(s.getBoundingClientRect().top),
        );
        const firstHour = document.querySelector('.masi-hours .masi-hour');
        // 10:00 sits beside 10:00 all the way down, and a booking starts on its own minute of the grid
        const hourTop = new Map(
          [...document.querySelectorAll('.masi-hours .masi-hour')].map((h) => [
            (h.textContent ?? '').trim().slice(0, 2),
            h.getBoundingClientRect(),
          ]),
        );
        const misplaced: string[] = [];
        for (const col of document.querySelectorAll('.masi-slots')) {
          [...col.querySelectorAll('.masi-slot')].forEach((slot, i) => {
            const label = [...hourTop.values()][i];
            const d = Math.abs(slot.getBoundingClientRect().top - label.top);
            if (d > 1)
              misplaced.push(
                `hour ${i}: label ${label.top.toFixed(0)}, row ${slot.getBoundingClientRect().top.toFixed(0)}`,
              );
          });
          for (const b of col.querySelectorAll('.masi-block')) {
            const [hh, mm] = (b.querySelector('.masi-block-time')?.textContent ?? '').split(':');
            const row = hourTop.get(hh);
            if (!row) continue; // started before the grid's first hour: clamped to its top
            const want = row.top + (Number(mm) / 60) * row.height;
            const got = b.getBoundingClientRect().top;
            if (Math.abs(got - want) > 2)
              misplaced.push(
                `${hh}:${mm} booking at ${got.toFixed(0)}, its time at ${want.toFixed(0)}`,
              );
          }
        }
        return {
          misplaced,
          overlaps,
          blocks,
          tops,
          hoursTop: firstHour ? Math.round(firstHour.getBoundingClientRect().top) : null,
        };
      });
      expect(grid.blocks, "the fixture's timed bookings are drawn").toBeGreaterThanOrEqual(4);
      expect(grid.overlaps, 'no two bookings on top of each other').toEqual([]);
      expect(grid.misplaced, 'every hour label beside its row, every booking at its time').toEqual(
        [],
      );
      expect(
        new Set(grid.tops).size,
        `every day's grid starts level: ${grid.tops.join(', ')}`,
      ).toBe(1);
      expect(grid.hoursTop, 'the hour labels start level with the grid').toBe(grid.tops[0]);
    });
  }
}

/**
 * The Send dialog as the operator meets it: inside the viewport on a phone and on a desktop, nothing in it wider than it
 * (a long address, an unbroken line in the letter), every button and every recipient a 44 px finger target, the letter
 * scrolled inside its own box, focus inside the dialog on open, and Escape giving it back to Send.
 */
for (const width of [360, 390, 1366]) {
  test(`the Send dialog, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const { unanswered } = await open(page, '/masi/jobs/9', '.masi-send button');
    expect(unanswered, 'every API call the page makes has a fixture').toEqual([]);
    const opener = page.getByRole('button', { name: 'Send', exact: true });
    const openerBox = await opener.boundingBox();
    expect(openerBox?.width, 'Send is a finger wide').toBeGreaterThanOrEqual(44);
    expect(openerBox?.height, 'and a finger high').toBeGreaterThanOrEqual(44);
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Send the application' });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: 'Cancel' }),
      'focus is in the dialog',
    ).toBeFocused();
    await expect(dialog).toContainText('test: goes to masi-sink@pmon.dev');
    await expect(dialog).toContainText('The mail may have left');
    await expect(dialog.getByRole('button', { name: 'Send again anyway' })).toBeVisible();
    // focus on Cancel at the bottom does not scroll the mail's top - its heading, the may-have-left warning - out of view
    const top = await page.evaluate(() => {
      const d = document.querySelector('dialog.masi-send-dialog');
      const sink = d?.querySelector('.masi-send-warning');
      return d && sink
        ? {
            scrollTop: d.scrollTop,
            sinkVisible: sink.getBoundingClientRect().top >= d.getBoundingClientRect().top,
          }
        : null;
    });
    expect(top, 'the mail is read from its top').toEqual({ scrollTop: 0, sinkVisible: true });

    const m = await page.evaluate(() => {
      const d = document.querySelector('dialog.masi-send-dialog');
      if (!d) throw new Error('no dialog');
      const r = d.getBoundingClientRect();
      const owns = (el: Element) =>
        ['auto', 'scroll', 'hidden', 'clip'].includes(getComputedStyle(el).overflowX);
      const spilling = [...d.querySelectorAll('*')]
        .filter((el) => el instanceof HTMLElement && el.tagName !== 'INPUT')
        .filter((el) => el.getClientRects().length > 0 && !owns(el))
        .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
        .map(
          (el) =>
            `${el.tagName.toLowerCase()}.${el.className} ${el.scrollWidth} > ${el.clientWidth}`,
        );
      const size = (el: Element) => {
        const b = el.getBoundingClientRect();
        return `${(el.textContent ?? '').trim().slice(0, 24)} ${b.width.toFixed(0)}×${b.height.toFixed(0)}`;
      };
      const small = [...d.querySelectorAll('button, label')]
        .filter((el) => {
          const b = el.getBoundingClientRect();
          return b.width < 44 || b.height < 44;
        })
        .map(size);
      const body = d.querySelector('.masi-send-body');
      const b = body?.getBoundingClientRect();
      return {
        inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
        box: `${r.left.toFixed(0)},${r.top.toFixed(0)} ${r.width.toFixed(0)}×${r.height.toFixed(0)} in ${innerWidth}×${innerHeight}`,
        sideways: d.scrollWidth - d.clientWidth,
        spilling,
        small,
        targets: d.querySelectorAll('button, label').length,
        bodyScrolls: body ? body.scrollHeight > body.clientHeight + 1 : false,
        bodyOverflow: body ? getComputedStyle(body).overflowY : '',
        // an unbroken line in the letter wraps in its box: the letter is read down, never sideways
        bodySideways: body ? body.scrollWidth - body.clientWidth : NaN,
        bodyWithinHalf: b ? b.height <= innerHeight * 0.4 + 1 : false,
        pageX: (() => {
          window.scrollTo(200, 0);
          return window.scrollX;
        })(),
      };
    });
    expect(m.inside, `the dialog within the viewport: ${m.box}`).toBe(true);
    expect(m.sideways, 'the dialog never scrolls sideways').toBeLessThanOrEqual(1);
    expect(m.spilling, 'nothing in the dialog wider than its box').toEqual([]);
    expect(m.targets, "the fixture's buttons and recipients are drawn").toBeGreaterThanOrEqual(4);
    expect(m.small, 'every button and recipient is 44 px either way').toEqual([]);
    expect(m.bodyOverflow, 'the letter scrolls in its own box').toBe('auto');
    expect(m.bodyScrolls, "the fixture's letter is longer than its box").toBe(true);
    expect(m.bodySideways, 'the letter never scrolls sideways').toBeLessThanOrEqual(1);
    expect(m.bodyWithinHalf, 'the letter box leaves the rest of the mail in view').toBe(true);
    expect(m.pageX, 'no sideways scroll of the page').toBe(0);

    await page.keyboard.press('Escape');
    await expect(dialog, 'Escape closes it').toBeHidden();
    await expect(opener, 'and focus is back on Send').toBeFocused();
  });
}

/** Where the postings only say where to apply: each link a finger high, its unbroken URL wrapped inside the card. */
for (const width of [360, 1366]) {
  test(`apply links are finger targets, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, '/masi/jobs/10', '.masi-send-apply');
    const links = page.getByRole('list', { name: 'Where to apply' }).getByRole('link');
    await expect(links).toHaveCount(1);
    const box = await links.first().boundingBox();
    expect(box?.height, 'a finger high').toBeGreaterThanOrEqual(44);
    expect(box && box.x + box.width, 'inside the viewport').toBeLessThanOrEqual(width);
  });
}

/**
 * A report's figures at a phone's width and a desktop's: each link underlined - in a tile the number is the accent colour
 * whether it links or is a plain zero, so colour alone would not say which - and with a visible focus ring when tabbed to.
 */
for (const width of [390, 1366]) {
  test(`report figures read as links, and show where focus is, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/reports/6', '.masi-figure-link');
    const links = await page.evaluate(() =>
      [...document.querySelectorAll('.masi-figure-link')].map((a) => ({
        text: (a.textContent ?? '').trim(),
        underlined: getComputedStyle(a).textDecorationLine.includes('underline'),
      })),
    );
    expect(links.length, "the fixture's figures are drawn").toBeGreaterThanOrEqual(25);
    expect(
      links.filter((l) => !l.underlined).map((l) => l.text),
      'every figure link is underlined',
    ).toEqual([]);
    const zero = await page.evaluate(() => {
      const cell = [...document.querySelectorAll('td')].find(
        (td) => (td.textContent ?? '').trim() === '0',
      );
      return cell ? getComputedStyle(cell).textDecorationLine : 'no zero cell';
    });
    expect(zero, 'a zero is not underlined').toBe('none');
    const first = page.getByRole('link', { name: '1284 new jobs' });
    await first.focus();
    const ring = await first.evaluate((a) => {
      const s = getComputedStyle(a);
      return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
    });
    expect(ring, 'a focused figure shows its focus ring').toBe(true);
  });
}

/** The listings at a desktop's width: a board title as long as a URL wraps in its cell, the table fits its card. */
test('the listings table fits a desktop card, a long board title wrapped', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await open(
    page,
    '/masi/listings?event=CLOSED&source=cvee&from=2026-03-22T22:00:00Z&to=2026-03-29T21:00:00Z',
    'table',
  );
  const m = await page.evaluate(() => {
    const scroller = document.querySelector('.masi-table-scroll');
    const cells = [...document.querySelectorAll('td.masi-listing-url')];
    return {
      sideways: scroller ? scroller.scrollWidth - scroller.clientWidth : NaN,
      tallest: Math.max(...cells.map((c) => c.getBoundingClientRect().height)),
      cells: cells.length,
    };
  });
  expect(m.cells, "the fixture's listings are drawn").toBe(3);
  expect(m.sideways, 'the table never scrolls sideways at 1366 px').toBeLessThanOrEqual(1);
});

/** A booking's title wraps between its words: no word of the fixture's is broken across two lines, at a phone's width. */
test('booking titles wrap at words, at 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await open(
    page,
    '/masi/bookings?event=INTERVIEW_HELD&language=et&from=2026-03-22T22:00:00Z&to=2026-03-29T21:00:00Z',
    'table',
  );
  // the title column by its place, not its class: a check that selects by the rule under test finds nothing without it
  const cells = await page.locator('tbody tr td:nth-child(2)').count();
  expect(cells, "the fixture's bookings are drawn").toBe(2);
  const broken = await page.evaluate(() =>
    [...document.querySelectorAll('tbody tr td:nth-child(2)')].flatMap((td) => {
      const range = document.createRange();
      const text = td.firstChild;
      if (!text?.textContent) return [];
      // a word broken across lines has its first and last letters on different lines
      return [...text.textContent.matchAll(/[A-Za-z]{4,}/g)].flatMap((m) => {
        range.setStart(text, m.index);
        range.setEnd(text, m.index + m[0].length);
        return range.getClientRects().length > 1 ? [m[0]] : [];
      });
    }),
  );
  expect(broken, 'no word is broken across lines').toEqual([]);
});

/**
 * A report's figures are finger targets: every link at least 44 px either way, at a phone's width and a desktop's,
 * and no two of them overlapping - a box grown over its neighbour's would take its taps.
 */
for (const width of [375, 1366]) {
  test(`report figures are 44 px targets, apart, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/reports/6', '.masi-figure-link');
    const m = await page.evaluate(() => {
      // by role, not by the class under test: every link the stats draw
      const links = [...document.querySelectorAll('.masi-stats a[href]')];
      const rects = links.map((a) => ({
        name: a.getAttribute('aria-label') ?? (a.textContent ?? '').trim(),
        // an inline link broken over two lines is two boxes, each of them a target
        boxes: [...a.getClientRects()],
      }));
      const small = rects.flatMap((l) =>
        l.boxes
          .filter((b) => b.width < 44 || b.height < 44)
          .map((b) => `${l.name}: ${b.width.toFixed(1)}×${b.height.toFixed(1)}`),
      );
      const all = rects.flatMap((l) => l.boxes.map((b) => ({ name: l.name, b })));
      const overlapping = all.flatMap((x, i) =>
        all
          .slice(i + 1)
          .filter(
            (y) =>
              x.name !== y.name &&
              Math.min(x.b.right, y.b.right) - Math.max(x.b.left, y.b.left) > 0.5 &&
              Math.min(x.b.bottom, y.b.bottom) - Math.max(x.b.top, y.b.top) > 0.5,
          )
          .map((y) => `${x.name} / ${y.name}`),
      );
      return { count: links.length, small, overlapping };
    });
    expect(m.count, "the fixture's figures are drawn").toBeGreaterThanOrEqual(33);
    expect(m.small, 'every figure link is 44 px either way').toEqual([]);
    expect(m.overlapping, 'no figure link overlaps another').toEqual([]);
  });
}

/**
 * The "·" between parts goes with the part before it: at every width from a small phone's to a desktop card's, no line
 * starts with one. A sweep, not one width: where a line breaks moves with the width, and a break before a separator
 * happens only where the line fills right there.
 */
const SEPARATED: Array<[string, string, string]> = [
  ['a report', '/masi/reports/6', '.masi-figure-link'],
  ['the activity log', '/masi/activity?job=7', '.masi-activity li'],
  [
    "a report figure's filter",
    '/masi/jobs?event=NEW&from=2026-03-22T22:00:00Z&to=2026-03-29T21:00:00Z&titleNorm=java%20developer&tag=java&seniority=senior',
    '.masi-figure-filter',
  ],
];
for (const [name, path, ready] of SEPARATED) {
  test(`${name}: no line starts with a separator, 320 to 800 px`, async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await open(page, path, ready);
    const starts: string[] = [];
    let seen = 0;
    for (let width = 320; width <= 800; width += 4) {
      await page.setViewportSize({ width, height: 900 });
      const m = await page.evaluate(() => {
        const main = document.querySelector('main');
        if (!main) return { seps: 0, starts: [] as string[] };
        const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
        const chars: Array<{ node: Text; i: number }> = [];
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const t = n as Text;
          if (!t.parentElement || t.parentElement.getClientRects().length === 0) continue;
          for (let i = 0; i < t.data.length; i++) {
            if (t.data[i].trim()) chars.push({ node: t, i });
          }
        }
        const rect = (c: { node: Text; i: number }) => {
          const r = document.createRange();
          r.setStart(c.node, c.i);
          r.setEnd(c.node, c.i + 1);
          return r.getBoundingClientRect();
        };
        let seps = 0;
        const out: string[] = [];
        chars.forEach((c, k) => {
          if (c.node.data[c.i] !== '·' || k === 0) return;
          seps++;
          const dot = rect(c);
          const before = rect(chars[k - 1]);
          const middle = dot.top + dot.height / 2;
          // on the same line the dot's middle is inside the glyph box of the letter before it
          if (middle < before.top || middle > before.bottom) {
            out.push(`…${c.node.data.slice(Math.max(0, c.i - 12), c.i + 12)}`);
          }
        });
        return { seps, starts: out };
      });
      seen = Math.max(seen, m.seps);
      starts.push(...m.starts.map((s) => `${width} px: ${s}`));
    }
    expect(seen, 'the page draws separators').toBeGreaterThanOrEqual(2);
    expect(starts, 'no line starts with "·"').toEqual([]);
  });
}

/** A report figure's filter names its days whole: no date is broken across two lines, at any width a phone has. */
for (const path of [
  '/masi/activity?response=REJECTED&from=2026-03-22T22:00:00Z&to=2026-03-29T21:00:00Z',
  '/masi/jobs?event=NEW&from=2026-03-22T22:00:00Z&to=2026-03-29T21:00:00Z&titleNorm=java%20developer&tag=java&seniority=senior',
]) {
  test(`the filter's dates stay whole, 300 to 480 px: ${path.split('?')[0]}`, async ({ page }) => {
    await page.setViewportSize({ width: 480, height: 900 });
    await open(page, path, '.masi-figure-filter');
    const broken: string[] = [];
    let dates = 0;
    for (let width = 300; width <= 480; width += 2) {
      await page.setViewportSize({ width, height: 900 });
      const m = await page.evaluate(() => {
        const note = document.querySelector('.masi-figure-filter');
        if (!note) return { dates: 0, broken: [] as string[] };
        const walker = document.createTreeWalker(note, NodeFilter.SHOW_TEXT);
        let n = 0;
        const out: string[] = [];
        for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
          for (const d of t.data.matchAll(/\d{1,2}\s[A-Z][a-z]{2}\s\d{4}/g)) {
            n++;
            const r = document.createRange();
            r.setStart(t, d.index);
            r.setEnd(t, d.index + d[0].length);
            const tops = new Set([...r.getClientRects()].map((b) => Math.round(b.top)));
            if (tops.size > 1) out.push(d[0]);
          }
        }
        return { dates: n, broken: out };
      });
      dates = Math.max(dates, m.dates);
      broken.push(...m.broken.map((d) => `${width} px: ${d}`));
    }
    expect(dates, "the filter's two dates are drawn").toBe(2);
    expect(broken, 'no date broken across lines').toEqual([]);
  });
}

/**
 * The activity log is a masi page like the rest: its inputs in the page's font (not the browser's Arial), the scope chip
 * a flat badge (not a button's outset border), at a phone's width and a desktop's.
 */
for (const width of [375, 1366]) {
  test(`the activity log takes the masi pages' look, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/activity?job=7', '.masi-activity li');
    const m = await page.evaluate(() => {
      const body = getComputedStyle(document.body).fontFamily;
      const summary = document.getElementById('act-summary');
      const chip = document.querySelector('button[aria-label^="Clear the scope"]');
      return {
        body,
        summary: summary ? getComputedStyle(summary).fontFamily : 'no summary input',
        chipBorder: chip ? getComputedStyle(chip).borderTopStyle : 'no chip',
        chipFont: chip ? getComputedStyle(chip).fontFamily : 'no chip',
      };
    });
    expect(m.summary, "an input in the page's font").toBe(m.body);
    expect(m.chipFont, "the chip in the page's font").toBe(m.body);
    expect(m.chipBorder, 'the chip is flat').toBe('none');
  });
}

/** Each column's rendered width, in header order. */
async function columnWidths(page: import('@playwright/test').Page): Promise<number[]> {
  return page
    .locator('table.masi-table-fixed thead th')
    .evaluateAll((ths) => ths.map((th) => th.getBoundingClientRect().width));
}

for (const width of [1366, 1920]) {
  test(`the people list keeps its column widths whatever rows a sort brings, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/persons?sort=nameNorm,asc', 'table.masi-table-fixed tbody tr');
    const byName = await columnWidths(page);
    await open(page, '/masi/persons?sort=lastSeenAt,desc', 'text=Kati Kask-Maasikas-Mustikas 1');
    const bySeen = await columnWidths(page);
    expect(byName).toHaveLength(6);
    byName.forEach((w, i) => expect(Math.abs(w - bySeen[i])).toBeLessThan(1));
    // a long address wraps inside its cell: nothing spills past the table
    const overflow = await page
      .locator('table.masi-table-fixed td')
      .evaluateAll((tds) => tds.filter((td) => td.scrollWidth > td.clientWidth + 1).length);
    expect(overflow).toBe(0);
  });
}

test('a source name wrapped on a phone reads from the left, as the key under it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/masi/sources', 'table tbody tr .link-button');
  const names = page.locator('table tbody tr .link-button');
  // the premise: some name wraps at this width (two lines or more)
  const heights = await names.evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().height));
  const line = Math.min(...heights);
  expect(heights.some((h) => h > line * 1.5)).toBe(true);
  for (const align of await names.evaluateAll((bs) =>
    bs.map((b) => getComputedStyle(b).textAlign),
  )) {
    expect(align).not.toBe('center');
  }
});

test('the people list scrolls inside its card on a phone, the page never sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/masi/persons?sort=lastSeenAt,desc', 'text=Kati Kask-Maasikas-Mustikas 1');
  const pageScrolls = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(pageScrolls).toBe(false);
});

/**
 * Every masi list's sortable headers (ops plan 112) as a person meets them: each reads as the other headers do
 * (uppercase - a button drops it unless told), fills its header so the press is at least a finger's 44 px, and shows
 * its whole label - wrapped inside the column's steady width, never cut.
 */
const SORTED_LISTS = [
  '/masi/persons?sort=lastSeenAt,desc',
  '/masi/jobs',
  '/masi/packages',
  '/masi/bookings?event=INTERVIEW_HELD&language=et&from=2026-03-22T22:00:00Z&to=2026-03-29T21:00:00Z',
  '/masi/listings?event=CLOSED&source=cvee&from=2026-03-22T22:00:00Z&to=2026-03-29T21:00:00Z',
];
for (const width of [390, 1366]) {
  for (const path of SORTED_LISTS) {
    test(`the sortable headers of ${path.split('?')[0]} read as headers, fill them and cut nothing, at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, path, 'table th[aria-sort] button');
      const headers = await page.locator('table th[aria-sort]').evaluateAll((ths) =>
        ths.map((th) => {
          const button = th.querySelector('button') as HTMLButtonElement;
          const t = th.getBoundingClientRect();
          const b = button.getBoundingClientRect();
          return {
            label: button.textContent,
            transform: getComputedStyle(button).textTransform,
            buttonHeight: b.height,
            widthGap: Math.abs(t.width - b.width),
            cut:
              button.scrollWidth > button.clientWidth + 1 ||
              button.scrollHeight > button.clientHeight + 1,
          };
        }),
      );
      expect(headers.length).toBeGreaterThan(1);
      for (const h of headers) {
        expect(h.transform, `${h.label}: uppercase, as the other headers`).toBe('uppercase');
        expect(h.buttonHeight, `${h.label}: a 44 px press`).toBeGreaterThanOrEqual(44);
        expect(h.widthGap, `${h.label}: the button fills its header`).toBeLessThan(1);
        expect(h.cut, `${h.label}: nothing cut`).toBe(false);
      }
    });
  }
}

/**
 * The live stats' charts (the operator, 2026-11-08: "these should be charts") as drawn: four charts, each with its plot,
 * the pairs with both lines and their end names inside the chart, nothing past the page's width - on a desktop and a phone.
 */
for (const width of [390, 1366]) {
  test(`the live stats are charted day by day, every chart whole, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(
      page,
      '/masi/reports?from=2026-03-23&to=2026-04-05',
      '.masi-daily .recharts-surface',
    );
    const charts = await page.locator('.masi-daily').evaluateAll((sections) =>
      sections.map((s) => {
        // the plot, not a legend icon (recharts draws those as surfaces too)
        const svg = s.querySelector<SVGSVGElement>('.recharts-wrapper > svg.recharts-surface');
        const box = svg?.getBoundingClientRect();
        const card = s.getBoundingClientRect();
        const ends = [...s.querySelectorAll('.recharts-label-list text, .recharts-line text')].map(
          (t) => (t as SVGTextElement).getBoundingClientRect(),
        );
        return {
          name: s.getAttribute('aria-label'),
          drawn: !!svg && (box?.width ?? 0) > 200 && (box?.height ?? 0) > 150,
          lines: s.querySelectorAll('.recharts-line-curve').length,
          bars: s.querySelectorAll('.recharts-bar-rectangle').length,
          endsInside: ends.every((r) => r.right <= card.right + 1 && r.left >= card.left - 1),
          ends: ends.length,
          // two names that end close together must not print one over the other
          endsApart:
            ends.length < 2 ||
            ends[0].bottom <= ends[1].top ||
            ends[1].bottom <= ends[0].top ||
            ends[0].right <= ends[1].left ||
            ends[1].right <= ends[0].left,
          legend: [...s.querySelectorAll('.recharts-legend-item-text')].map((t) => t.textContent),
        };
      }),
    );
    expect(charts.map((c) => c.name)).toEqual([
      'Jobs per day',
      'Listings per day',
      'Your applications per day',
      'LLM spend per day',
    ]);
    for (const c of charts) expect(c.drawn, `${c.name}: drawn`).toBe(true);
    for (const pair of charts.slice(0, 2)) {
      expect(pair.lines, `${pair.name}: two lines`).toBe(2);
      expect(pair.ends, `${pair.name}: each line named at its end`).toBe(2);
      expect(pair.endsInside, `${pair.name}: the names inside the card`).toBe(true);
      expect(pair.legend, `${pair.name}: the legend in the series' order`).toEqual([
        'new',
        'closed',
      ]);
      expect(pair.endsApart, `${pair.name}: the two end names apart`).toBe(true);
    }
    expect(charts[3].bars, 'a bar a day').toBe(14);
    const pageScrolls = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(pageScrolls).toBe(false);
  });
}

/**
 * Nothing about collection is invisible (ops plan 110 PR 4): the deployment's switches on the Sources page, a source's
 * whole config and its changes when opened - a long config scrolls inside its own box, the page never sideways.
 */
for (const width of [390, 1366]) {
  test(`the Sources page shows the switches, and an opened source its config and changes, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    // GitHub is past the first page of 225 by name: found by its key, as the operator would
    await open(page, '/masi/sources?q=github', '.masi-switches dd');
    await page.getByRole('button', { name: 'GitHub — IT specialists in Estonia' }).click();
    await page.getByRole('list', { name: 'Changes' }).waitFor();
    const m = await page.evaluate(() => {
      const config = document.querySelector('.masi-config') as HTMLElement;
      return {
        pageScrolls:
          document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        configScrollsInside: getComputedStyle(config).overflowX === 'auto',
        configHeight: config.getBoundingClientRect().height,
        switchGroups: document.querySelectorAll('.masi-switch-group').length,
        changes: document.querySelectorAll('.masi-changes li').length,
        cutSwitches: [...document.querySelectorAll('.masi-switch-group dd')].filter(
          (d) => (d as HTMLElement).scrollWidth > (d as HTMLElement).clientWidth + 1,
        ).length,
        // a change line wraps inside the page: none runs past the viewport or is cut by its row
        cutChanges: [...document.querySelectorAll('.masi-changes li')].filter((li) => {
          const e = li as HTMLElement;
          return (
            e.scrollWidth > e.clientWidth + 1 ||
            e.getBoundingClientRect().right > document.documentElement.clientWidth + 1
          );
        }).length,
        configRight: config.getBoundingClientRect().right,
        viewport: document.documentElement.clientWidth,
      };
    });
    expect(m.cutChanges, 'every change line inside the page').toBe(0);
    expect(m.configRight, 'the config box inside the page').toBeLessThanOrEqual(m.viewport + 1);
    expect(m.pageScrolls, 'the page never sideways').toBe(false);
    expect(m.configScrollsInside, 'a long config scrolls in its box').toBe(true);
    expect(m.configHeight, 'the box bounded').toBeLessThanOrEqual(322);
    expect(m.switchGroups).toBe(6);
    expect(m.changes).toBe(3);
    expect(m.cutSwitches, 'no switch cut').toBe(0);
  });
}

/**
 * The Sources page's switches (the Assistant, the AI and the two AI lanes) are finger targets: each one's label, the box and its
 * words, 44 px tall; the box itself 20 px - the browser's bare 13 px box was all a finger could hit. What a switch says
 * of itself, wrapped under it on a phone, starts under the label's words, not under the box, and sits nearer them than
 * the next line - its row's, not the next's; beside the label on a desktop, level with its words.
 */
for (const width of [360, 1366]) {
  test(`the Sources page's switches are finger targets, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/sources', '.masi-sources-table');
    // the lanes read: their boxes enabled
    await expect(page.getByRole('checkbox', { name: /^Matching lane/ })).toBeEnabled();
    const m = await page.evaluate(() => {
      // by role, not by the class under test: every checkbox the page draws inside a label
      const boxes = [...document.querySelectorAll('main input[type="checkbox"]')].filter(
        (box) => box.closest('label') && box.getClientRects().length > 0,
      );
      // where text is drawn, not its boxes: a label's words (after its box), a whole element's text
      // the glyphs of the label's words, from its first text to its last - inside a span or not: a range over an
      // element measures the element's box (its line's height), not the words
      const wordsOf = (box: Element) => {
        const label = box.closest('label') as HTMLLabelElement;
        const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
        const texts: Text[] = [];
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if ((n.textContent ?? '').trim()) {
            texts.push(n as Text);
          }
        }
        const last = texts[texts.length - 1];
        const r = document.createRange();
        r.setStart(texts[0], 0);
        r.setEnd(last, last.length);
        return r.getBoundingClientRect();
      };
      const textOf = (el: Element) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return r.getBoundingClientRect();
      };
      const hint = [...document.querySelectorAll('main div')].find((d) =>
        (d.textContent ?? '').startsWith('Switched off, a lane stops'),
      ) as HTMLElement;
      return boxes.map((box, i) => {
        const label = box.closest('label') as HTMLLabelElement;
        const l = label.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        // what the switch says of itself: the row's next part
        const saidEl = label.nextElementSibling;
        const said = saidEl?.getBoundingClientRect();
        const saidText = saidEl ? textOf(saidEl) : null;
        const words = wordsOf(box);
        // the next line drawn under it: the next switch's words, after the last the hint
        const nextTop = i + 1 < boxes.length ? wordsOf(boxes[i + 1]).top : textOf(hint).top;
        return {
          name: (label.textContent ?? '').trim(),
          labelHeight: Math.round(l.height),
          box: [Math.round(b.width), Math.round(b.height)],
          // on a line of its own under the label: how far its start is from the label's words'
          wrapped: !!said && said.top >= l.bottom - 1,
          offset: said ? Math.round(said.left - words.left) : null,
          ownGap: saidText ? saidText.top - words.bottom : null,
          nextGap: saidText ? nextTop - saidText.bottom : null,
          level: saidText ? Math.abs(saidText.bottom - words.bottom) : null,
          boxAtRowStart: Math.round(
            b.left - (label.parentElement as HTMLElement).getBoundingClientRect().left,
          ),
        };
      });
    });
    expect(
      m.map((s) => s.name.split(' (')[0]),
      'the Assistant, the AI and the two lanes drawn',
    ).toEqual(['Assistant', 'AI: every call to Anthropic', 'Analysis lane', 'Matching lane']);
    for (const s of m) {
      expect(s.labelHeight, `${s.name}: its label 44 px tall`).toBeGreaterThanOrEqual(44);
      expect(s.box, `${s.name}: its box 20 px either way`).toEqual([20, 20]);
      expect(s.boxAtRowStart, `${s.name}: its box at the row's start`).toBe(0);
      if (s.wrapped) {
        expect(s.offset, `${s.name}: what it says starts under its words`).toBe(0);
        expect(
          s.ownGap,
          `${s.name}: what it says nearer its words than the next line`,
        ).toBeLessThan(s.nextGap ?? 0);
      } else if (s.level !== null) {
        // the AI switched on says nothing of itself
        expect(s.level, `${s.name}: what it says level with its words`).toBeLessThanOrEqual(1);
      }
    }
    // the fixture's notes and pauses are long: on a phone every one wraps under its switch, a desktop holds each beside
    expect(
      m.filter((s) => s.wrapped).length,
      width < 600 ? 'every note wrapped under its switch' : 'none wrapped',
    ).toBe(width < 600 ? 3 : 0);
  });
}

/** The grey of the page's pixel at (x, y), 0 black - 255 white: what is drawn there, a pseudo-element's line included. */
async function shade(page: Page, x: number, y: number): Promise<number> {
  const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  const data: Buffer[] = [];
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    if (png.toString('ascii', at + 4, at + 8) === 'IDAT') {
      data.push(png.subarray(at + 8, at + 8 + length));
    }
    at += 12 + length;
  }
  // one pixel: its row's filter byte, then its channels - as drawn, as no filter has a neighbour to subtract
  const raw = inflateSync(Buffer.concat(data));
  return Math.round((raw[1] + raw[2] + raw[3]) / 3);
}

/**
 * The AI lanes hang under the AI's own switch, as its children: their boxes under the AI's words, a rule down from the
 * AI's box (2 px, centred on it) through the AI's own note to a branch at each lane's box, ending at the last one -
 * read from the drawn pixels, as the rule and its branches are pseudo-elements, which have no box to measure. The
 * lanes a group named by the AI's switch; switched off, the AI's lanes greyed, their notes beside them as legible as
 * ever, every switch still a finger target and no two rows on top of each other.
 */
for (const width of [360, 1366]) {
  for (const aiOn of [true, false]) {
    test(`the AI lanes hang under the AI's switch, the AI ${aiOn ? 'on' : 'off'}, at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, '/masi/sources', '.masi-sources-table', (url) => {
        const a = answer(url);
        // switched off: the lanes as masi keeps them - both set on, their pauses with them
        return url.pathname === '/api/masi/lanes' && !aiOn && a
          ? { ...a, body: { ...(a.body as object), aiReady: false, ai: { on: false } } }
          : undefined;
      });
      const group = page.getByRole('group', { name: 'AI: every call to Anthropic' });
      await expect(group.getByRole('checkbox')).toHaveCount(2);
      const matching = page.getByRole('checkbox', { name: /^Matching lane/ });
      await (aiOn ? expect(matching).toBeEnabled() : expect(matching).toBeDisabled());
      const m = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll('main input[type="checkbox"]')];
        const named = (start: string) =>
          boxes.find((b) =>
            (b.closest('label')?.textContent ?? '').startsWith(start),
          ) as HTMLElement;
        const ai = named('AI: every call');
        const lanes = [named('Analysis lane'), named('Matching lane')];
        const words = (ai.nextElementSibling as HTMLElement).getBoundingClientRect();
        const rect = (e: Element) => {
          const r = e.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        };
        const rows = [ai, ...lanes].map(
          (b) => (b.closest('label') as HTMLElement).parentElement as HTMLElement,
        );
        // what the AI's switch says of itself (off: its note, wrapped under it on a phone)
        const notes = [...rows[0].querySelectorAll(':scope > span')].map(rect);
        return {
          ai: rect(ai),
          aiWordsLeft: words.left,
          aiNoteBottom: notes.length ? Math.max(...notes.map((n) => n.bottom)) : null,
          lanes: lanes.map((b) => ({
            ...rect(b),
            labelHeight: (b.closest('label') as HTMLElement).getBoundingClientRect().height,
            color: getComputedStyle(b.closest('label') as HTMLElement).color,
            // the group a <fieldset>: its role its own, no attribute
            inGroup: !!b.closest('fieldset'),
          })),
          rows: rows.map(rect),
          rowNotes: rows.map((r) =>
            [...r.querySelectorAll(':scope > span')].map((n) => getComputedStyle(n).color),
          ),
        };
      });
      const centre = (r: { left: number; right: number }) => (r.left + r.right) / 2;
      const middle = (r: { top: number; bottom: number }) => (r.top + r.bottom) / 2;
      const ruleX = centre(m.ai);
      expect(ruleX % 1, "the AI's box at a whole pixel: the rule's 2 px drawn sharp").toBe(0);
      for (const [i, lane] of m.lanes.entries()) {
        expect(lane.inGroup, `lane ${i} in the AI's group`).toBe(true);
        expect(
          Math.abs(lane.left - m.aiWordsLeft),
          `lane ${i}: its box under the AI's words`,
        ).toBeLessThanOrEqual(1);
        expect(lane.left - m.ai.left, `lane ${i}: indented under the AI`).toBeGreaterThanOrEqual(
          20,
        );
        expect(
          [lane.right - lane.left, lane.bottom - lane.top],
          `lane ${i}: its box 20 px`,
        ).toEqual([20, 20]);
        expect(lane.labelHeight, `lane ${i}: a finger target`).toBeGreaterThanOrEqual(44);
        expect(lane.color, `lane ${i}: greyed only while the AI is off`).toBe(
          aiOn ? 'rgb(51, 51, 51)' : 'rgb(118, 118, 118)',
        );
      }
      // the AI's row, then each lane's under the last: none on top of another
      for (let i = 1; i < m.rows.length; i++) {
        expect(m.rows[i].top, `row ${i} under row ${i - 1}`).toBeGreaterThanOrEqual(
          m.rows[i - 1].bottom - 0.5,
        );
      }
      // what a lane says of itself beside it never greyed with its box
      for (const colors of m.rowNotes.slice(1)) {
        expect(colors.length, 'each lane says why it waits (the fixture pauses both)').toBe(1);
        expect(colors[0], "a lane's note not greyed").not.toBe('rgb(118, 118, 118)');
      }
      const DRAWN = 200; // the rule #999 (153); the card white (255)
      const BLANK = 235;
      const at = (x: number, y: number) => shade(page, Math.floor(x), Math.floor(y));
      const [first, last] = m.lanes;
      // down from the AI's box: under it, past its note (wrapped under it on a phone), between the lanes
      const down = [
        m.ai.bottom + 2,
        Math.max(m.ai.bottom + 2, (m.aiNoteBottom ?? 0) - 2),
        (m.rows[0].bottom + first.top) / 2,
        (middle(first) + middle(last)) / 2,
        middle(last) - 3,
      ];
      for (const y of down) {
        expect(await at(ruleX - 0.5, y), `the rule drawn at y ${Math.round(y)}`).toBeLessThan(
          DRAWN,
        );
        // a line, not a band: blank a few pixels either side of it
        expect(await at(ruleX - 5, y), `left of the rule at y ${Math.round(y)}`).toBeGreaterThan(
          BLANK,
        );
        expect(await at(ruleX + 5, y), `right of the rule at y ${Math.round(y)}`).toBeGreaterThan(
          BLANK,
        );
      }
      // the rule ends at the last lane: nothing under its branch
      expect(await at(ruleX - 0.5, middle(last) + 4), 'no rule past the last lane').toBeGreaterThan(
        BLANK,
      );
      // over the AI's box it starts nowhere: the rule is the AI's, from its box down
      expect(await at(ruleX - 0.5, m.ai.top - 4), 'no rule over the AI').toBeGreaterThan(BLANK);
      for (const [i, lane] of m.lanes.entries()) {
        // a branch from the rule to the box, at the box's middle - and only there
        const x = (ruleX + 1 + lane.left) / 2;
        expect(await at(x, middle(lane) - 0.5), `lane ${i}: its branch drawn`).toBeLessThan(DRAWN);
        expect(await at(x, middle(lane) - 5), `lane ${i}: over its branch blank`).toBeGreaterThan(
          BLANK,
        );
        expect(await at(x, middle(lane) + 4), `lane ${i}: under its branch blank`).toBeGreaterThan(
          BLANK,
        );
        expect(
          await at(lane.left - 1, middle(lane) - 0.5),
          `lane ${i}: the branch at its box`,
        ).toBeLessThan(DRAWN);
      }
    });
  }
}

/**
 * The AI lanes' hint stands apart from their switches - a gap over it, a smaller type - a note on them all, not one more
 * switch. A switch that fails says so in its own row, before what the lane says of itself: on a desktop on the label's
 * line, right of its words; on a phone under them, starting where they start, above the lane's status.
 */
for (const width of [360, 1366]) {
  test(`the lanes' hint apart from the switches, a failed switch said in its row before its status, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/sources', '.masi-sources-table');
    const matching = page.getByRole('checkbox', { name: /^Matching lane/ });
    await expect(matching).toBeEnabled();
    const measure = () =>
      page.evaluate(() => {
        const box = [...document.querySelectorAll('main input[type="checkbox"]')].find((b) =>
          (b.closest('label')?.textContent ?? '').includes('Matching lane'),
        ) as HTMLInputElement;
        const label = box.closest('label') as HTMLLabelElement;
        const row = label.parentElement as HTMLElement;
        // the glyphs of the label's words (a range over an element measures its box, not the words)
        const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
        const texts: Text[] = [];
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if ((n.textContent ?? '').trim()) {
            texts.push(n as Text);
          }
        }
        const words = document.createRange();
        words.setStart(texts[0], 0);
        words.setEnd(texts[texts.length - 1], texts[texts.length - 1].length);
        const w = words.getBoundingClientRect();
        const hintEl = [...document.querySelectorAll('main div')].find((d) =>
          (d.textContent ?? '').startsWith('Switched off, a lane stops'),
        ) as HTMLElement;
        const alert = document.querySelector('main [role="alert"]');
        const status = row.querySelector('[data-testid="lane-status-matching"]');
        const font = (el: Element) => parseFloat(getComputedStyle(el).fontSize);
        const quietOrFailed = {
          gapOver: hintEl.getBoundingClientRect().top - row.getBoundingClientRect().bottom,
          smaller: font(hintEl) < font(label),
        };
        if (!alert || !status) {
          return { ...quietOrFailed, alert: null };
        }
        const a = alert.getBoundingClientRect();
        const st = status.getBoundingClientRect();
        return {
          ...quietOrFailed,
          alert: {
            inRow: row.contains(alert),
            beforeStatus: !!(
              alert.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING
            ),
            // on the label's line: overlapping its words' height, right of them, left of the status
            onLabelLine: a.top < w.bottom && a.bottom > w.top,
            rightOfWords: a.left - w.right,
            leftOfStatus: st.left - a.right,
            // under the words: where they start, over the status
            underWordsAt: Math.round(a.left - w.left),
            overStatus: st.top - a.bottom,
          },
        };
      });
    await expect(page.getByText('Switched off, a lane stops', { exact: false })).toBeVisible();
    const quiet = await measure();
    expect(quiet.gapOver, 'a gap over the hint').toBeGreaterThanOrEqual(8);
    expect(quiet.smaller, 'the hint in a smaller type than a switch').toBe(true);
    expect(quiet.alert, 'no failure yet').toBeFalsy();
    // the harness answers no switch: the PATCH fails, as masi refusing it would
    await matching.click();
    await expect(page.getByRole('alert')).toContainText('no fixture');
    const failed = await measure();
    expect(failed.alert?.inRow, "the failure in the Matching lane's row").toBe(true);
    expect(failed.alert?.beforeStatus, 'before what the lane says of itself').toBe(true);
    if (width < 600) {
      expect(failed.alert?.underWordsAt, "under the label's words, where they start").toBe(0);
      expect(failed.alert?.overStatus, 'over the status').toBeGreaterThanOrEqual(0);
    } else {
      expect(failed.alert?.onLabelLine, "on the label's line").toBe(true);
      expect(failed.alert?.rightOfWords, 'right of its words').toBeGreaterThan(0);
      expect(failed.alert?.leftOfStatus, 'left of the status').toBeGreaterThan(0);
    }
    expect(failed.gapOver, 'the hint still apart').toBeGreaterThanOrEqual(8);
  });
}

/**
 * The lanes not read is no one switch's failure: said under them all, from their left edge (the AI's box: the lanes
 * hang indented under it), above the hint - in no switch's row.
 */
for (const width of [360, 1366]) {
  test(`the lanes not read: said under the switches, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/sources', '.masi-sources-table', (url) =>
      url.pathname === '/api/masi/lanes'
        ? { status: 503, body: { message: 'masi is down' } }
        : undefined,
    );
    await expect(page.getByRole('alert')).toBeVisible();
    const m = await page.evaluate(() => {
      // the AI's box first, then the lanes'
      const boxes = [...document.querySelectorAll('main input[type="checkbox"]')].filter((b) =>
        /lane|^AI: every call/.test(b.closest('label')?.textContent ?? ''),
      );
      const last = (boxes.at(-1)?.closest('label') as HTMLElement).parentElement as HTMLElement;
      const alert = document.querySelector('main [role="alert"]') as HTMLElement;
      const hintEl = [...document.querySelectorAll('main div')].find((d) =>
        (d.textContent ?? '').startsWith('Switched off, a lane stops'),
      ) as HTMLElement;
      const a = alert.getBoundingClientRect();
      return {
        inARow: boxes.some((b) =>
          (b.closest('label')?.parentElement as HTMLElement).contains(alert),
        ),
        underRows: a.top - last.getBoundingClientRect().bottom,
        overHint: hintEl.getBoundingClientRect().top - a.bottom,
        left: Math.round(a.left - boxes[0].getBoundingClientRect().left),
      };
    });
    expect(m.inARow, "in no switch's row").toBe(false);
    expect(m.underRows, 'under the switches').toBeGreaterThanOrEqual(-1);
    expect(m.overHint, 'over the hint, apart').toBeGreaterThanOrEqual(8);
    expect(m.left, "from the switches' left edge").toBe(0);
  });
}

/**
 * The harness answers as masi does: a sort it does not know is a 400 with masi's words, which the page shows - never
 * the list in another order, which would hide a page asking for a column masi has not got.
 */
test("the Sources page shows masi's refusal of a sort it does not know", async ({ page }) => {
  await open(page, '/masi/sources?sort=bogus,asc', '.error[role="alert"]');
  await expect(page.locator('.error[role="alert"]')).toContainText("unknown sort column 'bogus'");
  await expect(page.locator('.masi-sources-table')).toHaveCount(0);
});

/**
 * A source opened in the list, on a phone: its runs sit in a cell of the sources table, whose columns break anywhere -
 * the runs table keeps a width of its own, scrolled in the panel, so no date stands a letter to a line.
 */
test('a source opened in the list reads its runs whole on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/masi/sources?q=cvee', '.masi-sources-table');
  await page.getByRole('button', { name: 'cv.ee', exact: true }).click();
  await page.locator('[data-testid="runs-cvee"] tbody tr').first().waitFor();
  const m = await page.evaluate(() => {
    const runs = document.querySelector('[data-testid="runs-cvee"]') as HTMLElement;
    return {
      // the premise: the runs inside a cell of the sources table
      inTable: !!runs.closest('.masi-sources-table td'),
      rows: [...runs.querySelectorAll(':scope > tbody > tr')].map(
        (r) => r.getBoundingClientRect().height,
      ),
    };
  });
  expect(m.inTable).toBe(true);
  expect(m.rows).toHaveLength(7);
  expect(Math.max(...m.rows), 'a run a line or two').toBeLessThanOrEqual(80);
  expect(await brokenWords(page, '[data-testid="runs-cvee"] td'), 'no word cut').toEqual([]);
});

/**
 * An opened source's runs read whole. In the sources table every cell may break anywhere (its fixed columns), and the
 * runs table under an opened row took that over: on a phone each date stood a letter to a line, a run 400 px tall. The
 * runs keep their words, and their panel scrolls them sideways - never the page.
 */
for (const width of [390, 1366]) {
  test(`an opened source's runs read whole, their panel scrolling them, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/sources/2', '[data-testid="runs-cvee"] tbody tr');
    const m = await page.evaluate(() => {
      const runs = document.querySelector('[data-testid="runs-cvee"]') as HTMLElement;
      const panel = runs.closest('.masi-source-opened') as HTMLElement;
      const heights = (sel: string) =>
        [...runs.querySelectorAll(sel)].map((r) => Math.round(r.getBoundingClientRect().height));
      return {
        // its own rows: the sources table's body is an ancestor too
        rows: heights(':scope > tbody > tr'),
        headers: heights(':scope > thead th'),
        panelRight: Math.round(panel.getBoundingClientRect().right),
        viewport: document.documentElement.clientWidth,
        pageScrolls:
          document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      };
    });
    expect(m.rows.length, "the fixture's runs are drawn").toBe(7);
    expect(
      Math.max(...m.rows),
      'a run is a line or two, not a column of letters',
    ).toBeLessThanOrEqual(80);
    expect(Math.max(...m.headers), 'a header a line or two').toBeLessThanOrEqual(80);
    expect(m.panelRight, 'the panel inside the page').toBeLessThanOrEqual(m.viewport + 1);
    expect(m.pageScrolls, 'the page never sideways').toBe(false);
  });
}

/**
 * A person's pictures and what each source has left (the operator, 2026-11-09): every image kept, sortable by when it was
 * added, inside the page at a phone's width and a desktop's.
 */
for (const width of [390, 1366]) {
  test(`a person's pictures sort by date added, and each source's tries show, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/persons/5', '[data-testid="person-pictures"] tbody tr');
    const added = () =>
      page.locator('[data-testid="person-pictures"] tbody tr td:nth-child(3)').allTextContents();
    const newestFirst = await added();
    expect(newestFirst, 'newest added first').toEqual([
      '15 Sept 2026, 09:00',
      '10 Sept 2026, 15:00',
      '1 Sept 2026, 12:00',
    ]);
    await page.getByRole('button', { name: 'Added', exact: true }).click();
    await expect.poll(added).toEqual([...newestFirst].reverse());
    await expect(page.locator('[data-testid="person-picture-tries"] tbody tr')).toHaveCount(4);
    await expect(page.locator('[data-testid="person-pictures"] img')).toHaveCount(3);
    const m = await page.evaluate(() => ({
      pageScrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      thumbs: [
        ...document.querySelectorAll<HTMLImageElement>('[data-testid="person-pictures"] img'),
      ].map((i) => ({
        width: i.getBoundingClientRect().width,
        height: i.getBoundingClientRect().height,
        loaded: i.naturalWidth,
        fit: getComputedStyle(i).objectFit,
      })),
      lastAskedWraps: [
        ...document.querySelectorAll('[data-testid="person-picture-tries"] tbody td:nth-child(4)'),
      ].some((c) => getComputedStyle(c).whiteSpace !== 'nowrap'),
      nextAsk: [
        ...document.querySelectorAll('[data-testid="person-picture-tries"] tbody td:nth-child(6)'),
      ].map((c) => c.textContent),
    }));
    const clipped = await page.evaluate(
      () =>
        [
          ...document.querySelectorAll(
            '[data-testid="person-pictures"] td, [data-testid="person-picture-tries"] td',
          ),
        ].filter((c) => c.scrollWidth > c.clientWidth + 1).length,
    );
    expect(clipped, 'no cell cut off').toBe(0);
    expect(m.pageScrolls, 'the page never sideways').toBe(false);
    expect(m.thumbs, 'every picture drawn, a square thumbnail cut to fit').toEqual(
      Array(3).fill({ width: 64, height: 64, loaded: 200, fit: 'cover' }),
    );
    const button = await page.evaluate(() => {
      const b = document.querySelector('[data-testid="person-pictures"] .picture-thumb')!;
      return { border: getComputedStyle(b).borderTopWidth, width: b.getBoundingClientRect().width };
    });
    expect(button, 'no button drawn around the picture').toEqual({ border: '0px', width: 64 });
    expect(m.lastAskedWraps, 'a date in the tries stays on one line').toBe(false);
    expect(m.nextAsk, 'when each source is asked next').toEqual([
      '22 Oct 2026, 09:00',
      'not again',
      'not needed',
      'not needed',
    ]);
  });
}

/** Where an element is on the screen: its box, rounded to the pixel. */
async function boxOf(page: Page, selector: string) {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error(`${selector} is not drawn`);
  return {
    top: b.y,
    bottom: b.y + b.height,
    left: b.x,
    right: b.x + b.width,
    w: b.width,
    h: b.height,
  };
}

/** How many lines an element's text takes, and how wide it is laid on one (its lines' widths summed). */
async function textLines(page: Page, selector: string): Promise<{ lines: number; width: number }> {
  return page.evaluate((sel) => {
    const r = document.createRange();
    r.selectNodeContents(document.querySelector(sel)!);
    const rects = [...r.getClientRects()].filter((x) => x.width > 0);
    return {
      lines: new Set(rects.map((x) => Math.round(x.top))).size,
      width: rects.reduce((sum, x) => sum + x.width, 0),
    };
  }, selector);
}

/** The words of an element's text that a line break cuts in two, as "word" - none when every word is whole. */
async function brokenWords(page: Page, selector: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const broken: string[] = [];
    for (const el of document.querySelectorAll(sel)) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent ?? '';
        let at = 0;
        for (const part of text.split(/(\s+)/)) {
          if (part.trim()) {
            const r = document.createRange();
            r.setStart(n, at);
            r.setEnd(n, at + part.length);
            if (new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) {
              broken.push(`${(el.textContent ?? '').trim()}: ${part}`);
            }
          }
          at += part.length;
        }
      }
    }
    return broken;
  }, selector);
}

/**
 * The Sources page is its list (the web UI review of plan 118's site change, 2026-11-18): the search and the "Show",
 * each named on the page, on the first screen - above the pictures' and the deployment's panels - and a page change
 * takes the window and the focus to the list's top, its pager's buttons finger targets, their words level with them.
 */
for (const [width, height] of [
  [1366, 768],
  [390, 844],
]) {
  test(`the Sources page shows its list first and pages to its top, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await open(page, '/masi/sources', '.masi-sources-table');
    for (const [label, field] of [
      ['label[for="source-q"]', '#source-q'],
      ['label[for="source-show"]', '#source-show'],
    ]) {
      const f = await boxOf(page, field);
      expect(f.bottom, `${field} on the first screen`).toBeLessThanOrEqual(height);
      expect((await boxOf(page, label)).w, `${label} shown`).toBeGreaterThan(0);
    }
    await expect(page.locator('label[for="source-q"]')).toHaveText('Key or name');
    // the collection's own panels after the list, a card's gap under it
    const list = await boxOf(page, '.masi-source-list');
    const panel = await boxOf(page, '.masi-source-list + *');
    expect(panel.top - list.bottom, 'the panels apart from the list').toBeGreaterThanOrEqual(16);
    await expect(page.locator('label[for="source-show"]')).toHaveText('Show');
    const pager = await page.evaluate(() =>
      [...document.querySelectorAll('.masi-sources-pager > *')].map((e) => {
        const r = e.getBoundingClientRect();
        return { tag: e.tagName, middle: r.top + r.height / 2, w: r.width, h: r.height };
      }),
    );
    const words = pager.find((p) => p.tag === 'SPAN');
    for (const b of pager.filter((p) => p.tag === 'BUTTON')) {
      expect(b.h, 'Previous and Next 44 px tall').toBeGreaterThanOrEqual(44);
      expect(b.w, 'and 44 px wide').toBeGreaterThanOrEqual(44);
      expect(
        Math.abs(b.middle - (words?.middle ?? 0)),
        "the pager's words level",
      ).toBeLessThanOrEqual(1);
    }
    const first = page.locator('.masi-sources-table > tbody > tr:first-child .link-button');
    const before = await first.textContent();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.locator('.masi-sources-pager .pagination-info')).toHaveText('page 2 of 5');
    await expect(first).not.toHaveText(before ?? '');
    const row = await boxOf(page, '.masi-sources-table > tbody > tr:first-child');
    expect(row.top, "the new page's first row in the window").toBeGreaterThanOrEqual(0);
    expect(row.top, "the new page's first row in the window").toBeLessThan(height);
    expect(
      await page.evaluate(() => document.activeElement?.classList.contains('masi-source-list')),
      'the focus at the list',
    ).toBe(true);
    // from the keyboard too: Next pressed with Enter puts the focus on the list with no ring round all of it, and the
    // next Tab rings the search box as every control is ringed
    await page.getByRole('button', { name: 'Next' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.masi-sources-pager .pagination-info')).toHaveText('page 3 of 5');
    const ring = () =>
      page.evaluate(() => {
        const e = document.activeElement as HTMLElement;
        return { what: e.id || e.className, outline: getComputedStyle(e).outlineStyle };
      });
    expect(await ring()).toEqual({ what: 'masi-source-list', outline: 'none' });
    await page.keyboard.press('Tab');
    expect(await ring()).toEqual({ what: 'source-q', outline: 'auto' });
  });
}

/**
 * The sources table holds whole on a 1024 px screen, and its headers break only between words - sorted by any column,
 * when the mark takes room - at the table's narrowest (a phone, scrolling in its card) and on the wide screens.
 */
for (const width of [360, 1024, 1366, 1920]) {
  test(`the sources table's headers keep their words, whole from 1024 px, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/sources', '.masi-sources-table');
    // sorted as the operator sorts it, a header press at a time: the page once (each load a cold start under load)
    const headers: Array<[string, string]> = [
      ['Source', 'name'],
      ['Kind', 'kind'],
      ['Cron', 'nextRunAt'],
      ['Requests/day', 'cap'],
      ['Health', 'health'],
      ['Last success', 'lastSuccessAt'],
    ];
    for (const [i, [column, key]] of headers.entries()) {
      if (i > 0) {
        // the page sorted: masi's answer in, and drawn
        const answered = page.waitForResponse(
          (r) => r.url().includes('/api/masi/sources?') && r.url().includes(`sort=${key}%2Casc`),
        );
        await page.getByRole('button', { name: column, exact: true }).click();
        await answered;
        await expect(page.locator('.masi-sources-table th[aria-sort="ascending"]')).toHaveText(
          new RegExp(`^${column}`),
        );
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
        );
      }
      expect(
        await brokenWords(page, '.masi-sources-table > thead th'),
        `sorted by ${column}`,
      ).toEqual([]);
      const m = await page.evaluate(() => {
        const scroller = document.querySelector(
          '.masi-table-scroll:has(> .masi-sources-table)',
        ) as HTMLElement;
        return {
          scrolls: scroller.scrollWidth > scroller.clientWidth + 1,
          cut: [...document.querySelectorAll('.masi-sources-table td')].filter(
            (td) => (td as HTMLElement).scrollWidth > (td as HTMLElement).clientWidth + 1,
          ).length,
        };
      });
      expect(m.cut, `no cell cut, sorted by ${column}`).toBe(0);
      if (width >= 1024) expect(m.scrolls, 'the table whole in its card').toBe(false);
    }
  });
}

/**
 * The pause between a source's requests, under its cap in every row: its word, field and unit on one line, the number and
 * "none" whole in the field, "cannot be read" whole under it, and nothing in the row cut by it.
 */
for (const width of [390, 1024, 1440]) {
  test(`every source's pause stands whole under its cap, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/sources', '.masi-sources-table');
    const m = await page.evaluate(() => {
      const box = (e: Element) => e.getBoundingClientRect();
      const pen = document.createElement('canvas').getContext('2d')!;
      return {
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        cut: [...document.querySelectorAll('.masi-sources-table td')].filter(
          (td) => td.scrollWidth > td.clientWidth + 1,
        ).length,
        rows: [...document.querySelectorAll('.masi-source-pause')].map((pause) => {
          const input = pause.querySelector('input')!;
          const [word, unit] = pause.querySelectorAll(':scope > span:not(.muted)');
          const style = getComputedStyle(input);
          pen.font = `${style.fontSize} ${style.fontFamily}`;
          const words = pen.measureText(input.value || input.placeholder).width;
          const level = (e: Element) =>
            box(e).top < box(input).bottom - 5 && box(e).bottom > box(input).top + 5;
          return {
            shows: input.value || input.placeholder,
            unit: unit?.textContent ?? '',
            fits:
              words <=
              input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
            oneLine: level(word) && (!unit || level(unit)),
            underCap: box(input).top >= box(pause.parentElement!.querySelector('input')!).bottom,
            height: box(input).height,
            inCell: box(pause.lastElementChild!).right <= box(pause.closest('td')!).right,
          };
        }),
      };
    });
    expect(m.rows, 'a pause in every row').toHaveLength(50);
    const shown = new Set(m.rows.map((r) => `${r.shows} ${r.unit}`.trim()));
    for (const pause of ['none', '0.7 s', '1.2 s', '3 s', '12.5 s']) expect(shown).toContain(pause);
    for (const r of m.rows) {
      expect(r, r.shows).toMatchObject({ fits: true, oneLine: true, underCap: true, inCell: true });
      expect(r.height, 'as tall as the other fields').toBeGreaterThanOrEqual(36);
    }
    expect(m.cut, 'no cell cut').toBe(0);
    expect(m.sideways, 'the page never sideways').toBeLessThanOrEqual(0);
    // the room it takes is not the names': "(SmartRecruiters)" stays one word
    expect(await brokenWords(page, '.masi-sources-table .link-button')).toEqual([]);

    // one masi cannot read, the page's only one: its words under its field, inside the cell
    await open(page, '/masi/sources?q=manual', '.masi-source-pause .muted');
    expect(await brokenWords(page, '.masi-source-pause .muted')).toEqual([]);
    const [cell, words] = [
      await boxOf(page, 'td:has(> .masi-source-pause)'),
      await boxOf(page, '.masi-source-pause .muted'),
    ];
    expect(words.right, '"cannot be read" inside its cell').toBeLessThanOrEqual(cell.right);
  });
}

/**
 * One source alone reads down as one record on a phone: its health and actions on the first screen, nothing off the
 * side; its name the page's title, beside the way back (a finger target, on one line), which wraps under a long name.
 */
for (const [width, height, id] of [
  [390, 844, 2],
  [360, 740, 6],
]) {
  test(`one source alone reads down on a phone, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, `/masi/sources/${id}`, '.masi-source-own');
    await expect(page.locator('.masi-sources-table')).toHaveCount(0);
    const m = await page.evaluate(() => ({
      right: Math.max(
        ...[...document.querySelectorAll('.masi-source-own dd, .masi-source-actions button')].map(
          (e) => e.getBoundingClientRect().right,
        ),
      ),
      actions: Math.max(
        ...[...document.querySelectorAll('.masi-source-actions button')].map(
          (e) => e.getBoundingClientRect().bottom,
        ),
      ),
      viewport: document.documentElement.clientWidth,
    }));
    expect(m.right, 'every field inside the screen').toBeLessThanOrEqual(m.viewport);
    // "0.7 s between requests": the unit is beside its number, never alone under it
    const pause = await boxOf(page, '.masi-source-own .masi-source-pause input');
    const unit = await boxOf(page, '.masi-source-own .masi-source-pause > span');
    expect(unit.top, "the unit on its field's line").toBeLessThan(pause.bottom);
    expect(unit.left, 'after it').toBeGreaterThan(pause.right);
    for (const field of [
      '.masi-source-own input[aria-label^="Cron"]',
      '.masi-source-own input[type="number"]',
      '.masi-source-own .masi-source-pause input',
    ]) {
      expect(
        (await boxOf(page, field)).h,
        `${field} the masi control height`,
      ).toBeGreaterThanOrEqual(36);
    }
    expect(m.actions, 'the actions on the first screen').toBeLessThanOrEqual(height);
    expect((await boxOf(page, '.masi-source-own dd:nth-of-type(3)')).bottom).toBeLessThanOrEqual(
      height,
    );
    const back = await boxOf(page, '.masi-back-link');
    const title = await boxOf(page, '.masi-sources-card .card-title');
    expect(back.h, '"all sources" a finger target').toBeGreaterThanOrEqual(44);
    expect(await brokenWords(page, '.masi-back-link'), '"all sources" whole').toEqual([]);
    // under the longest source name (id 6) too: "all sources" on one line, never squeezed to "all / sources"
    expect((await textLines(page, '.masi-back-link')).lines, '"all sources" on one line').toBe(1);
    expect(
      back.left >= title.right || back.top >= title.bottom - 1,
      'the way back beside the title or under it, never over it',
    ).toBe(true);
  });
}

/**
 * The list's header on a phone: the title and the counts on one line while both fit whole, a gap between them, else the
 * counts on a line of their own under the title. The width it turns at is the words' own in the font of the machine that
 * draws them (375 px held both on a desktop's Cantarell, never on the CI image's fonts): measured here, not assumed.
 */
for (const fits of [false, true]) {
  test(`the Sources page's header wraps whole: ${fits ? 'just wide' : 'a little too narrow'} for one line`, async ({
    page,
  }) => {
    const width = 390;
    await page.setViewportSize({ width, height: 800 });
    await open(page, '/masi/sources', '.masi-sources-table');
    const COUNTS = '.masi-sources-card > .card-header > .muted';
    const roomy = await boxOf(page, '.masi-sources-card > .card-header');
    const words =
      (await textLines(page, '.masi-sources-card .card-title')).width +
      (await textLines(page, COUNTS)).width;
    const turns = width - (roomy.w - (words + 16)); // the page this wide holds the title, the gap and the counts exactly
    await page.setViewportSize({ width: Math.round(turns) + (fits ? 2 : -2), height: 800 });

    const header = await boxOf(page, '.masi-sources-card > .card-header');
    const title = await boxOf(page, '.masi-sources-card .card-title');
    const counts = await boxOf(page, COUNTS);
    if (fits) {
      expect(counts.top, 'the counts beside the title').toBeLessThan(title.bottom);
      expect(counts.left - title.right, 'never pressed against it').toBeGreaterThanOrEqual(16);
    } else {
      expect(counts.top, 'the counts under the title').toBeGreaterThanOrEqual(title.bottom);
    }
    expect((await textLines(page, COUNTS)).lines, 'the counts on one line').toBe(1);
    expect(counts.right, 'inside the card').toBeLessThanOrEqual(header.right + 1);
    expect(await brokenWords(page, COUNTS)).toEqual([]);
    expect(counts.h, 'the counts on one line').toBeLessThan(30);
  });
}

/** The app under its top bar, with nine links or four, and an e-mail. */
async function openApp(page: Page, links: 4 | 9, email = 'firstname.lastname@example.com') {
  await page.route('**/api/**', (route) => {
    const a = answer(new URL(route.request().url()));
    return route.fulfill({ status: a?.status ?? 204, json: a?.body ?? {} });
  });
  const asked = new URLSearchParams({ app: '1', links: String(links), email, path: '/masi/jobs' });
  await page.goto(`/?${asked.toString()}`);
  await page.locator('main table').waitFor();
}

/** The top bar as drawn: what is wrong with it, and its measures. */
async function topBar(page: Page) {
  return page.evaluate(() => {
    const box = (e: Element) => e.getBoundingClientRect();
    const name = (e: Element) => e.textContent.trim() || 'the logo';
    const textLines = (e: Element) => {
      const words = document.createRange();
      words.selectNodeContents(e);
      return new Set([...words.getClientRects()].map((r) => Math.round(r.top))).size;
    };
    const view = document.documentElement.clientWidth;
    const links = [...document.querySelectorAll('.header .nav a')];
    const email = document.querySelector('.header-username')!;
    const logout = document.querySelector('.header .btn-logout')!;
    const logo = document.querySelector('.header-logo')!;
    const parts = [...links, logo, email, logout];
    const level = (a: DOMRect, b: DOMRect) => a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const faults: string[] = [];
    if (document.documentElement.scrollWidth > view) faults.push('the page scrolls sideways');
    parts.forEach((e, i) => {
      const r = box(e);
      if (r.left < 0 || r.right > view) faults.push(`${name(e)} past the screen`);
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!e.contains(at)) faults.push(`${name(e)} covered`);
      for (const other of parts.slice(i + 1)) {
        const o = box(other);
        const wide = Math.min(r.right, o.right) - Math.max(r.left, o.left);
        if (wide > 0.5 && Math.min(r.bottom, o.bottom) - Math.max(r.top, o.top) > 0.5) {
          faults.push(`${name(e)} over ${name(other)}`);
        }
      }
    });
    if (!parts.some((e) => e !== logo && level(box(e), box(logo)))) {
      faults.push('a row for the logo alone');
    }
    for (const e of [...links, logout]) {
      if (textLines(e) > 1) faults.push(`${name(e)} broken in two`);
      if (box(e).height < 44) faults.push(`${name(e)} no finger target`);
      if (box(e).height > 50) faults.push(`${name(e)} higher than one line`);
    }
    // the rows by the links and Logout, each 44 px high: from one to the next, their height and what is between them
    const tops = [...new Set([...links, logout].map((e) => Math.round(box(e).top)))].sort(
      (x, y) => x - y,
    );
    const close = tops.slice(1).filter((top, i) => top - tops[i] < 44 + 5 && top - tops[i] > 5);
    if (close.length > 0) faults.push('rows without a gap between them');
    return {
      faults,
      links: links.length,
      emailLines: textLines(email),
      emailCut: email.scrollWidth > email.clientWidth + 1 && email.clientWidth > 0,
      height: Math.round(box(document.querySelector('.header')!).height),
      logoOffMiddle: Math.abs((box(logo).left + box(logo).right) / 2 - view / 2),
    };
  });
}

/**
 * The site's own top bar with every link it can have: nothing of it past the screen (it was 1007 px wide on any phone,
 * the page with it), nothing over another, each link where a finger or a pointer reaches it, a finger's 44 px high and on
 * one line - "RSS Feeds" broke in two up to 1440 px, and every link with it was as tall as two lines. One row where it
 * fits, the logo in the middle where the links leave it there.
 */
for (const width of [320, 360, 390, 600, 768, 1023, 1024, 1280, 1366, 1440, 1920]) {
  test(`the top bar holds inside the screen, every link whole and reachable, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await openApp(page, 9);
    const bar = await topBar(page);
    expect(bar.links, 'every link the bar can have').toBe(9);
    expect(bar.faults).toEqual([]);
    if (width >= 390) expect(bar.emailLines, 'the e-mail on one line').toBe(1);
    // 76 px: one row of 44 and the bar's own 32; a second row is 50 more
    if (width >= 1280) expect(bar.height, 'one row').toBeLessThan(80);
    else if (width >= 768) expect(bar.height, 'two rows at most').toBeLessThan(130);
    if (width >= 1920) expect(bar.logoOffMiddle, 'the logo in the middle').toBeLessThan(2);
  });
}

/**
 * The same with a user's four links or an admin's nine, and an e-mail of 18 to 64 characters: the logo never has a row for
 * itself (from 30 characters it had, on every phone), the e-mail breaks where a row cannot hold it and is never cut.
 */
for (const width of [320, 360, 390, 428, 768, 900, 1024, 1136, 1440]) {
  test(`the top bar with a short and a long e-mail, four links and nine, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const heights: Record<string, number> = {};
    for (const links of [4, 9] as const) {
      for (const length of [18, 30, 40, 64]) {
        const which = `${links} links, ${length} characters`;
        await openApp(page, links, `${'x'.repeat(length - 12)}@example.com`);
        const bar = await topBar(page);
        expect(bar.links, which).toBe(links);
        expect(bar.faults, which).toEqual([]);
        expect(bar.emailCut, `${which}: the e-mail cut off`).toBe(false);
        heights[which] = bar.height;
        if (links === 4 && length === 18 && width >= 900) {
          expect(bar.logoOffMiddle, `${which}: the logo in the middle`).toBeLessThan(2);
        }
      }
    }
    // a long e-mail beside or under the logo costs its own lines (23 px each), never a row more than one
    for (const links of [4, 9]) {
      const [short, long] = [
        heights[`${links} links, 18 characters`],
        heights[`${links} links, 64 characters`],
      ];
      expect(long - short, `${links} links: what the longest e-mail adds`).toBeLessThanOrEqual(75);
    }
  });
}

/** What the filter row and the rows under it hold in every state: nothing cut off, nothing over another, all inside the page. */
async function filterFaults(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const view = document.documentElement.clientWidth;
    const say = (e: Element) => `${e.tagName} "${(e.textContent || '').trim().slice(0, 30)}"`;
    const faults: string[] = [];
    if (document.documentElement.scrollWidth > view) faults.push('the page scrolls sideways');
    const controls = [...document.querySelectorAll('.masi-filters :is(input, select, button)')].map(
      (e) => ({ e, r: e.getBoundingClientRect() }),
    );
    controls.forEach(({ e, r }, i) => {
      if (r.left < 0 || r.right > view) faults.push(`${say(e)} past the page`);
      for (const other of controls.slice(i + 1)) {
        const w = Math.min(r.right, other.r.right) - Math.max(r.left, other.r.left);
        const h = Math.min(r.bottom, other.r.bottom) - Math.max(r.top, other.r.top);
        if (w > 1 && h > 1) faults.push(`${say(e)} over ${say(other.e)}`);
      }
    });
    for (const e of document.querySelectorAll(
      '.masi-filters button, .masi-address-list, .masi-address-list *, td, td :not(.sr-only)',
    )) {
      if (e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1) faults.push(`${say(e)} cut off`);
    }
    // a placeholder is no box's content: its words measured in the field's own font
    const pen = document.createElement('canvas').getContext('2d')!;
    for (const e of document.querySelectorAll<HTMLInputElement>('.masi-address input')) {
      const style = getComputedStyle(e);
      pen.font = `${style.fontSize} ${style.fontFamily}`;
      const room = e.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      if (pen.measureText(e.placeholder).width > room) faults.push('the placeholder cut off');
    }
    for (const e of document.querySelectorAll('.masi-address-list [role=option]')) {
      const r = e.getBoundingClientRect();
      const at = document.elementFromPoint(r.left + 10, r.top + r.height / 2);
      if (r.right > view || (r.bottom < window.innerHeight && !e.contains(at))) {
        faults.push(`${say(e)} covered or past the page`);
      }
      if (r.height < 44) faults.push(`${say(e)} no finger target`);
    }
    return faults;
  });
}

/** A row's last words, "on-site" or "32 km", go to the next line whole: "on-" at the end of one and "site" under it read as two. */
for (const width of [390, 1366]) {
  test(`the Location column never breaks "on-site" in two, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    // a town a letter longer in each row: in some of them the line ends inside the word, whatever the font
    const rows = Array.from({ length: 24 }, (_, i) => ({
      id: 100 + i,
      title: `Job ${i}`,
      companyName: 'Nortal AS',
      status: 'OPEN',
      sources: [],
      remote: 'ON_SITE',
      places: [{ town: `Tow${'n'.repeat(i + 1)}`, country: 'Latvia', km: null }],
      firstSeenAt: '2026-09-18T08:00:00Z',
      reopenedCount: 0,
    }));
    await open(page, '/masi/jobs', 'tbody tr', (url) =>
      url.pathname.endsWith('/masi/jobs')
        ? { status: 200, body: { content: rows, page: 0, size: 50, totalElements: rows.length } }
        : undefined,
    );
    const words = await page.locator('.masi-whole').evaluateAll((spans) =>
      spans.map((span) => ({
        lines: span.getClientRects().length,
        wrapped:
          span.getBoundingClientRect().top > span.parentElement!.getBoundingClientRect().top + 10,
      })),
    );
    expect(words).toHaveLength(rows.length);
    expect(
      new Set(words.map((w) => w.wrapped)),
      'the premise: on the line in some, under it in others',
    ).toEqual(new Set([false, true]));
    expect(words.filter((w) => w.lines > 1)).toEqual([]);
  });
}

/** The address filter (ops plan 115) of the three lists: closed, its suggestions open, a place chosen, then a distance. */
for (const list of ['jobs', 'companies', 'persons']) {
  for (const width of [360, 390, 1366]) {
    test(`${list} by place, every state whole, at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      const { unanswered, errors } = await open(page, `/masi/${list}`, 'tbody tr');
      expect(await filterFaults(page), 'as it opens').toEqual([]);

      const field = page.getByRole('combobox', { name: 'Place' });
      await field.fill('Halle');
      const options = page.locator('.masi-address-list [role=option]');
      await expect(options).toHaveCount(11); // a page of ten, and "more…"
      expect(await filterFaults(page), 'the suggestions open').toEqual([]);
      const [under, over] = [
        await boxOf(page, '.masi-address-list'),
        await boxOf(page, '.masi-address input'),
      ];
      expect(Math.abs(under.top - over.bottom), 'right under the field').toBeLessThan(2);
      expect(
        await page
          .locator('.masi-address-list')
          .evaluate((e) => getComputedStyle(e).backgroundColor),
        'the rows under the list do not show through it',
      ).toMatch(/^rgb\(/); // see-through is an rgba()
      await options.filter({ hasText: 'more…' }).click();
      await expect(options).toHaveCount(12);

      await options.filter({ hasText: 'formerly' }).click();
      await expect(page.getByLabel('How far')).toBeFocused();
      expect(await filterFaults(page), 'in the place').toEqual([]);

      await page.getByLabel('How far').selectOption('within');
      await page.getByLabel('Distance in km').fill('50');
      await expect(page.locator('td').filter({ hasText: '9.4 km' }).first()).toBeAttached();
      expect(await filterFaults(page), 'within a distance').toEqual([]);
      const [far, km] = [await boxOf(page, '.masi-distance select'), await boxOf(page, '.masi-km')];
      expect(Math.abs(far.top - km.top), '"within 50 km" on one line').toBeLessThan(2);
      expect(km.left - far.right, 'the number apart from the menu').toBeGreaterThanOrEqual(6);
      const word = await page.locator('.masi-distance label').evaluate((label) => {
        const r = document.createRange();
        r.selectNodeContents(label.lastChild!);
        return { top: r.getBoundingClientRect().top, left: r.getBoundingClientRect().left };
      });
      expect(word.top, 'the word "km" beside its number').toBeLessThan(km.bottom - 10);
      expect(word.left, 'and after it').toBeGreaterThanOrEqual(km.right - 1);
      expect(unanswered).toEqual([]);
      expect(errors).toEqual([]);
    });

    test(`${list} by place while the search is down says so, and lists without it, at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(
        page,
        `/masi/${list}?address=Halle&place=503&near=51.48,11.97`,
        '.empty-state',
        (url) =>
          url.searchParams.has('place') ? { status: 503, body: { error: 'down' } } : undefined,
      );
      await expect(page.locator('.empty-state')).toHaveText(
        'Search by place is not available now.',
      );
      expect((await textLines(page, '.empty-state')).lines, 'one line').toBe(1);
      await expect(page.locator('table')).toHaveCount(0);
      expect(await filterFaults(page)).toEqual([]);
      // a short place, on one line: as tall as a finger on a phone, as the controls beside it on a computer
      const chip = await boxOf(page, '.masi-address-filter > button');
      expect(chip.h, 'the place taken off by a finger').toBeGreaterThanOrEqual(
        width < 700 ? 44 : 36,
      );
      await page.getByRole('button', { name: 'remove Halle' }).click();
      await expect(page.locator('tbody tr').first()).toBeVisible();
    });
  }
}

/**
 * A report's unwell sources: each a finger target (the pill keeps its size inside), underlined as a link, the first
 * row apart from the counts line; "and 7 more" the same. The month's runs by outcome show their words whole, and the
 * sources' table keeps each run count with its word.
 */
for (const width of [390, 1366]) {
  test(`a report's sources are links a finger can take, their words whole, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi/reports/6', '[data-testid="source-health"]');
    const m = await page.evaluate(() => {
      const links = [...document.querySelectorAll('[data-testid="source-health"] a')];
      const pills = links.map((a) => a.querySelector('.status-badge') as HTMLElement);
      return {
        links: links.length,
        short: links.filter((a) => a.getBoundingClientRect().height < 44).length,
        plain: pills.filter((p) => !getComputedStyle(p).textDecorationLine.includes('underline'))
          .length,
        more: (links[links.length - 1].textContent ?? '').trim(),
        gap:
          pills[0].getBoundingClientRect().top -
          document.querySelector('[data-testid="source-counts"]')!.getBoundingClientRect().bottom,
        cutLabels: [
          ...document.querySelectorAll('[data-testid="bars-Runs by outcome"] .masi-bar-label'),
        ]
          .filter((l) => (l as HTMLElement).scrollWidth > (l as HTMLElement).clientWidth + 1)
          .map((l) => l.textContent),
        restRow: (() => {
          const rows = [...document.querySelectorAll('.masi-stats tbody tr')];
          return rows[rows.length - 1].getBoundingClientRect().height;
        })(),
      };
    });
    expect(m.links, 'fifty sources and "and 7 more"').toBe(51);
    expect(m.more).toBe('and 7 more');
    expect(m.short, 'every source link 44 px tall').toBe(0);
    expect(m.plain, 'every pill underlined').toBe(0);
    expect(m.gap, 'the pills apart from the counts line').toBeGreaterThanOrEqual(6);
    expect(m.cutLabels, '"skipped budget" and the rest whole').toEqual([]);
    expect(
      await brokenWords(page, '.masi-stats tbody td .masi-nowrap'),
      'each run count with its word',
    ).toEqual([]);
    expect(
      await page.evaluate(
        () =>
          [...document.querySelectorAll('.masi-stats tbody td .masi-nowrap')].filter(
            (s) => new Set([...s.getClientRects()].map((r) => Math.round(r.top))).size > 1,
          ).length,
      ),
      'each "N outcome" on one line',
    ).toBe(0);
    expect(
      m.restRow,
      'the other sources a row of a few lines, not a word a line',
    ).toBeLessThanOrEqual(110);
  });
}

/**
 * The overview when more sources want a look than it lists (a bad day: twelve, ten at most listed): "See all 12" is a
 * finger target on its own line under them.
 */
for (const width of [390, 1366]) {
  test(`the overview's "See all" is a link a finger can take, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const usual = answer(new URL('https://pmon.dev/api/masi/dashboard'))?.body as Record<
      string,
      unknown
    >;
    const counts = usual.sourceCounts as Record<string, number>;
    await open(page, '/masi', '.masi-see-all', (url) =>
      url.pathname === '/api/masi/dashboard'
        ? { status: 200, body: { ...usual, sourceCounts: { ...counts, ATTENTION: 12 } } }
        : undefined,
    );
    await expect(page.locator('.masi-see-all')).toHaveText('See all 12');
    const b = await boxOf(page, '.masi-see-all');
    expect(b.h, '"See all" 44 px tall').toBeGreaterThanOrEqual(44);
    expect(b.w, 'and 44 px wide').toBeGreaterThanOrEqual(44);
  });
}

/** The overview's sources wanting a look: each name a finger target. */
for (const width of [390, 1366]) {
  test(`the overview's sources are links a finger can take, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/masi', '[data-testid="source-counts"]');
    const heights = await page.evaluate(() =>
      [...document.querySelectorAll('.masi-table-scroll tbody a')].map(
        (a) => a.getBoundingClientRect().height,
      ),
    );
    expect(heights).toHaveLength(8);
    expect(Math.min(...heights), 'every name 44 px tall').toBeGreaterThanOrEqual(44);
  });
}

/** The assistant's switch and what it says of itself stand apart; the pictures' button is drawn as the page's are. */
test('the Sources page draws its switch and its buttons as masi does', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await open(page, '/masi/sources', '.masi-sources-table');
  const label = await boxOf(page, '.masi-switch-row > label');
  const note = await boxOf(page, '.masi-switch-row > .muted');
  expect(note.left - label.right, 'a space between "LinkedIn)" and "off"').toBeGreaterThanOrEqual(
    8,
  );
  const button = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) =>
      x.textContent?.includes('Collect pictures now'),
    )!;
    const search = document.querySelector('.masi-filters .btn-small')!;
    const style = (e: Element) => {
      const s = getComputedStyle(e);
      return `${s.fontFamily}|${s.borderRadius}|${s.backgroundColor}`;
    };
    return { collect: style(b), search: style(search) };
  });
  expect(button.collect, "the pictures' button as the page's Search button").toBe(button.search);
});
