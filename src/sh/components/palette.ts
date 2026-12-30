/**
 * Secret Hitler look: party colours and the icons used for roles, policies
 * and presidential powers. Tasteful on purpose: a shield and a skull, nothing else.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Policy, Power, SHRole } from '../types';

export type IconName = keyof typeof Ionicons.glyphMap;

export const SH_COLORS = {
  liberal: '#4f93e6',
  liberalLight: '#a9cdf7',
  liberalDeep: '#14294a',
  fascist: '#d8473f',
  fascistLight: '#f3a49d',
  fascistDeep: '#43110f',
  hitler: '#a32222',
  hitlerLight: '#e58b83',
  hitlerDeep: '#240606',
  president: '#e3c26f',
  ja: '#5da860',
  nein: '#d9534f',
};

interface Look {
  color: string;
  light: string;
  deep: string;
  icon: IconName;
  /** sht key for the name */
  name: string;
}

export const ROLE_LOOK: Record<SHRole, Look> = {
  liberal: {
    color: SH_COLORS.liberal,
    light: SH_COLORS.liberalLight,
    deep: SH_COLORS.liberalDeep,
    icon: 'shield',
    name: 'roleLiberal',
  },
  fascist: {
    color: SH_COLORS.fascist,
    light: SH_COLORS.fascistLight,
    deep: SH_COLORS.fascistDeep,
    icon: 'skull',
    name: 'roleFascist',
  },
  hitler: {
    color: SH_COLORS.hitler,
    light: SH_COLORS.hitlerLight,
    deep: SH_COLORS.hitlerDeep,
    icon: 'skull-sharp',
    name: 'roleHitler',
  },
};

export const POLICY_LOOK: Record<Policy, Look & { card: string }> = {
  liberal: { ...ROLE_LOOK.liberal, card: 'policyCardLiberal' },
  fascist: { ...ROLE_LOOK.fascist, card: 'policyCardFascist' },
};

export const POWER_ICON: Record<Power, IconName> = {
  investigate: 'search',
  special_election: 'person-add',
  peek: 'eye',
  execute: 'person-remove',
};

export const POWER_NAME: Record<Power, string> = {
  investigate: 'powerInvestigate',
  special_election: 'powerSpecial',
  peek: 'powerPeek',
  execute: 'powerExecute',
};
