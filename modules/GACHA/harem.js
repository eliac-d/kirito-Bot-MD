import * as db from '../../database/db_adapter.js';
import {
    loadCharacters,
    flattenCharacters
} from './gacha_utils.js';

async function resolveJid(conn, jid, m) {
    if (!jid) return jid;
    const resolved = typeof global.getRealJid === 'function'
        ? await Promise.resolve(global.getRealJid(conn, jid, m))
        : jid;
    return typeof resolved === 'string' && resolved.length > 0 ? resolved : jid;
}

export const haremCommand = {
    category: 'gacha',
    commands: {
        harem: {
            name: 'harem',
            alias: ['waifus', 'claims'],
            run: async (m, { conn, args }) => {
                const usedPrefix = m.prefix || (m.text?.match(/^[^\w\s]/) || ['.'])[0];
                const commandName = (m.text || '').trim().slice(usedPrefix.length).split(/\s+/)[0] || 'harem';
                try {
                    const targetRaw = m.mentionedJid?.[0] || m.quoted?.sender || m.sender;
                    const userId = await resolveJid(conn, targetRaw, m);
                    const senderJid = await resolveJid(conn, m.sender, m);
                    const isSelf = userId === senderJid;

                    const structure = await loadCharacters();
                    const allCharacters = flattenCharacters(structure);

                    const ownedSet = new Set();
                    const userData = db.getChatUser(m.chat, userId);
                    if (userData && userData.characters) {
                        let list = userData.characters;
                        if (typeof list === 'string') {
                            try { list = JSON.parse(list); } catch { list = []; }
                        }
                        if (Array.isArray(list)) for (const id of list) ownedSet.add(String(id));
                    }

                    const prefix = m.chat + '__';
                    const resolvedCache = new Map();
                    for (const c of Object.values(db.getCharacter() || {})) {
                        if (!c?.id || !String(c.id).startsWith(prefix) || !c.user) continue;
                        const baseId = String(c.id).slice(prefix.length);
                        if (ownedSet.has(baseId)) continue;
                        let owner = resolvedCache.get(c.user);
                        if (owner === undefined) {
                            owner = await resolveJid(conn, c.user, m);
                            resolvedCache.set(c.user, owner);
                        }
                        if (owner === userId) ownedSet.add(baseId);
                    }

                    const ownedIDs = [...ownedSet];
                    const shownName = userId.split('@')[0];

                    if (ownedIDs.length === 0) {
                        const replyText = isSelf ? 'ꕥ No tienes personajes reclamados.' : `✖ *@${shownName}* no tiene personajes reclamados.`;
                        return conn.sendMessage(m.chat, { text: replyText, mentions: [userId] }, { quoted: m });
                    }

                    const items = ownedIDs.map(id => {
                        const chatChar = db.getCharacter(prefix + id);
                        const globalChar = db.getCharacter(id);
                        const jsonRec = allCharacters.find(c => String(c.id) === String(id));
                        const rawValue = chatChar?.value ?? globalChar?.value ?? jsonRec?.value ?? 0;
                        return {
                            id,
                            value: Number(rawValue) || 0,
                            name: jsonRec?.name || chatChar?.name || globalChar?.name || `ID:${id}`
                        };
                    });
                    items.sort((a, b) => b.value - a.value);

                    const numericArgs = args.filter(arg => /^\d+$/.test(arg));
                    const page = parseInt(numericArgs[numericArgs.length - 1]) || 1;
                    const perPage = 64;
                    const totalPages = Math.ceil(items.length / perPage);
                    if (page < 1 || page > totalPages) {
                        return m.reply(`✘ Página no válida. Hay un total de *${totalPages}* páginas.`);
                    }

                    const start = (page - 1) * perPage;
                    const end = Math.min(start + perPage, items.length);
                    let message = `✰ Personajes reclamados ✎\n`;
                    message += `➤ Usuario: *@${shownName}*\n`;
                    message += `웃 Personajes: *(${items.length})*\n\n`;
                    for (let i = start; i < end; i++) {
                        message += `» *${items[i].name}* (*${items[i].value}*)\n`;
                    }
                    message += `\n✎ _Página *${page}* de *${totalPages}*_`;
                    if (page < totalPages) {
                        const nameArgs = args.filter(arg => !/^\d+$/.test(arg) && !arg.startsWith('@')).join(' ');
                        message += `\n> Usa *${usedPrefix}${commandName} ${nameArgs} ${page + 1}* para ver la siguiente página.`;
                    }

                    await conn.sendMessage(m.chat, { image: { url: img(conn) }, caption: message.trim(), mentions: [userId] }, { quoted: m });
                } catch (e) {
                    await m.reply(`> An unexpected error occurred while executing command *${usedPrefix}${commandName}*. Please try again or contact support if the issue persists.\n> [Error: *${e.message}*]`);
                }
            }
        }
    }
};
