<div align="center">
    <a href="https://bro.mirotalk.com" target="_blank">
        <img src="public/assets/images/mirotalk-icon.png">
    </a>
</div>

<h1 align="center">MiroTalk BRO - Open Source Self-Hosted WebRTC Live Broadcasting Platform</h1>

<p align="center">
<strong>WebRTC live broadcasting for real-time video, audio, and screen streaming to connected viewers.</strong>
</p>

<br />

<div align="center">

[![GitHub Stars](https://img.shields.io/github/stars/miroslavpejic85/mirotalkbro?style=social)](https://github.com/miroslavpejic85/mirotalkbro/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/miroslavpejic85/mirotalkbro?style=social)](https://github.com/miroslavpejic85/mirotalkbro/network/members)

<a href="https://choosealicense.com/licenses/agpl-3.0/">![License: AGPLv3](https://img.shields.io/badge/License-AGPLv3_Open_Source-blue.svg)</a>
<a href="https://hub.docker.com/r/mirotalk/bro">![Docker Pulls](https://img.shields.io/docker/pulls/mirotalk/bro)</a>
<a href="https://github.com/miroslavpejic85/mirotalkbro/commits/main">![Last Commit](https://img.shields.io/github/last-commit/miroslavpejic85/mirotalkbro)</a>
<a href="https://discord.gg/rgGYfeYW3N">![Discord](https://img.shields.io/badge/Discord-Community-5865F2?logo=discord&logoColor=white)</a>
<a href="https://www.linkedin.com/in/miroslav-pejic-976a07101/">![Author](https://img.shields.io/badge/Author-Miroslav_Pejic-brightgreen.svg)</a>

</div>

<br />

<p align="center"><strong>MiroTalk BRO</strong> is a <strong>self-hosted, open-source</strong> platform for <strong>real-time live video, audio, and screen broadcasting</strong> to all connected viewers using <strong>WebRTC</strong>. Handles unlimited rooms with no time limits, each with one broadcaster and many viewers.</p>

<p align="center">
    <a href="https://bro.mirotalk.com">Try Live Demo</a> · <a href="https://docs.mirotalk.com/mirotalk-bro/self-hosting/">Documentation</a> · <a href="https://discord.gg/rgGYfeYW3N">Discord</a> · <a href="https://github.com/sponsors/miroslavpejic85">Sponsor</a>
</p>

<br />

<p align="center">
    <a href="https://bro.mirotalk.com">
        <img src="public/assets/images/bro.png" alt="MiroTalk BRO - WebRTC Live Broadcast">
    </a>
</p>

<hr />

<br />

<details open>
<summary>⚡ Quick start</summary>

<br/>

![mediasoup](public/assets/images/mediasoup.png)

If `BROADCASTING=sfu`, ensure you have all the [requirements](https://mediasoup.org/documentation/v3/mediasoup/installation/#requirements) installed.

Requirements install example for `Ubuntu 24.04 LTS`

```bash
apt-get update
apt-get install -y build-essential
apt-get install -y python3 python3-pip
```

**Start in 5 commands:**

```bash
git clone https://github.com/miroslavpejic85/mirotalkbro.git
cd mirotalkbro
cp .env.template .env
cp public/js/config.template.js public/js/config.js
npm install
npm start
```

Open [http://localhost:3016](http://localhost:3016) - done!

> **Note:**
> Edit `.env` for server settings and `public/js/config.js` to customize the UI (buttons, options, MiroTalk app switcher, simulcast, SFU tuning). If `public/js/config.js` is missing, `public/js/config.template.js` is served instead.

</details>

<details>
<summary>🐳 Docker</summary>

<br/>

![docker](public/assets/images/docker.png)

**Prerequisites:** Install [Docker Engine](https://docs.docker.com/engine/install/) and [Docker Compose](https://docs.docker.com/compose/install/) - Image available on [Docker Hub](https://hub.docker.com/r/mirotalk/bro)

```bash
git clone https://github.com/miroslavpejic85/mirotalkbro.git
cd mirotalkbro
cp .env.template .env
cp docker-compose.template.yml docker-compose.yml
cp public/js/config.template.js public/js/config.js
docker-compose pull    # optional: pull official image
docker-compose up      # add -d to run in background
```

Open [http://localhost:3016](http://localhost:3016) - done!

> **Note:**
> Edit `.env`, `docker-compose.yml` and `public/js/config.js` to customize your setup.

</details>

<details>
<summary>🖼️ Camera backgrounds</summary>

<br/>

In broadcaster **Settings > Background**, choose **Off**, **Blur**, or **Image**. Image backgrounds accept local PNG, JPEG, and WebP files up to 10 MB; images are not uploaded to the server.

Effects are processed in the broadcaster's browser and appear in the preview, P2P/SFU broadcasts, and recordings. Screen sharing bypasses effects and restores the selected background when returning to the camera. RTMP sources do not support browser camera effects.

</details>

<details>
<summary>🔌 P2P broadcasts survive server restarts</summary>

<br/>

With `BROADCASTING=p2p`, audio, video, screen sharing, and chat flow directly between the broadcaster and the viewers, so a running broadcast continues while the server is down (restart, update, network issue). A small notice is shown, and everyone reconnects by themselves once the server is back, without interrupting the media.

While the server is down nobody new can join, and viewers relayed by a TURN server also need that TURN server to stay up: keep it separate from the app if you restart them together. With `BROADCASTING=sfu` the media goes through the server, so it stops and resumes with it.

</details>

<details>
<summary>🎬 File streaming</summary>

<br/>

Use the **Stream file** button in the broadcaster controls to broadcast a local video or audio file from your device. The file is played in the browser and is not uploaded to the server.

- **Video files** replace the camera, their audio is mixed with your microphone.
- **Audio files** keep the camera on and mix the file audio with your microphone.
- The mic button mutes only your microphone, the file audio keeps playing.
- The bar over the video has play/pause, seek, **loop**, and a speaker button to hear the file on your device (off by default, viewers always hear it).
- When the file ends (without loop), or you click stop, the broadcast switches back to the camera.

Hide the button with `broadcastSettings.buttons.fileShareStart: false` in `public/js/config.js`.

</details>

<details>
<summary>📡 RTMP upstream source</summary>

<br/>

RTMP ingest lets a hardware encoder (Blackmagic ATEM, OSEE, OBS) act as the broadcaster. It requires SFU mode, [FFmpeg](https://ffmpeg.org/), and [MediaMTX](https://mediamtx.org/).

Configure `.env`:

```dotenv
BROADCASTING=sfu
RTMP_ENABLED=true
RTMP_PUBLISH_TOKEN=my-secret-token
RTMP_SOURCE_URL=rtmp://127.0.0.1:1936
FFMPEG_PATH=ffmpeg
MEDIASOUP_ANNOUNCED_IP=127.0.0.1
```

`127.0.0.1` is only valid when viewers run on the same host. For remote access or Docker behind NAT, set
`MEDIASOUP_ANNOUNCED_IP` to the public IP address or hostname that viewers can reach and expose the configured
mediasoup UDP/TCP port range.

With Docker, add the optional MediaMTX overlay (P2P deployments can skip it):

```bash
docker compose -f docker-compose.yml -f docker-compose-mediamtx.yml up -d
```

Without Docker, install the external tools (`brew install ffmpeg mediamtx` on macOS) and start MediaMTX and MiroTalk in separate terminals:

```bash
mediamtx mediamtx.yml
```

```bash
npm install
npm start
```

In OBS, choose **Custom** streaming service and use:

```text
Server:     rtmp://localhost:1936/live
Stream key: ROOM_ID?token=my-secret-token
```

Then open `http://localhost:3016/viewer?id=ROOM_ID&name=Viewer`.

See the [RTMP upstream guide](https://docs.mirotalk.com/mirotalk-bro/rtmp/) for hardware encoder settings, remote deployments, security, and tuning.

</details>

<details>
<summary>📚 Documentation</summary>

<br/>

For detailed guides and references, visit the **[official documentation](https://docs.mirotalk.com)**:

- [About](https://docs.mirotalk.com/mirotalk-bro/)
- [Self-Hosting Guide](https://docs.mirotalk.com/mirotalk-bro/self-hosting/)
- [Automation-scripts](https://docs.mirotalk.com/scripts/about/)
- [Configurations](https://docs.mirotalk.com/mirotalk-bro/configurations/)
- [Integration](https://docs.mirotalk.com/mirotalk-bro/integration/)
- [Direct Room Join](https://docs.mirotalk.com/mirotalk-bro/join-room/)
- [REST API Documentation](https://docs.mirotalk.com/mirotalk-bro/api/)
- [Ngrok](https://docs.mirotalk.com/mirotalk-bro/ngrok/)
- [RTMP upstream source](https://docs.mirotalk.com/mirotalk-bro/rtmp/)

</details>

> [!TIP]
> **Recommended for production: [Netcup Root Server](https://www.netcup.com/en/?ref=309627)**. Dedicated CPU cores, plenty of RAM, and fast storage at the best price-to-performance. It's our top pick for running MiroTalk in production.

<details open>
<summary>☁️ Recommended Hosting Providers</summary>

<br/>

| Provider                                                                                                                              | Why we recommend it                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <a href="https://www.netcup.com/en/?ref=309627"><img src="public/assets/images/netcup.png" alt="Netcup" width="200"></a>              | **[Netcup](https://www.netcup.com/en/?ref=309627)**<br />⭐ **Recommended for production.** Dedicated root servers with the best price-to-performance, powerful and reliable.<br />**[⭐ Get Netcup →](https://www.netcup.com/en/?ref=309627)** |
| <a href="https://www.hetzner.com"><img src="public/assets/images/hetzner.png" alt="Hetzner" width="200"></a>                          | **[Hetzner](https://www.hetzner.com/cloud)**<br />High-performance cloud servers and dedicated root servers with top-tier reliability. Powers our live demo.                                                                                    |
| <a href="https://hostinger.com/?REFERRALCODE=MIROTALK"><img src="public/assets/images/hostinger.png" alt="Hostinger" width="200"></a> | **[Hostinger](https://hostinger.com/?REFERRALCODE=MIROTALK)**<br />Fast, reliable hosting with 24/7 support and great performance.                                                                                                              |

To set up your own instance of `MiroTalk BRO` on a dedicated cloud server, please refer to our comprehensive [self-hosting documentation](https://docs.mirotalk.com/mirotalk-bro/self-hosting/).

</details>

<details>
<summary>🤝 Contributing</summary>

<br/>

Contributions are welcome and greatly appreciated! Whether it's bug fixes, features, or documentation - every contribution helps.

1. Fork the repository
2. Create your feature branch
3. Submit a pull request

Have questions? Join our [Discord community](https://discord.gg/rgGYfeYW3N)!

</details>

<details>
<summary>📄 License</summary>

<br/>

[![AGPLv3](public/assets/images/AGPLv3.png)](LICENSE)

MiroTalk BRO is free and open-source under the terms of AGPLv3 (GNU Affero General Public License v3.0). Please `respect the license conditions`, In particular `modifications need to be free as well and made available to the public`. Get a quick overview of the license at [Choose an open source license](https://choosealicense.com/licenses/agpl-3.0/).

To obtain a [MiroTalk BRO license](https://docs.mirotalk.com/license/licensing-options/) with terms different from the AGPLv3, you can conveniently make your [purchase on CodeCanyon](https://codecanyon.net/item/mirotalk-bro-webrtc-p2p-live-broadcast/45887113). This allows you to tailor the licensing conditions to better suit your specific requirements.

</details>

<details open>
<summary>❤️ Support the project</summary>

<br/>

Do you find MiroTalk BRO indispensable for your needs? Join us in supporting this transformative project by [becoming a backer or sponsor](https://github.com/sponsors/miroslavpejic85). By doing so, not only will your logo prominently feature here, but you'll also drive the growth and sustainability of MiroTalk BRO. Your support is vital in ensuring that this valuable platform continues to thrive and remain accessible for all. Make an impact – back MiroTalk BRO today and be part of this exciting journey!

</details>

---

<p align="center">🌐 Explore the full MiroTalk suite (SFU, P2P, RND, BRO, C2C, WEB, CME, LK, ADM) → <a href="https://docs.mirotalk.com/sites/overview/"><strong>Overview</strong></a> · <a href="https://docs.mirotalk.com/sites/projects/"><strong>Which one should I choose?</strong></a></p>

---

<p align="center">
  Built with ❤️ by <a href="https://www.linkedin.com/in/miroslav-pejic-976a07101/">Miroslav</a> and the open-source community
</p>
