// Modern ysfXfaty Chat Application with Video Calling
// Socket.io client instance
const socket = io();

// DOM elements
const loginContainer = document.getElementById('login-container');
const chatContainer = document.getElementById('chat-container');
const loginForm = document.getElementById('login-form');
const usernameInput = document.getElementById('username-input');
const messagesContainer = document.getElementById('messages-container');
const messageForm = document.getElementById('message-form');
const messageInput = document.getElementById('message-input');
const usersList = document.getElementById('users-list');
const userCount = document.getElementById('user-count');
const typingIndicator = document.getElementById('typing-indicator');
const connectionStatus = document.getElementById('connection-status');
const logoutBtn = document.getElementById('logout-btn');
const videoCallBtn = document.getElementById('video-call-btn');
const voiceCallBtn = document.getElementById('voice-call-btn');
const videoCallModal = document.getElementById('video-call-modal');
const incomingCallModal = document.getElementById('incoming-call-modal');
const acceptCallBtn = document.getElementById('accept-call-btn');
const declineCallBtn = document.getElementById('decline-call-btn');
const callerName = document.getElementById('caller-name');
const callType = document.getElementById('call-type');
const callTimerText = document.getElementById('call-timer-text');
const localVideo = document.getElementById('local-video');
const remoteVideo = document.getElementById('remote-video');
const endCallBtn = document.getElementById('end-call-btn');
const toggleVideoBtn = document.getElementById('toggle-video-btn');
const toggleAudioBtn = document.getElementById('toggle-audio-btn');
const closeCallBtn = document.getElementById('close-call-btn');
const callStatus = document.getElementById('call-status');

// Application state
let currentUsername = '';
let typingTimeout;
let isTyping = false;
let localStream = null;
let peerConnection = null;
let isVideoEnabled = true;
let isAudioEnabled = true;
let isInCall = false;
let incomingCallData = null;
let callTimer = null;
let callTimeoutTimer = null;

// Local storage keys
const STORAGE_KEYS = {
    USERNAME: 'ysfXfaty_username',
    CHAT_HISTORY: 'ysfXfaty_chat_history',
    USER_PREFERENCES: 'ysfXfaty_user_prefs',
    LAST_SESSION: 'ysfXfaty_last_session'
};

// WebRTC Configuration
const rtcConfig = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' }
    ]
};

// Initialize the application
function init() {
    setupEventListeners();
    setupSocketListeners();
    
    // Initialize video calling features
    initializeVideoCall();
    
    // Load saved data
    loadSavedData();
    
    // Auto-login if username is saved
    autoLogin();
}

// Set up event listeners
function setupEventListeners() {
    loginForm.addEventListener('submit', handleLogin);
    messageForm.addEventListener('submit', handleSendMessage);
    messageInput.addEventListener('input', handleTyping);
    messageInput.addEventListener('keydown', handleKeyDown);
    logoutBtn.addEventListener('click', handleLogout);
    
    if (videoCallBtn) videoCallBtn.addEventListener('click', () => startCall(true));
    if (voiceCallBtn) voiceCallBtn.addEventListener('click', () => startCall(false));
    if (endCallBtn) endCallBtn.addEventListener('click', endCall);
    if (closeCallBtn) closeCallBtn.addEventListener('click', endCall);
    if (toggleVideoBtn) toggleVideoBtn.addEventListener('click', toggleVideo);
    if (toggleAudioBtn) toggleAudioBtn.addEventListener('click', toggleAudio);
    
    // Incoming call buttons
    if (acceptCallBtn) acceptCallBtn.addEventListener('click', acceptIncomingCall);
    if (declineCallBtn) declineCallBtn.addEventListener('click', declineIncomingCall);
    
    // Settings button
    const settingsBtn = document.getElementById('settings-btn');
    if (settingsBtn) settingsBtn.addEventListener('click', showSettingsModal);
}

