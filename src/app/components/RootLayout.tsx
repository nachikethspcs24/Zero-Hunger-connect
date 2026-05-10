import { useState, useEffect, useCallback } from 'react';
import { Outlet, useLocation, Link, useNavigate } from 'react-router';
import {
  Home, Package, Search, Map, FileText, Truck, User,
  TrendingUp, BookOpen, Bell, LogOut, CheckCheck, Trash2,
  Gift, MessageSquare, CheckCircle, XCircle, Bike, MoreHorizontal, X,
} from 'lucide-react';
import { getCurrentUser, logout } from '../utils/auth';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { notificationsAPI } from '../services/api';
import { formatTimeAgo } from '../utils/helpers';

interface AppNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  link: string;
  createdAt: string;
}

const typeIcon: Record<string, JSX.Element> = {
  new_donation:       <Gift        className="w-4 h-4 text-green-600  flex-shrink-0 mt-0.5" />,
  request_received:   <MessageSquare className="w-4 h-4 text-blue-600  flex-shrink-0 mt-0.5" />,
  request_accepted:   <CheckCircle className="w-4 h-4 text-green-600  flex-shrink-0 mt-0.5" />,
  request_rejected:   <XCircle     className="w-4 h-4 text-red-500   flex-shrink-0 mt-0.5" />,
  delivery_assigned:  <Bike        className="w-4 h-4 text-purple-600 flex-shrink-0 mt-0.5" />,
  delivery_completed: <CheckCheck  className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />,
};

