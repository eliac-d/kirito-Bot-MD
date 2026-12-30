export const gif = {
    category: 'search',
    commands: {
        gif: {
            name: 'gif',
            alias: ['gifs', 'gifsearch'],
            run: async (m, { conn, text }) => {
                if (!text) return conn.reply(m.chat, `> GIF SEARCH\n\n> ✎ Ingresa un texto para iniciar la búsqueda...`, m);

                try {
                    await m.react('🕒');

                    const res = await fetch(
                        `https://dixhub.one/v1/s/gif?q=${encodeURIComponent(text)}&type=mp4&limit=5&apikey=${apikey}`,
                        { headers: { 'Accept': 'application/json' } }
                    );
                    const json = await res.json();

                    const results = json?.results || [];

                    if (!json?.success || json?.code !== 200 || !results.length) {
                        await m.react('❌');
                        return conn.reply(m.chat, `> ⍰ No se encontraron resultados para: *${text}*`, m);
                    }

                    const limitedResults = results.slice(0, 5);
                    const item = limitedResults[0];
                    const videoUrls = limitedResults.map(r => r?.url).filter(Boolean);

                    if (!videoUrls.length) {
                        await m.react('❌');
                        return conn.reply(m.chat, `> ⍰ Los resultados no contienen GIFs válidos.`, m);
                    }

                    const caption = `\t\t\t *GIF SEARCH*\n\n` +
                        `▢ *BÚSQUEDA:* ${text}\n` +
                        `▢ *ID:* ${item.id}\n` +
                        `▢ *TÍTULO:* ${item.title || 'N/A'}\n` +
                        `▢ *DIMENSIONES:* ${item.width || 'N/A'}x${item.height || 'N/A'}\n` +
                        `▢ *CANTIDAD:* ${videoUrls.length}\n\n`;

                    await sendVideoAlbum(conn, m.chat, videoUrls, { caption, quoted: m });
                    await m.react('✅');

                } catch (error) {
                    await m.react('❌');
                    console.error(`[ERROR GIF]: ${error.message}`);
                    conn.reply(m.chat, `> ⚔ Error: ${error.message}`, m);
                }
            }
        }
    }
};

async function sendVideoAlbum(conn, jid, urls, options = {}) {
    const buffers = [];
    for (const url of urls) {
        try {
            const r = await fetch(url);
            if (!r.ok) continue;
            const ct = r.headers.get('content-type') || '';
            if (!ct.includes('video') && !ct.includes('octet-stream')) continue;
            const buf = Buffer.from(await r.arrayBuffer());
            if (!buf.length || buf.length > 60 * 1024 * 1024) continue;
            buffers.push(buf);
        } catch (e) {
            console.warn(`[GIF DL FAIL] ${url}: ${e.message}`);
        }
    }

    if (!buffers.length) throw new Error('No se pudieron descargar los videos');

    const upload = conn.waUploadToServer?.bind?.(conn) || conn.waUploadToServer;

    const album = conn.generateWAMessageFromContent(jid, {
        albumMessage: {
            expectedVideoCount: buffers.length,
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
            video: buffers[i],
            mimetype: 'video/mp4',
            ...(i === 0 ? { caption: options.caption || '' } : {})
        }, { upload });

        msg.message.messageContextInfo = {
            ...(msg.message.messageContextInfo || {}),
            messageAssociation: { associationType: 1, parentMessageKey: album.key }
        };

        await conn.relayMessage(jid, msg.message, { messageId: msg.key.id });
    }
}