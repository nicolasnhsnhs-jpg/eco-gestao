-- Ponto: todo funcionário vê os feriados (no "Meu ponto", feriado não conta como falta).
create policy "todos veem feriados" on public.feriados for select to authenticated
  using (privado.meu_papel() is not null);
