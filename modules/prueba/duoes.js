import path from 'path';
import { promises as fs } from 'fs';
import { pathToFileURL } from 'url';

const MODULES_DIR = path.resolve('modules');

const getFilesRecursive = async (dir) => {
    let results = [];
    try {
        const list = await fs.readdir(dir);
        for (const file of list) {
            const filePath = path.join(dir, file);
            const stat = await fs.stat(filePath).catch(() => null);
            if (!stat) continue;
            if (stat.isDirectory()) results = results.concat(await getFilesRecursive(filePath));
            else if (file.endsWith('.js')) results.push(filePath);
        }
    } catch (_) {}
    return results;
};

async function sendLongMessage(conn, m, text) {
    const MAX = 3500;
    if (text.length <= MAX) {
        return conn.sendMessage(m.chat, {
            text,
            contextInfo: { ...global.channelInfo }
        }, { quoted: m });
    }

    const chunks = [];
    let current = '';
    for (const line of text.split('\n')) {
        if ((current + line + '\n').length > MAX) {
            if (current) chunks.push(current);
            current = line + '\n';
        } else {
            current += line + '\n';
        }
    }
    if (current) chunks.push(current);

    let last = null;
    for (let i = 0; i < chunks.length; i++) {
        last = await conn.sendMessage(m.chat, {
            text: chunks[i],
            contextInfo: { ...global.channelInfo }
        }, i === 0 ? { quoted: m } : undefined);
    }
    return last;
}

export const duplicateScanner = {
    category: 'tools',
    commands: {
        finddupes: {
            name: 'finddupes',
            alias: ['dupes', 'duplicados', 'checkcommands', 'scancommands'],
            admin: false,
            rowner: true,
            isPrem: false,
            self: true,
            run: async (m, { conn, usedPrefix }) => {
                try {
                    const files = await getFilesRecursive(MODULES_DIR);

                    if (files.length === 0) {
                        return m.reply("『 ⚠️ 』 No se encontraron archivos de módulos para analizar.");
                    }

                    await m.react("🔎");

                    const commandMap = new Map();
                    const aliasMap = new Map();
                    let parsedFiles = 0;

                    for (const filePath of files) {
                        const relPath = path.relative(process.cwd(), filePath);
                        try {
                            const fileUrl = pathToFileURL(filePath).href;
                            const imported = await import(`${fileUrl}?scan=${Date.now()}`);
                            const mod = imported.default || imported;
                            let foundSomething = false;

                            for (const key in mod) {
                                const group = mod[key];
                                if (!group || !group.commands) continue;

                                for (const cmdKey in group.commands) {
                                    const cmd = group.commands[cmdKey];
                                    if (!cmd) continue;
                                    const cmdName = (cmd.name || cmdKey).toLowerCase();

                                    if (!commandMap.has(cmdName)) commandMap.set(cmdName, []);
                                    commandMap.get(cmdName).push({ file: relPath, cmdName });
                                    foundSomething = true;

                                    if (Array.isArray(cmd.alias)) {
                                        for (const a of cmd.alias) {
                                            const aliasName = String(a).toLowerCase();
                                            if (!aliasMap.has(aliasName)) aliasMap.set(aliasName, []);
                                            aliasMap.get(aliasName).push({ file: relPath, target: cmdName });
                                        }
                                    }
                                }
                            }

                            if (foundSomething) parsedFiles++;
                        } catch (_) {}
                    }

                    const hasCrossFileConflict = (entries) => {
                        const uniqueFiles = new Set(entries.map(e => e.file));
                        return uniqueFiles.size > 1;
                    };

                    const dupCommands = [...commandMap.entries()]
                        .filter(([, v]) => hasCrossFileConflict(v))
                        .sort((a, b) => b[1].length - a[1].length);

                    const dupAliases = [...aliasMap.entries()]
                        .filter(([, v]) => hasCrossFileConflict(v))
                        .sort((a, b) => b[1].length - a[1].length);

                    const cmdAliasConflicts = [];
                    for (const [alias, entries] of aliasMap.entries()) {
                        if (!commandMap.has(alias)) continue;
                        const allEntries = [...commandMap.get(alias), ...entries];
                        if (!hasCrossFileConflict(allEntries)) continue;
                        cmdAliasConflicts.push({
                            name: alias,
                            commandFiles: commandMap.get(alias),
                            aliasFiles: entries
                        });
                    }

                    const totalIssues = dupCommands.length + dupAliases.length + cmdAliasConflicts.length;

                    if (totalIssues === 0) {
                        return conn.sendMessage(m.chat, {
                            text: `『 ✅ ESCANEO COMPLETADO 』\n\n◆ Archivos analizados: *${parsedFiles}/${files.length}*\n◆ Comandos únicos: *${commandMap.size}*\n◆ Alias únicos: *${aliasMap.size}*\n\nNo se encontraron duplicados ni conflictos entre archivos distintos.`,
                            contextInfo: { ...global.channelInfo }
                        }, { quoted: m });
                    }

                    let report = `『 🔎 ESCANEO DE DUPLICADOS 』\n\n`;
                    report += `◆ Archivos analizados: *${parsedFiles}/${files.length}*\n`;
                    report += `◆ Comandos únicos: *${commandMap.size}*\n`;
                    report += `◆ Alias únicos: *${aliasMap.size}*\n`;
                    report += `◆ Problemas detectados: *${totalIssues}*\n\n`;

                    if (dupCommands.length > 0) {
                        report += `━━━━━━━━━━━━━━━━━━━━\n`;
                        report += `◆ *COMANDOS DUPLICADOS* (${dupCommands.length})\n`;
                        report += `━━━━━━━━━━━━━━━━━━━━\n`;
                        for (const [name, entries] of dupCommands) {
                            report += `\n▸ *${name}* → ${entries.length}× repetido en distintos archivos\n`;
                            for (const e of entries) report += `   └ ${e.file}\n`;
                        }
                        report += `\n`;
                    }

                    if (dupAliases.length > 0) {
                        report += `━━━━━━━━━━━━━━━━━━━━\n`;
                        report += `◆ *ALIAS DUPLICADOS* (${dupAliases.length})\n`;
                        report += `━━━━━━━━━━━━━━━━━━━━\n`;
                        for (const [alias, entries] of dupAliases) {
                            report += `\n▸ *${alias}* → ${entries.length}× repetido en distintos archivos\n`;
                            for (const e of entries) report += `   └ ${e.file}  ⇒  (${e.target})\n`;
                        }
                        report += `\n`;
                    }

                    if (cmdAliasConflicts.length > 0) {
                        report += `━━━━━━━━━━━━━━━━━━━━\n`;
                        report += `◆ *CONFLICTOS COMANDO ↔ ALIAS* (${cmdAliasConflicts.length})\n`;
                        report += `━━━━━━━━━━━━━━━━━━━━\n`;
                        for (const c of cmdAliasConflicts) {
                            report += `\n▸ *${c.name}*\n`;
                            report += `   ● Como comando:\n`;
                            for (const cf of c.commandFiles) report += `      └ ${cf.file}\n`;
                            report += `   ● Como alias:\n`;
                            for (const af of c.aliasFiles) report += `      └ ${af.file} (→ ${af.target})\n`;
                        }
                    }

                    report += `\n\n⌬ *Solo se reportan conflictos entre archivos distintos.*`;

                    await sendLongMessage(conn, m, report);
                    await m.react("✔️");

                } catch (e) {
                    console.error(e);
                    return m.reply("『 ❌ 』 Error al escanear duplicados: " + e.message);
                }
            }
        }
    }
};