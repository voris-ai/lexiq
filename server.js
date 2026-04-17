const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;

// API key: from environment variable (Railway) or local api.key file
let API_KEY = process.env.GROQ_API_KEY || '';
if (!API_KEY) {
  try { API_KEY = fs.readFileSync('api.key', 'utf8').trim(); } catch(e) {}
}

const MIME = {
  '.html':'text/html', '.css':'text/css', '.js':'application/javascript',
  '.json':'application/json', '.png':'image/png', '.ico':'image/x-icon'
};

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  // ── AI PROXY ── POST /ai
  if (req.method === 'POST' && req.url === '/ai') {
    let body = '';
    req.on('data', d => body += d);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body);
        const data = JSON.stringify(payload);
        const options = {
          hostname: 'api.groq.com',
          path: '/openai/v1/chat/completions',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + API_KEY,
            'Content-Length': Buffer.byteLength(data)
          }
        };
        const proxyReq = https.request(options, proxyRes => {
          let result = '';
          proxyRes.on('data', d => result += d);
          proxyRes.on('end', () => {
            res.writeHead(200, {'Content-Type': 'application/json'});
            res.end(result);
          });
        });
        proxyReq.on('error', e => {
          res.writeHead(500);
          res.end(JSON.stringify({error: e.message}));
        });
        proxyReq.write(data);
        proxyReq.end();
      } catch(e) {
        res.writeHead(400);
        res.end(JSON.stringify({error: 'Bad request'}));
      }
    });
    return;
  }

  // ── STATIC FILES ──
  let filePath = '.' + req.url;
  if (filePath === './') filePath = './index.html';
  filePath = path.normalize(filePath);

  const ext = path.extname(filePath);
  const contentType = MIME[ext] || 'text/plain';

  fs.readFile(filePath, (err, content) => {
    if (err) { res.writeHead(404); res.end('Not found'); }
    else { res.writeHead(200, {'Content-Type': contentType}); res.end(content); }
  });
});

server.listen(PORT, () => {
  console.log('LexIQ running on port ' + PORT);
  console.log('API key:', API_KEY ? '✓ loaded' : '✗ missing');
});
