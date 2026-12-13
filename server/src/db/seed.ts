import type { Queryable, Row } from '../db/adapter';
import { env } from '../config/env';
import { logger } from '../lib/logger';
import { addDays, dayOfWeek, todayInAppTz } from '../lib/time';
import { buildReportPdf } from '../lib/demoPdf';
import { getStorage } from '../services/storage.service';
import { DEFAULT_SETTINGS, getSettings, saveSettings } from '../repositories/settings.repo';

export const DEMO_IDS = {
  admin: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  shayan: '11111111-1111-4111-8111-111111111111',
  ahmed: '22222222-2222-4222-8222-222222222222',
  ayesha: '33333333-3333-4333-8333-333333333333',
};

const DISCLAIMER =
  'Preparation requirements, reference ranges and turnaround times can vary by laboratory and clinical context. Always follow the instructions confirmed by SkyLab and your healthcare professional.';

type CategorySeed = {
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
};

const CATEGORIES: CategorySeed[] = [
  {
    slug: 'blood-tests',
    name: 'Blood Tests',
    description: 'Haematology, biochemistry and serology tests performed on a blood sample.',
    sortOrder: 10,
  },
  {
    slug: 'urine-tests',
    name: 'Urine Tests',
    description: 'Routine, culture and screening tests performed on a urine sample.',
    sortOrder: 20,
  },
  {
    slug: 'stool-tests',
    name: 'Stool Tests',
    description: 'Routine examination of a stool sample for laboratory assessment.',
    sortOrder: 30,
  },
  {
    slug: 'hormones-vitamins',
    name: 'Hormones & Vitamins',
    description: 'Hormone and vitamin measurements performed on a blood sample.',
    sortOrder: 40,
  },
];

type TestSeed = {
  code: string;
  name: string;
  categorySlug: string;
  description: string;
  purpose: string;
  sampleType: string;
  preparation: string;
  fastingRequired: boolean;
  fastingHours: number | null;
  turnaroundHours: number;
  price: number | null;
};

