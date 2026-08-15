import { useEffect, useMemo, useState } from 'react';
import styles from './MasterWalkInModal.module.css';
import {
  createMasterWalkIn,
  fetchMasterServices,
  type MasterServiceOption,
} from '../../api/masterAuthApi';

interface MasterWalkInModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
}

const MasterWalkInModal: React.FC<MasterWalkInModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const [services, setServices] = useState<MasterServiceOption[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSelectedIds([]);
    setCustomerName('');
    setCustomerPhone('');
    setIsLoading(true);
    void fetchMasterServices()
      .then(setServices)
      .catch(() => setError('Failed to load services'))
      .finally(() => setIsLoading(false));
  }, [isOpen]);

  const total = useMemo(() => {
    return services
      .filter((s) => selectedIds.includes(s.id))
      .reduce(
        (acc, s) => ({
          price: acc.price + s.price,
          minutes: acc.minutes + s.durationMinutes,
        }),
        { price: 0, minutes: 0 }
      );
  }, [services, selectedIds]);

  if (!isOpen) return null;

  const toggleService = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerPhone.trim()) {
      setError('Phone is required');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one service');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await createMasterWalkIn({
        customerName: customerName.trim() || 'Walk-in',
        customerPhone: customerPhone.trim(),
        serviceIds: selectedIds,
      });
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create booking');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <h2>Walk-in booking</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            &times;
          </button>
        </header>
        <form className={styles.form} onSubmit={handleSubmit}>
          <label className={styles.field}>
            <span>Client name</span>
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Walk-in"
              autoComplete="name"
            />
          </label>
          <label className={styles.field}>
            <span>Phone *</span>
            <input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="+1..."
              inputMode="tel"
              autoComplete="tel"
              required
            />
          </label>

          <div className={styles.services}>
            <span className={styles.servicesLabel}>Services *</span>
            {isLoading ? (
              <p className={styles.hint}>Loading services…</p>
            ) : services.length === 0 ? (
              <p className={styles.hint}>No services available</p>
            ) : (
              <ul className={styles.serviceList}>
                {services.map((service) => {
                  const checked = selectedIds.includes(service.id);
                  return (
                    <li key={service.id}>
                      <button
                        type="button"
                        className={`${styles.serviceItem} ${checked ? styles.serviceItemActive : ''}`}
                        onClick={() => toggleService(service.id)}
                      >
                        <span className={styles.serviceName}>{service.name}</span>
                        <span className={styles.serviceMeta}>
                          {service.durationMinutes} min · ${service.price}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {selectedIds.length > 0 && (
            <p className={styles.total}>
              Total: ${total.price} · {total.minutes} min · starts now
            </p>
          )}

          {error && <p className={styles.error}>{error}</p>}

          <button type="submit" className={styles.submit} disabled={isSaving || isLoading}>
            {isSaving ? 'Creating…' : 'Create walk-in'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default MasterWalkInModal;
