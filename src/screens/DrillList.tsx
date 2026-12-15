import { useState, type ReactNode } from 'react';
import { ChevronLeft, Download, FileText, RefreshCw, Columns3, MoreVertical } from 'lucide-react';
import { DataTable, Pagination, IdPill, SearchBar, type Column } from '../ui/Table';
import { Dot, Dash } from '../ui/Detail';
import { OS_UPGRADES } from '../data/osUpgrade';
import { FLEET, osNameOf, type Endpoint } from '../data/fleet';
import { type Deployment } from '../data/deployment';
import { statusColor } from './DeploymentsList';
import {
  ASSET_OS, isEol, SUPPORT_COLOR, osDeployments, isActive, INSTALLATIONS, INSTALL_STATUS_COLOR,
  COMPATIBILITY, COMPAT_COLOR, ruleOfReason, shortDate, upgradeCounts,
  type AssetOsRow, type InstallationRow, type CompatRow,
} from '../data/osReports';
import type { OsUpgrade } from '../data/osUpgrade';

/* The page a dashboard click opens, as ServiceOps opens one: a full-page list
 * of the widget's MODULE records, titled "<list> <widget> : <value>", with a
 * back arrow and the grid's export / refresh / columns icons — the same page
 * the product shows after clicking "Fixable vs Non-Fixable Vulnerabilities".
 *
 * A drill names its source module and a filter; nothing here is computed
 * differently from the widget, so the row count always equals the number
 * that was clicked. */

export type DrillSource = 'osu' | 'deployments' | 'installations' | 'compat' | 'endpoints' | 'assets';

export interface Drill {
  source: DrillSource;
  /** The widget or KPI that was clicked. */
  widget: string;
  /** The clicked value ("Failed", "Windows 10 22H2", …); empty for a KPI. */
  label?: string;
  /** source-specific filter, e.g. "status=Failed" or "upgrade=OSU-1&status=Compatible". */
  f?: string;
}

const LIST_TITLE: Record<DrillSource, string> = {
  osu: 'OS Upgrades',
  deployments: 'Patch Deployment',
  installations: 'Installations',
  compat: 'Endpoint Compatibility',
  endpoints: 'Endpoints',
  assets: 'Hardware Assets',
};

const params = (f?: string) => new URLSearchParams(f ?? '');

