/**
 * What masi answers the layout test's pages: the unit tests' fixtures (src/pages/masi/fixtures.ts), made hard for a
 * layout — long titles, an unbroken URL, a JSON pointer, three bookings in one hour, a day with more chips than a month
 * cell holds. Typed against the API's own interfaces, so a changed response shape fails the typecheck, not the page.
 * An API call this file does not answer fails the test (layout.spec.ts), so no page renders on a missing fixture.
 */
import type {
  ChartDataByCollection,
  CvMaster,
  CvVersionMeta,
  MasiCalendar,
  MasiAddressSuggestion,
  MasiCalendarEvent,
  MasiCompany,
  MasiCompanyFigures,
  MasiCompanyVisits,
  MasiPerson,
  MasiActivity,
  MasiJob,
  MasiListingRow,
  MasiMarketCountry,
  MasiMatch,
  MasiPackage,
  MasiPackageSend,
  MasiRowPlace,
  MasiDashboard,
  MasiReport,
  MasiScope,
  MasiSendPreview,
  MasiSource,
  MasiSourceCounts,
  MasiSourceRun,
  MasiSourceState,
  Paged,
  PagedResponse,
  RssFeedMonitorConfig,
  RssFeedResult,
  RssOptions,
  MasiContactPicture,
  MasiPictureTries,
} from '../src/services/api';
import { readFileSync } from 'node:fs';
import {
  bookings,
  job,
  listings as listingRows,
  prepared,
  sendPreview,
} from '../src/pages/masi/fixtures';
import { report } from '../src/pages/masi/statsFixture';
import { periodReport } from '../src/pages/masi/assistantFixture';

/** The real masi answer the Match card's unit test uses (a JSON file: read, not imported, in Node). */
const aiMatch: unknown = JSON.parse(
  readFileSync(new URL('../src/pages/masi/aiMatchFixture.json', import.meta.url), 'utf8'),
);

/** A title as long as a board's, with no break a narrow column would like. */
const LONG_TITLE =
  'Senior Backend Engineer (Java / Kotlin, Kafka, PostgreSQL, Kubernetes) for the payments platform — hybrid, Tallinn or Tartu';
const UNBROKEN =
  'https://example.com/a/very/long/unbroken/path/that/never/has/a/space/in/it/and/keeps/going/and/going';

const detail: MasiJob = { ...job, title: LONG_TITLE, match: aiMatch as MasiMatch };

/**
 * A posting with every term masi reads: a yearly euro figure (so a second, full-time monthly line), a form of work, a
 * country, and the longest remote scope masi keeps (200 characters) with an unbroken run in it.
 */
const termed: MasiJob = {
  ...detail,
  id: 12,
  salaryMin: 80000,
  salaryMax: 110000,
  salaryCurrency: 'EUR',
  salaryPeriod: 'YEAR',
  salaryMonthlyEurFteMin: 6667,
  salaryMonthlyEurFteMax: 9167,
  employmentType: 'FIXED_TERM',
  country: 'EE',
  remoteScope:
    `Remote within the EU/EEA, Estonia, Finland, Latvia, Lithuania, Sweden — ${UNBROKEN}`.slice(
      0,
      200,
    ),
};
const details: Record<string, MasiJob> = { '12': termed };

const master: CvVersionMeta = {
  version: 1,
  note: 'the first master',
  active: true,
  activatedAt: '2026-09-18T10:00:00Z',
  createdAt: '2026-09-18T09:00:00Z',
  schemaVersion: '1',
  language: 'en',
  translatedFrom: null,
  reviewedAt: null,
  current: null,
  parity: null,
};

function translation(version: number, over: Partial<CvVersionMeta>): CvVersionMeta {
  return {
    ...master,
    version,
    active: false,
    activatedAt: null,
    language: 'et',
    translatedFrom: 1,
    current: false,
    parity: [],
    note: null,
    ...over,
  };
}

const versions: CvVersionMeta[] = [
  translation(4, { reviewedAt: '2026-09-24T10:00:00Z', current: true }),
  translation(3, {}),
  translation(2, {
    parity: [
      '/summary: "juhtisin" claims more than the source\'s wording',
      "/experience/0/achievements/3/statement: does not carry its metric's figures [800 ms, 120 ms]",
      `/experience/0/achievements/4/metric:${UNBROKEN}`,
    ],
  }),
  master,
];

const cv: CvMaster = {
  active: master,
  yaml: 'schema_version: "1"\nlanguage: en\n',
  completeness: {
    score: 86,
    gaps: ['Riigi Infosüsteemide Amet — Software Developer: no achievement carries a metric'],
  },
};

const packages: MasiPackage[] = [
  {
    ...(prepared as MasiPackage),
    jobTitle: LONG_TITLE,
    language: 'et',
    tunedFromVersion: 4,
    writtenIn: 'et',
    lint: [{ rule: 'duty', detail: `role 0 bullet reads as a duty without a result: ${UNBROKEN}` }],
  },
  {
    ...(prepared as MasiPackage),
    id: 12,
    status: 'FAILED',
    error: `the model refused: ${LONG_TITLE} ${UNBROKEN}`,
  },
];

/** Job 9: a REVIEWED package to Send; job 10: one whose postings named nobody to mail, only where to apply. */
const reviewed: MasiPackage = {
  ...(prepared as MasiPackage),
  id: 21,
  jobId: 9,
  status: 'REVIEWED',
};
const reviewedNoMail: MasiPackage = { ...reviewed, id: 22, jobId: 10 };
/** Job 11: a package masi mailed, on test - who it was for (a long name and address) and the sink it went to. */
const mailed: MasiPackage = {
  ...reviewed,
  id: 23,
  jobId: 11,
  status: 'APPLIED',
  appliedAt: '2026-10-19T09:30:00Z',
};
const mailedSend: MasiPackageSend = {
  contactId: 40,
  toName: 'Kati-Liisa Karu-Kaasik',
  toAddress: 'kati-liisa.karu-kaasik.talent.acquisition@nortal-recruitment-services.example.com',
  deliveredTo: 'masi-sink@pmon.dev',
  status: 'SENT',
  error: null,
  messageId: '<20261019093000.a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6@pmon.dev>',
  claimedAt: '2026-10-19T09:29:58Z',
  sentAt: '2026-10-19T09:30:00Z',
  attempt: 1,
  token: null,
  note: null,
};

/**
 * The mail of package 21 on test, made hard for the dialog: a long name and title, an address with no break in it, a
 * subject as long as a board's title, and a letter longer than the dialog, so its body scrolls inside it.
 */
const sendPreviews: Record<string, MasiSendPreview> = {
  '21': {
    ...sendPreview,
    packageId: 21,
    bcc: null,
    deliveredTo: 'masi-sink@pmon.dev',
    note: 'test: goes to masi-sink@pmon.dev, not to the contact; no Bcc copy',
    // its last send may have left: the warning, with a Message-ID that has no break in it, above Send and in the dialog
    lastSend: {
      contactId: 40,
      toName: 'Kati-Liisa Karu-Kaasik',
      toAddress:
        'kati-liisa.karu-kaasik.talent.acquisition@nortal-recruitment-services.example.com',
      deliveredTo: 'masi-sink@pmon.dev',
      status: 'UNKNOWN',
      error: 'the connection dropped after the whole mail went',
      messageId: '<20261019090000.a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6@pmon.dev>',
      claimedAt: '2026-10-19T09:00:00Z',
      sentAt: null,
      attempt: 2,
      token: 'tok-2',
      note: 'the mail may have left - check your Bcc copy before sending it again',
    },
    to: [
      {
        contactId: 40,
        name: 'Kati-Liisa Karu-Kaasik',
        title: 'Senior Talent Acquisition Partner, Engineering and Product',
        email: 'kati-liisa.karu-kaasik.talent.acquisition@nortal-recruitment-services.example.com',
        postedAt: '2026-10-18T08:00:00Z',
      },
      ...sendPreview.to.slice(1),
    ],
    subject: `Application: ${LONG_TITLE} - Mari Operaator`,
    body: [
      'Dear Nortal team,',
      '',
      ...Array.from(
        { length: 30 },
        (_, i) =>
          `Paragraph ${i + 1}: I cut p99 latency from 800 ms to 120 ms on an order API that took 4 000 orders a minute.`,
      ),
      UNBROKEN,
      '',
      'Regards,',
      'Mari Operaator',
    ].join('\n'),
  },
  '22': { ...sendPreview, packageId: 22, to: [], defaultContactId: null, applyAt: [UNBROKEN] },
};

