import path from 'path';
import { promises as fs } from 'fs';
import { getRealJid } from './identifier.js';
import { dfail } from './event/dfail.js';
import { metricsManager } from './metrics.js';
import { withTimeout } from './limiter.js';

global.albumStorage = global.albumStorage || new Map();
global.activeAlbumSessions = global.activeAlbumSessions || new Map();
global.experimentalCooldown = global.experimentalCooldown || new Map();
global._msgCaches = global._msgCaches || { chat: new Map(), group: new Map() };

const ALBUM_SESSION_TTL = 5000;
const ALBUM_STORAGE_TTL = 5 * 60 * 1000;
const ALBUM_MAX_ITEMS = 30;
const ALBUM_STORAGE_MAX = 300;
const METADATA_TIMEOUT = 5000;
const REALJID_TIMEOUT = 3000;
const LOCAL_DB_TTL = 5000;
const CHAT_CACHE_TTL = 4000;
const CHAT_CACHE_MAX = 1000;
const GROUP_INFO_TTL = 15000;
const GROUP_INFO_MAX = 500;
const MESSAGE_MAX_AGE = 15000;
const EXPERIMENTAL_GROUP = '120363412420888304@g.us';
const EXPERIMENTAL_NOTICE_COOLDOWN = 10000;
const LOCAL_DB_PATH = path.join(process.cwd(), 'database', 'local_db.json');
const ADMIN_ROLES = new Set(['admin', 'superadmin']);

const EXPERIMENTAL_NOTICE =
    `🧪 *FUNCIÓN EXPERIMENTAL*\n\n` +
    `Este comando está en desarrollo y no puede usarse fuera del grupo de desarrollo.\n\n` +
    `Las funciones experimentales solo están disponibles en grupos seleccionados.`;

const isExperimental = (cmd) => cmd?.experimental === true;
const isBlockedExperimental = (cmd, chatJid) => isExperimental(cmd) && chatJid !== EXPERIMENTAL_GROUP;

const cleanJid = (jid) => {
    if (!jid) return '';
    const [user, server] = jid.split('@');
    return `${user.split(':')[0]}@${server || 's.whatsapp.net'}`;
};

const digits = (value) => String(value || '').replace(/\D/g, '');

let _localDbCache = null;
let _localDbCacheAt = 0;
let _localDbPending = null;

async function getLocalDb() {
    if (Date.now() - _localDbCacheAt < LOCAL_DB_TTL) return _localDbCache;
    if (!_localDbPending) {
        _localDbPending = fs.readFile(LOCAL_DB_PATH, 'utf-8')
            .then((raw) => { _localDbCache = JSON.parse(raw); })
            .catch(() => {})
            .finally(() => {
                _localDbCacheAt = Date.now();
                _localDbPending = null;
            });
    }
    await _localDbPending;
    return _localDbCache;
}

function invalidateLocalDb() {
    _localDbCache = null;
    _localDbCacheAt = 0;
}

function invalidateChat(chatJid) {
    global._msgCaches.chat.delete(chatJid);
}

function invalidateGroupInfo(chatJid) {
    global._msgCaches.group.delete(chatJid);
}

global.invalidateChatCache = invalidateChat;
global.invalidateGroupInfo = invalidateGroupInfo;

if (!global._messageCleanupInterval) {
    let tick = 0;
    global._messageCleanupInterval = setInterval(() => {
        const now = Date.now();
        tick++;

        for (const [key, ts] of global.experimentalCooldown.entries()) {
            if (now - ts > 60000) global.experimentalCooldown.delete(key);
        }
        if (global.banCooldown) {
            for (const [key, ts] of global.banCooldown.entries()) {
                if (now - ts > 60000) global.banCooldown.delete(key);
            }
        }
        for (const [key, entry] of global._msgCaches.chat.entries()) {
            if (now - entry.at > CHAT_CACHE_TTL * 6) global._msgCaches.chat.delete(key);
        }
        for (const [key, entry] of global._msgCaches.group.entries()) {
            if (now - entry.at > GROUP_INFO_STALE) global._msgCaches.group.delete(key);
        }

        if (tick % 2 === 0) {
            for (const [key, session] of global.activeAlbumSessions.entries()) {
                if (now - session.lastTimestamp > ALBUM_SESSION_TTL * 12) global.activeAlbumSessions.delete(key);
            }
            for (const [key, list] of global.albumStorage.entries()) {
                if (!list?.length) {
                    global.albumStorage.delete(key);
                    continue;
                }
                const last = list[list.length - 1]?.timestamp || 0;
                if (now - last > ALBUM_STORAGE_TTL) global.albumStorage.delete(key);
            }
        }
    }, 30000);
    global._messageCleanupInterval.unref?.();
}

