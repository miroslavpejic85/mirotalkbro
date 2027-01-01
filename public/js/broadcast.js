'use strict';

const broadcastID = new URLSearchParams(window.location.search).get('id');
const username = new URLSearchParams(window.location.search).get('name');
const adminToken = getAdminToken();
const broadcasterKey = getBroadcasterKey();
const roomURL = window.location.origin + '/home?id=' + broadcastID;

console.log('Broadcaster', {
    username: username,
    roomId: broadcastID,
    viewer: roomURL,
});

// Keep the admin token out of the address bar, browser history and analytics
function getAdminToken() {
    const url = new URL(window.location.href);
    const urlToken = url.searchParams.get('token');
    if (urlToken) {
        window.sessionStorage.adminToken = urlToken;
        url.searchParams.delete('token');
        window.history.replaceState(window.history.state, '', url);
    }
    return window.sessionStorage.adminToken || '';
}

// Proves to the server that a room is ours when we come back to it (page refresh, reconnect)
function getBroadcasterKey() {
    if (!window.localStorage.broadcasterKey) window.localStorage.broadcasterKey = getUUID4();
    return window.localStorage.broadcasterKey;
}

const body = document.querySelector('body');

const broadcastForm = document.getElementById('broadcastForm');
const broadcastFormHeader = document.getElementById('broadcastFormHeader');
const broadcastButtons = document.getElementById('broadcastButtons');
const myName = document.getElementById('myName');
const connectedPeers = document.getElementById('connectedPeers');
const sessionTime = document.getElementById('sessionTime');
const video = document.querySelector('video');
const videoOff = document.getElementById('videoOff');

const settingsBtn = document.getElementById('settingsBtn');
const settingsForm = document.getElementById('broadcasterSettingsForm');
const toggleSettingsBtn = document.getElementById('toggleSettingsBtn');
const settingsVideoPreview = document.getElementById('settingsVideoPreview');
const settingsVideoPreviewVideo = document.getElementById('settingsVideoPreviewVideo');
const settingsFullScreenQuery = window.matchMedia('(max-width: 768px)');

const inviteBtn = document.getElementById('inviteBtn');
const enableAudio = document.getElementById('enableAudio');
const disableAudio = document.getElementById('disableAudio');
const videoBtn = document.getElementById('videoBtn');
const screenShareStart = document.getElementById('screenShareStart');
const screenShareStop = document.getElementById('screenShareStop');
const fileShareStart = document.getElementById('fileShareStart');
const fileShareStop = document.getElementById('fileShareStop');
const fileShareInput = document.getElementById('fileShareInput');
const fileShareControls = document.getElementById('fileShareControls');
const fileSharePlay = document.getElementById('fileSharePlay');
const fileShareSeek = document.getElementById('fileShareSeek');
const fileShareTime = document.getElementById('fileShareTime');
const fileShareLoop = document.getElementById('fileShareLoop');
const fileShareListen = document.getElementById('fileShareListen');
const recordingStart = document.getElementById('recordingStart');
const recordingStop = document.getElementById('recordingStop');
const recordingLabel = document.getElementById('recordingLabel');
const recordingTime = document.getElementById('recordingTime');

const messagesOpenForm = document.getElementById('messagesOpenForm');
const messagesCloseForm = document.getElementById('messagesCloseForm');
const messagesForm = document.getElementById('messagesForm');
const messagesFormHeader = document.getElementById('messagesFormHeader');
const messagesOpenViewersForm = document.getElementById('messagesOpenViewersForm');
const messagesSave = document.getElementById('messagesSave');
const messagesClean = document.getElementById('messagesClean');
const messagesArea = document.getElementById('messagesArea');
const messageInput = document.getElementById('messageInput');
const messageEmoji = document.getElementById('messageEmoji');
const messageSend = document.getElementById('messageSend');

const viewersOpenForm = document.getElementById('viewersOpenForm');
const viewersCloseForm = document.getElementById('viewersCloseForm');
const viewersForm = document.getElementById('viewersForm');
const viewersFormHeader = document.getElementById('viewersFormHeader');
const viewersTable = document.getElementById('viewersTable');
const viewerOpenMessageForm = document.getElementById('viewerOpenMessageForm');
const viewersSave = document.getElementById('viewersSave');
const viewerSearch = document.getElementById('viewerSearch');
const viewersMuteAudio = document.getElementById('viewersMuteAudio');
const viewersHideVideo = document.getElementById('viewersHideVideo');
const viewersDisconnect = document.getElementById('viewersDisconnect');

const fullScreenOn = document.getElementById('fullScreenOn');
const fullScreenOff = document.getElementById('fullScreenOff');
const togglePIP = document.getElementById('togglePIP');
const goHome = document.getElementById('goHome');

const videoSelect = document.getElementById('videoSelect');
const videoQualitySelect = document.getElementById('videoQualitySelect');
const videoFpsSelect = document.getElementById('videoFpsSelect');
const audioSelect = document.getElementById('audioSelect');
const audioOutputSelect = document.getElementById('audioOutputSelect');
const audioOutputSection = document.getElementById('audioOutputSection');
const audioOutputTestBtn = document.getElementById('audioOutputTestBtn');
const backgroundEffectSelect = createRadioSelect(document.getElementById('backgroundEffectSelect'));
const backgroundImageInput = document.getElementById('backgroundImageInput');
const backgroundPresets = document.getElementById('backgroundPresets');
const backgroundEffectsSection = document.getElementById('backgroundEffectsSection');
const backgroundEffectLoading = document.getElementById('backgroundEffectLoading');
const backgroundEffectsSupported = BackgroundEffects.supported();
let cameraEffects = null;
let mediaRequestId = 0;
let backgroundImage = null;
let backgroundEffectsBusy = false;
if (!backgroundEffectsSupported) backgroundEffectsSection.hidden = true;
if (['off', 'blur', 'image'].includes(localStorage.backgroundEffect)) {
    backgroundEffectSelect.value = localStorage.backgroundEffect;
}

const userAgent = navigator.userAgent;
const parser = new UAParser(userAgent);
const result = parser.getResult();
const deviceType = result.device.type || 'desktop';
const isMobileDevice = deviceType === 'mobile';
const isTabletDevice = deviceType === 'tablet';
const isIPadDevice = result.device.model?.toLowerCase() === 'ipad';
const isDesktopDevice = deviceType === 'desktop';

const isSpeechSynthesisSupported = 'speechSynthesis' in window;

const images = {
    mute: '../assets/images/mute.png',
    hide: '../assets/images/hide.png',
    viewer: '../assets/images/viewer.png',
    muteLight: '../assets/images/mute-light.png',
    hideLight: '../assets/images/hide-light.png',
    viewerLight: '../assets/images/viewer-light.png',
};

// =====================================================
// Body on Load
// =====================================================

body.onload = onBodyLoad;

function onBodyLoad() {
    loadBroadcasterToolTip();
    setupEmojiPicker(messageEmoji, messageInput, dark ? 'dark' : 'light');
}

// =====================================================
// Handle theme
// =====================================================

const getMode = window.localStorage.mode || 'dark';
const dark = getMode === 'dark';
if (dark) body.classList.toggle('dark');

// =====================================================
// Handle ToolTips
// =====================================================

function loadBroadcasterToolTip() {
    const broadcastTooltips = [
        { element: inviteBtn, text: 'Invite viewers', position: 'top' },
        { element: enableAudio, text: 'Enable audio', position: 'top' },
        { element: disableAudio, text: 'Disable audio', position: 'top' },
        { element: videoBtn, text: 'Toggle video', position: 'top' },
        { element: screenShareStart, text: 'Start screen sharing', position: 'top' },
        { element: screenShareStop, text: 'Stop screen sharing', position: 'top' },
        { element: fileShareStart, text: 'Stream a video or audio file', position: 'top' },
        { element: fileShareStop, text: 'Stop file streaming', position: 'top' },
        { element: fileSharePlay, text: 'Play / Pause', position: 'top' },
        { element: fileShareLoop, text: 'Loop', position: 'top' },
        { element: fileShareListen, text: 'Listen on this device (viewers always hear it)', position: 'top' },
        { element: recordingStart, text: 'Start recording', position: 'top' },
        { element: recordingStop, text: 'Stop recording', position: 'top' },
        { element: messagesOpenForm, text: 'Toggle messages', position: 'top' },
        { element: viewersOpenForm, text: 'Toggle viewers', position: 'top' },
        { element: togglePIP, text: 'Toggle picture in picture', position: 'top' },
        { element: fullScreenOn, text: 'Enable full screen', position: 'top' },
        { element: fullScreenOff, text: 'Disable full screen', position: 'top' },
        { element: settingsBtn, text: 'Toggle settings', position: 'top' },
        { element: toggleSettingsBtn, text: 'Toggle settings', position: 'top' },
        { element: messagesClean, text: 'Clear messages for everyone', position: 'top' },
        { element: messagesSave, text: 'Save messages', position: 'top' },
        { element: messagesOpenViewersForm, text: 'Toggle viewers', position: 'top' },
        { element: messagesCloseForm, text: 'Close', position: 'top' },
        { element: viewersSave, text: 'Save viewers', position: 'top' },
        { element: viewerOpenMessageForm, text: 'Toggle messages', position: 'top' },
        { element: viewersCloseForm, text: 'Close', position: 'top' },
        { element: audioOutputTestBtn, text: 'Test speaker', position: 'top' },
        { element: messageEmoji, text: 'Emoji', position: 'top' },
        { element: messageSend, text: 'Send', position: 'top' },
        { element: document.getElementById('broadcastingModeLabel'), text: 'Broadcasting mode', position: 'bottom' },
        { element: myName.closest('.meta-item'), text: 'Your name', position: 'bottom' },
        { element: connectedPeers.closest('.meta-item'), text: 'Connected viewers', position: 'bottom' },
        { element: sessionTime.closest('.meta-item'), text: 'Session duration', position: 'bottom' },
    ];

    broadcastTooltips.forEach(({ element, text, position }) => {
        setTippy(element, text, position);
    });
}

let broadcastStream = null;
let isVideoMirrored = false;
let screenShareEnabled = false;
let fileShare = null; // active local file stream: { player, audioContext, hasVideo, micTrack, ... }
let fileSharePending = false;
let micEnabled = true;
let messagesFormOpen = false;
let viewersFormOpen = false;
let settingsFormOpen = false;
let recording = null;
let recordingTimer = null;
let sessionTimer = null;
let allMessages = [];

myName.innerText = username;

// =====================================================
// Handle RTC Peer Connection
// =====================================================

const connectedViewers = {};
const peerConnections = {};
const dataChannels = {};
const absentViewers = new Set(); // P2P: no signaling with them (they or I am offline), but the media can still flow

let dataChannel;
let broadcastingMode = 'p2p'; // Will be set by server
let myPeerId = null; // socket.id, which is undefined while offline

// SFU mode state
let sfuDevice = null;
let sfuSendTransport = null;
let sfuRecvTransport = null;
let sfuRecvTransportPromise = null; // serializes recv transport creation
let sfuProducers = new Map(); // kind -> producer
let sfuConsumers = new Map(); // producerId -> consumer
let sfuViewerCount = 0;
let isRtmpControlOnly = false;

// The session key is a secret: in P2P the server derives from it the same socket.id at each connection
const socket = io.connect(window.location.origin, { auth: { sessionKey: getUUID4() } });
const reconnectingOverlay = document.getElementById('reconnectingOverlay');

socket.on('connect', () => {
    myPeerId = socket.id;
});

socket.on('disconnect', () => {
    console.log('Socket disconnected, waiting for reconnect...');
    Object.keys(peerConnections).forEach(p2pSetViewerAbsent);
    showReconnecting(reconnectingOverlay, p2pHasLiveViewers());
    if (isRtmpControlOnly) sfuResetState();
});

