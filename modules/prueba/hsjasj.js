import axios from 'axios';
import https from 'node:https';

const GRAPHQL_URL = 'https://www.meta.ai/api/graphql';
const DOC_ID_CONVERSATION = 'cb847b8f8b5606187d2c721a1ca15311';

const userSessions = new Map();
const userLocks = new Map();

function adquirirCandadoUsuario(userId) {
  if (userLocks.get(userId)) {
    return false;
  }
  userLocks.set(userId, true);
  return true;
}

function liberarCandadoUsuario(userId) {
  userLocks.delete(userId);
}

function obtenerConfigMetaAI(session = {}) {
  const bearerToken =
    session.bearerToken ||
    process.env.META_AI_BEARER ||
    global.metaAiBearer ||
    '';

  const abraUserId =
    session.abraUserId ||
    process.env.META_AI_USER_ID ||
    global.metaAiUserId ||
    '';

  const conversationId =
    session.conversationId ||
    process.env.META_AI_CONVERSATION_ID ||
    global.metaAiConversationId ||
    '';

  const cookie =
    session.cookie ||
    process.env.META_AI_COOKIE ||
    global.metaAiCookie ||
    '';

  return {
    bearerToken: String(bearerToken).trim(),
    abraUserId: String(abraUserId).trim(),
    conversationId: String(conversationId).trim(),
    cookie: String(cookie).trim()
  };
}

async function obtenerMensajesMetaAI({
  conversationId,
  bearerToken,
  abraUserId,
  cookie = '',
  count = 20
}) {
  if (!conversationId) {
    throw new Error('Falta conversationId para consultar Meta AI.');
  }
  if (!bearerToken) {
    throw new Error('Falta bearerToken (Authorization Bearer) para consultar Meta AI.');
  }
  if (!abraUserId) {
    throw new Error('Falta abraUserId (x-abra-user-id) para consultar Meta AI.');
  }

  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'multipart/mixed, application/json',
    'Authorization': bearerToken.startsWith('Bearer ')
      ? bearerToken
      : `Bearer ${bearerToken}`,
    'x-abra-user-id': String(abraUserId),
    'User-Agent': 'Mozilla/5.0 (Android 15; Mobile; rv:158.0) Gecko/158.0 Firefox/158.0',
    'Referer': `https://www.meta.ai/prompt/${conversationId}`
  };

  if (cookie) {
    headers['Cookie'] = cookie;
  }

  const body = {
    doc_id: DOC_ID_CONVERSATION,
    variables: {
      conversationId,
      count
    }
  };

  const { data } = await axios.post(GRAPHQL_URL, body, { headers });

  const edges = data?.data?.conversation?.messages?.edges || [];

  const mensajes = edges.map(({ node }) => {
    const textoSeccion = node?.contentRenderer?.unified_response?.sections
      ?.map(s => s?.view_model?.primitive?.text)
      .filter(Boolean)
      .join('\n\n');

    return {
      id: node?.id,
      typename: node?.__typename,
      text: textoSeccion || node?.content || '',
      createdAt: node?.createdAt
    };
  });

  return mensajes;
}

function getBuffer(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    }).on('error', reject);
  });
}

async function enviarRespuestaMeta(m, conn, mensajeFormateado) {
  const thumbnail = await getBuffer('https://static.xx.fbcdn.net/rsrc.php/v3/y7/r/9d5.png').catch(() => null);
  const channelInfo = global.channelInfo || {};

  if (typeof conn.sendPreviewMessage === 'function') {
    await conn.sendPreviewMessage(m.chat, mensajeFormateado, {
      type: 3,
      ratio: 'landscape',
      url: global.surl ? global.surl(conn) : 'https://www.meta.ai',
      thumbnail: thumbnail,
      title: 'META AI',
      body: 'CATEGORÍA: Inteligencia Artificial',
      quoted: m,
      mentions: [m.sender],
      contextInfo: {
        ...channelInfo,
        mentionedJid: [m.sender]
      }
    });
  } else {
    await conn.sendMessage(m.chat, {
      text: mensajeFormateado,
      mentions: [m.sender],
      contextInfo: {
        ...channelInfo,
        mentionedJid: [m.sender]
      }
    }, { quoted: m });
  }
}

export const metaAiModule = {
  category: 'ai',
  commands: {
    metaai: {
      name: 'metaai',
      alias: ['mai', 'meta'],
      run: async (m, { conn, text, usedPrefix, command }) => {
        const userId = m.sender;

        if (!text) {
          return conn.sendMessage(m.chat, {
            text: `[ ✰ ] Escribe tu *consulta* para Meta AI.\n\n*Ejemplos:*\n> ${usedPrefix + command} ¿Quién eres?\n> ${usedPrefix + command} ultimo\n> ${usedPrefix + command} reset ← borra contexto`
          }, { quoted: m });
        }

        const textoLimpio = text.trim();

        if (/^reset$/i.test(textoLimpio)) {
          liberarCandadoUsuario(userId);
          userSessions.delete(userId);
          return conn.sendMessage(m.chat, { text: '[ ✅ ] Contexto reiniciado.' }, { quoted: m });
        }

        if (!adquirirCandadoUsuario(userId)) {
          return conn.sendMessage(m.chat, {
            text: '[ ⚠️ ] Ya tienes una consulta de Meta AI en proceso. Espera a que termine.'
          }, { quoted: m });
        }

        await m.react('🕓');

        try {
          const session = userSessions.get(userId) || {};
          const cfg = obtenerConfigMetaAI(session);

          if (!cfg.conversationId || !cfg.bearerToken || !cfg.abraUserId) {
            throw new Error('Configura META_AI_CONVERSATION_ID, META_AI_BEARER y META_AI_USER_ID (o guárdalos en userSessions).');
          }

          const mensajes = await obtenerMensajesMetaAI({
            conversationId: cfg.conversationId,
            bearerToken: cfg.bearerToken,
            abraUserId: cfg.abraUserId,
            cookie: cfg.cookie,
            count: 20
          });

          const mensajesAsistente = mensajes.filter(
            msg => msg.typename === 'AssistantMessage' && msg.text && msg.text.trim().length > 0
          );

          const ultimoAsistente = mensajesAsistente.length > 0
            ? mensajesAsistente[mensajesAsistente.length - 1]
            : null;

          if (!ultimoAsistente) {
            throw new Error('No se encontró ninguna respuesta de AssistantMessage en la conversación.');
          }

          userSessions.set(userId, {
            ...session,
            conversationId: cfg.conversationId,
            bearerToken: cfg.bearerToken,
            abraUserId: cfg.abraUserId,
            cookie: cfg.cookie,
            lastMessageId: ultimoAsistente.id || session.lastMessageId || null
          });

          const mensajeFormateado = ultimoAsistente.text.trim() || '_Sin respuesta._';

          await enviarRespuestaMeta(m, conn, mensajeFormateado);
          await m.react('✅');
        } catch (e) {
          await m.react('✖️');
          await conn.sendMessage(m.chat, {
            text: `[ ✖️ ] Error:\n${e.message || 'desconocido'}`
          }, { quoted: m });
        } finally {
          liberarCandadoUsuario(userId);
        }
      }
    }
  }
};
