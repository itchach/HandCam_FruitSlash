/**
 * leaderboard.js
 * Manages Top 10 Career Fair leaderboard persistence via LocalStorage.
 */

const STORAGE_KEY = 'fruit_slash_leaderboard_v1';
const MAX_ENTRIES = 10;

export class LeaderboardManager {
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.sort((a, b) => b.score - a.score).slice(0, MAX_ENTRIES);
    } catch {
      return [];
    }
  }

  saveScore({ name, score, fruitsSliced }) {
    const entries = this.load();
    const prevHigh = entries.length > 0 ? entries[0].score : 0;

    entries.push({
      name: String(name || 'Player').trim().slice(0, 18) || 'Player',
      score: Math.max(0, Math.round(score)),
      fruitsSliced: Math.max(0, Math.round(fruitsSliced)),
      date: new Date().toISOString(),
    });

    entries.sort((a, b) => b.score - a.score);
    const top10 = entries.slice(0, MAX_ENTRIES);

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(top10));
    } catch {
      // Ignore storage quota errors
    }

    const highestScore = top10.length > 0 ? top10[0].score : score;
    const isNewHighScore = score > prevHigh && score > 0;
    return { top10, highestScore, isNewHighScore };
  }

  getHighestScore() {
    const entries = this.load();
    return entries.length > 0 ? entries[0].score : 0;
  }
}