const TESTS: TestSeed[] = [
  {
    code: 'CBC-001',
    name: 'Complete Blood Count (CBC)',
    categorySlug: 'blood-tests',
    description:
      'Measures red blood cells, white blood cells, haemoglobin, haematocrit and platelets in a blood sample.',
    purpose:
      'A general blood assessment commonly requested to review blood cell counts and support evaluation of symptoms such as fatigue or infection.',
    sampleType: 'Blood',
    preparation:
      'Fasting is generally not required for a CBC. Stay normally hydrated. Tell the collection staff about blood-thinning medicines or if you faint during blood draws, so the visit can be planned safely.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 24,
    price: 1200,
  },
  {
    code: 'ESR-002',
    name: 'Erythrocyte Sedimentation Rate (ESR)',
    categorySlug: 'blood-tests',
    description: 'Measures how quickly red blood cells settle in a laboratory tube.',
    purpose:
      'A non-specific marker sometimes used alongside other findings to assess inflammation.',
    sampleType: 'Blood',
    preparation: 'No fasting is usually required. Continue your usual medicines unless your doctor advises otherwise.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 24,
    price: 800,
  },
  {
    code: 'FBG-003',
    name: 'Fasting Blood Glucose',
    categorySlug: 'blood-tests',
    description: 'Measures blood glucose after a period of fasting.',
    purpose: 'Used to assess blood glucose in a fasting state, as requested by a healthcare professional.',
    sampleType: 'Blood',
    preparation:
      'This test requires fasting. Follow the exact fasting duration confirmed by SkyLab or your doctor — commonly 8 to 12 hours. Water is usually allowed, but confirm with the laboratory. Do not change diabetes medicines without medical advice.',
    fastingRequired: true,
    fastingHours: 10,
    turnaroundHours: 12,
    price: 700,
  },
  {
    code: 'RBG-004',
    name: 'Random Blood Glucose',
    categorySlug: 'blood-tests',
    description: 'Measures blood glucose at any time of day without a planned fast.',
    purpose: 'A blood glucose measurement taken without a required fasting period.',
    sampleType: 'Blood',
    preparation: 'No fasting is required. Tell the collection staff if you have eaten recently or have diabetes.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 12,
    price: 600,
  },
  {
    code: 'HBA1C-005',
    name: 'HbA1c (Glycated Haemoglobin)',
    categorySlug: 'blood-tests',
    description: 'Estimates average blood glucose over roughly the previous two to three months.',
    purpose: 'Used to monitor longer-term blood glucose as part of a clinical review.',
    sampleType: 'Blood',
    preparation:
      'Fasting is usually not required for HbA1c. Continue usual activities and medicines unless your healthcare professional gives different instructions.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 24,
    price: 1800,
  },
  {
    code: 'LIPID-006',
    name: 'Lipid Profile',
    categorySlug: 'blood-tests',
    description: 'Measures total cholesterol, LDL cholesterol, HDL cholesterol and triglycerides.',
    purpose: 'Used to review blood lipid measurements as part of a cardiovascular risk assessment.',
    sampleType: 'Blood',
    preparation:
      'Fasting may be requested for this test. Follow the fasting duration confirmed by SkyLab or your doctor — commonly 9 to 12 hours. Water is usually allowed. If you take lipid-lowering medicines, ask your doctor whether to take them as usual.',
    fastingRequired: true,
    fastingHours: 10,
    turnaroundHours: 24,
    price: 2200,
  },
  {
    code: 'LFT-007',
    name: 'Liver Function Tests (LFT)',
    categorySlug: 'blood-tests',
    description:
      'Measures enzymes and proteins such as ALT, AST, ALP, bilirubin and albumin that reflect liver function.',
    purpose: 'A group of blood measurements commonly used to assess liver function.',
    sampleType: 'Blood',
    preparation:
      'Fasting is usually not required unless SkyLab or your doctor asks for it. Avoid alcohol for 24 hours if advised, and continue medicines unless told otherwise.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 24,
    price: 2400,
  },
  {
    code: 'KFT-008',
    name: 'Kidney / Renal Function Tests (KFT/RFT)',
    categorySlug: 'blood-tests',
    description: 'Measures urea, creatinine, electrolytes and related markers of kidney function.',
    purpose: 'Blood measurements commonly used to review kidney function and fluid balance.',
    sampleType: 'Blood',
    preparation:
      'Fasting is usually not required unless advised. Stay normally hydrated. Tell collection staff about kidney medicines or dialysis so the visit can be planned.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 24,
    price: 2200,
  },
  {
    code: 'TSH-009',
    name: 'Thyroid-Stimulating Hormone (TSH)',
    categorySlug: 'hormones-vitamins',
    description: 'Measures thyroid-stimulating hormone in the blood.',
    purpose: 'A screening measurement of thyroid function, interpreted by a clinician.',
    sampleType: 'Blood',
    preparation:
      'Fasting is usually not required. If you take thyroid medicine, ask your doctor about the timing of your dose relative to the blood draw; do not change it on your own.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 24,
    price: 2000,
  },
  {
    code: 'VITD-010',
    name: 'Vitamin D (25-OH)',
    categorySlug: 'hormones-vitamins',
    description: 'Measures the level of 25-hydroxy vitamin D in the blood.',
    purpose: 'Used to assess vitamin D status when requested by a healthcare professional.',
    sampleType: 'Blood',
    preparation:
      'No special fasting is usually needed. Tell the collection staff about all supplements and medicines, but do not stop them unless your doctor advises.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 48,
    price: 3500,
  },
  {
    code: 'VITB12-011',
    name: 'Vitamin B12',
    categorySlug: 'hormones-vitamins',
    description: 'Measures vitamin B12 in the blood.',
    purpose: 'Used to assess vitamin B12 status as part of a clinical review.',
    sampleType: 'Blood',
    preparation:
      'Fasting is usually not required. Supplements can affect results, so list them for the laboratory and follow your doctor’s advice about timing.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 48,
    price: 3200,
  },
  {
    code: 'BGRP-012',
    name: 'Blood Group and Rh Typing',
    categorySlug: 'blood-tests',
    description: 'Identifies ABO blood group and Rh (D) status.',
    purpose: 'Used when blood group information is required for clinical or procedural planning.',
    sampleType: 'Blood',
    preparation: 'No fasting is required. Confirm any recent transfusion history with the collection staff.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 24,
    price: 800,
  },
  {
    code: 'URINE-013',
    name: 'Urine Routine Examination (Urinalysis)',
    categorySlug: 'urine-tests',
    description: 'Chemical and microscopic examination of a urine sample.',
    purpose: 'A routine urine assessment commonly requested to review general urinary health.',
    sampleType: 'Urine',
    preparation:
      'Collect a clean-catch midstream urine sample in the sterile container provided. Follow the collection instructions supplied by SkyLab. A first-morning sample may be requested for some tests.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 24,
    price: 900,
  },
  {
    code: 'UCULT-014',
    name: 'Urine Culture and Sensitivity',
    categorySlug: 'urine-tests',
    description: 'Cultures a urine sample to identify bacterial growth and test antibiotic sensitivity.',
    purpose: 'Used to investigate suspected urinary infection when requested by a clinician.',
    sampleType: 'Urine',
    preparation:
      'A clean-catch midstream sample is required. Follow the supplied collection instructions carefully. Tell the laboratory about current antibiotics; do not stop or start antibiotics without medical advice.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 72,
    price: 2500,
  },
  {
    code: 'UPREG-015',
    name: 'Urine Pregnancy Test',
    categorySlug: 'urine-tests',
    description: 'Detects human chorionic gonadotropin (hCG) in urine.',
    purpose: 'A urine screening test offered where clinically requested.',
    sampleType: 'Urine',
    preparation:
      'No fasting is required. A first-morning urine sample may be more concentrated. Follow the collection instructions provided by the laboratory.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 2,
    price: 500,
  },
  {
    code: 'STOOL-016',
    name: 'Stool Routine Examination',
    categorySlug: 'stool-tests',
    description: 'Macroscopic and microscopic examination of a stool sample.',
    purpose: 'A routine laboratory examination of a stool sample when requested by a clinician.',
    sampleType: 'Stool',
    preparation:
      'Use the sterile collection container provided and follow the supplied instructions. Avoid contaminating the sample with urine or water. Tell the laboratory about any recent antibiotics or travel if asked.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 24,
    price: 1000,
  },
  {
    code: 'CRP-017',
    name: 'C-Reactive Protein (CRP)',
    categorySlug: 'blood-tests',
    description: 'Measures C-reactive protein, a laboratory marker that can rise with inflammation.',
    purpose: 'A blood measurement sometimes used alongside clinical assessment of inflammation.',
    sampleType: 'Blood',
    preparation: 'No fasting is usually required. Continue your usual medicines unless your doctor advises otherwise.',
    fastingRequired: false,
    fastingHours: null,
    turnaroundHours: 24,
    price: 1600,
  },
];

const MEDICAL_DISCLAIMER =
  'This is an AI-assisted explanation for general information only. It is not a diagnosis and does not replace advice from a qualified healthcare professional. Discuss your report, symptoms and medical history with your doctor.';

function aiExplanation(parts: {
  summary: string;
  observations: string[];
  outOfRange: string[];
  limitations?: string[];
  questions?: string[];
}) {
  return {
    summary: parts.summary,
    observations: parts.observations,
    out_of_range_explanations: parts.outOfRange,
    limitations:
      parts.limitations ?? [
        'This explanation uses only the results and reference ranges supplied by the laboratory.',
        'Reference ranges can differ between laboratories and clinical settings.',
        'It does not account for your symptoms, medicines or medical history.',
      ],
    suggested_questions_for_the_doctor:
      parts.questions ?? [
        'Do these results need to be interpreted alongside my previous reports?',
        'Are any follow-up tests or changes to my care needed?',
      ],
    medical_disclaimer: MEDICAL_DISCLAIMER,
  };
}

