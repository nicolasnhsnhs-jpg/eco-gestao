import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'

import { PageHeader } from '@/components/PageHeader'
import { BotaoCompartilhar } from '@/features/compartilhar/BotaoCompartilhar'
import { Assinatura } from '@/components/ui/Assinatura'
import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { formatarData } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'

import { usePerfil } from '../auth/useAuth'
import { EMERGENCIA } from './aprModelos'
import {
  participantesDaPermissao,
  useAssinarPermissao,
  useEncerrarPermissao,
  usePermissao,
  usePreencherPermissao,
  useRegistrarMedicao,
  type Permissao,
} from './permissaoApi'
import {
  CAMPOS_MEDICAO,
  DECLARACAO_PET,
  DECLARACAO_PT,
  faltaPreencher,
  foraDoLimite,
  lerDadosPet,
  lerDadosPt,
  lerMedicoes,
  medicaoCompleta,
  nomePermissao,
  preenchimento,
  TITULO_TIPO,
  type DadosPet,
  type DadosPt,
  type Medicao,
  type TipoPermissao,
} from './permissaoModelos'
import { EditorPet, EditorPt, ResumoPermissao } from './PermissaoPages'

const agora = () => new Date().toTimeString().slice(0, 5)

/**
 * /pendencias/permissao/:id: o técnico preenche a PET/PT (checklist, riscos, EPIs…) e
 * assina. Na PET a assinatura vem antes das medições: assina, sobe no reservatório,
 * lança os gases e encerra. O escritório só lança a permissão.
 */
