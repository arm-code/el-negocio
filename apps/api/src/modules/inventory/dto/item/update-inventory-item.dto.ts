import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateInventoryItemDto } from './create-inventory-item.dto';

/** Las existencias cambian solo con movimientos, nunca editando el artículo. */
export class UpdateInventoryItemDto extends PartialType(
  OmitType(CreateInventoryItemDto, [
    'initialStock',
    'initialLocationId',
  ] as const),
) {}
