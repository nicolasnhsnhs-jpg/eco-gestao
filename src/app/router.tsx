import { createBrowserRouter, Navigate, Outlet } from 'react-router'

import { AgendaDiaPage } from '@/features/agenda/AgendaDiaPage'
import {
  AvaliacaoFormPage,
  AvaliacaoPage,
  AvaliacoesPage,
} from '@/features/avaliacoes/AvaliacaoPages'
import {
  PedidoAvaliacaoFormPage,
  PedidosAvaliacaoPage,
} from '@/features/avaliacoes/PedidosAvaliacao'
import { PreencherAvaliacaoPage } from '@/features/avaliacoes/PreencherAvaliacaoPage'
import { PresencaPage } from '@/features/agenda/PresencaPage'
import { AtestadosPage } from '@/features/agenda/AtestadosPage'
import { CronogramaPage } from '@/features/cronograma/CronogramaPage'
import { CronogramaServicosPage } from '@/features/cronogramaServicos/CronogramaServicosPage'
import { AprFormPage, AprPage, AprsPage, DocumentosLayout } from '@/features/documentos/AprPages'
import { ComunicacaoFormPage, ComunicacoesPage } from '@/features/documentos/ComunicacaoPages'
import {
  DocumentacaoEmpresaPage,
  DocumentacaoFuncionariosPage,
} from '@/features/documentacao/DocumentacaoPages'
import { EnviarDocumentacaoPage } from '@/features/documentacao/EnviarDocumentacaoPage'
import { OperadoresPage } from '@/features/documentos/OperadoresPage'
import { AssinarAprPage, PendenciasPage } from '@/features/documentos/PendenciasPages'
import { AssinarPermissaoPage } from '@/features/documentos/PermissaoAssinarPage'
import {
  PermissaoFormPage,
  PermissaoPage,
  PermissoesPage,
} from '@/features/documentos/PermissaoPages'
import { AgendaTvPage } from '@/features/agenda/AgendaTvPage'
import { AdministrativoLayout } from '@/features/administrativo/AdministrativoLayout'
import { AssinaturaPage } from '@/features/administrativo/assinatura/AssinaturaPage'
import { EstoquePage } from '@/features/estoque/EstoquePage'
import { PedidoMaterialPage } from '@/features/estoque/PedidoMaterialPage'
import { EmailsEnviadosPage } from '@/features/emails/EmailsEnviadosPage'
import { LicitacoesPage } from '@/features/licitacoes/LicitacoesPage'
import { PregaoPage } from '@/features/licitacoes/PregaoPage'
import { MultasPage } from '@/features/multas/MultasPage'
import { GestaoPontoPage } from '@/features/ponto/GestaoPontoPage'
import { PontoPage } from '@/features/ponto/PontoPage'
import { AvisosPage } from '@/features/avisos/AvisosPage'
import { CrmPage } from '@/features/crm/CrmPage'
import { NotificacoesPage } from '@/features/crm/NotificacoesPage'
import { CadastroPage } from '@/features/auth/CadastroPage'
import { CompartilhadoPage } from '@/features/compartilhar/CompartilhadoPage'
import { DefinirSenhaPage } from '@/features/auth/DefinirSenhaPage'
import { EntrarPage } from '@/features/auth/EntrarPage'
import { EsqueciSenhaPage } from '@/features/auth/EsqueciSenhaPage'
import {
  ExigeGestaoPonto,
  ExigePapel,
  ExigeVerMultas,
  ExigeVerValores,
  RotaProtegida,
} from '@/features/auth/RotaProtegida'
import { ClienteFichaPage } from '@/features/clientes/ClienteFichaPage'
import { ClienteFormPage } from '@/features/clientes/ClienteFormPage'
import { ClientesPage } from '@/features/clientes/ClientesPage'
import { AFaturarPage } from '@/features/financeiro/AFaturarPage'
import { AntecipacoesPage } from '@/features/financeiro/AntecipacoesPage'
import { CadastrosPage } from '@/features/financeiro/CadastrosPage'
import { CartoesPage } from '@/features/financeiro/CartoesPage'
import { ControleContratosPage } from '@/features/financeiro/ControleContratosPage'
import { ContasFixasPage } from '@/features/financeiro/ContasFixasPage'
import { FaturamentoPage } from '@/features/financeiro/FaturamentoPage'
import { FinanceiroLayout } from '@/features/financeiro/FinanceiroLayout'
import { InvestimentosPage } from '@/features/financeiro/InvestimentosPage'
import { LancamentoFormPage } from '@/features/financeiro/LancamentoFormPage'
import { LancamentosPage } from '@/features/financeiro/LancamentosPage'
import { NotaFiscalFormPage } from '@/features/financeiro/NotaFiscalFormPage'
import { NotasFiscaisPage } from '@/features/financeiro/NotasFiscaisPage'
import { PainelPage } from '@/features/financeiro/PainelPage'
import { PlanilhaFaturamentoPage } from '@/features/financeiro/PlanilhaFaturamentoPage'
import { RecibosPage } from '@/features/financeiro/RecibosPage'
import { PropostaFormPage } from '@/features/propostas/PropostaFormPage'
import { PropostaPage } from '@/features/propostas/PropostaPage'
import { PropostasAgendadasPage } from '@/features/propostas/PropostasAgendadasPage'
import { PropostasLayout, PropostasPage } from '@/features/propostas/PropostasPage'
import { VencimentosAvulsosPage } from '@/features/propostas/VencimentosAvulsosPage'
import { VendasDoMesPage } from '@/features/propostas/VendasDoMesPage'
import { ServicoFormPage } from '@/features/servicos/ServicoFormPage'
import { ServicoPage } from '@/features/servicos/ServicoPage'
import {
  AgendaPage,
  ServicosLayout,
  TiposServicoPage,
  VencimentosPage,
} from '@/features/servicos/ServicosPages'
import { DescricaoContratoFormPage } from '@/features/clientes/DescricaoContratoFormPage'
import { ContratoFormPage } from '@/features/contratos/ContratoFormPage'
import { ContratoPage, ContratosPage } from '@/features/contratos/ContratosPages'
import { ComissoesPage } from '@/features/financeiro/ComissoesPage'
import { MinhasComissoesPage } from '@/features/financeiro/MinhasComissoesPage'
import { InicioPage } from '@/features/inicio/InicioPage'
import { ExecucaoPage } from '@/features/os/operador/ExecucaoPage'
import { OsFormPage } from '@/features/os/OsFormPage'
import { OsListaPage } from '@/features/os/OsListaPage'
import { TreinamentoOsPage } from '@/features/os/TreinamentoOsPage'
import { OsPage } from '@/features/os/OsPage'
import { ModeloNovoPage, ModeloOsPage, ModelosOsPage } from '@/features/os/ModelosOsPages'
import { RotaPage } from '@/features/os/RotasPages'
import { CalculadoraPage } from '@/features/orcamentos/CalculadoraPage'
import { CustosPage } from '@/features/orcamentos/CustosPage'
import { OrcamentosLayout } from '@/features/orcamentos/OrcamentosLayout'
import { UsuariosPage } from '@/features/usuarios/UsuariosPage'
import { AssinaturasCertificadoPage } from '@/features/certificados/AssinaturasCertificadoPage'
import { CertificadoFormPage } from '@/features/certificados/CertificadoFormPage'
import { CertificadosPage } from '@/features/certificados/CertificadosPage'
import { ProdutosCertificadoPage } from '@/features/certificados/ProdutosCertificadoPage'
import { RelatoriosPage } from '@/features/relatorios/RelatoriosPage'
import {
  PAPEIS,
  PAPEIS_ACESSO_TOTAL,
  PAPEIS_CERTIFICADOS,
  PAPEIS_ESCRITORIO_OS,
  PAPEIS_GESTAO,
  PAPEIS_RELATORIOS,
  PAPEIS_VER_CERTIFICADOS,
} from '@/lib/papeis'