/** Every day from `from` to `to`, both ends, as YYYY-MM-DD. */
function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (
    let d = new Date(`${from}T12:00:00Z`);
    d <= new Date(`${to}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function booking(
  id: number,
  day: string,
  startUtc: string,
  endUtc: string,
  title: string,
  over: Partial<MasiCalendarEvent> = {},
): MasiCalendarEvent {
  return {
    id,
    kind: 'INTERVIEW',
    startsAt: `${day}T${startUtc}:00Z`,
    endsAt: `${day}T${endUtc}:00Z`,
    allDay: false,
    title,
    jobId: 7,
    jobTitle: LONG_TITLE,
    companyId: 3,
    companyName: 'Nortal AS',
    contactId: null,
    contactName: null,
    location: null,
    notes: null,
    outcome: 'NONE',
    ...over,
  };
}

/**
 * The range's first day holds three bookings in one hour (they must share it in lanes, never overlap) and one
 * running past it; its second day more all-day chips than a month cell shows; every day counts something.
 */
function calendar(from: string, to: string): MasiCalendar {
  const days = daysBetween(from, to);
  const [first, second] = [days[0], days[1] ?? days[0]];
  const events: MasiCalendarEvent[] = [
    booking(1, first, '07:00', '08:00', `Tech interview — ${LONG_TITLE}`),
    booking(2, first, '07:00', '08:00', 'Call with the recruiter', { kind: 'CALL' }),
    booking(3, first, '07:30', '09:30', 'Follow-up on the take-home task', { kind: 'FOLLOW_UP' }),
    booking(4, first, '11:00', '11:30', UNBROKEN, { kind: 'OTHER' }),
    ...Array.from({ length: 7 }, (_, i) =>
      booking(10 + i, second, '00:00', '00:00', `All-day ${i + 1}: ${LONG_TITLE}`, {
        allDay: true,
        kind: 'DEADLINE',
        endsAt: `${second}T20:00:00Z` /* 23:00 in Tallinn: the same day there */,
      }),
    ),
  ];
  return {
    days: days.map((day, i) => ({
      day,
      collected: (i * 7) % 23,
      sent: i % 3,
      communicated: i % 2,
    })),
    events,
    deadlines: [
      { jobId: 9, title: LONG_TITLE, companyName: 'Wise', expiresAt: `${second}T20:59:00Z` },
    ],
    dayKinds: {
      sent: ['APPLIED', 'SENT_MESSAGE'],
      collected: ['COLLECTED'],
      communicated: ['SENT_MESSAGE', 'RECEIVED_MESSAGE', 'CALL', 'INTERVIEW'],
    },
  };
}

/** The state of a month's report's i-th unwell source, the worst first: two switched off, five failing, the rest degraded. */
function unwellAt(i: number): string {
  if (i < 2) return 'DISABLED_AUTO';
  return i < 7 ? 'FAILING' : 'DEGRADED';
}

/**
 * A month's report at the registry's real size: four-digit figures in the tiles, a source and a company with long names,
 * every figure a link (none zero but one source's), and salaries left out - every link a report can draw, at once.
 */
const bigReport: MasiReport = {
  ...report,
  id: 6,
  kind: 'MONTHLY',
  stats: {
    ...report.stats,
    registry: {
      newJobs: 1284,
      closedJobs: 1107,
      repostedJobs: 96,
      newListings: 2391,
      closedListings: 2210,
      medianListingLifetimeHours: 412.5,
      rowsExact: true,
    },
    sources: [
      {
        key: 'tootukassa',
        name: 'Eesti Töötukassa töövahenduse portaal (töökohad ja praktikakohad)',
        newListings: 1318,
        closedListings: 1206,
        runs: { OK: 30, ERROR: 1 },
      },
      ...report.stats.sources,
    ],
    // the other 222 sources summed: the three rows and these add up to the registry's figures
    sourcesRest: {
      sources: 222,
      newListings: 1071,
      closedListings: 1003,
      runs: { OK: 2904, ERROR: 41, TIMEOUT: 6, SKIPPED_BUDGET: 118 },
    },
    topCompanies: [
      { id: 3, name: `${LONG_TITLE} AS`, newJobs: 112 },
      { id: 4, name: null, newJobs: 9 },
      { id: 5, name: 'Bolt Operations OÜ', newJobs: 87 },
    ],
    salary: {
      posted: 734,
      lowest: 1100,
      medianMin: 3200,
      medianMax: 4800,
      highest: 14000,
      excluded: 312,
    },
    funnel: { requested: 1024, applied: 381, averagePackageCostUsd: 0.21 },
    outcomes: {
      interviews: 12,
      interviewsByLanguage: { et: 9, en: 2, none: 1 },
      responses: { REPLIED: 14, INTERVIEW: 12, OFFER: 2, REJECTED: 41 },
    },
  },
  // a bad month: more sources wanted a look than a report names (50, worst first) - "and 7 more" after them
  snapshot: {
    ...report.snapshot,
    sourceHealth: Object.fromEntries(
      Array.from({ length: 50 }, (_, i): [string, string] => [`ats:board${i + 1}`, unwellAt(i)]),
    ),
    sourceCounts: { ...report.snapshot.sourceCounts, ATTENTION: 57, OK: 143, DEGRADED: 47 },
  },
};

/**
 * The activity log as a report's response figure or a job's log shows it: a call with a person, an application with its
 * package, a message whose summary and detail run past a phone's line - every part a row joins with a separator.
 */
const activityRow: MasiActivity = {
  id: 1,
  at: '2026-03-24T09:30:00Z',
  kind: 'CALL',
  origin: 'OPERATOR',
  jobId: 7,
  jobTitle: 'Senior Java Developer',
  companyId: 3,
  companyName: 'Nortal AS',
  contactId: 11,
  contactName: 'Mari Maasikas',
  personId: 40,
  packageId: null,
  summary: 'Screening call',
  detail: '30 min, next: tech interview',
  mine: true,
};
const activityPage: Paged<MasiActivity> = {
  content: [
    activityRow,
    {
      ...activityRow,
      id: 2,
      kind: 'APPLIED',
      origin: 'SYSTEM',
      contactId: null,
      contactName: null,
      personId: null,
      packageId: 11,
      summary: 'Senior Java Developer',
      detail: null,
    },
    {
      ...activityRow,
      id: 3,
      kind: 'REJECTED',
      origin: 'MAIL',
      jobTitle: LONG_TITLE,
      companyName: `${LONG_TITLE} OÜ`,
      packageId: 12,
      summary: 'Thank you for applying, we went with another candidate this time',
      detail: 'the recruiter offered to keep the CV on file for the next opening in the team',
    },
  ],
  page: 0,
  size: 50,
  totalElements: 3,
};

/** The listings a report's figure leads to: one with a board title as long as a URL, unbroken. */
const listingPage: Paged<MasiListingRow> = {
  content: [...listingRows, { ...listingRows[1], id: 43, title: UNBROKEN }],
  page: 0,
  size: 50,
  totalElements: 3,
};

const jobs = (km: boolean): Paged<MasiJob> => ({
  content: [
    { ...detail, places: towns(km) },
    { ...job, id: 8, title: UNBROKEN, location: 'Europe', remote: 'REMOTE', places: [] },
    { ...job, id: 9, companyName: `${LONG_TITLE} OÜ`, places: towns(km).slice(1) },
  ],
  page: 0,
  size: 20,
  totalElements: 3,
});

/** A row's towns as masi names them, a register's longest among them, with their distances when one is asked. */
function towns(km: boolean): MasiRowPlace[] {
  return [
    { town: 'Brandýs nad Labem-Stará Boleslav', country: 'Czechia', km: km ? 9.4 : null },
    { town: 'Tartu linn', country: 'Estonia', km: km ? 1234.5 : null },
    { town: null, country: 'Netherlands', km: km ? 733 : null },
  ];
}

/** What "Halle" may mean, in masi's own order and words: a page of ten, and two more after it. */
const suggestions: MasiAddressSuggestion[] = [
  ['Halle (Westf.)', 'town', 'Germany'],
  ['Halle (Saale)', 'town', 'Germany'],
  ['Hallenberg', 'town', 'Germany'],
  ['Steinbach-Hallenberg', 'town', 'Germany'],
  ['Arrondissement Halle-Vilvoorde', 'region', 'Belgium'],
  ['Bezirk Hallein', 'region', 'Austria'],
  ['Halle', 'town', 'Arrondissement Halle-Vilvoorde, Belgium'],
  ['Halle', 'town', 'Bodenwerder-Polle, Germany'],
  ['Halle', 'town', 'Uelsen, Germany'],
  ['Hallein', 'town', 'Bezirk Hallein, Austria'],
  ['Halle', 'village', 'Bronckhorst, Gelderland, Netherlands'],
  ['Hallennes-lez-Haubourdin', 'town', 'Nord (département), France'],
].map(([name, what, where], i) => ({
  name,
  what,
  where,
  formerName: i === 6 ? 'Halle-Notre-Dame-de-Hal' : null,
  place: String(500 + i),
  postal: null,
  street: null,
  house: null,
  near: '51.48,11.97',
}));

/** A company as hard as the register makes one: a long name, a long address, a website with no break in it. */
const company: MasiCompany = {
  id: 3,
  name: `${LONG_TITLE} AS`,
  registryCode: '10391131',
  website: UNBROKEN,
  careersUrl: null,
  atsVendor: null,
  emtakCode: '62101',
  sizeBand: '250+',
  hqCity: 'Tallinn',
  address: 'Harju maakond, Tallinn, Kesklinna linnaosa, Ahtri tn 12, 10151',
  tags: null,
  status: 'ACTIVE',
  origin: 'DISCOVERED',
  firstSeenAt: '2026-09-16T10:00:00Z',
  lastSeenAt: '2026-09-22T05:00:00Z',
  registerSeenAt: '2026-09-20T03:00:00Z',
  blacklisted: false,
  agency: false,
  agencyMark: null,
  userNote: null,
};

/**
 * NORTAL AS's quarters as the Tax and Customs Board published them (10.07.2026, both files): year, quarter,
 * turnover, employees, state taxes, labour taxes — 18 quarters, a first quarter four times the others.
 */
const NORTAL: Array<[number, number, number | null, number | null, number | null, number | null]> =
  [
    [2022, 1, 28966602, 366, 3264450, 2095885],
    [2022, 2, 12769344, 378, 3111967, 2488008],
    [2022, 3, 7241017, 385, 2918123, 2532906],
    [2022, 4, 8612479, 387, 3017960, 2593337],
    [2023, 1, 52480675, 389, 3741977, 2644147],
    [2023, 2, 9181436, 403, 3445839, 2877011],
    [2023, 3, 10708478, 392, 3643885, 2791338],
    [2023, 4, 11042909, 387, 3615824, 2710587],
    [2024, 1, 64368962, 384, 4563233, 2781451],
    [2024, 2, 11220658, 369, 3988990, 2983629],
    [2024, 3, 11082094, 350, 3679443, 2830189],
    [2024, 4, 13183088, 345, 3720515, 2607995],
    [2025, 1, 55102823, 347, 4379122, 2666445],
    [2025, 2, 11339111, 348, 3369772, 2814691],
    [2025, 3, 11694332, 359, 3401362, 2860768],
    [2025, 4, 12013040, 357, 3884926, 2825625],
    [2026, 1, 64852805, 367, 4545083, 2770242],
    [2026, 2, 14920312, 356, 3676181, 2762582],
  ];

/**
 * ANTERAS BALTIC OÜ's quarters, as published: three employees throughout — but for 2025 Q2, which has no count (a gap
 * in the line) — and a negative turnover in 2025 Q1 (a bar below the zero line).
 */
const ANTERAS: typeof NORTAL = [
  [2022, 1, 17985, 3, 4980, 2557],
  [2022, 2, 44750, 3, 10144, 3399],
  [2022, 3, 59125, 3, 7344, 3805],
  [2022, 4, 35000, 3, 8896, 3429],
  [2023, 1, 32000, 3, 4515, 3204],
  [2023, 2, 30830, 3, 7525, 2634],
  [2023, 3, 18300, 3, 5813, 3314],
  [2023, 4, 56603, 3, 6311, 3045],
  [2024, 1, 42300, 3, 6860, 3738],
  [2024, 2, 12601, 3, 5239, 3350],
  [2024, 3, 112969, 3, 11610, 3462],
  [2024, 4, 95550, 3, 22485, 3829],
  [2025, 1, -34057, 3, 13604, 3918],
  [2025, 2, 46000, null, 9791, 3655],
  [2025, 3, 13890, 3, 4623, 1158],
  [2025, 4, 87960, 3, 15590, 3473],
  [2026, 1, 10550, 3, 11842, 3496],
  [2026, 2, 22000, 3, 8013, 3599],
];

/**
 * The same two companies' annual reports as the register publishes them (key indicators, their own figures): year,
 * period end, revenue, operating profit, profit, average employees (full-time equivalents). NORTAL's are under its
 * reports' second id.
 */
/** year, period start, period end, revenue, operating profit, profit, average employees (FTE) */
type Year = [number, string, string, number, number, number, number | null];
const NORTAL_YEARS: Year[] = [
  [2023, '2023-01-01', '2023-12-31', 66_191_000, 5_352_000, 11_509_000, 386],
  [2024, '2024-01-01', '2024-12-31', 62_729_000, 5_649_000, 36_532_000, 345],
  [2025, '2025-01-01', '2025-12-31', 64_414_000, 1_383_000, 7_062_000, 361],
];
const ANTERAS_YEARS: Year[] = [
  [2023, '2023-01-01', '2023-12-31', 137_630, 1_048, 1_048, 3],
  [2024, '2024-01-01', '2024-12-31', 218_036, 135_356, 135_356, 3],
  [2025, '2025-01-01', '2025-12-31', 137_794, 45_273, 45_273, 3],
];

/**
 * Three more companies as the board and the register publish them, each a shape the charts must draw right:
 * - HORTICOM OÜ (10003666): financial years to July (the first to August, 2020 eleven months) beside its quarters.
 * - ARTISTON, OÜ (10242514): years July to June, each labelled by the register with the year it BEGAN; no 2024 report
 *   — it moved to calendar years, its 2025 report covering 18 months (2024-07 – 2025-12) — so a gap in its annual line.
 * - 10002603 (OÜ): in no quarterly file of the board — dormant since 2022 — six years of reports alone.
 */
const HORTICOM: typeof NORTAL = [
  [2022, 1, 3476548, 55, 480669, 122490],
  [2022, 2, 6184745, 55, 759026, 141557],
  [2022, 3, 2423006, 50, 327624, 138804],
  [2022, 4, 3275655, 51, 396251, 158290],
  [2023, 1, 3547871, 54, 439619, 144625],
  [2023, 2, 6175280, 58, 849928, 161451],
  [2023, 3, 2384337, 48, 353949, 144560],
  [2023, 4, 2854312, 47, 319744, 165418],
  [2024, 1, 3779961, 54, 502054, 141667],
  [2024, 2, 6783899, 55, 916018, 165874],
  [2024, 3, 2406487, 50, 347826, 152602],
  [2024, 4, 2648069, 50, 352578, 172182],
  [2025, 1, 3569257, 60, 472486, 160177],
  [2025, 2, 6602044, 55, 933689, 176608],
  [2025, 3, 2494297, 48, 450615, 170969],
  [2025, 4, 2391168, 48, 346896, 167600],
  [2026, 1, 3322567, 55, 448543, 161415],
  [2026, 2, 7589302, 48, 1097510, 172897],
];
const HORTICOM_YEARS: Year[] = [
  [2019, '2018-09-01', '2019-08-31', 7685613, 96064, 6919, 51],
  [2020, '2019-09-01', '2020-07-31', 7818511, 520123, 432203, null],
  [2021, '2020-08-01', '2021-07-31', 9379293, 509791, 471057, 50],
  [2022, '2021-08-01', '2022-07-31', 9698125, 376421, 353571, 51],
  [2023, '2022-08-01', '2023-07-31', 10157840, 403991, -36770, 56],
  [2024, '2023-08-01', '2024-07-31', 10489884, 403973, 368763, 57],
  [2025, '2024-08-01', '2025-07-31', 10475906, 314967, 336904, 55],
];
const ARTISTON: typeof NORTAL = [
  [2022, 1, 3175167, 21, 215716, 29535],
  [2022, 2, 3643322, 21, 208819, 28281],
  [2022, 3, 3718266, 21, 157878, 28546],
  [2022, 4, 5417766, 26, 326039, 34625],
  [2023, 1, 4756127, 23, 265317, 39093],
  [2023, 2, 2711914, 23, 127953, 37856],
  [2023, 3, 1872465, 22, 81991, 36284],
  [2023, 4, 2344977, 30, 133150, 37336],
  [2024, 1, 4259550, 23, 234455, 40981],
  [2024, 2, 2690266, 22, 230890, 37812],
  [2024, 3, 3146292, 24, 86106, 37517],
  [2024, 4, 3569418, 29, 230214, 39584],
  [2025, 1, 3751267, 23, 232451, 50178],
  [2025, 2, 3116312, 23, 149290, 42160],
  [2025, 3, 1803031, 23, 103785, 43889],
  [2025, 4, 2253190, 27, 165608, 43922],
  [2026, 1, 3717904, 23, 334680, 48618],
  [2026, 2, 2265647, 23, 93008, 40328],
];
const ARTISTON_YEARS: Year[] = [
  [2019, '2019-07-01', '2020-06-30', 7211426, -307301, -314519, 21],
  [2020, '2020-07-01', '2021-06-30', 7381924, 129688, 115121, 22],
  [2021, '2021-07-01', '2022-06-30', 12950265, 65079, 52204, 22],
  [2022, '2022-07-01', '2023-06-30', 15801920, 403492, 379438, 23],
  [2023, '2023-07-01', '2024-06-30', 11471560, 97557, 65763, 22],
  [2025, '2024-07-01', '2025-12-31', 17587406, -294033, -323734, 22],
];
const DORMANT_YEARS: Year[] = [
  [2019, '2019-01-01', '2019-12-31', 30811, 9, 9, 2],
  [2020, '2020-01-01', '2020-12-31', 33492, -231, -231, 2],
  [2021, '2021-01-01', '2021-12-31', 2350, -3971, -3971, 1],
  [2022, '2022-01-01', '2022-12-31', 0, 0, 0, 0],
  [2023, '2023-01-01', '2023-12-31', 0, 0, 0, 0],
  [2024, '2024-01-01', '2024-12-31', 0, 0, 0, 0],
];

type Row = (typeof NORTAL)[number];
const asFigures = (quarters: Row[], years: Year[]): MasiCompanyFigures => ({
  // the period start is kept for the record, not sent: masi does not send it yet
  years: years.map(([year, , periodEnd, revenue, operatingProfit, profit, avgEmployees]) => ({
    year,
    periodEnd,
    revenue,
    operatingProfit,
    profit,
    ...(avgEmployees === null ? {} : { avgEmployees }),
    submitted: `${year + 1}-06-17`,
  })),
  quarters: quarters.map(([year, quarter, turnover, employees, stateTaxes, labourTaxes]) => ({
    year,
    quarter,
    published: '2026-07-10',
    ...(turnover === null ? {} : { turnover }),
    ...(employees === null ? {} : { employees }),
    ...(stateTaxes === null ? {} : { stateTaxes }),
    ...(labourTaxes === null ? {} : { labourTaxes }),
  })),
});

const figures: Record<string, MasiCompanyFigures> = {
  '3': asFigures(NORTAL, NORTAL_YEARS),
  '4': asFigures(ANTERAS, ANTERAS_YEARS),
  '5': asFigures(HORTICOM, HORTICOM_YEARS),
  '6': asFigures(ARTISTON, ARTISTON_YEARS),
  '7': asFigures([], DORMANT_YEARS),
};
const small: MasiCompany = {
  ...company,
  id: 4,
  name: 'ANTERAS BALTIC OÜ',
  registryCode: '12499281',
  sizeBand: '1-9',
};
const named = (id: number, name: string, registryCode: string): MasiCompany => ({
  ...company,
  id,
  name,
  registryCode,
});
/** A board's employer masi has not placed: no code, no website, and a visit to a guess with much to say. */
const unplaced: MasiCompany = {
  ...company,
  id: 8,
  name: `${LONG_TITLE} OÜ`,
  registryCode: null,
  website: null,
  address: null,
  origin: 'FROM_LISTING',
  registerSeenAt: null,
};
/** The longest a registrable domain's label may be (63), guessed from the name: the host is one unbroken word. */
const GUESSED = `${'kaugeltvaadatudtarkvaraarendus'.repeat(2)}ab.ee`;
const visits: Record<string, MasiCompanyVisits> = {
  '8': {
    latest: {
      runAt: '2026-09-21T22:00:00Z',
      outcome: 'UNCONFIRMED',
      candidateUrl: `https://${GUESSED}/`,
      evidence: `${GUESSED} prints registry code 16267372, which fits its name: ${UNBROKEN}`,
      adoptedCode: null,
      careersUrl: UNBROKEN,
      atsVendor: 'teamdash',
      requests: 6,
      cut: true,
      foundBy: 'GUESS',
      triedUrl: `https://${GUESSED.replace('.ee', '.com')}/`,
      namedCode: '16267372',
    },
    attempt: {
      runAt: '2026-09-22T05:00:00Z',
      outcome: 'VISIT_FAILED',
      candidateUrl: null,
      evidence: null,
      adoptedCode: null,
      careersUrl: null,
      atsVendor: null,
      requests: 0,
      cut: false,
      foundBy: null,
      triedUrl: null,
      namedCode: null,
    },
    visiting: true,
  },
};
const byId: Record<string, MasiCompany> = {
  '8': unplaced,
  '4': small,
  '5': named(5, 'HORTICOM OÜ', '10003666'),
  '6': named(6, 'ARTISTON, OÜ', '10242514'),
  '7': named(7, 'An OÜ dormant since 2022', '10002603'),
};

