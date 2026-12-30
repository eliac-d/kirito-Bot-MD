import {
  resolveProfile,
  ensureProfile,
  senderSources,
  targetSourcesFrom,
  isMarried,
  marriedTo,
  overlap,
  isBotId,
  describe,
  labelFromIds,
  mentionList,
  dropGames
} from './marriage-ids.js'

export const marryCommand = {
    category: 'social',
    commands: {
        matrimonio: {
            name: 'matrimonio',
            alias: ['marry', 'casar'],
            run: async (m, { conn, text, usedPrefix }) => {
                global.weddingGames = global.weddingGames || {}
                const prefix = usedPrefix || '.'

                const emisor = await ensureProfile(await resolveProfile(conn, senderSources(m)))
                if (!emisor) {
                    return m.reply('*♛ ERROR ✧*\n\n╰❒ No se pudo cargar tu perfil. Intenta de nuevo.')
                }

                if (isMarried(emisor)) {
                    const pareja = await describe(conn, marriedTo(emisor))
                    return conn.sendMessage(m.chat, {
                        text: `*♛ AVISO ✧*\n\n╰❒ Ya estás casado con ${pareja.label}.`,
                        contextInfo: { mentionedJid: pareja.ids }
                    }, { quoted: m })
                }

                const targetSources = targetSourcesFrom(m, text)
                const objetivoBase = targetSources.length ? await resolveProfile(conn, targetSources) : null

                if (!objetivoBase || !objetivoBase.ids.length || overlap(objetivoBase.ids, emisor.ids)) {
                    return m.reply('*♛ ERROR ✧*\n\n╰❒ Menciona a la persona con la que te quieres casar.')
                }

                if (isBotId(conn, objetivoBase.ids)) {
                    return m.reply('*♛ ERROR ✧*\n\n╰❒ No puedes casarte con el bot.')
                }

                const objetivo = await ensureProfile(objetivoBase)
                if (!objetivo) {
                    return m.reply('*♛ ERROR ✧*\n\n╰❒ No se pudo registrar a ese usuario. Intenta de nuevo.')
                }

                if (isMarried(objetivo)) {
                    return m.reply('*♛ ERROR ✧*\n\n╰❒ Esa persona ya está casada.')
                }

                dropGames(m.chat, objetivo.ids)

                const key = `${m.chat}-${objetivo.id}`
                const emisorLabel = labelFromIds(emisor.ids)
                const objetivoLabel = labelFromIds(objetivo.ids)
                const menciones = mentionList(emisor.ids, objetivo.ids)

                const game = {
                    tipo: 'boda',
                    chat: m.chat,
                    solicitante: emisor.id,
                    solicitanteIds: emisor.ids,
                    receptor: objetivo.id,
                    receptorIds: objetivo.ids,
                    timeout: null
                }

                game.timeout = setTimeout(() => {
                    if (global.weddingGames[key] === game) {
                        delete global.weddingGames[key]
                        conn.sendMessage(m.chat, {
                            text: `*♛ TIEMPO AGOTADO ✧*\n\n╰❒ La propuesta para ${objetivoLabel} expiró.`,
                            contextInfo: { mentionedJid: objetivo.ids }
                        }).catch(() => {})
                    }
                }, 60000)

                global.weddingGames[key] = game

                return conn.sendMessage(m.chat, {
                    text: `*♛ PROPUESTA DE MATRIMONIO ✧*\n\n╰❒ ${emisorLabel} le pide matrimonio a ${objetivoLabel}.\n\n> Tienes 60 segundos.\n> Escribe *${prefix}aceptar* o *${prefix}rechazar*`,
                    contextInfo: { mentionedJid: menciones }
                }, { quoted: m })
            }
        }
    }
}