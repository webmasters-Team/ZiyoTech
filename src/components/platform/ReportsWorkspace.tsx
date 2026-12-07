import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { API_BASE_URL } from '../../lib/api';
import {
  Activity, AlertTriangle, BarChart3, CalendarDays, CheckCircle2, Clock3,
  Download, ListTodo, RefreshCw, Target,
} from 'lucide-react';

type ProjectSummary = {
  id: string;
  companyId: string;
  companyName: string;
  title: string;
  status: string;
  targetCompletionDate?: string | null;
  estimatedCompletionDate?: string | null;
  progress: {
    overallPercentage: number;
    completedTaskCount: number;
    remainingTaskCount: number;
  };
  feedback: unknown[];
  approvals: unknown[];
};
type ProjectDetail = ProjectSummary & {
  stages: Array<{ id: string; title: string; status: string; completionPercentage: number; stageOrder: number; weight: number; progressMode: 'manual' | 'automatic' }>;
  milestones: Array<{ id: string; title: string; status: string; dueDate?: string | null }>;
  tasks: Array<{ id: string; status: string; dueDate?: string | null }>;
  progress: ProjectSummary['progress'] & {
    history: Array<{ date: string; plannedPercentage: number; actualPercentage: number }>;
  };
};
type Dashboard = { companies: Array<{ id: string; companyName: string }>; projects: ProjectSummary[] };
type StatusKey = 'completed' | 'in_progress' | 'under_review' | 'blocked' | 'delayed' | 'upcoming' | 'other';

const statusStyles: Record<StatusKey, { label: string; color: string; text: string }> = {
  completed: { label: 'Completed', color: '#34d399', text: 'text-emerald-300' },
  in_progress: { label: 'In progress', color: '#38bdf8', text: 'text-sky-300' },
  under_review: { label: 'Under review', color: '#c084fc', text: 'text-purple-300' },
  blocked: { label: 'Blocked', color: '#fb7185', text: 'text-rose-300' },
  delayed: { label: 'Delayed', color: '#fbbf24', text: 'text-amber-300' },
  upcoming: { label: 'Upcoming', color: '#94a3b8', text: 'text-slate-300' },
  other: { label: 'Other', color: '#64748b', text: 'text-slate-300' },
};

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { credentials: 'include', cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { error?: string }).error || 'Request failed');
  return data as T;
}

function statusKey(value: string): StatusKey {
  return value in statusStyles ? value as StatusKey : 'other';
}

