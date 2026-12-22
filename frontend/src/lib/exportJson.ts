import { ApiError } from './api';
import type { Design } from './types';

const FORMAT = 'crescode-design';
/** Files exported while the app was still called mona. */
const FORMER_FORMAT = 'mona-design';
const SCHEMA_VERSION = 1;

/** The same bytes whatever the display language: statuses are stored values. */
export function toJson(name: string, design: Design): string {
  return `${JSON.stringify({ format: FORMAT, schemaVersion: SCHEMA_VERSION, name, design }, null, 2)}\n`;
}

/** Checks only that this is one of our files. The server validates the design itself. */
export function parseExport(text: string): { name: string; design: unknown } {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new ApiError('IMPORT_INVALID');
  }
  const file = (data ?? {}) as Record<string, unknown>;
  const { format, schemaVersion, name, design } = file;
  const known = format === FORMAT || format === FORMER_FORMAT;
  if (!known || typeof schemaVersion !== 'number' || typeof name !== 'string') {
    throw new ApiError('IMPORT_INVALID');
  }
  if (schemaVersion > SCHEMA_VERSION) throw new ApiError('IMPORT_VERSION');
  return { name, design };
}
