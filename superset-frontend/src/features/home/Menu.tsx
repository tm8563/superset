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
import { useEffect, useRef, useState } from 'react';
import { styled, css, useTheme } from '@apache-superset/core/theme';
import { t } from '@apache-superset/core/translation';
import { ensureStaticPrefix } from 'src/utils/assetUrl';
import { ensureAppRoot } from 'src/utils/navigationUtils';
import { getUrlParam } from 'src/utils/urlUtils';
import { Tooltip, Grid, Row, Col } from '@superset-ui/core/components';
import { Icons } from '@superset-ui/core/components/Icons';
import { useUiConfig } from 'src/components/UiConfigContext';
import { useIsNarrowViewport } from 'src/hooks/useIsNarrowViewport';
import { URL_PARAMS } from 'src/constants';
import {
  MenuData,
  MenuObjectChildProps,
  MenuObjectProps,
} from 'src/types/bootstrapTypes';
import { datasetsLabel } from 'src/features/semanticLayers/label';
import RightMenu from './RightMenu';
import { useHscNavContext } from './PortalSidebar';

interface MenuProps {
  data: MenuData;
  isFrontendRoute?: (path?: string) => boolean;
  onToggleSidebar?: () => void;
  sidebarOpen?: boolean;
}

const StyledHeader = styled.header`
  position: sticky;
  top: 0;
  background-color: var(--hsc-header-bg, #1a2744);
  border-bottom: 1px solid var(--hsc-header-border, rgba(255, 255, 255, 0.14));
  color: #ffffff;
  height: 64px;
  min-height: 64px;
  padding: 0 20px;
  z-index: 100;
  display: flex;
  align-items: center;
  box-sizing: border-box;

  @media (max-width: 560px) {
    padding: 0 14px;
  }

  .caret {
    display: none;
  }
`;

const SidebarToggleButton = styled.button`
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  cursor: pointer;
  padding: 0;
  font-family: inherit;

  &:hover {
    background: rgba(255, 255, 255, 0.14);
  }
  &:focus-visible {
    outline: 2px solid #ffffff;
    outline-offset: 2px;
  }
`;

const StyledBrandWrapper = styled.div<{ margin?: string }>`
  ${({ margin }) => css`
    display: inline-flex;
    align-items: center;
    align-self: center;
    background: #ffffff;
    border-radius: 8px;
    padding: 7px 14px;
    height: auto;
    margin: ${margin ?? '0'};

    @media (max-width: 560px) {
      padding: 6px 10px;
    }
  `}
`;

const PortalLogoAnchor = styled.a`
  display: inline-flex;
  align-items: center;
  text-decoration: none;
`;

const TopbarSearchForm = styled.form<{ $accent: string }>`
  ${({ $accent }) => css`
    flex: 1 1 auto;
    max-width: 406px;
    min-width: 140px;
    height: 36px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 8px;
    background: rgba(255, 255, 255, 0.14);
    border: 1px solid rgba(255, 255, 255, 0.22);
    border-radius: 10px;
    padding: 0 12px;
    color: rgba(255, 255, 255, 0.68);
    transition: border-color 0.16s ease, box-shadow 0.16s ease;

    &:focus-within {
      border-color: var(--hsc-accent, ${$accent});
      box-shadow: 0 0 0 2px var(--hsc-accent, ${$accent});
    }

    input {
      flex: 1 1 auto;
      min-width: 0;
      border: none;
      background: transparent;
      outline: none;
      color: #ffffff;
      font-family: inherit;
      font-size: 13px;
      font-weight: 500;
    }

    input::placeholder {
      color: rgba(255, 255, 255, 0.68);
    }

    input::-webkit-search-cancel-button {
      -webkit-appearance: none;
      appearance: none;
    }

    @media (max-width: 767px) {
      display: none;
    }
  `}
`;

const SearchClearBtn = styled.button`
  border: none;
  background: rgba(255, 255, 255, 0.18);
  color: #ffffff;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  font-size: 11px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  flex: 0 0 auto;

  &:hover {
    background: rgba(255, 255, 255, 0.28);
  }
`;

const SearchKbd = styled.span`
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 5px;
  padding: 1px 6px;
  font-size: 11px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.72);
  flex: 0 0 auto;
`;

const StyledRow = styled(Row)`
  width: 100%;
  height: 64px;
  min-height: 64px;
`;

const StyledCol = styled(Col)`
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
`;

const { useBreakpoint } = Grid;

