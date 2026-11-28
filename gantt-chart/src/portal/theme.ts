import type { ThemeConfig } from 'antd';

export const CLINICAL_COLORS = {
  primary: '#0D5C75',
  primaryHover: '#0A495E',
  primarySoft: '#EAF4F8',
  primaryBorder: '#B9DCE8',
  teal: '#0F8B8D',
  canvas: '#F4F7FA',
  surface: '#FFFFFF',
  surfaceSubtle: '#F8FAFC',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  ink: '#0F172A',
  body: '#334155',
  muted: '#64748B',
  subtle: '#94A3B8',
  success: '#0D8A6A',
  successSoft: '#E6F7F1',
  warning: '#C87A14',
  warningSoft: '#FEF5E6',
  danger: '#C93B3B',
  dangerSoft: '#FDEEEE',
  purple: '#5E43B3',
  purpleSoft: '#F3EFFD',
} as const;

export const clinicalTheme: ThemeConfig = {
  token: {
    colorPrimary: CLINICAL_COLORS.primary,
    colorInfo: CLINICAL_COLORS.primary,
    colorSuccess: CLINICAL_COLORS.success,
    colorWarning: CLINICAL_COLORS.warning,
    colorError: CLINICAL_COLORS.danger,
    colorBgLayout: CLINICAL_COLORS.canvas,
    colorBgContainer: CLINICAL_COLORS.surface,
    colorBorder: CLINICAL_COLORS.border,
    colorBorderSecondary: '#EDF2F7',
    colorText: CLINICAL_COLORS.ink,
    colorTextSecondary: CLINICAL_COLORS.body,
    colorTextTertiary: CLINICAL_COLORS.muted,
    borderRadius: 10,
    borderRadiusLG: 14,
    borderRadiusSM: 8,
    fontSize: 14,
    controlHeight: 36,
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    boxShadowSecondary:
      '0 8px 24px rgba(15, 23, 42, 0.08), 0 2px 6px rgba(15, 23, 42, 0.04)',
  },
  components: {
    Layout: {
      bodyBg: CLINICAL_COLORS.canvas,
      siderBg: CLINICAL_COLORS.surface,
      headerBg: 'rgba(255, 255, 255, 0.88)',
    },
    Card: {
      borderRadiusLG: 16,
      paddingLG: 20,
      headerFontSize: 15,
    },
    Button: {
      borderRadius: 9,
      fontWeight: 500,
      primaryShadow: '0 2px 6px rgba(13, 92, 117, 0.22)',
    },
    Input: {
      borderRadius: 9,
      activeShadow: '0 0 0 3px rgba(13, 92, 117, 0.12)',
    },
    Select: {
      borderRadius: 9,
    },
    Segmented: {
      trackBg: '#EDF2F7',
      itemSelectedBg: '#FFFFFF',
      itemSelectedColor: CLINICAL_COLORS.primary,
      borderRadius: 10,
    },
    Table: {
      headerBg: '#F8FAFC',
      headerColor: '#475569',
      rowHoverBg: '#F4F9FC',
      borderColor: '#EDF2F7',
      headerBorderRadius: 12,
    },
    Tabs: {
      inkBarColor: CLINICAL_COLORS.primary,
      itemActiveColor: CLINICAL_COLORS.primary,
      itemSelectedColor: CLINICAL_COLORS.primary,
      itemHoverColor: CLINICAL_COLORS.primaryHover,
    },
    Drawer: {
      paddingLG: 24,
    },
  },
};
