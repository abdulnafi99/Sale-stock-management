/**
 * Hantar push notification ke semua telefon/komputer berdaftar
 * setiap kali app menulis rekod baru ke /notifications/{id}.
 *
 * Deploy:  firebase deploy --only functions
 * (Perlu Firebase pelan Blaze. Sila lihat PUSH-SETUP.md)
 */
const { onValueCreated } = require('firebase-functions/v2/database');
const { initializeApp } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');
const { getMessaging } = require('firebase-admin/messaging');

initializeApp();

exports.pushOnUpdate = onValueCreated(
  { ref: '/notifications/{id}', instance: 'bulanan-sale-default-rtdb' },
  async (event) => {
    const n = event.data.val();
    if (!n) return;

    const db = getDatabase();
    const tokensSnap = await db.ref('pushTokens').get();
    const all = tokensSnap.val() || {};

    /* Jangan hantar kepada orang yang buat kemas kini, dan ikut pilihan kategori setiap peranti */
    const targets = Object.entries(all).filter(([, t]) =>
      t && t.token && t.uid !== n.byUid && !(t.prefs && t.prefs[n.type] === false)
    );
    if (!targets.length) return;

    const body = n.type === 'chat' ? String(n.body || '') : `${n.body || ''}${n.by ? ' · ' + n.by : ''}`;
    const res = await getMessaging().sendEachForMulticast({
      tokens: targets.map(([, t]) => t.token),
      data: {
        id: String(n.id || event.params.id),
        type: String(n.type || ''),
        title: String(n.title || 'Selagi Coffee'),
        body: body.slice(0, 240),
        ts: String(n.ts || Date.now())
      },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } }
    });

    /* Buang token yang sudah tidak sah (app dibuang / notifikasi ditutup) */
    const dead = [];
    res.responses.forEach((r, i) => {
      const code = (r.error && r.error.code) || '';
      if (!r.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(code)) dead.push(targets[i][0]);
    });
    await Promise.all(dead.map(k => db.ref('pushTokens/' + k).remove()));
  }
);
