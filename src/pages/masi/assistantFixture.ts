import type {
  MasiAssistantReport,
  MasiMarketSide,
  MasiReport,
  MasiReportSteps,
  MasiTimelineApplication,
  MasiTimelineBooking,
  MasiTimelineEvent,
  MasiTimelineGroup,
} from '../../services/api';
import { report } from './statsFixture';

/**
 * A PERIOD report of two whole months (September and October 2026) with the assistant's part: eight applications, made
 * up - companies, people and addresses are invented (.example) - one sent before the period, three running into
 * October, a rejection in each month, an offer, and two calls still to come after the period's end.
 */

function steps(from: string, s: Partial<MasiReportSteps>): MasiReportSteps {
  return {
    from,
    scored: 0,
    goodMatches: 0,
    prepared: 0,
    applied: 0,
    sentByMail: 0,
    replies: 0,
    interviewInvitations: 0,
    offers: 0,
    rejections: 0,
    callsHeld: 0,
    ...s,
  };
}

function ev(at: string, kind: MasiTimelineEvent['kind'], more: Partial<MasiTimelineEvent> = {}) {
  return { at, kind, planned: false, booking: null, note: null, ...more };
}

function booking(
  kind: MasiTimelineBooking['kind'],
  startsAt: string,
  minutes: number,
  medium: MasiTimelineBooking['medium'],
  title: string,
): MasiTimelineBooking {
  return { kind, startsAt, minutes, medium, title };
}

function group(
  month: number,
  stage: MasiTimelineGroup['status']['stage'],
  at: string | null,
  events: MasiTimelineEvent[],
  flags: { from?: boolean; next?: boolean; closed?: string } = {},
): MasiTimelineGroup {
  return {
    month,
    from: month === 0 ? '2026-09-01' : '2026-10-01',
    status: { stage, at, postingClosedAt: flags.closed ?? null },
    continuedFromPrevious: flags.from ?? false,
    continuesNext: flags.next ?? false,
    events,
  };
}

const NOBODY = { named: false, name: null, email: null };

function app(
  number: number,
  company: string | null,
  role: string,
  matchScore: number | null,
  sentAt: string,
  how: MasiTimelineApplication['how'],
  groups: MasiTimelineGroup[],
): MasiTimelineApplication {
  return {
    number,
    packageId: 100 + number,
    jobId: 500 + number,
    company,
    role,
    matchScore,
    sentAt,
    how,
    contact: NOBODY,
    groups,
    eventsLeftOut: 0,
  };
}

/** An application whose posting named a contact. */
function withContact(
  application: MasiTimelineApplication,
  contact: MasiTimelineApplication['contact'],
): MasiTimelineApplication {
  return { ...application, contact };
}

const form = (applyUrl: string) => ({
  kind: 'BY_HAND' as const,
  address: null,
  applyUrl,
  postingUrl: applyUrl,
});
const mail = (address: string) => ({
  kind: 'EMAIL' as const,
  address,
  applyUrl: null,
  postingUrl: null,
});

const northwindInterview = booking(
  'INTERVIEW',
  '2026-10-01T10:00:00Z',
  90,
  'GOOGLE_MEET',
  'Technical interview',
);
const northwindOfferCall = booking(
  'CALL',
  '2026-11-06T09:00:00Z',
  30,
  'MICROSOFT_TEAMS',
  'Offer call',
);
const bluefinScreen = booking('CALL', '2026-10-06T11:00:00Z', 45, 'PHONE', 'Recruiter screen');
const bluefinInterview = booking(
  'INTERVIEW',
  '2026-10-21T07:00:00Z',
  60,
  'ZOOM',
  'Technical interview with two engineers',
);
const saareIntro = booking('CALL', '2026-10-27T08:30:00Z', 30, 'MICROSOFT_TEAMS', 'Intro call');
const saareFinal = booking(
  'INTERVIEW',
  '2026-11-05T08:00:00Z',
  120,
  'GOOGLE_MEET',
  'Final round: system design',
);
const harborScreen = booking(
  'CALL',
  '2026-09-08T08:00:00Z',
  30,
  'MICROSOFT_TEAMS',
  'Recruiter screen',
);
const northwindIntro = booking('CALL', '2026-09-16T07:00:00Z', 30, 'GOOGLE_MEET', 'Intro call');

