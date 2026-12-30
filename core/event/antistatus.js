import { jidNormalizedUser } from '@whiskeysockets/baileys';

const HANDLED_MAX = 500;
const handled = new Set();

const log = (...args) => console.info('[antistatus]', ...args);

const normalize = (jid) => {
    if (!jid || typeof jid !== 'string') return '';
    try {
        return jidNormalizedUser(jid);
    } catch (_) {
        return jid;
    }
};

const rememberId = (id) => {
    if (!id) return true;
    if (handled.has(id)) return false;
    handled.add(id);
    if (handled.size > HANDLED_MAX) handled.delete(handled.values().next().value);
    return true;
};

const isStatusMention = (message) => {
    if (!message || typeof message !== 'object') return false;
    if (message.groupStatusMentionMessage) return true;
    const protocol = message.protocolMessage;
    return Boolean(protocol && (protocol.type === 25 || protocol.type === 'STATUS_MENTION_MESSAGE'));
};

const isEnabled = async (conn, chatJid) => {
    if (!global.Chat || typeof global.Chat.findOne !== 'function') return false;
    const chat = await global.Chat.findOne({ id: chatJid }).catch(() => null);
    if (!chat || chat.isBanned) return false;
    if (!chat.antistatus) return false;

    const botJid = normalize(conn.user?.id || '');
    const isMainBot = botJid === normalize(global.conn?.user?.id || '');
    if (chat.antisub && !isMainBot) return false;

    return true;
};

const getMetadata = async (conn, chatJid) => {
    const cached = global.groupCache?.get(chatJid);
    if (cached?.participants) return cached;
    const fresh = await conn.groupMetadata(chatJid).catch(() => null);
    if (fresh && global.groupCache) global.groupCache.set(chatJid, fresh);
    return fresh;
};

const isAdminOf = (metadata, ids) => {
    const participants = metadata?.participants || [];
    return participants.some((p) => {
        if (!p?.admin) return false;
        const known = [p.id, p.lid, p.phoneNumber].filter(Boolean).map(normalize);
        return known.some((jid) => ids.includes(jid));
    });
};

const sendWarning = async (conn, chatJid, senderJid, groupName) => {
    const tag = `@${senderJid.split('@')[0]}`;
    const txt = `╭──────────────┄\n│〉 ᴀɴᴛɪ ᴇꜱᴛᴀᴅᴏꜱ\n│〉 ᴜꜱᴇʀ: ${tag}\n│〉 ɢʀᴜᴘᴏ: ${groupName}\n┝──────────────┄\n┝➠  ᴀᴠɪꜱᴏ\n│ ɴᴏ ꜱᴇ ᴘᴇʀᴍɪᴛᴇ ᴍᴇɴᴄɪᴏɴᴀʀ ᴇꜱᴛᴇ ɢʀᴜᴘᴏ ᴇɴ ᴇꜱᴛᴀᴅᴏꜱ\n│ ᴛᴜ ᴍᴇɴᴄɪᴏ́ɴ ꜰᴜᴇ ᴇʟɪᴍɪɴᴀᴅᴀ\n╰──────────────┄`;

    const botones = [
        { text: 'VER CANAL', url: 'https://whatsapp.com/channel/0029VbC195k9xVJWUtGQ2m29' }
    ];

    const defaultImage = typeof global.img === 'function' ? global.img(conn) : global.img;
    const opciones = {
        title: groupName,
        footer: global.developer,
        image: typeof defaultImage === 'string' && defaultImage.startsWith('http')
            ? { url: defaultImage }
            : (Buffer.isBuffer(defaultImage) ? defaultImage : { url: defaultImage }),
        mentions: [senderJid]
    };

    if (typeof conn.sendButtonMessage === 'function') {
        try {
            await conn.sendButtonMessage(chatJid, txt, botones, opciones);
            return;
        } catch (e) {
            log('error con botones:', e?.message || String(e));
        }
    }

    await conn.sendMessage(chatJid, { text: txt, mentions: [senderJid] });
};

export function observeAntiStatus(conn) {
    if (!conn?.ev) return;
    if (conn._antiStatusObserver) return;
    conn._antiStatusObserver = true;

    conn.ev.on('messages.upsert', async (upsert) => {
        const list = upsert?.messages;
        if (!Array.isArray(list) || !list.length) return;

        for (const msg of list) {
            try {
                if (!msg?.message || msg.key?.fromMe) continue;

                const chatJid = msg.key?.remoteJid;
                if (!chatJid || !chatJid.endsWith('@g.us')) continue;
                if (!isStatusMention(msg.message)) continue;
                if (!(await isEnabled(conn, chatJid))) continue;
                if (!rememberId(msg.key?.id)) continue;

                const rawIds = [msg.key?.participant, msg.key?.participantAlt, msg.participant, msg.sender];
                const ids = rawIds.filter(Boolean).map(normalize);

                const metadata = await getMetadata(conn, chatJid);
                if (!metadata) {
                    log('sin metadata del grupo, se omite', chatJid);
                    continue;
                }

                if (isAdminOf(metadata, ids)) continue;

                try {
                    await conn.sendMessage(chatJid, { delete: msg.key });
                } catch (e) {
                    log('error al borrar:', e?.message || String(e));
                }

                const senderJid = normalize(msg.key?.participantAlt || msg.key?.participant || '');
                if (senderJid) {
                    try {
                        await sendWarning(conn, chatJid, senderJid, metadata.subject || 'Grupo');
                    } catch (e) {
                        log('error al avisar:', e?.message || String(e));
                    }
                }
            } catch (e) {
                log('error:', e?.message || String(e));
            }
        }
    });
}