export function Menu({
  data: {
    menu,
    brand,
    navbar_right: navbarRight,
    settings,
    environment_tag: environmentTag,
  },
  isFrontendRoute = () => false,
  onToggleSidebar,
  sidebarOpen,
}: MenuProps) {
  const screens = useBreakpoint();
  const isMobile = useIsNarrowViewport(767);
  const uiConfig = useUiConfig();
  const theme = useTheme();
  const nav = useHscNavContext();
  const isMd = screens.md ?? window.innerWidth >= theme.screenMDMin;
  const [searchValue, setSearchValue] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const standalone = getUrlParam(URL_PARAMS.standalone);
  const isAuthed = !navbarRight?.user_is_anonymous;

  useEffect(() => {
    if (!isAuthed || standalone || uiConfig.hideNav) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      const keyLower = (e.key || '').toLowerCase();
      const isSlash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey;
      const isCmdK = keyLower === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey;
      if (!isSlash && !isCmdK) return;
      const target = e.target as HTMLElement | null;
      if (
        isSlash &&
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          Boolean(target.closest('.ace_editor, .monaco-editor')))
      ) {
        return;
      }
      if (searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current.focus();
        searchInputRef.current.select?.();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isAuthed, standalone, uiConfig.hideNav]);

  if (standalone || uiConfig.hideNav) return <></>;

  const renderBrand = () => {
    if (brand.hide_logo) {
      return null;
    }
    // The RYOBI LAO brand chip is the same on EVERY page, including /login/
    // (signed-out), so the navbar never looks like a different product.
    return (
      <StyledBrandWrapper>
        <PortalLogoAnchor href={ensureAppRoot('/homepage/')}>
          <img
            src={ensureStaticPrefix(
              nav.logo_url ||
                (window as unknown as { __HSC_THEME__?: { logo_url?: string } })
                  .__HSC_THEME__?.logo_url ||
                '/hsc/assets/logo-portal.svg',
            )}
            alt={nav.portal_title || 'RYOBI LAO'}
            style={{ height: 22, width: 'auto', display: 'block', maxWidth: 220 }}
          />
        </PortalLogoAnchor>
      </StyledBrandWrapper>
    );
  };
  return (
    <StyledHeader
      as="nav"
      className="top"
      id="main-menu"
      aria-label={t('Main navigation')}
    >
      <StyledRow align="middle" justify="space-between" wrap={false}>
        <StyledCol flex="1 1 auto">
          {isAuthed && onToggleSidebar && (
            <SidebarToggleButton
              type="button"
              id="hsc-nav-toggle-btn"
              aria-label={nav.labels.nav_toggle || t('Open navigation menu')}
              aria-expanded={Boolean(sidebarOpen)}
              aria-controls="hsc-sidebar-nav"
              onClick={onToggleSidebar}
            >
              <Icons.MenuOutlined iconSize="l" />
            </SidebarToggleButton>
          )}
          {!brand.hide_logo && (
            <Tooltip
              id="brand-tooltip"
              placement="bottomLeft"
              title={brand.tooltip}
              arrow={{ pointAtCenter: true }}
            >
              {renderBrand()}
            </Tooltip>
          )}
          {isAuthed && nav.show_search_bar !== false && (
            <TopbarSearchForm
              role="search"
              $accent={nav.accent || '#EF476F'}
              onSubmit={e => {
                e.preventDefault();
                const q = searchValue.trim();
                window.location.assign(
                  ensureAppRoot(
                    q ? `/homepage/?q=${encodeURIComponent(q)}` : '/homepage/',
                  ),
                );
              }}
            >
              <Icons.SearchOutlined style={{ fontSize: 14, flex: '0 0 auto' }} />
              <input
                ref={searchInputRef}
                id="hsc-superset-search-input"
                type="search"
                value={searchValue}
                onChange={e => setSearchValue(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') {
                    if (searchValue) setSearchValue('');
                    e.currentTarget.blur();
                  }
                }}
                placeholder={
                  nav.labels.search_placeholder || t('Search dashboards...')
                }
                aria-label={nav.labels.search_label || t('Search dashboards')}
                autoComplete="off"
              />
              {searchValue ? (
                <SearchClearBtn
                  type="button"
                  aria-label={t('Clear search')}
                  onClick={() => {
                    setSearchValue('');
                    searchInputRef.current?.focus();
                  }}
                >
                  ✕
                </SearchClearBtn>
              ) : (
                <SearchKbd aria-hidden="true">/</SearchKbd>
              )}
            </TopbarSearchForm>
          )}
        </StyledCol>
        <Col flex="0 0 auto">
          <RightMenu
            align={isMd || isMobile ? 'flex-end' : 'flex-start'}
            settings={settings}
            navbarRight={navbarRight}
            isFrontendRoute={isFrontendRoute}
            environmentTag={environmentTag}
            menu={menu}
          />
        </Col>
      </StyledRow>
    </StyledHeader>
  );
}

// transform the menu data to reorganize components
export default function MenuWrapper({ data, ...rest }: MenuProps) {
  const newMenuData = {
    ...data,
  };
  // Menu items that should go into settings dropdown
  const settingsMenus = {
    Data: true,
    Security: true,
    Manage: true,
  };

  // Remap labels that depend on feature flags so they stay in sync with
  // the active-tab key used in the Menu component above.
  const labelOverrides: Record<string, () => string> = {
    Datasets: datasetsLabel,
  };

  // Cycle through menu.menu to build out cleanedMenu and settings
  const cleanedMenu: MenuObjectProps[] = [];
  const settings: MenuObjectProps[] = [];
  newMenuData.menu.forEach((item: any) => {
    if (!item) {
      return;
    }

    const children: (MenuObjectProps | string)[] = [];
    const newItem = {
      ...item,
      // Apply any label override for this item (keyed by FAB internal name).
      ...(item.name && labelOverrides[item.name]
        ? { label: labelOverrides[item.name]() }
        : { label: t(item.label) }),
    };

    // Filter childs
    if (item.childs) {
      item.childs.forEach((child: MenuObjectChildProps | string) => {
        if (typeof child === 'string') {
          children.push(t(child));
        } else if ((child as MenuObjectChildProps).label) {
          Object.assign(child, { label: t(child.label) });
          children.push(child);
        }
      });

      newItem.childs = children;
    }

    if (!settingsMenus.hasOwnProperty(item.name)) {
      cleanedMenu.push(newItem);
    } else {
      settings.push(newItem);
    }
  });

  newMenuData.menu = cleanedMenu;
  newMenuData.settings = settings;

  return <Menu data={newMenuData} {...rest} />;
}
