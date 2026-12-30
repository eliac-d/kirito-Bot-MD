<div align="center">

<img src="https://cdn.dix.lat/me/6b74fd28-ff3a-44bb-9392-f1de5d0d4e10.jpg" width="100%" alt="Kiriti-Bot-MD">

# Kiriti-Bot-MD

**Bot de WhatsApp gratuito y de código abierto**

Stickers, descargas, inteligencia artificial, administración de grupos y juegos.

<a href="https://github.com/eliac-d/botapp/releases/latest"><img src="https://img.shields.io/badge/DESCARGAR_APK-Android-16a34a?style=for-the-badge&logo=android&logoColor=white" alt="Descargar APK"></a>
<a href="#instalación-con-termux"><img src="https://img.shields.io/badge/INSTALAR-con_Termux-334155?style=for-the-badge&logo=gnubash&logoColor=white" alt="Instalar con Termux"></a>

[Funciones](#funciones) · [Instalación](#elige-cómo-instalarlo) · [Comandos](#comandos) · [Ayuda](#solución-de-problemas)

</div>

---

## Elige cómo instalarlo

| Opción | Para quién es | Qué necesitas |
|:--|:--|:--|
| **Aplicación APK** (recomendada) | Quieres usarlo sin escribir comandos | Celular Android de 64 bits |
| **Termux** | Prefieres la instalación manual | Celular Android y la app Termux |
| **Servidor** | Quieres tenerlo encendido todo el tiempo | Linux, VPS, Docker, macOS o Windows |

## Instalación con APK

1. Toca **[Descargar APK](https://github.com/eliac-d/botapp/releases/latest)**.
2. Descarga el archivo que termina en `.apk`.
3. Ábrelo y, si Android lo pide, permite instalar aplicaciones desde tu navegador.
4. Abre la aplicación y sigue los pasos en pantalla.
5. [Consigue tu clave](#tu-clave-de-acceso) y [vincula tu WhatsApp](#vincular-whatsapp).

No necesitas Termux.

## Funciones

| Categoría | Qué puedes hacer | Ejemplos |
|:--|:--|:--|
| **Stickers** | Convertir fotos y videos, mezclar emojis | `#s` `#emojimix` `#qc` |
| **Descargas** | YouTube, TikTok, Instagram, Facebook, Spotify y X | `#play` `#tt` `#ig` |
| **Inteligencia artificial** | Conversar, crear imágenes y notas de voz | `#ia` `#aimg` `#voice` |
| **Grupos** | Bloquear enlaces y spam, advertir y mencionar | `#tag` `#warn` `#cerrar` |
| **Herramientas** | Traducir, ver el clima y reconocer canciones | `#trt` `#clima` `#shazam` |
| **Búsquedas** | Pinterest, Wikipedia y YouTube | `#pin` `#yts` `#wiki` |
| **Juegos** | Trivia, Akinator y piedra, papel o tijera | `#trivia` `#aki` `#ppt` |
| **Colección** | Obtener y coleccionar personajes | `#rollwaifu` `#claim` `#harem` |
| **Social** | Perfil, matrimonios y reacciones | `#perfil` `#marry` `#hug` |
| **Sub-bots** | Conectar otros números al bot principal | `#serbot` `#bots` |

Escribe `#menu` en WhatsApp para ver los más de 150 comandos.

## Instalación con Termux

**1. Instala Termux** desde [F-Droid](https://f-droid.org/packages/com.termux/) o [GitHub](https://github.com/termux/termux-app/releases/latest). No uses la versión de Google Play.

**2. Prepara Termux.** Copia cada línea, pégala y presiona Enter:

```bash
pkg update -y && pkg upgrade -y
```

```bash
pkg install -y git nodejs
```

```bash
node -v
```

El resultado debe ser `v22` o superior.

**3. Instala y enciende el bot:**

```bash
git clone https://github.com/eliac-d/kirito-Bo-MD.git && cd dix-bot && npm install && npm start
```

**4.** [Consigue tu clave](#tu-clave-de-acceso) y [vincula tu WhatsApp](#vincular-whatsapp).

## Tu clave de acceso

Kiriti-Bot es gratuito. Para algunas funciones utiliza una API externa que requiere una clave personal.

1. Entra a [dixhub.one/login](https://dixhub.one/login).
2. Crea tu cuenta o inicia sesión.
3. Copia tu clave, que empieza con `dix_`.
4. Pégala cuando el bot la pida.

## Vincular WhatsApp

Se recomienda usar un número distinto a tu número personal.

Escribe el número con código de país, sin `+` ni espacios:

```text
Honduras: 50499999999
Perú:     51999999999
```

El bot mostrará un código de 8 dígitos. En el WhatsApp de ese número entra a:

**Ajustes → Dispositivos vinculados → Vincular un dispositivo → Vincular con número de teléfono**

Escribe el código. Cuando aparezca **ONLINE**, el bot está funcionando.

## Comandos

Puedes usar cualquiera de estos símbolos al inicio: `#` `!` `.` `/`

| Escribe | Resultado |
|:--|:--|
| `#menu` | Muestra todos los comandos |
| `#ping` | Comprueba que el bot responde |
| `#s` respondiendo a una foto | Crea un sticker |
| `#play nombre de la canción` | Envía el audio |
| `#tt enlace` | Descarga un video de TikTok |
| `#ia tu pregunta` | Responde con inteligencia artificial |

## Mantenerlo siempre encendido

<details>
<summary><b>En Termux</b></summary>

<br>

Detén el bot con `CTRL + C` y ejecuta:

```bash
npm install -g pm2
pm2 start npm --name kiriti -- start
pm2 save
termux-wake-lock
```

Después entra a **Ajustes → Apps → Termux → Batería** y elige **Sin restricciones**.

| Acción | Comando |
|:--|:--|
| Ver estado | `pm2 status` |
| Ver actividad | `pm2 logs kiriti` |
| Reiniciar | `pm2 restart kiriti` |
| Apagar | `pm2 stop kiriti` |
| Actualizar | `cd ~/dix-bot && git pull && npm install && pm2 restart kiriti` |

</details>

<details>
<summary><b>Encender al reiniciar el celular</b></summary>

<br>

Instala [Termux:Boot](https://f-droid.org/packages/com.termux.boot/), ábrelo una vez y ejecuta:

```bash
mkdir -p ~/.termux/boot
printf '%s\n' '#!/data/data/com.termux/files/usr/bin/sh' 'termux-wake-lock' 'pm2 resurrect' > ~/.termux/boot/kiriti.sh
chmod +x ~/.termux/boot/kiriti.sh
```

</details>

## Instalación en servidores

Instala Git y Node.js 22 o superior. Luego ejecuta:

```bash
git clone https://github.com/eliac-d/Kiriti-Bot-MD.git && cd dix-bot && npm install && npm start
```

<details>
<summary><b>Debian y Ubuntu</b></summary>

<br>

```bash
sudo apt update
sudo apt install -y git curl build-essential
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

</details>

<details>
<summary><b>Arch y Alpine</b></summary>

<br>

Arch:

```bash
sudo pacman -S git nodejs npm
```

Alpine:

```bash
sudo apk add git nodejs npm
```

</details>

<details>
<summary><b>macOS</b></summary>

<br>

```bash
brew install node@22 git
```

</details>

<details>
<summary><b>Windows</b></summary>

<br>

Abre PowerShell como administrador:

```powershell
wsl --install -d Ubuntu
```

Después sigue los pasos de Debian y Ubuntu.

</details>

<details>
<summary><b>Docker</b></summary>

<br>

```bash
docker run -it --name kiriti -v "$PWD/sessions:/app/sessions" -w /app node:22 bash
```

Dentro del contenedor:

```bash
git clone https://github.com/eliac-d/Kiriti-Bot-MD.git /tmp/bot && cp -r /tmp/bot/. /app && npm install && npm start
```

</details>

<details>
<summary><b>VPS con inicio automático</b></summary>

<br>

```bash
npm install -g pm2
pm2 start npm --name kiriti -- start
pm2 startup
pm2 save
```

Ejecuta también el comando que `pm2 startup` muestre en pantalla.

</details>

## Solución de problemas

<details>
<summary><b>Falla la instalación</b></summary>

<br>

```bash
pkg install -y python make clang
npm install
```

</details>

<details>
<summary><b>Mi clave no funciona</b></summary>

<br>

Cópiala completa, sin espacios. Para cambiarla:

```bash
pm2 stop kiriti
rm sessions/apikey.json
npm start
```

</details>

<details>
<summary><b>Quiero vincular otro número o falló la vinculación</b></summary>

<br>

```bash
pm2 stop kiriti
rm -rf sessions/main
npm start
```

</details>

<details>
<summary><b>El bot se detiene después de unas horas</b></summary>

<br>

Ejecuta `termux-wake-lock` y quita las restricciones de batería a Termux.

</details>

Si no usas PM2, omite la línea `pm2 stop kiriti`.

---

## Socio principal

<div align="center">

<table>
<tr>
<td align="center" width="180">
<a href="https://dixhub.one"><img src="https://cdn.dixhub.one/me/0lkj_20260829-c91x-2p9h-f407.png" width="120" alt="Dix"></a>
</td>
<td>

**Dix** · Contribuidor y socio principal

Plataforma independiente con estos servicios:

• Plataforma de API<br>
• Descarga de contenido<br>
• Alojamiento integrado de archivos

Cuenta con plan gratuito y planes de pago.

<a href="https://dixhub.one">Visitar plataforma</a>

</td>
</tr>
</table>

</div>

## Uso responsable

Kiriti-Bot-MD no está afiliado a Meta ni a WhatsApp. Úsalo sin spam, con respeto y siguiendo los términos de WhatsApp.

---

<div align="center">

<table>
<tr>
<td align="center" width="240">
<a href="https://github.com/eliac-d"><img src="https://github.com/eliac-d.png" width="72" alt="eliac-d"></a><br>
<sub>CREADOR</sub><br>
<a href="https://github.com/eliac-d"><b>eliac-d</b></a>
</td>
</tr>
</table>

Si el proyecto te sirve, apóyalo con una estrella en el repositorio.

</div>