function rowsFor<T>(d: Drill): { rows: T[]; cols: Column<T>[]; key: (r: T) => string; search: (r: T) => string } {
  const p = params(d.f);
  switch (d.source) {
    case 'osu': {
      const rows = OS_UPGRADES as unknown as T[];
      const cols: Column<OsUpgrade>[] = [
        { key: 'id', header: 'Patch ID', cell: (u) => <IdPill>{u.id}</IdPill> },
        { key: 'name', header: 'Name', cell: (u) => u.name },
        { key: 'plat', header: 'Platform', cell: (u) => u.family },
        { key: 'ver', header: 'Version', cell: (u) => u.osVersion },
        { key: 'ed', header: 'Edition', cell: (u) => u.edition },
        { key: 'rel', header: 'Release Date', cell: (u) => shortDate(u.releaseDate) },
        { key: 'eos', header: 'End of Support', cell: (u) => u.eosDate },
        { key: 'dl', header: 'Download Status', cell: (u) => u.downloadStatus },
        { key: 'c', header: 'Compatible', cell: (u) => upgradeCounts(u).compatible },
        { key: 'i', header: 'Incompatible', cell: (u) => upgradeCounts(u).incompatible },
      ];
      return { rows, cols: cols as unknown as Column<T>[], key: (r) => (r as unknown as OsUpgrade).id, search: (r) => (r as unknown as OsUpgrade).name };
    }
    case 'deployments': {
      const s = p.get('status');
      const rows = osDeployments().filter((x) =>
        p.get('active') ? isActive(x) : s ? x.status === s : true) as unknown as T[];
      const cols: Column<Deployment>[] = [
        { key: 'id', header: 'ID', cell: (x) => <IdPill>{x.id}</IdPill> },
        { key: 'name', header: 'Name', cell: (x) => x.name },
        { key: 'osu', header: 'OS Upgrade', cell: (x) => x.payloadName },
        { key: 'st', header: 'Status', cell: (x) => <Dot color={statusColor(x)}>{x.status}</Dot> },
        { key: 'pol', header: 'Deployment Policy', cell: (x) => x.policy },
        { key: 't', header: 'Endpoints', cell: (x) => x.targeted },
        { key: 'ok', header: 'Success', cell: (x) => x.success },
        { key: 'f', header: 'Failed', cell: (x) => x.failed },
        { key: 'after', header: 'Install After', cell: (x) => x.installAfter },
      ];
      return { rows, cols: cols as unknown as Column<T>[], key: (r) => (r as unknown as Deployment).id, search: (r) => (r as unknown as Deployment).name };
    }
    case 'installations': {
      const s = p.get('status');
      const rows = INSTALLATIONS.filter((i) => !s || i.status === s) as unknown as T[];
      const cols: Column<InstallationRow>[] = [
        { key: 'ep', header: 'Endpoint ID', cell: (i) => <IdPill>{i.endpointId}</IdPill> },
        { key: 'h', header: 'Host Name', cell: (i) => i.hostName },
        { key: 'ip', header: 'IP Address', cell: (i) => i.ip },
        { key: 'dep', header: 'Deployment', cell: (i) => `${i.deploymentId} · ${i.deploymentName}` },
        { key: 'osu', header: 'OS Upgrade', cell: (i) => i.upgradeName },
        { key: 'st', header: 'Installation Status', cell: (i) => <Dot color={INSTALL_STATUS_COLOR[i.status]}>{i.status}</Dot> },
        { key: 'on', header: 'Deployment Date', cell: (i) => i.deploymentDate === '---' ? <Dash /> : i.deploymentDate },
        { key: 'r', header: 'Retry Status', cell: (i) => i.retry },
        { key: 'why', header: 'Reason', cell: (i) => i.reason ? <span className="text-risk">{i.reason}</span> : <Dash /> },
      ];
      return { rows, cols: cols as unknown as Column<T>[], key: (r) => (r as unknown as InstallationRow).key, search: (r) => (r as unknown as InstallationRow).hostName };
    }
    case 'compat': {
      const up = p.get('upgrade'); const s = p.get('status'); const rule = p.get('reason');
      const rows = COMPATIBILITY.filter((c) =>
        (!up || c.upgrade.id === up) && (!s || c.status === s) &&
        (!rule || c.reasons.some((r) => ruleOfReason(r) === rule))) as unknown as T[];
      const cols: Column<CompatRow>[] = [
        { key: 'ep', header: 'Endpoint ID', cell: (c) => <IdPill>{c.endpoint.id}</IdPill> },
        { key: 'h', header: 'Host Name', cell: (c) => c.endpoint.hostName },
        { key: 'ip', header: 'IP Address', cell: (c) => c.endpoint.ip },
        { key: 'cur', header: 'Current OS', cell: (c) => `${c.endpoint.family} ${c.endpoint.release}` },
        { key: 'osu', header: 'OS Upgrade', cell: (c) => c.upgrade.name },
        { key: 'st', header: 'Compatibility Status', cell: (c) => <Dot color={COMPAT_COLOR[c.status]}>{c.status}</Dot> },
        { key: 'why', header: 'Reason', cell: (c) => c.reasons.length ? <span className="text-risk">{c.reasons.join(' · ')}</span> : <Dash /> },
      ];
      return { rows, cols: cols as unknown as Column<T>[], key: (r) => (r as unknown as CompatRow).key, search: (r) => (r as unknown as CompatRow).endpoint.hostName };
    }
    case 'endpoints': {
      const os = p.get('os');
      const rows = FLEET.filter((e) => !os || osNameOf(e) === os) as unknown as T[];
      const cols: Column<Endpoint>[] = [
        { key: 'id', header: 'ID', cell: (e) => <IdPill>{e.id}</IdPill> },
        { key: 'h', header: 'Host Name', cell: (e) => e.hostName },
        { key: 'ip', header: 'IP Address', cell: (e) => e.ip },
        { key: 'os', header: 'OS Name', cell: (e) => osNameOf(e) },
        { key: 'v', header: 'OS Version', cell: (e) => e.release },
        { key: 'a', header: 'Architecture', cell: (e) => e.architecture },
        { key: 'o', header: 'Remote Office', cell: (e) => e.remoteOffice },
      ];
      return { rows, cols: cols as unknown as Column<T>[], key: (r) => (r as unknown as Endpoint).id, search: (r) => (r as unknown as Endpoint).hostName };
    }
    case 'assets': {
      const eol = p.get('eol'); const os = p.get('os'); const st = p.get('status');
      const rows = ASSET_OS.filter((a) =>
        (!eol || isEol(a)) && (!os || `${a.osName} ${a.osVersion}` === os) && (!st || a.status === st)) as unknown as T[];
      const cols: Column<AssetOsRow>[] = [
        { key: 'id', header: 'Asset ID', cell: (a) => a.assetId ? <IdPill>{a.assetId}</IdPill> : <Dash /> },
        { key: 'h', header: 'Host Name', cell: (a) => a.endpoint.hostName },
        { key: 'os', header: 'OS Name', cell: (a) => a.osName },
        { key: 'v', header: 'OS Version', cell: (a) => a.osVersion },
        { key: 'st', header: 'Support Status', cell: (a) => <Dot color={SUPPORT_COLOR[a.status]}>{a.status}</Dot> },
        { key: 'eol', header: 'End of Life Date', cell: (a) => a.eolDate ?? <Dash /> },
        { key: 'why', header: 'Note', cell: (a) => a.why ? <span className="text-label">{a.why}</span> : <Dash /> },
      ];
      return { rows, cols: cols as unknown as Column<T>[], key: (r) => (r as unknown as AssetOsRow).endpoint.id, search: (r) => (r as unknown as AssetOsRow).endpoint.hostName };
    }
  }
}