const groupInfoInflight = new Map();

const GROUP_INFO_STALE = 5 * 60 * 1000;

function fetchGroupInfo(conn, chatJid, cached) {
    let pending = groupInfoInflight.get(chatJid);
    if (pending) return pending;

    const cache = global._msgCaches.group;
    pending = withTimeout(conn.groupMetadata(chatJid), METADATA_TIMEOUT, null)
        .then((md) => {
            if (!md) return cached || null;
            const participants = md.participants || [];
            const admins = new Set();
            for (let i = 0; i < participants.length; i++) {
                const p = participants[i];
                const role = p.admin || (p.isSuperAdmin ? 'superadmin' : (p.isAdmin ? 'admin' : null));
                if (!ADMIN_ROLES.has(role)) continue;
                admins.add(digits(p.phoneNumber ? p.phoneNumber : p.id.split('@')[0]));
            }
            const info = { at: Date.now(), participants, admins };
            if (cache.size >= GROUP_INFO_MAX) cache.delete(cache.keys().next().value);
            cache.set(chatJid, info);
            return info;
        })
        .finally(() => groupInfoInflight.delete(chatJid));

    groupInfoInflight.set(chatJid, pending);
    return pending;
}

function loadGroupInfo(conn, chatJid) {
    const cached = global._msgCaches.group.get(chatJid);
    if (cached) {
        const age = Date.now() - cached.at;
        if (age < GROUP_INFO_TTL) return Promise.resolve(cached);
        if (age < GROUP_INFO_STALE) {
            fetchGroupInfo(conn, chatJid, cached).catch(() => {});
            return Promise.resolve(cached);
        }
    }
    return fetchGroupInfo(conn, chatJid, cached);
}

async function getGroupDataLive(conn, chatJid, cleanSenderId, botJid) {
    let md = null;
    try {
        md = await withTimeout(conn.groupMetadata(chatJid), METADATA_TIMEOUT, null);
    } catch (_) {
        md = null;
    }
    if (!md) return { participants: [], isAdmin: false, isBotAdmin: false };
    const participants = md.participants || [];
    const admins = new Set();
    for (let i = 0; i < participants.length; i++) {
        const p = participants[i];
        const role = p.admin || (p.isSuperAdmin ? 'superadmin' : (p.isAdmin ? 'admin' : null));
        if (!ADMIN_ROLES.has(role)) continue;
        admins.add(digits(p.phoneNumber ? p.phoneNumber : p.id.split('@')[0]));
    }
    return {
        participants,
        isAdmin: admins.has(digits(cleanSenderId.split('@')[0])),
        isBotAdmin: admins.has(digits(botJid.split('@')[0]))
    };
}

async function getChatData(chatJid) {
    const cache = global._msgCaches.chat;
    const now = Date.now();
    const hit = cache.get(chatJid);
    if (hit && now - hit.at < CHAT_CACHE_TTL) return hit.value;

    let chat = await global.Chat.findOne({ id: chatJid }).lean().catch(() => null);
    if (!chat) {
        chat = await global.Chat.create({
            id: chatJid, isBanned: false, welcome: false, muto: false,
            antiLink: true, antiLink2: false, antistatus: false, modoadmin: false,
            antisub: false, detect: true, antiBots: false, mutos: [], nsfw: false,
            autoresponder: false, antiToxic: false, warns: [], botAsignado: ''
        }).catch(() => null);
    }
    if (chat) {
        if (cache.size >= CHAT_CACHE_MAX) cache.delete(cache.keys().next().value);
        cache.set(chatJid, { at: now, value: chat });
    }
    return chat;
}

