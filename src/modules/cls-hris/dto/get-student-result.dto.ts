import {
  IsNotEmpty,
  IsInt,
  IsDateString,
  Min,
  Matches,
} from 'class-validator';

import { Type } from 'class-transformer';

export class GetStudentResultDto {
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  id: number;

  @IsNotEmpty()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString()
  startDate: string;

  @IsNotEmpty()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString()
  endDate: string;
}