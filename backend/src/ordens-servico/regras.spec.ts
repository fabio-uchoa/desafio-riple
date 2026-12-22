import { describe, expect, it } from 'vitest';
import {
  horasConsumidas,
  numeroOsValido,
  osEditavel,
  processoSeiValido,
  ROTULO_SITUACAO,
  transicaoPermitida,
  vigenciaDentroDoContrato,
  type SituacaoOs,
} from './regras.js';

describe('numeroOsValido', () => {
  it('aceita números válidos', () => {
    expect(numeroOsValido('12/2026')).toBe(true);
    expect(numeroOsValido('0/2026')).toBe(true);
  });
  it('rejeita números inválidos', () => {
    for (const n of ['012/2026', '12-2026', '12/26', '']) {
      expect(numeroOsValido(n)).toBe(false);
    }
  });
});

describe('processoSeiValido', () => {
  it('aceita processo válido', () => {
    expect(processoSeiValido('359.00001234/2026-01')).toBe(true);
  });
  it('rejeita processo inválido', () => {
    expect(processoSeiValido('358.00001234/2026-01')).toBe(false);
    expect(processoSeiValido('359.1234/2026-01')).toBe(false);
  });
});

describe('vigenciaDentroDoContrato', () => {
  const contrato = { inicio: '2026-01-01', fim: '2027-12-31' };
  it('aceita OS dentro do contrato', () => {
    expect(
      vigenciaDentroDoContrato({ inicio: '2026-02-01', fim: '2026-12-31' }, contrato),
    ).toBe(true);
  });
  it('rejeita início antes do contrato', () => {
    expect(
      vigenciaDentroDoContrato({ inicio: '2025-12-31', fim: '2026-12-31' }, contrato),
    ).toBe(false);
  });
  it('rejeita fim depois do contrato', () => {
    expect(
      vigenciaDentroDoContrato({ inicio: '2026-02-01', fim: '2028-01-01' }, contrato),
    ).toBe(false);
  });
  it('rejeita início depois do fim', () => {
    expect(
      vigenciaDentroDoContrato({ inicio: '2026-05-01', fim: '2026-04-01' }, contrato),
    ).toBe(false);
  });
});

describe('transicaoPermitida', () => {
  const todas: SituacaoOs[] = ['ativa', 'suspensa', 'concluida', 'cancelada'];
  it('permite as transições da DN-01', () => {
    expect(transicaoPermitida('ativa', 'suspensa')).toBe(true);
    expect(transicaoPermitida('ativa', 'concluida')).toBe(true);
    expect(transicaoPermitida('ativa', 'cancelada')).toBe(true);
    expect(transicaoPermitida('suspensa', 'ativa')).toBe(true);
    expect(transicaoPermitida('suspensa', 'cancelada')).toBe(true);
  });
  it('não sai de concluida nem cancelada', () => {
    for (const de of ['concluida', 'cancelada'] as const) {
      for (const para of todas) expect(transicaoPermitida(de, para)).toBe(false);
    }
  });
  it('não permite para a mesma situação', () => {
    for (const s of todas) expect(transicaoPermitida(s, s)).toBe(false);
  });
});

describe('osEditavel', () => {
  it('só ativa e suspensa são editáveis', () => {
    expect(osEditavel('ativa')).toBe(true);
    expect(osEditavel('suspensa')).toBe(true);
    expect(osEditavel('concluida')).toBe(false);
    expect(osEditavel('cancelada')).toBe(false);
  });
});

describe('horasConsumidas', () => {
  it('lista vazia dá 0', () => {
    expect(horasConsumidas([])).toBe(0);
  });
  it('soma horas fracionadas', () => {
    expect(horasConsumidas([0.5, 7.25])).toBe(7.75);
  });
  it('arredonda ao minuto', () => {
    expect(horasConsumidas([0.3333333])).toBe(20 / 60);
  });
  it('três terços dão 1', () => {
    expect(horasConsumidas([1 / 3, 1 / 3, 1 / 3])).toBe(1);
  });
});

describe('ROTULO_SITUACAO', () => {
  it('rótulo em português de cada situação', () => {
    expect(ROTULO_SITUACAO).toEqual({
      ativa: 'Ativa',
      suspensa: 'Suspensa',
      concluida: 'Concluída',
      cancelada: 'Cancelada',
    });
  });
});