socket.on('broadcasterRejected', (reason) => {
    window.sessionStorage.removeItem('adminToken');
    popupMessage('error', 'Unauthorized', reason);
    setTimeout(() => {
        window.location.href = `/viewer?id=${encodeURIComponent(broadcastID)}&name=${encodeURIComponent(username)}`;
    }, 3000);
});

// Server tells us which mode to use
socket.on('broadcastingMode', async (mode) => {
    hideReconnecting(reconnectingOverlay);
    broadcastingMode = mode;
    console.log('Broadcasting mode:', broadcastingMode);

    const modeLabel = document.getElementById('broadcastingModeLabel');
    if (modeLabel) {
        const modeText = modeLabel.querySelector('.mode-text');
        if (modeText) modeText.textContent = broadcastingMode.toUpperCase();
        modeLabel.className = 'broadcasting-mode-badge mode-' + broadcastingMode;
    }

    // SFU reconnect: if we already had SFU state, the server restarted and all
    // mediasoup state is gone. Reset and re-broadcast with a fresh stream.
    if (broadcastingMode === 'sfu' && sfuSendTransport && broadcastStream) {
        sfuResetState();
        // Re-acquire stream since old tracks may have ended
        getStream();
    } else if (broadcastingMode === 'p2p' && broadcastStream) {
        // P2P reconnect: the viewers join again once this page is registered, resuming the media that is still alive
        p2pRegisterBroadcaster();
    } else if (!broadcastStream) {
        await startBroadcasterSession();
    }
});

// =====================================================
// P2P Mode handlers (original mesh logic)
// =====================================================

// Called also at each source change: the viewers join again and get the new tracks
function p2pRegisterBroadcaster() {
    absentViewers.forEach(p2pReplaceTracks);
    // Nothing is queued while offline: reconnecting registers again
    if (socket.connected) socket.emit('broadcaster', broadcastID, adminToken, broadcasterKey);
}

// A viewer that can't negotiate a new connection now still gets the new source
function p2pReplaceTracks(id) {
    const tracks = video.srcObject.getTracks();
    for (const sender of peerConnections[id].getSenders()) {
        const index = tracks.findIndex((track) => track.kind === sender.track?.kind);
        if (index === -1) continue;
        const [track] = tracks.splice(index, 1);
        if (track !== sender.track) sender.replaceTrack(track).catch((e) => console.error(e));
    }
}

function p2pIsViewerAlive(id) {
    return (
        ['connected', 'disconnected'].includes(peerConnections[id]?.connectionState) &&
        ['connecting', 'open'].includes(dataChannels[id]?.readyState)
    );
}

function p2pHasLiveViewers() {
    return Object.values(peerConnections).some((peerConnection) => peerConnection.connectionState === 'connected');
}

// The connection works and already sends the current source
function p2pCanResumeViewer(id) {
    if (!p2pIsViewerAlive(id) || peerConnections[id].connectionState !== 'connected') return false;
    const sent = peerConnections[id].getSenders().flatMap((sender) => sender.track ?? []);
    const tracks = video.srcObject.getTracks();
    return sent.length === tracks.length && tracks.every((track) => sent.includes(track));
}

// Keep its media flowing until it joins again, or its connection ends
function p2pSetViewerAbsent(id) {
    if (!p2pIsViewerAlive(id)) return p2pRemoveViewer(id);
    absentViewers.add(id);
}

function p2pRemoveViewer(id) {
    absentViewers.delete(id);
    peerConnections[id].close();
    delete peerConnections[id];
    delete dataChannels[id];
    delViewer(id, connectedViewers[id]);
    connectedPeers.innerText = Object.keys(peerConnections).length;
    if (!socket.connected) showReconnecting(reconnectingOverlay, p2pHasLiveViewers());
}

socket.on('answer', (id, description) => {
    if (broadcastingMode !== 'p2p') return;
    peerConnections[id]?.setRemoteDescription(description).catch((e) => console.error(e));
});

socket.on('viewer', (id, iceServers, username, isMediaAlive) => {
    if (broadcastingMode === 'sfu') {
        // SFU mode: skip if already tracked (e.g. from sfuExistingViewers)
        if (connectedViewers[id]) return;
        sfuViewerCount++;
        addViewer(id, username);
        connectedPeers.innerText = sfuViewerCount;
        // Send current broadcaster video status to the new viewer
        if (broadcastStream) {
            sendToViewersDataChannel('video', { visibility: videoOff.style.visibility }, id);
        }
        playSound('viewer');
        return;
    }

    absentViewers.delete(id);
    if (isMediaAlive && p2pCanResumeViewer(id)) return console.log('Viewer resumed', { id, username });

    // P2P mode: original logic
    peerConnections[id]?.close();
    const peerConnection = new RTCPeerConnection({ iceServers: iceServers });
    peerConnections[id] = peerConnection;

    handleDataChannels(id);

    addViewer(id, username);

    connectedPeers.innerText = Object.keys(peerConnections).length;

    playSound('viewer');

    peerConnection.onconnectionstatechange = (event) => {
        console.log('RTCPeerConnection', {
            socketId: id,
            connectionStatus: event.currentTarget.connectionState,
            signalingState: event.currentTarget.signalingState,
        });
        if (peerConnections[id] !== peerConnection) return;
        if (peerConnection.connectionState === 'failed' && absentViewers.has(id)) return p2pRemoveViewer(id);
        if (!socket.connected) showReconnecting(reconnectingOverlay, p2pHasLiveViewers());
    };

    const stream = video.srcObject;
    stream.getTracks().forEach((track) => peerConnection.addTrack(track, stream));

    peerConnection.ontrack = (event) => {
        addViewer(id, username, event.streams[0]);
    };

    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('candidate', id, event.candidate);
        }
    };

    peerConnection
        .createOffer()
        .then((sdp) => peerConnection.setLocalDescription(sdp))
        .then(() => socket.emit('offer', id, peerConnection.localDescription))
        .catch((e) => console.error(e));
});

socket.on('candidate', (id, candidate) => {
    if (broadcastingMode !== 'p2p') return;
    peerConnections[id]?.addIceCandidate(new RTCIceCandidate(candidate)).catch((e) => console.error(e));
});

socket.on('disconnectPeer', (id, username, connectionLost) => {
    if (broadcastingMode === 'sfu') {
        sfuViewerCount = Math.max(0, sfuViewerCount - 1);
        delViewer(id, username);
        connectedPeers.innerText = sfuViewerCount;
        return;
    }
    // Already removed when this page reconnected
    if (!peerConnections[id]) return;
    connectionLost ? p2pSetViewerAbsent(id) : p2pRemoveViewer(id);
});

// SFU mode: restore existing viewers when broadcaster reconnects
socket.on('sfuExistingViewers', async (existingViewers) => {
    if (broadcastingMode !== 'sfu') return;
    for (const { id, username } of existingViewers) {
        if (!connectedViewers[id]) {
            sfuViewerCount++;
            addViewer(id, username);
        }
    }
    connectedPeers.innerText = sfuViewerCount;

    // Consume existing viewer producers (they exist in the room from before the refresh)
    if (existingViewers.length > 0 && sfuDevice && sfuDevice.loaded) {
        await sfuConsumeExistingViewerProducers();
    }

    // Send current broadcaster video status to all existing viewers
    if (broadcastStream) {
        for (const { id } of existingViewers) {
            sendToViewersDataChannel('video', { visibility: videoOff.style.visibility }, id);
        }
    }
});

function thereIsPeerConnections() {
    if (broadcastingMode === 'sfu') return sfuViewerCount > 0;
    return Object.keys(peerConnections).length > 0;
}

// =====================================================
// SFU Mode: mediasoup client logic
// =====================================================

async function sfuInitDevice(broadcastID) {
    if (typeof mediasoupClient === 'undefined') {
        console.error('mediasoup-client library not loaded');
        return;
    }

    sfuDevice = new mediasoupClient.Device();

    const { rtpCapabilities } = await socketRequest('sfu-getRtpCapabilities', broadcastID);
    await sfuDevice.load({ routerRtpCapabilities: rtpCapabilities });

    console.log('SFU Device loaded', { loaded: sfuDevice.loaded });
}

async function sfuCreateSendTransport(broadcastID) {
    const transportParams = await socketRequest('sfu-createBroadcasterTransport', broadcastID);

    sfuSendTransport = sfuDevice.createSendTransport(transportParams);

    sfuSendTransport.on('connect', async ({ dtlsParameters }, callback, errback) => {
        try {
            await socketRequest('sfu-connectBroadcasterTransport', {
                broadcastID,
                dtlsParameters,
            });
            callback();
        } catch (error) {
            errback(error);
        }
    });

    sfuSendTransport.on('produce', async ({ kind, rtpParameters, appData }, callback, errback) => {
        try {
            const { producerId } = await socketRequest('sfu-produce', {
                broadcastID,
                kind,
                rtpParameters,
                appData,
            });
            callback({ id: producerId });
        } catch (error) {
            errback(error);
        }
    });

    sfuSendTransport.on('connectionstatechange', (state) => {
        console.log('SFU Send Transport state:', state);
        if (state === 'failed') {
            sfuSendTransport.close();
        }
    });

    console.log('SFU Send Transport created', { id: sfuSendTransport.id });
}

async function sfuProduceStream(stream) {
    if (!sfuSendTransport) return;

    const audioTrack = stream.getAudioTracks()[0];
    const videoTrack = stream.getVideoTracks()[0];

    if (audioTrack) {
        const existingAudio = sfuProducers.get('audio');
        if (existingAudio && !existingAudio.closed) {
            // Replace track on existing producer instead of closing/recreating
            await existingAudio.replaceTrack({ track: audioTrack });
        } else {
            if (existingAudio) {
                existingAudio.close();
                sfuProducers.delete('audio');
            }
            const audioProducer = await sfuSendTransport.produce({
                track: audioTrack,
                codecOptions: sfuTuning.audioCodecOptions,
            });
            sfuProducers.set('audio', audioProducer);
            audioProducer.on('transportclose', () => {
                sfuProducers.delete('audio');
            });
            audioProducer.on('trackended', () => {
                console.log('Audio track ended');
            });
        }
    }

    if (videoTrack) {
        const isScreenShare = screenShareEnabled;
        // Applied on every track so it survives replaceTrack (camera <-> screen).
        applySfuContentHint(videoTrack, isScreenShare);

        const existingVideo = sfuProducers.get('video');
        if (existingVideo && !existingVideo.closed) {
            // Replace track on existing producer (e.g. camera -> screen share)
            await existingVideo.replaceTrack({ track: videoTrack });
            await applySfuDegradationPreference(existingVideo);
        } else {
            if (existingVideo) {
                existingVideo.close();
                sfuProducers.delete('video');
            }
            const produceOptions = {
                track: videoTrack,
            };
            if (simulcast.enabled && !isScreenShare) {
                produceOptions.encodings = simulcast.encodings;
                produceOptions.codecOptions = simulcast.codecOptions;
            }
            const videoProducer = await sfuSendTransport.produce(produceOptions);
            sfuProducers.set('video', videoProducer);
            await applySfuDegradationPreference(videoProducer);
            videoProducer.on('transportclose', () => {
                sfuProducers.delete('video');
            });
            videoProducer.on('trackended', () => {
                console.log('Video track ended');
            });
        }
    }
}

