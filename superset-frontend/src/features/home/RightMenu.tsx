/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import {
  useState,
  useEffect,
  useRef,
  useCallback,
  FC,
  useMemo,
  ReactNode,
  Component,
  ErrorInfo,
} from 'react';
import rison from 'rison';
import { Global } from '@emotion/react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { useQueryParams, BooleanParam } from 'use-query-params';
import { isEmpty } from 'lodash-es';
import { t } from '@apache-superset/core/translation';
import {
  SupersetClient,
  getExtensionsRegistry,
  isFeatureEnabled,
  FeatureFlag,
  CACHE_KEY,
} from '@superset-ui/core';
import {
  styled,
  css,
  SupersetTheme,
  ThemeMode,
  useTheme,
} from '@apache-superset/core/theme';
import {
  Tag,
  Tooltip,
  Menu,
  Icons,
  Typography,
  TelemetryPixel,
} from '@superset-ui/core/components';
import type { ItemType, MenuItem } from '@superset-ui/core/components/Menu';
import {
  ensureAppRoot,
  stripAppRoot,
} from 'src/utils/navigationUtils';
import { useIsNarrowViewport } from 'src/hooks/useIsNarrowViewport';
import { isEmbedded } from 'src/dashboard/util/isEmbedded';
import { findPermission } from 'src/utils/findPermission';
import { isUserAdmin } from 'src/dashboard/util/permissionUtils';
import {
  MenuObjectProps,
  UserWithPermissionsAndRoles,
  MenuObjectChildProps,
} from 'src/types/bootstrapTypes';
import { RootState } from 'src/dashboard/types';
import DatabaseModal from 'src/features/databases/DatabaseModal';
import UploadDataModal from 'src/features/databases/UploadDataModel';
import { uploadUserPerms } from 'src/views/CRUD/utils';
import { useThemeContext } from 'src/theme/ThemeProvider';
import { useThemeMenuItems } from 'src/hooks/useThemeMenuItems';
import ViewListExtension from 'src/components/ViewListExtension';
import { ViewLocations } from 'src/core/viewLocations';
import { useLanguageMenuItems } from './LanguagePicker';
import { useHscNavContext } from './PortalSidebar';
import {
  ExtensionConfigs,
  GlobalMenuDataOptions,
  RightMenuProps,
} from './types';
import { asIcon, NAVBAR_MENU_POPUP_OFFSET } from './commonMenuData';
import { clearSavedDashboardFilters } from 'src/dashboard/util/dashboardFilterPersistence';

// Every topbar popover wrapper is exactly as tall as the 64px navbar so a
// popover's `top: calc(100% + 4px)` always lands 4px under the navbar's bottom
// edge (never overlapping the navy bar), identical to the Portal topbar.
const AvatarWrap = styled.div`
  position: relative;
  flex: 0 0 auto;
  margin-left: 8px;
  height: 64px;
  display: flex;
  align-items: center;
`;

const BellWrap = styled.div`
  position: relative;
  flex: 0 0 auto;
  margin-right: 4px;
  height: 64px;
  display: flex;
  align-items: center;
`;

const BellButton = styled.button`
  position: relative;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  transition: background 0.16s ease;

  &:hover {
    background: rgba(255, 255, 255, 0.14);
  }
  &:focus-visible {
    outline: 2px solid #ffffff;
    outline-offset: 2px;
  }
`;

const BellBadge = styled.span`
  position: absolute;
  top: -3px;
  right: -3px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: #e03131;
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  line-height: 16px;
  text-align: center;
`;

const BellPopover = styled.div<{ $open: boolean; $isDark: boolean }>`
  ${({ $open, $isDark, theme }) => css`
    position: absolute;
    right: 0;
    top: calc(100% + 4px);
    width: min(340px, calc(100vw - 28px));
    box-sizing: border-box;
    background: ${theme.colorBgElevated};
    border: 1px solid ${theme.colorBorderSecondary};
    border-radius: 14px;
    box-shadow: ${$isDark
      ? '0 16px 40px rgba(0, 0, 0, 0.55)'
      : '0 14px 36px rgba(15, 23, 42, 0.16)'};
    padding: 8px;
    z-index: 1050;
    color: ${theme.colorText};
    opacity: ${$open ? 1 : 0};
    transform: translateY(${$open ? '0' : '-10px'})
      scale(${$open ? 1 : 0.96});
    visibility: ${$open ? 'visible' : 'hidden'};
    pointer-events: ${$open ? 'auto' : 'none'};
    transform-origin: top right;
    will-change: transform, opacity;
    transition:
      opacity 0.22s cubic-bezier(0.16, 1, 0.3, 1),
      transform 0.28s cubic-bezier(0.16, 1, 0.3, 1),
      visibility 0.28s;

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  `}
`;

const BellHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px 8px;
  font-size: 13px;
  font-weight: 700;
`;

const BellHeadCount = styled.span<{ $isDark: boolean }>`
  font-size: 11px;
  font-weight: 700;
  color: ${({ theme }) => theme.colorTextSecondary};
  background: ${({ theme }) => theme.colorFillTertiary};
  border-radius: 10px;
  padding: 1px 8px;
`;

const BellList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: min(320px, 55vh);
  overflow-y: auto;
`;

const BellItemLink = styled.a<{ $isDark: boolean }>`
  ${({ theme }) => css`
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 10px;
    border-radius: 8px;
    color: ${theme.colorText};
    text-decoration: none;
    font-size: 13px;
    font-weight: 600;

    &:hover,
    &:focus-visible {
      background: ${theme.colorFillTertiary};
      color: ${theme.colorText};
    }
  `}
`;

const BellItemName = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const BellItemMeta = styled.span<{ $isDark: boolean }>`
  flex: 0 0 auto;
  font-size: 11px;
  font-weight: 500;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

const BellEmpty = styled.p<{ $isDark: boolean }>`
  margin: 0;
  padding: 6px 10px 10px;
  font-size: 12px;
  color: ${({ theme }) => theme.colorTextSecondary};
`;

const BellFooter = styled.a<{ $isDark: boolean }>`
  ${({ theme }) => css`
    display: block;
    margin-top: 4px;
    padding: 8px 10px 4px;
    border-top: 1px solid ${theme.colorBorderSecondary};
    font-size: 12px;
    font-weight: 600;
    color: ${theme.colorTextSecondary};
    text-decoration: none;

    &:hover {
      color: ${theme.colorText};
    }
  `}
`;

const AvatarPill = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.14);
  border-radius: 12px;
  padding: 5px 10px 5px 5px;
  color: #ffffff;
  font-family: inherit;
  line-height: 1.2;
  cursor: pointer;
  transition:
    background 0.18s ease,
    transform 0.14s cubic-bezier(0.16, 1, 0.3, 1);

  &:hover {
    background: rgba(255, 255, 255, 0.22);
  }
  &:active {
    transform: scale(0.97);
  }
  &:focus-visible {
    outline: 2px solid #ffffff;
    outline-offset: 2px;
  }

  @media (max-width: 560px) {
    padding: 5px;
  }
`;

