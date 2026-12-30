import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const IG_CONFIG = {
  cookie: process.env.IG_COOKIE || 'PEGA_AQUI_TU_COOKIE_COMPLETA_DE_INSTAGRAM',
  dirDatos: './database/ig_stats'
};

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function codigoAId(codigo) {
  let id = 0n;
  for (const c of codigo.slice(0, 11)) {
    const i = ALFABETO.indexOf(c);
    if (i < 0) return null;
    id = id * 64n + BigInt(i);
  }
  return id.toString();
}

function extraerCsrf(cookieStr) {
  const match = cookieStr.match(/csrftoken=([^;]+)/);
  return match ? match[1] : null;
}

async function resolverEnlace(url) {
  if (!url.includes('/share/')) return url;
  const res = await fetch(url, {
    method: 'HEAD',
    redirect: 'follow',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    }
  });
  return res.url;
}

async function obtenerEstadisticasNativo(codigo) {
  if (!IG_CONFIG.cookie || IG_CONFIG.cookie === 'PEGA_AQUI_TU_COOKIE_COMPLETA_DE_INSTAGRAM') {
    throw new Error('config');
  }

  const csrfToken = extraerCsrf(IG_CONFIG.cookie);
  if (!csrfToken) throw new Error('csrf');

  const mediaId = codigoAId(codigo);
  if (!mediaId) return { estado: 'invalido' };

  const endpoint = `https://www.instagram.com/api/v1/media/${mediaId}/info/`;

  const response = await fetch(endpoint, {
    method: 'GET',
    headers: {
      'Cookie': IG_CONFIG.cookie,
      'X-CSRFToken': csrfToken,
      'X-IG-App-ID': '936619743392459',
      'X-Requested-With': 'XMLHttpRequest',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept': '*/*',
      'Origin': 'https://www.instagram.com',
      'Referer': `https://www.instagram.com/p/${codigo}/`
    }
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('sesion_expirada');
  }

  if (!response.ok) {
    return { estado: 'noencontrada' };
  }

  const data = await response.json();
  const item = data.items && data.items[0];

  if (!item) return { estado: 'noencontrada' };

  return {
    estado: 'ok',
    usuario: item.user ? item.user.username : 'desconocido',
    likes: item.like_count || 0,
    comentarios: item.comment_count || 0,
    reproducciones: item.view_count || item.play_count || null,
    tipo: item.media_type,
    caption: item.caption ? item.caption.text : ''
  };
}

const MENSAJES = {
  invalido: '❌ Enlace de Instagram no válido.',
  noencontrada: '❌ No se pudo obtener información de la publicación (privada, eliminada o enlace incorrecto).'
};

export const statsCommand = {
  category: 'tools',
  commands: {
    igstats: {
      name: 'igstats',
      alias: ['stats', 'estadisticas'],
      libre: true,
      run: async function (m) {
        const textArgs = m.text ? m.text.trim().split(/\s+/).slice(1).join(' ') : '';
        const entrada = textArgs || (m.quoted && m.quoted.text) || '';

        const enlaceMatch = entrada.match(/https?:\/\/(?:www\.)?instagram\.com\/\S+/i);
        if (!enlaceMatch) {
          return m.reply('❌ Proporciona un enlace de Instagram o responde a un mensaje con el enlace.\n*Ejemplo:* `.igstats https://www.instagram.com/p/XXXXXXXX/`');
        }

        try {
          const urlFinal = await resolverEnlace(enlaceMatch[0]);
          const codigo = urlFinal.match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
          if (!codigo) return m.reply(MENSAJES.invalido);

          const r = await obtenerEstadisticasNativo(codigo[1]);

          if (r.estado === 'ok') {
            let tipoTexto = '📸 Publicación (Imagen)';
            if (r.tipo === 2) tipoTexto = '🎬 Reel / Video';
            if (r.tipo === 8) tipoTexto = '🖼️ Carrusel';

            let textoRespuesta = `📊 *ESTADÍSTICAS DE INSTAGRAM*\n\n` +
              `👤 *Usuario:* @${r.usuario}\n` +
              `📌 *Tipo:* ${tipoTexto}\n` +
              `❤️ *Me gusta:* ${r.likes.toLocaleString()}\n` +
              `💬 *Comentarios:* ${r.comentarios.toLocaleString()}\n`;

            if (r.reproducciones !== null) {
              textoRespuesta += `👁️ *Reproducciones:* ${r.reproducciones.toLocaleString()}\n`;
            }

            if (r.caption) {
              const captionCorto = r.caption.length > 100 ? r.caption.substring(0, 100) + '...' : r.caption;
              textoRespuesta += `\n📝 *Descripción:* _"${captionCorto}"_`;
            }

            return m.reply(textoRespuesta);
          }
          return m.reply(MENSAJES[r.estado]);
        } catch (e) {
          if (e.message === 'config') {
            return m.reply('⚙️ Falta configurar la cookie de sesión en `IG_CONFIG.cookie`.');
          }
          if (e.message === 'csrf') {
            return m.reply('⚙️ La cookie proporcionada no contiene el valor `csrftoken`.');
          }
          if (e.message === 'sesion_expirada') {
            return m.reply('🔐 La sesión de Instagram expiró. Actualiza la cookie de tu cuenta.');
          }
          return m.reply(`❌ Error interno: ${e.message}`);
        }
      }
    }
  }
};
