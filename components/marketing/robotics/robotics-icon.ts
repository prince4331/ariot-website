import {
  Combine,
  Cpu,
  Eye,
  Factory,
  Layers,
  Navigation,
  Radar,
  ScanSearch,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import type { ContentIconKey, FeatureStatus } from '@/lib/content/robotics-content-schema';

const ICON_MAP: Record<ContentIconKey, LucideIcon> = {
  layers: Layers,
  radar: Radar,
  combine: Combine,
  eye: Eye,
  navigation: Navigation,
  truck: Truck,
  'scan-search': ScanSearch,
  factory: Factory,
  cpu: Cpu,
};

export function resolveContentIcon(key: ContentIconKey): LucideIcon {
  return ICON_MAP[key] ?? Cpu;
}

export const FEATURE_STATUS_BADGE: Record<
  FeatureStatus,
  { label: string; variant: 'cyan' | 'steel' | 'success' | 'warning' }
> = {
  IMPLEMENTED: { label: 'Implemented', variant: 'success' },
  IN_DEVELOPMENT: { label: 'In development', variant: 'cyan' },
  PLANNED: { label: 'Planned', variant: 'steel' },
  NOT_VERIFIED: { label: 'Not verified', variant: 'warning' },
};