import { AppLayout } from './AppLayout'
import { ErroPage } from './ErroPage'
import { NaoEncontradaPage } from './NaoEncontradaPage'

/** Quem trabalha com propostas, serviços e contratos. */
const COMERCIAL = [...PAPEIS_GESTAO, 'vendedor' as const]

export const router = createBrowserRouter([
  // Telas sem login
  { path: '/entrar', element: <EntrarPage /> },
  { path: '/esqueci-senha', element: <EsqueciSenhaPage /> },
  { path: '/definir-senha', element: <DefinirSenhaPage /> },
  // Link de cadastro que o admin manda no grupo; a conta só entra depois de aprovada.
  { path: '/cadastro/:codigo', element: <CadastroPage /> },
  // Link de acompanhamento que o operador manda ao cliente (O.S, PET, PT): só para ver.
  { path: '/c/:codigo', element: <CompartilhadoPage /> },

  // Agenda do dia na TV: tela cheia, sem o menu do sistema.
  {
    path: '/agenda-tv',
    element: (
      <RotaProtegida>
        <ExigePapel papeis={COMERCIAL}>
          <AgendaTvPage />
        </ExigePapel>
      </RotaProtegida>
    ),
    errorElement: <ErroPage />,
  },

  // Telas do sistema (exigem login)
  {
    element: (
      <RotaProtegida>
        <AppLayout />
      </RotaProtegida>
    ),
    errorElement: <ErroPage />,
    children: [
      { index: true, element: <InicioPage /> },
      // Controle de ponto: todos batem; a gestão confere e ajusta (o banco também barra).
      { path: 'ponto', element: <PontoPage /> },
      {
        path: 'ponto/gestao',
        element: (
          <ExigeGestaoPonto>
            <GestaoPontoPage />
          </ExigeGestaoPonto>
        ),
      },
      // Atendimento pelo WhatsApp. Quem pode entrar é decidido na própria página (permissão no perfil).
      // Sala de produtos: o técnico pede/retira/devolve; o Administrador cuida do estoque.
      { path: 'material', element: <PedidoMaterialPage /> },
      {
        path: 'estoque',
        element: (
          <ExigePapel papeis={['admin']}>
            <EstoquePage />
          </ExigePapel>
        ),
      },
      { path: 'crm', element: <CrmPage /> },
      { path: 'crm/notificacoes', element: <NotificacoesPage /> },
      { path: 'crm/:conversaId', element: <CrmPage /> },
      {
        path: 'clientes',
        element: (
          <ExigePapel papeis={PAPEIS.filter((p) => p !== 'operador')}>
            <Outlet />
          </ExigePapel>
        ),
        children: [
          { index: true, element: <ClientesPage /> },
          { path: 'novo', element: <ClienteFormPage /> },
          { path: ':id', element: <ClienteFichaPage /> },
          { path: ':id/editar', element: <ClienteFormPage /> },
          { path: ':id/descricao-contrato', element: <DescricaoContratoFormPage /> },
        ],
      },
      {
        path: 'os',
        children: [
          {
            index: true,
            element: (
              <ExigePapel papeis={PAPEIS_ESCRITORIO_OS}>
                <OsListaPage />
              </ExigePapel>
            ),
          },
          {
            path: 'nova',
            element: (
              <ExigePapel papeis={PAPEIS_ESCRITORIO_OS}>
                <OsFormPage />
              </ExigePapel>
            ),
          },
          ...(
            [
              ['avaliacoes', <AvaliacoesPage key="lista" />],
              ['avaliacoes/nova', <AvaliacaoFormPage key="nova" />],
              ['avaliacoes/:id', <AvaliacaoPage key="ver" />],
              ['avaliacoes/:id/editar', <AvaliacaoFormPage key="editar" />],
            ] as const
          ).map(([path, pagina]) => ({
            path,
            element: <ExigePapel papeis={PAPEIS_ESCRITORIO_OS}>{pagina}</ExigePapel>,
          })),
          {
            path: 'treinamento',
            element: (
              <ExigePapel papeis={PAPEIS_GESTAO}>
                <TreinamentoOsPage />
              </ExigePapel>
            ),
          },
          {
            path: 'modelos',
            element: (
              <ExigePapel papeis={PAPEIS_ESCRITORIO_OS}>
                <ModelosOsPage />
              </ExigePapel>
            ),
          },
          {
            path: 'modelos/novo',
            element: (
              <ExigePapel papeis={PAPEIS_ESCRITORIO_OS}>
                <ModeloNovoPage />
              </ExigePapel>
            ),
          },
          {
            path: 'rotas/:id',
            element: (
              <ExigePapel papeis={PAPEIS_ESCRITORIO_OS}>
                <RotaPage />
              </ExigePapel>
            ),
          },
          {
            path: 'modelos/:id',
            element: (
              <ExigePapel papeis={PAPEIS_ESCRITORIO_OS}>
                <ModeloOsPage />
              </ExigePapel>
            ),
          },
          {
            path: ':id',
            element: (
              <ExigePapel papeis={PAPEIS.filter((p) => p !== 'operador')}>
                <OsPage />
              </ExigePapel>
            ),
          },
          {
            path: ':id/executar',
            element: (
              <ExigePapel papeis={['operador', 'admin', 'administrativo']}>
                <ExecucaoPage />
              </ExigePapel>
            ),
          },
        ],
      },
      // O.S de avaliação: o técnico preenche (o escritório também pode).
      { path: 'avaliacao/:id', element: <PreencherAvaliacaoPage /> },
      // O operador só olha a agenda do dia (sem as outras abas de Serviços).
      {
        path: 'agenda-do-dia',
        element: (
          <ExigePapel papeis={['operador']}>
            <AgendaDiaPage />
          </ExigePapel>
        ),
      },
      {
        path: 'pendencias',
        element: (
          <ExigePapel papeis={['operador', 'admin', 'administrativo']}>
            <Outlet />
          </ExigePapel>
        ),
        children: [
          { index: true, element: <PendenciasPage /> },
          { path: 'apr/:id', element: <AssinarAprPage /> },
          { path: 'permissao/:id', element: <AssinarPermissaoPage /> },
        ],
      },
      {
        path: 'documentos',
        element: (
          <ExigePapel papeis={COMERCIAL}>
            <Outlet />
          </ExigePapel>
        ),
        children: [
          {
            element: <DocumentosLayout />,
            children: [
              { index: true, element: <AprsPage /> },
              { path: 'comunicacoes', element: <ComunicacoesPage /> },
              { path: 'permissoes', element: <PermissoesPage /> },
              { path: 'operadores', element: <OperadoresPage /> },
              { path: 'funcionarios', element: <DocumentacaoFuncionariosPage /> },
              { path: 'empresa', element: <DocumentacaoEmpresaPage /> },
            ],
          },
          { path: 'permissoes/nova/:tipo', element: <PermissaoFormPage /> },
          { path: 'permissoes/:id', element: <PermissaoPage /> },
          { path: 'permissoes/:id/editar', element: <PermissaoFormPage /> },
          { path: 'comunicacoes/nova', element: <ComunicacaoFormPage /> },
          { path: 'comunicacoes/:id', element: <ComunicacaoFormPage /> },
          { path: 'apr/nova', element: <AprFormPage /> },
          { path: 'apr/:id', element: <AprPage /> },
          { path: 'apr/:id/editar', element: <AprFormPage /> },
        ],
      },
      {
        // Mandar a documentação dos técnicos/empresa ao cliente: SAC, ADM e vendedores.
        path: 'documentacao/enviar',
        element: (
          <ExigePapel papeis={[...PAPEIS_GESTAO, 'vendedor', 'recepcao']}>
            <EnviarDocumentacaoPage />
          </ExigePapel>
        ),
      },
      {
        path: 'usuarios',
        element: (
          <ExigePapel papeis={['admin']}>
            <UsuariosPage />
          </ExigePapel>
        ),
      },
      {
        // Licitações do PNCP: só o Administrador (nem o ADM principal, nem o financeiro).
        path: 'licitacoes',
        element: (
          <ExigePapel papeis={['admin']}>
            <LicitacoesPage />
          </ExigePapel>
        ),
      },
      {
        // Resumo do pregão e documentos para rever no dia da disputa.
        path: 'licitacoes/:id',
        element: (
          <ExigePapel papeis={['admin']}>
            <PregaoPage />
          </ExigePapel>
        ),
      },
      {
        path: 'financeiro',
        element: (
          <ExigePapel papeis={PAPEIS_ACESSO_TOTAL}>
            <FinanceiroLayout />
          </ExigePapel>
        ),
        children: [
          { index: true, element: <PainelPage /> },
          { path: 'a-faturar', element: <AFaturarPage /> },
          { path: 'lancamentos', element: <LancamentosPage /> },
          { path: 'lancamentos/novo', element: <LancamentoFormPage /> },
          { path: 'lancamentos/:id', element: <LancamentoFormPage /> },
          { path: 'antecipacoes', element: <AntecipacoesPage /> },
          { path: 'notas', element: <NotasFiscaisPage /> },
          { path: 'notas/nova', element: <NotaFiscalFormPage /> },
          { path: 'notas/:id', element: <NotaFiscalFormPage /> },
          { path: 'recibos', element: <RecibosPage /> },
          { path: 'faturamento', element: <FaturamentoPage /> },
          { path: 'planilha', element: <PlanilhaFaturamentoPage /> },
          { path: 'planilha/contratos', element: <ControleContratosPage /> },
          { path: 'emails', element: <EmailsEnviadosPage setor="financeiro" /> },
          { path: 'contas-fixas', element: <ContasFixasPage /> },
          { path: 'investimentos', element: <InvestimentosPage /> },
          { path: 'cartoes', element: <CartoesPage /> },
          { path: 'comissoes', element: <ComissoesPage /> },
          { path: 'cadastros', element: <CadastrosPage /> },
        ],
      },
      {
        path: 'propostas',
        element: (
          <ExigePapel papeis={COMERCIAL}>
            <Outlet />
          </ExigePapel>
        ),
        children: [
          {
            element: <PropostasLayout />,
            children: [
              { index: true, element: <PropostasPage /> },
              { path: 'agendadas', element: <PropostasAgendadasPage /> },
              {
                path: 'vendas',
                element: (
                  <ExigeVerValores>
                    <VendasDoMesPage />
                  </ExigeVerValores>
                ),
              },
              { path: 'vencimentos', element: <VencimentosAvulsosPage /> },
              { path: 'avaliacao', element: <PedidosAvaliacaoPage /> },
              { path: 'avaliacao/novo', element: <PedidoAvaliacaoFormPage key="novo" /> },
              { path: 'avaliacao/:id', element: <PedidoAvaliacaoFormPage key="editar" /> },
              { path: 'emails', element: <EmailsEnviadosPage setor="comercial" /> },
              {
                path: 'nova',
                element: (
                  <ExigeVerValores>
                    <PropostaFormPage />
                  </ExigeVerValores>
                ),
              },
            ],
          },
          { path: ':id', element: <PropostaPage /> },
          {
            path: ':id/editar',
            element: (
              <ExigeVerValores>
                <PropostaFormPage />
              </ExigeVerValores>
            ),
          },
        ],
      },
      {
        path: 'servicos',
        element: (
          <ExigePapel papeis={COMERCIAL}>
            <Outlet />
          </ExigePapel>
        ),
        children: [
          {
            element: <ServicosLayout />,
            children: [
              { index: true, element: <AgendaPage /> },
              { path: 'dia', element: <AgendaDiaPage /> },
              { path: 'presenca', element: <PresencaPage /> },
              { path: 'atestados', element: <AtestadosPage /> },
              {
                path: 'cronograma',
                element: (
                  <ExigePapel papeis={PAPEIS_ESCRITORIO_OS}>
                    <CronogramaPage />
                  </ExigePapel>
                ),
              },
              {
                path: 'contratos',
                element: (
                  <ExigePapel papeis={PAPEIS_ESCRITORIO_OS}>
                    <CronogramaServicosPage />
                  </ExigePapel>
                ),
              },
              { path: 'vencimentos', element: <VencimentosPage /> },
              {
                path: 'tipos',
                element: (
                  <ExigePapel papeis={PAPEIS_GESTAO}>
                    <TiposServicoPage />
                  </ExigePapel>
                ),
              },
            ],
          },
          { path: 'novo', element: <ServicoFormPage /> },
          { path: ':id', element: <ServicoPage /> },
          { path: ':id/editar', element: <ServicoFormPage /> },
        ],
      },
      {
        path: 'contratos',
        element: (
          <ExigePapel papeis={COMERCIAL}>
            <Outlet />
          </ExigePapel>
        ),
        children: [
          { index: true, element: <ContratosPage /> },
          {
            path: 'novo',
            element: (
              <ExigeVerValores>
                <ContratoFormPage />
              </ExigeVerValores>
            ),
          },
          { path: ':id', element: <ContratoPage /> },
          {
            path: ':id/editar',
            element: (
              <ExigeVerValores>
                <ContratoFormPage />
              </ExigeVerValores>
            ),
          },
        ],
      },
      {
        path: 'orcamentos',
        element: (
          <ExigePapel papeis={['admin', 'administrativo', 'vendedor']}>
            <ExigeVerValores>
              <OrcamentosLayout />
            </ExigeVerValores>
          </ExigePapel>
        ),
        children: [
          { index: true, element: <CalculadoraPage /> },
          {
            path: 'custos',
            element: (
              <ExigePapel papeis={['admin']}>
                <CustosPage />
              </ExigePapel>
            ),
          },
        ],
      },
      {
        path: 'comissoes',
        element: (
          <ExigePapel papeis={['vendedor']}>
            <MinhasComissoesPage />
          </ExigePapel>
        ),
      },
      {
        path: 'administrativo',
        element: (
          <ExigePapel papeis={PAPEIS_GESTAO}>
            <AdministrativoLayout />
          </ExigePapel>
        ),
        children: [
          { index: true, element: <Navigate to="emails" replace /> },
          { path: 'emails', element: <EmailsEnviadosPage setor="administrativo" /> },
          { path: 'assinatura', element: <AssinaturaPage /> },
        ],
      },
      {
        path: 'certificados',
        element: (
          <ExigePapel papeis={PAPEIS_VER_CERTIFICADOS}>
            <Outlet />
          </ExigePapel>
        ),
        children: [
          // O vendedor só vê a lista e baixa o PDF; o resto é de quem emite.
          { index: true, element: <CertificadosPage /> },
          {
            element: (
              <ExigePapel papeis={PAPEIS_CERTIFICADOS}>
                <Outlet />
              </ExigePapel>
            ),
            children: [
              { path: 'novo', element: <CertificadoFormPage /> },
              { path: 'produtos', element: <ProdutosCertificadoPage /> },
              { path: 'assinaturas', element: <AssinaturasCertificadoPage /> },
              { path: ':id', element: <CertificadoFormPage /> },
            ],
          },
        ],
      },
      {
        path: 'relatorios',
        element: (
          <ExigePapel papeis={PAPEIS_RELATORIOS}>
            <RelatoriosPage />
          </ExigePapel>
        ),
      },
      {
        path: 'multas',
        element: (
          <ExigeVerMultas>
            <MultasPage />
          </ExigeVerMultas>
        ),
      },
      { path: 'avisos', element: <AvisosPage /> },
      { path: '*', element: <NaoEncontradaPage /> },
    ],
  },
])
