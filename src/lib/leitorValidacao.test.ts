import { describe, expect, it } from 'vitest';
import {
  chaveDeAcessoValida,
  cnhValida,
  cnpjsNoTexto,
  cnpjValido,
  completarLinhas,
  completarVazios,
  cpfsNoTexto,
  cpfValido,
  datasNoTexto,
  formatarLinhaDigitavel,
  lerLinhaDigitavel,
  lerMrz,
  matriculaValida,
  pisValido,
  susValido,
  tituloValido,
  valoresNoTexto,
} from './leitorValidacao';

const HOJE = '2027-04-01';

describe('dígitos verificadores', () => {
  it('aceita os certos e recusa com um dígito trocado', () => {
    const casos: [(n: string) => boolean, string][] = [
      [cpfValido, '52998224725'],
      [cnpjValido, '11222333000181'],
      [cnpjValido, '12ABC34501DE35'],
      [cnhValida, '62472927637'],
      [tituloValido, '102385010671'],
      [pisValido, '12056412847'],
      [susValido, '898001160660761'],
      [matriculaValida, '10453901552013100012021000012321'],
      [chaveDeAcessoValida, '35270311222333000181550010000012341123456787'],
    ];
    for (const [valido, numero] of casos) {
      expect(valido(numero), numero).toBe(true);
      const trocado = numero.slice(0, 5) + String((Number(numero[5]) + 1) % 10) + numero.slice(6);
      if (/\d/.test(numero[5])) expect(valido(trocado), trocado).toBe(false);
    }
  });

  it('recusa números repetidos', () => {
    expect(cpfValido('11111111111')).toBe(false);
    expect(cnpjValido('00000000000000')).toBe(false);
    expect(cnhValida('00000000000')).toBe(false);
  });

  it('acha CPF e CNPJ no meio do texto, só os válidos', () => {
    expect(cpfsNoTexto('CPF 529.982.247-25 e 123.456.789-00')).toEqual(['52998224725']);
    expect(cnpjsNoTexto('CNPJ: 11.222.333/0001-81 Tel. 11 5555-0000')).toEqual(['11222333000181']);
  });
});

describe('linha digitável', () => {
  it('confere a guia de tributo e tira o valor', () => {
    const lida = lerLinhaDigitavel('81610000001-6 84001234000-5 00000000000-0 00000000001-8', HOJE);
    expect(lida).toEqual({ digitos: '816100000016840012340005000000000000000000000018', valor: 184, vencimento: null });
  });

  it('confere o boleto de banco e tira valor e vencimento', () => {
    expect(lerLinhaDigitavel('00190.50095 40144.816069 06809.350314 3 37370000000100', '2007-12-01')).toMatchObject({ valor: 1, vencimento: '2007-12-31' });
  });

  it('recusa com dígito errado', () => {
    expect(lerLinhaDigitavel('00190.50095 40144.816069 06809.350315 3 37370000000100', HOJE)).toBeNull();
  });

  it('formata como vem impressa', () => {
    expect(formatarLinhaDigitavel('00190500954014481606906809350314337370000000100')).toBe('00190.50095 40144.816069 06809.350314 3 37370000000100');
  });
});

describe('datas e valores', () => {
  it('lê os formatos dos documentos', () => {
    expect(datasNoTexto('Emissão 27.06.2023, saída 28/06/2023')).toEqual(['2023-06-27', '2023-06-28']);
    expect(datasNoTexto('São Paulo, 5 de março de 2026')).toEqual(['2026-03-05']);
    expect(datasNoTexto('Aos vinte e três dias do mês de maio do ano de dois mil e quinze')).toEqual(['2015-05-23']);
    expect(datasNoTexto('Quinze de janeiro de mil novecentos e noventa')).toEqual(['1990-01-15']);
    expect(datasNoTexto('Issue Date 02JAN2026')).toEqual(['2026-01-02']);
    expect(datasNoTexto('20 NOV/NOV 2024')).toEqual(['2024-11-20']);
    expect(datasNoTexto('20 NOVI/NOV 2024')).toEqual(['2024-11-20']);
  });

  it('ignora data que não existe', () => {
    expect(datasNoTexto('31/02/2026 e 00/00/0000 e 12/13/2026')).toEqual([]);
  });

  it('lê valores em reais com centavos', () => {
    expect(valoresNoTexto('R$ 18.306,50 e 456,50')).toEqual([18306.5, 456.5]);
  });
});