// Set up Socket.io event listeners
function setupSocketListeners() {
    socket.on('connect', () => {
        updateConnectionStatus(true);
    });

    socket.on('disconnect', () => {
        updateConnectionStatus(false);
    });

    socket.on('user-joined', (username) => {
        displaySystemMessage(`${username} joined the workspace`);
    });

    socket.on('user-left', (username) => {
        displaySystemMessage(`${username} left the workspace`);
    });

    socket.on('users-list', updateUsersList);
    socket.on('users-update', (users) => {
        updateUsersList(users);
        updateUserCount(users.length);
    });

    socket.on('receive-message', (message) => {
        displayMessage(message);
        scrollToBottom();
    });

    socket.on('user-typing', ({ username, isTyping }) => {
        updateTypingIndicator(username, isTyping);
    });
    
    // Chat history event
    socket.on('chat-history', (history) => {
        loadChatHistory(history);
    });
    
    // WebRTC signaling events
    socket.on('call-offer', handleCallOffer);
    socket.on('call-answer', handleCallAnswer);
    socket.on('ice-candidate', handleIceCandidate);
    socket.on('call-ended', handleCallEnded);
    socket.on('call-rejected', handleCallRejected);
}

// Handle login
function handleLogin(e) {
    e.preventDefault();
    const username = usernameInput.value.trim();
    
    if (username.length < 2) {
        alert('Username must be at least 2 characters long');
        return;
    }
    
    currentUsername = username;
    
    // Save username to localStorage
    saveToStorage(STORAGE_KEYS.USERNAME, username);
    saveToStorage(STORAGE_KEYS.LAST_SESSION, {
        username: username,
        timestamp: new Date().toISOString()
    });
    
    socket.emit('join', username);
    
    loginContainer.classList.add('hidden');
    chatContainer.classList.remove('hidden');
    messageInput.focus();
}

// Handle logout
function handleLogout() {
    if (confirm('Are you sure you want to leave the workspace?')) {
        if (isInCall) endCall();
        location.reload();
    }
}

// Handle sending messages
function handleSendMessage(e) {
    e.preventDefault();
    const messageText = messageInput.value.trim();
    
    if (messageText) {
        socket.emit('send-message', { text: messageText });
        messageInput.value = '';
        
        if (isTyping) {
            socket.emit('typing', false);
            isTyping = false;
        }
    }
}

// Handle typing detection
function handleTyping() {
    if (!isTyping) {
        isTyping = true;
        socket.emit('typing', true);
    }
    
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
        if (isTyping) {
            socket.emit('typing', false);
            isTyping = false;
        }
    }, 1000);
}

// Handle key down events
function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSendMessage(e);
    }
}

// Display a message in the chat
function displayMessage(message) {
    const messageElement = document.createElement('div');
    messageElement.className = 'message';
    messageElement.setAttribute('data-message-id', message.id);
    
    const isOwnMessage = message.username === currentUsername;
    if (isOwnMessage) {
        messageElement.classList.add('own');
    }
    
    messageElement.innerHTML = `
        <div class="message-header">
            <span class="message-username">
                ${isOwnMessage ? 'You' : message.username}
            </span>
            <span class="message-time">${message.timestamp}</span>
        </div>
        <div class="message-text">
            ${escapeHtml(message.text)}
        </div>
    `;
    
    messagesContainer.appendChild(messageElement);
    
    // Save message to local storage
    saveChatMessage(message);
}

// Display system messages
function displaySystemMessage(text) {
    const messageElement = document.createElement('div');
    messageElement.style.cssText = `
        text-align: center;
        color: var(--text-muted);
        font-style: italic;
        padding: 0.75rem;
        background: var(--surface-bg);
        border-radius: 8px;
        margin: 0.5rem 0;
        border: 1px solid var(--border-color);
    `;
    messageElement.innerHTML = `
        <i class="fas fa-info-circle" style="margin-right: 0.5rem; color: var(--primary-color);"></i>
        ${text}
    `;
    messagesContainer.appendChild(messageElement);
    scrollToBottom();
}

// Update users list
function updateUsersList(users) {
    usersList.innerHTML = '';
    
    users.forEach(username => {
        const userElement = document.createElement('div');
        userElement.className = 'user-item';
        
        const isCurrentUser = username === currentUsername;
        const displayName = isCurrentUser ? `${username} (You)` : username;
        
        userElement.innerHTML = `
            <div class="user-avatar">${username.charAt(0).toUpperCase()}</div>
            <div class="user-name">${displayName}</div>
        `;
        
        usersList.appendChild(userElement);
    });
}

// Update user count
function updateUserCount(count) {
    if (userCount) {
        userCount.textContent = count.toString();
    }
}

// Update typing indicator
function updateTypingIndicator(username, isTyping) {
    if (isTyping) {
        typingIndicator.innerHTML = `
            <i class="fas fa-comment-dots" style="margin-right: 0.5rem; color: var(--primary-color);"></i>
            <span style="color: var(--text-muted);">${username} is typing...</span>
        `;
        typingIndicator.style.display = 'block';
    } else {
        typingIndicator.style.display = 'none';
        typingIndicator.innerHTML = '';
    }
}