export async function seedSettings(q: Queryable): Promise<void> {
  const existing = await q.query<{ key: string }>('SELECT key FROM app_settings WHERE key = $1', ['general']);
  if (existing.length === 0) {
    await q.query('INSERT INTO app_settings (key, value) VALUES ($1, $2::jsonb)', [
      'general',
      JSON.stringify(DEFAULT_SETTINGS),
    ]);
  }
}

export async function seedCatalog(q: Queryable): Promise<Map<string, Row>> {
  for (const category of CATEGORIES) {
    await q.query(
      `INSERT INTO test_categories (name, slug, description, sort_order)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (slug) DO NOTHING`,
      [category.name, category.slug, category.description, category.sortOrder],
    );
  }
  const categories = await q.query<Row>('SELECT id, slug FROM test_categories');
  const categoryMap = new Map(categories.map((row) => [row.slug as string, row.id as string]));

  for (const test of TESTS) {
    await q.query(
      `INSERT INTO lab_tests
        (test_code, name, category_id, description, purpose, sample_type,
         preparation_instructions, fasting_required, fasting_hours, turnaround_hours,
         price, disclaimer, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true)
       ON CONFLICT (test_code) DO NOTHING`,
      [
        test.code,
        test.name,
        categoryMap.get(test.categorySlug),
        test.description,
        test.purpose,
        test.sampleType,
        test.preparation,
        test.fastingRequired,
        test.fastingHours,
        test.turnaroundHours,
        test.price,
        DISCLAIMER,
      ],
    );
  }

  const tests = await q.query<Row>(
    `SELECT t.*, c.name AS category_name
     FROM lab_tests t JOIN test_categories c ON c.id = t.category_id`,
  );
  return new Map(tests.map((row) => [row.test_code as string, row]));
}

export async function seedSlots(q: Queryable, horizonDays?: number): Promise<void> {
  const settings = await getSettings(q);
  const today = todayInAppTz();
  const days = horizonDays ?? settings.bookingHorizonDays;

  for (let offset = 0; offset < days; offset += 1) {
    const date = addDays(today, offset);
    if (settings.closedWeekdays.includes(dayOfWeek(date))) continue;
    for (const window of settings.slotWindows) {
      await q.query(
        `INSERT INTO collection_slots (slot_date, start_time, end_time, label, capacity, is_enabled)
         VALUES ($1, $2, $3, $4, $5, true)
         ON CONFLICT (slot_date, start_time, end_time) DO NOTHING`,
        [date, `${window.start}:00`, `${window.end}:00`, window.label, window.capacity],
      );
    }
  }
}

export async function seedAdmins(
  q: Queryable,
  options: { demoAdmin?: boolean } = {},
): Promise<void> {
  const admins: Array<{ email: string; name: string; id?: string }> = [];
  // The demo admin only exists in local PGlite by default. Explicitly seeding
  // demonstration data onto Supabase (seed --demo) inserts it there too so the
  // synthetic bookings, reports and audit entries have a reviewer to point at.
  const withDemoAdmin =
    options.demoAdmin ?? (env.nodeEnv !== 'production' && !env.isSupabaseDb);
  if (withDemoAdmin) {
    admins.push({ email: 'admin@skylab.local', name: 'Dr. Hamza Malik', id: DEMO_IDS.admin });
  }
  for (const email of env.adminEmails) {
    if (!admins.some((admin) => admin.email === email)) {
      admins.push({ email, name: email.split('@')[0]!.replace(/[._-]+/g, ' ') });
    }
  }

  for (const admin of admins) {
    const existing = await q.query<Row>('SELECT id, role FROM profiles WHERE lower(email) = lower($1)', [
      admin.email,
    ]);
    if (existing[0]) {
      if (existing[0].role !== 'admin') {
        await q.query('UPDATE profiles SET role = $1 WHERE id = $2', ['admin', existing[0].id]);
      }
      continue;
    }
    if (env.isSupabaseDb && !admin.id) {
      logger.info('seed', 'Admin will be promoted after the first Supabase sign-in', {
        email: admin.email,
      });
      continue;
    }
    await q.query(
      `INSERT INTO profiles (id, full_name, email, role, is_active)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, 'admin', true)
       ON CONFLICT DO NOTHING`,
      [admin.id ?? null, admin.name.replace(/\b\w/g, (letter) => letter.toUpperCase()), admin.email],
    );
  }
}

function shiftMonths(dateStr: string, months: number): string {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - months);
  return date.toISOString().slice(0, 10);
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function nextOpenDate(from: string, offset: number): string {
  let date = addDays(from, offset);
  let guard = 0;
  while (dayOfWeek(date) === 7 && guard < 7) {
    date = addDays(date, 1);
    guard += 1;
  }
  return date;
}

async function ensureSlot(q: Queryable, date: string, windowKey: string): Promise<Row | null> {
  const settings = await getSettings(q);
  const window = settings.slotWindows.find((item) => item.key === windowKey) ?? settings.slotWindows[0];
  if (!window) return null;
  const start = `${window.start}:00`;
  const end = `${window.end}:00`;
  const rows = await q.query<Row>(
    'SELECT * FROM collection_slots WHERE slot_date = $1 AND start_time = $2 AND end_time = $3',
    [date, start, end],
  );
  if (rows[0]) return rows[0];
  const inserted = await q.query<Row>(
    `INSERT INTO collection_slots (slot_date, start_time, end_time, label, capacity, is_enabled)
     VALUES ($1,$2,$3,$4,$5,true)
     ON CONFLICT (slot_date, start_time, end_time) DO UPDATE SET label = EXCLUDED.label
     RETURNING *`,
    [date, start, end, window.label, window.capacity],
  );
  return inserted[0] ?? null;
}

type DemoBooking = {
  id: string;
  referenceToken: string;
  patientId: string;
  tests: string[];
  date: string;
  windowKey: string;
  status: string;
  collector?: string;
  createdDaysAgo: number;
  adminNotes?: string;
  cancellationReason?: string;
};