const AvatarCircle = styled.span`
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: ${({ theme }) => `var(--hsc-avatar-bg, ${theme.colorPrimary})`};
  color: #ffffff;
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  overflow: hidden;
`;

const AvatarText = styled.span`
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  gap: 1px;

  @media (max-width: 560px) {
    display: none;
  }
`;

const AvatarName = styled.span`
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  text-align: left;
  color: #ffffff;
`;

const AvatarRole = styled.span`
  font-size: 11px;
  font-weight: 500;
  text-align: left;
  color: rgba(255, 255, 255, 0.68);
`;

const AvatarCaret = styled.span<{ $open: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.78);
  transform: rotate(${({ $open }) => ($open ? '180deg' : '0deg')});
  transition: transform 0.26s cubic-bezier(0.16, 1, 0.3, 1);

  @media (max-width: 560px) {
    display: none;
  }
`;

const AvatarPopover = styled.div<{ $open: boolean; $isDark: boolean }>`
  ${({ $open, $isDark, theme }) => css`
    position: absolute;
    right: 0;
    top: calc(100% + 4px);
    width: 260px;
    box-sizing: border-box;
    background: ${theme.colorBgElevated};
    border: 1px solid ${theme.colorBorderSecondary};
    border-radius: 14px;
    box-shadow: ${$isDark
      ? '0 16px 40px rgba(0, 0, 0, 0.55)'
      : '0 14px 36px rgba(15, 23, 42, 0.16)'};
    padding: 8px;
    z-index: 1050;
    color: ${theme.colorText};
    opacity: ${$open ? 1 : 0};
    transform: translateY(${$open ? '0' : '-10px'})
      scale(${$open ? 1 : 0.96});
    visibility: ${$open ? 'visible' : 'hidden'};
    pointer-events: ${$open ? 'auto' : 'none'};
    transform-origin: top right;
    will-change: transform, opacity;
    transition:
      opacity 0.22s cubic-bezier(0.16, 1, 0.3, 1),
      transform 0.28s cubic-bezier(0.16, 1, 0.3, 1),
      visibility 0.28s;

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  `}
`;

const ThemeBlock = styled.div`
  padding: 4px 4px 8px;
`;

const ThemeSectionTitle = styled.div<{ $isDark: boolean }>`
  font-size: 11px;
  font-weight: 700;
  color: ${({ theme }) => theme.colorTextSecondary};
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 2px 6px 6px;
`;

const ThemeSeg = styled.div<{ $isDark: boolean }>`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: ${({ theme }) => theme.colorFillTertiary};
  border: 1px solid ${({ theme }) => theme.colorBorderSecondary};
`;

const ThemeOpt = styled.button<{ $active: boolean; $isDark: boolean }>`
  ${({ $active, $isDark, theme }) => css`
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 6px 4px;
    border-radius: 7px;
    border: none;
    background: ${$active ? theme.colorBgElevated : 'transparent'};
    color: ${$active ? theme.colorText : theme.colorTextSecondary};
    box-shadow: ${$active
      ? $isDark
        ? '0 1px 4px rgba(0, 0, 0, 0.4)'
        : '0 1px 3px rgba(15, 23, 42, 0.12)'
      : 'none'};
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition:
      background 0.16s ease,
      color 0.16s ease,
      box-shadow 0.16s ease;

    &:hover {
      color: ${theme.colorText};
    }
  `}
`;

const AvatarMenuButton = styled.button<{ $isDark: boolean }>`
  ${({ theme }) => css`
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    box-sizing: border-box;
    text-align: left;
    padding: 9px 10px;
    border-radius: 9px;
    border: none;
    background: transparent;
    font-family: inherit;
    font-size: 13px;
    font-weight: 600;
    color: ${theme.colorText};
    cursor: pointer;
    transition:
      background 0.15s ease,
      color 0.15s ease;

    &:hover,
    &:focus-visible {
      background: ${theme.colorFillTertiary};
      outline: none;
    }
  `}
`;

const AvatarMenuLabel = styled.span`
  flex: 1 1 auto;
  text-align: left;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const LangChevron = styled.span<{ $open: boolean; $isDark: boolean }>`
  display: inline-flex;
  align-items: center;
  color: ${({ theme }) => theme.colorTextSecondary};
  transform: rotate(${({ $open }) => ($open ? '180deg' : '0deg')});
  transition: transform 0.26s cubic-bezier(0.16, 1, 0.3, 1);
`;

const LangPanel = styled.div<{ $open: boolean }>`
  display: grid;
  grid-template-rows: ${({ $open }) => ($open ? '1fr' : '0fr')};
  transition: grid-template-rows 0.28s cubic-bezier(0.16, 1, 0.3, 1);

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const LangPanelInner = styled.div`
  overflow: hidden;
`;

const LangList = styled.div`
  max-height: 190px;
  overflow-y: auto;
  padding: 4px 2px 2px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  overscroll-behavior: contain;
`;

const LangOption = styled.a<{
  $active: boolean;
  $isDark: boolean;
  $accent: string;
}>`
  ${({ $active, $accent, theme }) => css`
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    box-sizing: border-box;
    padding: 7px 10px;
    border-radius: 8px;
    font-size: 12.5px;
    font-weight: ${$active ? 700 : 500};
    color: ${$active ? `var(--hsc-accent, ${$accent})` : theme.colorText};
    background: ${$active ? theme.colorFillTertiary : 'transparent'};
    text-decoration: none;
    transition:
      background 0.14s ease,
      color 0.14s ease;

    &:hover {
      background: ${theme.colorFillTertiary};
      color: ${$active ? `var(--hsc-accent, ${$accent})` : theme.colorText};
    }
  `}
`;

const LangCheckSpacer = styled.span`
  display: inline-block;
  width: 13px;
  flex: 0 0 13px;
`;

const AvatarMenuSep = styled.div<{ $isDark: boolean }>`
  height: 1px;
  background: ${({ theme }) => theme.colorBorderSecondary};
  margin: 6px 4px;
`;

const AvatarMenuLink = styled.a<{ $isDark: boolean; $danger?: boolean }>`
  ${({ $danger, theme }) => css`
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    box-sizing: border-box;
    text-align: left;
    padding: 9px 10px;
    border-radius: 9px;
    font-family: inherit;
    font-size: 13px;
    font-weight: 600;
    color: ${theme.colorText};
    text-decoration: none;
    cursor: pointer;
    transition:
      background 0.15s ease,
      color 0.15s ease;

    &:hover,
    &:focus-visible {
      background: ${$danger ? theme.colorErrorBg : theme.colorFillTertiary};
      color: ${$danger ? theme.colorError : theme.colorText};
      outline: none;
    }
  `}
