import * as pix from 'pixcore'
import fetch from 'node-fetch'
import { dispatchMediaTask } from '../../src/workers/workerPool.js'
import {
    DAILY_LIMIT_MESSAGE,
    assertNoLimit,
    isLimitError
} from '../../src/utils/dixLimit.js'

const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'
const API_KEY = apikey

function parseDurationToSeconds(duration) {
    if (!duration || typeof duration !== 'string') return 0

    const parts = duration.trim().split(':').map(Number)

    if (parts.some(value => Number.isNaN(value))) return 0
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
    if (parts.length === 2) return parts[0] * 60 + parts[1]
    if (parts.length === 1) return parts[0]

    return 0
}

function extractVideoIdFromUrl(url) {
    if (!url || typeof url !== 'string') return ''

    const match = url.match(
        /(?:https?:\/\/)?(?:(?:www|m|music)\.)?(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?(?:.*&)?v=))([a-zA-Z0-9_-]{11})/
    )

    return match?.[1] || ''
}

function getAudioTitle(data) {
    return data?.title || data?.titulo || 'Sin título'
}

function sanitizeFileName(name) {
    return String(name || 'audio')
        .replace(/[\\/:*?"<>|]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 180) || 'audio'
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms))
}

async function fetchJsonWithRetry(url, options = {}, retries = 3, initialDelay = 3000) {
    let lastError
    let delay = initialDelay

    for (let attempt = 0; attempt < retries; attempt++) {
        try {
            const response = await fetch(url, options)
            const contentType = response.headers.get('content-type') || ''

            let json

            if (contentType.includes('application/json')) {
                json = await response.json()
            } else {
                const text = await response.text()

                try {
                    json = JSON.parse(text)
                } catch {
                    const error = new Error(
                        response.ok
                            ? 'La API devolvió una respuesta no válida.'
                            : `HTTP Error: ${response.status}`
                    )

                    error.status = response.status
                    throw error
                }
            }

            const data = assertNoLimit(json)

            if (!response.ok) {
                const error = new Error(
                    data?.message ||
                    data?.error ||
                    `HTTP Error: ${response.status}`
                )

                error.status = response.status
                throw error
            }

            return data
        } catch (error) {
            if (isLimitError(error)) throw error

            lastError = error

            const status = error?.status
            const shouldRetry =
                !status ||
                status === 403 ||
                status === 429 ||
                status >= 500

            if (!shouldRetry || attempt === retries - 1) {
                throw error
            }

            await sleep(delay)
            delay *= 2
        }
    }

    throw lastError || new Error('No se pudo completar la solicitud.')
}

async function getOptimizedThumbnail(
    url,
    width = 300,
    height = 220,
    quality = 70
) {
    if (!url) return Buffer.alloc(0)

    const response = await fetch(url, {
        headers: {
            'User-Agent': UA
        }
    })

    if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status}`)
    }

    const arrayBuffer = await response.arrayBuffer()
    const inputBuffer = Buffer.from(arrayBuffer)

    return await (await pix.read(inputBuffer))
        .resize(width, height, { fit: 'cover' })
        .jpeg({ quality })
        .toBuffer()
}

async function buscarYouTubeDix(query) {
    const apiUrl = `https://dixhub.one/v1/sh/ytsearch?q=${encodeURIComponent(query)}`

    const json = await fetchJsonWithRetry(apiUrl, {
        headers: {
            'User-Agent': UA,
            'Accept': 'application/json',
            'x-api-key': API_KEY
        }
    })

    if (
        json?.success &&
        Array.isArray(json?.data?.results) &&
        json.data.results.length > 0
    ) {
        return json.data.results[0]
    }

    return null
}

async function descargarMusicaDix(videoUrl) {
    const apiUrl =
        `https://dixhub.one/v1/ytdl?url=${encodeURIComponent(videoUrl)}` +
        `&type=mp3&apikey=${encodeURIComponent(API_KEY)}`

    const json = await fetchJsonWithRetry(apiUrl, {
        headers: {
            'User-Agent': UA,
            'Accept': 'application/json',
            'x-api-key': API_KEY
        }
    })

    if (json?.success && json?.data?.downloadURL) {
        return {
            title: getAudioTitle(json.data),
            downloadURL: json.data.downloadURL
        }
    }

    throw new Error(
        json?.message ||
        json?.error ||
        'No se encontró el enlace de descarga en la respuesta de la API Dix.'
    )
}