const none = { content: [], page: 0, size: 200, totalElements: 0 };

/** A recruiter with a long address, tied to the long-named company: Save beside the red "Do not contact". */
const person: MasiPerson = {
  found: [
    {
      contactId: 71,
      origin: 'FROM_LISTING',
      source: 'cvee',
      sourceName: 'CV.ee',
      profileUrl: null,
      linkedinUrl: null,
      title: 'Recruiter',
      email: 'kati@example.ee',
      companyId: 1,
      companyName: 'Example OÜ',
      listingId: null,
      listingUrl: null,
      listingTitle: null,
      firstSeenAt: '2026-09-01T09:00:00Z',
      lastSeenAt: '2026-09-20T09:00:00Z',
      pictures: 3,
    },
  ],
  connections: [
    {
      personId: 61,
      name: 'Stanislav Tamm',
      follows: false,
      followedBy: false,
      sameAddress: false,
      faceDistance: 0.322,
      samePicture: false,
    },
    {
      personId: 62,
      name: 'Mari Kask',
      follows: false,
      followedBy: false,
      sameAddress: false,
      faceDistance: null,
      samePicture: true,
    },
    {
      personId: 63,
      name: 'Jaan Lepik',
      follows: true,
      followedBy: true,
      sameAddress: false,
      faceDistance: 0.58,
      samePicture: false,
    },
  ],
  id: 5,
  name: 'Kati Kask-Maasikas-Mustikas',
  email: `kati.kask-maasikas-mustikas@${'recruiting'.repeat(4)}.example`,
  phone: '+372 5555 5555',
  title: 'Senior Talent Acquisition Partner, Engineering and Product',
  doNotContact: false,
  userNote: null,
  firstSeenAt: '2026-09-16T10:00:00Z',
  lastSeenAt: '2026-09-22T05:00:00Z',
  ties: [
    {
      companyId: 3,
      companyName: company.name,
      agency: false,
      role: 'POSTED_FOR',
      evidence: 'LISTING',
      evidenceRef: 'listing 1',
      since: '2026-09-16T10:00:00Z',
      until: null,
      where: 'SOMEWHERE_ELSE',
      contactId: 5,
    },
  ],
};

