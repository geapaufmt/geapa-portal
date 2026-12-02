// Dados sintéticos ilustrativos para os protótipos locais.
// Nunca conectados a PROD/DEV ou Firebase.

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

export const SYNTHETIC_MEMBER = {
  name: 'Marina Almeida Souza',
  firstName: 'Marina',
  roleLabel: 'Diretoria Administrativa · Gestão 2026',
  statusLabel: 'Vínculo ativo',
  semester: '2026/2',
  course: 'Agronomia · UFMT',
  attendanceSummary: '91% de presença no ciclo',
  pendingCount: 2
};

export const PUBLIC_AXES = [
  { id: 'EIXO-01', title: 'Manejo Integrado e Fitossanidade', summary: 'Estudos de campo e seminários sobre controle sustentável de pragas e doenças em grandes culturas.' },
  { id: 'EIXO-02', title: 'Fertilidade do Solo e Nutrição Vegetal', summary: 'Análises de solo, recomendação técnica e eficiência nutricional em sistemas tropicais.' },
  { id: 'EIXO-03', title: 'Agricultura Digital e Sensoriamento', summary: 'Aplicação de geotecnologias, imagens multiespectrais e análise de dados agronômicos.' }
];

export const ACTIVITIES = [
  {
    id: 'ATV-2026-2-0018',
    title: 'Seminário Técnico: Manejo de Plantas Daninhas em Soja',
    type: 'Apresentação semanal',
    date: '04/12/2026 · 18h30',
    location: 'Auditório da FAMEV · UFMT',
    semester: '2026/2',
    axis: 'Manejo Integrado e Fitossanidade',
    status: 'Agendada',
    statusTone: 'info',
    visibility: 'Pública e membros',
    actions: ['Ver detalhes', 'Editar atividade', 'Gerenciar chamada'],
    restrictedAction: { label: 'Prazo extraordinário de justificativas', reason: 'Restrito à competência de Secretaria / Diretoria neste recurso.' }
  },
  {
    id: 'ATV-2026-2-0017',
    title: 'Reunião Técnica: Calibração de Pulverizadores Agrícolas',
    type: 'Atividade prática',
    date: '27/11/2026 · 14h00',
    location: 'Fazenda Experimental · Santo Antônio',
    semester: '2026/2',
    axis: 'Agricultura Digital e Sensoriamento',
    status: 'Realizada',
    statusTone: 'success',
    visibility: 'Restrita a membros',
    actions: ['Ver detalhes', 'Regularização documental'],
    restrictedAction: null
  },
  {
    id: 'ATV-2026-2-0016',
    title: 'Mesa-redonda: Mercado de Grãos e Sustentabilidade em MT',
    type: 'Evento institucional',
    date: '19/11/2026 · 19h00',
    location: 'Bloco Didático II · Sala 204',
    semester: '2026/2',
    axis: 'Extensão e Governança Agrária',
    status: 'Concluída com pendência de ata',
    statusTone: 'warning',
    visibility: 'Pública',
    actions: ['Ver detalhes'],
    restrictedAction: { label: 'Cancelar atividade', reason: 'Operação indisponível após reconhecimento da realização.' }
  },
  {
    id: 'ATV-2026-2-0014',
    title: 'Oficina de Redação Científica e Normas da ABNT',
    type: 'Capacitação interna',
    date: '12/11/2026 · 18h00',
    location: 'Sala de Seminários GEAPA',
    semester: '2026/2',
    axis: 'Formação Acadêmica',
    status: 'Encerrada',
    statusTone: 'neutral',
    visibility: 'Restrita a membros',
    actions: ['Ver detalhes', 'Consultar histórico'],
    restrictedAction: null
  }
];

