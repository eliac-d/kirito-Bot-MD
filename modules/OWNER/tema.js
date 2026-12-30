import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import protobufMinimal from 'protobufjs/minimal.js';
import * as baileys from '@whiskeysockets/baileys';

const Writer = protobufMinimal.Writer || protobufMinimal.default?.Writer;
const proto = baileys.proto || baileys.WAProto || baileys.default?.proto;

const COLOR_PRESETS = {
    pink: 'ff69b4',
    rosa: 'ff69b4',
    biru: '1e90ff',
    azul: '1e90ff',
    ungu: '9b59b6',
    morado: '9b59b6',
    hitam: '121212',
    negro: '121212',
    hijau: '2ecc71',
    verde: '2ecc71',
    merah: 'e74c3c',
    rojo: 'e74c3c',
    kuning: 'f1c40f',
    amarillo: 'f1c40f',
    oren: 'e67e22',
    naranja: 'e67e22',
    putih: 'f5f6fa',
    blanco: 'f5f6fa'
};

const stripJid = (jid) => String(jid || '').split('@')[0].split(':')[0];

const extractImageMedia = (node, depth = 0, hintType = '') => {
    if (!node || typeof node !== 'object' || depth > 7) return null;
    if (node.imageMessage) return extractImageMedia(node.imageMessage, depth + 1, 'image');
    if (node.documentMessage && /^image\//i.test(node.documentMessage.mimetype || '')) {
        return extractImageMedia(node.documentMessage, depth + 1, 'document');
    }
    if (node.viewOnceMessage?.message) return extractImageMedia(node.viewOnceMessage.message, depth + 1, hintType);
    if (node.viewOnceMessageV2?.message) return extractImageMedia(node.viewOnceMessageV2.message, depth + 1, hintType);
    if (node.viewOnceMessageV2Extension?.message) {
        return extractImageMedia(node.viewOnceMessageV2Extension.message, depth + 1, hintType);
    }
    if (node.ephemeralMessage?.message) return extractImageMedia(node.ephemeralMessage.message, depth + 1, hintType);
    if (node.documentWithCaptionMessage?.message) {
        return extractImageMedia(node.documentWithCaptionMessage.message, depth + 1, 'document');
    }
    if (node.editedMessage?.message) return extractImageMedia(node.editedMessage.message, depth + 1, hintType);

    if (node.msg && typeof node.msg === 'object') {
        const mtype = String(node.mtype || '');
        const nextType = /image/i.test(mtype)
            ? 'image'
            : /document/i.test(mtype)
              ? 'document'
              : hintType;
        const found = extractImageMedia(node.msg, depth + 1, nextType);
        if (found) return found;
    }

    if (node.message && typeof node.message === 'object') {
        const found = extractImageMedia(node.message, depth + 1, hintType);
        if (found) return found;
    }

    if (node.fakeObj?.message && typeof node.fakeObj.message === 'object') {
        const found = extractImageMedia(node.fakeObj.message, depth + 1, hintType);
        if (found) return found;
    }

    if (node.mediaKey && (node.directPath || node.url)) {
        const mime = String(node.mimetype || '');
        if (hintType === 'image' || /^image\//i.test(mime)) {
            return {
                media: node,
                dlType:
                    hintType ||
                    (mime && !/^image\/(jpeg|jpg|png|webp)$/i.test(mime) ? 'document' : 'image')
            };
        }
    }

    return null;
};

function encryptWallpaperBuffer(plainBuf) {
    const mediaKey = crypto.randomBytes(32);
    const expanded = Buffer.from(
        crypto.hkdfSync(
            'sha256',
            mediaKey,
            Buffer.alloc(32),
            Buffer.from('WhatsApp Chat Wallpaper Keys'),
            112
        )
    );
    const iv = expanded.subarray(0, 16);
    const cipherKey = expanded.subarray(16, 48);
    const macKey = expanded.subarray(48, 80);

    const cipher = crypto.createCipheriv('aes-256-cbc', cipherKey, iv);
    const encrypted = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
    const mac = crypto
        .createHmac('sha256', macKey)
        .update(Buffer.concat([iv, encrypted]))
        .digest()
        .subarray(0, 10);

    const encFile = Buffer.concat([encrypted, mac]);
    return {
        encFile,
        mediaKey,
        fileSha256: crypto.createHash('sha256').update(plainBuf).digest(),
        fileEncSha256: crypto.createHash('sha256').update(encFile).digest()
    };
}