export interface Answer {
  status: number;
  body?: unknown;
  /** An image answer: a small picture in place of a JSON body. */
  png?: boolean;
}

const personPictures: MasiContactPicture[] = [
  {
    id: 701,
    source: 'GRAVATAR',
    sourceUrl: 'https://gravatar.example/a',
    contentType: 'image/png',
    size: 41230,
    capturedAt: '2026-09-22T06:00:00Z',
    createdAt: '2026-09-01T09:00:00Z',
  },
  {
    id: 702,
    source: 'GRAVATAR',
    sourceUrl: 'https://gravatar.example/a',
    contentType: 'image/png',
    size: 52310,
    capturedAt: '2026-09-15T06:00:00Z',
    createdAt: '2026-09-15T06:00:00Z',
  },
  {
    id: 703,
    source: 'NAME_SEARCH',
    sourceUrl: 'https://duckduckgo.example/b',
    contentType: 'image/jpeg',
    size: 18400,
    capturedAt: '2026-09-10T12:00:00Z',
    createdAt: '2026-09-10T12:00:00Z',
  },
];

const personPictureTries: MasiPictureTries = {
  triesLeft: 8,
  contacts: [
    {
      contactId: 71,
      sources: [
        {
          source: 'GRAVATAR',
          tries: 0,
          max: 3,
          left: 3,
          lastTriedAt: '2026-09-22T06:00:00Z',
          lastOutcome: 'FOUND',
          nextAskAt: '2026-10-22T06:00:00Z',
        },
        {
          source: 'UNAVATAR',
          tries: 3,
          max: 3,
          left: 0,
          lastTriedAt: '2026-09-12T06:00:00Z',
          lastOutcome: 'NONE',
          nextAskAt: null,
        },
        {
          source: 'GITHUB',
          tries: 0,
          max: 3,
          left: 3,
          lastTriedAt: null,
          lastOutcome: null,
          nextAskAt: null,
        },
        {
          source: 'NAME_SEARCH',
          tries: 1,
          max: 3,
          left: 2,
          lastTriedAt: '2026-09-21T06:00:00Z',
          lastOutcome: 'FAILED',
          nextAskAt: null,
        },
      ],
    },
  ],
};

/** masi's answer to a GET of the pages under test; undefined for a request no fixture covers. */
/** An RSS feed as the monitor answers it: a name and an address longer than a settings line, two collections. */
const rssFeed: RssFeedMonitorConfig = {
  id: 1,
  name: 'err.ee',
  url: 'https://www.err.ee/rss?limit=500&' + 'unbroken'.repeat(12),
  cron: '0 */30 * * * *',
  fetchContent: true,
  countWindow: '1d',
  chartPeriod: '2d',
  enabled: true,
  collections: [
    {
      name: 'Topics',
      metrics: [
        { name: 'Tehnoloogia', keywords: ['tehnoloogia', 'IT'] },
        { name: 'Majandus', keywords: ['majandus'] },
      ],
    },
    { name: 'Places', metrics: [{ name: 'Tallinn', keywords: ['tallinn'] }] },
  ],
};
const rssOptions: RssOptions = {
  chartPeriods: ['1d', '2d', '7d', '30d', '90d', '365d'],
  defaultChartPeriod: '2d',
  countWindows: ['1h', '6h', '12h', '1d', '7d', '30d'],
  defaultCountWindow: '1d',
};
const rssResult = (id: number, hoursAgo: number): RssFeedResult => ({
  id,
  feedName: 'err.ee',
  url: rssFeed.url,
  checkedAt: new Date(Date.parse('2026-09-22T06:00:00Z') - hoursAgo * 3_600_000).toISOString(),
  responseTimeMs: 312,
  httpStatus: 200,
  articleCount: 287,
  errorMessage: null,
  metricCounts: [
    { collectionName: 'Topics', metricName: 'Tehnoloogia', count: 41 },
    { collectionName: 'Topics', metricName: 'Majandus', count: 17 },
    { collectionName: 'Places', metricName: 'Tallinn', count: 63 },
  ],
});
const rssResults: PagedResponse<RssFeedResult> = {
  content: [rssResult(3, 0.5), rssResult(2, 1), rssResult(1, 1.5)],
  pageable: { pageNumber: 0, pageSize: 20 },
  totalElements: 3,
  totalPages: 1,
  last: true,
  first: true,
};
const rssChart: ChartDataByCollection = {
  Topics: [24, 18, 12, 6].map((h, i) => ({
    time: `Sep 2${i} 0${i}:00`,
    timestamp: Date.parse('2026-09-22T06:00:00Z') - h * 3_600_000,
    Tehnoloogia: 30 + i,
    Majandus: 10.5 + i,
  })),
  Places: [24, 18, 12, 6].map((h, i) => ({
    time: `Sep 2${i} 0${i}:00`,
    timestamp: Date.parse('2026-09-22T06:00:00Z') - h * 3_600_000,
    Tallinn: 60 + i,
  })),
};