`;

const extensionsRegistry = getExtensionsRegistry();

const StyledDiv = styled.div<{ align: string }>`
  display: flex;
  height: 100%;
  flex-direction: row;
  justify-content: ${({ align }) => align};
  align-items: center;
`;

const StyledMenuItemWithIcon = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
`;

const StyledAnchor = styled.a`
  padding-right: ${({ theme }) => theme.sizeUnit}px;
  padding-left: ${({ theme }) => theme.sizeUnit}px;
  color: rgba(255, 255, 255, 0.9);

  &:hover {
    color: #ffffff;
  }
`;

const StyledMenuItem = styled.div<{ disabled?: boolean }>`
  ${({ theme, disabled }) => css`
    &&:hover {
      color: ${!disabled && theme.colorPrimary};
      cursor: ${!disabled ? 'pointer' : 'not-allowed'};
    }
    ${
      disabled &&
      css`
        color: ${theme.colorTextDisabled};
      `
    }
  `}
`;

const RightMenu = ({
  align,
  settings,
  navbarRight,
  isFrontendRoute,
  environmentTag,
  menu,
  setQuery,
}: RightMenuProps & {
  setQuery: ({
    databaseAdded,
    datasetAdded,
  }: {
    databaseAdded?: boolean;
    datasetAdded?: boolean;
  }) => void;
}) => {
  const theme = useTheme();
  const isMobile = useIsNarrowViewport(767);
  const nav = useHscNavContext();
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);

  useEffect(() => {
    setAvatarImgFailed(false);
  }, [nav.avatar_url]);
  const user = useSelector<any, UserWithPermissionsAndRoles>(
    state => state.user,
  );
  const dashboardId = useSelector<RootState, number | undefined>(
    state => state.dashboardInfo?.id,
  );
  const userValues = user || {};
  const { roles } = userValues;
  const {
    CSV_EXTENSIONS,
    COLUMNAR_EXTENSIONS,
    EXCEL_EXTENSIONS,
    ALLOWED_EXTENSIONS,
    HAS_GSHEETS_INSTALLED,
    SCARF_ANALYTICS,
  } = useSelector<any, ExtensionConfigs>(state => state.common.conf);
  const [showDatabaseModal, setShowDatabaseModal] = useState<boolean>(false);
  const [showCSVUploadModal, setShowCSVUploadModal] = useState<boolean>(false);
  const [showExcelUploadModal, setShowExcelUploadModal] =
    useState<boolean>(false);
  const [showColumnarUploadModal, setShowColumnarUploadModal] =
    useState<boolean>(false);
  const [engine, setEngine] = useState<string>('');
  const canSql = findPermission('can_sqllab', 'Superset', roles);
  const canDashboard = findPermission('can_write', 'Dashboard', roles);
  const canChart = findPermission('can_write', 'Chart', roles);
  const canDatabase = findPermission('can_write', 'Database', roles);
  const canDataset = findPermission('can_write', 'Dataset', roles);

  const { canUploadData, canUploadCSV, canUploadColumnar, canUploadExcel } =
    uploadUserPerms(
      roles,
      CSV_EXTENSIONS,
      COLUMNAR_EXTENSIONS,
      EXCEL_EXTENSIONS,
      ALLOWED_EXTENSIONS,
    );

  const showActionDropdown = canSql || canChart || canDashboard;
  const [allowUploads, setAllowUploads] = useState<boolean>(false);
  const [nonExamplesDBConnected, setNonExamplesDBConnected] =
    useState<boolean>(false);
  const isAdmin = isUserAdmin(user);
  const showUploads = allowUploads || isAdmin;
  const {
    setThemeMode,
    themeMode,
    clearLocalOverrides,
    hasDevOverride,
    canSetMode,
    canDetectOSPreference,
  } = useThemeContext();
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [guestOpen, setGuestOpen] = useState(false);
  const [openKeys, setOpenKeys] = useState<string[]>([]);
  const guestWrapRef = useRef<HTMLDivElement>(null);
  const [langOpen, setLangOpen] = useState(false);
  const [osPrefersDark, setOsPrefersDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );
  const avatarWrapRef = useRef<HTMLDivElement>(null);
  const bellWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setOsPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        avatarWrapRef.current &&
        !avatarWrapRef.current.contains(e.target as Node)
      ) {
        setAvatarOpen(false);
      }
      if (
        bellWrapRef.current &&
        !bellWrapRef.current.contains(e.target as Node)
      ) {
        setBellOpen(false);
      }
      if (
        guestWrapRef.current &&
        !guestWrapRef.current.contains(e.target as Node)
      ) {
        setGuestOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAvatarOpen(false);
        setBellOpen(false);
        setGuestOpen(false);
        setOpenKeys([]);
      }
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const isDarkTheme =
    themeMode === ThemeMode.DARK ||
    (themeMode === ThemeMode.SYSTEM && osPrefersDark);

  const clearHscNavCache = () => {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const k = window.sessionStorage.key(i);
        if (k && k.startsWith('hsc_nav_ctx:')) {
          toRemove.push(k);
        }
      }
      toRemove.forEach(k => window.sessionStorage.removeItem(k));
    } catch {
      /* ignore sessionStorage errors */
    }
  };

  const handleHscThemeSelect = useCallback(
    (mode: ThemeMode) => {
      setThemeMode(mode);
      clearHscNavCache();
      const apiMode =
        mode === ThemeMode.DEFAULT
          ? 'light'
          : mode === ThemeMode.DARK
            ? 'dark'
            : 'system';
      SupersetClient.post({
        endpoint: '/hsc/set-theme',
        jsonPayload: { theme_mode: apiMode },
      }).catch(() => {
        /* best-effort sync with portal prefs */
      });
    },
    [setThemeMode],
  );
  const dropdownItems: MenuObjectProps[] = [
    {
      label: t('Data'),
      icon: <Icons.DatabaseOutlined data-test={`menu-item-${t('Data')}`} />,
      childs: [
        {
          label: t('Connect database'),
          name: GlobalMenuDataOptions.DbConnection,
          perm: canDatabase && !nonExamplesDBConnected,
        },
        {
          label: t('Create dataset'),
          name: GlobalMenuDataOptions.DatasetCreation,
          url: '/dataset/add/',
          perm: canDataset && nonExamplesDBConnected,
        },
        {
          label: t('Connect Google Sheet'),
          name: GlobalMenuDataOptions.GoogleSheets,
          perm: canDatabase && HAS_GSHEETS_INSTALLED,
        },
        {
          label: t('Upload CSV to database'),
          name: GlobalMenuDataOptions.CSVUpload,
          perm: canUploadCSV && showUploads,
          disable: isAdmin && !allowUploads,
        },
        {
          label: t('Upload Excel to database'),
          name: GlobalMenuDataOptions.ExcelUpload,
          perm: canUploadExcel && showUploads,
          disable: isAdmin && !allowUploads,
        },
        {
          label: t('Upload Columnar file to database'),
          name: GlobalMenuDataOptions.ColumnarUpload,
          perm: canUploadColumnar && showUploads,
          disable: isAdmin && !allowUploads,
        },
      ],
    },
    {
      label: t('SQL query'),
      // Keep the URL relative so isFrontendRoute() matches and Link navigates
      // via React Router; the <Typography.Link> fallback applies ensureAppRoot
      // exactly once for non-frontend routes.
      url: '/sqllab?new=true',
      icon: <Icons.SearchOutlined data-test={`menu-item-${t('SQL query')}`} />,
      perm: 'can_sqllab',
      view: 'Superset',
    },
    {
      label: t('Chart'),
      url: Number.isInteger(dashboardId)
        ? `/chart/add?dashboard_id=${dashboardId}`
        : '/chart/add',
      icon: <Icons.BarChartOutlined data-test={`menu-item-${t('Chart')}`} />,
      perm: 'can_write',
      view: 'Chart',
    },
    {
      label: t('Dashboard'),
      url: '/dashboard/new/',
      icon: (
        <Icons.DashboardOutlined data-test={`menu-item-${t('Dashboard')}`} />
      ),
      perm: 'can_write',
      view: 'Dashboard',
    },
  ];

  const checkAllowUploads = () => {
    const payload = {
      filters: [
        { col: 'allow_file_upload', opr: 'upload_is_enabled', value: true },
      ],
    };
    SupersetClient.get({
      endpoint: `/api/v1/database/?q=${rison.encode(payload)}`,
    }).then(({ json }: Record<string, any>) => {
      // There might be some existing Gsheets and Clickhouse DBs
      // with allow_file_upload set as True which is not possible from now on
      const allowedDatabasesWithFileUpload =
        json?.result?.filter(
          (database: any) => database?.engine_information?.supports_file_upload,
        ) || [];
      setAllowUploads(allowedDatabasesWithFileUpload?.length >= 1);
    });
  };

  const existsNonExamplesDatabases = () => {
    const payload = {
      filters: [{ col: 'database_name', opr: 'neq', value: 'examples' }],
    };
    SupersetClient.get({
      endpoint: `/api/v1/database/?q=${rison.encode(payload)}`,
    }).then(({ json }: Record<string, any>) => {
      setNonExamplesDBConnected(json.count >= 1);
    });
  };

  useEffect(() => {
    if (canUploadData) {
      checkAllowUploads();
    }
  }, [canUploadData]);

  useEffect(() => {
    if (canDatabase || canDataset) {
      existsNonExamplesDatabases();
    }
  }, [canDatabase, canDataset]);

  const handleMenuSelection = (itemChose: any) => {
    if (itemChose.key === GlobalMenuDataOptions.DbConnection) {
      setShowDatabaseModal(true);
    } else if (itemChose.key === GlobalMenuDataOptions.GoogleSheets) {
      setShowDatabaseModal(true);
      setEngine('Google Sheets');
    } else if (itemChose.key === GlobalMenuDataOptions.CSVUpload) {
      setShowCSVUploadModal(true);
    } else if (itemChose.key === GlobalMenuDataOptions.ExcelUpload) {
      setShowExcelUploadModal(true);
    } else if (itemChose.key === GlobalMenuDataOptions.ColumnarUpload) {
      setShowColumnarUploadModal(true);
    }
  };

  const handleOnHideModal = () => {
    setEngine('');
    setShowDatabaseModal(false);
  };

  const tooltipText = t(
    "Enable 'Allow file uploads to database' in any database's settings",
  );

  const buildMenuItem = (item: MenuObjectChildProps): MenuItem => ({
    key: item.name || item.label,
    label: item.disable ? (
      <StyledMenuItem disabled>
        <Tooltip placement="top" title={tooltipText}>
          {item.label}
        </Tooltip>
      </StyledMenuItem>
    ) : item.url ? (
      <Typography.Link href={ensureAppRoot(item.url)}>
        {item.label}
      </Typography.Link>
    ) : (
      item.label
    ),
    disabled: item.disable,
  });

  const onMenuOpen = (openKeys: string[]) => {
    // We should query the API only if opening Data submenus
    // because the rest don't need this information. Not using
    // "Data" directly since we might change the label later on?
    if (
      openKeys.length > 1 &&
      !isEmpty(
        openKeys?.filter((key: string) =>
          key.includes(`sub2_${dropdownItems?.[0]?.label}`),
        ),
      )
    ) {
      if (canUploadData) checkAllowUploads();
      if (canDatabase || canDataset) existsNonExamplesDatabases();
    }
    return null;
  };
  const RightMenuExtension = extensionsRegistry.get('navbar.right');
  const RightMenuItemIconExtension = extensionsRegistry.get(
    'navbar.right-menu.item.icon',
  );

  const handleDatabaseAdd = () => setQuery({ databaseAdded: true });

  const handleLogout = () => {
    try {
      window.localStorage.removeItem('redux');
      window.sessionStorage.removeItem('login_attempted');
      // Saved dashboard filter selections can be business-sensitive, so they
      // must not stay behind for the next person using this browser. Startup
      // also clears them (see preamble.ts) for logouts that skip this handler.
      clearSavedDashboardFilters();
      // Purge the namespaced Cache API store so cached GET responses are not
      // retained on the device after the session ends. Best-effort: the
      // returned promise is not awaited since logout navigates away.
      if (typeof caches !== 'undefined') {
        caches.delete(CACHE_KEY).catch(() => {
          /* best-effort: ignore cache deletion failures */
        });
      }
    } catch (error) {
      console.warn('Failed to clear storage on logout:', error);
    }
  };

  // Use the theme menu hook
  const themeMenuItem = useThemeMenuItems({
    setThemeMode,
    themeMode,
    hasLocalOverride: hasDevOverride(),
    onClearLocalSettings: clearLocalOverrides,
    allowOSPreference: canDetectOSPreference(),
  });

  const languageMenuItem = useLanguageMenuItems({
    locale: navbarRight.locale || 'en',
    languages: navbarRight.languages || {},
  });

  // Build main menu items
  const menuItems = useMemo(() => {
    // Build menu items for the new dropdown
    const buildNewDropdownItems = (): MenuItem[] => {
      const items: MenuItem[] = [];

      dropdownItems?.forEach(menu => {
        const canShowChild = menu.childs?.some(
          item => typeof item === 'object' && !!item.perm,
        );

        if (menu.childs) {
          if (canShowChild) {
            const childItems: MenuItem[] = [];
            menu.childs.forEach((item, idx) => {
              if (typeof item !== 'string' && item.name && item.perm) {
                if (idx === 3) {
                  childItems.push({ type: 'divider', key: `divider-${idx}` });
                }
                childItems.push(buildMenuItem(item));
              }
            });

            items.push({
              key: `sub2_${menu.label}`,
              label: menu.label,
              icon: menu.icon,
              children: childItems,
              popupOffset: NAVBAR_MENU_POPUP_OFFSET,
            });
          } else if (menu.url) {
            if (
              findPermission(menu.perm as string, menu.view as string, roles)
            ) {
              items.push({
                key: menu.label,
                label: isFrontendRoute(menu.url) ? (
                  <Link to={stripAppRoot(menu.url || '')}>{menu.label}</Link>
                ) : (
                  <Typography.Link href={ensureAppRoot(menu.url || '')}>
                    {menu.label}
                  </Typography.Link>
                ),
                icon: menu.icon,
              });
            }
          }
        } else if (
          findPermission(menu.perm as string, menu.view as string, roles)
        ) {
          items.push({
            key: menu.label,
            label: isFrontendRoute(menu.url) ? (
              <Link to={stripAppRoot(menu.url || '')}>{menu.label}</Link>
            ) : (
              <Typography.Link href={ensureAppRoot(menu.url || '')}>
                {menu.label}
              </Typography.Link>
            ),
            icon: menu.icon,
          });
        }
      });

      return items;
    };

    // Build system menu items (Data/Security/Manage/About; omit Users/Roles/Action Log already in Administration sidebar
    // and raw /theme/list JSON editor so admins use Portal Settings -> Appearance as the single theme control).
    const isSidebarAdminRoute = (url?: string) => {
      if (!url) return false;
      const clean = stripAppRoot(url).replace(/\/+$/, '');
      if (clean.startsWith('/theme/list')) {
        return true;
      }
      if (!nav.is_admin) return false;
      return (
        clean.startsWith('/users') ||
        clean.startsWith('/roles') ||
        clean.startsWith('/actionlog')
      );
    };

    const buildSystemMenuItems = (): MenuItem[] => {
      const items: MenuItem[] = [];

      settings?.forEach((section, index) => {
        const sectionItems: MenuItem[] = [];

        section.childs?.forEach(child => {
          if (typeof child !== 'string') {
            if (isSidebarAdminRoute(child.url)) {
              return;
            }
            const menuItemDisplay = RightMenuItemIconExtension ? (
              <StyledMenuItemWithIcon>
                {child.label}
                <RightMenuItemIconExtension menuChild={child} />
              </StyledMenuItemWithIcon>
            ) : (
              child.label
            );

            sectionItems.push({
              // `name` where there is one, because an extension-contributed
              // entry carries a unique one and its label is the author's to
              // choose: a page labelled like a host entry would otherwise
              // give two children the same key.
              key: child.name ?? child.label,
              icon: asIcon(child.icon),
              // An item that runs a command has a handler and no address.
              // Without this branch it rendered as `href=""`, which reloads
              // the dropdown's own page and never runs the command. This
              // menu is built here and not by `Menu.tsx`'s `buildMenuItem`,
              // so the branch has to exist in both places.
              ...(child.onClick && !child.url
                ? { label: menuItemDisplay, onClick: child.onClick }
                : {
                    label: isFrontendRoute(child.url) ? (
                      <Link to={stripAppRoot(child.url || '')}>
                        {menuItemDisplay}
                      </Link>
                    ) : (
                      <Typography.Link
                        href={child.url || ''}
                        css={css`
                          display: flex;
                          align-items: center;
                          line-height: ${theme.sizeUnit * 10}px;
                        `}
                      >
                        {menuItemDisplay}
                      </Typography.Link>
                    ),
                  }),
            });
          }
        });

        if (sectionItems.length > 0) {
          items.push({
            type: 'group',
            label: section.label,
            // `name` where there is one, for the same reason as the children
            // above: the trailing group that holds contributed items naming no
            // section carries no label, so it needs a key of its own.
            key: section.name ?? section.label,
            children: sectionItems,
          });
          if (index < settings.length - 1) {
            items.push({ type: 'divider', key: `divider_${index}` });
          }
        }
      });

      if (navbarRight.version_string || navbarRight.version_sha) {
        if (items.length > 0) {
          items.push({ type: 'divider', key: 'version-info-divider' });
        }

        const aboutItem: ItemType = {
          type: 'group',
          label: t('About'),
          key: 'about-section',
          children: [
            {
              key: 'about-info',
              style: { height: 'auto', minHeight: 'auto' },
              label: (
                <div
                  css={(themeArg: SupersetTheme) => css`
                    font-size: ${themeArg.fontSizeSM}px;
                    color: ${themeArg.colorTextSecondary || themeArg.colorText};
                    white-space: pre-wrap;
                    padding: ${themeArg.sizeUnit}px ${themeArg.sizeUnit * 2}px;
                  `}
                >
                  {[
                    navbarRight.show_watermark &&
                      t('RYOBI LAO BI Portal'),
                    'Powered by Apache Superset x Ryobilao',
                    navbarRight.tableau_version &&
                      `Tableau ${navbarRight.tableau_version}`,
                    navbarRight.version_string &&
                      `${t('Version')}: ${navbarRight.version_string}`,
                    navbarRight.version_sha &&
                      `${t('SHA')}: ${navbarRight.version_sha}`,
                    navbarRight.build_number &&
                      `${t('Build')}: ${navbarRight.build_number}`,
                  ]
                    .filter(Boolean)
                    .join('\n')}
                </div>
              ),
            },
          ],
        };
        items.push(aboutItem);
      }
      return items;
    };

    const items: MenuItem[] = [];

    if (RightMenuExtension) {
      items.push({
        key: 'extension',
        label: <RightMenuExtension />,
      });
    }

    if (!isMobile && !navbarRight.user_is_anonymous && showActionDropdown) {
      items.push({
        key: 'new-dropdown',
        label: <Icons.PlusOutlined data-test="new-dropdown-icon" />,
        className: 'submenu-with-caret',
        children: buildNewDropdownItems(),
        popupOffset: NAVBAR_MENU_POPUP_OFFSET,
      });
    }

    const systemItems = buildSystemMenuItems();
    if (
      !isMobile &&
      !navbarRight.user_is_anonymous &&
      nav.role_tier !== 'viewer' &&
      systemItems.length > 0
    ) {
      items.push({
        key: 'settings',
        label: nav.labels.system_menu || t('System'),
        icon: <Icons.DownOutlined iconSize="xs" />,
        children: systemItems,
        className: 'submenu-with-caret',
        popupOffset: NAVBAR_MENU_POPUP_OFFSET,
      });
    }

    // Anonymous visitors get the unified Theme/Language popover rendered below
    // (same look as the signed-in Avatar menu) instead of AntD submenus.
    return items;
  }, [
    RightMenuExtension,
    navbarRight,
    showActionDropdown,
    canSetMode,
    theme.colorPrimary,
    themeMenuItem,
    languageMenuItem,
    dropdownItems,
    roles,
    settings,
    RightMenuItemIconExtension,
    buildMenuItem,
    isMobile,
    nav.is_admin,
    nav.role_tier,
    nav.labels.system_menu,
  ]);

  return (
    <StyledDiv align={align}>
      <ViewListExtension viewId={ViewLocations.navbar.right} />
      {canDatabase && (
        <DatabaseModal
          onHide={handleOnHideModal}
          show={showDatabaseModal}
          dbEngine={engine}
          onDatabaseAdd={handleDatabaseAdd}
        />
      )}
      {canUploadCSV && (
        <UploadDataModal
          onHide={() => setShowCSVUploadModal(false)}
          show={showCSVUploadModal}
          allowedExtensions={CSV_EXTENSIONS}
          type="csv"
        />
      )}
      {canUploadExcel && (
        <UploadDataModal
          onHide={() => setShowExcelUploadModal(false)}
          show={showExcelUploadModal}
          allowedExtensions={EXCEL_EXTENSIONS}
          type="excel"
        />
      )}
      {canUploadColumnar && (
        <UploadDataModal
          onHide={() => setShowColumnarUploadModal(false)}
          show={showColumnarUploadModal}
          allowedExtensions={COLUMNAR_EXTENSIONS}
          type="columnar"
        />
      )}
      {environmentTag?.text &&
        (() => {
          // Map color values to Ant Design semantic colors
          const validAntDesignColors = [
            'error',
            'warning',
            'success',
            'processing',
            'default',
          ];

          const tagColor = validAntDesignColors.includes(environmentTag.color)
            ? environmentTag.color
            : 'default';

          return (
            <Tag
              color={tagColor}
              css={css`
                border-radius: ${theme.sizeUnit * 125}px;
              `}
            >
              {environmentTag.text}
            </Tag>
          );
        })()}
      <Menu
        css={css`
          display: flex;
          flex-direction: row;
          align-items: center;
          height: 64px;
          line-height: 64px;
          background: transparent;
          border-bottom: none !important;

          > .ant-menu-item,
          > .ant-menu-submenu > .ant-menu-submenu-title,
          > .ant-menu-submenu > .ant-menu-submenu-title .ant-menu-title-content,
          > .ant-menu-submenu > .ant-menu-submenu-title .anticon {
            color: rgba(255, 255, 255, 0.9);
          }

          /* Remove the underline from menu items */
          .ant-menu-item:after,
          .ant-menu-submenu:after {
            content: none !important;
          }

          .hsc-avatar-submenu {
            padding: 0 0 0 6px !important;
            height: 100%;
            display: flex;
            align-items: center;
            .ant-menu-submenu-title {
              padding: 0 !important;
              display: flex;
              align-items: center;
              height: auto;
              line-height: normal;
            }
          }

          .submenu-with-caret {
            height: 64px;
            padding: 0;
            .ant-menu-submenu-title {
              align-items: center;
              display: flex;
              gap: ${theme.sizeUnit * 2}px;
              flex-direction: row-reverse;
              height: 64px;
            }
            [data-icon='down'] {
              color: rgba(255, 255, 255, 0.72);
              font-size: ${theme.sizeXS}px;
            }
            &.ant-menu-submenu::after {
              inset-inline: ${theme.sizeUnit}px;
            }
            &.ant-menu-submenu:hover,
            &.ant-menu-submenu-active,
            &.ant-menu-submenu-open {
              .ant-menu-title-content,
              .anticon {
                color: #ffffff;
              }
            }
          }
        `}
        selectable={false}
        mode="horizontal"
        triggerSubMenuAction="click"
        openKeys={openKeys}
        onClick={handleMenuSelection}
        onOpenChange={(keys: string[]) => {
          onMenuOpen(keys);
          setOpenKeys(keys);
          if (keys.length > 0) {
            setBellOpen(false);
            setAvatarOpen(false);
            setGuestOpen(false);
          }
        }}
        disabledOverflow
        items={menuItems}
      />
      <Global
        styles={css`
          .ant-menu-submenu-popup > .ant-menu {
            border-radius: 14px;
            background: ${theme.colorBgElevated};
            border: 1px solid ${theme.colorBorderSecondary};
            padding: 8px;
            box-shadow: ${isDarkTheme
              ? '0 16px 40px rgba(0, 0, 0, 0.55)'
              : '0 14px 36px rgba(15, 23, 42, 0.16)'};
          }
        `}
      />
      {navbarRight.user_is_anonymous && (
        <BellWrap ref={guestWrapRef}>
          <BellButton
            type="button"
            id="hsc-superset-guest-btn"
            aria-expanded={guestOpen}
            aria-controls="hsc-superset-guest-menu"
            aria-label={t('Theme and language')}
            onClick={e => {
              e.stopPropagation();
              setOpenKeys([]);
              setBellOpen(false);
              setAvatarOpen(false);
              setGuestOpen(prev => !prev);
            }}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="17"
              height="17"
              fill="currentColor"
            >
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.93 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.81 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.987 7.987 0 0 1 5.07 16zm2.95-8H5.07a7.987 7.987 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.02 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z" />
            </svg>
          </BellButton>
          <AvatarPopover
            id="hsc-superset-guest-menu"
            $open={guestOpen}
            $isDark={isDarkTheme}
            role="menu"
            aria-hidden={!guestOpen}
          >
            {canSetMode() && (
              <ThemeBlock>
                <ThemeSectionTitle $isDark={isDarkTheme}>
                  {nav.labels.theme || t('Theme')}
                </ThemeSectionTitle>
                <ThemeSeg $isDark={isDarkTheme} role="group">
                  <ThemeOpt
                    type="button"
                    $active={themeMode === ThemeMode.DEFAULT}
                    $isDark={isDarkTheme}
                    onClick={() => setThemeMode(ThemeMode.DEFAULT)}
                  >
                    <Icons.SunOutlined iconSize="s" />
                    <span>{nav.labels.light || t('Light')}</span>
                  </ThemeOpt>
                  <ThemeOpt
                    type="button"
                    $active={themeMode === ThemeMode.DARK}
                    $isDark={isDarkTheme}
                    onClick={() => setThemeMode(ThemeMode.DARK)}
                  >
                    <Icons.MoonOutlined iconSize="s" />
                    <span>{nav.labels.dark || t('Dark')}</span>
                  </ThemeOpt>
                  {canDetectOSPreference() && (
                    <ThemeOpt
                      type="button"
                      $active={themeMode === ThemeMode.SYSTEM}
                      $isDark={isDarkTheme}
                      onClick={() => setThemeMode(ThemeMode.SYSTEM)}
                    >
                      <Icons.FormatPainterOutlined iconSize="s" />
                      <span>{nav.labels.system || t('System')}</span>
                    </ThemeOpt>
                  )}
                </ThemeSeg>
              </ThemeBlock>
            )}
            {navbarRight.show_language_picker && navbarRight.languages && (
              <>
                <AvatarMenuSep $isDark={isDarkTheme} role="separator" />
                <LangList>
                  {Object.entries(navbarRight.languages).map(
                    ([langKey, langInfo]) => (
                      <LangOption
                        key={langKey}
                        $active={(navbarRight.locale || 'en') === langKey}
                        $isDark={isDarkTheme}
                        $accent={nav.accent || '#EF476F'}
                        href={langInfo?.url || '#'}
                        role="menuitem"
                      >
                        <span>{langInfo?.name || langKey}</span>
                      </LangOption>
                    ),
                  )}
                </LangList>
              </>
            )}
          </AvatarPopover>
        </BellWrap>
      )}
      {!navbarRight.user_is_anonymous && (
        <BellWrap ref={bellWrapRef}>
          <BellButton
            type="button"
            id="hsc-superset-notif-btn"
            aria-expanded={bellOpen}
            aria-controls="hsc-superset-notif-menu"
            aria-label={nav.labels.notifications_label || t('Notifications')}
            onClick={e => {
              e.stopPropagation();
              setAvatarOpen(false);
              setGuestOpen(false);
              setOpenKeys([]);
              setBellOpen(prev => !prev);
            }}
          >
            <Icons.BellOutlined style={{ fontSize: 17 }} />
            {(nav.unassigned?.length || 0) > 0 && (
              <BellBadge aria-hidden="true">{nav.unassigned!.length}</BellBadge>
            )}
          </BellButton>
          <BellPopover
            id="hsc-superset-notif-menu"
            $open={bellOpen}
            $isDark={isDarkTheme}
            role="region"
            aria-label={
              nav.labels.notifications_unassigned_title ||
              t('Unassigned dashboards')
            }
            aria-hidden={!bellOpen}
          >
            <BellHead>
              <span>
                {nav.labels.notifications_unassigned_title ||
                  t('Unassigned dashboards')}
              </span>
              <BellHeadCount $isDark={isDarkTheme}>
                {nav.unassigned?.length || 0}
              </BellHeadCount>
            </BellHead>
            {(nav.unassigned?.length || 0) > 0 ? (
              <BellList>
                {nav.unassigned!.map(u => {
                  const chartFmt = (
                    nav.labels.card_chart_count || '%(count)s charts'
                  ).replace('%(count)s', String(u.chart_count));
                  return (
                    <li key={u.dashboard_id}>
                      <BellItemLink
                        $isDark={isDarkTheme}
                        href={ensureAppRoot(`/dashboard/${u.dashboard_id}/`)}
                      >
                        <BellItemName>{u.label}</BellItemName>
                        <BellItemMeta $isDark={isDarkTheme}>
                          {chartFmt}
                        </BellItemMeta>
                      </BellItemLink>
                    </li>
                  );
                })}
              </BellList>
            ) : (
              <BellEmpty $isDark={isDarkTheme}>
                {nav.labels.notifications_unassigned_none ||
                  t('All dashboards are organized')}
              </BellEmpty>
            )}
            <BellFooter
              $isDark={isDarkTheme}
              href={ensureAppRoot('/homepage/menu-settings?view=homepage')}
            >
              {nav.labels.notifications_unassigned_assign ||
                t('Assign in Portal Settings')}{' '}
              →
            </BellFooter>
          </BellPopover>
        </BellWrap>
      )}
      {!navbarRight.user_is_anonymous && (
        <AvatarWrap ref={avatarWrapRef}>
          <AvatarPill
            type="button"
            id="hsc-superset-avatar-btn"
            aria-haspopup="true"
            aria-expanded={avatarOpen}
            aria-controls="hsc-superset-avatar-menu"
            onClick={e => {
              e.stopPropagation();
              setBellOpen(false);
              setGuestOpen(false);
              setOpenKeys([]);
              setAvatarOpen(prev => !prev);
            }}
          >
            <AvatarCircle aria-hidden="true">
              {nav.avatar_url && !avatarImgFailed ? (
                <img
                  src={ensureAppRoot(nav.avatar_url)}
                  alt=""
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    borderRadius: '50%',
                    display: 'block',
                  }}
                  onError={() => setAvatarImgFailed(true)}
                />
              ) : (
                <Icons.UserOutlined />
              )}
            </AvatarCircle>
            <AvatarText>
              <AvatarName>{nav.display_name}</AvatarName>
              <AvatarRole>{nav.role_label}</AvatarRole>
            </AvatarText>
            <AvatarCaret $open={avatarOpen} aria-hidden="true">
              <Icons.DownOutlined iconSize="xs" />
            </AvatarCaret>
          </AvatarPill>
          <AvatarPopover
            id="hsc-superset-avatar-menu"
            $open={avatarOpen}
            $isDark={isDarkTheme}
            role="menu"
            aria-hidden={!avatarOpen}
          >
            {canSetMode() && (
              <ThemeBlock>
                <ThemeSectionTitle $isDark={isDarkTheme}>
                  {nav.labels.theme || t('Theme')}
                </ThemeSectionTitle>
                <ThemeSeg
                  $isDark={isDarkTheme}
                  role="group"
                  aria-label={nav.labels.theme || t('Theme')}
                >
                  <ThemeOpt
                    type="button"
                    $active={themeMode === ThemeMode.DEFAULT}
                    $isDark={isDarkTheme}
                    data-theme-pick="light"
                    aria-pressed={themeMode === ThemeMode.DEFAULT}
                    onClick={() => handleHscThemeSelect(ThemeMode.DEFAULT)}
                  >
                    <Icons.SunOutlined iconSize="s" />
                    <span>{nav.labels.light || t('Light')}</span>
                  </ThemeOpt>
                  <ThemeOpt
                    type="button"
                    $active={themeMode === ThemeMode.DARK}
                    $isDark={isDarkTheme}
                    data-theme-pick="dark"
                    aria-pressed={themeMode === ThemeMode.DARK}
                    onClick={() => handleHscThemeSelect(ThemeMode.DARK)}
                  >
                    <Icons.MoonOutlined iconSize="s" />
                    <span>{nav.labels.dark || t('Dark')}</span>
                  </ThemeOpt>
                  {canDetectOSPreference() && (
                    <ThemeOpt
                      type="button"
                      $active={themeMode === ThemeMode.SYSTEM}
                      $isDark={isDarkTheme}
                      data-theme-pick="system"
                      aria-pressed={themeMode === ThemeMode.SYSTEM}
                      onClick={() => handleHscThemeSelect(ThemeMode.SYSTEM)}
                    >
                      <Icons.FormatPainterOutlined iconSize="s" />
                      <span>{nav.labels.system || t('System')}</span>
                    </ThemeOpt>
                  )}
                </ThemeSeg>
              </ThemeBlock>
            )}
            {navbarRight.show_language_picker && navbarRight.languages && (
              <div>
                <AvatarMenuButton
                  type="button"
                  id="hsc-superset-lang-toggle"
                  $isDark={isDarkTheme}
                  aria-expanded={langOpen}
                  aria-controls="hsc-superset-lang-panel"
                  onClick={e => {
                    e.stopPropagation();
                    setLangOpen(prev => !prev);
                  }}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    width="15"
                    height="15"
                    fill="currentColor"
                  >
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.93 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.81 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.987 7.987 0 0 1 5.07 16zm2.95-8H5.07a7.987 7.987 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.02 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z" />
                  </svg>
                  <AvatarMenuLabel>
                    {navbarRight.languages?.[navbarRight.locale || 'en']?.name ||
                      t('Language')}
                  </AvatarMenuLabel>
                  <LangChevron
                    $open={langOpen}
                    $isDark={isDarkTheme}
                    aria-hidden="true"
                  >
                    <Icons.DownOutlined iconSize="xs" />
                  </LangChevron>
                </AvatarMenuButton>
                <LangPanel
                  id="hsc-superset-lang-panel"
                  $open={langOpen}
                  aria-hidden={!langOpen}
                >
                  <LangPanelInner>
                    <LangList>
                      {Object.entries(navbarRight.languages).map(
                        ([langKey, langInfo]) => {
                          const activeLang =
                            (navbarRight.locale || 'en') === langKey;
                          const nextPath =
                            typeof window !== 'undefined'
                              ? `${window.location.pathname}${window.location.search}`
                              : '/';
                          return (
                            <LangOption
                              key={langKey}
                              $active={activeLang}
                              $isDark={isDarkTheme}
                              $accent={nav.accent || '#EF476F'}
                              href={ensureAppRoot(
                                `/hsc/set-lang?lang=${encodeURIComponent(
                                  langKey,
                                )}&next=${encodeURIComponent(nextPath)}`,
                              )}
                              onClick={clearHscNavCache}
                              role="menuitem"
                            >
                              {activeLang ? (
                                <Icons.CheckOutlined iconSize="xs" />
                              ) : (
                                <LangCheckSpacer aria-hidden="true" />
                              )}
                              <span>{langInfo?.name || langKey}</span>
                            </LangOption>
                          );
                        },
                      )}
                    </LangList>
                  </LangPanelInner>
                </LangPanel>
              </div>
            )}
            <AvatarMenuSep $isDark={isDarkTheme} role="separator" />
            <AvatarMenuLink
              $isDark={isDarkTheme}
              href={ensureAppRoot(navbarRight.user_info_url || '/user_info/')}
              role="menuitem"
            >
              <Icons.InfoCircleOutlined iconSize="s" />
              <AvatarMenuLabel>{nav.labels.info || t('Info')}</AvatarMenuLabel>
            </AvatarMenuLink>
            {(!isEmbedded() ||
              !isFeatureEnabled(FeatureFlag.DisableEmbeddedSupersetLogout)) && (
              <AvatarMenuLink
                $isDark={isDarkTheme}
                $danger
                href={navbarRight.user_logout_url || '/logout/'}
                onClick={handleLogout}
                role="menuitem"
              >
                <Icons.LoginOutlined iconSize="s" />
                <AvatarMenuLabel>
                  {nav.labels.logout || t('Logout')}
                </AvatarMenuLabel>
              </AvatarMenuLink>
            )}
          </AvatarPopover>
        </AvatarWrap>
      )}
      {navbarRight.documentation_url && (
        <>
          <StyledAnchor
            href={navbarRight.documentation_url}
            target="_blank"
            rel="noreferrer"
            title={navbarRight.documentation_text || t('Documentation')}
            aria-label={navbarRight.documentation_text || t('Documentation')}
          >
            {navbarRight.documentation_icon ? (
              <Icons.BookOutlined />
            ) : (
              <Icons.QuestionCircleOutlined />
            )}
          </StyledAnchor>
          <span>&nbsp;</span>
        </>
      )}
      {navbarRight.bug_report_url && (
        <>
          <StyledAnchor
            href={navbarRight.bug_report_url}
            target="_blank"
            rel="noreferrer"
            title={navbarRight.bug_report_text || t('Report a bug')}
            aria-label={navbarRight.bug_report_text || t('Report a bug')}
          >
            {navbarRight.bug_report_icon ? (
              <i className={navbarRight.bug_report_icon} />
            ) : (
              <Icons.BugOutlined />
            )}
          </StyledAnchor>
          <span>&nbsp;</span>
        </>
      )}
      {navbarRight.user_is_anonymous &&
        !window.location.pathname.includes('/login') && (
        <StyledAnchor href={navbarRight.user_login_url}>
          <Icons.LoginOutlined /> {t('Sign in')}
        </StyledAnchor>
      )}
      <TelemetryPixel
        version={navbarRight.version_string}
        // Build details may be redacted to empty/null for non-admins; fall back
        // to the component's "unknown" defaults instead of emitting empty path
        // segments in the Scarf pixel URL.
        sha={navbarRight.version_sha || undefined}
        build={navbarRight.build_number || undefined}
        enabled={SCARF_ANALYTICS !== false}
      />
    </StyledDiv>
  );
};

