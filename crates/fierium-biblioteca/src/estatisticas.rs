//! Estatísticas e metas (M8): sessões de leitura, o resumo da tela de Estatísticas e as metas.
//! Mesmas regras do exemplo em memória (`packages/cliente/src/memoria/estatisticas.ts`), herdadas do KOFlibrary:
//! um dia conta na sequência com 5 min ou mais; hoje sem leitura ainda não quebra a sequência; a semana começa na
//! segunda. O dia e a hora de cada sessão são os LOCAIS de quando ela aconteceu (D34): saem do `fusoMinutos` que a
//! interface manda e ficam gravados, sem mudar depois.
use super::{agora, bd, novo_id, Biblioteca};
use fierium_core::ErroFierium;
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};

const DIA_MS: i64 = 86_400_000;
const MIN_DIA: i64 = 300;
const PERIODOS: [&str; 4] = ["dia", "semana", "mes", "ano"];
const TIPOS: [&str; 3] = ["livros", "paginas", "minutos"];

/// Migração v5: sessões, metas e o id deste aparelho (pronto pra sincronia, M13).
pub(super) fn migrar_v5(bd_: &mut Connection) -> Result<(), ErroFierium> {
    let t = bd_.transaction().map_err(bd)?;
    t.execute_batch(
        "CREATE TABLE sessoes (
            id TEXT PRIMARY KEY, obra_id TEXT NOT NULL, edicao_id TEXT NOT NULL, inicio INTEGER NOT NULL,
            segundos INTEGER NOT NULL, paginas INTEGER NOT NULL, dia TEXT NOT NULL, hora INTEGER NOT NULL,
            aparelho TEXT NOT NULL);
         CREATE INDEX sessoes_dia ON sessoes (dia);
         CREATE TABLE metas (
            id TEXT PRIMARY KEY, periodo TEXT NOT NULL, tipo TEXT NOT NULL, alvo INTEGER NOT NULL,
            ordem INTEGER NOT NULL);
         CREATE TABLE local (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);",
    )
    .map_err(bd)?;
    t.execute(
        "INSERT INTO local (chave, valor) VALUES ('aparelho', ?1)",
        params![novo_id()],
    )
    .map_err(bd)?;
    t.execute_batch("PRAGMA user_version = 5;").map_err(bd)?;
    t.commit().map_err(bd)
}

/// Dias desde 1970-01-01 → (ano, mês, dia) — o algoritmo "civil_from_days" de Howard Hinnant.
fn civil(dias: i64) -> (i64, i64, i64) {
    let z = dias + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (yoe + era * 400 + i64::from(m <= 2), m, d)
}