export const downloadsModule = {
    category: 'descargas',
    commands: {
        youtube_audio: {
            name: 'play',
            alias: ['audio', 'mp3', 'playaudio'],
            run: async (m, { conn, text, command, usedPrefix }) => {
                if (!text?.trim()) {
                    return conn.reply(
                        m.chat,
                        `*Uso:* ${usedPrefix + command} <búsqueda o enlace>`,
                        m
                    )
                }

                const isDocument = /mp3$/i.test(command)
                const youtubeRegex =
                    /(?:https?:\/\/)?(?:(?:www|m|music)\.)?(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?(?:.*&)?v=))([a-zA-Z0-9_-]{11})/

                try {
                    const query = text.trim()
                    const videoMatch = query.match(youtubeRegex)
                    let videoSearchResult

                    try {
                        if (videoMatch?.[1]) {
                            const cleanUrl = `https://www.youtube.com/watch?v=${videoMatch[1]}`
                            videoSearchResult = await buscarYouTubeDix(cleanUrl)
                        } else {
                            videoSearchResult = await buscarYouTubeDix(query)
                        }
                    } catch (error) {
                        if (isLimitError(error)) {
                            return conn.reply(
                                m.chat,
                                DAILY_LIMIT_MESSAGE,
                                m
                            )
                        }

                        console.error(error)

                        return conn.reply(
                            m.chat,
                            error?.message ||
                            'Error de conexión con el servicio de búsqueda de YouTube. Intenta de nuevo.',
                            m
                        )
                    }

                    if (!videoSearchResult) {
                        return conn.reply(
                            m.chat,
                            'No se encontraron resultados de YouTube.',
                            m
                        )
                    }

                    const title = getAudioTitle(videoSearchResult)
                    const duration =
                        videoSearchResult.duracion ||
                        videoSearchResult.duration ||
                        ''

                    const durationSeconds = parseDurationToSeconds(duration)
                    const maxDurationSeconds = 600

                    const searchResultUrl =
                        videoSearchResult.url ||
                        videoSearchResult.link ||
                        ''

                    const videoId =
                        extractVideoIdFromUrl(searchResultUrl) ||
                        videoMatch?.[1] ||
                        ''

                    if (durationSeconds > maxDurationSeconds) {
                        const directUrl = videoId
                            ? `https://y2mate.gs/#${videoId}/mp3`
                            : 'https://y2mate.gs/'

                        const message =
                            `El archivo que intentas descargar excede el tiempo permitido en este sistema de automatización.\n\n` +
                            `TITULO: ${title}\n` +
                            `DURACION: ${duration || `${durationSeconds} segundos`}\n` +
                            `LIMITE PERMITIDO: 10 minutos\n\n` +
                            `Si deseas descargar este contenido multimedia, puedes acceder directamente a nuestra página web y descargarlo ahí:\n` +
                            `${directUrl}`

                        if (typeof global.inapp === 'function') {
                            await global.inapp({
                                chat: m.chat,
                                conn,
                                title:
                                    typeof global.name === 'function'
                                        ? global.name(conn)
                                        : 'Dix',
                                text: message,
                                quoted: m
                            })
                        } else {
                            await conn.reply(m.chat, message, m)
                        }

                        return
                    }

                    const videoUrl =
                        searchResultUrl ||
                        (videoId
                            ? `https://www.youtube.com/watch?v=${videoId}`
                            : query)

                    const thumbUrl =
                        videoSearchResult.miniatura ||
                        videoSearchResult.thumbnail ||
                        ''

                    const channel =
                        videoSearchResult.canal ||
                        videoSearchResult.channel ||
                        'No disponible'

                    const views =
                        videoSearchResult.vistas ??
                        videoSearchResult.views ??
                        'No disponible'

                    const published =
                        videoSearchResult.publicado ||
                        videoSearchResult.published ||
                        'No disponible'

                    const formattedViews =
                        typeof views === 'number'
                            ? views.toLocaleString()
                            : views

                    const infoMessage =
                        `TÍTULO: ${title}\n` +
                        `CANAL: ${channel}\n` +
                        `DURACIÓN: ${duration || 'No disponible'}\n` +
                        `VISTAS: ${formattedViews}\n` +
                        `FECHA: ${published}\n\n` +
                        `${videoUrl}\n\n` +
                        `✦ *Descargado mediante Y2Mate.gs*`

                    let thumbnailBuffer = Buffer.alloc(0)

                    try {
                        thumbnailBuffer = await getOptimizedThumbnail(thumbUrl)
                    } catch {
                        thumbnailBuffer = Buffer.alloc(0)
                    }

                    if (typeof conn.sendPreviewMessage === 'function') {
                        await conn.sendPreviewMessage(
                            m.chat,
                            infoMessage,
                            {
                                type: 1,
                                ratio: 'landscape',
                                url: videoUrl,
                                thumbnail: thumbUrl || thumbnailBuffer,
                                title,
                                body:
                                    typeof developer !== 'undefined'
                                        ? developer
                                        : 'Dix',
                                quoted: m,
                                mentions: [m.sender],
                                contextInfo: {
                                    ...(typeof channelInfo !== 'undefined'
                                        ? channelInfo
                                        : global.channelInfo || {})
                                }
                            }
                        )
                    } else {
                        await conn.reply(m.chat, infoMessage, m)
                    }

                    try {
                        const scraperResult = await descargarMusicaDix(videoUrl)
                        const downloadUrl = scraperResult.downloadURL

                        const workerResponse = await dispatchMediaTask({
                            type: 'download_buffer',
                            url: downloadUrl
                        })

                        if (!workerResponse?.buffer) {
                            throw new Error(
                                'Error al descargar el búfer de audio desde el worker.'
                            )
                        }

                        const audioTitle =
                            scraperResult.title ||
                            title

                        const captionWithCredit =
                            `${audioTitle}\n\n` +
                            `> *Descargado mediante Y2Mate.gs*`

                        if (isDocument) {
                            let processedThumbnail = Buffer.alloc(0)

                            try {
                                processedThumbnail =
                                    await getOptimizedThumbnail(
                                        thumbUrl,
                                        300,
                                        300,
                                        80
                                    )
                            } catch {
                                processedThumbnail = Buffer.alloc(0)
                            }

                            await conn.sendMessage(
                                m.chat,
                                {
                                    document: workerResponse.buffer,
                                    mimetype: 'audio/mpeg',
                                    fileName: `${sanitizeFileName(audioTitle)}.mp3`,
                                    caption: captionWithCredit,
                                    jpegThumbnail: processedThumbnail,
                                    contextInfo: {
                                        ...(global.channelInfo || {})
                                    }
                                },
                                {
                                    quoted: m
                                }
                            )
                        } else {
                            await conn.sendMessage(
                                m.chat,
                                {
                                    audio: workerResponse.buffer,
                                    mimetype: 'audio/mpeg',
                                    ptt: false,
                                    contextInfo: {
                                        ...(global.channelInfo || {})
                                    }
                                },
                                {
                                    quoted: m
                                }
                            )
                        }
                    } catch (error) {
                        if (isLimitError(error)) {
                            return conn.reply(
                                m.chat,
                                DAILY_LIMIT_MESSAGE,
                                m
                            )
                        }

                        console.error(error)

                        const errorMessage =
                            error?.response?.data?.message ||
                            error?.message ||
                            String(error)

                        return conn.reply(
                            m.chat,
                            `Error al procesar la descarga de audio: ${errorMessage}`,
                            m
                        )
                    }
                } catch (error) {
                    if (isLimitError(error)) {
                        return conn.reply(
                            m.chat,
                            DAILY_LIMIT_MESSAGE,
                            m
                        )
                    }

                    console.error(error)

                    const errorMessage =
                        error?.message ||
                        String(error) ||
                        'Error interno no especificado'

                    return conn.reply(
                        m.chat,
                        `Error: ${errorMessage}`,
                        m
                    )
                }
            }
        }
    }
}
