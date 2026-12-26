import { pickerTimeMissing } from '@/domain/datetime-picker-value';
import { formatInZone } from '@/domain/dates';
import { keepTogether } from '@/domain/keep-together';
import { parseLocalDateTimeInput } from '@/domain/time-zone';
import { useI18n } from '@/i18n';

/** «вт, 29 дек., 19:00» of what stands in a date field (the wall clock of the device); a day without its hour is the day alone; null — nothing is picked. */
export function useWallClockText(): (value: string) => string | null {
  const { locale, zone } = useI18n();
  return (value) => {
    const picked = value.trim();
    if (picked === '') return null;
    const dayOnly = pickerTimeMissing(picked);
    const instant = parseLocalDateTimeInput(dayOnly ? `${picked.slice(0, 10)}T12:00` : picked, zone)?.toISOString();
    const day = instant ? formatInZone(instant, 'weekdayDayMonthShort', locale, zone) : null;
    if (!instant || !day) return null;
    return keepTogether(dayOnly ? day : `${day}, ${formatInZone(instant, 'time', locale, zone)}`);
  };
}
