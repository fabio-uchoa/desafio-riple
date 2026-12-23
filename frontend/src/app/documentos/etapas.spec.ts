import { HORAS_REJEITADAS, NA_ETAPA, RST_REJEITADO } from './documentos-de-teste';
import { paraOFornecedor, paraOGestor } from './etapas';

describe('o que a lista de OS diz dos documentos', () => {
  it.each([
    [
      NA_ETAPA.horas_a_disponibilizar,
      ['disponibilize o relatório de horas', true],
      ['aguardando o relatório de horas', false],
    ],
    [
      HORAS_REJEITADAS,
      ['relatório de horas rejeitado', true],
      ['relatório de horas rejeitado: aguarde outro', false],
    ],
    [
      NA_ETAPA.horas_a_validar,
      ['fornecedor validando as horas', false],
      ['valide o relatório de horas', true],
    ],
    [NA_ETAPA.rst_a_enviar, ['aguardando o RST', false], ['envie o RST', true]],
    [RST_REJEITADO, ['aguardando outro RST', false], ['RST rejeitado: envie outro', true]],
    [NA_ETAPA.rst_a_validar, ['valide o RST', true], ['gestor validando o RST', false]],
    [
      NA_ETAPA.termo_a_emitir,
      ['emita o termo de aceite', true],
      ['aguardando o termo de aceite', false],
    ],
    [
      NA_ETAPA.termo_a_assinar,
      ['assine o termo de aceite', true],
      ['aguardando o termo de aceite', false],
    ],
    [
      NA_ETAPA.concluido,
      ['termo assinado em 24/12/2026', false],
      ['termo assinado em 24/12/2026', false],
    ],
  ] as const)('em $etapa, cada lado sabe de quem é a vez', (documentos, gestor, fornecedor) => {
    const [textoDoGestor, vezDoGestor] = gestor;
    expect(paraOGestor(documentos)).toEqual({ texto: textoDoGestor, vez: vezDoGestor });
    const [textoDoFornecedor, vezDoFornecedor] = fornecedor;
    expect(paraOFornecedor(documentos)).toEqual({
      texto: textoDoFornecedor,
      vez: vezDoFornecedor,
    });
  });

  it('a vez nunca é dos dois', () => {
    for (const documentos of [...Object.values(NA_ETAPA), HORAS_REJEITADAS, RST_REJEITADO]) {
      expect(paraOGestor(documentos).vez && paraOFornecedor(documentos).vez).toBe(false);
    }
  });
});
