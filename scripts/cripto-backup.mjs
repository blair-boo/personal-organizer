// Criptografia do backup no R2 (usado por backup-supabase.mjs e restaurar-supabase.mjs).
//
// O backup é gravado por um remoto "crypt" do rclone em cima do R2: conteúdo, nomes de
// arquivo e nomes de pasta vão cifrados para `<bucket>/cripto/`. A chave vem da senha
// BACKUP_SENHA (secret do GitHub Actions). Sem ela ninguém lê o backup, nem a dona: guardar
// a senha fora do GitHub (gerenciador de senhas).
//
// O remoto é configurado só por variáveis de ambiente (RCLONE_CONFIG_R2CRIPTO_*), como o r2.
// O rclone exige a senha "obscurecida" (rclone obscure), feita aqui pela entrada padrão para a
// senha não aparecer na lista de processos.

import { spawnSync } from 'node:child_process';

export const REMOTO_CRIPTO = 'r2cripto';
export const PASTA_CRIPTO = 'cripto';

export function obscurecerComRclone(senha) {
  const resultado = spawnSync('rclone', ['obscure', '-'], { input: senha, encoding: 'utf8' });
  if (resultado.status !== 0) throw new Error(`rclone obscure falhou: ${String(resultado.stderr).trim().slice(0, 300)}`);
  return resultado.stdout.trim();
}

/**
 * Configura o remoto cifrado e devolve a raiz do backup (`r2cripto:backup`), ou null sem BACKUP_SENHA.
 * A segunda senha (sal) deriva da primeira, para bastar um secret só.
 */
export function configurarRaizCifrada(ambiente = process.env, obscurecer = obscurecerComRclone) {
  const senha = ambiente.BACKUP_SENHA;
  if (!senha) return null;
  if (senha.length < 16) console.log('::warning::BACKUP_SENHA tem menos de 16 caracteres; uma senha mais longa protege melhor o backup.');
  if (!ambiente.R2_BUCKET) throw new Error('Variável de ambiente ausente: R2_BUCKET');
  const prefixo = `RCLONE_CONFIG_${REMOTO_CRIPTO.toUpperCase()}_`;
  ambiente[`${prefixo}TYPE`] = 'crypt';
  ambiente[`${prefixo}REMOTE`] = `r2:${ambiente.R2_BUCKET}/${PASTA_CRIPTO}`;
  ambiente[`${prefixo}FILENAME_ENCRYPTION`] = 'standard';
  ambiente[`${prefixo}DIRECTORY_NAME_ENCRYPTION`] = 'true';
  ambiente[`${prefixo}PASSWORD`] = obscurecer(senha);
  ambiente[`${prefixo}PASSWORD2`] = obscurecer(`${senha}:sal-personal-organizer`);
  // Uma pasta dentro do remoto, para os caminhos montados como `${raiz}/db/...` não começarem com barra.
  return `${REMOTO_CRIPTO}:backup`;
}
