import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { MarcarFacturaSapDto } from './pedido.dto';

// Igual que la ValidationPipe global (transform + enableImplicitConversion).
const errores = (facturaSap: unknown) =>
  validateSync(
    plainToInstance(
      MarcarFacturaSapDto,
      { facturaSap },
      { enableImplicitConversion: true },
    ),
  ).length;

describe('MarcarFacturaSapDto', () => {
  it('acepta solo booleanos: "false" en texto no se vuelve true', () => {
    expect([true, false].map(errores)).toEqual([0, 0]);
    expect(['false', 'true', 'si', 1, null].map(errores)).toEqual([
      1, 1, 1, 1, 1,
    ]);
  });
});