function formatDate(value?: string | null) {
  if (!value) return 'Not scheduled';
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? 'Not scheduled' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

const chartCard = 'flex min-h-[300px] flex-col rounded-2xl border border-slate-800 bg-slate-900/50 p-4 sm:p-5';

function LineChart({ history, range, onRangeChange }: {
  history: ProjectDetail['progress']['history'];
  range: string;
  onRangeChange: (value: string) => void;
}) {
  const points = useMemo(() => {
    const sorted = [...history].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
    if (range === 'all' || !sorted.length) return sorted;
    const days = Number(range);
    const cutoff = Date.now() - days * 86_400_000;
    return sorted.filter((point) => Date.parse(point.date) >= cutoff);
  }, [history, range]);
  const latest = points.at(-1);
  const delta = latest ? latest.actualPercentage - latest.plannedPercentage : null;
  const schedule = delta === null ? 'Insufficient history' : delta > 2 ? 'Ahead of schedule' : delta < -2 ? 'Behind schedule' : 'On track';
  const width = 760;
  const height = 206;
  const left = 48;
  const right = 14;
  const top = 18;
  const bottom = 34;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const times = points.map((point) => Date.parse(point.date));
  const minTime = Math.min(...times);
  const maxTime = Math.max(...times);
  const x = (time: number) => left + (maxTime === minTime ? plotWidth / 2 : ((time - minTime) / (maxTime - minTime)) * plotWidth);
  const y = (value: number) => top + (1 - Math.max(0, Math.min(100, value)) / 100) * plotHeight;
  const actual = points.map((point) => `${x(Date.parse(point.date))},${y(point.actualPercentage)}`).join(' ');
  const planned = points.map((point) => `${x(Date.parse(point.date))},${y(point.plannedPercentage)}`).join(' ');
  const tickDates = points.length > 1 ? [minTime, minTime + (maxTime - minTime) / 2, maxTime] : times;

  return <section className={chartCard} aria-labelledby="progress-chart-title">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h3 id="progress-chart-title" className="text-sm font-semibold text-white">Planned vs. actual progress</h3><p className="mt-1 text-[11px] text-slate-400">Saved weighted progress and milestone-based plan over time.</p></div>
      <label className="text-xs text-slate-400">Date range<select aria-label="Progress history date range" value={range} onChange={(event) => onRangeChange(event.target.value)} className="ml-2 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"><option value="30">30 days</option><option value="90">90 days</option><option value="365">12 months</option><option value="all">All history</option></select></label>
    </div>
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
      <span className="inline-flex items-center gap-2 text-sky-300"><span className="h-0.5 w-5 bg-sky-400"/>Actual {latest ? `${latest.actualPercentage}%` : '—'}</span>
      <span className="inline-flex items-center gap-2 text-slate-300"><span className="w-5 border-t-2 border-dashed border-slate-400"/>Planned {latest ? `${latest.plannedPercentage}%` : '—'}</span>
      <span className="text-slate-400">{delta === null ? schedule : `${delta > 0 ? '+' : ''}${delta.toFixed(1)} pp · ${schedule}`}</span>
    </div>
    {points.length === 0 ? <div className="mt-3 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 text-center"><Activity className="h-5 w-5 text-slate-600"/><p className="mt-2 text-xs font-medium text-slate-300">No progress history for this range</p><p className="mt-1 text-[11px] text-slate-500">No historical values are available.</p></div> : <div className="mt-2 w-full overflow-hidden">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Line chart of planned and actual project progress over time" className="h-auto w-full">
        {[0, 25, 50, 75, 100].map((value) => <g key={value}><line x1={left} x2={width - right} y1={y(value)} y2={y(value)} stroke="#334155" strokeOpacity=".55"/><text x={left - 9} y={y(value) + 4} textAnchor="end" fill="#94a3b8" fontSize="10">{value}%</text></g>)}
        {tickDates.map((time, index) => <text key={`${time}-${index}`} x={x(time)} y={height - 9} textAnchor={index === 0 ? 'start' : index === tickDates.length - 1 ? 'end' : 'middle'} fill="#94a3b8" fontSize="9">{new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(time))}</text>)}
        {points.length > 1 && <><polyline points={planned} fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="6 5"/><polyline points={actual} fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/></>}
        {points.map((point, index) => <g key={`${point.date}-${index}`}><circle cx={x(Date.parse(point.date))} cy={y(point.plannedPercentage)} r="4" fill="#0f172a" stroke="#94a3b8" strokeWidth="2"><title>{`${formatDate(point.date)} · Planned ${point.plannedPercentage}%`}</title></circle><circle cx={x(Date.parse(point.date))} cy={y(point.actualPercentage)} r="4.5" fill="#38bdf8" stroke="#0f172a" strokeWidth="2"><title>{`${formatDate(point.date)} · Actual ${point.actualPercentage}%`}</title></circle></g>)}
      </svg>
    </div>}
  </section>;
}