// Update connection status
function updateConnectionStatus(isConnected) {
    const statusText = connectionStatus.querySelector('.status-text');
    
    if (isConnected) {
        connectionStatus.classList.remove('disconnected');
        if (statusText) statusText.textContent = 'Connected';
    } else {
        connectionStatus.classList.add('disconnected');
        if (statusText) statusText.textContent = 'Disconnected';
    }
}

// Video calling functions
async function startCall(withVideo = true) {
    try {
        // Get user media
        localStream = await navigator.mediaDevices.getUserMedia({
            video: withVideo,
            audio: true
        });
        
        if (localVideo) {
            localVideo.srcObject = localStream;
        }
        
        isVideoEnabled = withVideo;
        isAudioEnabled = true;
        isInCall = true;
        
        if (videoCallModal) {
            videoCallModal.classList.remove('hidden');
        }
        
        if (callStatus) {
            callStatus.textContent = 'Starting call...';
        }
        
        // Create peer connection
        peerConnection = new RTCPeerConnection(rtcConfig);
        
        // Add local stream to peer connection
        localStream.getTracks().forEach(track => {
            peerConnection.addTrack(track, localStream);
        });
        
        // Handle remote stream
        peerConnection.ontrack = (event) => {
            console.log('Received remote stream');
            if (remoteVideo && event.streams[0]) {
                remoteVideo.srcObject = event.streams[0];
                if (callStatus) {
                    callStatus.textContent = 'Connected';
                }
            }
        };
        
        // Handle ICE candidates
        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                console.log('Sending ICE candidate');
                socket.emit('ice-candidate', { candidate: event.candidate });
            }
        };
        
        // Handle connection state changes
        peerConnection.onconnectionstatechange = () => {
            console.log('Connection state:', peerConnection.connectionState);
            if (callStatus) {
                switch (peerConnection.connectionState) {
                    case 'connecting':
                        callStatus.textContent = 'Connecting...';
                        break;
                    case 'connected':
                        callStatus.textContent = 'Connected';
                        break;
                    case 'disconnected':
                    case 'failed':
                    case 'closed':
                        callStatus.textContent = 'Connection lost';
                        break;
                }
            }
        };
        
        // Create and send offer
        const offer = await peerConnection.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: withVideo
        });
        
        await peerConnection.setLocalDescription(offer);
        
        console.log('Sending call offer');
        socket.emit('call-offer', { offer: offer });
        
        updateCallButtons();
        
    } catch (error) {
        console.error('Error starting call:', error);
        alert('Failed to start call. Please check your camera and microphone permissions.');
        endCall();
    }
}

// Handle incoming call offer
async function handleCallOffer(data) {
    try {
        console.log('Received call offer from:', data.from);
        
        if (isInCall) {
            console.log('Already in a call, rejecting');
            socket.emit('call-rejected');
            return;
        }
        
        // Store incoming call data
        incomingCallData = data;
        
        // Show incoming call screen
        showIncomingCallScreen(data.from, data.offer.sdp.includes('m=video'));
        
    } catch (error) {
        console.error('Error handling call offer:', error);
        socket.emit('call-rejected');
    }
}

// Show incoming call screen
function showIncomingCallScreen(callerUsername, isVideoCall) {
    if (callerName) {
        callerName.textContent = callerUsername;
    }
    
    if (callType) {
        callType.textContent = isVideoCall ? 'Incoming video call' : 'Incoming voice call';
    }
    
    if (incomingCallModal) {
        incomingCallModal.classList.remove('hidden');
    }
    
    // Start call timer
    startCallTimer();
    
    // Auto-reject after 30 seconds
    callTimeoutTimer = setTimeout(() => {
        declineIncomingCall();
    }, 30000);
    
    // Play incoming call sound
    playIncomingCallSound();
}

// Start call timer
function startCallTimer() {
    let seconds = 0;
    callTimer = setInterval(() => {
        seconds++;
        if (callTimerText) {
            callTimerText.textContent = `Incoming call... ${seconds}s`;
        }
    }, 1000);
}

// Stop call timer
function stopCallTimer() {
    if (callTimer) {
        clearInterval(callTimer);
        callTimer = null;
    }
    
    if (callTimeoutTimer) {
        clearTimeout(callTimeoutTimer);
        callTimeoutTimer = null;
    }
}

