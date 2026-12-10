import { v4 as uuidv4 } from 'uuid';
import { Giveaway } from '../types.js';

interface InternalGiveaway extends Giveaway {
  entries: Map<string, string>; // userId -> username
}

export class GiveawayEngine {
  private byShow = new Map<string, InternalGiveaway>();

  getGiveaway(showId: string): Giveaway | null {
    const g = this.byShow.get(showId);
    if (!g) return null;
    return this.toPublic(g);
  }

  hasEntered(showId: string, userId: string): boolean {
    return Boolean(this.byShow.get(showId)?.entries.has(userId));
  }

  startGiveaway(showId: string, title: string): Giveaway {
    const giveaway: InternalGiveaway = {
      id: uuidv4(),
      showId,
      title: title.trim() || 'Follower Appreciation Giveaway',
      status: 'open',
      entryCount: 0,
      winnerId: null,
      winnerName: null,
      createdAt: Date.now(),
      entries: new Map(),
    };
    this.byShow.set(showId, giveaway);
    return this.toPublic(giveaway);
  }

  enterGiveaway(showId: string, userId: string, username: string): Giveaway {
    const g = this.byShow.get(showId);
    if (!g || g.status !== 'open') {
      throw new Error('No open giveaway in this show.');
    }
    if (!g.entries.has(userId)) {
      g.entries.set(userId, username);
      g.entryCount = g.entries.size;
    }
    return this.toPublic(g);
  }

  drawWinner(showId: string): Giveaway {
    const g = this.byShow.get(showId);
    if (!g || g.status !== 'open') {
      throw new Error('No open giveaway to draw.');
    }
    const pool = Array.from(g.entries.entries());
    g.status = 'drawn';
    if (pool.length > 0) {
      const [winnerId, winnerName] = pool[Math.floor(Math.random() * pool.length)];
      g.winnerId = winnerId;
      g.winnerName = winnerName;
    }
    return this.toPublic(g);
  }

  private toPublic(g: InternalGiveaway): Giveaway {
    const { entries: _entries, ...rest } = g;
    return rest;
  }
}