// Handle viewer producer streams (SFU mode - viewer sends audio/video)
socket.on('sfu-viewerProducer', async ({ viewerSocketId, producerId, kind, username }) => {
    if (broadcastingMode !== 'sfu') return;

    // Skip if already consumed (e.g. from sfuConsumeExistingViewerProducers)
    if (sfuConsumers.has(producerId)) return;

    try {
        // Need a recv transport for broadcaster (serialized)
        await ensureSfuRecvTransport();

        const { consumerId, rtpParameters, producerPaused, consumerType, spatialLayers } = await socketRequest(
            'sfu-broadcasterConsume',
            {
                broadcastID,
                producerId,
                rtpCapabilities: sfuDevice.rtpCapabilities,
            }
        );

        const consumer = await sfuRecvTransport.consume({
            id: consumerId,
            producerId,
            kind,
            rtpParameters,
            appData: { consumerType, spatialLayers },
        });

        sfuConsumers.set(producerId, consumer);

        await socketRequest('sfu-resumeConsumer', { broadcastID, consumerId });

        // Update existing viewer card or create a new one
        const existingViewer = document.getElementById(viewerSocketId);
        const existingVideoEl = existingViewer ? existingViewer.querySelector('video') : null;

        if (kind === 'audio') {
            // Audio goes to the dedicated <audio> element (never display:none),
            // so it keeps playing regardless of the viewer's camera state.
            if (existingViewer) {
                const audioEl = existingViewer.querySelector('audio');
                if (audioEl) {
                    audioEl.srcObject = new MediaStream([consumer.track]);
                    audioEl.play().catch(() => {});
                }
                existingVideoEl?.closest('.viewer-card-body')?.classList.remove('video-loading');
            } else {
                addViewer(viewerSocketId, username);
                const audioEl = document.getElementById(`${viewerSocketId}___${username}___viewerAudio`);
                if (audioEl) {
                    audioEl.srcObject = new MediaStream([consumer.track]);
                    audioEl.play().catch(() => {});
                }
            }
        } else if (existingVideoEl) {
            // Viewer card already exists - attach the video track
            existingVideoEl.srcObject = new MediaStream([consumer.track]);
            existingVideoEl.closest('.viewer-card-body')?.classList.remove('video-loading');
            existingVideoEl.play().catch(() => {});

            // If this is a video track that arrives paused, show the "off" image
            if (producerPaused) {
                const videoOffEl = existingViewer.querySelector('img');
                if (videoOffEl) {
                    existingVideoEl.classList.add('hidden');
                    videoOffEl.classList.remove('hidden');
                }
            }
        } else {
            const stream = new MediaStream([consumer.track]);
            addViewer(viewerSocketId, username, stream);
        }
    } catch (error) {
        console.error('Error consuming viewer producer', error);
    }
});

// Handle a viewer producer being closed (viewer left or stopped a track).
// Server emits this so the broadcaster can release the matching consumer.
socket.on('sfu-producerClosed', ({ producerId }) => {
    if (broadcastingMode !== 'sfu') return;
    const consumer = sfuConsumers.get(producerId);
    if (consumer) {
        try {
            consumer.close();
        } catch (e) {}
        sfuConsumers.delete(producerId);
    }
});

// Ensures only one recv transport is created, even under concurrent calls
async function ensureSfuRecvTransport() {
    if (sfuRecvTransport) return;
    if (sfuRecvTransportPromise) {
        await sfuRecvTransportPromise;
        return;
    }
    const creationPromise = sfuCreateRecvTransport(broadcastID);
    sfuRecvTransportPromise = creationPromise;
    try {
        await creationPromise;
    } finally {
        if (sfuRecvTransportPromise === creationPromise) sfuRecvTransportPromise = null;
    }
}

async function sfuCreateRecvTransport(broadcastID) {
    const transportParams = await socketRequest('sfu-createViewerTransport', {
        broadcastID,
        username: 'broadcaster',
    });

    sfuRecvTransport = sfuDevice.createRecvTransport(transportParams);

    sfuRecvTransport.on('connect', async ({ dtlsParameters }, callback, errback) => {
        try {
            await socketRequest('sfu-connectViewerTransport', {
                broadcastID,
                dtlsParameters,
            });
            callback();
        } catch (error) {
            errback(error);
        }
    });

    sfuRecvTransport.on('connectionstatechange', (state) => {
        console.log('SFU Broadcaster Recv Transport state:', state);
    });
}

// Consume existing viewer producers after broadcaster reconnect
async function sfuConsumeExistingViewerProducers() {
    try {
        const { viewerProducers } = await socketRequest('sfu-getViewerProducers', broadcastID);
        if (!viewerProducers || viewerProducers.length === 0) return;

        // Ensure recv transport exists (serialized)
        await ensureSfuRecvTransport();

        for (const { viewerSocketId, producerId, kind, username, paused } of viewerProducers) {
            // Skip if already consumed (e.g. from sfu-viewerProducer event)
            if (sfuConsumers.has(producerId)) continue;
            try {
                const { consumerId, rtpParameters, producerPaused, consumerType, spatialLayers } = await socketRequest(
                    'sfu-broadcasterConsume',
                    {
                        broadcastID,
                        producerId,
                        rtpCapabilities: sfuDevice.rtpCapabilities,
                    }
                );

                const consumer = await sfuRecvTransport.consume({
                    id: consumerId,
                    producerId,
                    kind,
                    rtpParameters,
                    appData: { consumerType, spatialLayers },
                });

                sfuConsumers.set(producerId, consumer);
                await socketRequest('sfu-resumeConsumer', { broadcastID, consumerId });

                // Update the viewer card
                const existingViewer = document.getElementById(viewerSocketId);
                const existingVideoEl = existingViewer ? existingViewer.querySelector('video') : null;
                const isActive = !producerPaused && !paused;

                if (kind === 'audio') {
                    // Audio goes to the dedicated <audio> element (never display:none).
                    if (existingViewer) {
                        const audioEl = existingViewer.querySelector('audio');
                        if (audioEl) {
                            audioEl.srcObject = new MediaStream([consumer.track]);
                            audioEl.play().catch(() => {});
                        }
                        existingVideoEl?.closest('.viewer-card-body')?.classList.remove('video-loading');
                    } else {
                        addViewer(viewerSocketId, username);
                        const audioEl = document.getElementById(`${viewerSocketId}___${username}___viewerAudio`);
                        if (audioEl) {
                            audioEl.srcObject = new MediaStream([consumer.track]);
                            audioEl.play().catch(() => {});
                        }
                    }
                } else if (existingVideoEl) {
                    existingVideoEl.srcObject = new MediaStream([consumer.track]);
                    existingVideoEl.closest('.viewer-card-body')?.classList.remove('video-loading');
                    existingVideoEl.play().catch(() => {});

                    const videoOffEl = existingViewer.querySelector('img');
                    if (isActive) {
                        // Video is ON: show video, hide off image
                        existingVideoEl.classList.remove('hidden');
                        if (videoOffEl) videoOffEl.classList.add('hidden');
                    } else {
                        // Video is OFF: hide video, show off image
                        existingVideoEl.classList.add('hidden');
                        if (videoOffEl) videoOffEl.classList.remove('hidden');
                    }
                } else {
                    const stream = new MediaStream([consumer.track]);
                    addViewer(viewerSocketId, username, stream);
                }

                // Update audio/video button state to match producer paused state
                if (existingViewer) {
                    const baseId = `${viewerSocketId}___${username}`;
                    if (kind === 'audio') {
                        const audioBtn = document.getElementById(`${baseId}___viewerAudioStatus`);
                        if (audioBtn) {
                            isActive ? audioBtn.classList.remove('color-red') : audioBtn.classList.add('color-red');
                        }
                    }
                    if (kind === 'video') {
                        const videoBtn = document.getElementById(`${baseId}___viewerVideoStatus`);
                        if (videoBtn) {
                            isActive ? videoBtn.classList.remove('color-red') : videoBtn.classList.add('color-red');
                        }
                    }
                }
            } catch (err) {
                console.error('Error consuming existing viewer producer', { viewerSocketId, producerId, err });
            }
        }
    } catch (error) {
        console.error('Error fetching existing viewer producers', error);
    }
}

// SFU data messages through socket.io
socket.on('sfu-dataMessage', (data) => {
    if (broadcastingMode !== 'sfu') return;
    handleDataChannelMessage(data);
});

// Helper: promisify socket.emit with callback
function socketRequest(event, data) {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error(`${event} request timed out`)), 10000);
        socket.emit(event, data, (response) => {
            clearTimeout(timeout);
            if (response && response.error) {
                reject(new Error(response.error));
            } else {
                resolve(response);
            }
        });
    });
}

// =====================================================
// Handle RTC Data Channels
// =====================================================

function handleDataChannels(id) {
    const channel = peerConnections[id].createDataChannel('mt_bro_dc');
    dataChannels[id] = channel;
    dataChannels[id].binaryType = 'arraybuffer'; // blob
    dataChannels[id].onopen = (event) => {
        console.log('DataChannels open', event);
        sendToViewersDataChannel('video', { visibility: videoOff.style.visibility });
    };
    dataChannels[id].onclose = (event) => {
        console.log('DataChannels close', event);
        // The viewer left, but without signaling nobody else can tell
        if (dataChannels[id] === channel && absentViewers.has(id)) p2pRemoveViewer(id);
    };
    dataChannels[id].onerror = (event) => {
        console.log('DataChannel error', event);
    };
    peerConnections[id].ondatachannel = (event) => {
        event.channel.onmessage = (message) => {
            try {
                const data = sanitizeViewerData(id, JSON.parse(message.data));
                if (!data) return;
                handleDataChannelMessage(data);
                console.log('Incoming dc data', data);
            } catch (err) {
                console.log('Datachannel error', err);
            }
        };
    };
}

// Viewers can send anything: rebuild their data with the real sender, dropping what only the broadcaster can do
function sanitizeViewerData(id, { method, action }) {
    const username = connectedViewers[id];
    switch (method) {
        case 'message': {
            if (typeof action?.message !== 'string') return null;
            const messageId = typeof action.messageId === 'string' ? action.messageId : getUUID4();
            return { method, action: { id, messageId, username, message: action.message } };
        }
        case 'deleteMessage':
            // Messages are matched by sender id, so viewers can only delete their own
            if (typeof action?.messageId !== 'string') return null;
            return { method, action: { id, messageId: action.messageId } };
        case 'audio':
        case 'video':
            return { method, action: { id, username, enabled: !!action?.enabled } };
        default:
            return null;
    }
}

function handleDataChannelMessage(data) {
    switch (data.method) {
        case 'message':
            appendMessage(data.action);
            if (isSpeechSynthesisSupported && broadcastSettings.options.speech_msg) {
                speechMessage(data.action.username, data.action.message);
            }
            relayToOtherViewers(data);
            break;
        case 'deleteMessage':
            removeChatMessage(messagesArea, allMessages, data.action);
            relayToOtherViewers(data);
            break;
        case 'audio':
            if (!data.action || !data.action.id) break;
            console.log('audio', { id: data.action.id, username: data.action.username, enabled: data.action.enabled });
            const viewerAudioStatus = document.getElementById(
                `${data.action.id}___${data.action.username}___viewerAudioStatus`
            );
            const viewerAudioElement = document.getElementById(
                `${data.action.id}___${data.action.username}___viewerAudio`
            );
            if (viewerAudioElement) viewerAudioElement.muted = !data.action.enabled;
            if (viewerAudioStatus) {
                data.action.enabled
                    ? viewerAudioStatus.classList.remove('color-red')
                    : viewerAudioStatus.classList.add('color-red');
            } else {
                console.warn(`Audio status element not found for viewer: ${data.action.id}, ${data.action.username}`);
            }
            break;
        case 'video':
            if (!data.action || !data.action.id) {
                // Broadcaster video status (visibility) messages don't have id
                if (data.action && 'visibility' in data.action) break;
                break;
            }
            const { id, username, enabled } = data.action;
            console.log('video', { id, username, enabled });

            const baseId = `${id}___${username}`;
            const viewerVideoStatus = document.getElementById(`${baseId}___viewerVideoStatus`);
            const viewerVideoElement = document.getElementById(`${baseId}___viewerVideo`);
            const viewerVideoElementOff = document.getElementById(`${baseId}___viewerVideoOff`);

            if (viewerVideoStatus && viewerVideoElement && viewerVideoElementOff) {
                viewerVideoStatus.classList.toggle('color-red', !enabled);
                viewerVideoElement.classList.toggle('hidden', !enabled);
                viewerVideoElementOff.classList.toggle('hidden', enabled);
                if (enabled) {
                    viewerVideoElement.play().catch(() => {});
                }
            } else {
                console.warn(`Elements not found for viewer with id: ${id}, username: ${username}`);
            }
            break;
        //...
        default:
            console.error('Data channel message not handled', data);
            break;
    }
}

