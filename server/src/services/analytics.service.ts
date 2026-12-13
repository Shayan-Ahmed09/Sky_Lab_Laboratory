import { getDb } from '../db/adapter';
import type { Row } from '../db/adapter';
import type { AuthUser } from '../types/express';
import {
  adminCharts,
  adminOverview,
  adminTestOptions,
  patientDashboardCounts,
  patientPublishedResults,
  reportStatusCounts,
} from '../repositories/analytics.repo';

export type ResultPoint = {
  date: string;
  value: number;
  referenceMin: number | null;
  referenceMax: number | null;
  referenceText: string | null;
  flag: string;
  reportId: string;
  reportDate: string | null;
};

export type ResultSeries = {
  key: string;
  parameter: string;
  unit: string | null;
  testName: string | null;
  points: ResultPoint[];
  referenceMin: number | null;
  referenceMax: number | null;
  referenceText: string | null;
  latestFlag: string;
  latestValue: number;
  latestDate: string;
};

function seriesKey(parameter: string, unit: string | null): string {
  return `${parameter.toLowerCase().replace(/[^a-z0-9]+/g, '-')}__${(unit ?? 'none')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')}`;
}

export async function getPatientAnalytics(actor: AuthUser) {
  const db = getDb();
  const [counts, rawResults] = await Promise.all([
    patientDashboardCounts(db, actor.id),
    patientPublishedResults(db, actor.id),
  ]);

  const groups = new Map<string, { rows: Row[]; key: string }>();
  for (const row of rawResults) {
    if (row.value_numeric === null || row.value_numeric === undefined) continue;
    const key = seriesKey(row.parameter_name, row.unit ?? null);
    const current = groups.get(key) ?? { rows: [], key };
    current.rows.push(row);
    groups.set(key, current);
  }

  const series: ResultSeries[] = [];
  for (const group of groups.values()) {
    const rows = group.rows.slice(-50);
    const first = rows[0]!;
    const latest = rows[rows.length - 1]!;
    const withRange = [...rows].reverse().find((row) => row.reference_min !== null || row.reference_max !== null);
    series.push({
      key: group.key,
      parameter: first.parameter_name,
      unit: first.unit ?? null,
      testName: first.test_name ?? null,
      points: rows.map((row) => ({
        date: row.result_date,
        value: Number(row.value_numeric),
        referenceMin: row.reference_min !== null ? Number(row.reference_min) : null,
        referenceMax: row.reference_max !== null ? Number(row.reference_max) : null,
        referenceText: row.reference_text ?? null,
        flag: row.flag,
        reportId: row.report_id,
        reportDate: row.published_at ?? null,
      })),
      referenceMin: withRange?.reference_min != null ? Number(withRange.reference_min) : null,
      referenceMax: withRange?.reference_max != null ? Number(withRange.reference_max) : null,
      referenceText: withRange?.reference_text ?? null,
      latestFlag: latest.flag,
      latestValue: Number(latest.value_numeric),
      latestDate: latest.result_date,
    });
  }
  series.sort((a, b) => b.points.length - a.points.length);

  return {
    counts,
    series,
    recent_results: rawResults.slice(-24).reverse().map((row) => ({
      id: row.id,
      parameter: row.parameter_name,
      test_name: row.test_name,
      value: row.value_numeric !== null ? Number(row.value_numeric) : row.value_text,
      unit: row.unit,
      reference_text: row.reference_text,
      flag: row.flag,
      date: row.result_date,
      report_id: row.report_id,
    })),
    disclaimer:
      'These charts are generated from structured values entered by the laboratory. They are for personal record review only and are not a substitute for clinical evaluation. Reference ranges can vary between laboratories and clinical contexts.',
  };
}

export async function getAdminAnalytics() {
  const db = getDb();
  const [overview, charts, testOptions, reportStatus] = await Promise.all([
    adminOverview(db),
    adminCharts(db),
    adminTestOptions(db),
    reportStatusCounts(db),
  ]);
  return { overview, charts, test_options: testOptions, report_status: reportStatus };
}
