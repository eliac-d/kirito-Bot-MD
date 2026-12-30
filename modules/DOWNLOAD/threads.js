import axios from 'axios';

export const threadsDownloadModule = {
    category: 'descargas',
    commands: {
        threads: {
            name: 'threads',
            alias: ['th', 'threadsdl'],
            run: async (m, { conn, args, usedPrefix, command }) => {
                if (!args[0]) return m.reply(`Ingresa un enlace.\n\n> Ejemplo: *${usedPrefix + command}* https://www.threads.com/share/I3J8TcNb_`);

                const url = args[0].trim();

                try {
                    await m.reply('⏳ Buscando contenido...');

                    const apiUrl = `https://dixhub.one/v1/d/threads?url=${encodeURIComponent(url)}`;
                    const { data: json } = await axios.get(apiUrl, {
                        headers: {
                            'x-api-key': apikey
                        },
                        timeout: 20000
                    });

                    if (!json?.success || !json?.data) {
                        return m.reply('❌ No se encontró contenido multimedia. El post puede ser privado, solo texto o la API no devolvió datos.');
                    }

                    const data = json.data;
                    const rawMedia = Array.isArray(data.media) ? data.media : [];

                    const mediaItems = rawMedia
                        .filter(item => item && item.url && (item.type === 'video' || item.type === 'image'))
                        .map(item => ({
                            type: item.type,
                            url: item.url,
                            duration: item.duration || null,
                            width: item.width || null,
                            height: item.height || null
                        }));

                    const seen = new Set();
                    const uniqueMedia = mediaItems.filter(item => {
                        const key = item.url.split('?')[0];
                        if (seen.has(key)) return false;
                        seen.add(key);
                        return true;
                    });

                    if (uniqueMedia.length === 0) {
                        return m.reply('❌ No se encontró contenido multimedia. El post puede ser privado o solo texto.');
                    }

                    const authorName = data.author?.name || 'Desconocido';
                    const authorHandle = data.author?.username ? `@${data.author.username}` : '';
                    const description = data.description || data.title || 'Threads Content';
                    const firstMedia = uniqueMedia[0];
                    const durationLine = firstMedia.duration ? `▢ *DURACIÓN:* ${firstMedia.duration}\n` : '';
                    const resLine = (firstMedia.width && firstMedia.height) ? `▢ *RESOLUCIÓN:* ${firstMedia.width}x${firstMedia.height}\n` : '';

                    const caption = `*── 「 THREADS 」 ──*\n\n▢ *AUTOR:* ${authorName} ${authorHandle}\n▢ *DESCRIPCIÓN:* ${description}\n▢ *ARCHIVOS:* ${uniqueMedia.length}\n▢ *TIPO:* ${firstMedia.type === 'video' ? '🎥 Video' : '🖼️ Imagen'}\n${durationLine}${resLine}\n`;

                    if (uniqueMedia.length === 1) {
                        const item = uniqueMedia[0];
                        try {
                            const res = await axios.get(item.url, {
                                responseType: 'arraybuffer',
                                headers: {
                                    'Referer': 'https://www.threads.net/',
                                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
                                },
                                timeout: 30000
                            });

                            const buffer = Buffer.from(res.data);
                            const sizeMB = buffer.length / (1024 * 1024);

                            if (item.type === 'video' && sizeMB > 80) {
                                await conn.sendMessage(m.chat, {
                                    document: buffer,
                                    caption: caption,
                                    fileName: `threads_${data.id || Date.now()}.mp4`,
                                    mimetype: 'video/mp4'
                                }, { quoted: m });
                            } else {
                                await conn.sendMessage(m.chat, {
                                    [item.type]: buffer,
                                    caption: caption,
                                    fileName: item.type === 'video' ? `threads_${data.id || Date.now()}.mp4` : undefined,
                                    mimetype: item.type === 'video' ? 'video/mp4' : 'image/jpeg'
                                }, { quoted: m });
                            }
                        } catch (dlErr) {
                            console.error(`Error descargando ${item.type}:`, dlErr.message);
                            await m.reply('❌ Se encontró el contenido pero falló la descarga. Intenta de nuevo.');
                        }
                    } else {
                        const downloadedMedias = [];

                        for (const item of uniqueMedia) {
                            try {
                                const res = await axios.get(item.url, {
                                    responseType: 'arraybuffer',
                                    headers: {
                                        'Referer': 'https://www.threads.net/',
                                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
                                    },
                                    timeout: 30000
                                });

                                downloadedMedias.push({
                                    type: item.type,
                                    data: Buffer.from(res.data)
                                });
                            } catch (dlErr) {
                                console.error(`Error descargando elemento de álbum (${item.type}):`, dlErr.message);
                            }
                        }

                        if (downloadedMedias.length === 0) {
                            return m.reply('❌ Se encontró el contenido pero falló la descarga de los archivos.');
                        }

                        await sendAlbum(conn, m.chat, downloadedMedias, {
                            caption: caption,
                            quoted: m,
                            delay: 500
                        });
                    }

                } catch (error) {
                    console.error('Threads Error:', error.message);
                    if (error.response?.status === 403 || error.response?.status === 429) {
                        await m.reply('❌ La API de Threads bloqueó la solicitud (rate limit). Espera unos minutos e intenta de nuevo.');
                    } else if (error.response?.status === 404) {
                        await m.reply('❌ Post no encontrado. Verifica que el enlace sea correcto y el post sea público.');
                    } else {
                        await m.reply('❌ Error al conectar con la API de Threads. Verifica que el post sea público.');
                    }
                }
            }
        }
    }
};

async function sendAlbum(conn, jid, medias, options = {}) {
    const album = conn.generateWAMessageFromContent(jid, {
        messageContextInfo: {},
        albumMessage: {
            expectedImageCount: medias.filter(m => m.type === "image").length,
            expectedVideoCount: medias.filter(m => m.type === "video").length,
            ...(options.quoted ? {
                contextInfo: {
                    remoteJid: options.quoted.key.remoteJid,
                    fromMe: options.quoted.key.fromMe,
                    stanzaId: options.quoted.key.id,
                    participant: options.quoted.key.participant || options.quoted.key.remoteJid,
                    quotedMessage: options.quoted.message,
                }
            } : {}),
        }
    }, {});

    await conn.relayMessage(album.key.remoteJid, album.message, { messageId: album.key.id });

    for (let i = 0; i < medias.length; i++) {
        const { type, data } = medias[i];
        const msg = await conn.generateWAMessage(album.key.remoteJid, {
            [type]: data,
            ...(i === 0 ? { caption: options.caption || "" } : {})
        }, { upload: conn.waUploadToServer });

        msg.message.messageContextInfo = {
            messageAssociation: { associationType: 1, parentMessageKey: album.key }
        };
        await conn.relayMessage(msg.key.remoteJid, msg.message, { messageId: msg.key.id });
        if (options.delay) await new Promise(resolve => setTimeout(resolve, options.delay));
    }
}
