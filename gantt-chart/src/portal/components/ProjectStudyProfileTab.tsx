import {
  AppstoreAddOutlined,
  CheckCircleFilled,
  DeleteOutlined,
  LockOutlined,
  PlusOutlined,
  SaveOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Checkbox,
  Input,
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Switch,
  Tag,
  message,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import {
  updateProjectCategory,
  updateProjectStudyProfile,
} from '../api/subiClient';
import type {
  ProjectItem,
  ProjectStudyProfileResponse,
  SimpleEfficacyEndpoint,
  StudyProfileCatalog,
  StudyProfileConfig,
} from '../api/types';
import { StatusPill, type PillTone } from './StatusPill';

export function categoryBadgeTone(categoryKey?: string | null): PillTone {
  switch (categoryKey) {
    case 'safety':
      return 'teal';
    case 'safety_simple_efficacy':
      return 'purple';
    default:
      return 'blue';
  }
}

export const MODULE_SHORT_LABELS: Record<string, string> = {
  dermal_tolerance: '皮肤科',
  ocular_tolerance: '眼科',
  acne_comedone: '致粉刺/皮损计数',
  subjective_assessment: '主观感受',
  remote_interview: '远程回访',
  product_weighing: '称量用量',
  simple_efficacy: '简单功效',
  imaging_visia: 'VISIA-CR',
  instrument_efficacy: '仪器功效',
  questionnaire_efficacy: '自评问卷',
};

const EMPTY_PROFILE: StudyProfileConfig = {
  duration_label: '2周',
  report_language: 'zh',
  sponsor_study_no: '',
  rds_test_no: '',
  target_enrolled: null,
  target_completed: null,
  panel_features: [],
  dermatologist_name: '',
  ophthalmologist_name: '',
  sponsor_contact: '',
  enabled_modules: [],
  module_configs: {},
  deliverables: [],
  notes: '',
};

export function ProjectStudyProfileTab({
  token,
  project,
  catalog,
  profileData,
  onDataChanged,
}: {
  token: string;
  project: ProjectItem;
  catalog: StudyProfileCatalog | null;
  profileData: ProjectStudyProfileResponse | null;
  onDataChanged: () => Promise<void>;
}) {
  const canEditProfile = Boolean(profileData?.can_edit_profile ?? project.can_edit);
  const canChangeCategory = Boolean(profileData?.can_change_category);

  const [draft, setDraft] = useState<StudyProfileConfig>(EMPTY_PROFILE);
  const [dirty, setDirty] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [targetCategory, setTargetCategory] = useState<string>(
    profileData?.project_category || project.project_category || 'efficacy'
  );
  const [applyDefaultModules, setApplyDefaultModules] = useState(false);
  const [savingCategory, setSavingCategory] = useState(false);

  useEffect(() => {
    const incoming = profileData?.profile || project.study_profile;
    if (incoming) {
      setDraft({
        ...EMPTY_PROFILE,
        ...incoming,
        enabled_modules: [...(incoming.enabled_modules || [])],
        module_configs: JSON.parse(JSON.stringify(incoming.module_configs || {})),
        deliverables: [...(incoming.deliverables || [])],
        panel_features: [...(incoming.panel_features || [])],
      });
    } else {
      setDraft(EMPTY_PROFILE);
    }
    setTargetCategory(
      profileData?.project_category || project.project_category || 'efficacy'
    );
    setApplyDefaultModules(false);
    setDirty(false);
  }, [project.id, profileData, project.project_category, project.study_profile]);

  const moduleGroups = useMemo(() => {
    const groups = new Map<string, NonNullable<StudyProfileCatalog['modules']>>();
    for (const mod of catalog?.modules || []) {
      const list = groups.get(mod.group) || [];
      list.push(mod);
      groups.set(mod.group, list);
    }
    return Array.from(groups.entries());
  }, [catalog]);

  const currentCategoryMeta = useMemo(() => {
    const key = profileData?.project_category || project.project_category || 'efficacy';
    return catalog?.categories.find((c) => c.key === key) || null;
  }, [catalog, profileData, project.project_category]);

  const patchDraft = (patch: Partial<StudyProfileConfig>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const patchModuleConfig = (modKey: string, patch: Record<string, unknown>) => {
    setDraft((prev) => ({
      ...prev,
      module_configs: {
        ...prev.module_configs,
        [modKey]: {
          ...(prev.module_configs[modKey] || {}),
          ...patch,
        },
      },
    }));
    setDirty(true);
  };

  const toggleModule = (modKey: string) => {
    if (!canEditProfile) return;
    setDraft((prev) => {
      const enabled = prev.enabled_modules.includes(modKey);
      const nextModules = enabled
        ? prev.enabled_modules.filter((k) => k !== modKey)
        : [...prev.enabled_modules, modKey];

      const nextConfigs = { ...prev.module_configs };
      if (!enabled && !nextConfigs[modKey]) {
        const meta = catalog?.modules.find((m) => m.key === modKey);
        nextConfigs[modKey] = JSON.parse(
          JSON.stringify(meta?.default_config || {})
        );
      }

      // 智能联动配套交付物（如启用眼科自动勾选 Ocular Letter，移除眼科自动取消）
      let nextDeliverables = [...prev.deliverables];
      if (modKey === 'ocular_tolerance') {
        if (!enabled && !nextDeliverables.includes('ocular_letter')) {
          nextDeliverables.push('ocular_letter');
        } else if (enabled) {
          nextDeliverables = nextDeliverables.filter((d) => d !== 'ocular_letter');
        }
      }
      if (modKey === 'dermal_tolerance' && !enabled) {
        if (
          prev.report_language === 'en' &&
          !nextDeliverables.includes('derm_letter')
        ) {
          nextDeliverables.push('derm_letter');
        }
      }

      return {
        ...prev,
        enabled_modules: nextModules,
        module_configs: nextConfigs,
        deliverables: nextDeliverables,
      };
    });
    setDirty(true);
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      await updateProjectStudyProfile(token, project.id, draft);
      message.success('研究功能模块与参数配置已保存');
      setDirty(false);
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存研究配置失败');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangeCategory = async () => {
    setSavingCategory(true);
    try {
      await updateProjectCategory(token, project.id, {
        project_category: targetCategory,
        apply_default_modules: applyDefaultModules,
      });
      message.success('项目主分类已更新');
      setApplyDefaultModules(false);
      await onDataChanged();
    } catch (err) {
      message.error(err instanceof Error ? err.message : '修改项目分类失败');
    } finally {
      setSavingCategory(false);
    }
  };

  const isModuleEnabled = (key: string) => draft.enabled_modules.includes(key);

  const simpleEndpoints: SimpleEfficacyEndpoint[] = useMemo(() => {
    const raw = draft.module_configs?.simple_efficacy?.endpoints;
    if (!Array.isArray(raw)) return [];
    return raw as SimpleEfficacyEndpoint[];
  }, [draft.module_configs]);

  const updateSimpleEndpoint = (
    idx: number,
    patch: Partial<SimpleEfficacyEndpoint>
  ) => {
    const next = simpleEndpoints.map((ep, i) =>
      i === idx ? { ...ep, ...patch } : ep
    );
    patchModuleConfig('simple_efficacy', { endpoints: next });
  };

  const addSimpleEndpoint = () => {
    patchModuleConfig('simple_efficacy', {
      endpoints: [
        ...simpleEndpoints,
        { name: '', site: '面颊', scale: '0-9', calc_percent_change: true },
      ],
    });
  };

  const removeSimpleEndpoint = (idx: number) => {
    patchModuleConfig('simple_efficacy', {
      endpoints: simpleEndpoints.filter((_, i) => i !== idx),
    });
  };

  const activeCategoryKey =
    profileData?.project_category || project.project_category || 'efficacy';
  const activeCategoryLabel =
    profileData?.project_category_label || project.project_category_label || '功效性';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 一、项目主分类（仅部门主任 / 科室主任可变更） */}
      <div className="cr-section-box">
        <div className="cr-section-box-head" style={{ marginBottom: 10 }}>
          <div>
            <Space size={8} wrap>
              <h3 className="cr-section-box-title">1. 项目主分类</h3>
              <StatusPill
                label={activeCategoryLabel}
                tone={categoryBadgeTone(activeCategoryKey)}
                dot
              />
            </Space>
            <p className="cr-section-box-sub">
              {currentCategoryMeta?.description ||
                '分为安全性、功效性（带安全评估的复杂功效）、安全性+简单功效三大类；其余差异全部通过下方功能模块按需添加。'}
            </p>
          </div>
        </div>

        {canChangeCategory ? (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 12,
              padding: '12px 14px',
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: 11,
            }}
          >
            <span style={{ fontWeight: 650, fontSize: 13, color: '#334155' }}>
              主任划定 / 调整分类：
            </span>
            <Select
              style={{ minWidth: 210 }}
              value={targetCategory}
              onChange={setTargetCategory}
              options={(catalog?.categories || []).map((c) => ({
                value: c.key,
                label: c.label,
              }))}
            />
            <Space size={6}>
              <Switch
                size="small"
                checked={applyDefaultModules}
                onChange={setApplyDefaultModules}
              />
              <span style={{ fontSize: 12.5, color: '#475569' }}>
                同步重置为该分类推荐模块
              </span>
            </Space>
            <Popconfirm
              title="确认修改项目主分类？"
              description={
                applyDefaultModules
                  ? '将变更主分类并按新分类重置推荐功能模块。'
                  : '仅变更主分类，保留当前已勾选的功能模块。'
              }
              okText="确认修改"
              cancelText="取消"
              onConfirm={() => void handleChangeCategory()}
            >
              <Button
                type="primary"
                loading={savingCategory}
                disabled={
                  targetCategory === activeCategoryKey && !applyDefaultModules
                }
              >
                应用分类调整
              </Button>
            </Popconfirm>
          </div>
        ) : (
          <Alert
            type="info"
            showIcon
            icon={<LockOutlined />}
            message="项目主分类在创建时选定后不可由普通成员修改；如需调整，请联系部门主任或科室主任变更。"
          />
        )}
      </div>

      {/* 二、按需添加功能模块（积木选配窗口） */}
      <div className="cr-section-box">
        <div className="cr-section-box-head">
          <div>
            <h3 className="cr-section-box-title">
              <AppstoreAddOutlined style={{ color: '#0D5C75', marginRight: 6 }} />
              2. 按需添加功能模块（已启用 {draft.enabled_modules.length} 项）
            </h3>
            <p className="cr-section-box-sub">
              直接点击卡片添加或移除模块（例如带眼科就点加「眼科评估」，带致粉刺计数就点加「致粉刺/痤疮皮损计数」），后续采集模板、统计与报告均按此处已启用模块动态生成。
            </p>
          </div>
          {canEditProfile && (
            <Button
              type="primary"
              icon={<SaveOutlined />}
              loading={savingProfile}
              onClick={() => void handleSaveProfile()}
            >
              {dirty ? '保存配置（有未保存修改）' : '保存配置'}
            </Button>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {moduleGroups.map(([groupName, items]) => (
            <div key={groupName}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#64748B',
                  letterSpacing: '0.04em',
                  marginBottom: 8,
                }}
              >
                {groupName}
              </div>
              <div className="module-picker-grid">
                {items.map((mod) => {
                  const enabled = isModuleEnabled(mod.key);
                  return (
                    <div
                      key={mod.key}
                      className={`module-picker-card${enabled ? ' enabled' : ''}${
                        !canEditProfile ? ' readonly' : ''
                      }`}
                      onClick={() => toggleModule(mod.key)}
                    >
                      <div className="module-picker-card-head">
                        <span className="module-picker-card-title">{mod.label}</span>
                        {enabled ? (
                          <span className="module-picker-badge on">
                            <CheckCircleFilled /> 已添加
                          </span>
                        ) : (
                          <span className="module-picker-badge off">
                            <PlusOutlined /> 添加
                          </span>
                        )}
                      </div>
                      <div className="module-picker-card-desc">{mod.description}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* 已添加模块的精细参数配置区 */}
        {(isModuleEnabled('dermal_tolerance') ||
          isModuleEnabled('ocular_tolerance') ||
          isModuleEnabled('product_weighing') ||
          isModuleEnabled('remote_interview') ||
          isModuleEnabled('simple_efficacy') ||
          isModuleEnabled('imaging_visia')) && (
          <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontWeight: 700, color: '#0F172A', fontSize: 14 }}>
              <SettingOutlined style={{ color: '#0D5C75', marginRight: 6 }} />
              已启用模块专项参数
            </div>

            {isModuleEnabled('dermal_tolerance') && (
              <div className="module-config-panel">
                <div className="module-config-title">皮肤科耐受评估（Dermal）参数</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                  <div>
                    <div className="module-field-label">评估部位</div>
                    <Select
                      mode="tags"
                      style={{ width: '100%' }}
                      disabled={!canEditProfile}
                      value={(draft.module_configs?.dermal_tolerance?.sites as string[]) || ['面部', '眼周皮肤']}
                      onChange={(sites) => patchModuleConfig('dermal_tolerance', { sites })}
                      options={['面部', '眼周皮肤', '面颊', '前臂', '颈部', '唇部'].map((v) => ({
                        label: v,
                        value: v,
                      }))}
                    />
                  </div>
                  <div>
                    <div className="module-field-label">评估指标</div>
                    <Select
                      mode="tags"
                      style={{ width: '100%' }}
                      disabled={!canEditProfile}
                      value={
                        (draft.module_configs?.dermal_tolerance?.parameters as string[]) || [
                          'erythema',
                          'edema',
                          'dryness/flaking',
                          'acne',
                        ]
                      }
                      onChange={(parameters) =>
                        patchModuleConfig('dermal_tolerance', { parameters })
                      }
                      options={['erythema', 'edema', 'dryness/flaking', 'acne', 'scaling'].map(
                        (v) => ({ label: v, value: v })
                      )}
                    />
                  </div>
                </div>
              </div>
            )}

            {isModuleEnabled('ocular_tolerance') && (
              <div className="module-config-panel">
                <div className="module-config-title">眼科评估（Ocular）参数</div>
                <Space wrap size={20}>
                  <Checkbox
                    disabled={!canEditProfile}
                    checked={Boolean(
                      draft.module_configs?.ocular_tolerance?.include_contact_lens
                    )}
                    onChange={(e) =>
                      patchModuleConfig('ocular_tolerance', {
                        include_contact_lens: e.target.checked,
                      })
                    }
                  >
                    含隐形眼镜佩戴者专项（沉淀物 / 变色 / 眼科函人数联动）
                  </Checkbox>
                  <Checkbox
                    disabled={!canEditProfile}
                    checked={
                      draft.module_configs?.ocular_tolerance?.include_visual_acuity !== false
                    }
                    onChange={(e) =>
                      patchModuleConfig('ocular_tolerance', {
                        include_visual_acuity: e.target.checked,
                      })
                    }
                  >
                    包含左右眼视力检查（Visual Acuity）
                  </Checkbox>
                  <Checkbox
                    disabled={!canEditProfile}
                    checked={draft.module_configs?.ocular_tolerance?.slit_lamp !== false}
                    onChange={(e) =>
                      patchModuleConfig('ocular_tolerance', {
                        slit_lamp: e.target.checked,
                      })
                    }
                  >
                    裂隙灯检查（Slit Lamp）
                  </Checkbox>
                </Space>
              </div>
            )}

            {isModuleEnabled('simple_efficacy') && (
              <div className="module-config-panel">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 8,
                  }}
                >
                  <div className="module-config-title" style={{ marginBottom: 0 }}>
                    简单功效终点配置（如 Redness 泛红评分）
                  </div>
                  {canEditProfile && (
                    <Button size="small" icon={<PlusOutlined />} onClick={addSimpleEndpoint}>
                      添加功效指标
                    </Button>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {simpleEndpoints.map((ep, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1.3fr 1fr 0.8fr auto auto',
                        gap: 8,
                        alignItems: 'center',
                      }}
                    >
                      <Input
                        disabled={!canEditProfile}
                        placeholder="指标名（如 Redness）"
                        value={ep.name}
                        onChange={(e) =>
                          updateSimpleEndpoint(idx, { name: e.target.value })
                        }
                      />
                      <Input
                        disabled={!canEditProfile}
                        placeholder="部位（如 面颊）"
                        value={ep.site}
                        onChange={(e) =>
                          updateSimpleEndpoint(idx, { site: e.target.value })
                        }
                      />
                      <Input
                        disabled={!canEditProfile}
                        placeholder="量表（如 0-9）"
                        value={ep.scale}
                        onChange={(e) =>
                          updateSimpleEndpoint(idx, { scale: e.target.value })
                        }
                      />
                      <Checkbox
                        disabled={!canEditProfile}
                        checked={ep.calc_percent_change !== false}
                        onChange={(e) =>
                          updateSimpleEndpoint(idx, {
                            calc_percent_change: e.target.checked,
                          })
                        }
                      >
                        算%改变率
                      </Checkbox>
                      {canEditProfile && (
                        <Button
                          size="small"
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() => removeSimpleEndpoint(idx)}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {isModuleEnabled('product_weighing') && (
              <div className="module-config-panel">
                <div className="module-config-title">样品称量与配套品参数</div>
                <Space wrap size={16} style={{ width: '100%' }}>
                  <Checkbox
                    disabled={!canEditProfile}
                    checked={Boolean(draft.module_configs?.product_weighing?.has_shades)}
                    onChange={(e) =>
                      patchModuleConfig('product_weighing', {
                        has_shades: e.target.checked,
                      })
                    }
                  >
                    多色号分组分配（如粉底色号 201/202/203）
                  </Checkbox>
                  <div style={{ minWidth: 260, flex: 1 }}>
                    <Select
                      mode="tags"
                      style={{ width: '100%' }}
                      disabled={!canEditProfile}
                      placeholder="配套称量产品（可选，如 防晒霜、妆前乳）"
                      value={
                        (draft.module_configs?.product_weighing
                          ?.companion_products as string[]) || []
                      }
                      onChange={(companion_products) =>
                        patchModuleConfig('product_weighing', { companion_products })
                      }
                      options={['防晒霜', '妆前乳', '卸妆产品'].map((v) => ({
                        label: v,
                        value: v,
                      }))}
                    />
                  </div>
                </Space>
              </div>
            )}

            {isModuleEnabled('remote_interview') && (
              <div className="module-config-panel">
                <div className="module-config-title">远程 / 电话回访节点</div>
                <Select
                  mode="tags"
                  style={{ width: 280 }}
                  disabled={!canEditProfile}
                  value={
                    (draft.module_configs?.remote_interview?.timepoints as string[]) || ['W1']
                  }
                  onChange={(timepoints) =>
                    patchModuleConfig('remote_interview', { timepoints })
                  }
                  options={['W1', 'W2', 'W3'].map((v) => ({ label: v, value: v }))}
                />
              </div>
            )}

            {isModuleEnabled('imaging_visia') && (
              <div className="module-config-panel">
                <div className="module-config-title">影像采集参数</div>
                <Space wrap size={16}>
                  <Input
                    style={{ width: 200 }}
                    disabled={!canEditProfile}
                    value={String(
                      draft.module_configs?.imaging_visia?.device || 'VISIA-CR'
                    )}
                    onChange={(e) =>
                      patchModuleConfig('imaging_visia', { device: e.target.value })
                    }
                    placeholder="设备型号（如 VISIA-CR）"
                  />
                  <Checkbox
                    disabled={!canEditProfile}
                    checked={
                      draft.module_configs?.imaging_visia?.requires_photo_auth !== false
                    }
                    onChange={(e) =>
                      patchModuleConfig('imaging_visia', {
                        requires_photo_auth: e.target.checked,
                      })
                    }
                  >
                    需签署测试前 / 测试后肖像与数据授权声明
                  </Checkbox>
                </Space>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 三、研究标识、周期、评估医生与预期交付件 */}
      <div className="cr-section-box">
        <div className="cr-section-box-head" style={{ marginBottom: 14 }}>
          <div>
            <h3 className="cr-section-box-title">
              3. 研究周期、外部编号、评估医生与交付件
            </h3>
            <p className="cr-section-box-sub">
              用于后续自动生成可调数据采集模板、脱敏 Raw Data、统计 Analysis 与主报告/医生函抬头。
            </p>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 14,
          }}
        >
          <div>
            <div className="module-field-label">试验周期</div>
            <Select
              style={{ width: '100%' }}
              disabled={!canEditProfile}
              value={draft.duration_label}
              onChange={(v) => patchDraft({ duration_label: v })}
              options={(catalog?.duration_presets || ['2周', '4周', '8周', '单次/即刻']).map(
                (d) => ({ label: d, value: d })
              )}
            />
          </div>
          <div>
            <div className="module-field-label">报告语言</div>
            <Select
              style={{ width: '100%' }}
              disabled={!canEditProfile}
              value={draft.report_language}
              onChange={(v) => patchDraft({ report_language: v })}
              options={(
                catalog?.report_languages || [
                  { key: 'zh', label: '中文报告' },
                  { key: 'en', label: '英文 / 双语报告' },
                ]
              ).map((item) => ({ value: item.key, label: item.label }))}
            />
          </div>
          <div>
            <div className="module-field-label">申办方研究号（IUS# / IS#）</div>
            <Input
              disabled={!canEditProfile}
              value={draft.sponsor_study_no}
              onChange={(e) => patchDraft({ sponsor_study_no: e.target.value })}
              placeholder="如 IUS-CN-26-045-OD / IS26-0248"
            />
          </div>
          <div>
            <div className="module-field-label">RDS / 配方测试编号</div>
            <Input
              disabled={!canEditProfile}
              value={draft.rds_test_no}
              onChange={(e) => patchDraft({ rds_test_no: e.target.value })}
              placeholder="如 4261113"
            />
          </div>
          <div>
            <div className="module-field-label">目标入组人数</div>
            <InputNumber
              style={{ width: '100%' }}
              min={0}
              max={10000}
              disabled={!canEditProfile}
              value={draft.target_enrolled ?? undefined}
              onChange={(v) =>
                patchDraft({ target_enrolled: typeof v === 'number' ? v : null })
              }
              placeholder="如 32"
            />
          </div>
          <div>
            <div className="module-field-label">目标完成人数</div>
            <InputNumber
              style={{ width: '100%' }}
              min={0}
              max={10000}
              disabled={!canEditProfile}
              value={draft.target_completed ?? undefined}
              onChange={(v) =>
                patchDraft({ target_completed: typeof v === 'number' ? v : null })
              }
              placeholder="如 30"
            />
          </div>
          <div>
            <div className="module-field-label">皮肤科评估医生</div>
            <Input
              disabled={!canEditProfile}
              value={draft.dermatologist_name}
              onChange={(e) => patchDraft({ dermatologist_name: e.target.value })}
              placeholder="用于皮肤科结论函"
            />
          </div>
          {isModuleEnabled('ocular_tolerance') && (
            <div>
              <div className="module-field-label">眼科评估医生</div>
              <Input
                disabled={!canEditProfile}
                value={draft.ophthalmologist_name}
                onChange={(e) => patchDraft({ ophthalmologist_name: e.target.value })}
                placeholder="用于眼科结论函"
              />
            </div>
          )}
          <div>
            <div className="module-field-label">申办方联系人</div>
            <Input
              disabled={!canEditProfile}
              value={draft.sponsor_contact}
              onChange={(e) => patchDraft({ sponsor_contact: e.target.value })}
              placeholder="申办方代表姓名"
            />
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          <div className="module-field-label">人群特征标签（可多选或自定义输入）</div>
          <Select
            mode="tags"
            style={{ width: '100%' }}
            disabled={!canEditProfile}
            value={draft.panel_features}
            onChange={(panel_features) => patchDraft({ panel_features })}
            placeholder="选择或输入受试者人群特征"
            options={(catalog?.panel_feature_presets || []).map((p) => ({
              label: p,
              value: p,
            }))}
          />
        </div>

        <div style={{ marginTop: 14 }}>
          <div className="module-field-label">预期配套交付物</div>
          <Checkbox.Group
            disabled={!canEditProfile}
            value={draft.deliverables}
            onChange={(vals) => patchDraft({ deliverables: vals as string[] })}
            options={(catalog?.deliverables || []).map((d) => ({
              value: d.key,
              label: d.label,
            }))}
          />
        </div>

        <div style={{ marginTop: 14 }}>
          <div className="module-field-label">研究配置备注</div>
          <Input.TextArea
            rows={2}
            disabled={!canEditProfile}
            value={draft.notes}
            onChange={(e) => patchDraft({ notes: e.target.value })}
            placeholder="可选：记录特殊入排要求、色号分配规则或申办方特殊交付约定"
          />
        </div>

        {canEditProfile && (
          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            {dirty && <Tag color="warning">有未保存更改</Tag>}
            <Button
              type="primary"
              icon={<SaveOutlined />}
              loading={savingProfile}
              onClick={() => void handleSaveProfile()}
            >
              保存研究配置与模块
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
