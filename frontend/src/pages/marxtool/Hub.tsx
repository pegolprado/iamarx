import { ChevronRight, Radio, ScanFace, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'

export const MARXTOOL_TOOLS = [
  {
    to: '/marxtool/compare',
    title: 'MarxCompare — comparação facial',
    icon: <ScanFace />,
    tone: 'text-teal border-line bg-panel-2',
    text: 'Compara dois rostos no próprio navegador (nada é enviado): modalidade de identidade (compatibilidade biométrica) e de semelhança visual (formatos e proporções), com caixa, pontos e relatório em PDF.',
  },
  {
    to: '/marxtool/secret',
    title: 'MARX Secret — ocultar arquivo',
    icon: <ShieldCheck />,
    tone: 'text-amber border-line bg-panel-2',
    text: 'Esconde qualquer arquivo (de qualquer tamanho) dentro de uma imagem, com senha (AES-256-GCM). Modo “resistente a redes sociais” grava uma mensagem curta que sobrevive ao WhatsApp/Instagram.',
  },
  {
    to: '/marxtool/operadora',
    title: 'MarxOperadora — consulta de número',
    icon: <Radio />,
    tone: 'text-ok border-line bg-panel-2',
    text: 'DDD, região/UF e tipo (móvel/fixo) de qualquer número, no navegador. Operadora de origem com a base pública da ANATEL (carregada por você). Consulta individual e em lote.',
  },
]

/** MARXTOOL: utilitários independentes (comparação facial e esteganografia), tudo no navegador. */
export default function MarxToolHub() {
  return (
    <div className="max-w-5xl">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <div className="eyebrow text-faint">Estação de trabalho</div>
          <h1 className="mt-2 font-display text-[26px] leading-none font-semibold tracking-[0.04em] text-white">MARXTOOL</h1>
          <p className="mt-2.5 max-w-2xl text-[13.5px] leading-relaxed text-muted">Utilitários independentes. Tudo é processado no seu navegador e nada é guardado.</p>
        </div>
        <div className="font-mono text-[11px] tracking-[0.08em] text-faint">
          {MARXTOOL_TOOLS.length.toString().padStart(2, '0')} <span className="text-muted">FERRAMENTAS</span>
        </div>
      </header>
      <ul className="overflow-hidden rounded-xl border border-line">
        {MARXTOOL_TOOLS.map((t, i) => {
          const ic = t.tone.split(' ')[0]
          return (
            <li key={t.to}>
              <Link to={t.to} className="group relative flex items-center gap-4 border-b border-line bg-panel/30 px-4 py-4 transition-colors duration-150 last:border-0 hover:bg-panel-2/60">
                <span className="absolute top-3 bottom-3 left-0 w-[2.5px] rounded-full bg-accent opacity-0 transition-opacity duration-150 group-hover:opacity-100" aria-hidden="true" />
                <span className="hidden w-7 shrink-0 text-center font-mono text-[12px] text-faint tabular-nums sm:block">{(i + 1).toString().padStart(2, '0')}</span>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[9px] border border-line bg-panel-2 [&>svg]:h-[18px] [&>svg]:w-[18px] ${ic}`}>{t.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-semibold text-white">{t.title}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-relaxed text-muted">{t.text}</span>
                </span>
                <span className="hidden shrink-0 items-center gap-1 font-mono text-[11px] tracking-[0.06em] text-faint transition-colors group-hover:text-accent sm:flex">
                  ABRIR <ChevronRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
