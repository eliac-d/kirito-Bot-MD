import { runReaction } from './_runReaction.js'

export const sadCommand = {
    category: 'interacciones',
    commands: {
        sad: {
            name: 'spit',
            alias: ['escupir'],
            libre: true,
            run: async (m, ctx) => runReaction('spit', m, ctx)
        }
    }
};