const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// API endpoint to get chat history
app.get('/api/chat-history', (req, res) => {
  res.json({
    messages: chatHistory,
    timestamp: new Date().toISOString()
  });
});

// API endpoint to get user sessions
app.get('/api/user-sessions', (req, res) => {
  const sessions = Array.from(userSessions.entries()).map(([username, data]) => ({
    username,
    lastSeen: data.lastSeen,
    isOnline: data.socketId !== null
  }));
  
  res.json({
    sessions,
    timestamp: new Date().toISOString()
  });
});

// Store connected users and chat history
const users = new Map();
const chatHistory = [];
const userSessions = new Map();
const MAX_CHAT_HISTORY = 100; // Keep last 100 messages

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('A user connected:', socket.id);

  // Handle user joining
  socket.on('join', (username) => {
    users.set(socket.id, username);
    socket.broadcast.emit('user-joined', username);
    
    // Send current users list to the new user
    const usersList = Array.from(users.values());
    socket.emit('users-list', usersList);
    
    // Send chat history to the new user
    socket.emit('chat-history', chatHistory);
    
    // Broadcast updated users list to all clients
    io.emit('users-update', usersList);
    
    // Store user session
    userSessions.set(username, {
      lastSeen: new Date(),
      socketId: socket.id
    });
    
    console.log(`${username} joined the chat`);
  });

  // Handle sending messages
  socket.on('send-message', (data) => {
    const username = users.get(socket.id);
    if (username) {
      const message = {
        id: Date.now() + Math.random(),
        username: username,
        text: data.text,
        timestamp: new Date().toLocaleTimeString(),
        fullTimestamp: new Date().toISOString()
      };
      
      // Add to chat history
      chatHistory.push(message);
      
      // Keep only the last MAX_CHAT_HISTORY messages
      if (chatHistory.length > MAX_CHAT_HISTORY) {
        chatHistory.shift();
      }
      
      // Broadcast message to all users
      io.emit('receive-message', message);
      console.log(`Message from ${username}: ${data.text}`);
    }
  });

  // Handle user typing
  socket.on('typing', (isTyping) => {
    const username = users.get(socket.id);
    if (username) {
      socket.broadcast.emit('user-typing', { username, isTyping });
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    const username = users.get(socket.id);
    if (username) {
      users.delete(socket.id);
      socket.broadcast.emit('user-left', username);
      
      // Update user session with last seen time
      if (userSessions.has(username)) {
        userSessions.set(username, {
          ...userSessions.get(username),
          lastSeen: new Date(),
          socketId: null
        });
      }
      
      // Broadcast updated users list
      const usersList = Array.from(users.values());
      io.emit('users-update', usersList);
      
      console.log(`${username} left the chat`);
    }
  });

  // WebRTC signaling events
  socket.on('call-offer', (data) => {
    socket.broadcast.emit('call-offer', {
      offer: data.offer,
      from: users.get(socket.id)
    });
  });

  socket.on('call-answer', (data) => {
    socket.broadcast.emit('call-answer', {
      answer: data.answer,
      from: users.get(socket.id)
    });
  });

  socket.on('ice-candidate', (data) => {
    socket.broadcast.emit('ice-candidate', {
      candidate: data.candidate,
      from: users.get(socket.id)
    });
  });

  socket.on('end-call', () => {
    socket.broadcast.emit('call-ended', {
      from: users.get(socket.id)
    });
  });

  socket.on('call-rejected', () => {
    socket.broadcast.emit('call-rejected', {
      from: users.get(socket.id)
    });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});