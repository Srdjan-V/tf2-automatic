import { ApiProperty } from '@nestjs/swagger';
import { IsSteamID } from '@tf2-automatic/is-steamid-validator';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { QueueRetryDto } from './misc';
import { EnqueueInventory } from '@tf2-automatic/bot-manager-data';

class InventoryJobDto implements EnqueueInventory {
  @ApiProperty({
    description: 'The steamid64 of the bot to fetch the inventory with',
    example: '76561198120070906',
  })
  @IsSteamID()
  @IsOptional()
  bot?: string;

  @ApiProperty({
    description:
      'The priority of the job. The closter to 1 the higher the priority.',
    example: 1,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  priority?: number;

  @ApiProperty({
    description: 'The options for the job',
    type: QueueRetryDto,
    required: false,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => QueueRetryDto)
  retry?: QueueRetryDto;

  @ApiProperty({
    description:
      'The time that the inventory will be cached for in seconds. -1 means forever.',
    example: 3600,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(-1)
  @Max(Number.MAX_SAFE_INTEGER)
  ttl?: number;
}

export class EnqueueInventoryDto extends InventoryJobDto {
  @ApiProperty({
    description:
      'The time to wait before starting to fetch the inventory in seconds.',
    example: 1000,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(Number.MAX_SAFE_INTEGER)
  delay?: number;
}

export class FetchInventoryDto extends InventoryJobDto {
  @ApiProperty({
    description: 'Get inventory from cache if available. Default is true.',
    example: true,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  useCache?: boolean;

  @ApiProperty({
    description: 'Only get tradable items. Default is true.',
    example: true,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  tradableOnly?: boolean;
}
