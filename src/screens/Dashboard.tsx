import { useState } from 'react';
import { ChevronDown, RefreshCw, Filter, Download, FileText, MoreVertical } from 'lucide-react';
import { KpiTile, Widget, Pie } from '../ui/DashKit';
import { RankedBars } from '../ui/Chart';
import { ColumnChart } from '../ui/FpCharts';
import { OS_UPGRADES } from '../data/osUpgrade';
import { FLEET, osNameOf } from '../data/fleet';
import {
  osDeployments, isActive, COMPATIBILITY, COMPAT_COLOR, REASON_RULES, ruleOfReason, type CompatStatus,
} from '../data/osReports';
import type { Drill } from './DrillList';

/* OS Upgrade Dashboard — built ONLY from what the ServiceOps Dashboard module
 * offers today (checked on the live product, 14–15 Dec 2026):
 *
 *   · KPI = a count of one module's records, with conditions.
 *   · Widget = Line · Bar · Column · Pie, an X-axis field and Count / Average,
 *     an optional second group-by (stacked Column).
 *   · No donut, no picker inside a widget, no "Top 10 + Others", no
 *     dashboard-wide Platform / OS Upgrade filter — only the date range.
 *   · A click opens the list of the widget's records, filtered to what was
 *     clicked ("<list> <widget> : <value>"), not a named report.
 *
 * Three KPIs and four widgets. Installation KPIs / widget and the EOL
 * (EOSL-based) KPI and widget were removed on 15 Dec 2026: installation status
 * is not a dashboard module field today, and EOSL needs the sync and an asset
 * link. Top Incompatibility Reasons needs "Enable Query" (a custom query).
 *
 * The previous version of this screen (donut with a version picker, stacked
 * rows, Top 10 + Others) is in ../os-upgrade-ui-new-src-backup-2026-12-15.tar.gz. */

const DASHBOARDS = ['Patch Dashboard', 'Patch Deployment Dashboard', 'OS Upgrade Dashboard', 'Vulnerability Dashboard', 'Asset Dashboard'];
const RANGE = 'August 27, 2026 12:00 AM - September 25, 2026 11:59 PM';

const DEPLOY_STATUS_COLOR: Record<string, string> = {
  'In Progress': 'var(--color-warn)', 'Ready to Deploy': 'var(--color-link)', Downloading: '#7C3AED',
  Completed: 'var(--color-ok)', Draft: 'var(--color-none)',
};

const tally = <T,>(rows: T[], key: (r: T) => string) => {
  const m = new Map<string, number>();
  rows.forEach((r) => m.set(key(r), (m.get(key(r)) ?? 0) + 1));
  return m;
};

