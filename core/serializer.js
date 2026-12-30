import { jidNormalizedUser, getContentType, downloadContentFromMessage, generateWAMessageFromContent, prepareWAMessageMedia, generateWAMessage, jidDecode } from '@whiskeysockets/baileys';
import { getRealJid } from './identifier.js';
import fs from 'fs';
import { Buffer } from 'buffer';
import axios from 'axios';

global.getRealJid = getRealJid;
global.albumStorage = global.albumStorage || new Map();

const DEFAULT_PROFILE = 'https://cdn.dixhub.one/me/bigq_20260904-c91x-69qx-b919.jpg';

const cleanAlbumItems = (conn, list) => {
    if (!Array.isArray(list)) return [];
    return list.map((item) => {
        const rawMessage = item.message || (item.mtype ? { [item.mtype]: item.msg } : {});
        const mtype = item.mtype || getContentType(rawMessage || {}) || 'imageMessage';
        const msg = item.msg || rawMessage?.[mtype] || {};
        return {
            ...item,
            id: item.id || item.key?.id,
            parentId: item.parentId,
            mtype,
            msg,
            message: rawMessage,
            mediaKey: !!msg?.mediaKey,
            download: () => conn.downloadM(msg, mtype.replace('Message', ''))
        };
    });
};

const findAlbum = (conn, ids) => {
    const storage = global.albumStorage;
    if (!storage || !ids.length) return [];
    for (const id of ids) {
        if (storage.has(id)) return cleanAlbumItems(conn, storage.get(id));
    }
    for (const list of storage.values()) {
        if (Array.isArray(list) && list.some((i) => ids.includes(String(i.id)) || ids.includes(String(i.parentId)))) {
            return cleanAlbumItems(conn, list);
        }
    }
    return [];
};

