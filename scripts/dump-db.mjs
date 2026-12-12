import { createSession } from './cdp-lib.mjs'

const s = await createSession()
try {
  const data = await s.evaluate(`(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('servitec-rj');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(['orders', 'transactions', 'settings'], 'readonly');
      const out = {};
      const orders = tx.objectStore('orders').getAll();
      orders.onsuccess = () => { out.orders = orders.result; };
      const txs = tx.objectStore('transactions').getAll();
      txs.onsuccess = () => { out.transactions = txs.result; };
      const st = tx.objectStore('settings').get('app');
      st.onsuccess = () => { out.settings = st.result; };
      tx.oncomplete = () => resolve(out);
    };
  }))()`)
  console.log(
    JSON.stringify(
      {
        orders: data.orders.map((o) => ({
          folio: o.folio,
          status: o.status,
          type: o.type,
          decision: o.diagnosis?.decision,
          charged: o.diagnosis?.chargedAtIntake,
          fee: o.diagnosis?.fee,
          payments: o.payments?.map((p) => ({ amount: p.amount, kind: p.kind })),
          quote: o.quote,
          deliveredAt: o.deliveredAt,
          warrantyUntil: o.warrantyUntil,
          closedAt: o.closedAt,
          signature: Boolean(o.clientSignatureUrl),
        })),
        transactions: data.transactions.map((t) => ({ kind: t.kind, category: t.category, amount: t.amount, method: t.method, deleted: t.deleted })),
        counters: data.settings.counters,
      },
      null,
      2,
    ),
  )
} finally {
  s.close()
}