// Accept incoming call
async function acceptIncomingCall() {
    try {
        if (!incomingCallData) {
            console.error('No incoming call data');
            return;
        }
        
        // Hide incoming call screen
        hideIncomingCallScreen();
        
        const data = incomingCallData;
        incomingCallData = null;
        
        // Get user media
        const hasVideo = data.offer.sdp.includes('m=video');
        localStream = await navigator.mediaDevices.getUserMedia({
            video: hasVideo,
            audio: true
        });
        
        if (localVideo) {
            localVideo.srcObject = localStream;
        }
        
        isVideoEnabled = hasVideo;
        isAudioEnabled = true;
        isInCall = true;
        
        if (videoCallModal) {
            videoCallModal.classList.remove('hidden');
        }
        
        if (callStatus) {
            callStatus.textContent = 'Connecting...';
        }
        
        // Create peer connection
        peerConnection = new RTCPeerConnection(rtcConfig);
        
        // Add local stream
        localStream.getTracks().forEach(track => {
            peerConnection.addTrack(track, localStream);
        });
        
        // Handle remote stream
        peerConnection.ontrack = (event) => {
            console.log('Received remote stream');
            if (remoteVideo && event.streams[0]) {
                remoteVideo.srcObject = event.streams[0];
                if (callStatus) {
                    callStatus.textContent = 'Connected';
                }
            }
        };
        
        // Handle ICE candidates
        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                console.log('Sending ICE candidate');
                socket.emit('ice-candidate', { candidate: event.candidate });
            }
        };
        
        // Handle connection state changes
        peerConnection.onconnectionstatechange = () => {
            console.log('Connection state:', peerConnection.connectionState);
            if (callStatus) {
                switch (peerConnection.connectionState) {
                    case 'connecting':
                        callStatus.textContent = 'Connecting...';
                        break;
                    case 'connected':
                        callStatus.textContent = 'Connected';
                        break;
                    case 'disconnected':
                    case 'failed':
                    case 'closed':
                        callStatus.textContent = 'Connection lost';
                        break;
                }
            }
        };
        
        // Set remote description and create answer
        await peerConnection.setRemoteDescription(new RTCSessionDescription(data.offer));
        
        // Process any queued ICE candidates
        if (window.queuedCandidates) {
            for (const candidate of window.queuedCandidates) {
                try {
                    await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
                    console.log('Added queued ICE candidate');
                } catch (error) {
                    console.error('Error adding queued ICE candidate:', error);
                }
            }
            window.queuedCandidates = [];
        }
        
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        
        console.log('Sending call answer');
        socket.emit('call-answer', { answer: answer });
        
        updateCallButtons();
        
    } catch (error) {
        console.error('Error accepting call:', error);
        alert('Failed to accept call.');
        hideIncomingCallScreen();
    }
}

// Decline incoming call
function declineIncomingCall() {
    console.log('Declining incoming call');
    
    hideIncomingCallScreen();
    
    if (incomingCallData) {
        socket.emit('call-rejected');
        incomingCallData = null;
    }
}

// Hide incoming call screen
function hideIncomingCallScreen() {
    if (incomingCallModal) {
        incomingCallModal.classList.add('hidden');
    }
    
    stopCallTimer();
    stopIncomingCallSound();
}

// Play incoming call sound
function playIncomingCallSound() {
    // Create a ringtone-like sound
    try {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        
        function playRing() {
            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();
            
            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);
            
            oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
            oscillator.frequency.setValueAtTime(1000, audioContext.currentTime + 0.5);
            oscillator.frequency.setValueAtTime(800, audioContext.currentTime + 1);
            
            gainNode.gain.setValueAtTime(0, audioContext.currentTime);
            gainNode.gain.linearRampToValueAtTime(0.1, audioContext.currentTime + 0.1);
            gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 1.5);
            
            oscillator.start(audioContext.currentTime);
            oscillator.stop(audioContext.currentTime + 1.5);
        }
        
        // Play ringtone every 3 seconds
        window.ringtoneInterval = setInterval(playRing, 3000);
        playRing(); // Play immediately
        
    } catch (error) {
        console.log('Audio not supported');
    }
}

// Stop incoming call sound
function stopIncomingCallSound() {
    if (window.ringtoneInterval) {
        clearInterval(window.ringtoneInterval);
        window.ringtoneInterval = null;
    }
}