const initConn = (conn) => {
    conn._smsgInitialized = true;
    conn.generateWAMessageFromContent = generateWAMessageFromContent;
    conn.prepareWAMessageMedia = prepareWAMessageMedia;
    conn.generateWAMessage = generateWAMessage;
    conn.upload = conn.upload || conn.waUploadToServer || (async () => ({}));

    conn.downloadM = async (message, type) => {
        if (!message) return Buffer.alloc(0);
        try {
            const stream = await downloadContentFromMessage(message, type);
            const chunks = [];
            for await (const chunk of stream) chunks.push(chunk);
            return Buffer.concat(chunks);
        } catch {
            return Buffer.alloc(0);
        }
    };

    conn.getFile = async (PATH, save) => {
        let res, data;
        try {
            if (Buffer.isBuffer(PATH)) {
                data = PATH;
            } else if (typeof PATH === 'string' && PATH.startsWith('data:')) {
                data = Buffer.from(PATH.split(',')[1], 'base64');
            } else if (typeof PATH === 'string' && PATH.startsWith('http')) {
                res = await axios.get(PATH, { responseType: 'stream' });
                data = res.data;
            } else {
                data = await fs.promises.readFile(PATH);
            }
            const mime = res?.headers?.['content-type'] || 'image/png';
            const filename = `file_${Date.now()}.${mime.split('/')[1] || 'bin'}`;
            if (save) {
                const writer = fs.createWriteStream(filename);
                if (data.pipe) data.pipe(writer);
                else await fs.promises.writeFile(filename, data).catch(() => null);
            }
            return { res, filename, data, mime };
        } catch {
            return { res: null, filename: '', data: Buffer.alloc(0), mime: 'application/octet-stream' };
        }
    };

    conn.sendFile = async (jid, path, filename = '', caption = '', quoted, ptt = false, options = {}) => {
        try {
            const { data, mime } = await conn.getFile(path, false);
            const mtype = /webp/.test(mime) ? 'sticker' : /image/.test(mime) ? 'image' : /video/.test(mime) ? 'video' : /audio/.test(mime) ? (ptt ? 'ptt' : 'audio') : 'document';
            const content = data.pipe ? { stream: data } : data;
            return await conn.sendMessage(conn.decodeJid(jid), {
                [mtype]: content, caption, mimetype: mime, fileName: filename,
                contextInfo: { mentionedJid: options.mentions || conn.parseMention(caption) || [], ...options.contextInfo },
                ...options
            }, { quoted, ...options });
        } catch {
            return null;
        }
    };

    conn.decodeJid = (jid) => {
        if (!jid) return '';
        if (typeof jid === 'object') {
            jid = jid._serialized || jid.id || (jid.user && jid.server ? `${jid.user}@${jid.server}` : '');
        }
        if (typeof jid !== 'string') return '';
        if (/:\d+@/gi.test(jid)) {
            const decode = jidDecode(jid) || {};
            return (decode?.user && decode?.server) ? `${decode.user}@${decode.server}` : jidNormalizedUser(jid);
        }
        return jidNormalizedUser(jid);
    };

    conn.profile = async (jid) => {
        try {
            const result = await conn.query({
                tag: 'iq',
                attrs: { target: jid, to: '@s.whatsapp.net', type: 'get', xmlns: 'w:profile:picture' },
                content: [{ tag: 'picture', attrs: { type: 'image', query: 'url' } }]
            });
            return result?.content?.[0]?.attrs?.url || DEFAULT_PROFILE;
        } catch {
            return DEFAULT_PROFILE;
        }
    };

    conn.parseMention = (text = '') => {
        if (typeof text !== 'string') return [];
        return [...text.matchAll(/@([0-9]{5,16}|0)/g)].map((v) => `${v[1]}@s.whatsapp.net`);
    };

    conn.reply = (jid, text = '', quoted, options = {}) => {
        const cleanText = String(text).trim();
        return conn.sendMessage(conn.decodeJid(jid), {
            text: cleanText,
            contextInfo: { mentionedJid: conn.parseMention(cleanText), ...options.contextInfo }
        }, { quoted, ...options }).catch(() => null);
    };

    if (conn.groupMetadata && !conn.patchedGroupMetadata) {
        const originalGroupMetadata = conn.groupMetadata.bind(conn);
        conn.groupMetadataRaw = originalGroupMetadata;
        conn.groupMetadata = async (jid) => {
            const metadata = await originalGroupMetadata(jid).catch(() => null);
            if (metadata && Array.isArray(metadata.participants)) {
                if (metadata.ownerPn) metadata.owner = metadata.ownerPn;
                if (metadata.subjectOwnerPn) metadata.subjectOwner = metadata.subjectOwnerPn;
                const list = metadata.participants;
                const processed = new Array(list.length);
                for (let i = 0; i < list.length; i++) {
                    const p = { ...list[i] };
                    const originalId = p.id;
                    const realJid = p.phoneNumber || conn.decodeJid(originalId);
                    p.id = realJid;
                    p.phoneNumber = p.phoneNumber || realJid;
                    if (originalId?.endsWith('@lid')) p.lid = originalId;
                    processed[i] = p;
                }
                metadata.participants = processed;
            }
            return metadata;
        };
        conn.patchedGroupMetadata = true;
    }
};

const extractText = (m) => {
    let rawText = '';
    if (m.mtype === 'interactiveResponseMessage') {
        const rawParams = m.message.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
        if (rawParams) {
            const indexId = rawParams.indexOf('"id":"');
            if (indexId !== -1) {
                const start = indexId + 6;
                const end = rawParams.indexOf('"', start);
                rawText = rawParams.slice(start, end);
            }
        }
        if (!rawText) rawText = m.message.interactiveResponseMessage?.nativeFlowResponseMessage?.name || m.msg?.body?.text || '';
    } else if (m.mtype === 'listResponseMessage') {
        rawText = m.msg.singleSelectReply?.selectedRowId || '';
    } else if (m.mtype === 'templateButtonReplyMessage') {
        rawText = m.msg.selectedId || '';
    } else {
        rawText = m.msg?.text || m.msg?.caption || m.msg?.contentText || m.message?.conversation || m.msg?.selectedDisplayText || m.msg?.title || '';
    }
    return String(rawText || '').trim();
};

