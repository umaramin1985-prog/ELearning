import { AccessToken } from 'livekit-server-sdk';

export default async function handler(req, res) {
  const { room, username, userId } = req.query;

  if (!room || !username) {
    return res.status(400).json({ error: 'Missing room or username' });
  }

  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!apiKey || !apiSecret) {
    return res.status(500).json({ error: 'Server misconfigured. Missing API key or secret.' });
  }

  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const firebaseApiKey = process.env.VITE_FIREBASE_API_KEY;

  if (!idToken) {
    return res.status(401).json({ error: 'Unauthorized: missing authentication token.' });
  }

  let verifiedUid = userId || username;
  if (firebaseApiKey) {
    try {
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
        return res.status(401).json({ error: 'Unauthorized: invalid authentication token.' });
      }
      verifiedUid = verifyData.users[0].localId;
    } catch (verifyErr) {
      console.error('Firebase token verification error:', verifyErr);
      return res.status(500).json({ error: 'Failed to verify authentication token.' });
    }
  }

  try {
    const identity = verifiedUid;
    const at = new AccessToken(apiKey, apiSecret, {
      identity: identity,
      name: username,
    });
    
    // Set permissions for the token
    at.addGrant({ roomJoin: true, room: room });

    const token = await at.toJwt();
    return res.status(200).json({ token });
  } catch (error) {
    console.error('Error generating token:', error);
    return res.status(500).json({ error: 'Failed to generate token' });
  }
}
