import { describe, expect, it } from 'vitest';
import { descreverAparelho, formatarUltimoUso, inicioDoLogin, textoDosDadosGuardados, vencimentoDoLogin } from './aparelhos';

const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const UA_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const UA_WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

function token(amr: unknown): string {
  return `x.${btoa(JSON.stringify({ amr })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.y`;
}

describe('descreverAparelho', () => {
  it('separa o ícone da tela de início do navegador', () => {
    expect(descreverAparelho({ userAgent: UA_IPHONE, pontosDeToque: 5, instalado: true })).toBe('iPhone, app na tela de início');
    expect(descreverAparelho({ userAgent: UA_IPHONE, pontosDeToque: 5, instalado: false })).toBe('iPhone, Safari');
  });

  it('reconhece o iPad, que se apresenta como Mac', () => {
    expect(descreverAparelho({ userAgent: UA_MAC, pontosDeToque: 5, instalado: false })).toBe('iPad, Safari');
    expect(descreverAparelho({ userAgent: UA_MAC, pontosDeToque: 0, instalado: false })).toBe('Mac, Safari');
  });

  it('Chrome não vira Safari, Edge não vira Chrome e o desconhecido não quebra', () => {
    expect(descreverAparelho({ userAgent: UA_WINDOWS, pontosDeToque: 0, instalado: false })).toBe('Computador Windows, Chrome');
    expect(descreverAparelho({ userAgent: `${UA_WINDOWS} Edg/140.0.0.0`, pontosDeToque: 0, instalado: false })).toBe('Computador Windows, Edge');
    expect(descreverAparelho({ userAgent: '', pontosDeToque: 0, instalado: false })).toBe('Aparelho, navegador');
  });
});

describe('validade do login', () => {
  it('conta da senha, não do código digitado depois', () => {
    const inicio = inicioDoLogin(token([{ method: 'totp', timestamp: 2000 }, { method: 'password', timestamp: 1000 }]));
    expect(inicio?.getTime()).toBe(1_000_000);
  });

  it('token sem a informação ou quebrado devolve null', () => {
    expect(inicioDoLogin(token([]))).toBeNull();
    expect(inicioDoLogin('quebrado')).toBeNull();
  });

  it('vence 90 dias depois', () => {
    expect(vencimentoDoLogin(new Date('2026-12-26T12:00:00Z')).toISOString()).toBe('2027-03-26T12:00:00.000Z');
  });
});

describe('textos da lista', () => {
  const agora = new Date(2026, 11, 26, 18, 0);

  it('último uso de hoje mostra só a hora', () => {
    expect(formatarUltimoUso(new Date(2026, 11, 26, 15, 13), agora)).toBe('hoje, 15:13');
    expect(formatarUltimoUso(new Date(2026, 11, 20, 21, 40), agora)).toBe('20/12/2026, 21:40');
  });

  it('diz se os dados do aparelho deslogado já foram apagados', () => {
    const base = { logado: false, lembrado: true, dados_apagados_em: null };
    expect(textoDosDadosGuardados({ ...base, logado: true }, agora)).toBeNull();
    expect(textoDosDadosGuardados(base, agora)).toContain('serão apagados quando ele abrir o app com internet');
    expect(textoDosDadosGuardados({ ...base, lembrado: false }, agora)).toBe('Não guardava dados nele.');
    expect(textoDosDadosGuardados({ ...base, dados_apagados_em: new Date(2026, 11, 26, 16, 5).toISOString() }, agora)).toBe('Dados guardados nele: apagados (hoje, 16:05).');
  });
});
