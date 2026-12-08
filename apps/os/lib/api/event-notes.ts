// La nota de venta de algo agendado: buscarla, sugerirla y leer la ligada.
import { axiosInstance } from './axios';

const PREFIX = '/v1/sales-notes';

/** Lo que se muestra de una nota al ligarla. */
export interface LinkableNote {
  id: string;
  folio: string;
  status: 'quote' | 'note';
  customerName: string;
  customerPhone: string | null;
  total: number;
  rentOutDate: string | null;
  rentReturnDate: string | null;
  eventId: string | null;
  eventName?: string | null;
  createdAt: string;
  /** Solo en sugerencias. */
  reason?: 'client' | 'dates' | 'recent';
}

export const eventNotesApi = {
  /** Por folio, cliente o teléfono; las más recientes primero. */
  search: async (term: string): Promise<LinkableNote[]> => {
    const res = await axiosInstance.get<{ items: LinkableNote[] }>(PREFIX, {
      params: { search: term, limit: 20, isActive: true, sortBy: 'createdAt', sortOrder: 'DESC' },
    });
    return res.data.items;
  },

  suggestions: async (eventId: string): Promise<LinkableNote[]> => {
    const res = await axiosInstance.get<LinkableNote[]>(`${PREFIX}/suggestions`, { params: { eventId } });
    return res.data;
  },

  get: async (id: string): Promise<LinkableNote> => {
    const res = await axiosInstance.get<LinkableNote>(`${PREFIX}/${encodeURIComponent(id)}`);
    return res.data;
  },
};
