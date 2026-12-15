#!/usr/bin/env node
/**
 * STOPMind! — Panel CLI de KPIs ($0/mes, cero PII)
 * ------------------------------------------------
 * Consulta en vivo:
 *   1. Contadores agregados en DynamoDB (`KPI#TOTAL` y `KPI#DAY#YYYY-MM-DD`).
 *   2. Diccionario cacheado en DynamoDB (`WORD_V2#`, `WORD#`, `DEF_V1#`).
 *   3. Histórico de rondas de los últimos N días en CloudWatch Logs.
 *
 * Uso:
 *   npm run kpis
 *   npm run kpis -- --days=30
 *   npm run kpis -- --no-logs   (ultra rápido: solo DynamoDB)
 *   npm run kpis -- --json      (salida estructurada en JSON)
 */

import { execFileSync } from 'node:child_process';

const TABLE_NAME = process.env.STOPMIND_DDB_TABLE || 'stopmind-api-store-prod';
const LOG_GROUP =
  process.env.STOPMIND_LOG_GROUP || '/aws/lambda/stopmind-api-prod';
const REGION = process.env.AWS_REGION || 'us-east-1';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const skipLogs = args.includes('--no-logs');
const daysArg = args.find((a) => a.startsWith('--days='));
const daysWindow = Math.max(
  1,
  Math.min(90, Number(daysArg ? daysArg.split('=')[1] : 14) || 14)
);

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  magenta: '\x1b[35m',
};

