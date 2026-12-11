import {
  Bell,
  CheckCircle2,
  FileSpreadsheet,
  LayoutDashboard,
  UserCircle2,
} from 'lucide-react';

export const BENDAHARA_MENU = [
  {
    items: [
      { label: 'Dashboard', to: '/dashboard/bendahara', icon: LayoutDashboard, end: true },
    ],
  },
  {
    heading: 'PENCAIRAN & OTORISASI',
    items: [
      { label: 'ACC Pencairan', to: '/dashboard/bendahara/acc', icon: CheckCircle2 },
      { label: 'Rekap Pencairan', to: '/dashboard/bendahara/rekap', icon: FileSpreadsheet },
    ],
  },
  {
    heading: 'SISTEM',
    items: [
      { label: 'Notifikasi', to: '/dashboard/bendahara/notifikasi', icon: Bell, showBadge: true },
      { label: 'Profil Saya', to: '/dashboard/bendahara/profil', icon: UserCircle2 },
    ],
  },
];
