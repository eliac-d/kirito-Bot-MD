const API = 'https://deylin-eliac-dix.hf.space/api';

export const tomp3Command = {
    category: 'tools',
    commands: {
        tomp3: {
            name: 'tomp3',
            alias: ['toaudio'],
            run: async (m, { conn }) => {
                try {
                    const q = m.quoted ? m.quoted : m;
                    const mime = (q.msg || q).mimetype || '';

                    if (!/video/.test(mime)) return m.reply('> ✎ Responde a un *video*.');

                    await m.react('🕓');

                    const buffer = await q.download();
                    if (!buffer) return m.reply('> ⚔ Error al obtener buffer.');

                    const form = new FormData();
                    form.append('file', new Blob([buffer], { type: mime }), 'video.mp4');

                    const res = await fetch(`${API}/video-to-mp3`, {
                        method: 'POST',
                        body: form,
                        signal: AbortSignal.timeout(120000)
                    });

                    if (!res.ok) {
                        const detalle = await res.text();
                        throw new Error(`API ${res.status}: ${detalle.slice(0, 200)}`);
                    }

                    const audio = Buffer.from(await res.arrayBuffer());

                    await conn.sendMessage(m.chat, {
                        audio,
                        mimetype: 'audio/mpeg'
                    }, { quoted: m });

                    await m.react('✅');
                } catch (e) {
                    await m.react('✖️');
                    m.reply(`> ⚔ Error: ${e.message}`);
                }
            }
        }
    }
};