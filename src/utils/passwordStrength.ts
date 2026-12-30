// Dicas de senha do cadastro. O mínimo obrigatório (6) é o mesmo do Lovable Cloud;
// o resto são recomendações. A checagem de senha vazada (HIBP) só o servidor faz.
export const PASSWORD_MIN = 6;

export interface PasswordCheck {
  id: 'min' | 'long' | 'mix' | 'variety' | 'notCommon';
  label: string;
  ok: boolean;
  required?: boolean;
}

// Senhas que o servidor recusa na hora (lista de vazadas) ou que qualquer um adivinha.
const COMMON = ['123456', '1234567', '12345678', '123456789', '1234567890', '654321', '111111', '000000', '123123',
  'abc123', 'senha', 'senha123', 'password', 'qwerty', 'asdfgh', 'brasil', 'mudar123', 'admin', 'ponto', 'iloveyou'];

const isSequenceOrRepeat = (p: string) => {
  if (p.length < 4) return false;
  if (/^(.)\1+$/.test(p)) return true;
  const codes = [...p.toLowerCase()].map(c => c.charCodeAt(0));
  const step = codes[1] - codes[0];
  return Math.abs(step) === 1 && codes.every((c, i) => i === 0 || c - codes[i - 1] === step);
};

export function isCommonPassword(password: string, name = '') {
  const p = password.toLowerCase();
  const first = name.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  return COMMON.includes(p) || isSequenceOrRepeat(password) || (first.length >= 3 && p.includes(first));
}

export function passwordChecks(password: string, name = ''): PasswordCheck[] {
  return [
    { id: 'min', label: `Pelo menos ${PASSWORD_MIN} caracteres (obrigatório)`, ok: password.length >= PASSWORD_MIN, required: true },
    { id: 'long', label: '8 caracteres ou mais (recomendado)', ok: password.length >= 8 },
    { id: 'mix', label: 'Letras e números', ok: /[a-zA-Z]/.test(password) && /\d/.test(password) },
    { id: 'variety', label: 'Maiúscula e minúscula, ou um símbolo (!@#-)', ok: (/[a-z]/.test(password) && /[A-Z]/.test(password)) || /[^a-zA-Z0-9]/.test(password) },
    { id: 'notCommon', label: 'Nada óbvio: sem 123456, "senha" ou o seu nome', ok: password.length > 0 && !isCommonPassword(password, name) },
  ];
}

export type PasswordLevel = 'vazia' | 'curta' | 'fraca' | 'media' | 'forte';

export function passwordLevel(password: string, name = ''): PasswordLevel {
  if (!password) return 'vazia';
  const checks = passwordChecks(password, name);
  if (!checks[0].ok) return 'curta';
  if (!checks[4].ok) return 'fraca';
  const score = checks.filter(c => c.ok).length; // 2 a 5
  if (score >= 5) return 'forte';
  if (score >= 4) return 'media';
  return 'fraca';
}

// Erros de senha do servidor em português (o Supabase responde em inglês).
export function passwordErrorMessage(error: { code?: string; message?: string } | null | undefined): string | null {
  if (!error) return null;
  const msg = error.message ?? '';
  if (/at least \d+ characters/i.test(msg)) {
    const n = msg.match(/at least (\d+)/i)?.[1] ?? String(PASSWORD_MIN);
    return `A senha precisa ter pelo menos ${n} caracteres.`;
  }
  if (error.code === 'weak_password' || /weak|easy to guess|pwned|leaked/i.test(msg)) {
    return 'Essa senha é conhecida por ter vazado na internet ou é fácil de adivinhar. Escolha outra (veja as dicas abaixo do campo).';
  }
  if (error.code === 'same_password' || /different from the old/i.test(msg)) {
    return 'A nova senha precisa ser diferente da atual.';
  }
  return null;
}
