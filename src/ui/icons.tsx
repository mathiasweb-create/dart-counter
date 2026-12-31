import {
  Building2, Clock, Divide, Dumbbell, Grid3x3, Scissors, ShieldAlert, Swords, Target, TrendingUp, Trophy,
} from 'lucide-preact';

const MODE_ICONS: Record<string, typeof Target> = {
  target: Target, grid: Grid3x3, scissors: Scissors, clock: Clock, building: Building2, swords: Swords,
  divide: Divide, trophy: Trophy, shield: ShieldAlert, 'trending-up': TrendingUp, dumbbell: Dumbbell,
};

export function ModeIcon({ icon, size = 24 }: { icon: string; size?: number }) {
  const I = MODE_ICONS[icon] ?? Target;
  return <I size={size} aria-hidden="true" />;
}