async function uploadWallpaperToServer(sock, encFile, fileEncSha256) {
    const mediaConn =
        (await sock.refreshMediaConn?.(false).catch(() => null)) ||
        (await sock.refreshMediaConn?.(true).catch(() => null));
    const authToken = mediaConn?.auth;
    const hosts = mediaConn?.hosts?.length ? mediaConn.hosts : [{ hostname: 'mmg.whatsapp.net' }];

    if (authToken) {
        const b64Url = fileEncSha256.toString('base64url');
        for (const hostObj of hosts) {
            const host = hostObj?.hostname || hostObj;
            const url = `https://${host}/mms/chat-wallpaper-image/${encodeURIComponent(
                b64Url
            )}?auth=${encodeURIComponent(authToken)}&token=${encodeURIComponent(b64Url)}`;
            try {
                const res = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/octet-stream',
                        Origin: 'https://web.whatsapp.com'
                    },
                    body: encFile
                });
                if (!res.ok) continue;
                const data = await res.json().catch(() => null);
                const directPath = data?.direct_path || data?.directPath;
                if (directPath) return directPath;
            } catch {}
        }
    }

    const tmpEnc = path.join(
        os.tmpdir(),
        `wp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.enc`
    );
    try {
        fs.writeFileSync(tmpEnc, encFile);
        const uploaded = await sock.waUploadToServer(tmpEnc, {
            fileEncSha256B64: fileEncSha256.toString('base64'),
            mediaType: 'image'
        });
        if (!uploaded?.directPath) {
            throw new Error('El servidor CDN no devolvió directPath');
        }
        return uploaded.directPath;
    } finally {
        if (fs.existsSync(tmpEnc)) fs.unlinkSync(tmpEnc);
    }
}

function encodeThemeSettingPayload(settingObj) {
    const ThemeSettingCtor = proto?.Message?.ChatThemeSetting;
    if (ThemeSettingCtor?.encode) {
        return ThemeSettingCtor.encode(ThemeSettingCtor.create(settingObj)).finish();
    }

    const writer = Writer.create()
        .uint32(8)
        .int64(settingObj.settingTimestampMs || Date.now());

    if (settingObj.clearTheme) {
        writer.uint32(16).bool(true);
    } else if (settingObj.solidColor) {
        const { backgroundLightArgb, backgroundDarkArgb, isDoodleEnabled = true } =
            settingObj.solidColor;
        writer
            .uint32(90)
            .fork()
            .uint32(13)
            .fixed32(backgroundLightArgb)
            .uint32(21)
            .fixed32(backgroundDarkArgb)
            .uint32(24)
            .bool(isDoodleEnabled)
            .ldelim();
    } else if (settingObj.customImage) {
        const { directPath, mediaKey, fileEncSha256, fileSha256, dimLevel = 0 } =
            settingObj.customImage;
        writer
            .uint32(106)
            .fork()
            .uint32(10)
            .string(directPath)
            .uint32(18)
            .bytes(mediaKey)
            .uint32(26)
            .bytes(fileEncSha256)
            .uint32(34)
            .bytes(fileSha256)
            .uint32(45)
            .float(dimLevel)
            .ldelim();
    }

    return writer.finish();
}