function StageChart({ stages }: { stages: ProjectDetail['stages'] }) {
  return <section className={chartCard} aria-labelledby="stages-chart-title">
    <h3 id="stages-chart-title" className="text-sm font-semibold text-white">Development stage progress</h3><p className="mt-1 text-[11px] text-slate-400">Completion, configured weight, and calculation mode.</p>
    {stages.length === 0 ? <EmptyChart message="No development stages have been configured for this project."/> : <div className="mt-3 flex flex-1 flex-col">
      <div className="max-h-[190px] flex-1 space-y-2 overflow-y-auto pr-1">{stages.map((stage) => { const key = statusKey(stage.status); const visual = statusStyles[key]; const percent = Math.max(0, Math.min(100, Number(stage.completionPercentage) || 0)); return <div key={stage.id} className="rounded-lg bg-slate-950/40 px-2.5 py-2" title={`${stage.title}: ${percent}% · weight ${stage.weight}% · ${stage.progressMode} progress`}>
        <div className="flex min-w-0 items-center justify-between gap-3"><span className="min-w-0 break-words text-xs font-medium text-slate-200">{stage.title}</span><span className="shrink-0 text-xs font-semibold tabular-nums text-white">{percent}%</span></div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800" role="progressbar" aria-label={`${stage.title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><div className="h-full rounded-full" style={{ width: `${percent}%`, backgroundColor: visual.color }}/></div>
        <div className="mt-1 flex items-center justify-between gap-2 text-[10px]"><span className={visual.text}>{visual.label}</span><span className="text-slate-500">Weight {stage.weight}% · {stage.progressMode}</span></div>
      </div>; })}</div>
      <div className="mt-1 flex justify-between px-1 text-[9px] text-slate-500"><span>0%</span><span>50%</span><span>100%</span></div>
    </div>}
  </section>;
}

function TaskChart({ tasks }: { tasks: ProjectDetail['tasks'] }) {
  const counts = useMemo(() => {
    const result = new Map<string, number>([['To Do', 0], ['In Progress', 0], ['Blocked', 0], ['Completed', 0]]);
    for (const task of tasks) {
      const group = task.status === 'completed' ? 'Completed' : task.status === 'blocked' ? 'Blocked' : ['in_progress', 'under_review'].includes(task.status) ? 'In Progress' : 'To Do';
      result.set(group, (result.get(group) || 0) + 1);
    }
    return [...result.entries()].filter(([, count]) => count > 0).map(([label, count]) => ({ label, count, color: label === 'Completed' ? '#34d399' : label === 'Blocked' ? '#fb7185' : label === 'In Progress' ? '#38bdf8' : '#94a3b8' }));
  }, [tasks]);
  const total = tasks.length;
  let cumulative = 0;
  const wedges = counts.map((entry) => {
    const start = cumulative / Math.max(total, 1) * Math.PI * 2 - Math.PI / 2;
    cumulative += entry.count;
    const end = cumulative / Math.max(total, 1) * Math.PI * 2 - Math.PI / 2;
    const largeArc = end - start > Math.PI ? 1 : 0;
    const point = (angle: number) => [60 + 48 * Math.cos(angle), 60 + 48 * Math.sin(angle)];
    const [sx, sy] = point(start); const [ex, ey] = point(end);
    return { ...entry, path: `M 60 60 L ${sx} ${sy} A 48 48 0 ${largeArc} 1 ${ex} ${ey} Z` };
  });
  return <section className={chartCard} aria-labelledby="task-chart-title">
    <h3 id="task-chart-title" className="text-sm font-semibold text-white">Task status distribution</h3><p className="mt-1 text-[11px] text-slate-400">Tasks grouped into four mutually exclusive statuses.</p>
    {total === 0 ? <EmptyChart message="No tasks have been added to this project yet."/> : <div className="mt-3 flex flex-1 flex-col items-center justify-center gap-3 sm:flex-row sm:justify-around sm:gap-4">
      <svg viewBox="0 0 120 120" role="img" aria-label={`Pie chart showing ${total} tasks by status`} className="h-36 w-36 shrink-0">{wedges.map((entry) => <path key={entry.label} d={entry.path} fill={entry.color} stroke="#0f172a" strokeWidth="1.5"><title>{`${entry.label}: ${entry.count} tasks (${(entry.count / total * 100).toFixed(1)}%)`}</title></path>)}</svg>
      <div className="w-full max-w-[230px]"><p className="mb-2 text-xs font-medium text-slate-300">{total} total tasks</p><ul className="space-y-2">{wedges.map((entry) => <li key={entry.label} className="flex items-center justify-between gap-3 text-xs"><span className="flex items-center gap-2 text-slate-300"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: entry.color }}/>{entry.label}</span><span className="tabular-nums text-slate-200">{entry.count} <span className="text-slate-500">({(entry.count / total * 100).toFixed(1)}%)</span></span></li>)}</ul></div>
    </div>}
  </section>;
}

