import fetch from "node-fetch";

const DIX_API_KEY = process.env.DIX_API_KEY || 'dix_hd9b9m2orplb';
const DIX_BASE    = 'https://dixhub.one';

function buildQuery(m, command, args, text) {
    if (Array.isArray(args) && args.length) return args.join(' ').trim();
    if (typeof text === 'string' && text.trim()) {
        const parts = text.trim().split(/\s+/);
        if (parts[0] && parts[0].toLowerCase().includes(command.toLowerCase())) parts.shift();
        return parts.join(' ').trim();
    }
    if (typeof m.text === 'string') {
        const parts = m.text.trim().split(/\s+/);
        if (parts[0] && /^[./!#]/.test(parts[0])) parts.shift();
        return parts.join(' ').trim();
    }
    return '';
}

export const gittrackerCommand = {
    category: 'tools',
    commands: {
        gittracker: {
            name: 'gittracker',
            alias: ['gt', 'gitsearch', 'ghsearch'],
            run: async (m, { conn, command, args, text }) => {
                const query = buildQuery(m, command, args, text);

                if (!query) {
                    return m.reply(`> ✰⋆͙̈ Escribe un término de búsqueda ➠ *${command} Kiriti-Bot-MD*`);
                }

                await m.react('🕒');

                try {
                    const endpoint = new URL(`${DIX_BASE}/v1/gittracker`);
                    endpoint.searchParams.set('q', query);

                    const res = await fetch(endpoint.toString(), {
                        method: 'GET',
                        headers: {
                            'x-api-key': DIX_API_KEY,
                            'User-Agent': 'Drive-Client'
                        }
                    });

                    let json;
                    try { json = await res.json(); } catch (_) { json = null; }

                    if (!res.ok || !json || !json.success || !json.data) {
                        await m.react('❌');
                        return m.reply(`> ⚔ Error: ${json?.error?.message || `HTTP ${res.status}`}`);
                    }

                    const d       = json.data;
                    const repos   = d.repositories  || [];
                    const samples = d.fileSamples   || [];
                    const stats   = d.stats         || {};

                    let txt = `*── 「 DIX GIT TRACKER 」 ──*\n\n`;
                    txt += `▢ *Consulta:* ${d.query}\n`;
                    txt += `▢ *Archivos:* ${stats.totalFilesMatched ?? samples.length}\n`;
                    txt += `▢ *Repos:* ${stats.totalUniqueRepositories ?? repos.length}\n\n`;

                    if (repos.length) {
                        txt += `*Repositorios (${repos.length}):*\n`;
                        repos.forEach((r, i) => { txt += `*${i + 1}.* ${r}\n`; });
                        txt += `\n`;
                    }

                    if (samples.length) {
                        const limit = 10;
                        txt += `*Archivos (${samples.length}):*\n`;
                        samples.slice(0, limit).forEach((f, i) => {
                            txt += `*${i + 1}.* \`${f.filePath}\`\n   ↳ ${f.repository}\n   ↳ ${f.fileUrl}\n\n`;
                        });
                        if (samples.length > limit) {
                            txt += `_...y ${samples.length - limit} archivo(s) más._\n\n`;
                        }
                    }

                    txt += `> *Powered by Dix.*`;

                    await conn.sendMessage(m.chat, { text: txt }, { quoted: m });
                    await m.react('✅');

                } catch (e) {
                    await m.react('❌');
                    m.reply(`> ⚔ Error: ${e.message}`);
                }
            }
        }
    }
};