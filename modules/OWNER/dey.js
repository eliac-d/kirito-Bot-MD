import axios from 'axios';

const IA_ENDPOINT = 'https://ia.dixhub.one/';
const IA_PASSWORD = 'elian';

const memory = new Map();
const MAX_HISTORY = 10;
const TTL_MS = 60 * 60 * 1000;

setInterval(() => {
    const now = Date.now();
    for (const [key, val] of memory.entries()) {
        if (now - val.lastAccess > TTL_MS) memory.delete(key);
    }
}, 30 * 60 * 1000);

function getEntry(sender) {
    const entry = memory.get(sender);
    if (!entry) return null;
    if (Date.now() - entry.lastAccess > TTL_MS) {
        memory.delete(sender);
        return null;
    }
    entry.lastAccess = Date.now();
    return entry;
}

function parseProfileCommand(text) {
    const limpio = String(text || '').trim();
    const regex = /^nombre\s+(.+?)\s+edad\s+(\d{1,3})\s+g[eé]nero\s+(.+)$/i;
    const match = limpio.match(regex);
    if (!match) return null;

    const nombre = match[1].trim();
    const edad = match[2].trim();
    const genero = match[3].trim();

    if (!nombre || !edad || !genero) return null;

    return { nombre, edad, genero };
}

function buildPinnedContext(profile) {
    return [
        {
            role: 'user',
            content: `Perfil del usuario: nombre ${profile.nombre}, edad ${profile.edad}, género ${profile.genero}.`
        },
        {
            role: 'assistant',
            content: `Entendido, recordaré siempre que te llamas ${profile.nombre}, tienes ${profile.edad} años y tu género es ${profile.genero}.`
        }
    ];
}

function buildRegisterInstruction() {
    return [
        `> *✎ Antes de hablar con Elian, necesito que registres tus datos así:*`,
        `> *.elian nombre Deylin edad 16 género hombre*`,
        `> _Cuando los envíes con ese formato exacto, podrás escribirme lo que necesites._`
    ].join('\n');
}

function saveProfile(sender, profile) {
    const existing = getEntry(sender);
    const entry = {
        profile,
        pinned: buildPinnedContext(profile),
        history: existing ? existing.history : [],
        lastAccess: Date.now()
    };
    memory.set(sender, entry);
    return entry;
}

function getHistory(sender) {
    const entry = getEntry(sender);
    if (!entry || !entry.profile) return [];
    const maxRecent = Math.max(0, MAX_HISTORY - entry.pinned.length);
    const recent = entry.history.slice(-maxRecent);
    return [...entry.pinned, ...recent];
}

function saveExchange(sender, userMsg, assistantMsg) {
    const entry = getEntry(sender);
    if (!entry || !entry.profile) return;

    const maxRecent = Math.max(0, MAX_HISTORY - entry.pinned.length);
    const nextHistory = [
        ...entry.history,
        { role: 'user', content: userMsg },
        { role: 'assistant', content: assistantMsg }
    ];

    while (nextHistory.length > maxRecent) {
        nextHistory.shift();
    }

    entry.history = nextHistory;
    entry.lastAccess = Date.now();
    memory.set(sender, entry);
}

function clearHistory(sender) {
    memory.delete(sender);
}

export const elianCommand = {
    category: 'ai',
    commands: {
        elian: {
            name: 'elian',

            run: async (m, { conn, text }) => {
                if (!text) {
                    const entry = getEntry(m.sender);
                    if (!entry || !entry.profile) {
                        return m.reply(buildRegisterInstruction());
                    }
                    return m.reply(`> *✎ Dime, ¿qué te pasa?*`);
                }

                if (text.trim().toLowerCase() === 'reset') {
                    clearHistory(m.sender);
                    return m.reply(`> *🧹 Listo, borré tus datos y lo que habíamos hablado.*`);
                }

                const parsedProfile = parseProfileCommand(text);
                if (parsedProfile) {
                    saveProfile(m.sender, parsedProfile);
                    await m.react('✅');
                    return m.reply(
                        `> *📌 Datos guardados en caché:*\n> • *Nombre:* ${parsedProfile.nombre}\n> • *Edad:* ${parsedProfile.edad}\n> • *Género:* ${parsedProfile.genero}\n> _Ahora ya puedes escribirme lo que quieras usando .elian_`
                    );
                }

                const entry = getEntry(m.sender);
                if (!entry || !entry.profile) {
                    return m.reply(buildRegisterInstruction());
                }

                await m.react('💬');

                try {
                    const payload = {
                        pregunta: text,
                        password: IA_PASSWORD,
                        historial: getHistory(m.sender)
                    };

                    const { data } = await axios.post(
                        IA_ENDPOINT,
                        payload,
                        {
                            headers: {
                                'Content-Type': 'application/json; charset=utf-8'
                            },
                            timeout: 30000
                        }
                    );

                    const response =
                        data?.respuesta_texto ||
                        data?.resultado_ia?.response ||
                        data?.resultado_ia?.choices?.[0]?.message?.content;

                    if (!response || typeof response !== 'string') {
                        throw new Error('Respuesta inválida del servicio IA');
                    }

                    const respuestaFinal = response.trim();

                    await conn.sendMessage(
                        m.chat,
                        {
                            text: respuestaFinal,
                            mentions: [m.sender]
                        },
                        {
                            quoted: m,
                            linkPreview: false
                        }
                    );

                    saveExchange(m.sender, text, respuestaFinal);

                    await m.react('✅');

                } catch (e) {
                    console.error(
                        'Error en Elian IA:',
                        e.response ? JSON.stringify(e.response.data) : e.message
                    );

                    await m.react('✖️');

                    if (e.code === 'ECONNABORTED') {
                        return m.reply(`> *⚠ Tardó demasiado en responder. Intenta otra vez.*`);
                    }

                    m.reply(`> *⚠ Ahora no puedo responder. Intenta en un rato.*`);
                }
            }
        }
    }
};
