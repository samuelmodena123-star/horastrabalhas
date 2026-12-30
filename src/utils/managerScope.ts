import { MANAGER_SECTOR, SECTOR_LABELS } from '@/hooks/useEmployees';

/**
 * Abrangência da gestão (0035): de quem a pessoa cuida.
 * As duas listas vazias = quadro geral. Não muda permissão (todo gestor vê todos):
 * é a "Minha equipe" que a Administração abre filtrada.
 */
export interface ManagerScope {
  /** Funções inteiras (ex.: analista_fiscal). */
  sectors: string[];
  /** Pessoas avulsas (user_id), além das funções. */
  users: string[];
}

export const GENERAL_SCOPE: ManagerScope = { sectors: [], users: [] };

export const isGeneralScope = (s: ManagerScope) => s.sectors.length === 0 && s.users.length === 0;

export const inScope = (s: ManagerScope, person: { user_id: string; sector: string }) =>
  s.sectors.includes(person.sector) || s.users.includes(person.user_id);

/** Lê a abrangência de um perfil: listas da 0035 ou, num banco só com a 0034, a função única. */
export function scopeOf(p: {
  manages_sectors?: string[] | null; manages_users?: string[] | null; manages_sector?: string | null;
} | null | undefined): ManagerScope {
  if (!p) return GENERAL_SCOPE;
  const sectors = p.manages_sectors ?? (p.manages_sector ? [p.manages_sector] : []);
  return { sectors: sectors ?? [], users: p.manages_users ?? [] };
}

/** Texto curto: "Quadro geral", "Analista Fiscal", "Analista Fiscal e Assistente Administrativo + 2 pessoas". */
export function scopeLabel(s: ManagerScope, labels: Record<string, string> = SECTOR_LABELS): string {
  if (isGeneralScope(s)) return 'Quadro geral';
  const names = s.sectors.filter(x => x !== MANAGER_SECTOR).map(x => labels[x] || x);
  const teams = names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
  const n = s.users.length;
  const people = n ? `${n} ${n === 1 ? 'pessoa' : 'pessoas'}` : '';
  return teams && people ? `${teams} + ${people}` : teams || people;
}
