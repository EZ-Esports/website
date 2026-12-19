'use client';

import { usePathname } from 'next/navigation';
import { Fragment, useState } from 'react';
import { MenuTrigger, Menu, MenuItem, Popover, Separator, Button as AriaButton, Link as AriaLink } from 'react-aria-components';
import { ROUTES, GAMES, getGameRoute } from '@/app/lib/constants';

const CUT_CORNERS = '[clip-path:polygon(14px_0,100%_0,100%_calc(100%-14px),calc(100%-14px)_100%,0_100%,0_14px)]';

interface NavigationProps {
  onNavigate?: () => void;
}

interface NavSubItem {
  label: string;
  href: string;
  /** When true, only highlights if pathname matches href exactly. Defaults to prefix matching. */
  exact?: boolean;
  /** Draws a divider above this menu item. */
  separated?: boolean;
  /** Optional custom matcher for non-standard URLs (GameSubHeader uses a similar per-item override for its Overview tab, though there as a precomputed boolean rather than a function). */
  isActive?: (pathname: string) => boolean;
}

interface NavDropdown {
  label: string;
  id: string;
  items: NavSubItem[];
}

/** A top-level tab that navigates directly instead of opening a menu. */
interface NavLink extends NavSubItem {
  id: string;
}

export default function Navigation({ onNavigate }: NavigationProps) {
  const pathname = usePathname();
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);

  const handleLinkClick = () => {
    setActiveDropdown(null);
    onNavigate?.();
  };

  const isSubItemActive = (subItem: NavSubItem) => {
    if (subItem.isActive) {
      return subItem.isActive(pathname);
    }
    if (subItem.exact || subItem.href === '/') {
      return pathname === subItem.href;
    }
    return pathname === subItem.href || pathname.startsWith(`${subItem.href}/`);
  };

  const isDropdownActive = (items: NavSubItem[]) => {
    return items.some(isSubItemActive);
  };

  // Label, chevron and underline share the text colour: pink on hover and
  // keyboard focus, and held while the tab is selected (open or current).
  const getButtonClass = (isActive: boolean, isOpen = false) =>
    `group transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 rounded-md py-2.5 md:py-1 px-3 md:px-2 lg:px-3 flex items-center justify-between md:justify-start gap-1.5 w-full text-left whitespace-nowrap font-black tracking-wide md:bg-transparent cursor-pointer text-[15px] min-h-[44px] ${
      isActive ? 'bg-accent/10' : 'bg-white/5'
    } ${isActive || isOpen ? 'text-accent' : 'text-white hover:text-accent focus-visible:text-accent'}`;

  // Hover line: draws in from the left and retracts to the right. Stays drawn
  // on the current section and while its menu is open.
  const getUnderlineClass = (isShown: boolean) =>
    `relative py-1 after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-current after:transition-transform after:duration-300 after:ease-[cubic-bezier(.2,.7,.2,1)] motion-reduce:after:transition-none ${
      isShown
        ? 'after:origin-left after:scale-x-100'
        : 'after:origin-right after:scale-x-0 group-hover:after:origin-left group-hover:after:scale-x-100 group-focus-visible:after:origin-left group-focus-visible:after:scale-x-100'
    }`;

  const leagueNavItems: (NavDropdown | NavLink)[] = [
    {
      label: 'Competition',
      id: 'competition',
      items: [
        { label: 'VALORANT', href: getGameRoute('valorant') },
        { label: GAMES['team-fight-tactics']?.displayName || 'Teamfight Tactics', href: getGameRoute('team-fight-tactics') },
        { label: GAMES['league-of-legends']?.displayName || 'League of Legends', href: getGameRoute('league-of-legends') },
        { label: 'Past Seasons', href: ROUTES.archives, exact: true, separated: true },
      ],
    },
    {
      label: 'About',
      id: 'about',
      items: [
        { label: 'About the League', href: ROUTES.about, exact: true },
        { label: 'Leadership Team', href: ROUTES.leadership },
        { label: 'Careers', href: ROUTES.careers },
      ],
    },
    { label: 'Support EZE', id: 'support', href: ROUTES.sponsors },
    { label: 'Contact', id: 'contact', href: ROUTES.contact },
  ];

  return (
    <>
      {activeDropdown && (
        <div
          className="fixed inset-0 z-40 bg-transparent"
          onClick={() => setActiveDropdown(null)}
          aria-hidden="true"
        />
      )}
      <nav className="flex flex-col md:flex-row items-stretch md:items-center gap-2 md:gap-1 lg:gap-6 w-full">
      {leagueNavItems.map((item) => {
        if (!('items' in item)) {
          const isLinkActive = isSubItemActive(item);
          return (
            <AriaLink
              key={item.id}
              href={item.href}
              aria-current={isLinkActive ? 'page' : undefined}
              className={getButtonClass(isLinkActive)}
              onPress={handleLinkClick}
            >
              <span className={getUnderlineClass(isLinkActive)}>{item.label}</span>
            </AriaLink>
          );
        }

        const isOpen = activeDropdown === item.id;
        const isActive = isDropdownActive(item.items);

        return (
          <div key={item.id} className="relative">
            <MenuTrigger
              isOpen={isOpen}
              onOpenChange={(open) => setActiveDropdown(open ? item.id : null)}
            >
              <AriaButton className={getButtonClass(isActive, isOpen)}>
                <span className={getUnderlineClass(isActive || isOpen)}>{item.label}</span>
                <svg
                  className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                </svg>
              </AriaButton>

              {/* Same clipped corners as the CTA: a 1px outer layer stands in
                  for the border, which clip-path would otherwise cut off. */}
              <Popover
                placement="bottom start"
                offset={10}
                isNonModal
                className={`w-[calc(100%-2rem)] max-w-[calc(100vw-2rem)] md:w-64 z-50 flex flex-col p-px bg-white/15 outline-none animate-fade-in motion-reduce:animate-none ${CUT_CORNERS}`}
              >
                <div className={`min-h-0 overflow-y-auto bg-[#111111] ${CUT_CORNERS}`}>
                  <div className="h-0.5 bg-accent" aria-hidden="true" />
                  <Menu className="outline-none p-1.5">
                    {item.items.map((subItem) => {
                      const isSubActive = isSubItemActive(subItem);
                      return (
                        <Fragment key={subItem.href}>
                          {subItem.separated && <Separator className="mx-3 my-1.5 h-px bg-white/10" />}
                          <MenuItem
                            href={subItem.href}
                            textValue={subItem.label}
                            className={`group flex items-center justify-between gap-3 px-3 py-2 min-h-[44px] text-[15px] font-black tracking-wide rounded-md outline-none cursor-pointer transition-colors data-[focused]:bg-white/10 data-[focused]:text-accent data-[focus-visible]:ring-2 data-[focus-visible]:ring-inset data-[focus-visible]:ring-accent ${
                              isSubActive ? 'bg-accent/10 text-accent' : 'text-white'
                            }`}
                            onAction={handleLinkClick}
                          >
                            <span>
                              {subItem.label}
                              {/* MenuItem drops aria-current, so say it in the name. */}
                              {isSubActive && <span className="sr-only"> (current page)</span>}
                            </span>
                            <span
                              aria-hidden="true"
                              className={`text-accent transition-all duration-300 motion-reduce:transition-none ${
                                isSubActive
                                  ? 'opacity-100'
                                  : 'opacity-0 -translate-x-2 group-data-[focused]:opacity-100 group-data-[focused]:translate-x-0'
                              }`}
                            >
                              →
                            </span>
                          </MenuItem>
                        </Fragment>
                      );
                    })}
                  </Menu>
                </div>
              </Popover>
            </MenuTrigger>
          </div>
        );
      })}
    </nav>
    </>
  );
}