function trackAlbum(m) {
    try {
        const imgMsg = m.message?.imageMessage || m.msg?.imageMessage;
        const vidMsg = m.message?.videoMessage || m.msg?.videoMessage;
        const stkMsg = m.message?.stickerMessage || m.msg?.stickerMessage;
        const mediaMsg = imgMsg || vidMsg || stkMsg;
        if (!mediaMsg) return;

        const mediaType = imgMsg ? 'image' : vidMsg ? 'video' : 'sticker';
        const selfId = m.key?.id;
        const sender = m.sender;
        const chat = m.chat;
        const now = Date.now();

        const contextInfo = mediaMsg.contextInfo || m.msg?.contextInfo || {};
        const messageContext = m.message?.messageContextInfo || m.msg?.messageContextInfo || {};

        const explicitParentId = contextInfo.parentMessageKey?.id
            || contextInfo.associatedChildMessageKey?.id
            || messageContext.parentMessageKey?.id
            || messageContext.messageAssociation?.parentMessageKey?.id
            || null;

        const sessionKey = `${chat}_${sender}`;
        const activeSession = global.activeAlbumSessions.get(sessionKey);
        let albumParentId = explicitParentId;

        if (!albumParentId) {
            if (activeSession && (now - activeSession.lastTimestamp < 4000)) {
                albumParentId = activeSession.parentId;
                activeSession.lastTimestamp = now;
            } else {
                albumParentId = selfId;
                global.activeAlbumSessions.set(sessionKey, { parentId: selfId, lastTimestamp: now });
            }
        } else {
            global.activeAlbumSessions.set(sessionKey, { parentId: albumParentId, lastTimestamp: now });
        }

        const messageKey = imgMsg ? 'imageMessage' : vidMsg ? 'videoMessage' : 'stickerMessage';
        const itemData = {
            id: selfId,
            parentId: albumParentId,
            type: mediaType,
            mtype: m.mtype || messageKey,
            sender,
            caption: mediaMsg.caption || m.text || '',
            timestamp: now,
            msg: mediaMsg,
            message: m.message || { [messageKey]: mediaMsg }
        };

        let existingList = global.albumStorage.get(albumParentId);
        if (!existingList) {
            for (const [k, list] of global.albumStorage.entries()) {
                if (list.some((i) => i.parentId === albumParentId || i.id === albumParentId)) {
                    existingList = list;
                    albumParentId = k;
                    break;
                }
            }
        }
        if (!existingList) {
            existingList = [];
            global.albumStorage.set(albumParentId, existingList);
        }
        if (!existingList.some((item) => item.id === selfId) && existingList.length < ALBUM_MAX_ITEMS) {
            existingList.push(itemData);
        }
        global.albumStorage.set(albumParentId, existingList);
        global.albumStorage.set(selfId, existingList);

        while (global.albumStorage.size > ALBUM_STORAGE_MAX) {
            global.albumStorage.delete(global.albumStorage.keys().next().value);
        }
    } catch (_) {}
}

async function notifyExperimentalBlocked(conn, m) {
    const key = `${m.chat}_${m.sender}`;
    const now = Date.now();
    if (now - (global.experimentalCooldown.get(key) || 0) <= EXPERIMENTAL_NOTICE_COOLDOWN) return;
    global.experimentalCooldown.set(key, now);
    await conn.sendMessage(m.chat, { text: EXPERIMENTAL_NOTICE }, { quoted: m }).catch(() => null);
}

