import { EnvironmentProviders, inject, provideEnvironmentInitializer } from '@angular/core';
import { Conta, Sessao } from './sessao';

/** Contas usadas só nos testes das telas. */
export const ADMIN: Conta = {
  id: 'u-admin',
  nome: 'Conta Administradora',
  email: 'admin@exemplo.test',
  perfis: ['administrador'],
  permissoes: [
    'apontamento:aprovar',
    'apontamento:lancar',
    'documento:responder',
    'os:consultar_todas',
    'os:gerenciar',
    'periodo:administrar',
    'periodo:consultar_fornecedor',
    'periodo:fechar',
  ],
  unidade: { id: 'un-ti', nome: 'Diretoria de Tecnologia' },
};

export const GESTOR: Conta = {
  id: 'u-gestor',
  nome: 'Ana Souza',
  email: 'gestor@exemplo.test',
  perfis: ['gestor'],
  permissoes: ['apontamento:aprovar', 'os:consultar_todas', 'os:gerenciar', 'periodo:fechar'],
  unidade: { id: 'un-ti', nome: 'Diretoria de Tecnologia' },
};

export const ATE: Conta = {
  id: 'u-ate',
  nome: 'Bruno Lima',
  email: 'ate@exemplo.test',
  perfis: ['ate'],
  permissoes: ['apontamento:lancar'],
  unidade: { id: 'un-sistemas', nome: 'Gerência de Sistemas' },
};

export const FORNECEDOR: Conta = {
  id: 'u-fornecedor',
  nome: 'Conta do Fornecedor',
  email: 'fornecedor@exemplo.test',
  perfis: ['gestor_fornecedor'],
  permissoes: ['periodo:consultar_fornecedor', 'documento:responder'],
  unidade: null,
};

/** Uma conta que entra, mas ainda não recebeu perfil. */
export const SEM_PERFIL: Conta = {
  id: 'u-sem-perfil',
  nome: 'Conta sem Perfil',
  email: 'sem-perfil@exemplo.test',
  perfis: [],
  permissoes: [],
  unidade: null,
};

/** Monta o teste com esta conta já autenticada. */
export function comSessao(conta: Conta): EnvironmentProviders {
  return provideEnvironmentInitializer(() => inject(Sessao).definir(conta));
}
