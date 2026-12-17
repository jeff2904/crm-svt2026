import { createSession, sleep } from "./cdp-lib.mjs";
const s = await createSession();
await s.goto("http://127.0.0.1:5179/s/TESTCODE"); await sleep(1800);
console.log(await s.text("body"));
s.close(); process.exit(0);
