import type { Queryable } from '../db/adapter';
import { env } from '../config/env';

export interface SlotWindow {
  key: string;
  label: string;
  start: string;
  end: string;
  capacity: number;
}

export type PaymentMode = 'manual' | 'gateway';

export interface AppSettings {
  slotWindows: SlotWindow[];
  closedWeekdays: number[];
  bookingHorizonDays: number;
  allowPatientCancellation: boolean;
  supportEmail: string;
  supportPhone: string;
  supportHours: string;
  paymentMode: PaymentMode;
  paymentRequired: boolean;
  homeCollectionFee: number;
  easypaisaReceivingNumber: string;
  easypaisaAccountTitle: string;
}

const SETTINGS_KEY = 'general';

export const DEFAULT_SETTINGS: AppSettings = {
  slotWindows: [
    { key: 'morning', label: 'Morning', start: '08:00', end: '10:00', capacity: 6 },
    { key: 'midday', label: 'Midday', start: '10:00', end: '12:00', capacity: 6 },
    { key: 'afternoon', label: 'Afternoon', start: '12:00', end: '14:00', capacity: 6 },
  ],
  closedWeekdays: [7],
  bookingHorizonDays: 21,
  allowPatientCancellation: true,
  supportEmail: 'support@skylab.example',
  supportPhone: '+92 300 0000000',
  supportHours: 'Monday to Saturday, 8:00 AM – 6:00 PM (PKT)',
  paymentMode: env.paymentMode,
  paymentRequired: env.paymentRequired,
  homeCollectionFee: env.homeCollectionFee,
  easypaisaReceivingNumber: env.easypaisaReceivingNumber,
  easypaisaAccountTitle: env.easypaisaAccountTitle,
};

export async function getSettings(q: Queryable): Promise<AppSettings> {
  const rows = await q.query<{ value: Partial<AppSettings> }>(
    'SELECT value FROM app_settings WHERE key = $1',
    [SETTINGS_KEY],
  );
  return { ...DEFAULT_SETTINGS, ...(rows[0]?.value ?? {}) };
}

export async function saveSettings(q: Queryable, settings: AppSettings): Promise<AppSettings> {
  await q.query(
    `INSERT INTO app_settings (key, value) VALUES ($1, $2::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [SETTINGS_KEY, JSON.stringify(settings)],
  );
  return settings;
}
