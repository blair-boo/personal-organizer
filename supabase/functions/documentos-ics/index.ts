// Feed de assinatura de calendário (.ics) dos vencimentos de Documentos >
// Pessoais (os de uma pessoa, os em comum e os vistos) e, nos links que pedem (`incluir_gatos`), das próximas vacinas e
// vermífugos dos gatos e, nos que pedem (`incluir_tarefas`), das próximas tarefas de
// manutenção e, nos que pedem (`incluir_iptu`), das parcelas do IPTU em aberto. Endpoint público (sem JWT do Supabase: quem busca essa URL é o
// servidor da Apple/Google, não um navegador logado), protegido por um token
// secreto na query string, conferido contra `documentos_calendario_feeds`.
// Cada feed pode filtrar por um subconjunto de pessoas (nenhuma linha em
// `documentos_calendario_feed_pessoas` = todas as que o dono do link vê). Só expõe título + pessoa +
// data: nunca número, campos ou anexos do documento, porque essa URL é mais
// fácil de vazar que uma sessão logada.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { eventosDoIptu, type EventoIptu, type LinhaDocumentoIptu, type LinhaParcelaIptu } from "./iptu.ts";
import { eventosDasTarefas, type EventoTarefa, type LinhaTarefa } from "./tarefas.ts";

interface LinhaVencimento {
  id: string;
  titulo: string;
  vencimento_calculada: string;
  aviso_dias: number | null;
  pessoa_id: string | null;
  participantes: string[] | null;
}

interface LinhaVisto {
  id: string;
  pessoa_id: string;
  pais: string;
  tipo: string | null;
  validade: string;
  aviso_dias: number | null;
}

interface LinhaPessoa {
  id: string;
  nome: string;
  participa_tarefas: boolean;
}

interface EventoDocumento {
  id: string;
  resumo: string;
  data: string;
  avisoDias: number;
}

interface LinhaGato {
  id: string;
  nome: string;
}

interface LinhaVacina {
  id: string;
  gato_id: string;
  vacina: string;
  data: string;
  proxima_data: string | null;
}

interface LinhaVermifugo {
  id: string;
  gato_id: string;
  data: string;
  produto: string;
  proxima_data: string | null;
}

interface EventoGato {
  id: string;
  resumo: string;
  data: string;
}

// Quantos dias antes da data o aviso do calendário toca (mesmo valor do app, src/lib/gatos.ts).
const DIAS_DE_AVISO_GATOS = 3;

function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

// Mesma regra do quadro "Próximas" do app: de cada vacina conta só a aplicação mais
// recente e, do vermífugo, a mais recente de cada gato.
function eventosDosGatos(gatos: LinhaGato[], vacinas: LinhaVacina[], vermifugos: LinhaVermifugo[]): EventoGato[] {
  const nomePorGato = new Map(gatos.map((g) => [g.id, g.nome]));
  const ultimaVacina = new Map<string, LinhaVacina>();
  for (const v of vacinas) {
    const chave = `${v.gato_id}|${normalizar(v.vacina)}`;
    const atual = ultimaVacina.get(chave);
    if (!atual || v.data > atual.data) ultimaVacina.set(chave, v);
  }
  const ultimoVermifugo = new Map<string, LinhaVermifugo>();
  for (const v of vermifugos) {
    const atual = ultimoVermifugo.get(v.gato_id);
    if (!atual || v.data > atual.data) ultimoVermifugo.set(v.gato_id, v);
  }
  const eventos: EventoGato[] = [];
  for (const v of ultimaVacina.values()) {
    const nome = nomePorGato.get(v.gato_id);
    if (nome && v.proxima_data) eventos.push({ id: `vacina-${v.id}`, resumo: `Vacina ${v.vacina.trim()} de ${nome}`, data: v.proxima_data });
  }
  for (const v of ultimoVermifugo.values()) {
    const nome = nomePorGato.get(v.gato_id);
    if (nome && v.proxima_data) eventos.push({ id: `vermifugo-${v.id}`, resumo: `Vermífugo (${v.produto.trim()}) de ${nome}`, data: v.proxima_data });
  }
  return eventos;
}

function juntarNomes(nomes: string[]): string {
  return nomes.length < 2 ? nomes.join("") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** "Passaporte de Ana", "Certidão de Casamento de Ana e Bia" e "Visto Canadá (Visitante) de Ana". */
function eventosDosDocumentos(documentos: LinhaVencimento[], vistos: LinhaVisto[], pessoas: LinhaPessoa[]): EventoDocumento[] {
  const eventos: EventoDocumento[] = [];
  const nomes = (ids: string[]) => juntarNomes(pessoas.filter((p) => ids.includes(p.id)).map((p) => p.nome));
  for (const d of documentos) {
    const quem = nomes(d.participantes ?? (d.pessoa_id ? [d.pessoa_id] : []));
    if (quem) eventos.push({ id: d.id, resumo: `${d.titulo} de ${quem}`, data: d.vencimento_calculada, avisoDias: d.aviso_dias ?? 0 });
  }
  for (const v of vistos) {
    const quem = nomes([v.pessoa_id]);
    if (quem) eventos.push({ id: `visto-${v.id}`, resumo: `Visto ${v.pais}${v.tipo ? ` (${v.tipo})` : ""} de ${quem}`, data: v.validade, avisoDias: v.aviso_dias ?? 0 });
  }
  return eventos;
}

function escaparTexto(texto: string): string {
  return texto.replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\n/g, "\\n");
}

