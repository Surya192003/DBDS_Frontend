import { Injectable, inject } from '@angular/core';
import { HttpBackend, HttpClient } from '@angular/common/http';
import { firstValueFrom, forkJoin } from 'rxjs';

export type Role = 'ADMIN' | 'INSTRUCTOR' | 'STUDENT';
export type ContentStatus = 'PUBLISHED' | 'DRAFT' | 'HIDDEN';
export type ClassCategory = 'KIDS' | 'TEENS' | 'ADULTS';

export interface MockConfig {
  latencyMs: number;
  persist: boolean;
  /** Force an error for matching requests, e.g. { method: 'GET', path: 'classes', status: 500, message: 'Boom' } */
  forcedErrors: { method: string; path: string; status: number; message: string }[];
}

export interface MockState {
  users: any[];
  classes: any[];
  attendance: any[];
  groups: any[];
  payments: any[];
  posts: any[];
  announcements: any[];
  registrations: any[];
  tagLogs: any[];
  settings: any;
  config: MockConfig;
}

const BASE = 'assets/mock-data';
// v4: bumped because seed shape changed (status on posts/announcements, class_category on classes)
const STORAGE_KEY = 'dbds-mock-db-v4';
const PERSISTED: (keyof MockState)[] = [
  'users', 'classes', 'attendance', 'groups', 'payments',
  'posts', 'announcements', 'registrations', 'tagLogs', 'settings'
];

export const addDays = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

export const nextId = (arr: any[]): number =>
  arr.reduce((m, x) => Math.max(m, x.id ?? 0), 0) + 1;

/** In-memory database seeded from /assets/mock-data/*.json (optionally persisted to localStorage). */
@Injectable({ providedIn: 'root' })
export class MockDb {
  // HttpBackend bypasses interceptors, so loading JSON never loops back into the mock interceptor.
  private http = new HttpClient(inject(HttpBackend));
  private loading?: Promise<void>;
  state!: MockState;

  constructor() {
    (window as any).resetMockData = () => this.reset();
  }

  ready(): Promise<void> {
    return (this.loading ??= this.load());
  }

  persist(): void {
    if (!this.state.config.persist) return;
    try {
      const snap: any = {};
      PERSISTED.forEach(k => (snap[k] = this.state[k]));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
    } catch {
      /* quota or private mode: stay in-memory only */
    }
  }

  /** Discards session changes and reloads from the JSON files. */
  reset(): void {
    localStorage.removeItem(STORAGE_KEY);
    location.reload();
  }

  private async load(): Promise<void> {
    const get = <T>(f: string) => this.http.get<T>(`${BASE}/${f}.json`);
    const loaded = await firstValueFrom(
      forkJoin({
        users: get<any[]>('users'),
        classes: get<any[]>('classes'),
        attendance: get<any[]>('attendance'),
        groups: get<any[]>('groups'),
        payments: get<any[]>('payments'),
        posts: get<any[]>('posts'),
        announcements: get<any[]>('announcements'),
        registrations: get<any[]>('registrations'),
        tagLogs: get<any[]>('tag-logs'),
        settings: get<any>('settings'),
        config: get<MockConfig>('mock-config'),
      })
    );
    // __ORIGIN__ in seed files becomes the app's own origin (keeps absolute asset URLs working offline)
    const seed: any = JSON.parse(JSON.stringify(loaded).split('__ORIGIN__').join(location.origin));

    // Relative dates keep "upcoming" and "past" classes meaningful whenever the app is opened.
    seed.classes = seed.classes.map(({ dayOffset, ...c }: any) => ({
      ...c,
      class_date: addDays(dayOffset)
    }));

    // Default content status if a seed row omits it
    seed.posts = (seed.posts ?? []).map((p: any) => ({ status: 'PUBLISHED', ...p }));
    seed.announcements = (seed.announcements ?? []).map((a: any) => ({ status: 'PUBLISHED', ...a }));

    // Default class_category if a seed row omits it
    seed.classes = seed.classes.map((c: any) => ({ class_category: 'ADULTS', ...c }));

    seed.tagLogs = seed.tagLogs.map((t: any) => {
      const date = seed.classes.find((c: any) => c.id === t.class_id)?.class_date;
      return {
        id: t.id,
        class_id: t.class_id,
        instructor_id: t.instructor_id,
        tag_in_at: `${date}T${t.tag_in_time}:00.000Z`,
        tag_out_at: t.tag_out_time ? `${date}T${t.tag_out_time}:00.000Z` : null,
      };
    });

    seed.attendance = seed.attendance.map((a: any) => ({
      marked_at: new Date().toISOString(),
      is_present: a.status !== 'ABSENT',
      ...a
    }));

    this.state = seed as MockState;

    if (seed.config.persist) {
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
        if (saved) {
          PERSISTED.forEach(k => saved[k] !== undefined && ((this.state as any)[k] = saved[k]));
        }
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }
  }
}