export const applications: MasiTimelineApplication[] = [
  app(
    1,
    'Harbor Logistics IT',
    'Senior Java Developer',
    84,
    '2026-08-27T06:30:00Z',
    form('https://careers.harbor.example/jobs/1042'),
    [
      group(
        0,
        'REJECTED',
        '2026-09-15T12:00:00Z',
        [
          ev('2026-09-02T09:10:00Z', 'MESSAGE_RECEIVED', {
            note: 'The recruiter asked for a call',
          }),
          ev('2026-09-03T07:00:00Z', 'BOOKED', { booking: harborScreen }),
          ev('2026-09-08T08:00:00Z', 'HELD', { booking: harborScreen }),
          ev('2026-09-15T12:00:00Z', 'REJECTED', {
            note: 'They chose someone with more logistics experience',
          }),
        ],
        { from: true },
      ),
    ],
  ),
  withContact(
    app(
      2,
      'Northwind Systems',
      'Backend Engineer (Kotlin)',
      91,
      '2026-09-02T06:10:00Z',
      mail('anna.example@northwind.example'),
      [
        group(
          0,
          'INTERVIEW_BOOKED',
          '2026-10-01T10:00:00Z',
          [
            ev('2026-09-01T13:20:00Z', 'POSTING_APPEARED'),
            ev('2026-09-02T06:10:00Z', 'APPLIED'),
            ev('2026-09-09T11:40:00Z', 'MESSAGE_RECEIVED'),
            ev('2026-09-10T08:00:00Z', 'BOOKED', { booking: northwindIntro }),
            ev('2026-09-16T07:00:00Z', 'HELD', { booking: northwindIntro }),
            ev('2026-09-22T10:15:00Z', 'INVITED'),
            ev('2026-09-23T07:30:00Z', 'BOOKED', { booking: northwindInterview }),
          ],
          { next: true },
        ),
        group(
          1,
          'OFFER',
          '2026-10-20T13:00:00Z',
          [
            ev('2026-10-01T10:00:00Z', 'HELD', { booking: northwindInterview }),
            ev('2026-10-08T09:00:00Z', 'MESSAGE_RECEIVED'),
            ev('2026-10-20T13:00:00Z', 'OFFER', { note: 'Written offer, an answer by 9 Nov' }),
            ev('2026-11-06T09:00:00Z', 'PLANNED', { planned: true, booking: northwindOfferCall }),
          ],
          { from: true },
        ),
      ],
    ),
    { named: true, name: 'Anna Example', email: 'anna.example@northwind.example' },
  ),
  app(
    3,
    'Kalev Data',
    'Data Platform Engineer',
    78,
    '2026-09-08T07:30:00Z',
    {
      kind: 'BY_HAND',
      address: null,
      applyUrl: null,
      postingUrl: 'https://www.cv.example/job/55120',
    },
    [
      group(
        0,
        'SENT',
        '2026-09-08T07:30:00Z',
        [
          ev('2026-09-07T05:45:00Z', 'POSTING_APPEARED'),
          ev('2026-09-08T07:30:00Z', 'APPLIED'),
          ev('2026-09-25T03:00:00Z', 'POSTING_CLOSED'),
        ],
        { closed: '2026-09-25T03:00:00Z' },
      ),
    ],
  ),
  withContact(
    app(
      4,
      'Bluefin Payments',
      'Senior Software Engineer, Payments',
      88,
      '2026-09-16T06:45:00Z',
      form('https://jobs.lever.example/bluefin/7f3a2c'),
      [
        group(
          0,
          'REPLIED',
          '2026-09-29T08:20:00Z',
          [
            ev('2026-09-15T14:05:00Z', 'POSTING_APPEARED'),
            ev('2026-09-16T06:45:00Z', 'APPLIED'),
            ev('2026-09-29T08:20:00Z', 'MESSAGE_RECEIVED', {
              note: 'Shortlisted, a call next week',
            }),
          ],
          { next: true },
        ),
        group(
          1,
          'INTERVIEW_HELD',
          '2026-10-21T07:00:00Z',
          [
            ev('2026-10-01T06:50:00Z', 'BOOKED', { booking: bluefinScreen }),
            ev('2026-10-06T11:00:00Z', 'HELD', { booking: bluefinScreen }),
            ev('2026-10-13T12:30:00Z', 'BOOKED', { booking: bluefinInterview }),
            ev('2026-10-21T07:00:00Z', 'HELD', { booking: bluefinInterview }),
            ev('2026-10-28T08:00:00Z', 'MESSAGE_SENT', { note: 'Follow-up after the interview' }),
          ],
          { from: true },
        ),
      ],
    ),
    { named: true, name: 'Jonas Sample', email: null },
  ),
  app(
    5,
    'Lumo Health',
    'Full-Stack Developer',
    73,
    '2026-09-29T08:00:00Z',
    form('https://lumo.teamdash.example/p/job/AbC123/full-stack-developer'),
    [
      group(
        0,
        'SENT',
        '2026-09-29T08:00:00Z',
        [ev('2026-09-28T05:30:00Z', 'POSTING_APPEARED'), ev('2026-09-29T08:00:00Z', 'APPLIED')],
        { next: true },
      ),
      group(
        1,
        'REJECTED',
        '2026-10-09T15:00:00Z',
        [ev('2026-10-09T15:00:00Z', 'REJECTED', { note: 'An automated e-mail' })],
        { from: true },
      ),
    ],
  ),
  withContact(
    app(
      6,
      'Tartu Robotics',
      'Embedded Software Engineer',
      null,
      '2026-10-06T09:15:00Z',
      mail('jobs@tartu-robotics.example'),
      [
        group(1, 'SENT', '2026-10-06T09:15:00Z', [
          ev('2026-10-05T06:00:00Z', 'POSTING_APPEARED'),
          ev('2026-10-06T09:15:00Z', 'APPLIED'),
          ev('2026-10-14T16:00:00Z', 'NOTE', { note: 'Asked a friend there about the team' }),
        ]),
      ],
    ),
    { named: true, name: null, email: 'jobs@tartu-robotics.example' },
  ),
  app(
    7,
    'Saare Energy',
    'Platform Engineer (Kubernetes)',
    86,
    '2026-10-14T06:00:00Z',
    form('https://saare.example/careers/platform-engineer-kubernetes?ref=board&utm_source=masi'),
    [
      group(1, 'INTERVIEW_BOOKED', '2026-11-05T08:00:00Z', [
        ev('2026-10-13T04:10:00Z', 'POSTING_APPEARED'),
        ev('2026-10-14T06:00:00Z', 'APPLIED'),
        ev('2026-10-20T10:00:00Z', 'MESSAGE_RECEIVED'),
        ev('2026-10-21T09:00:00Z', 'BOOKED', { booking: saareIntro }),
        ev('2026-10-27T08:30:00Z', 'HELD', { booking: saareIntro }),
        ev('2026-10-28T11:00:00Z', 'BOOKED', { booking: saareFinal }),
        ev('2026-11-05T08:00:00Z', 'PLANNED', { planned: true, booking: saareFinal }),
      ]),
    ],
  ),
  app(
    8,
    'Pine & Birch Software',
    'Senior TypeScript Developer',
    95,
    '2026-10-22T07:40:00Z',
    form('https://pinebirch.example/jobs/senior-typescript-developer'),
    [
      group(
        1,
        'SENT',
        '2026-10-22T07:40:00Z',
        [
          ev('2026-10-21T21:00:00Z', 'POSTING_APPEARED'),
          ev('2026-10-22T07:40:00Z', 'APPLIED'),
          ev('2026-10-30T02:00:00Z', 'POSTING_CLOSED'),
        ],
        { closed: '2026-10-30T02:00:00Z' },
      ),
    ],
  ),
];

