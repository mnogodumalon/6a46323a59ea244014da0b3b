import { useMemo, useState } from 'react';
import { format, isAfter, isBefore, parseISO, startOfDay } from 'date-fns';
import { de } from 'date-fns/locale';
import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichAufgaben } from '@/lib/enrich';
import type { EnrichedAufgaben } from '@/types/enriched';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';
import { lookupKey, formatDate } from '@/lib/formatters';
import { useClock, gruss, namen, undoToast } from '@/lib/polish';
import { DashboardGrid } from '@/components/DashboardGrid';
import { HeroBanner } from '@/components/HeroBanner';
import { WorkList } from '@/components/WorkList';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  KanbanWidget,
  KanbanSkeleton,
  type KanbanCard,
  type KanbanColumn,
  type KanbanTone,
} from '@/components/widgets/KanbanWidget';
import {
  RecordOverlay,
  RecordHeader,
  RecordSection,
  RecordField,
  RecordAttachments,
  useRecordOverlayStack,
} from '@/components/widgets/RecordView';
import { AufgabenDialog } from '@/components/dialogs/AufgabenDialog';
import { BaustellenDialog } from '@/components/dialogs/BaustellenDialog';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconHourglass,
  IconPlus,
  IconAlertCircle,
  IconTool,
  IconRefresh,
  IconCheck,
  IconBuildingSkyscraper,
} from '@tabler/icons-react';

const APPGROUP_ID = '6a46323a59ea244014da0b3b';
const REPAIR_ENDPOINT = '/claude/build/repair';

// Status → KanbanTone
function toneForStatus(status: string | undefined): KanbanTone {
  if (status === 'abgenommen') return 'success';
  if (status === 'in_arbeit') return 'primary';
  if (status === 'pruefung') return 'warning';
  if (status === 'blockiert') return 'destructive';
  return 'default'; // offen
}

const KANBAN_COLUMNS: KanbanColumn[] = (LOOKUP_OPTIONS['aufgaben']?.['status'] ?? []).map(o => ({
  key: o.key,
  label: o.label,
}));