function formatarDataIcs(dataIso: string): string {
  return dataIso.replaceAll("-", "");
}

function formatarCarimboIcs(data: Date): string {
  return data.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

function gerarIcs(nomeFeed: string, eventosDocumentos: EventoDocumento[], eventosGatos: EventoGato[], eventosTarefas: EventoTarefa[]): string {
  const agora = formatarCarimboIcs(new Date());
  const eventos = eventosDocumentos.map((evento) => {
    const gatilho = evento.avisoDias > 0 ? `-P${evento.avisoDias}D` : "PT0S";
    const resumo = escaparTexto(evento.resumo);
    return [
      "BEGIN:VEVENT",
      `UID:${evento.id}@personal-organizer`,
      `DTSTAMP:${agora}`,
      `DTSTART;VALUE=DATE:${formatarDataIcs(evento.data)}`,
      `SUMMARY:${resumo}`,
      "BEGIN:VALARM",
      `TRIGGER:${gatilho}`,
      "ACTION:DISPLAY",
      `DESCRIPTION:${resumo}`,
      "END:VALARM",
      "END:VEVENT",
    ].join("\r\n");
  });
  const eventosDeGatos = eventosGatos.map((evento) => {
    const resumo = escaparTexto(evento.resumo);
    return [
      "BEGIN:VEVENT",
      `UID:${evento.id}@personal-organizer`,
      `DTSTAMP:${agora}`,
      `DTSTART;VALUE=DATE:${formatarDataIcs(evento.data)}`,
      `SUMMARY:${resumo}`,
      "BEGIN:VALARM",
      `TRIGGER:-P${DIAS_DE_AVISO_GATOS}D`,
      "ACTION:DISPLAY",
      `DESCRIPTION:${resumo}`,
      "END:VALARM",
      "END:VEVENT",
    ].join("\r\n");
  });
  const eventosDeTarefas = eventosTarefas.map((evento) => {
    const resumo = escaparTexto(evento.resumo);
    return [
      "BEGIN:VEVENT",
      `UID:${evento.id}@personal-organizer`,
      `DTSTAMP:${agora}`,
      `DTSTART;VALUE=DATE:${formatarDataIcs(evento.data)}`,
      `SUMMARY:${resumo}`,
      "END:VEVENT",
    ].join("\r\n");
  });
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Personal Organizer//Documentos Pessoais//PT",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:Documentos vencendo: ${escaparTexto(nomeFeed)}`,
    ...eventos,
    ...eventosDeGatos,
    ...eventosDeTarefas,
    "END:VCALENDAR",
  ].join("\r\n");
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  if (!token) {
    return new Response("Token não informado.", { status: 404 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const { data: feed, error: erroFeed } = await supabase
    .from("documentos_calendario_feeds")
    .select("id, nome, incluir_gatos, incluir_tarefas, incluir_iptu, criado_por")
    .eq("token", token)
    .single();

  if (erroFeed || !feed) {
    return new Response("Não encontrado.", { status: 404 });
  }

  const { data: pessoasFeed, error: erroPessoasFeed } = await supabase
    .from("documentos_calendario_feed_pessoas")
    .select("pessoa_id")
    .eq("feed_id", feed.id);

  if (erroPessoasFeed) {
    return new Response("Erro ao buscar pessoas do link.", { status: 500 });
  }

  const pessoaIds = (pessoasFeed ?? []).map((p) => p.pessoa_id);

  // A chave de serviço passa por cima da RLS: o link só mostra o que o dono dele pode ver no app
  // (os documentos dele, os da família, os que liberaram para ele, e as abas liberadas). Ver calendario_escopo.
  const { data: escopo, error: erroEscopo } = await supabase.rpc("calendario_escopo", { p_usuario: feed.criado_por });
  if (erroEscopo || !escopo) {
    return new Response("Erro ao conferir as permissões do link.", { status: 500 });
  }
  const { pessoas: pessoasPermitidas, em_comum: emComumPermitidos, gatos: podeVerGatos, tarefas: podeVerTarefas, iptu: podeVerIptu } = escopo as {
    pessoas: string[];
    em_comum: string[];
    gatos: boolean;
    tarefas: boolean;
    iptu: boolean;
  };
  const pessoasDosDocumentos = pessoasPermitidas.filter((id) => pessoaIds.length === 0 || pessoaIds.includes(id));

  const { data: pessoas, error: erroPessoas } = await supabase
    .from("documentos_pessoas")
    .select("id, nome, participa_tarefas")
    .eq("tipo", "pessoa")
    .order("ordem")
    .order("nome");
  if (erroPessoas) {
    return new Response("Erro ao buscar as pessoas.", { status: 500 });
  }

  const documentosAVencer = () =>
    supabase
      .from("documentos")
      .select("id, titulo, vencimento_calculada, aviso_dias, pessoa_id, participantes")
      .eq("area", "pessoais")
      .eq("aviso_vencimento", true)
      .not("vencimento_calculada", "is", null);
  const [dePessoas, emComum, vistos] = await Promise.all([
    documentosAVencer().in("pessoa_id", pessoasDosDocumentos),
    documentosAVencer().in("id", emComumPermitidos),
    supabase
      .from("documentos_vistos")
      .select("id, pessoa_id, pais, tipo, validade, aviso_dias")
      .eq("aviso_vencimento", true)
      .not("validade", "is", null)
      .in("pessoa_id", pessoasDosDocumentos),
  ]);
  if (dePessoas.error || emComum.error || vistos.error) {
    return new Response("Erro ao buscar vencimentos.", { status: 500 });
  }
  // O em comum entra se alguma das pessoas do link participa dele.
  const emComumDoLink = (emComum.data as LinhaVencimento[]).filter(
    (d) => pessoaIds.length === 0 || (d.participantes ?? []).some((id) => pessoaIds.includes(id))
  );
  const eventosDocumentos = eventosDosDocumentos([...(dePessoas.data as LinhaVencimento[]), ...emComumDoLink], vistos.data as LinhaVisto[], pessoas as LinhaPessoa[]);

  let eventosGatos: EventoGato[] = [];
  if (feed.incluir_gatos && podeVerGatos) {
    const [gatos, vacinas, vermifugos] = await Promise.all([
      supabase.from("gatos").select("id, nome"),
      supabase.from("gato_vacinas").select("id, gato_id, vacina, data, proxima_data"),
      supabase.from("gato_vermifugos").select("id, gato_id, data, produto, proxima_data"),
    ]);
    if (gatos.error || vacinas.error || vermifugos.error) {
      return new Response("Erro ao buscar os gatos.", { status: 500 });
    }
    eventosGatos = eventosDosGatos(gatos.data as LinhaGato[], vacinas.data as LinhaVacina[], vermifugos.data as LinhaVermifugo[]);
  }

  let eventosTarefas: EventoTarefa[] = [];
  if (feed.incluir_tarefas && podeVerTarefas) {
    const [tarefas, classificacoes] = await Promise.all([
      supabase
        .from("tarefas_manutencao")
        .select("id, nome, frequencia_dias, ultima_execucao, proxima_a_partir_de, adiada_ate, responsavel_tipo, responsavel_pessoa_id, ativo")
        .eq("ativo", true),
      supabase.from("tarefa_classificacoes").select("tarefa_id, tags_itens(nome)"),
    ]);
    if (tarefas.error || classificacoes.error) {
      return new Response("Erro ao buscar as tarefas.", { status: 500 });
    }
    const comodos = new Map<string, string[]>();
    for (const linha of classificacoes.data as unknown as { tarefa_id: string; tags_itens: { nome: string } | null }[]) {
      if (!linha.tags_itens) continue;
      comodos.set(linha.tarefa_id, [...(comodos.get(linha.tarefa_id) ?? []), linha.tags_itens.nome]);
    }
    const participantes = (pessoas as LinhaPessoa[]).filter((p) => p.participa_tarefas).map((p) => p.id);
    // "Hoje" no fuso de Brasília, que é o de quem usa o app.
    const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
    eventosTarefas = eventosDasTarefas(tarefas.data as LinhaTarefa[], comodos, participantes, pessoaIds, hoje);
  }

  let eventosIptu: EventoIptu[] = [];
  if (feed.incluir_iptu && podeVerIptu) {
    const documentosIptu = await supabase.from("documentos").select("id, titulo, aviso_dias").eq("area", "apartamento").eq("modelo", "iptu");
    if (documentosIptu.error) {
      return new Response("Erro ao buscar o IPTU.", { status: 500 });
    }
    const parcelas = await supabase
      .from("documentos_parcelas")
      .select("id, documento_id, numero, vencimento, paga_em")
      .in("documento_id", documentosIptu.data.map((d) => d.id));
    if (parcelas.error) {
      return new Response("Erro ao buscar as parcelas do IPTU.", { status: 500 });
    }
    eventosIptu = eventosDoIptu(documentosIptu.data as LinhaDocumentoIptu[], parcelas.data as LinhaParcelaIptu[]);
  }

  const ics = gerarIcs(feed.nome, [...eventosDocumentos, ...eventosIptu], eventosGatos, eventosTarefas);

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="documentos-vencimentos.ics"',
      "Cache-Control": "public, max-age=3600",
    },
  });
});
