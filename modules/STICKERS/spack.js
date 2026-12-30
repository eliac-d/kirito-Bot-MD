import axios from 'axios';
import crypto from 'crypto';
import { writeFile, unlink } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import * as pix from 'pixcore';

function hkdf(key, length, info = '') {
    const h = crypto.createHmac('sha256', Buffer.alloc(32)).update(key).digest();
    const infoBuffer = Buffer.from(info);
    const output = [];
    let prev = Buffer.alloc(0);
    let done = 0;
    let i = 0;
    while (done < length) {
        i++;
        const hmac = crypto.createHmac('sha256', h);
        hmac.update(prev);
        hmac.update(infoBuffer);
        hmac.update(Buffer.from([i]));
        prev = hmac.digest();
        output.push(prev);
        done += prev.length;
    }
    return Buffer.concat(output).slice(0, length);
}

function encryptBuffer(buffer, hkdfInfo) {
    const mediaKey = crypto.randomBytes(32);
    const keys = hkdf(mediaKey, 112, hkdfInfo);
    const iv = keys.slice(0, 16);
    const cipherKey = keys.slice(16, 48);
    const macKey = keys.slice(48, 80);
    const cipher = crypto.createCipheriv('aes-256-cbc', cipherKey, iv);
    const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
    const mac = crypto.createHmac('sha256', macKey).update(iv).update(encrypted).digest().slice(0, 10);
    const encBody = Buffer.concat([encrypted, mac]);
    const fileSha256 = crypto.createHash('sha256').update(buffer).digest();
    const fileEncSha256 = crypto.createHash('sha256').update(encBody).digest();
    return { mediaKey, encBody, fileSha256, fileEncSha256 };
}

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
})();

function crc32(buf) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
}

function buildZip(files) {
    const localParts = [];
    const centralDirs = [];
    let offset = 0;
    for (const file of files) {
        const name = Buffer.from(file.name, 'utf8');
        const crc = crc32(file.data);
        const size = file.data.length;
        const local = Buffer.alloc(30 + name.length);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(0, 6);
        local.writeUInt16LE(0, 8);
        local.writeUInt16LE(0, 10);
        local.writeUInt16LE(0, 12);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(size, 18);
        local.writeUInt32LE(size, 22);
        local.writeUInt16LE(name.length, 26);
        local.writeUInt16LE(0, 28);
        name.copy(local, 30);
        localParts.push(local, file.data);
        const cd = Buffer.alloc(46 + name.length);
        cd.writeUInt32LE(0x02014b50, 0);
        cd.writeUInt16LE(20, 4);
        cd.writeUInt16LE(20, 6);
        cd.writeUInt16LE(0, 8);
        cd.writeUInt16LE(0, 10);
        cd.writeUInt16LE(0, 12);
        cd.writeUInt16LE(0, 14);
        cd.writeUInt32LE(crc, 16);
        cd.writeUInt32LE(size, 20);
        cd.writeUInt32LE(size, 24);
        cd.writeUInt16LE(name.length, 28);
        cd.writeUInt16LE(0, 30);
        cd.writeUInt16LE(0, 32);
        cd.writeUInt16LE(0, 34);
        cd.writeUInt16LE(0, 36);
        cd.writeUInt32LE(0, 38);
        cd.writeUInt32LE(offset, 42);
        name.copy(cd, 46);
        centralDirs.push(cd);
        offset += 30 + name.length + size;
    }
    const central = Buffer.concat(centralDirs);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(central.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);
    return Buffer.concat([...localParts, central, eocd]);
}

async function mapLimit(items, limit, fn) {
    const results = new Array(items.length);
    let next = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (true) {
            const i = next++;
            if (i >= items.length) break;
            results[i] = await fn(items[i], i);
        }
    });
    await Promise.all(workers);
    return results;
}

let patchedDefaults = false;
async function patchMediaPathMap() {
    if (patchedDefaults) return;
    try {
        const defaults = await import('/home/container/node_modules/@whiskeysockets/baileys/lib/Defaults/index.js');
        defaults.MEDIA_PATH_MAP['sticker-pack'] = '/mms/sticker-pack';
        defaults.MEDIA_HKDF_KEY_MAPPING['sticker-pack'] = 'Sticker Pack';
        patchedDefaults = true;
    } catch (e) {
        console.error(e.message);
    }
}

async function uploadBuffer(conn, buffer, mediaType) {
    if (!buffer || buffer.length === 0) return null;
    const enc = encryptBuffer(buffer, mediaType === 'sticker' ? 'WhatsApp Image Keys' : 'WhatsApp Sticker Pack Keys');
    const tmpPath = join(tmpdir(), `wa-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.enc`);
    await writeFile(tmpPath, enc.encBody);
    try {
        const result = await conn.waUploadToServer(tmpPath, {
            fileEncSha256B64: enc.fileEncSha256.toString('base64'),
            mediaType
        });
        return { ...enc, directPath: result.directPath };
    } finally {
        unlink(tmpPath).catch(() => {});
    }
}

