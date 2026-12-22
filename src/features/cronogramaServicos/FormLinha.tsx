import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { mensagemDeErro } from '@/lib/erros'

import { useCliente } from '../clientes/api'
import { ClienteSeletor, type ClienteEscolhido } from '../clientes/ClienteSeletor'
import { EnderecoSeletor } from '../clientes/EnderecoSeletor'
import { useSalvarLinha } from './api'
import { capacidadesDe, CATEGORIAS, raizDoNome, type CategoriaLinha, type Linha } from './regras'

export function FormLinha({
  linha,
  categoriaInicial,
  todas,
  aoTerminar,
}: {
  linha: Linha | null
  categoriaInicial: CategoriaLinha
  todas: readonly Linha[]
  aoTerminar: () => void
}) {
  const salvar = useSalvarLinha()
  const [cliente, setCliente] = useState<ClienteEscolhido | null>(
    linha?.cliente_id ? { id: linha.cliente_id, nome: linha.cliente ?? '' } : null,
  )
  const [enderecoId, setEnderecoId] = useState(linha?.endereco_id ?? '')
  const [f, setF] = useState({
    categoria: linha?.categoria ?? categoriaInicial,
    nome: linha?.nome ?? '',
    itens: linha?.itens ?? '',
    quantidade: linha?.quantidade ? String(linha.quantidade) : '',
    filtro: linha?.filtro ?? '',
    meses: String(linha?.periodicidade_meses ?? 6),
    tipo: linha?.tipo ?? 'contrato',
    observacoes: linha?.observacoes ?? '',
    ativo: linha?.ativo ?? true,
  })
  const [ligarParecidas, setLigarParecidas] = useState(true)
  const muda = (parte: Partial<typeof f>) => setF((antes) => ({ ...antes, ...parte }))

  const dadosCliente = useCliente(cliente?.id ?? '')
  const enderecos = (cliente && dadosCliente.data?.enderecos.filter((e) => e.ativo)) || []
  const endereco = enderecoId || (enderecos.length === 1 ? enderecos[0].id : '')

  // As outras linhas do mesmo cliente que também estão sem ligação (etapas, outros serviços).
  const raiz = linha && !linha.cliente_id ? raizDoNome(linha.nome) : ''
  const parecidas = raiz
    ? todas.filter((l) => l.id !== linha!.id && !l.cliente_id && raizDoNome(l.nome) === raiz)
    : []

  const meses = Number(f.meses)
  const quantidade = f.quantidade ? Number(f.quantidade) : null
  const inteiroEntre = (n: number, min: number, max: number) =>
    Number.isInteger(n) && n >= min && n <= max
  const valido =
    f.nome.trim().length >= 2 &&
    inteiroEntre(meses, 1, 60) &&
    (quantidade === null || inteiroEntre(quantidade, 1, 999))

  function gravar() {
    const itens = f.itens.trim()
    salvar.mutate(
      {
        id: linha?.id,
        dados: {
          categoria: f.categoria,
          nome: f.nome.trim(),
          cliente_id: cliente?.id ?? null,
          endereco_id: cliente ? endereco || null : null,
          itens: itens || null,
          quantidade,
          capacidades: f.categoria === 'reservatorio' ? capacidadesDe(itens) : null,
          filtro: f.filtro.trim() || null,
          periodicidade_meses: meses,
          tipo: f.tipo,
          observacoes: f.observacoes.trim() || null,
          ativo: f.ativo,
        },
        ligarTambem: cliente && ligarParecidas ? parecidas.map((l) => l.id) : [],
      },
      { onSuccess: aoTerminar },
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Campo rotulo="Nome no cronograma" htmlFor="cs-nome">
        <Input
          id="cs-nome"
          maxLength={300}
          value={f.nome}
          onChange={(e) => muda({ nome: e.target.value })}
        />
      </Campo>
      <Campo
        rotulo="Cliente"
        htmlFor="cs-cliente"
        dica="Com o cliente ligado, a data muda sozinha quando a O.S é concluída."
      >
        <ClienteSeletor
          id="cs-cliente"
          valor={cliente}
          aoMudar={(c) => {
            setCliente(c)
            setEnderecoId('')
          }}
        />
      </Campo>
      {enderecos.length > 0 && (
        <Campo rotulo="Endereço" htmlFor="cs-endereco">
          <EnderecoSeletor
            id="cs-endereco"
            valor={endereco}
            enderecos={enderecos}
            aoMudar={setEnderecoId}
            textoVazio={enderecos.length === 1 ? null : 'Escolha…'}
          />
        </Campo>
      )}
      {cliente && parecidas.length > 0 && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-5 shrink-0 accent-verde"
            checked={ligarParecidas}
            onChange={(e) => setLigarParecidas(e.target.checked)}
          />
          <span>
            Ligar também{' '}
            {parecidas.length === 1 ? 'a outra linha' : `as outras ${parecidas.length} linhas`} com
            este nome:{' '}
            <span className="text-texto-suave">{parecidas.map((l) => l.nome).join('; ')}</span>
          </span>
        </label>
      )}
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Serviço" htmlFor="cs-categoria">
          <Select
            id="cs-categoria"
            value={f.categoria}
            onChange={(e) => muda({ categoria: e.target.value as CategoriaLinha })}
          >
            {CATEGORIAS.map((c) => (
              <option key={c.valor} value={c.valor}>
                {c.nome}
              </option>
            ))}
          </Select>
        </Campo>
        <Campo rotulo="Repetir a cada (meses)" htmlFor="cs-meses">
          <Input
            id="cs-meses"
            type="number"
            min={1}
            max={60}
            value={f.meses}
            onChange={(e) => muda({ meses: e.target.value })}
          />
        </Campo>
        <Campo rotulo="Quantidade" htmlFor="cs-qtd">
          <Input
            id="cs-qtd"
            type="number"
            min={1}
            max={999}
            value={f.quantidade}
            onChange={(e) => muda({ quantidade: e.target.value })}
          />
        </Campo>
        <Campo rotulo="Contrato ou avulso" htmlFor="cs-tipo">
          <Select
            id="cs-tipo"
            value={f.tipo}
            onChange={(e) => muda({ tipo: e.target.value as Linha['tipo'] })}
          >
            <option value="contrato">Contrato</option>
            <option value="avulsa">Avulso</option>
          </Select>
        </Campo>
      </div>
      <Campo
        rotulo="O que é feito"
        htmlFor="cs-itens"
        dica="Ex.: 02 - 2m³ e 01 - 5m³; 04 bebedouros"
      >
        <Input
          id="cs-itens"
          maxLength={500}
          value={f.itens}
          onChange={(e) => muda({ itens: e.target.value })}
        />
      </Campo>
      {f.categoria === 'bebedouro' && (
        <Campo rotulo="Filtro" htmlFor="cs-filtro">
          <Input
            id="cs-filtro"
            maxLength={120}
            value={f.filtro}
            onChange={(e) => muda({ filtro: e.target.value })}
          />
        </Campo>
      )}
      <Campo rotulo="Observações" htmlFor="cs-obs">
        <Textarea
          id="cs-obs"
          rows={3}
          maxLength={2000}
          value={f.observacoes}
          onChange={(e) => muda({ observacoes: e.target.value })}
        />
      </Campo>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          className="size-5 accent-verde"
          checked={f.ativo}
          onChange={(e) => muda({ ativo: e.target.checked })}
        />
        Ativo (desmarque se o contrato foi cancelado)
      </label>
      {salvar.isError && <Aviso tipo="erro">{mensagemDeErro(salvar.error)}</Aviso>}
      <Button disabled={!valido || salvar.isPending} onClick={gravar}>
        {salvar.isPending ? 'Salvando…' : 'Salvar'}
      </Button>
    </div>
  )
}
