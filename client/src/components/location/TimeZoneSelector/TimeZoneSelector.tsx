import React, { useMemo } from 'react';
import {
  AMERICAN_TIMEZONE_LABELS,
  AMERICAN_TIMEZONES,
} from '../../../constants/americanTimeZones';
import styles from './TimeZoneSelector.module.css';

interface TimeZoneSelectorProps {
    value: string;
    onChange: (timeZone: string) => void;
    disabled?: boolean;
}

const getGMTOffset = (timezone: string): string => {
    try {
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: timezone,
            timeZoneName: 'shortOffset',
        });
        const parts = formatter.formatToParts(new Date());
        const offsetPart = parts.find((part) => part.type === 'timeZoneName');
        return (offsetPart?.value || 'UTC±00:00').replace('GMT', 'UTC');
    } catch {
        return 'UTC±00:00';
    }
};

const formatTimeZone = (tz: string): string => {
    const timezoneName = AMERICAN_TIMEZONE_LABELS[tz] || tz.replace('_', ' ').replace('/', ' - ');
    return `${timezoneName} (${getGMTOffset(tz)})`;
};

const TimeZoneSelector: React.FC<TimeZoneSelectorProps> = ({
    value,
    onChange,
    disabled = false,
}) => {
    const timeZones = useMemo(() => {
        const zones = [...AMERICAN_TIMEZONES];
        if (value && !zones.includes(value)) {
            zones.push(value);
        }
        return zones.sort();
    }, [value]);

    return (
        <div className={styles.timeZoneSelector}>
            <label className={styles.label}>
                Location's time zone for scheduling
            </label>
            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                disabled={disabled}
                className={styles.select}
            >
                {timeZones.map((tz) => (
                    <option key={tz} value={tz}>
                        {formatTimeZone(tz)}
                    </option>
                ))}
            </select>
        </div>
    );
};

export default TimeZoneSelector;
