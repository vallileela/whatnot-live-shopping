import { v4 as uuidv4 } from 'uuid';
import { Server } from 'socket.io';
import { db } from '../db.js';
import { NotificationItem } from '../types.js';

let ioRef: Server | null = null;

export function bindNotificationIO(io: Server): void {
  ioRef = io;
}

export function emitFeedRefresh(): void {
  ioRef?.to('feed:lobby').emit('feed:refresh');
}

export function pushNotification(params: {
  userId: string;
  type: NotificationItem['type'];
  title: string;
  body: string;
  link?: string;
}): NotificationItem {
  const item: NotificationItem = {
    id: uuidv4(),
    userId: params.userId,
    type: params.type,
    title: params.title,
    body: params.body,
    link: params.link || '/',
    isRead: false,
    createdAt: Date.now(),
  };

  db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, body, link, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `).run(item.id, item.userId, item.type, item.title, item.body, item.link, item.createdAt);

  ioRef?.to(`user:${item.userId}`).emit('notification:new', item);
  return item;
}
