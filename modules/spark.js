import { promises as fsPromises, existsSync, mkdirSync } from 'fs'
import { randomBytes } from 'crypto'

const dbPath = './database'
const filePath = './database/actividad.json'
const INTERVALO_GUARDADO = 30000

const estado = globalThis.__actividadEstado || (globalThis.__actividadEstado = {
    db: null,
    cargando: null,
    sucio: false,
    guardando: false,
    timer: null
})

async function limpiarTemporales() {
    try {
        const archivos = await fsPromises.readdir(dbPath)

        for (const archivo of archivos) {
            if (/^actividad\.json\..*tmp$/.test(archivo)) {
                await fsPromises.unlink(`${dbPath}/${archivo}`).catch(() => {})
            }
        }
    } catch {}
}

async function cargarDesdeDisco() {
    try {
        if (!existsSync(dbPath)) {
            mkdirSync(dbPath, { recursive: true })
        }

        await limpiarTemporales()

        if (existsSync(filePath)) {
            const contenido = await fsPromises.readFile(filePath, 'utf-8')
            estado.db = contenido ? JSON.parse(contenido) : {}
        } else {
            estado.db = {}
        }
    } catch {
        estado.db = {}
    }

    return estado.db
}

async function loadDatabase() {
    if (estado.db) return estado.db

    if (!estado.cargando) {
        estado.cargando = cargarDesdeDisco().finally(() => {
            estado.cargando = null
        })
    }

    return await estado.cargando
}

async function guardarAhora() {
    if (estado.guardando || !estado.sucio || !estado.db) return

    estado.guardando = true
    estado.sucio = false

    const temporal = `${filePath}.${randomBytes(4).toString('hex')}.tmp`

    try {
        if (!existsSync(dbPath)) {
            mkdirSync(dbPath, { recursive: true })
        }

        await fsPromises.writeFile(temporal, JSON.stringify(estado.db), 'utf-8')
        await fsPromises.rename(temporal, filePath)
    } catch (err) {
        estado.sucio = true
        await fsPromises.unlink(temporal).catch(() => {})
        console.error('Error al guardar la base de datos de actividad:', err?.code || err?.message || err)
    } finally {
        estado.guardando = false
    }
}

function programarGuardado() {
    estado.sucio = true

    if (estado.timer) return

    estado.timer = setTimeout(async () => {
        estado.timer = null
        await guardarAhora()
    }, INTERVALO_GUARDADO)

    if (typeof estado.timer.unref === 'function') estado.timer.unref()
}

function detectarTipoMensaje(m) {
    const msg = m.message || {}
    const mType = m.mtype || ''

    if (mType === 'imageMessage' || msg.imageMessage) {
        return 'imagen'
    }
    if (mType === 'videoMessage' || msg.videoMessage) {
        return 'video'
    }
    if (mType === 'audioMessage' || msg.audioMessage) {
        return 'audio'
    }
    if (mType === 'stickerMessage' || msg.stickerMessage) {
        return 'sticker'
    }
    if (
        mType === 'conversation' ||
        mType === 'extendedTextMessage' ||
        msg.conversation ||
        msg.extendedTextMessage
    ) {
        return 'texto'
    }

    return null
}

export const gCommand = {
    commands: {
        g: {
            name: 'logger_actividad',
            async before(m) {
                if (!m.isGroup || m.fromMe || m.isBaileys) return false

                const currentDb = await loadDatabase()
                const senderJid = m.sender ? `${m.sender.split('@')[0].split(':')[0]}@s.whatsapp.net` : null

                if (!senderJid) return false

                if (!currentDb[m.chat]) currentDb[m.chat] = {}
                if (!currentDb[m.chat][senderJid]) {
                    currentDb[m.chat][senderJid] = {
                        texto: 0,
                        imagen: 0,
                        video: 0,
                        audio: 0,
                        sticker: 0,
                        total: 0
                    }
                }

                const userStats = currentDb[m.chat][senderJid]
                const tipoDetectado = detectarTipoMensaje(m)

                if (tipoDetectado && userStats[tipoDetectado] !== undefined) {
                    userStats[tipoDetectado] += 1
                    userStats.total += 1
                    programarGuardado()
                }

                return false
            }
        }
    }
}
