
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GetStudentResultDto {

  @IsNotEmpty()
  @IsString()
  code: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;
}
