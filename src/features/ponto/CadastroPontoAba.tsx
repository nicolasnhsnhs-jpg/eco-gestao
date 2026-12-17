import { Crosshair, MapPin, Pencil, ScanFace, Search, Smartphone, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Modal } from '@/components/ui/Modal'
import { formatarData, formatarDataHora, hojeISO } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { NOME_DO_PAPEL, type Papel } from '@/lib/papeis'

import {
  pegarPosicao,
  useAparelhos,
  useApagarLiberacao,
  useApagarLocal,
  useApagarRosto,
  useCadastrarRosto,
  useCriarCelularPonto,
  useFuncionariosPonto,
  useLiberacoes,
  useLocais,
  useMudarAparelho,
  usePessoasAtivas,
  useSalvarFuncionario,
  useSalvarLiberacao,
  useSalvarLocal,
  type FuncionarioPonto,
  type LocalPonto,
} from './api'
import { Camera, type CameraRef } from './Camera'
import { buscarEndereco, lerCoordenadas, type ResultadoEndereco } from './enderecoLocal'
import { TermoRosto } from './PontoPage'
import { hhmm, minutosDe, saidaDoCadastro, textoHorario } from './regras'

/**
 * Horário da empresa, igual para todos, segunda a sexta: 07:45–12:00 / 13:20–17:30
 * (8h25 = 42h05 por semana; decidido 17/12, valendo desde 16/12). Antes 07:30 (8h40 =
 * 43h20: a conta 42 ÷ 5 = 8,4 foi lida como 8h40, mas 8,4 h = 8h24). A sexta pode ter
 * saída própria no cadastro (a jornada é por dia). Antes ainda havia Operacional e
 * Administrativo.
 */
export const HORARIO_PADRAO = {
  entrada: '07:45',
  saida_intervalo: '12:00',
  volta_intervalo: '13:20',
  saida: '17:30',
  saida_sexta: '17:30',
} as const

