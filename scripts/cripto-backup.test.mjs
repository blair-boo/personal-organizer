import { describe, expect, it } from 'vitest';
import { configurarRaizCifrada } from './cripto-backup.mjs';

const falso = (texto) => `obscuro(${texto})`;

describe('criptografia do backup', () => {
  it('sem senha não configura nada', () => {
    const ambiente = { R2_BUCKET: 'b' };
    expect(configurarRaizCifrada(ambiente, falso)).toBeNull();
    expect(Object.keys(ambiente)).toEqual(['R2_BUCKET']);
  });

  it('configura o remoto crypt dentro de <bucket>/cripto, com nomes cifrados', () => {
    const ambiente = { R2_BUCKET: 'meu-backup', BACKUP_SENHA: 'uma senha bem longa' };
    expect(configurarRaizCifrada(ambiente, falso)).toBe('r2cripto:backup');
    expect(ambiente.RCLONE_CONFIG_R2CRIPTO_TYPE).toBe('crypt');
    expect(ambiente.RCLONE_CONFIG_R2CRIPTO_REMOTE).toBe('r2:meu-backup/cripto');
    expect(ambiente.RCLONE_CONFIG_R2CRIPTO_FILENAME_ENCRYPTION).toBe('standard');
    expect(ambiente.RCLONE_CONFIG_R2CRIPTO_DIRECTORY_NAME_ENCRYPTION).toBe('true');
    expect(ambiente.RCLONE_CONFIG_R2CRIPTO_PASSWORD).toBe('obscuro(uma senha bem longa)');
    expect(ambiente.RCLONE_CONFIG_R2CRIPTO_PASSWORD2).not.toBe(ambiente.RCLONE_CONFIG_R2CRIPTO_PASSWORD);
  });

  it('exige o bucket', () => {
    expect(() => configurarRaizCifrada({ BACKUP_SENHA: 'uma senha bem longa' }, falso)).toThrow(/R2_BUCKET/);
  });
});
