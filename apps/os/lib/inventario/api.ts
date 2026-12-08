import { axiosInstance } from '@/lib/api/axios';
import {
  InventoryLocation,
  CreateInventoryLocationDto,
  UpdateInventoryLocationDto,
  InventoryCategory,
  CreateInventoryCategoryDto,
  UpdateInventoryCategoryDto,
  InventoryItem,
  CreateInventoryItemDto,
  UpdateInventoryItemDto,
  InventoryItemsQueryParams,
  InventoryMovement,
  CreateInventoryMovementDto,
  InventoryMovementsQueryParams,
  PaginatedInventoryResponse,
  InventoryImportPreview,
  InventorySummary,
  InventoryLoan,
  CreateInventoryLoanDto,
  ReturnInventoryLoanDto,
  InventoryLoansQueryParams,
  ItemAvailability,
  NoteAvailability,
  RestockRow,
  ReceiveLine,
  CountRow,
  CountLine,
  CountResult,
} from './types';

const fileForm = (file: File) => {
  const form = new FormData();
  form.append('file', file);
  return form;
};

const PREFIX = '/v1/inventory';

export const inventarioApi = {
  // ─── Ubicaciones ───────────────────────────────────────────────────────────
  getLocations: async (): Promise<InventoryLocation[]> => {
    const res = await axiosInstance.get<InventoryLocation[]>(`${PREFIX}/locations`);
    return res.data;
  },

  createLocation: async (data: CreateInventoryLocationDto): Promise<InventoryLocation> => {
    const res = await axiosInstance.post<InventoryLocation>(`${PREFIX}/locations`, data);
    return res.data;
  },

  updateLocation: async (id: string, data: UpdateInventoryLocationDto): Promise<InventoryLocation> => {
    const res = await axiosInstance.put<InventoryLocation>(`${PREFIX}/locations/${id}`, data);
    return res.data;
  },

  deleteLocation: async (id: string): Promise<void> => {
    await axiosInstance.delete(`${PREFIX}/locations/${id}`);
  },

  // ─── Categorías ────────────────────────────────────────────────────────────
  getCategories: async (): Promise<InventoryCategory[]> => {
    const res = await axiosInstance.get<InventoryCategory[]>(`${PREFIX}/categories`);
    return res.data;
  },

  createCategory: async (data: CreateInventoryCategoryDto): Promise<InventoryCategory> => {
    const res = await axiosInstance.post<InventoryCategory>(`${PREFIX}/categories`, data);
    return res.data;
  },

  updateCategory: async (id: string, data: UpdateInventoryCategoryDto): Promise<InventoryCategory> => {
    const res = await axiosInstance.put<InventoryCategory>(`${PREFIX}/categories/${id}`, data);
    return res.data;
  },

  deleteCategory: async (id: string): Promise<void> => {
    // Puede retornar 409 si tiene ítems activos — el interceptor de axios lanzará el error automáticamente
    await axiosInstance.delete(`${PREFIX}/categories/${id}`);
  },

  // ─── Ítems ─────────────────────────────────────────────────────────────────
  getItems: async (params?: InventoryItemsQueryParams): Promise<PaginatedInventoryResponse<InventoryItem>> => {
    const res = await axiosInstance.get<PaginatedInventoryResponse<InventoryItem>>(`${PREFIX}/items`, { params });
    return res.data;
  },

  getItemById: async (id: string): Promise<InventoryItem> => {
    const res = await axiosInstance.get<InventoryItem>(`${PREFIX}/items/${id}`);
    return res.data;
  },

  createItem: async (data: CreateInventoryItemDto): Promise<InventoryItem> => {
    const res = await axiosInstance.post<InventoryItem>(`${PREFIX}/items`, data);
    return res.data;
  },

  updateItem: async (id: string, data: UpdateInventoryItemDto): Promise<InventoryItem> => {
    const res = await axiosInstance.put<InventoryItem>(`${PREFIX}/items/${id}`, data);
    return res.data;
  },

  /** Busca por código exacto, como lo lee la cámara. */
  findByCode: async (code: string): Promise<InventoryItem | null> => {
    const res = await axiosInstance.get<PaginatedInventoryResponse<InventoryItem>>(`${PREFIX}/items`, {
      params: { sku: code, limit: 1 },
    });
    return res.data.items?.[0] ?? null;
  },

  uploadItemPhoto: async (id: string, file: File): Promise<InventoryItem> => {
    const res = await axiosInstance.post<InventoryItem>(`${PREFIX}/items/${id}/photo`, fileForm(file), {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  deleteItemPhoto: async (id: string): Promise<InventoryItem> => {
    const res = await axiosInstance.delete<InventoryItem>(`${PREFIX}/items/${id}/photo`);
    return res.data;
  },

  deleteItem: async (id: string): Promise<InventoryItem> => {
    // Soft delete — retorna el ítem con isActive: false
    const res = await axiosInstance.delete<InventoryItem>(`${PREFIX}/items/${id}`);
    return res.data;
  },

  // ─── Carga inicial desde Excel (solo administradores) ───────────────────────
  downloadImportTemplate: async (): Promise<Blob> => {
    const res = await axiosInstance.get<Blob>(`${PREFIX}/import/template`, { responseType: 'blob' });
    return res.data;
  },

  previewImport: async (file: File): Promise<InventoryImportPreview> => {
    const res = await axiosInstance.post<InventoryImportPreview>(`${PREFIX}/import/preview`, fileForm(file), {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  commitImport: async (file: File): Promise<{ created: number }> => {
    const res = await axiosInstance.post<{ created: number }>(`${PREFIX}/import`, fileForm(file), {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  // ─── Movimientos ───────────────────────────────────────────────────────────
  getMovements: async (params?: InventoryMovementsQueryParams): Promise<PaginatedInventoryResponse<InventoryMovement>> => {
    const res = await axiosInstance.get<PaginatedInventoryResponse<InventoryMovement>>(`${PREFIX}/movements`, { params });
    return res.data;
  },

  createMovement: async (data: CreateInventoryMovementDto): Promise<InventoryMovement> => {
    const res = await axiosInstance.post<InventoryMovement>(`${PREFIX}/movements`, data);
    return res.data;
  },

  // ─── Resumen para los accesos rápidos ───────────────────────────────────────
  getSummary: async (): Promise<InventorySummary> => {
    const res = await axiosInstance.get<InventorySummary>(`${PREFIX}/summary`);
    return res.data;
  },

  // ─── Préstamos y rentas ─────────────────────────────────────────────────────
  getLoans: async (params?: InventoryLoansQueryParams): Promise<PaginatedInventoryResponse<InventoryLoan>> => {
    const res = await axiosInstance.get<PaginatedInventoryResponse<InventoryLoan>>(`${PREFIX}/loans`, { params });
    return res.data;
  },

  /** Nombres ya usados, para sugerirlos en "¿A quién?". */
  getParties: async (search?: string): Promise<string[]> => {
    const res = await axiosInstance.get<string[]>(`${PREFIX}/loans/parties`, { params: { search } });
    return res.data;
  },

  createLoan: async (data: CreateInventoryLoanDto): Promise<InventoryLoan> => {
    const res = await axiosInstance.post<InventoryLoan>(`${PREFIX}/loans`, data);
    return res.data;
  },

  returnLoan: async (id: string, data: ReturnInventoryLoanDto): Promise<InventoryLoan> => {
    const res = await axiosInstance.post<InventoryLoan>(`${PREFIX}/loans/${id}/return`, data);
    return res.data;
  },

  /** Regresó todo lo que tenía una persona, o todo lo de una nota. */
  returnAllLoans: async (by: { party?: string; noteId?: string }): Promise<{ returned: number }> => {
    const res = await axiosInstance.post<{ returned: number }>(`${PREFIX}/loans/return-all`, by);
    return res.data;
  },

  /** Cuántos quedan libres por día de lo que sale y regresa. */
  getAvailability: async (params: {
    itemIds: string[];
    from: string;
    to?: string;
    excludeNoteId?: string;
  }): Promise<ItemAvailability[]> => {
    const res = await axiosInstance.get<ItemAvailability[]>(`${PREFIX}/availability`, {
      params: { ...params, itemIds: params.itemIds.join(',') },
    });
    return res.data;
  },

  /** ¿Le alcanza a esta nota en sus fechas? */
  getNoteAvailability: async (noteId: string): Promise<NoteAvailability> => {
    const res = await axiosInstance.get<NoteAvailability>(`${PREFIX}/availability/note/${noteId}`);
    return res.data;
  },

  // ─── Por surtir, Llegó mercancía y conteo ────────────────────────────────────
  getRestock: async (): Promise<RestockRow[]> => {
    const res = await axiosInstance.get<RestockRow[]>(`${PREFIX}/restock`);
    return res.data;
  },

  /** Mete una compra completa: entran todas o ninguna. */
  receiveStock: async (lines: ReceiveLine[], reason?: string): Promise<{ received: number }> => {
    const res = await axiosInstance.post<{ received: number }>(`${PREFIX}/restock/receive`, { lines, reason });
    return res.data;
  },

  getCountSheet: async (params: { categoryId?: string; locationId?: string; review?: boolean }): Promise<CountRow[]> => {
    const res = await axiosInstance.get<CountRow[]>(`${PREFIX}/counts/sheet`, { params });
    return res.data;
  },

  applyCount: async (lines: CountLine[]): Promise<CountResult> => {
    const res = await axiosInstance.post<CountResult>(`${PREFIX}/counts`, { lines });
    return res.data;
  },

  /** Ya salió lo que una nota tenía por entregar. */
  deliverNote: async (noteId: string): Promise<{ delivered: number }> => {
    const res = await axiosInstance.post<{ delivered: number }>(`${PREFIX}/loans/deliver`, { noteId });
    return res.data;
  },
};
