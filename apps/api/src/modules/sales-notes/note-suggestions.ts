// Qué notas conviene sugerir al ligar una nota a algo agendado. Sin base de datos.

/** Lo que se necesita de la nota. */
export interface SuggestNote {
  customerName: string;
  customerPhone: string | null;
  rentOutDate: string | null;
  createdAt: Date;
}

/** Lo que se necesita del evento. */
export interface SuggestEvent {
  clientName: string | null;
  clientPhone: string | null;
  eventDate: string | null;
}

export type SuggestReason = 'client' | 'dates' | 'recent';

/** Días alrededor del evento en que una renta se considera "de esas fechas". */
export const NEAR_DAYS = 3;
/** Qué tan nueva tiene que ser una nota para sugerirla sin otra razón. */
export const RECENT_DAYS = 30;

/** "José Pérez " → "jose perez", para comparar sin acentos ni mayúsculas. */
export const plainName = (text: string | null | undefined): string =>
  (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** Los últimos 10 dígitos: "+52 (614) 123-4567" y "6141234567" son el mismo. */
export const plainPhone = (text: string | null | undefined): string =>
  (text ?? '').replace(/\D/g, '').slice(-10);

const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/**
 * Qué tanto se parece una nota al evento y por qué. 0 = no se sugiere.
 * Mismo cliente pesa más que fechas cercanas, y eso más que ser reciente.
 */
export function scoreNote(
  note: SuggestNote,
  event: SuggestEvent,
  now: Date,
): { score: number; reason: SuggestReason | null } {
  let score = 0;
  let reason: SuggestReason | null = null;

  const phone = plainPhone(event.clientPhone);
  const name = plainName(event.clientName);
  const samePhone =
    phone.length >= 7 && plainPhone(note.customerPhone) === phone;
  const noteName = plainName(note.customerName);
  const sameName =
    name.length >= 3 &&
    (noteName === name || noteName.includes(name) || name.includes(noteName));
  if (samePhone || sameName) {
    score += samePhone && sameName ? 4 : 3;
    reason = 'client';
  }

  if (
    note.rentOutDate &&
    event.eventDate &&
    Math.abs(day(note.rentOutDate) - day(event.eventDate)) <= NEAR_DAYS
  ) {
    score += 2;
    reason ??= 'dates';
  }

  const age = (now.getTime() - note.createdAt.getTime()) / 86_400_000;
  if (age <= RECENT_DAYS) {
    score += 1;
    reason ??= 'recent';
  }

  return { score, reason };
}
