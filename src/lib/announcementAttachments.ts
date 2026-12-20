export const ANNOUNCEMENT_FILE_LIMIT = 10 * 1024 * 1024;

export function validateAnnouncementFile(file: Pick<File, 'name' | 'size' | 'type'>): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!((file.type === 'image/png' && extension === 'png') || (file.type === 'image/jpeg' && ['jpg', 'jpeg'].includes(extension || '')) || (file.type === 'application/pdf' && extension === 'pdf'))) {
    return 'Selecione um arquivo PNG, JPG, JPEG ou PDF.';
  }
  if (file.size === 0) return 'O arquivo está vazio.';
  if (file.size > ANNOUNCEMENT_FILE_LIMIT) return 'O anexo deve ter no máximo 10 MB.';
  return null;
}
