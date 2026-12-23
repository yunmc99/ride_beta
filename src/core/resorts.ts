import data from '../data/resorts.json';
import type { Resort } from './types';

export const RESORTS = data.resorts as unknown as Resort[];
export const ATTRIBUTION = data.attribution;
export const findResort = (id: string | null) => RESORTS.find((r) => r.id === id) ?? null;
