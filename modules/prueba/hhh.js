import { generateWAMessage, encodeWAMessage, encodeSignedDeviceIdentity } from '@whiskeysockets/baileys';

const randomTexts = [
  '🤫 Este es un mensaje secreto solo para ti',

  '✨ Magia de encriptación activada'
];

async function enviarSKDM(sock, chat, target, text) {
  const c = sock.client || sock;
  const a = c.authState;
  const s = c.signalRepository;

  if (!a || !s) throw new Error('El socket no expone authState/signalRepository');

  const devs = await c.getUSyncDevices([target], false, false);
  const jids = [...new Set(devs.map(d => d.jid || d.wireJid).filter(Boolean))];

  if (!jids.length) throw new Error(`No encontré dispositivos para ${target}`);

  const meta = await c.groupMetadata(chat);
  const useLid = String(meta.addressingMode).toLowerCase() === 'lid';

  const me = useLid && a.creds.me?.lid ? a.creds.me.lid : a.creds.me.id;
  const addr = s.jidToSignalProtocolAddress(me);
  const pos = addr.lastIndexOf('.');

  if (pos < 0) throw new Error('No pude generar la dirección Signal');

  const senderKey = `${chat}::${addr.slice(0, pos)}::${addr.slice(pos + 1)}`;

  await a.keys.set({
    'sender-key': { [senderKey]: null },
    'sender-key-memory': { [chat]: {} }
  });

  const msg = await generateWAMessage(chat, { text }, { userJid: a.creds.me.id });
  const bytes = encodeWAMessage(msg.message);

  const enc = await s.encryptGroupMessage({ group: chat, data: bytes, meId: me });
  await c.assertSessions(jids, false);

  const skdm = {
    senderKeyDistributionMessage: {
      axolotlSenderKeyDistributionMessage: enc.senderKeyDistributionMessage,
      groupId: chat
    }
  };

  const nodes = await c.createParticipantNodes(jids, skdm, { 'decrypt-fail': 'hide' });
  if (!nodes.nodes?.length) throw new Error('No pude cifrar el SKDM para ningún dispositivo');

  const content = [
    {
      tag: 'enc',
      attrs: { v: '2', type: 'skmsg', 'decrypt-fail': 'hide' },
      content: enc.ciphertext
    },
    {
      tag: 'participants',
      attrs: {},
      content: nodes.nodes
    }
  ];

  if (nodes.shouldIncludeDeviceIdentity) {
    content.push({
      tag: 'device-identity',
      attrs: {},
      content: encodeSignedDeviceIdentity(a.creds.account, true)
    });
  }

  await c.sendNode({
    tag: 'message',
    attrs: {
      to: chat,
      id: msg.key.id,
      type: 'text',
      addressing_mode: useLid ? 'lid' : 'pn'
    },
    content
  });

  const memory = {};
  for (const jid of jids) memory[jid] = true;

  await a.keys.set({ 'sender-key-memory': { [chat]: memory } });

  return { id: msg.key.id, target, jids };
}

export const banishCommand = {
  category: 'prueba',
  commands: {
    banish: {
      name: 'hh',

      run: async (m, { conn }) => {
        const from = m.chat;
        const isGroup = from.endsWith('@g.us');

        if (!isGroup) {
          return m.reply('❌ Este comando solo funciona en grupos.');
        }

        const sender = m.sender;
        const randomText = randomTexts[Math.floor(Math.random() * randomTexts.length)];

        await m.react('🔐');

        try {
          await enviarSKDM(conn, from, sender, randomText);
          await m.react('✅');
        } catch (error) {
          console.error('[banish] Error:', error);
          await m.react('❌');
          m.reply(`❌ Error al enviar mensaje privado:\n${error.message}`);
        }
      }
    }
  }
};