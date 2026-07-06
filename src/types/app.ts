// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
export type GeoLocation = { lat: number; long: number; info?: string };

export type AttachmentType = 'file' | 'note' | 'url' | 'json';
export interface Attachment {
  id: string;
  type: AttachmentType;
  label: string | null;
  value: string | null;
  active: boolean;
  createdat?: string | null;
  updatedat?: string | null;
}

export interface AttachmentInput {
  type: AttachmentType;
  label?: string;
  value: string;
  active?: boolean;
}

export interface Baustellen {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    name?: string;
    strasse?: string;
    hausnummer?: string;
    plz?: string;
    ort?: string;
    projektleiter_vorname?: string;
    projektleiter_nachname?: string;
    startdatum?: string; // Format: YYYY-MM-DD oder ISO String
    enddatum?: string; // Format: YYYY-MM-DD oder ISO String
    status_baustelle?: LookupValue;
    anmerkungen_baustelle?: string;
  };
}

export interface Gewerke {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    name?: string;
    beschreibung?: string;
    verantwortlicher_vorname?: string;
    verantwortlicher_nachname?: string;
    telefon?: string;
    email?: string;
  };
}

export interface Aufgaben {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    titel?: string;
    beschreibung_aufgabe?: string;
    baustelle?: string; // applookup -> URL zu 'Baustellen' Record
    gewerk?: string; // applookup -> URL zu 'Gewerke' Record
    verantwortlicher_vorname?: string;
    verantwortlicher_nachname?: string;
    frist?: string; // Format: YYYY-MM-DD oder ISO String
    status?: LookupValue;
    prioritaet?: LookupValue;
    anmerkungen?: string;
    foto?: string;
  };
}

export const APP_IDS = {
  BAUSTELLEN: '6a463109f7a4549941655156',
  GEWERKE: '6a46310c9e37fda7b57c087f',
  AUFGABEN: '6a46310d97d07bdac5950888',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'baustellen': {
    status_baustelle: [{ key: "planung", label: "Planung" }, { key: "aktiv", label: "Aktiv" }, { key: "abgeschlossen", label: "Abgeschlossen" }, { key: "pausiert", label: "Pausiert" }],
  },
  'aufgaben': {
    status: [{ key: "offen", label: "Offen" }, { key: "in_arbeit", label: "In Arbeit" }, { key: "pruefung", label: "Prüfung" }, { key: "abgenommen", label: "Abgenommen" }, { key: "blockiert", label: "Blockiert" }],
    prioritaet: [{ key: "niedrig", label: "Niedrig" }, { key: "mittel", label: "Mittel" }, { key: "hoch", label: "Hoch" }, { key: "kritisch", label: "Kritisch" }],
  },
};

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'baustellen': {
    'name': 'string/text',
    'strasse': 'string/text',
    'hausnummer': 'string/text',
    'plz': 'string/text',
    'ort': 'string/text',
    'projektleiter_vorname': 'string/text',
    'projektleiter_nachname': 'string/text',
    'startdatum': 'date/date',
    'enddatum': 'date/date',
    'status_baustelle': 'lookup/select',
    'anmerkungen_baustelle': 'string/textarea',
  },
  'gewerke': {
    'name': 'string/text',
    'beschreibung': 'string/textarea',
    'verantwortlicher_vorname': 'string/text',
    'verantwortlicher_nachname': 'string/text',
    'telefon': 'string/tel',
    'email': 'string/email',
  },
  'aufgaben': {
    'titel': 'string/text',
    'beschreibung_aufgabe': 'string/textarea',
    'baustelle': 'applookup/select',
    'gewerk': 'applookup/select',
    'verantwortlicher_vorname': 'string/text',
    'verantwortlicher_nachname': 'string/text',
    'frist': 'date/date',
    'status': 'lookup/radio',
    'prioritaet': 'lookup/radio',
    'anmerkungen': 'string/textarea',
    'foto': 'file',
  },
};

export const HUB_TOPOLOGY: Record<string, { field: string; entity: string }[]> = {
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateBaustellen = StripLookup<Baustellen['fields']>;
export type CreateGewerke = StripLookup<Gewerke['fields']>;
export type CreateAufgaben = StripLookup<Aufgaben['fields']>;