/** "07:45–12:00 · 13:20–17:30" do horário padrão (com a sexta à parte, se for outra). */
export const TEXTO_HORARIO_PADRAO = `${HORARIO_PADRAO.entrada}–${HORARIO_PADRAO.saida_intervalo} · ${HORARIO_PADRAO.volta_intervalo}–${HORARIO_PADRAO.saida}${(HORARIO_PADRAO.saida_sexta as string) === HORARIO_PADRAO.saida ? '' : ` (sex até ${HORARIO_PADRAO.saida_sexta})`}`

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export function CadastroPontoAba() {
  return (
    <div className="flex flex-col gap-8">
      <Funcionarios />
      <Locais />
      <Aparelhos />
      <Liberacoes />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Funcionários
// ---------------------------------------------------------------------------
export type Edicao = Partial<FuncionarioPonto> & { perfil_id: string }

function Funcionarios() {
  const funcionarios = useFuncionariosPonto()
  const pessoas = usePessoasAtivas()
  const [editando, setEditando] = useState<Edicao | null>(null)
  const [rosto, setRosto] = useState<{ id: string; nome: string } | null>(null)
  const apagarRosto = useApagarRosto()
  const nomes = new Map((pessoas.data ?? []).map((p) => [p.id, p]))
  const cadastrados = new Set((funcionarios.data ?? []).map((f) => f.perfil_id))
  const aparelhos = useAparelhos()
  const celulares = new Set((aparelhos.data ?? []).map((a) => a.perfil_id))
  const fora = (pessoas.data ?? []).filter(
    (p) => p.ativo && !cadastrados.has(p.id) && !celulares.has(p.id),
  )

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">Funcionários no ponto</h2>
          <p className="text-sm text-texto-suave">Horário de cada um, CPF e empregador (CNPJ).</p>
        </div>
        {fora.length > 0 && (
          <Select
            aria-label="Incluir funcionário"
            className="w-auto"
            value=""
            onChange={(e) =>
              e.target.value &&
              setEditando({
                perfil_id: e.target.value,
                ...HORARIO_PADRAO,
                jornada: jornadaPadrao(HORARIO_PADRAO),
              })
            }
          >
            <option value="">+ Incluir funcionário…</option>
            {fora.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome} ({NOME_DO_PAPEL[p.papel as Papel] ?? p.papel})
              </option>
            ))}
          </Select>
        )}
      </div>
      {funcionarios.isError && <Aviso tipo="erro">{mensagemDeErro(funcionarios.error)}</Aviso>}
      {apagarRosto.isError && <Aviso tipo="erro">{mensagemDeErro(apagarRosto.error)}</Aviso>}
      {funcionarios.isPending && <Carregando />}
      <div className="grid gap-2 sm:grid-cols-2">
        {funcionarios.data
          ?.map((f) => ({ f, nome: nomes.get(f.perfil_id)?.nome ?? '—' }))
          .sort((a, b) => a.nome.localeCompare(b.nome))
          .map(({ f, nome }) => (
            <Card key={f.perfil_id} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <p className="font-semibold">{nome}</p>
                {!f.ativo && <Etiqueta>Fora do ponto</Etiqueta>}
                {f.rosto ? (
                  <Etiqueta cor="verde">Rosto ok</Etiqueta>
                ) : (
                  <Etiqueta cor="alerta">Sem rosto</Etiqueta>
                )}
              </div>
              <p className="text-sm text-texto-suave tabular-nums">
                {textoHorario(f)}
                {' · '}
                {SEMANA.filter((_, i) => Number((f.jornada as Record<string, number>)[i]) > 0).join(
                  ', ',
                )}
              </p>
              {f.empregador_cnpj && (
                <p className="text-xs text-texto-suave">
                  Empregador: {f.empregador_nome || f.empregador_cnpj}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  variante="secundario"
                  className="min-h-9 text-sm"
                  onClick={() => setEditando(f)}
                >
                  <Pencil className="size-4" aria-hidden /> Editar
                </Button>
                <Button
                  variante="secundario"
                  className="min-h-9 text-sm"
                  onClick={() => setRosto({ id: f.perfil_id, nome })}
                >
                  <ScanFace className="size-4" aria-hidden />{' '}
                  {f.rosto ? 'Trocar rosto' : 'Cadastrar rosto'}
                </Button>
                {f.rosto && (
                  <Button
                    variante="fantasma"
                    className="min-h-9 text-sm"
                    onClick={() =>
                      confirm(`Apagar o rosto de ${nome}? Ele cadastra de novo no celular.`) &&
                      apagarRosto.mutate(f.perfil_id)
                    }
                  >
                    Apagar rosto
                  </Button>
                )}
              </div>
            </Card>
          ))}
      </div>
      {editando && (
        <EditarFuncionario
          inicial={editando}
          nome={nomes.get(editando.perfil_id)?.nome ?? ''}
          aoFechar={() => setEditando(null)}
        />
      )}
      {rosto && <CadastrarRostoDe pessoa={rosto} aoFechar={() => setRosto(null)} />}
    </section>
  )
}

export function jornadaPadrao(
  h: {
    entrada: string
    saida_intervalo: string
    volta_intervalo: string
    saida: string
    /** Saída na sexta (vazio = a mesma dos outros dias). */
    saida_sexta?: string
  },
  dias = [1, 2, 3, 4, 5],
) {
  const manha = minutosDe(h.saida_intervalo) - minutosDe(h.entrada)
  const total = manha + (minutosDe(h.saida) - minutosDe(h.volta_intervalo))
  const sexta = h.saida_sexta
    ? manha + (minutosDe(h.saida_sexta) - minutosDe(h.volta_intervalo))
    : total
  return Object.fromEntries(
    [0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), dias.includes(d) ? (d === 5 ? sexta : total) : 0]),
  )
}