export function AssinarPermissaoPage() {
  const { id } = useParams()
  const perfil = usePerfil()
  const navigate = useNavigate()
  const permissao = usePermissao(id)
  const assinar = useAssinarPermissao(
    { id: permissao.data?.id ?? '', cliente_id: permissao.data?.cliente_id ?? '' },
    perfil.id,
  )
  const [li, setLi] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  if (permissao.isPending) return <Carregando />
  if (permissao.isError) return <Aviso tipo="erro">{mensagemDeErro(permissao.error)}</Aviso>
  if (!permissao.data) return <Aviso tipo="erro">Permissão não encontrada.</Aviso>
  const a = permissao.data
  const tipo = a.tipo as TipoPermissao
  const eu = a.participantes.find((p) => p.perfil_id === perfil.id)
  const medicoes = lerMedicoes(a.medicoes)
  const aberta = a.status !== 'cancelada'
  const encerrada = a.status === 'concluida'
  const alguemAssinou = a.participantes.some((p) => p.assinada_em)
  const preenchido = preenchimento(a.dados)
  // Antigas (o escritório marcou e alguém já assinou) seguem como estão.
  const faltaPreencherTudo = !preenchido && !alguemAssinou
  const podePreencher = aberta && !!eu && !alguemAssinou
  const todosAssinaram = a.participantes.every((p) => p.assinada_em)
  // Medições: depois da minha assinatura (ou já lançadas por alguém).
  const verMedicoes =
    tipo === 'pet' && (!!eu?.assinada_em || !!medicoes.inicial || !!medicoes.apos || !eu)

  async function confirmar(imagem: Blob) {
    setErro(null)
    try {
      await assinar.mutateAsync(imagem)
      // PET: fica na tela para as medições; PT: pronto.
      if (tipo === 'pt') navigate('/pendencias')
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <>
      <PageHeader
        titulo={nomePermissao(a)}
        descricao={`${TITULO_TIPO[tipo]} · ${a.cliente_nome}${a.local ? ` · ${a.local}` : ''} · ${formatarData(a.data)}`}
        acoes={
          aberta && <BotaoCompartilhar tipo="permissao" alvoId={a.id} titulo={nomePermissao(a)} />
        }
      />
      <div className="flex flex-col gap-4">
        <Card>
          {a.descricao && <p className="font-semibold">{a.descricao}</p>}
          {a.endereco_texto && <p className="mt-1 text-sm text-texto-suave">{a.endereco_texto}</p>}
          {a.observacoes && (
            <p className="mt-3 text-sm whitespace-pre-line">
              <strong>Observações do escritório:</strong> {a.observacoes}
            </p>
          )}
        </Card>

        <Preenchimento a={a} podeEditar={podePreencher} />

        <div className="rounded-xl bg-amber-50 p-3 text-sm">
          <p className="font-bold text-alerta">Emergência: {EMERGENCIA.join(' · ')}</p>
        </div>

        <Card className="flex flex-col gap-3">
          <h2 className="font-bold">Quem assina</h2>
          <ul className="text-sm">
            {participantesDaPermissao(a).map((p) => (
              <li key={p.perfil_id}>
                {p.nome} · {p.assinada_em ? '✓ assinou' : 'falta assinar'}
              </li>
            ))}
          </ul>
          {!aberta ? (
            <Aviso tipo="erro">Esta permissão foi cancelada pelo escritório.</Aviso>
          ) : !eu ? (
            <Aviso tipo="erro">Você não está nesta permissão.</Aviso>
          ) : eu.assinada_em ? (
            <Aviso tipo="sucesso">
              Você assinou em {new Date(eu.assinada_em).toLocaleString('pt-BR')}.
              {tipo === 'pet' && !encerrada && ' Agora faça as medições de gás abaixo.'}
            </Aviso>
          ) : faltaPreencherTudo ? (
            <Aviso tipo="info">
              Preencha a {tipo.toUpperCase()} acima e toque em &quot;Gravar preenchimento&quot; para
              assinar.
            </Aviso>
          ) : (
            <>
              {tipo === 'pet' && (
                <p className="text-sm text-texto-suave">
                  Assine antes de começar as medições. Depois de assinar, as medições de gás
                  aparecem aqui embaixo.
                </p>
              )}
              <label className="flex items-start gap-3 rounded-xl border border-borda p-3">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0 accent-verde"
                  checked={li}
                  onChange={(e) => setLi(e.target.checked)}
                />
                <span className="text-sm">{tipo === 'pet' ? DECLARACAO_PET : DECLARACAO_PT}</span>
              </label>
              {erro && <Aviso tipo="erro">{erro}</Aviso>}
              {li ? (
                <Assinatura aoConfirmar={confirmar} ocupado={assinar.isPending} />
              ) : (
                <p className="text-sm text-texto-suave">Marque acima para assinar.</p>
              )}
            </>
          )}
        </Card>

        {verMedicoes && (
          <>
            <FormMedicao
              permissaoId={a.id}
              qual="inicial"
              titulo="2) Teste inicial da atmosfera"
              valor={medicoes.inicial}
              aberta={aberta && !encerrada && !!eu}
            />
            <FormMedicao
              permissaoId={a.id}
              qual="apos"
              titulo="6) Teste após ventilação e isolamento"
              valor={medicoes.apos}
              aberta={aberta && !encerrada && !!eu}
            />
            {aberta && eu?.assinada_em && (
              <Encerrar a={a} todosAssinaram={todosAssinaram} encerrada={encerrada} />
            )}
          </>
        )}
      </div>
    </>
  )
}

/** PET: depois das medições, encerra (fica concluída e as medições não mudam mais). */
function Encerrar({
  a,
  todosAssinaram,
  encerrada,
}: {
  a: Permissao
  todosAssinaram: boolean
  encerrada: boolean
}) {
  const navigate = useNavigate()
  const encerrar = useEncerrarPermissao(a.id)
  const [erro, setErro] = useState<string | null>(null)
  const medicoes = lerMedicoes(a.medicoes)
  const fora = foraDoLimite(medicoes.apos ?? medicoes.inicial)

  if (encerrada)
    return (
      <Aviso tipo="sucesso">
        PET encerrada
        {a.concluida_em && ` em ${new Date(a.concluida_em).toLocaleString('pt-BR')}`}.
      </Aviso>
    )

  async function confirmar() {
    setErro(null)
    try {
      await encerrar.mutateAsync()
      navigate('/pendencias')
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-bold">Encerrar a PET</h2>
      {!medicaoCompleta(medicoes.inicial) ? (
        <p className="text-sm text-texto-suave">
          Lance o teste inicial da atmosfera (horário, oxigênio e inflamáveis) para encerrar.
        </p>
      ) : !todosAssinaram ? (
        <p className="text-sm text-texto-suave">Falta alguém da equipe assinar para encerrar.</p>
      ) : (
        <>
          <p className="text-sm text-texto-suave">
            Encerre quando terminar as medições. Depois de encerrada, nada mais muda.
          </p>
          {fora.length > 0 && (
            <Aviso tipo="erro">
              {fora.join(' · ')}. Não entre no espaço confinado: ventile e meça de novo.
            </Aviso>
          )}
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <Button
            className="self-start"
            onClick={() => void confirmar()}
            disabled={encerrar.isPending}
          >
            {encerrar.isPending ? 'Encerrando…' : 'Encerrar PET'}
          </Button>
        </>
      )}
    </Card>
  )
}

/** O técnico marca cada item do modelo. Depois de gravar, mostra o resumo com "Corrigir". */
function Preenchimento({ a, podeEditar }: { a: Permissao; podeEditar: boolean }) {
  const tipo = a.tipo as TipoPermissao
  const preenchido = preenchimento(a.dados)
  const preencher = usePreencherPermissao(a.id)
  const [editando, setEditando] = useState(!preenchido && podeEditar)
  const [pet, setPet] = useState<DadosPet>(() => lerDadosPet(a.dados))
  const [pt, setPt] = useState<DadosPt>(() => lerDadosPt(a.dados))
  const [erro, setErro] = useState<string | null>(null)

  async function gravar() {
    setErro(null)
    const dados = tipo === 'pet' ? pet : pt
    const falta = faltaPreencher(tipo, dados)
    if (falta) return setErro(falta)
    try {
      await preencher.mutateAsync(dados)
      setEditando(false)
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  if (editando && podeEditar)
    return (
      <>
        <Aviso tipo="info">
          Preencha você mesmo, no local: marque cada item conforme o serviço de hoje.
        </Aviso>
        {tipo === 'pet' ? (
          <EditorPet d={pet} aoMudar={setPet} />
        ) : (
          <EditorPt d={pt} aoMudar={setPt} />
        )}
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void gravar()} disabled={preencher.isPending}>
            {preencher.isPending ? 'Gravando…' : 'Gravar preenchimento'}
          </Button>
          {preenchido && (
            <Button variante="fantasma" onClick={() => setEditando(false)}>
              Voltar
            </Button>
          )}
        </div>
      </>
    )

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-bold">Preenchimento</h2>
      {preenchido ? (
        <p className="text-sm text-texto-suave">
          Preenchida por {preenchido.por || 'técnico'} em{' '}
          {new Date(preenchido.em).toLocaleString('pt-BR')}
        </p>
      ) : (
        !podeEditar && <p className="text-sm text-texto-suave">Ainda não preenchida.</p>
      )}
      <ResumoPermissao a={a} />
      {podeEditar && (
        <Button variante="secundario" className="self-start" onClick={() => setEditando(true)}>
          {preenchido ? 'Corrigir' : 'Preencher'}
        </Button>
      )}
    </Card>
  )
}

function FormMedicao({
  permissaoId,
  qual,
  titulo,
  valor,
  aberta,
}: {
  permissaoId: string
  qual: 'inicial' | 'apos'
  titulo: string
  valor: Medicao | undefined
  aberta: boolean
}) {
  const registrar = useRegistrarMedicao(permissaoId)
  const [editando, setEditando] = useState(!valor)
  const [m, setM] = useState<Medicao>(() => ({ hora: agora(), ...valor }))
  const [erro, setErro] = useState<string | null>(null)
  const campos = CAMPOS_MEDICAO.filter((c) => qual === 'inicial' || !c.soInicial)
  const fora = foraDoLimite(editando ? m : valor)

  async function salvar() {
    setErro(null)
    if (!m.hora || !m.oxigenio || !m.inflamaveis)
      return setErro('Preencha pelo menos o horário, o oxigênio e os inflamáveis.')
    try {
      await registrar.mutateAsync({ qual, valores: m })
      setEditando(false)
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-bold">{titulo}</h2>
      {!editando && valor ? (
        <>
          <ul className="text-sm">
            <li>Horário: {valor.hora}</li>
            {campos.map((c) => (
              <li key={c.chave}>
                {c.nome}: <strong>{valor[c.chave] ? `${valor[c.chave]} ${c.unidade}` : '-'}</strong>
              </li>
            ))}
            {valor.supervisor && (
              <li className="text-texto-suave">Medido por {valor.supervisor}</li>
            )}
          </ul>
          {fora.length > 0 && <Aviso tipo="erro">{fora.join(' · ')}</Aviso>}
          {aberta && (
            <Button variante="secundario" className="self-start" onClick={() => setEditando(true)}>
              Corrigir
            </Button>
          )}
        </>
      ) : !aberta ? (
        <p className="text-sm text-texto-suave">Não lançado.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Horário" htmlFor={`med-${qual}-hora`}>
              <Input
                id={`med-${qual}-hora`}
                type="time"
                value={m.hora ?? ''}
                onChange={(e) => setM({ ...m, hora: e.target.value })}
              />
            </Campo>
            {campos.map((c) => (
              <Campo
                key={c.chave}
                rotulo={`${c.nome} (${c.unidade})`}
                htmlFor={`med-${qual}-${c.chave}`}
                dica={c.limite}
              >
                <Input
                  id={`med-${qual}-${c.chave}`}
                  inputMode="decimal"
                  value={m[c.chave] ?? ''}
                  onChange={(e) => setM({ ...m, [c.chave]: e.target.value })}
                />
              </Campo>
            ))}
          </div>
          {fora.length > 0 && <Aviso tipo="erro">{fora.join(' · ')}</Aviso>}
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <Button
            className="self-start"
            onClick={() => void salvar()}
            disabled={registrar.isPending}
          >
            {registrar.isPending ? 'Gravando…' : 'Gravar medição'}
          </Button>
        </>
      )}
    </Card>
  )
}
