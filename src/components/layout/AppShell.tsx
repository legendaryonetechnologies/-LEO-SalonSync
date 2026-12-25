import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarClock,
  Users,
  Scissors,
  UserCheck,
  Package,
  ReceiptIndianRupee,
  BarChart3,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  ChevronRight,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import { useSalonStore } from '../../store/useSalonStore';
import { hasPermission, ROLE_DEFINITIONS, ROLE_LIST } from '../../lib/permissions';
import { COMPANY_NAME, COMPANY_URL, formatDateTime, TAGLINE } from '../../lib/utils';
import type { ModuleKey } from '../../types/models';
import { BrandLogo } from '../ui/BrandLogo';
import { ToastContainer } from '../ui/ToastContainer';

interface NavGroup {
  label: string;
  items: { to: string; label: string; module: ModuleKey; icon: typeof LayoutDashboard }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Operations',
    items: [
      { to: '/', label: 'Dashboard', module: 'dashboard', icon: LayoutDashboard },
      { to: '/appointments', label: 'Appointments & Chairs', module: 'appointments', icon: CalendarClock },
      { to: '/customers', label: 'Customers', module: 'customers', icon: Users },
    ],
  },
  {
    label: 'Studio & Stock',
    items: [
      { to: '/services', label: 'Service Menu & Packages', module: 'services', icon: Scissors },
      { to: '/staff', label: 'Staff & Commission', module: 'staff', icon: UserCheck },
      { to: '/stock', label: 'Retail Stock', module: 'stock', icon: Package },
    ],
  },
  {
    label: 'Finance & Admin',
    items: [
      { to: '/billing', label: 'Billing & Memberships', module: 'billing', icon: ReceiptIndianRupee },
      { to: '/reports', label: 'Reports & Analytics', module: 'reports', icon: BarChart3 },
      { to: '/settings', label: 'Settings', module: 'settings', icon: Settings },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/customers': 'Customers',
  '/services': 'Service Menu & Packages',
  '/appointments': 'Appointments & Chairs',
  '/staff': 'Staff & Commission',
  '/stock': 'Retail Stock',
  '/billing': 'Billing & Memberships',
  '/reports': 'Reports & Analytics',
  '/settings': 'Settings',
};

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

  const currentRole = useSalonStore((s) => s.currentRole);
  const setRole = useSalonStore((s) => s.setRole);
  const settings = useSalonStore((s) => s.settings);
  const updateSettings = useSalonStore((s) => s.updateSettings);
  const branches = useSalonStore((s) => s.branches);
  const notifications = useSalonStore((s) => s.notifications);
  const markNotificationRead = useSalonStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = useSalonStore((s) => s.markAllNotificationsRead);

  const customers = useSalonStore((s) => s.customers);
  const appointments = useSalonStore((s) => s.appointments);
  const services = useSalonStore((s) => s.services);
  const stock = useSalonStore((s) => s.stock);
  const invoices = useSalonStore((s) => s.invoices);
  const staff = useSalonStore((s) => s.staff);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { label: string; sub: string; badge: string; to: string }[] = [];

    if (hasPermission(currentRole, 'customers', 'view')) {
      customers
        .filter((c) => c.name.toLowerCase().includes(q) || c.refId.toLowerCase().includes(q) || c.contact.includes(q))
        .slice(0, 3)
        .forEach((c) => results.push({ label: c.name, sub: `${c.refId} • ${c.contact}`, badge: 'Customer', to: `/customers?q=${encodeURIComponent(c.refId)}` }));
    }
    if (hasPermission(currentRole, 'appointments', 'view')) {
      appointments
        .filter((a) => a.refId.toLowerCase().includes(q) || a.serviceSnapshotName.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((a) => results.push({ label: a.refId, sub: `${a.serviceSnapshotName} • ${a.status}`, badge: 'Appt', to: `/appointments?q=${encodeURIComponent(a.refId)}` }));
    }
    if (hasPermission(currentRole, 'services', 'view')) {
      services
        .filter((s) => s.name.toLowerCase().includes(q) || s.refId.toLowerCase().includes(q))
        .slice(0, 2)
        .forEach((s) => results.push({ label: s.name, sub: `${s.refId} • ₹${s.price}`, badge: 'Service', to: `/services?q=${encodeURIComponent(s.refId)}` }));
    }
    if (hasPermission(currentRole, 'stock', 'view')) {
      stock
        .filter((s) => s.name.toLowerCase().includes(q) || s.sku.toLowerCase().includes(q))
        .slice(0, 2)
        .forEach((s) => results.push({ label: s.name, sub: `${s.sku} • ${s.onHand} on hand`, badge: 'Stock', to: `/stock?q=${encodeURIComponent(s.sku)}` }));
    }
    if (hasPermission(currentRole, 'billing', 'view')) {
      invoices
        .filter((i) => i.refId.toLowerCase().includes(q))
        .slice(0, 2)
        .forEach((i) => results.push({ label: i.refId, sub: `₹${i.totalPayable} • ${i.status}`, badge: 'Invoice', to: `/billing?q=${encodeURIComponent(i.refId)}` }));
    }
    if (hasPermission(currentRole, 'staff', 'view')) {
      staff
        .filter((st) => st.name.toLowerCase().includes(q) || st.refId.toLowerCase().includes(q))
        .slice(0, 2)
        .forEach((st) => results.push({ label: st.name, sub: `${st.refId} • ${st.roleTitle}`, badge: 'Staff', to: `/staff?q=${encodeURIComponent(st.refId)}` }));
    }
    return results.slice(0, 10);
  }, [searchQuery, currentRole, customers, appointments, services, stock, invoices, staff]);

  const currentTitle = ROUTE_TITLES[location.pathname] ?? 'Workspace';

  const renderNavContent = (isMobile = false) => (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-3.5 h-16 border-b border-ivory-300 dark:border-charcoal-800">
        <BrandLogo compact={!isMobile && collapsed} />
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-lg text-charcoal-500 hover:bg-ivory-200 dark:hover:bg-charcoal-800"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-charcoal-500 hover:bg-ivory-200 dark:hover:bg-charcoal-800 hidden lg:inline-flex"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5" aria-label="Main Navigation">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => hasPermission(currentRole, item.module, 'view'));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label}>
              {(!collapsed || isMobile) && (
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-charcoal-400 dark:text-charcoal-500">
                  {group.label}
                </div>
              )}
              <ul className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed && !isMobile ? item.label : undefined}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                            isActive
                              ? 'bg-rose-100/90 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200 border border-rose-200/80 dark:border-rose-800/70'
                              : 'text-charcoal-700 dark:text-charcoal-200 hover:bg-ivory-200/80 dark:hover:bg-charcoal-800 border border-transparent'
                          } ${collapsed && !isMobile ? 'justify-center' : ''}`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-ivory-300 dark:border-charcoal-800">
        {(!collapsed || isMobile) ? (
          <div className="text-[11px] text-charcoal-500 dark:text-charcoal-400 space-y-0.5">
            <div className="flex items-center gap-1.5 font-medium text-charcoal-700 dark:text-ivory-200">
              <ShieldCheck className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
              <span className="truncate">Demo Mode • Local Data</span>
            </div>
            <div className="truncate">
              Powered by{' '}
              <a
                href={COMPANY_URL}
                target="_blank"
                rel="noreferrer"
                className="text-rose-700 dark:text-rose-300 hover:underline font-medium"
              >
                {COMPANY_NAME}
              </a>
            </div>
            <div className="text-[10px] text-charcoal-400 truncate">{TAGLINE}</div>
          </div>
        ) : (
          <div className="flex justify-center" title={`Powered by ${COMPANY_NAME}`}>
            <ShieldCheck className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="h-screen overflow-hidden flex bg-ivory-100 dark:bg-charcoal-950 text-charcoal-900 dark:text-ivory-100 print:h-auto print:overflow-visible">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 h-full overflow-hidden bg-ivory-50 dark:bg-charcoal-900 border-r border-ivory-300 dark:border-charcoal-800 transition-all duration-200 no-print ${
          collapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-charcoal-950/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[82vw] h-full bg-ivory-50 dark:bg-charcoal-900 border-r border-ivory-300 dark:border-charcoal-800 shadow-2xl">
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden print:h-auto print:overflow-visible">
        {/* Top Header */}
        <header className="shrink-0 z-30 h-16 bg-ivory-50/95 dark:bg-charcoal-900/95 backdrop-blur border-b border-ivory-300 dark:border-charcoal-800 flex items-center justify-between gap-3 px-4 lg:px-6 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-charcoal-600 dark:text-ivory-200 hover:bg-ivory-200 dark:hover:bg-charcoal-800"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="hidden sm:flex items-center gap-1.5 text-xs text-charcoal-500 dark:text-charcoal-400 min-w-0">
              <span className="truncate font-medium text-charcoal-700 dark:text-ivory-200">
                {settings.businessName}
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate text-rose-700 dark:text-rose-300 font-semibold">{currentTitle}</span>
            </div>
            <div className="sm:hidden font-semibold text-sm truncate">{currentTitle}</div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Global Search */}
            <div ref={searchRef} className="relative hidden md:block">
              <Search className="h-3.5 w-3.5 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search customer, ref, SKU..."
                aria-label="Global search"
                className="w-56 lg:w-64 pl-8 pr-3 py-1.5 text-xs rounded-lg border border-ivory-300 dark:border-charcoal-700 bg-white dark:bg-charcoal-950 focus:border-rose-500"
              />
              {searchOpen && searchQuery.trim().length > 0 && (
                <div className="absolute right-0 mt-1.5 w-80 rounded-xl bg-white dark:bg-charcoal-900 border border-ivory-300 dark:border-charcoal-700 shadow-xl overflow-hidden z-40">
                  {searchResults.length === 0 ? (
                    <div className="p-3 text-xs text-charcoal-500">No matching records found.</div>
                  ) : (
                    <ul className="divide-y divide-ivory-200 dark:divide-charcoal-800 max-h-72 overflow-y-auto">
                      {searchResults.map((res, idx) => (
                        <li key={idx}>
                          <button
                            type="button"
                            onClick={() => {
                              navigate(res.to);
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-rose-50 dark:hover:bg-charcoal-800"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-charcoal-900 dark:text-ivory-100 truncate">
                                {res.label}
                              </div>
                              <div className="text-[11px] text-charcoal-500 truncate">{res.sub}</div>
                            </div>
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-ivory-200 dark:bg-charcoal-800 text-charcoal-600 dark:text-ivory-200 shrink-0">
                              {res.badge}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Branch Filter */}
            <div className="hidden xl:flex items-center gap-1.5 border border-ivory-300 dark:border-charcoal-700 bg-white dark:bg-charcoal-950 rounded-lg px-2 py-1">
              <Building2 className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
              <select
                aria-label="Filter by branch"
                value={settings.selectedBranchId}
                onChange={(e) => updateSettings({ selectedBranchId: e.target.value })}
                className="text-xs bg-transparent focus:ring-0 border-0 py-0.5 pr-1 text-charcoal-800 dark:text-ivory-100"
              >
                <option value="all" className="dark:bg-charcoal-900">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id} className="dark:bg-charcoal-900">
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Role Switcher */}
            <select
              aria-label="Switch demo role"
              value={currentRole}
              onChange={(e) => setRole(e.target.value as typeof currentRole)}
              className="text-xs rounded-lg border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 font-medium px-2.5 py-1.5"
              title={`Active Demo User: ${ROLE_DEFINITIONS[currentRole].actorName}`}
            >
              {ROLE_LIST.map((r) => (
                <option key={r.id} value={r.id} className="dark:bg-charcoal-900 text-charcoal-900 dark:text-ivory-100">
                  {r.label}
                </option>
              ))}
            </select>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg text-charcoal-600 dark:text-ivory-200 hover:bg-ivory-200 dark:hover:bg-charcoal-800"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 h-4 min-w-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-1.5 w-80 rounded-xl bg-white dark:bg-charcoal-900 border border-ivory-300 dark:border-charcoal-700 shadow-xl overflow-hidden z-40">
                  <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-ivory-200 dark:border-charcoal-800">
                    <span className="text-xs font-semibold">Alerts & Reminders</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] text-rose-700 dark:text-rose-300 hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-ivory-200 dark:divide-charcoal-800">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-charcoal-500 text-center">No alerts right now.</div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            markNotificationRead(n.id);
                            setNotifOpen(false);
                            navigate(n.targetPath);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 hover:bg-ivory-100 dark:hover:bg-charcoal-800 ${
                            !n.read ? 'bg-rose-50/50 dark:bg-rose-950/20' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-charcoal-900 dark:text-ivory-100">{n.title}</span>
                            {!n.read && <span className="h-2 w-2 rounded-full bg-rose-600 shrink-0" />}
                          </div>
                          <p className="text-[11px] text-charcoal-600 dark:text-charcoal-300 mt-0.5">{n.message}</p>
                          <p className="text-[10px] text-charcoal-400 mt-1">{formatDateTime(n.createdAt, settings.dateFormat)}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg text-charcoal-600 dark:text-ivory-200 hover:bg-ivory-200 dark:hover:bg-charcoal-800"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main
          ref={mainRef}
          className="flex-1 overflow-y-auto overflow-x-hidden p-4 lg:p-6 print:overflow-visible"
        >
          <div className="max-w-[1440px] mx-auto">{children}</div>
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}
