import {
  BatchGetItemCommand,
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
} from '@aws-sdk/client-dynamodb';

export interface CachedVerdict {
  valid: boolean;
  reason: string;
}

export interface CachedDefinition {
  exists: boolean;
  definition: string;
}

const CACHE_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 days
const MAX_MEMORY_ENTRIES = 5000; // Guard against unbounded RAM growth (Módulo 9.3)
// Versioned prefix so strict-spelling rule updates bypass legacy permissive verdicts
export const WORD_CACHE_PREFIX = 'WORD_V2#';
export const DEFINITION_CACHE_PREFIX = 'DEF_V1#';

const dynamo = new DynamoDBClient({});
const memoryCache = new Map<string, CachedVerdict>();
const definitionMemoryCache = new Map<string, CachedDefinition>();

export async function getCachedVerdicts(
  keys: string[],
  tableName?: string
): Promise<Map<string, CachedVerdict>> {
  const result = new Map<string, CachedVerdict>();
  const missing: string[] = [];

  for (const key of keys) {
    const local = memoryCache.get(key);
    if (local) {
      result.set(key, local);
    } else {
      missing.push(key);
    }
  }

  if (!tableName || missing.length === 0) {
    return result;
  }

  try {
    const res = await dynamo.send(
      new BatchGetItemCommand({
        RequestItems: {
          [tableName]: {
            Keys: missing
              .slice(0, 25)
              .map((k) => ({ pk: { S: `${WORD_CACHE_PREFIX}${k}` } })),
          },
        },
      })
    );
    const rows = res.Responses?.[tableName] ?? [];
    for (const row of rows) {
      const rawPk = row.pk?.S;
      if (!rawPk || !rawPk.startsWith(WORD_CACHE_PREFIX)) continue;
      const key = rawPk.slice(WORD_CACHE_PREFIX.length);
      const verdict: CachedVerdict = {
        valid: Boolean(row.valid?.BOOL),
        reason: row.reason?.S ?? '',
      };
      setMemoryEntry(key, verdict);
      result.set(key, verdict);
    }
  } catch {
    // Non-fatal cache miss: proceed to Gemini validation
  }

  return result;
}

export async function putCachedVerdicts(
  entries: Map<string, CachedVerdict>,
  tableName?: string
): Promise<void> {
  if (entries.size === 0) return;
  const ttl = Math.floor(Date.now() / 1000) + CACHE_TTL_SECONDS;

  const writes: Promise<unknown>[] = [];
  for (const [key, verdict] of entries.entries()) {
    setMemoryEntry(key, verdict);
    if (tableName) {
      writes.push(
        dynamo
          .send(
            new PutItemCommand({
              TableName: tableName,
              Item: {
                pk: { S: `${WORD_CACHE_PREFIX}${key}` },
                valid: { BOOL: verdict.valid },
                reason: { S: verdict.reason },
                ttl: { N: String(ttl) },
              },
            })
          )
          .catch(() => undefined)
      );
    }
  }
  await Promise.all(writes);
}

function setMemoryEntry(key: string, verdict: CachedVerdict): void {
  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const firstKey = memoryCache.keys().next().value;
    if (firstKey) memoryCache.delete(firstKey);
  }
  memoryCache.set(key, verdict);
}

export async function getCachedDefinition(
  key: string,
  tableName?: string
): Promise<CachedDefinition | null> {
  const local = definitionMemoryCache.get(key);
  if (local) return local;
  if (!tableName) return null;

  try {
    const res = await dynamo.send(
      new GetItemCommand({
        TableName: tableName,
        Key: { pk: { S: `${DEFINITION_CACHE_PREFIX}${key}` } },
      })
    );
    const row = res.Item;
    if (!row || !row.definition?.S) return null;
    const entry: CachedDefinition = {
      exists: Boolean(row.exists?.BOOL),
      definition: row.definition.S,
    };
    setDefinitionMemoryEntry(key, entry);
    return entry;
  } catch {
    return null;
  }
}

export async function putCachedDefinition(
  key: string,
  entry: CachedDefinition,
  tableName?: string
): Promise<void> {
  setDefinitionMemoryEntry(key, entry);
  if (!tableName) return;

  const ttl = Math.floor(Date.now() / 1000) + CACHE_TTL_SECONDS;
  await dynamo
    .send(
      new PutItemCommand({
        TableName: tableName,
        Item: {
          pk: { S: `${DEFINITION_CACHE_PREFIX}${key}` },
          exists: { BOOL: entry.exists },
          definition: { S: entry.definition },
          ttl: { N: String(ttl) },
        },
      })
    )
    .catch(() => undefined);
}

function setDefinitionMemoryEntry(key: string, entry: CachedDefinition): void {
  if (definitionMemoryCache.size >= MAX_MEMORY_ENTRIES) {
    const firstKey = definitionMemoryCache.keys().next().value;
    if (firstKey) definitionMemoryCache.delete(firstKey);
  }
  definitionMemoryCache.set(key, entry);
}

export function clearMemoryCache(): void {
  memoryCache.clear();
  definitionMemoryCache.clear();
}
