import { useState, type ReactNode } from 'react';
import { ChevronLeft, FileText, FileSpreadsheet, Download, Info, RefreshCw, Pencil, Search } from 'lucide-react';
import { IdPill } from '../ui/Table';
import { Dot, Dash } from '../ui/Detail';
import { OS_UPGRADES } from '../data/osUpgrade';
import { statusColor } from './DeploymentsList';
import {
  osDeployments, INSTALLATIONS, INSTALL_STATUS_COLOR,
  COMPATIBILITY, COMPAT_COLOR, upgradeCounts,
} from '../data/osReports';

/* Reports, the ServiceOps way: module tabs, a list of report definitions, and
 * a report opened as a preview with Export (PDF · Excel · CSV) and Schedule.
 *
 * Only the product's four report types are used — Tabular, Summary (sections
 * with a sub-table under each), Matrix — and each report reads ONE module with
 * a base condition. A report can't be told "the selected patch": a per-patch
 * view is a Summary report grouped BY the OS Upgrade instead.
 *
 * Ready-made reports are editable and deletable, as the other out-of-the-box
 * reports are on the live product. */

type ReportType = 'Tabular' | 'Summary' | 'Matrix';

interface ReportDef {
  id: string; name: string; type: ReportType; module: string; description: string;
  base: string; columns: string[]; note?: string;
}

export const REPORTS: ReportDef[] = [
  {
    id: 'os-upgrade-catalog', name: 'OS Upgrade Catalog', type: 'Tabular', module: 'Patch',
    description: 'Every OS Upgrade available to deploy, with its file and how many endpoints can take it.',
    base: 'Patch Category = OS Upgrade',
    columns: ['Patch ID', 'Name', 'Platform', 'Version', 'Edition', 'Architecture', 'OS Language', 'Upload / Download Status', 'Download Size', 'Compatible', 'Incompatible', 'Installed'],
  },
  {
    id: 'os-upgrade-compatibility', name: 'OS Upgrade Endpoint Compatibility', type: 'Summary', module: 'Patch',
    description: 'One section per OS Upgrade, listing each eligible endpoint and why it can or cannot take the upgrade.',
    base: 'Patch Category = OS Upgrade · Sub-section: Endpoint',
    columns: ['Endpoint ID', 'Host Name', 'IP Address', 'Current OS', 'Agent Version', 'Architecture', 'Compatibility Status', 'Reason'],
    note: 'Only eligible endpoints are listed: Compatible, Incompatible and Not Scanned. Endpoints already on the build, or on a different platform, are left out.',
  },
  {
    id: 'os-upgrade-installation', name: 'OS Upgrade Installation Details', type: 'Summary', module: 'Patch',
    description: 'One section per OS Upgrade, listing every installation attempt across its deployments.',
    base: 'Patch Category = OS Upgrade · Sub-section: Installation',
    columns: ['Endpoint ID', 'Host Name', 'IP Address', 'Deployment ID', 'Configuration Type', 'Deployment Date', 'Installation Status', 'Retry Status', 'Download Status', 'Task Type', 'Reason'],
  },
  {
    id: 'os-upgrade-deployments', name: 'OS Upgrade Deployments', type: 'Tabular', module: 'Patch',
    description: 'Every OS Upgrade deployment with its schedule and outcome.',
    base: 'Patch Category = OS Upgrade · Sub-section: Deployment',
    columns: ['Deployment ID', 'Name', 'OS Upgrade', 'Status', 'Deployment Policy', 'Install After', 'Expiry Date', 'Remote Offices', 'Endpoints', 'Created By', 'Created On'],
  },
];

const MODULE_TABS = ['Request', 'Problem', 'Change', 'Release', 'Hardware Asset', 'Software Asset', 'Patch', 'Deployment', 'Vulnerability', 'Project', 'Agent', 'Task', 'OS Deployment'];

/* The module tabs' existing reports, shown so the new ones sit among them. */
const EXISTING: Record<string, { name: string; type: ReportType }[]> = {
  Patch: [{ name: 'Patch Summary', type: 'Summary' }, { name: 'Missing Patches by Endpoint', type: 'Summary' }],
  Deployment: [{ name: 'Deployment Summary', type: 'Tabular' }],
  'Hardware Asset': [{ name: 'Hardware Asset Summary', type: 'Tabular' }],
};

