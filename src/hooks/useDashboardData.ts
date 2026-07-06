import { useState, useEffect, useMemo, useCallback } from 'react';
import type { Baustellen, Gewerke, Aufgaben } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';

/** Dashboard data + the OPTIMISTIC-WRITE API.
 *
 *  The per-entity setters (`set<Entity>`) are exported for exactly one job:
 *  optimistic updates on drag writes (onEventDrop / onEventResize /
 *  onCardMove). Call the setter FIRST — the bar/card lands instantly — then
 *  fire the PATCH in the background and call `fetchAll()` ONLY in the catch.
 *  Never await the PATCH before updating state (the UI freezes for the full
 *  round-trip on every drag) and never refetch after a successful write.
 *  There is no other mechanism (no `__optimistic`, no `mutate`).
 */
export function useDashboardData() {
  const [baustellen, setBaustellen] = useState<Baustellen[]>([]);
  const [gewerke, setGewerke] = useState<Gewerke[]>([]);
  const [aufgaben, setAufgaben] = useState<Aufgaben[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [baustellenData, gewerkeData, aufgabenData] = await Promise.all([
        LivingAppsService.getBaustellen(),
        LivingAppsService.getGewerke(),
        LivingAppsService.getAufgaben(),
      ]);
      setBaustellen(baustellenData);
      setGewerke(gewerkeData);
      setAufgaben(aufgabenData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Fehler beim Laden der Daten'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Silent background refresh (no loading state change → no flicker)
  useEffect(() => {
    async function silentRefresh() {
      try {
        const [baustellenData, gewerkeData, aufgabenData] = await Promise.all([
          LivingAppsService.getBaustellen(),
          LivingAppsService.getGewerke(),
          LivingAppsService.getAufgaben(),
        ]);
        setBaustellen(baustellenData);
        setGewerke(gewerkeData);
        setAufgaben(aufgabenData);
      } catch {
        // silently ignore — stale data is better than no data
      }
    }
    function handleRefresh() { void silentRefresh(); }
    window.addEventListener('dashboard-refresh', handleRefresh);
    return () => window.removeEventListener('dashboard-refresh', handleRefresh);
  }, []);

  const baustellenMap = useMemo(() => {
    const m = new Map<string, Baustellen>();
    baustellen.forEach(r => m.set(r.record_id, r));
    return m;
  }, [baustellen]);

  const gewerkeMap = useMemo(() => {
    const m = new Map<string, Gewerke>();
    gewerke.forEach(r => m.set(r.record_id, r));
    return m;
  }, [gewerke]);

  return { baustellen, setBaustellen, gewerke, setGewerke, aufgaben, setAufgaben, loading, error, fetchAll, baustellenMap, gewerkeMap };
}