const Icon = ({ children, title }: { children: ReactNode; title: string }) => (
  <button title={title} className="flex size-8 items-center justify-center rounded border border-[#DFE5ED] bg-white text-[#64748B] hover:bg-[#F5F7FA]">{children}</button>
);

export function DrillList({ drill, onBack }: { drill: Drill; onBack: () => void }) {
  const [q, setQ] = useState('');
  const { rows, cols, key, search } = rowsFor<unknown>(drill);
  const shown = q.trim() ? rows.filter((r) => search(r).toLowerCase().includes(q.trim().toLowerCase())) : rows;
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-none items-center gap-3 px-6 pb-3 pt-3">
        <button onClick={onBack} title="Back to the dashboard" className="flex size-7 items-center justify-center rounded border border-[#DFE5ED] text-[#64748B] hover:bg-[#F5F7FA]">
          <ChevronLeft size={16} />
        </button>
        <h1 className="text-[17px] font-semibold text-[#364658]">{LIST_TITLE[drill.source]}</h1>
        <span className="text-[17px] font-semibold text-[#364658]">{drill.widget}{drill.label ? ` : ${drill.label}` : ''}</span>
        <div className="ml-auto flex items-center gap-2">
          <Icon title="Export"><FileText size={15} /></Icon>
          <Icon title="Download"><Download size={15} /></Icon>
          <Icon title="Refresh"><RefreshCw size={15} /></Icon>
          <Icon title="Columns"><Columns3 size={15} /></Icon>
          <Icon title="More"><MoreVertical size={15} /></Icon>
        </div>
      </div>
      <div className="flex-none px-6 pb-3"><SearchBar value={q} onChange={setQ} placeholder="Search" /></div>
      <DataTable columns={cols} rows={shown} rowKey={key} selectable={false} empty="No records match this widget." />
      <Pagination total={shown.length} />
    </div>
  );
}