export function EditarFuncionario({
  inicial,
  nome,
  aoFechar,
  aoSalvar = aoFechar,
}: {
  inicial: Edicao
  nome: string
  aoFechar: () => void
  /** Depois de salvar (padrão: fecha). */
  aoSalvar?: () => void
}) {
  const salvar = useSalvarFuncionario()
  const [f, setF] = useState({
    entrada: (inicial.entrada ?? HORARIO_PADRAO.entrada).slice(0, 5),
    saida_intervalo: (inicial.saida_intervalo ?? HORARIO_PADRAO.saida_intervalo).slice(0, 5),
    volta_intervalo: (inicial.volta_intervalo ?? HORARIO_PADRAO.volta_intervalo).slice(0, 5),
    saida: (inicial.saida ?? HORARIO_PADRAO.saida).slice(0, 5),
    // A sexta sai da jornada gravada (ex.: 8h → 17:00); sem cadastro, a do padrão.
    saida_sexta:
      inicial.jornada && inicial.entrada && inicial.saida_intervalo && inicial.volta_intervalo
        ? saidaDoCadastro(
            {
              jornada: inicial.jornada,
              entrada: inicial.entrada,
              saida_intervalo: inicial.saida_intervalo,
              volta_intervalo: inicial.volta_intervalo,
              saida: inicial.saida ?? HORARIO_PADRAO.saida,
            },
            5,
          )
        : HORARIO_PADRAO.saida_sexta,
    dias: Object.entries(
      (inicial.jornada as Record<string, number> | undefined) ?? jornadaPadrao(HORARIO_PADRAO),
    )
      .filter(([, m]) => Number(m) > 0)
      .map(([d]) => Number(d)),
    cpf: inicial.cpf ?? '',
    empregador_nome: inicial.empregador_nome ?? '',
    empregador_cnpj: inicial.empregador_cnpj ?? '',
    limite_extra_min: inicial.limite_extra_min ?? 120,
    ativo: inicial.ativo ?? true,
  })
  const mudar = (p: Partial<typeof f>) => setF((v) => ({ ...v, ...p }))
  const jornada = jornadaPadrao(f, f.dias)
  const porDia = Math.max(...Object.values(jornada))
  const semana = Object.values(jornada).reduce((s, m) => s + m, 0)

  return (
    <Modal aberto aoFechar={aoFechar} titulo={nome}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          const intervalo = minutosDe(f.volta_intervalo) - minutosDe(f.saida_intervalo)
          salvar.mutate(
            {
              perfil_id: inicial.perfil_id,
              entrada: f.entrada,
              saida_intervalo: f.saida_intervalo,
              volta_intervalo: f.volta_intervalo,
              saida: f.saida,
              intervalo_min: Math.max(0, Math.min(240, intervalo)),
              jornada,
              cpf: f.cpf.replace(/\D/g, '') || null,
              empregador_nome: f.empregador_nome.trim(),
              empregador_cnpj: f.empregador_cnpj.replace(/\D/g, '') || null,
              limite_extra_min: f.limite_extra_min,
              ativo: f.ativo,
            },
            { onSuccess: aoSalvar },
          )
        }}
      >
        <div className="flex flex-wrap gap-2">
          <Button
            variante="secundario"
            className="min-h-9 text-sm"
            onClick={() => mudar({ ...HORARIO_PADRAO })}
          >
            Horário padrão ({TEXTO_HORARIO_PADRAO})
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Entrada">
            <Input
              type="time"
              value={f.entrada}
              onChange={(e) => mudar({ entrada: e.target.value })}
              required
            />
          </Campo>
          <Campo rotulo="Saída almoço">
            <Input
              type="time"
              value={f.saida_intervalo}
              onChange={(e) => mudar({ saida_intervalo: e.target.value })}
              required
            />
          </Campo>
          <Campo rotulo="Volta almoço">
            <Input
              type="time"
              value={f.volta_intervalo}
              onChange={(e) => mudar({ volta_intervalo: e.target.value })}
              required
            />
          </Campo>
          <Campo rotulo="Saída">
            <Input
              type="time"
              value={f.saida}
              onChange={(e) => mudar({ saida: e.target.value })}
              required
            />
          </Campo>
          <Campo rotulo="Saída na sexta" dica="Igual à saída se a sexta for como os outros dias.">
            <Input
              type="time"
              value={f.saida_sexta}
              onChange={(e) => mudar({ saida_sexta: e.target.value })}
              required
            />
          </Campo>
        </div>
        <fieldset className="flex flex-wrap gap-3">
          <legend className="mb-1 text-sm font-semibold">
            Dias de trabalho ({hhmm(porDia)} por dia · {hhmm(semana)} na semana)
          </legend>
          {SEMANA.map((s, i) => (
            <label key={s} className="flex items-center gap-1 text-sm">
              <input
                type="checkbox"
                className="accent-verde"
                checked={f.dias.includes(i)}
                onChange={(e) =>
                  mudar({ dias: e.target.checked ? [...f.dias, i] : f.dias.filter((d) => d !== i) })
                }
              />
              {s}
            </label>
          ))}
        </fieldset>
        <Campo rotulo="CPF" dica="Sai no espelho do mês.">
          <Input
            inputMode="numeric"
            value={f.cpf}
            onChange={(e) => mudar({ cpf: e.target.value })}
            placeholder="000.000.000-00"
          />
        </Campo>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Empregador (razão social)" dica="Vazio = a empresa desta unidade.">
            <Input
              value={f.empregador_nome}
              onChange={(e) => mudar({ empregador_nome: e.target.value })}
            />
          </Campo>
          <Campo rotulo="CNPJ do empregador">
            <Input
              inputMode="numeric"
              value={f.empregador_cnpj}
              onChange={(e) => mudar({ empregador_cnpj: e.target.value })}
            />
          </Campo>
        </div>
        <Campo
          rotulo="Limite de hora extra por dia (minutos)"
          dica="Passou disso, o dia fica em vermelho. A CLT permite até 120."
        >
          <Input
            type="number"
            min={0}
            max={600}
            value={f.limite_extra_min}
            onChange={(e) => mudar({ limite_extra_min: Number(e.target.value) })}
          />
        </Campo>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-verde"
            checked={f.ativo}
            onChange={(e) => mudar({ ativo: e.target.checked })}
          />
          Bate ponto
        </label>
        {salvar.isError && <Aviso tipo="erro">{mensagemDeErro(salvar.error)}</Aviso>}
        <Button type="submit" disabled={salvar.isPending}>
          {salvar.isPending ? 'Salvando…' : 'Salvar'}
        </Button>
      </form>
    </Modal>
  )
}

