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
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { styled, css } from '@apache-superset/core/theme';
import { t } from '@apache-superset/core/translation';
import { Icons } from '@superset-ui/core/components/Icons';
import { SupersetClient } from '@superset-ui/core';
import { useUiConfig } from 'src/components/UiConfigContext';
import { useIsNarrowViewport } from 'src/hooks/useIsNarrowViewport';
import { getUrlParam } from 'src/utils/urlUtils';
import { ensureAppRoot, stripAppRoot } from 'src/utils/navigationUtils';
import { findPermission } from 'src/utils/findPermission';
import { isUserAdmin } from 'src/dashboard/util/permissionUtils';
import getBootstrapData from 'src/utils/getBootstrapData';
import { URL_PARAMS } from 'src/constants';
import { isUser, UserRoles } from 'src/types/bootstrapTypes';

export interface HscCategoryIconSpec {
  paths?: string[];
  circles?: [number, number, number][];
}

export interface HscCategoryLink {
  anchor: string;
  name: string;
  color: string;
  icon?: HscCategoryIconSpec;
}

export interface HscUnassignedItem {
  dashboard_id: number;
  label: string;
  chart_count: number;
}

export interface HscAdminLink {
  key: string;
  href: string;
  label: string;
}

export interface HscNavContext {
  role_tier: 'admin' | 'editor' | 'viewer';
  role_label: string;
  display_name: string;
  avatar_url?: string | null;
  accent: string;
  theme_preset?: string;
  theme_bundle?: import('src/theme/ThemeController').HscThemeBundle;
  theme_mode?: 'light' | 'dark' | 'system';
  logo_url: string;
  portal_title?: string;
  can_manage_dashboards: boolean;
  can_use_sqllab: boolean;
  is_admin: boolean;
  show_search_bar?: boolean;
  categories: HscCategoryLink[];
  unassigned?: HscUnassignedItem[];
  admin_links: HscAdminLink[];
  labels: Record<string, string>;
}

function CategorySvgIcon({
  icon,
  color,
}: {
  icon?: HscCategoryIconSpec;
  color: string;
}) {
  const paths = icon?.paths || [];
  const circles = icon?.circles || [];
  if (paths.length === 0 && circles.length === 0) {
    return <Icons.FolderOutlined style={{ color }} />;
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={18}
      height={18}
      style={{ flex: '0 0 auto' }}
    >
      {paths.map((d, i) => (
        <path key={`p-${i}`} d={d} fill={color} />
      ))}
      {circles.map(([cx, cy, r], i) => (
        <circle key={`c-${i}`} cx={cx} cy={cy} r={r} fill={color} />
      ))}
    </svg>
  );
}

type NavIconName =
  | 'home'
  | 'settings'
  | 'users'
  | 'roles'
  | 'logs'
  | 'dashboards'
  | 'charts'
  | 'datasets'
  | 'sql'
  | 'project_codes'
  | 'org_mapping'
  | 'data_retention';

