import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  CalendarPlus,
  Check,
  Clock3,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
  Wand2,
} from 'lucide-react';
import { api } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Field';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ui/Feedback';
import { cn, formatLongDate, formatWindow } from '@/lib/utils';
import type { Slot } from '@/types';

function iso(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date: string, days: number) {
  const next = new Date(`${date}T00:00:00`);
  next.setDate(next.getDate() + days);
  return iso(next);
}

type SlotEdit = { slot: Slot; label: string; capacity: string; isEnabled: boolean };

export default function AdminSchedulePage() {
  const today = iso(new Date());
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 13));
  const [generateOpen, setGenerateOpen] = useState(false);
  const [genFrom, setGenFrom] = useState(today);
  const [genTo, setGenTo] = useState(addDays(today, 13));
  const [addDate, setAddDate] = useState<string | null>(null);
  const [newSlot, setNewSlot] = useState({ start: '08:00', end: '10:00', label: 'Morning collection', capacity: '6' });
  const [edit, setEdit] = useState<SlotEdit | null>(null);
  const toast = useToast();
  const queryClient = useQueryClient();

  const slotsQuery = useQuery({
    queryKey: ['admin', 'slots', { from, to }],
    queryFn: () => api.admin.slots.list(from, to),
  });
  const settingsQuery = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.admin.settings() });
  const settings = settingsQuery.data?.settings;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'slots'] });
    void queryClient.invalidateQueries({ queryKey: ['availability'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
  };

  const slots = slotsQuery.data?.slots ?? [];
  const grouped = useMemo(() => {
    const map = new Map<string, Slot[]>();
    for (const slot of slots) {
      map.set(slot.slot_date, [...(map.get(slot.slot_date) ?? []), slot]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [slots]);

  const totalCapacity = slots.reduce((sum, slot) => sum + Number(slot.capacity), 0);
  const totalBooked = slots.reduce((sum, slot) => sum + Number(slot.booked), 0);

  const generate = useMutation({
    mutationFn: () => api.admin.slots.generate(genFrom, genTo),
    onSuccess: (result) => {
      toast.success('Schedule generated', `${result.created} window${result.created === 1 ? '' : 's'} created, ${result.updated} updated.`);
      setGenerateOpen(false);
      setFrom(genFrom);
      setTo(genTo);
      invalidate();
    },
    onError: (error) => toast.error('Could not generate schedule', error instanceof Error ? error.message : undefined),
  });

  const createSlot = useMutation({
    mutationFn: () =>
      api.admin.slots.create({
        slotDate: addDate!,
        startTime: newSlot.start,
        endTime: newSlot.end,
        label: newSlot.label.trim(),
        capacity: Number(newSlot.capacity),
        isEnabled: true,
      }),
    onSuccess: () => {
      toast.success('Collection window created');
      setAddDate(null);
      invalidate();
    },
    onError: (error) => toast.error('Could not create window', error instanceof Error ? error.message : undefined),
  });

  const updateSlot = useMutation({
    mutationFn: () =>
      api.admin.slots.update(edit!.slot.id, {
        label: edit!.label.trim(),
        capacity: Number(edit!.capacity),
        isEnabled: edit!.isEnabled,
      }),
    onSuccess: () => {
      toast.success('Collection window updated');
      setEdit(null);
      invalidate();
    },
    onError: (error) => toast.error('Could not update window', error instanceof Error ? error.message : undefined),
  });

  const removeSlot = useMutation({
    mutationFn: (id: string) => api.admin.slots.remove(id),
    onSuccess: () => {
      toast.success('Collection window deleted');
      invalidate();
    },
    onError: (error) => toast.error('Could not delete window', error instanceof Error ? error.message : undefined),
  });

  const toggleDate = useMutation({
    mutationFn: ({ date, enabled }: { date: string; enabled: boolean }) => api.admin.slots.toggleDate(date, enabled),
    onSuccess: (result, variables) => {
      toast.success(variables.enabled ? 'Day opened for bookings' : 'Day closed', `${result.updated} window${result.updated === 1 ? '' : 's'} updated.`);
      invalidate();
    },
    onError: (error) => toast.error('Could not update day', error instanceof Error ? error.message : undefined),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-600">Schedule</p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] text-navy-950">Collection windows</h1>
          <p className="mt-1.5 text-[13px] text-navy-500">
            Publish availability, adjust capacity and close days. Slots are enforced transactionally at booking time.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setGenerateOpen(true)} leftIcon={<Wand2 className="h-4 w-4" />}>
            Generate
          </Button>
          <Button onClick={() => { setAddDate(from); setNewSlot({ start: '08:00', end: '10:00', label: 'Morning collection', capacity: '6' }); }} leftIcon={<Plus className="h-4 w-4" />}>
            Add window
          </Button>
        </div>
      </div>

      <div className="surface flex flex-wrap items-end gap-3 p-4">
        <div>
          <p className="label">From</p>
          <input type="date" value={from} min={today} onChange={(event) => setFrom(event.target.value)} className="input h-9 text-[12px]" aria-label="From date" />
        </div>
        <div>
          <p className="label">To</p>
          <input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} className="input h-9 text-[12px]" aria-label="To date" />
        </div>
        <div className="flex flex-wrap gap-1.5 pb-0.5">
          <QuickRange label="7 days" onClick={() => { setFrom(today); setTo(addDays(today, 6)); }} />
          <QuickRange label="14 days" onClick={() => { setFrom(today); setTo(addDays(today, 13)); }} />
          <QuickRange label="30 days" onClick={() => { setFrom(today); setTo(addDays(today, 29)); }} />
        </div>
        <div className="ml-auto flex items-center gap-4 text-[10.5px] text-navy-400">
          <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {grouped.length} day{grouped.length === 1 ? '' : 's'}</span>
          <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" /> {totalBooked} / {totalCapacity} places booked</span>
        </div>
      </div>

      {settings && (
        <div className="flex flex-wrap items-start gap-2.5 rounded-xl border border-brand-100 bg-brand-50/50 px-4 py-3 text-[11px] leading-relaxed text-brand-900">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
          <span>
            <strong className="font-semibold">Default daily windows:</strong>{' '}
            {settings.slotWindows.map((window) => `${window.label} (${window.start}–${window.end}, ${window.capacity} places)`).join(' · ')}.
            Generate creates these windows for open days; weekends/holidays marked closed in settings are skipped.
          </span>
        </div>
      )}

      {slotsQuery.isError ? (
        <ErrorState title="Schedule could not be loaded" message={(slotsQuery.error as Error)?.message} onRetry={() => void slotsQuery.refetch()} />
      ) : slotsQuery.isLoading ? (
        <div className="surface overflow-hidden">
          <SkeletonList count={3} itemClassName="h-36 rounded-2xl" label="Loading the collection schedule…" />
        </div>
      ) : grouped.length === 0 ? (
        <div className="surface">
          <EmptyState
            icon={<CalendarDays className="h-6 w-6" />}
            title="No collection windows in this range"
            description="Generate the standard schedule for this date range, or add a window manually."
            action={<Button onClick={() => setGenerateOpen(true)} leftIcon={<Wand2 className="h-4 w-4" />}>Generate schedule</Button>}
          />
        </div>
      ) : (
        <div className="space-y-3">
          {grouped.map(([date, daySlots]) => {
            const allEnabled = daySlots.every((slot) => slot.is_enabled);
            const anyEnabled = daySlots.some((slot) => slot.is_enabled);
            const dayBooked = daySlots.reduce((sum, slot) => sum + Number(slot.booked), 0);
            return (
              <div key={date} className={cn('surface overflow-hidden', !anyEnabled && 'opacity-75')}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-100 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className={cn('flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl', anyEnabled ? 'bg-brand-50 text-brand-700' : 'bg-navy-100 text-navy-400')}>
                      <span className="text-[8.5px] font-bold uppercase tracking-wider">{new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                      <span className="font-display text-base font-extrabold leading-none">{new Date(`${date}T00:00:00`).getDate()}</span>
                    </div>
                    <div>
                      <p className="text-[12.5px] font-semibold text-navy-900">{formatLongDate(date)}</p>
                      <p className="text-[10px] text-navy-400">
                        {daySlots.length} window{daySlots.length === 1 ? '' : 's'} · {dayBooked} booking{dayBooked === 1 ? '' : 's'} ·{' '}
                        <span className={cn('font-semibold', anyEnabled ? 'text-emerald-600' : 'text-navy-400')}>{anyEnabled ? 'Open' : 'Closed'}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleDate.mutate({ date, enabled: !allEnabled })}
                      className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[10.5px] font-semibold transition', allEnabled ? 'border-navy-200 bg-surface text-navy-600 hover:bg-navy-50' : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100')}
                    >
                      {allEnabled ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      {allEnabled ? 'Close day' : 'Open day'}
                    </button>
                    <button type="button" onClick={() => { setAddDate(date); setNewSlot({ start: '08:00', end: '10:00', label: 'Morning collection', capacity: '6' }); }} className="inline-flex h-8 items-center gap-1 rounded-lg border border-navy-200 bg-surface px-2.5 text-[10.5px] font-semibold text-navy-600 transition hover:bg-navy-50">
                      <Plus className="h-3 w-3" /> Window
                    </button>
                  </div>
                </div>

                <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
                  {daySlots.map((slot) => {
                    const fill = slot.capacity > 0 ? Math.round((slot.booked / slot.capacity) * 100) : 0;
                    return (
                      <div key={slot.id} className={cn('rounded-xl border p-3', slot.is_enabled ? 'border-navy-100 bg-panel' : 'border-dashed border-navy-200 bg-navy-50/50')}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[12px] font-semibold text-navy-900">{slot.label}</p>
                            <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-navy-400">
                              <Clock3 className="h-2.5 w-2.5" /> {formatWindow(slot.start_time, slot.end_time)}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button type="button" onClick={() => setEdit({ slot, label: slot.label, capacity: String(slot.capacity), isEnabled: slot.is_enabled })} className="rounded-md p-1 text-navy-400 transition hover:bg-navy-100 hover:text-navy-800" aria-label="Edit window">
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button type="button" onClick={() => removeSlot.mutate(slot.id)} disabled={removeSlot.isPending} className="rounded-md p-1 text-navy-300 transition hover:bg-rose-50 hover:text-rose-600" aria-label="Delete window">
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                        <div className="mt-2.5 flex items-center justify-between text-[10px]">
                          <span className={cn('font-semibold', slot.available === 0 ? 'text-rose-600' : slot.available <= 2 ? 'text-amber-600' : 'text-emerald-600')}>
                            {slot.available} of {slot.capacity} available
                          </span>
                          {!slot.is_enabled && <span className="rounded-full bg-navy-100 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-navy-500">Disabled</span>}
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-navy-100">
                          <div className={cn('h-full rounded-full', fill >= 100 ? 'bg-rose-400' : fill >= 70 ? 'bg-amber-400' : 'bg-brand-400')} style={{ width: `${Math.min(fill, 100)}%` }} />
                        </div>
                        <p className="mt-1 text-[9px] text-navy-300">{slot.booked} booked · {Math.max(0, slot.capacity - slot.booked)} remaining</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Generate */}
      <Modal
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        title="Generate collection schedule"
        description="Creates the default windows for each open day in the selected range. Existing windows are preserved."
        footer={
          <>
            <Button variant="outline" onClick={() => setGenerateOpen(false)}>Cancel</Button>
            <Button variant="secondary" loading={generate.isPending} loadingText="Generating schedule…" onClick={() => generate.mutate()} leftIcon={<RefreshCw className="h-4 w-4" />}>
              Generate schedule
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="From" type="date" min={today} value={genFrom} onChange={(event) => setGenFrom(event.target.value)} />
            <Input label="To" type="date" min={genFrom} value={genTo} onChange={(event) => setGenTo(event.target.value)} />
          </div>
          {settings && (
            <div className="rounded-xl border border-navy-100 bg-panel p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-navy-400">Windows that will be created</p>
              <div className="mt-2 space-y-1.5">
                {settings.slotWindows.map((window) => (
                  <div key={window.key} className="flex items-center justify-between text-[11.5px]">
                    <span className="font-medium text-navy-700">{window.label}</span>
                    <span className="text-navy-400">{window.start}–{window.end} · {window.capacity} places</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <p className="rounded-lg bg-navy-50 px-3 py-2 text-[10.5px] leading-relaxed text-navy-500">
            Existing windows are never overwritten or deleted, so capacity changes made manually are preserved.
          </p>
        </div>
      </Modal>

      {/* Add window */}
      <Modal
        open={Boolean(addDate)}
        onClose={() => setAddDate(null)}
        title="Add collection window"
        description={addDate ? formatLongDate(addDate) : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setAddDate(null)}>Cancel</Button>
            <Button variant="secondary" loading={createSlot.isPending} loadingText="Creating window…" onClick={() => createSlot.mutate()} leftIcon={<CalendarPlus className="h-4 w-4" />}>
              Create window
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Start time" type="time" value={newSlot.start} onChange={(event) => setNewSlot({ ...newSlot, start: event.target.value })} />
            <Input label="End time" type="time" value={newSlot.end} onChange={(event) => setNewSlot({ ...newSlot, end: event.target.value })} />
          </div>
          <Input label="Label" value={newSlot.label} maxLength={60} onChange={(event) => setNewSlot({ ...newSlot, label: event.target.value })} placeholder="e.g. Morning collection" />
          <Input label="Capacity (places)" type="number" min={1} max={200} value={newSlot.capacity} onChange={(event) => setNewSlot({ ...newSlot, capacity: event.target.value })} hint="Maximum bookings accepted in this window." />
        </div>
      </Modal>

      {/* Edit window */}
      <Modal
        open={Boolean(edit)}
        onClose={() => setEdit(null)}
        title="Edit collection window"
        description={edit ? `${formatLongDate(edit.slot.slot_date)} · ${edit.slot.start_time}–${edit.slot.end_time}` : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
            <Button variant="secondary" loading={updateSlot.isPending} loadingText="Saving changes…" onClick={() => updateSlot.mutate()} leftIcon={<Check className="h-4 w-4" />}>
              Save changes
            </Button>
          </>
        }
      >
        {edit && (
          <div className="space-y-4">
            <Input label="Label" value={edit.label} maxLength={60} onChange={(event) => setEdit({ ...edit, label: event.target.value })} />
            <Input label="Capacity" type="number" min={1} max={200} value={edit.capacity} onChange={(event) => setEdit({ ...edit, capacity: event.target.value })} hint={`${edit.slot.booked} booking(s) already in this window.`} />
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-navy-200 bg-panel px-3 py-2.5">
              <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={edit.isEnabled} onChange={(event) => setEdit({ ...edit, isEnabled: event.target.checked })} />
              <span className="text-[12px] font-medium text-navy-700">Enabled for new bookings</span>
            </label>
          </div>
        )}
      </Modal>
    </div>
  );
}

function QuickRange({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="h-9 rounded-lg border border-navy-200 bg-surface px-2.5 text-[10.5px] font-semibold text-navy-500 transition hover:border-brand-200 hover:bg-brand-50/50 hover:text-brand-700">
      {label}
    </button>
  );
}
