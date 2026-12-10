import {
  plainPhone,
  scoreNote,
  SuggestEvent,
  SuggestNote,
} from './note-suggestions';

const now = new Date('2026-12-08T12:00:00Z');
const event: SuggestEvent = {
  clientName: 'José Pérez',
  clientPhone: '+52 614 123 4567',
  eventDate: '2026-12-14',
};
const note = (over: Partial<SuggestNote> = {}): SuggestNote => ({
  customerName: 'Otra persona',
  customerPhone: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  ...over,
});

describe('scoreNote', () => {
  it('el mismo cliente, aunque cambien acentos o el teléfono venga con lada', () => {
    expect(scoreNote(note({ customerName: 'jose perez' }), event, now)).toEqual(
      {
        score: 3,
        reason: 'client',
      },
    );
    expect(
      scoreNote(note({ customerPhone: '6141234567' }), event, now).reason,
    ).toBe('client');
  });

  it('lo reciente suma poco; lo viejo y ajeno no se sugiere', () => {
    expect(
      scoreNote(
        note({ createdAt: new Date('2026-12-01T00:00:00Z') }),
        event,
        now,
      ),
    ).toEqual({ score: 1, reason: 'recent' });
    expect(scoreNote(note(), event, now)).toEqual({ score: 0, reason: null });
  });

  it('el cliente gana a lo reciente', () => {
    const both = scoreNote(
      note({
        customerName: 'José Pérez',
        createdAt: new Date('2026-12-01T00:00:00Z'),
      }),
      event,
      now,
    );
    expect(both).toEqual({ score: 4, reason: 'client' });
  });

  it('un nombre muy corto no basta', () => {
    expect(
      scoreNote(
        note({ customerName: 'Jo' }),
        { ...event, clientName: 'Jo', clientPhone: null },
        now,
      ).score,
    ).toBe(0);
  });
});

describe('plainPhone', () => {
  it('deja los últimos 10 dígitos', () => {
    expect(plainPhone('+52 (614) 123-4567')).toBe('6141234567');
  });
});
