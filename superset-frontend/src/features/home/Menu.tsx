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
import { useEffect, useMemo, useRef, useState } from 'react';
import { styled, css, useTheme } from '@apache-superset/core/theme';
import { t } from '@apache-superset/core/translation';
import { ensureStaticPrefix } from 'src/utils/assetUrl';
import { ensureAppRoot } from 'src/utils/navigationUtils';
import { getUrlParam } from 'src/utils/urlUtils';
import { useSelector } from 'react-redux';
import {
  NAVBAR_LOCATION,
  SETTINGS_MENU_LOCATION,
  useMenu,
} from 'src/core/menus';
import { getViewOptions, PAGE_LOCATION, useViews } from 'src/core/views';
import { findPermission } from 'src/utils/findPermission';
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

/**
 * What the two helpers below need of a contributed page, and no more, so the
 * menu does not take a dependency on the pages registry. One shape shared by
 * both, so a field one of them reads cannot go missing from the other.
 *
 * Carries no ordering of its own: `getMenu` settles the sequence -- `order`,
 * then registration order -- and both helpers preserve what they are given.
 */
type ContributedPage = {
  /** The page's id. */
  id: string;
  name: string;
  section?: string;
  order?: number;
  /** Name of a host icon to render beside the label, if the item named one. */
  icon?: string;
};

/**
 * The contributed navigation entries this user may actually see.
 *
 * Two subscriptions, because a menu item and the page it points at are
 * separate registrations that arrive in either order: the item can land
 * first and the page second, or the reverse. Watching only one of them
 * leaves an entry that never appears.
 *
 * An item is kept only if its page is registered -- a target nothing
 * provides would render a dead link -- and only if the user holds whatever
 * permission that page named. A page that named none is kept: the option
 * cannot lock anyone out of a page that already worked. Those two tests are
 * deliberately not folded together; they reach the same outcome here and
 * opposite outcomes for a page with no permission.
 */
function useContributedPages(location: string): ContributedPage[] {
  const items = useMenu(location);
  const pages = useViews(PAGE_LOCATION);
  const roles = useSelector(
    (state: { user?: { roles?: Record<string, [string, string][]> } }) =>
      state.user?.roles,
  );

  // Memoised on the subscriptions, not rebuilt per render. The result
  // is a dependency of the active-tab effect, and a fresh array every render
  // makes that effect re-run every render -- which sets state, which renders
  // again. `useMenu` and `useViews` are `useSyncExternalStore` snapshots and
  // `roles` comes from the store, so all three are stable between changes.
  return useMemo(() => {
    const contributed: ContributedPage[] = [];
    for (const item of items?.pages ?? []) {
      const pageId = item.page;
      const page = pages?.find(view => view.id === pageId);
      if (!page) {
        continue;
      }
      const options = getViewOptions(pageId);
      if (options?.classPermissionName && options.methodPermissionName) {
        const held = findPermission(
          `can_${options.methodPermissionName}`,
          options.classPermissionName,
          roles,
        );
        if (!held) {
          continue;
        }
      }
      contributed.push({
        id: pageId,
        name: page.name,
        section: item.section,
        order: item.order,
        icon: item.icon,
      });
    }
    return contributed;
  }, [items, pages, roles]);
}

/**
 * The icon an item named, if the host has one by that name.
 *
 * An unknown name renders nothing rather than failing: the name crosses the
 * extension boundary as a string, so it is an extension's spelling against
 * the host's catalogue, and a typo should cost the icon and not the entry.
 */
const iconFor = (name?: string) => {
  if (!name) {
    return undefined;
  }
  // `Icons` is a plain object literal, so a bare index reaches
  // `Object.prototype`: `constructor` and `valueOf` are truthy and throw
  // during render, and this runs inside `Menu` with no boundary above it, so
  // an extension naming one would blank the whole shell. Own properties only.
  if (!Object.prototype.hasOwnProperty.call(Icons, name)) {
    return undefined;
  }
  // Truthiness is enough once the own-property check above has passed: the
  // host's icons are `forwardRef` objects, not functions, so a `typeof`
  // test would reject every real one.
  const Icon = (Icons as Record<string, unknown>)[name] as
    | ((props: { iconSize: 'm' }) => JSX.Element)
    | undefined;
  return Icon ? <Icon iconSize="m" /> : undefined;
};

/** The page's own address. The host forms it; an extension only names the page. */
const pageUrl = (id: string): string => `/extensions/pages/${id}`;

/**
 * How many navbar slots contributed pages may occupy, the dropdown included.
 *
 * The bar has no overflow menu -- `StyledMainNav` is rendered with antd's
 * `disabledOverflow` -- so entries that do not fit wrap onto a second row
 * under the logo, which the header paints over the page beneath it. Measured
 * against the real cascade, the first row holds roughly five contributed
 * entries at 1440px and three at 1280px, and the host's own four already
 * fill it at 820px with no extensions installed at all.
 *
 * No single number is right across that range, so this bounds the growth
 * rather than promising the bar never wraps: three installed extensions look
 * as they always did, and thirty cannot run off the edge of the screen.
 * Making the bar itself responsive is the complete answer, and it belongs
 * with the host's own chrome rather than here.
 */
const MAX_CONTRIBUTED_NAV_ENTRIES = 3;

