import type { PasswordHasher } from '@nestjs/authentication';
import type { DataSource } from 'typeorm';
import type { Perfil } from '../acesso/permissoes.js';

interface ContaDeTeste {
  nome: string;
  email: string;
  senha: string;
  perfil: Perfil;
  ativo?: boolean;
  /** E-mail da pessoa e CNPJ do fornecedor nos dados de exemplo. */
  pessoa?: string;
  fornecedor?: string;
}

/** Contas fictícias, com as senhas publicadas no README: só para uso local. */
export const CONTAS: readonly ContaDeTeste[] = [
  {
    nome: 'Administrador de Teste',
    email: 'admin@exemplo.test',
    senha: 'Admin@2026',
    perfil: 'administrador',
    pessoa: 'admin@exemplo.test',
  },
  {
    nome: 'Ana Souza',
    email: 'gestor@exemplo.test',
    senha: 'Gestor@2026',
    perfil: 'gestor',
    pessoa: 'ana.souza@exemplo.test',
  },
  {
    nome: 'Gestor da Alfa',
    email: 'fornecedor@exemplo.test',
    senha: 'Fornecedor@2026',
    perfil: 'gestor_fornecedor',
    fornecedor: '11111111000111',
  },
  {
    nome: 'Bruno Lima',
    email: 'ate@exemplo.test',
    senha: 'Ate@2026',
    perfil: 'ate',
    pessoa: 'bruno.lima@exemplo.test',
  },
  // Decisão do Fabio (22/12/2026): a Carla ganha uma conta ATE para lançar horas na demonstração.
  {
    nome: 'Carla Dias',
    email: 'carla@exemplo.test',
    senha: 'Carla@2026',
    perfil: 'ate',
    pessoa: 'carla.dias@exemplo.test',
  },
  {
    nome: 'Diego Alves',
    email: 'inativo@exemplo.test',
    senha: 'Inativo@2026',
    perfil: 'ate',
    ativo: false,
    pessoa: 'diego.alves@exemplo.test',
  },
];

/** `SENHA_EXEMPLOS` vale para todas as contas; em produção é obrigatória. */
export function senhaUnicaDoAmbiente(env: {
  NODE_ENV?: string;
  SENHA_EXEMPLOS?: string;
}): string | undefined {
  const senha = env.SENHA_EXEMPLOS?.trim() ? env.SENHA_EXEMPLOS : undefined;
  if (!senha && env.NODE_ENV === 'production') {
    throw new Error(
      'Defina SENHA_EXEMPLOS: em produção as contas de teste não usam as senhas do README.',
    );
  }
  return senha;
}

/** Cria as contas que faltam. Conta que já existe fica como está. */
export async function semearAcessos(
  ds: DataSource,
  senhas: PasswordHasher,
  senhaUnica?: string,
): Promise<void> {
  for (const c of CONTAS) {
    const hash = await senhas.hash(senhaUnica ?? c.senha);
    // Conta e perfil num comando só: não sobra conta sem perfil.
    await ds.query(
      `WITH nova AS (
         INSERT INTO usuarios (nome, email, senha_hash, ativo, pessoa_id, fornecedor_id)
         VALUES ($1, $2, $3, $4,
                 (SELECT id FROM pessoas WHERE email = $5),
                 (SELECT id FROM fornecedores WHERE cnpj = $6))
         ON CONFLICT (lower(email)) DO NOTHING
         RETURNING id)
       INSERT INTO usuarios_perfis (usuario_id, perfil) SELECT id, $7 FROM nova`,
      [
        c.nome,
        c.email,
        hash,
        c.ativo ?? true,
        c.pessoa ?? null,
        c.fornecedor ?? null,
        c.perfil,
      ],
    );
  }
}
