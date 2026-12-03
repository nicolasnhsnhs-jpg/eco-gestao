import { Check, Share2 } from 'lucide-react'
import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { mensagemDeErro } from '@/lib/erros'
import { supabase } from '@/lib/supabase'

/*
 * Botão "Compartilhar" do cabeçalho da O.S, PET e PT (migration
 * 20270303120000_compartilhar_link.sql). Gera (ou pega) o link /c/<código>, que abre
 * sem login e mostra ao cliente o mesmo que o operador vê, atualizando sozinho.
 */

export type TipoCompartilhado = 'os' | 'permissao'

const linkCompartilhado = (codigo: string) => `${window.location.origin}/c/${codigo}`

export function BotaoCompartilhar({
  tipo,
  alvoId,
  titulo,
  className,
}: {
  tipo: TipoCompartilhado
  alvoId: string
  /** Texto que vai junto do link (ex.: "OS-2026-0393 · Fras-Le"). */
  titulo: string
  className?: string
}) {
  const [estado, setEstado] = useState<'parado' | 'gerando' | 'copiado'>('parado')
  const [erro, setErro] = useState<string | null>(null)

  async function compartilhar() {
    setErro(null)
    if (!navigator.onLine) {
      setErro('Sem internet: o link é gerado quando o celular tiver sinal.')
      return
    }
    setEstado('gerando')
    try {
      const { data, error } = await supabase.rpc('compartilhar', { tipo, alvo: alvoId })
      if (error) throw error
      const url = linkCompartilhado(data)
      const texto = `${titulo}: acompanhe por este link.`
      if (navigator.share) {
        try {
          await navigator.share({ title: titulo, text: texto, url })
          setEstado('parado')
          return
        } catch (e) {
          // Fechou a janela de compartilhar: não é erro.
          if ((e as Error).name === 'AbortError') {
            setEstado('parado')
            return
          }
        }
      }
      await navigator.clipboard.writeText(url)
      setEstado('copiado')
      setTimeout(() => setEstado('parado'), 2500)
    } catch (e) {
      setEstado('parado')
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <div className={className}>
      <Button
        type="button"
        variante="secundario"
        onClick={() => void compartilhar()}
        disabled={estado === 'gerando'}
      >
        {estado === 'copiado' ? (
          <Check className="size-5" aria-hidden />
        ) : (
          <Share2 className="size-5" aria-hidden />
        )}
        {estado === 'gerando' ? 'Gerando…' : estado === 'copiado' ? 'Link copiado' : 'Compartilhar'}
      </Button>
      {erro && (
        <div className="mt-2">
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      )}
    </div>
  )
}