// Handle call answer
async function handleCallAnswer(data) {
    try {
        console.log('Received call answer from:', data.from);
        
        if (peerConnection && peerConnection.signalingState === 'have-local-offer') {
            await peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer));
            console.log('Call answer processed successfully');
            
            // Process any queued ICE candidates
            if (window.queuedCandidates) {
                for (const candidate of window.queuedCandidates) {
                    try {
                        await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
                        console.log('Added queued ICE candidate');
                    } catch (error) {
                        console.error('Error adding queued ICE candidate:', error);
                    }
                }
                window.queuedCandidates = [];
            }
            
            if (callStatus) {
                callStatus.textContent = 'Connected';
            }
        }
    } catch (error) {
        console.error('Error handling call answer:', error);
    }
}

// Handle ICE candidate
async function handleIceCandidate(data) {
    try {
        console.log('Received ICE candidate from:', data.from);
        
        if (peerConnection && peerConnection.remoteDescription) {
            await peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
            console.log('ICE candidate added successfully');
        } else {
            console.log('Queuing ICE candidate for later');
            // Queue the candidate for later if remote description is not set yet
            if (!window.queuedCandidates) {
                window.queuedCandidates = [];
            }
            window.queuedCandidates.push(data.candidate);
        }
    } catch (error) {
        console.error('Error handling ICE candidate:', error);
    }
}

// Handle call ended
function handleCallEnded(data) {
    console.log('Call ended by:', data.from);
    endCall();
    alert('Call ended by ' + data.from);
}

// Handle call rejected
function handleCallRejected(data) {
    console.log('Call rejected by:', data.from);
    endCall();
    alert('Call was rejected');
}

function endCall() {
    console.log('Ending call');
    
    // Hide incoming call screen if it's showing
    hideIncomingCallScreen();
    
    // Stop all media tracks
    if (localStream) {
        localStream.getTracks().forEach(track => {
            track.stop();
            console.log('Stopped track:', track.kind);
        });
        localStream = null;
    }
    
    // Close peer connection
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
        console.log('Peer connection closed');
    }
    
    // Clear video elements
    if (localVideo) {
        localVideo.srcObject = null;
    }
    if (remoteVideo) {
        remoteVideo.srcObject = null;
    }
    
    // Hide call modal
    if (videoCallModal) {
        videoCallModal.classList.add('hidden');
    }
    
    // Reset call state
    isInCall = false;
    isVideoEnabled = true;
    isAudioEnabled = true;
    incomingCallData = null;
    
    // Clear queued candidates
    if (window.queuedCandidates) {
        window.queuedCandidates = [];
    }
    
    // Notify other users that call ended
    if (socket.connected) {
        socket.emit('end-call');
    }
    
    console.log('Call ended successfully');
}

function toggleVideo() {
    if (localStream) {
        const videoTrack = localStream.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.enabled = !videoTrack.enabled;
            isVideoEnabled = videoTrack.enabled;
            updateCallButtons();
        }
    }
}

function toggleAudio() {
    if (localStream) {
        const audioTrack = localStream.getAudioTracks()[0];
        if (audioTrack) {
            audioTrack.enabled = !audioTrack.enabled;
            isAudioEnabled = audioTrack.enabled;
            updateCallButtons();
        }
    }
}

function updateCallButtons() {
    if (toggleVideoBtn) {
        toggleVideoBtn.style.background = isVideoEnabled ? 'var(--success-color)' : 'var(--error-color)';
        toggleVideoBtn.innerHTML = `<i class="fas fa-video${isVideoEnabled ? '' : '-slash'}"></i>`;
    }
    
    if (toggleAudioBtn) {
        toggleAudioBtn.style.background = isAudioEnabled ? 'var(--accent-color)' : 'var(--error-color)';
        toggleAudioBtn.innerHTML = `<i class="fas fa-microphone${isAudioEnabled ? '' : '-slash'}"></i>`;
    }
}

// Add some debugging and user feedback
function showCallNotification(message, type = 'info') {
    console.log('Call notification:', message);
    
    // You can enhance this with a proper notification system
    if (callStatus) {
        callStatus.textContent = message;
    }
    
    // Also show in browser console for debugging
    const timestamp = new Date().toLocaleTimeString();
    console.log(`[${timestamp}] Call: ${message}`);
}

// Check if WebRTC is supported
function checkWebRTCSupport() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert('Your browser does not support video calling. Please use a modern browser like Chrome, Firefox, or Safari.');
        return false;
    }
    
    if (!window.RTCPeerConnection) {
        alert('Your browser does not support WebRTC. Please update your browser.');
        return false;
    }
    
    return true;
}

