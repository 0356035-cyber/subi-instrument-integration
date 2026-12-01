import type { DocumentItem } from '../api/types';

export type DepartmentNoticeTopic =
  | 'all'
  | 'project'
  | 'testing'
  | 'sponsor'
  | 'general';

export interface NoticeTopicMeta {
  key: Exclude<DepartmentNoticeTopic, 'all'>;
  label: string;
  tagColor: string;
  tone: 'blue' | 'teal' | 'amber' | 'gray';
}

export const NOTICE_TOPIC_META: Record<
  Exclude<DepartmentNoticeTopic, 'all'>,
  NoticeTopicMeta
> = {
  project: { key: 'project', label: '项目要求', tagColor: 'blue', tone: 'blue' },
  testing: { key: 'testing', label: '检测要求', tagColor: 'cyan', tone: 'teal' },
  sponsor: { key: 'sponsor', label: '申办方要求', tagColor: 'orange', tone: 'amber' },
  general: { key: 'general', label: '综合通告', tagColor: 'default', tone: 'gray' },
};

export const DEPARTMENT_NOTICE_CATEGORIES = new Set([
  '部门内部要求',
  '最新通告',
]);

export function isDepartmentNoticeDoc(doc: DocumentItem): boolean {
  if (!doc) return false;
  if (doc.status === '废止') return false;
  return DEPARTMENT_NOTICE_CATEGORIES.has((doc.category || '').trim());
}

/** Classify a department notice into one or more clinical focus topics (项目 / 检测 / 申办方). */
export function classifyDepartmentNoticeTopics(
  doc: DocumentItem
): Array<Exclude<DepartmentNoticeTopic, 'all'>> {
  const haystack = [doc.tags, doc.title, doc.summary, doc.document_type]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const topics: Array<Exclude<DepartmentNoticeTopic, 'all'>> = [];
  if (
    /申办方|客户|雅诗兰黛|欧莱雅|宝洁|elc|sponsor|client|交付要求|稽查|audit/.test(
      haystack
    )
  ) {
    topics.push('sponsor');
  }
  if (
    /检测|测试|仪器|评估|排班|访视|visia|眼科|皮肤科|质控|sop|操作|称量|采集/.test(
      haystack
    )
  ) {
    topics.push('testing');
  }
  if (
    /项目|方案|protocol|crf|icf|伦理|报告|归档|立项|入组|受试者/.test(haystack)
  ) {
    topics.push('project');
  }
  if (topics.length === 0) {
    topics.push('general');
  }
  return topics;
}

export function selectDepartmentNotices(docs: DocumentItem[]): DocumentItem[] {
  return docs
    .filter(isDepartmentNoticeDoc)
    .sort((a, b) => {
      const aDate = (a.updated_at || a.effective_date || a.created_at || '').trim();
      const bDate = (b.updated_at || b.effective_date || b.created_at || '').trim();
      return bDate.localeCompare(aDate);
    });
}