// Same path data as hsc_custom/portal/icons.py so the Portal-rendered shell
// and the React Superset shell draw exactly the same navigation glyphs.
function NavIcon({ name }: { name: NavIconName }) {
  if (name === 'home') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width={16}
        height={16}
        fill="currentColor"
        style={{ flex: '0 0 auto' }}
      >
        <path d="M12 3l9 8h-3v9h-5v-6H11v6H6v-9H3z" />
      </svg>
    );
  }
  const strokeProps = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  switch (name) {
    case 'settings':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={16}
          height={16}
          {...strokeProps}
          style={{ flex: '0 0 auto' }}
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06A1.65 1.65 0 004.6 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06A1.65 1.65 0 009 4.6a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09A1.65 1.65 0 0015 4.6a1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
        </svg>
      );
    case 'users':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={16}
          height={16}
          {...strokeProps}
          style={{ flex: '0 0 auto' }}
        >
          <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 00-3-3.87" />
          <path d="M16 3.13a4 4 0 010 7.75" />
        </svg>
      );
    case 'roles':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={16}
          height={16}
          {...strokeProps}
          style={{ flex: '0 0 auto' }}
        >
          <path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z" />
        </svg>
      );
    case 'logs':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={16}
          height={16}
          {...strokeProps}
          style={{ flex: '0 0 auto' }}
        >
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M9 13h6M9 17h6" />
        </svg>
      );
    case 'dashboards':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={16}
          height={16}
          {...strokeProps}
          style={{ flex: '0 0 auto' }}
        >
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      );
    case 'charts':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={16}
          height={16}
          {...strokeProps}
          style={{ flex: '0 0 auto' }}
        >
          <path d="M18 20V10M12 20V4M6 20v-6" />
        </svg>
      );
    case 'datasets':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={16}
          height={16}
          {...strokeProps}
          style={{ flex: '0 0 auto' }}
        >
          <ellipse cx="12" cy="5" rx="9" ry="3" />
          <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
          <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
        </svg>
      );
    case 'sql':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={16}
          height={16}
          {...strokeProps}
          style={{ flex: '0 0 auto' }}
        >
          <polyline points="4 17 10 11 4 5" />
          <line x1="12" y1="19" x2="20" y2="19" />
        </svg>
      );
    case 'project_codes':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={16}
          height={16}
          {...strokeProps}
          style={{ flex: '0 0 auto' }}
        >
          <path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z" />
          <circle cx="7.5" cy="7.5" r="1.2" />
        </svg>
      );
    case 'org_mapping':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={16}
          height={16}
          {...strokeProps}
          style={{ flex: '0 0 auto' }}
        >
          <rect x="9" y="3" width="6" height="4" rx="1" />
          <rect x="3" y="17" width="6" height="4" rx="1" />
          <rect x="15" y="17" width="6" height="4" rx="1" />
          <path d="M12 7v5M6 17v-5h12v5" />
        </svg>
      );
    case 'data_retention':
    default:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={16}
          height={16}
          {...strokeProps}
          style={{ flex: '0 0 auto' }}
        >
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
  }
}

const DEFAULT_ACCENT = '#EF476F';

function buildFallbackNavContext(): HscNavContext {
  const bs = getBootstrapData();
  const user: any = bs?.user;
  const authed = isUser(user) && !user.isAnonymous;
  const roles = authed ? (user as { roles?: UserRoles }).roles : undefined;
  const admin = authed && isUserAdmin(user);
  const canWriteDash = authed && findPermission('can_write', 'Dashboard', roles);
  const canWriteDataset =
    authed && findPermission('can_write', 'Dataset', roles);
  const canManage = admin || (canWriteDash && canWriteDataset);
  const canSql = admin || (authed && findPermission('can_sqllab', 'Superset', roles));
  const tier: 'admin' | 'editor' | 'viewer' = admin
    ? 'admin'
    : canManage
      ? 'editor'
      : 'viewer';
  const firstName = authed ? String(user.firstName || '').trim() : '';
  const lastName = authed ? String(user.lastName || '').trim() : '';
  const displayName =
    `${firstName} ${lastName}`.trim() ||
    (authed ? String(user.username || 'User') : 'User');
  const roleLabel =
    tier === 'admin'
      ? t('Administrator')
      : tier === 'editor'
        ? t('Dashboard Editor')
        : t('Dashboard Viewer');

  return {
    role_tier: tier,
    role_label: roleLabel,
    display_name: displayName,
    accent: DEFAULT_ACCENT,
    logo_url: '/hsc/assets/logo-portal.svg',
    can_manage_dashboards: canManage,
    can_use_sqllab: canSql,
    is_admin: admin,
    show_search_bar: true,
    categories: [],
    unassigned: [],
    admin_links: admin
      ? [
          { key: 'users', href: '/users/', label: t('Manage users') },
          { key: 'roles', href: '/roles/', label: t('Manage roles') },
          { key: 'logs', href: '/actionlog/list', label: t('System logs') },
        ]
      : [],
    labels: {
      home: t('Home'),
      analytics: t('Categories'),
      workspace: t('Workspace'),
      dashboards: t('Dashboards'),
      charts: t('Charts'),
      datasets: t('Datasets'),
      sql_lab: t('SQL Lab'),
      administration: t('Administration'),
      project_codes: t('Project code master'),
      org_mapping: t('Organization mapping'),
      data_retention: t('Data Retention'),
      settings: t('Portal Settings'),
      logout: t('Log out'),
      system_menu: t('System'),
      nav_toggle: t('Open navigation menu'),
      theme: t('Theme'),
      light: t('Light'),
      dark: t('Dark'),
      system: t('System'),
      info: t('Info'),
      search_placeholder: t('Search dashboards...'),
      search_label: t('Search dashboards'),
      notifications_label: t('Notifications'),
      notifications_unassigned_title: t('Unassigned dashboards'),
      notifications_unassigned_none: t('All dashboards are organized'),
      notifications_unassigned_assign: t('Assign in Portal Settings'),
      card_chart_count: t('%(count)s charts'),
    },
  };
}