// P2P public chat: viewers are only connected to the broadcaster (in SFU mode the server relays)
function relayToOtherViewers({ method, action }) {
    if (broadcastingMode !== 'p2p') return;
    for (let id in dataChannels) {
        if (id === socket.id || id === action.id) continue;
        sendToViewersDataChannel(method, action, id);
    }
}

function sendToViewersDataChannel(method, action = {}, peerId = '*') {
    if (broadcastingMode === 'sfu') {
        // SFU mode: send through socket.io
        socket.emit('sfu-dataMessage', {
            broadcastID,
            method,
            action,
            targetId: peerId,
        });
        return;
    }

    // P2P mode: send through WebRTC data channels
    for (let id in dataChannels) {
        if (id == socket.id) continue; // bypass myself

        if (peerId != '*') {
            sendTo(peerId); // send to specified viewer
            break;
        } else {
            sendTo(id); // send to all connected viewers
        }
    }
    function sendTo(id) {
        if (!thereIsPeerConnections() || !dataChannels[id]) return;

        if (dataChannels[id].readyState !== 'open') {
            console.warn('DataChannel is not open. Current state:', dataChannels[id].readyState);
            return;
        }
        dataChannels[id].send(
            JSON.stringify({
                method: method,
                action: action,
            })
        );
    }
}

// =====================================================
// Handle element display
// =====================================================

// Old configs had separate copyRoom / shareRoom buttons, now merged into a single Invite button
const inviteEnabled =
    broadcastSettings.buttons.invite ?? (broadcastSettings.buttons.copyRoom || broadcastSettings.buttons.shareRoom);

elementDisplay(fullScreenOff, false);
elementDisplay(recordingLabel, false);
elementDisplay(recordingStop, false);
elementDisplay(screenShareStop, false);
elementDisplay(fileShareStop, false);
elementDisplay(inviteBtn, inviteEnabled);
elementDisplay(disableAudio, broadcastSettings.buttons.audio);
elementDisplay(enableAudio, broadcastSettings.buttons.audio && false);
elementDisplay(videoBtn, broadcastSettings.buttons.video);
elementDisplay(screenShareStart, broadcastSettings.buttons.screenShareStart);
elementDisplay(fileShareStart, broadcastSettings.buttons.fileShareStart);
elementDisplay(recordingStart, broadcastSettings.buttons.recordingStart);
elementDisplay(messagesOpenForm, broadcastSettings.buttons.messagesOpenForm);
elementDisplay(viewersOpenForm, broadcastSettings.buttons.viewersOpenForm);
elementDisplay(viewersHideVideo, broadcastSettings.options.show_viewers && viewerSettings.buttons.video);
elementDisplay(viewersMuteAudio, broadcastSettings.options.show_viewers && viewerSettings.buttons.audio);
elementDisplay(fullScreenOn, broadcastSettings.buttons.fullScreenOn && isFullScreenSupported());
elementDisplay(togglePIP, broadcastSettings.buttons.pictureInPicture && isPIPSupported());
elementDisplay(settingsBtn, broadcastSettings.options.settings);
elementDisplay(goHome, broadcastSettings.buttons.close);

if (broadcastSettings.options.start_full_screen) {
    broadcastForm.classList.remove(...broadcastForm.classList);
    broadcastForm.classList.add('full-screen');
    elementDisplay(broadcastFormHeader, false);
    elementDisplay(broadcastButtons, false);
    settingsForm.classList.remove('panel-open');
    settingsFormOpen = false;
}

// =====================================================
// Handle session timer
// =====================================================

startSessionTime();

function startSessionTime() {
    let sessionElapsedTime = 0;
    sessionTimer = setInterval(function printTime() {
        sessionElapsedTime++;
        sessionTime.innerText = secondsToHms(sessionElapsedTime);
    }, 1000);
}

function stopSessionTime() {
    clearInterval(sessionTimer);
}

// =====================================================
// Handle Devices
// =====================================================

if (!isMobileDevice) {
    //makeDraggable(broadcastForm, broadcastFormHeader);
    //makeDraggable(messagesForm, messagesFormHeader);
    //makeDraggable(viewersForm, viewersFormHeader);
} else {
    document.documentElement.style.setProperty('--form-width', '85vw');
    document.documentElement.style.setProperty('--form-height', '90vh');
}

// =====================================================
// Handle settings
// =====================================================

settingsBtn.addEventListener('click', toggleSettings);
toggleSettingsBtn.addEventListener('click', toggleSettings);
settingsFullScreenQuery.addEventListener('change', syncSettingsVideoPreview);
// Assigning srcObject (camera change, screen share) fires loadstart/emptied; mirroring toggles the class
video.addEventListener('loadstart', syncSettingsVideoPreview);
video.addEventListener('emptied', syncSettingsVideoPreview);
new MutationObserver(syncSettingsVideoPreview).observe(video, { attributes: true, attributeFilter: ['class'] });

function toggleSettings() {
    // Only one side panel at a time, they share the same space
    if (messagesFormOpen) toggleMessagesForm();
    if (viewersFormOpen) toggleViewersForm();
    settingsFormOpen = !settingsFormOpen;
    settingsForm.classList.toggle('panel-open', settingsFormOpen);
    syncSettingsVideoPreview();
}

// Mirror the broadcast video (with background effects) above the camera select when settings covers the screen
function syncSettingsVideoPreview() {
    const stream = video.srcObject;
    const videoTrack = stream?.getVideoTracks?.()[0];
    const show = !!videoTrack && settingsFullScreenQuery.matches && settingsFormOpen;
    settingsVideoPreview.hidden = !show;
    if (!show) {
        if (settingsVideoPreviewVideo.srcObject) settingsVideoPreviewVideo.srcObject = null;
        return;
    }
    if (settingsVideoPreviewVideo.srcObject !== stream) {
        settingsVideoPreviewVideo.srcObject = stream;
        settingsVideoPreviewVideo.play().catch(() => {});
    }
    settingsVideoPreviewVideo.classList.toggle('mirror', video.classList.contains('mirror'));
    settingsVideoPreviewVideo.style.objectFit = screenShareEnabled || isFileVideoShared() ? 'contain' : 'cover';
    settingsVideoPreview.classList.toggle('is-off', !videoTrack.enabled);
}

// =====================================================
// Handle video
// =====================================================

video.addEventListener('click', function () {
    toggleFullScreen(video);
});

handleVideoZoom(video, broadcastSettings.options.zoom_video);

function toggleFullScreen(video) {
    if (isMobileDevice) return;
    isFullScreen() ? goOutFullscreen() : goInFullscreen(video);
}

// =====================================================
// Handle invite viewers
// =====================================================

inviteBtn.addEventListener('click', toggleShareCard);
initShareCard();

// =====================================================
// Handle audio
// =====================================================

enableAudio.addEventListener('click', () => toggleAudio(true));
disableAudio.addEventListener('click', () => toggleAudio(false));

function toggleAudio(enable) {
    micEnabled = enable;
    const audioTrack = getMicTrack();
    if (audioTrack) {
        audioTrack.enabled = enable;
    }
    elementDisplay(enableAudio, !enable);
    elementDisplay(disableAudio, enable && broadcastSettings.buttons.audio);
    sendToViewersDataChannel('audio', { enable });
    checkTrackAndPopup(new MediaStream(audioTrack ? [audioTrack] : []), 'audio');
}

// While streaming a file the broadcast audio is a mix, so mute only the microphone feeding it
function getMicTrack() {
    return fileShare ? fileShare.micTrack : broadcastStream?.getAudioTracks()[0];
}

// =====================================================
// Handle video stream
// =====================================================

videoBtn.addEventListener('click', toggleVideo);

function toggleVideo() {
    const color = dark ? 'white' : 'black';
    videoBtn.style.color = videoBtn.style.color == 'red' ? color : 'red';
    videoOff.style.visibility = videoBtn.style.color == 'red' ? 'visible' : 'hidden';
    broadcastStream.getVideoTracks()[0].enabled = !broadcastStream.getVideoTracks()[0].enabled;
    sendToViewersDataChannel('video', { visibility: videoOff.style.visibility });
    checkTrackAndPopup(broadcastStream, 'video');
    syncSettingsVideoPreview();
}

// =====================================================
// Handle share screen
// =====================================================

const screenShareSupported = !!(
    navigator.getDisplayMedia ||
    (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia)
);

if (screenShareSupported) {
    screenShareStart.addEventListener('click', toggleScreen);
    screenShareStop.addEventListener('click', toggleScreen);
} else {
    elementDisplay(screenShareStart, false);
}

function toggleScreen() {
    if (recording && recording.isStreamRecording()) {
        return popupMessage('toast', 'Recording', 'Recording cam in execution', 'top');
    }
    if (fileShare || fileSharePending) return;
    screenShareEnabled = !screenShareEnabled;
    updateShareButtons();
    getStream();
}

// Screen and file streaming are mutually exclusive
function updateShareButtons() {
    const sharing = screenShareEnabled || !!fileShare;
    elementDisplay(screenShareStart, broadcastSettings.buttons.screenShareStart && screenShareSupported && !sharing);
    elementDisplay(screenShareStop, screenShareEnabled);
    elementDisplay(fileShareStart, broadcastSettings.buttons.fileShareStart && !sharing);
    elementDisplay(fileShareStop, !!fileShare);
    fileShareControls.hidden = !fileShare;
}

// =====================================================
// Handle file streaming (local video or audio file)
// =====================================================

fileShareStart.addEventListener('click', () => {
    if (recording && recording.isStreamRecording()) {
        return popupMessage('toast', 'Recording', 'Recording cam in execution', 'top');
    }
    if (fileShare || fileSharePending || screenShareEnabled) return;
    fileShareInput.value = '';
    fileShareInput.click();
});

fileShareStop.addEventListener('click', () => {
    if (recording && recording.isStreamRecording()) {
        return popupMessage('toast', 'Recording', 'Recording cam in execution', 'top');
    }
    stopFileShare();
});

fileShareInput.onchange = () => {
    const file = fileShareInput.files[0];
    fileShareInput.value = '';
    if (file) startFileShare(file);
};

function isFileVideoShared() {
    return !!fileShare?.hasVideo;
}

async function startFileShare(file) {
    if (fileShare || fileSharePending || screenShareEnabled || isRtmpControlOnly) return;
    if (file.type && !/^(video|audio)\//.test(file.type)) {
        return popupMessage('warning', 'File stream', 'Choose a video or audio file.');
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
        return popupMessage('warning', 'File stream', 'File streaming is not supported by this browser.');
    }

    fileSharePending = true;
    const player = document.createElement('video');
    player.playsInline = true;
    player.preload = 'auto';
    player.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none';
    player.setAttribute('aria-hidden', 'true');
    document.body.appendChild(player);

    const share = {
        file,
        player,
        url: URL.createObjectURL(file),
        audioContext: new AudioContextClass(),
        hasVideo: false,
        fileSource: null,
        micSource: null,
        micTrack: null,
        destination: null,
        monitor: new Audio(), // local listening, kept apart so a speaker problem can't stall the broadcast
        seeking: false,
        canvas: null,
        frame: null,
    };

    try {
        // The file audio is routed through Web Audio only (not the speakers) and mixed with the microphone
        share.fileSource = share.audioContext.createMediaElementSource(player);
        const monitorDestination = share.audioContext.createMediaStreamDestination();
        share.fileSource.connect(monitorDestination);
        share.monitor.srcObject = monitorDestination.stream;
        const metadata = waitForMediaMetadata(player);
        player.src = share.url;
        await metadata;
        share.hasVideo = player.videoWidth > 0;
        const started = await playFileShare(share);
        if (!started || screenShareEnabled || isRtmpControlOnly) {
            releaseFileShare(share);
            return;
        }
    } catch (error) {
        console.error('File stream error', error);
        releaseFileShare(share);
        return popupMessage(
            'warning',
            'File stream',
            'Unable to play this file. Choose a supported video or audio format.'
        );
    } finally {
        fileSharePending = false;
    }

    player.onended = () => {
        if (fileShare !== share) return;
        saveRecording();
        stopFileShare();
    };
    ['play', 'pause', 'timeupdate', 'durationchange'].forEach((event) =>
        player.addEventListener(event, updateFileShareControls)
    );
    ['play', 'pause'].forEach((event) => share.monitor.addEventListener(event, updateFileShareControls));
    fileShare = share;
    updateFileShareControls();
    updateShareButtons();
    updateBackgroundControls();
    popupMessage('toast', 'File stream', `Streaming ${file.name}`, 'top');
    return getStream();
}