export function Dashboard({ onDrill }: { onDrill: (d: Drill) => void }) {
  const [dash, setDash] = useState('OS Upgrade Dashboard');

  const runs = osDeployments();

  /* ── KPIs ──────────────────────────────────────────────────────────── */
  const kpis: { label: string; value: number; info: string; color?: string; drill: Drill }[] = [
    {
      label: 'OS Upgrades', value: OS_UPGRADES.length,
      info: 'Patch records with Patch Category = OS Upgrade.',
      drill: { source: 'osu', widget: 'OS Upgrades' },
    },
    {
      label: 'Active OS Upgrade Deployments', value: runs.filter(isActive).length,
      info: 'Patch Deployments with Deployment Category = OS Upgrade and Status In (Ready to Deploy, Downloading, In Progress).',
      drill: { source: 'deployments', widget: 'Active OS Upgrade Deployments', f: 'active=1' },
    },
    {
      label: 'Completed OS Upgrade Deployments (Last 30 Days)', value: runs.filter((d) => d.status === 'Completed').length,
      info: 'Patch Deployments with Deployment Category = OS Upgrade and Status = Completed, in the date range.',
      drill: { source: 'deployments', widget: 'Completed OS Upgrade Deployments (Last 30 Days)', f: 'status=Completed' },
    },
  ];

  /* ── Widgets ───────────────────────────────────────────────────────── */
  const deployByStatus = [...tally(runs, (d) => d.status)].map(([label, value]) => ({ label, value, color: DEPLOY_STATUS_COLOR[label] ?? 'var(--color-none)' }));

  /* Not Scanned is left out: the chart shows only endpoints with a verdict. */
  const SHOWN: CompatStatus[] = ['Compatible', 'Incompatible'];
  const compatColumns = OS_UPGRADES.map((u) => ({
    id: u.id,
    label: u.name.replace(' (x64)', ''),
    values: Object.fromEntries(SHOWN.map((s) => [s, COMPATIBILITY.filter((c) => c.upgrade.id === u.id && c.status === s).length])),
  })).filter((c) => Object.values(c.values).some(Boolean));

  /* Distinct endpoints per failed prerequisite: one machine short of disk
     against two OS Upgrades is ONE machine short of disk. */
  const reasons = REASON_RULES.map((rule) => ({
    label: rule,
    value: new Set(COMPATIBILITY.filter((c) => c.status === 'Incompatible' && c.reasons.some((r) => ruleOfReason(r) === rule)).map((c) => c.endpoint.id)).size,
  })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);

  const OS_COLORS = ['#3D8BD0', '#22A06B', '#D97706', '#7C3AED', '#0D9488', '#DC2626', '#64748B', '#DB2777'];
  /* "Microsoft " is dropped from the label only, so the leader-line labels fit
     the card; the drill-through still filters on the full OS Name. */
  const short = (os: string) => os.replace(/^Microsoft /, '');
  const byOs = [...tally(FLEET, osNameOf)].sort((a, b) => b[1] - a[1]).map(([label, value], i) => ({ label: short(label), value, color: OS_COLORS[i % OS_COLORS.length] }));


  const IconBtn = ({ icon: Icon, title }: { icon: typeof RefreshCw; title: string }) => (
    <button title={title} className="flex size-8 items-center justify-center rounded-md text-ink-soft hover:bg-strip">
      <Icon size={15} />
    </button>
  );

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-6 py-3">
        <h1 className="text-[18px] font-semibold text-ink">Dashboard</h1>
        <div className="relative">
          <select
            value={dash} onChange={(e) => setDash(e.target.value)}
            className="h-8 appearance-none rounded-md bg-transparent pl-1 pr-7 text-[15px] font-medium text-ink hover:text-link focus:outline-none"
          >
            {DASHBOARDS.map((d) => <option key={d}>{d}</option>)}
          </select>
          <ChevronDown size={15} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-label" />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[12.5px] text-label">{RANGE}</span>
          <IconBtn icon={Filter} title="Date range" />
          <IconBtn icon={RefreshCw} title="Refresh" />
          <button className="flex h-8 items-center rounded bg-[#3D8BD0] px-3.5 text-[13px] font-medium text-white hover:bg-[#2d6ca0]">Manage Dashboard</button>
          <IconBtn icon={Download} title="Download" />
          <IconBtn icon={FileText} title="Export" />
          <IconBtn icon={MoreVertical} title="More" />
        </div>
      </div>

      <div className="scroll-y min-h-0 flex-1 bg-[#F7F9FC] px-6 py-5">
        <div className="grid grid-cols-3 gap-3">
          {kpis.map((k) => (
            <KpiTile key={k.label} value={k.value} label={k.label} info={k.info} color={k.color}
              drillTo={k.label} onClick={() => onDrill(k.drill)} />
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <Widget title="OS Upgrade Deployments by Status" center
            info="Pie · Patch Deployment · Deployment Category = OS Upgrade · X-Axis: Status · Count.">
            <Pie slices={deployByStatus} size={170}
              onSlice={(s) => onDrill({ source: 'deployments', widget: 'OS Upgrade Deployments by Status', label: s, f: `status=${s}` })} />
          </Widget>

          <Widget title="Compatibility by OS Upgrade"
            info="Column · Endpoint Compatibility · X-Axis: OS Upgrade · second group-by: Compatibility Status · Count. Only Compatible and Incompatible endpoints; Not Scanned is not shown.">
            <div className="pt-2">
              <ColumnChart
                columns={compatColumns}
                series={SHOWN.map((s) => ({ label: s, color: COMPAT_COLOR[s] }))}
                yLabel="Endpoints"
                onSegment={(id, s) => onDrill({
                  source: 'compat', widget: 'Compatibility by OS Upgrade',
                  label: `${OS_UPGRADES.find((u) => u.id === id)?.name} · ${s}`, f: `upgrade=${id}&status=${s}`,
                })}
              />
            </div>
          </Widget>
          <Widget title="Top Incompatibility Reasons"
            info="Bar · Endpoint Compatibility · Compatibility Status = Incompatible · X-Axis: Reason · distinct endpoints, each counted once under every prerequisite it fails. Built with Enable Query.">
            <div className="pb-2 pt-3">
              <RankedBars rows={reasons} color="var(--color-warn)" unit=" endpoints" labelWidth={110}
                drillTo="the endpoints blocked by it"
                onRow={(r) => onDrill({ source: 'compat', widget: 'Top Incompatibility Reasons', label: r, f: `status=Incompatible&reason=${r}` })} />
            </div>
          </Widget>

          <Widget title="Endpoints by OS" center
            info="Pie · Endpoint · X-Axis: OS Name · Count, like the Patch Dashboard's OS By Computers.">
            <Pie slices={byOs} size={170} width={780}
              onSlice={(s) => onDrill({ source: 'endpoints', widget: 'Endpoints by OS', label: s, f: `os=Microsoft ${s}` })} />
          </Widget>
        </div>
      </div>
    </div>
  );
}