let cachedPromise: Promise<HscNavContext | null> | null = null;
let cachedKey = '';

function getCacheKey(): string {
  const bs = getBootstrapData();
  const user: any = bs?.user;
  const uname = isUser(user) ? user.username : 'anon';
  const locale = bs?.common?.locale || 'en';
  return `hsc_nav_ctx:${uname}:${locale}`;
}

export function useHscNavContext(): HscNavContext {
  const [ctx, setCtx] = useState<HscNavContext>(() => {
    const fallback = buildFallbackNavContext();
    const injected = (window as unknown as {
      __HSC_THEME__?: {
        bundle?: import('src/theme/ThemeController').HscThemeBundle;
        logo_url?: string;
        theme_mode?: 'light' | 'dark' | 'system' | null;
      };
    }).__HSC_THEME__;
    if (injected?.logo_url) fallback.logo_url = injected.logo_url;
    if (injected?.bundle) {
      fallback.theme_bundle = injected.bundle;
      fallback.theme_preset = injected.bundle.preset_id;
      if (injected.bundle.light?.accent) {
        fallback.accent = injected.bundle.light.accent;
      }
    }
    if (injected?.theme_mode) fallback.theme_mode = injected.theme_mode;
    try {
      const raw = window.sessionStorage.getItem(getCacheKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.role_tier) {
          return {
            ...fallback,
            ...parsed,
            // Prefer fresh SSR-injected theme bundle & logo URL over older sessionStorage cache.
            logo_url: injected?.logo_url || parsed.logo_url || fallback.logo_url,
            theme_bundle: injected?.bundle || parsed.theme_bundle || fallback.theme_bundle,
            theme_preset: injected?.bundle?.preset_id || parsed.theme_preset || fallback.theme_preset,
            accent: injected?.bundle?.light?.accent || parsed.accent || fallback.accent,
            labels: { ...fallback.labels, ...(parsed.labels || {}) },
          };
        }
      }
    } catch {
      /* ignore sessionStorage read failures */
    }
    return fallback;
  });

  useEffect(() => {
    const bs = getBootstrapData();
    const user: any = bs?.user;
    if (!isUser(user) || user.isAnonymous) {
      return;
    }
    const key = getCacheKey();
    if (!cachedPromise || cachedKey !== key) {
      cachedKey = key;
      cachedPromise = SupersetClient.get({ endpoint: '/hsc/nav-context' })
        .then(({ json }) => {
          if (json && json.role_tier) {
            try {
              window.sessionStorage.setItem(key, JSON.stringify(json));
            } catch {
              /* ignore sessionStorage write failures */
            }
            return json as HscNavContext;
          }
          return null;
        })
        .catch(() => null);
    }
    let active = true;
    cachedPromise.then(remote => {
      if (active && remote) {
        setCtx(prev => ({
          ...prev,
          ...remote,
          labels: { ...prev.labels, ...(remote.labels || {}) },
        }));
      }
    });
    const onAvatarUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ avatarUrl?: string | null }>).detail;
      const nextAvatar = detail?.avatarUrl ?? null;
      setCtx(prev => ({ ...prev, avatar_url: nextAvatar }));
      try {
        const raw = window.sessionStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          parsed.avatar_url = nextAvatar;
          window.sessionStorage.setItem(key, JSON.stringify(parsed));
        }
      } catch {
        /* ignore sessionStorage errors */
      }
    };
    window.addEventListener('hsc-avatar-updated', onAvatarUpdated);
    return () => {
      active = false;
      window.removeEventListener('hsc-avatar-updated', onAvatarUpdated);
    };
  }, []);

  return ctx;
}