async function insertBooking(
  q: Queryable,
  booking: DemoBooking,
  testsByCode: Map<string, Row>,
): Promise<Row | null> {
  const existing = await q.query<Row>('SELECT id FROM bookings WHERE id = $1', [booking.id]);
  if (existing[0]) return null;

  const settings = await getSettings(q);
  const window =
    settings.slotWindows.find((item) => item.key === booking.windowKey) ?? settings.slotWindows[0]!;
  const slot = await ensureSlot(q, booking.date, booking.windowKey);
  const reference = `SKL-${booking.date.replaceAll('-', '').slice(2)}-${booking.referenceToken}`;
  const patient = await q.query<Row>('SELECT full_name FROM profiles WHERE id = $1', [booking.patientId]);
  if (!patient[0]) return null;

  const notesByPatient: Record<string, { phone: string; address: string; city: string; dob: string }> = {
    [DEMO_IDS.shayan]: {
      phone: '+92 300 1234567',
      address: 'House 24, Street 8, Block C, Gulshan-e-Iqbal',
      city: 'Karachi',
      dob: '1998-04-12',
    },
    [DEMO_IDS.ahmed]: {
      phone: '+92 321 7654321',
      address: 'Flat 3B, Askari Towers, Clifton Block 5',
      city: 'Karachi',
      dob: '1990-11-02',
    },
    [DEMO_IDS.ayesha]: {
      phone: '+92 333 2468101',
      address: 'House 7, Street 11, DHA Phase 5',
      city: 'Karachi',
      dob: '1985-07-21',
    },
  };
  const details = notesByPatient[booking.patientId]!;

  const rows = await q.query<Row>(
    `INSERT INTO bookings (
      id, reference, patient_id, slot_id, collection_date, window_label, window_start, window_end,
      patient_name, contact_phone, address_line, city, date_of_birth, status, assigned_collector,
      admin_notes, cancellation_reason, created_at, updated_at, approved_at
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::timestamptz,$18::timestamptz,
      CASE WHEN $14::text IN ('pending_review','rejected','cancelled') THEN NULL ELSE $18::timestamptz END
    )
    ON CONFLICT (id) DO NOTHING
    RETURNING *`,
    [
      booking.id,
      reference,
      booking.patientId,
      slot?.id ?? null,
      booking.date,
      window.label,
      `${window.start}:00`,
      `${window.end}:00`,
      patient[0].full_name,
      details.phone,
      details.address,
      details.city,
      details.dob,
      booking.status,
      booking.collector ?? null,
      booking.adminNotes ?? null,
      booking.cancellationReason ?? null,
      daysAgoIso(booking.createdDaysAgo),
    ],
  );
  if (!rows[0]) return null;

  for (const code of booking.tests) {
    const test = testsByCode.get(code);
    if (!test) continue;
    await q.query(
      `INSERT INTO booking_tests (
        booking_id, test_id, test_code, test_name, category_name, sample_type,
        fasting_required, fasting_hours, preparation_instructions, price
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      ON CONFLICT DO NOTHING`,
      [
        booking.id,
        test.id,
        test.test_code,
        test.name,
        test.category_name,
        test.sample_type,
        test.fasting_required,
        test.fasting_hours,
        test.preparation_instructions,
        test.price,
      ],
    );
  }

  const chains: Record<string, string[]> = {
    pending_review: ['pending_review'],
    approved: ['pending_review', 'approved'],
    collector_assigned: ['pending_review', 'approved', 'collector_assigned'],
    sample_collected: ['pending_review', 'approved', 'collector_assigned', 'sample_collected'],
    received_at_lab: ['pending_review', 'approved', 'collector_assigned', 'sample_collected', 'received_at_lab'],
    processing: ['pending_review', 'approved', 'collector_assigned', 'sample_collected', 'received_at_lab', 'processing'],
    report_ready: ['pending_review', 'approved', 'collector_assigned', 'sample_collected', 'received_at_lab', 'processing', 'report_ready'],
    completed: ['pending_review', 'approved', 'collector_assigned', 'sample_collected', 'received_at_lab', 'processing', 'report_ready', 'completed'],
    cancelled: ['pending_review', 'cancelled'],
    rejected: ['pending_review', 'rejected'],
  };
  const chain = chains[booking.status] ?? ['pending_review'];
  let previous: string | null = null;
  for (const status of chain) {
    await q.query(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status, actor_id, actor_role, created_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        booking.id,
        previous,
        status,
        status === 'pending_review' ? booking.patientId : DEMO_IDS.admin,
        status === 'pending_review' ? 'patient' : 'admin',
        daysAgoIso(Math.max(booking.createdDaysAgo - 0.2, 0)),
      ],
    );
    previous = status;
  }
  return rows[0];
}

type DemoResult = {
  parameter: string;
  testName: string;
  value: number | null;
  text?: string;
  unit?: string;
  min?: number | null;
  max?: number | null;
  refText?: string;
  flag: 'low' | 'normal' | 'high' | 'unknown';
  comment?: string;
};

