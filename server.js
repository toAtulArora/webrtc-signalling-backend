import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { WebSocketServer } from 'ws';
import { verifyGoogleToken } from './auth.js';
import cors from 'cors';



const logs = [];

function log(...args) {
  const line = `[${new Date().toISOString()}] ${args.join(' ')}`;
  console.log(line);

  logs.push(line);
  if (logs.length > 200) logs.shift(); // keep last 200 lines
}



dotenv.config();

const app = express();
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const onlineUsers = new Map(); // email -> ws

// app.get('/', (req, res) => {
//   res.setHeader('Content-Type', 'text/plain');
//   res.send(logs.join('\n'));
// });

app.get('/', (req, res) => {
  res.send(`
    <html>
      <head>
        <style>
          body { font-family: monospace; background: #111; color: #0f0; padding: 10px; }
        </style>
      </head>
      <body>
        <pre>${logs.join('\n')}</pre>
      </body>
    </html>
  `);
});

// app.get('/', (req, res) => {
//   res.send(`
//     <html>
//       <head>
//         <meta http-equiv="refresh" content="2">
//         <style>
//           body { font-family: monospace; background: #111; color: #0f0; padding: 10px; }
//         </style>
//       </head>
//       <body>
//         <pre>${logs.join('\n')}</pre>
//       </body>
//     </html>
//   `);
// });

app.use(cors());

// app.use(cors({
//   origin: 'http://localhost:8000', // frontend URL
//   methods: ['GET','POST','OPTIONS'],
//   allowedHeaders: ['Content-Type', 'Authorization']
// }));


app.post('/auth/google', async (req, res) => {
  try {
    const payload = await verifyGoogleToken(req.body.idToken);

    if (!payload.email_verified) {
      return res.status(403).send('Email not verified');
    }

    const token = jwt.sign(
      { email: payload.email, sub: payload.sub },
      process.env.APP_SECRET,
      { expiresIn: '1h' }
    );

    res.json({ token });
  } catch (err) {
    res.status(401).send('Invalid Google token');
  }
});

wss.on('connection', (ws, req) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const token = url.searchParams.get('token');
    const user = jwt.verify(token, process.env.APP_SECRET);

    ws.user = user;
    onlineUsers.set(user.email, ws);
    // console.log(user.email, 'connected');
    log(user.email, 'connected');
  } catch {
    ws.close();
    return;
  }

  ws.on('message', msg => {
    const data = JSON.parse(msg);

    if (data.to) {
      const peer = onlineUsers.get(data.to);
      if (peer) {
        peer.send(JSON.stringify({
          ...data,
          from: ws.user.email
        }));
      }
    }
  });

  ws.on('close', () => {
    if (ws.user) {
      onlineUsers.delete(ws.user.email);
      // console.log(ws.user.email, 'disconnected');
      log(ws.user.email, 'disconnected');
    }
  });
});

const port = process.env.PORT || 3000;
server.listen(port, () => {
  // console.log(`Signaling server running on port ${port}`);
  log("Signaling server running on port", port);
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});