export function isFullCanvasSupersetRoute(pathname: string): boolean {
  const p = pathname || '';
  if (p.startsWith('/sqllab') || p.startsWith('/explore')) {
    return true;
  }
  if (p.startsWith('/superset/dashboard')) {
    return true;
  }
  if (
    p.startsWith('/dashboard/') &&
    !p.startsWith('/dashboard/list')
  ) {
    return true;
  }
  return false;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || DEFAULT_ACCENT).replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return `rgba(239, 71, 111, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const SidebarTrack = styled.div<{ $collapsed: boolean }>`
  position: sticky;
  top: 64px;
  align-self: flex-start;
  height: calc(100vh - 64px);
  width: 220px;
  flex: 0 0 220px;
  margin-left: ${({ $collapsed }) => ($collapsed ? '-220px' : '0px')};
  visibility: ${({ $collapsed }) => ($collapsed ? 'hidden' : 'visible')};
  pointer-events: ${({ $collapsed }) => ($collapsed ? 'none' : 'auto')};
  overflow: hidden;
  z-index: 9;
  transition: ${({ $collapsed }) =>
    $collapsed
      ? 'margin-left 0.22s cubic-bezier(0.25, 0.8, 0.25, 1), visibility 0s linear 0.22s'
      : 'margin-left 0.22s cubic-bezier(0.25, 0.8, 0.25, 1), visibility 0s linear 0s'};

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const SidebarAside = styled.aside<{ $accent: string; $collapsed: boolean }>`
  ${({ theme }) => css`
    width: 220px;
    height: 100%;
    background: ${theme.colorBgContainer};
    border-right: none;
    box-shadow: inset -1px 0 0 ${theme.colorBorderSecondary};
    padding: 18px 14px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    box-sizing: border-box;
    overflow-y: auto;
    overscroll-behavior: contain;
  `}
`;

const MobileAside = styled.aside<{ $open: boolean }>`
  ${({ theme, $open }) => css`
    position: fixed;
    top: 0;
    left: 0;
    height: 100vh;
    width: 250px;
    z-index: 1050;
    background: ${theme.colorBgContainer};
    border-right: none;
    box-shadow: ${$open ? '2px 0 18px rgba(0, 0, 0, 0.22)' : 'none'};
    padding: 18px 14px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    box-sizing: border-box;
    overflow-y: auto;
    transform: translateX(${$open ? '0' : '-100%'});
    visibility: ${$open ? 'visible' : 'hidden'};
    pointer-events: ${$open ? 'auto' : 'none'};
    transition:
      transform 0.24s cubic-bezier(0.25, 0.8, 0.25, 1),
      visibility 0.24s;

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  `}
`;

const Scrim = styled.button<{ $open: boolean }>`
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 32, 0.45);
  z-index: 1040;
  border: none;
  padding: 0;
  margin: 0;
  cursor: pointer;
  opacity: ${({ $open }) => ($open ? 1 : 0)};
  visibility: ${({ $open }) => ($open ? 'visible' : 'hidden')};
  pointer-events: ${({ $open }) => ($open ? 'auto' : 'none')};
  transition:
    opacity 0.28s cubic-bezier(0.16, 1, 0.3, 1),
    visibility 0.28s;

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const SectionLabel = styled.div`
  ${({ theme }) => css`
    font-size: 11px;
    font-weight: 700;
    color: ${theme.colorTextSecondary};
    text-transform: uppercase;
    letter-spacing: 0.04em;
    margin: 14px 8px 6px;
  `}
