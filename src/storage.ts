// Saves the shop on the device. Every read/write is guarded: storage can be unavailable.

import { newGame, type GameState } from './game';

const KEY = 'eyeball-chef:save';

export function loadGame(): GameState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as GameState;
      if (s && s.v === 1) return s;
    }
  } catch {
    /* fall through to a new game */
  }
  return newGame();
}

export function saveGame(s: GameState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: the game still works, it just won't remember */
  }
}

export function hasSeenHelp(): boolean {
  try {
    return localStorage.getItem('eyeball-chef:help-seen') === '1';
  } catch {
    return false;
  }
}

export function markHelpSeen(): void {
  try {
    localStorage.setItem('eyeball-chef:help-seen', '1');
  } catch {
    /* ignore */
  }
}
