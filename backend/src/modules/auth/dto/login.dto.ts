import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@superandes.test', format: 'email' })
  @IsEmail({}, { message: 'El email debe tener un formato válido' })
  @MaxLength(180)
  email!: string;

  @ApiProperty({
    example: 'Demo2026!',
    minLength: 1,
    maxLength: 128,
    writeOnly: true,
  })
  @IsString({ message: 'La contraseña es obligatoria' })
  @MinLength(1, { message: 'La contraseña es obligatoria' })
  @MaxLength(128)
  password!: string;
}
