import { Layout, Button, Tooltip } from 'antd';
import { MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { GanttChart } from '../../components/GanttChart';
import { ProjectWorkflowEditor } from '../../components/ProjectWorkflowEditor';
import { ResourceManagerModal } from '../../components/ResourceManager';
import { RiskPanel } from '../../components/RiskPanel';
import { SubjectInfoModal } from '../../components/SubjectInfoModal';
import { TaskSelectionPanel } from '../../components/TaskSelectionPanel';
import { Toolbar } from '../../components/Toolbar';
import { useScheduleStore } from '../../store/scheduleStore';

const { Content, Sider } = Layout;

export function GanttPage() {
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const {
    subjects,
    tasks,
    settings,
    taskRiskMap,
    highlightedTaskIds,
    selectTask,
    openSubjectEditor,
    moveTask,
    moveSubjectWhole,
  } = useScheduleStore();

  return (
    <div className="gantt-embedded-frame">
      <Layout className="app-layout">
        <Toolbar />
        <Layout className="main-layout" style={{ position: 'relative' }}>
          <Content className="gantt-content">
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Tooltip title={inspectorOpen ? '收起右侧风险与任务检查面板' : '展开右侧检查面板'}>
                <Button
                  size="small"
                  icon={inspectorOpen ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                  onClick={() => setInspectorOpen((v) => !v)}
                >
                  {inspectorOpen ? '收起检查面板' : '展开检查面板'}
                </Button>
              </Tooltip>
            </div>
            <GanttChart
              subjects={subjects}
              tasks={tasks}
              settings={settings}
              taskRiskMap={taskRiskMap}
              highlightedTaskIds={highlightedTaskIds}
              onSelectTask={selectTask}
              onEditSubject={openSubjectEditor}
              onMoveTask={moveTask}
              onMoveSubjectWhole={moveSubjectWhole}
            />
          </Content>
          {inspectorOpen && (
            <Sider width={330} className="side-panel" theme="light">
              <div className="side-panel-stack">
                <RiskPanel />
                <TaskSelectionPanel />
              </div>
            </Sider>
          )}
        </Layout>
        <ProjectWorkflowEditor />
        <ResourceManagerModal />
        <SubjectInfoModal />
      </Layout>
    </div>
  );
}