function MilestoneChart({ milestones }: { milestones: ProjectDetail['milestones'] }) {
  const today = new Date().toISOString().slice(0, 10);
  const completed = milestones.filter((milestone) => milestone.status === 'completed').length;
  const overdue = milestones.filter((milestone) => milestone.status !== 'completed' && milestone.dueDate && milestone.dueDate.slice(0, 10) < today).length;
  const pending = milestones.length - completed - overdue;
  const completion = milestones.length ? Math.round(completed / milestones.length * 100) : 0;
  const values = [
    { label: 'Completed', count: completed, color: '#34d399' },
    { label: 'Pending', count: pending, color: '#94a3b8' },
    { label: 'Overdue', count: overdue, color: '#fbbf24' },
  ].filter((entry) => entry.count > 0);
  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return <section className={chartCard} aria-labelledby="milestone-chart-title">
    <h3 id="milestone-chart-title" className="text-sm font-semibold text-white">Milestone completion</h3><p className="mt-1 text-[11px] text-slate-400">Completed, pending, and overdue milestones without double counting.</p>
    {milestones.length === 0 ? <EmptyChart message="No milestones have been added to this project yet."/> : <div className="mt-3 flex flex-1 flex-col items-center justify-center gap-3 sm:flex-row sm:justify-around sm:gap-4">
      <div className="relative h-36 w-36 shrink-0"><svg viewBox="0 0 120 120" role="img" aria-label={`${milestones.length} total milestones; ${completion}% completed`} className="h-full w-full -rotate-90"><circle cx="60" cy="60" r={radius} fill="none" stroke="#1e293b" strokeWidth="13"/>{values.map((entry) => { const segment = entry.count / milestones.length * circumference; const dash = Math.max(segment - 1, 0); const current = offset; offset += segment; return <circle key={entry.label} cx="60" cy="60" r={radius} fill="none" stroke={entry.color} strokeWidth="13" strokeDasharray={`${dash} ${circumference - dash}`} strokeDashoffset={-current}><title>{`${entry.label}: ${entry.count} of ${milestones.length}`}</title></circle>; })}</svg><div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-xl font-semibold tabular-nums text-white">{completion}%</span><span className="text-[9px] uppercase tracking-wide text-slate-400">Complete</span></div></div>
      <div className="w-full max-w-[230px]"><p className="mb-2 text-xs font-medium text-slate-300">{milestones.length} total milestones</p><ul className="space-y-2">{values.map((entry) => <li key={entry.label} className="flex items-center justify-between gap-3 text-xs"><span className="flex items-center gap-2 text-slate-300"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: entry.color }}/>{entry.label}</span><span className="tabular-nums text-slate-200">{entry.count} <span className="text-slate-500">({(entry.count / milestones.length * 100).toFixed(1)}%)</span></span></li>)}</ul></div>
    </div>}
  </section>;
}

function EmptyChart({ message }: { message: string }) {
  return <div className="mt-4 flex min-h-40 items-center justify-center rounded-xl border border-dashed border-slate-800 px-5 text-center text-sm text-slate-500">{message}</div>;
}

function Metric({ icon: Icon, label, value, detail }: { icon: React.ElementType; label: string; value: string; detail?: string }) {
  return <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-3.5"><div className="flex items-center justify-between gap-2"><p className="text-[11px] font-medium text-slate-400">{label}</p><Icon className="h-4 w-4 text-slate-500" aria-hidden="true"/></div><p className="mt-2 text-2xl font-semibold tracking-tight text-white">{value}</p>{detail && <p className="mt-1 text-[11px] text-slate-500">{detail}</p>}</div>;
}

