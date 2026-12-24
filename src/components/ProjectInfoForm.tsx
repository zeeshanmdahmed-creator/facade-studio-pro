import { Plus } from 'lucide-react';
import { useState } from 'react';
import {
  ProjectInfo,
  formatProjectDate,
  nextRevisionLabel,
} from '../lib/projectInfo';

interface ProjectInfoFormProps {
  info: ProjectInfo;
  onChange: (next: ProjectInfo) => void;
}

const inputClass =
  'w-full h-9 px-3 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors';

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-slate-900 mb-1">
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1 text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

/**
 * Project Info / Branding form (left-panel accordion section).
 * One fill feeds the app header, the A3 sheet title block, the Client
 * Presentation PDF and the Estimate / BOQ headers.
 */
export function ProjectInfoForm({ info, onChange }: ProjectInfoFormProps) {
  const [newRevisionDesc, setNewRevisionDesc] = useState('');

  const set = <K extends keyof ProjectInfo>(key: K, value: ProjectInfo[K]) =>
    onChange({ ...info, [key]: value });

  const handleAddRevision = () => {
    const description = newRevisionDesc.trim();
    if (!description) return;
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    onChange({
      ...info,
      revisions: [
        ...info.revisions,
        { rev: nextRevisionLabel(info.revisions), date: iso, description },
      ],
    });
    setNewRevisionDesc('');
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        Fill once — the project details below appear on the A3 sheet title
        block, the client presentation and the estimate / BOQ headers.
        Branding is always <strong>by Zeeshan Ahmed</strong>.
      </p>



      <Field label="Project name">
        <input
          type="text"
          value={info.projectName}
          onChange={(e) => set('projectName', e.target.value)}
          placeholder="e.g. Sharma Residence"
          aria-label="Project name"
          className={inputClass}
        />
      </Field>

      <Field label="Client name">
        <input
          type="text"
          value={info.clientName}
          onChange={(e) => set('clientName', e.target.value)}
          placeholder="e.g. Rajesh Sharma"
          aria-label="Client name"
          className={inputClass}
        />
      </Field>

      <Field label="Project address">
        <input
          type="text"
          value={info.projectAddress}
          onChange={(e) => set('projectAddress', e.target.value)}
          placeholder="e.g. Plot 12, Road No. 4, Hyderabad"
          aria-label="Project address"
          className={inputClass}
        />
      </Field>

      <div className="grid grid-cols-2 gap-2.5">
        <Field label="Drawn by">
          <input
            type="text"
            value={info.drawnBy}
            onChange={(e) => set('drawnBy', e.target.value)}
            placeholder="Zeeshan Ahmed"
            aria-label="Drawn by"
            className={inputClass}
          />
        </Field>
        <Field label="Checked by">
          <input
            type="text"
            value={info.checkedBy}
            onChange={(e) => set('checkedBy', e.target.value)}
            placeholder="—"
            aria-label="Checked by"
            className={inputClass}
          />
        </Field>
      </div>

      <Field label="Date">
        <input
          type="date"
          value={info.date}
          onChange={(e) => set('date', e.target.value)}
          aria-label="Project date"
          className={inputClass}
        />
      </Field>

      {/* Revision history (starts at Rev 0) */}
      <div className="pt-3 border-t border-slate-100">
        <span className="block text-xs font-semibold text-slate-900 mb-1.5">
          Revisions
        </span>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-200">
              <th className="py-1 pr-2 font-medium w-10">Rev</th>
              <th className="py-1 pr-2 font-medium w-24">Date</th>
              <th className="py-1 font-medium">Description</th>
            </tr>
          </thead>
          <tbody>
            {info.revisions.map((rev) => (
              <tr key={rev.rev} className="border-b border-slate-100">
                <td className="py-1.5 pr-2 font-mono tabular-nums font-medium text-slate-900">
                  {rev.rev}
                </td>
                <td className="py-1.5 pr-2 font-mono tabular-nums text-slate-600">
                  {formatProjectDate(rev.date)}
                </td>
                <td className="py-1.5 text-slate-700">{rev.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 flex items-center gap-2">
          <input
            type="text"
            value={newRevisionDesc}
            onChange={(e) => setNewRevisionDesc(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddRevision();
              }
            }}
            placeholder={`Add Rev ${nextRevisionLabel(info.revisions)} — e.g. Balcony railing changed`}
            aria-label="New revision description"
            className={`${inputClass} flex-1 min-w-0`}
          />
          <button
            type="button"
            onClick={handleAddRevision}
            disabled={newRevisionDesc.trim() === ''}
            aria-label="Add revision"
            className="h-9 w-9 shrink-0 rounded-md border border-slate-300 bg-white text-slate-700 inline-flex items-center justify-center hover:bg-slate-50 disabled:opacity-45 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
