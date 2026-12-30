export const twitterDownloadModule = {
    category: 'descargas',
    commands: {
        xdl: {
            name: 'x',
            alias: ['twitter', 'xdl'],
            run: async (m, { conn, text }) => {
                const url = (text || '').trim();
                if (!url) {
                    return m.reply(`*⍰ Ingresa un enlace de X.*\n> Ejemplo: *.x https://x.com/usuario/status/1234567890*`);
                }

                const match = url.match(/(?:x|twitter)\.com\/[^/]+\/status\/(\d+)/i);
                if (!match) {
                    return m.reply(`*ஐ Enlace de X no válido.*`);
                }

                const tweetId = match[1];

                try {
                    if (m.react) await m.react("⏳");

                    const apiUrl = `https://dixhub.one/v1/d/twitter?url=${encodeURIComponent(url)}`;
                    const res = await fetch(apiUrl, {
                        method: 'GET',
                        headers: {
                            'x-api-key': apikey
                        }
                    });

                    if (!res.ok) throw new Error(`La API de X respondió ${res.status}`);
                    const json = await res.json();

                    if (!json.success || !json.data) {
                        if (m.react) await m.react("❌");
                        return m.reply(`*ஐ Este tuit está restringido o no se pudo obtener.*\n> Contenido sensible, privado o enlace inválido.`);
                    }

                    const data = json.data;
                    const media = data.media?.find(item => item.type === 'video');
                    if (!media || !media.url) {
                        if (m.react) await m.react("❌");
                        return m.reply(`*ஐ El tuit no contiene un video descargable.*`);
                    }

                    const videoUrl = media.url;

                    const authorName = data.author?.name || 'Desconocido';
                    const authorHandle = data.author?.username ? `@${data.author.username}` : '';
                    const tweetText = (data.text || 'Sin texto').slice(0, 200).replace(/\n/g, ' ');
                    const durationStr = media.duration || 'Desconocida';
                    const resolutionHint = (media.width && media.height) ? `${media.width}x${media.height}` : 'No disponible';
                    const bitrateStr = 'No disponible';

                    const videoRes = await fetch(videoUrl, {
                        headers: { 'user-agent': 'Mozilla/5.0' }
                    });

                    if (!videoRes.ok) throw new Error(`No se pudo descargar el video (${videoRes.status})`);

                    const videoBuffer = Buffer.from(await videoRes.arrayBuffer());
                    const sizeMB = videoBuffer.length / (1024 * 1024);
                    const sizeStr = `${sizeMB.toFixed(2)} MB`;

                    const caption = `\t\t\t 𝗫 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗𝗘𝗥\n\n> ღ *Autor:* ${authorName} ${authorHandle}\n> ✰ *Texto:* ${tweetText}\n> ⍰ *Duración:* ${durationStr}\n> ஐ *Resolución:* ${resolutionHint}\n> ✎ *Bitrate:* ${bitrateStr}\n> ❖ *Tamaño:* ${sizeStr}\n> ♡ *Enlace:* ${url}\n\n`;

                    if (sizeMB > 80) {
                        await conn.sendMessage(m.chat, {
                            document: videoBuffer,
                            caption: caption,
                            fileName: `x_video_${tweetId}.mp4`,
                            mimetype: 'video/mp4'
                        }, { quoted: m });
                    } else {
                        await conn.sendMessage(m.chat, {
                            video: videoBuffer,
                            caption: caption,
                            fileName: `x_video_${tweetId}.mp4`,
                            mimetype: 'video/mp4'
                        }, { quoted: m });
                    }

                    if (m.react) await m.react("✅");

                } catch (e) {
                    console.error('[X Downloader]', e);
                    if (m.react) await m.react("❌");
                    await m.reply(`*卍 Error al procesar el video de X.*\n> El enlace puede haber expirado, el video ser privado o la API no respondió.\n> Detalle: ${e.message || e}`);
                }
            }
        }
    }
};
