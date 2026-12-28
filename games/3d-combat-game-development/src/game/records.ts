import type { RunRecord } from "./data.ts";

const KEY = "riftbreaker.records.v1";
type StorageReader = Pick<Storage, "getItem">;
type StorageWriter = Pick<Storage, "setItem">;

function value(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

export function readRecords(storage?: StorageReader): RunRecord {
  try {
    const source = storage ?? globalThis.localStorage;
    const raw = JSON.parse(source.getItem(KEY) ?? "null") ?? {};
    return { score: value(raw.score), wave: value(raw.wave), combo: value(raw.combo) };
  } catch {
    return { score: 0, wave: 0, combo: 0 };
  }
}

export function mergeRecords(record: RunRecord, run: RunRecord): { record: RunRecord; newBest: boolean } {
  return {
    record: { score: Math.max(value(record.score), value(run.score)), wave: Math.max(value(record.wave), value(run.wave)), combo: Math.max(value(record.combo), value(run.combo)) },
    newBest: value(run.score) > value(record.score),
  };
}

export function writeRecords(record: RunRecord, storage?: StorageWriter) {
  try {
    (storage ?? globalThis.localStorage).setItem(KEY, JSON.stringify({ score: value(record.score), wave: value(record.wave), combo: value(record.combo) }));
  } catch {
    // Private browsing and full storage should never interrupt a run.
  }
}
