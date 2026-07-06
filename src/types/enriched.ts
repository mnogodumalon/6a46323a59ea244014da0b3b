import type { Aufgaben } from './app';

export type EnrichedAufgaben = Aufgaben & {
  baustelleName: string;
  gewerkName: string;
};