const RightMenuWithQueryWrapper: FC<RightMenuProps> = props => {
  const [, setQuery] = useQueryParams({
    databaseAdded: BooleanParam,
    datasetAdded: BooleanParam,
  });

  return <RightMenu setQuery={setQuery} {...props} />;
};

// Query param manipulation requires that, during the setup, the
// QueryParamProvider is present and configured.
// Superset still has multiple entry points, and not all of them have
// the same setup, and critically, not all of them have the QueryParamProvider.
// This wrapper ensures the RightMenu renders regardless of the provider being present.
// Note: Error boundaries require class components in React - there is no hooks equivalent
// for getDerivedStateFromError and componentDidCatch.
interface RightMenuErrorWrapperState {
  hasError: boolean;
}

// eslint-disable-next-line react-prefer-function-component/react-prefer-function-component -- componentDidCatch requires class component
class RightMenuErrorWrapper extends Component<
  RightMenuProps & { children?: ReactNode },
  RightMenuErrorWrapperState
> {
  constructor(props: RightMenuProps & { children?: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): RightMenuErrorWrapperState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('RightMenu error caught:', error, errorInfo);
  }

  noop = () => {};

  render() {
    const { children, ...rightMenuProps } = this.props;
    if (this.state.hasError) {
      return <RightMenu setQuery={this.noop} {...rightMenuProps} />;
    }

    return children;
  }
}

const RightMenuWrapper: FC<RightMenuProps> = props => (
  <RightMenuErrorWrapper {...props}>
    <RightMenuWithQueryWrapper {...props} />
  </RightMenuErrorWrapper>
);

export default RightMenuWrapper;