export function CadastrarRostoDe({
  pessoa,
  aoFechar,
}: {
  pessoa: { id: string; nome: string }
  aoFechar: () => void
}) {
  const camera = useRef<CameraRef>(null)
  const cadastrar = useCadastrarRosto()
  const [aceito, setAceito] = useState(false)
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Rosto de ${pessoa.nome}`}>
      <div className="flex flex-col gap-3">
        {!aceito ? (
          <TermoRosto aoConcordar={() => setAceito(true)} />
        ) : (
          <>
            <Camera ref={camera} />
            {cadastrar.isError && <Aviso tipo="erro">{mensagemDeErro(cadastrar.error)}</Aviso>}
            <Button
              className="min-h-12"
              disabled={cadastrar.isPending}
              onClick={async () => {
                const foto = await camera.current?.tirar()
                if (foto) cadastrar.mutate({ perfilId: pessoa.id, foto }, { onSuccess: aoFechar })
              }}
            >
              <ScanFace className="size-4" aria-hidden />{' '}
              {cadastrar.isPending ? 'Cadastrando…' : 'Tirar foto e cadastrar'}
            </Button>
          </>
        )}
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Locais
// ---------------------------------------------------------------------------
function Locais() {
  const locais = useLocais()
  const apagar = useApagarLocal()
  const [editando, setEditando] = useState<Partial<LocalPonto> | null>(null)
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">Local da empresa</h2>
          <p className="text-sm text-texto-suave">
            O ponto só vale dentro do raio (ou na internet da empresa).
          </p>
        </div>
        <Button variante="secundario" onClick={() => setEditando({ nome: 'Sede', raio_m: 150 })}>
          + Novo local
        </Button>
      </div>
      {locais.isError && <Aviso tipo="erro">{mensagemDeErro(locais.error)}</Aviso>}
      {locais.data?.length === 0 && (
        <Aviso tipo="erro">Nenhum local cadastrado: ninguém consegue bater o ponto ainda.</Aviso>
      )}
      {locais.data?.map((l) => (
        <Card key={l.id} className="flex flex-wrap items-center gap-3">
          <div className="flex-1">
            <p className="font-semibold">
              {l.nome} {!l.ativo && <Etiqueta>Inativo</Etiqueta>}
            </p>
            <p className="text-sm text-texto-suave">
              Raio de {l.raio_m} m · {l.latitude.toFixed(5)}, {l.longitude.toFixed(5)}
              {l.ips.length > 0 && ` · IP ${l.ips.join(', ')}`}
            </p>
          </div>
          <Button variante="secundario" className="min-h-9 text-sm" onClick={() => setEditando(l)}>
            Editar
          </Button>
          <Button
            variante="fantasma"
            className="min-h-9 text-sm"
            onClick={() => confirm(`Apagar ${l.nome}?`) && apagar.mutate(l.id)}
          >
            <Trash2 className="size-4" aria-label="Apagar" />
          </Button>
        </Card>
      ))}
      {editando && <EditarLocal inicial={editando} aoFechar={() => setEditando(null)} />}
    </section>
  )
}

function EditarLocal({
  inicial,
  aoFechar,
}: {
  inicial: Partial<LocalPonto>
  aoFechar: () => void
}) {
  const salvar = useSalvarLocal()
  const [l, setL] = useState({
    nome: inicial.nome ?? '',
    latitude: inicial.latitude != null ? String(inicial.latitude) : '',
    longitude: inicial.longitude != null ? String(inicial.longitude) : '',
    raio_m: inicial.raio_m ?? 150,
    ips: (inicial.ips ?? []).join(', '),
    ativo: inicial.ativo ?? true,
  })
  const [pegando, setPegando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [endereco, setEndereco] = useState('')
  const [buscando, setBuscando] = useState(false)
  const [achados, setAchados] = useState<ResultadoEndereco[] | null>(null)
  const mudar = (p: Partial<typeof l>) => setL((v) => ({ ...v, ...p }))
  const lat = Number(l.latitude.replace(',', '.'))
  const lon = Number(l.longitude.replace(',', '.'))
  const temPosicao = l.latitude.trim() !== '' && l.longitude.trim() !== '' && !isNaN(lat + lon)

  async function buscar() {
    if (endereco.trim().length < 5) return
    // Coordenadas ou link do Google Maps colados no campo: usa direto.
    const colado = lerCoordenadas(endereco)
    if (colado) {
      mudar({ latitude: colado.latitude.toFixed(6), longitude: colado.longitude.toFixed(6) })
      setAchados(null)
      return setAviso('Coordenadas preenchidas. Confira em "Ver no mapa".')
    }
    setBuscando(true)
    setAviso(null)
    try {
      const lista = await buscarEndereco(endereco)
      setAchados(lista)
      if (lista.length === 0)
        setAviso(
          'Não achei esse endereço. Tente só rua, número e cidade, ou cole as coordenadas do Google Maps.',
        )
    } catch (e) {
      setAviso(mensagemDeErro(e))
    } finally {
      setBuscando(false)
    }
  }

  function escolher(r: ResultadoEndereco) {
    mudar({ latitude: r.latitude.toFixed(6), longitude: r.longitude.toFixed(6) })
    setAchados(null)
    setAviso('Local escolhido. Confira em "Ver no mapa" se o ponto caiu em cima da empresa.')
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={inicial.id ? 'Editar local' : 'Novo local'}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          salvar.mutate(
            {
              ...(inicial.id ? { id: inicial.id } : {}),
              nome: l.nome,
              latitude: Number(l.latitude.replace(',', '.')),
              longitude: Number(l.longitude.replace(',', '.')),
              raio_m: l.raio_m,
              ips: l.ips.split(/[\s,;]+/).filter(Boolean),
              ativo: l.ativo,
            },
            { onSuccess: aoFechar },
          )
        }}
      >
        <Campo rotulo="Nome" obrigatorio>
          <Input value={l.nome} onChange={(e) => mudar({ nome: e.target.value })} required />
        </Campo>
        <Campo
          rotulo="Endereço da empresa"
          dica="Rua, número e cidade. Ou cole as coordenadas do Google Maps (botão direito no prédio → clicar nos números) ou o link."
        >
          <div className="flex gap-2">
            <Input
              value={endereco}
              onChange={(e) => setEndereco(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void buscar()
                }
              }}
              placeholder="Rua Exemplo, 100, Canoas RS"
            />
            <Button
              variante="secundario"
              disabled={buscando || endereco.trim().length < 5}
              onClick={() => void buscar()}
            >
              <Search className="size-4" aria-hidden /> {buscando ? 'Buscando…' : 'Buscar'}
            </Button>
          </div>
        </Campo>
        {achados && achados.length > 0 && (
          <ul className="flex flex-col gap-1 rounded-xl border border-borda p-1">
            {achados.map((r) => (
              <li key={`${r.latitude},${r.longitude}`}>
                <button
                  type="button"
                  onClick={() => escolher(r)}
                  className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-lima-claro"
                >
                  {r.nome}
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button
          variante="secundario"
          disabled={pegando}
          onClick={async () => {
            setPegando(true)
            const p = await pegarPosicao()
            setPegando(false)
            if (!p) return setAviso('Não consegui pegar a localização. Permita o GPS no navegador.')
            mudar({ latitude: p.latitude.toFixed(6), longitude: p.longitude.toFixed(6) })
            setAchados(null)
            setAviso(
              `Localização pega com precisão de ${p.precisao} m. Faça isto dentro da empresa.`,
            )
          }}
        >
          <Crosshair className="size-4" aria-hidden />{' '}
          {pegando ? 'Pegando…' : 'Usar a minha localização agora'}
        </Button>
        {aviso && <Aviso tipo="info">{aviso}</Aviso>}
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Latitude" obrigatorio>
            <Input
              value={l.latitude}
              onChange={(e) => mudar({ latitude: e.target.value })}
              required
            />
          </Campo>
          <Campo rotulo="Longitude" obrigatorio>
            <Input
              value={l.longitude}
              onChange={(e) => mudar({ longitude: e.target.value })}
              required
            />
          </Campo>
        </div>
        {temPosicao && (
          <a
            href={`https://www.google.com/maps?q=${lat},${lon}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-sm font-semibold text-verde-escuro underline"
          >
            <MapPin className="size-4" aria-hidden /> Ver no mapa
          </a>
        )}
        <Campo rotulo="Raio (metros)" dica="Entre 100 e 150 m cobre o pátio e a margem do GPS.">
          <Input
            type="number"
            min={30}
            max={2000}
            value={l.raio_m}
            onChange={(e) => mudar({ raio_m: Number(e.target.value) })}
          />
        </Campo>
        <Campo
          rotulo="IP da internet da empresa (opcional)"
          dica="Batida pelo Wi-Fi da empresa vale mesmo com GPS ruim. Só use se o IP for fixo."
        >
          <Input
            value={l.ips}
            onChange={(e) => mudar({ ips: e.target.value })}
            placeholder="200.100.50.25"
          />
        </Campo>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-verde"
            checked={l.ativo}
            onChange={(e) => mudar({ ativo: e.target.checked })}
          />{' '}
          Ativo
        </label>
        {salvar.isError && <Aviso tipo="erro">{mensagemDeErro(salvar.error)}</Aviso>}
        <Button type="submit" disabled={salvar.isPending}>
          {salvar.isPending ? 'Salvando…' : 'Salvar'}
        </Button>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Celular da empresa
