import fetch from "node-fetch";
import { FormData, Blob } from "formdata-node";
import { fileTypeFromBuffer } from "file-type";

const DIX_API_KEY = apikey;
const DIX_BASE    = 'https://dixhub.one';

async function collectImageTargets(m, q) {
    let targets = [];
    if (typeof q.getAlbum === 'function') {
        try { targets = await q.getAlbum(); } catch (_) { targets = []; }
    } else if (typeof m.getAlbum === 'function') {
        try { targets = await m.getAlbum(); } catch (_) { targets = []; }
    } else if (Array.isArray(m.album)) {
        targets = m.album;
    } else if (Array.isArray(q.album)) {
        targets = q.album;
    }
    if (!targets || targets.length === 0) {
        const mime = (q.msg || q).mimetype || '';
        if (mime && /image/.test(mime)) targets = [q];
    }
    return targets || [];
}

async function safeJson(res) {
    try { return await res.json(); } catch (_) { return null; }
}

export const dixCommands = {
    category: 'tools',
    commands: {
        pdf: {
            name: 'pdf',
            alias: ['topdf', 'img2pdf'],
            run: async (m, { conn, command }) => {
                const q = m.quoted ? m.quoted : m;
                const targets = await collectImageTargets(m, q);

                if (targets.length === 0) {
                    return m.reply(`> ✰⋆͙̈ Responde a una imagen o un álbum de imágenes con el comando ➠ *${command}*`);
                }
                if (targets.length > 20) {
                    return m.reply("> ⚔ Máximo 20 imágenes por solicitud.");
                }

                await m.react('🕒');

                try {
                    const formData = new FormData();
                    let appended = 0;

                    for (const item of targets) {
                        try {
                            const mime = (item.msg || item).mimetype || '';
                            if (!/image/.test(mime)) continue;

                            const buffer = await item.download();
                            if (!buffer) continue;

                            const type = await fileTypeFromBuffer(buffer);
                            const fileName = `img_${Date.now()}_${appended}.${type?.ext || 'jpg'}`;
                            const blob = new Blob([buffer], { type: mime || type?.mime || 'image/jpeg' });
                            formData.append('file', blob, fileName);
                            appended++;
                        } catch (_) { continue; }
                    }

                    if (appended === 0) {
                        await m.react('❌');
                        return m.reply("> ⚔ No se pudo procesar ninguna imagen.");
                    }

                    const res = await fetch(`${DIX_BASE}/v1/pdf`, {
                        method: 'POST',
                        body: formData,
                        headers: {
                            'x-api-key': DIX_API_KEY,
                            'User-Agent': 'Drive-Client'
                        }
                    });

                    if (!res.ok) {
                        const err = await safeJson(res);
                        await m.react('❌');
                        return m.reply(`> ⚔ Error: ${err?.error?.message || `HTTP ${res.status}`}`);
                    }

                    const pdfBuffer = Buffer.from(await res.arrayBuffer());

                    await conn.sendMessage(m.chat, {
                        document: pdfBuffer,
                        mimetype: 'application/pdf',
                        fileName: `converted_${Date.now()}.pdf`,
                        caption: `*── 「 DIX PDF 」 ──*\n\n▢ *Imágenes:* ${appended}\n\n> *Powered by Dix.*`
                    }, { quoted: m });
                    await m.react('✅');

                } catch (e) {
                    await m.react('❌');
                    m.reply(`> ⚔ Error: ${e.message}`);
                }
            }
        },

        pdfimg: {
            name: 'pdfimg',
            alias: ['pdf2img', 'topdfimg'],
            run: async (m, { conn, command }) => {
                const q = m.quoted ? m.quoted : m;
                const mime = (q.msg || q).mimetype || '';

                if (!/pdf/.test(mime)) {
                    return m.reply(`> ✰⋆͙̈ Responde a un archivo PDF con el comando ➠ *${command}*`);
                }

                await m.react('🕒');

                try {
                    const buffer = await q.download();
                    if (!buffer) {
                        await m.react('❌');
                        return m.reply("> ⚔ No se pudo descargar el PDF.");
                    }

                    const formData = new FormData();
                    const blob = new Blob([buffer], { type: 'application/pdf' });
                    formData.append('file', blob, `file_${Date.now()}.pdf`);

                    const res = await fetch(`${DIX_BASE}/v1/pdfimg`, {
                        method: 'POST',
                        body: formData,
                        headers: {
                            'x-api-key': DIX_API_KEY,
                            'User-Agent': 'Drive-Client'
                        }
                    });

                    if (!res.ok) {
                        const err = await safeJson(res);
                        await m.react('❌');
                        return m.reply(`> ⚔ Error: ${err?.error?.message || `HTTP ${res.status}`}`);
                    }

                    const zipBuffer = Buffer.from(await res.arrayBuffer());

                    await conn.sendMessage(m.chat, {
                        document: zipBuffer,
                        mimetype: 'application/zip',
                        fileName: `images_${Date.now()}.zip`,
                        caption: `*── 「 DIX PDF → IMG 」 ──*\n\n> *Powered by Dix.*`
                    }, { quoted: m });
                    await m.react('✅');

                } catch (e) {
                    await m.react('❌');
                    m.reply(`> ⚔ Error: ${e.message}`);
                }
            }
        }
    }
};