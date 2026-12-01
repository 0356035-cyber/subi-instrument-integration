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
  const { initializing, subiToken, trainingToken, bootstrap } = useAuthStore();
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

  const refreshAll = useCallback(async () => {
    if (!subiToken) return;
    setLoading(true);
    try {
      const [projRes, docsRes, bffInstRes] = await Promise.allSettled([
        listProjects(subiToken),
        listDocuments(subiToken, { general_only: 'true' }),
        listBffTrainingInstruments(subiToken),
      ]);
      if (projRes.status === 'fulfilled') setProjects(projRes.value);
      if (docsRes.status === 'fulfilled') setGeneralDocs(docsRes.value);
      if (bffInstRes.status === 'fulfilled') setBffInstruments(bffInstRes.value);

      if (trainingToken) {
        const [uRes, iRes, aRes, eRes, tRecRes, assessRes] = await Promise.allSettled([
          listTrainingUsers(trainingToken),
          listTrainingInstruments(trainingToken),
          listTrainingAuthorizations(trainingToken),
          listExpiringAuthorizations(trainingToken, 30),
          listTrainingRecordsLite(trainingToken),
          listAssessmentRecordsLite(trainingToken),
        ]);
        if (uRes.status === 'fulfilled') setTrainingUsers(uRes.value);
        if (iRes.status === 'fulfilled') setTrainingInstruments(iRes.value);
        if (aRes.status === 'fulfilled') setTrainingAuthorizations(aRes.value);
        if (eRes.status === 'fulfilled') setExpiringAuths(eRes.value);
        if (tRecRes.status === 'fulfilled') setTrainingRecords(tRecRes.value);
        if (assessRes.status === 'fulfilled') setAssessments(assessRes.value);
      } else {
        setTrainingUsers([]);
        setTrainingInstruments([]);
        setTrainingAuthorizations([]);
        setExpiringAuths([]);
        setTrainingRecords([]);
        setAssessments([]);
      }
    } finally {
      setLoading(false);
    }
  }, [subiToken, trainingToken]);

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

  if (!subiToken) {
    return <LoginView />;
  }

  return (
    <PortalShell
      activeRoute={route}
      onNavigate={(next) => {
        setRoute(next);
        if (next !== 'projects') setSelectedProjectId(null);
        if (next !== 'documents') setDocInitialCategory(undefined);
        else setDocInitialCategory('全部');
      }}
      projectCount={projects.length}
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
          onNavigate={(next) => setRoute(next)}
          onOpenProject={(pid) => {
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
        {route === 'projects' && (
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

        {route === 'schedule' && <SchedulePage projects={projects} />}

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

        {route === 'gantt' && <GanttPage />}
      </Suspense>
    </PortalShell>
  );
}
