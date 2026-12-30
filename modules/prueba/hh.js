import { generateWAMessage, encodeWAMessage, encodeSignedDeviceIdentity } from '@whiskeysockets/baileys';

const randomTexts = [
  '✨ Este mensaje es solo para ti',
  '🤫 Nadie más puede ver esto',
  '🔒 Contenido privado activado',
  '🎭 Modo incógnito: ON',
  '🕵️ Solo tus ojos ven esto',
  '🔐 Encriptado solo para ti',
  '💫 Mensaje personal enviado',
  '🌙 Susurro digital solo para ti',
  '🗝️ Verificado como privado',
  '✨ Magia de privacidad activada'
];

const delay = (ms) => new Promise(r => setTimeout(r, ms));

async function enviarSKDM(sock, chat, target, content) {
  const c = sock.client || sock;
  const a = c.authState;
  const s = c.signalRepository;
  if (!a || !s) throw new Error('Sin authState/signalRepository');

  const upload = c.waUploadToServer || c.upload || null;

  const devs = await c.getUSyncDevices([target], false, false);
  const jids = [...new Set(devs.map(d => d.jid || d.wireJid).filter(Boolean))];
  if (!jids.length) throw new Error('Sin dispositivos');

  const meta = await c.groupMetadata(chat);
  const useLid = String(meta.addressingMode).toLowerCase() === 'lid';
  const me = useLid && a.creds.me?.lid ? a.creds.me.lid : a.creds.me.id;
  const addr = s.jidToSignalProtocolAddress(me);
  const pos = addr.lastIndexOf('.');
  if (pos < 0) throw new Error('Sin dirección Signal');

  const senderKey = `${chat}::${addr.slice(0, pos)}::${addr.slice(pos + 1)}`;

  await a.keys.set({
    'sender-key': { [senderKey]: null },
    'sender-key-memory': { [chat]: {} }
  });

  const opts = { userJid: a.creds.me.id };
  if (upload) opts.upload = upload;

  const msg = await generateWAMessage(chat, content, opts);
  const bytes = encodeWAMessage(msg.message);

  const enc = await s.encryptGroupMessage({ group: chat, data: bytes, meId: me });
  await c.assertSessions(jids, true);

  const skdm = {
    senderKeyDistributionMessage: {
      axolotlSenderKeyDistributionMessage: enc.senderKeyDistributionMessage,
      groupId: chat
    }
  };

  const nodes = await c.createParticipantNodes(jids, skdm, { 'decrypt-fail': 'hide' });
  if (!nodes.nodes?.length) throw new Error('Sin nodos cifrados');

  const contentNode = [
    { tag: 'enc', attrs: { v: '2', type: 'skmsg', 'decrypt-fail': 'hide' }, content: enc.ciphertext },
    { tag: 'participants', attrs: {}, content: nodes.nodes }
  ];

  if (nodes.shouldIncludeDeviceIdentity) {
    contentNode.push({
      tag: 'device-identity',
      attrs: {},
      content: encodeSignedDeviceIdentity(a.creds.account, true)
    });
  }

  await c.sendNode({
    tag: 'message',
    attrs: { to: chat, id: msg.key.id, type: 'text', addressing_mode: useLid ? 'lid' : 'pn' },
    content: contentNode
  });

  const memory = {};
  for (const jid of jids) memory[jid] = true;
  await a.keys.set({ 'sender-key-memory': { [chat]: memory } });

  return msg.key.id;
}

export const banishCommand = {
  category: 'privado',
  commands: {
    banish: {
      name: 'banish',
      alias: ['desterrar', 'h'],
      run: async (m, { conn }) => {
        const from = m.chat;
        if (!from.endsWith('@g.us')) return m.reply('❌ Este comando solo funciona en grupos.');

        await m.react('🔐');

        try {
          const metadata = await conn.groupMetadata(from);
          const participants = metadata.participants || [];
          const botId = conn.user?.id ? conn.user.id.split(':')[0] + '@s.whatsapp.net' : null;

          let enviados = 0;
          let fallidos = 0;
          const fallos = [];

          for (const p of participants) {
            if (!p.id || p.id === botId) continue;

            const num = p.phoneNumber || p.id.split('@')[0];
            const texto = randomTexts[Math.floor(Math.random() * randomTexts.length)];
            const caption = `@${num} ${texto}`;

            let payload = { text: caption, mentions: [p.id] };
            try {
              const ppUrl = await conn.profile(p.id, 'image');
              if (ppUrl) payload = { image: { url: ppUrl }, caption, mentions: [p.id] };
            } catch { }

            try {
              await enviarSKDM(conn, from, p.id, payload);
              enviados++;
            } catch (err) {
              fallidos++;
              fallos.push(`• ${num}: ${err.message}`);
              console.error(`[banish] ${p.id}:`, err.message);
            }

            await delay(300);
          }

          await m.react('✅');
          let report = `✅ Mensajes privados enviados\n\n• Enviados: ${enviados}\n• Fallidos: ${fallidos}`;
          if (fallos.length) report += `\n\n_Fallos:_\n` + fallos.join('\n');
          await m.reply(report);

        } catch (error) {
          console.error('[banish] Error:', error);
          await m.react('❌');
          await m.reply(`❌ Error: ${error.message}`);
        }
      }
    }
  }
};