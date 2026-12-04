export type Etapa = 'nova' | 'tratativa' | 'aguardando' | 'pauta' | 'deliberado' | 'resolvido';

export const ETAPAS: { id: Etapa; nome: string; dica: string }[] = [
  { id: 'nova', nome: 'Nova', dica: 'Chegou na Fidelização, ainda sem tratativa' },
  { id: 'tratativa', nome: 'Em tratativa', dica: 'Contato com beneficiário, médico ou rede' },
  { id: 'aguardando', nome: 'Aguardando consulta', dica: 'Consulta de acolhimento agendada' },
  { id: 'pauta', nome: 'Em pauta', dica: 'Pronto para deliberar na reunião' },
  { id: 'deliberado', nome: 'Deliberado', dica: 'Decisão registrada' },
  { id: 'resolvido', nome: 'Resolvido sem deliberação', dica: 'Resolvido antes de precisar de deliberação' },
];

/** Etapas em que o caso está encerrado (deliberado ou resolvido sem deliberação). */
export const encerrado = (e: string | null | undefined) => e === 'deliberado' || e === 'resolvido';

export const nomeEtapa = (e: string | null | undefined) =>
  ETAPAS.find((x) => x.id === e)?.nome ?? (e || '—');

export interface Caso {
  id: string;
  pauta: string | null;
  etapa: Etapa;
  nome: string;
  carteira: string | null;
  idade: number | null;
  filial: string | null;
  uf: string | null;
  plano: string | null;
  contrato: string | null;
  qtd_vidas: number | null;
  sinistralidade: number | null;
  origem: string | null;
  solicitacao: string | null;
  especialidade: string | null;
  contexto: string | null;
  custo_sol: number | null;
  base_custo: string | null;
  alternativa: string | null;
  custo_alt: number | null;
  tratativa: string | null;
  desfecho: string | null;
  sugestao: string | null;
  deliberacao: string | null;
  resolucao: string | null;
  data_resolucao: string | null;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
  updated_by_nome: string | null;
}

export type CasoEditavel = Omit<
  Caso,
  'id' | 'created_at' | 'updated_at' | 'updated_by' | 'updated_by_nome' | 'data_resolucao'
>;

export const CAMPOS_EDITAVEIS: (keyof CasoEditavel)[] = [
  'pauta', 'etapa', 'nome', 'carteira', 'idade', 'filial', 'uf', 'plano', 'contrato', 'qtd_vidas', 'sinistralidade', 'origem',
  'solicitacao', 'especialidade', 'contexto', 'custo_sol', 'base_custo', 'alternativa', 'custo_alt',
  'tratativa', 'desfecho', 'sugestao', 'deliberacao', 'resolucao',
];
export const CAMPOS_NUMERICOS = ['idade', 'custo_sol', 'custo_alt', 'qtd_vidas', 'sinistralidade'] as const;

export interface Evento {
  id: string;
  caso_id: string;
  tipo: 'criacao' | 'nota' | 'etapa' | 'deliberacao' | 'resolucao' | 'edicao' | 'pauta' | 'evidencia';
  texto: string | null;
  de: string | null;
  para: string | null;
  autor_id: string | null;
  autor_nome: string | null;
  created_at: string;
}

export interface Sessao {
  id: number;
  ativa: boolean;
  pauta: string | null;
  caso_id: string | null;
  condutor_id: string | null;
  condutor_nome: string | null;
  updated_at: string;
}

export interface Perfil {
  id: string;
  email: string | null;
  nome: string | null;
}

export interface Evidencia {
  id: string;
  caso_id: string;
  caminho: string;
  nome: string;
  descricao: string | null;
  tipo: string | null;
  tamanho: number | null;
  autor_id: string | null;
  autor_nome: string | null;
  created_at: string;
}

export const UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN',
  'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
] as const;
