import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { EntitySelectStep } from '@/components/EntitySelectStep';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { useDashboardData } from '@/hooks/useDashboardData';
import { LivingAppsService, extractRecordId } from '@/services/livingAppsService';
import { LOOKUP_OPTIONS } from '@/types/app';
import type { Baustellen, Aufgaben } from '@/types/app';
import {
  IconBuilding,
  IconChevronRight,
  IconChevronLeft,
  IconCheck,
  IconAlertTriangle,
  IconCircleCheck,
  IconClipboardList,
  IconRefresh,
} from '@tabler/icons-react';

const WIZARD_STEPS = [
  { label: 'Baustelle wählen' },
  { label: 'Aufgaben prüfen' },
  { label: 'Abschließen' },
];

function formatDate(val: string | undefined): string {
  if (!val) return '—';
  try {
    const d = new Date(val);
    return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return val;
  }
}

// Determine if a task status counts as "completed"
const COMPLETED_STATUSES = new Set(['abgenommen']);

function isTaskCompleted(aufgabe: Aufgaben): boolean {
  const statusKey = typeof aufgabe.fields.status === 'object' && aufgabe.fields.status !== null
    ? (aufgabe.fields.status as { key: string }).key
    : aufgabe.fields.status as string | undefined;
  return !!statusKey && COMPLETED_STATUSES.has(statusKey);
}

function getStatusKey(aufgabe: Aufgaben): string | undefined {
  if (!aufgabe.fields.status) return undefined;
  if (typeof aufgabe.fields.status === 'object' && 'key' in aufgabe.fields.status) {
    return (aufgabe.fields.status as { key: string }).key;
  }
  return aufgabe.fields.status as string;
}

function getStatusLabel(aufgabe: Aufgaben): string | undefined {
  if (!aufgabe.fields.status) return undefined;
  if (typeof aufgabe.fields.status === 'object' && 'label' in aufgabe.fields.status) {
    return (aufgabe.fields.status as { label: string }).label;
  }
  return getStatusKey(aufgabe);
}

function getPrioritaetKey(aufgabe: Aufgaben): string | undefined {
  if (!aufgabe.fields.prioritaet) return undefined;
  if (typeof aufgabe.fields.prioritaet === 'object' && 'key' in aufgabe.fields.prioritaet) {
    return (aufgabe.fields.prioritaet as { key: string }).key;
  }
  return aufgabe.fields.prioritaet as string;
}

function getPrioritaetLabel(aufgabe: Aufgaben): string | undefined {
  if (!aufgabe.fields.prioritaet) return undefined;
  if (typeof aufgabe.fields.prioritaet === 'object' && 'label' in aufgabe.fields.prioritaet) {
    return (aufgabe.fields.prioritaet as { label: string }).label;
  }
  return getPrioritaetKey(aufgabe);
}

const PRIORITAET_COLORS: Record<string, string> = {
  niedrig: 'bg-slate-100 text-slate-600',
  mittel: 'bg-blue-100 text-blue-700',
  hoch: 'bg-orange-100 text-orange-700',
  kritisch: 'bg-red-100 text-red-700',
};

// Context card showing the selected Baustelle
function BaustelleContextCard({ baustelle }: { baustelle: Baustellen }) {
  const f = baustelle.fields;
  const addressLine = [f.strasse, f.hausnummer].filter(Boolean).join(' ');
  const cityLine = [f.plz, f.ort].filter(Boolean).join(' ');
  const address = [addressLine, cityLine].filter(Boolean).join(', ');
  const statusObj = f.status_baustelle;
  const statusKey = statusObj ? (typeof statusObj === 'object' ? (statusObj as { key: string }).key : statusObj as string) : undefined;
  const statusLabel = statusObj ? (typeof statusObj === 'object' ? (statusObj as { label: string }).label : statusObj as string) : undefined;

  return (
    <div className="flex items-start gap-3 p-4 rounded-xl border bg-card overflow-hidden">
      <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
        <IconBuilding size={20} className="text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-sm truncate">{f.name ?? '—'}</span>
          {statusKey && <StatusBadge statusKey={statusKey} label={statusLabel} />}
        </div>
        {address && <p className="text-xs text-muted-foreground mt-0.5 truncate">{address}</p>}
        <div className="flex gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
          {f.startdatum && <span>Start: <span className="font-medium text-foreground">{formatDate(f.startdatum)}</span></span>}
          {f.enddatum && <span>Ende: <span className="font-medium text-foreground">{formatDate(f.enddatum)}</span></span>}
        </div>
      </div>
    </div>
  );
}