// Initialize WebRTC support check
function initializeVideoCall() {
    if (!checkWebRTCSupport()) {
        // Disable video call buttons if not supported
        if (videoCallBtn) videoCallBtn.disabled = true;
        if (voiceCallBtn) voiceCallBtn.disabled = true;
        return false;
    }
    return true;
}

// Utility functions
function scrollToBottom() {
    setTimeout(() => {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }, 100);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', init);

// Auto-focus username input
window.addEventListener('load', () => {
    if (usernameInput) {
        usernameInput.focus();
    }
});

// Save data before page unload
window.addEventListener('beforeunload', () => {
    if (currentUsername) {
        saveToStorage(STORAGE_KEYS.LAST_SESSION, {
            username: currentUsername,
            timestamp: new Date().toISOString(),
            leftAt: new Date().toISOString()
        });
    }
});

// ===== DATA PERSISTENCE FUNCTIONS =====

// Save data to localStorage
function saveToStorage(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify(data));
    } catch (error) {
        console.error('Error saving to localStorage:', error);
    }
}

// Load data from localStorage
function loadFromStorage(key, defaultValue = null) {
    try {
        const data = localStorage.getItem(key);
        return data ? JSON.parse(data) : defaultValue;
    } catch (error) {
        console.error('Error loading from localStorage:', error);
        return defaultValue;
    }
}

// Save chat message to local storage
function saveChatMessage(message) {
    const chatHistory = loadFromStorage(STORAGE_KEYS.CHAT_HISTORY, []);
    
    // Avoid duplicates
    const existingIndex = chatHistory.findIndex(msg => msg.id === message.id);
    if (existingIndex === -1) {
        chatHistory.push(message);
        
        // Keep only last 200 messages locally
        if (chatHistory.length > 200) {
            chatHistory.shift();
        }
        
        saveToStorage(STORAGE_KEYS.CHAT_HISTORY, chatHistory);
    }
}

// Load chat history from server and merge with local
function loadChatHistory(serverHistory) {
    console.log('Loading chat history from server');
    
    // Clear existing messages
    messagesContainer.innerHTML = '';
    
    // Load local history first
    const localHistory = loadFromStorage(STORAGE_KEYS.CHAT_HISTORY, []);
    
    // Merge server and local history, avoiding duplicates
    const allMessages = [...localHistory];
    
    serverHistory.forEach(serverMsg => {
        if (!allMessages.find(msg => msg.id === serverMsg.id)) {
            allMessages.push(serverMsg);
        }
    });
    
    // Sort by timestamp
    allMessages.sort((a, b) => {
        const timeA = new Date(a.fullTimestamp || a.timestamp);
        const timeB = new Date(b.fullTimestamp || b.timestamp);
        return timeA - timeB;
    });
    
    // Display all messages
    allMessages.forEach(message => {
        displayMessageFromHistory(message);
    });
    
    // Update local storage with merged history
    saveToStorage(STORAGE_KEYS.CHAT_HISTORY, allMessages.slice(-200));
    
    scrollToBottom();
}

// Display message from history (without saving again)
function displayMessageFromHistory(message) {
    const messageElement = document.createElement('div');
    messageElement.className = 'message';
    messageElement.setAttribute('data-message-id', message.id);
    
    const isOwnMessage = message.username === currentUsername;
    if (isOwnMessage) {
        messageElement.classList.add('own');
    }
    
    messageElement.innerHTML = `
        <div class="message-header">
            <span class="message-username">
                ${isOwnMessage ? 'You' : message.username}
            </span>
            <span class="message-time">${message.timestamp}</span>
        </div>
        <div class="message-text">
            ${escapeHtml(message.text)}
        </div>
    `;
    
    messagesContainer.appendChild(messageElement);
}

// Load saved data on app initialization
function loadSavedData() {
    console.log('Loading saved data...');
    
    // Load user preferences
    const preferences = loadFromStorage(STORAGE_KEYS.USER_PREFERENCES, {});
    
    // Apply any saved preferences (theme, settings, etc.)
    if (preferences.theme) {
        document.body.setAttribute('data-theme', preferences.theme);
    }
}

