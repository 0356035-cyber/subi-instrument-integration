import { Spin } from 'antd';
import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import './App.css';
import './portal/portal.css';
import {
  listBffTrainingInstruments,
  listDocuments,
  listProjects,
} from './portal/api/subiClient';
import {
  listAssessmentRecordsLite,
  listExpiringAuthorizations,
  listTrainingAuthorizations,
  listTrainingInstruments,
  listTrainingRecordsLite,
  listTrainingUsers,
} from './portal/api/trainingClient';
import type {
  AssessmentRecordLite,
  DocumentItem,
  ExpiringAuthorization,
  PortalRoute,
  ProjectItem,
  TrainingAuthorization,
  TrainingInstrument,
  TrainingRecordItem,
  TrainingUser,
} from './portal/api/types';
import { ForceChangePasswordView } from './portal/components/ForceChangePasswordView';
import { LoginView } from './portal/components/LoginView';
import { PortalShell } from './portal/components/PortalShell';
import { DashboardPage } from './portal/pages/DashboardPage';
import { useAuthStore } from './portal/store/authStore';

const DocumentsPage = lazy(() =>
  import('./portal/pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage }))
);
const GanttPage = lazy(() =>
  import('./portal/pages/GanttPage').then((m) => ({ default: m.GanttPage }))
);
const OrgAdminPage = lazy(() =>
  import('./portal/pages/OrgAdminPage').then((m) => ({ default: m.OrgAdminPage }))
);
const ProjectsPage = lazy(() =>
  import('./portal/pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage }))
);
const SchedulePage = lazy(() =>
  import('./portal/pages/SchedulePage').then((m) => ({ default: m.SchedulePage }))
);
const TrainingPage = lazy(() =>
  import('./portal/pages/TrainingPage').then((m) => ({ default: m.TrainingPage }))
);
const WorklogsPage = lazy(() =>
  import('./portal/pages/WorklogsPage').then((m) => ({ default: m.WorklogsPage }))
);

export default function App() {
  const {
    initializing,
    portalToken,
    portalProfile,
    visibleModules,
    bootstrap,
  } = useAuthStore();

  const [route, setRoute] = useState<PortalRoute>('dashboard');
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [docInitialCategory, setDocInitialCategory] = useState<string | undefined>(undefined);

  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [generalDocs, setGeneralDocs] = useState<DocumentItem[]>([]);
  const [bffInstruments, setBffInstruments] = useState<TrainingInstrument[]>([]);

  const [trainingUsers, setTrainingUsers] = useState<TrainingUser[]>([]);
  const [trainingInstruments, setTrainingInstruments] = useState<TrainingInstrument[]>([]);
  const [trainingAuthorizations, setTrainingAuthorizations] = useState<
    TrainingAuthorization[]
  >([]);
  const [expiringAuths, setExpiringAuths] = useState<ExpiringAuthorization[]>([]);
  const [trainingRecords, setTrainingRecords] = useState<TrainingRecordItem[]>([]);
  const [assessments, setAssessments] = useState<AssessmentRecordLite[]>([]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Keep active route strictly within user's authorized visibleModules
  useEffect(() => {
    if (visibleModules.length > 0 && !visibleModules.includes(route)) {
      setRoute('dashboard');
    }
  }, [visibleModules, route]);

  const canSeeProjects = visibleModules.includes('projects');
  const canViewExpiring = Boolean(portalProfile?.training_capabilities.can_view_expiring);

  const refreshAll = useCallback(async () => {
    if (!portalToken || !portalProfile || portalProfile.must_change_password) return;
    setLoading(true);
    try {
      const [projRes, docsRes, bffInstRes] = await Promise.allSettled([
        canSeeProjects ? listProjects(portalToken) : Promise.resolve([]),
        listDocuments(portalToken, { general_only: 'true' }),
        listBffTrainingInstruments(portalToken),
      ]);
      if (projRes.status === 'fulfilled') setProjects(projRes.value);
      if (docsRes.status === 'fulfilled') setGeneralDocs(docsRes.value);
      if (bffInstRes.status === 'fulfilled') setBffInstruments(bffInstRes.value);

      const [uRes, iRes, aRes, eRes, tRecRes, assessRes] = await Promise.allSettled([
        listTrainingUsers(portalToken),
        listTrainingInstruments(portalToken),
        listTrainingAuthorizations(portalToken),
        canViewExpiring ? listExpiringAuthorizations(portalToken, 30) : Promise.resolve([]),
        listTrainingRecordsLite(portalToken),
        listAssessmentRecordsLite(portalToken),
      ]);
      if (uRes.status === 'fulfilled') setTrainingUsers(uRes.value);
      if (iRes.status === 'fulfilled') setTrainingInstruments(iRes.value);
      if (aRes.status === 'fulfilled') setTrainingAuthorizations(aRes.value);
      if (eRes.status === 'fulfilled') setExpiringAuths(eRes.value);
      if (tRecRes.status === 'fulfilled') setTrainingRecords(tRecRes.value);
      if (assessRes.status === 'fulfilled') setAssessments(assessRes.value);
    } finally {
      setLoading(false);
    }
  }, [portalToken, portalProfile, canSeeProjects, canViewExpiring]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  if (initializing) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#F4F7FA',
        }}
      >
        <Spin size="large" tip="正在初始化一体化工作台..." />
      </div>
    );
  }

  if (!portalToken || !portalProfile) {
    return <LoginView />;
  }

  if (portalProfile.must_change_password) {
    return <ForceChangePasswordView />;
  }

  const safeNavigate = (next: PortalRoute) => {
    if (visibleModules.length > 0 && !visibleModules.includes(next)) {
      setRoute('dashboard');
      return;
    }
    setRoute(next);
    if (next !== 'projects') setSelectedProjectId(null);
    if (next !== 'documents') setDocInitialCategory(undefined);
    else setDocInitialCategory('全部');
  };

  return (
    <PortalShell
      activeRoute={route}
      onNavigate={safeNavigate}
      projectCount={canSeeProjects ? projects.length : undefined}
      docCount={generalDocs.length}
      expiringCount={expiringAuths.length}
    >
      {route === 'dashboard' && (
        <DashboardPage
          loading={loading}
          projects={projects}
          generalDocs={generalDocs}
          trainingInstruments={
            trainingInstruments.length > 0 ? trainingInstruments : bffInstruments
          }
          trainingAuthorizations={trainingAuthorizations}
          expiringAuths={expiringAuths}
          onRefresh={() => void refreshAll()}
          onNavigate={safeNavigate}
          onOpenProject={(pid) => {
            if (!canSeeProjects) return;
            setSelectedProjectId(pid);
            setRoute('projects');
          }}
          onOpenDocuments={(category) => {
            setDocInitialCategory(category || '全部');
            setRoute('documents');
          }}
        />
      )}

      <Suspense
        fallback={
          <div style={{ padding: '72px 0', textAlign: 'center' }}>
            <Spin size="large" tip="正在加载模块..." />
          </div>
        }
      >
        {route === 'projects' && canSeeProjects && (
          <ProjectsPage
            projects={projects}
            loading={loading}
            selectedProjectId={selectedProjectId}
            onSelectProject={setSelectedProjectId}
            onRefreshProjects={refreshAll}
          />
        )}

        {route === 'documents' && (
          <DocumentsPage
            generalDocs={generalDocs}
            loading={loading}
            initialCategory={docInitialCategory}
            onRefresh={refreshAll}
          />
        )}

        {route === 'schedule' && visibleModules.includes('schedule') && (
          <SchedulePage projects={projects} />
        )}

        {route === 'worklogs' && <WorklogsPage projects={projects} />}

        {route === 'training' && (
          <TrainingPage
            loading={loading}
            users={trainingUsers}
            instruments={trainingInstruments}
            bffInstruments={bffInstruments}
            authorizations={trainingAuthorizations}
            expiringAuths={expiringAuths}
            trainingRecords={trainingRecords}
            assessments={assessments}
            onRefresh={() => void refreshAll()}
          />
        )}

        {route === 'gantt' && visibleModules.includes('gantt') && <GanttPage />}

        {route === 'org_admin' && visibleModules.includes('org_admin') && <OrgAdminPage />}
      </Suspense>
    </PortalShell>
  );
}