export const stickerPackCommand = {
    category: 'search',
    commands: {
        stickerpack: {
            name: 'stickerpack',
            alias: ['spack', 'stickerly'],
            run: async (m, { conn, text }) => {
                if (!text) return m.reply('Ingresa el nombre o la URL de Sticker.ly.');
                try {
                    await m.react('🕒');
                    await patchMediaPathMap();

                    let targetUrl = text.trim();
                    let packData = null;
                    let fromUrl = false;

                    if (targetUrl.startsWith('https://sticker.ly/s/')) {
                        fromUrl = true;
                        const { data: dlRes } = await axios.get(`https://dixhub.one/v1/stickerly?url=${encodeURIComponent(targetUrl)}&apikey=${global.apikey}`);
                        if (!dlRes.success || !dlRes.data?.stickers) return m.reply('Error al descargar el paquete.');
                        packData = dlRes.data;
                    } else {
                        const { data: searchRes } = await axios.get(`https://dixhub.one/v1/stickerly?q=${encodeURIComponent(text)}&apikey=${global.apikey}`);
                        if (!searchRes.success || !searchRes.data?.packs?.length) return m.reply('Sin resultados.');
                        const pack = searchRes.data.packs[0];

                        const { data: dlRes } = await axios.get(`https://dixhub.one/v1/stickerly?url=${encodeURIComponent(pack.url)}&apikey=${global.apikey}`);
                        if (!dlRes.success || !dlRes.data?.stickers) return m.reply('Error al descargar.');
                        packData = dlRes.data;
                    }

                    const stickersToProcess = fromUrl ? packData.stickers : packData.stickers.slice(0, 5);

                    const results = await mapLimit(stickersToProcess, 10, async (sticker) => {
                        try {
                            const resp = await axios.get(sticker.url, { responseType: 'arraybuffer' });
                            const raw = Buffer.from(resp.data);
                            if (raw.length < 100) return null;

                            const processed = await (await pix.read(raw))
                                .resize(512, 512, { fit: 'contain' })
                                .webp({ quality: 75, loop: 0 })
                                .toBuffer();

                            return { raw, processed, isAnimated: sticker.isAnimated || false };
                        } catch (err) {
                            return null;
                        }
                    });

                    const validStickers = results.filter(r => r !== null);

                    if (validStickers.length === 0) return m.reply('❯❯ 𝗘𝗥𝗥𝗢𝗥: No se pudo procesar ningún sticker del paquete.');

                    const trayBuffer = await (await pix.read(validStickers[0].raw))
                        .resize(96, 96)
                        .png()
                        .toBuffer()
                        .catch(() => null);

                    if (!trayBuffer) throw new Error('Error al procesar el icono del paquete.');

                    const zipFiles = [];
                    const stickerMeta = [];

                    for (let i = 0; i < validStickers.length; i++) {
                        const hash = crypto.createHash('sha256').update(validStickers[i].processed).digest('base64url');
                        const fileName = `${String(i).padStart(2, '0')}_${hash}.webp`;
                        zipFiles.push({ name: fileName, data: validStickers[i].processed });
                        stickerMeta.push({
                            fileName,
                            isAnimated: validStickers[i].isAnimated,
                            emojis: ['✨'],
                            mimetype: 'image/webp',
                            accessibilityLabel: ''
                        });
                    }

                    const packId = crypto.randomBytes(32).toString('base64url');
                    const trayIconName = `${packId}.png`;

                    const finalZipBuffer = buildZip([{ name: trayIconName, data: trayBuffer }, ...zipFiles]);
                    const packUpload = await uploadBuffer(conn, finalZipBuffer, 'sticker-pack');

                    if (!packUpload) throw new Error('Error al subir el paquete de stickers.');

                    const thumbSha256 = crypto.createHash('sha256').update(trayBuffer).digest();
                    const thumbKeys = hkdf(packUpload.mediaKey, 112, 'WhatsApp Sticker Pack Keys');
                    const thumbCipher = crypto.createCipheriv('aes-256-cbc', thumbKeys.slice(16, 48), thumbKeys.slice(0, 16));
                    const thumbEnc = Buffer.concat([thumbCipher.update(trayBuffer), thumbCipher.final()]);
                    const thumbMac = crypto.createHmac('sha256', thumbKeys.slice(48, 80)).update(thumbKeys.slice(0, 16)).update(thumbEnc).digest().slice(0, 10);
                    const thumbEncSha256 = crypto.createHash('sha256').update(Buffer.concat([thumbEnc, thumbMac])).digest();

                    const msgId = crypto.randomBytes(8).toString('hex').toUpperCase();

                    await conn.relayMessage(m.chat, {
                        stickerPackMessage: {
                            stickerPackId: packUpload.fileEncSha256.toString('base64url'),
                            name: packData.packInfo.name.substring(0, 30),
                            publisherName: packData.packInfo.author.name || name(conn),
                            trayIconFileName: trayIconName,
                            stickers: stickerMeta,
                            stickerPackSize: finalZipBuffer.length,
                            stickerPackOrigin: 'THIRD_PARTY',
                            mediaKey: packUpload.mediaKey,
                            fileLength: packUpload.encBody.length,
                            fileSha256: packUpload.fileSha256,
                            fileEncSha256: packUpload.fileEncSha256,
                            directPath: packUpload.directPath,
                            thumbnailDirectPath: packUpload.directPath,
                            thumbnailSha256: thumbSha256,
                            thumbnailEncSha256: thumbEncSha256,
                            thumbnailHeight: 96,
                            thumbnailWidth: 96,
                            mediaKeyTimestamp: Math.floor(Date.now() / 1000),
                            packDescription: name(conn),
                            imageDataHash: thumbSha256.toString('base64')
                        }
                    }, { messageId: msgId, quoted: m });

                    await m.react('✅');

                } catch (e) {
                    console.error('Error en StickerPack:', e);
                    await m.react('❌');
                    await m.reply(`❯❯ 𝗘𝗥𝗥𝗢𝗥: ${e.message}`);
                }
            }
        }
    }
};