export default function BaustelleAbschliessenPage() {
  const [searchParams] = useSearchParams();
  const { baustellen, aufgaben, gewerkeMap, loading, error, fetchAll } = useDashboardData();

  const [step, setStep] = useState(1);
  const [selectedBaustelleId, setSelectedBaustelleId] = useState<string | null>(null);

  // Task status update state: taskId -> selected status key
  const [taskStatusUpdates, setTaskStatusUpdates] = useState<Record<string, string>>({});
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const [savedTaskIds, setSavedTaskIds] = useState<Set<string>>(new Set());

  // Step 3 state
  const [abschlussStatus, setAbschlussStatus] = useState<string>('');
  const [anmerkungen, setAnmerkungen] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Deep-linking: pre-select baustelle from URL param and jump to step 2
  useEffect(() => {
    const baustelleId = searchParams.get('baustelleId');
    if (baustelleId) {
      setSelectedBaustelleId(baustelleId);
      setStep(2);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pre-select abgeschlossen status when entering step 3
  useEffect(() => {
    if (step === 3 && !abschlussStatus) {
      const statusOptions = LOOKUP_OPTIONS['baustellen']?.['status_baustelle'] ?? [];
      const abgeschlossen = statusOptions.find(o => o.key === 'abgeschlossen');
      if (abgeschlossen) setAbschlussStatus(abgeschlossen.key);
      else if (statusOptions.length > 0) setAbschlussStatus(statusOptions[0].key);
    }
  }, [step, abschlussStatus]);

  // Derive the selected Baustelle record
  const selectedBaustelle = useMemo(
    () => baustellen.find(b => b.record_id === selectedBaustelleId) ?? null,
    [baustellen, selectedBaustelleId]
  );

  // Filter Aufgaben for selected Baustelle
  const baustelleAufgaben = useMemo(() => {
    if (!selectedBaustelleId) return [];
    return aufgaben.filter(a => {
      const id = extractRecordId(a.fields.baustelle);
      return id === selectedBaustelleId;
    });
  }, [aufgaben, selectedBaustelleId]);

  const totalTasks = baustelleAufgaben.length;
  const completedTasks = baustelleAufgaben.filter(isTaskCompleted).length;
  const openTasks = totalTasks - completedTasks;
  const progressPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Group tasks by status key
  const tasksByStatus = useMemo(() => {
    const groups: Record<string, Aufgaben[]> = {};
    for (const task of baustelleAufgaben) {
      const key = getStatusKey(task) ?? 'unbekannt';
      if (!groups[key]) groups[key] = [];
      groups[key].push(task);
    }
    return groups;
  }, [baustelleAufgaben]);

  const statusOptions = LOOKUP_OPTIONS['aufgaben']?.['status'] ?? [];
  const baustellenStatusOptions = LOOKUP_OPTIONS['baustellen']?.['status_baustelle'] ?? [];

  function handleSelectBaustelle(id: string) {
    setSelectedBaustelleId(id);
    setStep(2);
  }

  async function handleSaveTaskStatus(taskId: string) {
    const newStatusKey = taskStatusUpdates[taskId];
    if (!newStatusKey) return;
    setSavingTaskId(taskId);
    try {
      await LivingAppsService.updateAufgabenEntry(taskId, { status: newStatusKey });
      await fetchAll();
      setSavedTaskIds(prev => new Set(prev).add(taskId));
    } catch {
      // error is handled by the error bus
    } finally {
      setSavingTaskId(null);
    }
  }

  async function handleAbschliessen() {
    if (!selectedBaustelleId || !abschlussStatus) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await LivingAppsService.updateBaustellenEntry(selectedBaustelleId, {
        status_baustelle: abschlussStatus,
        anmerkungen_baustelle: anmerkungen || undefined,
      });
      setSuccess(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unbekannter Fehler');
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setSelectedBaustelleId(null);
    setTaskStatusUpdates({});
    setSavedTaskIds(new Set());
    setAbschlussStatus('');
    setAnmerkungen('');
    setSuccess(false);
    setSubmitError(null);
    setStep(1);
  }

  function getGewerkName(aufgabe: Aufgaben): string {
    const gewerk = aufgabe.fields.gewerk;
    if (!gewerk) return '—';
    // If enriched via gewerkeMap
    const id = extractRecordId(gewerk);
    if (id) {
      const g = gewerkeMap.get(id);
      if (g) return g.fields.name ?? '—';
    }
    // If it's a label string from enriched
    if (typeof gewerk === 'object' && gewerk !== null && 'label' in (gewerk as object)) {
      return (gewerk as { label: string }).label;
    }
    return '—';
  }

  // ALL hooks are above — no early returns before this line

  return (
    <IntentWizardShell
      title="Baustelle abschließen"
      subtitle="Prüfe offene Aufgaben und schließe die Baustelle ab"
      steps={WIZARD_STEPS}
      currentStep={step}
      onStepChange={setStep}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* ===================== STEP 1: Baustelle wählen ===================== */}
      {step === 1 && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Wähle die Baustelle, die du abschließen möchtest.
          </p>
          <EntitySelectStep
            searchPlaceholder="Baustelle suchen..."
            emptyText="Keine Baustellen gefunden."
            emptyIcon={<IconBuilding size={32} />}
            items={baustellen.map(b => {
              const f = b.fields;
              const addressLine = [f.strasse, f.hausnummer].filter(Boolean).join(' ');
              const cityLine = [f.plz, f.ort].filter(Boolean).join(' ');
              const subtitle = [addressLine, cityLine].filter(Boolean).join(', ');
              const statusObj = f.status_baustelle;
              const statusKey = statusObj ? (typeof statusObj === 'object' ? (statusObj as { key: string }).key : statusObj as string) : undefined;
              const statusLabel = statusObj ? (typeof statusObj === 'object' ? (statusObj as { label: string }).label : statusObj as string) : undefined;
              return {
                id: b.record_id,
                title: f.name ?? '—',
                subtitle: subtitle || undefined,
                status: statusKey ? { key: statusKey, label: statusLabel ?? statusKey } : undefined,
                stats: [
                  ...(f.startdatum ? [{ label: 'Start', value: formatDate(f.startdatum) }] : []),
                  ...(f.enddatum ? [{ label: 'Ende', value: formatDate(f.enddatum) }] : []),
                ],
                icon: <IconBuilding size={20} className="text-primary" />,
              };
            })}
            onSelect={handleSelectBaustelle}
          />
        </div>
      )}

      {/* ===================== STEP 2: Aufgaben prüfen ===================== */}
      {step === 2 && selectedBaustelle && (
        <div className="space-y-5">
          {/* Context card */}
          <BaustelleContextCard baustelle={selectedBaustelle} />

          {/* Progress summary */}
          <div className="p-4 rounded-xl border bg-card space-y-2 overflow-hidden">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium flex items-center gap-1.5">
                <IconClipboardList size={16} className="text-muted-foreground" />
                Aufgabenfortschritt
              </span>
              <span className="text-muted-foreground">
                <span className="font-semibold text-foreground">{completedTasks}</span> von {totalTasks} abgeschlossen
              </span>
            </div>
            <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  progressPercent === 100 ? 'bg-green-500' : progressPercent >= 50 ? 'bg-primary' : 'bg-amber-500'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">{progressPercent}% abgeschlossen</p>
          </div>

          {/* Tasks grouped by status */}
          {totalTasks === 0 ? (
            <div className="text-center py-10 text-muted-foreground">
              <IconClipboardList size={32} className="mx-auto mb-3 opacity-40" />
              <p className="text-sm">Keine Aufgaben für diese Baustelle gefunden.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {statusOptions.map(statusOpt => {
                const tasks = tasksByStatus[statusOpt.key] ?? [];
                if (tasks.length === 0) return null;
                return (
                  <div key={statusOpt.key} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge statusKey={statusOpt.key} label={statusOpt.label} />
                      <span className="text-xs text-muted-foreground">{tasks.length} Aufgabe{tasks.length !== 1 ? 'n' : ''}</span>
                    </div>
                    {tasks.map(task => {
                      const prioritaetKey = getPrioritaetKey(task);
                      const prioritaetLabel = getPrioritaetLabel(task);
                      const currentTaskStatusKey = taskStatusUpdates[task.record_id] ?? getStatusKey(task) ?? '';
                      const isSaving = savingTaskId === task.record_id;
                      const wasSaved = savedTaskIds.has(task.record_id);
                      const hasChange = taskStatusUpdates[task.record_id] !== undefined && taskStatusUpdates[task.record_id] !== getStatusKey(task);

                      return (
                        <div key={task.record_id} className="p-4 rounded-xl border bg-card overflow-hidden">
                          <div className="flex items-start gap-3">
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-sm truncate">{task.fields.titel ?? '—'}</span>
                                {prioritaetKey && (
                                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full shrink-0 ${
                                    PRIORITAET_COLORS[prioritaetKey] ?? 'bg-muted text-muted-foreground'
                                  }`}>
                                    {prioritaetLabel ?? prioritaetKey}
                                  </span>
                                )}
                                {wasSaved && !hasChange && (
                                  <span className="text-xs text-green-600 flex items-center gap-0.5 shrink-0">
                                    <IconCheck size={12} stroke={2.5} /> Gespeichert
                                  </span>
                                )}
                              </div>
                              <div className="flex gap-3 text-xs text-muted-foreground flex-wrap">
                                <span>Gewerk: <span className="font-medium text-foreground">{getGewerkName(task)}</span></span>
                                {task.fields.frist && (
                                  <span>Frist: <span className="font-medium text-foreground">{formatDate(task.fields.frist)}</span></span>
                                )}
                              </div>
                            </div>
                          </div>
                          {/* Inline status update */}
                          <div className="mt-3 flex items-center gap-2 flex-wrap">
                            <select
                              value={currentTaskStatusKey}
                              onChange={e => setTaskStatusUpdates(prev => ({ ...prev, [task.record_id]: e.target.value }))}
                              className="flex-1 min-w-0 h-8 rounded-md border bg-background px-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                            >
                              <option value="">Status wählen...</option>
                              {statusOptions.map(opt => (
                                <option key={opt.key} value={opt.key}>{opt.label}</option>
                              ))}
                            </select>
                            <Button
                              size="sm"
                              variant={hasChange ? 'default' : 'outline'}
                              onClick={() => handleSaveTaskStatus(task.record_id)}
                              disabled={!hasChange || isSaving}
                              className="shrink-0"
                            >
                              {isSaving ? (
                                <IconRefresh size={14} className="animate-spin" />
                              ) : (
                                'Speichern'
                              )}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {/* Tasks with unknown/missing status */}
              {(() => {
                const knownKeys = new Set(statusOptions.map(s => s.key));
                const unknownTasks = baustelleAufgaben.filter(t => {
                  const key = getStatusKey(t);
                  return !key || !knownKeys.has(key);
                });
                if (unknownTasks.length === 0) return null;
                return (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-full">Kein Status</span>
                    </div>
                    {unknownTasks.map(task => {
                      const prioritaetKey = getPrioritaetKey(task);
                      const prioritaetLabel = getPrioritaetLabel(task);
                      const currentTaskStatusKey = taskStatusUpdates[task.record_id] ?? '';
                      const isSaving = savingTaskId === task.record_id;
                      const wasSaved = savedTaskIds.has(task.record_id);
                      const hasChange = taskStatusUpdates[task.record_id] !== undefined && taskStatusUpdates[task.record_id] !== '';

                      return (
                        <div key={task.record_id} className="p-4 rounded-xl border bg-card overflow-hidden">
                          <div className="flex items-start gap-3">
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-sm truncate">{task.fields.titel ?? '—'}</span>
                                {prioritaetKey && (
                                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full shrink-0 ${
                                    PRIORITAET_COLORS[prioritaetKey] ?? 'bg-muted text-muted-foreground'
                                  }`}>
                                    {prioritaetLabel ?? prioritaetKey}
                                  </span>
                                )}
                                {wasSaved && !hasChange && (
                                  <span className="text-xs text-green-600 flex items-center gap-0.5 shrink-0">
                                    <IconCheck size={12} stroke={2.5} /> Gespeichert
                                  </span>
                                )}
                              </div>
                              <div className="flex gap-3 text-xs text-muted-foreground flex-wrap">
                                <span>Gewerk: <span className="font-medium text-foreground">{getGewerkName(task)}</span></span>
                                {task.fields.frist && (
                                  <span>Frist: <span className="font-medium text-foreground">{formatDate(task.fields.frist)}</span></span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="mt-3 flex items-center gap-2 flex-wrap">
                            <select
                              value={currentTaskStatusKey}
                              onChange={e => setTaskStatusUpdates(prev => ({ ...prev, [task.record_id]: e.target.value }))}
                              className="flex-1 min-w-0 h-8 rounded-md border bg-background px-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                            >
                              <option value="">Status wählen...</option>
                              {statusOptions.map(opt => (
                                <option key={opt.key} value={opt.key}>{opt.label}</option>
                              ))}
                            </select>
                            <Button
                              size="sm"
                              variant={hasChange ? 'default' : 'outline'}
                              onClick={() => handleSaveTaskStatus(task.record_id)}
                              disabled={!hasChange || isSaving}
                              className="shrink-0"
                            >
                              {isSaving ? (
                                <IconRefresh size={14} className="animate-spin" />
                              ) : (
                                'Speichern'
                              )}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Navigation */}
          <div className="flex items-center justify-between pt-2">
            <Button variant="outline" onClick={() => setStep(1)} className="gap-1.5">
              <IconChevronLeft size={16} stroke={2} />
              Zurück
            </Button>
            <Button onClick={() => setStep(3)} className="gap-1.5">
              Weiter
              <IconChevronRight size={16} stroke={2} />
            </Button>
          </div>
        </div>
      )}

      {/* ===================== STEP 3: Baustelle abschließen ===================== */}
      {step === 3 && selectedBaustelle && (
        <div className="space-y-5">
          {success ? (
            /* Success state */
            <div className="flex flex-col items-center justify-center py-16 gap-4 text-center">
              <div className="w-14 h-14 rounded-2xl bg-green-100 flex items-center justify-center">
                <IconCircleCheck size={28} className="text-green-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-foreground">Baustelle erfolgreich abgeschlossen!</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  {selectedBaustelle.fields.name} wurde als abgeschlossen markiert.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 mt-2">
                <Button onClick={handleReset} variant="outline" className="gap-1.5">
                  <IconBuilding size={16} />
                  Neue Baustelle prüfen
                </Button>
                <a href="#/">
                  <Button variant="default">Zurück zum Dashboard</Button>
                </a>
              </div>
            </div>
          ) : (
            <>
              {/* Context card */}
              <BaustelleContextCard baustelle={selectedBaustelle} />

              {/* Task stats summary */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl border bg-card text-center overflow-hidden">
                  <div className="text-2xl font-bold text-foreground">{totalTasks}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">Gesamt</div>
                </div>
                <div className="p-3 rounded-xl border bg-green-50 text-center overflow-hidden">
                  <div className="text-2xl font-bold text-green-700">{completedTasks}</div>
                  <div className="text-xs text-green-600 mt-0.5">Abgenommen</div>
                </div>
                <div className={`p-3 rounded-xl border text-center overflow-hidden ${openTasks > 0 ? 'bg-amber-50' : 'bg-card'}`}>
                  <div className={`text-2xl font-bold ${openTasks > 0 ? 'text-amber-700' : 'text-foreground'}`}>{openTasks}</div>
                  <div className={`text-xs mt-0.5 ${openTasks > 0 ? 'text-amber-600' : 'text-muted-foreground'}`}>Offen</div>
                </div>
              </div>

              {/* Warning for open tasks */}
              {openTasks > 0 && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                  <IconAlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" stroke={2} />
                  <p className="text-sm">
                    Es gibt noch <strong>{openTasks}</strong> offene Aufgabe{openTasks !== 1 ? 'n' : ''}. Du kannst die Baustelle trotzdem abschließen.
                  </p>
                </div>
              )}

              {/* Abschluss form */}
              <div className="p-4 rounded-xl border bg-card space-y-4 overflow-hidden">
                <h3 className="font-semibold text-sm">Abschlussstatus festlegen</h3>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Status</label>
                  <select
                    value={abschlussStatus}
                    onChange={e => setAbschlussStatus(e.target.value)}
                    className="w-full h-9 rounded-md border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                  >
                    <option value="">Status wählen...</option>
                    {baustellenStatusOptions.map(opt => (
                      <option key={opt.key} value={opt.key}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Anmerkungen (optional)</label>
                  <textarea
                    value={anmerkungen}
                    onChange={e => setAnmerkungen(e.target.value)}
                    placeholder="Abschlussbemerkungen zur Baustelle..."
                    rows={3}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-primary/50 placeholder:text-muted-foreground"
                  />
                </div>
              </div>

              {submitError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive">
                  <IconAlertTriangle size={16} className="shrink-0 mt-0.5" stroke={2} />
                  <p className="text-sm">{submitError}</p>
                </div>
              )}

              {/* Navigation */}
              <div className="flex items-center justify-between pt-2">
                <Button variant="outline" onClick={() => setStep(2)} className="gap-1.5">
                  <IconChevronLeft size={16} stroke={2} />
                  Zurück
                </Button>
                <Button
                  onClick={handleAbschliessen}
                  disabled={!abschlussStatus || submitting}
                  className="gap-1.5"
                >
                  {submitting ? (
                    <>
                      <IconRefresh size={16} className="animate-spin" />
                      Wird gespeichert...
                    </>
                  ) : (
                    <>
                      <IconCircleCheck size={16} stroke={2} />
                      Baustelle abschließen
                    </>
                  )}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </IntentWizardShell>
  );
}
