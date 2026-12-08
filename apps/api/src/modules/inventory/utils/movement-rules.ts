import { InventoryMovementType } from '../enums/inventory-movement-type.enum';
import { roundQuantity } from './quantity';

/** Lo que hay antes del movimiento, en los lugares que toca. */
export interface MovementState {
  /** Cantidad en la ubicación de origen (o donde se contó). */
  origin: number;
  /** Cantidad en la ubicación de destino. */
  destination: number;
  /** Rentado o prestado. */
  out: number;
  /** En todas sus ubicaciones menos lo apartado. */
  available: number;
  originName: string;
  destinationName: string;
  /** Cómo se escribe la unidad, para los mensajes ("3 kg"). */
  unit: string;
}

/** Cómo quedan los lugares que toca el movimiento. */
export interface MovementResult {
  origin?: number;
  destination?: number;
  out: number;
}

export class MovementRuleError extends Error {}

/** Qué ubicaciones usa cada movimiento. */
export const MOVEMENT_PLACES: Record<
  InventoryMovementType,
  { origin: boolean; destination: boolean }
> = {
  [InventoryMovementType.IN]: { origin: false, destination: true },
  [InventoryMovementType.OUT]: { origin: true, destination: false },
  [InventoryMovementType.TRANSFER]: { origin: true, destination: true },
  [InventoryMovementType.ADJUSTMENT]: { origin: true, destination: false },
  [InventoryMovementType.CHECKOUT]: { origin: true, destination: false },
  [InventoryMovementType.CHECKIN]: { origin: false, destination: true },
  [InventoryMovementType.LOST]: { origin: false, destination: false },
};

const amount = (n: number, unit: string) => `${roundQuantity(n)} ${unit}`;

/**
 * Aplica un movimiento a lo que hay. No toca la base de datos: el servicio lee el
 * estado con el artículo bloqueado y guarda lo que esto devuelve.
 */
export function applyMovement(
  type: InventoryMovementType,
  quantity: number,
  state: MovementState,
): MovementResult {
  const q = roundQuantity(quantity);
  if (type !== InventoryMovementType.ADJUSTMENT && q <= 0) {
    throw new MovementRuleError('La cantidad debe ser mayor a 0.');
  }

  const takeFromOrigin = () => {
    if (state.origin < q) {
      throw new MovementRuleError(
        `Solo hay ${amount(state.origin, state.unit)} en ${state.originName}.`,
      );
    }
    return roundQuantity(state.origin - q);
  };
  // Lo apartado para un pedido no se puede vender ni prestar
  const notReserved = () => {
    if (state.available < q) {
      throw new MovementRuleError(
        `Solo hay ${amount(state.available, state.unit)} sin apartar.`,
      );
    }
  };

  switch (type) {
    case InventoryMovementType.IN:
      return {
        destination: roundQuantity(state.destination + q),
        out: state.out,
      };

    case InventoryMovementType.OUT: {
      const origin = takeFromOrigin();
      notReserved();
      return { origin, out: state.out };
    }

    case InventoryMovementType.TRANSFER:
      return {
        origin: takeFromOrigin(),
        destination: roundQuantity(state.destination + q),
        out: state.out,
      };

    case InventoryMovementType.ADJUSTMENT:
      return { origin: q, out: state.out };

    case InventoryMovementType.CHECKOUT: {
      const origin = takeFromOrigin();
      notReserved();
      return { origin, out: roundQuantity(state.out + q) };
    }

    case InventoryMovementType.CHECKIN:
      if (state.out < q) {
        throw new MovementRuleError(
          `Solo hay ${amount(state.out, state.unit)} fuera.`,
        );
      }
      return {
        destination: roundQuantity(state.destination + q),
        out: roundQuantity(state.out - q),
      };

    case InventoryMovementType.LOST:
      if (state.out < q) {
        throw new MovementRuleError(
          `Solo hay ${amount(state.out, state.unit)} fuera.`,
        );
      }
      return { out: roundQuantity(state.out - q) };
  }
}
