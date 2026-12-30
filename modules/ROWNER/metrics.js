import { metricsManager } from '../../core/metrics.js';

function countOf(value) {
    if (Array.isArray(value)) return value.length;
    if (value instanceof Set) return value.size;
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
}

function formatDuration(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return 'n/d';
    if (n < 1000) return `${Math.round(n)} ms`;
    if (n < 60000) {
        const s = n / 1000;
        return `${s >= 10 ? s.toFixed(1) : s.toFixed(2)} s`;
    }
    const min = Math.floor(n / 60000);
    const s = Math.round((n % 60000) / 1000);
    return `${min} min ${s} s`;
}

export const metricsModule = {
    category: 'owner',
    commands: {
        metrics: {
            name: 'metrics',
            alias: ['metricas', 'statsbot'],
            rowner: true,
            run: async (m, { conn }) => {
                const stats = metricsManager.getStats();
                const daysKeys = Object.keys(stats.days || {}).sort().reverse();

                if (daysKeys.length === 0) {
                    return m.reply('❌ No hay métricas registradas.');
                }

                let txt = `📊 *ESTADÍSTICAS Y MÉTRICAS DEL BOT* 📊\n\n`;

                for (const dateStr of daysKeys) {
                    const dayData = stats.days[dateStr];
                    const oldCounter = dayData.legacyMixed && !(dayData.legacyMessages > 0);
                    txt += `╭─────────────\n`;
                    txt += `│ 📅 *Fecha:* ${dateStr}\n`;
                    txt += `│ 👁️ *Mensajes vistos:* ${dayData.totalMessages || 0}\n`;
                    if ((dayData.legacyMessages || 0) > 0) {
                        txt += `│ 🗃️ *Conteo anterior:* ${dayData.legacyMessages}\n`;
                    }
                    if (!oldCounter) {
                        txt += `│ ✅ *Mensajes procesados:* ${dayData.processedMessages || 0}\n`;
                    }
                    txt += `│ ⚡ *Comandos usados:* ${dayData.totalCommands || 0}\n`;
                    txt += `│ 👥 *Usuarios activos:* ${countOf(dayData.activeUsers)}\n`;
                    txt += `│ 🌐 *Chats activos:* ${countOf(dayData.activeChats)}\n`;
                    txt += `│ ⚠️ *Errores:* ${dayData.errorsCount || 0}\n`;
                    if (!oldCounter) {
                        txt += `│ 🚫 *Rechazados:* ${dayData.rejectedCount || 0}\n`;
                        txt += `│ 🐢 *Lentos (>60s):* ${dayData.slowCommands || 0}\n`;
                        txt += `│ ⏫ *Tiempo máximo:* ${formatDuration(dayData.maxResponseTimeMs)}\n`;
                    }
                    txt += `│ ⏱️ *Tiempo prom.:* ${formatDuration(dayData.avgResponseTimeMs)}\n`;
                    if (dayData.legacyMixed) {
                        txt += `│ ℹ️ *Nota:* antes se contaba historial, ecos y duplicados\n`;
                    }
                    if (dayData.responseReset) {
                        txt += `│ ℹ️ *Nota:* el promedio se reinició (estaba alterado)\n`;
                    }

                    txt += `│\n│ 🏆 *Top comandos:* \n`;
                    const topCmds = Object.entries(dayData.commandsUsage || {})
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 5);

                    if (topCmds.length === 0) {
                        txt += `│   └ (Sin uso de comandos)\n`;
                    } else {
                        topCmds.forEach(([cmdName, count], idx) => {
                            const label = String(cmdName || '').replace(/^\.+/, '');
                            txt += `│   ${idx + 1}. . ${label} ➔ ${count}\n`;
                        });
                    }

                    txt += `╰─────────────\n\n`;
                }

                const thumb = typeof global.img === 'function' ? global.img(conn) : (typeof img === 'function' ? img(conn) : 'https://dixhub.one');
                const caption = txt.trim();

                try {
                    await conn.sendMessage(m.chat, {
                        image: { url: thumb },
                        caption
                    }, { quoted: m });
                } catch (_) {
                    await conn.sendMessage(m.chat, { text: caption }, { quoted: m });
                }
            }
        }
    }
};