describe('completarVazios', () => {
  it('nunca troca campo já preenchido', () => {
    const r = completarVazios({ nome: 'Geladeira', marca: null as string | null, valor: 0 as number | null }, { nome: 'Outro', marca: 'Consul', valor: 10 });
    expect(r.valores).toEqual({ nome: 'Geladeira', marca: 'Consul', valor: 0 });
    expect(r.preenchidos).toEqual(['marca']);
  });
});

describe('completarLinhas', () => {
  it('completa a linha vazia, acrescenta a que falta e respeita a preenchida', () => {
    const { linhas, preenchidos } = completarLinhas(
      [{ nome: 'Ano', conteudo: '' }, { nome: 'Inscrição', conteudo: '123' }],
      [{ nome: 'ANO', conteudo: '2027' }, { nome: 'inscricao', conteudo: '999' }, { nome: 'Valor', conteudo: 'R$ 1,00' }],
      (nome, conteudo) => ({ nome, conteudo })
    );
    expect(linhas).toEqual([{ nome: 'Ano', conteudo: '2027', lido: true }, { nome: 'Inscrição', conteudo: '123' }, { nome: 'Valor', conteudo: 'R$ 1,00', lido: true }]);
    expect(preenchidos).toBe(2);
  });
});

describe('lerMrz', () => {
  it('lê passaporte', () => {
    expect(lerMrz(['P<BRASILVA<<ANA<BEATRIZ<<<<<<<<<<<<<<<<<<<<<', 'FX123456<5BRA9001158F3411193<<<<<<<<<<<<<<02'], HOJE)).toMatchObject({
      tipo: 'passaporte', pais: 'BRA', numero: 'FX123456', nome: 'ANA BEATRIZ SILVA', nascimento: '1990-01-15', sexo: 'F', validade: '2034-11-19',
    });
  });

  it('com a primeira linha ilegível, o dígito que confere a linha toda diz que é passaporte', () => {
    expect(lerMrz(['FX123456<5BRA9OO1158F3411193<<<<<<<<<<<<<<02'], HOJE)).toMatchObject({ tipo: 'passaporte', numero: 'FX123456', pais: 'BRA' });
    expect(lerMrz(['N1234567<7BRA9001158F3108055B1<<<<<<<<<<<<<<'], HOJE)).toBeNull();
  });

  it('lê o verso da CIN com as trocas comuns da foto', () => {
    expect(lerMrz(['IDBRA1234567897<<<<<<<<<<<<<<<', '9OO1158F3605200BRA<<<<<<<<<<<2', 'SILVA<<ANA<BEATRIZ<<<<<<<<<<<<'], HOJE)).toMatchObject({ tipo: 'identidade', nascimento: '1990-01-15', validade: '2036-05-20' });
  });

  it('se só o número não confere, ficam as datas e o número vazio', () => {
    expect(lerMrz(['P<BRASILVA<<ANA<BEATRIZ<<<<<<<<<<<<<<<<<<<<<', 'FX123457<5BRA9001158F3411193<<<<<<<<<<<<<<02'], HOJE)).toMatchObject({ numero: '', nascimento: '1990-01-15', validade: '2034-11-19' });
  });

  it('não devolve nada se uma data não confere', () => {
    expect(lerMrz(['P<BRASILVA<<ANA<BEATRIZ<<<<<<<<<<<<<<<<<<<<<', 'FX123456<5BRA9001158F3411194<<<<<<<<<<<<<<02'], HOJE)).toBeNull();
  });
});
