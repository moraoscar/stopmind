import { DynamoDBClient, UpdateItemCommand } from '@aws-sdk/client-dynamodb';
import { KpiEventName } from '@stopmind/shared';

export const KPI_TOTAL_PK = 'KPI#TOTAL';
export const KPI_DAY_PREFIX = 'KPI#DAY#';

export type KpiCounters = Partial<{
  roomsOnline: number;
  roomsLan: number;
  gamesStartedOnline: number;
  gamesStartedLan: number;
  gamesSolo: number;
  roundsValidated: number;
  wordsSubmitted: number;
  wordsValid: number;
  wordsInvalid: number;
  wordsCacheHits: number;
  wordsGeminiEvaluated: number;
  hintsRequested: number;
  hintsFound: number;
  definitionsRequested: number;
  debatesStarted: number;
  debatesApproved: number;
  debatesRejected: number;
}>;

const ALLOWED_COUNTER_KEYS: readonly (keyof KpiCounters)[] = [
  'roomsOnline',
  'roomsLan',
  'gamesStartedOnline',
  'gamesStartedLan',
  'gamesSolo',
  'roundsValidated',
  'wordsSubmitted',
  'wordsValid',
  'wordsInvalid',
  'wordsCacheHits',
  'wordsGeminiEvaluated',
  'hintsRequested',
  'hintsFound',
  'definitionsRequested',
  'debatesStarted',
  'debatesApproved',
  'debatesRejected',
] as const;

const EVENT_TO_COUNTER: Record<KpiEventName, keyof KpiCounters> = {
  room_created_online: 'roomsOnline',
  room_created_lan: 'roomsLan',
  game_started_online: 'gamesStartedOnline',
  game_started_lan: 'gamesStartedLan',
  game_started_solo: 'gamesSolo',
  debate_started: 'debatesStarted',
  debate_approved: 'debatesApproved',
  debate_rejected: 'debatesRejected',
};

const dynamo = new DynamoDBClient({});
const memoryCounters = new Map<string, number>();

export function mapKpiEventToCounters(event: KpiEventName): KpiCounters {
  const key = EVENT_TO_COUNTER[event];
  return { [key]: 1 };
}

/**
 * Atomically increments anonymous aggregate KPI counters in DynamoDB
 * under both `KPI#TOTAL` and `KPI#DAY#YYYY-MM-DD` (zero PII, $0 Free Tier).
 */
export async function recordKpiIncrements(
  increments: KpiCounters,
  tableName?: string,
  now = new Date()
): Promise<void> {
  const entries: [keyof KpiCounters, number][] = [];
  for (const key of ALLOWED_COUNTER_KEYS) {
    const raw = increments[key];
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
      entries.push([key, Math.floor(raw)]);
    }
  }
  if (entries.length === 0) return;

  for (const [key, delta] of entries) {
    memoryCounters.set(key, (memoryCounters.get(key) ?? 0) + delta);
  }

  if (!tableName) return;

  const dayKey = `${KPI_DAY_PREFIX}${now.toISOString().slice(0, 10)}`;
  const attrNames: Record<string, string> = {};
  const attrValues: Record<string, { N: string }> = {};
  const addParts: string[] = [];

  entries.forEach(([key, delta], idx) => {
    const nameToken = `#k${idx}`;
    const valToken = `:v${idx}`;
    attrNames[nameToken] = key;
    attrValues[valToken] = { N: String(delta) };
    addParts.push(`${nameToken} ${valToken}`);
  });

  const updateExpression = `ADD ${addParts.join(', ')} SET updatedAtUtc = :ts`;
  const expressionAttributeValues = {
    ...attrValues,
    ':ts': { S: now.toISOString() },
  };

  await Promise.all(
    [KPI_TOTAL_PK, dayKey].map((pk) =>
      dynamo
        .send(
          new UpdateItemCommand({
            TableName: tableName,
            Key: { pk: { S: pk } },
            UpdateExpression: updateExpression,
            ExpressionAttributeNames: attrNames,
            ExpressionAttributeValues: expressionAttributeValues,
          })
        )
        .catch(() => undefined)
    )
  );
}

export function getMemoryKpiCounters(): Record<string, number> {
  return Object.fromEntries(memoryCounters.entries());
}

export function resetMemoryKpiCounters(): void {
  memoryCounters.clear();
}
