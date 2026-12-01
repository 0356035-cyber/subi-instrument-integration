import { describe, expect, it } from 'vitest';
import type { DocumentItem } from '../../api/types';
import {
  classifyDepartmentNoticeTopics,
  selectDepartmentNotices,
} from '../departmentNoticeHelpers';

function makeDoc(partial: Partial<DocumentItem>): DocumentItem {
  return {
    id: 1,
    title: '默认通告',
    category: '部门内部要求',
    file_name: 'notice.txt',
    uploader: '3223',
    created_at: '2026-12-01T08:00:00',
    updated_at: '2026-12-01T08:00:00',
    status: '现行',
    ...partial,
  };
}

describe('departmentNoticeHelpers', () => {
  it('selects active department requirements and notices sorted newest first', () => {
    const docs = [
      makeDoc({ id: 1, category: '法规与指南', title: 'GCP' }),
      makeDoc({ id: 2, category: '部门内部要求', status: '废止', title: '旧通知' }),
      makeDoc({
        id: 3,
        category: '最新通告',
        title: '较早通告',
        updated_at: '2026-11-20T10:00:00',
      }),
      makeDoc({
        id: 4,
        category: '部门内部要求',
        title: '最新申办方要求',
        updated_at: '2026-12-01T09:00:00',
      }),
    ];
    expect(selectDepartmentNotices(docs).map((d) => d.id)).toEqual([4, 3]);
  });

  it('classifies project, testing, sponsor, and general topics accurately', () => {
    expect(
      classifyDepartmentNoticeTopics(
        makeDoc({ title: '雅诗兰黛申办方交付与 Raw Data 规范', tags: '申办方要求' })
      )
    ).toContain('sponsor');

    expect(
      classifyDepartmentNoticeTopics(
        makeDoc({ title: 'VISIA-CR 拍摄与眼科检测质控要求' })
      )
    ).toContain('testing');

    expect(
      classifyDepartmentNoticeTopics(
        makeDoc({ title: '临床研究方案与 CRF 归档规范' })
      )
    ).toContain('project');

    expect(
      classifyDepartmentNoticeTopics(makeDoc({ title: '节假日值班安排通知' }))
    ).toEqual(['general']);
  });
});