`;

const Divider = styled.div`
  ${({ theme }) => css`
    height: 1px;
    background: ${theme.colorBorderSecondary};
    margin: 14px 4px;
  `}
`;

const navLinkStyle = (
  theme: any,
  active: boolean,
  accent: string,
) => css`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 8px;
  border-radius: 9px;
  text-decoration: none;
  font-size: 13px;
  font-weight: 600;
  min-width: 0;
  color: ${active ? `var(--hsc-accent, ${accent})` : theme.colorTextSecondary};
  background: ${active ? `var(--hsc-nav-active-bg, ${hexToRgba(accent, 0.12)})` : 'transparent'};
  transition:
    background 0.16s ease,
    color 0.16s ease,
    transform 0.16s cubic-bezier(0.22, 1, 0.36, 1);

  &:hover {
    background: ${active ? `var(--hsc-nav-active-bg, ${hexToRgba(accent, 0.16)})` : theme.colorFillTertiary};
    color: ${active ? `var(--hsc-accent, ${accent})` : theme.colorText};
    transform: translateX(3px);
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
    &:hover {
      transform: none;
    }
  }

  .anticon {
    font-size: 15px;
    flex: 0 0 auto;
  }

  > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

const StyledNativeLink = styled.a<{ $active?: boolean; $accent: string }>`
  ${({ theme, $active, $accent }) =>
    navLinkStyle(theme, Boolean($active), $accent)}
`;

const StyledSpaLink = styled(Link)<{ $active?: boolean; $accent: string }>`
  ${({ theme, $active, $accent }) =>
    navLinkStyle(theme, Boolean($active), $accent)}
`;

interface PortalSidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isFrontendRoute?: (path?: string) => boolean;
}