export const NORMS = [
  {
    id: 'REGIMENTO_GEAPA',
    officialDenomination: 'Regimento Interno do GEAPA',
    shortName: 'Regimento Interno',
    description: 'Norma matriz de organização, direitos, deveres, mandatos e processo decisório do grupo.',
    version: 'Versão vigente 2026',
    effectiveFrom: '14/05/2026',
    status: 'Vigente',
    tone: 'success',
    custodyVerified: true,
    sha256: 'e9b98a956bef20cba7d644d0f10d4257e5e7a7d3428a89e9145136536262514a',
    publicUrl: 'https://portal-geapa.example/documentos/regimento-2026.pdf'
  },
  {
    id: 'NC01_2025',
    officialDenomination: 'Norma Complementar nº 01/2025',
    shortName: 'NC 01/2025 — Frequência e vínculo',
    description: 'Critérios objetivos de assiduidade, justificativas, suspensão temporária e desligamento.',
    version: 'Versão vigente 2025',
    effectiveFrom: '02/10/2025',
    status: 'Vigente',
    tone: 'success',
    custodyVerified: false,
    sha256: 'd3f6674aed102a33c6ee3e53b7629ed263846023265ca96fb798db237d99b1b1',
    publicUrl: 'https://portal-geapa.example/documentos/nc-01-2025.pdf'
  }
];

export const LEGACY_NORM_ARCHIVE = [
  { title: 'Minuta histórica do Regimento 2024', note: 'Documento anterior sem vigência operacional atual.' },
  { title: 'Orientações gerais de apresentações (FAQ 2024)', note: 'Referência auxiliar para estudo editorial.' }
];

export const PEOPLE = [
  { id: 'PES-000101', name: 'Lucas Henrique Ferreira', role: 'Membro efetivo', axis: 'Fitossanidade', semester: '2026/2', frequency: '94%', status: 'Ativo', tone: 'success', email: 'l***@ufmt.br', entry: '2025/1' },
  { id: 'PES-000102', name: 'Camila Ribeiro Mendes', role: 'Secretaria Geral', axis: 'Solos e Nutrição', semester: '2026/2', frequency: '98%', status: 'Ativo', tone: 'success', email: 'c***@ufmt.br', entry: '2024/2' },
  { id: 'PES-000103', name: 'Gabriel Oliveira Costa', role: 'Membro ingressante', axis: 'Agricultura Digital', semester: '2026/2', frequency: '76%', status: 'Em acompanhamento', tone: 'warning', email: 'g***@ufmt.br', entry: '2026/2' },
  { id: 'PES-000104', name: 'Beatriz Martins Lima', role: 'Membro efetivo', axis: 'Fitossanidade', semester: '2026/2', frequency: '—', status: 'Suspensão aprovada', tone: 'info', email: 'b***@ufmt.br', entry: '2025/1' },
  { id: 'PES-000105', name: 'Rafael Augusto Silva', role: 'Egresso colaborador', axis: 'Solos e Nutrição', semester: '2026/2', frequency: '—', status: 'Egresso', tone: 'neutral', email: 'r***@ufmt.br', entry: '2022/1' }
];

export const INITIAL_NOTIFICATIONS = [
  {
    id: 'NOTIF-01',
    title: 'Ciência pendente: Regimento Interno do GEAPA',
    body: 'Nova revisão editorial publicada com efeitos vigentes a partir de 14/05/2026.',
    date: '01/12/2026 · 14:20',
    category: 'Normas',
    route: 'gestao-normas',
    priority: true,
    read: false
  },
  {
    id: 'NOTIF-02',
    title: 'Nova solicitação de correção cadastral aguardando análise',
    body: 'Um membro solicitou revisão de curso/matrícula para conferência administrativa.',
    date: '30/11/2026 · 17:05',
    category: 'Pessoas',
    route: 'gestao-pessoas',
    priority: false,
    read: false
  },
  {
    id: 'NOTIF-03',
    title: 'Atividade de 04/12 confirmada no auditório FAMEV',
    body: 'Lista de presença liberada para o semestre letivo 2026/2.',
    date: '29/11/2026 · 09:40',
    category: 'Atividades',
    route: 'gestao-atividades',
    priority: false,
    read: true
  }
];
