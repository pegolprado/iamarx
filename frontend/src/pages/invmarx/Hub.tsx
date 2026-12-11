import { ChevronRight, Clock, FileText, History, Map as MapIcon, Network } from 'lucide-react'
import { MarxLogo } from '../../components/brand'
import { Link } from 'react-router-dom'
import { Notice } from '../../components/ui'

export const INVMARX_TOOLS = [
  {
    to: '/invmarx/whatsapp',
    title: 'Bilhetagem WhatsApp',
    icon: <FileText />,
    tone: 'text-ok border-line bg-panel-2',
    text: 'Um alvo, até 15 arquivos diários: interlocutores, proximidade física (mesmo IP em 12 h), provedores, internet residencial, cidades e uso de VPN.',
  },
  {
    to: '/invmarx/whatsapp-vinculos',
    title: 'Bilhetagem WhatsApp — vínculos',
    icon: <Network />,
    tone: 'text-teal border-line bg-panel-2',
    text: 'Vários alvos, até 150 arquivos: contato direto entre alvos, interlocutores em comum, IPs em comum em 12 h e grupos compartilhados, com grafo.',
  },
  {
    to: '/invmarx/extrato',
    title: 'Extrato Tempo Real',
    icon: <Clock />,
    tone: 'text-accent border-line bg-panel-2',
    text: 'Planilha da operadora (Vigia / relatório de localização — Vivo, TIM, Claro): ERBs no mapa com azimute, deslocamentos, playback, provável residência e trabalho.',
  },
  {
    to: '/invmarx/preterita',
    title: 'Pretérita — Operadoras',
    icon: <History />,
    tone: 'text-amber border-line bg-panel-2',
    text: 'Extrato histórico de chamadas da operadora (Vivo e outras): lê a planilha inteira, gera painel, linha do tempo, ranking de números, ERBs no mapa com azimute, análise automática e exporta Excel.',
  },
  {
    to: '/invmarx/mapas-erb',
    title: 'Mapas ERB',
    icon: <MapIcon />,
    tone: 'text-violet border-line bg-panel-2',
    text: 'Plote antenas (com azimute, distância e abertura) e lugares colando dados do extrato em vários formatos; cada alteração gera um link único para a equipe abrir só clicando.',
  },
]

/** INVMARX: central de ferramentas — lançador enxuto (lista com índice, ícone e abertura). */
export default function InvmarxHub() {
  return (
    <div className="max-w-5xl">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <div className="eyebrow text-faint">Estação de trabalho</div>
          <h1 className="mt-2 flex items-center gap-[3px] text-[26px] leading-none font-semibold text-white" aria-label="INVMARX">
            <span className="tracking-[0.02em]">INV</span>
            <MarxLogo className="h-[20px]" alt="" />
          </h1>
          <p className="mt-2.5 max-w-2xl text-[13.5px] leading-relaxed text-muted">
            Selecione uma ferramenta. Os arquivos são processados no seu navegador e nada é guardado — ao sair, tudo é apagado.
          </p>
        </div>
        <div className="font-mono text-[11px] tracking-[0.08em] text-faint">
          {INVMARX_TOOLS.length.toString().padStart(2, '0')} <span className="text-muted">FERRAMENTAS</span>
        </div>
      </header>

      <ul className="overflow-hidden rounded-xl border border-line">
        {INVMARX_TOOLS.map((t, i) => {
          const ic = t.tone.split(' ')[0] // text-ok / text-teal / text-accent / text-amber / text-violet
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
      <div className="mt-5">
        <Notice tone="teal">Os resultados ficam só nesta aba do navegador. Exporte em Excel ou HTML o que precisar guardar.</Notice>
      </div>
    </div>
  )
}
