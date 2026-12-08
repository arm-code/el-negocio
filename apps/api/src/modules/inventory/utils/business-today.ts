import { ConfigService } from '@nestjs/config';
import { DEFAULT_TIME_ZONE, localTime } from '../../notifications/schedule';

/** La fecha de hoy (YYYY-MM-DD) en la zona del negocio, para saber qué ya venció. */
export function businessToday(config: ConfigService, now = new Date()): string {
  const zone = config.get<string>('BUSINESS_TZ')?.trim() || DEFAULT_TIME_ZONE;
  try {
    return localTime(now, zone).date;
  } catch {
    return localTime(now, DEFAULT_TIME_ZONE).date;
  }
}
