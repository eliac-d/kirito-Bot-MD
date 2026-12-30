import axios from 'axios';

const CHANNEL_JID = '120363413904113167@newsletter';
const STATE = new Map();

function getState(jid = CHANNEL_JID) {
  if (!STATE.has(jid)) {
    STATE.set(jid, {
      step: 0,
      mainResults: null,
      winner: null,
      subPoll: null,
      subResults: null,
      subWinner: null,
      queries: null,
      lastRequester: null
    });
  }
  return STATE.get(jid);
}

function getApiKey() {
  try { return apikey; } catch { return global.apikey; }
}

function getOwnerJid() {
  try {
    const o = global.owner;
    if (!o?.length) return null;
    const first = Array.isArray(o[0]) ? o[0][0] : o[0];
    const num = String(first).replace(/\D/g, '');
    return num ? `${num}@s.whatsapp.net` : null;
  } catch { return null; }
}

function extractJson(txt = '') {
  if (!txt) return null;
  const m = txt.match(/```json\s*([\s\S]*?)```/i) || txt.match(/```\s*([\s\S]*?)```/) || txt.match(/(\{[\s\S]*\})/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

function unwrapMessage(msg) {
  if (!msg) return null;
  const wrappers = ['ephemeralMessage','viewOnceMessage','viewOnceMessageV2','documentWithCaptionMessage','editedMessage','deviceSentMessage'];
  for (const w of wrappers) {
    if (msg[w]?.message) return unwrapMessage(msg[w].message);
  }
  return msg;
}

function findPollSnapshot(m) {
  const dig = (obj) => {
    if (!obj) return null;
    const inner = unwrapMessage(obj);
    if (!inner) return null;
    if (inner.pollResultSnapshotMessage) return inner.pollResultSnapshotMessage;
    const quoted = inner.extendedTextMessage?.contextInfo?.quotedMessage;
    if (quoted) {
      const q = unwrapMessage(quoted);
      if (q?.pollResultSnapshotMessage) return q.pollResultSnapshotMessage;
    }
    return null;
  };

  let snap = dig(m.message);
  if (snap) return snap;

  if (m.quoted) {
    if (m.quoted.message) {
      snap = dig(m.quoted.message);
      if (snap) return snap;
    }
    if (m.quoted.msg) {
      snap = dig(m.quoted.msg);
      if (snap) return snap;
    }
    snap = dig(m.quoted);
    if (snap) return snap;
  }

  return null;
}

const aiSession = {};

async function askAI(prompt) {
  const params = { text: prompt };
  if (aiSession.conversation_id) params.conversation_id = aiSession.conversation_id;
  if (aiSession.auth_token) params.auth_token = aiSession.auth_token;
  if (aiSession.session_cookie) params.session_cookie = aiSession.session_cookie;
  if (aiSession.client_session_id) params.client_session_id = aiSession.client_session_id;
  const { data: res } = await axios.get('https://dixhub.one/v1/deepai', {
    params,
    headers: { 'x-api-key': getApiKey(), Accept: 'application/json' },
    timeout: 120000
  });
  if (!res?.success) throw new Error(res?.data?.response || 'IA no disponible');
  Object.assign(aiSession, {
    conversation_id: res.conversation_id || aiSession.conversation_id,
    auth_token: res.auth_token || aiSession.auth_token,
    session_cookie: res.session_cookie || aiSession.session_cookie,
    client_session_id: res.client_session_id || aiSession.client_session_id
  });
  return String(res.data?.response || res.reply || '').trim();
}


function buildTally(pollVotes) {
  const total = pollVotes.reduce((a, v) => a + Number(v.optionVoteCount || 0), 0);
  const medals = ['🥇', '🥈', '🥉'];
  const lines = [...pollVotes]
    .sort((a, b) => Number(b.optionVoteCount || 0) - Number(a.optionVoteCount || 0))
    .map((v, i) => {
      const c = Number(v.optionVoteCount || 0);
      const pct = total ? (c / total) * 100 : 0;
      const filled = Math.max(0, Math.min(10, Math.round(pct / 10)));
      const bar = '█'.repeat(filled) + '░'.repeat(10 - filled);
      return `${medals[i] || `*${i + 1}.*`} *${v.optionName}*\n   ${bar}  ${c} voto${c === 1 ? '' : 's'} (${pct.toFixed(1)}%)`;
    });
  return `📊 *RESULTADOS DE LA ENCUESTA*\n\n${lines.join('\n\n')}\n\n👥 *Total de votos:* ${total}`;
}

async function aiComment(pollVotes, winner) {
  try {
    const data = pollVotes.map(v => `- ${v.optionName}: ${v.optionVoteCount} votos`).join('\n');
    const txt = await askAI(
      `Datos EXACTOS de una encuesta:\n${data}\nGanador: ${winner}\n\n` +
      `Escribe UN comentario breve (máximo 2 líneas), con emojis, anunciando el ganador y motivando a votar la siguiente encuesta. NO repitas los números, NO inventes datos.`
    );
    return txt.slice(0, 300);
  } catch { return ''; }
}

async function generateSubPoll(winner) {
  const key = winner.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const fallbackMap = {
    'musica': { name: '🎵 ¿Qué género musical quieres?', values: ['Reggaetón', 'Phonk', 'Cumbia', 'Rap', 'Electrónica'] },
    'stickers': { name: '🖼️ ¿Qué tipo de stickers quieres?', values: ['Gatos', 'Perros', 'Animales', 'Anime', 'Memes TikTok'] },
    'audios': { name: '🔊 ¿Qué tipo de audios quieres?', values: ['Frases', 'Risas', 'Efectos', 'Cantos', 'ASMR'] },
    'memes': { name: '😂 ¿Qué tipo de memes quieres?', values: ['TikTok', 'Gatos', 'Anime', 'Frases', 'Videos'] }
  };
  const fallback = fallbackMap[key] || { name: `📌 ¿Qué tipo de ${winner} quieres?`, values: ['Opción A', 'Opción B', 'Opción C'] };

  try {
    const raw = await askAI(
      `La comunidad votó y ganó "${winner}". Genera la SIGUIENTE encuesta para afinar qué contenido exacto enviar.\n` +
      `Responde ÚNICAMENTE con JSON válido: {"name":"pregunta con emoji","values":["op1","op2","op3","op4","op5"]}\n` +
      `Entre 3 y 5 opciones, español, cada opción 1-3 palabras, temas concretos y buscables.`
    );
    const parsed = extractJson(raw);
    if (parsed?.name && Array.isArray(parsed.values) && parsed.values.length >= 2) {
      return {
        name: String(parsed.name).slice(0, 90),
        values: parsed.values.slice(0, 5).map(v => String(v).slice(0, 40))
      };
    }
  } catch {}
  return fallback;
}

async function generateQueries(cat, sub) {
  const fallback = [
    `${sub} ${cat} pack`,
    `${sub} ${cat} para sticker`,
    `${sub} ${cat} tiktok`,
    `${sub} ${cat} whatsapp`,
    `${sub} ${cat} telegram`
  ];
  try {
    const raw = await askAI(
      `La comunidad eligió "${cat}" y luego "${sub}". Genera 20 búsquedas CONCRETAS para encontrar contenido de "${sub}" dentro de "${cat}".\n` +
      `Formato: una búsqueda por línea empezando con "- ", sin numeración. Incluye variantes en inglés y plataformas (TikTok, Pinterest, Telegram, YouTube).`
    );
    const list = raw.split('\n').map(l => l.trim()).filter(l => /^[-•*]\s+/.test(l)).map(l => l.replace(/^[-•*]\s+/, '').trim()).filter(Boolean);
    if (list.length >= 5) return list.slice(0, 30);
  } catch {}
  return fallback;
}

function formatExamplePoll(poll) {
  return (
    `📝 *ENCUESTA DE EJEMPLO — créala en el canal*\n\n` +
    `*Pregunta:*\n${poll.name}\n\n` +
    `*Opciones:*\n${poll.values.map((v, i) => `${i + 1}. ${v}`).join('\n')}\n\n` +
    `_Copia estos datos y crea la encuesta manualmente en el canal desde tu WhatsApp._`
  );
}

export async function handlePollSnapshot(conn, snapshot, requester) {
  const votes = snapshot?.pollVotes;
  if (!Array.isArray(votes) || !votes.length) return { ok: false, reason: 'sin votos' };

  const total = votes.reduce((a, v) => a + Number(v.optionVoteCount || 0), 0);
  if (!total) return { ok: false, reason: 'sin votos' };

  const st = getState();
  const sorted = [...votes].sort((a, b) => Number(b.optionVoteCount || 0) - Number(a.optionVoteCount || 0));
  const winner = sorted[0].optionName;

  const tally = buildTally(sorted);
  const comment = await aiComment(sorted, winner);
  const tallyMsg = comment ? `${tally}\n\n🤖 ${comment}` : tally;

  if (st.step === 1) {
    st.mainResults = sorted;
    st.winner = winner;

    await conn.sendMessage(CHANNEL_JID, { text: tallyMsg }).catch(() => {});

    const nextPoll = await generateSubPoll(winner);
    st.subPoll = nextPoll;
    st.step = 2;

    if (requester) {
      await conn.sendMessage(requester, {
        text: `${tallyMsg}\n\n🏆 Ganó *${winner}*\n\n${formatExamplePoll(nextPoll)}`
      }).catch(() => {});
    }

    await conn.sendMessage(CHANNEL_JID, {
      text: `🏆 Ganó *${winner}*.\n\n👉 Se viene la siguiente encuesta para afinar el contenido. ¡Vota!`
    }).catch(() => {});

    return { ok: true, step: 'main', winner, nextPoll };
  }

  if (st.step === 2) {
    st.subResults = sorted;
    st.subWinner = winner;

    await conn.sendMessage(CHANNEL_JID, { text: tallyMsg }).catch(() => {});

    const queries = await generateQueries(st.winner, winner);
    st.queries = queries;

    await conn.sendMessage(CHANNEL_JID, {
      text: `✅ *SELECCIÓN FINAL*\n• Categoría: *${st.winner}*\n• Tipo: *${winner}*\n\n⏳ Preparando el contenido...`
    }).catch(() => {});

    const listText =
      `${tallyMsg}\n\n` +
      `✅ *SELECCIÓN FINAL*\n• Categoría: *${st.winner}*\n• Tipo: *${winner}*\n\n` +
      `📋 *LISTA DE BÚSQUEDAS*\n` +
      queries.map((q, i) => `${i + 1}. ${q}`).join('\n') +
      `\n\n_Total: ${queries.length} búsquedas._`;

    const dest = getOwnerJid() || requester;
    if (dest) await conn.sendMessage(dest, { text: listText }).catch(() => {});

    st.step = 0;
    return { ok: true, step: 'sub', winner, queries };
  }

  return { ok: false, reason: 'no hay encuesta activa' };
}

export async function handlePollUpdate() {
  return false;
}

export const pollAiModule = {
  category: 'ai',
  commands: {
    encuesta: {
      name: 'encuesta',
      alias: ['pollai', 'iniciar'],
      run: async (m, { conn }) => {
        const st = getState();
        st.lastRequester = m.sender;
        st.step = 1;
        st.mainResults = null;
        st.winner = null;
        st.subPoll = null;
        st.subResults = null;
        st.subWinner = null;
        st.queries = null;

        const example = {
          name: '🎯 ¿Qué quieres que envíe hoy al canal?',
          values: ['Música', 'Stickers', 'Audios', 'Memes']
        };

        await conn.sendMessage(m.chat, {
          text:
            `📊 *SESIÓN INICIADA*\n\n` +
            `Crea esta encuesta en el canal manualmente:\n\n` +
            formatExamplePoll(example) +
            `\n\n👉 Cuando termine la votación, *reenvía el mensaje de resultados* al chat y responde con *.votos*`
        }, { quoted: m });

        await conn.sendMessage(CHANNEL_JID, {
          text: `🎯 *NUEVA ENCUESTA*\n\n¿Qué quieres que envíe hoy al canal?\n\n1. Música\n2. Stickers\n3. Audios\n4. Memes\n\n_Vota en la encuesta adjunta 👇_`
        }).catch(() => {});
      }
    },

    votos: {
      name: 'votos',
      alias: ['snapshot', 'resultados', 'vervotos'],
      run: async (m, { conn, text }) => {
        let snap = findPollSnapshot(m);

        if (!snap && text) {
          const j = extractJson(text);
          snap = j?.pollResultSnapshotMessage || j;
        }

        if (!snap?.pollVotes) {
          return conn.sendMessage(m.chat, {
            text:
              `❌ No se encontró el *pollResultSnapshotMessage*.\n\n` +
              `*Cómo usarlo:*\n` +
              `1. Reenvía el mensaje de resultados del canal aquí\n` +
              `2. Responde a ese mensaje con *.votos*\n` +
              `3. O pega el JSON directamente con *.votos {json}*`
          }, { quoted: m });
        }

        await m.react?.('⏳');

        try {
          const result = await handlePollSnapshot(conn, snap, m.sender);
          if (!result.ok) {
            await m.react?.('⚠️');
            return conn.sendMessage(m.chat, {
              text: `⚠️ No se pudo procesar: ${result.reason || 'error'}\n\nUsa *.encuesta* para iniciar una sesión.`
            }, { quoted: m });
          }
          await m.react?.('✅');
          await conn.sendMessage(m.chat, {
            text: `✅ *Procesado por la IA*\n\nGanador: *${result.winner}*\nPaso: ${result.step === 'main' ? 'Encuesta principal' : 'Sub-encuesta'}`
          }, { quoted: m });
        } catch (e) {
          console.error(e);
          await m.react?.('❌');
          await conn.sendMessage(m.chat, { text: `❌ Error: ${e.message}` }, { quoted: m });
        }
      }
    },

    estado: {
      name: 'estado',
      alias: ['status', 'pollestado'],
      run: async (m, { conn }) => {
        const st = getState();
        const stepNames = { 0: 'inactivo', 1: 'esperando encuesta principal', 2: 'esperando sub-encuesta' };
        return conn.sendMessage(m.chat, {
          text:
            `📊 *ESTADO DE LA SESIÓN*\n\n` +
            `• Paso: *${stepNames[st.step]}*\n` +
            `• Ganador principal: *${st.winner || '—'}*\n` +
            `• Sub-ganador: *${st.subWinner || '—'}*\n` +
            `• Búsquedas generadas: ${st.queries?.length || 0}`
        }, { quoted: m });
      }
    },

    busquedas: {
      name: 'busquedas',
      alias: ['queries', 'lista'],
      run: async (m, { conn }) => {
        const st = getState();
        if (!st.queries?.length) {
          return conn.sendMessage(m.chat, {
            text: '⚠️ Aún no hay lista. Completa las 2 encuestas primero.'
          }, { quoted: m });
        }
        return conn.sendMessage(m.chat, {
          text: `📋 *LISTA DE BÚSQUEDAS*\n> ${st.winner} › ${st.subWinner}\n\n${st.queries.map((q, i) => `${i + 1}. ${q}`).join('\n')}`
        }, { quoted: m });
      }
    },

    resetencuesta: {
      name: 'resetencuesta',
      alias: ['resetpoll', 'cancelar'],
      run: async (m, { conn }) => {
        STATE.delete(CHANNEL_JID);
        return conn.sendMessage(m.chat, { text: '✅ Sesión reiniciada.' }, { quoted: m });
      }
    }
  }
};