/** The nine weeks, Monday to Sunday, the first and last cut by the period's ends. */
const WEEKS: Array<[string, string, number, Partial<MasiReportSteps>]> = [
  ['2026-09-01', '2026-09-06', 140, { applied: 1, replies: 1, goodMatches: 6 }],
  ['2026-09-07', '2026-09-13', 310, { applied: 1, replies: 1, callsHeld: 1, goodMatches: 10 }],
  ['2026-09-14', '2026-09-20', 295, { applied: 1, callsHeld: 1, goodMatches: 8 }],
  ['2026-09-21', '2026-09-27', 280, { goodMatches: 9 }],
  ['2026-09-28', '2026-10-04', 330, { applied: 1, replies: 1, callsHeld: 1, goodMatches: 12 }],
  ['2026-10-05', '2026-10-11', 260, { applied: 1, replies: 1, callsHeld: 1, goodMatches: 6 }],
  ['2026-10-12', '2026-10-18', 240, { applied: 1, goodMatches: 5 }],
  ['2026-10-19', '2026-10-25', 275, { applied: 1, replies: 1, callsHeld: 1, goodMatches: 6 }],
  ['2026-10-26', '2026-10-31', 160, { callsHeld: 1, goodMatches: 2 }],
];

function side(from: string, to: string, s: Partial<MasiMarketSide>): MasiMarketSide {
  return {
    from,
    to,
    boards: 0,
    newJobs: 0,
    newListings: 0,
    closedJobs: null,
    repostedJobs: null,
    remote: {},
    seniorityStated: 0,
    seniorAndAbove: 0,
    salaryPosted: 0,
    salaryMedianLow: null,
    salaryMedianHigh: null,
    topSkills: [],
    medianListingLifetimeHours: null,
    busiest: [],
    ...s,
  };
}

