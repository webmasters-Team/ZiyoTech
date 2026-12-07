import React, { useState } from 'react';
import { BarChart3, Building2, FolderKanban, LayoutList, UsersRound } from 'lucide-react';
import { CompanyManagementStageOneView } from './CompanyManagementStageOneView';
import { ProjectWorkspace } from './ProjectWorkspace';
import { TaskMilestoneWorkspace } from './TaskMilestoneWorkspace';
import { ClientProjectManagementView } from './ClientProjectManagementView';
import { ClientWorkspace } from './ClientWorkspace';
import { ReportsWorkspace } from './ReportsWorkspace';

type Workspace = 'companies' | 'projects' | 'tasks' | 'projectDetails' | 'client' | 'reports';

export const ProjectManagementHub: React.FC = () => {
  const [workspace, setWorkspace] = useState<Workspace>('companies');
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');

  const workspaces: Array<{ id: Workspace; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'companies', label: 'Companies', icon: Building2 },
    { id: 'projects', label: 'Projects', icon: FolderKanban },
    { id: 'tasks', label: 'Tasks & Milestones', icon: LayoutList },
    { id: 'client', label: 'Client Workspace', icon: UsersRound },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
  ];

  return (
    <section className="space-y-4">
      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/50 p-2">
        <nav className="flex min-w-max gap-1" aria-label="Project management workspaces">
          {workspaces.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} type="button" aria-current={workspace === item.id ? 'page' : undefined}
                onClick={() => setWorkspace(item.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition ${workspace === item.id ? 'bg-cyan-500/15 text-cyan-200' : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'}`}>
                <Icon className="h-4 w-4" />{item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {workspace === 'companies' && <CompanyManagementStageOneView />}
      {workspace === 'projects' && <ProjectWorkspace onOpenTasks={(companyId, projectId) => { setSelectedCompanyId(companyId); setSelectedProjectId(projectId); setWorkspace('tasks'); }} onOpenWorkspace={(companyId, projectId) => { setSelectedCompanyId(companyId); setSelectedProjectId(projectId); setWorkspace('projectDetails'); }} />}
      {workspace === 'tasks' && <TaskMilestoneWorkspace initialCompanyId={selectedCompanyId} initialProjectId={selectedProjectId} />}
      {workspace === 'projectDetails' && <ClientProjectManagementView selectedCompanyId={selectedCompanyId} selectedProjectId={selectedProjectId} initialWorkspaceTab="overview" onBackToCompanies={() => setWorkspace('projects')} />}
      {workspace === 'client' && <ClientWorkspace />}
      {workspace === 'reports' && <ReportsWorkspace />}
    </section>
  );
};