// ---------------------------------------------------------------------------
function Aparelhos() {
  const aparelhos = useAparelhos()
  const pessoas = usePessoasAtivas()
  const mudar = useMudarAparelho()
  const [criando, setCriando] = useState(false)
  const nomes = new Map((pessoas.data ?? []).map((p) => [p.id, p.nome]))
  const ligados = new Set((aparelhos.data ?? []).map((a) => a.perfil_id))
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-bold">Celular fixo da empresa</h2>
        <p className="text-sm text-texto-suave">
          Crie aqui o usuário do celular fixo (ex.: "Ponto escritório RS") e entre com ele no
          celular. Nele, o app abre direto no ponto e reconhece quem é pelo rosto.
        </p>
      </div>
      <Button className="min-h-10 self-start text-sm" onClick={() => setCriando(true)}>
        <Smartphone className="size-4" aria-hidden /> Criar usuário do celular fixo
      </Button>
      {criando && <CriarCelularPonto aoFechar={() => setCriando(false)} />}
      {mudar.isError && <Aviso tipo="erro">{mensagemDeErro(mudar.error)}</Aviso>}
      {aparelhos.data?.map((a) => (
        <Card key={a.perfil_id} className="flex items-center gap-3">
          <Smartphone className="size-5 text-verde" aria-hidden />
          <p className="flex-1 font-semibold">{nomes.get(a.perfil_id) ?? '—'}</p>
          <Button
            variante="fantasma"
            className="min-h-9 text-sm"
            onClick={() => mudar.mutate({ perfilId: a.perfil_id, ligar: false })}
          >
            Tirar
          </Button>
        </Card>
      ))}
      <Select
        aria-label="Marcar usuário como celular da empresa"
        className="w-auto self-start"
        value=""
        onChange={(e) => e.target.value && mudar.mutate({ perfilId: e.target.value, ligar: true })}
      >
        <option value="">+ Marcar outro usuário como celular da empresa…</option>
        {pessoas.data
          ?.filter((p) => p.ativo && !ligados.has(p.id))
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
      </Select>
    </section>
  )
}

