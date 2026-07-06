import type { EnrichedAufgaben } from '@/types/enriched';
import type { Aufgaben, Baustellen, Gewerke } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => String(r.fields[f] ?? '')).join(' ').trim();
}

interface AufgabenMaps {
  baustellenMap: Map<string, Baustellen>;
  gewerkeMap: Map<string, Gewerke>;
}

export function enrichAufgaben(
  aufgaben: Aufgaben[],
  maps: AufgabenMaps
): EnrichedAufgaben[] {
  return aufgaben.map(r => ({
    ...r,
    baustelleName: resolveDisplay(r.fields.baustelle, maps.baustellenMap, 'name'),
    gewerkName: resolveDisplay(r.fields.gewerk, maps.gewerkeMap, 'name'),
  }));
}
