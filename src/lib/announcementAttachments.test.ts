import { describe, it, expect } from 'vitest';
import { validateAnnouncementFile, ANNOUNCEMENT_FILE_LIMIT } from './announcementAttachments';
describe('Anexos do mural', () => {
  it('aceita PNG, JPG, JPEG e PDF', () => {
    expect(validateAnnouncementFile({ name: 'aviso.png', type: 'image/png', size: 100 })).toBeNull();
    expect(validateAnnouncementFile({ name: 'aviso.pdf', type: 'application/pdf', size: 100 })).toBeNull();
    expect(validateAnnouncementFile({ name: 'foto.JPG', type: 'image/jpeg', size: 100 })).toBeNull();
    expect(validateAnnouncementFile({ name: 'foto.jpeg', type: 'image/jpeg', size: 100 })).toBeNull();
  });
  it('recusa outros formatos e extensões divergentes', () => {
    expect(validateAnnouncementFile({ name: 'aviso.jpg', type: 'image/png', size: 100 })).not.toBeNull();
    expect(validateAnnouncementFile({ name: 'aviso.html', type: 'application/pdf', size: 100 })).not.toBeNull();
  });
  it('limita em 10 MB e recusa arquivo vazio', () => {
    expect(validateAnnouncementFile({ name: 'aviso.pdf', type: 'application/pdf', size: ANNOUNCEMENT_FILE_LIMIT })).toBeNull();
    expect(validateAnnouncementFile({ name: 'aviso.pdf', type: 'application/pdf', size: ANNOUNCEMENT_FILE_LIMIT + 1 })).not.toBeNull();
    expect(validateAnnouncementFile({ name: 'aviso.pdf', type: 'application/pdf', size: 0 })).not.toBeNull();
  });
});
