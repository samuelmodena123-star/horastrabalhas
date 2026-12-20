/**
 * Validade dos links temporários de arquivos privados.
 * Quanto mais curto, menos tempo alguém que perdeu o acesso consegue reaproveitar um link.
 */

/** Atestados: o link é gerado no clique e só precisa durar até o navegador abrir o arquivo. */
export const SIGNED_URL_SECONDS = 60;

/**
 * Anexos de aviso: o link é gerado antes (para mostrar a imagem na tela) e renovado
 * sozinho um pouco antes de vencer, para o botão de download nunca ficar com link vencido.
 */
export const ANNOUNCEMENT_URL_SECONDS = 120;
export const ANNOUNCEMENT_URL_REFRESH_MS = 90_000;
