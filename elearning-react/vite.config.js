import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { AccessToken } from 'livekit-server-sdk';
import { URL } from 'url';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

// Resolve paths relative to this config file (not process.cwd()) so builds work from any directory
const CONFIG_DIR = path.dirname(fileURLToPath(import.meta.url));

// Load .env variables so they are available in vite.config.js
dotenv.config();

const getAssignmentFiles = () => {
  try {
    const dir = path.resolve(CONFIG_DIR, 'public/docs/Assignments');
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir)
      .filter(name => !name.startsWith('.'))
      .map(name => {
        const stats = fs.statSync(path.join(dir, name));
        return stats.isFile() ? { name, size: stats.size } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  } catch {
    return [];
  }
};

// ---------------------------------------------------------------------------
// Capstone Projects tree (public/docs/Projects/<Course>/<Module N>/...)
// Discovered at build/dev time and exposed as globalThis.__PROJECT_TREE__:
//   { [courseId]: { [moduleId]: FolderNode } }
//   FolderNode = { type: 'folder', name, segments, fileCount, totalSize, children: Node[] }
//   FileNode   = { type: 'file', name, segments, size }
//   LinkNode   = { type: 'link', name, segments, url }   <- from Windows Internet Shortcut (*.url) files
// Empty folders (no files or links anywhere beneath them) are pruned.
// ---------------------------------------------------------------------------
const PROJECTS_DIR = path.resolve(CONFIG_DIR, 'public/docs/Projects');
const ASSIGNMENTS_DIR = path.resolve(CONFIG_DIR, 'public/docs/Assignments');

const COURSE_FOLDER_MAP = {
  'power bi': 'powerbi',
  'powerbi': 'powerbi',
  'sql': 'sql',
  'ms access': 'access',
  'access': 'access',
  'excel': 'excel',
  'advanced excel': 'excel'
};

const IGNORED_FILE_PATTERN = /^(\.|~\$)|^(thumbs\.db|desktop\.ini)$/i;
const naturalCompare = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

// Parse a Windows Internet Shortcut (.url) file: [InternetShortcut]\nURL=https://...
const readShortcutUrl = (absFile) => {
  try {
    const match = fs.readFileSync(absFile, 'utf8').match(/^\s*URL\s*=\s*(\S+)\s*$/im);
    const url = match ? match[1] : '';
    return /^https?:\/\//i.test(url) ? url : '';
  } catch {
    return '';
  }
};

const buildFolderNode = (absDir, segments) => {
  let entries = [];
  try {
    entries = fs.readdirSync(absDir, { withFileTypes: true });
  } catch {
    return null;
  }

  const folders = [];
  const files = [];

  for (const entry of entries) {
    if (IGNORED_FILE_PATTERN.test(entry.name)) continue;
    const childAbs = path.join(absDir, entry.name);
    const childSegments = [...segments, entry.name];

    if (entry.isDirectory()) {
      const child = buildFolderNode(childAbs, childSegments);
      if (child) folders.push(child);
    } else if (entry.isFile()) {
      if (/\.url$/i.test(entry.name)) {
        const url = readShortcutUrl(childAbs);
        if (url) {
          files.push({ type: 'link', name: entry.name.replace(/\.url$/i, ''), segments: childSegments, url, size: 0 });
        }
        continue;
      }
      let size = 0;
      try {
        size = fs.statSync(childAbs).size;
      } catch {
        size = 0;
      }
      files.push({ type: 'file', name: entry.name, segments: childSegments, size });
    }
  }

  folders.sort((a, b) => naturalCompare(a.name, b.name));
  files.sort((a, b) => naturalCompare(a.name, b.name));

  const fileCount = files.length + folders.reduce((sum, f) => sum + f.fileCount, 0);
  if (fileCount === 0) return null;

  const totalSize =
    files.reduce((sum, f) => sum + f.size, 0) + folders.reduce((sum, f) => sum + f.totalSize, 0);

  return {
    type: 'folder',
    name: segments[segments.length - 1] || '',
    segments,
    fileCount,
    totalSize,
    children: [...folders, ...files]
  };
};

const getProjectTree = () => {
  const tree = {};
  try {
    if (!fs.existsSync(PROJECTS_DIR)) return tree;

    for (const courseEntry of fs.readdirSync(PROJECTS_DIR, { withFileTypes: true })) {
      if (!courseEntry.isDirectory()) continue;
      const courseId = COURSE_FOLDER_MAP[courseEntry.name.trim().toLowerCase()];
      if (!courseId) continue;

      const courseAbs = path.join(PROJECTS_DIR, courseEntry.name);
      for (const moduleEntry of fs.readdirSync(courseAbs, { withFileTypes: true })) {
        if (!moduleEntry.isDirectory()) continue;
        const match = moduleEntry.name.match(/module\s*-?\s*(\d+)/i);
        if (!match) continue;

        const moduleId = `module-${Number(match[1])}`;
        const node = buildFolderNode(path.join(courseAbs, moduleEntry.name), [courseEntry.name, moduleEntry.name]);
        if (node) {
          tree[courseId] = tree[courseId] || {};
          tree[courseId][moduleId] = node;
        }
      }
    }
  } catch {
    return tree;
  }
  return tree;
};

// Restart the dev server when files are added/removed under Assignments or Projects,
// so the build-time file lists (define) refresh automatically during `npm run dev`.
const courseFilesWatcher = () => ({
  name: 'course-files-watcher',
  configureServer(server) {
    let restartTimer = null;
    const watchedRoots = [PROJECTS_DIR, ASSIGNMENTS_DIR].map(p => p.toLowerCase());
    const handleChange = (changedPath) => {
      const normalized = path.resolve(changedPath).toLowerCase();
      if (!watchedRoots.some(root => normalized.startsWith(root))) return;
      clearTimeout(restartTimer);
      restartTimer = setTimeout(() => {
        server.config.logger.info('[course-files-watcher] Course files changed, restarting dev server...');
        server.restart();
      }, 400);
    };
    server.watcher.add([PROJECTS_DIR, ASSIGNMENTS_DIR]);
    ['add', 'unlink', 'addDir', 'unlinkDir'].forEach(evt => server.watcher.on(evt, handleChange));
    // Editing a .url shortcut changes its target link, so refresh on those edits too
    server.watcher.on('change', (changedPath) => {
      if (/\.url$/i.test(changedPath)) handleChange(changedPath);
    });
  }
});

// https://vite.dev/config/
export default defineConfig({
  define: {
    'globalThis.__ASSIGNMENT_FILES__': JSON.stringify(getAssignmentFiles()),
    'globalThis.__PROJECT_TREE__': JSON.stringify(getProjectTree())
  },
  build: {
    target: 'es2015'
  },
  plugins: [
    react(),
    courseFilesWatcher(),
    {
      name: 'livekit-api',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          try {
            if (req.originalUrl && req.originalUrl.startsWith('/api/livekit-token')) {
               const url = new URL(req.originalUrl, `http://${req.headers.host}`);
               const room = url.searchParams.get('room');
               const username = url.searchParams.get('username');
               const userId = url.searchParams.get('userId');

               if (!room || !username) {
                 res.statusCode = 400;
                 return res.end(JSON.stringify({ error: 'Missing room or username' }));
               }

               const apiKey = process.env.LIVEKIT_API_KEY;
               const apiSecret = process.env.LIVEKIT_API_SECRET;

               if (!apiKey || !apiSecret) {
                 res.statusCode = 500;
                 return res.end(JSON.stringify({ error: 'Server misconfigured. Missing API key or secret.' }));
               }

               const authHeader = req.headers.authorization || '';
               const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
               const firebaseApiKey = process.env.VITE_FIREBASE_API_KEY;

               if (!idToken) {
                 res.statusCode = 401;
                 res.setHeader('Content-Type', 'application/json');
                 return res.end(JSON.stringify({ error: 'Unauthorized: missing authentication token.' }));
               }

               let verifiedUid = userId || username;
               if (firebaseApiKey) {
                 const verifyRes = await fetch(
                   `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
                   {
                     method: 'POST',
                     headers: { 'Content-Type': 'application/json' },
                     body: JSON.stringify({ idToken }),
                   }
                 );
                 const verifyData = await verifyRes.json();
                 if (!verifyRes.ok || !Array.isArray(verifyData.users) || verifyData.users.length === 0) {
                   res.statusCode = 401;
                   res.setHeader('Content-Type', 'application/json');
                   return res.end(JSON.stringify({ error: 'Unauthorized: invalid authentication token.' }));
                 }
                 verifiedUid = verifyData.users[0].localId;
               }

               const at = new AccessToken(apiKey, apiSecret, {
                 identity: verifiedUid,
                 name: username,
               });
               
               at.addGrant({ roomJoin: true, room: room });

               const token = await at.toJwt();
               res.setHeader('Content-Type', 'application/json');
               res.statusCode = 200;
               return res.end(JSON.stringify({ token }));
            }

            if (req.originalUrl && req.originalUrl.startsWith('/api/verify-checkout-session') && req.method === 'GET') {
              const url = new URL(req.originalUrl, `http://${req.headers.host}`);
              const sessionId = url.searchParams.get('sessionId');
              const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

              res.setHeader('Content-Type', 'application/json');
              if (!sessionId) {
                res.statusCode = 400;
                return res.end(JSON.stringify({ error: 'Missing sessionId' }));
              }
              if (!stripeSecretKey) {
                res.statusCode = 500;
                return res.end(JSON.stringify({ error: 'Missing Stripe secret key.' }));
              }

              const Stripe = (await import('stripe')).default;
              const stripe = new Stripe(stripeSecretKey);
              const session = await stripe.checkout.sessions.retrieve(sessionId);
              res.statusCode = 200;
              if (session.payment_status !== 'paid') {
                return res.end(JSON.stringify({ paid: false }));
              }
              return res.end(JSON.stringify({
                paid: true,
                sessionId: session.id,
                courseId: session.metadata?.courseId || null,
                sectionId: session.metadata?.sectionId || null,
                type: session.metadata?.type || null,
                userId: session.metadata?.userId || null,
                classId: session.metadata?.classId || null,
                className: session.metadata?.className || null,
                earlyBirdApplied: session.metadata?.earlyBirdApplied === 'true',
                earlyBirdDiscount: Number(session.metadata?.earlyBirdDiscount || 0),
                dealApplied: session.metadata?.dealApplied === 'true',
                dealTitle: session.metadata?.dealTitle || '',
                dealDiscount: Number(session.metadata?.dealDiscount || 0),
                amount: typeof session.amount_total === 'number' ? session.amount_total / 100 : 0,
              }));
            }
            
            if (req.originalUrl && req.originalUrl.startsWith('/api/create-checkout-session') && req.method === 'POST') {
                let body = '';
                req.on('data', chunk => {
                    body += chunk.toString();
                });
                req.on('end', async () => {
                    try {
                        const parsedBody = JSON.parse(body);
                        const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
                        
                        if (!stripeSecretKey) {
                            res.statusCode = 500;
                            return res.end(JSON.stringify({ error: 'Missing Stripe secret key.' }));
                        }

                        // We can lazily import stripe here so it doesn't break if not installed
                        const Stripe = (await import('stripe')).default;
                        const stripe = new Stripe(stripeSecretKey);
                        
                        const unitAmount = Math.round(parsedBody.amount * 100);
                        
                        const session = await stripe.checkout.sessions.create({
                            line_items: [
                                {
                                    price_data: {
                                        currency: 'usd',
                                        product_data: { name: parsedBody.title },
                                        unit_amount: unitAmount,
                                    },
                                    quantity: 1,
                                },
                            ],
                            mode: 'payment',
                            success_url: `http://${req.headers.host}/courses?payment=success&session_id={CHECKOUT_SESSION_ID}`,
                            cancel_url: `http://${req.headers.host}/courses?payment=cancel`,
                            metadata: {
                                courseId: parsedBody.courseId,
                                sectionId: parsedBody.sectionId,
                                type: parsedBody.type,
                                userId: parsedBody.userId,
                                classId: parsedBody.classId || '',
                                className: parsedBody.className || '',
                                earlyBirdApplied: parsedBody.earlyBirdApplied ? 'true' : 'false',
                                earlyBirdDiscount: String(Number(parsedBody.earlyBirdDiscount) || 0),
                                dealApplied: parsedBody.dealApplied ? 'true' : 'false',
                                dealTitle: parsedBody.dealTitle || '',
                                dealDiscount: String(Number(parsedBody.dealDiscount) || 0)
                            }
                        });
                        
                        res.setHeader('Content-Type', 'application/json');
                        res.statusCode = 200;
                        return res.end(JSON.stringify({ url: session.url }));
                    } catch (err) {
                        console.error("Stripe session error:", err);
                        res.statusCode = 500;
                        res.end(JSON.stringify({ error: err.message }));
                    }
                });
                return;
            }

            next();
          } catch (error) {
            console.error(error);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: 'Server error' }));
          }
        });
      }
    }
  ],
  server: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups"
    }
  }
})
