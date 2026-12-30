import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const IG_CONFIG = {
  cookie: process.env.IG_COOKIE || 'PEGA_AQUI_TU_COOKIE_COMPLETA_DE_INSTAGRAM',
  maxDia: Number(process.env.IG_MAX_LIKES_DIA || 60),
  dirDatos: './database/ig_like'
};

const ARCHIVO_ESTADO = path.join(IG_CONFIG.dirDatos, 'estado.json');
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const hoyStr = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });

async function asegurarDir() {
  await mkdir(IG_CONFIG.dirDatos, { recursive: true });
}

async function leerJson(ruta, defecto) {
  try {
    return JSON.parse(await readFile(ruta, 'utf8'));
  } catch {
    return defecto;
  }
}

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

let cola = Promise.resolve();
const enCola = (fn) => {
  const p = cola.then(fn, fn);
  cola = p.catch(() => {});
  return p;
};

async function darLikeNativo(codigo) {
  if (!IG_CONFIG.cookie || IG_CONFIG.cookie === 'PEGA_AQUI_TU_COOKIE_COMPLETA_DE_INSTAGRAM') {
    throw new Error('config');
  }

  const csrfToken = extraerCsrf(IG_CONFIG.cookie);
  if (!csrfToken) throw new Error('csrf');

  const mediaId = codigoAId(codigo);
  if (!mediaId) return { estado: 'invalido' };

  await asegurarDir();
  const estado = await leerJson(ARCHIVO_ESTADO, { fecha: hoyStr(), hoy: 0 });

  if (estado.fecha !== hoyStr()) {
    estado.fecha = hoyStr();
    estado.hoy = 0;
  }

  if (estado.hoy >= IG_CONFIG.maxDia) return { estado: 'limite' };

  const endpoint = `https://www.instagram.com/api/v1/web/likes/${mediaId}/like/`;

  const response = await fetch(endpoint, {
    method: 'POST',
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
    const errText = await response.text();
    if (errText.includes('login_required')) throw new Error('sesion_expirada');
    return { estado: 'noencontrada' };
  }

  const data = await response.json();

  if (data.status === 'ok') {
    estado.hoy++;
    await writeFile(ARCHIVO_ESTADO, JSON.stringify(estado, null, 2));
    return { estado: 'ok', restantes: IG_CONFIG.maxDia - estado.hoy };
  }

  return { estado: 'noencontrada' };
}

const MENSAJES = {
  invalido: '❌ Enlace de Instagram no válido.',
  limite: '⚠️ Se alcanzó el límite diario de likes. Intenta mañana.',
  noencontrada: '❌ No se pudo dar like (publicación privada, eliminada o bloqueo temporal).'
};

export const likeCommand = {
  category: 'tools',
  commands: {
    like: {
      name: 'like',
      alias: ['iglike', 'darlike'],
      libre: true,
      run: async function (m) {
        const textArgs = m.text ? m.text.trim().split(/\s+/).slice(1).join(' ') : '';
        const entrada = textArgs || (m.quoted && m.quoted.text) || '';

        const enlaceMatch = entrada.match(/https?:\/\/(?:www\.)?instagram\.com\/\S+/i);
        if (!enlaceMatch) {
          return m.reply('❌ Proporciona un enlace de Instagram o responde a un mensaje con el enlace.\n*Ejemplo:* `.like https://www.instagram.com/p/XXXXXXXX/`');
        }

        try {
          const urlFinal = await resolverEnlace(enlaceMatch[0]);
          const codigo = urlFinal.match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
          if (!codigo) return m.reply(MENSAJES.invalido);

          const r = await enCola(() => darLikeNativo(codigo[1]));

          if (r.estado === 'ok') {
            return m.reply(`❤️ Like enviado correctamente.\n_(Likes disponibles hoy: ${r.restantes})_`);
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
