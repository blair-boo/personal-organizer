import { describe, expect, it } from 'vitest';
import { filtrarPelaConfianca, idsConfidenciais } from './aparelhoConfiavel';

const anexo = { bucket: 'itens-docs', caminho: 'a/nf.pdf', versao: '1' };
const documento = { bucket: 'confidencial', caminho: 'documentos-pessoais/d/rg.pdf', versao: '2' };

describe('aparelho confiável', () => {
  it('aparelho confiável guarda tudo', () => {
    expect(filtrarPelaConfianca([anexo, documento], true)).toEqual([anexo, documento]);
  });

  it('aparelho comum não guarda arquivo confidencial', () => {
    expect(filtrarPelaConfianca([anexo, documento], false)).toEqual([anexo]);
  });

  it('acha os arquivos confidenciais já guardados', () => {
    expect(idsConfidenciais(['itens-docs/a/nf.pdf', 'confidencial/gatos/g/foto.jpg', 'confidencial-nao/x'])).toEqual(['confidencial/gatos/g/foto.jpg']);
  });
});