/// (ano, mês, dia) → dias desde 1970-01-01 ("days_from_civil").
fn dias_de(ano: i64, mes: i64, dia: i64) -> i64 {
    let y = if mes <= 2 { ano - 1 } else { ano };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let mp = if mes > 2 { mes - 3 } else { mes + 9 };
    let doy = (153 * mp + 2) / 5 + dia - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn chave(dias: i64) -> String {
    let (a, m, d) = civil(dias);
    format!("{a:04}-{m:02}-{d:02}")
}

/// O instante (ms UTC) → (dia local em dias desde 1970, hora local 0..23).
fn local(instante: i64, fuso_min: i64) -> (i64, i64) {
    let l = instante + fuso_min * 60_000;
    (l.div_euclid(DIA_MS), l.rem_euclid(DIA_MS) / 3_600_000)
}

/// O primeiro dia (local) do período que contém `hoje`.
fn inicio_do_periodo(periodo: &str, hoje: i64) -> i64 {
    let (a, m, _) = civil(hoje);
    match periodo {
        "semana" => hoje - (hoje + 3).rem_euclid(7), // 1970-01-01 foi quinta; segunda = 0
        "mes" => dias_de(a, m, 1),
        "ano" => dias_de(a, 1, 1),
        _ => hoje,
    }
}

fn fuso(a: &Value) -> Result<i64, ErroFierium> {
    match &a["fusoMinutos"] {
        Value::Null => Ok(0),
        v => v
            .as_f64()
            .filter(|f| f.abs() <= 18.0 * 60.0)
            .map(|f| f.round() as i64)
            .ok_or_else(|| ErroFierium::argumento("fusoMinutos", "tem que ser um número de minutos (até ±18 h)")),
    }
}

fn numero(a: &Value, campo: &str) -> Result<f64, ErroFierium> {
    a[campo]
        .as_f64()
        .filter(|n| n.is_finite() && *n >= 0.0)
        .ok_or_else(|| ErroFierium::argumento(campo, "tem que ser um número maior ou igual a zero"))
}

/// Sequência de dias com ≥ 5 min até hoje (hoje sem leitura não quebra: conta a partir de ontem).
fn sequencia(segs: &[i64]) -> i64 {
    let mut i = segs.len();
    if i > 0 && segs[i - 1] < MIN_DIA {
        i -= 1;
    }
    segs[..i].iter().rev().take_while(|s| **s >= MIN_DIA).count() as i64
}

fn recorde(segs: &[i64]) -> i64 {
    let (mut melhor, mut atual) = (0, 0);
    for s in segs {
        atual = if *s >= MIN_DIA { atual + 1 } else { 0 };
        melhor = melhor.max(atual);
    }
    melhor
}

impl Biblioteca {
    fn aparelho(&self) -> Result<String, ErroFierium> {
        self.bd
            .query_row("SELECT valor FROM local WHERE chave = 'aparelho'", [], |r| r.get(0))
            .map_err(bd)
    }

    pub fn sessao_registrar(&self, a: &Value) -> Result<(), ErroFierium> {
        self.sessao_registrar_em(a, agora())
    }

    fn sessao_registrar_em(&self, a: &Value, agora_ms: i64) -> Result<(), ErroFierium> {
        let edicao_id = a["edicaoId"]
            .as_str()
            .ok_or_else(|| ErroFierium::argumento("edicaoId", "tem que ser texto"))?;
        let segundos = numero(a, "segundos")?.round() as i64;
        let paginas = numero(a, "paginas")?.round() as i64;
        let fuso_min = fuso(a)?;
        let obra_id: String = self
            .bd
            .query_row("SELECT obra_id FROM edicoes WHERE id = ?1", params![edicao_id], |r| {
                r.get(0)
            })
            .optional()
            .map_err(bd)?
            .ok_or_else(|| ErroFierium::NaoEncontrado(format!("edição {edicao_id}")))?;
        if segundos < 1 {
            return Ok(());
        }
        let inicio = agora_ms - segundos * 1000;
        let (dia, hora) = local(inicio, fuso_min);
        self.bd
            .execute(
                "INSERT INTO sessoes (id, obra_id, edicao_id, inicio, segundos, paginas, dia, hora, aparelho)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
                params![
                    novo_id(),
                    obra_id,
                    edicao_id,
                    inicio,
                    segundos,
                    paginas,
                    chave(dia),
                    hora,
                    self.aparelho()?
                ],
            )
            .map_err(bd)?;
        Ok(())
    }

    fn metas_lista(&self) -> Result<Vec<Value>, ErroFierium> {
        let mut st = self
            .bd
            .prepare("SELECT id, periodo, tipo, alvo FROM metas ORDER BY ordem")
            .map_err(bd)?;
        let v = st
            .query_map([], |r| {
                Ok(json!({
                    "id": r.get::<_, String>(0)?, "periodo": r.get::<_, String>(1)?,
                    "tipo": r.get::<_, String>(2)?, "alvo": r.get::<_, i64>(3)?,
                }))
            })
            .map_err(bd)?
            .collect::<Result<_, _>>()
            .map_err(bd);
        v
    }

    /// Soma (segundos, páginas) das sessões com dia local entre `de` e `ate` (inclusive).
    fn somar(&self, de: i64, ate: i64) -> Result<(i64, i64), ErroFierium> {
        self.bd
            .query_row(
                "SELECT COALESCE(SUM(segundos),0), COALESCE(SUM(paginas),0) FROM sessoes WHERE dia >= ?1 AND dia <= ?2",
                params![chave(de), chave(ate)],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(bd)
    }

    /// Obras terminadas desde o começo (local) do dia `de`.
    fn terminadas_desde(&self, de: i64, fuso_min: i64) -> Result<i64, ErroFierium> {
        let ms = de * DIA_MS - fuso_min * 60_000;
        self.bd
            .query_row(
                "SELECT COUNT(*) FROM obras WHERE terminada_em >= ?1",
                params![ms],
                |r| r.get(0),
            )
            .map_err(bd)
    }

    fn situacao_metas(&self, hoje: i64, fuso_min: i64) -> Result<Value, ErroFierium> {
        let mut r = Vec::new();
        for meta in self.metas_lista()? {
            let ini = inicio_do_periodo(meta["periodo"].as_str().unwrap_or("dia"), hoje);
            let (segs, pags) = self.somar(ini, hoje)?;
            let feito = match meta["tipo"].as_str().unwrap_or("") {
                "livros" => self.terminadas_desde(ini, fuso_min)?,
                "paginas" => pags,
                _ => segs / 60,
            };
            let alvo = meta["alvo"].as_i64().unwrap_or(0);
            let fracao = if alvo > 0 {
                (feito as f64 / alvo as f64).min(1.0)
            } else {
                0.0
            };
            r.push(json!({ "meta": meta, "feito": feito, "fracao": fracao }));
        }
        Ok(Value::Array(r))
    }

    pub fn estatisticas_resumo(&self, a: &Value) -> Result<Value, ErroFierium> {
        self.resumo_em(fuso(a)?, agora())
    }

    fn resumo_em(&self, fuso_min: i64, agora_ms: i64) -> Result<Value, ErroFierium> {
        let (hoje, _) = local(agora_ms, fuso_min);
        let primeiro = hoje - 364;
        let mut por_dia = std::collections::HashMap::<String, (i64, i64)>::new();
        {
            let mut st = self
                .bd
                .prepare("SELECT dia, SUM(segundos), SUM(paginas) FROM sessoes WHERE dia >= ?1 GROUP BY dia")
                .map_err(bd)?;
            let linhas = st
                .query_map(params![chave(primeiro)], |r| {
                    Ok((r.get::<_, String>(0)?, (r.get(1)?, r.get(2)?)))
                })
                .map_err(bd)?;
            for l in linhas {
                let (k, v) = l.map_err(bd)?;
                por_dia.insert(k, v);
            }
        }
        let mut dias = Vec::with_capacity(365);
        let mut segs = Vec::with_capacity(365);
        for d in primeiro..=hoje {
            let k = chave(d);
            let (s, p) = por_dia.get(&k).copied().unwrap_or((0, 0));
            segs.push(s);
            dias.push(json!({ "dia": k, "segundos": s, "paginas": p }));
        }
        let (hs, hp) = self.somar(hoje, hoje)?;
        let (ss, sp) = self.somar(inicio_do_periodo("semana", hoje), hoje)?;

        let mut horas = [0i64; 24];
        {
            let mut st = self
                .bd
                .prepare("SELECT hora, SUM(segundos) FROM sessoes GROUP BY hora")
                .map_err(bd)?;
            let linhas = st
                .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?)))
                .map_err(bd)?;
            for l in linhas {
                let (h, s) = l.map_err(bd)?;
                if (0..24).contains(&h) {
                    horas[h as usize] += s;
                }
            }
        }
        let max = horas.iter().copied().max().unwrap_or(0);
        let hora_favorita = (max > 0).then(|| horas.iter().position(|s| *s == max)).flatten();

        let total: i64 = self
            .bd
            .query_row("SELECT COALESCE(SUM(segundos),0) FROM sessoes", [], |r| r.get(0))
            .map_err(bd)?;
        // o Rust ainda tem um reino só (a estante "biblioteca"); os reinos de verdade vêm com a identidade
        let por_reino = if total > 0 {
            json!([{ "reino": "biblioteca", "segundos": total }])
        } else {
            json!([])
        };

        let (rs, rp): (i64, i64) = self
            .bd
            .query_row(
                "SELECT COALESCE(SUM(segundos),0), COALESCE(SUM(paginas),0) FROM sessoes
                 WHERE paginas > 0 AND inicio >= ?1 AND inicio <= ?2",
                params![agora_ms - 90 * DIA_MS, agora_ms],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(bd)?;
        let ritmo = (rp > 0).then(|| (rs as f64 / rp as f64).round() as i64);

        Ok(json!({
            "hoje": { "segundos": hs, "paginas": hp },
            "semana": { "segundos": ss, "paginas": sp },
            "sequencia": sequencia(&segs),
            "recorde": recorde(&segs),
            "terminadasNoAno": self.terminadas_desde(inicio_do_periodo("ano", hoje), fuso_min)?,
            "dias": dias,
            "metas": self.situacao_metas(hoje, fuso_min)?,
            "horaFavorita": hora_favorita,
            "porReino": por_reino,
            "segundosPorPagina": ritmo,
        }))
    }

    pub fn metas_salvar(&mut self, a: &Value) -> Result<Value, ErroFierium> {
        self.metas_salvar_em(a, agora())
    }

    fn metas_salvar_em(&mut self, a: &Value, agora_ms: i64) -> Result<Value, ErroFierium> {
        let metas = a["metas"]
            .as_array()
            .ok_or_else(|| ErroFierium::argumento("metas", "tem que ser uma lista"))?;
        for m in metas {
            if !(m["alvo"].as_f64().is_some_and(|x| x > 0.0)) {
                return Err(ErroFierium::argumento(
                    "alvo",
                    "a meta precisa de um alvo maior que zero",
                ));
            }
            if !PERIODOS.contains(&m["periodo"].as_str().unwrap_or("")) {
                return Err(ErroFierium::argumento(
                    "periodo",
                    "período desconhecido (dia, semana, mes ou ano)",
                ));
            }
            if !TIPOS.contains(&m["tipo"].as_str().unwrap_or("")) {
                return Err(ErroFierium::argumento(
                    "tipo",
                    "tipo desconhecido (livros, paginas ou minutos)",
                ));
            }
            if m["id"].as_str().is_none_or(str::is_empty) {
                return Err(ErroFierium::argumento("id", "a meta precisa de um id"));
            }
        }
        let t = self.bd.transaction().map_err(bd)?;
        t.execute("DELETE FROM metas", []).map_err(bd)?;
        for (i, m) in metas.iter().enumerate() {
            t.execute(
                "INSERT INTO metas (id, periodo, tipo, alvo, ordem) VALUES (?1,?2,?3,?4,?5)",
                params![
                    m["id"].as_str(),
                    m["periodo"].as_str(),
                    m["tipo"].as_str(),
                    m["alvo"].as_f64().map(|x| x.round() as i64),
                    i as i64
                ],
            )
            .map_err(bd)?;
        }
        t.commit().map_err(bd)?;
        let fuso_min = fuso(a)?;
        let (hoje, _) = local(agora_ms, fuso_min);
        self.situacao_metas(hoje, fuso_min)
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    use std::fs;

    const BRT: i64 = -180;

    /// 2026-11-30 (segunda) 15:00 em Brasília = 18:00 UTC.
    fn agora_teste() -> i64 {
        dias_de(2026, 11, 30) * DIA_MS + 18 * 3_600_000
    }

    fn montar() -> (tempfile::TempDir, tempfile::TempDir, Biblioteca, String) {
        let dados = tempfile::tempdir().unwrap();
        let livros = tempfile::tempdir().unwrap();
        fs::write(livros.path().join("Machado - Dom Casmurro.pdf"), "%PDF-falso").unwrap();
        let mut b = Biblioteca::abrir(&dados.path().join("fierium.db")).unwrap();
        b.pastas_adicionar(livros.path().to_str().unwrap()).unwrap();
        b.varrer().unwrap();
        let o = b.obras_listar(&json!({})).unwrap();
        let ed = o[0]["edicoes"][0]["id"].as_str().unwrap().to_string();
        (dados, livros, b, ed)
    }

    fn ler(b: &Biblioteca, ed: &str, fim: i64, segundos: i64, paginas: i64) {
        b.sessao_registrar_em(
            &json!({ "edicaoId": ed, "segundos": segundos, "paginas": paginas, "fusoMinutos": BRT }),
            fim,
        )
        .unwrap();
    }

    #[test]
    fn datas_vao_e_voltam() {
        assert_eq!(chave(0), "1970-01-01");
        assert_eq!(chave(dias_de(2024, 2, 29)), "2024-02-29");
        assert_eq!(civil(dias_de(2026, 12, 31) + 1), (2027, 1, 1));
        // 30/11/2026 é segunda: a semana começa nela mesma
        let hoje = dias_de(2026, 11, 30);
        assert_eq!(inicio_do_periodo("semana", hoje), hoje);
        assert_eq!(inicio_do_periodo("semana", hoje + 6), hoje);
        assert_eq!(chave(inicio_do_periodo("mes", hoje)), "2026-11-01");
    }

    #[test]
    fn sessao_cai_no_dia_local() {
        let (_d, _l, b, ed) = montar();
        // terminou às 23:40 de Brasília do dia 29 (02:40 UTC do dia 30), começou 23:30
        let fim = dias_de(2026, 11, 30) * DIA_MS + 2 * 3_600_000 + 40 * 60_000;
        ler(&b, &ed, fim, 600, 4);
        let (dia, hora): (String, i64) =
            b.bd.query_row("SELECT dia, hora FROM sessoes", [], |r| Ok((r.get(0)?, r.get(1)?)))
                .unwrap();
        assert_eq!((dia.as_str(), hora), ("2026-11-29", 23));
        let r = b.resumo_em(BRT, agora_teste()).unwrap();
        assert_eq!(r["horaFavorita"], 23);
        assert_eq!(r["hoje"]["segundos"], 0);
        assert_eq!(r["dias"][363]["segundos"], 600);
    }

    #[test]
    fn sequencia_recorde_e_ritmo() {
        let (_d, _l, b, ed) = montar();
        let a = agora_teste();
        // ontem, anteontem e 3 dias atrás com 10 min; 5 dias atrás 1 dia isolado; 10 dias atrás 4 seguidos
        for d in [1, 2, 3, 5, 10, 11, 12, 13] {
            ler(&b, &ed, a - d * DIA_MS, 600, 10);
        }
        ler(&b, &ed, a - 4 * DIA_MS, 120, 0); // 2 min: não conta pra sequência
        let r = b.resumo_em(BRT, a).unwrap();
        assert_eq!(r["sequencia"], 3, "hoje vazio não quebra");
        assert_eq!(r["recorde"], 4);
        assert_eq!(r["segundosPorPagina"], 60);
        assert_eq!(r["dias"].as_array().unwrap().len(), 365);
        assert_eq!(r["dias"][364]["dia"], "2026-11-30");
        ler(&b, &ed, a, 300, 5);
        let r = b.resumo_em(BRT, a).unwrap();
        assert_eq!(r["sequencia"], 4);
        assert_eq!(r["hoje"], json!({ "segundos": 300, "paginas": 5 }));
        assert_eq!(
            r["semana"],
            json!({ "segundos": 300, "paginas": 5 }),
            "segunda: só hoje na semana"
        );
        assert_eq!(r["porReino"][0]["reino"], "biblioteca");
    }

    #[test]
    fn metas_de_cada_tipo() {
        let (_d, _l, mut b, ed) = montar();
        let a = agora_teste();
        ler(&b, &ed, a, 1800, 20);
        ler(&b, &ed, a - 40 * DIA_MS, 1800, 20); // outubro: fora do mês
        b.progresso_salvar(&ed, "p", 1.0).unwrap(); // terminou (agora de verdade, que é depois de 2026-01-01)
        let s = b
            .metas_salvar_em(
                &json!({ "fusoMinutos": BRT, "metas": [
                    { "id": "m1", "periodo": "dia", "tipo": "minutos", "alvo": 60 },
                    { "id": "m2", "periodo": "mes", "tipo": "paginas", "alvo": 10 },
                    { "id": "m3", "periodo": "ano", "tipo": "livros", "alvo": 12 },
                ]}),
                a,
            )
            .unwrap();
        assert_eq!(s[0]["feito"], 30);
        assert_eq!(s[0]["fracao"], 0.5);
        assert_eq!(s[1]["feito"], 20);
        assert_eq!(s[1]["fracao"], 1.0);
        assert_eq!(s[2]["meta"]["id"], "m3");
        let r = b.resumo_em(BRT, a).unwrap();
        assert_eq!(r["metas"].as_array().unwrap().len(), 3);
        let erro = b
            .metas_salvar_em(
                &json!({ "metas": [{ "id": "x", "periodo": "dia", "tipo": "minutos", "alvo": 0 }] }),
                a,
            )
            .unwrap_err();
        assert_eq!(erro.codigo(), "ARGUMENTO_INVALIDO");
        assert_eq!(
            b.resumo_em(BRT, a).unwrap()["metas"].as_array().unwrap().len(),
            3,
            "erro não apaga nada"
        );
    }

    #[test]
    fn edicao_que_nao_existe_e_sessao_curta() {
        let (_d, _l, b, ed) = montar();
        let e = b
            .sessao_registrar(&json!({ "edicaoId": "nada", "segundos": 30, "paginas": 1 }))
            .unwrap_err();
        assert_eq!(e.codigo(), "NAO_ENCONTRADO");
        b.sessao_registrar(&json!({ "edicaoId": ed, "segundos": 0, "paginas": 0 }))
            .unwrap();
        let n: i64 =
            b.bd.query_row("SELECT COUNT(*) FROM sessoes", [], |r| r.get(0))
                .unwrap();
        assert_eq!(n, 0);
        assert!(!b.aparelho().unwrap().is_empty());
    }
}
