import crypto from 'node:crypto';
import { getDb } from '../db/adapter';
import { badRequest, conflict, notFound, serviceUnavailable } from '../lib/errors';
import { validateReportFile } from '../lib/files';
import {
  getReport,
  getReportDetail,
  getResultItems,
  insertReport,
  listAdminReports,
  listPatientReports,
  nextReportVersion,
  replaceResultItems,
  supersedePreviousReports,
  updateReportFields,
} from '../repositories/reports.repo';
import { getBookingDetail } from '../repositories/bookings.repo';
import { createNotification } from '../repositories/notifications.repo';
import { writeAudit } from '../repositories/audit.repo';
import { getStorage } from './storage.service';
import { generateExplanation, type AiExplanation } from './ai.service';
import type { AuthUser } from '../types/express';

type ResultInput = {
  parameterName: string;
  testName?: string;
  valueNumeric?: number | '' | null;
  valueText?: string;
  unit?: string;
  referenceMin?: number | '' | null;
  referenceMax?: number | '' | null;
  referenceText?: string;
  comment?: string;
};

function numberOrNull(value: number | '' | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function computeFlag(
  value: number | null,
  min: number | null,
  max: number | null,
): 'low' | 'normal' | 'high' | 'unknown' {
  if (value === null) return 'unknown';
  if (min !== null && value < min) return 'low';
  if (max !== null && value > max) return 'high';
  if (min !== null || max !== null) return 'normal';
  return 'unknown';
}

function patientSafeReport(report: Record<string, any>): Record<string, any> {
  const safe = { ...report };
  delete safe.storage_path;
  delete safe.uploaded_by;
  delete safe.reviewed_by;
  return safe;
}

export async function uploadReport(
  admin: AuthUser,
  bookingId: string,
  file: Express.Multer.File,
) {
  const validated = validateReportFile(file);
  const bookings = await getBookingDetail(getDb(), bookingId);
  if (!bookings) throw notFound('Booking not found.');
  if (['cancelled', 'rejected'].includes(bookings.status)) {
    throw conflict('A report cannot be attached to a cancelled or rejected booking.');
  }

  const existingDraft = (bookings.reports as Array<Record<string, any>>).find(
    (report) => !['published', 'superseded'].includes(report.status),
  );
  if (existingDraft) {
    throw conflict('A draft report already exists for this booking. Publish or continue editing it first.');
  }

  const version = await nextReportVersion(getDb(), bookingId);
  const key = `${bookings.patient_id}/${bookingId}/v${version}/${crypto.randomUUID()}-${validated.safeName}`;
  try {
    await getStorage().put(key, file.buffer, validated.mime);
  } catch (error) {
    throw serviceUnavailable('The report file could not be stored. Please try again.', 'STORAGE_ERROR');
  }

  const report = await insertReport(getDb(), {
    booking_id: bookingId,
    patient_id: bookings.patient_id,
    version,
    storage_path: key,
    file_name: validated.safeName,
    file_type: validated.mime,
    file_size: file.size,
    uploaded_by: admin.id,
  });
  await writeAudit(getDb(), admin, 'report.uploaded', 'report', report.id, {
    bookingId,
    version,
    fileType: validated.mime,
  });
  return getReportDetail(getDb(), report.id);
}

export async function listMyReports(
  actor: AuthUser,
  filters: { search?: string; category?: string; dateFrom?: string; dateTo?: string; limit: number; offset: number },
) {
  return listPatientReports(getDb(), actor.id, filters);
}

export async function getReportForActor(actor: AuthUser, id: string) {
  const report = await getReportDetail(getDb(), id);
  if (!report) throw notFound('Report not found.');
  if (actor.role === 'admin') return report;
  if (report.patient_id !== actor.id || report.status !== 'published') {
    throw notFound('Report not found.');
  }
  return patientSafeReport(report);
}

export async function downloadReport(actor: AuthUser, id: string) {
  const report = await getReport(getDb(), id);
  if (!report) throw notFound('Report not found.');
  if (actor.role !== 'admin') {
    if (report.patient_id !== actor.id || report.status !== 'published') {
      throw notFound('Report not found.');
    }
  }
  const url = await getStorage().signedUrl(report.storage_path, 300);
  return {
    url,
    expiresIn: 300,
    file_name: report.file_name,
    file_type: report.file_type,
  };
}

export async function updateReportResults(
  admin: AuthUser,
  id: string,
  items: ResultInput[],
) {
  const report = await getReport(getDb(), id);
  if (!report) throw notFound('Report not found.');
  if (['published', 'superseded'].includes(report.status)) {
    throw conflict('Published reports cannot be edited. Upload a new report version instead.');
  }

  const mapped = items.map((item, index) => {
    const value = numberOrNull(item.valueNumeric);
    const min = numberOrNull(item.referenceMin);
    const max = numberOrNull(item.referenceMax);
    return {
      parameter_name: item.parameterName.trim(),
      test_name: item.testName?.trim() || null,
      value_numeric: value,
      value_text: item.valueText?.trim() || null,
      unit: item.unit?.trim() || null,
      reference_min: min,
      reference_max: max,
      reference_text: item.referenceText?.trim() || null,
      flag: computeFlag(value, min, max),
      comment: item.comment?.trim() || null,
      sort_order: index,
    };
  });

  await replaceResultItems(getDb(), id, mapped);
  await updateReportFields(getDb(), id, {
    status: report.ai_draft ? 'ai_review_pending' : 'processing_review',
  });
  await writeAudit(getDb(), admin, 'report.results_updated', 'report', id, {
    itemCount: mapped.length,
  });
  return getReportDetail(getDb(), id);
}

export async function generateAiDraft(admin: AuthUser, id: string) {
  const report = await getReportDetail(getDb(), id);
  if (!report) throw notFound('Report not found.');
  if (['published', 'superseded'].includes(report.status)) {
    throw conflict('Published reports cannot be regenerated. Upload a new version instead.');
  }
  const results = await getResultItems(getDb(), id);
  if (!results.length) {
    throw badRequest('Enter structured result values before generating an AI explanation.');
  }
  const testNames = await getDb().query<{ test_name: string }>(
    'SELECT DISTINCT test_name FROM booking_tests WHERE booking_id = $1',
    [report.booking_id],
  );

  const explanation = await generateExplanation({
    tests: testNames.map((row) => row.test_name),
    results: results.map((result) => ({
      test_name: result.test_name ?? 'Laboratory test',
      parameter_name: result.parameter_name,
      value:
        result.value_numeric !== null && result.value_numeric !== undefined
          ? String(result.value_numeric)
          : String(result.value_text ?? ''),
      unit: result.unit,
      reference_range:
        result.reference_text ??
        (result.reference_min !== null || result.reference_max !== null
          ? `${result.reference_min ?? ''} – ${result.reference_max ?? ''}`.trim()
          : null),
      flag: result.flag,
      comment: result.comment,
    })),
  });

  await updateReportFields(getDb(), id, {
    ai_draft: explanation,
    ai_provider: process.env.AI_PROVIDER || 'openai-compatible',
    ai_model: process.env.AI_MODEL ?? null,
    ai_generated_at: new Date().toISOString(),
    status: 'ai_review_pending',
  });
  await writeAudit(getDb(), admin, 'report.ai_generated', 'report', id, {});
  return getReportDetail(getDb(), id);
}

export async function saveAiDraft(admin: AuthUser, id: string, draft: AiExplanation) {
  const report = await getReport(getDb(), id);
  if (!report) throw notFound('Report not found.');
  if (['published', 'superseded'].includes(report.status)) {
    throw conflict('Published reports cannot be edited.');
  }
  await updateReportFields(getDb(), id, { ai_draft: draft, status: 'ai_review_pending' });
  await writeAudit(getDb(), admin, 'report.ai_draft_edited', 'report', id, {});
  return getReportDetail(getDb(), id);
}

export async function approveAiDraft(
  admin: AuthUser,
  id: string,
  draft?: AiExplanation,
) {
  const report = await getReport(getDb(), id);
  if (!report) throw notFound('Report not found.');
  if (['published', 'superseded'].includes(report.status)) {
    throw conflict('Published reports cannot be edited.');
  }
  const approved = draft ?? (report.ai_draft as AiExplanation | null);
  if (!approved) throw badRequest('Generate or write an AI explanation before approving it.');

  await updateReportFields(getDb(), id, {
    ai_approved: approved,
    ai_draft: draft ?? report.ai_draft,
    reviewed_by: admin.id,
    status: 'awaiting_admin_publication',
  });
  await writeAudit(getDb(), admin, 'report.ai_approved', 'report', id, {});
  return getReportDetail(getDb(), id);
}

export async function publishReport(admin: AuthUser, id: string) {
  return getDb().transaction(async (q) => {
    const report = await getReport(q, id);
    if (!report) throw notFound('Report not found.');
    if (report.status === 'published') throw conflict('This report is already published.');
    if (report.status === 'superseded') throw conflict('This report version has been superseded.');
    if (['cancelled', 'rejected'].includes(report.booking_status)) {
      throw conflict('A report cannot be published for a cancelled or rejected booking.');
    }

    await supersedePreviousReports(q, report.booking_id, id);
    await updateReportFields(q, id, {
      status: 'published',
      published_at: new Date().toISOString(),
      reviewed_by: admin.id,
    });

    if (!['completed', 'report_ready'].includes(report.booking_status)) {
      await q.query(
        "UPDATE bookings SET status = 'report_ready' WHERE id = $1 AND status NOT IN ('cancelled','rejected','completed')",
        [report.booking_id],
      );
      await q.query(
        `INSERT INTO booking_status_history (booking_id, from_status, to_status, actor_id, actor_role, note)
         VALUES ($1,$2,'report_ready',$3,'admin','Report published.')`,
        [report.booking_id, report.booking_status, admin.id],
      );
    }

    await createNotification(q, {
      userId: report.patient_id,
      type: 'report_published',
      title: 'New report published',
      message: 'A laboratory report is now available in My Reports. Review the approved explanation and download your file.',
      entityType: 'report',
      entityId: id,
    });
    await writeAudit(q, admin, 'report.published', 'report', id, {
      bookingId: report.booking_id,
      version: report.version,
    });
    return (await getReportDetail(q, id))!;
  });
}

export async function listReportsForAdmin(filters: {
  status?: string;
  search?: string;
  limit: number;
  offset: number;
}) {
  return listAdminReports(getDb(), filters);
}

export async function getAdminReport(id: string) {
  const report = await getReportDetail(getDb(), id);
  if (!report) throw notFound('Report not found.');
  return report;
}

export async function reportsForBooking(actor: AuthUser, bookingId: string) {
  const booking = await getBookingDetail(getDb(), bookingId);
  if (!booking) throw notFound('Booking not found.');
  if (actor.role !== 'admin' && booking.patient_id !== actor.id) throw notFound('Booking not found.');
  return booking.reports;
}