function stopFileShare() {
    const share = fileShare;
    if (!share) return;
    fileShare = null;
    releaseFileShare(share);
    updateShareButtons();
    updateBackgroundControls();
    return getStream();
}

function releaseFileShare(share) {
    clearTimeout(share.frame);
    share.player.onended = null;
    share.player.pause();
    share.player.removeAttribute('src');
    share.player.load();
    share.player.remove();
    share.monitor.pause();
    share.monitor.srcObject = null;
    share.micSource?.disconnect();
    share.micTrack?.stop();
    share.audioContext.close().catch(() => {});
    URL.revokeObjectURL(share.url);
}

fileSharePlay.addEventListener('click', () => {
    if (!fileShare) return;
    const { player } = fileShare;
    if (player.paused) player.play().catch((error) => console.warn('File stream play error', error));
    else player.pause();
});

fileShareSeek.addEventListener('input', () => {
    if (!fileShare) return;
    fileShare.seeking = true;
    fileShare.player.currentTime = Number(fileShareSeek.value);
});

fileShareSeek.addEventListener('change', () => {
    if (fileShare) fileShare.seeking = false;
});

fileShareLoop.addEventListener('click', () => {
    if (!fileShare) return;
    fileShare.player.loop = !fileShare.player.loop;
    updateFileShareControls();
});

// Off by default: played on the speakers, the file could be picked up again by the microphone
fileShareListen.addEventListener('click', () => {
    if (!fileShare) return;
    const { monitor } = fileShare;
    if (monitor.paused) monitor.play().catch((error) => console.warn('File stream listen error', error));
    else monitor.pause();
});

function updateFileShareControls() {
    if (!fileShare) return;
    const { player, monitor, seeking } = fileShare;
    const listening = !monitor.paused;
    const duration = Number.isFinite(player.duration) ? player.duration : 0;
    const time = `${formatMediaTime(player.currentTime)} / ${formatMediaTime(duration)}`;
    fileSharePlay.firstElementChild.className = player.paused ? 'fas fa-play' : 'fas fa-pause';
    fileSharePlay.setAttribute('aria-label', player.paused ? 'Play file' : 'Pause file');
    fileShareLoop.setAttribute('aria-pressed', String(player.loop));
    fileShareListen.firstElementChild.className = listening ? 'fas fa-volume-high' : 'fas fa-volume-xmark';
    fileShareListen.setAttribute('aria-pressed', String(listening));
    fileShareSeek.disabled = !duration;
    fileShareSeek.max = duration;
    if (!seeking) fileShareSeek.value = player.currentTime;
    fileShareSeek.setAttribute('aria-valuetext', time);
    fileShareTime.textContent = time;
}

function waitForMediaMetadata(media) {
    return new Promise((resolve, reject) => {
        media.addEventListener('loadedmetadata', resolve, { once: true });
        media.addEventListener('error', () => reject(media.error || new Error('Unable to load file')), {
            once: true,
        });
    });
}

// Resolves false when the broadcaster declines to start playback
async function playFileShare(share) {
    share.audioContext.resume().catch(() => {});
    try {
        await share.player.play();
        return true;
    } catch (error) {
        if (error.name !== 'NotAllowedError') throw error;
    }
    const result = await Swal.fire({
        allowOutsideClick: false,
        allowEscapeKey: false,
        showCancelButton: true,
        icon: 'info',
        position: 'top',
        title: 'File stream',
        text: `Click Play to start streaming ${share.file.name}`,
        confirmButtonText: '<i class="fas fa-play"></i>',
        showClass: { popup: 'animate__animated animate__fadeInDown' },
        hideClass: { popup: 'animate__animated animate__fadeOutUp' },
    });
    if (!result.isConfirmed) return false;
    share.audioContext.resume().catch(() => {});
    await share.player.play();
    return true;
}

// Builds fresh broadcast tracks (file video or camera + file audio mixed with the microphone).
// Called on every getStream, since closing SFU producers stops the previously produced tracks.
function composeFileShareStream(stream) {
    const share = fileShare;
    const micTrack = stream.getAudioTracks()[0] || null;
    if (share.micTrack && share.micTrack !== micTrack) share.micTrack.stop();
    share.micTrack = micTrack;
    share.micSource?.disconnect();
    share.micSource = null;
    if (share.destination) share.fileSource.disconnect(share.destination);
    share.destination = share.audioContext.createMediaStreamDestination();
    share.fileSource.connect(share.destination);
    if (micTrack) {
        share.micSource = share.audioContext.createMediaStreamSource(new MediaStream([micTrack]));
        share.micSource.connect(share.destination);
    }

    const tracks = [];
    if (share.hasVideo) {
        stopVideoTrack(stream);
        tracks.push(captureFileVideoTrack(share));
    } else if (hasVideoTrack(stream)) {
        tracks.push(stream.getVideoTracks()[0]);
    }
    tracks.push(share.destination.stream.getAudioTracks()[0]);
    return new MediaStream(tracks);
}

function captureFileVideoTrack(share) {
    const { player } = share;
    // Firefox sends no frames while the file is paused, so viewers joining then would see black
    if (typeof player.captureStream === 'function' && result.engine.name !== 'Gecko') {
        const captured = player.captureStream();
        captured.getAudioTracks().forEach((track) => track.stop());
        const videoTrack = captured.getVideoTracks()[0];
        if (videoTrack) return videoTrack;
    }
    // Fallback (e.g. Safari, Firefox): draw the file frames on a canvas and capture it
    if (!share.canvas) drawFileShareFrames(share);
    return share.canvas.captureStream(30).getVideoTracks()[0];
}

function drawFileShareFrames(share) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    share.canvas = canvas;
    const draw = () => {
        const { player } = share;
        const { videoWidth, videoHeight } = player;
        if (videoWidth && videoHeight) {
            if (canvas.width !== videoWidth || canvas.height !== videoHeight) {
                canvas.width = videoWidth;
                canvas.height = videoHeight;
            }
            context.drawImage(player, 0, 0, videoWidth, videoHeight);
        }
        share.frame = setTimeout(draw, 1000 / 30);
    };
    draw();
}

// =====================================================
// Handle recording
// =====================================================

recordingStart.addEventListener('click', toggleRecording);
recordingStop.addEventListener('click', toggleRecording);

function toggleRecording() {
    recording && recording.isStreamRecording() ? stopRecording() : startRecording();
}

function startRecording() {
    if (!video.srcObject) {
        return popupMessage('toast', 'Video', "There isn't a video stream to recording", 'top');
    } else {
        recording = new Recording(
            video.srcObject,
            recordingLabel,
            recordingTime,
            recordingStop,
            recordingStart,
            videoSelect,
            audioSelect
        );
        recording.start();
    }
}

function stopRecording() {
    recording.stop();
}

function saveRecording() {
    if (recording && recording.isStreamRecording()) stopRecording();
}

function startRecordingTimer() {
    let recElapsedTime = 0;
    recordingTimer = setInterval(function printTime() {
        if (recording.isStreamRecording()) {
            recElapsedTime++;
            recordingTime.innerText = secondsToHms(recElapsedTime);
        }
    }, 1000);
}
function stopRecordingTimer() {
    clearInterval(recordingTimer);
}

// =====================================================
// Handle messages form
// =====================================================

messagesOpenForm.addEventListener('click', toggleMessagesForm);
messagesCloseForm.addEventListener('click', toggleMessagesForm);
messagesSave.addEventListener('click', saveMessages);
messagesOpenViewersForm.addEventListener('click', toggleViewersForm);
messagesClean.addEventListener('click', cleanMessages);
messageSend.addEventListener('click', sendBroadcasterMessage);
messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendBroadcasterMessage();
});

function sendBroadcasterMessage() {
    if (!thereIsPeerConnections()) {
        return popupMessage('toast', 'Messages', "There isn't connected viewers", 'top');
    }
    if (messageInput.value.trim() === '') return;
    const action = {
        id: myPeerId,
        messageId: getUUID4(),
        username: username,
        message: messageInput.value,
        isBroadcaster: true,
    };
    appendMessage(action, true);
    sendToViewersDataChannel('message', action);
    messageInput.value = '';
}

function toggleMessagesForm() {
    if (settingsFormOpen) toggleSettings();
    messagesFormOpen = !messagesFormOpen;
    messagesForm.classList.toggle('panel-open', messagesFormOpen);
    if (viewersFormOpen) {
        viewersFormOpen = false;
        viewersForm.classList.remove('panel-open');
    }
    if (messagesOpenForm.classList.contains('pulse-bg')) {
        messagesOpenForm.classList.toggle('pulse-bg');
    }
}

function saveMessages() {
    if (allMessages.length != 0) {
        return saveAllMessages(allMessages);
    }
    popupMessage('toast', 'Messages', "There isn't messages to save", 'top');
}

function cleanMessages() {
    // After a page refresh the viewers can still have messages that are no longer listed here
    if (allMessages.length != 0 || thereIsPeerConnections()) {
        return Swal.fire({
            position: 'top',
            title: 'Clear messages',
            text: 'Do you want to clear all the messages for everyone?',
            showDenyButton: true,
            confirmButtonText: `Yes`,
            denyButtonText: `No`,
            showClass: { popup: 'animate__animated animate__fadeInDown' },
            hideClass: { popup: 'animate__animated animate__fadeOutUp' },
        }).then((result) => {
            if (result.isConfirmed) {
                let message = messagesArea.firstChild;
                while (message) {
                    messagesArea.removeChild(message);
                    message = messagesArea.firstChild;
                }
                allMessages = [];
                sendToViewersDataChannel('clearMessages');
            }
        });
    }
    popupMessage('toast', 'Messages', "There isn't messages to delete", 'top');
}

function deleteMessage(id, messageId) {
    removeChatMessage(messagesArea, allMessages, { id, messageId });
    sendToViewersDataChannel('deleteMessage', { id, messageId });
}

function appendMessage({ id, messageId, username, message }, isSelf = false) {
    playSound('message');
    const timeNow = getTime();
    const messageDiv = document.createElement('div');
    const messageTitle = document.createElement('span');
    const nameSpan = document.createElement('span');
    nameSpan.textContent = username;
    if (isSelf) nameSpan.className = 'message-name-self';
    messageTitle.appendChild(document.createTextNode(`${timeNow} - `));
    messageTitle.appendChild(nameSpan);
    const messageText = document.createElement('p');
    messageText.innerText = message;
    messageDiv.appendChild(messageTitle);
    messageDiv.appendChild(messageText);
    messageDiv.appendChild(createDeleteMessageButton(() => deleteMessage(id, messageId)));
    messagesArea.appendChild(messageDiv);
    messagesArea.scrollTop += 500;
    const messageData = {
        time: timeNow,
        from: username,
        message: message,
    };
    allMessages.push(messageData);
    trackChatMessage(messageDiv, id, messageId, messageData);
    console.log('Message', messageData);
    //
    if (!messagesFormOpen) {
        popupMessage('toast', 'New message', `New message from\n${username}`, 'top');
        if (!messagesOpenForm.classList.contains('pulse-bg')) {
            messagesOpenForm.classList.toggle('pulse-bg');
        }
        if (broadcastSettings.options.show_chat_on_msg) {
            toggleMessagesForm();
        }
    }
}