export const ReportsWorkspace: React.FC = () => {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [companyId, setCompanyId] = useState('');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [range, setRange] = useState('90');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');

  const refresh = useCallback(async () => {
    try { const data = await getJson<Dashboard>('/api/admin/client-projects'); setDashboard(data); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Reports could not be loaded'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); const interval = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 30_000); const onFocus = () => void refresh(); window.addEventListener('focus', onFocus); return () => { window.clearInterval(interval); window.removeEventListener('focus', onFocus); }; }, [refresh]);

  const filtered = useMemo(() => (dashboard?.projects || []).filter((project) =>
    (!companyId || project.companyId === companyId)
    && (status === 'all' || project.status === status)
    && (!search || project.title.toLowerCase().includes(search.toLowerCase()) || project.companyName.toLowerCase().includes(search.toLowerCase()))
  ), [dashboard, companyId, status, search]);
  useEffect(() => { if (selectedId && filtered.some((project) => project.id === selectedId)) return; setSelectedId(filtered[0]?.id || ''); }, [filtered, selectedId]);

  useEffect(() => {
    if (!selectedId) { setDetail(null); return; }
    let active = true;
    setDetailLoading(true); setDetailError(''); setDetail(null);
    getJson<ProjectDetail>(`/api/admin/client-projects/projects/${encodeURIComponent(selectedId)}`)
      .then((project) => { if (active) setDetail(project); })
      .catch((cause) => { if (active) setDetailError(cause instanceof Error ? cause.message : 'Project report could not be loaded'); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selectedId, dashboard]);

  const download = () => {
    const rows = [['Project', 'Company', 'Status', 'Draft progress', 'Completed tasks', 'Remaining tasks', 'Overdue tasks', 'Estimated delivery'], ...filtered.map((project) => {
      const selected = project.id === detail?.id ? detail : null;
      const overdueTasks = selected?.tasks.filter((task) => task.status !== 'completed' && task.dueDate && task.dueDate.slice(0, 10) < new Date().toISOString().slice(0, 10)).length || 0;
      return [project.title, project.companyName, project.status, `${project.progress.overallPercentage}%`, project.progress.completedTaskCount, project.progress.remainingTaskCount, overdueTasks, project.estimatedCompletionDate || project.targetCompletionDate || ''];
    })];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'ziyotech-project-report.csv'; anchor.click(); URL.revokeObjectURL(url);
  };

  const tasks = detail?.tasks || [];
  const completed = tasks.filter((task) => task.status === 'completed').length;
  const remaining = tasks.length - completed;
  const today = new Date().toISOString().slice(0, 10);
  const overdue = tasks.filter((task) => task.status !== 'completed' && task.dueDate && task.dueDate.slice(0, 10) < today).length;
  const latest = detail?.progress.history.length ? [...detail.progress.history].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).at(-1) : null;
  const scheduleDelta = latest ? latest.actualPercentage - latest.plannedPercentage : null;
  const schedule = scheduleDelta === null ? 'No history' : scheduleDelta > 2 ? 'Ahead of schedule' : scheduleDelta < -2 ? 'Behind schedule' : 'On track';
  const estimatedDate = detail?.estimatedCompletionDate || detail?.targetCompletionDate;

  return <section className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-5"><div className="flex items-center gap-3"><BarChart3 className="h-5 w-5 text-cyan-300"/><div><h2 className="text-lg font-bold text-white">Reports</h2><p className="text-xs text-slate-400">Project performance from saved admin records</p></div></div><div className="flex items-center gap-2"><button type="button" onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"><RefreshCw className="h-4 w-4"/>Refresh</button><button type="button" disabled={!filtered.length} onClick={download} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 disabled:opacity-50"><Download className="h-4 w-4"/>Export CSV</button></div></header>
    {loading && <div className="rounded-xl border border-slate-800 p-4 text-sm text-slate-400">Loading reports…</div>}
    {error && <div role="alert" className="rounded-xl border border-rose-800/60 p-4 text-sm text-rose-200">{error}<button type="button" className="ml-3 underline" onClick={() => void refresh()}>Retry</button></div>}
    {!loading && !error && dashboard && <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <label className="space-y-1 text-xs text-slate-400">Company<select value={companyId} onChange={(event) => setCompanyId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"><option value="">All companies</option>{dashboard.companies.map((company) => <option key={company.id} value={company.id}>{company.companyName}</option>)}</select></label>
        <label className="space-y-1 text-xs text-slate-400">Project status<select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"><option value="all">All statuses</option>{['planning', 'in_progress', 'under_review', 'blocked', 'delayed', 'on_hold', 'completed', 'cancelled'].map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}</select></label>
        <label className="space-y-1 text-xs text-slate-400 sm:col-span-2 xl:col-span-1">Search<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Company or project" className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"/></label>
      </div>
      {filtered.length === 0 ? <div className="rounded-2xl border border-slate-800 p-8 text-center text-sm text-slate-500">No projects match the selected report filters.</div> : <div className="grid gap-4 xl:grid-cols-[minmax(220px,280px)_minmax(0,1fr)]">
        <nav aria-label="Projects in reports" className="max-h-[32rem] space-y-2 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900/40 p-3">{filtered.map((project) => <button type="button" key={project.id} aria-current={selectedId === project.id ? 'true' : undefined} onClick={() => setSelectedId(project.id)} className={`w-full rounded-xl border p-3 text-left ${selectedId === project.id ? 'border-cyan-700 bg-cyan-500/10' : 'border-slate-800 bg-slate-950/30 hover:border-slate-700'}`}><span className="flex items-start justify-between gap-2"><span className="text-sm font-semibold text-white">{project.title}</span><span className="shrink-0 text-xs text-cyan-300">{project.progress.overallPercentage}%</span></span><span className="mt-1 block text-[11px] text-slate-400">{project.companyName} · {project.status.replaceAll('_', ' ')}</span></button>)}</nav>
        <div className="min-w-0 space-y-4">
          {!detailLoading && detailError && <div role="alert" className="rounded-xl border border-rose-800/60 p-4 text-sm text-rose-200">{detailError}<button type="button" className="ml-3 underline" onClick={() => setDashboard((current) => current ? { ...current } : current)}>Retry by refreshing reports</button></div>}
          {detailLoading && <div className="rounded-2xl border border-slate-800 p-8 text-center text-sm text-slate-400">Loading project analytics…</div>}
          {detail && <>
            <header className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-5"><p className="text-xs text-slate-400">{detail.companyName} · {detail.status.replaceAll('_', ' ')}</p><h3 className="mt-1 text-xl font-bold text-white">{detail.title}</h3><p className="mt-1 text-xs text-slate-500">Draft progress · weighted stage completion</p></header>
            <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              <Metric icon={Target} label="Overall completion" value={`${detail.progress.overallPercentage}%`} detail="Saved admin draft"/>
              <Metric icon={CheckCircle2} label="Completed tasks" value={`${completed} / ${tasks.length}`} detail="Completed versus total"/>
              <Metric icon={ListTodo} label="Remaining tasks" value={String(remaining)} detail="Not yet completed"/>
              <Metric icon={AlertTriangle} label="Overdue tasks" value={String(overdue)} detail="Past due and not completed"/>
              <Metric icon={CalendarDays} label="Estimated delivery" value={formatDate(estimatedDate)} detail={detail.estimatedCompletionDate ? 'Current estimate' : 'Target date'} />
              <Metric icon={Clock3} label="Schedule performance" value={schedule} detail={scheduleDelta === null ? 'Based on recorded history' : `${scheduleDelta > 0 ? '+' : ''}${scheduleDelta.toFixed(1)} percentage points`}/>
            </div>
            <div className="grid items-stretch gap-4 xl:grid-cols-2"><LineChart history={detail.progress.history} range={range} onRangeChange={setRange}/><StageChart stages={[...detail.stages].sort((a, b) => a.stageOrder - b.stageOrder)}/><TaskChart tasks={tasks}/><MilestoneChart milestones={detail.milestones}/></div>
          </>}
        </div>
      </div>}
    </>}
  </section>;
};
