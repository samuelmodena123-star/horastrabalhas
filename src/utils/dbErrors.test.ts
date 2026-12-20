import { describe, expect, it } from 'vitest';
import { describeDbError, isPendingMigrationError, pendingMigrationFor } from './dbErrors';

describe('database error messages', () => {
  it('explains a missing function and names the migration', () => {
    const err = { code: 'PGRST202', message: 'Could not find the function public.admin_delete_employee(p_user_id) in the schema cache' };
    expect(isPendingMigrationError(err)).toBe(true);
    expect(pendingMigrationFor(err)).toBe('0015');
    expect(describeDbError(err)).toMatch(/Aplique a migração 0015/);
  });

  it('recognizes missing tables, columns and the new gestor value', () => {
    expect(pendingMigrationFor({ code: '42P01', message: 'relation "public.schedule_weeks" does not exist' })).toBe('0011');
    expect(isPendingMigrationError({ code: '42703', message: 'column profiles.work_schedule_id does not exist' })).toBe(true);
    const enumErr = { code: '22P02', message: 'invalid input value for enum app_sector: "gestor"' };
    expect(isPendingMigrationError(enumErr)).toBe(true);
    expect(pendingMigrationFor(enumErr)).toBe('0013 e 0014');
  });

  it('keeps ordinary errors as they are', () => {
    const err = { code: 'P0001', message: 'Você não pode apagar a sua própria conta.' };
    expect(isPendingMigrationError(err)).toBe(false);
    expect(describeDbError(err)).toBe('Você não pode apagar a sua própria conta.');
    expect(describeDbError(null, 'Falhou')).toBe('Falhou');
  });
});