const TYPE_COLOR: Record<ReportType, string> = { Tabular: '#3D8BD0', Summary: '#7C3AED', Matrix: '#0D9488' };
const TypeChip = ({ type }: { type: ReportType }) => (
  <span className="inline-flex rounded px-2 py-0.5 text-[11.5px] font-medium" style={{ background: `color-mix(in oklab, ${TYPE_COLOR[type]} 12%, white)`, color: TYPE_COLOR[type] }}>{type}</span>
);
const NewChip = () => <span className="ml-2 rounded bg-[#E7F6EE] px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-[#22A06B]">New</span>;

// ── list ─────────────────────────────────────────────────────────────────

export function ReportsList({ onOpen, initialModule = 'Patch' }: { onOpen: (id: string) => void; initialModule?: string }) {
  const [module, setModule] = useState(initialModule);
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const mine = REPORTS.filter((r) => r.module === module);
  const rows: { id?: string; name: string; type: ReportType; description: string; isNew: boolean }[] = [
    ...mine.map((r) => ({ id: r.id, name: r.name, type: r.type, description: r.description, isNew: true })),
    ...(EXISTING[module] ?? []).map((r) => ({ ...r, description: '—', isNew: false })),
  ].filter((r) => !query || r.name.toLowerCase().includes(query));

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-none items-center gap-3 px-6 pb-2 pt-3">
        <h1 className="text-[18px] font-semibold text-[#364658]">Reports</h1>
        <button className="ml-auto flex h-8 items-center gap-1.5 rounded bg-[#3D8BD0] px-3.5 text-[13px] font-medium text-white hover:bg-[#2d6ca0]">Create Report</button>
      </div>
      <div className="flex flex-none gap-1 overflow-x-auto border-b border-[#e5e7eb] px-6">
        {MODULE_TABS.map((m) => {
          const n = REPORTS.filter((r) => r.module === m).length;
          return (
            <button key={m} onClick={() => setModule(m)}
              className={`relative whitespace-nowrap px-3 py-2.5 text-[13px] ${m === module ? 'font-semibold text-[#3D8BD0]' : 'text-[#364658] hover:text-[#3D8BD0]'}`}>
              {m}{n > 0 && <span className="ml-1.5 rounded-full bg-[#EBF5FF] px-1.5 text-[11px] font-semibold text-[#3D8BD0]">{n}</span>}
              {m === module && <span className="absolute inset-x-2 bottom-0 h-[2px] bg-[#3D8BD0]" />}
            </button>
          );
        })}
      </div>
      <div className="flex flex-none items-center gap-2 px-6 py-3">
        <div className="relative w-[360px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9ca3af]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reports"
            className="h-8 w-full rounded border border-[#DFE5ED] pl-9 pr-3 text-[13px] focus:border-[#3D8BD0] focus:outline-none" />
        </div>
      </div>
      <div className="scroll-y min-h-0 flex-1">
        <table className="w-full">
          <thead className="sticky top-0 bg-white">
            <tr className="border-b border-[#e5e7eb]">
              {['Name', 'Report Type', 'Description', 'Created By'].map((h) => (
                <th key={h} className="px-6 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5e7eb]">
            {rows.length === 0 && (
              <tr><td colSpan={4} className="px-6 py-14 text-center text-[13px] text-[#7B8FA5]">No reports in this module for this prototype.</td></tr>
            )}
            {rows.map((r) => (
              <tr key={r.name} onClick={r.id ? () => onOpen(r.id!) : undefined} className={r.id ? 'cursor-pointer hover:bg-[#f9fafb]' : ''}>
                <td className="px-6 py-3 text-[13px]">
                  <span className={r.id ? 'font-medium text-[#3D8BD0]' : 'text-[#9CA3AF]'}>{r.name}</span>{r.isNew && <NewChip />}
                </td>
                <td className="px-6 py-3"><TypeChip type={r.type} /></td>
                <td className="max-w-[520px] px-6 py-3 text-[12.5px] text-[#64748B]">{r.description}</td>
                <td className="px-6 py-3 text-[13px] text-[#364658]">System</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── preview parts ──────────────────────────────────────────────────────────

const Th = ({ children }: { children: ReactNode }) => (
  <th className="whitespace-nowrap border border-[#E5E7EB] bg-[#F5F7FA] px-3 py-2 text-left text-[12px] font-semibold text-[#364658]">{children}</th>
);
const Td = ({ children, right }: { children: ReactNode; right?: boolean }) => (
  <td className={`whitespace-nowrap border border-[#E5E7EB] px-3 py-1.5 text-[12.5px] text-[#364658] ${right ? 'text-right tabular-nums' : ''}`}>{children}</td>
);
const Grid = ({ head, children }: { head: string[]; children: ReactNode }) => (
  <div className="overflow-x-auto">
    <table className="min-w-full border-collapse">
      <thead><tr>{head.map((h) => <Th key={h}>{h}</Th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);

/** A Summary report's section header: the OS Upgrade's ID and name only. */
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mb-6">
    <div className="rounded-t border border-b-0 border-[#E5E7EB] bg-[#EEF4FB] px-3 py-2">
      <div className="text-[13px] font-semibold text-[#364658]">{title}</div>
    </div>
    {children}
  </section>
);

function Catalog() {
  return (
    <Grid head={REPORTS[0].columns}>
      {OS_UPGRADES.map((u) => {
        const c = upgradeCounts(u);
        return (
          <tr key={u.id}>
            <Td><IdPill>{u.id}</IdPill></Td><Td>{u.name}</Td><Td>{u.family}</Td><Td>{u.osVersion}</Td><Td>{u.edition}</Td>
            <Td>{u.architecture}</Td><Td>{u.language}</Td><Td>{u.downloadStatus}</Td><Td>{u.size}</Td>
                        <Td right>{c.compatible}</Td><Td right>{c.incompatible}</Td><Td right>{c.installed}</Td>
          </tr>
        );
      })}
    </Grid>
  );
}

function Compatibility() {
  return (
    <>
      {OS_UPGRADES.map((u) => {
        const rows = COMPATIBILITY.filter((c) => c.upgrade.id === u.id);
        return (
          <Section key={u.id} title={`${u.id} · ${u.name}`}>
            {rows.length ? (
              <Grid head={REPORTS[1].columns}>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <Td><IdPill>{r.endpoint.id}</IdPill></Td><Td>{r.endpoint.hostName}</Td><Td>{r.endpoint.ip}</Td>
                    <Td>{`${r.endpoint.family} ${r.endpoint.release}`}</Td><Td>{r.endpoint.agentVersion}</Td><Td>{r.endpoint.architecture}</Td>
                    <Td><Dot color={COMPAT_COLOR[r.status]}>{r.status}</Dot></Td>
                    <Td>{r.reasons.length ? r.reasons.join(' · ') : <Dash />}</Td>
                  </tr>
                ))}
              </Grid>
            ) : <p className="border border-[#E5E7EB] px-3 py-3 text-[12.5px] text-[#7B8FA5]">No eligible endpoints.</p>}
          </Section>
        );
      })}
    </>
  );
}

function Installation() {
  const groups = OS_UPGRADES.map((u) => ({ u, rows: INSTALLATIONS.filter((i) => i.upgradeId === u.id) }));
  return (
    <>
      {groups.map(({ u, rows }) => {
        return (
          <Section key={u.id} title={`${u.id} · ${u.name}`}>
            {rows.length ? (
              <Grid head={REPORTS[2].columns}>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <Td><IdPill>{r.endpointId}</IdPill></Td><Td>{r.hostName}</Td><Td>{r.ip}</Td><Td>{r.deploymentId}</Td>
                    <Td>{r.configType}</Td><Td>{r.deploymentDate === '---' ? <Dash /> : r.deploymentDate}</Td>
                    <Td><Dot color={INSTALL_STATUS_COLOR[r.status]}>{r.status}</Dot></Td>
                    <Td right>{r.retry}</Td><Td>{r.downloadStatus}</Td><Td>{r.taskType}</Td>
                    <Td>{r.reason || <Dash />}</Td>
                  </tr>
                ))}
              </Grid>
            ) : <p className="border border-[#E5E7EB] px-3 py-3 text-[12.5px] text-[#7B8FA5]">Not deployed yet.</p>}
          </Section>
        );
      })}
    </>
  );
}

function Deployments() {
  return (
    <Grid head={REPORTS[3].columns}>
      {osDeployments().map((d) => (
        <tr key={d.id}>
          <Td><IdPill>{d.id}</IdPill></Td><Td>{d.name}</Td><Td>{d.payloadName}</Td>
          <Td><Dot color={statusColor(d)}>{d.status}</Dot></Td><Td>{d.policy}</Td><Td>{d.installAfter}</Td>
          <Td>{d.expiryDate === '---' ? <Dash /> : d.expiryDate}</Td><Td>{d.remoteOffices}</Td>
          <Td right>{d.targeted}</Td>
          <Td>{d.createdBy}</Td><Td>{d.createdOn}</Td>
        </tr>
      ))}
    </Grid>
  );
}

const BODY: Record<string, () => ReactNode> = {
  'os-upgrade-catalog': () => <Catalog />,
  'os-upgrade-compatibility': () => <Compatibility />,
  'os-upgrade-installation': () => <Installation />,
  'os-upgrade-deployments': () => <Deployments />,
};

// ── preview ──────────────────────────────────────────────────────────────

export function ReportView({ id, onBack }: { id: string; onBack: () => void }) {
  const r = REPORTS.find((x) => x.id === id) ?? REPORTS[0];
  const [toast, setToast] = useState<string | null>(null);
  const exportAs = (fmt: string) => { setToast(`${r.name} is being exported as ${fmt}. It will be emailed to you when ready.`); setTimeout(() => setToast(null), 3500); };
  const Btn = ({ icon, label, onClick }: { icon: ReactNode; label: string; onClick?: () => void }) => (
    <button onClick={onClick} className="flex h-8 items-center gap-1.5 rounded border border-[#DFE5ED] bg-white px-3 text-[13px] text-[#364658] hover:bg-[#F5F7FA]">{icon}{label}</button>
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-none flex-wrap items-center gap-3 border-b border-[#e5e7eb] px-6 py-3">
        <button onClick={onBack} title="Back to Reports" className="flex size-7 items-center justify-center rounded border border-[#DFE5ED] text-[#64748B] hover:bg-[#F5F7FA]"><ChevronLeft size={16} /></button>
        <h1 className="text-[17px] font-semibold text-[#364658]">{r.name}</h1>
        <TypeChip type={r.type} />
        <span className="text-[12.5px] text-[#64748B]">Module: {r.module}</span>
        <div className="ml-auto flex items-center gap-2">
          <Btn icon={<Pencil size={14} />} label="Edit" />
          <Btn icon={<RefreshCw size={14} />} label="Refresh" />
          <Btn icon={<FileText size={14} />} label="PDF" onClick={() => exportAs('PDF')} />
          <Btn icon={<FileSpreadsheet size={14} />} label="Excel" onClick={() => exportAs('Excel')} />
          <Btn icon={<Download size={14} />} label="CSV" onClick={() => exportAs('CSV')} />
        </div>
      </div>

      <div className="scroll-y min-h-0 flex-1 px-6 py-4">
        <div className="mb-4 flex flex-wrap items-start gap-x-8 gap-y-1 rounded border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-[12.5px]">
          <span><span className="text-[#64748B]">Condition: </span><span className="font-medium">{r.base}</span></span>
          <span><span className="text-[#64748B]">Generated: </span><span className="font-medium">Fri, Sep 25, 2026 10:15 AM</span></span>
        </div>
        {r.note && (
          <p className="mb-4 flex items-start gap-2 rounded border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-[12.5px] text-[#1E3A8A]">
            <Info size={14} className="mt-0.5 flex-none" />{r.note}
          </p>
        )}
        {BODY[r.id]()}
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded bg-[#364658] px-4 py-2.5 text-[13px] text-white shadow-lg">{toast}</div>
      )}
    </div>
  );
}