export const setthemeCommand = {

    commands: {
        tema: {
            name: 'tema',
            alias: ['settema', 'theme', 'temagc'],
            run: async (m, { conn, command, args, text }) => {
                const chat = m.chat || m.key?.remoteJid;
                const prefix = m.prefix || '.';
                const usedCmd = command || 'tema';
                const isOwner = Boolean(m.isOwner);
                const wm = global.wm || global.packname || 'Lulli Bot';

                const reply = async (txt) => {
                    if (typeof m.reply === 'function') return m.reply(txt);
                    if (conn && chat) return conn.sendMessage(chat, { text: txt }, { quoted: m });
                };

                const react = async (emoji) => {
                    try {
                        if (typeof m.react === 'function') return await m.react(emoji);
                        if (typeof conn?.sendReact === 'function') return await conn.sendReact(chat, emoji, m.key);
                        if (conn && chat) {
                            await conn.sendMessage(chat, { react: { text: emoji, key: m.key } });
                        }
                    } catch {}
                };

                try {
                    if (!String(chat || '').endsWith('@g.us')) {
                        return reply('❌ Este comando solo se puede usar dentro de un grupo~');
                    }

                    const metadata = await conn.groupMetadata(chat).catch(() => null);
                    if (!metadata) {
                        return reply('❌ No se pudo obtener la información del grupo~');
                    }

                    const senderNum = stripJid(m.sender || m.key?.participant);
                    const me = conn.authState?.creds?.me || conn.user || {};
                    const botIds = new Set([stripJid(me.id), stripJid(me.lid)].filter(Boolean));

                    const isAdmin = metadata.participants?.some(
                        (p) =>
                            (stripJid(p.id) === senderNum || stripJid(p.lid) === senderNum) &&
                            (p.admin === 'admin' || p.admin === 'superadmin')
                    );
                    const isBotAdmin = metadata.participants?.some(
                        (p) =>
                            (botIds.has(stripJid(p.id)) || botIds.has(stripJid(p.lid))) &&
                            (p.admin === 'admin' || p.admin === 'superadmin')
                    );

                    if (!isAdmin && !isOwner) {
                        return reply('❌ Solo los administradores del grupo o el propietario pueden cambiar el tema~');
                    }
                    if (metadata.restrict && !isBotAdmin) {
                        return reply('❌ Haz que el bot sea administrador del grupo primero para poder cambiar el tema~');
                    }

                    const rawArg = String(text || m.text || (Array.isArray(args) ? args.join(' ') : '') || '')
                        .replace(/^\.(?:tema|settema|theme|temagc)\s*/i, '')
                        .replace(new RegExp(`^${usedCmd}\\s*`, 'i'), '')
                        .trim();

                    const quoted = m.quoted;
                    const imageTarget = (() => {
                        if (quoted) {
                            const found = extractImageMedia(quoted);
                            if (found) return { holder: quoted, ...found };
                        }
                        const direct = extractImageMedia(m);
                        return direct ? { holder: m, ...direct } : null;
                    })();

                    const urlMatch = rawArg.match(/^(https?:\/\/\S+)$/i);

                    if (!rawArg && !imageTarget) {
                        return reply(
                            `🎨 *CAMBIAR TEMA Y FONDO DEL GRUPO*\n\n` +
                                `• *Color Hex:* ${prefix}${usedCmd} #ff69b4\n` +
                                `• *Color Rápido:* ${prefix}${usedCmd} rosa\n` +
                                `  _(rosa, azul, morado, negro, verde, rojo, amarillo, naranja, blanco — o pink, biru, ungu, hitam, hijau, merah, kuning, oren, putih)_\n` +
                                `• *Fondo con Imagen:* Responde o envía una foto, documento de imagen o enlace + ${prefix}${usedCmd}\n` +
                                `• *Restablecer:* ${prefix}${usedCmd} reset\n\n` +
                                `✨ ${wm}`
                        );
                    }

                    await react('⏳');

                    const themeSetting = {
                        settingTimestampMs: Date.now()
                    };

                    const presetHex =
                        COLOR_PRESETS[rawArg.toLowerCase()] ||
                        (/^#?[0-9a-f]{6}$/i.test(rawArg) ? rawArg.replace('#', '') : null);

                    let appliedLabel = '';

                    if (/^(reset|hapus|clear|limpar|restablecer)$/i.test(rawArg)) {
                        themeSetting.clearTheme = true;
                        appliedLabel = 'Restablecido al tema predeterminado';
                    } else if (presetHex) {
                        const argbColor = (0xff000000 | parseInt(presetHex, 16)) >>> 0;
                        themeSetting.solidColor = {
                            backgroundLightArgb: argbColor,
                            backgroundDarkArgb: argbColor,
                            isDoodleEnabled: true
                        };
                        appliedLabel = `Color #${presetHex.toUpperCase()}`;
                    } else {
                        if (!imageTarget && !urlMatch) {
                            await react('❌');
                            return reply(
                                `Formato no reconocido~ Usa un código hex (\`#ff69b4\`), un color (\`rosa\`), responde a una foto/documento de imagen o escribe \`${prefix}${usedCmd} reset\``
                            );
                        }

                        let rawImgBuf;
                        if (imageTarget) {
                            const { holder, media, dlType } = imageTarget;
                            if (typeof holder?.download === 'function') {
                                rawImgBuf = await holder.download().catch(() => null);
                            }
                            if ((!Buffer.isBuffer(rawImgBuf) || !rawImgBuf.length) && typeof conn?.downloadM === 'function') {
                                rawImgBuf = await conn.downloadM(holder).catch(() => null);
                            }
                            if (!Buffer.isBuffer(rawImgBuf) || !rawImgBuf.length) {
                                const stream = await baileys.downloadContentFromMessage(media, dlType);
                                const chunks = [];
                                for await (const chunk of stream) chunks.push(chunk);
                                rawImgBuf = Buffer.concat(chunks);
                            }
                        } else {
                            const resp = await fetch(urlMatch[1]);
                            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                            const ct = resp.headers.get('content-type') || '';
                            if (!/^image\//i.test(ct)) throw new Error('La URL no corresponde a una imagen');
                            rawImgBuf = Buffer.from(await resp.arrayBuffer());
                        }

                        if (!Buffer.isBuffer(rawImgBuf) || !rawImgBuf.length) {
                            throw new Error('El búfer de imagen está vacío o no se pudo descargar');
                        }

                        const { encFile, mediaKey, fileEncSha256, fileSha256 } =
                            encryptWallpaperBuffer(rawImgBuf);
                        const directPath = await uploadWallpaperToServer(conn, encFile, fileEncSha256);

                        themeSetting.customImage = {
                            directPath,
                            mediaKey,
                            fileEncSha256,
                            fileSha256,
                            dimLevel: 0
                        };
                        appliedLabel = imageTarget ? `Fondo (${imageTarget.dlType})` : 'Fondo desde URL';
                    }

                    const innerPayload = encodeThemeSettingPayload(themeSetting);
                    const outerPayload = Writer.create()
                        .uint32(98)
                        .fork()
                        .uint32(16)
                        .int32(34)
                        .uint32(242)
                        .bytes(innerPayload)
                        .ldelim()
                        .finish();

                    const addressingMode = metadata.addressingMode || 'lid';
                    const meId = addressingMode === 'lid' && me.lid ? me.lid : me.id;

                    const { ciphertext } = await conn.signalRepository.encryptGroupMessage({
                        group: chat,
                        data: baileys.writeRandomPadMax16(outerPayload),
                        meId
                    });

                    await conn.sendNode({
                        tag: 'message',
                        attrs: {
                            id: baileys.generateMessageIDV2(me.id),
                            to: chat,
                            type: 'media',
                            addressing_mode: addressingMode
                        },
                        content: [
                            {
                                tag: 'enc',
                                attrs: {
                                    v: '2',
                                    type: 'skmsg',
                                    mediatype: 'chat_theme'
                                },
                                content: ciphertext
                            }
                        ]
                    });

                    await react('✅');
                    return reply(`✅ ¡Tema del grupo actualizado!\n🎨 *Tema:* ${appliedLabel}\n\n✨ ${wm}`);
                } catch (err) {
                    console.error('[SETTHEME ERROR]', err);
                    await react('❌');
                    return reply(`❌ No se pudo cambiar el tema del grupo:\n${err.message}`);
                }
            }
        }
    }
};