export default function PortalSidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
  isFrontendRoute = () => false,
}: PortalSidebarProps) {
  const uiConfig = useUiConfig();
  const isMobile = useIsNarrowViewport(767);
  const location = useLocation();
  const nav = useHscNavContext();
  const bs = getBootstrapData();
  const user: any = bs?.user;
  const authed = isUser(user) && !user.isAnonymous;
  const standalone = getUrlParam(URL_PARAMS.standalone);
  const path = location.pathname || '/';

  if (
    !authed ||
    standalone ||
    uiConfig.hideNav ||
    path.startsWith('/login')
  ) {
    return null;
  }

  const accent = nav.accent || DEFAULT_ACCENT;
  const isDashActive = path.startsWith('/dashboard');
  const isChartsActive = path.startsWith('/chart') || path.startsWith('/explore');
  const isDatasetsActive =
    path.startsWith('/tablemodelview') || path.startsWith('/dataset');
  const isSqlLabActive =
    path.startsWith('/sqllab') || path.startsWith('/savedqueryview');

  const renderLink = (
    key: string,
    href: string,
    label: string,
    icon: JSX.Element,
    active: boolean,
  ) => {
    if (isFrontendRoute(href)) {
      return (
        <StyledSpaLink
          key={key}
          to={stripAppRoot(href)}
          $active={active}
          $accent={accent}
          onClick={isMobile ? onCloseMobile : undefined}
        >
          {icon}
          <span>{label}</span>
        </StyledSpaLink>
      );
    }
    return (
      <StyledNativeLink
        key={key}
        href={ensureAppRoot(href)}
        $active={active}
        $accent={accent}
        onClick={isMobile ? onCloseMobile : undefined}
      >
        {icon}
        <span>{label}</span>
      </StyledNativeLink>
    );
  };

  const adminIcon = (key: string) => {
    if (key === 'users') return <NavIcon name="users" />;
    if (key === 'roles') return <NavIcon name="roles" />;
    return <NavIcon name="logs" />;
  };

  const body = (
    <>
      <StyledNativeLink
        href={ensureAppRoot('/homepage/')}
        $accent={accent}
        onClick={isMobile ? onCloseMobile : undefined}
      >
        <NavIcon name="home" />
        <span>{nav.labels.home || t('Home')}</span>
      </StyledNativeLink>

      {nav.categories.length > 0 && (
        <>
          <SectionLabel>{nav.labels.analytics || t('Categories')}</SectionLabel>
          {nav.categories.map(cat => (
            <StyledNativeLink
              key={cat.anchor}
              href={ensureAppRoot(`/homepage/#${cat.anchor}`)}
              $accent={accent}
              onClick={isMobile ? onCloseMobile : undefined}
            >
              <CategorySvgIcon icon={cat.icon} color={cat.color || accent} />
              <span>{cat.name}</span>
            </StyledNativeLink>
          ))}
        </>
      )}

      {nav.can_manage_dashboards && (
        <>
          <SectionLabel>{nav.labels.workspace || t('Workspace')}</SectionLabel>
          {renderLink(
            'ws-dashboards',
            '/dashboard/list/',
            nav.labels.dashboards || t('Dashboards'),
            <NavIcon name="dashboards" />,
            isDashActive,
          )}
          {renderLink(
            'ws-charts',
            '/chart/list/',
            nav.labels.charts || t('Charts'),
            <NavIcon name="charts" />,
            isChartsActive,
          )}
          {renderLink(
            'ws-datasets',
            '/tablemodelview/list/',
            nav.labels.datasets || t('Datasets'),
            <NavIcon name="datasets" />,
            isDatasetsActive,
          )}
          {nav.can_use_sqllab &&
            renderLink(
              'ws-sqllab',
              '/sqllab/',
              nav.labels.sql_lab || t('SQL Lab'),
              <NavIcon name="sql" />,
              isSqlLabActive,
            )}
        </>
      )}

      {nav.is_admin && (
        <>
          <SectionLabel>
            {nav.labels.administration || t('Administration')}
          </SectionLabel>
          {nav.admin_links.map(item =>
            renderLink(
              `adm-${item.key}`,
              item.href,
              item.label,
              adminIcon(item.key),
              path.startsWith(item.href.replace(/\/$/, '')),
            ),
          )}
          {renderLink(
            'adm-project-codes',
            '/homepage/project-codes',
            nav.labels.project_codes || t('Project code master'),
            <NavIcon name="project_codes" />,
            false,
          )}
          {renderLink(
            'adm-org-mapping',
            '/homepage/org-mapping',
            nav.labels.org_mapping || t('Organization mapping'),
            <NavIcon name="org_mapping" />,
            false,
          )}
          {renderLink(
            'adm-data-retention',
            '/homepage/data-retention',
            nav.labels.data_retention || t('Data Retention'),
            <NavIcon name="data_retention" />,
            false,
          )}
        </>
      )}

      <Divider />
      <StyledNativeLink
        href={ensureAppRoot('/homepage/menu-settings')}
        $accent={accent}
        onClick={isMobile ? onCloseMobile : undefined}
      >
        <NavIcon name="settings" />
        <span>{nav.labels.settings || t('Portal Settings')}</span>
      </StyledNativeLink>
    </>
  );

  if (isMobile) {
    return (
      <>
        <Scrim
          type="button"
          $open={mobileOpen}
          aria-label={t('Close navigation menu')}
          aria-hidden={!mobileOpen}
          tabIndex={mobileOpen ? 0 : -1}
          onClick={onCloseMobile}
        />
        <MobileAside
          id="hsc-sidebar-nav"
          $open={mobileOpen}
          aria-hidden={!mobileOpen}
          aria-label={t('Portal navigation')}
        >
          {body}
        </MobileAside>
      </>
    );
  }

  return (
    <SidebarTrack $collapsed={collapsed}>
      <SidebarAside
        id="hsc-sidebar-nav"
        aria-label={t('Portal navigation')}
        aria-hidden={collapsed}
        $accent={accent}
        $collapsed={collapsed}
      >
        {body}
      </SidebarAside>
    </SidebarTrack>
  );
}
