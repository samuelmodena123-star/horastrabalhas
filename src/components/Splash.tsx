import logoSymbol from '@/assets/logo-symbol.png';

/**
 * Tela de abertura: logo, nome e a barrinha correndo, nas cores e no tema da pessoa.
 * Igual à do index.html, então a troca de uma para a outra não pisca.
 * `label` só é lido pelo leitor de tela (diz o que está carregando).
 */
export function Splash({ label = 'Carregando' }: { label?: string }) {
  return (
    <div className="splash" role="status" aria-live="polite">
      <div className="splash-tile"><img src={logoSymbol} alt="" /></div>
      <div className="splash-name">Ponto Fiscal</div>
      <div className="splash-bar" />
      <span className="sr-only">{label}...</span>
    </div>
  );
}
