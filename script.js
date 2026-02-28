// ===== STATE =====
let apiKey = localStorage.getItem('jarvis_api_key') || '';
let isListening = false;
let isProcessing = false;
let sessionSeconds = 0;
let recognition = null;
let conversationHistory = [];

// ===== INIT =====
window.onload = () => {
  updateClock();
  setInterval(updateClock, 1000);
  setInterval(updateSession, 1000);
  drawReactor();
  checkApiKey();

  // Load saved API key
  if (apiKey) {
    document.getElementById('apiKeyInput').value = apiKey;
    updateApiStatus(true);
  }

  // Setup speech recognition if available
  setupSpeechRecognition();
};

// ===== CLOCK =====
function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  const days = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
  const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];

  document.getElementById('timeDisplay').textContent = `${h}:${m}:${s}`;
  document.getElementById('headerTime').textContent = `${h}:${m}`;
  document.getElementById('dateDisplay').textContent =
    `${days[now.getDay()]} ${now.getDate()} ${months[now.getMonth()]}`;
}

function updateSession() {
  sessionSeconds++;
  const h = String(Math.floor(sessionSeconds / 3600)).padStart(2, '0');
  const m = String(Math.floor((sessionSeconds % 3600) / 60)).padStart(2, '0');
  const s = String(sessionSeconds % 60).padStart(2, '0');
  document.getElementById('sessionTimer').textContent = `SESSION: ${h}:${m}:${s}`;
}

// ===== SETTINGS =====
function toggleSettings() {
  document.getElementById('settingsPanel').classList.toggle('open');
}

function saveSettings() {
  apiKey = document.getElementById('apiKeyInput').value.trim();
  localStorage.setItem('jarvis_api_key', apiKey);
  updateApiStatus(!!apiKey);
  toggleSettings();
  if (apiKey) {
    addJarvisMessage("API key saved, Sir. I am now fully operational.");
  }
}

function checkApiKey() {
  updateApiStatus(!!apiKey);
}

function updateApiStatus(connected) {
  const el = document.getElementById('apiStatus');
  el.textContent = connected ? 'API: CONNECTED' : 'API: NOT CONFIGURED';
  el.style.color = connected ? '#00ff88' : '#ff4444';
}

// ===== CHAT =====
function addJarvisMessage(text) {
  const chat = document.getElementById('chatMessages');
  const msg = document.createElement('div');
  msg.className = 'message jarvis';
  msg.innerHTML = `
    <div class="avatar">J</div>
    <div class="bubble">
      <div class="sender">JARVIS</div>
      ${text}
    </div>
  `;
  chat.appendChild(msg);
  chat.scrollTop = chat.scrollHeight;
}

function addUserMessage(text) {
  const chat = document.getElementById('chatMessages');
  const msg = document.createElement('div');
  msg.className = 'message user';
  msg.innerHTML = `
    <div class="avatar">U</div>
    <div class="bubble">
      <div class="sender">YOU</div>
      ${text}
    </div>
  `;
  chat.appendChild(msg);
  chat.scrollTop = chat.scrollHeight;
}

function showTyping() {
  const chat = document.getElementById('chatMessages');
  const el = document.createElement('div');
  el.className = 'message jarvis';
  el.id = 'typingIndicator';
  el.innerHTML = `
    <div class="avatar">J</div>
    <div class="bubble">
      <div class="typing-dots">
        <span></span><span></span><span></span>
      </div>
    </div>
  `;
  chat.appendChild(el);
  chat.scrollTop = chat.scrollHeight;
}

function removeTyping() {
  const el = document.getElementById('typingIndicator');
  if (el) el.remove();
}

// ===== SEND MESSAGE =====
async function sendMessage() {
  const input = document.getElementById('cmdInput');
  const text = input.value.trim();
  if (!text || isProcessing) return;

  if (!apiKey) {
    addJarvisMessage("Please configure your Claude API key in Settings first, Sir.");
    toggleSettings();
    return;
  }

  input.value = '';
  addUserMessage(text);
  isProcessing = true;
  setStatus('PROCESSING');
  showTyping();

  // Add to history
  conversationHistory.push({ role: 'user', content: text });

  try {
    // Try multiple proxies in case one fails
    const proxies = [
      'https://corsproxy.io/?',
      'https://api.allorigins.win/raw?url=',
    ];

    let response = null;
    let lastError = null;

    for (const proxy of proxies) {
      try {
        response = await fetch(proxy + encodeURIComponent('https://api.anthropic.com/v1/messages'), {
          method: 'POST',
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model: 'claude-sonnet-4-6',
            max_tokens: 512,
            system: `You are JARVIS, a highly intelligent AI assistant. Be concise, helpful, and slightly formal. Address the user as "Sir" occasionally. Current time: ${new Date().toLocaleString()}`,
            messages: conversationHistory,
          }),
        });
        if (response.ok) break;
      } catch (e) {
        lastError = e;
        continue;
      }
    }

    if (!response || !response.ok) throw lastError || new Error('All proxies failed');

    const data = await response.json();

    if (data.content && data.content[0]) {
      const reply = data.content[0].text;
      conversationHistory.push({ role: 'assistant', content: reply });

      // Keep history to last 20 messages
      if (conversationHistory.length > 20) {
        conversationHistory = conversationHistory.slice(-20);
      }

      removeTyping();
      addJarvisMessage(reply);
      speak(reply);
    } else {
      removeTyping();
      addJarvisMessage("I encountered an error, Sir. Please check your API key in Settings.");
      console.error('API Error:', data);
    }
  } catch (err) {
    removeTyping();
    addJarvisMessage("Connection error, Sir. Please check your internet connection.");
    console.error(err);
  }

  isProcessing = false;
  setStatus('STANDBY');
}

