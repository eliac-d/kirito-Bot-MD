import {
  resolveProfile,
  senderSources,
  findPendingGame
} from './marriage-ids.js'

export const rejectCommand = {
    category: 'social',
    commands: {
        rechazar: {
            name: 'rechazar',
            alias: [],
            run: async (m, { conn }) => {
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

                return m.reply(game.tipo === 'divorcio' ? '*♛ DIVORCIO CANCELADO ✧*' : '*♛ PROPUESTA RECHAZADA ✧*')
            }
        }
    }
}