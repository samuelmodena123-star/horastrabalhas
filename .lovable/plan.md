# Identidade, Ranking S–D e Administração completa

## 1. Nome e ícone do app
- Trocar o título que aparece na aba do navegador, a descrição e os textos de compartilhamento.
- Usar a imagem que você enviar como ícone do site (favicon) e como logo no cabeçalho.
- Pendente: você ainda não enviou a imagem nem informou o nome. Basta responder com o nome e anexar a imagem no chat.

## 2. Premiação individual + Ranking S–D
- A premiação continua individual: o administrador concede pontos/prêmios a uma pessoa específica, com título, descrição, pontos e mês de referência.
- Novo ranking por classificação, calculado por período de folha (21 a 20):
  - Nota combina cumprimento de horas e pontualidade.
  - Cumprimento de horas: quanto o total trabalhado se aproxima do esperado no período.
  - Pontualidade: dias sem registro e atrasos na primeira entrada reduzem a nota.
  - Faixas: S (excelente), A (ótimo), B (bom), C (atenção), D (péssimo).
- Cada colaborador vê sua própria classificação, com explicação do que puxou a nota para cima ou para baixo.
- Uma lista geral mostra todos os colaboradores agrupados por classificação, com setor, horas do período e saldo.

## 3. Administração completa
Nova área administrativa organizada em seções:
- **Colaboradores**: lista completa com busca por nome/setor; editar nome e setor; promover ou rebaixar entre administrador e usuário; desativar/reativar acesso.
- **Ponto de qualquer pessoa**: o administrador pode criar, corrigir e apagar registros de qualquer colaborador, escolhendo a data e o tipo de dia.
- **Premiações**: conceder prêmio individual, ver histórico por pessoa e remover lançamentos errados.
- **Relatórios**: totais por período e por setor, saldo de cada pessoa, classificação S–D, e exportação em CSV além da impressão do espelho de ponto.

## Detalhes técnicos
- Banco: adicionar `profiles.active` (booleano) e permitir que administradores atualizem qualquer perfil; adicionar políticas para administradores inserirem/alterarem `user_roles` (via função `has_role`, sem armazenar papel no perfil); permitir que administradores insiram registros de ponto de qualquer usuário (`time_records` INSERT com `has_role(auth.uid(),'admin')`); GRANTs correspondentes.
- Cálculo do ranking em `src/utils/rankingUtils.ts`: nota 0–100 = 70% aderência de horas (|trabalhado − esperado| / esperado) + 30% pontualidade (dias sem registro no período e entradas após o horário padrão), mapeada para S/A/B/C/D.
- Novos componentes: `RankingPanel.tsx` (visão do colaborador + lista geral), `admin/EmployeesManager.tsx`, `admin/RecordsManager.tsx`, `admin/RewardsManager.tsx`, `admin/ReportsPanel.tsx`; `AdminPanel.tsx` passa a ser um container com abas internas.
- `Index.tsx`: nova aba "Ranking"; aba "Administração" apenas para admin.
- Identidade: `index.html` (title, description, og/twitter), `public/favicon.png` gerado a partir da imagem enviada, logo no `Header.tsx`.
