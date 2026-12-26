# Backup

O plano gratuito do Supabase **não tem backup que possamos baixar**. Por isso o próprio projeto faz o
backup, pelo GitHub Actions:

- **Banco de dados:** todo dia às 3h.
- **Arquivos** (propostas, certificados, relatórios, fotos): todo dia às 4h, só o que é novo.

Os dois vão para o Google Drive da conta do sistema, na pasta `BACKUP ECO GESTAO (nao mexer)`:

- `<UNIDADE>/BANCO DE DADOS`: banco **criptografado**, guardado por 30 dias. Uma segunda cópia fica 5 dias
  no GitHub (Artifacts), que grátis guarda só 0,5 GB.
- `<UNIDADE>/<bucket>`: arquivos, sem criptografia. Nada é apagado de lá.

O backup roda num **repositório privado separado**, porque este repositório é público. Mesmo
criptografado, um backup com dados de clientes nunca deve ficar acessível a qualquer pessoa.

## Configuração (uma vez) ✋

1. **Crie um repositório privado** no GitHub: <https://github.com/new>, nome `eco-gestao-backup`,
   **Private**, marcando _Add a README file_.
2. **Copie três arquivos** para esse repositório (pelo site: _Add file → Create new file_, digite o
   caminho e cole o conteúdo):
   - [`docs/backup/backup-diario.yml`](backup/backup-diario.yml) → caminho
     `.github/workflows/backup-diario.yml`
   - [`docs/backup/backup-banco-drive.mjs`](backup/backup-banco-drive.mjs) → caminho `backup-banco-drive.mjs`
   - [`docs/backup/backup-drive.mjs`](backup/backup-drive.mjs) → caminho `backup-drive.mjs`
3. **Endereço de conexão do banco** (Supabase, projeto **prod**):
   - Clique em **Connect** (o ícone de tomada ao lado do nome do projeto) e use o endereço do
     **Shared pooler / Session pooler** (porta `5432`). O GitHub precisa desse tipo de conexão.
   - Copie o endereço, no formato
     `postgresql://postgres.xxxx:[YOUR-PASSWORD]@aws-1-sa-east-1.pooler.supabase.com:5432/postgres`,
     e troque `[YOUR-PASSWORD]` **inteiro, com os colchetes**, pela senha do banco.
   - A senha do banco **não é** a senha de entrar no Supabase: é a criada junto com o projeto. Se não
     tiver certeza dela, use **Reset database password** (na mesma janela do Connect) e crie uma só
     com letras e números. O sistema no ar não usa essa senha, então trocá-la não afeta nada.
   - Erro `password authentication failed` no backup = senha errada (ou colchetes sobrando).
4. **Chave secreta** (Supabase, projeto **prod** → Project Settings → API Keys → _Secret keys_ →
   crie uma chamada `backup`). Ela começa com `sb_secret_`.
5. No repositório **privado**: **Settings → Secrets and variables → Actions → New repository secret**.
   Crie estes segredos (e mais o `GOOGLE_DRIVE_CONTA`, um JSON com `client_id`, `client_secret` e
   `refresh_token` da conta do Drive):

   | Nome                  | Valor                                                                                                           |
   | --------------------- | --------------------------------------------------------------------------------------------------------------- |
   | `SUPABASE_DB_URL`     | o endereço do passo 3                                                                                           |
   | `SUPABASE_URL`        | `https://<ID do prod>.supabase.co`                                                                              |
   | `SUPABASE_SECRET_KEY` | a chave do passo 4                                                                                              |
   | `BACKUP_SENHA`        | uma senha longa, só para os backups. **Guarde no gerenciador de senhas**: sem ela não dá para abrir os backups. |

6. **Actions → Backup → Run workflow** para testar. Em poucos minutos devem aparecer dois ✔ verdes
   (`banco` e `arquivos`) e os arquivos `.gpg` no Google Drive e em **Artifacts**.

> Os segredos ficam guardados criptografados no GitHub e não aparecem nos registros da execução.
> A chave secreta e a senha do banco **nunca** vão para o repositório público nem para o chat.

## Unidade RS

O mesmo arquivo de backup também guarda o RS, com três segredos a mais, terminados em `_RS`
(`SUPABASE_DB_URL_RS`, `SUPABASE_URL_RS` e `SUPABASE_SECRET_KEY_RS`), do projeto `eco-gestao-rs`.
Veja [CONFIGURACAO-RS.md](CONFIGURACAO-RS.md), passo 7. Os arquivos saem com o nome da unidade
(`eco-gestao-sc-banco-...` e `eco-gestao-rs-banco-...`).

## Rotina

| Quando             | O quê                                                              |
| ------------------ | ------------------------------------------------------------------ |
| Todo dia (sozinho) | Backup do banco: Drive 30 dias, GitHub 5 dias                      |
| Todo dia (sozinho) | Backup dos arquivos novos no Drive                                 |
| Todo mês           | Baixe os backups mais recentes e guarde fora da nuvem (HD externo) |
| A cada 3 meses     | Teste de restauração no projeto **dev**                            |

Se uma execução falhar, o GitHub manda um e-mail para você e aparece um ✗ vermelho em **Actions**.

## Como abrir e restaurar um backup

```bash
# Banco: descriptografar (pede a BACKUP_SENHA) e restaurar (de preferência no dev, para conferir antes)
gpg --output eco-gestao.dump --decrypt eco-gestao-sc-banco-AAAA-MM-DD.dump.gpg
pg_restore --dbname "ENDEREÇO_DO_BANCO" --no-owner --clean --if-exists eco-gestao.dump

# Arquivos: estão abertos no Drive. O caminho original no Storage fica na descrição de cada arquivo
# (no nome, as barras viram "__").
```
