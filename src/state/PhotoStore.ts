// The photo album. Pictures are far too big for the save, so they live in this browser's IndexedDB and outlast a new game.
// The only file that touches indexedDB (enforced by eslint.config.js). A browser that refuses gets null or false, never an error.
import type { AlbumEntry } from '../systems/PhotoFrame';
import { cutCaption } from '../systems/PhotoFrame';

export interface NewPhoto { day: number; caption: string; group: AlbumEntry['group']; picture: Blob }
export interface Photo extends NewPhoto { id: number }

/** Where the photos are kept. Every call either finishes completely or throws. */
export interface PhotoShelf {
  all(): Promise<unknown[]>;
  /** Adds the photo, and takes `instead` away in the same step. Resolves to its id. */
  add(photo: NewPhoto, instead?: number): Promise<number>;
  put(photo: Photo): Promise<void>;
  remove(id: number): Promise<void>;
}

const DB = 'jeju-fishing-photos', TABLE = 'photos';
/** A browser that doesn't answer in this time counts as refusing. */
const OPEN_MS = 4000;

function openShelf(): Promise<PhotoShelf> {
  return new Promise((ok, no) => {
    const late = setTimeout(() => no(new Error('IndexedDB did not open')), OPEN_MS);
    const ask = indexedDB.open(DB, 1);
    ask.onupgradeneeded = () => { ask.result.createObjectStore(TABLE, { keyPath: 'id', autoIncrement: true }); };
    ask.onerror = () => { clearTimeout(late); no(ask.error); };
    ask.onsuccess = () => {
      clearTimeout(late);
      const db = ask.result;
      // Lets another tab upgrade the album instead of waiting on this one.
      db.onversionchange = () => db.close();
      const run = <T>(mode: IDBTransactionMode, work: (t: IDBObjectStore) => IDBRequest<T>): Promise<T> => new Promise((done, fail) => {
        const tx = db.transaction(TABLE, mode), req = work(tx.objectStore(TABLE));
        // A full disk only shows up when the transaction ends, so nothing counts as stored before that.
        tx.oncomplete = () => done(req.result);
        tx.onabort = tx.onerror = () => fail(tx.error ?? req.error);
      });
      ok({
        all: () => run('readonly', (t) => t.getAll() as IDBRequest<unknown[]>),
        add: (photo, instead) => run('readwrite', (t) => { if (instead !== undefined) t.delete(instead); return t.add(photo); }).then(Number),
        put: async (photo) => { await run('readwrite', (t) => t.put(photo)); },
        remove: async (id) => { await run('readwrite', (t) => t.delete(id)); },
      });
    };
  });
}

/** A stored row, or null when it can't be shown. */
function readPhoto(row: unknown): Photo | null {
  const r = row as Partial<Photo> | null;
  if (!r || typeof r.id !== 'number' || !(r.picture instanceof Blob)) return null;
  return { id: r.id, day: Math.max(1, Math.floor(Number(r.day)) || 1), caption: cutCaption(String(r.caption ?? '')), group: r.group === 1 ? 1 : 2, picture: r.picture };
}

export class PhotoStore {
  private shelf: PhotoShelf | null = null;
  constructor(private readonly open: () => Promise<PhotoShelf> = openShelf) {}

  private async with<T, F>(work: (shelf: PhotoShelf) => Promise<T>, refused: F): Promise<T | F> {
    try { return await work(this.shelf ??= await this.open()); } catch { this.shelf = null; return refused; }
  }
  /** Every photo on this device, or null when the browser won't say. */
  list(): Promise<Photo[] | null> {
    return this.with(async (s) => (await s.all()).map(readPhoto).filter((p): p is Photo => p !== null), null);
  }
  /** Keep a new photo, in place of `instead` when given. Null when the browser won't store it. */
  keep(photo: NewPhoto, instead?: number): Promise<Photo | null> {
    const kept = { ...photo, caption: cutCaption(photo.caption) };
    return this.with(async (s) => ({ ...kept, id: await s.add(kept, instead) }), null);
  }
  reword(photo: Photo, caption: string): Promise<boolean> {
    return this.with(async (s) => { await s.put({ ...photo, caption: cutCaption(caption) }); return true; }, false);
  }
  remove(id: number): Promise<boolean> {
    return this.with(async (s) => { await s.remove(id); return true; }, false);
  }
}

export const photoStore = new PhotoStore();