export default function DashboardOverview() {
  const clock = useClock();
  const {
    baustellen, setBaustellen, gewerke, aufgaben, setAufgaben,
    baustellenMap, gewerkeMap,
    loading, error, fetchAll,
  } = useDashboardData();

  const enrichedAufgaben = enrichAufgaben(aufgaben, { baustellenMap, gewerkeMap });

  // Dialog state
  const [aufgabeDialogOpen, setAufgabeDialogOpen] = useState(false);
  const [aufgabeDialogDefaults, setAufgabeDialogDefaults] = useState<Record<string, unknown> | undefined>();
  const [baustelleDialogOpen, setBaustelleDialogOpen] = useState(false);
  const [editAufgabe, setEditAufgabe] = useState<EnrichedAufgaben | null>(null);

  // Overlay stack
  type OverlayItem = { type: 'aufgabe'; id: string } | { type: 'baustelle'; id: string };
  const overlay = useRecordOverlayStack<OverlayItem>();

  // --- Derived data ---
  const today = useMemo(() => startOfDay(clock), [clock]);
  const todayKey = useMemo(() => format(clock, 'yyyy-MM-dd'), [clock]);

  const offeneAufgaben = useMemo(() =>
    enrichedAufgaben.filter(a => lookupKey(a.fields.status) !== 'abgenommen'),
    [enrichedAufgaben]);

  const ueberfaellig = useMemo(() =>
    enrichedAufgaben.filter(a => {
      const s = lookupKey(a.fields.status);
      if (s === 'abgenommen') return false;
      if (!a.fields.frist) return false;
      return isBefore(parseISO(a.fields.frist), today);
    }),
    [enrichedAufgaben, today]);

  const blockiert = useMemo(() =>
    enrichedAufgaben.filter(a => lookupKey(a.fields.status) === 'blockiert'),
    [enrichedAufgaben]);

  const kritisch = useMemo(() =>
    enrichedAufgaben.filter(a => lookupKey(a.fields.prioritaet) === 'kritisch' && lookupKey(a.fields.status) !== 'abgenommen'),
    [enrichedAufgaben]);

  const aktiveBaustellen = useMemo(() =>
    baustellen.filter(b => lookupKey(b.fields.status_baustelle) === 'aktiv'),
    [baustellen]);

  // --- Kanban cards ---
  const cards = useMemo<KanbanCard[]>(() =>
    enrichedAufgaben.map(a => {
      const status = lookupKey(a.fields.status) ?? 'offen';
      const prio = lookupKey(a.fields.prioritaet);
      const isOverdue = a.fields.frist ? isBefore(parseISO(a.fields.frist), today) : false;
      return {
        id: `aufgabe:${a.record_id}`,
        column: status,
        title: a.fields.titel ?? 'Ohne Titel',
        subtitle: a.baustelleName
          ? `${a.baustelleName}${a.fields.frist ? ' · ' + formatDate(a.fields.frist) : ''}`
          : a.fields.frist ? formatDate(a.fields.frist) : undefined,
        tone: isOverdue ? 'destructive' : toneForStatus(status),
      };
    }),
    [enrichedAufgaben, today]);

  // --- Status advance helper ---
  const NEXT_STATUS: Record<string, string> = {
    offen: 'in_arbeit',
    in_arbeit: 'pruefung',
    pruefung: 'abgenommen',
    blockiert: 'offen',
  };

  const advanceAufgabe = (aufgabe: EnrichedAufgaben) => {
    const current = lookupKey(aufgabe.fields.status) ?? 'offen';
    const next = NEXT_STATUS[current];
    if (!next) return;
    const prev = aufgabe.fields.status;
    // Optimistic update
    setAufgaben(as => as.map(a =>
      a.record_id === aufgabe.record_id
        ? { ...a, fields: { ...a.fields, status: { key: next, label: next } } }
        : a
    ));
    const nextLabel = LOOKUP_OPTIONS['aufgaben']?.['status']?.find(o => o.key === next)?.label ?? next;
    LivingAppsService.updateAufgabenEntry(aufgabe.record_id, { status: next }).then(() => {
      undoToast(`"${aufgabe.fields.titel}" → ${nextLabel}`, () => {
        setAufgaben(as => as.map(a =>
          a.record_id === aufgabe.record_id
            ? { ...a, fields: { ...a.fields, status: prev } }
            : a
        ));
        void LivingAppsService.updateAufgabenEntry(aufgabe.record_id, { status: current }).catch(() => void fetchAll());
      });
    }).catch(() => void fetchAll());
  };

  // --- Kanban card move ---
  const moveCard = async (cardId: string, newColumn: string) => {
    const rid = cardId.split(':')[1];
    if (!rid) return;
    const aufgabe = aufgaben.find(a => a.record_id === rid);
    if (!aufgabe) return;
    const prev = aufgabe.fields.status;
    const prevKey = lookupKey(prev) ?? 'offen';
    setAufgaben(as => as.map(a =>
      a.record_id === rid
        ? { ...a, fields: { ...a.fields, status: { key: newColumn, label: newColumn } } }
        : a
    ));
    try {
      await LivingAppsService.updateAufgabenEntry(rid, { status: newColumn });
      const nextLabel = LOOKUP_OPTIONS['aufgaben']?.['status']?.find(o => o.key === newColumn)?.label ?? newColumn;
      undoToast(`Status → ${nextLabel}`, () => {
        setAufgaben(as => as.map(a =>
          a.record_id === rid
            ? { ...a, fields: { ...a.fields, status: prev } }
            : a
        ));
        void LivingAppsService.updateAufgabenEntry(rid, { status: prevKey }).catch(() => void fetchAll());
      });
    } catch {
      void fetchAll();
    }
  };

  // --- Overlay record ---
  const overlayAufgabe = overlay.top?.type === 'aufgabe'
    ? enrichedAufgaben.find(a => a.record_id === overlay.top!.id)
    : undefined;

  const overlayBaustelle = overlay.top?.type === 'baustelle'
    ? baustellen.find(b => b.record_id === overlay.top!.id)
    : undefined;

  // --- Context line ---
  const contextLine = useMemo(() => {
    if (ueberfaellig.length > 0) {
      const names = namen(ueberfaellig.map(a =>
        [a.fields.verantwortlicher_vorname, a.fields.verantwortlicher_nachname].filter(Boolean).join(' ') ||
        a.fields.titel || ''
      ));
      return `${ueberfaellig.length} überfällige Aufgabe${ueberfaellig.length !== 1 ? 'n' : ''} — betroffen: ${names}.`;
    }
    if (offeneAufgaben.length === 0) {
      return 'Alle Aufgaben abgenommen – bereit für neue Projekte!';
    }
    const nextFrist = offeneAufgaben
      .filter(a => a.fields.frist)
      .sort((a, b) => (a.fields.frist ?? '') < (b.fields.frist ?? '') ? -1 : 1)[0];
    if (nextFrist) {
      const fristDate = parseISO(nextFrist.fields.frist!);
      const dayLabel = format(fristDate, 'EEEE', { locale: de });
      return `Nächste Frist: ${dayLabel} — "${nextFrist.fields.titel}".`;
    }
    return `${offeneAufgaben.length} offene Aufgabe${offeneAufgaben.length !== 1 ? 'n' : ''} auf ${aktiveBaustellen.length} aktiven Baustellen.`;
  }, [ueberfaellig, offeneAufgaben, aktiveBaustellen]);

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  // --- Hero: blocked + overdue signal ---
  const urgentCount = ueberfaellig.length + blockiert.length;
  const urgentAufgabe = ueberfaellig[0] ?? blockiert[0];

  const hero = urgentCount > 0 && urgentAufgabe ? (
    <HeroBanner
      tone="destructive"
      icon={<IconAlertTriangle size={18} />}
      action={{
        label: ueberfaellig.length > 0 ? 'In Arbeit setzen' : 'Entsperren',
        onClick: () => advanceAufgabe(urgentAufgabe as EnrichedAufgaben),
      }}
    >
      {ueberfaellig.length > 0 && (
        <><b>{namen(ueberfaellig.map(a => a.fields.titel ?? ''))}</b> überfällig
        {ueberfaellig[0]?.fields.frist && <> — Frist war {formatDate(ueberfaellig[0].fields.frist)}</>}
        {blockiert.length > 0 && <>, {blockiert.length} blockiert</>}.</>
      )}
      {ueberfaellig.length === 0 && blockiert.length > 0 && (
        <><b>{namen(blockiert.map(a => a.fields.titel ?? ''))}</b> {blockiert.length === 1 ? 'ist' : 'sind'} blockiert.</>
      )}
    </HeroBanner>
  ) : undefined;

  // --- KPIs ---
  const abgenommenCount = aufgaben.filter(a => lookupKey(a.fields.status) === 'abgenommen').length;
  const kpis = (
    <StatStrip>
      <StatStripItem
        title="Offen"
        value={offeneAufgaben.length}
        icon={<IconHourglass size={16} />}
        tone="default"
      />
      <StatStripItem
        title="Überfällig"
        value={ueberfaellig.length}
        icon={<IconAlertCircle size={16} />}
        tone={ueberfaellig.length > 0 ? 'destructive' : 'default'}
      />
      <StatStripItem
        title="Kritisch"
        value={kritisch.length}
        icon={<IconAlertTriangle size={16} />}
        tone={kritisch.length > 0 ? 'warning' : 'default'}
      />
      <StatStripItem
        title="Abgenommen"
        value={abgenommenCount}
        icon={<IconCircleCheck size={16} />}
        tone={abgenommenCount > 0 ? 'success' : 'default'}
      />
    </StatStrip>
  );

  // --- Aside ---
  // Slice 1: Overdue + critical tasks sorted by deadline
  const faelligeItems = [...ueberfaellig, ...kritisch.filter(a => !ueberfaellig.includes(a))]
    .sort((a, b) => (a.fields.frist ?? todayKey) < (b.fields.frist ?? todayKey) ? -1 : 1)
    .map(a => {
      const isOverdue = a.fields.frist ? isBefore(parseISO(a.fields.frist), today) : false;
      const prio = lookupKey(a.fields.prioritaet);
      const currentStatus = lookupKey(a.fields.status) ?? 'offen';
      const nextStatus = NEXT_STATUS[currentStatus];
      const nextLabel = nextStatus ? LOOKUP_OPTIONS['aufgaben']?.['status']?.find(o => o.key === nextStatus)?.label : undefined;
      return {
        id: a.record_id,
        title: a.fields.titel ?? 'Ohne Titel',
        secondLine: (
          <>
            {isOverdue ? (
              <span className="font-medium text-destructive">Überfällig</span>
            ) : (
              <span className="font-medium text-amber-600">Kritisch</span>
            )}
            {a.baustelleName && <span className="text-muted-foreground"> · {a.baustelleName}</span>}
            {a.fields.frist && <span className="text-muted-foreground"> · {formatDate(a.fields.frist)}</span>}
          </>
        ),
        action: nextLabel ? {
          label: nextLabel,
          onClick: () => advanceAufgabe(a),
        } : undefined,
      };
    });

  const nextOffene = offeneAufgaben
    .filter(a => a.fields.frist && isAfter(parseISO(a.fields.frist), today))
    .sort((a, b) => (a.fields.frist ?? '') < (b.fields.frist ?? '') ? -1 : 1)[0];

  // Slice 2: Active Baustellen
  const baustellenItems = aktiveBaustellen.map(b => ({
    id: b.record_id,
    title: b.fields.name ?? 'Unbekannte Baustelle',
    secondLine: (
      <>
        <span className="font-medium text-primary">Aktiv</span>
        {b.fields.ort && <span className="text-muted-foreground"> · {b.fields.ort}</span>}
        {b.fields.enddatum && <span className="text-muted-foreground"> · bis {formatDate(b.fields.enddatum)}</span>}
      </>
    ),
    icon: <IconBuildingSkyscraper size={16} className="text-muted-foreground shrink-0" />,
  }));

  const aside = (
    <>
      <WorkList
        title="Dringend & Kritisch"
        icon={<IconAlertTriangle size={14} className="text-destructive" />}
        items={faelligeItems}
        onItemClick={id => overlay.replace({ type: 'aufgabe', id })}
        empty={{
          text: nextOffene
            ? `Nächste Frist: ${format(parseISO(nextOffene.fields.frist!), 'EEE dd.MM.', { locale: de })} — "${nextOffene.fields.titel}"`
            : 'Alles im Zeitplan — keine kritischen Aufgaben.',
          action: { label: '+ Neue Aufgabe', onClick: () => { setAufgabeDialogDefaults(undefined); setAufgabeDialogOpen(true); } },
        }}
      />
      <WorkList
        title="Aktive Baustellen"
        icon={<IconBuildingSkyscraper size={14} className="text-muted-foreground" />}
        items={baustellenItems}
        onItemClick={id => overlay.replace({ type: 'baustelle', id })}
        empty={{
          text: baustellen.length === 0 ? 'Noch keine Baustelle angelegt.' : 'Keine aktiven Baustellen.',
          action: { label: '+ Neue Baustelle', onClick: () => setBaustelleDialogOpen(true) },
        }}
      />
    </>
  );

  return (
    <>
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-6">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-foreground">{gruss(clock)}</h1>
          <p className="text-sm text-muted-foreground mt-0.5 max-w-xl">{contextLine}</p>
        </div>
        <Button
          size="sm"
          className="shrink-0"
          onClick={() => { setAufgabeDialogDefaults(undefined); setAufgabeDialogOpen(true); }}
        >
          <IconPlus size={16} className="mr-1 shrink-0" />
          Neue Aufgabe
        </Button>
      </div>

      <DashboardGrid
        variant="wide"
        hero={hero}
        kpis={kpis}
        aside={aside}
        primary={
          <KanbanWidget
            cards={cards}
            columns={KANBAN_COLUMNS}
            defaultCollapsed={['abgenommen']}
            onCardClick={card => overlay.replace({ type: 'aufgabe', id: card.id.split(':')[1] ?? '' })}
            onCardMove={moveCard}
            onAddCard={column => {
              setAufgabeDialogDefaults({ status: column });
              setAufgabeDialogOpen(true);
            }}
          />
        }
      />

      {/* Aufgaben create/edit dialog */}
      <AufgabenDialog
        open={aufgabeDialogOpen}
        onClose={() => { setAufgabeDialogOpen(false); setEditAufgabe(null); }}
        onSubmit={async (fields) => {
          if (editAufgabe) {
            await LivingAppsService.updateAufgabenEntry(editAufgabe.record_id, fields);
          } else {
            await LivingAppsService.createAufgabenEntry(fields);
          }
          void fetchAll();
        }}
        defaultValues={editAufgabe?.fields ?? aufgabeDialogDefaults}
        recordId={editAufgabe?.record_id}
        baustellenList={baustellen}
        gewerkeList={gewerke}
        enablePhotoScan={AI_PHOTO_SCAN['Aufgaben']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Aufgaben']}
      />

      {/* Baustellen create dialog */}
      <BaustellenDialog
        open={baustelleDialogOpen}
        onClose={() => setBaustelleDialogOpen(false)}
        onSubmit={async (fields) => {
          await LivingAppsService.createBaustellenEntry(fields);
          void fetchAll();
        }}
        enablePhotoScan={AI_PHOTO_SCAN['Baustellen']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Baustellen']}
      />

      {/* Record overlay */}
      <RecordOverlay
        open={overlay.open}
        onClose={overlay.close}
        onBack={overlay.canGoBack ? overlay.pop : undefined}
        ariaLabel="Aufgabe / Baustelle"
        footer={
          overlayAufgabe && (() => {
            const currentStatus = lookupKey(overlayAufgabe.fields.status) ?? 'offen';
            const next = NEXT_STATUS[currentStatus];
            if (!next) return null;
            const nextLabel = LOOKUP_OPTIONS['aufgaben']?.['status']?.find(o => o.key === next)?.label ?? next;
            return (
              <Button size="sm" onClick={() => { advanceAufgabe(overlayAufgabe); overlay.close(); }}>
                <IconCircleCheck size={14} className="mr-1 shrink-0" />
                {nextLabel}
              </Button>
            );
          })()
        }
        onEdit={overlayAufgabe ? () => {
          setEditAufgabe(overlayAufgabe);
          setAufgabeDialogOpen(true);
          overlay.close();
        } : undefined}
      >
        {overlayAufgabe && (
          <>
            <RecordHeader
              title={overlayAufgabe.fields.titel ?? 'Ohne Titel'}
              subtitle={overlayAufgabe.baustelleName || overlayAufgabe.fields.beschreibung_aufgabe}
              badges={
                <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                  {overlayAufgabe.fields.status?.label ?? 'Offen'}
                </span>
              }
            />
            <RecordSection title="Details" cols={2}>
              <RecordField label="Status" value={overlayAufgabe.fields.status} format="pill" />
              <RecordField label="Priorität" value={overlayAufgabe.fields.prioritaet} format="pill" />
              <RecordField label="Frist" value={overlayAufgabe.fields.frist} format="date" />
              <RecordField label="Baustelle" value={overlayAufgabe.baustelleName || '—'} />
              <RecordField label="Gewerk" value={overlayAufgabe.gewerkName || '—'} />
              <RecordField
                label="Verantwortlich"
                value={[overlayAufgabe.fields.verantwortlicher_vorname, overlayAufgabe.fields.verantwortlicher_nachname].filter(Boolean).join(' ') || '—'}
              />
            </RecordSection>
            {overlayAufgabe.fields.beschreibung_aufgabe && (
              <RecordSection title="Beschreibung">
                <RecordField label="" value={overlayAufgabe.fields.beschreibung_aufgabe} format="longtext" />
              </RecordSection>
            )}
            {overlayAufgabe.fields.anmerkungen && (
              <RecordSection title="Anmerkungen">
                <RecordField label="" value={overlayAufgabe.fields.anmerkungen} format="longtext" />
              </RecordSection>
            )}
            <RecordAttachments appId={APP_IDS.AUFGABEN} recordId={overlayAufgabe.record_id} />
          </>
        )}
        {overlayBaustelle && (
          <>
            <RecordHeader
              title={overlayBaustelle.fields.name ?? 'Baustelle'}
              subtitle={[overlayBaustelle.fields.strasse, overlayBaustelle.fields.hausnummer, overlayBaustelle.fields.ort].filter(Boolean).join(', ')}
              badges={
                <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                  {overlayBaustelle.fields.status_baustelle?.label ?? '—'}
                </span>
              }
            />
            <RecordSection title="Details" cols={2}>
              <RecordField label="Status" value={overlayBaustelle.fields.status_baustelle} format="pill" />
              <RecordField label="Startdatum" value={overlayBaustelle.fields.startdatum} format="date" />
              <RecordField label="Enddatum" value={overlayBaustelle.fields.enddatum} format="date" />
              <RecordField
                label="Projektleiter"
                value={[overlayBaustelle.fields.projektleiter_vorname, overlayBaustelle.fields.projektleiter_nachname].filter(Boolean).join(' ') || '—'}
              />
              <RecordField label="Ort" value={overlayBaustelle.fields.ort || '—'} />
            </RecordSection>
            {overlayBaustelle.fields.anmerkungen_baustelle && (
              <RecordSection title="Anmerkungen">
                <RecordField label="" value={overlayBaustelle.fields.anmerkungen_baustelle} format="longtext" />
              </RecordSection>
            )}
            <RecordAttachments appId={APP_IDS.BAUSTELLEN} recordId={overlayBaustelle.record_id} />
          </>
        )}
      </RecordOverlay>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const [repairing, setRepairing] = useState(false);
  const [repairStatus, setRepairStatus] = useState('');
  const [repairDone, setRepairDone] = useState(false);
  const [repairFailed, setRepairFailed] = useState(false);

  const handleRepair = async () => {
    setRepairing(true);
    setRepairStatus('Reparatur wird gestartet...');
    setRepairFailed(false);

    const errorContext = JSON.stringify({
      type: 'data_loading',
      message: error.message,
      stack: (error.stack ?? '').split('\n').slice(0, 10).join('\n'),
      url: window.location.href,
    });

    try {
      const resp = await fetch(REPAIR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ appgroup_id: APPGROUP_ID, error_context: errorContext }),
      });

      if (!resp.ok || !resp.body) {
        setRepairing(false);
        setRepairFailed(true);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith('data: ')) continue;
          const content = line.slice(6);
          if (content.startsWith('[STATUS]')) setRepairStatus(content.replace(/^\[STATUS]\s*/, ''));
          if (content.startsWith('[DONE]')) { setRepairDone(true); setRepairing(false); }
          if (content.startsWith('[ERROR]') && !content.includes('Dashboard-Links')) setRepairFailed(true);
        }
      }
    } catch {
      setRepairing(false);
      setRepairFailed(true);
    }
  };

  if (repairDone) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center">
          <IconCheck size={22} className="text-green-500" />
        </div>
        <div className="text-center">
          <h3 className="font-semibold text-foreground mb-1">Dashboard repariert</h3>
          <p className="text-sm text-muted-foreground max-w-xs">Das Problem wurde behoben. Bitte laden Sie die Seite neu.</p>
        </div>
        <Button size="sm" onClick={() => window.location.reload()}>
          <IconRefresh size={14} className="mr-1" />Neu laden
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          {repairing ? repairStatus : error.message}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onRetry} disabled={repairing}>Erneut versuchen</Button>
        <Button size="sm" onClick={handleRepair} disabled={repairing}>
          {repairing
            ? <span className="inline-block w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-1" />
            : <IconTool size={14} className="mr-1" />}
          {repairing ? 'Reparatur läuft...' : 'Dashboard reparieren'}
        </Button>
      </div>
      {repairFailed && <p className="text-sm text-destructive">Automatische Reparatur fehlgeschlagen. Bitte kontaktieren Sie den Support.</p>}
    </div>
  );
}
