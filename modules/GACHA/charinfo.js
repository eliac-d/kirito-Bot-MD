import * as db from '../../database/db_adapter.js';
import {
    loadCharacters,
    flattenCharacters,
    getSeriesNameByCharacter,
    getUserById
} from './gacha_utils.js';

function formatElapsed(ms) {
    if (!ms || ms <= 0) return '—';
    const sec = Math.floor(ms / 1000);
    const w = Math.floor(sec / 604800);
    const d = Math.floor((sec % 604800) / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m_ = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const parts = [];
    if (w > 0) parts.push(`${w}w`);
    if (d > 0) parts.push(`${d}d`);
    if (h > 0) parts.push(`${h}h`);
    if (m_ > 0) parts.push(`${m_}m`);
    if (s > 0) parts.push(`${s}s`);
    return parts.join(' ');
}

async function resolveJid(conn, jid, m) {
    if (!jid) return jid;
    const resolved = typeof global.getRealJid === 'function'
        ? await Promise.resolve(global.getRealJid(conn, jid, m))
        : jid;
    return typeof resolved === 'string' && resolved.length > 0 ? resolved : jid;
}

function resolveName(jid) {
    const raw = getUserById(jid)?.name?.trim();
    if (raw && raw !== 'Usuario') return `*${raw}*`;
    return `@${String(jid).split('@')[0]}`;
}

export const charinfoCommand = {
    category: 'gacha',
    commands: {
        charinfo: {
            name: 'charinfo',
            alias: ['winfo', 'waifuinfo'],
            run: async (m, { conn, args }) => {
                const usedPrefix = m.prefix || (m.text?.match(/^[^\w\s]/) || ['.'])[0];
                const commandName = (m.text || '').trim().slice(usedPrefix.length).split(/\s+/)[0] || 'charinfo';
                try {
                    if (!args.length) {
                        return m.reply(`ʕ˖͜͡˖ʔ Por favor, proporciona el nombre de un personaje.\n> Ejemplo » *${usedPrefix}${commandName} Hitori Gotou*`);
                    }

                    const structure = await loadCharacters();
                    const allCharacters = flattenCharacters(structure);
                    const nameQuery = args.join(' ').toLowerCase().trim();

                    const character = allCharacters.find(c => String(c.name).toLowerCase() === nameQuery)
                        || allCharacters.find(c => String(c.name).toLowerCase().includes(nameQuery) || (Array.isArray(c.tags) && c.tags.some(tag => String(tag).toLowerCase().includes(nameQuery))))
                        || allCharacters.find(c => nameQuery.split(' ').some(q => String(c.name).toLowerCase().includes(q) || (Array.isArray(c.tags) && c.tags.some(tag => String(tag).toLowerCase().includes(q)))));

                    if (!character) {
                        return m.reply(`✘ No se ha encontrado el personaje *${nameQuery}*.\n> Para añadir animes al bot » *${usedPrefix}addanime*`);
                    }

                    const charId = String(character.id);
                    const charKey = m.chat + '__' + charId;
                    const source = getSeriesNameByCharacter(structure, character.id);

                    const dbChar = db.getCharacter(charKey) || db.getCharacter(charId) || null;
                    const characterData = {
                        name: dbChar?.name || character.name,
                        value: Number(dbChar?.value ?? character.value) || 100,
                        votes: dbChar?.votes || 0,
                        lastVotedAt: dbChar?.lastVotedAt
                    };

                    const ownerId = dbChar?.user ? await resolveJid(conn, dbChar.user, m) : null;
                    const ownerText = ownerId ? resolveName(ownerId) : null;

                    let claimedDateLine = '';
                    if (ownerId && dbChar?.claimedAt) {
                        const date = new Date(dbChar.claimedAt).toLocaleDateString('es-VE', {
                            timeZone: 'America/Caracas',
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric'
                        });
                        claimedDateLine = `\n♛ Fecha de reclamo » *${date}*`;
                    }

                    const lastVoteAgo = typeof characterData.lastVotedAt === 'number'
                        ? `hace *${formatElapsed(Date.now() - characterData.lastVotedAt)}*`
                        : '*Nunca*';

                    const best = new Map();
                    for (const d of Object.values(db.getCharacter() || {})) {
                        const base = String(d.id).split('__').pop();
                        const val = Number(d.value) || 0;
                        if (val > (best.get(base) || 0)) best.set(base, val);
                    }
                    if (!best.has(charId)) best.set(charId, characterData.value);
                    const rank = [...best.values()].filter(v => v > characterData.value).length + 1;

                    const caption = `★ Nombre » *${characterData.name}*
웃 Género » *${character.gender || 'Desconocido'}*
✰ Valor » *${characterData.value}*
✎ Estado » ${ownerId ? `Reclamado por ${ownerText}` : '*Libre*'}${claimedDateLine}
𖤍 Fuente » *${source}*
❏ Puesto » *#${rank}*
ⴵ Último voto » ${lastVoteAgo}`.trim();

                    await conn.sendMessage(
                        m.chat,
                        { text: caption, mentions: ownerId ? [ownerId] : [] },
                        { quoted: m }
                    );
                } catch (e) {
                    await m.reply(`> An unexpected error occurred while executing command *${usedPrefix}${commandName}*. Please try again or contact support if the issue persists.\n> [Error: *${e.message}*]`);
                }
            }
        }
    }
};