/** The monitor's RSS and settings calls (the feed's page, the settings page). */
function monitorAnswer(path: string): Answer | undefined {
  const routes: Array<[RegExp, () => Answer]> = [
    [/^\/rss\/config$/, () => ({ status: 200, body: [rssFeed] })],
    [/^\/rss\/config\/options$/, () => ({ status: 200, body: rssOptions })],
    [/^\/rss\/results\/[^/]+$/, () => ({ status: 200, body: rssResults })],
    [/^\/rss\/results\/[^/]+\/chart-data$/, () => ({ status: 200, body: rssChart })],
    [/^\/monitor\/config$/, () => ({ status: 200, body: [] })],
  ];
  const hit = routes.find(([re]) => re.test(path));
  return hit ? hit[1]() : undefined;
}

/**
 * The people list as two sorts show it: by name a page of short rows, by when seen a page with a long address and a long
 * company list - the rows that made the columns jump before they kept their widths (2026-11-08).
 */
/** A large employer's people as the people list answers the company card: the first 25 by name, of 103. */
function companyPeople(companyId: number) {
  const names = [
    'Aino',
    'Birgit',
    'Carmen',
    'Diana',
    'Eero',
    'Fred',
    'Grete',
    'Hannes',
    'Ilmar',
    'Jaan',
    'Kati',
    'Lauri',
    'Mari',
  ];
  const content: MasiPerson[] = Array.from({ length: 25 }, (_, i) => ({
    ...person,
    id: 300 + i,
    name: `${names[i % names.length]} ${['Kask', 'Tamm', 'Saar', 'Mets'][i % 4]}`,
    email: `person${i}@example-employer.ee`,
    ties: [
      // as production's people are (2026-11-12): board members by the register, employees, a few recruiters' postings
      ...person.ties.slice(0, 1).map((t) => ({
        ...t,
        companyId,
        role: (['REPRESENTS', 'WORKS_AT', 'WORKS_AT', 'REPRESENTS', 'POSTED_FOR'] as const)[i % 5],
        evidence: i % 5 === 4 ? t.evidence : ('REGISTER' as const),
      })),
      // some also post for an agency, some sit on another company's board: the card's "Also at"
      ...(i % 3 === 0
        ? [{ ...person.ties[0], companyId: 44, companyName: 'Stafferty OÜ', agency: true }]
        : []),
      ...(i % 5 === 0
        ? [
            {
              ...person.ties[0],
              companyId: 45,
              companyName: 'Bolt Technology OÜ',
              agency: false,
              role: 'REPRESENTS' as const,
            },
          ]
        : []),
    ],
  })).sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')); // by name, as the server orders them
  return { content, page: 0, size: 25, totalElements: 103 };
}

function personsPage(sort: string, km: boolean) {
  const long = sort.startsWith('lastSeenAt');
  const content: MasiPerson[] = [1, 2, 3].map((i) => ({
    ...person,
    id: 100 + i,
    name: long ? `Kati Kask-Maasikas-Mustikas ${i}` : `Ann ${i}`,
    email: long
      ? `kati.kask-maasikas-mustikas.${i}@${'recruiting'.repeat(5)}.example`
      : `ann${i}@x.ee`,
    ties: long ? person.ties.concat(person.ties).concat(person.ties) : person.ties.slice(0, 1),
    places: towns(km),
  }));
  return {
    content,
    pageable: { pageNumber: 0, pageSize: 50 },
    totalElements: 3,
    totalPages: 1,
    last: true,
  };
}

/**
 * The live stats day by day for any window: a working week's shape (weekdays busy, weekends quiet), so the charts are
 * drawn with real slopes, pairs crossing and a quiet day of zeros.
 */