function speechMessage(username, msg) {
    const speech = new SpeechSynthesisUtterance();
    speech.text = 'New message from:' + username + '. The message is:' + msg;
    speech.rate = 0.9;
    window.speechSynthesis.speak(speech);
}

// =====================================================
// Handle viewers form
// =====================================================

viewersOpenForm.addEventListener('click', toggleViewersForm);
viewersCloseForm.addEventListener('click', toggleViewersForm);
viewersSave.addEventListener('click', saveViewers);
viewerSearch.addEventListener('keyup', searchViewer);
viewerOpenMessageForm.addEventListener('click', toggleMessagesForm);

viewersMuteAudio.addEventListener('click', muteALLViewers);
viewersHideVideo.addEventListener('click', hideALLViewers);
viewersDisconnect.addEventListener('click', disconnectALLViewers);

function toggleViewersForm() {
    if (!viewersFormOpen && !thereIsPeerConnections()) {
        return popupMessage('toast', 'Viewers', "There isn't connected viewers", 'top');
    }
    if (settingsFormOpen) toggleSettings();
    viewersFormOpen = !viewersFormOpen;
    viewersForm.classList.toggle('panel-open', viewersFormOpen);
    if (messagesFormOpen) {
        messagesFormOpen = false;
        messagesForm.classList.remove('panel-open');
    }
}

function saveViewers() {
    if (thereIsPeerConnections()) {
        return saveAllViewers(connectedViewers);
    }
    popupMessage('toast', 'Viewers', "There isn't connected viewers", 'top');
}

function searchViewer() {
    const filter = viewerSearch.value.toUpperCase();
    const cards = viewersTable.querySelectorAll('.viewer-card');
    cards.forEach((card) => {
        const name = card.querySelector('.viewer-card-name');
        if (name) {
            const username = name.textContent || name.innerText;
            card.style.display = username.toUpperCase().indexOf(filter) > -1 ? '' : 'none';
        }
    });
}

function addViewer(id, username, stream = null) {
    connectedViewers[id] = username;
    console.log('ConnectedViewers', { connected: username, connectedViewers: connectedViewers });
    hideShareCard();

    const existing = document.getElementById(id);
    if (existing) viewersTable.removeChild(existing);

    const card = document.createElement('div');
    const cardHeader = document.createElement('div');
    const cardName = document.createElement('span');
    const cardBody = document.createElement('div');
    const cardFooter = document.createElement('div');
    const buttonAudio = document.createElement('button');
    const buttonVideo = document.createElement('button');
    const buttonDisconnect = document.createElement('button');
    const videoElement = document.createElement('video');
    const videoElementOff = document.createElement('img');
    const audioElement = document.createElement('audio');

    card.id = id;
    card.className = 'viewer-card';
    cardHeader.className = 'viewer-card-header';
    cardName.className = 'viewer-card-name';
    cardBody.className = 'viewer-card-body';
    cardFooter.className = 'viewer-card-footer';

    cardName.innerText = username;
    cardHeader.appendChild(cardName);

    const { hasVideo, hasAudio } = hasVideoOrAudioTracks(stream);
    // In SFU mode, always create audio/video buttons (stream arrives later via sfu-viewerProducer)
    const sfuMode = broadcastingMode === 'sfu';
    const showAudio = hasAudio || sfuMode;
    const showVideo = hasVideo || sfuMode;

    Object.assign(videoElement, {
        id: `${id}___${username}___viewerVideo`,
        autoplay: true,
        controls: false,
        srcObject: stream,
    });

    Object.assign(videoElementOff, {
        id: `${id}___${username}___viewerVideoOff`,
        src: dark ? images.hide : images.hideLight,
    });

    videoElement.style.width = '100%';
    videoElement.style.height = '100%';
    videoElement.style.cursor = 'pointer';
    videoElement.style.objectFit = 'cover';

    // Dedicated audio element so audio playback is decoupled from video visibility.
    Object.assign(audioElement, {
        id: `${id}___${username}___viewerAudio`,
        autoplay: true,
        controls: false,
    });
    audioElement.style.display = 'none';

    // Route this viewer's audio to the selected speaker (if any)
    if (window.selectedAudioOutputId) {
        setMediaSink(videoElement, window.selectedAudioOutputId);
        setMediaSink(audioElement, window.selectedAudioOutputId);
    }

    // In SFU mode with no stream yet, show "video off" image instead of loading poster
    if (sfuMode && !stream) {
        videoElement.classList.add('hidden');
        videoElementOff.classList.remove('hidden');
    } else {
        videoElementOff.classList.add('hidden');
    }

    cardBody.appendChild(videoElement);
    cardBody.appendChild(videoElementOff);
    cardBody.appendChild(audioElement);

    if (showAudio) {
        Object.assign(buttonAudio, {
            id: `${id}___${username}___viewerAudioStatus`,
            className: 'viewer-card-btn color-red',
            title: 'Mute',
            innerHTML: '<i class="fas fa-microphone"></i>',
        });
        cardFooter.appendChild(buttonAudio);
    }

    if (showVideo) {
        Object.assign(buttonVideo, {
            id: `${id}___${username}___viewerVideoStatus`,
            className: 'viewer-card-btn color-red',
            title: 'Hide video',
            innerHTML: '<i class="fas fa-video"></i>',
        });
        cardFooter.appendChild(buttonVideo);

        if (hasVideo && stream.getVideoTracks()[0].enabled) {
            videoElement.classList.add('hidden');
            videoElementOff.classList.remove('hidden');
        }

        videoElement.addEventListener('click', function () {
            toggleFullScreen(videoElement);
        });
        handleVideoZoom(videoElement, broadcastSettings.options.zoom_video);
        videoElement.addEventListener('leavepictureinpicture', (event) => {
            console.log('Exited PiP mode');
            if (videoElement.paused) {
                videoElement.play().catch((error) => {
                    console.error('Error playing video after exit PIP mode', error);
                });
            }
        });
    }

    Object.assign(buttonDisconnect, {
        id: `${id}___${username}___disconnect`,
        className: 'viewer-card-btn viewer-card-btn-danger',
        title: 'Disconnect',
        innerHTML: '<i class="fas fa-plug"></i>',
    });
    cardFooter.appendChild(buttonDisconnect);

    card.appendChild(cardHeader);
    card.appendChild(cardBody);
    card.appendChild(cardFooter);

    viewersTable.appendChild(card);
    handleAudioPeer(buttonAudio.id);
    handleDisconnectPeer(buttonDisconnect.id, id, username);
    handleVideoPeer(buttonVideo.id);
}

function handleVideoPeer(id) {
    const buttonAudio = document.getElementById(id);
    if (!buttonAudio) return;
    buttonAudio.addEventListener('click', () => {
        sendToViewersDataChannel('hide', {}, getPeerId(id));
    });
}

function handleAudioPeer(id) {
    const buttonVideo = document.getElementById(id);
    if (!buttonVideo) return;
    buttonVideo.addEventListener('click', () => {
        sendToViewersDataChannel('mute', {}, getPeerId(id));
    });
}

function handleDisconnectPeer(buttonId, peerId, peerName) {
    const buttonDisconnect = document.getElementById(buttonId);
    if (!buttonDisconnect) return;
    buttonDisconnect.addEventListener('click', () => {
        Swal.fire({
            allowOutsideClick: false,
            allowEscapeKey: false,
            showDenyButton: true,
            position: 'top',
            title: 'Disconnect',
            text: `Do you want to disconnect ${peerName} ?`,
            confirmButtonText: `Yes`,
            denyButtonText: `No`,
            showClass: { popup: 'animate__animated animate__fadeInDown' },
            hideClass: { popup: 'animate__animated animate__fadeOutUp' },
        }).then((result) => {
            if (result.isConfirmed) {
                // The server can't reach an absent viewer
                absentViewers.has(peerId)
                    ? sendToViewersDataChannel('disconnect', {}, peerId)
                    : socket.emit('disconnectViewer', broadcastID, peerId);
            }
        });
    });
}

function delViewer(id, username) {
    delete connectedViewers[id];
    console.log('ConnectedViewers', {
        disconnected: username,
        connectedViewers: connectedViewers,
    });
    const card = document.getElementById(id);
    if (card) viewersTable.removeChild(card);
    if (!thereIsPeerConnections() && viewersFormOpen) toggleViewersForm();
}

function muteALLViewers() {
    if (!thereIsPeerConnections()) return;
    Swal.fire({
        allowOutsideClick: false,
        allowEscapeKey: false,
        showDenyButton: true,
        position: 'top',
        imageUrl: dark ? images.mute : images.muteLight,
        title: 'Mute all viewers',
        text: 'Do you want to mute all viewers microphone?',
        confirmButtonText: `Yes`,
        denyButtonText: `No`,
        showClass: { popup: 'animate__animated animate__fadeInDown' },
        hideClass: { popup: 'animate__animated animate__fadeOutUp' },
    }).then((result) => {
        if (result.isConfirmed) {
            sendToViewersDataChannel('mute');
        }
    });
}

function hideALLViewers() {
    if (!thereIsPeerConnections()) return;
    Swal.fire({
        allowOutsideClick: false,
        allowEscapeKey: false,
        showDenyButton: true,
        position: 'top',
        imageUrl: dark ? images.hide : images.hideLight,
        title: 'Hide all viewers',
        text: 'Do you want to hide all viewers camera?',
        confirmButtonText: `Yes`,
        denyButtonText: `No`,
        showClass: { popup: 'animate__animated animate__fadeInDown' },
        hideClass: { popup: 'animate__animated animate__fadeOutUp' },
    }).then((result) => {
        if (result.isConfirmed) {
            sendToViewersDataChannel('hide');
        }
    });
}

function disconnectALLViewers(confirmation = true) {
    if (!thereIsPeerConnections()) return;
    if (!confirmation) {
        return sendToViewersDataChannel('disconnect');
    }
    Swal.fire({
        allowOutsideClick: false,
        allowEscapeKey: false,
        showDenyButton: true,
        position: 'top',
        title: 'Disconnect all viewers',
        text: 'Do you want to disconnect all viewers?',
        confirmButtonText: `Yes`,
        denyButtonText: `No`,
        showClass: { popup: 'animate__animated animate__fadeInDown' },
        hideClass: { popup: 'animate__animated animate__fadeOutUp' },
    }).then((result) => {
        if (result.isConfirmed) {
            sendToViewersDataChannel('disconnect');
        }
    });
}

// =====================================================
// Handle picture in picture
// =====================================================

togglePIP.addEventListener('click', handleVideoPIP);

handleVideoPIPonExit();

function handleVideoPIP() {
    if (!video.srcObject) {
        popupMessage('toast', 'Picture-in-Picture', 'There is no video for PIP', 'top');
    } else {
        togglePictureInPicture(video);
    }
}

// =====================================================
// Handle full screen mode
// =====================================================

fullScreenOn.addEventListener('click', toggleFullScreenDoc);
fullScreenOff.addEventListener('click', toggleFullScreenDoc);

function toggleFullScreenDoc() {
    const isDocFullScreen = isFullScreen();
    isDocFullScreen ? goOutFullscreen() : goInFullscreen(document.documentElement);
    elementDisplay(fullScreenOn, isDocFullScreen);
    elementDisplay(fullScreenOff, !isDocFullScreen);
}

// =====================================================
// Handle leave room
// =====================================================

goHome.addEventListener('click', goToHomePage);

function goToHomePage() {
    stopSessionTime();
    disconnectALLViewers(false);
    openURL('/');
}