// Auto-login if user was previously logged in
function autoLogin() {
    const savedUsername = loadFromStorage(STORAGE_KEYS.USERNAME);
    const lastSession = loadFromStorage(STORAGE_KEYS.LAST_SESSION);
    
    if (savedUsername && lastSession) {
        const sessionTime = new Date(lastSession.timestamp);
        const now = new Date();
        const timeDiff = (now - sessionTime) / (1000 * 60 * 60); // hours
        
        // Auto-login if last session was within 24 hours
        if (timeDiff < 24) {
            console.log('Auto-login with saved username:', savedUsername);
            usernameInput.value = savedUsername;
            
            // Show welcome back message
            setTimeout(() => {
                if (confirm(`Welcome back, ${savedUsername}! Continue with your previous session?`)) {
                    handleLogin({ preventDefault: () => {} });
                }
            }, 500);
        }
    }
}

// Clear all saved data (logout completely)
function clearAllData() {
    Object.values(STORAGE_KEYS).forEach(key => {
        localStorage.removeItem(key);
    });
    console.log('All saved data cleared');
}

// Export chat history
function exportChatHistory() {
    const chatHistory = loadFromStorage(STORAGE_KEYS.CHAT_HISTORY, []);
    const dataStr = JSON.stringify(chatHistory, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    
    const link = document.createElement('a');
    link.href = URL.createObjectURL(dataBlob);
    link.download = `ysfXfaty_chat_history_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
}

// Add keyboard shortcut for export (Ctrl+E)
document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'e') {
        e.preventDefault();
        exportChatHistory();
    }
    
    // Clear data shortcut (Ctrl+Shift+Delete)
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'Delete') {
        e.preventDefault();
        if (confirm('Are you sure you want to clear all saved data? This cannot be undone.')) {
            clearAllData();
            location.reload();
        }
    }
    
    // Close modals with Escape
    if (e.key === 'Escape') {
        const settingsModal = document.getElementById('settings-modal');
        if (settingsModal && !settingsModal.classList.contains('hidden')) {
            hideSettingsModal();
        }
    }
});

// Settings modal functions
function showSettingsModal() {
    const settingsModal = document.getElementById('settings-modal');
    const currentUserDisplay = document.getElementById('current-user-display');
    const messagesCount = document.getElementById('messages-count');
    const closeSettingsBtn = document.getElementById('close-settings-btn');
    
    if (settingsModal) {
        settingsModal.classList.remove('hidden');
        
        // Update current user
        if (currentUserDisplay) {
            currentUserDisplay.textContent = currentUsername || 'Not logged in';
        }
        
        // Update messages count
        if (messagesCount) {
            const chatHistory = loadFromStorage(STORAGE_KEYS.CHAT_HISTORY, []);
            messagesCount.textContent = chatHistory.length.toString();
        }
        
        // Add close button event
        if (closeSettingsBtn) {
            closeSettingsBtn.onclick = hideSettingsModal;
        }
    }
}

function hideSettingsModal() {
    const settingsModal = document.getElementById('settings-modal');
    if (settingsModal) {
        settingsModal.classList.add('hidden');
    }
}

// Handle login
function handleLogin(e) {
    e.preventDefault();
    const username = usernameInput.value.trim();
    
    if (username.length < 2) {
        alert('Username must be at least 2 characters long');
        return;
    }
    
    if (username.length > 20) {
        alert('Username must be less than 20 characters');
        return;
    }
    
    currentUsername = username;
    socket.emit('join', username);
    
    // Switch to chat interface
    loginContainer.classList.add('hidden');
    chatContainer.classList.remove('hidden');
    
    // Focus on message input
    messageInput.focus();
}

// Handle logout
function handleLogout() {
    if (confirm('Are you sure you want to leave the chat?')) {
        location.reload();
    }
}

// Handle sending messages
function handleSendMessage(e) {
    e.preventDefault();
    const messageText = messageInput.value.trim();
    
    if (messageText) {
        socket.emit('send-message', { text: messageText });
        messageInput.value = '';
        
        // Stop typing indicator
        if (isTyping) {
            socket.emit('typing', false);
            isTyping = false;
        }
    }
}

// Handle typing detection
function handleTyping() {
    if (!isTyping) {
        isTyping = true;
        socket.emit('typing', true);
    }
    
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
        if (isTyping) {
            socket.emit('typing', false);
            isTyping = false;
        }
    }, 1000);
}

// Handle key down events
function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSendMessage(e);
    }
}

// Display a message in the chat
function displayMessage(message) {
    const messageElement = document.createElement('div');
    messageElement.className = 'message';
    
    const isOwnMessage = message.username === currentUsername;
    
    messageElement.innerHTML = `
        <div class="message-header">
            <span class="message-username" style="color: ${isOwnMessage ? '#96ceb4' : '#ff6b6b'}">
                ${isOwnMessage ? 'You' : message.username}
            </span>
            <span class="message-time">${message.timestamp}</span>
        </div>
        <div class="message-text" style="background: ${isOwnMessage ? 'linear-gradient(135deg, #e8f5e8 0%, #d4edda 100%)' : 'rgba(255, 255, 255, 0.9)'}; border-color: ${isOwnMessage ? '#96ceb4' : 'rgba(255, 107, 107, 0.2)'}">
            ${escapeHtml(message.text)}
        </div>
    `;
    
    messagesContainer.appendChild(messageElement);
    
    // Add staggered animation delay for multiple messages
    setTimeout(() => {
        messageElement.style.animationDelay = '0s';
    }, 50);
}

// Display system messages
function displaySystemMessage(text) {
    const messageElement = document.createElement('div');
    messageElement.className = 'system-message';
    messageElement.textContent = text;
    messagesContainer.appendChild(messageElement);
    scrollToBottom();
}

// Update users list
function updateUsersList(users) {
    usersList.innerHTML = '';
    
    users.forEach(username => {
        const userElement = document.createElement('div');
        userElement.className = 'user-item';
        
        const isCurrentUser = username === currentUsername;
        const displayName = isCurrentUser ? `${username} (You)` : username;
        
        userElement.innerHTML = `
            <div class="user-avatar">${username.charAt(0).toUpperCase()}</div>
            <div class="user-name" style="color: ${isCurrentUser ? '#96ceb4' : '#495057'}">
                ${displayName}
            </div>
        `;
        
        usersList.appendChild(userElement);
    });
}

// Update user count
function updateUserCount(count) {
    userCount.textContent = `${count} user${count !== 1 ? 's' : ''} online`;
}

// Update typing indicator
function updateTypingIndicator(username, isTyping) {
    if (isTyping) {
        typingIndicator.innerHTML = `
            <div class="typing-text">
                <i class="fas fa-comment-dots"></i>
                ${username} is typing
            </div>
        `;
        typingIndicator.style.animation = 'fadeInScale 0.3s ease-out';
    } else {
        typingIndicator.style.animation = 'fadeOut 0.3s ease-out';
        setTimeout(() => {
            typingIndicator.innerHTML = '';
        }, 300);
    }
}

// Update connection status
function updateConnectionStatus(isConnected) {
    const statusIcon = connectionStatus.querySelector('i');
    const statusText = connectionStatus.querySelector('span');
    
    if (isConnected) {
        connectionStatus.classList.remove('disconnected');
        statusIcon.className = 'fas fa-wifi';
        statusText.textContent = 'Connected';
    } else {
        connectionStatus.classList.add('disconnected');
        statusIcon.className = 'fas fa-wifi-slash';
        statusText.textContent = 'Disconnected';
    }
}

// Scroll to bottom of messages
function scrollToBottom() {
    setTimeout(() => {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }, 100);
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Play notification sound
function playNotificationSound() {
    // Create a simple notification sound using Web Audio API
    try {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
        oscillator.frequency.setValueAtTime(600, audioContext.currentTime + 0.1);
        
        gainNode.gain.setValueAtTime(0, audioContext.currentTime);
        gainNode.gain.linearRampToValueAtTime(0.1, audioContext.currentTime + 0.01);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.2);
        
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.2);
    } catch (error) {
        console.log('Audio notification not supported');
    }
}

// Format timestamp
function formatTime(date) {
    return date.toLocaleTimeString([], { 
        hour: '2-digit', 
        minute: '2-digit' 
    });
}

// Handle window visibility change
document.addEventListener('visibilitychange', () => {
    if (!document.hidden && messageInput) {
        messageInput.focus();
    }
});

// Handle window beforeunload
window.addEventListener('beforeunload', () => {
    socket.disconnect();
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    // Focus message input with Ctrl/Cmd + /
    if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        if (!loginContainer.classList.contains('hidden')) {
            usernameInput.focus();
        } else {
            messageInput.focus();
        }
    }
    
    // Logout with Escape key (only in chat)
    if (e.key === 'Escape' && loginContainer.classList.contains('hidden')) {
        handleLogout();
    }
});

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', init);

// Auto-focus username input
window.addEventListener('load', () => {
    if (usernameInput) {
        usernameInput.focus();
    }
});