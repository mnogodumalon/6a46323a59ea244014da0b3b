import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { EntitySelectStep } from '@/components/EntitySelectStep';
import { useDashboardData } from '@/hooks/useDashboardData';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import type { Baustellen, Gewerke } from '@/types/app';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  IconBuilding,
  IconHammer,
  IconCircleCheck,
  IconCalendar,
  IconUser,
  IconAlertTriangle,
  IconArrowRight,
  IconRefresh,
} from '@tabler/icons-react';
import { format, parseISO } from 'date-fns';
import { de } from 'date-fns/locale';

const WIZARD_STEPS = [
  { label: 'Baustelle' },
  { label: 'Gewerk' },
  { label: 'Aufgabe' },
  { label: 'Fertig' },
];

function formatDateDE(dateStr?: string): string {
  if (!dateStr) return '–';
  try {
    return format(parseISO(dateStr), 'dd.MM.yyyy', { locale: de });
  } catch {
    return dateStr;
  }
}

export default function AufgabeAnlegenPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { baustellen, gewerke, aufgaben, loading, error, fetchAll } = useDashboardData();

  // Wizard state
  const [step, setStep] = useState<number>(1);
  const [selectedBaustelle, setSelectedBaustelle] = useState<Baustellen | null>(null);
  const [selectedGewerk, setSelectedGewerk] = useState<Gewerke | null>(null);

  // Step 3 form state
  const [titel, setTitel] = useState('');
  const [beschreibung, setBeschreibung] = useState('');
  const [frist, setFrist] = useState('');
  const [prioritaet, setPrioritaet] = useState('');
  const [aufgabeStatus, setAufgabeStatus] = useState('');
  const [verantwVorname, setVerantwVorname] = useState('');
  const [verantwNachname, setVerantwNachname] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Created record id for step 4
  const [createdRecordId, setCreatedRecordId] = useState<string | null>(null);

  // Deep-linking: read baustelleId and step from URL on mount
  useEffect(() => {
    const urlBaustelleId = searchParams.get('baustelleId');
    const urlStep = parseInt(searchParams.get('step') ?? '', 10);

    if (urlBaustelleId && baustellen.length > 0) {
      const found = baustellen.find(b => b.record_id === urlBaustelleId);
      if (found) {
        setSelectedBaustelle(found);
        if (urlStep >= 2 && urlStep <= 4) {
          setStep(urlStep);
        } else {
          setStep(2);
        }
      }
    } else if (urlStep >= 1 && urlStep <= 4) {
      setStep(urlStep);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baustellen]);

  // Sync step to URL
  const handleStepChange = (newStep: number) => {
    setStep(newStep);
    const params = new URLSearchParams(searchParams);
    if (newStep > 1) {
      params.set('step', String(newStep));
    } else {
      params.delete('step');
    }
    if (selectedBaustelle) {
      params.set('baustelleId', selectedBaustelle.record_id);
    }
    setSearchParams(params, { replace: true });
  };

  const handleSelectBaustelle = (id: string) => {
    const found = baustellen.find(b => b.record_id === id) ?? null;
    setSelectedBaustelle(found);
    const params = new URLSearchParams(searchParams);
    if (found) params.set('baustelleId', found.record_id);
    params.set('step', '2');
    setSearchParams(params, { replace: true });
    setStep(2);
  };

  const handleSelectGewerk = (id: string) => {
    const found = gewerke.find(g => g.record_id === id) ?? null;
    setSelectedGewerk(found);
    handleStepChange(3);
  };

  const handleSubmitAufgabe = async () => {
    if (!titel.trim()) return;
    if (!selectedBaustelle || !selectedGewerk) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await LivingAppsService.createAufgabenEntry({
        titel: titel.trim(),
        beschreibung_aufgabe: beschreibung.trim() || undefined,
        frist: frist || undefined,
        prioritaet: prioritaet || undefined,
        status: aufgabeStatus || undefined,
        verantwortlicher_vorname: verantwVorname.trim() || undefined,
        verantwortlicher_nachname: verantwNachname.trim() || undefined,
        baustelle: createRecordUrl(APP_IDS.BAUSTELLEN, selectedBaustelle.record_id),
        gewerk: createRecordUrl(APP_IDS.GEWERKE, selectedGewerk.record_id),
      });
      // Extract created record id from result object
      const entries = Object.entries(result as Record<string, unknown>);
      if (entries.length > 0) {
        const [recordId] = entries[0];
        setCreatedRecordId(recordId);
      }
      await fetchAll();
      handleStepChange(4);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Fehler beim Anlegen der Aufgabe.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setSelectedBaustelle(null);
    setSelectedGewerk(null);
    setTitel('');
    setBeschreibung('');
    setFrist('');
    setPrioritaet('');
    setAufgabeStatus('');
    setVerantwVorname('');
    setVerantwNachname('');
    setSubmitError(null);
    setCreatedRecordId(null);
    const params = new URLSearchParams();
    setSearchParams(params, { replace: true });
    setStep(1);
  };

  const handleResetSameBaustelle = () => {
    setSelectedGewerk(null);
    setTitel('');
    setBeschreibung('');
    setFrist('');
    setPrioritaet('');
    setAufgabeStatus('');
    setVerantwVorname('');
    setVerantwNachname('');
    setSubmitError(null);
    setCreatedRecordId(null);
    const params = new URLSearchParams();
    if (selectedBaustelle) params.set('baustelleId', selectedBaustelle.record_id);
    params.set('step', '2');
    setSearchParams(params, { replace: true });
    setStep(2);
  };

  const prioritaetOptions = LOOKUP_OPTIONS['aufgaben']?.['prioritaet'] ?? [];
  const statusOptions = LOOKUP_OPTIONS['aufgaben']?.['status'] ?? [];

  // Open task count for selected Baustelle
  const openTaskCount = selectedBaustelle
    ? aufgaben.filter(a => {
        const baustelleUrl = a.fields.baustelle ?? '';
        const isSameBaustelle = baustelleUrl.includes(selectedBaustelle.record_id);
        const statusKey = a.fields.status?.key ?? '';
        return isSameBaustelle && statusKey !== 'abgenommen';
      }).length
    : 0;

  return (
    <IntentWizardShell
      title="Aufgabe anlegen"
      subtitle="Neue Aufgabe einer Baustelle und einem Gewerk zuordnen"
      steps={WIZARD_STEPS}
      currentStep={step}
      onStepChange={handleStepChange}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* Step 1: Baustelle wählen */}
      {step === 1 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Baustelle wählen</h2>
            <p className="text-sm text-muted-foreground mt-0.5">Wähle die Baustelle aus, für die die Aufgabe gilt.</p>
          </div>
          <EntitySelectStep
            items={baustellen.map(b => ({
              id: b.record_id,
              title: b.fields.name ?? '(ohne Name)',
              subtitle: [
                b.fields.strasse && b.fields.hausnummer
                  ? `${b.fields.strasse} ${b.fields.hausnummer}`
                  : b.fields.strasse ?? '',
                b.fields.plz && b.fields.ort
                  ? `${b.fields.plz} ${b.fields.ort}`
                  : b.fields.ort ?? '',
              ].filter(Boolean).join(', ') || undefined,
              status: b.fields.status_baustelle
                ? { key: b.fields.status_baustelle.key, label: b.fields.status_baustelle.label }
                : undefined,
              stats: [
                ...(b.fields.startdatum ? [{ label: 'Start', value: formatDateDE(b.fields.startdatum) }] : []),
                ...(b.fields.enddatum ? [{ label: 'Ende', value: formatDateDE(b.fields.enddatum) }] : []),
              ],
              icon: <IconBuilding size={20} className="text-primary" />,
            }))}
            onSelect={handleSelectBaustelle}
            searchPlaceholder="Baustelle suchen..."
            emptyIcon={<IconBuilding size={32} />}
            emptyText="Keine Baustellen gefunden."
          />
        </div>
      )}

      {/* Step 2: Gewerk wählen */}
      {step === 2 && (
        <div className="space-y-4">
          {/* Context: selected Baustelle */}
          {selectedBaustelle && (
            <div className="flex items-center gap-3 p-3 rounded-xl bg-primary/5 border border-primary/20">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <IconBuilding size={16} className="text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Baustelle</p>
                <p className="text-sm font-medium truncate">{selectedBaustelle.fields.name ?? '–'}</p>
              </div>
              <button
                onClick={() => handleStepChange(1)}
                className="ml-auto text-xs text-primary hover:underline shrink-0"
              >
                Ändern
              </button>
            </div>
          )}
          <div>
            <h2 className="text-lg font-semibold text-foreground">Gewerk wählen</h2>
            <p className="text-sm text-muted-foreground mt-0.5">Welches Gewerk ist für die Aufgabe zuständig?</p>
          </div>
          <EntitySelectStep
            items={gewerke.map(g => ({
              id: g.record_id,
              title: g.fields.name ?? '(ohne Name)',
              subtitle: [g.fields.verantwortlicher_vorname, g.fields.verantwortlicher_nachname]
                .filter(Boolean).join(' ') || undefined,
              icon: <IconHammer size={20} className="text-primary" />,
            }))}
            onSelect={handleSelectGewerk}
            searchPlaceholder="Gewerk suchen..."
            emptyIcon={<IconHammer size={32} />}
            emptyText="Keine Gewerke gefunden."
          />
        </div>
      )}

      {/* Step 3: Aufgabe erfassen */}
      {step === 3 && (
        <div className="space-y-5">
          {/* Context cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {selectedBaustelle && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-primary/5 border border-primary/20">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <IconBuilding size={16} className="text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">Baustelle</p>
                  <p className="text-sm font-medium truncate">{selectedBaustelle.fields.name ?? '–'}</p>
                </div>
                <button
                  onClick={() => handleStepChange(1)}
                  className="text-xs text-primary hover:underline shrink-0"
                >
                  Ändern
                </button>
              </div>
            )}
            {selectedGewerk && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-secondary border">
                <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center shrink-0">
                  <IconHammer size={16} className="text-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">Gewerk</p>
                  <p className="text-sm font-medium truncate">{selectedGewerk.fields.name ?? '–'}</p>
                </div>
                <button
                  onClick={() => handleStepChange(2)}
                  className="text-xs text-primary hover:underline shrink-0"
                >
                  Ändern
                </button>
              </div>
            )}
          </div>

          <div>
            <h2 className="text-lg font-semibold text-foreground">Aufgabe erfassen</h2>
            <p className="text-sm text-muted-foreground mt-0.5">Beschreibe die Aufgabe und lege die Details fest.</p>
          </div>

          <div className="space-y-4">
            {/* Titel */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="aufgabe-titel">
                Titel <span className="text-destructive">*</span>
              </label>
              <Input
                id="aufgabe-titel"
                placeholder="z. B. Elektroleitungen verlegen"
                value={titel}
                onChange={e => setTitel(e.target.value)}
                className="text-base"
              />
            </div>

            {/* Beschreibung */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="aufgabe-beschreibung">
                Beschreibung
              </label>
              <textarea
                id="aufgabe-beschreibung"
                rows={3}
                placeholder="Optionale Details zur Aufgabe..."
                value={beschreibung}
                onChange={e => setBeschreibung(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
              />
            </div>

            {/* Frist */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="aufgabe-frist">
                <span className="inline-flex items-center gap-1.5">
                  <IconCalendar size={14} />
                  Frist
                </span>
              </label>
              <Input
                id="aufgabe-frist"
                type="date"
                value={frist}
                onChange={e => setFrist(e.target.value)}
              />
            </div>

            {/* Priorität */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Priorität</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {prioritaetOptions.map(opt => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setPrioritaet(prioritaet === opt.key ? '' : opt.key)}
                    className={`px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
                      prioritaet === opt.key
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-card border-border text-foreground hover:border-primary/50 hover:bg-accent'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Status */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Status</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {statusOptions.map(opt => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setAufgabeStatus(aufgabeStatus === opt.key ? '' : opt.key)}
                    className={`px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
                      aufgabeStatus === opt.key
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-card border-border text-foreground hover:border-primary/50 hover:bg-accent'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Verantwortlicher */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <IconUser size={14} />
                  Verantwortliche Person
                </span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  placeholder="Vorname"
                  value={verantwVorname}
                  onChange={e => setVerantwVorname(e.target.value)}
                />
                <Input
                  placeholder="Nachname"
                  value={verantwNachname}
                  onChange={e => setVerantwNachname(e.target.value)}
                />
              </div>
            </div>
          </div>

          {submitError && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-sm text-destructive">
              <IconAlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => handleStepChange(2)}
              className="sm:w-auto"
            >
              Zurück
            </Button>
            <Button
              onClick={handleSubmitAufgabe}
              disabled={!titel.trim() || submitting}
              className="flex-1 sm:flex-none gap-2"
            >
              {submitting ? 'Wird angelegt...' : 'Aufgabe anlegen'}
              {!submitting && <IconArrowRight size={16} />}
            </Button>
          </div>
        </div>
      )}

      {/* Step 4: Bestätigung */}
      {step === 4 && (
        <div className="space-y-6">
          {/* Success header */}
          <div className="flex flex-col items-center text-center py-6 gap-3">
            <div className="w-16 h-16 rounded-2xl bg-green-100 flex items-center justify-center">
              <IconCircleCheck size={32} className="text-green-600" stroke={1.5} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground">Aufgabe erfolgreich angelegt!</h2>
              <p className="text-sm text-muted-foreground mt-1">Die Aufgabe wurde erstellt und der Baustelle zugeordnet.</p>
            </div>
          </div>

          {/* Summary card */}
          <div className="rounded-2xl border bg-card shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b bg-secondary">
              <p className="text-sm font-semibold text-foreground">Zusammenfassung</p>
            </div>
            <div className="divide-y">
              <div className="flex items-start gap-3 px-4 py-3">
                <span className="text-xs text-muted-foreground w-28 shrink-0 pt-0.5">Titel</span>
                <span className="text-sm font-medium text-foreground">{titel || '–'}</span>
              </div>
              <div className="flex items-start gap-3 px-4 py-3">
                <span className="text-xs text-muted-foreground w-28 shrink-0 pt-0.5">Baustelle</span>
                <span className="text-sm text-foreground">{selectedBaustelle?.fields.name ?? '–'}</span>
              </div>
              <div className="flex items-start gap-3 px-4 py-3">
                <span className="text-xs text-muted-foreground w-28 shrink-0 pt-0.5">Gewerk</span>
                <span className="text-sm text-foreground">{selectedGewerk?.fields.name ?? '–'}</span>
              </div>
              <div className="flex items-start gap-3 px-4 py-3">
                <span className="text-xs text-muted-foreground w-28 shrink-0 pt-0.5">Frist</span>
                <span className="text-sm text-foreground">{frist ? formatDateDE(frist) : '–'}</span>
              </div>
              <div className="flex items-start gap-3 px-4 py-3">
                <span className="text-xs text-muted-foreground w-28 shrink-0 pt-0.5">Priorität</span>
                <span className="text-sm text-foreground">
                  {prioritaetOptions.find(o => o.key === prioritaet)?.label ?? '–'}
                </span>
              </div>
              <div className="flex items-start gap-3 px-4 py-3">
                <span className="text-xs text-muted-foreground w-28 shrink-0 pt-0.5">Status</span>
                <span className="text-sm text-foreground">
                  {statusOptions.find(o => o.key === aufgabeStatus)?.label ?? '–'}
                </span>
              </div>
              {(verantwVorname || verantwNachname) && (
                <div className="flex items-start gap-3 px-4 py-3">
                  <span className="text-xs text-muted-foreground w-28 shrink-0 pt-0.5">Verantwortlich</span>
                  <span className="text-sm text-foreground">
                    {[verantwVorname, verantwNachname].filter(Boolean).join(' ')}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Open task count for this Baustelle */}
          {selectedBaustelle && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200">
              <IconAlertTriangle size={18} className="text-amber-600 shrink-0" />
              <div className="text-sm">
                <span className="font-medium text-amber-800">
                  {openTaskCount} offene {openTaskCount === 1 ? 'Aufgabe' : 'Aufgaben'}
                </span>
                <span className="text-amber-700"> für „{selectedBaustelle.fields.name}"</span>
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row gap-3">
            <Button
              variant="outline"
              onClick={handleResetSameBaustelle}
              className="flex-1 gap-2"
            >
              <IconRefresh size={16} />
              Weitere Aufgabe anlegen
            </Button>
            <Button
              variant="outline"
              onClick={handleReset}
              className="flex-1 gap-2"
            >
              Neue Aufgabe (andere Baustelle)
            </Button>
            <a href="#/" className="flex-1">
              <Button className="w-full gap-2">
                Zurück zum Dashboard
              </Button>
            </a>
          </div>

          {createdRecordId && (
            <p className="text-xs text-muted-foreground text-center">Datensatz-ID: {createdRecordId}</p>
          )}
        </div>
      )}
    </IntentWizardShell>
  );
}
