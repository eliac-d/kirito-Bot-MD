import path from 'path';
import fs from 'fs';
import v8 from 'v8';
import { DatabaseSync } from 'node:sqlite';
import { initAuthCreds, proto } from '@whiskeysockets/baileys';

const DB_DIR = path.resolve(process.cwd(), 'sessions');

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DB_DIR, 'subbots.db'));

db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA temp_store = MEMORY;
    PRAGMA cache_size = -2000;
    PRAGMA mmap_size = 0;
    PRAGMA journal_size_limit = 4194304;
    CREATE TABLE IF NOT EXISTS subbots (id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS kv (
        id TEXT NOT NULL,
        key TEXT NOT NULL,
        value BLOB NOT NULL,
        PRIMARY KEY (id, key)
    ) WITHOUT ROWID;
`);

const PERSISTED_KEY_TYPES = new Set([
    'session',
    'pre-key',
    'identity-key',
    'sender-key',
    'sender-key-memory',
    'app-state-sync-key',
    'app-state-sync-version',
    'tctoken'
]);

const KEEP_PATTERNS = [...PERSISTED_KEY_TYPES].map((t) => `${t}-%`);
const KEEP_CLAUSE = KEEP_PATTERNS.map(() => 'key LIKE ?').join(' OR ');

const sGet = db.prepare('SELECT value FROM kv WHERE id = ? AND key = ?');
const sPut = db.prepare('INSERT INTO kv (id, key, value) VALUES (?, ?, ?) ON CONFLICT(id, key) DO UPDATE SET value = excluded.value');
const sDel = db.prepare('DELETE FROM kv WHERE id = ? AND key = ?');
const sCount = db.prepare('SELECT COUNT(*) AS total FROM kv WHERE id = ?');
const sClear = db.prepare('DELETE FROM kv WHERE id = ?');
const sDelExceptCreds = db.prepare("DELETE FROM kv WHERE id = ? AND key <> 'creds'");
const sPurgeGarbage = db.prepare(`DELETE FROM kv WHERE id = ? AND key <> 'creds' AND NOT (${KEEP_CLAUSE})`);
const sAddId = db.prepare('INSERT OR IGNORE INTO subbots (id) VALUES (?)');
const sDelId = db.prepare('DELETE FROM subbots WHERE id = ?');
const sIds = db.prepare('SELECT id FROM subbots');

const CREDS_DEBOUNCE_MS = 500;
const pendingCreds = new Map();
let closed = false;

const encode = (value) => v8.serialize(value);

const decode = (raw) => {
    if (raw === undefined || raw === null) return undefined;
    try {
        return v8.deserialize(raw);
    } catch (_) {
        return undefined;
    }
};

const readValue = (id, key) => {
    const row = sGet.get(id, key);
    return row ? decode(row.value) : undefined;
};

const transaction = (fn) => {
    db.exec('BEGIN');
    try {
        fn();
        db.exec('COMMIT');
    } catch (e) {
        try { db.exec('ROLLBACK'); } catch (_) {}
        throw e;
    }
};

const flushCreds = (id) => {
    const entry = pendingCreds.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pendingCreds.delete(id);
    if (closed) return;
    try { sPut.run(id, 'creds', encode(entry.creds)); } catch (_) {}
};

const scheduleCreds = (id, creds) => {
    const entry = pendingCreds.get(id);
    if (entry) {
        entry.creds = creds;
        return;
    }
    const timer = setTimeout(() => flushCreds(id), CREDS_DEBOUNCE_MS);
    timer.unref?.();
    pendingCreds.set(id, { timer, creds });
};

const dropCreds = (id) => {
    const entry = pendingCreds.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pendingCreds.delete(id);
};

const flushAllCreds = () => {
    for (const id of [...pendingCreds.keys()]) flushCreds(id);
};

const unregisterSubBotId = (id) => {
    try { sDelId.run(String(id)); } catch (_) {}
};

export function createKeyCache(max = 256) {
    const store = new Map();
    return {
        get: (key) => {
            const value = store.get(key);
            if (value === undefined) return undefined;
            store.delete(key);
            store.set(key, value);
            return value;
        },
        set: (key, value) => {
            if (store.has(key)) store.delete(key);
            else if (store.size >= max) store.delete(store.keys().next().value);
            store.set(key, value);
        },
        del: (key) => { store.delete(key); },
        flushAll: () => { store.clear(); }
    };
}

export function clearSessionData(id) {
    const sid = String(id);
    dropCreds(sid);
    try { sClear.run(sid); } catch (_) {}
    unregisterSubBotId(sid);
}

export function purgeSessionGarbage(id) {
    return Number(sPurgeGarbage.run(String(id), ...KEEP_PATTERNS).changes);
}

export function purgeAllSessionsGarbage() {
    const result = {};
    for (const id of lmdbStore.getDBs()) {
        try {
            result[id] = purgeSessionGarbage(id);
        } catch (e) {
            result[id] = { error: e.message };
        }
    }
    return result;
}

export function purgeAllExceptCreds(id) {
    flushCreds(String(id));
    return Number(sDelExceptCreds.run(String(id)).changes);
}

export function purgeAllSubbotsExceptCreds() {
    const result = {};
    for (const id of lmdbStore.getDBs()) {
        try {
            result[id] = purgeAllExceptCreds(id);
        } catch (e) {
            result[id] = { error: e.message };
        }
    }
    return result;
}

export function startAutoPurge(intervalMs = 3 * 60 * 60 * 1000) {
    const timer = setInterval(() => {
        try {
            const result = purgeAllSessionsGarbage();
            let total = 0;
            for (const value of Object.values(result)) if (typeof value === 'number') total += value;
            db.exec('PRAGMA wal_checkpoint(PASSIVE)');
            console.log(`Limpieza SQLite DB: ${total} registros en ${Object.keys(result).length} sesiones`);
        } catch (e) {
            console.error('Error en limpieza DB:', e.message);
        }
    }, intervalMs);
    timer.unref?.();
    return () => clearInterval(timer);
}

export function registerSubBotId(id) {
    try { sAddId.run(String(id)); } catch (_) {}
}

export default function useLMDBAuthState(subbotId) {
    const sid = String(subbotId);

    flushCreds(sid);

    let creds = readValue(sid, 'creds');
    if (!creds) {
        creds = initAuthCreds();
        sPut.run(sid, 'creds', encode(creds));
    }

    const keys = {
        get: async (type, ids) => {
            const data = {};
            if (!PERSISTED_KEY_TYPES.has(type)) {
                for (const id of ids) data[id] = null;
                return data;
            }
            for (const id of ids) {
                let value = readValue(sid, `${type}-${id}`);
                if (type === 'app-state-sync-key' && value) {
                    value = proto.Message.AppStateSyncKeyData.fromObject(value);
                }
                data[id] = value ?? null;
            }
            return data;
        },
        set: async (data) => {
            transaction(() => {
                for (const category in data) {
                    if (!PERSISTED_KEY_TYPES.has(category)) continue;
                    const bucket = data[category];
                    for (const id in bucket) {
                        const value = bucket[id];
                        const key = `${category}-${id}`;
                        if (value) sPut.run(sid, key, encode(value));
                        else sDel.run(sid, key);
                    }
                }
            });
        }
    };

    return {
        state: { creds, keys },
        saveCreds: () => { scheduleCreds(sid, creds); },
        clearSession: () => { clearSessionData(sid); }
    };
}

export const lmdbStore = {
    getDBs: () => {
        try {
            return sIds.all().map((r) => String(r.id));
        } catch (_) {
            return [];
        }
    }
};

export function getLMDBDetails() {
    flushAllCreds();
    const records = [];
    for (const id of lmdbStore.getDBs()) {
        try {
            const creds = readValue(id, 'creds');
            records.push({
                id,
                registered: creds ? !!creds.registered : false,
                keysCount: Number(sCount.get(id).total)
            });
        } catch (e) {
            records.push({ id, error: e.message });
        }
    }
    return records;
}

export async function closeLMDB() {
    if (closed) return;
    flushAllCreds();
    closed = true;
    try {
        db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
        db.close();
    } catch (_) {}
}
