import { Router } from 'express';
import {
  createPlayerToken,
  requirePlayer,
  skinUrlFor,
  verifyMinecraftAccessToken,
} from '../playerAuth';
import {
  createServerInvite,
  getFriendsSnapshot,
  getPlayer,
  heartbeatPlayer,
  listMessages,
  respondServerInvite,
  sendFriendRequest,
  sendMessage,
  acceptFriendRequest,
  declineFriendRequest,
  removeFriend,
  upsertPlayer,
  isPlayerBanned,
} from '../social';

const router = Router();

/** Échange accessToken Minecraft → JWT joueur LazyCity */
router.post('/session', async (req, res) => {
  try {
    const accessToken = String(req.body?.accessToken || '');
    if (!accessToken) {
      res.status(400).json({ success: false, error: 'accessToken requis' });
      return;
    }

    const profile = await verifyMinecraftAccessToken(accessToken);
    if (!profile) {
      res.status(401).json({ success: false, error: 'Session Minecraft invalide ou expirée' });
      return;
    }

    if (isPlayerBanned(profile.uuid)) {
      res.status(403).json({ success: false, error: 'Ce compte est banni du launcher.' });
      return;
    }

    const player = upsertPlayer(profile.uuid, profile.username);
    const { token, expiresAt } = createPlayerToken({
      uuid: player.uuid,
      username: player.username,
    });

    res.json({
      success: true,
      data: {
        token,
        expiresAt,
        player: {
          ...player,
          skinUrl: player.skinUrl || skinUrlFor(player.uuid, player.username),
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

router.post('/heartbeat', requirePlayer, (req, res) => {
  try {
    if (isPlayerBanned(req.player!.uuid)) {
      res.status(403).json({ success: false, error: 'Ce compte est banni du launcher.' });
      return;
    }
    const presence = req.body?.presence === 'in_game' ? 'in_game' : 'launcher';
    const player = heartbeatPlayer(req.player!.uuid, presence);
    if (!player) {
      res.status(404).json({ success: false, error: 'Joueur introuvable' });
      return;
    }
    res.json({ success: true, data: player });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.get('/me', requirePlayer, (req, res) => {
  const player = getPlayer(req.player!.uuid);
  if (!player) {
    res.status(404).json({ success: false, error: 'Joueur introuvable' });
    return;
  }
  res.json({ success: true, data: player });
});

router.get('/friends', requirePlayer, (req, res) => {
  try {
    res.json({ success: true, data: getFriendsSnapshot(req.player!.uuid) });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

router.post('/friends/request', requirePlayer, (req, res) => {
  try {
    const username = String(req.body?.username || '');
    if (!username.trim()) {
      res.status(400).json({ success: false, error: 'Pseudo requis' });
      return;
    }
    const request = sendFriendRequest(req.player!.uuid, username);
    res.json({ success: true, data: request });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.post('/friends/requests/:id/accept', requirePlayer, (req, res) => {
  try {
    const data = acceptFriendRequest(req.player!.uuid, String(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.post('/friends/requests/:id/decline', requirePlayer, (req, res) => {
  try {
    declineFriendRequest(req.player!.uuid, String(req.params.id));
    res.json({ success: true, data: true });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.delete('/friends/:uuid', requirePlayer, (req, res) => {
  try {
    removeFriend(req.player!.uuid, String(req.params.uuid));
    res.json({ success: true, data: true });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.get('/friends/:uuid/messages', requirePlayer, (req, res) => {
  try {
    const after = typeof req.query.after === 'string' ? req.query.after : undefined;
    const data = listMessages(req.player!.uuid, String(req.params.uuid), after);
    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.post('/friends/:uuid/messages', requirePlayer, (req, res) => {
  try {
    const body = String(req.body?.body || '');
    const data = sendMessage(req.player!.uuid, String(req.params.uuid), body);
    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.post('/friends/:uuid/invite', requirePlayer, (req, res) => {
  try {
    const host = String(req.body?.host || '').trim();
    const port = parseInt(String(req.body?.port || 25565), 10) || 25565;
    const instanceName = String(req.body?.instanceName || 'Instance');
    const data = createServerInvite(
      req.player!.uuid,
      String(req.params.uuid),
      host,
      port,
      instanceName
    );
    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.post('/friends/invites/:id/accept', requirePlayer, (req, res) => {
  try {
    const data = respondServerInvite(req.player!.uuid, String(req.params.id), true);
    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.post('/friends/invites/:id/decline', requirePlayer, (req, res) => {
  try {
    const data = respondServerInvite(req.player!.uuid, String(req.params.id), false);
    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

export default router;
