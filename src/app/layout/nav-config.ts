export interface NavItem {
  label: string;
  path: string;
  icon: string;
  minRole: 'all' | 'manager' | 'admin';
  /** Pin this item directly in the mobile bottom nav bar */
  bottomNav?: boolean;
  /** Primary items lead the sidebar; the rest live under "More". */
  section: 'primary' | 'more';
  /** Optional live badge, resolved by the nav components. */
  badge?: 'approvals';
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Home',
    path: '/dashboard',
    icon: 'heroHome',
    minRole: 'all',
    bottomNav: true,
    section: 'primary',
  },
  {
    label: 'Houses',
    path: '/properties',
    icon: 'heroBuildingOffice2',
    minRole: 'all',
    bottomNav: true,
    section: 'primary',
  },
  {
    label: 'Inbox',
    path: '/inbox',
    icon: 'heroInbox',
    minRole: 'all',
    bottomNav: true,
    section: 'primary',
  },
  {
    label: 'Money',
    path: '/expenses',
    icon: 'heroBanknotes',
    minRole: 'manager',
    bottomNav: true,
    section: 'primary',
    badge: 'approvals',
  },
  {
    label: 'Ask',
    path: '/ask',
    icon: 'heroSparkles',
    minRole: 'all',
    bottomNav: true,
    section: 'primary',
  },
  {
    label: 'Guaranteed Payments',
    path: '/guaranteed-payments',
    icon: 'heroClock',
    minRole: 'manager',
    section: 'more',
  },
  {
    label: 'Documents',
    path: '/documents',
    icon: 'heroDocumentText',
    minRole: 'all',
    section: 'more',
  },
  {
    label: 'Tenants',
    path: '/tenants',
    icon: 'heroUsers',
    minRole: 'all',
    section: 'more',
  },
  {
    label: 'Audit',
    path: '/audit',
    icon: 'heroClipboardDocumentList',
    minRole: 'all',
    section: 'more',
  },
  { label: 'Settings', path: '/settings', icon: 'heroCog6Tooth', minRole: 'manager', section: 'more' },
  { label: 'Admin', path: '/admin', icon: 'heroUserGroup', minRole: 'admin', section: 'more' },
];
