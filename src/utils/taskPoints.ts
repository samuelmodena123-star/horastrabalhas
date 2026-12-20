/**
 * Regra única de pontos de tarefa, usada no painel de tarefas, no Início e no relatório.
 * A tarefa só vale pontos depois que o administrador aprova: "concluída" significa
 * que o colaborador entregou e está aguardando a aprovação.
 */
export type TaskStatus = 'pendente' | 'em_andamento' | 'concluida' | 'aprovada';

export function earnsPoints(status: string): boolean {
  return status === 'aprovada';
}

export function sumApprovedPoints(tasks: { status: string; points: number | null }[]): number {
  return tasks.filter(t => earnsPoints(t.status)).reduce((sum, t) => sum + (t.points || 0), 0);
}