// =====================================================
// Handle media stream
// =====================================================

videoQualitySelect.onchange = applyVideoConstraints;
videoFpsSelect.onchange = applyVideoConstraints;

function applyVideoConstraints() {
    const videoConstraints = getVideoConstraints();
    const track = cameraEffects?.cameraTrack || broadcastStream?.getVideoTracks()[0];
    // Quality/fps are camera settings; a streamed file keeps its own resolution
    if (!track || isFileVideoShared()) return Promise.resolve();
    return track
        .applyConstraints(videoConstraints)
        .then(() => {
            logStreamSettingsInfo(broadcastStream);
            localStorage.videoQualitySelectedIndex = videoQualitySelect.selectedIndex;
            localStorage.videoFpsSelectedIndex = videoFpsSelect.selectedIndex;
        })
        .catch((error) => {
            console.error('setVideoQuality Error', error.name, error.message);
            videoQualitySelect.selectedIndex = localStorage.videoQualitySelectedIndex;
            videoFpsSelect.selectedIndex = localStorage.videoFpsSelectedIndex;
            popupMessage(
                'warning',
                'Video quality/fps',
                "Your device doesn't support the selected video quality and fps, please select the another one."
            );
        });
}

function getVideoQualityMap() {
    return {
        default: { width: { ideal: 1280 }, height: { ideal: 720 } },
        qvga: { width: { exact: 320 }, height: { exact: 240 } },
        vga: { width: { exact: 640 }, height: { exact: 480 } },
        hd: { width: { exact: 1280 }, height: { exact: 720 } },
        fhd: { width: { exact: 1920 }, height: { exact: 1080 } },
        '2k': { width: { exact: 2560 }, height: { exact: 1440 } },
        '4k': { width: { exact: 3840 }, height: { exact: 2160 } },
        '6k': { width: { exact: 6144 }, height: { exact: 3456 } },
        '8k': { width: { exact: 7680 }, height: { exact: 4320 } },
    };
}

// Offer only the video qualities the camera supports: all of them without a camera (screen share)
// or when the browser can't tell
function limitVideoQualityToCamera(cameraTrack) {
    const { width, height } = cameraTrack?.getCapabilities?.() || {};
    // Width and height can be swapped on mobile: compare the long and the short side
    const maxSides = [width?.max || Infinity, height?.max || Infinity];
    const maxLong = Math.max(...maxSides);
    const maxShort = Math.min(...maxSides);
    const qualityMap = getVideoQualityMap();

    for (const option of videoQualitySelect.options) {
        const { width, height } = qualityMap[option.value];
        const sides = [width.exact, height.exact];
        const unsupported =
            option.value !== 'default' && (Math.max(...sides) > maxLong || Math.min(...sides) > maxShort);
        option.hidden = unsupported;
        option.disabled = unsupported; // Safari still lists hidden options
    }

    // Saved with another camera: getStream applies the selected quality right after
    if (videoQualitySelect.options[videoQualitySelect.selectedIndex]?.disabled) {
        videoQualitySelect.selectedIndex = 0;
        localStorage.videoQualitySelectedIndex = 0;
    }
}

function getVideoConstraints() {
    const videoQuality = videoQualitySelect.value;
    const videoFrameRate = videoFpsSelect.value == 'default' ? 30 : parseInt(videoFpsSelect.value, 10);

    const videoConstraints = getVideoQualityMap()[videoQuality] || {};
    videoConstraints.frameRate = { ideal: videoFrameRate };

    return videoConstraints;
}

// =====================================================
// Handle camera, microphone, screen
// =====================================================

audioSelect.onchange = () => {
    localStorage.audioInputDeviceId = audioSelect.value;
    getStream();
};
videoSelect.onchange = () => {
    localStorage.videoInputDeviceId = videoSelect.value;
    getStream();
};

// The select is empty on first load (devices are enumerated after getUserMedia),
// so fall back to the saved device. Chrome ignores `ideal` deviceId on the first
// request, so `exact` is required; getUserMediaWithFallback handles a missing device.
function getDeviceConstraint(select, savedDeviceId) {
    const deviceId = select.value || savedDeviceId;
    return deviceId ? { exact: deviceId } : undefined;
}

function isUsingSavedDevice() {
    return (
        (!audioSelect.value && !!localStorage.audioInputDeviceId) ||
        (!videoSelect.value && !!localStorage.videoInputDeviceId)
    );
}

function getUserMediaWithFallback(constraints) {
    const usingSavedDevice = isUsingSavedDevice();
    return navigator.mediaDevices.getUserMedia(constraints).catch((error) => {
        if (!usingSavedDevice || !['OverconstrainedError', 'NotFoundError'].includes(error.name)) throw error;
        console.warn('Saved media device unavailable, using default devices', error);
        return navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    });
}

let activeInputTracks = {};

function selectStreamDevice(select, track) {
    if (!track) return;
    const options = [...select.options];
    const { deviceId } = track.getSettings ? track.getSettings() : {};
    let index = deviceId ? options.findIndex((option) => option.value === deviceId) : -1;
    if (index === -1) index = options.findIndex((option) => option.text === track.label);
    if (index !== -1) select.selectedIndex = index;
}

const BACKGROUND_PRESETS = [
    'forest',
    'beach',
    'mountains',
    'lake',
    'aurora',
    'abstract',
    'white-room',
    'living-room',
    'bookshelf',
    'lounge',
    'loft',
    'space-office',
    'savanna',
    'autumn',
    'cabin',
    'pier',
    'gradient',
    'mirotalk',
].map((name) => ({
    name: name
        .split('-')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' '),
    src: `../assets/images/backgrounds/${name}.webp`,
}));

function renderBackgroundPresets() {
    backgroundPresets.replaceChildren(
        ...BACKGROUND_PRESETS.map(({ name, src }) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'background-preset';
            button.dataset.src = src;
            button.title = name;
            button.setAttribute('aria-label', `${name} background`);
            button.setAttribute('aria-pressed', 'false');
            const thumbnail = document.createElement('img');
            thumbnail.src = src;
            thumbnail.alt = '';
            thumbnail.loading = 'lazy';
            thumbnail.decoding = 'async';
            button.appendChild(thumbnail);
            button.onclick = () => selectBackgroundPreset(src);
            return button;
        })
    );
}

renderBackgroundPresets();

function markBackgroundPreset(src) {
    backgroundPresets.querySelectorAll('.background-preset').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.src === src));
    });
}

function loadBackgroundImage(src) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Unable to load background image'));
        image.src = src;
    });
}

function saveBackgroundImage(src, presetSrc, image) {
    try {
        if (presetSrc) {
            localStorage.backgroundImage = presetSrc;
        } else if (!src.startsWith('data:')) {
            // Custom upload: store a downscaled copy so it survives the next session
            const scale = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(image.naturalWidth * scale);
            canvas.height = Math.round(image.naturalHeight * scale);
            canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
            localStorage.backgroundImage = canvas.toDataURL('image/jpeg', 0.85);
        }
    } catch (error) {
        console.warn('Unable to save background image', error);
        localStorage.removeItem('backgroundImage');
    }
}

function restoreBackgroundImage() {
    const saved = localStorage.backgroundImage;
    const preset = BACKGROUND_PRESETS.find(({ src }) => src === saved);
    if (!preset && saved?.startsWith('data:image/')) return setBackgroundImage(saved);
    return selectBackgroundPreset((preset || BACKGROUND_PRESETS[0]).src);
}

async function setBackgroundImage(src, presetSrc = null) {
    backgroundEffectsBusy = true;
    updateBackgroundControls();
    try {
        backgroundImage = await loadBackgroundImage(src);
        markBackgroundPreset(presetSrc);
        if (presetSrc) backgroundImageInput.value = '';
        saveBackgroundImage(src, presetSrc, backgroundImage);
        await applyBackgroundEffect();
    } catch (error) {
        if (src === localStorage.backgroundImage) localStorage.removeItem('backgroundImage');
        backgroundEffectsError(error);
    } finally {
        backgroundEffectsBusy = false;
        updateBackgroundControls();
    }
}

function selectBackgroundPreset(src) {
    if (backgroundEffectsBusy) return;
    backgroundEffectSelect.value = 'image';
    return setBackgroundImage(src, src);
}

function updateBackgroundControls() {
    backgroundEffectSelect.disabled =
        backgroundEffectsBusy || screenShareEnabled || isFileVideoShared() || !cameraEffects;
    backgroundImageInput.disabled = backgroundEffectSelect.disabled;
    backgroundImageInput.hidden = backgroundEffectSelect.value !== 'image';
    backgroundPresets.hidden = backgroundImageInput.hidden;
    backgroundPresets.querySelectorAll('.background-preset').forEach((button) => {
        button.disabled = backgroundEffectSelect.disabled;
    });
    backgroundEffectLoading.hidden = !backgroundEffectsBusy;
    backgroundEffectsSection.setAttribute('aria-busy', String(backgroundEffectsBusy));
}

function backgroundEffectsError(error) {
    console.error('Background effects error', error);
    backgroundEffectSelect.value = 'off';
    if (cameraEffects?.session?.ended) {
        // The worker pipeline that fed the broadcast is gone: restart the camera on the main-thread engine
        BackgroundEffectsWorker.disable();
        getStream();
    } else {
        cameraEffects?.setMode('off').catch(() => {});
    }
    updateBackgroundControls();
    popupMessage('warning', 'Background', 'Background effects unavailable. Continuing without effects.');
}

async function applyBackgroundEffect() {
    const effects = cameraEffects;
    if (!effects || screenShareEnabled || isFileVideoShared()) return;
    const mode = backgroundEffectSelect.value;
    updateBackgroundControls();
    // No image loaded yet: restore the saved one or start with the first default background
    if (mode === 'image' && !backgroundImage) return restoreBackgroundImage();
    backgroundEffectsBusy = true;
    updateBackgroundControls();
    try {
        await effects.setMode(mode, backgroundImage);
        if (effects === cameraEffects) localStorage.backgroundEffect = mode;
    } catch (error) {
        if (effects === cameraEffects) backgroundEffectsError(error);
    } finally {
        backgroundEffectsBusy = false;
        updateBackgroundControls();
    }
}

backgroundEffectSelect.onchange = async () => {
    await applyBackgroundEffect();
    // The options are disabled while the effect loads, which drops the keyboard focus
    if (document.activeElement === document.body) backgroundEffectSelect.focus();
};
backgroundImageInput.onchange = async () => {
    const file = backgroundImageInput.files[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
        backgroundImageInput.value = '';
        return popupMessage('warning', 'Background', 'Choose a PNG, JPEG or WebP image smaller than 10 MB.');
    }
    const url = URL.createObjectURL(file);
    try {
        await setBackgroundImage(url);
    } finally {
        URL.revokeObjectURL(url);
    }
};

audioOutputSelect.onchange = () => {
    applyAudioOutput(audioOutputSelect.value);
};

audioOutputTestBtn.onclick = () => {
    applyAudioOutput(audioOutputSelect.value);
    playSound('speaker');
};

// When rejected, the 'broadcasterRejected' handler redirects to the viewer page
function authorizeBroadcaster() {
    return new Promise((resolve) => {
        socket.emit('authorizeBroadcaster', broadcastID, adminToken, broadcasterKey, ({ authorized }) =>
            resolve(authorized === true)
        );
    });
}

async function startBroadcasterSession() {
    if (!(await authorizeBroadcaster())) return;
    await setupBroadcasterSession();
    if (inviteEnabled && !Object.keys(connectedViewers).length) showShareCard();
}

