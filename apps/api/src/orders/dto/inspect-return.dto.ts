import {
  IsInt,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class InspectReturnDto {
  @IsInt()
  @Min(0)
  restockableQuantity: number;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  @Matches(/\S/, { message: 'Inspection notes cannot be empty.' })
  inspectionNotes: string;
}
