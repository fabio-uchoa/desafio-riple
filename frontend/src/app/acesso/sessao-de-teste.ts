import { EnvironmentProviders, inject, provideEnvironmentInitializer } from '@angular/core';
import { Conta, Sessao } from './sessao';

/** Contas usadas só nos testes das telas. */
export const ADMIN: Conta = {
  id: 'u-admin',
  nome: 'Conta Administradora',
  email: 'admin@exemplo.test',
  perfis: ['administrador'],
  permissoes: ['os:consultar_todas', 'os:gerenciar'],
};

export const ATE: Conta = {
  id: 'u-ate',
  nome: 'Bruno Lima',
  email: 'ate@exemplo.test',
  perfis: ['ate'],
  permissoes: ['os:consultar_alocadas'],
};

export const FORNECEDOR: Conta = {
  id: 'u-fornecedor',
  nome: 'Conta do Fornecedor',
  email: 'fornecedor@exemplo.test',
  perfis: ['gestor_fornecedor'],
  permissoes: [],
};

/** Monta o teste com esta conta já autenticada. */
export function comSessao(conta: Conta): EnvironmentProviders {
  return provideEnvironmentInitializer(() => inject(Sessao).definir(conta));
}
