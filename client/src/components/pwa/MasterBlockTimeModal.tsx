import { useEffect, useMemo, useState } from 'react';
import styles from './MasterBlockTimeModal.module.css';
import { createMasterTimeBlock } from '../../api/masterAuthApi';

interface MasterBlockTimeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (affectedBookings: number) => void;
  /** Prefill date (local calendar day). */
  selectedDate?: Date;
}

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Local wall-clock for the API (no Z) so the server converts with shop timezone. */
function toLocalApiDateTime(value: string): string {
  return value.length === 16 ? `${value}:00` : value;
}

function roundUpToNextHalfHour(date: Date): Date {
  const d = new Date(date);
  d.setSeconds(0, 0);
  const minutes = d.getMinutes();
  if (minutes === 0 || minutes === 30) return d;
  if (minutes < 30) {
    d.setMinutes(30);
  } else {
    d.setHours(d.getHours() + 1, 0, 0, 0);
  }
  return d;
}

const PRESETS = [
  { label: 'Rest of today', kind: 'restOfDay' as const },
  { label: '1 hour', kind: 'hours' as const, hours: 1 },
  { label: '2 hours', kind: 'hours' as const, hours: 2 },
  { label: '3 hours', kind: 'hours' as const, hours: 3 },
];

const MasterBlockTimeModal: React.FC<MasterBlockTimeModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  selectedDate,
}) => {
  const [startLocal, setStartLocal] = useState('');
  const [endLocal, setEndLocal] = useState('');
  const [reason, setReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setReason('');
    const base = selectedDate ? new Date(selectedDate) : new Date();
    const now = new Date();
    const isSameDay =
      base.getFullYear() === now.getFullYear() &&
      base.getMonth() === now.getMonth() &&
      base.getDate() === now.getDate();

    const start = isSameDay
      ? roundUpToNextHalfHour(now)
      : new Date(base.getFullYear(), base.getMonth(), base.getDate(), 12, 0, 0, 0);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    setStartLocal(toLocalInputValue(start));
    setEndLocal(toLocalInputValue(end));
  }, [isOpen, selectedDate]);

  const durationLabel = useMemo(() => {
    if (!startLocal || !endLocal) return '';
    const start = new Date(startLocal);
    const end = new Date(endLocal);
    const mins = Math.round((end.getTime() - start.getTime()) / 60000);
    if (mins <= 0) return '';
    if (mins < 60) return `${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }, [startLocal, endLocal]);

  if (!isOpen) return null;

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
    const start = startLocal ? new Date(startLocal) : roundUpToNextHalfHour(new Date());
    setStartLocal(toLocalInputValue(start));
    if (preset.kind === 'restOfDay') {
      const end = new Date(start);
      end.setHours(23, 59, 0, 0);
      setEndLocal(toLocalInputValue(end));
      return;
    }
    const end = new Date(start.getTime() + preset.hours * 60 * 60 * 1000);
    setEndLocal(toLocalInputValue(end));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const start = new Date(startLocal);
    const end = new Date(endLocal);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      setError('Pick a valid time range');
      return;
    }
    if (end <= start) {
      setError('End time must be after start');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const result = await createMasterTimeBlock({
        startTime: toLocalApiDateTime(startLocal),
        endTime: toLocalApiDateTime(endLocal),
        reason: reason.trim() || undefined,
      });
      onCreated(result.affectedBookings ?? 0);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to block time');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <h2>Block time</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            &times;
          </button>
        </header>
        <p className={styles.subtitle}>
          Close these hours for online booking — for a doctor visit, leaving early, or personal time.
          Existing bookings stay; call clients to reschedule if needed.
        </p>

        <div className={styles.presets}>
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className={styles.presetBtn}
              onClick={() => applyPreset(preset)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <form className={styles.form} onSubmit={handleSubmit}>
          <label className={styles.field}>
            <span>From</span>
            <input
              type="datetime-local"
              value={startLocal}
              onChange={(e) => setStartLocal(e.target.value)}
              required
            />
          </label>
          <label className={styles.field}>
            <span>To {durationLabel ? `· ${durationLabel}` : ''}</span>
            <input
              type="datetime-local"
              value={endLocal}
              onChange={(e) => setEndLocal(e.target.value)}
              required
            />
          </label>
          <label className={styles.field}>
            <span>Reason (optional)</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Doctor, personal, leaving early…"
              maxLength={200}
            />
          </label>

          {error && <p className={styles.error}>{error}</p>}

          <button type="submit" className={styles.submit} disabled={isSaving}>
            {isSaving ? 'Blocking…' : 'Block these hours'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default MasterBlockTimeModal;
