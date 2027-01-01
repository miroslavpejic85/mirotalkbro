'use strict';

function openURL(url, blank = false) {
    blank ? window.open(url, '_blank') : (window.location.href = url);
}

function elementDisplay(element, display, mode = 'block') {
    element.style.display = display ? mode : 'none';
}

function elementDisable(element, disable) {
    element.disabled = disable;
}

function elementSetColor(elem, color) {
    elem.style.color = color;
}

function getTime() {
    const date = new Date();
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${date.getHours()}:${minutes}:${seconds}`;
}

function getDataTimeString() {
    const d = new Date();
    const date = d.toISOString().split('T')[0];
    const time = d.toTimeString().split(' ')[0];
    return `${date}-${time}`;
}

function secondsToHms(d) {
    d = Number(d);
    let h = Math.floor(d / 3600);
    let m = Math.floor((d % 3600) / 60);
    let s = Math.floor((d % 3600) % 60);
    let hDisplay = h > 0 ? h + 'h' : '';
    let mDisplay = m > 0 ? m + 'm' : '';
    let sDisplay = s > 0 ? s + 's' : '';
    return hDisplay + ' ' + mDisplay + ' ' + sDisplay;
}

function formatMediaTime(seconds) {
    const total = Math.max(0, Math.floor(seconds || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = String(total % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

function getRandomInt(max) {
    return Math.floor(Math.random() * max);
}

function getRandomName() {
    const adjectives = [
        'Happy',
        'Brave',
        'Swift',
        'Clever',
        'Eager',
        'Gentle',
        'Kind',
        'Lucky',
        'Noble',
        'Witty',
        'Bold',
        'Calm',
        'Daring',
        'Fierce',
        'Grand',
    ];
    const animals = [
        'Fox',
        'Bear',
        'Wolf',
        'Eagle',
        'Hawk',
        'Lion',
        'Tiger',
        'Panda',
        'Otter',
        'Raven',
        'Lynx',
        'Falcon',
        'Cobra',
        'Shark',
        'Bison',
    ];
    const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
    const animal = animals[Math.floor(Math.random() * animals.length)];
    const num = Math.floor(Math.random() * 100);
    return `${adj}${animal}${num}`;
}

function isPIPSupported() {
    return !isMobileDevice && document.pictureInPictureEnabled;
}

function setTippy(elem, content, placement) {
    if (!elem || (typeof isMobileDevice !== 'undefined' && isMobileDevice)) return;
    try {
        if (elem._tippy) {
            elem._tippy.setContent(content);
            return;
        }
        tippy(elem, {
            content: content,
            placement: placement,
        });
    } catch (err) {
        console.error('setTippy error', err.message);
    }
}

function setupEmojiPicker(button, input, theme = 'light') {
    if (!window.EmojiMart) {
        button.disabled = true;
        console.error('Emoji Mart failed to load');
        return;
    }

    const container = button.closest('.panel-drawer') || button.parentElement;
    const pickerWidth = Math.min(352, container.clientWidth - 16);
    const popover = document.createElement('div');
    popover.className = 'emoji-picker-popover';
    popover.hidden = true;
    container.appendChild(popover);

    const createPicker = () => {
        popover.appendChild(
            new EmojiMart.Picker({
                theme: theme,
                width: pickerWidth,
                onEmojiSelect: (emoji) => {
                    const start = input.selectionStart ?? input.value.length;
                    const end = input.selectionEnd ?? input.value.length;
                    input.setRangeText(emoji.native, start, end, 'end');
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                    input.focus();
                },
            })
        );
    };

    const closePicker = () => {
        popover.hidden = true;
        button.setAttribute('aria-expanded', 'false');
    };

    const positionPicker = () => {
        const buttonRect = button.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const left = Math.min(
            Math.max(8, buttonRect.left - containerRect.left),
            container.clientWidth - pickerWidth - 8
        );
        popover.style.left = `${left}px`;
        popover.style.bottom = `${Math.max(8, containerRect.bottom - buttonRect.top + 8)}px`;
        popover.style.maxHeight = `${Math.max(120, buttonRect.top - containerRect.top - 16)}px`;
    };

    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', (event) => {
        event.stopPropagation();
        const shouldOpen = popover.hidden;
        closePicker();
        if (shouldOpen) {
            positionPicker();
            popover.hidden = false;
            if (!popover.firstChild) createPicker();
            button.setAttribute('aria-expanded', 'true');
        }
    });
    popover.addEventListener('click', (event) => event.stopPropagation());
    document.addEventListener('click', closePicker);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closePicker();
    });
    window.addEventListener('resize', () => {
        if (!popover.hidden) positionPicker();
    });
}

function getPeerId(id) {
    return id.split('___')[0];
}

function getPeerName(id) {
    return id.split('___')[1];
}

function getUUID4() {
    return ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) =>
        (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)
    );
}

function hasVideoOrAudioTracks(mediaStream) {
    const hasVideo = mediaStream && mediaStream.getVideoTracks().length > 0;
    const hasAudio = mediaStream && mediaStream.getAudioTracks().length > 0;
    return { hasVideo, hasAudio };
}

function hasAudioTrack(mediaStream) {
    return mediaStream && mediaStream.getAudioTracks().length > 0;
}

function hasVideoTrack(mediaStream) {
    return mediaStream && mediaStream.getVideoTracks().length > 0;
}

function stopTracks(mediaStream) {
    if (mediaStream) {
        mediaStream.getTracks().forEach((track) => {
            track.stop();
        });
    }
}

function stopAudioTrack(mediaStream) {
    if (mediaStream) {
        mediaStream.getAudioTracks().forEach((audioTrack) => {
            audioTrack.stop();
        });
    }
}

function stopVideoTrack(mediaStream) {
    if (mediaStream) {
        mediaStream.getVideoTracks().forEach((videoTrack) => {
            videoTrack.stop();
        });
    }
}

let mediaStatusTimer;

function checkTrackAndPopup(mediaStream, kind) {
    const track = kind === 'audio' ? mediaStream.getAudioTracks()[0] : mediaStream.getVideoTracks()[0];
    if (!track) return;

    let status = document.getElementById('mediaStatus');
    if (!status) {
        status = document.createElement('div');
        status.id = 'mediaStatus';
        status.className = 'media-status';
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        status.innerHTML = '<i aria-hidden="true"></i><span></span>';
        document.body.appendChild(status);
    }

    const enabled = track.enabled;
    const label = kind === 'audio' ? 'Microphone' : 'Camera';
    const icon = status.querySelector('i');
    icon.className = `fas fa-${kind === 'audio' ? 'microphone' : 'video'}${enabled ? '' : '-slash'}`;
    status.querySelector('span').textContent = `${label} ${enabled ? 'on' : 'off'}`;
    status.classList.toggle('media-status-off', !enabled);
    status.classList.remove('media-status-visible');
    requestAnimationFrame(() => status.classList.add('media-status-visible'));

    clearTimeout(mediaStatusTimer);
    mediaStatusTimer = setTimeout(() => status.classList.remove('media-status-visible'), 1600);
}

function handleMediaStreamError(error) {
    let errorMessage = error;
    let shouldHandleGetUserMediaError = true;

    switch (error.name) {
        case 'NotFoundError':
        case 'DevicesNotFoundError':
            errorMessage = 'Required track is missing';
            break;
        case 'NotReadableError':
        case 'TrackStartError':
            errorMessage = 'Device is already in use';
            break;
        case 'OverconstrainedError':
        case 'ConstraintNotSatisfiedError':
            errorMessage = 'Constraints cannot be satisfied by available devices';
            break;
        case 'NotAllowedError':
        case 'PermissionDeniedError':
            errorMessage = 'Permission denied in browser';
            break;
        case 'AbortError':
            errorMessage = 'Operation aborted unexpectedly';
            break;
        case 'SecurityError':
            errorMessage = 'Security error: Check your connection or browser settings';
            break;
        default:
            errorMessage = "Can't get stream, make sure you are in a secure TLS context (HTTPS) and try again";
            shouldHandleGetUserMediaError = false;
            break;
    }

    if (shouldHandleGetUserMediaError) {
        const link = document.createElement('a');
        link.href = 'https://blog.addpipe.com/common-getusermedia-errors';
        link.target = '_blank';
        link.textContent = 'getUserMedia errors';
        const content = document.createElement('div');
        content.append(`${errorMessage} Check the common `, link);
        errorMessage = content;
    }
    popupMessage('warning', 'Ops', errorMessage, 'center');
}

function saveDataToFile(dataURL, fileName) {
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = dataURL;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
        document.body.removeChild(a);
        window.URL.revokeObjectURL(dataURL);
    }, 100);
}

// Links a rendered message to its sender, its id and its entry in the saved messages
function trackChatMessage(element, id, messageId, data) {
    element.chatMessage = { id, messageId, data };
}

function removeChatMessage(area, messages, { id, messageId }) {
    for (const element of [...area.children]) {
        const { id: senderId, messageId: elementMessageId, data } = element.chatMessage;
        if (senderId !== id || elementMessageId !== messageId) continue;
        element.remove();
        messages.splice(messages.indexOf(data), 1);
    }
}

function createDeleteMessageButton(onConfirm) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chat-message-delete';
    button.title = 'Delete for everyone';
    button.setAttribute('aria-label', 'Delete message for everyone');
    button.innerHTML = '<i class="fas fa-trash" aria-hidden="true"></i>';
    button.addEventListener('click', () => {
        Swal.fire({
            position: 'top',
            title: 'Delete message',
            text: 'Do you want to delete this message for everyone?',
            showDenyButton: true,
            confirmButtonText: 'Yes',
            denyButtonText: 'No',
            showClass: { popup: 'animate__animated animate__fadeInDown' },
            hideClass: { popup: 'animate__animated animate__fadeOutUp' },
        }).then((result) => {
            if (result.isConfirmed) onConfirm();
        });
    });
    return button;
}

function saveAllMessages(messages) {
    const fileName = getDataTimeString() + '-messages.txt';
    let a = document.createElement('a');
    a.style.display = 'none';
    a.href = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(messages, null, 1));
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    playSound('download');
}

function saveAllViewers(messages) {
    const fileName = getDataTimeString() + '-viewers.txt';
    let a = document.createElement('a');
    a.style.display = 'none';
    a.href = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(messages, null, 1));
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    playSound('download');
}

// Resolves true when the viewer link was copied to the clipboard
async function copyRoomURL() {
    try {
        await navigator.clipboard.writeText(roomURL);
        popupMessage('toast', 'Invite viewer', 'Viewer invite link copied', 'top', 2000);
        return true;
    } catch (err) {
        console.warn('Clipboard unavailable', err);
        window.prompt('Copy the viewer link', roomURL);
        return false;
    }
}

function makeRoomQR() {
    new QRious({ element: document.getElementById('qrRoom'), value: roomURL, size: 256 });
}

// The system share sheet where available (mobile, Safari, Edge), otherwise copy the link
async function shareRoomNavigator() {
    if (typeof navigator.share !== 'function') return copyRoomURL();
    try {
        await navigator.share({ title: 'Watch my live broadcast', url: roomURL });
    } catch (err) {
        if (err?.name !== 'AbortError') {
            console.error('[Error] navigator share', err);
            copyRoomURL();
        }
    }
}

// "Your broadcast is live" card (bottom left, above the control dock), like Google Meet
function positionShareCard() {
    const card = document.getElementById('shareCard');
    const dock = document.getElementById('broadcastButtons');
    if (!card || !dock || card.hidden) return;
    const dockTop = dock.getBoundingClientRect().top;
    const bottom = Math.max(12, window.innerHeight - dockTop + 12);
    card.style.bottom = `${bottom}px`;
    // Short screens (e.g. phones in landscape with the QR open): scroll inside the card
    card.style.maxHeight = `${Math.max(120, Math.round(window.innerHeight - bottom - 16))}px`;
}

function showShareCard() {
    const card = document.getElementById('shareCard');
    const url = document.getElementById('shareCardUrl');
    if (!card || !url) return;
    url.textContent = roomURL.replace(/^https?:\/\//, '');
    url.title = roomURL;
    setShareCardQrOpen(false);
    card.hidden = false;
    document.getElementById('inviteBtn')?.setAttribute('aria-expanded', 'true');
    positionShareCard();
}

function hideShareCard() {
    const card = document.getElementById('shareCard');
    if (card) card.hidden = true;
    document.getElementById('inviteBtn')?.setAttribute('aria-expanded', 'false');
}

function toggleShareCard() {
    const card = document.getElementById('shareCard');
    if (!card) return;
    card.hidden ? showShareCard() : hideShareCard();
}

function setShareCardQrOpen(open) {
    const qr = document.getElementById('shareCardQr');
    const toggle = document.getElementById('shareCardQrToggle');
    if (!qr || !toggle) return;
    qr.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Hide QR code' : 'Show a QR code for the viewer link');
    toggle.classList.toggle('active', open);
    positionShareCard();
}

function toggleShareCardQr() {
    const qr = document.getElementById('shareCardQr');
    if (!qr) return;
    if (!qr.hidden) return setShareCardQrOpen(false);
    try {
        makeRoomQR();
        setShareCardQrOpen(true);
    } catch (err) {
        console.warn('QR code unavailable', err);
    }
}

async function copyShareCardLink() {
    if (!(await copyRoomURL())) return;
    const icon = document.querySelector('#shareCardCopy i');
    const btn = document.getElementById('shareCardCopy');
    if (!icon || !btn) return;
    btn.classList.add('copied');
    icon.classList.replace('fa-copy', 'fa-check');
    setTimeout(() => {
        btn.classList.remove('copied');
        icon.classList.replace('fa-check', 'fa-copy');
    }, 1500);
}

function initShareCard() {
    const byId = (id) => document.getElementById(id);
    if (!byId('shareCard')) return;
    byId('shareCardClose').addEventListener('click', hideShareCard);
    byId('shareCardInvite').addEventListener('click', shareRoomNavigator);
    byId('shareCardCopy').addEventListener('click', copyShareCardLink);
    byId('shareCardQrToggle').addEventListener('click', toggleShareCardQr);
    window.addEventListener('resize', positionShareCard);
    const dock = byId('broadcastButtons');
    if (dock && window.ResizeObserver) new ResizeObserver(positionShareCard).observe(dock);
}

function isFullScreenSupported() {
    return (
        document.fullscreenEnabled ||
        document.mozFullScreenEnabled ||
        document.webkitFullscreenEnabled ||
        document.msFullscreenEnabled
    );
}

function isFullScreen() {
    const elementFullScreen =
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement ||
        document.msFullscreenElement ||
        null;
    if (elementFullScreen === null) return false;
    return true;
}

function handleVideoPIPonExit() {
    video.addEventListener('leavepictureinpicture', (event) => {
        console.log('Exited PiP mode');
        if (video.paused) {
            video.play().catch((error) => {
                console.error('Error playing video after exit PIP mode', error);
            });
        }
    });
}

function togglePictureInPicture(element) {
    if (document.pictureInPictureElement) {
        document.exitPictureInPicture();
    } else if (document.pictureInPictureEnabled) {
        element.requestPictureInPicture().catch((error) => {
            console.error('Failed to enter Picture-in-Picture mode', error);
            popupMessage('warning', 'PIP', error.message);
            elementDisplay(element, false);
        });
    }
}

function goInFullscreen(element) {
    if (element.requestFullscreen) element.requestFullscreen();
    else if (element.mozRequestFullScreen) element.mozRequestFullScreen();
    else if (element.webkitRequestFullscreen) element.webkitRequestFullscreen();
    else if (element.msRequestFullscreen) element.msRequestFullscreen();
    else popupMessage('info', 'Full screen', 'Full screen mode not supported by this browser on this device.');
}

function goOutFullscreen() {
    if (document.exitFullscreen) document.exitFullscreen();
    else if (document.mozCancelFullScreen) document.mozCancelFullScreen();
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    else if (document.msExitFullscreen) document.msExitFullscreen();
}

/**
 * Zoom a video with the mouse wheel, and drag it to move around when zoomed
 *
 * @param {HTMLVideoElement} video
 * @param {boolean} isEnabled zoom_video option
 */
function handleVideoZoom(video, isEnabled) {
    if (!isEnabled) return;
    const ZOOM_FACTOR = 1.2;
    let zoom = 1;
    let pan = { x: 0, y: 0 }; // Fraction of the video size, so it still fits in full screen

    // The zoomed video always covers its box
    function setPan(x, y) {
        const max = (zoom - 1) / 2;
        pan = { x: Math.max(-max, Math.min(max, x)), y: Math.max(-max, Math.min(max, y)) };
        video.style.translate = `${pan.x * 100}% ${pan.y * 100}%`;
    }

    video.addEventListener('wheel', (e) => {
        // Tilt-wheel / horizontal swipe (deltaY 0) must not zoom; leave it to native horizontal scrolling
        if (e.deltaY === 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        e.preventDefault();
        if (!video.srcObject) return;
        const previousZoom = zoom;
        zoom = Math.max(1, e.deltaY < 0 ? zoom * ZOOM_FACTOR : zoom / ZOOM_FACTOR);
        video.style.scale = zoom;
        video.style.cursor = zoom === 1 ? 'pointer' : 'grab';
        setPan((pan.x * zoom) / previousZoom, (pan.y * zoom) / previousZoom);
    });

    handleVideoDrag(
        video,
        () => zoom > 1,
        (dx, dy) => setPan(pan.x + dx / video.offsetWidth, pan.y + dy / video.offsetHeight)
    );
}

/**
 * Move a zoomed video around by dragging it with the mouse
 *
 * @param {HTMLVideoElement} video
 * @param {function(): boolean} canDrag
 * @param {function(number, number): void} onDrag called with the distance in px
 */
function handleVideoDrag(video, canDrag, onDrag) {
    const DRAG_MOVE_PX = 4;
    let last = null; // Last position while the button is down
    let isDragged = false;

    video.addEventListener('pointerdown', (e) => {
        isDragged = false;
        if (e.pointerType !== 'mouse' || e.button !== 0 || video.controls || !canDrag()) return;
        last = { x: e.clientX, y: e.clientY };
        video.setPointerCapture(e.pointerId); // Keep dragging outside of the video
    });

    video.addEventListener('pointermove', (e) => {
        if (!last) return;
        const dx = e.clientX - last.x;
        const dy = e.clientY - last.y;
        if (!isDragged && Math.hypot(dx, dy) < DRAG_MOVE_PX) return;
        isDragged = true;
        last = { x: e.clientX, y: e.clientY };
        video.style.cursor = 'grabbing';
        onDrag(dx, dy);
    });

    video.addEventListener('lostpointercapture', () => {
        last = null;
        video.style.cursor = canDrag() ? 'grab' : 'pointer';
    });

    // The end of a drag is not a click: do not toggle the full screen
    video.addEventListener(
        'click',
        (e) => {
            if (isDragged) e.stopPropagation();
            isDragged = false;
        },
        { capture: true }
    );
}

function logStreamSettingsInfo(stream) {
    const streamInfo = [];
    if (stream.getVideoTracks()[0]) {
        streamInfo.push({
            video: {
                label: stream.getVideoTracks()[0].label,
                settings: stream.getVideoTracks()[0].getSettings(),
            },
        });
    }
    if (stream.getAudioTracks()[0]) {
        streamInfo.push({
            audio: {
                label: stream.getAudioTracks()[0].label,
                settings: stream.getAudioTracks()[0].getSettings(),
            },
        });
    }
    console.log('StreamInfo', streamInfo);
}

function escapeSpecialChars(regex) {
    return regex.replace(/([()[{*+.$^\\|?])/g, '\\$1');
}

function makeDraggable(element, dragObj) {
    let pos1 = 0,
        pos2 = 0,
        pos3 = 0,
        pos4 = 0;
    if (dragObj) {
        dragObj.onmousedown = dragMouseDown;
    } else {
        element.onmousedown = dragMouseDown;
    }
    function dragMouseDown(e) {
        e = e || window.event;
        e.preventDefault();
        pos3 = e.clientX;
        pos4 = e.clientY;
        document.onmouseup = closeDragElement;
        document.onmousemove = elementDrag;
    }
    function elementDrag(e) {
        e = e || window.event;
        e.preventDefault();
        pos1 = pos3 - e.clientX;
        pos2 = pos4 - e.clientY;
        pos3 = e.clientX;
        pos4 = e.clientY;
        element.style.top = element.offsetTop - pos2 + 'px';
        element.style.left = element.offsetLeft - pos1 + 'px';
    }
    function closeDragElement() {
        document.onmouseup = null;
        document.onmousemove = null;
    }
}

/**
 * Signaling lost. In P2P the media does not need the server: while it flows show a small notice, not the full overlay
 * @param {HTMLElement} overlay
 * @param {boolean} isMediaAlive
 */
function showReconnecting(overlay, isMediaAlive) {
    if (!overlay) return;
    const text = isMediaAlive ? 'Reconnecting to the server. The broadcast continues.' : 'Reconnecting...';
    const label = overlay.querySelector('span');
    // Announced by the screen readers at each change
    if (label.textContent !== text) label.textContent = text;
    overlay.classList.toggle('compact', isMediaAlive);
    overlay.classList.add('active');
}

function hideReconnecting(overlay) {
    overlay?.classList.remove('active');
}

function hideElement(element) {
    if (!element.classList.contains('hidden')) {
        element.classList.add('hidden');
    }
}

async function playSound(name) {
    const sound = '../assets/sounds/' + name + '.mp3';
    const audioToPlay = new Audio(sound);
    try {
        audioToPlay.volume = 0.5;
        if (window.selectedAudioOutputId && typeof audioToPlay.setSinkId === 'function') {
            try {
                await audioToPlay.setSinkId(window.selectedAudioOutputId);
            } catch (e) {
                console.warn('Unable to set audio output device for sound', e);
            }
        }
        await audioToPlay.play();
    } catch (e) {
        return false;
    }
}

function applySfuContentHint(track, isScreenShare = false) {
    try {
        track.contentHint = isScreenShare ? sfuTuning.contentHint.screen : sfuTuning.contentHint.camera;
    } catch (e) {}
}

async function applySfuDegradationPreference(producer) {
    if (!sfuTuning.degradationPreference || !producer || !producer.rtpSender) return;
    try {
        const params = producer.rtpSender.getParameters();
        params.degradationPreference = sfuTuning.degradationPreference;
        await producer.rtpSender.setParameters(params);
    } catch (error) {
        console.warn('Unable to set SFU degradationPreference', error);
    }
}

/**
 * Enlarges the receiver playout buffer for smoother playback under loss.
 * Raised in small steps: a single jump would freeze the picture for as long as the buffer takes to fill.
 */
function applySfuJitterBuffer(consumer) {
    const target = sfuTuning.viewerJitterBufferTarget;
    const receiver = consumer && consumer.rtpReceiver;
    if (!target || !receiver || !('jitterBufferTarget' in receiver)) return;
    if (receiver.jitterBufferTarget !== null) return; // already applied

    let current = 0;
    const raise = () => {
        current = Math.min(current + 20, target);
        try {
            receiver.jitterBufferTarget = current;
        } catch (error) {
            console.warn('Unable to set SFU jitter buffer target', error);
            current = target;
        }
        if (current >= target || consumer.closed) clearInterval(timer);
    };
    const timer = setInterval(raise, 200);
    raise();
}

/**
 * Diagnostic: reads the tuning actually applied to live producers/consumers.
 * Run from the browser DevTools console: logSfuTuning()
 */
function logSfuTuning() {
    console.group('%cSFU Tuning', 'color:#2196f3;font-weight:bold');
    console.log('configured sfuTuning:', sfuTuning);

    if (typeof sfuProducers !== 'undefined') {
        for (const [key, producer] of sfuProducers) {
            if (!producer || producer.closed) continue;
            const codec = producer.rtpParameters?.codecs?.[0];
            const info = {
                key,
                id: producer.id,
                kind: producer.kind,
                contentHint: producer.track?.contentHint || '(default)',
                degradationPreference: producer.rtpSender?.getParameters?.().degradationPreference || '(default)',
                codec: codec?.mimeType,
            };
            if (producer.kind === 'audio' && codec) {
                info.opusFec = codec.parameters?.useinbandfec === 1;
                info.opusDtx = codec.parameters?.usedtx === 1;
                info.opusNack = (codec.rtcpFeedback || []).some((fb) => fb.type === 'nack');
            }
            console.log('producer:', info);
        }
    }

    if (typeof sfuConsumers !== 'undefined') {
        for (const [producerId, consumer] of sfuConsumers) {
            if (!consumer || consumer.closed) continue;
            const receiver = consumer.rtpReceiver;
            console.log('consumer:', {
                producerId,
                kind: consumer.kind,
                jitterBufferTarget:
                    receiver && 'jitterBufferTarget' in receiver ? receiver.jitterBufferTarget : '(unsupported)',
            });
        }
    }
    console.groupEnd();
}

/**
 * Use a fieldset of radio buttons like a select element
 * @param {HTMLFieldSetElement} fieldset
 * @returns {object} value, disabled, onchange and focus of the group
 */
function createRadioSelect(fieldset) {
    const radios = Array.from(fieldset.querySelectorAll('input[type="radio"]'));
    const getChecked = () => radios.find((radio) => radio.checked);
    return {
        get value() {
            return getChecked()?.value ?? '';
        },
        set value(value) {
            radios.forEach((radio) => (radio.checked = radio.value === value));
        },
        get disabled() {
            return fieldset.disabled;
        },
        set disabled(disabled) {
            fieldset.disabled = disabled;
        },
        set onchange(handler) {
            fieldset.onchange = handler;
        },
        focus() {
            getChecked()?.focus();
        },
    };
}