export const assistant: MasiAssistantReport = {
  shape: 1,
  from: '2026-09-01',
  to: '2026-10-31',
  days: 61,
  zone: 'Europe/Tallinn',
  generatedAt: '2026-11-01T06:00:00Z',
  goodMatchFrom: 70,
  sending: true,
  months: [
    {
      from: '2026-09-01',
      to: '2026-09-30',
      partial: false,
      newJobs: 1240,
      newListings: 1710,
      closedJobs: 980,
      repostedJobs: 120,
      aiUsd: 21.4,
    },
    {
      from: '2026-10-01',
      to: '2026-10-31',
      partial: false,
      newJobs: 1050,
      newListings: 1430,
      closedJobs: 1010,
      repostedJobs: 95,
      aiUsd: 14.85,
    },
  ],
  weeks: WEEKS.map(([from, to, newJobs], i) => ({
    from,
    to,
    partial: i === 0 || i === WEEKS.length - 1,
    newJobs,
    newListings: Math.round(newJobs * 1.35),
    closedJobs: Math.round(newJobs * 0.8),
    repostedJobs: Math.round(newJobs * 0.09),
    aiUsd: 4,
  })),
  weeksLeftOut: null,
  market: {
    current: side('2026-09-01', '2026-10-31', {
      boards: 615,
      newJobs: 2290,
      newListings: 3140,
      closedJobs: 1990,
      repostedJobs: 215,
      remote: { REMOTE: 520, HYBRID: 300, ON_SITE: 810 },
      seniorityStated: 1100,
      seniorAndAbove: 560,
      salaryPosted: 102,
      salaryMedianLow: 3100,
      salaryMedianHigh: 4200,
      topSkills: ['Python', 'SQL', 'Kubernetes', 'TypeScript', 'AI tools'],
      medianListingLifetimeHours: 505,
      busiest: [
        { key: 'cvboard', name: 'CV Board', newListings: 640 },
        { key: 'jobhub', name: 'JobHub', newListings: 410 },
        { key: 'ats:northwind', name: 'Northwind careers', newListings: 55 },
      ],
    }),
    previous: side('2026-07-02', '2026-08-31', {
      boards: 210,
      newJobs: 2050,
      newListings: 2700,
      closedJobs: 1900,
      repostedJobs: 160,
      remote: { REMOTE: 410, HYBRID: 380, ON_SITE: 690 },
      seniorityStated: 900,
      seniorAndAbove: 410,
      salaryPosted: 85,
      salaryMedianLow: 2900,
      salaryMedianHigh: 3900,
      topSkills: ['Java', 'Python', 'SQL', 'Kubernetes', 'AWS'],
      medianListingLifetimeHours: 470,
      busiest: [
        { key: 'cvboard', name: 'CV Board', newListings: 590 },
        { key: 'jobhub', name: 'JobHub', newListings: 380 },
        { key: 'ats:bluefin', name: 'Bluefin careers', newListings: 40 },
      ],
    }),
    likeBoards: 41,
    likeCurrent: side('2026-09-01', '2026-10-31', {
      boards: 41,
      newJobs: 780,
      newListings: 1120,
      remote: { REMOTE: 90, HYBRID: 240, ON_SITE: 400 },
      seniorityStated: 610,
      seniorAndAbove: 260,
      salaryPosted: 74,
      salaryMedianLow: 3200,
      salaryMedianHigh: 4100,
      topSkills: ['SQL', 'Python', 'Kubernetes', 'TypeScript', 'AI tools'],
      medianListingLifetimeHours: 518,
      busiest: [
        { key: 'cvboard', name: 'CV Board', newListings: 560 },
        { key: 'jobhub', name: 'JobHub', newListings: 300 },
      ],
    }),
    likePrevious: side('2026-07-02', '2026-08-31', {
      boards: 41,
      newJobs: 1010,
      newListings: 1390,
      remote: { REMOTE: 150, HYBRID: 300, ON_SITE: 430 },
      seniorityStated: 700,
      seniorAndAbove: 300,
      salaryPosted: 69,
      salaryMedianLow: 3050,
      salaryMedianHigh: 4150,
      topSkills: ['Python', 'SQL', 'Kubernetes', 'Java', 'AWS'],
      medianListingLifetimeHours: 480,
      busiest: [
        { key: 'cvboard', name: 'CV Board', newListings: 600 },
        { key: 'jobhub', name: 'JobHub', newListings: 350 },
      ],
    }),
    runHistoryFrom: '2026-07-15T21:00:00Z',
    runsLeftOut: 'A_WINDOW_BEFORE_RUN_HISTORY',
  },
  aiCost: {
    totalUsd: 36.25,
    byPurpose: {
      EXTRACT: 8.1,
      SCORE: 12.4,
      MATCH: 9.3,
      TUNE: 3.2,
      LETTER: 2.05,
      ENRICH: 1.2,
      TRANSLATE: 0,
      ASSISTANT: 0,
      ACCOUNT_CHECK: 0,
    },
  },
  mine: {
    cv: { id: 31, version: 11, language: 'en', activatedAt: '2026-08-20T09:00:00Z' },
    months: [
      steps('2026-09-01', {
        scored: 1180,
        goodMatches: 41,
        prepared: 9,
        applied: 4,
        sentByMail: 1,
        replies: 3,
        interviewInvitations: 1,
        rejections: 1,
        callsHeld: 2,
      }),
      steps('2026-10-01', {
        scored: 1010,
        goodMatches: 23,
        prepared: 6,
        applied: 3,
        sentByMail: 1,
        replies: 2,
        interviewInvitations: 1,
        offers: 1,
        rejections: 1,
        callsHeld: 4,
      }),
    ],
    weeks: WEEKS.map(([from, , newJobs, s]) =>
      steps(from, { scored: Math.round(newJobs * 0.95), ...s }),
    ),
    glance: {
      applied: 7,
      sentByMail: 2,
      replies: 5,
      interviewInvitations: 2,
      callsHeld: 6,
      callsComingUp: 2,
      rejections: 2,
      offers: 1,
      postingToApplicationMedianHours: 20.5,
    },
    funnel: {
      newJobs: 2290,
      scored: 2190,
      goodMatches: 64,
      applied: 7,
      replies: 5,
      interviewInvitations: 2,
      offers: 1,
    },
    empty: {
      appliedThroughForms: 'NOT_RECORDED_BY_MASI',
      takeHomeTasks: 'NOT_RECORDED_BY_MASI',
    },
    timeline: { most: 200, leftOut: 0, applications },
  },
};

/** The report as GET /reports/7 answers it: the period's stats as the weekly fixture's, the assistant's part above. */
export const periodReport: MasiReport = {
  ...report,
  id: 7,
  kind: 'PERIOD',
  periodStart: '2026-08-31T21:00:00Z',
  periodEnd: '2026-10-31T22:00:00Z',
  generatedAt: '2026-11-01T06:00:00Z',
  snapshot: { ...report.snapshot, asOf: '2026-11-01T06:00:00Z' },
  assistant,
};