function handleKey(e) {
  if (e.key === 'Enter') sendMessage();
}

function setCmd(text) {
  document.getElementById('cmdInput').value = text;
  document.getElementById('cmdInput').focus();
}

function setStatus(text) {
  document.getElementById('footerStatus').textContent = `STATUS: ${text}`;
}

// ===== TEXT TO SPEECH =====
function speak(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.9;
  utterance.pitch = 0.85;
  utterance.volume = 1;

  // Try to use a good voice
  const voices = window.speechSynthesis.getVoices();
  const preferred = voices.find(v =>
    v.name.includes('Google UK English Male') ||
    v.name.includes('Daniel') ||
    v.name.includes('Alex')
  );
  if (preferred) utterance.voice = preferred;

  window.speechSynthesis.speak(utterance);
}

// ===== SPEECH RECOGNITION =====
function setupSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    document.getElementById('micBtn').title = 'Voice not supported in this browser';
    return;
  }

  recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = 'en-US';

  recognition.onresult = (e) => {
    const text = e.results[0][0].transcript;
    document.getElementById('cmdInput').value = text;
    sendMessage();
  };

  recognition.onend = () => {
    isListening = false;
    document.getElementById('micBtn').classList.remove('listening');
    document.getElementById('micBtn').textContent = '🎤';
    document.getElementById('waveform').classList.remove('active');
    setStatus('STANDBY');
  };

  recognition.onerror = () => {
    isListening = false;
    document.getElementById('micBtn').classList.remove('listening');
    document.getElementById('micBtn').textContent = '🎤';
    setStatus('STANDBY');
  };
}

function toggleMic() {
  if (!recognition) {
    addJarvisMessage("Voice input is not supported in this browser, Sir. Please use Chrome.");
    return;
  }

  if (isListening) {
    recognition.stop();
  } else {
    isListening = true;
    document.getElementById('micBtn').classList.add('listening');
    document.getElementById('micBtn').textContent = '🔴';
    document.getElementById('waveform').classList.add('active');
    setStatus('LISTENING...');
    recognition.start();
  }
}

// ===== ARC REACTOR CANVAS =====
function drawReactor() {
  const canvas = document.getElementById('reactorCanvas');
  const ctx = canvas.getContext('2d');
  let angle = 0;
  let pulsePhase = 0;

  function frame() {
    ctx.clearRect(0, 0, 140, 140);
    const cx = 70, cy = 70;
    const pulse = (Math.sin(pulsePhase) + 1) / 2;

    // Outer glow
    const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 60);
    glow.addColorStop(0, `rgba(0,212,255,${0.08 + pulse * 0.12})`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 140, 140);

    // Outer spinning arc
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 1.6);
    ctx.strokeStyle = '#00d4ff';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#00d4ff';
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.restore();

    // Middle ring
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,122,153,0.6)';
    ctx.lineWidth = 0.8;
    ctx.shadowBlur = 0;
    ctx.stroke();

    // Inner spinning arc (reverse)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-angle * 1.5);
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI);
    ctx.strokeStyle = 'rgba(0,212,255,0.7)';
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#00d4ff';
    ctx.shadowBlur = 6;
    ctx.stroke();
    ctx.restore();

    // Core glow
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 20);
    core.addColorStop(0, `rgba(0,212,255,${0.5 + pulse * 0.4})`);
    core.addColorStop(0.5, `rgba(0,212,255,${0.15 + pulse * 0.1})`);
    core.addColorStop(1, 'transparent');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.fill();

    // Core border
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(0,212,255,${0.5 + pulse * 0.5})`;
    ctx.lineWidth = 1;
    ctx.shadowColor = '#00d4ff';
    ctx.shadowBlur = 10 + pulse * 10;
    ctx.stroke();

    // Core text
    ctx.shadowBlur = 0;
    ctx.fillStyle = `rgba(0,212,255,${0.6 + pulse * 0.4})`;
    ctx.font = '6px Orbitron, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ACTIVE', cx, cy);

    angle += 0.02;
    pulsePhase += 0.03;
    requestAnimationFrame(frame);
  }

  frame();
}