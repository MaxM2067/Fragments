
import React from 'react';
import { THREE_D_ICON_ASSETS } from './iconAssets';
import { FLAG_ICON_ASSETS } from './flagAssets';
import {
  Dumbbell, Heart, Brain, Wallet, Sparkles,
  Coffee, Book, Droplets, Moon, Sun,
  Music, Camera, Bike, Pizza, Timer,
  Code, Gamepad2, Languages, Palette, GraduationCap,
  Footprints, Leaf, Pill, Bed, ShowerHead,
  Utensils, Stethoscope, Plane, Car, Cloud,
  TreePine, Wine, MessageCircle, Users, Briefcase,
  Target, Zap, Flame, Trophy, Smile,
  FlaskConical, Microscope, Atom, Library, Pencil,
  Cherry, Wind, Activity, BicepsFlexed, Swords,
  Palmtree, Map, Globe, Apple, Salad, ListTodo
} from 'lucide-react';

export const DEFAULT_CATEGORIES = [
  { id: 'cat-sports', name: 'Sports', color: '#94A3B8' },
  { id: 'cat-health', name: 'Health', color: '#38BDF8' },
  { id: 'cat-psyche', name: 'Psyche', color: '#A5B4FC' },
  { id: 'cat-finance', name: 'Finance', color: '#6366F1' },
  { id: 'cat-interests', name: 'Interests', color: '#475569' },
];

export const ICONS = [
  { id: 'dumbbell', component: <Dumbbell /> },
  { id: 'heart', component: <Heart /> },
  { id: 'brain', component: <Brain /> },
  { id: 'wallet', component: <Wallet /> },
  { id: 'sparkles', component: <Sparkles /> },
  { id: 'coffee', component: <Coffee /> },
  { id: 'book', component: <Book /> },
  { id: 'droplets', component: <Droplets /> },
  { id: 'moon', component: <Moon /> },
  { id: 'sun', component: <Sun /> },
  { id: 'music', component: <Music /> },
  { id: 'camera', component: <Camera /> },
  { id: 'bike', component: <Bike /> },
  { id: 'pizza', component: <Pizza /> },
  { id: 'timer', component: <Timer /> },
  { id: 'code', component: <Code /> },
  { id: 'gamepad', component: <Gamepad2 /> },
  { id: 'languages', component: <Languages /> },
  { id: 'palette', component: <Palette /> },
  { id: 'graduation', component: <GraduationCap /> },
  { id: 'footprints', component: <Footprints /> },
  { id: 'leaf', component: <Leaf /> },
  { id: 'pill', component: <Pill /> },
  { id: 'bed', component: <Bed /> },
  { id: 'shower', component: <ShowerHead /> },
  { id: 'utensils', component: <Utensils /> },
  { id: 'stethoscope', component: <Stethoscope /> },
  { id: 'plane', component: <Plane /> },
  { id: 'car', component: <Car /> },
  { id: 'cloud', component: <Cloud /> },
  { id: 'tree', component: <TreePine /> },
  { id: 'wine', component: <Wine /> },
  { id: 'message', component: <MessageCircle /> },
  { id: 'users', component: <Users /> },
  { id: 'briefcase', component: <Briefcase /> },
  { id: 'target', component: <Target /> },
  { id: 'zap', component: <Zap /> },
  { id: 'flame', component: <Flame /> },
  { id: 'trophy', component: <Trophy /> },
  { id: 'smile', component: <Smile /> },
  { id: 'flask', component: <FlaskConical /> },
  { id: 'microscope', component: <Microscope /> },
  { id: 'atom', component: <Atom /> },
  { id: 'library', component: <Library /> },
  { id: 'pencil', component: <Pencil /> },
  { id: 'cherry', component: <Cherry /> },
  { id: 'wind', component: <Wind /> },
  { id: 'activity', component: <Activity /> },
  { id: 'biceps', component: <BicepsFlexed /> },
  { id: 'swords', component: <Swords /> },
  { id: 'palmtree', component: <Palmtree /> },
  { id: 'map', component: <Map /> },
  { id: 'globe', component: <Globe /> },
  { id: 'apple', component: <Apple /> },
  { id: 'salad', component: <Salad /> },
  { id: 'task', component: <ListTodo /> },
];

const ImageIcon: React.FC<{ src: string; size?: number }> = ({ src, size = 28 }) => (
  <img src={src} alt="" aria-hidden="true" draggable={false} loading="lazy" decoding="async"
    width={Math.max(28, size)} height={Math.max(28, size)} style={{ objectFit: 'contain', flexShrink: 0 }} />
);

export const THREE_D_ICONS = THREE_D_ICON_ASSETS.map(asset => ({
  id: asset.id, name: asset.name, category: asset.category, component: <ImageIcon src={asset.src} />,
}));

export const FLAG_ICONS = FLAG_ICON_ASSETS.map(asset => ({
  id: asset.id, name: asset.name, component: <ImageIcon src={asset.src} />,
}));

export const isThreeDIcon = (id: string) => THREE_D_ICON_ASSETS.some(icon => icon.id === id);
export const isFlagIcon = (id: string) => FLAG_ICON_ASSETS.some(icon => icon.id === id);
export type IconCollection = 'outline' | '3d' | 'flags';
export const getIconCollection = (id: string): IconCollection => isFlagIcon(id) ? 'flags' : isThreeDIcon(id) ? '3d' : 'outline';
export const isImageIcon = (id: string) => getIconCollection(id) !== 'outline';

export const getIconById = (id: string) => {
  if (id === 'task') return <ListTodo />;
  return ICONS.find(icon => icon.id === id)?.component || THREE_D_ICONS.find(icon => icon.id === id)?.component || FLAG_ICONS.find(icon => icon.id === id)?.component || <Sparkles />;
};

/** Maximum timer duration in seconds (2 hours). Timer auto-stops after this. */
export const TIMER_MAX_DURATION_SECONDS = 2 * 60 * 60; // 7200s
