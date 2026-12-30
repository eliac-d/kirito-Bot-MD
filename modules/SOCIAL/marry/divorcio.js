import {
  resolveProfile,
  ensureProfile,
  senderSources,
  isMarried,
  marriedTo,
  overlap,
  updateProfile,
  syncCaches,
  labelFromIds,
  mentionList,
  dropGames
} from './marriage-ids.js'

export const divorceCommand = {
    category: 'social',
    commands: {
        divorcio: {
            name: 'divorcio',
            alias: ['divorce'],
            run: async (m, { conn, usedPrefix }) => {
                global.weddingGames = global.weddingGames || {}
                const prefix = usedPrefix || '.'

                const emisor = await ensureProfile(await resolveProfile(conn, senderSources(m)))
                if (!emisor) {
                    return m.reply('*♛ ERROR ✧*\n\n╰❒ No se pudo cargar tu perfil. Intenta de nuevo.')
                }

                if (!isMarried(emisor)) {
                    return m.reply('*♛ ERROR ✧*\n\n╰❒ No estás casado.')
                }

                const parejaBase = await resolveProfile(conn, [marriedTo(emisor)])

                if (!parejaBase.ids.length || overlap(parejaBase.ids, emisor.ids)) {
                    const fields = { marry: '', marryDate: 0 }
                    try {
                        await updateProfile(emisor, fields)
                    } catch {
                        return m.reply('*♛ ERROR ✧*\n\n╰❒ No se pudo actualizar tu estado civil. Intenta de nuevo.')
                    }
                    syncCaches(emisor, fields)
                    return m.reply('*♛ DIVORCIO FINALIZADO ✧*\n\n╰❒ Tu estado civil fue restablecido. Ahora eres libre.')
                }

                dropGames(m.chat, parejaBase.ids)

                const key = `${m.chat}-${parejaBase.id}`
                const emisorLabel = labelFromIds(emisor.ids)
                const parejaLabel = labelFromIds(parejaBase.ids)
                const menciones = mentionList(emisor.ids, parejaBase.ids)

                const game = {
                    tipo: 'divorcio',
                    chat: m.chat,
                    solicitante: emisor.id,
                    solicitanteIds: emisor.ids,
                    receptor: parejaBase.id,
                    receptorIds: parejaBase.ids,
                    timeout: null
                }

                game.timeout = setTimeout(() => {
                    if (global.weddingGames[key] === game) {
                        delete global.weddingGames[key]
                        conn.sendMessage(m.chat, {
                            text: `*♛ TIEMPO AGOTADO ✧*\n\n╰❒ La solicitud de divorcio expiró.`,
                            contextInfo: { mentionedJid: parejaBase.ids }
                        }).catch(() => {})
                    }
                }, 60000)

                global.weddingGames[key] = game

                return conn.sendMessage(m.chat, {
                    text: `*♛ SOLICITUD DE DIVORCIO ✧*\n\n╰❒ ${emisorLabel} quiere divorciarse de ${parejaLabel}.\n\n> Escribe *${prefix}aceptar* para confirmar o *${prefix}rechazar*.`,
                    contextInfo: { mentionedJid: menciones }
                }, { quoted: m })
            }
        }
    }
}