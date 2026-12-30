const REACTIONS = {
    hug: {
        emoji: '🫂',
        txt_solo: '> ❒ @user1 se está abrazando así mismo/a...',
        txt_mencion: '> ❏ @user1 le está dando un fuerte abrazo a @user2 🫂',
        links: [
            'https://media.tenor.com/J7eGDvGeP9IAAAPo/enage-kiss-anime-hug.mp4',
            'https://media.tenor.com/7f9CqFtd4SsAAAPo/hug.mp4',
            'https://media.tenor.com/sJATVEhZ_VMAAAPo/max-and-kaylee-profile-picture.mp4',
            'https://media.tenor.com/ApfJHef4J1UAAAPo/love-anime.mp4',
            'https://media.tenor.com/c6nworIweBYAAAPo/cuddle-love.mp4',
            'https://media.tenor.com/RXbJCXFnwIwAAAPo/hugs-anime.mp4',
            'https://media.tenor.com/SYsRdiK-T7gAAAPo/hug-anime.mp4',
            'https://media.tenor.com/9y-c-mXuJUoAAAPo/hug-anime.mp4',
            'https://media.tenor.com/hYja0d71ss4AAAPo/these-guys.mp4',
            'https://media.tenor.com/EX0f-orgGwoAAAPo/love.mp4',
            'https://media.tenor.com/FCBl9L-SO9QAAAPo/anime-lycoris-recoil.mp4',
            'https://media.tenor.com/I77M4aWAGk8AAAPo/hug.mp4'
        ]
    },
    kiss: {
        emoji: '😘',
        txt_solo: '> ❒ @user1 se dio un beso a si mismo/a....',
        txt_mencion: '> ❏ @user1 le dió un beso a @user2 😘',
        links: [
            'https://media.tenor.com/kmxEaVuW8AoAAAPo/kiss-gentle-kiss.mp4',
            'https://media.tenor.com/_8oadF3hZwIAAAPo/kiss.mp4',
            'https://media.tenor.com/sbMBW4a-VN4AAAPo/anime-kiss.mp4',
            'https://media.tenor.com/YHxJ9NvLYKsAAAPo/anime-kiss.mp4',
            'https://media.tenor.com/9u2vmryDP-cAAAPo/horimiya-animes.mp4',
            'https://media.tenor.com/xDCr6DNYcZEAAAPo/sealyx-frieren-beyond-journey%27s-end.mp4',
            'https://media.tenor.com/1fNT0SY5cjwAAAPo/nene-nene-amano.mp4',
            'https://media.tenor.com/9u2vmryDP-cAAAPo/horimiya-animes.mp4',
            'https://media.tenor.com/ZDqsYLDQzIUAAAPo/shirayuki-zen-kiss-anime.mp4',
            'https://media.tenor.com/lJPu85pBQLEAAAPo/kiss.mp4',
            'https://media.tenor.com/_JqioiurJwIAAAPo/amor-anime-kiss.mp4',
            'https://media.tenor.com/JmphmnN1y3kAAAPo/kiss.mp4'
        ]
    },
    spit: {
        emoji: '💦',
        txt_solo: '> ❒ @user1 se escupio a si mismo/a....',
        txt_mencion: '> ❏ @user1 escupío a @user2 🗣️💦',
        links: [
            'https://cdn.dixhub.one/me/frq5_20261228-r2x1-kb2d-f6ed.mp4',
            'https://cdn.dixhub.one/me/m9b2_20261228-r2x1-togy-4a62.mp4',
            'https://cdn.dixhub.one/me/0wk3_20261228-r2x1-evbl-781b.mp4',
            'https://cdn.dixhub.one/me/jik8_20261228-r2x1-9lmi-a939.mp4'
        ]
    },
    kiss2: {
        emoji: '🏳️‍🌈',
        txt_solo: '> ❒ @user1 se dió un beso a si mismo por qué está orgulloso de ser gay...',
        txt_mencion: '> ❏ @user1 le dió un beso a @user2 🏳️‍🌈',
        links: [
            'https://media.tenor.com/_RhZ68OdXLwAAAPo/gay-anime.mp4',
            'https://media.tenor.com/de3RUS-5V-EAAAPo/rp-roblox.mp4',
            'https://media.tenor.com/CdKqpbRdwykAAAPo/gay-kiss.mp4',
            'https://media.tenor.com/h1ISd1PmG0sAAAPo/surrender-kiss.mp4',
            'https://media.tenor.com/QO7bPmYK8mEAAAPo/yaoi-sasaki-and-miyano.mp4',
            'https://media.tenor.com/pzdArdE6WIMAAAPo/gay-anime.mp4',
            'https://media.tenor.com/-P82knPil4oAAAPo/girls-lesbian.mp4',
            'https://media.tenor.com/CB5uchdYqMgAAAPo/ppmemer69-aoba.mp4',
            'https://media.tenor.com/7YX74UHF4kYAAAPo/sensei-no-ojikan-kudo-yuichi.mp4',
            'https://media.tenor.com/mbTPYJEt_C8AAAPo/anime-gay-kiss.mp4',
            'https://media.tenor.com/de3RUS-5V-EAAAPo/rp-roblox.mp4',
            'https://media.tenor.com/mqRJWadHNj8AAAPo/gaming-hop-on-growtopia.mp4'
        ]
    },
    kiss3: {
        emoji: '🏳️‍🌈',
        txt_solo: '> ❒ @user1 se dió un beso a si misma por qué está orgullosa de ser lesbiana...',
        txt_mencion: '> ❏ @user1 le dió un beso a @user2 viva el amor LGBT 🏳️‍🌈',
        links: [
            'https://media.tenor.com/IeSi0qaEni4AAAPo/watanare-mai.mp4',
            'https://media.tenor.com/yuJWwHaMBh0AAAPo/anime-girls-kissing-anime.mp4',
            'https://media.tenor.com/Wy7VLl0Zn6MAAAPo/love-and-deepspace-kiss.mp4',
            'https://media.tenor.com/FDQSeLwjEW0AAAPo/kanamemo-girls-love.mp4',
            'https://media.tenor.com/NONQCK-3XZYAAAPo/anime-kiss.mp4',
            'https://media.tenor.com/OoQ6ABYZ8b0AAAPo/lesbian.mp4',
            'https://media.tenor.com/8cagn3dRZ5gAAAPo/lesbian.mp4',
            'https://media.tenor.com/vYvKFU1SNV8AAAPo/lesbian-anime.mp4',
            'https://media.tenor.com/PSh5JTcJxUkAAAPo/utena-tenjou.mp4',
            'https://media.tenor.com/Zr86O9xJF3QAAAPo/anime-kiss-anime.mp4',
            'https://media.tenor.com/jOJlPnkaNk8AAAPo/anime-girl-anime.mp4'
        ]
    },
    slap: {
        emoji: '🫲',
        txt_solo: '> ❒ @user1 se dió una Bofetada a si mismo/a...',
        txt_mencion: '> ❏ @user1 le dio una Bofetada a @user2 🫲',
        links: [
            'https://media.tenor.com/wOCOTBGZJyEAAAPo/chikku-neesan-girl-hit-wall.mp4',
            'https://media.tenor.com/Ws6Dm1ZW_vMAAAPo/girl-slap.mp4',
            'https://media.tenor.com/XiYuU9h44-AAAAPo/anime-slap-mad.mp4',
            'https://media.tenor.com/6K-2Qflhb4IAAAPo/barakamon-kid.mp4',
            'https://media.tenor.com/s8rSKVbvcZUAAAPo/anime-anime-slap.mp4',
            'https://media.tenor.com/awwbHH-cEB4AAAPo/slap-angry.mp4',
            'https://media.tenor.com/MXZGFeabIIwAAAPo/taiga-toradora.mp4',
            'https://media.tenor.com/cVLuvX_L7e0AAAPo/azumanga-daioh-azumanga.mp4',
            'https://media.tenor.com/HueTCrExODkAAAPo/slap.mp4',
            'https://media.tenor.com/5jBuDXkDsjYAAAPo/slap.mp4',
            'https://media.tenor.com/dHNqRCJQSnIAAAPo/slap-%E0%B8%99%E0%B8%8A.mp4'
        ]
    },
    kill: {
        emoji: '☠️',
        txt_solo: '> ❒ @user1 intentó matar a todos los integrantes del grupo... ☠️',
        txt_mencion: '> ❏ @user1 mato a @user2 ☠️',
        links: [
            'https://media.tenor.com/WU4sP7m_FD8AAAPo/anime.mp4',
            'https://media.tenor.com/Ce8ZMfAcjdoAAAPo/anime.mp4',
            'https://media.tenor.com/KfyGv-4RtGYAAAPo/anime-reality.mp4',
            'https://media.tenor.com/cc1EzfBVr4oAAAPo/yandere-tagged.mp4',
            'https://media.tenor.com/adQHri2oFZ8AAAPo/mitsuha-miyamizu-sayaka-natori.mp4',
            'https://media.tenor.com/5seqBijq-pUAAAPo/kill-la-kill-sakuga.mp4',
            'https://media.tenor.com/q1dKhDQI_18AAAPo/reze-chainsaw-man.mp4',
            'https://media.tenor.com/WU4sP7m_FD8AAAPo/anime.mp4',
            'https://media.tenor.com/7T59M5fYY6UAAAPo/akabane-karma.mp4',
            'https://media.tenor.com/oRXMEy9ur6kAAAPo/fujinvfx-maki.mp4',
            'https://media.tenor.com/NsqNwgcQ4CUAAAPo/anime.mp4',
            'https://media.tenor.com/lflFJfBu9yUAAAPo/la-riqueza-de-miyiki-no-se-compara-con-mi-adorable-shiro.mp4'
        ]
    },
    cry: {
        emoji: '😭',
        txt_solo: '> ❒ @user1 está llorando y busca consuelo..😭',
        txt_mencion: '> ❏ @user1 está llorando por culpa de @user2 😭',
        links: [
            'https://media.tenor.com/j_jAo-neywoAAAPo/marin-crying-marin-kitagawa.mp4',
            'https://media.tenor.com/CJEm2aPh9ckAAAPo/kh%C3%B3c.mp4',
            'https://media.tenor.com/PYOMyiz9VckAAAPo/sad-anime-boy-crying.mp4',
            'https://media.tenor.com/HmSZYTarizUAAAPo/boku-no-hero-academia-my-hero-academia.mp4',
            'https://media.tenor.com/KwHr_b6QGSoAAAPo/clannad-anime.mp4',
            'https://media.tenor.com/mgVzx-npGLoAAAPo/killua-zoldyck.mp4'
        ]
    },
    sad: {
        emoji: '🥺',
        txt_solo: '> ❒ @user1 está triste... 🥺',
        txt_mencion: '> ❏ @user1 está triste por culpa de @user2 🥺',
        links: [
            'https://media.tenor.com/YS2hbVD4hGIAAAPo/anime-noragami.mp4',
            'https://media.tenor.com/qgEJTSRVKR4AAAPo/anime.mp4',
            'https://media.tenor.com/iSOANTCPvHYAAAPo/aestheic-black.mp4',
            'https://media.tenor.com/jotyiHEoUGUAAAPo/anime.mp4',
            'https://media.tenor.com/vEcyUvOTLI4AAAPo/adeus-volte-sempre.mp4',
            'https://media.tenor.com/VO2in_SxlvAAAAPo/sad-taiga-aisaka.mp4'
        ]
    },
    happy: {
        emoji: '😁',
        txt_solo: '> ❒ @user1 está feliz happy happy happy.... 😁',
        txt_mencion: '> ❏ @user1 está feliz por @user2',
        links: [
            'https://media.tenor.com/ZQndYO4NwBcAAAPo/gojo-satoru.mp4',
            'https://media.tenor.com/NACzM0o4iv4AAAPo/happy-easter.mp4',
            'https://media.tenor.com/UuGHB-dCG_gAAAPo/konata-happy.mp4',
            'https://media.tenor.com/uXIogZmtfiYAAAPo/haru-yoshida-tonari-no-kaibutsu-kun.mp4',
            'https://media.tenor.com/V8f3qPS23LgAAAPo/ao-sorakado-summer-pockets.mp4',
            'https://media.tenor.com/myCsjxxbtXAAAAPo/anime-happy.mp4',
            'https://media.tenor.com/D05kuhjm9rUAAAPo/jjk-anime.mp4',
            'https://media.tenor.com/rUIua9SkTS0AAAPo/kanikou-sister.mp4',
            'https://media.tenor.com/1aBS7cK51DgAAAPo/anime-apothecary-diaries.mp4',
            'https://media.tenor.com/V5wT9INjE_YAAAPo/cute-anime-girl-phone-yuri-crowsbo.mp4',
            'https://media.tenor.com/_bLABH7uwtoAAAPo/mono-anime-hype.mp4',
            'https://media.tenor.com/YshuKhlqBz4AAAPo/buddy-daddies-anime-happy.mp4'
        ]
    },
    angry: {
        emoji: '😡',
        txt_solo: '> ❒ @user1 está enojado con todo el grupo... 😡',
        txt_mencion: '> ❏ @user1 está enojado con @user2 😡',
        links: [
            'https://media.tenor.com/tx3x8ANgbBwAAAPo/the-dreaming-boy-is-a-realist-yumemiru-danshi.mp4',
            'https://media.tenor.com/pbqNBWOx6xUAAAPo/annoyed-anime-girl-annoyed.mp4',
            'https://media.tenor.com/cYRAeQqpaUMAAAPo/anime-angry-slow-loop.mp4',
            'https://media.tenor.com/hkoyf1VeaZ4AAAPo/anime-angry.mp4',
            'https://media.tenor.com/3oYh5_W_Fd8AAAPo/brat-annoying.mp4',
            'https://media.tenor.com/DGfqf7xX7YQAAAPo/leonardo-watch-leo.mp4',
            'https://media.tenor.com/Rxjl-XIiekMAAAPo/angry.mp4',
            'https://media.tenor.com/qiOZauqDU8gAAAPo/mad-angry.mp4',
            'https://media.tenor.com/9JjBiqaxzdAAAAPo/anime-angry.mp4',
            'https://media.tenor.com/tx3x8ANgbBwAAAPo/the-dreaming-boy-is-a-realist-yumemiru-danshi.mp4',
            'https://media.tenor.com/U8vM8y9oJjUAAAPo/nisekoi-chitoge-kirisaki.mp4',
            'https://media.tenor.com/5hCo-bxm3mUAAAPo/gojo-gojo-annoyed.mp4',
            'https://media.tenor.com/z2iFD-hLYnAAAAPo/anime-girl-anime.mp4'
        ]
    },
    laugh: {
        emoji: '🤣',
        txt_solo: '> ❒ @user1 se está riendo jajaksjasja... 🤣',
        txt_mencion: '> ❏ @user1 se está riendo de @user2 🤣',
        links: [
            'https://media.tenor.com/nqTDeAS9sL8AAAPo/fairy-tail-natsu.mp4',
            'https://media.tenor.com/CG8uhh9CoJcAAAPo/shikimori-shikimoris-not-just-cute.mp4',
            'https://media.tenor.com/4-naM7LyYJAAAAPo/goon-tuah.mp4',
            'https://media.tenor.com/BP9vMzwRSZwAAAPo/laughing-lol.mp4',
            'https://media.tenor.com/mzIscFHY8L0AAAPo/blue-box-ao-no-hako.mp4',
            'https://media.tenor.com/CXsIEWMlv6kAAAPo/funny-mio-mio-mio-ni.mp4',
            'https://media.tenor.com/CG8uhh9CoJcAAAPo/shikimori-shikimoris-not-just-cute.mp4',
            'https://media.tenor.com/cHJdBVQE2gIAAAPo/shachiku-san-anime-laugh.mp4',
            'https://media.tenor.com/BP9vMzwRSZwAAAPo/laughing-lol.mp4',
            'https://media.tenor.com/qCO6eDOltLwAAAPo/utena-hiiragi.mp4',
            'https://media.tenor.com/CCTYyxh2OXoAAAPo/s.mp4',
            'https://media.tenor.com/74Win7VdWDoAAAPo/anime-laughing.mp4'
        ]
    },
    hello: {
        emoji: '👋',
        txt_solo: '> ❒ @user1 saludo a todo el grupo, "¿Cómo están?"',
        txt_mencion: '> ❏ @user1 le dice hola a @user2, ¿Cómo estás? 👋',
        links: [
            'https://media.tenor.com/R_NC_-tZTYgAAAPo/bleach-anime-ichigo-%26-rukia.mp4',
            'https://media.tenor.com/-Araah2gSs4AAAPo/itadori-yuji-jjk.mp4',
            'https://media.tenor.com/KM3VNP5d1FIAAAPo/miku-hello.mp4',
            'https://media.tenor.com/RbxWkq_RdQAAAAPo/hello-chat-hello.mp4',
            'https://media.tenor.com/_cIbOsCtx_sAAAPo/reze-chainsaw-man.mp4',
            'https://media.tenor.com/4ovOqrgVbTMAAAPo/hi-anime.mp4',
            'https://media.tenor.com/2hBSkJhJarMAAAPo/hi.mp4',
            'https://media.tenor.com/KM3VNP5d1FIAAAPo/miku-hello.mp4',
            'https://media.tenor.com/dxwWkT10bmoAAAPo/wind-breaker-wind-breaker-togame.mp4',
            'https://media.tenor.com/wBumfyondqsAAAPo/anime-girl-waves-anime-girl.mp4',
            'https://media.tenor.com/Ch4VFEjuI7IAAAPo/anime-boy.mp4',
            'https://media.tenor.com/nQOSTbcTKZcAAAPo/anime-waves-hi.mp4'
        ]
    },
    coffee: {
        emoji: '☕',
        txt_solo: '> ❒ @user1 está tomando café....',
        txt_mencion: '> ❏ @user1 le invito un café a @user2 ☕',
        links: [
            'https://media.tenor.com/MpCcg8u5LlAAAAPo/yui-hirasawa-k-on.mp4',
            'https://media.tenor.com/6pMSj_Ulci4AAAPo/cream-tea.mp4',
            'https://media.tenor.com/Ny0Es5mpN5MAAAPo/coffee-ashita-no-joe.mp4',
            'https://media.tenor.com/mLofbKJoHzYAAAPo/kirby-kirby-right-back-at-ya.mp4',
            'https://media.tenor.com/-FuVAsEDlZcAAAPo/aesthetic-coffee.mp4',
            'https://media.tenor.com/YlOvlmcMs-0AAAPo/cat-anime.mp4',
            'https://media.tenor.com/URqa84QMS4EAAAPo/watamote-sip.mp4',
            'https://media.tenor.com/K3Lv8LPprCYAAAPo/meh.mp4',
            'https://media.tenor.com/V3JPeuA9YYIAAAPo/anime-drinking.mp4',
            'https://media.tenor.com/pfttuQ3GQR0AAAPo/konata-izumi-lucky-star.mp4',
            'https://media.tenor.com/xsy1eMSNR6QAAAPo/minamike-chiaki-minami.mp4',
            'https://media.tenor.com/MpCcg8u5LlAAAAPo/yui-hirasawa-k-on.mp4',
            'https://media.tenor.com/JLsBtfuVmh4AAAPo/frieren-anime.mp4'
        ]
    },
    days: {
        emoji: '⛅',
        txt_solo: '> ❒ @user1 le desea buenos días al grupo..🌞',
        txt_mencion: '> ❏ @user1 le dice buenos días a @user2  ¿como estas?🌅',
        links: [
            'https://media.tenor.com/txLMlBK8DZEAAAPo/anime-wave.mp4',
            'https://media.tenor.com/oFIVahMtgnwAAAPo/anime-anime-good-morning.mp4',
            'https://media.tenor.com/ZEOi6sEqzqQAAAPo/miku-hatsune-miku.mp4',
            'https://media.tenor.com/7DaNzCh9330AAAPo/coffee-edited.mp4',
            'https://media.tenor.com/vs2Pr8cyB20AAAPo/good-morning-chat-totoro.mp4',
            'https://media.tenor.com/WxSihDpeY1YAAAPo/revolution-of-royales-ror.mp4'
        ]
    },
    nights: {
        emoji: '🌙',
        txt_solo: '> ❒ @user1 le desea buenas noches a todos los integrantes del grupo..🌌',
        txt_mencion: '> ❏ @user1 le desea buenas noches a @user2  que descanses...🦉',
        links: [
            'https://media.tenor.com/zFkXN9fQ_9oAAAPo/anya-sleep.mp4',
            'https://media.tenor.com/jfwf7xpv5p0AAAPo/sleep-anime.mp4',
            'https://media.tenor.com/zW-7t1j_GSEAAAPo/yu-goodnight-chat.mp4',
            'https://media.tenor.com/g4_LOq_Vx-8AAAPo/sleepy-tired.mp4',
            'https://media.tenor.com/08cBXuKC0L0AAAPo/bonne-nuit-bonne-nuit-anime.mp4',
            'https://media.tenor.com/crYa4JHw9r0AAAPo/anime-good-night.mp4'
        ]
    }
};

function getReaction(key) {
    return REACTIONS[key] || null;
}

function pickRandom(links) {
    if (!links || !links.length) return null;
    return links[Math.floor(Math.random() * links.length)];
}

function listReactions() {
    return Object.keys(REACTIONS);
}

export { getReaction, pickRandom, listReactions };