async function insertDemoReport(
  q: Queryable,
  input: {
    id: string;
    bookingId: string;
    patientId: string;
    publishedDaysAgo: number;
    results: DemoResult[];
    ai: ReturnType<typeof aiExplanation>;
  },
): Promise<void> {
  const existing = await q.query<Row>('SELECT id FROM reports WHERE booking_id = $1', [input.bookingId]);
  if (existing[0]) return;

  const booking = await q.query<Row>('SELECT reference, patient_name FROM bookings WHERE id = $1', [
    input.bookingId,
  ]);
  if (!booking[0]) return;
  const reference = (booking[0]?.reference as string) ?? input.bookingId.slice(0, 8);
  const lines = [
    'SYNTHETIC DEMONSTRATION RECORD - NOT A REAL MEDICAL REPORT',
    `Booking reference: ${reference}`,
    `Patient label: ${booking[0]?.patient_name ?? 'Demonstration patient'} (fictional)`,
    '',
    'Results (fictional demonstration values):',
    ...input.results.map(
      (result) =>
        `${result.parameter} (${result.testName}): ${
          result.value ?? result.text ?? '-'
        } ${result.unit ?? ''}  Ref: ${result.refText ?? [result.min, result.max].filter((v) => v != null).join(' - ')}  [${result.flag}]`,
    ),
    '',
    'This PDF is generated by the SkyLab academic project. It contains fictional data for demonstration only.',
  ];
  const pdf = buildReportPdf('SkyLab Laboratory Report', lines);
  const storage = getStorage();
  const storagePath = `${input.patientId}/${input.bookingId}/v1/demo-report.pdf`;
  try {
    await storage.put(storagePath, pdf, 'application/pdf');
  } catch (error) {
    logger.warn('seed', 'Could not store demo report file', { message: (error as Error).message });
  }

  const publishedAt = daysAgoIso(input.publishedDaysAgo);
  const rows = await q.query<Row>(
    `INSERT INTO reports (
      id, booking_id, patient_id, version, status, storage_path, file_name, file_type, file_size,
      ai_draft, ai_approved, ai_provider, ai_model, ai_generated_at, uploaded_by, reviewed_by,
      published_at, created_at, updated_at
    ) VALUES (
      $1,$2,$3,1,'published',$4,$5,'application/pdf',$6,
      $7::jsonb,$7::jsonb,'demo',$8,$9,$10,$10,$11,$11,$11
    )
    ON CONFLICT (booking_id, version) DO NOTHING
    RETURNING id`,
    [
      input.id,
      input.bookingId,
      input.patientId,
      storagePath,
      `skylab-demo-${input.bookingId.slice(0, 8)}.pdf`,
      pdf.length,
      JSON.stringify(input.ai),
      'skylab-demo-explainer',
      daysAgoIso(input.publishedDaysAgo + 0.2),
      DEMO_IDS.admin,
      publishedAt,
    ],
  );
  if (!rows[0]) return;

  let order = 0;
  for (const result of input.results) {
    await q.query(
      `INSERT INTO report_result_items (
        report_id, parameter_name, test_name, value_numeric, value_text, unit,
        reference_min, reference_max, reference_text, flag, comment, sort_order
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        input.id,
        result.parameter,
        result.testName,
        result.value,
        result.text ?? null,
        result.unit ?? null,
        result.min ?? null,
        result.max ?? null,
        result.refText ?? null,
        result.flag,
        result.comment ?? null,
        order,
      ],
    );
    order += 1;
  }
}

export async function seedDemoData(q: Queryable, testsByCode: Map<string, Row>): Promise<void> {
  const adminExists = await q.query<Row>('SELECT id FROM profiles WHERE id = $1', [DEMO_IDS.admin]);
  if (!adminExists[0]) return;

  const patients = [
    {
      id: DEMO_IDS.shayan,
      name: 'Shayan Khan',
      email: 'shayan@example.com',
      phone: '+92 300 1234567',
      dob: '1998-04-12',
      address: 'House 24, Street 8, Block C, Gulshan-e-Iqbal',
      city: 'Karachi',
    },
    {
      id: DEMO_IDS.ahmed,
      name: 'Ahmed Raza',
      email: 'ahmed@example.com',
      phone: '+92 321 7654321',
      dob: '1990-11-02',
      address: 'Flat 3B, Askari Towers, Clifton Block 5',
      city: 'Karachi',
    },
    {
      id: DEMO_IDS.ayesha,
      name: 'Ayesha Siddiqui',
      email: 'ayesha@example.com',
      phone: '+92 333 2468101',
      dob: '1985-07-21',
      address: 'House 7, Street 11, DHA Phase 5',
      city: 'Karachi',
    },
  ];

  for (const patient of patients) {
    await q.query(
      `INSERT INTO profiles (id, full_name, email, role, is_active, created_at)
       VALUES ($1,$2,$3,'patient',true,$4)
       ON CONFLICT DO NOTHING`,
      [patient.id, patient.name, patient.email, daysAgoIso(120)],
    );
    const created = await q.query<Row>('SELECT id FROM profiles WHERE id = $1', [patient.id]);
    if (!created[0]) continue;
    await q.query(
      `INSERT INTO patient_details (patient_id, phone, date_of_birth, address_line, city)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (patient_id) DO NOTHING`,
      [patient.id, patient.phone, patient.dob, patient.address, patient.city],
    );
  }

  const today = todayInAppTz();
  const future1 = nextOpenDate(today, 1);
  const future2 = nextOpenDate(today, 2);

  const bookings: DemoBooking[] = [
    {
      id: 'b1000000-0000-4000-8000-000000000001',
      referenceToken: 'D1A2',
      patientId: DEMO_IDS.shayan,
      tests: ['CBC-001', 'VITD-010'],
      date: future2,
      windowKey: 'midday',
      status: 'pending_review',
      createdDaysAgo: 0,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000002',
      referenceToken: 'D2B3',
      patientId: DEMO_IDS.shayan,
      tests: ['LIPID-006'],
      date: future1,
      windowKey: 'morning',
      status: 'approved',
      createdDaysAgo: 1,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000003',
      referenceToken: 'D3C4',
      patientId: DEMO_IDS.shayan,
      tests: ['HBA1C-005', 'FBG-003'],
      date: today,
      windowKey: 'morning',
      status: 'sample_collected',
      collector: 'Imran Yousaf',
      createdDaysAgo: 3,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000004',
      referenceToken: 'D4D5',
      patientId: DEMO_IDS.shayan,
      tests: ['HBA1C-005', 'FBG-003'],
      date: shiftMonths(today, 3),
      windowKey: 'morning',
      status: 'completed',
      createdDaysAgo: 95,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000005',
      referenceToken: 'D5E6',
      patientId: DEMO_IDS.shayan,
      tests: ['HBA1C-005'],
      date: shiftMonths(today, 6),
      windowKey: 'midday',
      status: 'completed',
      createdDaysAgo: 185,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000006',
      referenceToken: 'D6F7',
      patientId: DEMO_IDS.shayan,
      tests: ['HBA1C-005'],
      date: shiftMonths(today, 9),
      windowKey: 'morning',
      status: 'completed',
      createdDaysAgo: 275,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000007',
      referenceToken: 'D7G8',
      patientId: DEMO_IDS.shayan,
      tests: ['LIPID-006'],
      date: shiftMonths(today, 2),
      windowKey: 'afternoon',
      status: 'completed',
      createdDaysAgo: 65,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000008',
      referenceToken: 'D8H9',
      patientId: DEMO_IDS.shayan,
      tests: ['CBC-001'],
      date: shiftMonths(today, 1),
      windowKey: 'morning',
      status: 'completed',
      createdDaysAgo: 35,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000009',
      referenceToken: 'D9J1',
      patientId: DEMO_IDS.shayan,
      tests: ['TSH-009'],
      date: shiftMonths(today, 1),
      windowKey: 'afternoon',
      status: 'cancelled',
      cancellationReason: 'Patient requested cancellation before collection.',
      createdDaysAgo: 40,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000010',
      referenceToken: 'D0K2',
      patientId: DEMO_IDS.ahmed,
      tests: ['HBA1C-005'],
      date: shiftMonths(today, 2),
      windowKey: 'midday',
      status: 'completed',
      createdDaysAgo: 70,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000011',
      referenceToken: 'D1L3',
      patientId: DEMO_IDS.ayesha,
      tests: ['TSH-009', 'CBC-001'],
      date: shiftMonths(today, 1),
      windowKey: 'morning',
      status: 'completed',
      createdDaysAgo: 45,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000012',
      referenceToken: 'D2M4',
      patientId: DEMO_IDS.shayan,
      tests: ['HBA1C-005'],
      date: shiftMonths(today, 0),
      windowKey: 'midday',
      status: 'report_ready',
      createdDaysAgo: 14,
    },
  ];

  for (const booking of bookings) {
    await insertBooking(q, booking, testsByCode);
  }

  await insertDemoReport(q, {
    id: 'c1000000-0000-4000-8000-000000000004',
    bookingId: 'b1000000-0000-4000-8000-000000000004',
    patientId: DEMO_IDS.shayan,
    publishedDaysAgo: 88,
    results: [
      {
        parameter: 'HbA1c',
        testName: 'HbA1c (Glycated Haemoglobin)',
        value: 5.4,
        unit: '%',
        min: 4.0,
        max: 5.6,
        flag: 'normal',
        comment: 'Fictional demonstration value.',
      },
      {
        parameter: 'Fasting Glucose',
        testName: 'Fasting Blood Glucose',
        value: 96,
        unit: 'mg/dL',
        min: 70,
        max: 99,
        flag: 'normal',
        comment: 'Fasting sample.',
      },
    ],
    ai: aiExplanation({
      summary:
        'This synthetic report includes an HbA1c of 5.4% and a fasting glucose of 96 mg/dL. Both results are within the reference ranges supplied for this demonstration report. HbA1c reflects average blood glucose over roughly the previous two to three months, while fasting glucose reflects a single measurement after fasting.',
      observations: [
        'HbA1c: 5.4% (supplied reference range 4.0–5.6%).',
        'Fasting glucose: 96 mg/dL (supplied reference range 70–99 mg/dL).',
        'Both measurements fall within the ranges provided by the laboratory.',
      ],
      outOfRange: [],
    }),
  });

  await insertDemoReport(q, {
    id: 'c1000000-0000-4000-8000-000000000005',
    bookingId: 'b1000000-0000-4000-8000-000000000005',
    patientId: DEMO_IDS.shayan,
    publishedDaysAgo: 180,
    results: [
      {
        parameter: 'HbA1c',
        testName: 'HbA1c (Glycated Haemoglobin)',
        value: 5.6,
        unit: '%',
        min: 4.0,
        max: 5.6,
        flag: 'normal',
        comment: 'Fictional demonstration value.',
      },
    ],
    ai: aiExplanation({
      summary:
        'The HbA1c result in this synthetic report is 5.6%, which sits at the upper boundary of the supplied 4.0–5.6% reference range. A single result should be interpreted with your clinical history and other measurements.',
      observations: ['HbA1c: 5.6% (supplied reference range 4.0–5.6%).'],
      outOfRange: [],
      limitations: [
        'The result sits at the upper boundary of the supplied range; the laboratory report should be reviewed directly.',
        'This explanation is based only on one synthetic measurement.',
      ],
    }),
  });

  await insertDemoReport(q, {
    id: 'c1000000-0000-4000-8000-000000000006',
    bookingId: 'b1000000-0000-4000-8000-000000000006',
    patientId: DEMO_IDS.shayan,
    publishedDaysAgo: 270,
    results: [
      {
        parameter: 'HbA1c',
        testName: 'HbA1c (Glycated Haemoglobin)',
        value: 5.9,
        unit: '%',
        min: 4.0,
        max: 5.6,
        flag: 'high',
        comment: 'Fictional demonstration value.',
      },
    ],
    ai: aiExplanation({
      summary:
        'In this synthetic report, HbA1c is 5.9%, which is above the supplied reference range of 4.0–5.6%. HbA1c estimates average blood glucose over roughly the previous two to three months.',
      observations: [
        'HbA1c: 5.9% (supplied reference range 4.0–5.6%).',
        'The value is above the upper limit of the range supplied with the report.',
      ],
      outOfRange: [
        'HbA1c is higher than the supplied upper reference limit. This type of result can be discussed with a healthcare professional in the context of your symptoms, history and other tests.',
      ],
    }),
  });

  await insertDemoReport(q, {
    id: 'c1000000-0000-4000-8000-000000000007',
    bookingId: 'b1000000-0000-4000-8000-000000000007',
    patientId: DEMO_IDS.shayan,
    publishedDaysAgo: 61,
    results: [
      { parameter: 'Total Cholesterol', testName: 'Lipid Profile', value: 208, unit: 'mg/dL', max: 200, refText: '< 200', flag: 'high' },
      { parameter: 'LDL Cholesterol', testName: 'Lipid Profile', value: 132, unit: 'mg/dL', max: 100, refText: '< 100', flag: 'high' },
      { parameter: 'HDL Cholesterol', testName: 'Lipid Profile', value: 48, unit: 'mg/dL', min: 40, refText: '> 40', flag: 'normal' },
      { parameter: 'Triglycerides', testName: 'Lipid Profile', value: 145, unit: 'mg/dL', max: 150, refText: '< 150', flag: 'normal' },
    ],
    ai: aiExplanation({
      summary:
        'This synthetic lipid profile shows total cholesterol and LDL cholesterol above the supplied reference limits, with HDL cholesterol and triglycerides reported within them. Lipid measurements are typically interpreted together with other cardiovascular risk information.',
      observations: [
        'Total cholesterol: 208 mg/dL (supplied reference: below 200 mg/dL).',
        'LDL cholesterol: 132 mg/dL (supplied reference: below 100 mg/dL).',
        'HDL cholesterol: 48 mg/dL (supplied reference: above 40 mg/dL).',
        'Triglycerides: 145 mg/dL (supplied reference: below 150 mg/dL).',
      ],
      outOfRange: [
        'Total cholesterol is above the supplied upper limit.',
        'LDL cholesterol is above the supplied upper limit.',
      ],
      questions: [
        'How do these lipid values relate to my overall cardiovascular risk?',
        'Would repeating this test after a confirmed fasting period be useful?',
      ],
    }),
  });

  await insertDemoReport(q, {
    id: 'c1000000-0000-4000-8000-000000000008',
    bookingId: 'b1000000-0000-4000-8000-000000000008',
    patientId: DEMO_IDS.shayan,
    publishedDaysAgo: 31,
    results: [
      { parameter: 'Haemoglobin', testName: 'Complete Blood Count (CBC)', value: 13.8, unit: 'g/dL', min: 13.0, max: 17.0, flag: 'normal' },
      { parameter: 'White Blood Cells', testName: 'Complete Blood Count (CBC)', value: 6.2, unit: '10^3/µL', min: 4.0, max: 11.0, flag: 'normal' },
      { parameter: 'Platelets', testName: 'Complete Blood Count (CBC)', value: 245, unit: '10^3/µL', min: 150, max: 450, flag: 'normal' },
    ],
    ai: aiExplanation({
      summary:
        'This synthetic CBC reports haemoglobin, white blood cell count and platelet count within the ranges supplied with the report. A CBC is a broad blood assessment and individual values should be interpreted by a clinician.',
      observations: [
        'Haemoglobin: 13.8 g/dL (supplied range 13.0–17.0 g/dL).',
        'White blood cells: 6.2 ×10³/µL (supplied range 4.0–11.0 ×10³/µL).',
        'Platelets: 245 ×10³/µL (supplied range 150–450 ×10³/µL).',
      ],
      outOfRange: [],
    }),
  });

  await insertDemoReport(q, {
    id: 'c1000000-0000-4000-8000-000000000012',
    bookingId: 'b1000000-0000-4000-8000-000000000012',
    patientId: DEMO_IDS.shayan,
    publishedDaysAgo: 10,
    results: [
      {
        parameter: 'HbA1c',
        testName: 'HbA1c (Glycated Haemoglobin)',
        value: 5.5,
        unit: '%',
        min: 4.0,
        max: 5.6,
        flag: 'normal',
        comment: 'Fictional demonstration value.',
      },
    ],
    ai: aiExplanation({
      summary:
        'The HbA1c in this synthetic report is 5.5%, within the supplied 4.0–5.6% reference range. HbA1c is an estimate of average blood glucose over roughly the previous two to three months.',
      observations: ['HbA1c: 5.5% (supplied reference range 4.0–5.6%).'],
      outOfRange: [],
    }),
  });

  await insertDemoReport(q, {
    id: 'c1000000-0000-4000-8000-000000000010',
    bookingId: 'b1000000-0000-4000-8000-000000000010',
    patientId: DEMO_IDS.ahmed,
    publishedDaysAgo: 63,
    results: [
      {
        parameter: 'HbA1c',
        testName: 'HbA1c (Glycated Haemoglobin)',
        value: 6.1,
        unit: '%',
        min: 4.0,
        max: 5.6,
        flag: 'high',
        comment: 'Fictional demonstration value.',
      },
    ],
    ai: aiExplanation({
      summary:
        'This synthetic report shows an HbA1c of 6.1%, above the supplied reference range of 4.0–5.6%. This explanation is provided for demonstration only.',
      observations: ['HbA1c: 6.1% (supplied reference range 4.0–5.6%).'],
      outOfRange: ['HbA1c is above the upper limit supplied with the report.'],
    }),
  });

  await insertDemoReport(q, {
    id: 'c1000000-0000-4000-8000-000000000011',
    bookingId: 'b1000000-0000-4000-8000-000000000011',
    patientId: DEMO_IDS.ayesha,
    publishedDaysAgo: 41,
    results: [
      { parameter: 'TSH', testName: 'Thyroid-Stimulating Hormone (TSH)', value: 2.4, unit: 'mIU/L', min: 0.4, max: 4.0, flag: 'normal' },
      { parameter: 'Haemoglobin', testName: 'Complete Blood Count (CBC)', value: 12.1, unit: 'g/dL', min: 12.0, max: 15.5, refText: '12.0 - 15.5 (female range)', flag: 'normal' },
    ],
    ai: aiExplanation({
      summary:
        'This synthetic report includes TSH and haemoglobin values within the ranges supplied with the report. Reference ranges can differ between laboratories and patient groups.',
      observations: [
        'TSH: 2.4 mIU/L (supplied range 0.4–4.0 mIU/L).',
        'Haemoglobin: 12.1 g/dL (supplied range 12.0–15.5 g/dL).',
      ],
      outOfRange: [],
    }),
  });

  const notifications = [
    {
      id: 'd1000000-0000-4000-8000-000000000001',
      type: 'report_published',
      title: 'Report published',
      message: 'Your HbA1c report is now available in My Reports.',
      entityType: 'report',
      entityId: 'c1000000-0000-4000-8000-000000000012',
      isRead: false,
      daysAgo: 10,
    },
    {
      id: 'd1000000-0000-4000-8000-000000000002',
      type: 'booking_approved',
      title: 'Booking approved',
      message: 'Your home collection request has been approved and scheduled.',
      entityType: 'booking',
      entityId: 'b1000000-0000-4000-8000-000000000002',
      isRead: false,
      daysAgo: 1,
    },
    {
      id: 'd1000000-0000-4000-8000-000000000003',
      type: 'booking_updated',
      title: 'Sample collected',
      message: 'Your sample has been collected and will be received at the laboratory shortly.',
      entityType: 'booking',
      entityId: 'b1000000-0000-4000-8000-000000000003',
      isRead: true,
      daysAgo: 0.5,
    },
    {
      id: 'd1000000-0000-4000-8000-000000000004',
      type: 'report_published',
      title: 'Lipid profile published',
      message: 'A new report is available with an approved AI-assisted explanation.',
      entityType: 'report',
      entityId: 'c1000000-0000-4000-8000-000000000007',
      isRead: true,
      daysAgo: 61,
    },
  ];

  for (const notification of notifications) {
    await q.query(
      `INSERT INTO notifications (id, user_id, type, title, message, entity_type, entity_id, is_read, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id) DO NOTHING`,
      [
        notification.id,
        DEMO_IDS.shayan,
        notification.type,
        notification.title,
        notification.message,
        notification.entityType,
        notification.entityId,
        notification.isRead,
        daysAgoIso(notification.daysAgo),
      ],
    );
  }

  const audits = [
    {
      action: 'booking.approved',
      entityType: 'booking',
      entityId: 'b1000000-0000-4000-8000-000000000002',
      metadata: { from: 'pending_review', to: 'approved' },
      daysAgo: 1,
    },
    {
      action: 'report.published',
      entityType: 'report',
      entityId: 'c1000000-0000-4000-8000-000000000012',
      metadata: { version: 1 },
      daysAgo: 10,
    },
    {
      action: 'test.updated',
      entityType: 'lab_test',
      entityId: 'HBA1C-005',
      metadata: { fields: ['preparation_instructions'] },
      daysAgo: 20,
    },
  ];

  for (const audit of audits) {
    const existing = await q.query<Row>(
      'SELECT id FROM audit_logs WHERE entity_id = $1 AND action = $2 LIMIT 1',
      [audit.entityId, audit.action],
    );
    if (existing[0]) continue;
    await q.query(
      `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, entity_type, entity_id, metadata, created_at)
       VALUES ($1,$2,'admin',$3,$4,$5,$6::jsonb,$7)`,
      [
        DEMO_IDS.admin,
        'admin@skylab.local',
        audit.action,
        audit.entityType,
        audit.entityId,
        JSON.stringify(audit.metadata),
        daysAgoIso(audit.daysAgo),
      ],
    );
  }
}

export async function seedAll(
  q: Queryable,
  options: { demo?: boolean; horizonDays?: number; forceDemo?: boolean } = {},
): Promise<void> {
  const requestedDemo = options.demo ?? env.nodeEnv !== 'production';
  // Supabase demo patients have no matching auth.users rows, so synthetic data
  // is opt-in there via `seed --demo`. Local PGlite always keeps it.
  const withDemo = requestedDemo && (!env.isSupabaseDb || Boolean(options.forceDemo));
  if (requestedDemo && env.isSupabaseDb && !options.forceDemo) {
    logger.warn(
      'seed',
      'Skipping synthetic demo data on Supabase; run `npm run db:seed -w server -- --demo` to add it explicitly.',
    );
  }
  await seedSettings(q);
  const testsByCode = await seedCatalog(q);
  await seedSlots(q, options.horizonDays);
  await seedAdmins(q, { demoAdmin: withDemo });
  if (withDemo) await seedDemoData(q, testsByCode);
  logger.info('seed', 'Database seed complete', { demoData: withDemo, tests: testsByCode.size });
}

/** Ensures a profile row exists for a authenticated identity. */
export async function ensureProfile(
  q: Queryable,
  identity: { id: string; email?: string | null; fullName?: string | null; avatarUrl?: string | null },
): Promise<Row> {
  const email = identity.email?.toLowerCase() || null;
  const isEnvAdmin = Boolean(email && env.adminEmails.includes(email));
  const fallbackName = email ? email.split('@')[0]!.replace(/[._-]+/g, ' ') : 'SkyLab User';

  const rows = await q.query<Row>(
    `INSERT INTO profiles (id, full_name, email, avatar_url, role, last_login_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (id) DO UPDATE SET
       full_name = CASE WHEN profiles.full_name = '' THEN EXCLUDED.full_name ELSE profiles.full_name END,
       email = COALESCE(profiles.email, EXCLUDED.email),
       avatar_url = COALESCE(EXCLUDED.avatar_url, profiles.avatar_url),
       role = CASE WHEN $5 = 'admin' THEN 'admin' ELSE profiles.role END,
       last_login_at = now()
     RETURNING *`,
    [
      identity.id,
      identity.fullName?.trim() || fallbackName,
      email,
      identity.avatarUrl ?? null,
      isEnvAdmin ? 'admin' : 'patient',
    ],
  );

  if (email) {
    const existingAdmin = await q.query<Row>(
      "SELECT id FROM profiles WHERE lower(email) = $1 AND role = 'admin' LIMIT 1",
      [email],
    );
    if (!existingAdmin[0] && env.adminEmails.includes(email)) {
      await q.query("UPDATE profiles SET role = 'admin' WHERE id = $1", [identity.id]);
      return (await q.query<Row>('SELECT * FROM profiles WHERE id = $1', [identity.id]))[0]!;
    }
  }
  return rows[0]!;
}

export { DISCLAIMER as SEED_DISCLAIMER };