function statsDays(from: string, to: string) {
  const days = [];
  for (
    let d = new Date(`${from}T12:00:00Z`);
    d <= new Date(`${to}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    days.push(statsDay(d));
  }
  return days;
}

/** One fixture day: busy on a weekday, quiet at the weekend, varied by the date so the lines move. */
function statsDay(d: Date) {
  const busy = d.getUTCDay() % 6 !== 0;
  const n = d.getUTCDate();
  const pick = (weekday: number, weekend: number) => (busy ? weekday : weekend);
  return {
    day: d.toISOString().slice(0, 10),
    newJobs: pick(18 + (n % 7) * 3, 2),
    closedJobs: pick(12 + (n % 5) * 4, 1),
    repostedJobs: n % 4 === 0 ? 1 : 0,
    newListings: pick(40 + (n % 6) * 5, 6),
    closedListings: pick(30 + (n % 4) * 6, 3),
    applied: n % 3 === 0 ? 1 : 0,
    llmUsd: pick(0.35 + (n % 5) * 0.11, 0.02),
    llmCalls: { OK: pick(20, 1) },
  };
}

/** GitHub's config is long: the box an opened source shows it in scrolls, never the page. */
const GITHUB_CONFIG = JSON.stringify({
  token: '****',
  locations: ['Estonia', 'Tallinn', 'Tartu', 'Narva', 'Pärnu'],
  queries: [
    'location:Estonia language:Java',
    'location:Tallinn language:Kotlin',
    'location:Tartu language:TypeScript',
  ],
  requestsPerDay: 4500,
  orgs: [],
});

/** The registry's own sources, as production names them: [key, name, kind, scope]. GitHub is id 1, cv.ee 2. */
const NAMED_SOURCES: Array<[string, string, string, string]> = [
  ['github', 'GitHub — IT specialists in Estonia', 'DETERMINISTIC', 'PEOPLE'],
  ['cvee', 'cv.ee', 'DETERMINISTIC', 'JOBS'],
  ['cvkeskus', 'CV Keskus', 'DETERMINISTIC', 'JOBS'],
  ['cvpro', 'CVPro', 'DETERMINISTIC', 'JOBS'],
  ['linkedin', 'LinkedIn (Estonia)', 'BROWSER', 'JOBS'],
  [
    'tootukassa',
    'Eesti Töötukassa töövahenduse portaal (töökohad ja praktikakohad)',
    'DETERMINISTIC',
    'JOBS',
  ],
  ['meetfrank', 'MeetFrank (Estonia)', 'DETERMINISTIC', 'JOBS'],
  ['meetfrankpeople', 'MeetFrank people', 'DETERMINISTIC', 'PEOPLE'],
  ['bolt', 'Bolt careers', 'BROWSER', 'JOBS'],
  ['ariregister', 'Äriregister open data', 'DETERMINISTIC', 'COMPANIES'],
  ['ariregisteraruanded', 'Äriregister annual reports', 'DETERMINISTIC', 'COMPANIES'],
  ['ariregisterpeople', 'Äriregister people', 'DETERMINISTIC', 'PEOPLE'],
  ['emta', 'EMTA quarterly figures', 'DETERMINISTIC', 'COMPANIES'],
  ['itl', 'ITL members', 'LLM_EXTRACT', 'COMPANIES'],
  ['tehnopol', 'Tehnopol companies', 'LLM_EXTRACT', 'COMPANIES'],
  ['places:ee', 'Estonian places (ADS)', 'DETERMINISTIC', 'PLACES'],
  ['addresses:ee', 'Estonian addresses (ADS)', 'DETERMINISTIC', 'PLACES'],
  ['icims:nortal', 'Nortal (iCIMS)', 'DETERMINISTIC', 'JOBS'],
  ['teamdash:bigbank', 'Bigbank (Teamdash)', 'DETERMINISTIC', 'JOBS'],
  ['teamdash:cybernetica', 'Cybernetica (Teamdash)', 'DETERMINISTIC', 'JOBS'],
  ['teamdash:helmes', 'Helmes (Teamdash)', 'DETERMINISTIC', 'JOBS'],
  ['teamdash:tehik', 'TEHIK (Teamdash)', 'DETERMINISTIC', 'JOBS'],
  ['teamdashlanding:lhv', 'LHV (Teamdash landing page)', 'BROWSER', 'JOBS'],
  ['manual', 'Added by hand', 'DETERMINISTIC', 'JOBS'],
  ['partner', 'Partner API', 'DETERMINISTIC', 'BOTH'],
];

/** The companies masi reads an ATS board of, by their own names; the rest of the 225 made up the same way. */
const ATS_COMPANIES = [
  'Wise',
  'Bolt',
  'Pipedrive',
  'Veriff',
  'Skeleton',
  'Playtech',
  'Twilio',
  'Glia',
  'Starship',
  'Salv',
  'Pactum',
  'Testlio',
  'Swedbank',
  'Telia',
  'Luminor',
  'Inbank',
  'Milrem',
  'Ridango',
  'Comodule',
  'Fractory',
  'Ericsson',
  'Microsoft',
  'Kuehnenagel',
  'Breakwatertech',
  'Sisutech',
  'Datel',
  'IBKR',
];
const ATS_VENDORS = [
  'Greenhouse',
  'Lever',
  'SmartRecruiters',
  'Teamtailor',
  'Workable',
  'Recruitee',
];
const MADE_UP_FIRST = [
  'Nord',
  'Balti',
  'Viru',
  'Saare',
  'Lääne',
  'Kesk',
  'Põhja',
  'Luna',
  'Vool',
  'Tark',
  'Kiir',
  'Hele',
  'Selge',
  'Tugev',
];
const MADE_UP_LAST = [
  'soft',
  'data',
  'pay',
  'labs',
  'tech',
  'cloud',
  'logic',
  'works',
  'systems',
  'grid',
  'code',
  'net',
  'ware',
];

/** A slug as masi keys it: lower case, no diacritics, no spaces. */
function slug(name: string): string {
  return name
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** Production's source states on 2026-11-18: 196 well, 3 degraded, 1 failing, 1 switched off by its failures, 24 by hand. */
const DEGRADED: Record<string, string> = {
  'ats:pipedrive': 'guard aborted 1 request(s) to www.googletagmanager.com',
  meetfrank: 'returned 429 Too Many Requests: the day budget halved',
  'ats:veriff': '3 postings had no title and were skipped',
};
const FAILING: Record<string, string> = {
  cvkeskus: 'returned 503 Service Unavailable (4 runs in a row)',
};
const AUTO_DISABLED: Record<string, string> = {
  'ats:ibkr': 'returned 404 Not Found: the board is gone (switched off after 10 failures)',
};
const RUNNING = new Set(['cvee', 'linkedin']);
/**
 * The facts its alerts said, now a degraded source's detail on the page (masi answers such a source DEGRADED): stale
 * since so many hours ago, closing nothing since so many, the hosts its last run was refused.
 */
const FACTS: Record<string, { stale?: number; notClosing?: number; refused?: string[] }> = {
  cvpro: { stale: 5 },
  'icims:nortal': { notClosing: 30 },
  meetfrankpeople: { refused: ['cdn.segment.com', 'www.googletagmanager.com'] },
};

/** A source's facts as masi answers them: none for one that does not fire. */
function factsOf(key: string, fires: boolean) {
  const f = (fires && FACTS[key]) || {};
  const ago = (hours?: number) =>
    hours === undefined ? null : new Date(SOURCES_NOW - hours * HOUR).toISOString();
  return {
    staleSince: ago(f.stale),
    notClosingSince: ago(f.notClosing),
    refusedHosts: f.refused?.length ?? 0,
    refusedHostNames: f.refused ? f.refused.join(', ') : null,
  };
}

/** When a source last succeeded: a well or degraded one within the last hours, a stale one before its stale moment. */
function lastSuccessOf(id: number, key: string, health: string): string {
  const stale = FACTS[key]?.stale;
  if (stale !== undefined) return new Date(SOURCES_NOW - (stale + 3) * HOUR).toISOString();
  return health === 'OK' || health === 'DEGRADED'
    ? new Date(SOURCES_NOW - ((id % 5) + 1) * HOUR).toISOString()
    : new Date(SOURCES_NOW - (30 + id) * HOUR).toISOString();
}
const OFF_NAMED = new Set(['manual', 'partner', 'bolt']);

/** The layout test's now, and an hour: the sources' times are around it. */
const SOURCES_NOW = Date.parse('2026-09-22T06:00:00Z');
const HOUR = 3_600_000;

/** A source's config as masi seeds it: an ATS board's vendor and company; every fourth one a daily request cap. */
function configOf(id: number, key: string, name: string): string | null {
  const board = /^(.*?)(?: OÜ)? \((.*)\)$/.exec(name);
  const cap = id % 4 === 0 ? { dailyRequestCap: (id % 9) * 50 + 50 } : {};
  if (key.startsWith('ats:') && board) {
    return JSON.stringify({
      vendor: board[2].toLowerCase(),
      company: board[1],
      country: 'ee',
      ...cap,
    });
  }
  // no config of its own: the collector's defaults
  return 'dailyRequestCap' in cap ? JSON.stringify(cap) : null;
}

/** The pauses between a source's requests masi has, in ms: none, whole seconds, tenths, and long ones; one unreadable. */
const PAUSES = [2000, 0, 700, 1200, 3000, 0, 12500, 1000];
function pauseOf(id: number, key: string): number | null {
  return key === 'manual' ? null : PAUSES[id % PAUSES.length];
}

/** One source of the registry, in the state production had it in. */
function registrySource(
  id: number,
  key: string,
  name: string,
  kind: string,
  scope: string,
): MasiSource {
  let health = 'OK';
  let enabled = true;
  let lastError: string | null = null;
  let consecutiveFailures = 0;
  if (key in DEGRADED) {
    health = 'DEGRADED';
    lastError = DEGRADED[key];
    consecutiveFailures = 1;
  } else if (key in FAILING) {
    health = 'FAILING';
    lastError = FAILING[key];
    consecutiveFailures = 4;
  } else if (key in AUTO_DISABLED) {
    health = 'DISABLED_AUTO';
    enabled = false;
    lastError = AUTO_DISABLED[key];
    consecutiveFailures = 10;
  }
  if (OFF_NAMED.has(key) || (id > 204 && health === 'OK')) enabled = false;
  const fires = enabled && health !== 'FAILING';
  const facts = factsOf(key, fires);
  return {
    id,
    key,
    name,
    kind,
    scope,
    baseUrl: key === 'github' ? 'https://api.github.com' : null,
    cron: `0 ${id % 60} ${id % 3 === 0 ? '*/2' : '*'} * * *`,
    nextRunAt: fires ? new Date(SOURCES_NOW + ((id % 120) + 1) * 60_000).toISOString() : null,
    enabled,
    configJson: key === 'github' ? GITHUB_CONFIG : configOf(id, key, name),
    minIntervalMs: pauseOf(id, key),
    termsNote: null,
    // a well source a fact flags is degraded, as masi answers it
    health: health === 'OK' && key in FACTS && fires ? 'DEGRADED' : health,
    consecutiveFailures,
    lastRunAt: new Date(SOURCES_NOW - ((id % 5) + 1) * HOUR).toISOString(),
    lastSuccessAt: lastSuccessOf(id, key, health),
    lastError,
    running: RUNNING.has(key),
    ...facts,
  };
}

/** The 225 sources: the named ones, the ATS boards of real companies, then made-up companies' boards to production's size. */
const SOURCES: MasiSource[] = (() => {
  const rows: Array<[string, string, string, string]> = [...NAMED_SOURCES];
  ATS_COMPANIES.forEach((c, i) =>
    rows.push([
      `ats:${slug(c)}`,
      `${c} (${ATS_VENDORS[i % ATS_VENDORS.length]})`,
      'DETERMINISTIC',
      'JOBS',
    ]),
  );
  for (const first of MADE_UP_FIRST) {
    for (const last of MADE_UP_LAST) {
      if (rows.length === 225) break;
      const company = `${first}${last}`;
      const vendor = ATS_VENDORS[rows.length % ATS_VENDORS.length];
      rows.push([`ats:${slug(company)}`, `${company} OÜ (${vendor})`, 'DETERMINISTIC', 'JOBS']);
    }
  }
  return rows.map(([key, name, kind, scope], i) => registrySource(i + 1, key, name, kind, scope));
})();

/** A source's state as masi's SourceState reads it. */
function stateOf(s: MasiSource): string {
  if (s.health === 'DISABLED_AUTO') return 'DISABLED_AUTO';
  return s.enabled ? s.health : 'OFF';
}

/** Which sources each "Show" lists, as masi's SourceFilter. */
const SHOWS: Record<MasiSourceState, (s: MasiSource) => boolean> = {
  ENABLED: (s) => s.enabled,
  RUNNING: (s) => s.running,
  ATTENTION: (s) => ['DEGRADED', 'FAILING', 'DISABLED_AUTO'].includes(stateOf(s)),
  OK: (s) => stateOf(s) === 'OK',
  DEGRADED: (s) => stateOf(s) === 'DEGRADED',
  FAILING: (s) => stateOf(s) === 'FAILING',
  DISABLED_AUTO: (s) => stateOf(s) === 'DISABLED_AUTO',
  OFF: (s) => stateOf(s) === 'OFF',
};

/** masi's SourceFilter.healthRank: well 0, degraded 1, failing 2, anything else (switched off by its failures) 3. */
const HEALTH_RANK: Record<string, number> = { OK: 0, DEGRADED: 1, FAILING: 2 };

/**
 * What masi sorts each column by (SourceController.SORTS): a number or text, null for none (last whichever way). This
 * and the filters below emulate masi's GET /sources for the layout harness only, so its pages draw what masi would
 * send; masi's own SourceListTest pins the real behaviour against its database.
 */
const SOURCE_COLUMNS: Record<string, (s: MasiSource) => string | number | null> = {
  name: (s) => s.name.toLowerCase(),
  kind: (s) => `${s.kind} ${s.scope}`,
  cap: (s) => {
    const cap: unknown = s.configJson
      ? (JSON.parse(s.configJson) as Record<string, unknown>).dailyRequestCap
      : null;
    return typeof cap === 'number' ? cap : null;
  },
  health: (s) => HEALTH_RANK[s.health] ?? 3,
  lastSuccessAt: (s) => s.lastSuccessAt,
  nextRunAt: (s) => s.nextRunAt,
};

/** masi's GET /sources over the registry: a key or a name containing q, the "Show", the sort, the page. */
function sourcesPage(q: URLSearchParams): Paged<MasiSource> {
  const needle = (q.get('q') ?? '').trim().toLowerCase();
  const show = SHOWS[q.get('state') as MasiSourceState] as ((s: MasiSource) => boolean) | undefined;
  const [column, direction] = (q.get('sort') || 'name,asc').split(',');
  const value = SOURCE_COLUMNS[column];
  const sign = direction === 'asc' ? 1 : -1;
  const kept = SOURCES.filter(
    (s) =>
      (!needle || s.key.toLowerCase().includes(needle) || s.name.toLowerCase().includes(needle)) &&
      (!show || show(s)),
  ).sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if ((va === null) !== (vb === null)) return va === null ? 1 : -1;
    let by = 0;
    if (va !== null && vb !== null && va !== vb) by = va < vb ? -1 : 1;
    return sign * (by || a.id - b.id);
  });
  const page = Number(q.get('page') ?? 0);
  const size = Number(q.get('size') ?? 50);
  return {
    content: kept.slice(page * size, (page + 1) * size),
    page,
    size,
    totalElements: kept.length,
  };
}

/**
 * masi's GET /sources as it answers a request: a 400 for a "Show" or a sort it does not know (an enum it cannot read,
 * ListSort.parse), never every source or the name order in their place.
 */
function sourcesAnswer(q: URLSearchParams): Answer {
  const state = q.get('state');
  if (state && !(state in SHOWS)) {
    return { status: 400, body: { error: `unknown state '${state}'` } };
  }
  const parts = (q.get('sort') || 'name,asc').split(',');
  if (!(parts[0].trim() in SOURCE_COLUMNS)) {
    return { status: 400, body: { error: `unknown sort column '${parts[0]}'` } };
  }
  const direction = (parts[1] ?? '').trim().toLowerCase();
  if (parts.length > 2 || (direction !== '' && direction !== 'asc' && direction !== 'desc')) {
    return { status: 400, body: { error: `unknown sort '${q.get('sort')}'` } };
  }
  return { status: 200, body: sourcesPage(q) };
}

/** How many sources a "Show" lists. */
function countOf(show: MasiSourceState): number {
  return SOURCES.filter(SHOWS[show]).length;
}

/** masi's GET /sources/counts: every source, and each "Show"'s - every key, as masi counts them all. */
const SOURCE_COUNTS: MasiSourceCounts = {
  ALL: SOURCES.length,
  ENABLED: countOf('ENABLED'),
  RUNNING: countOf('RUNNING'),
  ATTENTION: countOf('ATTENTION'),
  OK: countOf('OK'),
  DEGRADED: countOf('DEGRADED'),
  FAILING: countOf('FAILING'),
  DISABLED_AUTO: countOf('DISABLED_AUTO'),
  OFF: countOf('OFF'),
};

/** A source's last runs: a running one's unfinished run first, as far as it has got; then the finished ones. */
function sourceRuns(id: number): Paged<MasiSourceRun> {
  const source = SOURCES.find((s) => s.id === id);
  const statuses = ['OK', 'OK', 'SKIPPED_BUDGET', 'OK', 'ERROR', 'OK'];
  const finished: MasiSourceRun[] = statuses.map((status, i) => ({
    id: id * 100 + i + 1,
    sourceId: id,
    startedAt: new Date(SOURCES_NOW - (i + 1) * 2 * HOUR).toISOString(),
    finishedAt: new Date(SOURCES_NOW - (i + 1) * 2 * HOUR + 4 * 60_000).toISOString(),
    status,
    complete: status === 'OK',
    fetched: status === 'SKIPPED_BUDGET' ? 0 : 12 + i,
    parsed: status === 'OK' ? 240 + i * 7 : 0,
    newJobs: status === 'OK' ? i + 2 : 0,
    updatedListings: status === 'OK' ? 230 : 0,
    closedListings: status === 'OK' ? i : 0,
    newCompanies: status === 'OK' ? i % 2 : 0,
    newContacts: 0,
    error: { SKIPPED_BUDGET: 'the day budget is spent', ERROR: 'returned 500' }[status] ?? null,
  }));
  const running: MasiSourceRun[] = source?.running
    ? [
        {
          ...finished[0],
          id: id * 100,
          startedAt: new Date(SOURCES_NOW - 5 * 60_000).toISOString(),
          finishedAt: null,
          status: 'RUNNING',
          complete: false,
          fetched: 1267,
          parsed: 0,
          newContacts: 369,
          error: null,
        },
      ]
    : [];
  const content = [...running, ...finished];
  return { content, page: 0, size: 20, totalElements: content.length };
}

/** The overview at production's size: the tiles' figures, the source counts and the first ten wanting a look. */
const dashboard: MasiDashboard = {
  openJobs: 2318,
  newJobs7d: 412,
  closedJobs7d: 377,
  companiesHiring: 611,
  packages: {
    NEW: 3,
    PREPARING: 1,
    PREPARED: 12,
    REVIEWED: 4,
    APPLIED: 38,
    SKIPPED: 51,
    FAILED: 2,
  },
  llm: {
    today: 0.84,
    dailyBudget: 3,
    month: 18.4,
    monthlyBudget: 60,
    enabled: true,
    monthByPurpose: { EXTRACT: 4.1, TUNE: 11.2, LETTER: 1.9, SCORE: 1.2, ENRICH: 0 },
    averagePackageCostMonth: 0.31,
    keyed: true,
    account: null,
    analysisOn: true,
    matchingOn: true,
  },
  cv: {
    activeVersion: 7,
    completeness: 92,
    gaps: ['role 3 has no metric'],
    actives: [
      { language: 'en', version: 7 },
      { language: 'et', version: 9 },
    ],
  },
  sourceCounts: SOURCE_COUNTS,
  sourcesAttention: sourcesPage(new URLSearchParams('state=ATTENTION&sort=health,desc&size=10'))
    .content,
  tuningPausedUntil: null,
};

const SOURCE_CHANGES = [
  {
    field: 'enabled',
    oldValue: 'false',
    newValue: 'true',
    changedBy: 'the operator',
    changedAt: '2026-09-21T10:00:00Z',
  },
  {
    field: 'config',
    oldValue: JSON.stringify({ orgs: ['bolt', 'wise', 'pipedrive'] }),
    newValue: GITHUB_CONFIG,
    changedBy: 'a migration',
    changedAt: '2026-09-20T03:00:00Z',
  },
  {
    field: 'cron',
    oldValue: '0 0 3 * * *',
    newValue: '0 23 * * * *',
    changedBy: 'masi',
    changedAt: '2026-09-19T12:00:00Z',
  },
];

const SWITCHES = {
  companyVisits: { enabled: true, perTick: 20, revisit: 'PT720H' },
  contactPictures: {
    enabled: true,
    perTick: 40,
    tick: 'PT10M',
    revisit: 'PT720H',
    maxRequestsPerDay: 2000,
    gravatar: true,
    unavatar: true,
    companySite: true,
    linkedin: false,
    nameSearch: true,
    face: false,
  },
  analysis: { perTick: 4 },
  tuning: { auto: false, minMatch: 60 },
  mail: { enabled: true, weeklyAuto: false },
  allowedHosts: ['cv.ee', 'cvkeskus.ee', 'api.github.com', 'boards.greenhouse.io', 'api.lever.co'],
};

/** masi's names for the EU's countries, as its list answers them. */
const EU: ReadonlyArray<[code: string, name: string, places: number]> = [
  ['AT', 'Austria', 17_312],
  ['BE', 'Belgium', 2_709],
  ['BG', 'Bulgaria', 5_256],
  ['HR', 'Croatia', 6_756],
  ['CY', 'Cyprus', 615],
  ['CZ', 'Czechia', 21_330],
  ['DK', 'Denmark', 1_440],
  ['EE', 'Estonia', 4_812],
  ['FI', 'Finland', 1_071],
  ['FR', 'France', 34_935],
  ['DE', 'Germany', 10_944],
  ['GR', 'Greece', 13_586],
  ['HU', 'Hungary', 3_155],
  ['IE', 'Ireland', 867],
  ['IT', 'Italy', 7_896],
  ['LV', 'Latvia', 6_521],
  ['LT', 'Lithuania', 21_702],
  ['LU', 'Luxembourg', 642],
  ['MT', 'Malta', 68],
  ['NL', 'Netherlands', 2_501],
  ['PL', 'Poland', 42_905],
  ['PT', 'Portugal', 3_400],
  ['RO', 'Romania', 16_743],
  ['SK', 'Slovakia', 2_927],
  ['SI', 'Slovenia', 6_035],
  ['ES', 'Spain', 8_132],
  ['SE', 'Sweden', 2_276],
];
const ON = new Map([
  ['EE', '2026-11-05T10:00:00Z'],
  ['LV', '2026-12-22T14:50:00Z'],
]);
const marketCountries: MasiMarketCountry[] = EU.map(([code, name, places]) => ({
  code,
  name,
  on: ON.has(code),
  everOn: ON.has(code) || code === 'FI',
  changedAt: ON.get(code) ?? (code === 'FI' ? '2026-12-20T08:00:00Z' : null),
  changedBy: null,
  ready: code !== 'GR',
  places: code === 'GR' ? 0 : places,
}));
/** A user who picked for themselves, of six countries on: for jobs, and others for people. */
const scope: MasiScope = {
  jobCountries: ['EE', 'FI', 'LV'],
  jobsFollowList: false,
  remote: 'ALSO',
  companyCountries: ['EE', 'FI', 'LV'],
  companiesSameAsJobs: true,
  personCountries: ['EE', 'FI'],
  peopleSameAsJobs: false,
  saved: true,
  available: ['DE', 'EE', 'FI', 'LV', 'NL', 'SE'].map((code) => ({
    code,
    name: EU.find(([c]) => c === code)?.[1] ?? code,
  })),
};

export function answer(url: URL): Answer | undefined {
  if (!url.pathname.startsWith('/api/masi')) {
    return monitorAnswer(url.pathname.replace(/^\/api/, ''));
  }
  const path = url.pathname.replace(/^\/api\/masi/, '');
  const q = url.searchParams;
  const routes: Array<[RegExp, () => Answer]> = [
    [/^\/me\/scope$/, () => ({ status: 200, body: scope })],
    [/^\/admin\/countries$/, () => ({ status: 200, body: marketCountries })],
    [/^\/cv$/, () => ({ status: 200, body: cv })],
    [/^\/cv\/versions$/, () => ({ status: 200, body: versions })],
    [/^\/cv\/translation$/, () => ({ status: 404, body: { error: 'none since masi started' } })],
    [
      /^\/calendar$/,
      () => ({ status: 200, body: calendar(q.get('from') ?? '', q.get('to') ?? '') }),
    ],
    [
      /^\/calendar\/job\/\d+$/,
      () => ({ status: 200, body: calendar('2026-09-22', '2026-09-23').events.slice(0, 3) }),
    ],
    [/^\/jobs$/, () => ({ status: 200, body: jobs(q.has('km')) })],
    [
      /^\/companies$/,
      () => ({
        status: 200,
        body: {
          content: [
            { ...company, places: towns(q.has('km')) },
            { ...company, id: 4, name: 'Nortal AS', places: [] },
          ],
          page: 0,
          size: 50,
          totalElements: 2,
        },
      }),
    ],
    [
      /^\/addresses\/suggest$/,
      () => {
        const [page, size] = [Number(q.get('page')), Number(q.get('size'))];
        return {
          status: 200,
          body: {
            content: suggestions.slice(page * size, (page + 1) * size),
            page,
            size,
            totalElements: suggestions.length,
          },
        };
      },
    ],
    [/^\/jobs\/\d+$/, () => ({ status: 200, body: details[path.split('/')[2]] ?? detail })],
    [/^\/jobs\/\d+\/history$/, () => ({ status: 200, body: [] })],
    [/^\/jobs\/\d+\/similar$/, () => ({ status: 200, body: [] })],
    [
      // a queue of 137: the first page of 50, the pager under it - the two fixture packages first, then the rest of the page
      /^\/packages\/page$/,
      () => ({
        status: 200,
        body: {
          content: [
            ...packages,
            ...Array.from({ length: 48 }, (_, i) => ({
              ...(prepared as MasiPackage),
              id: 100 + i,
              jobId: 200 + i,
              jobTitle: `Backend Developer ${i + 1}`,
              companyName: i % 3 === 0 ? 'Bolt Technology OÜ' : 'Wise Payments Estonia AS',
              status: i % 4 === 0 ? 'REVIEWED' : 'PREPARED',
            })),
          ],
          page: Number(q.get('page') ?? 0),
          size: 50,
          totalElements: 137,
        },
      }),
    ],
    [
      /^\/packages$/,
      () => {
        const byJob: Record<string, MasiPackage[]> = {
          '9': [reviewed],
          '10': [reviewedNoMail],
          '11': [mailed],
        };
        return { status: 200, body: byJob[q.get('job') ?? ''] ?? packages };
      },
    ],
    [
      /^\/packages\/\d+\/send$/,
      () =>
        path.split('/')[2] === '23'
          ? { status: 200, body: mailedSend }
          : { status: 404, body: { error: 'Not found' } },
    ],
    [
      /^\/packages\/\d+\/send-preview$/,
      () => {
        const p = sendPreviews[path.split('/')[2]];
        return p ? { status: 200, body: p } : { status: 404, body: { error: 'Not found' } };
      },
    ],
    [/^\/companies\/\d+$/, () => ({ status: 200, body: byId[path.split('/')[2]] ?? company })],
    [/^\/companies\/\d+\/register-match$/, () => ({ status: 204 })],
    [
      /^\/companies\/\d+\/register-candidates$/,
      () => ({ status: 200, body: { indexed: true, truncated: false, candidates: [] } }),
    ],
    [
      /^\/companies\/\d+\/enrichment$/,
      () => {
        const v = visits[path.split('/')[2]];
        return v ? { status: 200, body: v } : { status: 404, body: { error: 'no visit yet' } };
      },
    ],
    [/^\/companies\/\d+\/contacts$/, () => ({ status: 200, body: none })],
    [
      /^\/companies\/\d+\/figures$/,
      () => ({ status: 200, body: figures[path.split('/')[2]] ?? { quarters: [] } }),
    ],
    [
      /^\/persons$/,
      () => ({
        status: 200,
        body: q.get('company')
          ? companyPeople(Number(q.get('company')))
          : personsPage(q.get('sort') ?? '', q.has('km')),
      }),
    ],
    [/^\/persons\/of-company\/\d+$/, () => ({ status: 200, body: [] })],
    [/^\/contacts\/pictures\/for$/, () => ({ status: 200, body: {} })], // no faces: the names alone
    [/^\/persons\/\d+$/, () => ({ status: 200, body: person })],
    // the Sources page: production's 225 sources a page at a time (GitHub's config long), every "Show"'s count, one
    // source alone, their runs and changes, the deployment's switches
    [/^\/sources$/, () => sourcesAnswer(q)],
    [/^\/sources\/counts$/, () => ({ status: 200, body: SOURCE_COUNTS })],
    [/^\/sources\/switches$/, () => ({ status: 200, body: SWITCHES })],
    [
      /^\/sources\/\d+$/,
      () => {
        const source = SOURCES.find((s) => s.id === Number(path.split('/')[2]));
        return source
          ? { status: 200, body: source }
          : { status: 404, body: { error: 'Not found' } };
      },
    ],
    [/^\/sources\/\d+\/history$/, () => ({ status: 200, body: SOURCE_CHANGES })],
    [
      /^\/sources\/\d+\/runs$/,
      () => ({ status: 200, body: sourceRuns(Number(path.split('/')[2])) }),
    ],
    [/^\/dashboard$/, () => ({ status: 200, body: dashboard })],
    [
      /^\/assistant$/,
      () => ({ status: 200, body: { enabled: false, gmailReady: false, linkedinReady: false } }),
    ],
    // the AI lanes beside it: both switched on and paused, the longest wordings beside their boxes
    [
      /^\/lanes$/,
      () => ({
        status: 200,
        body: {
          analysis: {
            on: true,
            deployed: true,
            set: null,
            pausedUntil: '2026-11-22T00:00:00Z',
            pause: 'SHARE_LIMIT',
          },
          matching: {
            on: true,
            deployed: true,
            set: null,
            pausedUntil: '2026-11-21T16:05:00Z',
            pause: 'NO_CREDIT',
          },
          aiReady: true,
          ai: { on: true },
          account: null,
        },
      }),
    ],
    // the AI budget under them: the day set here, the rest the deployment's, production's month
    [
      /^\/ai-budget$/,
      () => ({
        status: 200,
        body: {
          daily: { value: 4, configured: 2.3, set: true, spent: 0.84 },
          monthly: { value: 31.4, configured: 25, set: false, spent: 18.4 },
          shares: {
            EXTRACT: { value: 0.3, configured: 0.3, set: false, spent: 0.12 },
            ENRICH: { value: 0.1, configured: 0.1, set: false, spent: 0 },
            SCORE: { value: 0.2, configured: 0.2, set: false, spent: 0.31 },
            MATCH: { value: 0.25, configured: 0.25, set: false, spent: 0.4 },
          },
        },
      }),
    ],
    [
      /^\/contacts\/pictures\/status$/,
      () => ({
        status: 200,
        body: {
          enabled: true,
          face: false,
          perTick: 40,
          tick: 'PT10M',
          revisit: 'PT720H',
          contactsWithAPicture: 697,
          lookupsByOutcome: { FOUND: 697, NONE: 1200 },
          askedToday: 320,
          dueNow: 15,
        },
      }),
    ],
    [/^\/contacts\/71\/pictures\/\d+$/, () => ({ status: 200, png: true })],
    [/^\/contacts\/71\/pictures$/, () => ({ status: 200, body: personPictures })],
    // the person page asks for each contact's pictures: none collected
    [/^\/contacts\/\d+\/pictures$/, () => ({ status: 200, body: [] })],
    [/^\/persons\/\d+\/picture-tries$/, () => ({ status: 200, body: personPictureTries })],
    [/^\/activity$/, () => ({ status: 200, body: activityPage })],
    [/^\/packages\/retune$/, () => ({ status: 200, body: { count: 12, estimatedUsd: 3.42 } })],
    [/^\/reports$/, () => ({ status: 200, body: [periodReport, report] })],
    [/^\/stats$/, () => ({ status: 200, body: report.stats })],
    [
      /^\/stats\/daily$/,
      () => ({ status: 200, body: statsDays(q.get('from') ?? '', q.get('to') ?? '') }),
    ],
    [/^\/reports\/5$/, () => ({ status: 200, body: report })],
    [/^\/reports\/6$/, () => ({ status: 200, body: bigReport })],
    [/^\/reports\/7$/, () => ({ status: 200, body: periodReport })],
    [/^\/listings$/, () => ({ status: 200, body: listingPage })],
    [
      /^\/calendar\/events$/,
      () => ({ status: 200, body: { content: bookings, page: 0, size: 50, totalElements: 2 } }),
    ],
  ];
  const hit = routes.find(([re]) => re.test(path));
  return hit ? hit[1]() : undefined;
}
