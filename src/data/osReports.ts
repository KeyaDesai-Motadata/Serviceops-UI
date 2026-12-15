import { OS_UPGRADES, eligibleFor, countsFor, type OsUpgrade } from './osUpgrade';
import { FLEET, osNameOf, type Endpoint } from './fleet';
import { DEPLOYMENTS, endpointsForRun, type Deployment } from './deployment';

/* The rows behind the OS Upgrade REPORTS and the OS Upgrade DASHBOARD, built
 * the ServiceOps way: every report and widget reads ONE module's records
 * (Patch, Patch Deployment, Installation, Hardware Asset) with a base filter,
 * exactly as Reports and Dashboard do in the product.
 *
 * Every figure still resolves to FLEET, OS_UPGRADES or DEPLOYMENTS, so a KPI,
 * the widget beside it and the report it opens always show the same count. */

// ── EOSL (the Hardware Asset's OS details, filled by the EOSL sync) ─────────

/* ⚠️ In the product an endpoint's OS support status is NOT on the Patch
 * endpoint. Admin › EOSL Sync Setting pulls the lifecycle list from Motadata's
 * EOSL service; each Hardware Asset's OS (name + version) is then matched to
 * it. So a status exists only when (1) the sync has run, (2) the endpoint is
 * linked to a Hardware Asset, and (3) its OS matched. Anything else is
 * "Not Available" — never guessed. */

export const EOSL_SYNC = {
  enabled: true,
  lastSync: 'Fri, Sep 25, 2026 02:00 AM',
};

export type SupportStatus = 'Active' | 'End of Active Support' | 'End of Extended Support' | 'End of Life' | 'Not Available';
export const SUPPORT_STATUSES: SupportStatus[] = ['Active', 'End of Active Support', 'End of Extended Support', 'End of Life', 'Not Available'];
export const SUPPORT_COLOR: Record<SupportStatus, string> = {
  Active: 'var(--color-ok)',
  'End of Active Support': 'var(--color-warn)',
  'End of Extended Support': '#EA580C',
  'End of Life': 'var(--color-risk)',
  'Not Available': 'var(--color-none)',
};

/* What the sync returned for each OS + version it could match. Windows 10 21H2
 * is deliberately missing: an unmatched OS shows as Not Available. */
const SYNCED: Record<string, { status: SupportStatus; eol: string }> = {
  'Windows 10 22H2': { status: 'End of Life', eol: '14 Oct 2025' },
  'Windows 11 24H2': { status: 'End of Active Support', eol: '13 Oct 2026' },
  'Windows 11 25H2': { status: 'Active', eol: '14 Oct 2027' },
  'Windows Server 2019 1809': { status: 'End of Extended Support', eol: '09 Jan 2029' },
  'Windows Server 2022 21H2': { status: 'Active', eol: '14 Oct 2031' },
};

/** Every 8th endpoint has no Hardware Asset linked (Asset ID ---), as on live. */
const assetIdOf = (e: Endpoint, i: number) => (i % 8 === 6 ? null : `AST-${500 + i}`);

export interface AssetOsRow {
  endpoint: Endpoint;
  assetId: string | null;
  osName: string;
  osVersion: string;
  status: SupportStatus;
  eolDate: string | null;
  /** Why the status is Not Available, when it is. */
  why?: string;
}

export const ASSET_OS: AssetOsRow[] = FLEET.map((e, i) => {
  const assetId = assetIdOf(e, i);
  const hit = SYNCED[`${e.family} ${e.release}`];
  const base = { endpoint: e, assetId, osName: osNameOf(e), osVersion: e.release };
  if (!EOSL_SYNC.enabled) return { ...base, status: 'Not Available', eolDate: null, why: 'EOSL sync has not run' };
  if (!assetId) return { ...base, status: 'Not Available', eolDate: null, why: 'No Hardware Asset linked' };
  if (!hit) return { ...base, status: 'Not Available', eolDate: null, why: 'OS not matched by the EOSL sync' };
  return { ...base, status: hit.status, eolDate: hit.eol };
});

export const isEol = (r: AssetOsRow) => r.status === 'End of Life' || r.status === 'End of Extended Support';

