import { downloadMediaMessage } from '@whiskeysockets/baileys';
import pino from 'pino';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function formatFileSize(bytes) {
    if (bytes < 1024) {
        return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(2)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatSentTimestamp(rawTs) {
    const timestampMs = rawTs ? (rawTs > 1e12 ? rawTs : rawTs * 1000) : Date.now();
    const sentDate = new Date(timestampMs);
    return sentDate.toLocaleString('en-US', {
        timeZone: 'America/Tegucigalpa',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
    });
}

export const readOnceCommand = {
    category: 'tools',
    commands: {
        readviewonce: {
            name: 'readviewonce',
            alias: ['ver', 'read', 'vv'],
            run: async (m, { conn }) => {
                const target = m.quoted;

                if (!target) {
                    return m.reply('❯❯ 𝗘𝗥𝗥𝗢𝗥: Responde a un mensaje de imagen, video o audio de vista única.');
                }

                const msg =
                    target.msg ||
                    target.message?.viewOnceMessageV2Extension?.message ||
                    target.message?.viewOnceMessageV2?.message ||
                    target.message?.viewOnceMessage?.message ||
                    target.message;

                if (!msg) {
                    return m.reply('❯❯ 𝗘𝗥𝗥𝗢𝗥: No se pudo leer el contenido del mensaje citado.');
                }

                const type = target.mtype || Object.keys(msg)[0] || '';

                if (!/image|video|audio/.test(type)) {
                    return m.reply('❯❯ 𝗘𝗥𝗥𝗢𝗥: Responde a un mensaje de imagen, video o audio.');
                }

                let tempFilePath = null;

                try {
                    await m.react('👁️');

                    const buffer = await downloadMediaMessage(
                        target,
                        'buffer',
                        {},
                        {
                            reusedStaticNetworkKey: true,
                            logger: pino({ level: 'silent' })
                        }
                    );

                    if (!buffer || !buffer.length) {
                        await m.react('❌');
                        return m.reply('❯❯ 𝗘𝗥𝗥𝗢𝗥: No se pudo obtener el archivo.');
                    }

                    let extension = 'mp3';
                    if (/image/.test(type)) {
                        extension = 'jpg';
                    } else if (/video/.test(type)) {
                        extension = 'mp4';
                    }

                    const tempDir = path.join(__dirname, 'temp');
                    if (!fs.existsSync(tempDir)) {
                        fs.mkdirSync(tempDir, { recursive: true });
                    }

                    const tempFileName = `ViewOnce_${crypto.randomBytes(8).toString('hex')}.${extension}`;
                    tempFilePath = path.join(tempDir, tempFileName);

                    fs.writeFileSync(tempFilePath, buffer);

                    if (!fs.existsSync(tempFilePath)) {
                        await m.react('❌');
                        return m.reply('❯❯ 𝗘𝗥𝗥𝗢𝗥: No se pudo guardar el archivo temporal.');
                    }

                    const sizeStr = formatFileSize(buffer.length);
                    const rawTs = target.messageTimestamp || target.timestamp || m.messageTimestamp;
                    const sentStr = formatSentTimestamp(rawTs);
                    const originalCaption = msg?.caption || target?.text || '';

                    const finalCaption =
                        (originalCaption ? `♕ 𝗧𝗘𝗫𝗧𝗢: ${originalCaption}\n\n` : '❯❯ Contenido revelado\n\n') +
                        `📦 *Size :* ${sizeStr}\n` +
                        `🕐 *Sent :* ${sentStr}`;

                    const contextInfo = {
                        forwardingScore: 1,
                        isForwarded: true,
                        forwardedNewsletterMessageInfo: {
                            newsletterJid: '120363424190766692@newsletter',
                            newsletterName: 'Mezuka MD V5✻',
                            serverMessageId: 999
                        }
                    };

                    const options = { quoted: m };

                    if (/video/.test(type)) {
                        await conn.sendMessage(
                            m.chat,
                            {
                                video: { url: tempFilePath },
                                caption: finalCaption,
                                mimetype: 'video/mp4',
                                contextInfo
                            },
                            options
                        );
                    } else if (/image/.test(type)) {
                        await conn.sendMessage(
                            m.chat,
                            {
                                image: { url: tempFilePath },
                                caption: finalCaption,
                                contextInfo
                            },
                            options
                        );
                    } else if (/audio/.test(type)) {
                        await conn.sendMessage(
                            m.chat,
                            {
                                audio: { url: tempFilePath },
                                mimetype: 'audio/mp4',
                                ptt: true,
                                contextInfo
                            },
                            options
                        );
                    }

                    await m.react('✅');
                } catch (e) {
                    await m.react('❌');
                    m.reply('❯❯ 𝗘𝗥𝗥𝗢𝗥: No se pudo procesar el archivo.');
                } finally {
                    if (tempFilePath && fs.existsSync(tempFilePath)) {
                        fs.unlinkSync(tempFilePath);
                    }
                }
            }
        }
    }
};
