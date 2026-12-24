/**
 * Project Info / Zeeshan Ahmed branding.
 *
 * Single source of truth for the project details that appear on every
 * client-facing output: the A3 sheet title block, the Client Presentation
 * PDF, and the Estimate / BOQ headers. Filled once in the left-panel
 * "Project Info" section; persisted to localStorage and shared across all
 * exports. Also round-trips inside saved project (.json) files.
 */

export interface ProjectRevision {
  /** Revision label, e.g. "0", "1", "2" */
  rev: string;
  /** ISO date (yyyy-mm-dd) */
  date: string;
  description: string;
}

export interface ProjectInfo {
  companyName: string;
  tagline: string;
  projectName: string;
  clientName: string;
  projectAddress: string;
  /** ISO date (yyyy-mm-dd) */
  date: string;
  drawnBy: string;
  checkedBy: string;
  revisions: ProjectRevision[];
}

const PROJECT_INFO_KEY = 'facade-studio:project-info:v1';

export const DEFAULT_COMPANY_NAME = 'Zeeshan Ahmed';
export const DEFAULT_TAGLINE = '';
export const DEFAULT_DRAWN_BY = 'Zeeshan Ahmed';

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isValidIsoDate(value: unknown): value is string {
  return (
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

function cleanText(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function getDefaultProjectInfo(): ProjectInfo {
  return {
    companyName: DEFAULT_COMPANY_NAME,
    tagline: DEFAULT_TAGLINE,
    projectName: '',
    clientName: '',
    projectAddress: '',
    date: todayIso(),
    drawnBy: DEFAULT_DRAWN_BY,
    checkedBy: '',
    revisions: [
      { rev: '0', date: todayIso(), description: 'First issue' },
    ],
  };
}

function sanitizeRevision(raw: unknown): ProjectRevision | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rev = cleanText(obj.rev, 8);
  if (rev === '') return null;
  return {
    rev,
    date: isValidIsoDate(obj.date) ? obj.date : todayIso(),
    description: cleanText(obj.description, 200) || '—',
  };
}

export function sanitizeProjectInfo(raw: unknown): ProjectInfo {
  const defaults = getDefaultProjectInfo();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;

  const revisions = Array.isArray(obj.revisions)
    ? obj.revisions
        .map(sanitizeRevision)
        .filter((r): r is ProjectRevision => r !== null)
        .slice(0, 12)
    : [];

  return {
    // Personal branding only: any legacy company/tagline is discarded.
    companyName: defaults.companyName,
    tagline: '',
    projectName: cleanText(obj.projectName),
    clientName: cleanText(obj.clientName),
    projectAddress: cleanText(obj.projectAddress, 300),
    date: isValidIsoDate(obj.date) ? obj.date : defaults.date,
    drawnBy: cleanText(obj.drawnBy) || defaults.drawnBy,
    checkedBy: cleanText(obj.checkedBy),
    revisions: revisions.length > 0 ? revisions : defaults.revisions,
  };
}

export function loadProjectInfo(): ProjectInfo {
  const defaults = getDefaultProjectInfo();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(PROJECT_INFO_KEY);
    if (!raw) return defaults;
    return sanitizeProjectInfo(JSON.parse(raw));
  } catch {
    return defaults;
  }
}

export function saveProjectInfo(info: ProjectInfo): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROJECT_INFO_KEY, JSON.stringify(info));
  } catch {
    // Ignore storage quota or private-mode restrictions silently
  }
}

/** Next revision label after the last one in the list ("0" -> "1"). */
export function nextRevisionLabel(revisions: readonly ProjectRevision[]): string {
  let max = -1;
  for (const r of revisions) {
    const n = Number.parseInt(r.rev, 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return String(max + 1);
}

/** "2026-12-07" -> "07 Dec 2026" (same style as the sheet title block). */
export function formatProjectDate(isoDate: string): string {
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = months[parsed.getMonth()] ?? 'Jan';
  return `${day} ${month} ${parsed.getFullYear()}`;
}