/**
 * Folds pages contributed by extensions into the server-rendered menu.
 *
 * The navbar is built on the server from FAB's menu, which an extension
 * cannot write to: an entry there needs a `menu_access` permission created
 * at boot, and extensions register in the browser. An entry registered with
 * `menus.registerMenuItem` is therefore added here, client-side, so that a
 * contributed page has somewhere a user could find it at all.
 *
 * `section` is ignored here, which is what the published type promises --
 * "ignored where a location has no groups" -- and the navbar has none. It is
 * not a reason to drop the entry: this helper is fed the items registered at
 * `global.navbar`, and `withExtensionSettings` is fed the ones registered at
 * `global.settingsMenu`, so the two never see the same item and an item
 * skipped here does not reappear anywhere. It simply vanishes.
 */
export function withExtensionPages(
  menu: MenuObjectProps[],
  pages: readonly ContributedPage[],
): MenuObjectProps[] {
  // A page the user may not open is left out rather than shown and refused:
  // the gate is on reachability, so an entry here would only advertise a dead
  // end. The page stays registered, so a direct link still explains itself
  // rather than rendering nothing. That filtering happens in the hook; by
  // here every item is one this user may see.
  //
  // The sequence is the one `getMenu` settled -- `order` first, then
  // registration order -- so it is preserved here rather than re-sorted.
  const contributed = [...pages];
  if (!contributed.length) {
    return menu;
  }

  const entry = (page: ContributedPage) =>
    ({
      label: page.name,
      // `name` is the React key for the entry, and the label is the
      // extension author's to choose -- a page labelled "Charts" would
      // collide with the host's own entry. The prefix keeps the key in a
      // namespace of its own, and the page's own id is unique within it
      // because ids are the view registry's keys.
      name: `extension:${page.id}`,
      icon: iconFor(page.icon),
      // Rooted, because every other `url` in this menu is: the backend emits
      // host entries through `url_for`, and `buildMenuItem` strips the root
      // again before handing the path to `NavLink`. An unrooted path
      // survives that round trip only because `stripAppRoot` leaves one
      // alone -- until a page's first segment happens to equal the app root,
      // where the strip eats it, the registry lookup misses and the entry
      // degrades to a plain link to a URL that does not exist.
      url: ensureAppRoot(pageUrl(page.id)),
    }) as unknown as MenuObjectProps;

  if (contributed.length <= MAX_CONTRIBUTED_NAV_ENTRIES) {
    return [...menu, ...contributed.map(entry)];
  }

  // One slot is spent on the dropdown itself, so the bar never holds more
  // than the cap however many extensions are installed.
  const inline = contributed.slice(0, MAX_CONTRIBUTED_NAV_ENTRIES - 1);
  const folded = contributed.slice(MAX_CONTRIBUTED_NAV_ENTRIES - 1);

  return [
    ...menu,
    ...inline.map(entry),
    {
      label: t('More'),
      // No `url`, which is what makes `buildMenuItem` render it as a
      // dropdown rather than a link.
      name: 'extension:more',
      childs: folded.map(entry),
    } as unknown as MenuObjectProps,
  ];
}

/**
 * Places a contributed page inside a group of the Settings menu.
 *
 * `MenuWrapper` splits the FAB menu into the top navbar and `settings` by
 * group name -- Data, Security and Manage -- so a page that belongs under
 * Settings cannot be appended to the navbar list and reach it. It has to
 * join the group's own children, which is what this does.
 *
 * A *named* group the host did not render is not invented: FAB builds Manage
 * only when the user may see something in it, and a group conjured here
 * would be one the rest of Superset does not agree exists. The page keeps
 * its URL either way; it is the entry that is missing.
 *
 * An item naming no section is appended after the built-ins instead of being
 * dropped, in a trailing group of its own. It needs a group because
 * `RightMenu` renders every element of `settings` as one, from its `childs`
 * -- a bare entry at this level would render as a heading with nothing under
 * it. The group carries no label, so what the user sees is the items after
 * the last built-in section.
 */
export function withExtensionSettings(
  settings: MenuObjectProps[],
  pages: readonly ContributedPage[],
): MenuObjectProps[] {
  // The filter keeps the order it is given, so one pass settles every group.
  // That order is the one `getMenu` settled -- `order` first, then
  // registration order -- which is what an author chose, so it is preserved
  // rather than re-sorted here.
  const contributed = pages.filter(page => page.section);
  const ungrouped = pages.filter(page => !page.section);
  if (!contributed.length && !ungrouped.length) {
    return settings;
  }

  const child = (page: ContributedPage) => ({
    label: page.name,
    // The React key `RightMenu` uses for a settings child, as for the
    // navbar entries: the label is the author's to choose and could
    // collide with a host item.
    name: `extension:${page.id}`,
    icon: iconFor(page.icon),
    url: ensureAppRoot(pageUrl(page.id)),
  });

  const withTrailing = (groups: MenuObjectProps[]) =>
    ungrouped.length
      ? [
          ...groups,
          {
            label: '',
            name: 'extension:settings',
            childs: ungrouped.map(child),
          } as unknown as MenuObjectProps,
        ]
      : groups;

  return withTrailing(
    settings.map(group => {
      const mine = contributed.filter(page => page.section === group.name);
      if (!mine.length) {
        return group;
      }
      return {
        ...group,
        childs: [...(group.childs ?? []), ...mine.map(child)],
      };
    }),
  );
}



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
  const navbarPages = useContributedPages(NAVBAR_LOCATION);
  const settingsPages = useContributedPages(SETTINGS_MENU_LOCATION);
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
            settings={withExtensionSettings(settings, settingsPages)}
            navbarRight={navbarRight}
            isFrontendRoute={isFrontendRoute}
            environmentTag={environmentTag}
            menu={withExtensionPages(menu, navbarPages)}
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