// ── Patch Deployment ─────────────────────────────────────────────────────

export const osDeployments = () => DEPLOYMENTS.filter((d) => d.category === 'OS Upgrade');
export const ACTIVE_STATUSES = ['Ready to Deploy', 'In Progress', 'Downloading'];
export const isActive = (d: Deployment) => ACTIVE_STATUSES.includes(d.status);

// ── Installation (one row per endpoint per OS Upgrade run) ──────────────────

export interface InstallationRow {
  key: string;
  endpointId: string; hostName: string; ip: string;
  deploymentId: string; deploymentName: string;
  upgradeId: string; upgradeName: string;
  configType: 'Install';
  deploymentDate: string;
  status: 'Success' | 'Failed' | 'In Progress' | 'Not Ready';
  retry: number;
  downloadStatus: 'Success' | 'Pending';
  taskType: 'Manual Remote Deploy';
  reason: string;
}

export const INSTALLATIONS: InstallationRow[] = osDeployments().flatMap((d) =>
  endpointsForRun(d).map((e) => ({
    key: `${d.id}-${e.id}`,
    endpointId: e.id, hostName: e.hostName, ip: e.ip,
    deploymentId: d.id, deploymentName: d.name,
    upgradeId: d.payloadId, upgradeName: d.payloadName,
    configType: 'Install' as const,
    deploymentDate: e.deployedOn,
    status: e.status === 'Yet to Receive' ? 'Not Ready' as const : e.status,
    retry: e.retryCount,
    downloadStatus: e.status === 'Yet to Receive' ? 'Pending' as const : 'Success' as const,
    taskType: 'Manual Remote Deploy' as const,
    reason: e.reason,
  })));

export const INSTALL_STATUS_COLOR: Record<InstallationRow['status'], string> = {
  Success: 'var(--color-ok)', Failed: 'var(--color-risk)', 'In Progress': 'var(--color-warn)', 'Not Ready': 'var(--color-none)',
};

// ── Endpoint compatibility (one row per eligible endpoint per OS Upgrade) ───

/* Only the eligible population: Compatible, Incompatible and Not Scanned.
 * "Already on this build" and "Not applicable" are left out, as on the OS
 * Upgrade's own Endpoint tab. */
export type CompatStatus = 'Compatible' | 'Incompatible' | 'Not Scanned';
export const COMPAT_STATUSES: CompatStatus[] = ['Compatible', 'Incompatible', 'Not Scanned'];
export const COMPAT_COLOR: Record<CompatStatus, string> = {
  Compatible: 'var(--color-ok)', Incompatible: 'var(--color-risk)', 'Not Scanned': 'var(--color-none)',
};

export interface CompatRow {
  key: string;
  upgrade: OsUpgrade;
  endpoint: Endpoint;
  status: CompatStatus;
  reasons: string[];
}

export const COMPATIBILITY: CompatRow[] = OS_UPGRADES.flatMap((u) =>
  eligibleFor(u).map((r) => ({
    key: `${u.id}-${r.endpoint.id}`,
    upgrade: u,
    endpoint: r.endpoint,
    status: (r.verdict === 'Not scanned' ? 'Not Scanned' : r.verdict) as CompatStatus,
    reasons: r.reasons,
  })));

/** The prerequisite a reason belongs to, for "Top Incompatibility Reasons". */
export const REASON_RULES = ['Free Disk', 'RAM', 'TPM version', 'Secure Boot', 'CPU Speed', 'CPU Cores'];
export const ruleOfReason = (reason: string) =>
  REASON_RULES.find((k) => reason.toLowerCase().startsWith(k.toLowerCase())) ?? reason;

// ── Patch (OS Upgrade records) ───────────────────────────────────────────

export const upgradeCounts = (u: OsUpgrade) => {
  const c = countsFor(u);
  const installed = INSTALLATIONS.filter((i) => i.upgradeId === u.id && i.status === 'Success').length;
  return { compatible: c.compatible, incompatible: c.incompatible, notScanned: c.notScanned, installed };
};

export const shortDate = (d: string) => d.replace(/^[A-Za-z]{3}, /, '').replace(/ \d{2}:\d{2} [AP]M$/, '');