export const smsg = async (conn, m) => {
    if (!m) return m;
    if (!conn._smsgInitialized) initConn(conn);

    if (m.key) {
        m.id = m.key.id;
        m.isBaileys = m.id.startsWith('BAE5') || m.id.length === 16;
        m.chat = conn.decodeJid(m.key.remoteJid);
        if (typeof m.chat !== 'string') m.chat = String(m.chat || '');
        if (!m.chat) {
            console.error('┃ [SERIALIZER] remoteJid inválido:', JSON.stringify(m.key.remoteJid));
            return m;
        }
        m.fromMe = m.key.fromMe;
        m.isGroup = m.chat.endsWith('@g.us');
        const botId = conn.user?.id ? conn.decodeJid(conn.user.id) : '';
        m.author = conn.decodeJid(m.key.participant || m.key.remoteJid || m.participant || botId);
        m.sender = m.author;

        const storedContact = conn.contacts?.[m.sender];
        const dbName = global.db?.data?.users?.[m.sender]?.name;
        m.pushName = m.fromMe
            ? (conn.settings?.botName || 'bot')
            : (m.pushName || m.verifiedName || storedContact?.name || storedContact?.notify || dbName || 'Usuario');

        m.reply = (text, chat = m.chat, options = {}) => conn.reply(conn.decodeJid(chat), text, m, options);
        m.react = (emoji) => emoji ? conn.sendMessage(m.chat, { react: { text: emoji, key: m.key } }).catch(() => null) : undefined;
    }

    if (!m.message) return m;

    if (m.message.ephemeralMessage) m.message = m.message.ephemeralMessage.message;

    m.mtype = getContentType(m.message);
    if (m.mtype === 'protocolMessage' || m.mtype === 'senderKeyDistributionMessage') return m;
    m.msg = m.message[m.mtype];
    if (!m.msg) return m;

    const ctx = m.msg.contextInfo;

    m.isAlbum = m.mtype === 'albumMessage' || !!m.message?.albumMessage || ctx?.quotedMessage?.albumMessage !== undefined;
    m.text = extractText(m);
    m.download = () => conn.downloadM(m.msg, m.mtype.replace('Message', ''));

    m.parentId = ctx?.parentMessageKey?.id || ctx?.associatedChildMessageKey?.id || null;
    if (!m.parentId && (m.mtype === 'albumMessage' || !!m.message?.albumMessage)) m.parentId = m.id;

    m.getAlbum = () => findAlbum(conn, [m.parentId, m.id, ctx?.stanzaId].filter(Boolean).map(String));

    m.mentionedJid = ctx?.mentionedJid ? ctx.mentionedJid.map((jid) => conn.decodeJid(jid)) : [];

    if (!ctx?.quotedMessage) {
        m.quoted = null;
        return m;
    }

    const botId = conn.user?.id ? conn.decodeJid(conn.user.id) : '';
    const qParticipant = conn.decodeJid(ctx.participant || '');
    let qMsg = ctx.quotedMessage;
    if (qMsg.ephemeralMessage) qMsg = qMsg.ephemeralMessage.message;

    const qStanzaId = ctx.stanzaId;
    let qParentId = ctx.parentMessageKey?.id
        || ctx.associatedChildMessageKey?.id
        || ctx.quotedMessage?.messageContextInfo?.messageAssociation?.parentMessageKey?.id
        || null;

    if (!qParentId && (getContentType(qMsg) === 'albumMessage' || !!qMsg.albumMessage)) qParentId = qStanzaId;

    const quoted = {
        key: { remoteJid: m.chat, fromMe: qParticipant === botId, id: qStanzaId, participant: qParticipant },
        chat: m.chat,
        message: qMsg,
        contextInfo: ctx,
        id: qStanzaId,
        parentId: qParentId
    };

    quoted.mtype = getContentType(quoted.message);
    quoted.msg = quoted.message[quoted.mtype];
    quoted.isAlbum = quoted.mtype === 'albumMessage' || !!qMsg.albumMessage || !!ctx.parentMessageKey;
    m.quoted = quoted;

    if (quoted.msg) {
        quoted.text = String(quoted.msg?.text || quoted.msg?.caption || quoted.msg?.contentText || quoted.message?.conversation || '').trim();
        quoted.sender = qParticipant;

        const quotedContact = conn.contacts?.[qParticipant];
        const quotedDbName = global.db?.data?.users?.[qParticipant]?.name;

        quoted.pushName = quoted.key.fromMe
            ? (conn.settings?.botName || 'bot')
            : (quotedContact?.name || quotedContact?.notify || quotedDbName || (qParticipant === m.sender ? m.pushName : 'Usuario'));

        quoted.download = () => conn.downloadM(quoted.msg, quoted.mtype.replace('Message', ''));
        quoted.getAlbum = () => findAlbum(conn, [quoted.parentId, quoted.id, ctx.stanzaId].filter(Boolean).map(String));
    }

    return m;
};
