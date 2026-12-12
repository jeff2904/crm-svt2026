import { createSession } from './cdp-lib.mjs'

const s = await createSession()
try {
  const data = await s.evaluate(`(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('servitec-rj');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(['orders'], 'readonly');
      const all = tx.objectStore('orders').getAll();
      all.onsuccess = () => resolve(all.result);
    };
  }))()`)
  for (const o of data) {
    console.log(
      JSON.stringify({
        folio: o.folio,
        type: o.type,
        status: o.status,
        decision: o.diagnosis.decision,
        fee: o.diagnosis.fee,
        charged: o.diagnosis.chargedAtIntake,
        paidAtIntake: o.diagnosis.paidAtIntake,
        payments: o.payments.map((p) => `${p.kind}:${p.amount}`),
        quote: o.quote.agreedTotal,
        liquidation: o.liquidation,
        delivered: Boolean(o.deliveredAt),
        warranty: o.warrantyUntil,
      }),
    )
  }
} finally {
  s.close()
}
