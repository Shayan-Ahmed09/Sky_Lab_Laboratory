import { describe, expect, it } from 'vitest';
import {
  ageFromDob,
  formatCurrency,
  formatDate,
  formatFileSize,
  formatTime,
  formatWindow,
  initials,
  reportTone,
  titleCase,
  bookingTone,
} from './utils';

describe('formatting helpers', () => {
  it('formats times and collection windows in 12-hour PKT style', () => {
    expect(formatTime('08:00')).toBe('8:00 AM');
    expect(formatTime('13:30')).toBe('1:30 PM');
    expect(formatTime('00:15')).toBe('12:15 AM');
    expect(formatWindow('10:00', '12:00')).toBe('10:00 AM – 12:00 PM');
    expect(formatWindow(null, '12:00')).toBe('—');
  });

  it('formats currency and handles missing prices', () => {
    expect(formatCurrency(1200)).toBe('Rs 1,200');
    expect(formatCurrency(0)).toBe('Rs 0');
    expect(formatCurrency(null)).toBe('Price on request');
  });

  it('formats file sizes for report uploads', () => {
    expect(formatFileSize(900)).toBe('900 B');
    expect(formatFileSize(2048)).toBe('2 KB');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2.0 MB');
    expect(formatFileSize(0)).toBe('—');
  });

  it('treats date-only values as local calendar dates', () => {
    expect(formatDate('2026-12-11')).toBe('11 Dec 2026');
    expect(formatDate('not-a-date')).toBe('—');
    expect(formatDate(null)).toBe('—');
  });

  it('derives initials and display names safely', () => {
    expect(initials('Shayan Khan')).toBe('SK');
    expect(initials(null)).toBe('SL');
    expect(titleCase('report_ready')).toBe('Report Ready');
  });

  it('computes age from a date of birth', () => {
    const tenYearsAgo = new Date();
    tenYearsAgo.setFullYear(tenYearsAgo.getFullYear() - 10);
    const dob = tenYearsAgo.toISOString().slice(0, 10);
    expect(ageFromDob(dob)).toBe(10);
    expect(ageFromDob(null)).toBeNull();
    expect(ageFromDob('2999-01-01')).toBeNull();
  });
});

describe('status tone metadata', () => {
  it('maps every patient-facing booking status to readable metadata', () => {
    expect(bookingTone('pending_review').label).toBe('Pending review');
    expect(bookingTone('collector_assigned').label).toBe('Collector assigned');
    expect(bookingTone('report_ready').label).toBe('Report ready');
    expect(bookingTone('cancelled').label).toBe('Cancelled');
  });

  it('maps report statuses, including superseded versions', () => {
    expect(reportTone('published').label).toBe('Published');
    expect(reportTone('ai_review_pending').label).toBe('AI draft pending');
    expect(reportTone('superseded').label).toBe('Superseded');
    expect(reportTone('unknown-status').label).toBeTruthy();
  });
});
