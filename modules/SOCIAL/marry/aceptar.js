import {
  resolveProfile,
  ensureProfile,
  senderSources,
  findPendingGame,
  isMarried,
  updateProfile,
  syncCaches,
  applyToUser,
  labelFromIds,
  mentionList
} from './marriage-ids.js'

export const acceptCommand = {
    category: 'social',
    commands: {
        aceptar: {
            name: 'aceptar',
            alias: [],
            run: async (m, { conn, user }) => {
                global.weddingGames = global.weddingGames || {}

                const emisor = await resolveProfile(conn, senderSources(m))
                if (!emisor.ids.length) {
                    return m.reply('*♛ ERROR ✧*\n\n╰❒ No se pudo identificar tu perfil. Intenta de nuevo.')
                }

                const pending = findPendingGame(m.chat, emisor)
                if (!pending) return m.reply('*♛ AVISO ✧*\n\n╰❒ No tienes peticiones pendientes.')

                const { key, game } = pending
                clearTimeout(game.timeout)
                delete global.weddingGames[key]

                const parejaA = await ensureProfile(await resolveProfile(conn, game.solicitanteIds))
                const parejaB = await ensureProfile(await resolveProfile(conn, game.receptorIds))

                if (!parejaA || !parejaB) {
                    return m.reply('*♛ ERROR ✧*\n\n╰❒ Usuario no encontrado en la base de datos.')
                }

                if (game.tipo === 'divorcio') {
                    const fields = { marry: '', marryDate: 0 }
                    try {
                        await updateProfile(parejaA, fields)
                        await updateProfile(parejaB, fields)
                    } catch {
                        return m.reply('*♛ ERROR ✧*\n\n╰❒ No se pudo completar el divorcio. Intenta de nuevo.')
                    }
                    syncCaches(parejaA, fields)
                    syncCaches(parejaB, fields)
                    applyToUser(user, fields)
                    return m.reply('*♛ DIVORCIO FINALIZADO ✧*\n\n╰❒ Ambos han aceptado la separación. Ahora son libres.')
                }

                if (isMarried(parejaA) || isMarried(parejaB)) {
                    return m.reply('*♛ ERROR ✧*\n\n╰❒ Uno de los dos ya se casó con otra persona.')
                }

                const now = Date.now()
                const fieldsA = { marry: parejaB.id, marryDate: now }
                const fieldsB = { marry: parejaA.id, marryDate: now }

                try {
                    await updateProfile(parejaA, fieldsA)
                    try {
                        await updateProfile(parejaB, fieldsB)
                    } catch (error) {
                        await updateProfile(parejaA, { marry: '', marryDate: 0 }).catch(() => {})
                        throw error
                    }
                } catch {
                    return m.reply('*♛ ERROR ✧*\n\n╰❒ No se pudo completar la boda. Intenta de nuevo.')
                }

                syncCaches(parejaA, fieldsA)
                syncCaches(parejaB, fieldsB)
                applyToUser(user, fieldsB)

                return conn.sendMessage(m.chat, {
                    text: `*♛ ¡BODA FINALIZADA! ✧*\n\n╰❒ ${labelFromIds(parejaA.ids)} y ${labelFromIds(parejaB.ids)} ahora están casados.`,
                    contextInfo: { mentionedJid: mentionList(parejaA.ids, parejaB.ids) }
                }, { quoted: m })
            }
        }
    }
}