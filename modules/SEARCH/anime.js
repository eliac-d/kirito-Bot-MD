export const anime = {
    category: 'search',
    commands: {
        anime: {
            name: 'anime',
            alias: ['animesearch', 'animeimg'],
            run: async (m, { conn, text }) => {
                if (!text) return conn.reply(m.chat, `> ANIME SEARCH\n\n> ✎ Ingresa un texto para iniciar la búsqueda...`, m);

                try {
                    await m.react('🕒');

                    const res = await fetch(
                        `https://dixhub.one/v1/search/anime?q=${encodeURIComponent(text)}&apikey=${apikey}&limit=5`,
                        { headers: { 'Accept': 'application/json' } }
                    );
                    const json = await res.json();

                    const results = json?.data?.results || [];

                    if (!json?.success || json?.code !== 200 || !results.length) {
                        await m.react('❌');
                        return conn.reply(m.chat, `> ⍰ No se encontraron resultados para: *${text}*`, m);
                    }

                    const limited = results.slice(0, 5);
                    const item = limited[0];

                    const imageUrls = limited.map(r => r?.url).filter(Boolean);

                    if (!imageUrls.length) {
                        await m.react('❌');
                        return conn.reply(m.chat, `> ⍰ Los resultados no contienen imágenes válidas.`, m);
                    }

                    const caption =
                        `\t\t\t *ANIME SEARCH*\n\n` +
                        `▢ *BÚSQUEDA:* ${text}\n` +
                        `▢ *TÍTULO:* ${item.title || 'N/A'}\n` +
                        `▢ *TOTAL:* ${json.data?.total ?? 'N/A'}\n` +
                        `▢ *CANTIDAD ENVIADA:* ${imageUrls.length}`;

                    await sendImageAlbum(conn, m.chat, imageUrls, { caption, quoted: m });
                    await m.react('✅');

                } catch (error) {
                    await m.react('❌');
                    console.error(`[ERROR ANIME]: ${error.message}`);
                    conn.reply(m.chat, `> ⚔ Error: ${error.message}`, m);
                }
            }
        }
    }
};

async function sendImageAlbum(conn, jid, urls, options = {}) {
    const buffers = [];
    for (const url of urls) {
        try {
            const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
            if (!r.ok) continue;
            const ct = r.headers.get('content-type') || '';
            if (!ct.includes('image') && !ct.includes('octet-stream')) continue;
            const buf = Buffer.from(await r.arrayBuffer());
            if (!buf.length || buf.length > 30 * 1024 * 1024) continue;
            buffers.push(buf);
        } catch (e) {
            console.warn(`[ANIME DL FAIL] ${url}: ${e.message}`);
        }
    }

    if (!buffers.length) throw new Error('No se pudieron descargar las imágenes');

    const upload = conn.waUploadToServer?.bind?.(conn) || conn.waUploadToServer;

    const album = conn.generateWAMessageFromContent(jid, {
        albumMessage: {
            expectedImageCount: buffers.length,
            ...(options.quoted ? {
                contextInfo: {
                    stanzaId: options.quoted.key.id,
                    participant: options.quoted.key.participant || options.quoted.key.remoteJid,
                    quotedMessage: options.quoted.message,
                }
            } : {}),
        }
    }, {});

    await conn.relayMessage(jid, album.message, { messageId: album.key.id });

    for (let i = 0; i < buffers.length; i++) {
        const msg = await conn.generateWAMessage(jid, {
            image: buffers[i],
            mimetype: 'image/jpeg',
            ...(i === 0 ? { caption: options.caption || '' } : {})
        }, { upload });

        msg.message.messageContextInfo = {
            ...(msg.message.messageContextInfo || {}),
            messageAssociation: { associationType: 1, parentMessageKey: album.key }
        };

        await conn.relayMessage(jid, msg.message, { messageId: msg.key.id });
    }
}