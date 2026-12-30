import * as db from '../../database/db_adapter.js';
import {
    loadCharacters,
    getCharacterById,
    getUserById
} from './gacha_utils.js';

function resolveName(jid) {
    const raw = getUserById(jid)?.name?.trim();
    if (raw && raw !== 'Usuario') return `*${raw}*`;
    return `@${String(jid).split('@')[0]}`;
}

async function resolveJid(conn, jid, m) {
    const resolved = typeof global.getRealJid === 'function'
        ? await Promise.resolve(global.getRealJid(conn, jid, m))
        : jid;
    return typeof resolved === 'string' && resolved.length > 0 ? resolved : jid;
}

export const claimCommand = {
    category: 'gacha',
    commands: {
        claim: {
            name: 'claim',
            alias: ['c', 'reclamar'],
            run: async (m, { conn, args }) => {
                const usedPrefix = m.prefix || (m.text?.match(/^[^\w\s]/) || ['.'])[0];
                const commandName = (m.text || '').trim().slice(usedPrefix.length).split(/\s+/)[0] || 'claim';
                try {
                    const senderJid = await resolveJid(conn, m.sender, m);

                    const chat = db.getChat(m.chat);

                    db.setCreate('chat_users', [m.chat, senderJid], 'lastClaim', 0);
                    const me = db.getChatUser(m.chat, senderJid);
                    const now = Date.now();
                    const claimCooldown = 30 * 60 * 1000;

                    if (me.lastClaim && now < me.lastClaim) {
                        const remaining = Math.ceil((me.lastClaim - now) / 1000);
                        const minutes = Math.floor(remaining / 60);
                        const seconds = remaining % 60;
                        let timeText = '';
                        if (minutes > 0) timeText += `${minutes} minuto${minutes !== 1 ? 's' : ''} `;
                        if (seconds > 0 || timeText === '') timeText += `${seconds} segundo${seconds !== 1 ? 's' : ''}`;
                        return m.reply(`ꕥ Debes esperar *${timeText.trim()}* para usar *${commandName}* de nuevo.`);
                    }

                    const quotedId = m.quoted?.id;
                    if (!quotedId || !chat.rolls || !chat.rolls[quotedId]) {
                        return m.reply(`⳻᷼⳺ Debes citar un personaje válido para reclamar.`);
                    }

                    const rollData = chat.rolls[quotedId];
                    const id = rollData.id;
                    const charKey = rollData.charKey || (m.chat + '__' + id);

                    const structure = await loadCharacters();
                    const sourceData = getCharacterById(id, structure);
                    if (!sourceData) return m.reply('★ Personaje no encontrado en characters.json');

                    db.setCreate('characters', charKey, 'name', sourceData.name);
                    let character = db.getCharacter(charKey);
                    if (!character) character = { id: charKey, name: sourceData.name, value: sourceData.value || 0, votes: 0 };

                    if (character.reservedBy && now < character.reservedUntil) {
                        const reserverJid = await resolveJid(conn, character.reservedBy, m);
                        if (reserverJid !== senderJid) {
                            const remaining = ((character.reservedUntil - now) / 1000).toFixed(1);
                            return conn.sendMessage(
                                m.chat,
                                {
                                    text: `♛ Este personaje está protegido por ${resolveName(reserverJid)} durante *${remaining}s.*`,
                                    mentions: [reserverJid]
                                },
                                { quoted: m }
                            );
                        }
                    }

                    if (character.expiresAt && now > character.expiresAt && !character.user && !(character.reservedBy && now < character.reservedUntil)) {
                        const expiredTime = ((now - character.expiresAt) / 1000).toFixed(1);
                        return m.reply(`✘ El personaje ha expirado » ${expiredTime}s.`);
                    }

                    if (character.user) {
                        const ownerJid = await resolveJid(conn, character.user, m);
                        return conn.sendMessage(
                            m.chat,
                            {
                                text: `♛ El personaje *${character.name}* ya ha sido reclamado por ${resolveName(ownerJid)}`,
                                mentions: [ownerJid]
                            },
                            { quoted: m }
                        );
                    }

                    character.user = senderJid;
                    character.claimedAt = now;
                    delete character.reservedBy;
                    delete character.reservedUntil;
                    db.setCharacter(charKey, character);

                    const owned = Array.isArray(me.characters) ? me.characters : [];
                    if (!owned.includes(id)) owned.push(id);
                    db.setChatUser(m.chat, senderJid, 'characters', owned);
                    db.setChatUser(m.chat, senderJid, 'lastClaim', now + claimCooldown);

                    chat.rolls[quotedId].claimed = true;
                    db.setChat(m.chat, 'rolls', chat.rolls);

                    const displayName = resolveName(senderJid);
                    db.setCreate('users', senderJid, 'claimMessage', '');
                    const custom = getUserById(senderJid)?.claimMessage;
                    const duration = character.expiresAt ? ((now - character.expiresAt + 60000) / 1000).toFixed(1) : '0.0';

                    const finalMessage = custom
                        ? custom.replace(/€user/g, displayName).replace(/€character/g, `*${character.name}*`)
                        : `*${character.name}* ha sido reclamado por ${displayName}`;

                    await conn.sendMessage(
                        m.chat,
                        { text: `×͜× ${finalMessage} _(${duration}s)_`, mentions: [senderJid] },
                        { quoted: m }
                    );
                } catch (e) {
                    await m.reply(`> An unexpected error occurred while executing command *${usedPrefix}${commandName}*. Please try again or contact support if the issue persists.\n> [Error: *${e.message}*]`);
                }
            }
        }
    }
};