export async function message(m, chatUpdate) {
    this.uptime = this.uptime || Date.now();
    const conn = this;
    if (!m || !conn?.user) return;

    const botJid = cleanJid(conn.user.id);
    const currentChatJid = cleanJid(m.chat);
    if (!m.isGroup && currentChatJid === botJid) return;

    const mTimestamp = (m.messageTimestamp?.low || m.messageTimestamp || 0) * 1000;
    const isViewOnceMsg = !!m.isViewOnce || !!m.key?.isViewOnce || !!m.msg?.viewOnce;
    if (!isViewOnceMsg && mTimestamp > 0 && (Date.now() - mTimestamp > MESSAGE_MAX_AGE)) return;

    const sender = m.sender || '';
    if (!sender.endsWith('@s.whatsapp.net') && !sender.endsWith('@lid') && !sender.endsWith('@newsletter')) return;

    const isMainBot = botJid === (global.conn?.user?.id ? cleanJid(global.conn.user.id) : '');

    let realSenderId = m.sender;
    try {
        realSenderId = sender.endsWith('@lid')
            ? await withTimeout(getRealJid(conn, m.sender, m), REALJID_TIMEOUT, m.sender)
            : await getRealJid(conn, m.sender, m);
    } catch (_) {
        realSenderId = m.sender;
    }

    const localDb = await getLocalDb();

    let customPrefixes = null;
    if (localDb?.prefixes?.[botJid]) customPrefixes = localDb.prefixes[botJid];

    conn.settings = {
        prefix: customPrefixes || ['.', '#', '/', '!'],
        modulos: { antiprivado: false }
    };

    if (typeof m.text !== 'string') m.text = '';

    const activePrefixes = Array.isArray(conn.settings.prefix) ? conn.settings.prefix : [conn.settings.prefix];
    const usedPrefix = activePrefixes.find((p) => m.text.startsWith(p));

    const cleanSenderId = cleanJid(realSenderId);
    const senderNumber = cleanSenderId.split('@')[0];

    const isROwner = global.owner ? global.owner.some((ownerItem) => {
        if (!ownerItem) return false;
        if (Array.isArray(ownerItem)) return ownerItem[0] ? ownerItem[0].replace(/\D/g, '') === senderNumber : false;
        if (typeof ownerItem === 'string') return ownerItem.replace(/\D/g, '') === senderNumber;
        return false;
    }) : false;

    if (!m.fromMe && !String(m.chat || '').endsWith('@broadcast')) {
        try { metricsManager.trackSeen(m, realSenderId); } catch (_) {}
    }

    if (!m.isGroup && !m.chat.endsWith('@newsletter')) {
        if (m.fromMe) return;
        if (isMainBot && !isROwner) return;
    }

    trackAlbum(m);

    const isSelf = cleanSenderId === botJid || m.fromMe;

    let chat = null;
    let user = null;
    let initialUserSnapshot = null;

    try {
        if (m.isGroup && global.Chat) chat = await getChatData(m.chat);

        if (global.userCache && global.User) {
            user = global.userCache.get(realSenderId);
            if (!user && (usedPrefix || m.isGroup || m.chat.endsWith('@newsletter'))) {
                user = await global.User.findOne({ id: realSenderId }).lean().catch(() => null);
                if (!user && usedPrefix) {
                    user = await global.User.create({
                        id: realSenderId, name: m.pushName || 'Usuario',
                        warnAntiLink: 0, banned: false, lastSeen: new Date()
                    }).catch(() => null);
                }
                if (user) global.userCache.set(realSenderId, user);
            }
            if (user && usedPrefix) initialUserSnapshot = JSON.stringify(user);
        }
    } catch (_) {}

    const checkCmd = usedPrefix
        ? m.text.slice(usedPrefix.length).trim().split(/\s+/)[0].toLowerCase()
        : m.text.trim().split(/\s+/)[0].toLowerCase();

    const isPingSubbotsCmd = usedPrefix && (checkCmd === '22' || checkCmd === '2222');
    if (m.isGroup && isPingSubbotsCmd && isROwner) {
        try { metricsManager.trackProcessed(m, realSenderId); } catch (_) {}
        await conn.sendMessage(m.chat, { text: 'Activo' }, { quoted: m }).catch(() => null);
        return;
    }

    if (m.isGroup && chat?.botAsignado && chat.botAsignado !== botJid && !isMainBot) return;

    let participants = [];
    let isAdmin = false;
    let isBotAdmin = false;

    if (m.isGroup) {
        const liveData = await getGroupDataLive(conn, m.chat, cleanSenderId, botJid);
        participants = liveData.participants;
        isAdmin = liveData.isAdmin;
        isBotAdmin = liveData.isBotAdmin;
    }

    if (m.isGroup && chat && !isROwner) {
        if (chat.muto || (chat.mutos && chat.mutos.includes(realSenderId))) {
            if (isBotAdmin) {
                try { metricsManager.trackProcessed(m, realSenderId); } catch (_) {}
                await conn.sendMessage(m.chat, { delete: m.key }).catch(() => null);
                return;
            }
        }
    }

    if (m.isGroup && chat?.antisub && !isMainBot) return;

    try { metricsManager.trackProcessed(m, realSenderId); } catch (_) {}

    const beforeList = global.beforePlugins
        || (global.commands ? [...global.commands.values()].filter((p) => typeof p?.before === 'function') : []);

    if (beforeList.length) {
        const beforeCtx = {
            conn, isOwner: isROwner, chat, user, isROwner,
            isAdmin, isBotAdmin, participants, isSelf,
            settings: conn.settings || {}
        };
        for (const plugin of beforeList) {
            if (isBlockedExperimental(plugin, m.chat)) continue;
            try {
                const blockExecution = await plugin.before.call(conn, m, beforeCtx);
                if (blockExecution === true) return;
            } catch (_) {}
        }
    }

    let commandName = null;
    let cmd = null;

    if (global.commands) {
        if (global.commands.has(checkCmd)) {
            commandName = checkCmd;
            cmd = global.commands.get(checkCmd);
        } else if (global.aliases && global.aliases.has(checkCmd)) {
            commandName = global.aliases.get(checkCmd);
            cmd = global.commands.get(commandName);
        }
    }

    if (localDb?.vip === true && cmd) {
        const cmdCategory = (cmd.category || '').toUpperCase();
        const cmdFolder = (cmd.folder || '').toUpperCase();
        if (cmdCategory === 'SUBBOTS' || cmdFolder === 'SUBBOTS') return;
    }

    if (!isROwner && localDb) {
        const restrictedKey = localDb[checkCmd]
            ? checkCmd
            : (commandName && localDb[commandName] ? commandName : null);
        if (restrictedKey) {
            await conn.sendMessage(m.chat, {
                text: `⚠️ *COMANDO RESTRINGIDO*\n\n*Razón:* ${localDb[restrictedKey].razon}`
            }, { quoted: m }).catch(() => null);
            return;
        }
    }

    const isActualCommand = !!cmd;
    const esComandoLibre = cmd?.libre === true;

    if (!usedPrefix && !isActualCommand) return;
    if (!usedPrefix && isActualCommand && !esComandoLibre) return;

    const metricId = m.key?.id;
    const isRealAttempt = !!cmd;
    if (isRealAttempt) {
        try { metricsManager.trackCommandAttempt(commandName || checkCmd, realSenderId, m.chat, metricId); } catch (_) {}
    }

    const trackReject = () => {
        if (!isRealAttempt) return;
        try { metricsManager.trackRejection(commandName || checkCmd, metricId); } catch (_) {}
    };

    if (isBlockedExperimental(cmd, m.chat)) {
        trackReject();
        await notifyExperimentalBlocked(conn, m);
        return;
    }

    if (user?.banned && !isROwner) {
        trackReject();
        if (!global.banCooldown) global.banCooldown = new Map();
        const now = Date.now();
        if (now - (global.banCooldown.get(m.sender) || 0) > 30000) {
            global.banCooldown.set(m.sender, now);
            await conn.sendMessage(m.chat, {
                text: `⚠ *ACCESO RESTRINGIDO*${user.banReason ? `\n\n*Razón:* ${user.banReason}` : ''}`
            }, { quoted: m }).catch(() => null);
        }
        return;
    }

    if (m.isGroup && chat?.modoadmin && !isROwner && !isAdmin) {
        trackReject();
        return;
    }

    let noPrefix = usedPrefix ? m.text.slice(usedPrefix.length).trim() : m.text.trim();

    const isButtonInteraction = (m.mtype === 'templateButtonReplyMessage' || m.mtype === 'interactiveResponseMessage');
    if (!usedPrefix && isButtonInteraction) {
        noPrefix = noPrefix.startsWith('.') ? noPrefix.slice(1) : noPrefix;
    }

    const spaceIndex = noPrefix.search(/[\s\n]/);
    let command = '';
    let text = '';
    let args = [];

    if (spaceIndex === -1) {
        command = noPrefix.toLowerCase();
    } else {
        command = noPrefix.slice(0, spaceIndex).toLowerCase();
        text = noPrefix.slice(spaceIndex).trim();
        args = text.split(/\s+/).filter(Boolean);
    }

    if (!m.isGroup && !m.chat.endsWith('@newsletter') && conn.settings?.modulos?.antiprivado && isActualCommand && !isROwner && !isSelf) {
        trackReject();
        const txtAntiPrivado = `> ❒ *SISTEMA ANTI-PRIVADO*\n\nHola @${m.sender.split('@')[0]}, las funciones están disponibles únicamente en grupos.\n\n*Serás bloqueado automáticamente.*`;
        await conn.sendMessage(m.chat, {
            text: txtAntiPrivado,
            contextInfo: { mentionedJid: [m.sender] }
        }, { quoted: m }).catch(() => null);
        await conn.updateBlockStatus(realSenderId, 'block').catch(() => null);
        return;
    }

    if (chat?.isBanned && command !== 'bot' && command !== 'enable' && command !== 'onchat') {
        trackReject();
        return;
    }

    if (typeof global.isCommandAllowed === 'function' && global.commands && !global.isCommandAllowed(conn, commandName)) {
        trackReject();
        return;
    }

    if (!cmd) return;

    if (cmd.mainOnly && !isMainBot) {
        trackReject();
        await conn.sendMessage(m.chat, { text: '❒ Este comando solo funciona en el bot principal.' }, { quoted: m }).catch(() => null);
        return;
    }

    const permissions = {
        rowner: isROwner, owner: isROwner, group: m.isGroup,
        botAdmin: isBotAdmin, admin: isAdmin,
        private: !m.isGroup, self: isSelf || isROwner
    };

    if (cmd.nsfw && !chat?.nsfw) {
        trackReject();
        dfail('nsfw', m, conn);
        return;
    }

    for (const perm of ['rowner', 'owner', 'group', 'botAdmin', 'admin', 'private', 'self']) {
        if (cmd[perm] && !permissions[perm]) {
            trackReject();
            dfail(perm, m, conn);
            return;
        }
    }

    const finishCommand = () => {
        if (!m.isGroup) return;
        invalidateChat(m.chat);
        if (cmd.admin || cmd.botAdmin) invalidateGroupInfo(m.chat);
    };

    try {
        conn.readMessages([m.key]).catch(() => null);
        conn.sendPresenceUpdate('composing', m.chat).catch(() => null);

        const startTime = Date.now();

        if (cmd.run && typeof cmd.run === 'function') {
            await cmd.run.call(conn, m, {
                usedPrefix, noPrefix, args, command: checkCmd, text,
                conn, user, chat, isROwner, isAdmin, isBotAdmin,
                participants, isSelf, settings: conn.settings || {}
            });
        }

        const executionTime = Date.now() - startTime;
        try { metricsManager.trackCommandSuccess(commandName || checkCmd, executionTime, metricId); } catch (_) {}

        conn.sendPresenceUpdate('paused', m.chat).catch(() => null);
        finishCommand();

        if (user && usedPrefix && global.userCache) {
            global.userCache.set(realSenderId, user);
            if (initialUserSnapshot !== JSON.stringify(user) && typeof global.updateUser === 'function') {
                global.updateUser(realSenderId, user);
            }
        }
    } catch (e) {
        try { metricsManager.trackCommandFailure(commandName || checkCmd, metricId); } catch (_) {}
        conn.sendPresenceUpdate('paused', m.chat).catch(() => null);
        finishCommand();
        const errorReport = `❌ *ERROR INTERNO*\n\n` +
            `• *Comando:* ${commandName || 'Desconocido'}\n` +
            `• *Error:* ${e.message}\n\n` +
            `\`\`\`${e.stack}\`\`\``;
        try {
            await conn.sendMessage(m.chat, { text: errorReport }, { quoted: m });
        } catch (_) {}
    }
}

export { invalidateLocalDb, invalidateChat, invalidateGroupInfo };