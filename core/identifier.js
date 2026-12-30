import { jidNormalizedUser } from '@whiskeysockets/baileys';

const metadataPromises = new Map();
const lidCache = new Map();
const LID_CACHE_MAX = 5000;
const WA_SERVER = '@s.whatsapp.net';

const remember = (lid, jid) => {
    if (lidCache.size >= LID_CACHE_MAX) lidCache.delete(lidCache.keys().next().value);
    lidCache.set(lid, jid);
    return jid;
};

const fetchMetadata = (conn, chatId) => {
    let promise = metadataPromises.get(chatId);
    if (!promise) {
        promise = Promise.resolve()
            .then(() => conn.groupMetadata(chatId))
            .catch(() => null)
            .finally(() => metadataPromises.delete(chatId));
        metadataPromises.set(chatId, promise);
    }
    return promise;
};

export async function getRealJid(conn, jid, m) {
    const target = jid || m?.key?.participant || m?.key?.remoteJid || m?.participant || conn?.user?.id;
    if (!target) return jid ? jidNormalizedUser(jid) : '';
    if (!target.endsWith('@lid')) return jidNormalizedUser(target);

    const cached = lidCache.get(target);
    if (cached) return cached;

    const sender = m?.key?.participant || m?.key?.remoteJid || m?.participant;
    if (target === sender) {
        const remoteAlt = m?.key?.remoteJidAlt;
        if (remoteAlt?.includes(WA_SERVER)) return remember(target, jidNormalizedUser(remoteAlt));
        const participantAlt = m?.key?.participantAlt;
        if (participantAlt?.includes(WA_SERVER)) return remember(target, jidNormalizedUser(participantAlt));
    }

    const chatId = m?.chat || m?.key?.remoteJid || m?.message?.remoteJid;
    if (chatId?.endsWith('@g.us')) {
        let metadata = global.groupCache?.get?.(chatId);
        if (!metadata && typeof conn?.groupMetadata === 'function') metadata = await fetchMetadata(conn, chatId);
        const participants = metadata?.participants;
        if (participants) {
            for (let i = 0; i < participants.length; i++) {
                const p = participants[i];
                if (p.id !== target && p.lid !== target) continue;
                if (p.phoneNumber) {
                    const num = p.phoneNumber;
                    return remember(target, jidNormalizedUser(num.includes('@') ? num : `${num}${WA_SERVER}`));
                }
                if (p.id && !p.id.endsWith('@lid')) return remember(target, jidNormalizedUser(p.id));
                break;
            }
        }
    }

    return jidNormalizedUser(target);
}

export async function resolveMentions(conn, mentions, m) {
    if (!mentions || !mentions.length) return [];
    const unique = [...new Set(mentions)];
    const resolved = await Promise.all(unique.map((jid) => getRealJid(conn, jid, m)));
    const map = new Map(unique.map((jid, i) => [jid, resolved[i]]));
    return mentions.map((jid) => map.get(jid));
}

export function cleanNumber(jid) {
    if (!jid) return '';
    const index = jid.indexOf('@');
    const cleanStr = index !== -1 ? jid.slice(0, index) : String(jid);
    return cleanStr.replace(/\D/g, '');
}

global.getRealJid = getRealJid;
global.resolveMentions = resolveMentions;
global.cleanNumber = cleanNumber;