export function RootLayout() {
  const location = useLocation();
  const navigate  = useNavigate();
  const user = getCurrentUser();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount]     = useState(0);
  const [notifOpen, setNotifOpen]         = useState(false);
  const [moreOpen, setMoreOpen]           = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await notificationsAPI.getAll();
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30_000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  const handleNotifOpenChange = async (isOpen: boolean) => {
    setNotifOpen(isOpen);
    if (isOpen && unreadCount > 0) {
      setUnreadCount(0);
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      try { await notificationsAPI.markAllAsRead(); } catch { /* best-effort */ }
    }
  };

  const handleClearAll = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await notificationsAPI.clearAll();
      setNotifications([]);
      setUnreadCount(0);
    } catch { /* ignore */ }
  };

  const handleNotificationClick = (n: AppNotification) => {
    setNotifOpen(false);
    if (n.link) navigate(n.link);
  };

  const handleLogout = () => {
    setMoreOpen(false);
    logout();
  };

  // ── Navigation definitions ────────────────────────────────────────────────

  const allNav = [
    { name: 'Dashboard', href: '/',           icon: Home },
    { name: 'Donate',    href: '/donate',     icon: Package,    roles: ['donor', 'ngo'] },
    { name: 'Browse',    href: '/browse',     icon: Search },
    { name: 'Map',       href: '/map',        icon: Map },
    { name: 'Requests',  href: '/requests',   icon: FileText },
    { name: 'Deliveries',href: '/deliveries', icon: Truck,      roles: ['volunteer'] },
    { name: 'Impact',    href: '/impact',     icon: TrendingUp },
    { name: 'Guidelines',href: '/guidelines', icon: BookOpen },
  ];

  const visibleNav = allNav.filter(
    item => !item.roles || item.roles.includes(user?.role || '')
  );

  // Primary bottom-tab items (up to 4 role-specific + "More" slot = 5 total)
  const primaryItems = (() => {
    const home     = visibleNav.find(n => n.href === '/');
    const browse   = visibleNav.find(n => n.href === '/browse');
    const requests = visibleNav.find(n => n.href === '/requests');
    // Role-specific centre tab
    let centre = visibleNav.find(n => n.href === '/donate');         // donors / NGO
    if (!centre) centre = visibleNav.find(n => n.href === '/deliveries'); // volunteer
    if (!centre) centre = visibleNav.find(n => n.href === '/map');        // receiver / others

    return [home, browse, centre, requests].filter(Boolean) as typeof allNav;
  })();

  const primaryHrefs = new Set(primaryItems.map(n => n.href));
  const moreItems    = visibleNav.filter(n => !primaryHrefs.has(n.href));

  const isActive = (href: string) =>
    href === '/' ? location.pathname === '/' : location.pathname.startsWith(href);

  return (
    <div className="min-h-screen bg-gradient-to-b from-green-50 to-orange-50">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 lg:h-16">

            {/* Logo */}
            <Link to="/" className="flex items-center space-x-2 min-w-0">
              <div className="w-9 h-9 lg:w-10 lg:h-10 bg-gradient-to-br from-green-500 to-orange-500 rounded-full flex items-center justify-center flex-shrink-0">
                <Package className="w-5 h-5 lg:w-6 lg:h-6 text-white" />
              </div>
              <div className="hidden sm:block min-w-0">
                <h1 className="font-bold text-lg lg:text-xl text-gray-900 leading-tight">Zero Hunger Connect</h1>
                <p className="text-xs text-gray-500">Ending food waste, feeding hope</p>
              </div>
              <span className="sm:hidden font-bold text-base text-gray-900">ZH Connect</span>
            </Link>

            {/* Right side: notifications + avatar */}
            <div className="flex items-center space-x-1 sm:space-x-3">

              {/* Notifications Bell */}
              <DropdownMenu open={notifOpen} onOpenChange={handleNotifOpenChange}>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="relative p-2 h-10 w-10 text-gray-600 hover:text-gray-900">
                    <Bell className="w-5 h-5" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 h-5 w-5 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80 sm:w-96 max-h-[480px] overflow-hidden flex flex-col p-0">
                  <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between flex-shrink-0">
                    <div>
                      <h3 className="font-semibold text-gray-900">Notifications</h3>
                      <p className="text-xs text-gray-500">
                        {notifications.length === 0 ? 'All caught up!' : `${notifications.length} notification${notifications.length !== 1 ? 's' : ''}`}
                      </p>
                    </div>
                    {notifications.length > 0 && (
                      <Button variant="ghost" size="sm" className="text-xs text-red-500 hover:text-red-700 hover:bg-red-50 h-7 px-2" onClick={handleClearAll}>
                        <Trash2 className="w-3 h-3 mr-1" /> Clear all
                      </Button>
                    )}
                  </div>
                  <div className="overflow-y-auto flex-1">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-10 text-center">
                        <Bell className="w-10 h-10 mx-auto mb-3 text-gray-300" />
                        <p className="text-sm text-gray-500 font-medium">No notifications yet</p>
                        <p className="text-xs text-gray-400 mt-1">You'll be notified about donations and requests</p>
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <DropdownMenuItem
                          key={n.id}
                          className={`cursor-pointer px-4 py-3 border-b border-gray-100 last:border-0 focus:bg-gray-50 ${!n.read ? 'bg-blue-50/60 hover:bg-blue-50' : 'hover:bg-gray-50'}`}
                          onClick={() => handleNotificationClick(n)}
                        >
                          <div className="flex items-start gap-3 w-full">
                            <div className="mt-0.5">{typeIcon[n.type] ?? <Bell className="w-4 h-4 text-gray-400 flex-shrink-0" />}</div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <p className={`text-sm leading-snug ${!n.read ? 'font-semibold text-gray-900' : 'font-medium text-gray-800'}`}>{n.title}</p>
                                {!n.read && <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0 mt-1.5" />}
                              </div>
                              <p className="text-xs text-gray-600 mt-0.5 leading-relaxed line-clamp-2">{n.message}</p>
                              <p className="text-xs text-gray-400 mt-1">{formatTimeAgo(n.createdAt)}</p>
                            </div>
                          </div>
                        </DropdownMenuItem>
                      ))
                    )}
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Profile Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="flex items-center space-x-2 px-2 h-10">
                    <img
                      src={user?.avatar || 'https://api.dicebear.com/7.x/avataaars/svg?seed=default'}
                      alt={user?.name}
                      className="w-8 h-8 rounded-full object-cover"
                    />
                    <span className="hidden sm:inline text-sm font-medium">{user?.name}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem asChild>
                    <Link to="/profile" className="cursor-pointer">
                      <User className="w-4 h-4 mr-2" /> Profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-red-600">
                    <LogOut className="w-4 h-4 mr-2" /> Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      {/* ── Main layout ────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 lg:py-6">
        <div className="flex gap-6">

          {/* Desktop Sidebar */}
          <aside className="hidden lg:block w-64 flex-shrink-0">
            <nav className="space-y-1 bg-white rounded-lg shadow-sm p-4 sticky top-20">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    className={`flex items-center px-4 py-3 rounded-lg transition-colors ${active ? 'bg-green-100 text-green-700 font-medium' : 'text-gray-700 hover:bg-gray-100'}`}
                  >
                    <Icon className="w-5 h-5 mr-3 flex-shrink-0" />
                    {item.name}
                  </Link>
                );
              })}
            </nav>
          </aside>

          {/* Page Content — extra bottom padding on mobile for the bottom nav */}
          <main className="flex-1 min-w-0 pb-24 lg:pb-0">
            <Outlet />
          </main>
        </div>
      </div>

      {/* ── Mobile Bottom Navigation Bar ───────────────────────────────────── */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-200"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex items-stretch h-16">
          {primaryItems.map((item) => {
            const Icon  = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.name}
                to={item.href}
                className={`flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors min-h-[44px] ${active ? 'text-green-600' : 'text-gray-500 hover:text-gray-700'}`}
              >
                <Icon className={`w-6 h-6 ${active ? 'text-green-600' : ''}`} />
                <span className="text-[10px] font-medium leading-tight">{item.name}</span>
                {active && <span className="absolute bottom-0 h-0.5 w-8 rounded-full bg-green-500" />}
              </Link>
            );
          })}

          {/* More button */}
          <button
            className="flex-1 flex flex-col items-center justify-center gap-0.5 text-gray-500 hover:text-gray-700 min-h-[44px] transition-colors"
            onClick={() => setMoreOpen(true)}
          >
            <MoreHorizontal className="w-6 h-6" />
            <span className="text-[10px] font-medium leading-tight">More</span>
          </button>
        </div>
      </nav>

      {/* ── More Sheet (mobile) ─────────────────────────────────────────────── */}
      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/40" onClick={() => setMoreOpen(false)} />

          {/* Sheet */}
          <div
            className="relative bg-white rounded-t-2xl shadow-xl"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-gray-300" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
              <h3 className="font-semibold text-gray-900">More</h3>
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => setMoreOpen(false)}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            {/* Secondary nav items */}
            <div className="px-4 py-3 grid grid-cols-3 gap-3">
              {moreItems.map((item) => {
                const Icon   = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    onClick={() => setMoreOpen(false)}
                    className={`flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl transition-colors ${active ? 'bg-green-100 text-green-700' : 'bg-gray-50 text-gray-700 hover:bg-gray-100'}`}
                  >
                    <Icon className="w-6 h-6" />
                    <span className="text-xs font-medium text-center leading-tight">{item.name}</span>
                  </Link>
                );
              })}

              {/* Profile tile */}
              <Link
                to="/profile"
                onClick={() => setMoreOpen(false)}
                className={`flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl transition-colors ${location.pathname === '/profile' ? 'bg-green-100 text-green-700' : 'bg-gray-50 text-gray-700 hover:bg-gray-100'}`}
              >
                <User className="w-6 h-6" />
                <span className="text-xs font-medium">Profile</span>
              </Link>
            </div>

            {/* Logout */}
            <div className="px-4 pb-4">
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 transition-colors font-medium text-sm"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