/** Cria o login do celular fixo ("ponto.xxx") e já marca como celular da empresa. */
function CriarCelularPonto({ aoFechar }: { aoFechar: () => void }) {
  const criar = useCriarCelularPonto()
  const [nome, setNome] = useState('Ponto escritório')
  const [login, setLogin] = useState('escritorio')
  const [senha, setSenha] = useState('')
  const [pronto, setPronto] = useState<string | null>(null)
  const loginLimpo = login
    .trim()
    .toLowerCase()
    .replace(/^ponto\./, '')

  return (
    <Modal aberto aoFechar={aoFechar} titulo="Usuário do celular fixo">
      {pronto ? (
        <div className="flex flex-col gap-3">
          <Aviso tipo="sucesso">Usuário criado e já marcado como celular da empresa.</Aviso>
          <p className="text-sm">
            No celular, entre no sistema com o login <b className="font-mono">{pronto}</b> e a senha
            que você definiu. Depois abra a tela do ponto (no quiosque, deixe o endereço terminando
            em <b className="font-mono">/ponto</b>).
          </p>
          <Button onClick={aoFechar}>Fechar</Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            criar.mutate(
              { nome, login: loginLimpo, senha },
              { onSuccess: (r) => setPronto(r.login) },
            )
          }}
        >
          <p className="text-sm text-texto-suave">
            É um usuário só para o celular da parede: não é técnico e não aparece nas listas de
            técnicos. Não manda e-mail.
          </p>
          <Campo rotulo="Nome" dica="Ex.: Ponto escritório RS">
            <Input value={nome} onChange={(e) => setNome(e.target.value)} required />
          </Campo>
          <Campo rotulo="Login" dica={`Entra no celular como ponto.${loginLimpo || '…'}`}>
            <div className="flex items-center gap-1">
              <span className="font-mono text-sm text-texto-suave">ponto.</span>
              <Input
                value={loginLimpo}
                autoCapitalize="none"
                autoComplete="off"
                onChange={(e) => setLogin(e.target.value)}
                required
              />
            </div>
          </Campo>
          <Campo rotulo="Senha" dica="Pelo menos 8 caracteres. Anote: é a do celular.">
            <Input
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              minLength={8}
              required
            />
          </Campo>
          {criar.isError && <Aviso tipo="erro">{mensagemDeErro(criar.error)}</Aviso>}
          <Button type="submit" disabled={criar.isPending}>
            {criar.isPending ? 'Criando…' : 'Criar e marcar como celular da empresa'}
          </Button>
        </form>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Liberações (bater fora da empresa)
// ---------------------------------------------------------------------------
function Liberacoes() {
  const liberacoes = useLiberacoes()
  const funcionarios = useFuncionariosPonto()
  const pessoas = usePessoasAtivas()
  const salvar = useSalvarLiberacao()
  const apagar = useApagarLiberacao()
  const nomes = new Map((pessoas.data ?? []).map((p) => [p.id, p.nome]))
  const [nova, setNova] = useState({ perfil_id: '', inicio: hojeISO(), fim: hojeISO(), motivo: '' })

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-bold">Liberar para bater fora da empresa</h2>
        <p className="text-sm text-texto-suave">
          Quem está numa linha de viagem na Agenda do dia já é liberado sozinho. Use isto para os
          outros casos (curso, cliente direto, etc.).
        </p>
      </div>
      <form
        className="grid gap-2 sm:grid-cols-[1fr_auto_auto_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault()
          salvar.mutate(nova, { onSuccess: () => setNova((v) => ({ ...v, motivo: '' })) })
        }}
      >
        <Select
          aria-label="Funcionário"
          value={nova.perfil_id}
          onChange={(e) => setNova({ ...nova, perfil_id: e.target.value })}
          required
        >
          <option value="">Funcionário…</option>
          {funcionarios.data
            ?.filter((f) => f.ativo)
            .map((f) => (
              <option key={f.perfil_id} value={f.perfil_id}>
                {nomes.get(f.perfil_id) ?? '—'}
              </option>
            ))}
        </Select>
        <Input
          type="date"
          aria-label="De"
          value={nova.inicio}
          onChange={(e) => setNova({ ...nova, inicio: e.target.value })}
          required
        />
        <Input
          type="date"
          aria-label="Até"
          value={nova.fim}
          min={nova.inicio}
          onChange={(e) => setNova({ ...nova, fim: e.target.value })}
          required
        />
        <Input
          aria-label="Motivo"
          placeholder="Motivo"
          value={nova.motivo}
          onChange={(e) => setNova({ ...nova, motivo: e.target.value })}
          required
          minLength={2}
        />
        <Button type="submit" disabled={salvar.isPending}>
          Liberar
        </Button>
      </form>
      {salvar.isError && <Aviso tipo="erro">{mensagemDeErro(salvar.error)}</Aviso>}
      {liberacoes.data?.map((l) => (
        <Card key={l.id} className="flex items-center gap-3 text-sm">
          <p className="flex-1">
            <b>{nomes.get(l.perfil_id) ?? '—'}</b> · {formatarData(l.inicio)}
            {l.fim !== l.inicio && ` a ${formatarData(l.fim)}`} · {l.motivo}
            <span className="block text-xs text-texto-suave">
              criada {formatarDataHora(l.criado_em)}
            </span>
          </p>
          <Button variante="fantasma" className="min-h-9" onClick={() => apagar.mutate(l.id)}>
            <Trash2 className="size-4" aria-label="Tirar liberação" />
          </Button>
        </Card>
      ))}
    </section>
  )
}