async function setupBroadcasterSession() {
    if (broadcastingMode !== 'sfu') {
        await getStream();
        await getDevices().then(gotDevices);
        return;
    }

    try {
        const registration = await registerSfuBroadcaster();
        if (registration.mediaAllowed === false && registration.sourceType === 'rtmp') {
            isRtmpControlOnly = true;
            configureRtmpModeratorUi();
            if (!sfuDevice) await sfuInitDevice(broadcastID);
            await sfuConsumeExistingViewerProducers();
            return;
        }

        await getStream();
        await getDevices().then(gotDevices);
    } catch (error) {
        console.error('Unable to start broadcaster session', error);
        popupMessage('warning', 'SFU Error', 'Failed to start broadcaster session: ' + error.message);
    }
}

function registerSfuBroadcaster() {
    return new Promise((resolve, reject) => {
        socket.emit('broadcaster', broadcastID, adminToken, broadcasterKey, (response) => {
            if (response?.error) reject(new Error(response.error));
            else resolve(response);
        });
    });
}

function configureRtmpModeratorUi() {
    stopTracks(broadcastStream);
    broadcastStream = null;
    video.srcObject = null;
    video.closest('.container')?.classList.remove('video-loading');
    videoOff.style.visibility = 'hidden';
    const rtmpSourceStatus = document.getElementById('rtmpSourceStatus');
    if (rtmpSourceStatus) rtmpSourceStatus.hidden = false;

    for (const element of [
        disableAudio,
        enableAudio,
        videoBtn,
        screenShareStart,
        screenShareStop,
        fileShareStart,
        fileShareStop,
        fileShareControls,
        recordingStart,
        recordingStop,
        togglePIP,
        settingsBtn,
    ]) {
        elementDisplay(element, false);
    }

    settingsForm.classList.remove('panel-open');
    settingsFormOpen = false;
    syncSettingsVideoPreview();
    const modeText = document.querySelector('#broadcastingModeLabel .mode-text');
    if (modeText) modeText.textContent = 'SFU / RTMP';
}

function getStream() {
    if (isRtmpControlOnly) return Promise.resolve();
    const requestId = ++mediaRequestId;

    try {
        videoOff.style.visibility = 'hidden';
        video.closest('.container')?.classList.add('video-loading');

        videoQualitySelect.selectedIndex = localStorage.videoQualitySelectedIndex
            ? localStorage.videoQualitySelectedIndex
            : 0;
        videoFpsSelect.selectedIndex = localStorage.videoFpsSelectedIndex ? localStorage.videoFpsSelectedIndex : 0;
        videoBtn.style.color = dark ? 'white' : 'black';

        const fileVideo = isFileVideoShared();
        const screenConstraints = { audio: true, video: true };
        const cameraConstraints = {
            audio: { deviceId: getDeviceConstraint(audioSelect, localStorage.audioInputDeviceId) },
            video: fileVideo ? false : { deviceId: getDeviceConstraint(videoSelect, localStorage.videoInputDeviceId) },
        };
        const constraints = screenShareEnabled ? screenConstraints : cameraConstraints;

        cameraEffects?.stop();
        cameraEffects = null;
        updateBackgroundControls();

        if (screenShareEnabled) {
            stopVideoTrack(broadcastStream);

            video.classList.remove('mirror');
            isVideoMirrored = false;
            return navigator.mediaDevices
                .getDisplayMedia(constraints)
                .then((stream) => gotScreenStream(stream, requestId))
                .then(applyVideoConstraints)
                .catch(handleMediaDeviceError);
        }

        if (fileVideo) {
            video.classList.remove('mirror');
            isVideoMirrored = false;
        } else if (isDesktopDevice && !isVideoMirrored) {
            video.className = 'mirror';
            isVideoMirrored = true;
        }

        stopTracks(broadcastStream);

        let media = getUserMediaWithFallback(constraints);
        if (fileShare) {
            // Keep streaming the file even without a microphone/camera
            media = media.catch((error) => {
                console.warn('Microphone/camera unavailable, streaming the file only', error);
                return new MediaStream();
            });
        }
        return media
            .then((stream) => gotStream(stream, requestId))
            .then(applyVideoConstraints)
            .catch(handleMediaDeviceError);
    } catch (error) {
        handleMediaDeviceError(error);
    }
}

async function gotStream(stream, requestId) {
    if (requestId !== mediaRequestId) {
        stopTracks(stream);
        return;
    }
    // Keep the microphone mute state across device and source switches
    stream.getAudioTracks().forEach((track) => (track.enabled = micEnabled));
    if (!screenShareEnabled) {
        activeInputTracks = { audio: stream.getAudioTracks()[0], video: stream.getVideoTracks()[0] };
        selectStreamDevice(audioSelect, activeInputTracks.audio);
        selectStreamDevice(videoSelect, activeInputTracks.video);
        if (activeInputTracks.video) limitVideoQualityToCamera(activeInputTracks.video);
    }
    if (backgroundEffectsSupported && !screenShareEnabled && !isFileVideoShared() && hasVideoTrack(stream)) {
        const effects = new BackgroundEffects(backgroundEffectsError);
        cameraEffects = effects;
        try {
            stream = await effects.start(stream);
        } catch (error) {
            effects.stop(false);
            if (effects !== cameraEffects) {
                stopTracks(stream);
                return;
            }
            cameraEffects = null;
            backgroundEffectsError(error);
        }
        if (cameraEffects) {
            if (effects !== cameraEffects) {
                stopTracks(stream);
                return;
            }
            updateBackgroundControls();
            applyBackgroundEffect();
        }
    }
    if (fileShare) stream = composeFileShareStream(stream);
    attachStream(stream);

    if (broadcastingMode === 'sfu') {
        sfuStartBroadcast(stream);
    } else {
        p2pRegisterBroadcaster();
    }
}

function gotScreenStream(stream, requestId) {
    if (requestId !== mediaRequestId) {
        stopTracks(stream);
        return;
    }
    limitVideoQualityToCamera(null);
    const tracksToInclude = [];
    const videoTrack = hasVideoTrack(stream) ? stream.getVideoTracks()[0] : null;
    const audioTabTrack = hasAudioTrack(stream) ? stream.getAudioTracks()[0] : null;
    const audioTrack = hasAudioTrack(broadcastStream) ? broadcastStream.getAudioTracks()[0] : null;
    if (videoTrack) tracksToInclude.push(videoTrack);
    if (audioTabTrack) tracksToInclude.push(audioTabTrack);
    if (audioTrack) tracksToInclude.push(audioTrack);
    const newStream = new MediaStream(tracksToInclude);
    attachStream(newStream);

    if (broadcastingMode === 'sfu') {
        sfuStartBroadcast(newStream);
    } else {
        p2pRegisterBroadcaster();
    }
}

async function sfuStartBroadcast(stream) {
    try {
        await registerSfuBroadcaster();
        if (!sfuDevice) {
            await sfuInitDevice(broadcastID);
        }
        if (!sfuSendTransport) {
            await sfuCreateSendTransport(broadcastID);
        }
        await sfuProduceStream(stream);
    } catch (error) {
        console.error('SFU broadcast error', error);
        popupMessage('warning', 'SFU Error', 'Failed to start SFU broadcast: ' + error.message);
    }
}

function sfuResetState() {
    // Close old transports to stop stale WebRTC traffic.
    // Track ending is fine since getStream() acquires fresh tracks.
    try {
        if (sfuSendTransport) sfuSendTransport.close();
    } catch (e) {}
    try {
        if (sfuRecvTransport) sfuRecvTransport.close();
    } catch (e) {}
    sfuDevice = null;
    sfuSendTransport = null;
    sfuRecvTransport = null;
    sfuRecvTransportPromise = null;
    sfuProducers = new Map();
    sfuConsumers = new Map();
    sfuViewerCount = 0;
    connectedPeers.innerText = 0;
    // Clear viewer cards — they'll be re-added via sfuExistingViewers
    for (const id in connectedViewers) {
        delViewer(id, connectedViewers[id]);
    }
}

function attachStream(stream) {
    broadcastStream = stream;
    video.srcObject = stream;
    video.playsInline = true;
    video.autoplay = true;
    video.muted = true;
    video.volume = 0;
    video.controls = false;
    video.closest('.container')?.classList.remove('video-loading');
    applyAudioOutput(audioOutputSelect.value);
}

// =====================================================
// Handle audio output (speaker) selection
// =====================================================

function supportsAudioOutputSelection() {
    return typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;
}

function setMediaSink(mediaElement, sinkId) {
    if (!mediaElement || typeof mediaElement.setSinkId !== 'function') return;
    mediaElement.setSinkId(sinkId).catch((error) => {
        console.warn('Unable to set audio output device', error);
    });
}

function applyAudioOutput(sinkId) {
    if (!supportsAudioOutputSelection() || !sinkId) return;
    window.selectedAudioOutputId = sinkId;
    localStorage.audioOutputDeviceId = sinkId;
    // Route every connected viewer's audio to the selected speaker.
    // The broadcaster's own preview is muted, so it's intentionally skipped.
    viewersTable.querySelectorAll('video, audio').forEach((viewerMedia) => {
        setMediaSink(viewerMedia, sinkId);
    });
    setMediaSink(fileShare?.monitor, sinkId);
}

function handleMediaDeviceError(error) {
    console.error('Error', error);
    if (screenShareEnabled) {
        toggleScreen();
    } else if (fileShare) {
        stopFileShare();
        popupMessage('warning', 'File stream', 'Unable to stream this file. Switched back to the camera.');
    } else {
        handleMediaStreamError(error);
    }
}

function getDevices() {
    return navigator.mediaDevices.enumerateDevices();
}

function gotDevices(deviceInfos) {
    window.deviceInfos = deviceInfos;

    if (!supportsAudioOutputSelection() && audioOutputSection) {
        audioOutputSection.style.display = 'none';
    }

    for (const deviceInfo of deviceInfos) {
        if (deviceInfo.kind === 'audiooutput') {
            const option = document.createElement('option');
            option.value = deviceInfo.deviceId;
            option.text = deviceInfo.label || `Speaker ${audioOutputSelect.length + 1}`;
            audioOutputSelect.appendChild(option);
            continue;
        }
        if (deviceInfo.deviceId !== 'default') {
            const option = document.createElement('option');
            option.value = deviceInfo.deviceId;
            if (deviceInfo.kind === 'audioinput') {
                option.text = deviceInfo.label || `Microphone ${audioSelect.length + 1}`;
                audioSelect.appendChild(option);
            } else if (deviceInfo.kind === 'videoinput') {
                option.text = deviceInfo.label || `Camera ${videoSelect.length + 1}`;
                videoSelect.appendChild(option);
            }
        }
    }

    selectStreamDevice(audioSelect, activeInputTracks.audio);
    selectStreamDevice(videoSelect, activeInputTracks.video);

    if (supportsAudioOutputSelection() && localStorage.audioOutputDeviceId) {
        const savedId = localStorage.audioOutputDeviceId;
        const hasSaved = [...audioOutputSelect.options].some((option) => option.value === savedId);
        if (hasSaved) {
            audioOutputSelect.value = savedId;
            applyAudioOutput(savedId);
        }
    }
}

// =====================================================
// Handle window exit
// =====================================================

// iOS Safari has no beforeunload, and a closed page would look like a lost connection
window.addEventListener('pagehide', (event) => {
    if (!event.persisted) socket.close();
});

window.onbeforeunload = () => {
    saveRecording();
    cameraEffects?.stop();
    if (fileShare) releaseFileShare(fileShare);
    stopTracks(broadcastStream);
    socket.close();
    if (broadcastingMode === 'sfu') {
        // Close SFU resources
        for (const [, producer] of sfuProducers) {
            producer.close();
        }
        sfuProducers.clear();
        for (const [, consumer] of sfuConsumers) {
            consumer.close();
        }
        sfuConsumers.clear();
        if (sfuSendTransport) sfuSendTransport.close();
        if (sfuRecvTransport) sfuRecvTransport.close();
    } else if (thereIsPeerConnections()) {
        for (let id in peerConnections) {
            peerConnections[id].close();
        }
    }
    stopSessionTime();
    return undefined;
};
