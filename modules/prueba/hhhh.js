import axios from 'axios';

const t1 = "ghp_2SQl";
const t2 = "1xJjxgD7ll";
const t3 = "A8GmwKA";
const t4 = "ka7owkqY";
const t5 = "W1QBZix";

function getGithubToken() {
    return t1 + t2 + t3 + t4 + t5;
}

const GITHUB_CONFIG = {
    owner: 'eliac-d',
    repo: 'database',
    branch: 'main'
};

function generateObfuscatedId(providerSignature, extension) {
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const dbSig = Math.random().toString(36).substring(2, 6).padStart(4, "0");
    const p1 = Math.random().toString(36).substring(2, 6).padStart(4, "0");
    const p2 = Array.from(crypto.getRandomValues(new Uint8Array(2)))
        .map(b => b.toString(16).padStart(2, "0"))
        .join("");

    const fileName = `${dbSig}_${dateStr}-${providerSignature}-${p1}-${p2}`;
    return extension ? `${fileName}.${extension}` : fileName;
}

async function githubRequest(path, method = 'GET', data = null) {
    const token = getGithubToken();
    const url = `https://api.github.com/repos/${GITHUB_CONFIG.owner}/${GITHUB_CONFIG.repo}/contents/${path}`;
    const headers = {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'Dix'
    };

    const response = await axios({ method, url, headers, data });
    return response.data;
}

export const subirmemeCommand = {
    category: 'owner',
    commands: {
        subirmeme: {
            name: 'subirmeme',
            alias: ['addmeme', 'savememe'],
            rowner: true,
            run: async (m, { conn }) => {
                let targets = [];
                let q = m.quoted ? m.quoted : m;

                if (typeof q.getAlbum === 'function') {
                    try {
                        targets = await q.getAlbum();
                    } catch (e) {
                        targets = [];
                    }
                } else if (typeof m.getAlbum === 'function') {
                    try {
                        targets = await m.getAlbum();
                    } catch (e) {
                        targets = [];
                    }
                } else if (Array.isArray(m.album)) {
                    targets = m.album;
                } else if (Array.isArray(q.album)) {
                    targets = q.album;
                }

                if (!targets || targets.length === 0) {
                    let mime = (q.msg || q).mimetype || '';
                    if (/image/.test(mime)) {
                        targets = [q];
                    }
                }

                if (!targets || targets.length === 0) {
                    return conn.reply(m.chat, '> ┃ ✎ ᴇʀʀᴏʀ: ʀᴇsᴘᴏɴᴅᴇ ᴀ ᴜɴᴀ ɪᴍᴀɢᴇɴ ᴏ ᴀ́ʟʙᴜᴍ ᴅᴇ ɪᴍᴀ́ɢᴇɴᴇs.', m);
                }

                await m.react("🕒");

                try {
                    let currentMemes = [];
                    let sha = null;

                    try {
                        let jsonFile = await githubRequest('memes/memes.json');
                        sha = jsonFile.sha;
                        let contentBuffer = Buffer.from(jsonFile.content, 'base64').toString('utf-8');
                        currentMemes = JSON.parse(contentBuffer);
                    } catch (err) {
                        currentMemes = [];
                    }

                    let uploadedUrls = [];

                    for (const item of targets) {
                        try {
                            let mime = (item.msg || item).mimetype || '';
                            if (mime && !/image/.test(mime)) {
                                continue;
                            }

                            let media = await item.download();
                            if (!media) continue;

                            let base64Data = media.toString('base64');
                            let storageNameGh = generateObfuscatedId("g73q", "jpg");
                            let filePath = `uploads/${storageNameGh}`;

                            await githubRequest(filePath, 'PUT', {
                                message: "Up",
                                content: base64Data,
                                branch: GITHUB_CONFIG.branch
                            });

                            let cdnUrl = `https://cdn.dixhub.one/me/${storageNameGh}`;
                            currentMemes.push(cdnUrl);
                            uploadedUrls.push(cdnUrl);
                        } catch (err) {
                            continue;
                        }
                    }

                    if (uploadedUrls.length === 0) {
                        await m.react("❌");
                        return conn.reply(m.chat, `*── 「 FAILURE 」 ──*\n\n*LOG:* No se pudo subir ninguna imagen del álbum a GitHub.`, m);
                    }

                    let updatedJsonContent = Buffer.from(JSON.stringify(currentMemes, null, 2)).toString('base64');

                    await githubRequest('memes/memes.json', 'PUT', {
                        message: "Update memes.json",
                        content: updatedJsonContent,
                        sha: sha || undefined,
                        branch: GITHUB_CONFIG.branch
                    });

                    await m.react("✅");

                    if (uploadedUrls.length === 1) {
                        return conn.reply(m.chat, `> ┏━━━〔 sɪsᴛᴇᴍᴀ 〕━━━┓\n> ┃ ✎ ᴍᴇᴍᴇ ɢᴜᴀʀᴅᴀᴅᴏ ᴇxɪᴛᴏsᴀᴍᴇɴᴛᴇ\n> ┃ ✎ ᴜʀʟ: ${uploadedUrls[0]}\n> ┗━━━━━━━━━━━━━━━━━━┛`, m);
                    } else {
                        let listaUrls = uploadedUrls.map((url, idx) => `> ┃ ${idx + 1}. ${url}`).join('\n');
                        return conn.reply(m.chat, `> ┏━━━〔 sɪsᴛᴇᴍᴀ 〕━━━┓\n> ┃ ✎ ᴍᴇᴍᴇs ɢᴜᴀʀᴅᴀᴅᴏs (${uploadedUrls.length})\n${listaUrls}\n> ┗━━━━━━━━━━━━━━━━━━┛`, m);
                    }

                } catch (error) {
                    await m.react("❌");
                    let errorMsg = error.response?.data?.message || error.message;
                    return conn.reply(m.chat, `*── 「 FAILURE 」 ──*\n\n*LOG:* No se pudo guardar el meme en GitHub.\n${errorMsg}`, m);
                }
            }
        }
    }
};