function runAwsJson(awsArgs) {
  const out = execFileSync('aws', [...awsArgs, '--region', REGION, '--output', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(out);
}

function num(attr) {
  return attr && attr.N ? Number(attr.N) : 0;
}

function parseKpiItem(item) {
  if (!item) return null;
  return {
    roomsOnline: num(item.roomsOnline),
    roomsLan: num(item.roomsLan),
    gamesStartedOnline: num(item.gamesStartedOnline),
    gamesStartedLan: num(item.gamesStartedLan),
    gamesSolo: num(item.gamesSolo),
    roundsValidated: num(item.roundsValidated),
    wordsSubmitted: num(item.wordsSubmitted),
    wordsValid: num(item.wordsValid),
    wordsInvalid: num(item.wordsInvalid),
    wordsCacheHits: num(item.wordsCacheHits),
    wordsGeminiEvaluated: num(item.wordsGeminiEvaluated),
    hintsRequested: num(item.hintsRequested),
    hintsFound: num(item.hintsFound),
    definitionsRequested: num(item.definitionsRequested),
    debatesStarted: num(item.debatesStarted),
    debatesApproved: num(item.debatesApproved),
    debatesRejected: num(item.debatesRejected),
    updatedAtUtc: item.updatedAtUtc?.S ?? null,
  };
}

function lastNDaysUtc(n) {
  const days = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i)
    );
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

function fetchDynamoStats(days) {
  // 1. Batch-get KPI#TOTAL + KPI#DAY#*
  const pks = ['KPI#TOTAL', ...days.map((d) => `KPI#DAY#${d}`)];
  const kpiByPk = new Map();

  for (let i = 0; i < pks.length; i += 100) {
    const chunk = pks.slice(i, i + 100);
    const requestItems = {
      [TABLE_NAME]: {
        Keys: chunk.map((pk) => ({ pk: { S: pk } })),
      },
    };
    const res = runAwsJson([
      'dynamodb',
      'batch-get-item',
      '--request-items',
      JSON.stringify(requestItems),
    ]);
    const rows = res.Responses?.[TABLE_NAME] ?? [];
    for (const row of rows) {
      if (row.pk?.S) {
        kpiByPk.set(row.pk.S, parseKpiItem(row));
      }
    }
  }

  // 2. Scan dictionary cache stats (WORD_V2#, WORD#, DEF_V1#)
  const dict = {
    v2Total: 0,
    v2Valid: 0,
    v2Invalid: 0,
    v1Total: 0,
    v1Valid: 0,
    v1Invalid: 0,
    definitionsCached: 0,
  };

  let lastKey = null;
  do {
    const scanArgs = [
      'dynamodb',
      'scan',
      '--table-name',
      TABLE_NAME,
      '--projection-expression',
      'pk, #v',
      '--expression-attribute-names',
      JSON.stringify({ '#v': 'valid' }),
    ];
    if (lastKey) {
      scanArgs.push('--exclusive-start-key', JSON.stringify(lastKey));
    }
    const page = runAwsJson(scanArgs);
    for (const item of page.Items ?? []) {
      const pk = item.pk?.S ?? '';
      if (pk.startsWith('WORD_V2#')) {
        dict.v2Total += 1;
        if (item.valid?.BOOL) dict.v2Valid += 1;
        else dict.v2Invalid += 1;
      } else if (pk.startsWith('WORD#')) {
        dict.v1Total += 1;
        if (item.valid?.BOOL) dict.v1Valid += 1;
        else dict.v1Invalid += 1;
      } else if (pk.startsWith('DEF_V1#')) {
        dict.definitionsCached += 1;
      }
    }
    lastKey = page.LastEvaluatedKey ?? null;
  } while (lastKey);

  const dailyCounters = {};
  for (const d of days) {
    const entry = kpiByPk.get(`KPI#DAY#${d}`);
    if (entry) dailyCounters[d] = entry;
  }

  return {
    totals: kpiByPk.get('KPI#TOTAL') ?? null,
    dailyCounters,
    dictionary: dict,
  };
}

function fetchCloudWatchHistory(days) {
  const startMs = Date.now() - days * 24 * 60 * 60 * 1000;
  const byDay = {};
  let rounds = 0;
  let wordsSubmitted = 0;
  let cacheHits = 0;
  let geminiQueried = 0;

  let nextToken = null;
  do {
    const cwArgs = [
      'logs',
      'filter-log-events',
      '--log-group-name',
      LOG_GROUP,
      '--filter-pattern',
      'ROUND_VALIDATED',
      '--start-time',
      String(startMs),
    ];
    if (nextToken) {
      cwArgs.push('--next-token', nextToken);
    }
    const res = runAwsJson(cwArgs);
    for (const ev of res.events ?? []) {
      const msg = ev.message ?? '';
      const idx = msg.indexOf('{');
      if (idx === -1) continue;
      try {
        const obj = JSON.parse(msg.slice(idx));
        const details = obj.what?.details ?? obj.details ?? {};
        const totalItems = Number(details.totalItems ?? 0);
        const hits = Number(details.cacheHits ?? 0);
        const queried = Number(details.geminiQueried ?? 0);
        rounds += 1;
        wordsSubmitted += totalItems;
        cacheHits += hits;
        geminiQueried += queried;
        const day = (obj.when ?? '').slice(0, 10);
        if (day) {
          if (!byDay[day]) byDay[day] = { rounds: 0, words: 0 };
          byDay[day].rounds += 1;
          byDay[day].words += totalItems;
        }
      } catch {
        // skip non-JSON lines
      }
    }
    nextToken = res.nextToken ?? null;
  } while (nextToken);

  return { rounds, wordsSubmitted, cacheHits, geminiQueried, byDay };
}

function pct(part, total) {
  if (!total) return '0.0%';
  return `${((part / total) * 100).toFixed(1)}%`;
}

function fmt(n) {
  return Number(n || 0).toLocaleString('es-ES');
}

function bar(value, max, width = 18) {
  if (!max || !value) return '';
  const filled = Math.max(1, Math.round((value / max) * width));
  return '█'.repeat(filled);
}

function main() {
  const days = lastNDaysUtc(daysWindow);

  let dynamoStats;
  try {
    dynamoStats = fetchDynamoStats(days);
  } catch (err) {
    console.error(
      `${C.red}✖ Error consultando AWS DynamoDB (${TABLE_NAME}, ${REGION}):${C.reset}`
    );
    console.error(err?.stderr?.toString?.() || err?.message || String(err));
    console.error(
      `${C.dim}Verifica que AWS CLI esté autenticado (aws sts get-caller-identity).${C.reset}`
    );
    process.exit(1);
  }

  let cwHistory = null;
  if (!skipLogs) {
    try {
      cwHistory = fetchCloudWatchHistory(Math.max(daysWindow, 30));
    } catch {
      cwHistory = null;
    }
  }

  const payload = {
    generatedAtUtc: new Date().toISOString(),
    region: REGION,
    tableName: TABLE_NAME,
    daysWindow,
    totals: dynamoStats.totals,
    dailyCounters: dynamoStats.dailyCounters,
    dictionary: dynamoStats.dictionary,
    cloudWatchLast30d: cwHistory,
  };

  if (asJson) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  const t = dynamoStats.totals;
  const d = dynamoStats.dictionary;

  console.log('');
  console.log(
    `${C.bold}${C.cyan}╔══════════════════════════════════════════════════════════╗${C.reset}`
  );
  console.log(
    `${C.bold}${C.cyan}║              STOPMind! — Panel de KPIs                   ║${C.reset}`
  );
  console.log(
    `${C.bold}${C.cyan}╚══════════════════════════════════════════════════════════╝${C.reset}`
  );
  console.log(
    `${C.dim}Generado: ${new Date().toLocaleString('es-ES')} · Tabla: ${TABLE_NAME} (${REGION})${C.reset}\n`
  );

  // Section 1: Live atomic counters
  console.log(`${C.bold}📊 Contadores acumulados (KPI#TOTAL)${C.reset}`);
  if (!t) {
    console.log(
      `  ${C.yellow}Aún sin registros en KPI#TOTAL.${C.reset} ${C.dim}(Se empezarán a acumular automáticamente al desplegar apps/api y apps/realtime).${C.reset}\n`
    );
  } else {
    const totalLobbies = t.roomsOnline + t.roomsLan;
    const totalStarted = t.gamesStartedOnline + t.gamesStartedLan + t.gamesSolo;
    console.log(
      `  Salas abiertas (lobbies) : ${C.bold}${fmt(totalLobbies)}${C.reset}  ${C.dim}(Online: ${fmt(t.roomsOnline)} · Wi-Fi: ${fmt(t.roomsLan)})${C.reset}`
    );
    console.log(
      `  Partidas jugadas (≥1 r.) : ${C.bold}${fmt(totalStarted)}${C.reset}  ${C.dim}(Online: ${fmt(t.gamesStartedOnline)} · Wi-Fi: ${fmt(t.gamesStartedLan)} · Solo: ${fmt(t.gamesSolo)})${C.reset}`
    );
    console.log(
      `  Rondas validadas (IA)    : ${C.bold}${fmt(t.roundsValidated)}${C.reset}`
    );
    console.log(
      `  Palabras evaluadas       : ${C.bold}${fmt(t.wordsSubmitted)}${C.reset}  ${C.green}✓ ${fmt(t.wordsValid)} válidas (${pct(t.wordsValid, t.wordsSubmitted)})${C.reset} · ${C.red}✕ ${fmt(t.wordsInvalid)} inválidas${C.reset}`
    );
    console.log(
      `  Ahorro de caché          : ${C.cyan}${fmt(t.wordsCacheHits)} hits${C.reset} (${pct(t.wordsCacheHits, t.wordsCacheHits + t.wordsGeminiEvaluated)}) · ${fmt(t.wordsGeminiEvaluated)} consultas IA`
    );
    console.log(
      `  Debates                  : ${C.bold}${fmt(t.debatesStarted)}${C.reset}  ${C.green}✓ ${fmt(t.debatesApproved)} aprobadas${C.reset} · ${C.red}✕ ${fmt(t.debatesRejected)} rechazadas${C.reset} · 📖 ${fmt(t.definitionsRequested)} definiciones IA`
    );
    console.log(
      `  Ayudas (pistas)          : ${C.bold}${fmt(t.hintsRequested)}${C.reset} solicitadas (${fmt(t.hintsFound)} entregadas)`
    );
    if (t.updatedAtUtc) {
      console.log(`  ${C.dim}Último evento: ${t.updatedAtUtc}${C.reset}`);
    }
    console.log('');
  }

  // Section 2: Dictionary Cache
  console.log(`${C.bold}📚 Diccionario en caché (DynamoDB)${C.reset}`);
  console.log(
    `  Ortografía estricta (V2) : ${C.bold}${fmt(d.v2Total)}${C.reset} palabras únicas  ${C.green}✓ ${fmt(d.v2Valid)} válidas (${pct(d.v2Valid, d.v2Total)})${C.reset} · ${C.red}✕ ${fmt(d.v2Invalid)} rechazadas${C.reset}`
  );
  console.log(
    `  Histórico previo (V1)    : ${C.bold}${fmt(d.v1Total)}${C.reset} palabras únicas  ${C.green}✓ ${fmt(d.v1Valid)} válidas (${pct(d.v1Valid, d.v1Total)})${C.reset} · ${C.red}✕ ${fmt(d.v1Invalid)} rechazadas${C.reset}`
  );
  console.log(
    `  Definiciones IA cacheadas: ${C.bold}${fmt(d.definitionsCached)}${C.reset}\n`
  );

  // Section 3: CloudWatch 30-day summary
  if (cwHistory) {
    console.log(
      `${C.bold}☁️  Histórico CloudWatch (últimos ${Math.max(daysWindow, 30)} días)${C.reset}`
    );
    console.log(
      `  Rondas validadas         : ${C.bold}${fmt(cwHistory.rounds)}${C.reset}`
    );
    console.log(
      `  Palabras enviadas        : ${C.bold}${fmt(cwHistory.wordsSubmitted)}${C.reset}  ${C.dim}(Caché: ${fmt(cwHistory.cacheHits)} · Gemini: ${fmt(cwHistory.geminiQueried)})${C.reset}\n`
    );
  }

  // Section 4: Daily Activity table
  const mergedDays = days
    .map((day) => {
      const ddb = dynamoStats.dailyCounters[day];
      const cw = cwHistory?.byDay?.[day];
      const rounds = Math.max(ddb?.roundsValidated ?? 0, cw?.rounds ?? 0);
      const words = Math.max(ddb?.wordsSubmitted ?? 0, cw?.words ?? 0);
      const lobbies = (ddb?.roomsOnline ?? 0) + (ddb?.roomsLan ?? 0);
      const started =
        (ddb?.gamesStartedOnline ?? 0) +
        (ddb?.gamesStartedLan ?? 0) +
        (ddb?.gamesSolo ?? 0);
      const debates = ddb?.debatesStarted ?? 0;
      return {
        day,
        lobbies,
        started,
        rounds,
        words,
        valid: ddb?.wordsValid ?? null,
        debates,
      };
    })
    .filter(
      (row) =>
        row.rounds > 0 || row.lobbies > 0 || row.started > 0 || row.debates > 0
    );

  console.log(
    `${C.bold}📅 Actividad diaria (últimos ${daysWindow} días con movimiento)${C.reset}`
  );
  if (mergedDays.length === 0) {
    console.log(`  ${C.dim}Sin actividad registrada en esta ventana.${C.reset}\n`);
  } else {
    const maxRounds = Math.max(...mergedDays.map((r) => r.rounds), 1);
    console.log(
      `  ${C.dim}Fecha       Lobbies  Partidas  Rondas  Palabras  Debates  Actividad${C.reset}`
    );
    for (const r of mergedDays) {
      const lobbiesStr = String(r.lobbies).padStart(7);
      const startedStr = String(r.started).padStart(8);
      const roundsStr = String(r.rounds).padStart(6);
      const wordsStr = String(r.words).padStart(8);
      const debatesStr = String(r.debates).padStart(7);
      const graph = `${C.magenta}${bar(r.rounds, maxRounds)}${C.reset}`;
      console.log(
        `  ${r.day}  ${lobbiesStr}  ${startedStr}  ${roundsStr}  ${wordsStr}  ${debatesStr}  ${graph}`
      );
    }
    console.log('');
  }
}

main();
